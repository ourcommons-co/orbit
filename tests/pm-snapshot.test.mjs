import { spawn } from 'node:child_process';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { yoloWorld } from './helpers/yolo.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { collectPmSnapshot, readAllBuiltinTasks, renderPmStatus, renderProjectPulse } from '../lib/pm-snapshot.mjs';
import { judgeAll, readDrains } from '../ops/drain_view.mjs';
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

function customBacklogFixture(t, responses) {
  const fixture = makeRepoFixture(t);
  const configFile = join(fixture.main, '.orbit', 'config.json');
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  config.backlog.cli = 'scripts/custom.mjs';
  writeFileSync(configFile, JSON.stringify(config));
  writeFileSync(join(fixture.main, 'scripts/custom.mjs'), `
    const responses = ${JSON.stringify(responses)};
    const key = process.argv.slice(2).join(' ');
    if (!(key in responses)) { console.error('unsupported: ' + key); process.exit(1); }
    console.log(JSON.stringify(responses[key]));
  `);
  return fixture;
}

function endedCustomDrain(env, initiative) {
  const dir = join(env.ORBIT_STATE_DIR, 'drain', initiative.toLowerCase());
  mkdirSync(dir, { recursive: true });
  const ended = '2026-11-29T01:00:00Z';
  writeFileSync(join(dir, 'drain.json'), JSON.stringify({ initiative, ended }));
  writeFileSync(join(dir, 'report.json'), JSON.stringify({ ended, complete: false,
    counts: { landed: 0, failed: 0, blocked: 0, pending: 1 },
    landed: [], failed: [], blocked: [], pending: [{ id: 'NF-MISSING' }] }));
}

test('#108: unwraps { ok, data } across list, blockers, and unblockers', async (t) => {
  const rows = [
    { id: 'EN-CUSTOM', title: 'Custom initiative', status: 'IN_PROGRESS', depends_on: ['NF-CUSTOM'] },
    { id: 'NF-CUSTOM', title: 'Ready work', status: 'TODO', owner: 'agent' },
  ];
  const { main, env } = customBacklogFixture(t, {
    'list --json': { ok: true, data: rows },
    'blockers --json': { ok: true, data: [{ id: 'NF-BLOCKED' }] },
    'unblockers --json': { ok: true, data: [{ id: 'NF-CUSTOM', direct: ['NF-BLOCKED'] }] },
  });
  const snap = await collectPmSnapshot(main, { env, offline: true, skipStatus: true, skipWorktrees: true });
  assert.equal(snap.backlog.unavailable, undefined);
  assert.equal(snap.backlog.open, 2);
  assert.equal(snap.initiatives[0].id, 'EN-CUSTOM');
  assert.equal(snap.nextDispatch[0].id, 'NF-CUSTOM');
  assert.equal(snap.backlog.topUnblockers[0].count, 1);
});

test('#108: malformed array payloads are safe and explicit CLI failures are reported', async (t) => {
  for (const payload of [{ ok: true, data: {} }, null, { ok: false, error: 'backlog denied' }]) {
    const { main, env } = customBacklogFixture(t, {
      'list --json': payload, 'blockers --json': payload, 'unblockers --json': payload,
    });
    const snap = await collectPmSnapshot(main, { env, offline: true, skipStatus: true, skipWorktrees: true });
    if (payload?.ok === false) assert.match(snap.backlog.unavailable, /backlog denied/);
    else assert.equal(snap.backlog.open, 0);
  }
});

test('#109: custom closed and archived initiatives settle ended drains via list --all or show fallback', async (t) => {
  for (const mode of ['all', 'show', 'ignored-all']) {
    for (const closed of [{ status: 'DONE' }, { status: 'WONTFIX' }, { status: 'TODO', archived: true }]) {
      const open = [{ id: 'EN-OPEN', status: 'IN_PROGRESS' }];
      const row = { id: 'EN-CLOSED', ...closed };
      const responses = { 'list --json': open };
      if (mode === 'all') responses['list --all --json'] = { ok: true, data: [...open, row] };
      else {
        if (mode === 'ignored-all') responses['list --all --json'] = open;
        responses['show EN-CLOSED --json'] = { ok: true, data: row };
      }
      const { main, env } = customBacklogFixture(t, responses);
      endedCustomDrain(env, 'EN-CLOSED');
      endedCustomDrain(env, 'EN-OPEN');
      endedCustomDrain(env, 'EN-UNKNOWN');
      const snap = await collectPmSnapshot(main, { env, offline: true, skipStatus: true, skipWorktrees: true });
      assert.equal(snap.backlog.open, 1);
      assert.deepEqual(snap.drains.map(d => d.initiative).sort(), ['EN-OPEN', 'EN-UNKNOWN'], `${mode}: ${JSON.stringify(closed)}`);
    }
  }
});

test('#109: built-in DONE, WONTFIX, and archived initiatives settle ended drains', async (t) => {
  const { main, env } = makeRepoFixture(t);
  mkdirSync(join(main, 'backlog', 'archive'), { recursive: true });
  for (const [id, status, archived] of [['EN-DONE', 'DONE', false], ['EN-WONTFIX', 'WONTFIX', false], ['EN-ARCHIVED', 'TODO', true]]) {
    writeFileSync(join(main, 'backlog', ...(archived ? ['archive'] : []), `${id.toLowerCase()}.md`),
      `---\nid: ${id}\ntitle: Closed initiative\ntype: EN\nstatus: ${status}\n---\n`);
    endedCustomDrain(env, id);
  }
  endedCustomDrain(env, 'EN-AAA111222333');
  const snap = await collectPmSnapshot(main, { env, offline: true, skipStatus: true, skipWorktrees: true });
  assert.deepEqual(snap.drains.map(d => d.initiative), ['EN-AAA111222333']);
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

// BF-MX5UB2ZXDR6G: orbit pm status judged ended drains from report.json alone, so it listed drains HOME's DRAIN row
// (drainState over the backlog) already read complete: a closed initiative, or leftovers that landed since.
test('BF-MX5X08Z9PSOO: R5: pm status judges ended drains as HOME does: a closed initiative or landed leftovers are complete', async (t) => {
  const { main, env } = makeRepoFixture(t);
  writeFileSync(join(main, 'backlog', 'en-ddd111222333.md'), `---
id: EN-DDD111222333
title: Retired umbrella
type: EN
status: WONTFIX
owner: agent
stream: implement
points: 1
depends_on: []
created: 2026-11-28
---

Closed by the operator.
`);
  const ended = '2026-11-29T01:00:00Z';
  const drain = (id, initiative, report) => {
    const dir = join(env.ORBIT_STATE_DIR, 'drain', id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'drain.json'), JSON.stringify({ initiative, started: '2026-11-29T00:00:00Z', ended, ended_by: 'drained' }));
    writeFileSync(join(dir, 'report.json'), JSON.stringify({ ended, ended_by: 'drained', complete: false, ...report }));
  };
  const empty = { landed: [], failed: [], blocked: [], pending: [] };
  // The initiative is WONTFIX; its report still holds an unmerged pending mint.
  drain('en-ddd111222333', 'EN-DDD111222333', { ...empty, counts: { landed: 0, failed: 0, blocked: 0, pending: 1 },
    pending: [{ id: 'NF-ZZZ111222333', title: 'old pending mint' }] });
  // The open initiative's one failed leftover has landed since the drain ended.
  drain('en-aaa111222333', 'EN-AAA111222333', { ...empty, counts: { landed: 0, failed: 1, blocked: 0, pending: 0 },
    failed: [{ id: 'NF-BBB111222333', attempts: 2 }] });
  // A third drain ended with a failed task still open.
  drain('en-eee111222333', 'EN-EEE111222333', { ...empty, counts: { landed: 0, failed: 1, blocked: 0, pending: 0 },
    failed: [{ id: 'NF-CCC111222333', attempts: 2 }] });
  const question = { event: 'inbox', direction: 'from-worker', kind: 'help', task: 'T-Q', text: 'Review?' };
  writeFileSync(join(env.ORBIT_STATE_DIR, 'drain/en-eee111222333/log.jsonl'), JSON.stringify(question));
  const liveId = 'EN-LIVE';
  const child = spawn(process.execPath, ['-e', 'process.stdin.resume()', 'drain', liveId], { env, stdio: ['pipe', 'ignore', 'ignore'] });
  t.after(() => child.stdin.end());
  for (const [initiative, pid] of [[liveId, child.pid], ['EN-STALLED', null]]) {
    const dir = join(env.ORBIT_STATE_DIR, 'drain', initiative.toLowerCase());
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'drain.json'), JSON.stringify({ initiative, pid }));
    if (pid) writeFileSync(join(dir, 'log.jsonl'), JSON.stringify(question));
  }
  const snap = await collectPmSnapshot(main, { env, offline: true, skipStatus: true, skipWorktrees: true });
  const pmEnded = snap.drains.filter(d => d.state === 'ended');
  assert.deepEqual(pmEnded.map(d => [d.initiative, d.leftovers]),
    [['EN-EEE111222333', { failed: 1, blocked: 0, pending: 0 }]]);
  assert.deepEqual(snap.needsYou.filter(n => n.kind.startsWith('drain')).map(n => n.text).sort(),
    ['drain EN-LIVE T-Q asks (help): Review?', 'drain EN-STALLED stalled']);
  const home = await judgeAll(readDrains(env.ORBIT_STATE_DIR), () => readAllBuiltinTasks(main, 'backlog'), meta => meta?.pid === child.pid);
  assert.deepEqual(home.filter(({ state }) => state.word === 'ended').map(({ d }) => d.meta.initiative), pmEnded.map(d => d.initiative));
  assert.deepEqual(snap.drains.map(d => d.initiative).sort(), ['EN-EEE111222333', 'EN-LIVE', 'EN-STALLED']);
});

// An installed copy registered in a scratch HOME, with the shared advisory cache (plugin/lib/installed-behind.mjs)
// written as a refresh leaves it. The copy is a plain folder, not a git checkout: a reader that ran git would get no lag.
function installedLagFixture(base, stamp) {
  const home = join(base, 'home');
  const copy = join(base, 'installed-orbit');
  mkdirSync(home, { recursive: true });
  mkdirSync(copy, { recursive: true });
  writeFileSync(join(home, '.zshrc'), `# >>> orbit (install.sh manages this block) >>>\nexport ORBIT_HOME="${copy}"\n# <<< orbit <<<\n`);
  const real = realpathSync(copy);
  const file = join(home, '.cache', 'orbit', `installed-${createHash('sha256').update(real).digest('hex').slice(0, 24)}.json`);
  mkdirSync(join(file, '..'), { recursive: true });
  if (stamp !== undefined) writeFileSync(file, typeof stamp === 'string' ? stamp : JSON.stringify({ copy: real, remote: 'origin-url', ...stamp }));
  return home;
}

test('pm status reads the installed Orbit lag from the advisory cache into orbitUpdate and raises a medium needsYou', async (t) => {
  const { base, main, env } = makeRepoFixture(t);
  const now = Date.now();
  const home = installedLagFixture(base, { checkedAt: now - 60_000, behind: 2, blocked: false, branch: 'main', target: '2026.12.02-6', targetRef: 'refs/tags/2026.12.02-6' });
  const snap = await collectPmSnapshot(main, { env, home, now, offline: true, skipStatus: true });
  assert.deepEqual({ behind: snap.orbitUpdate.behind, target: snap.orbitUpdate.target, blocked: snap.orbitUpdate.blocked }, { behind: 2, target: '2026.12.02-6', blocked: false });
  const advisory = snap.needsYou.find((n) => n.kind === 'orbit-update');
  assert.equal(advisory.urgency, 'medium');
  assert.match(renderPmStatus(snap), /\[medium\] installed Orbit is 2 commit\(s\) behind version 2026\.12\.02-6: the operator runs orbit update/);
  assert.match(renderProjectPulse(snap), /Needs you: .*installed Orbit is 2 commit\(s\) behind version 2026\.12\.02-6/);

  // The pulse keeps the advisory even when four other items fill its Needs you line.
  const crowded = { ...snap, needsYou: [...Array.from({ length: 4 }, (_, i) => ({ urgency: 'high', kind: 'agent', text: `agent ${i} waiting` })), advisory] };
  assert.match(renderProjectPulse(crowded), /agent 3 waiting; installed Orbit is 2 commit\(s\) behind/);

  const blocked = installedLagFixture(join(base, 'b'), { checkedAt: now - 60_000, behind: 3, blocked: true, branch: 'main', target: null });
  const refused = await collectPmSnapshot(main, { env, home: blocked, now, offline: true, skipStatus: true });
  assert.match(renderPmStatus(refused), /installed Orbit is 3 commit\(s\) behind origin\/main: orbit update would refuse over local changes/);
});

test('pm status raises no update advisory when the installed copy is current or its cache is cold, stale or corrupt', async (t) => {
  const { base, main, env } = makeRepoFixture(t);
  const now = Date.now();
  const current = await collectPmSnapshot(main, { env, now, offline: true, skipStatus: true,
    home: installedLagFixture(join(base, 'current'), { checkedAt: now - 60_000, behind: 0, blocked: false, branch: 'main', target: '2026.12.02-6' }) });
  assert.equal(current.orbitUpdate.behind, 0);
  assert.equal(current.needsYou.some((n) => n.kind === 'orbit-update'), false);
  for (const [name, stamp] of [
    ['cold', undefined],
    ['stale', { checkedAt: now - 16 * 60_000, behind: 5, blocked: false, branch: 'main', target: '2026.12.02-6' }],
    ['corrupt', '{ not json'],
    ['nonsense', { checkedAt: now - 60_000, behind: -4, blocked: 'no' }],
  ]) {
    const snap = await collectPmSnapshot(main, { env, now, offline: true, skipStatus: true, home: installedLagFixture(join(base, name), stamp) });
    assert.equal(snap.orbitUpdate, null, name);
    assert.doesNotMatch(renderPmStatus(snap), /installed Orbit/, name);
  }
  const uninstalled = join(base, 'bare-home');
  mkdirSync(uninstalled, { recursive: true });
  assert.equal((await collectPmSnapshot(main, { env, now, home: uninstalled, offline: true, skipStatus: true })).orbitUpdate, null, 'no installed copy');
});

test('GitHub issue intake reports untracked issues, excludes open task and PR links, and retains closed-task issues', async (t) => {
  const { adoptFixture, withoutOrbitEnv } = await import('./helpers/ops-fixture.mjs');
  const { base, main } = makeRepoFixture(t);
  adoptFixture(main, { adapter: false, chain: false, extra: { backlog: { dir: 'backlog', cli: 'scripts/backlog.sh' } } });
  const issues = [12, 13, 14, 15, 16, 17].map(number => ({ number, title: `Issue ${number}`, labels: [], createdAt: '2026-12-01T00:00:00Z', url: `https://github.com/example/app/issues/${number}` }));
  const task = join(main, 'backlog', 'nf-ccc111222333.md');
  writeFileSync(task, readFileSync(task, 'utf8') + '\nCloses #12\nReferences #160\nhttps://github.com/other/app/issues/16\nhttps://github.com/example/app/issues/160\n');
  const closed = join(main, 'backlog', 'nf-bbb111222333.md');
  writeFileSync(closed, readFileSync(closed, 'utf8') + '\nCloses #14\n');
  const bin = join(base, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'gh'), `#!${process.execPath}
const args = process.argv.slice(2);
if (args[0] === 'issue') console.log(${JSON.stringify(JSON.stringify(issues))});
else if (args.includes('title,body,closingIssuesReferences')) console.log(${JSON.stringify(JSON.stringify([{ body: 'Tracks [#17]', closingIssuesReferences: [{ url: issues[1].url }] }]))});
else console.log('[]');
`, { mode: 0o755 });
  const env = { ...withoutOrbitEnv(), HOME: base, PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin`, ORBIT_STATE_DIR: join(base, 'state'), OPS_PROCS: '' };
  const snap = await collectPmSnapshot(main, { main, env, home: base, skipWorktrees: true });
  assert.deepEqual(snap.issues, issues);
  assert.deepEqual(snap.needsYou.filter(n => n.kind === 'github-issues'), [{ urgency: 'low', kind: 'github-issues', text: '3 open GitHub issue(s) need intake: #14, #15, #16' }]);
  assert.match(renderProjectPulse(snap), /GitHub issues: 6 open/);
  assert.match(renderPmStatus(snap), /#15 Issue 15/);
  const cli = spawnExited(process.execPath, [join(import.meta.dirname, '../ops/pm.mjs'), 'status', '--json'], { cwd: main, env, encoding: 'utf8', timeout: 30000 });
  assert.equal(cli.status, 0, cli.stderr);
  const printed = JSON.parse(cli.stdout);
  assert.deepEqual(printed.issues, issues);
  assert.match(printed.needsYou.find(n => n.kind === 'github-issues').text, /#14, #15, #16/);
});

test('GitHub issues skip offline and local-only reads, and report failed or malformed gh responses', async (t) => {
  const { base, main, env } = makeRepoFixture(t);
  const options = { main, env: { ...env, HOME: base }, home: base, skipWorktrees: true };
  for (const mode of [{ offline: true }, { skipStatus: true }]) {
    const snap = await collectPmSnapshot(main, { ...options, ...mode, gh: () => { throw new Error('unexpected network'); } });
    assert.match(snap.issues.unavailable, /offline/);
    assert.equal(snap.needsYou.some(n => n.kind === 'github-issues'), false);
    assert.doesNotMatch(renderProjectPulse(snap), /GitHub issues:/);
  }
  // Stub only the GitHub process boundary; the collector and renderers remain real.
  for (const response of [
    { status: 1, stderr: 'issues are disabled' },
    { status: null, error: new Error('spawnSync gh ETIMEDOUT') },
    { status: 0, stdout: 'not json' },
    { status: 0, stdout: '{}' },
    { status: 0, stdout: '[{"title":"missing number"}]' },
  ]) {
    const snap = await collectPmSnapshot(main, { ...options, gh: (_cmd, _args, opts) => {
      assert.equal(opts.timeout, 8000);
      return response;
    } });
    assert.equal(typeof snap.issues.unavailable, 'string');
    assert.match(renderPmStatus(snap), /Open GitHub issues:\n  unavailable/);
    assert.equal(snap.needsYou.some(n => n.kind === 'github-issues'), false);
  }
  const empty = await collectPmSnapshot(main, { ...options, gh: () => ({ status: 0, stdout: '[]' }) });
  assert.deepEqual(empty.issues, []);
  assert.doesNotMatch(renderProjectPulse(empty), /GitHub issues:/);
  const issue = { number: 9, title: 'Needs review', url: 'https://github.com/example/app/issues/9' };
  const partial = await collectPmSnapshot(main, { ...options, gh: (_cmd, args) => args[0] === 'issue'
    ? { status: 0, stdout: JSON.stringify([issue]) } : { status: 1, stderr: 'PR query failed' } });
  assert.deepEqual(partial.issues, [issue]);
  assert.match(partial.needsYou.find(n => n.kind === 'github-issues').text, /PR issue links unavailable; verify before minting/);
});


test('EN-MX8E8MBFNQLP: pm status shows the migration policy the runtime uses', (t) => {
  const w = yoloWorld(t);
  for (const [yolo, policy] of [[{}, 'additive'], [{ migrations: 'destructive-staging' }, 'destructive-staging'], [null, 'none']]) {
    adoptFixture(w.main, { backlog: false, chain: false, adapter: false, extra: yolo ? { yolo } : {} });
    const r = spawnExited(process.execPath, [join(import.meta.dirname, '../ops/pm.mjs'), 'orbit-info', '--json'], {
      cwd: w.main, env: withoutOrbitEnv(hermeticEnv(w.env)), encoding: 'utf8', timeout: 30000,
    });
    assert.equal(r.status, 0, r.stderr);
    const info = JSON.parse(r.stdout);
    assert.equal(info.controls.yoloMigrations, policy);
  }
});
