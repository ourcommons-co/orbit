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
import { mintPaths, needsSpecPanelGate, stampDraft, verifySpecPanelGate } from '../ops/mint_land.mjs';
import { extractHeadingDigests, normalizedBodyDigest } from '../lib/socrates-incorporation.mjs';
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
  const yoloFile = join(env.XDG_CONFIG_HOME, 'orbit/yolo.json'), yoloOn = {};
  // One adopted project with a bare origin; GitHub state per repository (the gh stub picks it by repository name).
  const project = (name, dir, { base = 'staging', yolo = false, authority = 'agents', ignored = true, preflight = [], required = false, method = 'merge', backlogLink = false } = {}) => {
    const repo = `fixture/${name}`, ghState = name === 'project' ? env.GH_STATE : join(root, `gh-fixture-${name}.json`);
    mkdirSync(dir, { recursive: true });
    const git = (...args) => {
      const r = spawnExited(realGit, args, { cwd: dir, env, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr); return r.stdout.trimEnd();
    };
    const config = adoptFixture(dir, { base, adapter: false, chain: false, extra: {
      backlog: { dir: 'backlog', cli: 'ops/backlog_cli.mjs', preflight }, landing: { authority }, yolo: { migrations: 'none' },
    } });
    mkdirSync(join(dir, 'ops')); writeFileSync(join(dir, 'ops/backlog_cli.mjs'), '// built-in marker\n');
    writeFileSync(join(dir, 'fixture.txt'), 'fixture\n');
    if (backlogLink) {
      mkdirSync(join(dir, 'tasks'), { recursive: true });
      writeFileSync(join(dir, 'tasks/.gitkeep'), '');
      rmSync(join(dir, 'backlog'), { recursive: true });
      symlinkSync('tasks', join(dir, 'backlog'));
    }
    if (ignored) writeFileSync(join(dir, '.gitignore'), '.orbit/*\n!.orbit/config.json\n'); // as an adopter ignores Orbit's state
    git('init', '-q', '-b', base); hermeticGit(dir); git('add', '.'); git('commit', '-qm', 'base');
    if (name !== 'project') writeFileSync(join(dir, '.git/fixture-name'), repo);
    const origin = join(root, name === 'project' ? 'origin.git' : `${name}.git`); git('init', '-q', '--bare', origin); hermeticGit(origin);
    git('remote', 'add', 'origin', origin); git('push', '-qu', 'origin', base);
    if (yolo) {
      mkdirSync(dirname(yoloFile), { recursive: true });
      yoloOn[dir] = { since: '2026-10-15' }; writeFileSync(yoloFile, JSON.stringify(yoloOn));
    }
    writeFileSync(ghState, JSON.stringify({ required, method, checks: 'pass', rules: [], mergeStateStatus: 'CLEAN' }));
    const set = patch => writeFileSync(ghState, JSON.stringify({ ...JSON.parse(readFileSync(ghState)), ...patch }));
    const remote = () => JSON.parse(readFileSync(ghState));
    const branches = () => git('for-each-ref', '--format=%(refname:short)', 'refs/heads/chore/mint-*').split('\n').filter(Boolean);
    const clean = () => { assert.equal(git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1); };
    // A pre-commit hook that records that this project's hook ran (or refuses, printing a marker).
    const hook = ({ refuse = false } = {}) => {
      const file = join(dir, '.git/hooks/pre-commit'), ran = join(root, `${name}-hook-ran`);
      writeFileSync(file, refuse ? `#!/bin/sh\necho ${name}-hook-refusal >&2\nexit 1\n` : `#!/bin/sh\nprintf ran > '${ran}'\n`); chmodSync(file, 0o755);
      return () => existsSync(ran);
    };
    return { name, repo, main: dir, base, origin, config, git, set, remote, branches, clean, hook,
      saveConfig: () => writeFileSync(join(dir, '.orbit/config.json'), JSON.stringify(config)),
      heads: () => git('ls-remote', '--heads', 'origin').split('\n').filter(Boolean).map(l => l.split('\t')[1]) };
  };
  const own = project('project', main, { yolo, authority, ignored, preflight, required, method, backlogLink });
  const { config, set } = own;
  const draft = join(root, 'draft.md'); writeFileSync(draft, source());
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
const fs = require('fs'), path = require('path'), a = process.argv.slice(2);
const marker = path.join(process.cwd(), '.git/fixture-name');
const repo = a.includes('--repo') ? a[a.indexOf('--repo')+1] : a[0] === 'api' ? a[1].split('/').slice(1, 3).join('/')
  : fs.existsSync(marker) ? fs.readFileSync(marker, 'utf8').trim() : 'fixture/project';
const stateFile = repo === 'fixture/project' ? process.env.GH_STATE : path.join(path.dirname(process.env.GH_STATE), 'gh-' + repo.replace('/', '-') + '.json');
const s = JSON.parse(fs.readFileSync(stateFile));
${barrier}
const body = a.includes('--body-file') ? fs.readFileSync(a[a.indexOf('--body-file')+1] === '-' ? 0 : a[a.indexOf('--body-file')+1], 'utf8') : null;
fs.appendFileSync(process.env.GH_LOG, JSON.stringify({ argv: a, cwd: process.cwd(), repo, body }) + '\\n');
const out = x => console.log(JSON.stringify(x));
const save = () => fs.writeFileSync(stateFile, JSON.stringify(s));
if (s.error === a.slice(0,2).join(' ')) { console.error('fixture GitHub failure'); process.exit(1); }
if (a[0] === 'repo') out({ nameWithOwner: repo, mergeCommitAllowed: s.method === 'merge', squashMergeAllowed: s.method === 'squash', rebaseMergeAllowed: s.method === 'rebase' });
else if (a[0] === 'api') out(s.rules);
else if (a[1] === 'list') out(s.pr ? [s.pr] : []);
else if (a[1] === 'create') {
  s.pr = { number: 42, state: 'OPEN', baseRefName: a[a.indexOf('--base')+1], headRefName: a[a.indexOf('--head')+1], isCrossRepository: false, url: 'https://example.invalid/pull/42' }; save(); pause('pr'); console.log(s.pr.url);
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
  const { git, remote, branches, clean } = own;
  const groups = [];
  const start = step => { const child = spawn(CLI, ['mint', '--from', draft], { cwd: main, env: { ...env, FIXTURE_PAUSE: step }, detached: true, stdio: 'ignore' }); groups.push(child.pid); return child; };
  // Another adopted project in the same HOME; its attempt records live in its own state folder.
  const addProject = (name, opts) => {
    const other = project(name, join(home, name), opts);
    const records = () => {
      const dir = join(other.main, '.orbit/mint-land');
      return existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(join(dir, f)))) : [];
    };
    return { ...other, receipt: () => records()[0] ?? null, calls: () => calls().filter(c => c.repo === other.repo) };
  };
  t.after(async () => { await endGroups(groups); rmSync(root, { recursive: true, force: true }); });
  return { root, home, main, draft, config, env, git, run, calls, set, receipt, remote, branches, clean, start, own, addProject };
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
  for (const key of ['id', 'file', 'stamps', 'tasks']) delete incomplete[key];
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
  for (const key of ['id', 'file', 'stamps', 'tasks']) delete incomplete[key];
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

// --repo: a session in one project mints into another adopted project's main checkout (EN-MWYBQFJRRI8X).
// The session's own project disagrees with both targets on every input it could leak: base branch, landing
// authority, a refusing preflight and hook, and (in turn) its yolo state.
const holdsTarget = /(^|[\s;&|(])cd\s|git\s+-C\b/;
for (const sessionYolo of [false, true]) test(`--repo lands under the target's config, hooks and yolo, never the session's: session yolo=${sessionYolo}`, t => {
  const fx = fixture(t, { yolo: sessionYolo, authority: 'lander', preflight: [{ name: 'session project', run: 'echo session-preflight-ran; exit 1', deps: false }] });
  const ownHook = fx.own.hook();
  const targets = [true, false].map(yolo => {
    const name = yolo ? 'yolo-target' : 'plain-target';
    const target = fx.addProject(name, { yolo, base: 'trunk', preflight: [{ name: 'target project', run: `echo preflight-of-${name}`, deps: false }] });
    return { yolo, target, hookRan: target.hook() };
  });
  const ownHeads = fx.own.heads();
  for (const { yolo, target, hookRan } of targets) {
    const r = fx.run(['--repo', target.main]); ok(r);
    assert.doesNotMatch(r.stdout + r.stderr, holdsTarget);
    assert.match(r.stdout, new RegExp(`target project: passed\\npreflight-of-${target.name}`));
    assert.doesNotMatch(r.stdout, /session-preflight-ran/);
    const a = target.receipt(); assert.ok(a?.id, 'the attempt is recorded in the target\'s state folder');
    assert.ok(hookRan(), `${target.name}'s pre-commit hook ran`);
    assert.ok(target.heads().includes(`refs/heads/${a.branch}`), `${target.name}'s origin received the branch`);
    assert.equal(target.git('diff', '--name-status', 'origin/trunk', `origin/${a.branch}`), `A\tbacklog/${a.id.toLowerCase()}.md`);
    assert.equal(target.calls().filter(c => c.argv[1] === 'create').length, 1, `${target.name} received a pull request`);
    assert.ok(target.calls().find(c => c.argv[1] === 'create').argv.includes('trunk'));
    const remote = target.remote();
    assert.equal(remote.label, undefined, 'the session\'s lander authority is never read');
    if (yolo) { assert.ok(remote.merge?.includes('--merge'), 'the target in yolo is landed'); assert.equal(a.state, 'merged'); }
    else {
      assert.equal(remote.merge, undefined); assert.equal(a.state, 'proposed');
      assert.match(r.stdout.trim().split('\n').at(-1), /no merge was requested/);
    }
    target.clean(); assert.equal(target.git('status', '--porcelain'), '');
  }
  assert.equal(ownHook(), false, 'the session\'s own hook never ran');
  assert.deepEqual(fx.own.heads(), ownHeads); assert.deepEqual(fx.branches(), []);
  assert.equal(fx.receipt(), null); assert.equal(fx.remote().pr, undefined);
  assert.deepEqual(fx.calls().filter(c => c.repo === 'fixture/project'), []);
});

test('--repo naming the session\'s own repository behaves exactly as with no --repo', t => {
  const fx = fixture(t), ran = fx.own.hook();
  const r = fx.run(['--repo', fx.main]); ok(r);
  const a = fx.receipt(); assert.ok(a?.id, 'the attempt is recorded in the session\'s own state folder');
  assert.ok(ran()); assert.equal(fx.git('diff', '--name-status', 'origin/staging', `origin/${a.branch}`), `A\t${a.file}`);
  assert.match(r.stdout.trim().split('\n').at(-1), /no merge was requested/);
  assert.equal(existsSync(join(fx.main, '.orbit/mint-land')), false); fx.clean();
});

for (const kind of ['worktree', 'subfolder', 'plain folder', 'unadopted repository', 'installed copy', 'custom backlog']) test(`--repo refuses a ${kind} before cutting`, t => {
  const fx = fixture(t), target = fx.addProject('target');
  let path = target.main, expect;
  if (kind === 'worktree') {
    path = join(fx.root, 'target-worktree'); target.git('worktree', 'add', '-q', '-b', 'side', path);
    expect = new RegExp(`a worktree; name its main checkout, ${target.main}`);
  }
  if (kind === 'subfolder') { path = join(target.main, 'ops'); expect = new RegExp(`name its main checkout, ${target.main}`); }
  if (kind === 'plain folder') { path = join(fx.root, 'plain'); mkdirSync(path); expect = /not a git checkout/; }
  if (kind === 'unadopted repository') { rmSync(join(target.main, '.orbit/config.json')); expect = /has not adopted Orbit/; }
  if (kind === 'installed copy') {
    mkdirSync(join(fx.home, '.claude/plugins'), { recursive: true });
    writeFileSync(join(fx.home, '.claude/plugins/known_marketplaces.json'), JSON.stringify({ orbit: { source: { source: 'directory', path: target.main } } }));
    expect = /installed copy/;
  }
  if (kind === 'custom backlog') {
    target.config.backlog.cli = 'ops/custom.mjs'; writeFileSync(join(target.main, 'ops/custom.mjs'), '// custom'); target.saveConfig();
    expect = /built-in backlog/;
  }
  const heads = target.heads(), r = fx.run(['--repo', path]); failed(r); assert.match(r.stderr, expect);
  assert.deepEqual(target.branches(), []); assert.deepEqual(target.heads(), heads); assert.deepEqual(fx.calls(), []);
  assert.equal(target.receipt(), null); assert.deepEqual(fx.branches(), []);
});

test('--repo: the target\'s hook refusal is printed, and the worktree and branch are removed', t => {
  const fx = fixture(t), target = fx.addProject('target', { yolo: true }); target.hook({ refuse: true });
  const heads = target.heads(), r = fx.run(['--repo', target.main]); failed(r);
  assert.match(r.stderr, /target-hook-refusal/);
  target.clean(); assert.deepEqual(target.branches(), []); assert.deepEqual(target.heads(), heads);
  assert.deepEqual(target.calls().filter(c => ['create', 'edit', 'merge', 'comment'].includes(c.argv[1])), []);
  assert.equal(target.receipt().state, 'failed');
});

// --pr: a session that did not start the attempt repairs its pull request.
const repaired = () => `${source()}\nRepaired by a session that did not start the attempt.\n`;
for (const across of [false, true]) test(`--pr repairs a mint pull request this attempt record does not know, --repo=${across}`, t => {
  const fx = fixture(t);
  const target = across ? fx.addProject('target') : { ...fx.own, receipt: fx.receipt, calls: fx.calls };
  const other = join(fx.root, 'another-session.md'); writeFileSync(other, source());
  const first = spawnExited(CLI, ['mint', '--from', other, ...(across ? ['--repo', target.main] : [])], { cwd: fx.main, env: fx.env, encoding: 'utf8', timeout: 30000 });
  ok(first); const a = target.receipt();
  // The other session's attempt record and local branch are gone, as on another machine.
  rmSync(across ? join(target.main, '.orbit/mint-land') : join(fx.env.ORBIT_STATE_DIR, 'mint-land'), { recursive: true });
  target.git('branch', '-D', a.branch);
  writeFileSync(fx.draft, repaired());
  const r = fx.run(['--pr', '42', ...(across ? ['--repo', target.main] : [])]); ok(r);
  assert.doesNotMatch(r.stdout + r.stderr, holdsTarget);
  const b = target.receipt();
  assert.equal(b.branch, a.branch); assert.equal(b.id, a.id); assert.deepEqual(b.stamps, a.stamps); assert.equal(b.pr, 42);
  assert.equal(target.git('rev-parse', `origin/${b.branch}^`), a.head, 'a second commit, pushed without force');
  assert.equal(target.git('rev-parse', `origin/${b.branch}`), b.head);
  assert.equal(target.git('show', `origin/${b.branch}:${b.file}`), stampDraft(repaired(), a.stamps).trimEnd());
  assert.equal(target.git('diff', '--name-status', `origin/${target.base}`, `origin/${b.branch}`), `A\t${b.file}`);
  assert.equal(target.calls().filter(c => c.argv[1] === 'create').length, 1);
  assert.ok(target.calls().some(c => c.argv[1] === 'edit' && c.argv.includes('--body-file')));
  target.clean();
});

for (const kind of ['merged', 'closed', 'not a mint branch', 'a file outside the backlog', 'a running attempt']) test(`--pr refuses ${kind}`, async t => {
  const fx = fixture(t), second = join(fx.root, 'second.md'); writeFileSync(second, repaired());
  let child, expect;
  if (kind === 'a running attempt') { child = fx.start('pr'); await paused(fx); expect = /held by a running mint attempt/; }
  else ok(fx.run());
  if (kind === 'merged' || kind === 'closed') { fx.set({ pr: { ...fx.remote().pr, state: kind.toUpperCase() } }); expect = new RegExp(`is ${kind}`); }
  if (kind === 'not a mint branch') {
    fx.git('push', '-q', 'origin', 'staging:feat/other'); fx.set({ pr: { ...fx.remote().pr, headRefName: 'feat/other' } }); expect = /not a chore\/mint-\* branch/;
  }
  if (kind === 'a file outside the backlog') {
    const branch = fx.remote().pr.headRefName;
    fx.git('switch', '-q', branch); writeFileSync(join(fx.main, 'fixture.txt'), 'changed\n'); fx.git('commit', '-qam', 'not a task');
    fx.git('push', '-q', 'origin', branch); fx.git('switch', '-q', 'staging'); fx.git('branch', '-D', branch);
    rmSync(join(fx.env.ORBIT_STATE_DIR, 'mint-land'), { recursive: true });
    expect = /changes fixture.txt; --pr repairs only new task files/;
  }
  const refs = fx.git('ls-remote', 'origin'), before = fx.calls().length, branches = fx.branches();
  const r = spawnExited(CLI, ['mint', '--from', second, '--pr', '42'], { cwd: fx.main, env: fx.env, encoding: 'utf8', timeout: 30000 });
  failed(r); assert.match(r.stderr, expect);
  assert.equal(fx.git('ls-remote', 'origin'), refs);
  assert.deepEqual(fx.calls().slice(before).filter(c => ['create', 'edit', 'merge', 'comment'].includes(c.argv[1])), []);
  assert.deepEqual(fx.branches(), branches, 'a refused --pr leaves no branch of its own');
  if (child) await endGroups([child.pid]);
});

// A repeated --from: several drafts, one pull request; MINT-ID-<n> names the run's n-th draft.
const follower = (deps = '[MINT-ID-1]') => source().replace('title: Finished task', 'title: Follow-on task')
  .replace('depends_on: []', `depends_on: ${deps}`).replace('A complete task MINT-ID', 'A follow-on of MINT-ID-1 (mint-id-1.md), itself MINT-ID');
test('a repeated --from lands several drafts as one pull request and resolves depends_on placeholders', t => {
  const fx = fixture(t), second = join(fx.root, 'second.md'); writeFileSync(second, follower());
  const r = fx.run(['--from', second]); ok(r);
  const a = fx.receipt(), [one, two] = a.tasks.map(task => task.id);
  assert.equal(a.tasks.length, 2); assert.notEqual(one, two);
  assert.equal(fx.git('diff', '--name-status', 'origin/staging', `origin/${a.branch}`).split('\n').sort().join('\n'),
    [`A\tbacklog/${one.toLowerCase()}.md`, `A\tbacklog/${two.toLowerCase()}.md`].sort().join('\n'));
  const task = fx.git('show', `origin/${a.branch}:backlog/${two.toLowerCase()}.md`), { fm, body } = parseTask(task);
  assert.deepEqual(fm.depends_on, [one]); assert.equal(fm.title, 'Follow-on task');
  assert.equal(body.trim(), `A follow-on of ${one} (${one.toLowerCase()}.md), itself ${two}, with output ${two.toLowerCase()}.md.`);
  assert.equal(parseTask(fx.git('show', `origin/${a.branch}:backlog/${one.toLowerCase()}.md`)).fm.title, 'Finished task');
  const creates = fx.calls().filter(c => c.argv[1] === 'create');
  assert.equal(creates.length, 1); assert.match(creates[0].body, new RegExp(`Mint ${one}: Finished task\\nMint ${two}: Follow-on task`));
  fx.clean();
});

test('one failing draft of several lands none of them', t => {
  const fx = fixture(t), second = join(fx.root, 'second.md'); writeFileSync(second, follower().replace('points: 1', 'points: -1'));
  const refs = fx.git('ls-remote', 'origin'), r = fx.run(['--from', second]); failed(r);
  assert.match(r.stderr, /points: a whole number/);
  assert.equal(fx.git('ls-remote', 'origin'), refs); assert.deepEqual(fx.calls(), []); assert.deepEqual(fx.branches(), []); fx.clean();
});

for (const [kind, first, deps, expect] of [
  ['drafts that name each other', '[MINT-ID-2]', '[MINT-ID-1]', /cycle: MINT-ID-1 -> MINT-ID-2 -> MINT-ID-1/],
  ['a draft that names itself', '[]', '[MINT-ID-2]', /cycle: MINT-ID-2 -> MINT-ID-2/],
  ['a placeholder past the run', '[]', '[MINT-ID-3]', /MINT-ID-3 names no draft of this run/],
]) test(`refuses ${kind} in depends_on before cutting`, t => {
  const fx = fixture(t), second = join(fx.root, 'second.md');
  writeFileSync(fx.draft, source().replace('depends_on: []', `depends_on: ${first}`)); writeFileSync(second, follower(deps));
  const r = fx.run(['--from', second]); failed(r); assert.match(r.stderr, expect);
  assert.deepEqual(fx.branches(), []); assert.deepEqual(fx.calls(), []); assert.equal(fx.receipt(), null); fx.clean();
});

// ── EN-MXAA9ZWKRYRM: socrates.specPanelGate enforcement in ops/mint_land.mjs ──

function writePanelFixture(ideasDir, name, { threeSeats = true, rewrite = true, whitespaceOnly = false } = {}) {
  mkdirSync(ideasDir, { recursive: true });
  const v1 = '# Spec Plan\n\n## Architecture\nSerial polling loop.\n\n## Risks\nUnbounded retry.\n';
  const digests = extractHeadingDigests(v1);
  const bodySha = normalizedBodyDigest(v1);
  const table = [
    '| Reviewer | Status | Reason | Model | How it ran | Critique |',
    '| --- | --- | --- | --- | --- | --- |',
    '| codex | ran |  | gpt-6.2-astra | codex exec, read-only, one turn, astra-62-high | spec.socrates-codex.md |',
    '| claude | ran |  | claude-fable-5-1[1m] | claude -p, read-only, one turn, fable-high | spec.socrates-claude.md |',
    threeSeats
      ? '| antigravity | ran |  | gemini-4-carbon-high | /usr/bin/sandbox-exec, scratch checkout, high effort, carbon-sub-high | spec.socrates-antigravity.md |'
      : '| antigravity | unavailable | non-darwin: Carbon needs macOS sandbox-exec | gemini-4-carbon-high | not run | spec.socrates-antigravity.md |',
  ].join('\n');
  const notePath = join(ideasDir, `${name}.md`);
  const recordPath = join(ideasDir, `${name}.socrates-panel.md`);
  const record = [
    '# Socrates panel',
    '',
    `Document: ${notePath}`,
    `Normalized body SHA-256: ${bodySha}`,
    '',
    table,
    '',
    '### Pre-review section digests',
    '',
    '| Heading | SHA-256 |',
    '| --- | --- |',
    ...digests.map((d) => `| ${d.heading} | ${d.sha256} |`),
    '',
  ].join('\n');
  const v2Body = whitespaceOnly
    ? v1.replace('Serial polling loop.', 'Serial   polling  loop.  \n')
    : rewrite
      ? v1.replace('Serial polling loop.', 'Parallel blinded Promise.all panel execution.')
      : v1;
  const note = [
    v2Body,
    '## Adversarial review',
    '',
    table,
    '',
    '| ID | Disposition | Targets | Reason | Raised by | Disagreement | Challenge |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    '| F1 | Accepted | ## Architecture | Switched to parallel panel | codex, claude | None | Serial loop triples latency |',
    '',
    '**Synthesis:** Accepted parallel execution and rewrote Architecture.',
    '',
  ].join('\n');
  writeFileSync(notePath, note);
  writeFileSync(recordPath, record);
  return { notePath, recordPath };
}

test('EN-MXAA9ZWKRYRM: needsSpecPanelGate triggers on RS/AR/NF/EN, multi-task waves, and consequence: high', () => {
  for (const type of ['RS', 'AR', 'NF', 'EN']) {
    const need = needsSpecPanelGate({ tasks: [{ type, spec: { consequence: 'low' } }] });
    assert.equal(need.required, true, type);
    assert.ok(need.gatedTypes.includes(type), type);
  }
  assert.equal(needsSpecPanelGate({ tasks: [{ type: 'BF', spec: { consequence: 'low' } }] }).required, false);
  assert.equal(needsSpecPanelGate({ tasks: [{ type: 'DO', spec: { consequence: 'low' } }] }).required, false);
  assert.equal(needsSpecPanelGate({ tasks: [{ type: 'CH', spec: { consequence: 'low' } }] }).required, false);

  const wave = needsSpecPanelGate({ tasks: [{ type: 'BF' }, { type: 'BF' }] });
  assert.equal(wave.required, true);
  assert.ok(wave.reasons.some((r) => /multi-task wave/.test(r)));

  const declaredHigh = needsSpecPanelGate({ tasks: [{ type: 'BF', spec: { consequence: 'high' } }] });
  assert.equal(declaredHigh.required, true);
  assert.ok(declaredHigh.reasons.includes('consequence: high'));

  const pathHigh = needsSpecPanelGate({ tasks: [{ type: 'BF', spec: { consequence: 'low', effects: { writes: ['.githooks/pre-commit'] } } }] });
  assert.equal(pathHigh.required, true);
  assert.ok(pathHigh.reasons.includes('consequence: high'));
});

test('EN-MXAA9ZWKRYRM: verifySpecPanelGate enforces platform-aware seats, rewrite digests, and --allow-degraded/--skip-panel', t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'mint-panel-gate-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const ideas = join(root, 'ideas');
  const twoSeat = writePanelFixture(ideas, 'two-seat', { threeSeats: false, rewrite: true });
  const threeSeat = writePanelFixture(ideas, 'three-seat', { threeSeats: true, rewrite: true });
  const wsOnly = writePanelFixture(ideas, 'ws-only', { threeSeats: true, whitespaceOnly: true });

  // Linux accepts codex + claude; Darwin refuses without antigravity unless explicit allowDegraded is given.
  const okLinux = verifySpecPanelGate({ enabled: true, tasks: [{ type: 'NF' }], note: twoSeat.notePath, main: root, ideas, platform: 'linux' });
  assert.equal(okLinux.ok, true);
  assert.deepEqual(okLinux.reviewersRan, ['codex', 'claude']);

  assert.throws(
    () => verifySpecPanelGate({ enabled: true, tasks: [{ type: 'NF' }], note: twoSeat.notePath, main: root, ideas, platform: 'darwin' }),
    /antigravity must have run on gemini-4-carbon-high/,
  );
  const okDegraded = verifySpecPanelGate({
    enabled: true, tasks: [{ type: 'NF' }], note: twoSeat.notePath, allowDegraded: 'Carbon billing depleted', main: root, ideas, platform: 'darwin',
  });
  assert.equal(okDegraded.ok, true);
  assert.equal(okDegraded.degraded, 'Carbon billing depleted');

  const okDarwin = verifySpecPanelGate({ enabled: true, tasks: [{ type: 'NF' }], note: threeSeat.notePath, main: root, ideas, platform: 'darwin' });
  assert.equal(okDarwin.ok, true);
  assert.deepEqual(okDarwin.reviewersRan, ['codex', 'claude', 'antigravity']);

  // 1-whitespace edit on targeted section is refused.
  assert.throws(
    () => verifySpecPanelGate({ enabled: true, tasks: [{ type: 'NF' }], note: wsOnly.notePath, main: root, ideas, platform: 'darwin' }),
    /normalized content digest is unchanged/,
  );

  // Blank skipPanel / allowDegraded refuse even when gate is disabled.
  assert.throws(() => verifySpecPanelGate({ enabled: false, tasks: [{ type: 'BF' }], skipPanel: '   ', main: root }), /--skip-panel requires a non-empty reason/);
  assert.throws(() => verifySpecPanelGate({ enabled: false, tasks: [{ type: 'BF' }], allowDegraded: '', main: root }), /--allow-degraded requires a non-empty reason/);
});

test('EN-MXAA9ZWKRYRM: orbit mint --from enforces socrates.specPanelGate with --note, origin.note, and --skip-panel provenance', t => {
  const fx = fixture(t);
  fx.config.socrates = { specPanelGate: true };
  fx.own.saveConfig();
  const ideas = join(fx.home, 'project-ideas');
  const verified = writePanelFixture(ideas, 'verified-spec', { threeSeats: true, rewrite: true });
  const wsBad = writePanelFixture(ideas, 'ws-spec', { threeSeats: true, whitespaceOnly: true });

  // 1. NF draft without --note is refused before cutting any worktree/branch or calling gh.
  const missing = fx.run(['--check']);
  failed(missing);
  assert.match(missing.stderr, /socrates\.specPanelGate requires a verified panel-synthesized spec\/plan note/);
  assert.deepEqual(fx.branches(), []);
  assert.deepEqual(fx.calls(), []);
  fx.clean();

  // 2. NF draft with unrewritten (whitespace-only) note is refused.
  const wsRes = fx.run(['--note', wsBad.notePath, '--check']);
  failed(wsRes);
  assert.match(wsRes.stderr, /normalized content digest is unchanged/);
  assert.deepEqual(fx.branches(), []);
  fx.clean();

  // 3. NF draft with blank --skip-panel is refused.
  const blankSkip = fx.run(['--skip-panel', '   ', '--check']);
  failed(blankSkip);
  assert.match(blankSkip.stderr, /--skip-panel requires a non-empty reason/);

  // 4. Low-consequence BF draft needs no --note even when specPanelGate is true.
  const bfDraft = join(fx.root, 'bf-low.md');
  writeFileSync(bfDraft, `---
title: Low-consequence bugfix
type: BF
kind: bugfix
owner: agent
stream: implement
points: 1
depends_on: []
acceptance_criteria:
  - id: AC1
    text: Regression fails before fix
    covers: regression-test
    check: { command: test -f not-fixed, expected_exit: 0 }
    done: false
  - id: AC2
    text: The whole suite passes
    covers: suite-green
    check: { command: npm test, expected_exit: 0 }
    done: false
---
A small bugfix MINT-ID.
`);
  const bfOk = spawnExited(CLI, ['mint', '--from', bfDraft, '--check'], { cwd: fx.main, env: fx.env, encoding: 'utf8', timeout: 30000 });
  ok(bfOk);
  fx.clean();

  // 5. Two low-consequence BF drafts (multi-task wave >= 2) ARE gated without --note.
  const bfDraft2 = join(fx.root, 'bf-low-2.md');
  writeFileSync(bfDraft2, readFileSync(bfDraft, 'utf8').replace('title: Low-consequence bugfix', 'title: Second bugfix'));
  const waveFail = spawnExited(CLI, ['mint', '--from', bfDraft, '--from', bfDraft2, '--check'], { cwd: fx.main, env: fx.env, encoding: 'utf8', timeout: 30000 });
  failed(waveFail);
  assert.match(waveFail.stderr, /multi-task wave \(2 tasks\/members\)/);

  // 6. Verified --note passes and stamps Spec panel gate provenance into PR body and attempt receipt.
  const okVerified = fx.run(['--note', verified.notePath]);
  ok(okVerified);
  const receipt = JSON.parse(readFileSync(mintPaths(fx.main, fx.draft, fx.env.ORBIT_STATE_DIR).status, 'utf8'));
  assert.equal(receipt.panelGate.skipped, false);
  assert.deepEqual(receipt.panelGate.reviewersRan, ['codex', 'claude', 'antigravity']);
  const createCall = fx.calls().find((c) => c.argv[1] === 'create');
  assert.match(createCall.body, /Spec panel gate: verified \(verified-spec\.md; seats: codex, claude, antigravity\)/);
  fx.clean();

  // 7. Explicit --skip-panel records skip provenance in PR body and receipt.
  fx.set({ pr: null });
  const skipDraft = join(fx.root, 'skip-draft.md');
  writeFileSync(skipDraft, source().replace('title: Finished task', 'title: Emergency override task'));
  const okSkip = spawnExited(CLI, ['mint', '--from', skipDraft, '--skip-panel', 'Operator approved emergency spec'], {
    cwd: fx.main, env: fx.env, encoding: 'utf8', timeout: 30000,
  });
  ok(okSkip);
  const skipReceipt = JSON.parse(readFileSync(mintPaths(fx.main, skipDraft, fx.env.ORBIT_STATE_DIR).status, 'utf8'));
  assert.equal(skipReceipt.panelGate.skipped, true);
  assert.equal(skipReceipt.panelGate.skipReason, 'Operator approved emergency spec');
  const skipCreate = fx.calls().filter((c) => c.argv[1] === 'create').at(-1);
  assert.match(skipCreate.body, /Spec panel gate: skipped \(--skip-panel: Operator approved emergency spec\)/);
  fx.clean();

  // 8. Draft carrying origin.note automatically resolves its verified panel note without --note flag.
  const originDraft = join(fx.root, 'origin-draft.md');
  writeFileSync(originDraft, source().replace('title: Finished task', 'title: Origin note task').replace('origin: { by: agent }', `origin: { by: operator, via: seedling, note: ${JSON.stringify(verified.notePath)} }`));
  const okOrigin = spawnExited(CLI, ['mint', '--from', originDraft, '--check'], { cwd: fx.main, env: fx.env, encoding: 'utf8', timeout: 30000 });
  ok(okOrigin);
  assert.match(okOrigin.stdout, /Spec panel gate: verified \(verified-spec\.md/);
  fx.clean();
});

// ── T-MXAB597NJB5K: the confined landing orbit bugbash approve shares (ops/bugbash_approve.mjs) ──
const BF_OPEN = 'BF-MXEXISTING01', BF_DONE = 'BF-MXCLOSED0001';
const bfFile = (id, status) => `---
id: ${id}
title: "Defect ${id}"
type: BF
status: ${status}
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-01
origin: { by: operator }
acceptance_criteria: []
---

The report of ${id}.
`;
// The bugbash approval's call into mintFrom, made in its own process with the fixture's environment and PATH.
function bugbashFixture(t, opts = {}) {
  const fx = fixture(t, opts);
  fx.config.socrates = { specPanelGate: true };
  fx.own.saveConfig();
  for (const [id, status] of [[BF_OPEN, 'TODO'], [BF_DONE, 'DONE']]) writeFileSync(join(fx.main, 'backlog', `${id.toLowerCase()}.md`), bfFile(id, status));
  fx.git('add', '.'); fx.git('commit', '-qm', 'open and closed BF tasks'); fx.git('push', '-q', 'origin', 'staging');
  const mint = (bugbash, { approval = { command: 'orbit bugbash approve run-1', at: '2026-12-08T00:00:00.000Z', tty: true }, env = {} } = {}) => spawnExited(process.execPath, ['--input-type=module', '-e',
    `import { mintFrom } from ${JSON.stringify(new URL('../ops/mint_land.mjs', import.meta.url).href)};
try { mintFrom({ from: [process.argv[1]], bugbash: JSON.parse(process.argv[2]), operatorApproval: JSON.parse(process.argv[3]) }); }
catch (e) { console.error('mint: ' + e.message); process.exitCode = 1; }`, fx.draft, JSON.stringify(bugbash), JSON.stringify(approval)],
  { cwd: fx.main, env: { ...fx.env, ...env }, encoding: 'utf8', timeout: 30000 });
  const extras = (more = {}) => ({ tests: [{ path: 'tests/bugbash/run-1-f1.test.mjs', text: "// pending reproducer for MINT-ID-1\n" }],
    updates: [{ id: BF_OPEN, append: '## Bugbash\n\nMember of MINT-ID-1.' }], ...more });
  return { ...fx, mint, extras };
}

test('bugbash approve lands its new task, the selected open BF and a pending test in one confined pull request under socrates.specPanelGate', t => {
  const fx = bugbashFixture(t);
  const r = fx.mint(fx.extras()); ok(r);
  const a = fx.receipt(), id = a.id, file = `backlog/${id.toLowerCase()}.md`;
  assert.equal(fx.git('rev-list', '--count', `origin/staging..origin/${a.branch}`), '1');
  assert.deepEqual(fx.git('diff', '--name-status', 'origin/staging', `origin/${a.branch}`).split('\n').sort(),
    [`A\t${file}`, 'A\ttests/bugbash/run-1-f1.test.mjs', `M\tbacklog/${BF_OPEN.toLowerCase()}.md`].sort());
  assert.equal(fx.git('show', `origin/${a.branch}:tests/bugbash/run-1-f1.test.mjs`), `// pending reproducer for ${id}`);
  assert.equal(fx.git('show', `origin/${a.branch}:backlog/${BF_OPEN.toLowerCase()}.md`), `${bfFile(BF_OPEN, 'TODO').trimEnd()}\n\n## Bugbash\n\nMember of ${id}.`);
  const body = fx.calls().find(c => c.argv[1] === 'create').body;
  assert.match(body, new RegExp(`Update ${BF_OPEN}: bugbash member and evidence\\nPending test tests/bugbash/run-1-f1\\.test\\.mjs`));
  assert.match(body, /Spec panel gate: operator approval \(orbit bugbash approve run-1 at 2026-12-08T00:00:00\.000Z, at a terminal\) \[type NF\]/);
  assert.deepEqual(a.extras.tests, ['tests/bugbash/run-1-f1.test.mjs']);
  // The same approval run again finds its attempt and publishes nothing new; another payload cannot borrow it.
  ok(fx.mint(fx.extras()));
  assert.equal(fx.calls().filter(c => c.argv[1] === 'create').length, 1);
  const borrowed = fx.mint(fx.extras({ tests: [] })); failed(borrowed);
  assert.match(borrowed.stderr, /attempt belongs to a different bugbash approval/);
  fx.clean();
});

test('bugbash approve refuses any path outside its confinement and an approval from inside an agent session, publishing nothing', t => {
  const fx = bugbashFixture(t);
  const refused = [
    [fx.extras({ tests: [{ path: 'scripts/run-1-f1.test.mjs', text: 'x' }] }), /scripts\/run-1-f1\.test\.mjs is not under the test root tests\/bugbash/],
    [fx.extras({ tests: [{ path: 'tests/bugbash/../../backlog/x.md', text: 'x' }] }), /parent traversal/],
    [fx.extras({ updates: [{ id: 'NF-111111111111', append: 'x' }] }), /NF-111111111111 is not a BF task id/],
    [fx.extras({ updates: [{ id: BF_DONE, append: 'x' }] }), new RegExp(`updates only an open BF task: ${BF_DONE} is DONE`)],
    [fx.extras({ updates: [{ id: 'BF-MXNOTHERE001', append: 'x' }] }), /updates only an existing open BF task: backlog\/bf-mxnothere001\.md is not on staging/],
  ];
  for (const [extras, message] of refused) {
    const r = fx.mint(extras); failed(r); assert.match(r.stderr, message);
  }
  const inside = fx.mint(fx.extras(), { env: { CLAUDECODE: '1' } }); failed(inside);
  assert.match(inside.stderr, /operator approval is the operator's act, not an agent session's \(claude\)/);
  assert.deepEqual(fx.calls(), []); assert.deepEqual(fx.branches(), []);
  assert.equal(fx.git('ls-remote', '--heads', 'origin'), fx.git('ls-remote', '--heads', 'origin', 'staging'));
  fx.clean();
});

test('bugbash approve refuses a change its checks or hooks make outside the confined paths', t => {
  const fx = bugbashFixture(t, { preflight: [{ name: 'extra change', run: 'echo extra > tests/other.test.mjs', deps: false }] });
  const r = fx.mint(fx.extras()); failed(r);
  assert.match(r.stderr, /bugbash approve may change only its new task files, the selected open BF tasks and pending tests under tests\/bugbash/);
  assert.deepEqual(fx.calls(), []); assert.deepEqual(fx.branches(), []); fx.clean();
});

test('bugbash approve confines updated BF criteria to pending reproducers and safe front-matter layouts', t => {
  const fx = bugbashFixture(t);
  const testPath = 'tests/bugbash/run-1-f1.test.mjs';
  const criterion = { covers: 'regression-test', text: 'Reproducer passes', check: { command: `node --test ${testPath} && ! grep -q bugbash-pending ${testPath}`, expected_exit: 0 } };
  const refused = [
    [fx.extras({ updates: [{ id: BF_OPEN, append: '## Bugbash', criterion: { ...criterion, check: { command: 'echo pwn', expected_exit: 0 } } }] }), /must be a pending-reproducer command/],
    [fx.extras({ updates: [{ id: BF_OPEN, append: '## Bugbash', criterion: { ...criterion, check: { command: 'node --test tests/bugbash/other.test.mjs && ! grep -q bugbash-pending tests/bugbash/other.test.mjs', expected_exit: 0 } } }] }), /not among this approval's pending tests/],
    [fx.extras({ updates: [{ id: BF_OPEN, append: '## Bugbash', criterion: { ...criterion, check: { command: criterion.check.command, expected_exit: 1 } } }] }), /expected_exit must be 0/],
    [fx.extras({ updates: [{ id: BF_OPEN, append: '## Bugbash', criterion: { ...criterion, covers: 'docs-accurate' } }] }), /covers must be regression-test/],
    [fx.extras({ updates: [{ id: BF_OPEN, append: '## Bugbash', criterion: { ...criterion, done: true } }] }), /unexpected field done/],
    [fx.extras({ updates: [{ id: BF_OPEN, append: '## Bugbash', extra: 'nope', criterion }] }), /unexpected field extra/],
    [fx.extras({ updates: [{ id: BF_OPEN, append: '## Bugbash', suite: 'sh -c bad', criterion }] }), /suite must be "npm test" or "node --test"/],
    [fx.extras({ updates: [{ id: BF_OPEN, append: '## Bugbash', suite: 'node --test' }] }), /names suite without a criterion/],
  ];
  for (const [extras, message] of refused) {
    const r = fx.mint(extras); failed(r); assert.match(r.stderr, message);
  }
  assert.deepEqual(fx.calls(), []); assert.deepEqual(fx.branches(), []);
  // An uneditable multi-line flow layout is refused before publishing anything.
  writeFileSync(join(fx.main, 'backlog', `${BF_OPEN.toLowerCase()}.md`), bfFile(BF_OPEN, 'TODO').replace('acceptance_criteria: []', 'acceptance_criteria: [\n]'));
  fx.git('add', '.'); fx.git('commit', '-qm', 'multi-line flow list'); fx.git('push', '-q', 'origin', 'staging');
  const badLayout = fx.mint(fx.extras({ updates: [{ id: BF_OPEN, append: '## Bugbash', criterion }] }));
  failed(badLayout); assert.match(badLayout.stderr, /cannot edit safely/);
  assert.deepEqual(fx.calls(), []); assert.deepEqual(fx.branches(), []);
  // Restored to valid layout: confined criterion lands cleanly, and changing the criterion cannot borrow the attempt.
  writeFileSync(join(fx.main, 'backlog', `${BF_OPEN.toLowerCase()}.md`), bfFile(BF_OPEN, 'TODO'));
  fx.git('add', '.'); fx.git('commit', '-qm', 'restore BF'); fx.git('push', '-q', 'origin', 'staging');
  const payload = fx.extras({ updates: [{ id: BF_OPEN, append: '## Bugbash', criterion }] });
  ok(fx.mint(payload));
  const a = fx.receipt(), updated = parseTask(fx.git('show', `origin/${a.branch}:backlog/${BF_OPEN.toLowerCase()}.md`));
  assert.equal(updated.fm.kind, 'bugfix');
  assert.deepEqual(updated.fm.acceptance_criteria.map(c => c.id), ['AC1', 'AC2']);
  assert.equal(updated.fm.acceptance_criteria[0].check.command, criterion.check.command);
  const changed = fx.mint(fx.extras({ updates: [{ id: BF_OPEN, append: '## Bugbash', criterion: { ...criterion, text: 'Changed text' } }] }));
  failed(changed); assert.match(changed.stderr, /attempt belongs to a different bugbash approval/);
  fx.clean();
});

test('bugbashExtras accepts existing T-prefixed type: BF tasks while refusing non-BF T- tasks', t => {
  const fx = bugbashFixture(t);
  const T_BF_OPEN = 'T-MXRETYPE0001';
  const T_BF_DONE = 'T-MXDONEBF0001';
  const T_PLAIN = 'T-MXPLAIN00001';
  const taskFile = (id, type, status = 'TODO') => bfFile(id, status).replace('type: BF', `type: ${type}`);
  writeFileSync(join(fx.main, 'backlog', `${T_BF_OPEN.toLowerCase()}.md`), taskFile(T_BF_OPEN, 'BF', 'TODO'));
  writeFileSync(join(fx.main, 'backlog', `${T_BF_DONE.toLowerCase()}.md`), taskFile(T_BF_DONE, 'BF', 'DONE'));
  writeFileSync(join(fx.main, 'backlog', `${T_PLAIN.toLowerCase()}.md`), taskFile(T_PLAIN, 'T', 'TODO'));
  fx.git('add', '.'); fx.git('commit', '-qm', 're-typed T-* BF and plain T-* tasks'); fx.git('push', '-q', 'origin', 'staging');

  const plainRefused = fx.mint(fx.extras({ updates: [{ id: T_PLAIN, append: '## Bugbash' }] }));
  failed(plainRefused);
  assert.match(plainRefused.stderr, /T-MXPLAIN00001 is not a BF task id/);

  const missingRefused = fx.mint(fx.extras({ updates: [{ id: 'T-MXABSENT0001', append: '## Bugbash' }] }));
  failed(missingRefused);
  assert.match(missingRefused.stderr, /T-MXABSENT0001 is not a BF task id/);

  const doneRefused = fx.mint(fx.extras({ updates: [{ id: T_BF_DONE, append: '## Bugbash' }] }));
  failed(doneRefused);
  assert.match(doneRefused.stderr, new RegExp(`updates only an open BF task: ${T_BF_DONE} is DONE`));
  assert.deepEqual(fx.calls(), []); assert.deepEqual(fx.branches(), []);

  const okRes = fx.mint(fx.extras({ updates: [{ id: T_BF_OPEN, append: '## Bugbash\n\nMember of MINT-ID-1.' }] }));
  ok(okRes);
  const a = fx.receipt();
  assert.match(fx.git('show', `origin/${a.branch}:backlog/${T_BF_OPEN.toLowerCase()}.md`), new RegExp(`## Bugbash\\s+Member of ${a.id}\\.`));
  fx.clean();
});
