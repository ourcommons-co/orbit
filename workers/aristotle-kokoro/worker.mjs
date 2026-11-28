// SPDX-License-Identifier: GPL-3.0-or-later
// Bounded JSON-lines stdio service. No network, arbitrary voices, output paths or shell requests.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { LIMITS, guardedTokenizer, serve, verifyModel } from './core.mjs';

const send = value => process.stdout.write(JSON.stringify(value) + '\n');
let tts, idle, closing = false;
async function close(code) {
  if (closing) return;
  closing = true;
  clearTimeout(idle);
  try { await tts?.model.dispose(); } finally { process.exit(code); }
}
function resetIdle() { clearTimeout(idle); idle = setTimeout(() => close(0), LIMITS.idleMs); }
// Native allocations are not bounded by V8's heap. Exit if inference exceeds the session budget.
setInterval(() => { if (process.memoryUsage().rss > 1536 * 1024 * 1024) { send({ v: 1, type: 'error', message: 'worker memory bound exceeded' }); process.exit(1); } }, 250).unref();

try {
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== '--model') throw new Error('install the optional worker and pass --model <verified-local-model-directory>');
  const manifest = JSON.parse(readFileSync(new URL('./model-files.json', import.meta.url)));
  const root = verifyModel(resolve(args[1]), manifest);
  // Import only after local verification, so a missing installation never downloads a model.
  const { env } = await import('@huggingface/transformers');
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.useBrowserCache = false;
  env.useFSCache = false;
  const { KokoroTTS } = await import('kokoro-js');
  // The pinned Node build loads af_heart from its own package, not the model folder.
  const voice = new URL('../voices/af_heart.bin', import.meta.resolve('kokoro-js'));
  const voicePin = manifest.files.find(f => f.path === 'voices/af_heart.bin');
  if (createHash('sha256').update(readFileSync(voice)).digest('hex') !== voicePin.sha256) throw new Error('installed af_heart content hash mismatch');
  tts = await KokoroTTS.from_pretrained(root, { dtype: 'q8', device: 'cpu' });
  tts.tokenizer = guardedTokenizer(tts.tokenizer);
  send({ v: 1, type: 'ready' });
  resetIdle();
} catch (error) {
  send({ v: 1, type: 'setup', message: `Optional Kokoro worker unavailable; install dependencies and verify the local model: ${error.message}` });
  await close(1);
}
serve({
  input: process.stdin, send, close,
  engine: { generate: async text => (await tts.generate(text, { voice: 'af_heart', speed: 1 })).audio },
  activity: active => { if (active) clearTimeout(idle); else resetIdle(); },
});
process.on('SIGTERM', () => close(0));
process.on('SIGINT', () => close(0));
