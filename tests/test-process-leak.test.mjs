import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, realpathSync, readdirSync, readlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { readPs } from './helpers/probe.mjs';
import { testOwner } from './helpers/test-owner.mjs';
import { pathToFileURL } from 'node:url';
import { ownedProcesses, endPids } from './helpers/owned-processes.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const snapshot = () => {
  const reading = readPs(null, { fields: ['pid', 'ppid', 'pgid', 'command'] });
  assert.equal(reading.state, 'alive', reading.detail);
  return reading.rows.map(r => ({ ...r, pid: Number(r.pid), ppid: Number(r.ppid), pgid: Number(r.pgid) }));
};
// Read working directories too: an interval child's argv need not name its fixture.
function cwdPids(root, rows) {
  if (process.platform === 'linux') return rows.filter(({ pid }) => {
    try { const cwd = readlinkSync(`/proc/${pid}/cwd`); return cwd === root || cwd.startsWith(`${root}/`); }
    catch (error) { if (['ENOENT', 'EACCES', 'EPERM', 'ESRCH'].includes(error.code)) return false; throw error; }
  }).map(r => r.pid);
  const result = spawnExited('lsof', ['-a', '-d', 'cwd', '-Fpn'], { encoding: 'utf8', timeout: 5000, env: hermeticEnv() });
  assert.equal(result.error, undefined);
  assert.ok(result.status === 0 || result.status === 1, result.stderr);
  const ids = [];
  let pid;
  for (const line of result.stdout.split('\n')) {
    if (line.startsWith('p')) pid = Number(line.slice(1));
    if (line.startsWith('n') && (line.slice(1) === root || line.slice(1).startsWith(`${root}/`))) ids.push(pid);
  }
  return ids;
}
async function until(fn, ms, message) {
  for (const deadline = performance.now() + ms; performance.now() < deadline; await sleep(50)) {
    const value = fn(); if (value) return value;
  }
  assert.fail(typeof message === 'function' ? message() : message);
}

test('an interrupted drain or update-freeze test leaves no helper process', async t => {
  for (const [file, name, marker] of [
    ['drain.test.mjs', 'the concurrency cap:', 'agent-stub.mjs'],
    ['run-update-freeze.test.mjs', 'a worker outliving its group leader retains the freeze until the last member exits', 'leader.mjs'],
  ]) await t.test(file, async t => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-leak-')));
    // The outer test owns emergency cleanup too: a red regression must not itself leak.
    const known = new Set();
    t.after(async () => { await endPids([...known]); });
    const track = ownedProcesses(t, root);
    const env = hermeticEnv({ TMPDIR: root, TMP: root, TEMP: root, TEST_PROCESS_LEAK_RELEASE: join(root, 'release-interruption') });
    delete env.NODE_TEST_CONTEXT;
    const child = spawn(process.execPath, ['--test', `--test-name-pattern=${name}`, join(ROOT, 'tests', file)],
      { cwd: ROOT, env, detached: true, stdio: 'ignore' });
    track(child.pid);
    const ended = new Promise(resolve => child.once('exit', resolve));
    const relevant = () => {
      const rows = snapshot(), ids = new Set([...cwdPids(root, rows), ...rows.filter(r => r.command.includes(root) || known.has(r.pid) || r.pgid === child.pid).map(r => r.pid)]);
      let added;
      do { added = false; for (const r of rows) if (ids.has(r.ppid) && !ids.has(r.pid)) { ids.add(r.pid); added = true; } } while (added);
      for (const pid of ids) known.add(pid);
      return rows.filter(r => ids.has(r.pid));
    };
    await until(() => relevant().some(r => r.command.includes(marker)) && (file !== 'run-update-freeze.test.mjs' || readdirSync(root, { recursive: true }).some(f => f.endsWith('/worker'))), 30_000, `${file}: helper never started`);
    // Kill the test runner and its test-file worker; detached helpers survive this group signal.
    process.kill(-child.pid, 'SIGKILL');
    await ended;
    const start = performance.now();
    await until(() => relevant().length === 0, 10_000, () => `${file}: helpers survived SIGKILL: ${JSON.stringify(relevant())}`);
    t.diagnostic(`helper cleanup after SIGKILL: ${Math.round(performance.now() - start)} ms (10000 ms bound)`);
  });
});


test('a reused launcher PID still ends its helper', { timeout: 10_000 }, async t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-owner-')));
  const track = ownedProcesses(t, root);
  const owner = { ...testOwner(), started: 'an earlier process incarnation' };
  const module = pathToFileURL(join(ROOT, 'tests/helpers/test-owner.mjs')).href;
  const child = spawn(process.execPath, ['--input-type=module', '-e',
    `import { exitWithTestOwner } from ${JSON.stringify(module)}; exitWithTestOwner(${JSON.stringify(owner)}); setInterval(()=>{},1000);`],
  { detached: true, stdio: 'ignore', env: hermeticEnv() });
  track(child.pid);
  const ended = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
  assert.deepEqual(await ended, { code: 0, signal: null });
});

test('the maximum lifetime ends a helper even while its owner is alive', { timeout: 10_000 }, async t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-owner-')));
  const track = ownedProcesses(t, root);
  const module = pathToFileURL(join(ROOT, 'tests/helpers/test-owner.mjs')).href;
  const child = spawn(process.execPath, ['--input-type=module', '-e',
    `import { exitWithTestOwner } from ${JSON.stringify(module)}; exitWithTestOwner(${JSON.stringify(testOwner())}, { maxMs: 100, intervalMs: 50 }); setInterval(()=>{},1000);`],
  { detached: true, stdio: 'ignore', env: hermeticEnv() });
  track(child.pid);
  const ended = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
  assert.deepEqual(await ended, { code: 0, signal: null });
});
