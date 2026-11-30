import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { endGroups } from './helpers/owned-processes.mjs';
import { mintPaths, stampDraft } from '../ops/mint_land.mjs';
import { parseTask } from '../ops/backlog_cli.mjs';

const CLI = join(import.meta.dirname, '../bin/orbit');
const source = () => `---
title: Finished task
type: NF
kind: feature
id: NF-111111111111
status: DONE
created: 2000-01-01
origin: { by: agent }
owner: agent
stream: implement
points: 1
depends_on: []
acceptance_criteria:
  - id: AC1
    text: The new output exists
    covers: behaviour-test
    check: { command: test -f not-implemented, expected_exit: 0 }
    done: false
  - id: AC2
    text: The command is documented
    covers: docs-updated
    check: { command: test -f not-documented, expected_exit: 0 }
    done: false
  - id: AC3
    text: The whole suite passes
    covers: suite-green
    check: { command: npm test, expected_exit: 0 }
    done: false
---
A complete task MINT-ID, with output mint-id.md.
`;
function fixture(t, { yolo = false, authority = 'agents', ignored = true, preflight = [], required = false, method = 'merge', backlogLink = false } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'mint-land-')));
  const home = join(root, 'home'), main = join(home, 'project'), bin = join(root, 'bin');
  for (const path of [home, main, bin]) mkdirSync(path, { recursive: true });
  const env = { ...withoutOrbitEnv(), HOME: home, XDG_CONFIG_HOME: join(home, '.config'),
    PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, // path-allow: real git against bare fixture origin, gh always stubbed
    GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1',
    GH_LOG: join(root, 'gh.jsonl'), GH_STATE: join(root, 'gh.json'), FIXTURE_READY: join(root, 'ready'),
    ORBIT_STATE_DIR: join(root, 'state') };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n name = Fixture\n email = fixture@example.invalid\n');
  const realGit = spawnExited('sh', ['-c', 'command -v git'], { env: withoutOrbitEnv(), encoding: 'utf8' }).stdout.trim();
  const git = (...args) => {
    const r = spawnExited(realGit, args, { cwd: main, env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr); return r.stdout.trimEnd();
  };
  const config = adoptFixture(main, { base: 'staging', adapter: false, chain: false, extra: {
    backlog: { dir: 'backlog', cli: 'ops/backlog_cli.mjs', preflight }, landing: { authority }, yolo: { migrations: 'none' },
  } });
  mkdirSync(join(main, 'ops')); writeFileSync(join(main, 'ops/backlog_cli.mjs'), '// built-in marker\n');
  writeFileSync(join(main, 'fixture.txt'), 'fixture\n');
  if (backlogLink) {
    mkdirSync(join(main, 'tasks'), { recursive: true });
    writeFileSync(join(main, 'tasks/.gitkeep'), '');
    rmSync(join(main, 'backlog'), { recursive: true });
    symlinkSync('tasks', join(main, 'backlog'));
  }
  if (ignored) writeFileSync(join(main, '.gitignore'), '.orbit/mint-worktrees/\n');
  git('init', '-q', '-b', 'staging'); hermeticGit(main); git('add', '.'); git('commit', '-qm', 'base');
  const origin = join(root, 'origin.git'); git('init', '-q', '--bare', origin); hermeticGit(origin);
  git('remote', 'add', 'origin', origin); git('push', '-qu', 'origin', 'staging');
  const draft = join(root, 'draft.md'); writeFileSync(draft, source());
  if (yolo) {
    mkdirSync(join(env.XDG_CONFIG_HOME, 'orbit'), { recursive: true });
    writeFileSync(join(env.XDG_CONFIG_HOME, 'orbit/yolo.json'), JSON.stringify({ [main]: { since: '2026-10-15' } }));
  }
  writeFileSync(env.GH_STATE, JSON.stringify({ required, method, checks: 'pass', rules: [], mergeStateStatus: 'CLEAN' }));
  const set = patch => writeFileSync(env.GH_STATE, JSON.stringify({ ...JSON.parse(readFileSync(env.GH_STATE)), ...patch }));
  const barrier = `
function pause(step) {
  if (process.env.FIXTURE_PAUSE !== step) return;
  fs.writeFileSync(process.env.FIXTURE_READY, step);
  const until = Date.now() + 45000;
  while (Date.now() < until) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
  process.exit(98);
}
`;
  writeFileSync(join(bin, 'git'), `#!${process.execPath}
const fs = require('fs'), cp = require('child_process'), a = process.argv.slice(2);
${barrier}
const r = cp.spawnSync(${JSON.stringify(realGit)}, a, { stdio: 'inherit' });
if (r.status === 0) {
  if (a.includes('worktree') && a.includes('add')) pause('cut');
  if (a[0] === 'ls-files' && a.includes('--others')) pause('task');
  if (a[0] === 'commit') pause('commit');
  if (a[0] === 'push') pause('push');
}
process.exit(r.status ?? 1);
`);
  writeFileSync(join(bin, 'gh'), `#!${process.execPath}
const fs = require('fs'), a = process.argv.slice(2), s = JSON.parse(fs.readFileSync(process.env.GH_STATE));
${barrier}
const body = a.includes('--body-file') ? fs.readFileSync(a[a.indexOf('--body-file')+1] === '-' ? 0 : a[a.indexOf('--body-file')+1], 'utf8') : null;
fs.appendFileSync(process.env.GH_LOG, JSON.stringify({ argv: a, cwd: process.cwd(), body }) + '\\n');
const out = x => console.log(JSON.stringify(x));
const save = () => fs.writeFileSync(process.env.GH_STATE, JSON.stringify(s));
if (s.error === a.slice(0,2).join(' ')) { console.error('fixture GitHub failure'); process.exit(1); }
if (a[0] === 'repo') out({ nameWithOwner: 'fixture/project', mergeCommitAllowed: s.method === 'merge', squashMergeAllowed: s.method === 'squash', rebaseMergeAllowed: s.method === 'rebase' });
else if (a[0] === 'api') out(s.rules);
else if (a[1] === 'list') out(s.pr ? [s.pr] : []);
else if (a[1] === 'create') {
  s.pr = { number: 42, state: 'OPEN', baseRefName: a[a.indexOf('--base')+1], url: 'https://example.invalid/pull/42' }; save(); pause('pr'); console.log(s.pr.url);
} else if (a[1] === 'view') out({ ...s.pr, mergeStateStatus: s.mergeStateStatus });
else if (a[1] === 'edit') { if (a.includes('--add-label')) { s.label = a[a.indexOf('--add-label')+1]; save(); } }
else if (a[1] === 'comment') { s.pin = a[a.indexOf('--body')+1]; save(); }
else if (a[1] === 'checks') {
  if (a.includes('--watch')) { pause('watch'); process.exit(s.checks === 'fail' ? 1 : 0); }
  const rows = a.includes('--required') ? (s.required ? [{ name: 'ci', bucket: 'pending' }] : []) : s.checks === 'empty' ? [] : [{ name: 'ci', bucket: s.checks }];
  out(rows); process.exit(rows.some(r => r.bucket === 'pending') ? 8 : 0);
} else if (a[1] === 'merge') { s.merge = a; save(); }
else process.exit(99);
`);
  for (const file of ['git', 'gh']) chmodSync(join(bin, file), 0o755);
  const run = (args = [], more = {}) => spawnExited(CLI, ['mint', '--from', draft, ...args], { cwd: main, env: { ...env, ...more }, encoding: 'utf8', timeout: 30000 });
  const calls = () => existsSync(env.GH_LOG) ? readFileSync(env.GH_LOG, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : []; // safety-allow: calls are read after the CLI exits or the gh stub publishes its pause barrier
  const receipt = () => {
    const dir = join(env.ORBIT_STATE_DIR, 'mint-land');
    return existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(join(dir, f))))[0] : null;
  };
  const remote = () => JSON.parse(readFileSync(env.GH_STATE));
  const branches = () => git('for-each-ref', '--format=%(refname:short)', 'refs/heads/chore/mint-*').split('\n').filter(Boolean);
  const clean = () => { assert.equal(git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1); };
  const groups = [];
  const start = step => { const child = spawn(CLI, ['mint', '--from', draft], { cwd: main, env: { ...env, FIXTURE_PAUSE: step }, detached: true, stdio: 'ignore' }); groups.push(child.pid); return child; };
  t.after(async () => { await endGroups(groups); rmSync(root, { recursive: true, force: true }); });
  return { root, home, main, draft, config, env, git, run, calls, set, receipt, remote, branches, clean, start };
}
const ok = r => assert.equal(r.status, 0, r.stderr + r.stdout);
const failed = r => assert.equal(r.status, 1, r.stderr + r.stdout);
async function paused(fx) {
  for (let i = 0; i < 1000; i++) { if (existsSync(fx.env.FIXTURE_READY)) return; await delay(30); }
  assert.fail('fixture did not reach process boundary');
}

test('stampDraft replaces own-id placeholders throughout the task and overrides only allocated metadata', () => {
  const stamps = { id: 'NF-123456789ABC', status: 'TODO', created: '2026-11-27', origin: { by: 'operator' } };
  const text = stampDraft(source(), stamps), { fm, body } = parseTask(text);
  for (const [key, value] of Object.entries(stamps)) assert.deepEqual(fm[key], value);
  assert.equal(fm.title, 'Finished task'); assert.match(body, /NF-123456789ABC.*nf-123456789abc.md/);
  assert.throws(() => stampDraft('bad', stamps), /invalid draft/);
});

test('mint through a backlog symlink publishes exactly the canonical task', t => {
  const fx = fixture(t, { backlogLink: true }), draft = readFileSync(fx.draft, 'utf8');
  ok(fx.run());
  const a = fx.receipt(), file = `tasks/${a.id.toLowerCase()}.md`;
  assert.equal(fx.git('diff', '--name-status', 'origin/staging', `origin/${a.branch}`), `A\t${file}`);
  assert.equal(fx.git('show', `origin/${a.branch}:${file}`), stampDraft(draft, a.stamps).trimEnd());
  assert.equal(fx.git('show', `origin/${a.branch}:backlog`), 'tasks');
  assert.equal(fx.calls().filter(c => c.argv[1] === 'create').length, 1);
  assert.equal(fx.remote().pr.number, 42);
  fx.clean();
});

for (const step of ['task', 'commit']) test(`mint through a backlog symlink recovers the allocation journal gap at ${step}`, async t => {
  const fx = fixture(t, { backlogLink: true }), child = fx.start(step);
  await paused(fx); await endGroups([child.pid]);
  const a = fx.receipt(), incomplete = { ...a };
  // Simulate the allocated file reaching disk before its identity reaches the journal.
  for (const key of ['id', 'file', 'stamps']) delete incomplete[key];
  writeFileSync(mintPaths(fx.main, fx.draft, fx.env.ORBIT_STATE_DIR).status, JSON.stringify(incomplete));
  const refs = fx.git('ls-remote', 'origin');
  assert.deepEqual(fx.calls().filter(c => ['create', 'edit', 'merge'].includes(c.argv[1])), []);
  assert.equal(refs, fx.git('ls-remote', 'origin', 'refs/heads/staging'));
  ok(fx.run());
  const b = fx.receipt();
  assert.equal(b.id, a.id); assert.equal(b.branch, a.branch); assert.deepEqual(b.stamps, a.stamps);
  assert.equal(fx.git('rev-list', '--count', `origin/staging..${b.branch}`), '1');
  assert.equal(fx.git('diff', '--name-status', 'origin/staging', `origin/${b.branch}`), `A\ttasks/${a.id.toLowerCase()}.md`);
  assert.equal(fx.git('show', `origin/${b.branch}:tasks/${a.id.toLowerCase()}.md`), stampDraft(source(), a.stamps).trimEnd());
  assert.equal(fx.calls().filter(c => c.argv[1] === 'create').length, 1);
  fx.clean();
});

for (const step of ['cut', 'push', 'pr']) test(`mint through a backlog symlink resumes after ${step}`, async t => {
  const fx = fixture(t, { backlogLink: true }), child = fx.start(step);
  await paused(fx); await endGroups([child.pid]);
  const branch = fx.branches()[0], before = fx.receipt();
  ok(fx.run()); const a = fx.receipt();
  assert.equal(a.branch, branch);
  if (before.id) assert.equal(a.id, before.id);
  assert.equal(fx.git('rev-list', '--count', `origin/staging..${branch}`), '1');
  assert.equal(fx.git('diff', '--name-status', 'origin/staging', `origin/${branch}`), `A\ttasks/${a.id.toLowerCase()}.md`);
  assert.equal(fx.calls().filter(c => c.argv[1] === 'create').length, 1);
  fx.clean();
});

test('mint through a backlog symlink refuses extra changes before publication', t => {
  const fx = fixture(t, { backlogLink: true, preflight: [{ name: 'extra change', run: 'mkdir tasks-extra; echo extra > tasks-extra/other.md', deps: false }] });
  const refs = fx.git('ls-remote', 'origin'), draft = readFileSync(fx.draft, 'utf8');
  const r = fx.run(); failed(r); assert.match(r.stderr, /only one new file/);
  assert.equal(fx.git('ls-remote', 'origin'), refs); assert.deepEqual(fx.calls(), []);
  assert.equal(readFileSync(fx.draft, 'utf8'), draft);
  assert.deepEqual(fx.branches(), []); assert.equal(fx.git('status', '--porcelain'), ''); fx.clean();
});

test('mint through a backlog symlink refuses an escaping link', t => {
  const fx = fixture(t, { backlogLink: true }), outside = join(fx.root, 'outside');
  mkdirSync(outside); writeFileSync(join(outside, 'sentinel'), 'untouched');
  rmSync(join(fx.main, 'backlog')); symlinkSync(outside, join(fx.main, 'backlog'));
  fx.git('add', 'backlog'); fx.git('commit', '-qm', 'escaping backlog'); fx.git('push', '-q', 'origin', 'staging');
  const refs = fx.git('ls-remote', 'origin'), draft = readFileSync(fx.draft, 'utf8');
  const r = fx.run(); failed(r); assert.match(r.stderr, /escapes/);
  assert.equal(fx.git('ls-remote', 'origin'), refs); assert.deepEqual(fx.calls(), []);
  assert.deepEqual(readdirSync(outside), ['sentinel']); assert.equal(readFileSync(join(outside, 'sentinel'), 'utf8'), 'untouched');
  assert.equal(readFileSync(fx.draft, 'utf8'), draft); assert.deepEqual(fx.branches(), []); fx.clean();
});

test('mint through a backlog symlink preserves abandoned extra changes at the allocation journal gap', async t => {
  const fx = fixture(t, { backlogLink: true }), child = fx.start('task');
  await paused(fx); await endGroups([child.pid]);
  const a = fx.receipt(), incomplete = { ...a }, file = join(a.worktree, a.file);
  const task = readFileSync(file, 'utf8'), refs = fx.git('ls-remote', 'origin');
  writeFileSync(join(a.worktree, 'unrelated.txt'), 'keep this');
  for (const key of ['id', 'file', 'stamps']) delete incomplete[key];
  writeFileSync(mintPaths(fx.main, fx.draft, fx.env.ORBIT_STATE_DIR).status, JSON.stringify(incomplete));
  const r = fx.run(); failed(r); assert.match(r.stderr, /only one new file/);
  assert.equal(fx.git('ls-remote', 'origin'), refs); assert.deepEqual(fx.calls(), []);
  assert.equal(readFileSync(file, 'utf8'), task);
  assert.equal(readFileSync(join(a.worktree, 'unrelated.txt'), 'utf8'), 'keep this');
  assert.equal(fx.git('rev-parse', a.branch), a.fork);
});

for (const check of [false, true]) test(`mint through a backlog symlink rolls back an invalid correction, check=${check}`, t => {
  const fx = fixture(t, { backlogLink: true }); ok(fx.run());
  const a = fx.receipt(), refs = fx.git('ls-remote', 'origin'), calls = fx.calls().length;
  const bytes = fx.git('show', `${a.head}:tasks/${a.id.toLowerCase()}.md`);
  writeFileSync(fx.draft, source().replace('points: 1', 'points: -1'));
  failed(fx.run(check ? ['--check'] : []));
  assert.equal(fx.git('ls-remote', 'origin'), refs);
  assert.deepEqual(fx.calls().slice(calls).filter(c => ['create', 'edit', 'merge'].includes(c.argv[1])), []);
  assert.equal(fx.git('rev-parse', a.branch), a.head);
  assert.equal(fx.git('show', `${a.branch}:tasks/${a.id.toLowerCase()}.md`), bytes);
  if (check) assert.deepEqual(fx.receipt(), a);
  writeFileSync(fx.draft, source() + '\nCorrected evidence.\n'); ok(fx.run());
  const b = fx.receipt(); assert.equal(b.id, a.id); assert.equal(b.branch, a.branch);
  assert.equal(fx.git('rev-parse', `${b.head}^`), a.head);
  assert.equal(fx.git('show', `origin/${b.branch}:tasks/${b.id.toLowerCase()}.md`), stampDraft(readFileSync(fx.draft, 'utf8'), b.stamps).trimEnd());
  assert.equal(fx.calls().filter(c => c.argv[1] === 'create').length, 1); fx.clean();
});

test('one new task lands through pre-commit hooks from fresh origin without install or prompt', t => {
  const fx = fixture(t), before = readFileSync(fx.draft, 'utf8');
  const hook = join(fx.main, '.git/hooks/pre-commit'), ran = join(fx.root, 'hook-ran');
  writeFileSync(hook, `#!/bin/sh\nprintf ran > '${ran}'\n`); chmodSync(hook, 0o755);
  writeFileSync(join(fx.main, 'fresh.txt'), 'fresh'); fx.git('add', 'fresh.txt'); fx.git('commit', '-qm', 'fresh'); fx.git('push', '-q', 'origin', 'staging');
  rmSync(ran); // The mint commit itself must run the hook, not just fixture setup.
  const r = fx.run(); ok(r); const a = fx.receipt(); fx.clean();
  assert.ok(existsSync(ran)); assert.equal(readFileSync(fx.draft, 'utf8'), before);
  assert.match(a.branch, /^chore\/mint-finished-task$/); assert.ok(fx.branches().includes(a.branch));
  assert.equal(fx.git('show', `${a.branch}:fresh.txt`), 'fresh');
  assert.equal(fx.git('diff', '--name-status', 'origin/staging', a.branch), `A\t${a.file}`);
  assert.equal(fx.git('rev-parse', `origin/${a.branch}`), a.head);
  assert.equal(fx.git('log', '-1', '--format=%s', a.branch), `backlog: mint ${a.id}, Finished task`);
  assert.equal(parseTask(fx.git('show', `${a.branch}:${a.file}`)).fm.status, 'TODO');
  assert.match(r.stdout.trim().split('\n').at(-1), /no merge was requested/);
  assert.ok(fx.calls().filter(c => c.argv[0] === 'pr').every(c => c.argv.includes('--repo')));
  assert.equal(fx.remote().pr.state, 'OPEN'); assert.equal(fx.remote().label, undefined);
});

for (const boundary of ['lint', 'ready', 'preflight', 'pre-commit']) test(`${boundary} failure pushes nothing and removes the worktree and branch`, t => {
  const fx = fixture(t, { preflight: boundary === 'preflight' ? [{ name: 'project check', run: 'echo preflight-failed >&2; exit 3', deps: false }] : [] });
  if (boundary === 'lint') writeFileSync(fx.draft, source().replace('points: 1', 'points: -1'));
  if (boundary === 'ready') writeFileSync(fx.draft, source().replace('test -f not-implemented', 'node --test tests/<area>.test.mjs'));
  if (boundary === 'pre-commit') {
    const hook = join(fx.main, '.git/hooks/pre-commit'); writeFileSync(hook, '#!/bin/sh\necho hook-refusal >&2\nexit 1\n'); chmodSync(hook, 0o755);
  }
  const result = fx.run(); failed(result);
  assert.match(result.stderr, boundary === 'lint' ? /points: a whole number/ : boundary === 'ready' ? /template_default/ : boundary === 'preflight' ? /preflight-failed/ : /hook-refusal/);
  fx.clean(); assert.deepEqual(fx.branches(), []);
  assert.equal(fx.git('ls-remote', '--heads', 'origin', 'chore/mint-*'), ''); assert.equal(fx.remote().pr, undefined);
});

test('--check runs project preflight in its worktree, shows warnings and leaves nothing behind', t => {
  const fx = fixture(t, { preflight: [{ name: 'cwd', run: 'test "$(git branch --show-current)" = chore/mint-finished-task', deps: false }] });
  writeFileSync(fx.draft, source().replace('test -f not-implemented', 'test -f fixture.txt'));
  const r = fx.run(['--check']); ok(r); assert.match(r.stdout, /check already passes/); assert.match(r.stdout, /Would push/);
  fx.clean(); assert.deepEqual(fx.branches(), []); assert.deepEqual(fx.calls(), []);
});

for (const ignored of [true, false]) test(`deps preflight is left to CI when unavailable, ignored state root ${ignored}`, t => {
  const fx = fixture(t, { ignored, preflight: [{ name: 'dependency check', run: 'node -e "require(\'absent-fixture-dependency\')"', deps: true }] });
  const r = fx.run(['--check']); ok(r); assert.match(r.stdout, /left to CI/); assert.doesNotMatch(r.stdout, /dependency check: passed/); fx.clean();
});

for (const yolo of [false, true]) for (const authority of ['agents', 'lander']) for (const required of [false, true]) {
  test(`landing grant yolo=${yolo} authority=${authority} required=${required}`, t => {
    const fx = fixture(t, { yolo, authority, required, method: 'squash' }); ok(fx.run()); fx.clean();
    const remote = fx.remote(), a = fx.receipt();
    if (!yolo) { assert.equal(remote.merge, undefined); assert.equal(remote.label, undefined); assert.equal(a.state, 'proposed'); }
    else if (authority === 'lander') {
      assert.equal(remote.label, 'ready-to-land'); assert.equal(remote.pin, `ready-to-land: ${a.head}`); assert.equal(remote.merge, undefined);
    } else { assert.ok(remote.merge.includes('--squash')); assert.equal(remote.merge.includes('--auto'), required); }
  });
}

for (const verdict of ['fail', 'cancel', 'pending', 'empty']) test(`no-required-checks refuses ${verdict} without merging`, t => {
  const fx = fixture(t, { yolo: true }); fx.set({ checks: verdict }); failed(fx.run()); fx.clean(); assert.equal(fx.remote().merge, undefined);
  assert.equal(fx.branches().length, 1); assert.ok(fx.receipt().pr);
});

for (const state of ['DIRTY', 'BEHIND']) test(`watched merge refuses unsafe merge state ${state}`, t => {
  const fx = fixture(t, { yolo: true }); fx.set({ mergeStateStatus: state }); failed(fx.run()); assert.equal(fx.remote().merge, undefined);
});

test('base rules queue auto before the required job reports; native queue keeps branch', t => {
  const fx = fixture(t, { yolo: true }); fx.set({ rules: [{ type: 'merge_queue' }, { type: 'required_status_checks', parameters: { required_status_checks: [{ context: 'ci-ok' }] } }] });
  ok(fx.run()); assert.ok(fx.remote().merge.includes('--auto')); assert.ok(!fx.remote().merge.includes('--delete-branch'));
});

for (const kind of ['installed copy', 'custom backlog', 'protected branch', 'malformed draft']) test(`refuses ${kind} before cutting`, t => {
  const fx = fixture(t);
  if (kind === 'installed copy') {
    mkdirSync(join(fx.home, '.claude/plugins'), { recursive: true });
    writeFileSync(join(fx.home, '.claude/plugins/known_marketplaces.json'), JSON.stringify({ orbit: { source: { source: 'directory', path: fx.main } } }));
  }
  if (kind === 'custom backlog') { fx.config.backlog.cli = 'ops/custom.mjs'; writeFileSync(join(fx.main, 'ops/custom.mjs'), '// custom'); }
  if (kind === 'protected branch') fx.config.branches.protected.push('chore/mint-finished-task');
  if (kind === 'malformed draft') writeFileSync(fx.draft, 'not a task');
  writeFileSync(join(fx.main, '.orbit/config.json'), JSON.stringify(fx.config));
  failed(fx.run()); assert.deepEqual(fx.branches(), []); fx.clean(); assert.deepEqual(fx.calls(), []);
});

test('preflight cannot smuggle a second file into the commit', t => {
  const fx = fixture(t, { preflight: [{ name: 'changes', run: 'echo extra > outside.txt', deps: false }] });
  const r = fx.run(); failed(r); assert.match(r.stderr, /only one new file/); fx.clean(); assert.deepEqual(fx.branches(), []);
});

test('fetch failure stops before a cut', t => {
  const fx = fixture(t); fx.git('remote', 'set-url', 'origin', join(fx.root, 'missing.git'));
  failed(fx.run()); fx.clean(); assert.deepEqual(fx.branches(), []);
});

test('existing slug branch without an attempt chooses the next suffix', t => {
  const fx = fixture(t); fx.git('branch', 'chore/mint-finished-task'); ok(fx.run()); assert.equal(fx.receipt().branch, 'chore/mint-finished-task-2');
});

test('resume after pushed branch PR failure keeps id and branch and opens one PR', t => {
  const fx = fixture(t); fx.set({ error: 'pr create' }); failed(fx.run()); fx.clean(); const a = fx.receipt();
  fx.set({ error: null }); ok(fx.run()); const b = fx.receipt(); assert.equal(a.id, b.id); assert.equal(a.branch, b.branch); assert.equal(a.head, b.head);
  assert.equal(fx.branches().length, 1); assert.equal(fx.remote().pr.number, 42);
  fx.set({ pr: { ...fx.remote().pr, state: 'MERGED' } }); failed(fx.run()); assert.equal(fx.git('rev-parse', a.branch), a.head);
});

test('resume corrected draft after CI failure adds a normal commit with the same id', t => {
  const fx = fixture(t, { yolo: true }); fx.set({ checks: 'fail' }); failed(fx.run()); const a = fx.receipt();
  writeFileSync(fx.draft, source() + '\nCorrected evidence.\n'); fx.set({ checks: 'pass' }); ok(fx.run()); const b = fx.receipt();
  assert.equal(a.id, b.id); assert.equal(a.branch, b.branch); assert.equal(fx.git('rev-parse', `${b.head}^`), a.head);
  assert.match(fx.git('show', `origin/${b.branch}:${b.file}`), /Corrected evidence/);
  assert.equal(fx.calls().filter(c => c.argv[1] === 'create').length, 1);
});

for (const step of ['cut', 'commit', 'push', 'pr']) test(`resume after a killed run at ${step} uses its recorded branch`, async t => {
  const fx = fixture(t); const child = fx.start(step); await paused(fx);
  const branch = fx.branches()[0]; assert.ok(branch); await endGroups([child.pid]);
  ok(fx.run()); const a = fx.receipt(); assert.equal(a.branch, branch); assert.equal(fx.branches().length, 1); fx.clean();
  assert.equal(fx.git('rev-list', '--count', `origin/staging..${a.branch}`), '1');
  assert.equal(fx.calls().filter(c => c.argv[1] === 'create').length, 1);
});

test('concurrent runs on one draft cannot both land; worktree is gone before waiting', async t => {
  const fx = fixture(t, { yolo: true }); const child = fx.start('watch'); await paused(fx); fx.clean();
  const r = fx.run(); failed(r); assert.match(r.stderr, /lock busy/); assert.equal(fx.calls().filter(c => c.argv[1] === 'create').length, 1);
  await endGroups([child.pid]);
});

for (const available of [false, true]) test(`deps preflight resolves main checkout packages without installing: available=${available}`, t => {
  const fx = fixture(t, { preflight: [{ name: 'node dependency', run: 'node -e "require(\'fixture-package\')"', deps: true }] });
  writeFileSync(join(fx.main, 'package.json'), JSON.stringify({ dependencies: { 'fixture-package': '*' } }));
  fx.git('add', 'package.json'); fx.git('commit', '-qm', 'declare package'); fx.git('push', '-q', 'origin', 'staging');
  if (available) {
    const pkg = join(fx.main, 'node_modules/fixture-package'); mkdirSync(pkg, { recursive: true });
    writeFileSync(join(pkg, 'index.js'), 'module.exports = 1;');
  }
  const r = fx.run(['--check']); ok(r); assert.match(r.stdout, available ? /node dependency: passed/ : /node dependency: left to CI/);
  assert.equal(existsSync(join(fx.main, 'package-lock.json')), false); fx.clean();
});

test('deps true does not defer a runnable preflight failure', t => {
  const fx = fixture(t, { preflight: [{ name: 'assertion', run: 'echo broken-assertion; exit 1', deps: true }] });
  const r = fx.run(); failed(r); assert.match(r.stderr, /assertion failed:\nbroken-assertion/); assert.doesNotMatch(r.stdout, /left to CI/);
  assert.deepEqual(fx.branches(), []); assert.equal(fx.remote().pr, undefined);
});

test('preflight config is the main checkout project configuration, never the draft', t => {
  const fx = fixture(t, { preflight: [{ name: 'project-owned', run: 'echo main-config', deps: false }] });
  writeFileSync(fx.draft, source().replace('points: 1', 'points: 1\npreflight: [{ name: draft, run: "touch outside.txt", deps: false }]'));
  const r = fx.run(['--check']); ok(r); assert.match(r.stdout, /project-owned: passed\nmain-config/); fx.clean();
});

test('mint PR body omits retired design-map ceremony even when legacy requirePrRecord is set', t => {
  const fx = fixture(t); fx.config.designMap = { requirePrRecord: true };
  writeFileSync(join(fx.main, '.orbit/config.json'), JSON.stringify(fx.config));
  ok(fx.run(['--json']));
  const body = fx.calls().find(c => c.argv[1] === 'create').body;
  assert.doesNotMatch(body, /## Design map/);
});

test('a committed attempt with failed push appears in NOT LANDED and resumes without another commit', t => {
  const fx = fixture(t), hook = join(fx.root, 'origin.git/hooks/pre-receive');
  writeFileSync(hook, '#!/bin/sh\necho fixture-push-refusal >&2\nexit 1\n'); chmodSync(hook, 0o755);
  const r = fx.run(); failed(r); assert.match(r.stderr, /fixture-push-refusal/); fx.clean(); const a = fx.receipt();
  const stranded = spawnExited(process.execPath, [join(import.meta.dirname, '../ops/stranded_tasks.mjs'), '--repo', fx.main, '--json'], { cwd: fx.main, env: fx.env, encoding: 'utf8' });
  ok(stranded); assert.ok(JSON.parse(stranded.stdout).tasks.some(task => task.id === a.id));
  rmSync(hook); ok(fx.run()); assert.equal(fx.receipt().head, a.head); assert.equal(fx.git('rev-parse', `origin/${a.branch}`), a.head);
});

test('protected collision suffix is refused before cutting', t => {
  const fx = fixture(t); fx.git('branch', 'chore/mint-finished-task');
  fx.config.branches.protected.push('chore/mint-finished-task-2'); writeFileSync(join(fx.main, '.orbit/config.json'), JSON.stringify(fx.config));
  const r = fx.run(); failed(r); assert.match(r.stderr, /protected branch/); assert.deepEqual(fx.branches(), ['chore/mint-finished-task']); fx.clean();
});

test('watched merge accepts behind only when rules explicitly permit it', t => {
  const fx = fixture(t, { yolo: true, method: 'rebase' }); fx.set({ mergeStateStatus: 'BEHIND', rules: [{ type: 'required_status_checks', parameters: { required_status_checks: [], strict_required_status_checks_policy: false } }] });
  ok(fx.run()); assert.ok(fx.remote().merge.includes('--rebase'));
});

test('unreadable required checks never cause auto-merge or a watched merge', t => {
  const fx = fixture(t, { yolo: true }); fx.set({ error: 'pr checks' }); const r = fx.run(); failed(r);
  assert.match(r.stderr, /could not read required checks/); assert.equal(fx.remote().merge, undefined); fx.clean();
});

test('mint leaves the calling checkout and its staged files untouched', t => {
  const fx = fixture(t); writeFileSync(join(fx.main, 'fixture.txt'), 'caller staged edit\n'); fx.git('add', 'fixture.txt');
  const before = fx.git('diff', '--cached', '--binary'); ok(fx.run());
  assert.equal(fx.git('diff', '--cached', '--binary'), before);
  assert.equal(fx.git('show', `${fx.receipt().branch}:fixture.txt`), 'fixture');
  assert.equal(fx.git('status', '--porcelain'), 'M  fixture.txt');
});

for (const valid of [true, false]) test(`--check on an existing attempt preserves its branch and receipt, valid=${valid}`, t => {
  const fx = fixture(t); ok(fx.run()); const before = fx.receipt(), remote = fx.remote();
  writeFileSync(fx.draft, valid ? source() + '\nA correction to preflight.\n' : source().replace('points: 1', 'points: -1'));
  const r = fx.run(['--check']); (valid ? ok : failed)(r);
  assert.deepEqual(fx.receipt(), before); assert.deepEqual(fx.remote(), remote);
  assert.equal(fx.git('rev-parse', before.branch), before.head); assert.equal(fx.branches().length, 1); fx.clean();
});
