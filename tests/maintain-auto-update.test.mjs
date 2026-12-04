// Drive the machine's real maintenance command and update transaction against its own remote and HOME.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { LONG_BLOCK_MS, processHolder, setFreeze } from '../lib/freeze.mjs';
import { newChangelogBullets } from '../lib/update-notice.mjs';
import { installedFixture } from './helpers/installed-fixture.mjs';
import { copyUpdateRuntime } from './helpers/update-runtime.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const old = '2026.01.02-1', newer = '2026.01.02-2', newest = '2026.01.02-3';
const existing = '# Changelog\n\n## [Unreleased]\n\n- Existing change.\n';
const first = '- First new change.\n  Its second line.', second = '- Another "quoted" change.';
const orbitCLI = join(import.meta.dirname, '../bin/orbit');

function machine(t, { optedIn = true } = {}) {
  const { home, base, other, copy, git, env } = installedFixture(t, 'main');
  const state = join(home, '.config/orbit/maintain'), bin = join(base, 'bin');
  mkdirSync(state, { recursive: true });
  writeFileSync(join(state, 'schedule.json'), JSON.stringify({ cadence: 'quarter-hourly' }));
  if (optedIn) writeFileSync(join(state, 'auto-update.json'), JSON.stringify({ version: 1, enabled: true, cadence: '6h' }));
  mkdirSync(bin);
  env.PATH = `${bin}:${dirname(process.execPath)}:${env.PATH}`;
  env.ORBIT_TOOLS = 'off';
  env.ORBIT_TMUTIL = '/usr/bin/true';
  const stub = (name, body) => writeFileSync(join(bin, name), body, { mode: 0o755 });
  for (const cmd of ['claude', 'npm']) stub(cmd, '#!/bin/sh\nexit 0\n');
  const notices = join(home, 'notices.jsonl');
  const notifier = process.platform === 'darwin' ? 'osascript' : 'notify-send';
  stub(notifier, `#!${process.execPath}\nrequire('fs').appendFileSync(${JSON.stringify(notices)}, JSON.stringify(process.argv.at(-1)) + '\\n');\nprocess.exit(Number(process.env.NOTICE_EXIT || 0));`);

  // The release commits carry a real CLI and changelog. The remaining unchanged runtime is local to this fixture.
  mkdirSync(join(other, 'bin'));
  copyFileSync(orbitCLI, join(other, 'bin/orbit'));
  function release(version, changelog) {
    writeFileSync(join(other, 'CHANGELOG.md'), changelog);
    git(other, 'add', 'bin/orbit', 'CHANGELOG.md');
    git(other, 'commit', '-qm', version);
    const commit = git(other, 'rev-parse', 'HEAD');
    git(other, 'tag', '-a', version, '-m', JSON.stringify({ schema: 'orbit-version/1', checks: 'green', commit }));
    git(other, 'push', '-q', '--follow-tags', 'origin', 'main');
    return commit;
  }
  const before = release(old, existing);
  git(copy, 'pull', '-q', '--ff-only');
  copyUpdateRuntime(copy);
  function tick() {
    const r = spawnExited('bash', [join(copy, 'bin/orbit'), 'maintain', '--tick', '--json'], { cwd: home, env, encoding: 'utf8', timeout: 90_000 });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout).auto_update;
  }
  return { home, other, copy, git, env, state, before, release, tick, head: () => git(copy, 'rev-parse', 'HEAD'),
    notices: () => existsSync(notices) ? readFileSync(notices, 'utf8').trimEnd().split('\n').map(JSON.parse) : [] };
}

test('new changelog bullets keep wrapped entries across compiled sections and omit existing entries', () => {
  assert.equal(newChangelogBullets(existing, existing + first + '\n\n### Fixed\n\n' + second), first + '\n' + second);
});

test('opted in, a tick updates to the newest eligible version and notifies with both versions and all new changelog bullets', t => {
  const f = machine(t);
  f.release(newer, existing + first);
  const target = f.release(newest, existing + first + '\n\n' + second);
  f.git(f.other, 'commit', '-q', '--allow-empty', '-m', 'untagged main');
  f.git(f.other, 'push', '-q', 'origin', 'main');
  assert.equal(f.tick().rc, 0);
  assert.equal(f.head(), target);
  assert.deepEqual(f.notices(), [`Orbit updated from ${old} to ${newest}.\n${first}\n${second}`]);
  assert.equal(f.tick().skipped, 'not-due');
  assert.equal(f.notices().length, 1);
});

test('a run freeze holds the checkout and names the holder once past the long-block limit', t => {
  const f = machine(t);
  f.release(newer, existing + first);
  const { pid, started_at } = processHolder(process.pid);
  const freeze = setFreeze({ home: f.home, env: f.env, owner: 'agent', scope: 'update', reason: 'run r-17',
    holder: { pid, started_at }, holder_bound: true });
  assert.equal(f.tick().blocked, true);
  assert.equal(f.head(), f.before);
  assert.deepEqual(f.notices(), []);
  // This same real holder started blocking more than a day ago.
  const file = join(f.home, '.config/orbit/freezes.json');
  const store = JSON.parse(readFileSync(file, 'utf8'));
  store.records[0].created_at = new Date(Date.now() - LONG_BLOCK_MS - 60_000).toISOString();
  writeFileSync(file, JSON.stringify(store));
  assert.equal(f.tick().recorded, 'long-block');
  const [message] = f.notices();
  for (const detail of [freeze.id, `pid ${pid}`, 'run r-17']) assert.ok(message.includes(detail), message);
  assert.equal(f.tick().recorded, null);
  assert.equal(f.notices().length, 1);
  assert.equal(f.head(), f.before);
});

for (const reason of ['revoked', 'reverted']) test(`an eligible installed version stays put when the newer tag is ${reason}`, t => {
  const f = machine(t);
  const candidate = f.release(newer, existing + first);
  if (reason === 'revoked') {
    f.git(f.other, 'tag', '-a', `revoked/${newer}`, '-m', 'Revoked', candidate);
    f.git(f.other, 'push', '-q', 'origin', `refs/tags/revoked/${newer}`);
  } else {
    f.git(f.other, 'revert', '--no-edit', candidate);
    f.git(f.other, 'push', '-q', 'origin', 'main');
  }
  assert.equal(f.tick().rc, 0);
  assert.equal(f.head(), f.before);
  assert.deepEqual(f.notices(), []);
});

test('a local tracked edit refuses the update and survives the tick', t => {
  const f = machine(t);
  f.release(newer, existing + first);
  writeFileSync(join(f.copy, 'tool'), 'local edit');
  const out = f.tick();
  assert.equal(out.rc, 1);
  assert.match(out.result, /uncommitted changes/);
  assert.equal(f.head(), f.before);
  assert.equal(readFileSync(join(f.copy, 'tool'), 'utf8'), 'local edit');
  assert.deepEqual(f.notices(), []);
});

test('a failed health check restores the installed version and sends the rollback result', t => {
  const f = machine(t);
  const cli = join(f.other, 'bin/orbit');
  writeFileSync(cli, readFileSync(cli, 'utf8').replace('set -uo pipefail', '[[ $1 == version ]] && exit 1\nset -uo pipefail'));
  f.release(newer, existing + first);
  const out = f.tick();
  assert.equal(out.rc, 1);
  assert.match(out.result, /FAIL health/);
  assert.equal(f.head(), f.before);
  const [message] = f.notices();
  assert.match(message, /failed its health check/);
  assert.ok(message.includes(`Rolled back to ${old}`), message);
});

test('a notifier that exits unsuccessfully leaves the activated version and success intact', t => {
  const f = machine(t);
  const target = f.release(newer, existing + first);
  f.env.NOTICE_EXIT = '1';
  assert.equal(f.tick().rc, 0);
  assert.equal(f.head(), target);
  assert.ok(f.notices()[0].includes(newer));
});

test('a live-work record without a freeze permits the update, including when a project needs manual attention', t => {
  const f = machine(t);
  const target = f.release(newer, existing + first);
  const project = join(f.home, 'project'), drain = join(project, '.orbit/drain/active');
  mkdirSync(drain, { recursive: true });
  writeFileSync(join(drain, 'drain.json'), '{}');
  writeFileSync(join(f.home, '.config/orbit/projects'), project + '\n');
  assert.equal(f.tick().rc, 3);
  assert.equal(f.head(), target);
  assert.ok(f.notices()[0].includes(newer));
  assert.equal(f.tick().skipped, 'not-due');
});

test('a scheduled machine without the auto-update opt-in keeps its version and sends no notice', t => {
  const f = machine(t, { optedIn: false });
  f.release(newer, existing + first);
  assert.equal(f.tick(), undefined);
  assert.equal(f.head(), f.before);
  assert.deepEqual(f.notices(), []);
});
