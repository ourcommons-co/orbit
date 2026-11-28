import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { makeProject } from './project.mjs';
import { withoutOrbitEnv } from './ops-fixture.mjs';
import { spawnExited } from './child-status.mjs';
import { ownedProcesses } from './owned-processes.mjs';
import { readPs } from './probe.mjs';
import { checkFreezes, readFreezes } from '../../lib/freeze.mjs';

export async function until(predicate, message, timeout = 30_000) {
  const deadline = Date.now() + timeout;
  while (!predicate()) {
    assert.ok(Date.now() < deadline, message);
    await delay(20);
  }
}
export function fixture(t) {
  const root = makeProject(), home = join(root, 'home');
  const children = [];
  let track;
  // Capture ancestry before ending any supervisor: detached workers may not have published a record yet.
  t.after(() => {
    const snapshot = readPs(null, { fields: ['pid', 'ppid', 'pgid'], env: withoutOrbitEnv() });
    assert.equal(snapshot.state, 'alive', snapshot.detail);
    const rows = snapshot.rows.map(({ pid, ppid, pgid }) => [pid, ppid, pgid].map(Number));
    const ownGroup = rows.find(([pid]) => pid === process.pid)?.[2];
    assert.ok(ownGroup > 0, 'process snapshot did not name the fixture group');
    const descendants = new Set(children.map(child => child.pid).filter(Boolean));
    let added;
    do {
      added = false;
      for (const [pid, ppid] of rows) if (descendants.has(ppid) && !descendants.has(pid)) {
        descendants.add(pid); added = true;
      }
    } while (added);
    const groups = new Set(rows.filter(([pid]) => descendants.has(pid)).map(([, , pgid]) => pgid));
    for (const record of readFreezes({ home }).records) if (record.holder?.pgid) groups.add(record.holder.pgid);
    for (const pgid of groups) if (pgid > 0 && pgid !== ownGroup) track(pgid);
  });
  track = ownedProcesses(t, root);
  t.after(() => {
    for (const child of children) { child.stdout.destroy(); child.stderr.destroy(); }
  });
  mkdirSync(home);
  const env = { ...withoutOrbitEnv(), HOME: home, CHAIN_REPO_ROOT: root, CHAIN_RUNS_DIR: join(root, 'runs'), CHAIN_DRY_RELEASE_FILE: join(root, 'release') };
  const cli = (...args) => spawnExited(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 30_000 });
  const start = (...args) => {
    const child = spawn(process.execPath, args, { cwd: root, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    children.push(child);
    track(child.pid);
    let output = '';
    child.stdout.on('data', b => { output += b; }); child.stderr.on('data', b => { output += b; });
    const ended = new Promise((resolve, reject) => { child.once('error', reject); child.once('exit', (code, signal) => resolve({ code, signal })); });
    return { child, ended, output: () => output };
  };
  const gate = scope => checkFreezes({ home, scope, allProjects: true });
  return { root, home, env, cli, start, gate, track };
}

export async function groupRecord(home, timeout = 30_000) {
  let record;
  await until(() => (record = readFreezes({ home }).records.find(r => r.holder?.pgid)),
    'the freeze record never named its group', timeout);
  return record;
}
