// OS boundary only: the production controller, supervisor and socket protocol run
// unchanged. Real detached supervisors/children never invoke macOS power tools.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { readPs, readParsed, publish } from './probe.mjs';
import { endGroups, endPids } from './owned-processes.mjs';
import { hermeticGit } from './hermetic-git.mjs';
import { macSystem, main, parseProcesses, stateDir } from '../../ops/keep_awake.mjs';
import { status } from '../../ops/keep_awake.mjs';
import { withoutOrbitEnv } from './ops-fixture.mjs';
import { spawnExited } from './child-status.mjs';

const SELF = fileURLToPath(import.meta.url);
export const read = file => readParsed(file);
export async function until(fn, message = 'barrier', ms = 10000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const value = fn(); if (value) return value; await sleep(20); }
  throw new Error(`timed out: ${message}`);
}
export function fixtureSystem(home) {
  const flags = () => read(join(home, 'flags.json')) || {};
  const env = { ...withoutOrbitEnv(), HOME: home, AWAKE_FIXTURE_HOME: home };
  return { ...macSystem(), platform: flags().platform || 'darwin', home, host: 'fixture-host',
    boot: () => { if (flags().bootError) throw new Error('boot inspection refused'); return flags().boot || 'fixture-boot-identity'; },
    processes: () => {
      if (flags().inspectError) throw new Error('process inspection refused');
      const r = readPs(null, { fields: ['pid', 'uid', 'stat', 'lstart'], env: { ...env, TZ: 'UTC' } });
      if (r.state !== 'alive') throw new Error(r.detail);
      return parseProcesses(r.rows.map(p => `${p.pid} ${p.uid} ${p.stat} ${p.lstart}`).join('\n')).map(p => p.pid === flags().reusePid ? { ...p, identity: 'reused process' } : p);
    },
    assertion: pid => {
      if (flags().powerError) throw new Error('power inspection refused');
      return !flags().holdReady && !flags().noAssertion && existsSync(join(home, `${pid}.ready`));
    },
    start: () => {
      writeFileSync(join(home, 'start-called'), 'yes');
      if (flags().missing) return spawn(join(home, 'missing-caffeinate'), [], { stdio: 'ignore' });
      const child = spawn(process.execPath, [SELF, 'child', String(process.pid), home], { cwd: '/', stdio: 'ignore', env });
      writeFileSync(join(home, `${child.pid}.child`), String(process.pid));
      return child;
    },
    stop: child => {
      writeFileSync(join(home, 'stop-called'), String(child.pid));
      if (flags().stopError) { child.emit('error', new Error('stop refused')); return false; }
      if (flags().holdStop) return true;
      return child.kill('SIGTERM');
    },
    launch: id => {
      if (flags().launchError) throw new Error('launch refused');
      const mode = flags().launchMode || '--serve';
      const child = spawn(mode === 'missing' ? join(home, 'missing-supervisor') : process.execPath, [SELF, mode, id, home], { cwd: '/', detached: true, stdio: 'ignore', env });
      if (child.pid) writeFileSync(join(home, `${child.pid}.supervisor`), 'owned by test');
      child.on('error', () => {}); child.unref(); return child;
    },
  };
}
export function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'keep-awake-')), home = join(root, 'home'); mkdirSync(home);
  const repo = join(root, 'repo'), other = join(root, 'other'); mkdirSync(repo); mkdirSync(other);
  writeFileSync(join(repo, 'sentinel'), 'unchanged'); writeFileSync(join(other, 'sentinel'), 'unchanged');
  const env = { ...withoutOrbitEnv(), HOME: home, AWAKE_FIXTURE_HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  for (const cwd of [repo, other]) {
    const git = spawnExited('git', ['init', '-q'], { cwd, env, encoding: 'utf8' }); hermeticGit(cwd, { env });
    assert.equal(git.status, 0, git.stderr);
  }
  const system = fixtureSystem(home), dir = stateDir(system);
  const record = () => read(join(dir, 'state.json'));
  const flags = value => publish(join(home, 'flags.json'), JSON.stringify(value));
  const call = (action, cwd = repo) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SELF, action], { cwd, env });
    let stdout = '', stderr = '';
    child.stdout.on('data', s => stdout += s); child.stderr.on('data', s => stderr += s);
    child.on('error', reject); child.on('close', code => { try { assert.equal(code, 0, stderr); resolve(JSON.parse(stdout)); } catch(e) { reject(e); } });
  });
  t.after(async () => {
    flags({});
    const names = readdirSync(home).filter(n => /\.(supervisor|child)$/.test(n));
    const pids = names.map(n => Number(n.split('.')[0]));
    if (pids.length) {
      const owned = ids => {
        if (!ids.length) return [];
        const reading = readPs(ids, { fields: ['pid', 'command'] });
        assert.notEqual(reading.state, 'unknown', reading.detail);
        return reading.rows.filter(p => p.command.includes(SELF) && p.command.includes(home)).map(p => Number(p.pid));
      };
      await endGroups(owned(names.filter(n => n.endsWith('.supervisor')).map(n => Number(n.split('.')[0]))));
      await endPids(owned(pids));
    }
    rmSync(root, { recursive: true, force: true });
  });
  return { root, home, dir, repo, other, env, system, record, flags, call, runner: SELF };
}
if (process.argv[1] && resolve(process.argv[1]) === SELF) {
  const home = process.env.AWAKE_FIXTURE_HOME;
  if (process.argv[2] === 'exit') {
    process.exit(0);
  } else if (process.argv[2] === 'hold') {
    setInterval(() => {}, 1000);
  } else if (process.argv[2] === 'child') {
    const parent = Number(process.argv[3]);
    if (read(join(home, 'flags.json'))?.earlyExit) process.exit(3);
    writeFileSync(join(home, `${process.pid}.ready`), 'assertion boundary ready');
    setInterval(() => {
      // Emulate caffeinate -w at the OS boundary, including forced supervisor exit.
      if (process.ppid !== parent || existsSync(join(home, 'exit-child'))) process.exit(0);
    }, 20);
  } else if (process.argv[2] === 'local') {
    const { main: localMain, collectKeepAwake } = await import('../../ops/for_you.mjs');
    await collectKeepAwake(process.argv[3], { system: fixtureSystem(home) });
    localMain(process.argv.slice(2));
  } else if (process.argv[2] === 'pane') {
    const { pane } = await import('../../ops/keep_awake_view.mjs');
    process.stdout.write(pane(await status({ system: fixtureSystem(home) })));
  } else await main(process.argv.slice(2), { system: fixtureSystem(home), startupMs: read(join(home, 'flags.json'))?.holdReady ? 10000 : read(join(home, 'flags.json'))?.noAssertion ? 600 : 3000, stopMs: 3000 });
}
