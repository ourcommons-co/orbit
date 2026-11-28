// Research only: render pre-generated clips muted, retaining the Kokoro model.
// node bench-playback.mjs <dependency-directory> <kokoro.wav> <ava.wav> <result.json>
import { writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
const [dependencies, kokoro, ava, output] = process.argv.slice(2);
if (!output) throw new Error('Expected dependencies, two WAVs, and result path');
const { env } = await import(pathToFileURL(resolve(dependencies, 'node_modules/@huggingface/transformers/dist/transformers.node.mjs')));
env.cacheDir = join(dependencies, 'model-cache');
const { KokoroTTS } = await import(pathToFileURL(resolve(dependencies, 'node_modules/kokoro-js/dist/kokoro.js')));
const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' });
const results = { muted: true, inferenceConcurrent: false, description: 'afplay consumes pre-generated PCM at real-time rate; not an audibility or acoustic-onset test', runs: [] };
for (const [engine, file] of [['kokoro', kokoro], ['ava', ava]]) {
  const start = performance.now(), cpu = process.cpuUsage();
  let stderr = '';
  const child = spawn('/usr/bin/time', ['-l', '/usr/bin/afplay', '-v', '0', file]);
  child.stderr.on('data', chunk => { stderr += chunk; });
  const code = await new Promise((resolve, reject) => { child.once('error', reject); child.once('close', resolve); });
  if (code !== 0) throw new Error(stderr);
  const elapsedMs = performance.now() - start, usage = process.cpuUsage(cpu);
  const timing = stderr.match(/([\d.]+) real\s+([\d.]+) user\s+([\d.]+) sys/);
  const rss = stderr.match(/(\d+)\s+maximum resident set size/);
  if (!timing || !rss) throw new Error(`Unrecognized time output: ${stderr}`);
  results.runs.push({ engine, command: ['/usr/bin/time', '-l', '/usr/bin/afplay', '-v', '0', '<clip.wav>'], code,
    elapsedMs, playerCpuPercent: (+timing[2] + +timing[3]) / +timing[1] * 100,
    playerPeakRssBytes: +rss[1], residentModelCpuPercent: (usage.user + usage.system) / (elapsedMs * 10),
    residentModelRssBytes: process.memoryUsage().rss, rawTime: stderr.trim() });
  writeFileSync(output, JSON.stringify(results, null, 2) + '\n');
  console.log(JSON.stringify(results.runs.at(-1)));
}
await tts.model.dispose();
