import assert from 'node:assert/strict';
import { existsSync, readFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { VERSION_TIMEOUT_MS } from '../lib/harness-version.mjs';
import { checkUpgrades } from '../lib/router/check-upgrades.mjs';
import { digest, evidenceDir, effectiveBuilds, mechanisms } from '../lib/router/upgrade-evidence.mjs';
import { siteRoute } from '../lib/router/launch-site.mjs';

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'router-upgrade-')), main = join(home, 'workspace');
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const record = { project: main, autoProbeUpdates: true, expires_at: new Date(Date.now() + 60000).toISOString(),
    builds: { codex: 'codex-cli 1.0.1' }, homes: {}, grants: { boundaryQualifications: [] } };
  let observed = 'codex-cli 1.0.2', calls = 0, permitted = true;
  const options = { env: { HOME: home }, read: () => record, observe: h => h === 'codex' ? observed : null,
    gates: () => permitted ? Object.fromEntries(['G1', 'G2', 'G3', 'G4'].map(g => [g, { verdict: 'pass', expires_at: record.expires_at }])) : {},
    probe: () => { calls++; return { receipt: { observation: 'confirmed' } }; }, say() {} };
  return { record, options, run: () => checkUpgrades(main, options), effective: () => effectiveBuilds(record, options.env),
    calls: () => calls, setVersion: b => { observed = b; }, withdraw: () => { permitted = false; } };
}

test('an opted-in activation follows a proved upgrade once across concurrent launches and rollback', t => {
  const f = fixture(t), probe = f.options.probe;
  f.options.probe = () => { f.run(); return probe(); };
  f.run(); f.run();
  assert.equal(f.calls(), 1);
  assert.equal(f.effective().builds.codex, 'codex-cli 1.0.2');
  assert.equal(f.effective().grants.boundaryQualifications[0].mechanism, 'managed');
  assert.equal(f.record.builds.codex, 'codex-cli 1.0.1');
  f.setVersion('codex-cli 1.0.1'); f.run();
  assert.deepEqual(f.effective(), f.record);
  f.setVersion('codex-cli 1.0.2'); f.run();
  assert.equal(f.calls(), 1);
  f.record.created_at = 'different activation';
  assert.deepEqual(f.effective(), f.record);
});

test('a failed check, withdrawal or drift during a check leaves the original build in effect', t => {
  for (const cause of ['failed', 'withdrawn', 'changed']) {
    const f = fixture(t), probe = f.options.probe;
    f.options.probe = () => {
      const evidence = probe();
      if (cause === 'failed') throw new Error('writer was not denied');
      if (cause === 'withdrawn') f.withdraw();
      if (cause === 'changed') f.setVersion('unknown');
      return evidence;
    };
    f.run(); f.run();
    assert.equal(f.calls(), 1);
    assert.deepEqual(f.effective(), f.record);
    if (cause === 'changed') {
      f.setVersion('codex-cli 1.0.2'); f.run();
      assert.deepEqual(f.effective(), f.record, 'discard evidence collected while the build changed');
    }
  }
});

test('an absent opt-in, an expired grant, a missing gate and a downgrade start no turns', t => {
  for (const cause of ['disabled', 'expired', 'withdrawn', 'downgrade']) {
    const f = fixture(t);
    if (cause === 'disabled') delete f.record.autoProbeUpdates;
    if (cause === 'expired') f.record.expires_at = new Date(0).toISOString();
    if (cause === 'withdrawn') f.withdraw();
    if (cause === 'downgrade') f.setVersion('codex-cli 1.0.0');
    f.run();
    assert.equal(f.calls(), 0);
    assert.deepEqual(f.effective(), f.record);
  }
});

test('dispatch applies the new Codex build only after its installer entry point passes the probe', t => {
  const f = fixture(t), env = f.options.env;
  const bin = join(env.HOME, '.config/orbit/cli-bin');
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, 'codex'), "#!/bin/sh\nprintf 'codex-cli 1.0.2\\n'\n", { mode: 0o700 });
  env.PATH = bin;
  delete f.options.observe;
  const choice = { harness: 'codex', model: 'gpt-6.1-sol', provider: 'openai', effort: 'low' };
  const route = () => siteRoute({ config: { router: { mode: 'automatic' } }, fixed: { harness: 'codex', model: null },
    decision: { outcome: 'selected', choice, reasons: [] }, gates: f.options.gates(), activation: f.effective(), env });
  assert.equal(route().routed, false);
  f.run();
  assert.equal(f.calls(), 1);
  assert.equal(route().routed, true);
});

test('R1: check-upgrades reads a newly installed codex whose first --version takes 7 s', t => {
  const f = fixture(t), env = f.options.env, bin = join(env.HOME, '.config/orbit/cli-bin');
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, 'codex'), `#!${process.execPath}
const fs = require('node:fs'), marker = __filename + '.warm';
if (!fs.existsSync(marker)) {
  fs.writeFileSync(marker, '');
  // clock-allow: reproduce first-launch verification exceeding the former 2 s bound
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 7000);
}
console.log('codex-cli 1.0.2');
`, { mode: 0o700 });
  env.PATH = bin;
  delete f.options.observe;
  f.run();
  assert.equal(f.effective().builds.codex, 'codex-cli 1.0.2');
  assert.equal(f.calls(), 1);
});

test('R2: check-upgrades reports a version timeout and starts no compatibility turn', t => {
  const f = fixture(t), messages = [], seen = [];
  f.options.env.PATH = join(f.options.env.HOME, '.config/orbit/cli-bin');
  delete f.options.observe;
  f.options.say = s => messages.push(s);
  f.options.spawnVersion = (command, args, options) => {
    seen.push(options.timeout);
    return { status: null, stdout: null, error: { code: 'ETIMEDOUT' } };
  };
  f.run();
  assert.equal(f.calls(), 0);
  assert.deepEqual(f.effective(), f.record);
  assert.ok(seen.length > 0);
  assert.ok(seen.every(ms => ms === VERSION_TIMEOUT_MS));
  assert.ok(messages.some(s => /^codex --version did not answer within 15 s/.test(s)));
});

test('upgrade version observations refuse unsafe identity before recording authority', t => {
  const f = fixture(t), messages = [];
  f.options.env.PATH = join(f.options.env.HOME, '.config/orbit/cli-bin');
  delete f.options.observe;
  f.options.say = message => messages.push(message);
  for (const build of ['\tcodex-cli 1.0.2', 'codex-cli 1.0.2\t', 'codex-cli 1.0.2\x85', 'codex-cli ' + '1'.repeat(4200) + '.0.2']) {
    messages.length = 0;
    f.options.spawnVersion = () => ({ status: 0, stdout: build + '\n' });
    f.run();
    assert.ok(messages.some(message => /builds\.codex.*(control|4096)/.test(message)));
    assert.equal(f.calls(), 0);
    assert.deepEqual(f.effective(), f.record);
    assert.equal(existsSync(join(f.options.env.HOME, '.orbit/router/cli-upgrades')), false);
  }
  const build = 'codex-cli 1.0.' + '2'.repeat(201);
  f.options.spawnVersion = () => ({ status: 0, stdout: build + '\n' });
  f.run();
  assert.equal(f.effective().builds.codex, build);
  assert.equal(f.calls(), 1);
});

function storedEvidence(f, harness, build) {
  const folder = join(evidenceDir(f.record, f.options.env), harness), resultDir = join(folder, digest(build));
  mkdirSync(resultDir, { recursive: true });
  const current = join(folder, 'current.json'), result = join(resultDir, 'result.json');
  writeFileSync(current, JSON.stringify({ build }));
  writeFileSync(result, JSON.stringify({ build, harness, mechanism: mechanisms[harness], status: 'qualified' }));
  return [current, result];
}

test('supplemental upgrade authority rejects invalid build text', async t => {
  for (const harness of Object.keys(mechanisms)) await t.test(harness, () => {
    const f = fixture(t);
    for (const build of ['\tfixture', 'fixture\t', 'fixture\x85', 'fixture\u202e', 'fixture\ud800', 'x'.repeat(4200), '', '   ', 'fixture\n']) {
      const files = storedEvidence(f, harness, build), before = files.map(file => readFileSync(file));
      assert.deepEqual(f.effective(), f.record, JSON.stringify(build.slice(0, 30)));
      assert.deepEqual(files.map(file => readFileSync(file)), before);
    }
  });
});

test('supplemental upgrade authority preserves exact valid paired evidence and failed reads write nothing', t => {
  for (const harness of Object.keys(mechanisms)) {
    const f = fixture(t);
    for (const build of [' fixture ', 'x'.repeat(4096)]) {
      const files = storedEvidence(f, harness, build), before = files.map(file => readFileSync(file));
      const effective = f.effective();
      assert.equal(effective.builds[harness], build);
      if (harness !== 'mirror') assert.equal(effective.grants.boundaryQualifications.find(q => q.harness === harness).build, build);
      assert.deepEqual(files.map(file => readFileSync(file)), before);
      assert.equal(f.record.builds[harness], harness === 'codex' ? 'codex-cli 1.0.1' : undefined);
      for (const index of [0, 1]) {
        writeFileSync(files[index], '{');
        const malformed = files.map(file => readFileSync(file));
        assert.deepEqual(f.effective(), f.record);
        assert.deepEqual(files.map(file => readFileSync(file)), malformed);
        rmSync(files[index]);
        assert.deepEqual(f.effective(), f.record);
        assert.equal(existsSync(files[index]), false);
        assert.deepEqual(readFileSync(files[1 - index]), before[1 - index]);
        writeFileSync(files[index], before[index]);
      }
    }
  }
});
