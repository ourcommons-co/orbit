// Run explicitly on a Mac with a local model and audio device; never part of CI.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { release, platform } from 'node:os';
import { SpeechClient } from '../../ops/aristotle_speech.mjs';
const args = process.argv.slice(2);
if (args.length !== 2 || args[0] !== '--model') throw new Error('usage: node workers/aristotle-kokoro/manual-probe.mjs --model <local-model-directory>');
const worker = fileURLToPath(new URL('./worker.mjs', import.meta.url));
const client = new SpeechClient({ worker: [process.execPath, worker, '--model', resolve(args[1])] });
const samples = JSON.parse(readFileSync(new URL('../../docs/research/aristotle-voice-and-brake-launch/samples.json', import.meta.url)));
const versions = { node: process.version, os: `${platform()} ${release()}` };
for (const name of ['kokoro-js', '@huggingface/transformers', 'phonemizer', 'onnxruntime-node']) {
  try { versions[name] = JSON.parse(readFileSync(new URL(`./node_modules/${name}/package.json`, import.meta.url))).version; }
  catch { versions[name] = 'not installed'; }
}
console.log(JSON.stringify({ probe: 'actual Kokoro playback; playback completion is not an acoustic audibility measurement', versions }));
process.once('SIGINT', () => { void client.close(); });
try {
  for (const sample of samples) {
    const start = performance.now();
    await client.speak(sample.spoken);
    console.log(JSON.stringify({ sample: sample.id, result: 'played', elapsedMs: performance.now() - start }));
  }
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { await client.close(); }
