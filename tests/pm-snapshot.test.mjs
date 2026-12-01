import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { collectPmSnapshot, renderPmStatus, renderProjectPulse } from '../lib/pm-snapshot.mjs';
import { collectOrbitInfo, renderOrbitInfo } from '../lib/pm-info.mjs';
import { pruneDecisions, readDecisions, readLastSession, recordDecision, scanIdeaNotes, writeLastSession } from '../lib/pm-notebook.mjs';

function makeRepoFixture(t) {
  const base = mkdtempSync(join(tmpdir(), 'orbit-pm-snap-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const origin = join(base, 'origin.git');
  const main = join(base, 'repo');
  const ideas = join(base, 'ideas');
  const wt = join(base, 'wt');
  mkdirSync(main, { recursive: true });
  mkdirSync(ideas, { recursive: true });
  mkdirSync(wt, { recursive: true });

  assert.equal(spawnExited('git', ['init', '--bare', '-b', 'main', origin], { encoding: 'utf8' }).status, 0); hermeticGit(origin);
  assert.equal(spawnExited('git', ['init', '-b', 'main', main], { encoding: 'utf8' }).status, 0); hermeticGit(main);
  assert.equal(spawnExited('git', ['-C', main, 'remote', 'add', 'origin', origin], { encoding: 'utf8' }).status, 0);

  mkdirSync(join(main, '.orbit'), { recursive: true });
  mkdirSync(join(main, 'backlog'), { recursive: true });
  mkdirSync(join(main, 'scripts'), { recursive: true });
  writeFileSync(join(main, 'scripts', 'backlog.sh'), '#!/bin/sh\nexec node "$ORBIT_OPS/backlog_cli.mjs" "$@"\n', { mode: 0o755 });
  writeFileSync(join(main, '.orbit', 'config.json'), JSON.stringify({
    orbit: 1,
    name: 'sample-app',
    description: 'Fixture project for PM tests',
    branches: { base: 'main', protected: ['main'] },
    paths: { worktrees: wt, ideas },
    backlog: { dir: 'backlog', cli: 'scripts/backlog.sh', operator: 'operator' },
  }, null, 2));

  writeFileSync(join(main, 'backlog', 'en-aaa111222333.md'), `---
id: EN-AAA111222333
title: Roll out checkout v2
type: EN
status: IN_PROGRESS
owner: agent
stream: implement
points: 3
depends_on: [NF-BBB111222333, NF-CCC111222333]
created: 2026-11-28
---

Umbrella for checkout v2.
- [NF-BBB111222333](nf-bbb111222333.md)
- [NF-CCC111222333](nf-ccc111222333.md)
`);
  writeFileSync(join(main, 'backlog', 'nf-bbb111222333.md'), `---
id: NF-BBB111222333
title: Add checkout schema
type: NF
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
created: 2026-11-28
---

Done schema task.
`);
  writeFileSync(join(main, 'backlog', 'nf-ccc111222333.md'), `---
id: NF-CCC111222333
title: Wire checkout API
type: NF
status: TODO
owner: agent
stream: implement
points: 3
depends_on: [NF-BBB111222333]
created: 2026-11-28
---

Ready API task.
`);

  assert.equal(spawnExited('git', ['-C', main, 'add', '.'], { encoding: 'utf8' }).status, 0);
  assert.equal(spawnExited('git', ['-C', main, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@localhost.invalid', 'commit', '-m', 'init fixture'], { encoding: 'utf8' }).status, 0);
  assert.equal(spawnExited('git', ['-C', main, 'push', '-u', 'origin', 'main'], { encoding: 'utf8' }).status, 0);
  const sha1 = spawnExited('git', ['-C', main, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).stdout.trim();

  // Make a second commit to exercise Since-Last-PM delta and tip-drift detection
  writeFileSync(join(main, 'README.md'), '# Sample App\n');
  assert.equal(spawnExited('git', ['-C', main, 'add', 'README.md'], { encoding: 'utf8' }).status, 0);
  assert.equal(spawnExited('git', ['-C', main, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@localhost.invalid', 'commit', '-m', 'add readme'], { encoding: 'utf8' }).status, 0);
  assert.equal(spawnExited('git', ['-C', main, 'push', 'origin', 'main'], { encoding: 'utf8' }).status, 0);

  const env = hermeticEnv({ ORBIT_STATE_DIR: join(base, 'state'), ORBIT_IDEAS: ideas, ORBIT_PM_START_SHA: sha1, OPS_PROCS: '' });
  return { base, main, ideas, wt, sha1, env };
}

test('pm-snapshot rolls up initiatives, ranked dispatch candidates, tip drift, and since-last-PM delta', async (t) => {
  const { main, ideas, sha1, env } = makeRepoFixture(t);
  writeFileSync(join(ideas, '2026-11-29-pricing.md'), '# Pricing rethink\n\nStatus: exploring\n\n## Idea\nExplore tiers.\n');
  recordDecision(ideas, 'Keep checkout v2 behind a feature flag');
  writeLastSession(main, { sha: sha1, at: new Date(Date.now() - 2 * 3_600_000).toISOString(), provider: 'claude' }, { env });
  const snap = await collectPmSnapshot(main, { env, offline: true, skipStatus: true });
  assert.equal(snap.project.name, 'sample-app');
  assert.equal(snap.initiatives.length, 1);
  assert.equal(snap.initiatives[0].id, 'EN-AAA111222333');
  assert.equal(snap.initiatives[0].membersTotal, 2);
  assert.equal(snap.initiatives[0].membersDone, 1);
  assert.equal(snap.nextDispatch[0].id, 'NF-CCC111222333');
  assert.equal(snap.tipDrift.moved, true);
  assert.equal(snap.tipDrift.commits.length, 1);
  assert.equal(snap.sinceLastPm.commits.length, 1);

  const rendered = renderPmStatus(snap);
  assert.match(rendered, /PM Status · sample-app/);
  assert.match(rendered, /EN-AAA111222333/);
  assert.match(rendered, /Tip moved \+1 commit/);

  const pulse = renderProjectPulse(snap, { ideasDir: ideas });
  assert.match(pulse, /Project Pulse \(sample-app/);
  assert.match(pulse, /Since last PM/);
  assert.match(pulse, /Keep checkout v2 behind a feature flag/);
  assert.match(pulse, /Pricing rethink \[exploring\]/);
});

test('pm-notebook caps DECISIONS.md and archives overflow cleanly without writing on read', (t) => {
  const base = mkdtempSync(join(tmpdir(), 'orbit-pm-nb-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const ideas = join(base, 'ideas');

  // Reading before anything exists creates no files
  const empty = readDecisions(ideas);
  assert.equal(empty.exists, false);
  assert.deepEqual(empty.entries, []);

  for (let i = 1; i <= 5; i++) recordDecision(ideas, `Decision ${i}`, { maxEntries: 3 });
  const capped = readDecisions(ideas, { maxLines: 10 });
  assert.equal(capped.exists, true);
  assert.equal(capped.entries.length, 3);
  assert.match(capped.entries[0], /Decision 3/);
  assert.match(capped.entries[2], /Decision 5/);
  assert.equal(pruneDecisions(ideas, { maxEntries: 3 }).pruned, 0);

  writeFileSync(join(ideas, '2026-10-01-old.md'), '# Old idea\n\nStatus: exploring\n');
  const scan = scanIdeaNotes(ideas, { now: Date.now() + 45 * 86_400_000, staleDays: 30 });
  assert.equal(scan.stale.length, 1);
  assert.equal(scan.stale[0].title, 'Old idea');
});

test('pm-info inspects Orbit deployment config, controls, and docs index', (t) => {
  const { main, env } = makeRepoFixture(t);
  const info = collectOrbitInfo(main, { env });
  assert.equal(info.project.name, 'sample-app');
  assert.equal(info.project.base, 'main');
  assert.equal(info.controls.landingAuthority, 'agents');
  assert.ok(info.docs.some((d) => d.name === 'AGENT-REFERENCE.md'));
  const text = renderOrbitInfo(info);
  assert.match(text, /Project:\s+sample-app/);
  assert.match(text, /Docs:/);
  assert.equal(readLastSession(main, { env }), null);
});

// Run the real fixture tests in a dispatched-session environment, excluding this
// wrapper by name so it cannot recursively launch itself.
test('PM fixtures ignore launcher ORBIT_STATE_DIR and leave its checkpoint untouched', (t) => {
  const state = mkdtempSync(join(tmpdir(), 'orbit-pm-launcher-'));
  t.after(() => rmSync(state, { recursive: true, force: true }));
  mkdirSync(join(state, 'pm'));
  const checkpoint = join(state, 'pm', 'last-session.json');
  const sentinel = JSON.stringify({ sha: 'abc1234', at: '2026-11-30T00:00:00.000Z', provider: 'claude' });
  writeFileSync(checkpoint, sentinel);
  const previous = process.env.ORBIT_STATE_DIR;
  t.after(() => {
    if (previous === undefined) delete process.env.ORBIT_STATE_DIR;
    else process.env.ORBIT_STATE_DIR = previous;
  });
  process.env.ORBIT_STATE_DIR = state;
  const result = spawnExited(process.execPath, [
    '--test', '--test-name-pattern=^(pm-snapshot rolls|pm-info inspects|pm-mint batch)',
    'tests/pm-snapshot.test.mjs', 'tests/pm-mint.test.mjs',
  ], { env: hermeticEnv({ ORBIT_STATE_DIR: process.env.ORBIT_STATE_DIR }), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(readFileSync(checkpoint, 'utf8'), sentinel);
  assert.deepEqual(readdirSync(join(state, 'pm')), ['last-session.json']);
});

test('pm-notebook returns null for malformed or unreadable fixture checkpoints', (t) => {
  const base = mkdtempSync(join(tmpdir(), 'orbit-pm-invalid-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const env = hermeticEnv({ ORBIT_STATE_DIR: join(base, 'state') });
  const file = join(env.ORBIT_STATE_DIR, 'pm', 'last-session.json');
  mkdirSync(join(env.ORBIT_STATE_DIR, 'pm'), { recursive: true });
  writeFileSync(file, '{broken json');
  assert.equal(readLastSession(base, { env }), null);
  rmSync(file);
  // A directory is deterministically unreadable as a JSON file, even as root.
  mkdirSync(file);
  assert.equal(readLastSession(base, { env }), null);
});
