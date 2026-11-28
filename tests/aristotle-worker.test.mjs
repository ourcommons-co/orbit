import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { withoutOrbitEnv, adoptFixture } from './helpers/ops-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';
const worker = resolve('workers/aristotle-kokoro/worker.mjs');
test('worker is independently licensed, pinned and absent from the normal dependency graph', () => {
  const pkg = JSON.parse(readFileSync('workers/aristotle-kokoro/package.json'));
  assert.equal(pkg.license, 'GPL-3.0-or-later');
  assert.equal(pkg.dependencies['kokoro-js'], '1.2.1');
  const root = JSON.parse(readFileSync('package.json'));
  assert.equal(root.dependencies['kokoro-js'], undefined);
  const manifest = JSON.parse(readFileSync('workers/aristotle-kokoro/model-files.json'));
  assert.ok(manifest.files.length >= 5, 'model, tokenizer files and voice are all pinned');
  assert.ok(manifest.files.every(f => /^[a-f0-9]{64}$/.test(f.sha256)));
  for (const file of ['COPYING', 'NOTICE.md', 'SOURCE.md', 'package-lock.json', 'dependencies.json']) assert.ok(readFileSync(`workers/aristotle-kokoro/${file}`).length > 30);
});
test('worker reports setup without attempting a model download', t => {
  const root = mkdtempSync(join(tmpdir(), 'orbit-worker-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  adoptFixture(root, { backlog: false, chain: false, adapter: false });
  const r = spawnExited(process.execPath, [worker, '--model', join(root, 'absent')], { env: { ...withoutOrbitEnv(), HOME: root }, encoding: 'utf8', timeout: 2000 });
  assert.equal(r.status, 1);
  assert.equal(JSON.parse(r.stdout.trim()).type, 'setup');
  assert.match(r.stdout, /model|install/i);
});
test('worker core validates actual tokenizer length before synthesis and preserves complete text', async () => {
  const { synthesize, guardedTokenizer } = await import('../workers/aristotle-kokoro/core.mjs');
  let generated = false;
  const tokenizer = Object.assign((text, options) => {
    assert.equal(options.truncation, false);
    return { input_ids: { dims: [1, text.length] } };
  }, { model_max_length: 4 });
  const guarded = guardedTokenizer(tokenizer);
  const engine = { generate: async text => { guarded(text, { truncation: true }); generated = true; return new Float32Array([0.2, -0.2]); } };
  await assert.rejects(synthesize({ v: 1, id: 'a', type: 'speak', text: 'Too long.', voice: 'af_heart' }, engine), /token/);
  assert.equal(generated, false);
  const out = await synthesize({ v: 1, id: 'a', type: 'speak', text: 'Hi.', voice: 'af_heart' }, engine);
  assert.equal(out.text, 'Hi.');
  assert.equal(out.sampleRate, 24000);
  assert.ok(Buffer.from(out.pcm, 'base64').readInt16LE() > 0);
  await assert.rejects(synthesize({ v: 2, text: 'Hi.' }, engine), /protocol/);
  await assert.rejects(synthesize({ v: 1, id: 'a', type: 'speak', text: 'Hi.', voice: 'other' }, engine), /voice/);
});

test('model verification refuses changed content and symlink escape', async t => {
  const { verifyModel } = await import('../workers/aristotle-kokoro/core.mjs');
  const { writeFileSync, symlinkSync } = await import('node:fs');
  const { createHash } = await import('node:crypto');
  const root = mkdtempSync(join(tmpdir(), 'orbit-model-'));
  const outside = mkdtempSync(join(tmpdir(), 'orbit-model-outside-'));
  t.after(() => { rmSync(root, { recursive: true, force: true }); rmSync(outside, { recursive: true, force: true }); });
  writeFileSync(join(root, 'config.json'), 'fixture');
  const manifest = { files: [{ path: 'config.json', bytes: 7, sha256: createHash('sha256').update('fixture').digest('hex') }] };
  assert.ok(verifyModel(root, manifest));
  writeFileSync(join(root, 'config.json'), 'changed');
  assert.throws(() => verifyModel(root, manifest), /hash/);
  rmSync(join(root, 'config.json'));
  writeFileSync(join(outside, 'config.json'), 'fixture');
  symlinkSync(join(outside, 'config.json'), join(root, 'config.json'));
  assert.throws(() => verifyModel(root, manifest), /escape/);
});
test('worker core rejects silence, nonfinite samples and excessive output', async () => {
  const { synthesize } = await import('../workers/aristotle-kokoro/core.mjs');
  const request = { v: 1, id: 'a', type: 'speak', text: 'Hi.', voice: 'af_heart' };
  for (const [samples, reason] of [[new Float32Array([0, 0]), /silent/], [new Float32Array([NaN]), /invalid/], [new Float32Array(1440001), /bound/]]) {
    await assert.rejects(synthesize(request, { generate: async () => samples }), reason);
  }
});

test('spawned worker server enforces framing, queue and protocol bounds without an engine download', async t => {
  const { spawn } = await import('node:child_process');
  const root = mkdtempSync(join(tmpdir(), 'orbit-worker-wire-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  async function exchange(input) {
    const child = spawn(process.execPath, [resolve('tests/fixtures/aristotle-worker-core.mjs')], { env: { ...withoutOrbitEnv(), HOME: root }, stdio: ['pipe', 'pipe', 'pipe'] });
    const closed = new Promise(r => child.once('close', r));
    let output = '', diagnostic = '';
    child.stderr.on('data', data => { diagnostic += data; });
    const line = new Promise((res, rej) => {
      const timer = setTimeout(() => rej(new Error(`worker did not respond: ${diagnostic}`)), 2000);
      child.stdout.on('data', data => { output += data; if (output.includes('\n')) { clearTimeout(timer); res(JSON.parse(output.split('\n')[0])); } });
      child.once('error', rej);
    });
    child.stdin.on('error', () => {});
    child.stdin.write(input);
    try { return await line; } finally { child.kill('SIGKILL'); await closed; }
  }
  const request = JSON.stringify({ v: 1, type: 'speak', id: 'wire', text: 'Hi.', voice: 'af_heart' }) + '\n';
  const audio = await exchange(request);
  assert.equal(audio.type, 'audio');
  assert.equal(audio.text, 'Hi.');
  assert.ok(Buffer.from(audio.pcm, 'base64').readInt16LE() > 0);
  assert.match((await exchange('x'.repeat(9000))).message, /bound/);
  assert.match((await exchange(request + request)).message, /queue/);
  assert.equal((await exchange('{bad}\n')).type, 'error');
});
