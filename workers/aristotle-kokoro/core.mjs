// SPDX-License-Identifier: GPL-3.0-or-later
// Optional-worker protocol and tokenizer guard; kept independent of the Orbit host.
import { readFileSync, statSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, isAbsolute } from 'node:path';

export function verifyModel(directory, manifest) {
  const root = realpathSync(directory);
  for (const file of manifest.files) {
    const path = realpathSync(join(root, file.path));
    const rel = relative(root, path);
    if (rel.startsWith('..') || isAbsolute(rel)) throw new Error('model symlink escapes model directory');
    if (statSync(path).size !== file.bytes || createHash('sha256').update(readFileSync(path)).digest('hex') !== file.sha256) throw new Error(`model content hash mismatch: ${file.path}`);
  }
  return root;
}

export const LIMITS = Object.freeze({ text: 512, samples: 24000 * 60, line: 8192, idleMs: 60000 });

/** Intercept Kokoro's real phonemes before inference; never trust its truncation:true default. */
export function guardedTokenizer(tokenizer) {
  const limit = tokenizer.model_max_length;
  if (!Number.isSafeInteger(limit) || limit < 3 || limit > 512) throw new Error('unsupported actual tokenizer model_max_length');
  return (phonemes, options) => {
    const encoded = tokenizer(phonemes, { ...options, truncation: false });
    const count = encoded.input_ids?.dims?.at(-1);
    if (!Number.isInteger(count) || count < 3 || count > limit) throw new Error(`token count ${count} exceeds actual tokenizer limit ${limit}; shorten the sentence`);
    return encoded;
  };
}
export async function synthesize(request, engine) {
  if (!request || request.v !== 1 || request.type !== 'speak' || typeof request.id !== 'string' || !/^[A-Za-z0-9-]{1,64}$/.test(request.id)) throw new Error('invalid worker protocol request');
  if (request.voice !== 'af_heart') throw new Error('unsupported voice; expected af_heart');
  if (typeof request.text !== 'string' || !request.text.trim() || request.text.length > LIMITS.text) throw new Error('request text bound exceeded');
  const samples = await engine.generate(request.text);
  if (!(samples instanceof Float32Array) || !samples.length || samples.length > LIMITS.samples) throw new Error('PCM size bound exceeded');
  const pcm = Buffer.alloc(samples.length * 2);
  let audible = false;
  for (let i = 0; i < samples.length; i++) {
    if (!Number.isFinite(samples[i])) throw new Error('invalid PCM sample');
    const value = Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767);
    if (Math.abs(value) > 3) audible = true;
    pcm.writeInt16LE(value, i * 2);
  }
  if (!audible) throw new Error('silent synthesis');
  return { v: 1, type: 'audio', id: request.id, text: request.text, sampleRate: 24000, pcm: pcm.toString('base64') };
}

/** Bounded worker transport, shared by the real engine process and offline model fixtures. */
export function serve({ input, send, engine, close, activity = () => {} }) {
  let buffer = '', busy = false, closing = false;
  const finish = code => { if (!closing) { closing = true; close(code); } };
  input.setEncoding('utf8');
  input.on('data', data => {
    if (closing) return;
    buffer += data;
    if (Buffer.byteLength(buffer) > LIMITS.line) { send({ v: 1, type: 'error', message: 'request size bound exceeded' }); finish(1); return; }
    let end;
    while ((end = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, end); buffer = buffer.slice(end + 1);
      if (busy) { send({ v: 1, type: 'error', message: 'worker queue bound exceeded' }); finish(1); return; }
      busy = true; activity(true);
      void (async () => {
        try {
          const reply = await synthesize(JSON.parse(line), engine);
          if (!closing) send(reply);
        } catch (error) { if (!closing) send({ v: 1, type: 'error', message: error.message }); }
        finally { busy = false; if (!closing) activity(false); }
      })();
    }
  });
  input.on('end', () => finish(0));
  input.on('error', () => finish(1));
}
