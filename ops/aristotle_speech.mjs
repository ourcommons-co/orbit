// Host-only text/PCM boundary. No model, tokenizer, phonemizer or vendor fallback in Orbit.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

export const SPEECH_LIMITS = Object.freeze({ text: 16384, sentence: 512, chunks: 128, pcmBytes: 24000 * 2 * 60, replyBytes: 4000000 });
const setup = message => new Error(`Aristotle voice setup: ${message}; see docs/ARISTOTLE-VOICE.md`);
const stopped = () => new Error('speech stopped');

export function speechSentences(text) {
  if (typeof text !== 'string' || !text.trim() || text.length > SPEECH_LIMITS.text) throw new Error('speech text bound: 1–16384 characters');
  const chunks = [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text)].map(s => s.segment.trim()).filter(Boolean);
  if (chunks.length > SPEECH_LIMITS.chunks) throw new Error('speech chunk count bound exceeded');
  if (chunks.some(s => s.length > SPEECH_LIMITS.sentence)) throw new Error('speech sentence bound exceeded; shorten the sentence (maximum 512 characters)');
  return chunks;
}
function audioBytes(reply, request) {
  if (reply.v !== 1 || reply.type !== 'audio') throw new Error('incompatible worker protocol');
  if (reply.id !== request.id) throw new Error('worker reply identifier does not match request');
  if (reply.text !== request.text) throw new Error('worker text coverage mismatch');
  if (reply.sampleRate !== 24000 || typeof reply.pcm !== 'string' || reply.pcm.length > Math.ceil(SPEECH_LIMITS.pcmBytes / 3) * 4
    || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(reply.pcm)) throw new Error('worker PCM bound or format invalid');
  const pcm = Buffer.from(reply.pcm, 'base64');
  if (!pcm.length || pcm.length % 2 || pcm.length > SPEECH_LIMITS.pcmBytes) throw new Error('worker PCM size bound invalid');
  let audible = false;
  for (let i = 0; i < pcm.length; i += 2) if (Math.abs(pcm.readInt16LE(i)) > 3) { audible = true; break; }
  if (!audible) throw new Error('worker returned silent audio');
  const wav = Buffer.alloc(44 + pcm.length);
  wav.write('RIFF'); wav.writeUInt32LE(36 + pcm.length, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(24000, 24); wav.writeUInt32LE(48000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write('data', 36); wav.writeUInt32LE(pcm.length, 40); pcm.copy(wav, 44);
  return wav;
}

/** One session, one utterance, one player and at most one prefetched chunk. Host supplies trusted argv. */
export class SpeechClient {
  constructor({ worker, player = ['/usr/bin/afplay'], cacheRoot = tmpdir(), env = process.env, timeoutMs = 120000, idleMs = 60000 } = {}) {
    this.workerArgv = worker; this.playerArgv = player; this.cacheRoot = cacheRoot;
    this.env = env; this.timeoutMs = timeoutMs; this.idleMs = idleMs;
    this.epoch = 0; this.busy = false; this.closed = false; this.pending = null;
    this.worker = null; this.player = null; this.directory = null; this.idle = null;
    this.children = new Set();
  }
  launch(argv) {
    const child = spawn(argv[0], argv.slice(1), { env: this.env, stdio: ['pipe', 'pipe', 'pipe'] });
    this.children.add(child);
    child.once('close', () => this.children.delete(child));
    child.stderr.resume();
    return child;
  }
  waitReply() {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending = null;
        reject(new Error('worker timeout'));
      }, this.timeoutMs);
      this.pending = { resolve: value => { clearTimeout(timer); this.pending = null; resolve(value); }, reject: error => { clearTimeout(timer); this.pending = null; reject(error); } };
    });
  }
  async start() {
    if (this.worker) return;
    if (!Array.isArray(this.workerArgv) || !this.workerArgv.length) throw setup('optional worker is not configured');
    const ready = this.waitReply();
    const child = this.launch(this.workerArgv);
    this.worker = child;
    let buffer = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', data => {
      if (this.worker !== child) return;
      buffer += data;
      if (Buffer.byteLength(buffer) > SPEECH_LIMITS.replyBytes) { this.fail(new Error('worker reply size bound exceeded')); return; }
      let end;
      while ((end = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, end); buffer = buffer.slice(end + 1);
        try {
          const value = JSON.parse(line);
          if (!this.pending) throw new Error('unsolicited worker protocol reply');
          if (value.type === 'setup') throw setup(value.message ?? 'worker unavailable');
          if (value.type === 'error') throw new Error(`worker: ${value.message}`);
          this.pending.resolve(value);
        } catch (error) { this.fail(error); }
      }
    });
    child.stdin.on('error', error => { if (this.worker === child) this.fail(error); });
    child.once('error', error => { if (this.worker === child) this.fail(setup(error.message)); });
    child.once('close', code => { if (this.worker === child) this.fail(new Error(`worker exited (${code})`)); });
    const hello = await ready;
    if (hello.v !== 1 || hello.type !== 'ready') throw setup('incompatible worker protocol');
  }
  fail(error) {
    this.pending?.reject(error);
    const child = this.worker;
    this.worker = null;
    if (child) child.kill('SIGKILL');
  }
  async request(text, epoch) {
    if (epoch !== this.epoch) throw stopped();
    const request = { v: 1, type: 'speak', id: randomUUID(), text, voice: 'af_heart' };
    const response = this.waitReply();
    this.worker.stdin.write(JSON.stringify(request) + '\n');
    const reply = await response;
    if (epoch !== this.epoch) throw stopped();
    return audioBytes(reply, request);
  }
  async play(wav, epoch) {
    if (epoch !== this.epoch) throw stopped();
    const file = join(this.directory, `${randomUUID()}.wav`);
    writeFileSync(file, wav, { mode: 0o600, flag: 'wx' });
    try {
      await new Promise((resolve, reject) => {
        const player = this.launch([...this.playerArgv, file]);
        this.player = player;
        player.stdout.resume(); player.stdin.end();
        const timer = setTimeout(() => { player.kill('SIGKILL'); reject(new Error('playback timeout')); }, 65000);
        player.once('error', error => { clearTimeout(timer); reject(setup(error.message)); });
        player.once('close', code => {
          clearTimeout(timer);
          if (this.player === player) this.player = null;
          if (epoch !== this.epoch) reject(stopped());
          else if (code !== 0) reject(new Error(`playback exited (${code})`));
          else resolve();
        });
      });
    } finally { rmSync(file, { force: true }); }
  }
  async speak(text) {
    if (this.closed) throw new Error('speech client closed');
    if (this.busy) throw new Error('speech busy; stop before replacing the current utterance');
    const chunks = speechSentences(text), epoch = this.epoch;
    this.busy = true;
    clearTimeout(this.idle);
    try {
      await this.start();
      if (epoch !== this.epoch) throw stopped();
      this.directory ??= mkdtempSync(join(this.cacheRoot, 'aristotle-audio-'));
      let audio = await this.request(chunks[0], epoch);
      for (let i = 0; i < chunks.length; i++) {
        // Catch immediately so a prefetch failure while the player is running cannot be unhandled.
        const next = i + 1 < chunks.length ? this.request(chunks[i + 1], epoch).then(value => ({ value }), error => ({ error })) : null;
        await this.play(audio, epoch);
        if (next) { const result = await next; if (result.error) throw result.error; audio = result.value; }
      }
    } catch (error) {
      this.fail(error);
      if (this.player) this.player.kill('SIGKILL');
      throw error;
    } finally {
      this.busy = false;
      if (this.directory) { rmSync(this.directory, { recursive: true, force: true }); this.directory = null; }
      if (this.worker) { this.idle = setTimeout(() => this.fail(new Error('worker idle release')), this.idleMs); this.idle.unref(); }
    }
  }
  async stop() {
    ++this.epoch;
    clearTimeout(this.idle);
    this.fail(stopped());
    if (this.player) this.player.kill('SIGKILL');
    await Promise.all([...this.children].map(child => new Promise(resolve => {
      if (child.exitCode !== null || child.signalCode !== null) resolve();
      else child.once('close', resolve);
    })));
  }
  async close() { this.closed = true; await this.stop(); }
}
