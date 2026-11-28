// Research harness, not an Orbit runtime dependency. See the adjacent research note.
// node bench-kokoro.mjs <dependency-directory> <samples.json> <output-directory>
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { loadavg } from 'node:os';

const [dependencyDirectory, samplesFile, outputDirectory] = process.argv.slice(2);
if (!outputDirectory) throw new Error('Expected dependency directory, samples JSON, output directory');
mkdirSync(outputDirectory, { recursive: true });
const samples = JSON.parse(readFileSync(samplesFile, 'utf8'));
const boot = performance.now();
const { env } = await import(pathToFileURL(resolve(dependencyDirectory, 'node_modules/@huggingface/transformers/dist/transformers.node.mjs')));
env.cacheDir = join(dependencyDirectory, 'model-cache');
const { KokoroTTS, TextSplitterStream } = await import(pathToFileURL(resolve(dependencyDirectory, 'node_modules/kokoro-js/dist/kokoro.js')));
const { RawAudio } = await import(pathToFileURL(resolve(dependencyDirectory, 'node_modules/@huggingface/transformers/src/utils/audio.js')));
const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' });
const loadMs = performance.now() - boot;
const measurements = { model: 'onnx-community/Kokoro-82M-v1.0-ONNX', dtype: 'q8', voice: 'af_heart', loadMs, node: process.version, loadavg: loadavg(), runs: [] };
// Each sample runs twice. The second synthesis reuses the same loaded model.
for (const [index, sample] of samples.entries()) {
  for (const temperature of ['first', 'warm']) {
    const start = performance.now(), cpu = process.cpuUsage();
    let firstMs = null, peakRss = process.memoryUsage().rss, frames = 0, chunks = [];
    const monitor = setInterval(() => { peakRss = Math.max(peakRss, process.memoryUsage().rss); }, 25);
    const splitter = new TextSplitterStream();
    // Bound every input chunk. The engine's default splitter can collect long quoted
    // passages into one input, which its tokenizer then silently truncates.
    const inputs = [];
    for (const { segment } of new Intl.Segmenter('en', { granularity: 'sentence' }).segment(sample.spoken)) {
      let part = '';
      for (const word of segment.trim().split(/\s+/)) {
        if (part && part.length + word.length + 1 > 350) { inputs.push(part); part = ''; }
        part += (part ? ' ' : '') + word;
      }
      if (part) inputs.push(part);
    }
    for (const input of inputs) { splitter.push(input); splitter.flush(); }
    splitter.close();
    let returnedText = '';
    for await (const { text, phonemes, audio } of tts.stream(splitter, { voice: 'af_heart' })) {
      if (tts.tokenizer(phonemes, { truncation: false }).input_ids.dims.at(-1) > 512) throw new Error('Input would truncate');
      returnedText += ' ' + text;
      if (firstMs === null) firstMs = performance.now() - start;
      chunks.push(audio.audio);
      frames += audio.audio.length;
    }
    clearInterval(monitor);
    const normalized = text => text.replace(/\s+/g, ' ').trim();
    if (normalized(returnedText) !== normalized(sample.spoken)) throw new Error('Input text lost during chunking');
    const elapsedMs = performance.now() - start, usage = process.cpuUsage(cpu);
    const pcm = new Float32Array(frames);
    let offset = 0;
    for (const chunk of chunks) { pcm.set(chunk, offset); offset += chunk.length; }
    if (!pcm.some(value => Math.abs(value) > 0.0001)) throw new Error('Silent output');
    const wav = join(outputDirectory, `${sample.id}-${temperature}.wav`);
    await new RawAudio(pcm, 24000).save(wav);
    const record = {
      sample: sample.id, temperature, modelWasCold: index === 0 && temperature === 'first',
      firstChunkMs: firstMs, firstChunkIncludingLoadMs: firstMs + (index === 0 && temperature === 'first' ? loadMs : 0),
      elapsedMs, durationSeconds: frames / 24000, rtf: elapsedMs / 1000 / (frames / 24000),
      cpuPercent: (usage.user + usage.system) / (elapsedMs * 10), peakRssBytes: peakRss,
      chunks: chunks.length, samples: frames, wav,
    };
    measurements.runs.push(record);
    writeFileSync(join(outputDirectory, 'kokoro.json'), JSON.stringify(measurements, null, 2) + '\n');
    console.log(JSON.stringify(record));
  }
}
// Optional playback load probe, after generation. It does not pretend to measure DAC onset.
if (process.env.PLAY_SAMPLE === '1') {
  const start = performance.now(), cpu = process.cpuUsage();
  const player = spawn('/usr/bin/afplay', [join(outputDirectory, `${samples[0].id}-warm.wav`)]);
  const code = await new Promise(resolve => player.once('close', resolve));
  const elapsedMs = performance.now() - start, usage = process.cpuUsage(cpu);
  measurements.loadedModelDuringPlayback = { code, elapsedMs, modelCpuPercent: (usage.user + usage.system) / (elapsedMs * 10), modelRssBytes: process.memoryUsage().rss };
  writeFileSync(join(outputDirectory, 'kokoro.json'), JSON.stringify(measurements, null, 2) + '\n');
}
await tts.model.dispose();
