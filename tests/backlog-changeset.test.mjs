// Seedling changesets (issue #263): a seedling on a project whose backlog CLI is its own writes its backlog changes as
// data, and the host applies them call by call with that CLI (ops/backlog_changeset.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { changesetPath, isChangesetFile, parseChangeset, resolvedArgv, validate, writeContract } from '../ops/backlog_changeset.mjs';
import { renderBrief } from '../ops/brainstorm_brief.mjs';
import { validate as validateConfig } from '../plugin/lib/config.mjs';

const CLI = join(import.meta.dirname, '../ops/backlog_changeset.mjs');
const CONTRACT = { cli: 'scripts/backlog.mjs', dir: 'docs/backlog', verbs: ['new', 'ac', 'resume'], create: 'new', ifRevision: '--if-revision' };
const WRITE = { verbs: ['new', 'ac', 'resume', 'touch-outside'], create: 'new', ifRevision: '--if-revision' };
const doc = (ops) => `---\n${JSON.stringify({ 'orbit-changeset': 1, ops })}\n---\n\nWhy these changes (for people).\n`;

test('validate accepts a declared, ordered changeset', () => {
  const data = parseChangeset(doc([
    { argv: ['new', 'implement', 'Refund a duplicate invoice'], as: 'NEW-1', why: 'Operator decision (2026-12-05): mint it' },
    { argv: ['ac', 'add', 'NEW-1', 'A duplicate invoice is refunded once'] },
    { argv: ['resume', 'T-EXIST1'], if_revision: '4' },
  ]));
  assert.deepEqual(validate(data, CONTRACT), []);
});

for (const [name, ops, pattern] of [
  ['an undeclared verb', [{ argv: ['done', 'T-1'] }], /"done" is not a declared write verb/],
  ['a reference before its create op', [{ argv: ['ac', 'add', 'NEW-1', 'x'] }, { argv: ['new', 'g', 't'], as: 'NEW-1' }], /NEW-1 is not the "as" of an earlier op/],
  ['"as" on a verb that does not create', [{ argv: ['resume', 'T-1'], as: 'NEW-1' }], /only a new op can name its task/],
  ['a repeated "as"', [{ argv: ['new', 'g', 'a'], as: 'NEW-1' }, { argv: ['new', 'g', 'b'], as: 'NEW-1' }], /already the "as"/],
  ['--json in argv', [{ argv: ['resume', 'T-1', '--json'] }], /leave --json out/],
  ['the revision flag in argv', [{ argv: ['resume', 'T-1', '--if-revision', '3'] }], /put the revision in if_revision/],
  ['a number in argv', [{ argv: ['resume', 7] }], /list of strings/],
  ['an unknown op key', [{ argv: ['resume', 'T-1'], note: 'x' }], /unknown key note/],
  ['a multi-line why', [{ argv: ['resume', 'T-1'], why: 'a\nb' }], /why must be one line/],
]) test(`validate refuses ${name}`, () => {
  assert.match(validate(parseChangeset(doc(ops)), CONTRACT).join('\n'), pattern);
});

test('validate refuses a wrong version, an empty or oversized op list and unknown top-level keys', () => {
  assert.match(validate({ 'orbit-changeset': 2, ops: [{ argv: ['resume', 'T-1'] }] }, CONTRACT).join(), /orbit-changeset must be 1/);
  assert.match(validate({ 'orbit-changeset': 1, ops: [] }, CONTRACT).join(), /nonempty list/);
  assert.match(validate({ 'orbit-changeset': 1, ops: Array(51).fill({ argv: ['resume', 'T-1'] }) }, CONTRACT).join(), /at most 50 ops/);
  assert.match(validate({ 'orbit-changeset': 1, ops: [{ argv: ['resume', 'T-1'] }], extra: 1 }, CONTRACT).join(), /unknown key extra/);
  assert.throws(() => parseChangeset('# no front matter\n'), /YAML front matter/);
});

test('without create or ifRevision declared, "as" and if_revision are refused', () => {
  const bare = { ...CONTRACT, create: null, ifRevision: null };
  const errors = validate({ 'orbit-changeset': 1, ops: [{ argv: ['new', 'g', 't'], as: 'NEW-1' }, { argv: ['resume', 'T-1'], if_revision: '2' }] }, bare).join('\n');
  assert.match(errors, /"as" needs backlog.write.create/);
  assert.match(errors, /if_revision needs backlog.write.ifRevision/);
});

test('resolvedArgv replaces refs exactly, then appends the revision flag and --json', () => {
  const ids = new Map([['NEW-1', 'T-ABC']]);
  assert.deepEqual(resolvedArgv({ argv: ['ac', 'add', 'NEW-1', 'NEW-1 in text stays'], if_revision: '9' }, CONTRACT, ids),
    ['ac', 'add', 'T-ABC', 'NEW-1 in text stays', '--if-revision', '9', '--json']);
});

test('the changeset sits beside its note and is no idea note itself', () => {
  assert.equal(changesetPath('/ideas/2026-12-11-invoice.md'), '/ideas/2026-12-11-invoice.changes.md');
  assert.ok(isChangesetFile('2026-12-11-invoice.changes.md'));
  assert.ok(!isChangesetFile('2026-12-11-invoice.md'));
});

test('writeContract is null on the built-in backlog and without backlog.write', t => {
  const main = realpathSync(mkdtempSync(join(tmpdir(), 'changeset-contract-')));
  t.after(() => rmSync(main, { recursive: true, force: true }));
  mkdirSync(join(main, 'ops'), { recursive: true }); writeFileSync(join(main, 'ops/backlog_cli.mjs'), '// builtin\n');
  assert.equal(writeContract(main, { dir: 'docs/backlog', cli: 'ops/backlog_cli.mjs', write: WRITE }), null);
  assert.equal(writeContract(main, { dir: 'docs/backlog', cli: 'scripts/backlog.mjs' }), null);
  assert.deepEqual(writeContract(main, { dir: 'docs/backlog', cli: 'scripts/backlog.mjs', write: WRITE }).verbs, WRITE.verbs);
});

test('config check reports a malformed backlog.write', () => {
  const base = { orbit: 1, name: 'p', branches: { base: 'main', protected: ['main'] } };
  const messages = (write) => validateConfig({ ...base, backlog: { dir: 'docs/backlog', cli: 'b', write } }).map(e => e.message ?? e).join('\n');
  assert.match(messages({ verbs: [] }), /backlog.write.verbs/);
  assert.match(messages({ verbs: ['new'], create: 'make' }), /backlog.write.create/);
  assert.match(messages({ verbs: ['new'], ifRevision: 'rev' }), /backlog.write.ifRevision/);
  assert.match(messages({ verbs: ['new'], other: 1 }), /backlog.write.other/);
  assert.doesNotMatch(messages(WRITE), /backlog\.write/);
});

// ── the seedling brief and the Ops preview name only paths that exist ──

test('a seedling brief on a project with backlog.write names the changeset, its verbs and a check that exists', () => {
  const note = '/work/ideas/2026-12-11-invoice.md', ops = join(import.meta.dirname, '../ops');
  const brief = renderBrief({ agent: 'claude', topic: 'invoice', sha: 'abc', note, ops, main: '/tmp', backlog: { dir: 'docs/backlog', cli: 'scripts/backlog.mjs', write: WRITE } });
  assert.ok(brief.includes('/work/ideas/2026-12-11-invoice.changes.md'));
  assert.ok(brief.includes('orbit-changeset: 1'));
  assert.ok(brief.includes(`(${WRITE.verbs.join(', ')})`));
  const check = /node '?([^' ]+backlog_changeset\.mjs)'? check/.exec(brief);
  assert.ok(check && existsSync(check[1]), 'the brief\'s check command names a file that exists');
  assert.doesNotMatch(brief, /use wt mint|Ops → MINT|MINT row/);
});

test('a brief and Ops preview without backlog.write name wt mint as the shell command it is', () => {
  const brief = renderBrief({ agent: 'codex', topic: 'x', sha: 'abc', note: '/i/n.md', ops: '/o', main: '/tmp', backlog: { dir: 'docs/backlog', cli: 'scripts/backlog.sh' }, mintInterview: true });
  assert.match(brief, /runs `wt mint` in a terminal \(a shell command, not an Ops menu row\)/);
  assert.doesNotMatch(brief, /changeset/);
  const agents = readFileSync(join(import.meta.dirname, '../ops/agents.zsh'), 'utf8');
  assert.match(agents, /^_wt_mint\(\) \{/m, 'wt mint exists as a shell command');
  const menu = readFileSync(join(import.meta.dirname, '../ops/ops_menu.zsh'), 'utf8');
  assert.doesNotMatch(menu, /Use wt mint with the note path/);
  assert.match(menu, /ORBIT_BACKLOG_WRITE == 1/);
  assert.doesNotMatch(menu, /__mint__\)/, 'no MINT row to point at');
});

// ── apply: a fixture project whose CLI locks with .lock files under the git common dir, as an adopter's does ──

const FIXTURE_CLI = `#!/usr/bin/env node
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const [verb, ...rest] = process.argv.slice(2);
const flag = (k) => { const i = rest.indexOf(k); if (i === -1) return null; const v = rest[i + 1]; rest.splice(i, 2); return v; };
rest.splice(rest.indexOf('--json'), 1);
const rev = flag('--if-revision');
const out = (data) => { console.log(JSON.stringify({ ok: true, data })); process.exit(0); };
const fail = (message) => { console.log(JSON.stringify({ ok: false, error: { message } })); process.exit(1); };
const dir = 'docs/backlog', file = (id) => path.join(dir, id.toLowerCase() + '.md');
const lockDir = path.join(execFileSync('git', ['rev-parse', '--git-common-dir'], { encoding: 'utf8' }).trim(), 'backlog-locks');
const locked = (id, fn) => { fs.mkdirSync(lockDir, { recursive: true }); const l = path.join(lockDir, id + '.lock'); fs.writeFileSync(l, String(process.pid), { flag: 'wx' }); try { return fn(); } finally { fs.unlinkSync(l); } };
const read = (id) => { if (!fs.existsSync(file(id))) fail('no task ' + id); return JSON.parse(fs.readFileSync(file(id), 'utf8').split('\\n')[1]); }; // safety-allow: this one synchronous CLI writes each task file whole
const write = (t) => { t.revision += 1; fs.writeFileSync(file(t.id), '---\\n' + JSON.stringify(t) + '\\n---\\n'); return { id: t.id, revision: t.revision }; };
const guard = (t) => { if (rev !== null && String(t.revision) !== rev) fail('REVISION_CONFLICT: ' + t.id + ' is at revision ' + t.revision); };
if (verb === 'new') { const [group, title] = rest; const id = 'T-' + Buffer.from(title).toString('hex').slice(0, 8).toUpperCase(); out(locked(id, () => write({ id, title, group, status: 'TODO', acs: [], revision: 0 }))); }
if (verb === 'ac' && rest[0] === 'add') { const t = read(rest[1]); guard(t); out(locked(t.id, () => { t.acs.push(rest[2]); return write(t); })); }
if (verb === 'resume') { const t = read(rest[0]); guard(t); out(locked(t.id, () => { t.status = 'TODO'; return write(t); })); }
if (verb === 'touch-outside') { fs.writeFileSync('outside.txt', 'x'); out({}); }
fail('unknown verb ' + verb);
`;

function project(t, { yolo = false } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'changeset-apply-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home'), main = join(home, 'project'), bin = join(root, 'bin'), origin = join(root, 'origin.git');
  const ideas = join(home, 'project-ideas'), log = join(root, 'gh.jsonl');
  for (const d of [main, bin, ideas]) mkdirSync(d, { recursive: true });
  const env = { ...withoutOrbitEnv(), HOME: home, XDG_CONFIG_HOME: join(home, '.config'), XDG_CACHE_HOME: join(home, '.cache'),
    PATH: `${bin}:${process.env.PATH}`, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1', GH_LOG: log }; // path-allow: git runs scratch repositories while gh is stubbed
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n name = Fixture\n email = fixture@example.invalid\n');
  const git = (...argv) => {
    const r = spawnExited('git', argv, { cwd: main, env, encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${argv.join(' ')}: ${r.stderr}`);
    return r.stdout.trimEnd();
  };
  mkdirSync(join(main, 'scripts'));
  writeFileSync(join(main, 'scripts/backlog.cjs'), FIXTURE_CLI); chmodSync(join(main, 'scripts/backlog.cjs'), 0o755);
  // The project's own newWorktree: it must be the one that cuts (it links hooks and env files in a real project).
  writeFileSync(join(main, 'scripts/new-worktree.sh'), '#!/bin/sh\nset -e\ngit worktree add -q "$@"\necho "$ORBIT_WORKTREE_PURPOSE" > "$1/.cut-by-project"\n');
  chmodSync(join(main, 'scripts/new-worktree.sh'), 0o755);
  adoptFixture(main, { base: 'staging', adapter: false, chain: false, commands: { newWorktree: 'scripts/new-worktree.sh' }, extra: {
    backlog: { dir: 'docs/backlog', cli: 'scripts/backlog.cjs', operator: 'operator', write: WRITE },
    paths: { worktrees: join(home, 'project-wt'), ideas }, ...(yolo ? { yolo: { migrations: 'none' } } : {}),
  } });
  writeFileSync(join(main, 'docs/backlog/t-exist1.md'), `---\n${JSON.stringify({ id: 'T-EXIST1', title: 'Blocked row', status: 'BLOCKED', acs: [], revision: 4 })}\n---\n`);
  writeFileSync(join(main, '.gitignore'), '.orbit/\n.cut-by-project\n');
  git('init', '-q', '-b', 'staging'); hermeticGit(main); git('add', '.'); git('commit', '-qm', 'base');
  git('init', '-q', '--bare', origin); hermeticGit(origin); git('remote', 'add', 'origin', origin); git('push', '-qu', 'origin', 'staging');
  if (yolo) {
    mkdirSync(join(env.XDG_CONFIG_HOME, 'orbit'), { recursive: true });
    writeFileSync(join(env.XDG_CONFIG_HOME, 'orbit/yolo.json'), JSON.stringify({ [main]: { since: '2026-10-15' } }));
  }
  writeFileSync(join(bin, 'gh'), `#!${process.execPath}
const fs = require('fs'); const a = process.argv.slice(2);
const body = a.includes('--body-file') ? fs.readFileSync(0, 'utf8') : null;
fs.appendFileSync(process.env.GH_LOG, JSON.stringify({ argv: a, body }) + '\\n');
const out = (x) => console.log(JSON.stringify(x));
if (a[0] === 'repo' && a[1] === 'view') out({ nameWithOwner: 'fixture/project', mergeCommitAllowed: true });
else if (a[0] === 'pr' && a[1] === 'list') out([]);
else if (a[0] === 'pr' && a[1] === 'create') console.log('https://example.invalid/pull/7');
else if (a[0] === 'pr' && a[1] === 'view') out({ number: 7, url: 'https://example.invalid/pull/7' });
else { console.error('Unexpected gh: ' + a.join(' ')); process.exit(99); }
`);
  chmodSync(join(bin, 'gh'), 0o755);
  const note = join(ideas, '2026-12-11-invoice-refunds.md');
  writeFileSync(note, '# Invoice refunds\n');
  const changes = changesetPath(note);
  const run = (args = ['--yes'], input = '') => spawnExited(process.execPath, [CLI, 'apply', '--main', main, '--file', changes, '--note', note, ...args], { cwd: main, env, encoding: 'utf8', input });
  const check = () => spawnExited(process.execPath, [CLI, 'check', '--main', main, '--file', changes], { cwd: main, env, encoding: 'utf8' });
  const calls = () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : []); // safety-allow: gh ran under spawnSync, so it has exited
  const branches = () => git('for-each-ref', '--format=%(refname:short)', 'refs/heads/chore/');
  return { root, home, main, origin, env, git, note, changes, run, check, calls, branches, wt: join(home, 'project-wt') };
}

const OPS = [
  { argv: ['new', 'implement', 'Refund a duplicate invoice'], as: 'NEW-1', why: 'Operator decision (2026-12-05): mint the duplicate refund' },
  { argv: ['ac', 'add', 'NEW-1', 'A duplicate invoice is refunded once'], why: 'Operator decision (2026-12-05): AC1' },
  { argv: ['resume', 'T-EXIST1'], if_revision: '4', why: 'Operator decision (2026-12-05): resume the blocked row' },
];

test('apply runs each op through the project CLI in a worktree its newWorktree cut, commits, pushes and opens a PR without merging', t => {
  const fx = project(t);
  writeFileSync(fx.changes, doc(OPS));
  assert.equal(fx.check().status, 0, fx.check().stderr);
  const r = fx.run();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /3 backlog changes through scripts\/backlog\.cjs/);
  assert.match(r.stdout, /pull request #7/);
  assert.match(r.stdout, /No merge was requested/);
  const branch = fx.branches();
  assert.equal(branch, 'chore/mint-brainstorm-2026-12-11-invoice-refunds');
  const pushed = fx.git('--git-dir', fx.origin, 'rev-parse', `refs/heads/${branch}`);
  const files = fx.git('--git-dir', fx.origin, 'diff-tree', '--no-commit-id', '--name-only', '-r', pushed).split('\n').sort();
  const id = 'T-' + Buffer.from('Refund a duplicate invoice').toString('hex').slice(0, 8).toUpperCase();
  assert.deepEqual(files, [`docs/backlog/${id.toLowerCase()}.md`, 'docs/backlog/t-exist1.md']);
  const created = JSON.parse(fx.git('--git-dir', fx.origin, 'show', `${pushed}:docs/backlog/${id.toLowerCase()}.md`).split('\n')[1]);
  assert.deepEqual(created.acs, ['A duplicate invoice is refunded once'], 'NEW-1 resolved to the id the create op answered');
  const resumed = JSON.parse(fx.git('--git-dir', fx.origin, 'show', `${pushed}:docs/backlog/t-exist1.md`).split('\n')[1]);
  assert.equal(resumed.status, 'TODO');
  const create = fx.calls().find(c => c.argv[0] === 'pr' && c.argv[1] === 'create');
  assert.ok(create.argv.includes('staging'));
  for (const op of OPS) assert.ok(create.body.includes(op.why), create.body);
  assert.ok(create.body.includes(`→ ${id}`));
  assert.ok(!fx.calls().some(c => c.argv[1] === 'merge'), 'never merges');
  assert.ok(!existsSync(join(fx.wt, 'chore-mint-brainstorm-2026-12-11-invoice-refunds')), 'the worktree is removed after the PR');
  assert.equal(fx.git('status', '--porcelain'), '', 'the main checkout is untouched');
  // A second run reports the existing pull request and changes nothing.
  const again = fx.run();
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stdout, /already proposed: pull request #7/);
});

test('the project\'s newWorktree command cuts the worktree, so the files it adds are checked too', t => {
  const fx = project(t);
  writeFileSync(fx.changes, doc([{ argv: ['resume', 'T-EXIST1'] }]));
  writeFileSync(join(fx.main, '.gitignore'), '.orbit/\n'); fx.git('commit', '-qam', 'track marker'); fx.git('push', '-q');
  const r = fx.run();
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, /changed files outside docs\/backlog\/: \.cut-by-project/, 'the marker the project command wrote is seen, so it ran');
});

test('a stale revision applies nothing: no branch, no worktree, no GitHub call', t => {
  const fx = project(t);
  writeFileSync(fx.changes, doc([...OPS.slice(0, 2), { ...OPS[2], if_revision: '3' }]));
  const r = fx.run();
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /REVISION_CONFLICT: T-EXIST1 is at revision 4/);
  assert.match(r.stdout, /nothing was kept/);
  assert.equal(fx.branches(), '');
  assert.ok(!existsSync(join(fx.wt, 'chore-mint-brainstorm-2026-12-11-invoice-refunds')));
  assert.deepEqual(fx.calls(), []);
  assert.ok(existsSync(fx.changes), 'the changeset stays for a fix and retry');
});

test('a CLI that writes outside the backlog folder applies nothing', t => {
  const fx = project(t);
  writeFileSync(fx.changes, doc([{ argv: ['resume', 'T-EXIST1'] }, { argv: ['touch-outside'] }]));
  const r = fx.run();
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, /outside docs\/backlog\/: outside\.txt/);
  assert.equal(fx.branches(), '');
  assert.deepEqual(fx.calls(), []);
});

test('an invalid changeset is reported and nothing is cut', t => {
  const fx = project(t);
  writeFileSync(fx.changes, doc([{ argv: ['done', 'T-EXIST1'] }]));
  const c = fx.check();
  assert.equal(c.status, 1); assert.match(c.stderr, /"done" is not a declared write verb/);
  const r = fx.run();
  assert.equal(r.status, 1); assert.match(r.stdout, /was not applied/);
  assert.equal(fx.branches(), '');
});

test('outside yolo it asks once, and EOF or no declines without cutting anything', t => {
  const fx = project(t);
  writeFileSync(fx.changes, doc(OPS));
  for (const input of ['', 'n\n']) {
    const r = fx.run([], input);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /\[y\/N\]/);
    assert.match(r.stdout, /Not applied\. The changeset stays/);
  }
  assert.equal(fx.branches(), '');
  const yes = fx.run([], 'y\n');
  assert.equal(yes.status, 0, yes.stdout + yes.stderr);
  assert.match(yes.stdout, /pull request #7/);
});

test('under yolo it applies without asking', t => {
  const fx = project(t, { yolo: true });
  writeFileSync(fx.changes, doc(OPS));
  const r = fx.run([]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /\[y\/N\]/);
  assert.match(r.stdout, /pull request #7/);
});

test('--if-present with no changeset is a quiet no-op', t => {
  const fx = project(t);
  const r = fx.run(['--if-present']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, '');
  assert.equal(fx.branches(), '');
});
