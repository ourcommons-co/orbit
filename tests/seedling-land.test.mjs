import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { exited, spawnExited } from './helpers/child-status.mjs';
import { endGroups } from './helpers/owned-processes.mjs';
import { landPullRequest } from '../lib/backlog-land.mjs';

const CLI = join(import.meta.dirname, '../ops/seedling_land.mjs');
const TASK_ID = 'NF-123456789ABC';
const TITLE = 'Mint a task with `ticks`, $dollars and a quote "';
const task = (id = TASK_ID, title = TITLE) => `---\nid: ${id}\ntitle: ${JSON.stringify(title)}\nstatus: TODO\nowner: agent\nstream: implement\npoints: 1\ndepends_on: []\n---\n\nA minted task.\n`;

function fixture(t, { yolo = true, required = true, checks = 'pass', method = 'merge', pr = null, seeded = false, authority = 'agents', backlogSymlink = false } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'seedling-land-')));
  const cleanup = [], stateDirs = new Set();
  t.after(async () => {
    for (const finish of cleanup.reverse()) await finish();
    for (const dir of stateDirs) {
      const status = landingStatus({ main }, dir);
      if (status?.worktree === worktree && Number.isSafeInteger(status.pid) && status.pid > 0) await endGroups([status.pid]);
    }
    rmSync(root, { recursive: true, force: true });
  });
  const home = join(root, 'home'), main = join(home, 'project'), worktree = join(home, "mint tree's"), bin = join(root, 'bin');
  stateDirs.add(join(main, '.orbit'));
  for (const p of [home, main, bin]) mkdirSync(p, { recursive: true });
  const origin = join(root, 'origin.git'), log = join(root, 'gh.jsonl'), state = join(root, 'gh-state.json');
  const note = join(home, "ideas/a seedling's note.md");
  mkdirSync(dirname(note), { recursive: true }); writeFileSync(note, '# Idea\n');
  const env = { ...withoutOrbitEnv(), HOME: home, XDG_CONFIG_HOME: join(home, '.config'),
    PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), // path-allow: git runs scratch repository landing and hooks while gh is stubbed
    GIT_CONFIG_NOSYSTEM: '1', GH_LOG: log, GH_STATE: state,
    LAND_READY: join(root, 'ready'), LAND_RELEASE: join(root, 'release') };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n name = Fixture\n email = fixture@example.invalid\n');
  const git = (...argv) => {
    const r = spawnExited('git', argv, { cwd: main, env, encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${argv.join(' ')}: ${r.stderr}`);
    return r.stdout.trimEnd();
  };
  const config = adoptFixture(main, { base: 'staging', adapter: false, chain: false, extra: {
    backlog: { dir: 'docs/backlog', cli: 'ops/backlog_cli.mjs', operator: 'operator' }, yolo: { migrations: 'none' }, landing: { authority },
  } });
  mkdirSync(join(main, 'ops')); writeFileSync(join(main, 'ops/backlog_cli.mjs'), '// builtin marker\n');
  writeFileSync(join(main, 'docs/backlog/.keep'), '');
  writeFileSync(join(main, 'outside.txt'), 'base\n');
  if (seeded) {
    const seeds = { 'base-edit': '111111111111', 'base-delete': '222222222222', 'own-edit': '333333333333', 'own-delete': '444444444444' };
    for (const [name, suffix] of Object.entries(seeds)) writeFileSync(join(main, 'docs/backlog', `${name}.md`), task(`NF-${suffix}`, name));
  }
  if (backlogSymlink) {
    renameSync(join(main, 'docs/backlog'), join(main, 'docs/tasks'));
    symlinkSync('tasks', join(main, 'docs/backlog'));
  }
  git('init', '-q', '-b', 'staging'); hermeticGit(main); git('add', '.'); git('commit', '-qm', 'base');
  git('init', '-q', '--bare', origin); hermeticGit(origin); git('remote', 'add', 'origin', origin); git('push', '-qu', 'origin', 'staging');
  const branch = 'chore/mint-brainstorm-fixture';
  git('worktree', 'add', '-qb', branch, worktree, 'origin/staging');
  if (yolo) {
    mkdirSync(join(env.XDG_CONFIG_HOME, 'orbit'), { recursive: true });
    writeFileSync(join(env.XDG_CONFIG_HOME, 'orbit/yolo.json'), JSON.stringify({ [main]: { since: '2026-10-15' } }));
  }
  const settings = { required, checks, method, pr, queue: false };
  const set = (updates) => { Object.assign(settings, updates); writeFileSync(state, JSON.stringify(settings)); };
  set({});
  writeFileSync(join(bin, 'gh'), `#!${process.execPath}
const fs = require('fs');
const a = process.argv.slice(2), s = JSON.parse(fs.readFileSync(process.env.GH_STATE, 'utf8'));
const body = a.includes('--body-file') ? fs.readFileSync(a[a.indexOf('--body-file') + 1] === '-' ? 0 : a[a.indexOf('--body-file') + 1], 'utf8') : null;
fs.appendFileSync(process.env.GH_LOG, JSON.stringify({ argv: a, cwd: process.cwd(), body }) + '\\n');
const out = x => console.log(JSON.stringify(x));
const save = () => { fs.writeFileSync(process.env.GH_STATE + '.tmp', JSON.stringify(s)); fs.renameSync(process.env.GH_STATE + '.tmp', process.env.GH_STATE); };
const pause = () => {
  fs.writeFileSync(process.env.LAND_READY, String(process.pid));
  const deadline = Date.now() + 20000;
  while (!fs.existsSync(process.env.LAND_RELEASE)) {
    if (Date.now() > deadline) { console.error('fixture barrier timed out'); process.exit(98); }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
  }
};
if (s.pause === a.slice(0, 2).join(' ') || (s.pause === 'watch' && a.includes('--watch'))) pause();
if (s.error === a.slice(0, 2).join(' ')) { console.error('GitHub unavailable'); process.exit(1); }
if (a[0] === 'pr' && a[1] === 'list') out(s.pr ? [s.pr] : []);
else if (a[0] === 'pr' && a[1] === 'create') { s.pr = { number: 42, state: 'OPEN', baseRefName: 'staging', url: 'https://example.invalid/pull/42' }; save(); console.log(s.pr.url); }
else if (a[0] === 'pr' && a[1] === 'edit') { if (a.includes('--add-label')) { s.label = a[a.indexOf('--add-label') + 1]; save(); } }
else if (a[0] === 'pr' && a[1] === 'comment') { s.pin = a[a.indexOf('--body') + 1]; save(); }
else if (a[0] === 'pr' && a[1] === 'view') out(s.pr);
else if (a[0] === 'repo' && a[1] === 'view') out({ nameWithOwner: 'fixture/project', mergeCommitAllowed: s.method === 'merge', squashMergeAllowed: s.method === 'squash', rebaseMergeAllowed: s.method === 'rebase' });
else if (a[0] === 'api') out([...(s.queue ? [{ type: 'merge_queue' }] : []), ...(s.requiredRule ? [{ type: 'required_status_checks', parameters: { required_status_checks: [{ context: 'ci-ok', integration_id: 1 }] } }] : [])]);
else if (a[0] === 'pr' && a[1] === 'checks') {
  if (a.includes('--watch')) { console.log('watching checks'); if (s.checks === 'fail') console.error('ci-ok failed'); process.exit(s.checks === 'fail' ? 1 : 0); }
  if (a.includes('--required') && (!s.required || s.reported === false)) { console.error("no " + (s.noChecks ? '' : 'required ') + "checks reported on the 'chore/mint-brainstorm-fixture' branch"); process.exit(1); }
  const rows = a.includes('--required') ? (s.required ? [{ name: 'ci-ok', bucket: 'pending' }] : []) : (s.checks === 'empty' ? [] : [{ name: 'ci-ok', bucket: s.checks }]);
  if (!a.includes('--required') && s.skips) rows.push({ name: 'not-applicable', bucket: 'skipping' });
  out(rows); process.exit(rows.some(x => x.bucket === 'pending') ? 8 : rows.some(x => x.bucket === 'fail') ? 1 : 0);
} else if (a[0] === 'pr' && a[1] === 'merge') {
  if (!a.includes('--repo')) { console.error('failed to run git: base already used by worktree (gh 2.96 local deletion)'); process.exit(1); }
  s.pr.state = a.includes('--auto') ? 'OPEN' : 'MERGED'; s.pr.mergeQueued = a.includes('--auto');
  save();
}
else { console.error('Unexpected gh: ' + a.join(' ')); process.exit(99); }
`);
  chmodSync(join(bin, 'gh'), 0o755);
  const mint = (id = TASK_ID, title = TITLE) => {
    const file = join(worktree, config.backlog.dir, `${id.toLowerCase()}.md`);
    writeFileSync(file, task(id, title)); return file;
  };
  const run = (input = '', extraEnv = {}) => {
    if (extraEnv.ORBIT_STATE_DIR) stateDirs.add(extraEnv.ORBIT_STATE_DIR);
    return spawnExited(process.execPath, [CLI, '--main', main, '--worktree', worktree, '--base', 'staging', '--note', note],
      { cwd: main, env: { ...env, ...extraEnv }, encoding: 'utf8', input, timeout: 20000 });
  };
  const calls = () => existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : []; // safety-allow: callers wait for the CLI or the worker's terminal status before reading completed gh calls
  const snapshot = () => ({ head: git('-C', worktree, 'rev-parse', 'HEAD'), index: git('-C', worktree, 'diff', '--cached', '--binary'), diff: git('-C', worktree, 'diff', '--binary'), status: git('-C', worktree, 'status', '--porcelain=v1', '-uall') });
  const remote = () => JSON.parse(readFileSync(state, 'utf8'));
  return { root, home, main, worktree, origin, branch, note, env, git, mint, run, calls, set, snapshot, remote, cleanup };
}
const ghCalls = (fx, verb) => fx.calls().filter(c => c.argv.slice(0, 2).join(' ') === verb);
const ok = r => assert.equal(exited(r).status, 0, r.stderr + r.stdout);

test('landing through a backlog symlink publishes new and tracked target tasks', t => {
  const fx = fixture(t, { backlogSymlink: true, seeded: true });
  fx.mint();
  const edited = task('NF-333333333333', 'edited through alias');
  writeFileSync(join(fx.worktree, 'docs/backlog/own-edit.md'), edited);
  const r = fx.run(); ok(r);
  assert.match(r.stdout, /landing 2 tasks/);
  const ref = `refs/heads/${fx.branch}`;
  const pushed = fx.git('--git-dir', fx.origin, 'rev-parse', ref);
  assert.equal(pushed, fx.snapshot().head);
  assert.deepEqual(fx.git('--git-dir', fx.origin, 'diff-tree', '--no-commit-id', '--name-only', '-r', pushed).split('\n').sort(),
    ['docs/tasks/nf-123456789abc.md', 'docs/tasks/own-edit.md']);
  for (const [file, text] of [['nf-123456789abc.md', task()], ['own-edit.md', edited]]) {
    assert.equal(fx.git('--git-dir', fx.origin, 'show', `${pushed}:docs/tasks/${file}`), text.trimEnd());
  }
  const create = ghCalls(fx, 'pr create')[0];
  for (const id of [TASK_ID, 'NF-333333333333']) assert.ok(create.body.includes(id), create.body);
  assert.equal(fx.git('-C', fx.worktree, 'status', '--porcelain'), '');
});

test('landing through a backlog symlink preserves deletion of the entire target folder', t => {
  const fx = fixture(t, { backlogSymlink: true, seeded: true });
  rmSync(join(fx.worktree, 'docs/tasks'), { recursive: true });
  const r = fx.run(); ok(r);
  assert.match(r.stdout, /landing 4 tasks/);
  const pushed = fx.git('--git-dir', fx.origin, 'rev-parse', `refs/heads/${fx.branch}`);
  assert.equal(fx.git('--git-dir', fx.origin, 'ls-tree', '-r', '--name-only', pushed, '--', 'docs/tasks'), '');
  assert.equal(pushed, fx.snapshot().head);
  assert.equal(fx.git('-C', fx.worktree, 'status', '--porcelain'), '');
});

for (const invalid of ['escaping link', 'mixed outside change']) test(`landing through a backlog symlink refuses ${invalid} before publication`, t => {
  const fx = fixture(t, { backlogSymlink: true });
  if (invalid === 'escaping link') {
    const outside = join(fx.root, 'outside-backlog'); mkdirSync(outside);
    rmSync(join(fx.worktree, 'docs/backlog'));
    symlinkSync(outside, join(fx.worktree, 'docs/backlog'));
  } else {
    mkdirSync(join(fx.worktree, 'docs/tasks-other'));
    writeFileSync(join(fx.worktree, 'docs/tasks-other/outside.md'), task('BF-23456789ABCD', 'outside target'));
  }
  const file = fx.mint(), text = readFileSync(file, 'utf8');
  const before = fx.snapshot(), refs = fx.git('ls-remote', 'origin');
  const r = fx.run();
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, invalid === 'escaping link' ? /escapes.*symlink/ : /outside.*backlog/i);
  assert.deepEqual(fx.snapshot(), before);
  assert.equal(readFileSync(file, 'utf8'), text);
  assert.equal(fx.git('ls-remote', 'origin'), refs);
  assert.deepEqual(fx.calls(), []);
});

for (const outside of [false, true]) test(`no backlog changes is a no-op, outside change ${outside}`, t => {
  const fx = fixture(t); if (outside) writeFileSync(join(fx.worktree, 'outside.txt'), 'changed');
  const before = fx.snapshot(); ok(fx.run()); assert.deepEqual(fx.snapshot(), before); assert.deepEqual(fx.calls(), []);
});

for (const kind of ['untracked', 'unstaged', 'staged', 'committed', 'rename']) test(`refuses ${kind} outside backlog without changing files or index`, t => {
  const fx = fixture(t); const file = fx.mint();
  if (kind === 'rename') fx.git('-C', fx.worktree, 'mv', 'outside.txt', 'docs/backlog/moved.md');
  else {
    writeFileSync(join(fx.worktree, kind === 'untracked' ? 'untracked.txt' : 'outside.txt'), 'changed');
    if (['staged', 'committed'].includes(kind)) fx.git('-C', fx.worktree, 'add', 'outside.txt');
    if (kind === 'committed') fx.git('-C', fx.worktree, 'commit', '-qm', 'outside');
  }
  const before = fx.snapshot(), text = readFileSync(file, 'utf8'), r = fx.run();
  assert.equal(r.status, 1, r.stderr); assert.match(r.stderr, /outside.*backlog/i);
  assert.deepEqual(fx.snapshot(), before); assert.equal(readFileSync(file, 'utf8'), text); assert.deepEqual(fx.calls(), []);
});

test('refuses another branch', t => {
  const fx = fixture(t); fx.mint(); fx.git('-C', fx.worktree, 'branch', '-m', 'chore/something-else');
  const before = fx.snapshot(), r = fx.run(); assert.equal(r.status, 1); assert.match(r.stderr, /chore\/mint-brainstorm-/); assert.deepEqual(fx.snapshot(), before);
});

test('runs the real backlog lint in the worktree before staging', t => {
  const fx = fixture(t); const file = fx.mint(); writeFileSync(file, task().replace('status: TODO', 'status: INVALID'));
  const before = fx.snapshot(), r = fx.run(); assert.equal(r.status, 1); assert.match(r.stderr, /lint/i); assert.match(r.stderr, /status/); assert.deepEqual(fx.snapshot(), before); assert.deepEqual(fx.calls(), []);
});

for (const input of ['', '\n', 'n\n', 'maybe\n']) test(`non-yolo declines by default (${JSON.stringify(input)})`, t => {
  const fx = fixture(t, { yolo: false }); fx.mint(); const before = fx.snapshot(), r = fx.run(input);
  ok(r); assert.match(r.stdout, /\[y\/N\]/); assert.equal((r.stdout.match(/\[y\/N\]/g) ?? []).length, 1); assert.deepEqual(fx.snapshot(), before); assert.equal(ghCalls(fx, 'pr create').length, 0);
});

test('non-yolo yes commits, pushes and opens a PR, never merges', t => {
  const fx = fixture(t, { yolo: false }); fx.mint(); const r = fx.run('yes\n'); ok(r);
  assert.equal(ghCalls(fx, 'pr create').length, 1); assert.equal(ghCalls(fx, 'pr merge').length, 0);
  assert.equal(fx.git('-C', fx.worktree, 'status', '--porcelain'), '');
  assert.equal(fx.git('rev-parse', `origin/${fx.branch}`), fx.git('-C', fx.worktree, 'rev-parse', 'HEAD'));
});

test('yolo commits task ids/titles and a home-relative note, runs hooks, and opens the right PR', t => {
  const fx = fixture(t); fx.mint(); fx.mint('BF-23456789ABCD', 'Second task');
  const hook = join(fx.main, '.git/hooks/pre-commit'), receipt = join(fx.root, 'hook-ran');
  writeFileSync(hook, '#!/bin/sh\nprintf hook > "$HOME/../hook-ran"\n'); chmodSync(hook, 0o755);
  ok(fx.run('', { ORBIT_BACKLOG_DIR: 'wrong/inherited/folder' }));
  assert.ok(existsSync(receipt), 'ordinary commit runs its hook');
  const message = fx.git('-C', fx.worktree, 'log', '-1', '--format=%B'), create = ghCalls(fx, 'pr create')[0];
  for (const text of [TASK_ID, TITLE, 'BF-23456789ABCD', 'Second task', "~/ideas/a seedling's note.md"]) {
    assert.ok(message.includes(text), message); assert.ok(create.body.includes(text), create.body);
  }
  assert.equal(create.argv[create.argv.indexOf('--base') + 1], 'staging');
  assert.equal(create.argv[create.argv.indexOf('--head') + 1], fx.branch);
  assert.equal(fx.git('-C', fx.worktree, 'status', '--porcelain'), '');
  assert.equal(fx.git('show', `origin/${fx.branch}:docs/backlog/${TASK_ID.toLowerCase()}.md`), task().trimEnd());
});

test('a failing hook prevents push and PR creation', t => {
  const fx = fixture(t); fx.mint(); const hook = join(fx.main, '.git/hooks/pre-commit');
  writeFileSync(hook, '#!/bin/sh\necho hook-refused >&2\nexit 1\n'); chmodSync(hook, 0o755);
  const head = fx.snapshot().head, r = fx.run(); assert.equal(r.status, 1); assert.match(r.stderr, /hook-refused/);
  assert.equal(fx.snapshot().head, head); assert.equal(ghCalls(fx, 'pr create').length, 0);
});

for (const method of ['merge', 'squash', 'rebase']) test(`required checks queue auto-merge with repository method ${method}`, t => {
  const fx = fixture(t, { method }); fx.mint(); ok(fx.run());
  const merge = ghCalls(fx, 'pr merge')[0].argv;
  assert.ok(merge.includes('--auto')); assert.ok(merge.includes(`--${method}`)); assert.ok(merge.includes('--delete-branch'));
  assert.equal(ghCalls(fx, 'pr checks').filter(c => c.argv.includes('--watch')).length, 0);
});

test('native merge queues omit branch deletion', t => {
  const fx = fixture(t); fx.set({ queue: true }); fx.mint(); ok(fx.run());
  assert.ok(!ghCalls(fx, 'pr merge')[0].argv.includes('--delete-branch'));
});

for (const checks of ['pass', 'fail', 'pending', 'empty', 'cancel', 'skipping']) test(`without required checks, ${checks} only merges after all checks pass`, t => {
  const fx = fixture(t, { required: false, checks }); fx.mint(); const r = fx.run();
  assert.equal(r.status, checks === 'pass' ? 0 : 1, r.stdout + r.stderr);
  const watch = ghCalls(fx, 'pr checks').find(c => c.argv.includes('--watch'));
  assert.deepEqual(watch.argv, ['pr', 'checks', '42', '--watch', '--interval', '60', '--fail-fast', '--repo', 'fixture/project']);
  assert.equal(ghCalls(fx, 'pr merge').length, checks === 'pass' ? 1 : 0);
  if (checks === 'pass') assert.deepEqual(ghCalls(fx, 'pr merge')[0].argv, ['pr', 'merge', '42', '--merge', '--delete-branch', '--repo', 'fixture/project']);
});

test('a subsequent session pushes into the existing PR and updates its task list', t => {
  const fx = fixture(t, { yolo: false }); fx.mint(); ok(fx.run('y\n'));
  fx.mint('BF-23456789ABCD', 'Later task'); ok(fx.run('y\n'));
  assert.equal(ghCalls(fx, 'pr create').length, 1); assert.equal(ghCalls(fx, 'pr edit').length, 1);
  assert.match(ghCalls(fx, 'pr edit')[0].body, /Later task/);
  assert.equal(fx.git('rev-parse', `origin/${fx.branch}`), fx.snapshot().head);
  const head = fx.snapshot().head; ok(fx.run('y\n')); assert.equal(fx.snapshot().head, head, 'retry with committed work creates no empty commit');
});

test('a merged PR refuses the next session without staging or committing its new task', t => {
  const fx = fixture(t, { pr: { number: 42, state: 'MERGED', baseRefName: 'staging' } }); fx.mint();
  const before = fx.snapshot(), r = fx.run(); assert.equal(r.status, 1); assert.match(r.stderr, /merged/i); assert.deepEqual(fx.snapshot(), before);
  assert.equal(ghCalls(fx, 'pr create').length, 0); assert.equal(ghCalls(fx, 'pr merge').length, 0);
});

test('GitHub query failures preserve uncommitted work', t => {
  const fx = fixture(t); fx.mint(); fx.set({ error: 'pr list' });
  const before = fx.snapshot(), r = fx.run(); assert.equal(r.status, 1); assert.match(r.stderr, /GitHub unavailable/); assert.deepEqual(fx.snapshot(), before);
});

test('GitHub check failures leave the PR open', t => {
  const fx = fixture(t); fx.mint(); fx.set({ error: 'pr checks' });
  const r = fx.run(); assert.equal(r.status, 1); assert.equal(ghCalls(fx, 'pr create').length, 1); assert.equal(ghCalls(fx, 'pr merge').length, 0);
});

test('a failed push can be retried without losing work or creating another commit', t => {
  const fx = fixture(t); fx.mint();
  const hook = join(fx.origin, 'hooks/pre-receive');
  writeFileSync(hook, '#!/bin/sh\necho fixture-push-failure >&2\nexit 1\n'); chmodSync(hook, 0o755);
  const r = fx.run(); assert.equal(r.status, 1); assert.match(r.stderr, /fixture-push-failure/);
  const committed = fx.snapshot().head; assert.equal(ghCalls(fx, 'pr create').length, 0);
  rmSync(hook); ok(fx.run()); assert.equal(fx.snapshot().head, committed);
  assert.equal(fx.git('rev-parse', `origin/${fx.branch}`), committed); assert.equal(ghCalls(fx, 'pr create').length, 1);
});

test('a failed PR creation can be retried from the already pushed commit', t => {
  const fx = fixture(t); fx.mint(); fx.set({ error: 'pr create' });
  const r = fx.run(); assert.equal(r.status, 1); assert.match(r.stderr, /GitHub unavailable/);
  const committed = fx.snapshot().head; assert.equal(fx.git('rev-parse', `origin/${fx.branch}`), committed);
  fx.set({ error: null }); ok(fx.run()); assert.equal(fx.snapshot().head, committed);
  assert.equal(ghCalls(fx, 'pr merge').length, 1);
});

test('pure metadata rules: home-relative notes and repository-allowed merge methods', async () => {
  const { noteLabel, mergeFlag } = await import('../ops/seedling_land.mjs');
  assert.equal(noteLabel('/home/someone/ideas/note.md', '/home/someone'), '~/ideas/note.md');
  assert.equal(noteLabel('/ideas/note.md', '/home/someone'), '~/../../ideas/note.md');
  assert.equal(mergeFlag({ mergeCommitAllowed: true, squashMergeAllowed: true, rebaseMergeAllowed: true }), '--merge');
  assert.equal(mergeFlag({ mergeCommitAllowed: false, squashMergeAllowed: true, rebaseMergeAllowed: true }), '--squash');
  assert.equal(mergeFlag({ mergeCommitAllowed: false, squashMergeAllowed: false, rebaseMergeAllowed: true }), '--rebase');
  assert.throws(() => mergeFlag({}), /no allowed merge method/);
});

for (const noChecks of [false, true]) test(`base rules require auto-merge before the required job is reported (no checks ${noChecks})`, t => {
  const fx = fixture(t); fx.mint(); fx.set({ reported: false, requiredRule: true, noChecks });
  ok(fx.run()); assert.ok(ghCalls(fx, 'pr merge')[0].argv.includes('--auto'));
  assert.equal(ghCalls(fx, 'pr checks').filter(c => c.argv.includes('--watch')).length, 0);
});

test('without required checks, passing checks plus inapplicable skipped jobs may merge', t => {
  const fx = fixture(t, { required: false }); fx.mint(); fx.set({ skips: true });
  ok(fx.run()); assert.equal(ghCalls(fx, 'pr merge').length, 1);
});

// The actual host tail is a foreground command in the tab's shell. Give that shell its own
// process group; the worker must escape it and must not inherit the tab's pipes.
function tab(t, fx, extraEnv = {}) {
  const child = spawn('zsh', ['-f', '-c', 'true; _seedling_agent_status=$?; "$@"; (exit "$_seedling_agent_status"); read -r _tab_close', 'tab',
    process.execPath, CLI, '--main', fx.main, '--worktree', fx.worktree, '--base', 'staging', '--note', fx.note],
  { cwd: fx.main, env: { ...fx.env, ...extraEnv }, detached: true, stdio: ['pipe', 'pipe', 'pipe'] });
  let output = '', closed = false;
  child.stdout.on('data', b => { output += b; }); child.stderr.on('data', b => { output += b; });
  child.on('error', e => { output += e.message; });
  child.on('close', () => { closed = true; });
  child.stdin.on('error', () => {});
  const hup = () => { process.kill(-child.pid, 'SIGHUP'); child.stdin.destroy(); };
  fx.cleanup.push(() => endGroups(child.pid ? [child.pid] : []));
  return { child, output: () => output, closed: () => closed, hup };
}
async function until(predicate, description, timeout = 10000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) { if (predicate()) return; await delay(20); }
  assert.fail(`timed out: ${description}`);
}
function landingStatus(fx, stateDir = join(fx.main, '.orbit')) {
  const dir = join(stateDir, 'seedling-land');
  if (!existsSync(dir)) return null;
  const file = readdirSync(dir).find(f => f.endsWith('.json'));
  return file ? JSON.parse(readFileSync(join(dir, file), 'utf8')) : null; // safety-allow: status is published whole by rename
}
function barrier(fx, step) {
  if (step === 'commit') {
    const hook = join(fx.main, '.git/hooks/pre-push');
    writeFileSync(hook, `#!${process.execPath}\nconst fs = require('fs');
fs.writeFileSync(process.env.LAND_READY, 'pre-push');
const deadline = Date.now() + 20000;
while (!fs.existsSync(process.env.LAND_RELEASE)) {
  if (Date.now() > deadline) process.exit(98);
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
}\n`);
    chmodSync(hook, 0o755);
  } else fx.set({ pause: { lint: 'pr list', push: 'pr create', 'pull request': 'pr view', queue: 'pr merge', watch: 'watch' }[step] });
}
async function interruptAt(t, fx, step, { consent = false } = {}) {
  barrier(fx, step);
  const terminal = tab(t, fx);
  if (consent) {
    await until(() => terminal.output().includes('[y/N]'), 'foreground consent');
    terminal.child.stdin.write('y\n');
  }
  await until(() => existsSync(fx.env.LAND_READY), `pause after ${step}: ${terminal.output()}`);
  assert.doesNotMatch(terminal.output(), /Safe to close/);
  terminal.hup();
  // Closing the pipes as well as signalling the group proves the worker does not write to the tab.
  await until(terminal.closed, 'tab and its inherited pipes close');
  writeFileSync(fx.env.LAND_RELEASE, 'release');
  return terminal;
}
function assertPushed(fx) {
  assert.equal(fx.git('--git-dir', fx.origin, 'rev-parse', `refs/heads/${fx.branch}`), fx.snapshot().head);
  assert.equal(fx.git('-C', fx.worktree, 'status', '--porcelain'), '');
  assert.equal(ghCalls(fx, 'pr create').length, 1, 'exactly one PR created');
}
const progress = ['Seedling: landing 1 tasks', '✓ lint', '✓ commit', '✓ push', '✓ pull request #42'];
function assertProgress(text, finalStep) {
  let previous = -1;
  for (const line of [...progress, `✓ ${finalStep}`, '✓ Safe to close this tab. PR #42 lands on its own.']) {
    assert.equal(text.split(line).length - 1, 1, `one ${line}: ${text}`);
    const index = text.indexOf(line); assert.ok(index > previous, `${line} follows its predecessor`); previous = index;
  }
}

for (const step of ['lint', 'commit', 'push', 'pull request']) test(`AC1 hangup after ${step} still queues exactly one PR`, async t => {
  const fx = fixture(t); fx.mint();
  await interruptAt(t, fx, step);
  await until(() => fx.remote().pr?.mergeQueued === true, `GitHub queues merge despite hangup after ${step}`);
  await until(() => landingStatus(fx)?.state === 'merge-queued', 'durable completion');
  assertPushed(fx);
  assert.equal(fx.remote().pr.state, 'OPEN'); assert.equal(fx.remote().pr.mergeQueued, true);
  assert.equal(ghCalls(fx, 'pr merge').length, 1);
  assert.ok(ghCalls(fx, 'pr merge')[0].argv.includes('--auto'));
  const status = landingStatus(fx); assert.equal(status.pr, 42);
  assertProgress(readFileSync(status.log, 'utf8'), 'merge queued');
});

test('AC2 progress: the safe line follows GitHub accepting auto-merge, then hangup is safe', async t => {
  const fx = fixture(t); fx.mint(); barrier(fx, 'queue');
  const terminal = tab(t, fx);
  await until(() => existsSync(fx.env.LAND_READY), 'merge command entered');
  assert.doesNotMatch(terminal.output(), /Safe to close/);
  assert.equal(landingStatus(fx)?.state, 'landing');
  writeFileSync(fx.env.LAND_RELEASE, 'release');
  await until(() => terminal.output().includes('✓ Safe to close this tab. PR #42 lands on its own.'), 'safe confirmation');
  terminal.hup();
  await until(terminal.closed, 'safe tab closes');
  assertProgress(terminal.output(), 'merge queued');
  assert.equal(fx.remote().pr.mergeQueued, true); assertPushed(fx);
});

test('AC2 progress: no backlog changes is immediately safe, with a durable empty result', t => {
  const fx = fixture(t), before = fx.snapshot(); const r = fx.run(); ok(r);
  assert.match(r.stdout, /no backlog changes to land/); assert.match(r.stdout, /✓ Safe to close this tab\./);
  assert.deepEqual(fx.snapshot(), before); assert.deepEqual(fx.calls(), []);
  assert.equal(landingStatus(fx)?.state, 'unchanged');
});

for (const step of ['lint', 'commit', 'push', 'pull request', 'merge queued']) test(`AC2 progress: ${step} failure names recovery and log, never safe`, t => {
  const fx = fixture(t); const file = fx.mint();
  if (step === 'lint') writeFileSync(file, task().replace('status: TODO', 'status: INVALID'));
  else if (step === 'commit' || step === 'push') {
    const hook = step === 'commit' ? join(fx.main, '.git/hooks/pre-commit') : join(fx.origin, 'hooks/pre-receive');
    writeFileSync(hook, '#!/bin/sh\necho fixture-refusal >&2\nexit 1\n'); chmodSync(hook, 0o755);
  } else fx.set({ error: step === 'pull request' ? 'pr create' : 'pr merge' });
  const stateDir = join(fx.root, 'custom state');
  const r = fx.run('', { ORBIT_STATE_DIR: stateDir }); assert.equal(r.status, 1, r.stdout + r.stderr);
  const status = landingStatus(fx, stateDir); assert.equal(status?.state, 'failed'); assert.equal(status.step, step);
  for (const output of [r.stdout + r.stderr, readFileSync(status.log, 'utf8')]) {
    assert.ok(output.includes(`✗ ${step}`), output); assert.match(output, /Not landed: Ops → NOT LANDED lists it/);
    assert.ok(output.includes(status.log)); assert.doesNotMatch(output, /Safe to close/);
  }
});

// Hold the real foreground process at a precise boundary without changing production code.
function consentWriteFixture(fx, { fail = false, promptPause = false } = {}) {
  const preload = join(fx.root, 'consent-write.cjs');
  writeFileSync(preload, `const fs = require('node:fs');
const rename = fs.renameSync;
const pause = () => {
  fs.writeFileSync(process.env.LAND_READY, String(process.pid));
  const deadline = Date.now() + 20000;
  while (!fs.existsSync(process.env.LAND_RELEASE)) {
    if (Date.now() > deadline) throw new Error('consent write barrier timed out');
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
  }
};
if (${promptPause}) {
  const write = process.stdout.write;
  process.stdout.write = function (text, ...args) {
    const result = write.call(this, text, ...args);
    if (String(text).includes('[y/N]')) pause();
    return result;
  };
}
fs.renameSync = (from, to) => {
  if (String(to).includes('/seedling-land/') && String(to).endsWith('.json') && JSON.parse(fs.readFileSync(from, 'utf8')).state === 'declined') {
    if (!${promptPause}) pause();
    if (${fail}) throw new Error('fixture declined status write failed');
  }
  return rename(from, to);
};
require('node:module').syncBuiltinESMExports();
`);
  return { NODE_OPTIONS: `--require=${JSON.stringify(preload)}` };
}

test('consent hangup: delayed status write records decline before completion', async t => {
  const fx = fixture(t, { yolo: false }); fx.mint(); const before = fx.snapshot();
  const prompt = tab(t, fx, consentWriteFixture(fx));
  await until(() => prompt.output().includes('[y/N]'), 'consent waiting'); prompt.hup();
  try {
    await until(() => existsSync(fx.env.LAND_READY), 'declined write entered');
    assert.equal(landingStatus(fx)?.state, 'landing', 'decline is still held at the write barrier');
    assert.equal(prompt.closed(), false, 'foreground writer still owns the tab pipes');
  } finally { writeFileSync(fx.env.LAND_RELEASE, 'release'); }
  await until(() => landingStatus(fx)?.state === 'declined', 'durable decline');
  await until(prompt.closed, 'declined tab closes');
  assert.deepEqual(fx.snapshot(), before); assert.deepEqual(fx.calls(), []);
});

test('consent hangup: prompt is protected before it becomes visible', async t => {
  const fx = fixture(t, { yolo: false }); fx.mint(); const before = fx.snapshot();
  const prompt = tab(t, fx, consentWriteFixture(fx, { promptPause: true }));
  await until(() => existsSync(fx.env.LAND_READY), 'prompt write paused');
  prompt.hup();
  writeFileSync(fx.env.LAND_RELEASE, 'release');
  await until(() => landingStatus(fx)?.state === 'declined', 'durable decline after prompt hangup');
  await until(prompt.closed, 'declined tab closes');
  assert.equal(landingStatus(fx)?.state, 'declined');
  assert.deepEqual(fx.snapshot(), before); assert.deepEqual(fx.calls(), []);
});

test('consent hangup: failed declined status write reports failure without landing', async t => {
  const fx = fixture(t, { yolo: false }); fx.mint(); const before = fx.snapshot();
  const prompt = tab(t, fx, consentWriteFixture(fx, { fail: true }));
  await until(() => prompt.output().includes('[y/N]'), 'consent waiting'); prompt.hup();
  await until(() => existsSync(fx.env.LAND_READY), 'declined write entered');
  writeFileSync(fx.env.LAND_RELEASE, 'release');
  await until(() => landingStatus(fx)?.state === 'failed', 'durable write failure');
  await until(prompt.closed, 'failed tab closes');
  const status = landingStatus(fx), log = readFileSync(status.log, 'utf8');
  assert.equal(status.step, 'consent'); assert.match(status.error, /fixture declined status write failed/);
  assert.match(log, /✗ consent: fixture declined status write failed/);
  assert.match(log, /Not landed: Ops → NOT LANDED lists it/); assert.doesNotMatch(log, /Safe to close/);
  assert.deepEqual(fx.snapshot(), before); assert.deepEqual(fx.calls(), []);
});

test('AC3 consent hangup: waiting declines; after yes each later step survives without merging', async t => {
  const declined = fixture(t, { yolo: false }); const file = declined.mint(), before = declined.snapshot();
  const prompt = tab(t, declined);
  await until(() => prompt.output().includes('[y/N]'), 'consent waiting'); prompt.hup();
  await until(() => landingStatus(declined)?.state === 'declined', 'durable decline');
  await until(prompt.closed, 'declined tab closes');
  assert.deepEqual(declined.snapshot(), before); assert.equal(readFileSync(file, 'utf8'), task());
  assert.deepEqual(declined.calls(), []);
  const listing = spawnExited(process.execPath, [join(import.meta.dirname, '../ops/stranded_tasks.mjs'), '--repo', declined.main, '--json'],
    { cwd: declined.main, env: declined.env, encoding: 'utf8', timeout: 20000 });
  ok(listing); assert.match(listing.stdout, new RegExp(TASK_ID));
  for (const step of ['lint', 'commit', 'push', 'pull request']) {
    const fx = fixture(t, { yolo: false }); fx.mint();
    await interruptAt(t, fx, step, { consent: true });
    await until(() => landingStatus(fx)?.state === 'proposed', `consented landing after ${step}`);
    assertPushed(fx); assert.equal(fx.remote().pr.state, 'OPEN'); assert.equal(ghCalls(fx, 'pr merge').length, 0);
    const log = readFileSync(landingStatus(fx).log, 'utf8');
    assert.match(log, /Safe to close this tab\. PR #42 awaits your review; no merge was requested\./);
    assert.doesNotMatch(log, /lands on its own/);
  }
});

for (const checks of ['pass', 'fail']) test(`AC4 watch hangup: ${checks} checks finish independently and record the result`, async t => {
  const fx = fixture(t, { required: false, checks }); fx.mint();
  await interruptAt(t, fx, 'watch');
  const state = checks === 'pass' ? 'merged' : 'failed';
  await until(() => landingStatus(fx)?.state === state, `watch completes with ${state}`);
  assertPushed(fx); const log = readFileSync(landingStatus(fx).log, 'utf8');
  if (checks === 'pass') {
    assert.equal(fx.remote().pr.state, 'MERGED'); assert.equal(ghCalls(fx, 'pr merge').length, 1); assertProgress(log, 'merged');
  } else {
    assert.equal(fx.remote().pr.state, 'OPEN'); assert.equal(ghCalls(fx, 'pr merge').length, 0);
    assert.match(log, /ci-ok failed/); assert.match(log, /✗ checks/); assert.match(log, /Not landed: Ops → NOT LANDED lists it/);
    assert.doesNotMatch(log, /Safe to close/);
  }
});

test('AC2 progress: status lookup uses canonical worktree identity within the chosen state folder', async () => {
  const { landingPaths } = await import('../ops/seedling_land.mjs');
  const key = '4c7aaeaf74048af66a5f57aa9eb7dc22292a7a7fd453186c4b60d74e09aa57ad';
  assert.deepEqual(landingPaths('/project', '/worktrees/seedling', '/state'), {
    dir: '/state/seedling-land', status: `/state/seedling-land/${key}.json`, logPrefix: `/state/seedling-land/${key}`,
  });
  assert.notEqual(landingPaths('/project', '/other/seedling', '/state').status, landingPaths('/project', '/worktrees/seedling', '/state').status);
});

function moveBase(fx) {
  writeFileSync(join(fx.main, 'docs/backlog/base-new.md'), task('NF-555555555555', 'base new'));
  writeFileSync(join(fx.main, 'docs/backlog/base-edit.md'), task('NF-111111111111', 'base edited'));
  rmSync(join(fx.main, 'docs/backlog/base-delete.md'));
  fx.git('add', 'docs/backlog'); fx.git('commit', '-qm', 'base drift');
  fx.git('push', '-q', 'origin', 'staging'); fx.git('-C', fx.worktree, 'fetch', '-q', 'origin');
}

for (const yolo of [true, false]) test(`base-only task changes land nothing (yolo ${yolo})`, t => {
  const fx = fixture(t, { yolo, seeded: true }); moveBase(fx);
  const before = fx.snapshot(), refs = fx.git('ls-remote', 'origin');
  const r = fx.run(); ok(r);
  assert.match(r.stdout, /no backlog changes to land/); assert.doesNotMatch(r.stdout, /\[y\/N\]|✓ (commit|already committed|push)/);
  assert.equal(landingStatus(fx).state, 'unchanged');
  assert.deepEqual(fx.snapshot(), before); assert.deepEqual(fx.calls(), []);
  assert.equal(fx.git('ls-remote', 'origin'), refs);
});

for (const committed of [false, true]) test(`only the branch own task work is counted after the base moves (committed ${committed})`, t => {
  const fx = fixture(t, { seeded: true }); moveBase(fx);
  fx.mint();
  writeFileSync(join(fx.worktree, 'docs/backlog/own-edit.md'), task('NF-333333333333', 'own edited'));
  rmSync(join(fx.worktree, 'docs/backlog/own-delete.md'));
  if (committed) { fx.git('-C', fx.worktree, 'add', 'docs/backlog'); fx.git('-C', fx.worktree, 'commit', '-qm', 'authored tasks'); }
  const base = fx.git('rev-parse', 'origin/staging'), before = fx.snapshot().head;
  const r = fx.run(); ok(r); assert.match(r.stdout, /landing 3 tasks/);
  assert.equal(landingStatus(fx).state, 'merge-queued');
  assert.equal(fx.git('-C', fx.worktree, 'diff', '--cached', '--name-only'), '');
  const create = ghCalls(fx, 'pr create')[0];
  assert.equal(create.argv[create.argv.indexOf('--title') + 1], 'Mint seedling tasks (3)');
  for (const id of [TASK_ID, 'NF-333333333333', 'NF-444444444444']) assert.ok(create.body.includes(id), create.body);
  assert.doesNotMatch(create.body, /NF-(111111111111|222222222222|555555555555)/);
  if (!committed) assert.ok(fx.git('-C', fx.worktree, 'log', '-1', '--format=%B').includes(create.body.trim()));
  else assert.equal(fx.snapshot().head, before);
  assert.deepEqual(fx.git('-C', fx.worktree, 'diff', '--no-renames', '--name-only', `${before}..HEAD`).split('\n').filter(Boolean).sort(), committed ? [] : ['docs/backlog/nf-123456789abc.md', 'docs/backlog/own-delete.md', 'docs/backlog/own-edit.md']);
  assert.equal(fx.git('rev-parse', 'origin/staging'), base);
  const head = fx.snapshot().head; ok(fx.run());
  assert.equal(fx.snapshot().head, head); assert.equal(ghCalls(fx, 'pr create').length, 1);
});

for (const state of ['untracked', 'staged', 'committed']) test(`only the branch own task work is counted after the base moves: identical ${state} content is unchanged`, t => {
  const fx = fixture(t); const file = fx.mint();
  if (state !== 'untracked') fx.git('-C', fx.worktree, 'add', 'docs/backlog');
  if (state === 'committed') fx.git('-C', fx.worktree, 'commit', '-qm', 'branch task');
  writeFileSync(join(fx.main, 'docs/backlog', `${TASK_ID.toLowerCase()}.md`), readFileSync(file));
  fx.git('add', 'docs/backlog'); fx.git('commit', '-qm', 'independently landed'); fx.git('push', '-q', 'origin', 'staging'); fx.git('fetch', '-q', 'origin');
  const before = fx.snapshot(); ok(fx.run()); assert.equal(landingStatus(fx).state, 'unchanged');
  assert.deepEqual(fx.calls(), []); assert.deepEqual(fx.snapshot(), before);
});

test('landing progress claims a commit only when it made one', t => {
  const fx = fixture(t); fx.mint();
  const first = fx.run(); ok(first); assert.match(first.stdout, /^✓ commit$/m); assert.doesNotMatch(first.stdout, /already committed/);
  const head = fx.snapshot().head, retry = fx.run(); ok(retry);
  assert.match(retry.stdout, /^✓ already committed$/m); assert.doesNotMatch(retry.stdout, /^✓ commit$/m);
  assert.equal(fx.snapshot().head, head);
});

for (const invalid of ['missing', 'unrelated']) test(`landing progress claims a commit only when it made one: ${invalid} base fails validation`, t => {
  const fx = fixture(t);
  if (invalid === 'missing') fx.git('update-ref', '-d', 'refs/remotes/origin/staging');
  else {
    const tree = fx.git('rev-parse', 'HEAD^{tree}');
    const unrelated = fx.git('commit-tree', tree, '-m', 'unrelated root');
    fx.git('update-ref', 'refs/remotes/origin/staging', unrelated);
  }
  const before = fx.snapshot(), r = fx.run(); assert.equal(r.status, 1, r.stdout + r.stderr);
  const status = landingStatus(fx); assert.equal(status.state, 'failed'); assert.equal(status.step, 'validation');
  assert.match(status.error, invalid === 'missing' ? /rev-parse/ : /merge-base/);
  assert.deepEqual(fx.snapshot(), before); assert.deepEqual(fx.calls(), []);
});

for (const yolo of [false, true]) test(`seedling lander pins ready-to-land only with yolo=${yolo}`, t => {
  const fx = fixture(t, { yolo, authority: 'lander' }); fx.mint(); ok(fx.run('y\n'));
  assert.equal(ghCalls(fx, 'pr merge').length, 0);
  if (yolo) {
    assert.equal(fx.remote().label, 'ready-to-land');
    assert.equal(fx.remote().pin, `ready-to-land: ${fx.git('rev-parse', fx.branch)}`);
  } else { assert.equal(fx.remote().label, undefined); assert.equal(fx.remote().pin, undefined); }
});

test('landPullRequest writes completion log lines before publishing terminal state', () => {
  const repo = { nameWithOwner: 'example/repo', mergeCommitAllowed: true };
  const pr = { number: 42, url: 'https://example.invalid/pull/42' };
  const head = 'a'.repeat(40);
  const cases = [
    { name: 'proposed', yolo: false, authority: 'agents', required: false, state: 'proposed', pattern: /awaits your review/ },
    { name: 'lander-queued', yolo: true, authority: 'lander', required: false, state: 'lander-queued', pattern: /pinned at/ },
    { name: 'merge-queued', yolo: true, authority: 'agents', required: true, state: 'merge-queued', pattern: /✓ merge queued/ },
    { name: 'merged', yolo: true, authority: 'agents', required: false, state: 'merged', pattern: /✓ merged/ },
  ];
  for (const c of cases) {
    const events = [];
    const api = {
      checked: () => '',
      run: () => ({ status: 0, stdout: JSON.stringify(c.required ? [{ name: 'ci-ok', bucket: 'pending' }] : []), stderr: '' }),
      json: args => {
        if (args[0] === 'api') return [];
        if (args[1] === 'checks') return [{ name: 'ci-ok', bucket: 'pass' }];
        if (args[1] === 'view') return { mergeStateStatus: 'CLEAN' };
        return {};
      },
    };
    const report = {
      line: text => events.push({ kind: 'line', text }),
      update: fields => events.push({ kind: 'update', fields }),
    };
    landPullRequest({ api, repo, pr, base: 'main', branch: 'chore/test', head, yolo: c.yolo, authority: c.authority, report });
    const last = events.at(-1);
    const prev = events.at(-2);
    assert.equal(last?.kind, 'update', `${c.name}: terminal event must be status update`);
    assert.equal(last?.fields?.state, c.state, `${c.name}: terminal state`);
    assert.equal(prev?.kind, 'line', `${c.name}: completion log line must precede terminal state update`);
    assert.match(prev?.text ?? '', c.pattern, `${c.name}: completion log line content`);
  }
});
