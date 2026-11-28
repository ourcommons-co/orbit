// T-MW30UAH95DFY: severity tiers. `orbit router severity <base> <head>` runs as a child process over scratch git
// repositories with a temporary HOME, one named case per signal, then the inputs it cannot read. The last cases hold
// this repository's own lists and the separation from Router eligibility.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NO_LISTS, classify, isMigration, isTestFile, pathMatcher, severityLists } from '../lib/router/severity.mjs';
import { severity } from '../ops/router_severity.mjs';
import { validate } from '../plugin/lib/config.mjs';
import { ended, spawnExited } from './helpers/child-status.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ORBIT = path.join(ROOT, 'bin', 'orbit');
const LISTS = { severity: { high: ['guards/**', 'ci.yml'], medium: ['install.sh', 'contracts/*.json'] } };
const config = (router) => `${JSON.stringify({ orbit: 1, name: 'scratch', backlog: { dir: 'backlog' }, ...(router ? { router } : {}) }, null, 2)}\n`;
const T = (n) => `T-AAAAAAAAAAA${n}`;
const taskFile = (n) => `backlog/t-aaaaaaaaaaa${n}.md`;
const CHECK = 'node --test tests/app.test.mjs';

/** One task file. `checks` is { <criterion id>: <command> }. */
function task(n, { status = 'TODO', depends_on = [], checks = { AC1: CHECK }, text = 'The thing works.' } = {}) {
  return ['---', `id: ${T(n)}`, `title: "Task ${n}"`, 'type: T', `status: ${status}`, `depends_on: ${JSON.stringify(depends_on)}`,
    'acceptance_criteria:',
    ...Object.entries(checks).flatMap(([id, command]) => [`  - id: ${id}`, '    covers: behaviour-test', `    text: ${JSON.stringify(text)}`, `    check: { command: ${JSON.stringify(command)}, expected_exit: 0 }`]),
    '---', '', `Body of task ${n}.`, ''].join('\n');
}

const BASE = {
  '.orbit/config.json': config(LISTS),
  'src/app.mjs': 'export const answer = 41;\n',
  'tests/app.test.mjs': "import { answer } from '../src/app.mjs';\nif (answer !== 41) throw new Error('the answer moved');\n",
  'guards/pre-commit': '#!/bin/sh\nexit 0\n',
  'install.sh': '#!/bin/sh\necho installed\n',
  'contracts/api.json': '{ "version": 1 }\n',
  'package.json': `${JSON.stringify({ name: 'scratch', dependencies: { yaml: '^2.0.0' } }, null, 2)}\n`,
  [taskFile(1)]: task(1),
};

const git = (dir, ...args) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8', env: hermeticEnv(), stdio: ['ignore', 'pipe', 'pipe'] }).trim();
function temp(t, name) {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), `severity-${name}-`)));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
/** Write (or, for null, delete) the files and commit them: the new commit. */
function commit(dir, files, message = 'change') {
  for (const [file, text] of Object.entries(files)) {
    const full = path.join(dir, file);
    if (text === null) rmSync(full);
    else { mkdirSync(path.dirname(full), { recursive: true }); writeFileSync(full, text); }
  }
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '--allow-empty', '-m', message);
  return git(dir, 'rev-parse', 'HEAD');
}
/** A scratch repository holding `files` in one commit on main: { dir, base }. */
function scratch(t, files = BASE) {
  const dir = temp(t, 'repo');
  git(dir, 'init', '-q', '-b', 'main'); hermeticGit(dir);
  return { dir, base: commit(dir, files, 'base') };
}
/** `orbit router severity ...` from `cwd` with a temporary HOME and no session of this test's own. */
const run = (t, cwd, args, extra = {}) => spawnExited(ORBIT, ['router', 'severity', ...args], { cwd, encoding: 'utf8', timeout: 30_000, env: hermeticEnv({ HOME: temp(t, 'home'), ...extra }) });
function answer(t, dir, base, head, ...more) {
  const r = run(t, dir, [base, head, '--json', ...more]);
  assert.equal(r.status, 0, ended(r));
  return JSON.parse(r.stdout);
}
/** The command's answer for one more commit on top of a fresh scratch repository. */
function after(t, files, { base = BASE, tasks = [] } = {}) {
  const repo = scratch(t, base);
  return answer(t, repo.dir, repo.base, commit(repo.dir, files), ...tasks.flatMap((id) => ['--task', id]));
}
/** The same answer from the command's reader in this process: the variations on a case the command has shown. */
function direct(t, files, { base = BASE, tasks = [] } = {}) {
  const repo = scratch(t, base);
  return JSON.parse(JSON.stringify(severity(repo.base, commit(repo.dir, files), { cwd: repo.dir, env: hermeticEnv({ HOME: temp(t, 'home') }), tasks })));
}
const codes = (a) => a.reasons.map((r) => `${r.tier}:${r.code}`);

test('a change that touches none of the signals is Routine, and the answer names both commits', (t) => {
  const repo = scratch(t);
  const head = commit(repo.dir, { 'src/app.mjs': 'export const answer = 42;\n', 'tests/app.test.mjs': 'export {};\n', 'docs/notes.md': 'notes\n' });
  const a = answer(t, repo.dir, repo.base, head);
  assert.deepEqual(a, { tier: 'routine', base: repo.base, head, merge_base: repo.base, reasons: [], logged: [], unknown: [], lists: { configured: true, high: 2, medium: 2 } });
});

test('High: a configured High path', (t) => {
  const a = after(t, { 'guards/pre-commit': '#!/bin/sh\nexit 1\n' });
  assert.equal(a.tier, 'high');
  assert.deepEqual(a.reasons, [{ tier: 'high', code: 'high-path', path: 'guards/pre-commit', detail: 'guards/pre-commit is a configured High path (guards/**)' }]);
  assert.equal(direct(t, { 'ci.yml': 'on: push\n' }).tier, 'high', 'a file added at a listed path');
  assert.equal(direct(t, { 'guards/pre-commit': null }).tier, 'high', 'a listed file deleted');
});

test('High: a deleted test file', (t) => {
  const a = after(t, { 'tests/app.test.mjs': null });
  assert.equal(a.tier, 'high');
  assert.deepEqual(a.reasons, [{ tier: 'high', code: 'test-deleted', path: 'tests/app.test.mjs', detail: 'tests/app.test.mjs: a test file was deleted' }]);

  const moved = direct(t, { 'tests/app.test.mjs': null, 'tests/unit/answer.test.mjs': BASE['tests/app.test.mjs'] });
  assert.equal(moved.tier, 'routine', 'a test renamed to another test file is not a deletion');
  const out = direct(t, { 'tests/app.test.mjs': null, 'src/check.mjs': BASE['tests/app.test.mjs'] });
  assert.deepEqual(codes(out), ['high:test-deleted'], 'a test moved to a path that is no test file is one');
});

test('High: a changed acceptance-check command in a task file', (t) => {
  const a = after(t, { [taskFile(1)]: task(1, { checks: { AC1: 'true' } }) });
  assert.equal(a.tier, 'high');
  assert.deepEqual(a.reasons, [{ tier: 'high', code: 'acceptance-check-changed', task: T(1), detail: `${T(1)} AC1: the acceptance check was changed` }]);

  assert.deepEqual(codes(direct(t, { [taskFile(1)]: task(1, { checks: {} }) })), ['high:acceptance-check-changed'], 'a check removed');
  assert.deepEqual(codes(direct(t, { [taskFile(1)]: null })), ['high:acceptance-check-changed'], 'the task file deleted with its check');
  assert.equal(direct(t, { [taskFile(1)]: task(1, { status: 'DONE', text: 'Reworded.' }) }).tier, 'routine', 'status and wording are not the check');
  assert.equal(direct(t, { [taskFile(1)]: task(1, { checks: { AC1: CHECK, AC2: 'true' } }) }).tier, 'routine', 'a check added to a task');
  assert.equal(direct(t, { [taskFile(2)]: task(2) }).tier, 'routine', 'a new task file');
});

test('Medium: a configured Medium path', (t) => {
  const a = after(t, { 'install.sh': '#!/bin/sh\necho installed twice\n' });
  assert.equal(a.tier, 'medium');
  assert.deepEqual(a.reasons, [{ tier: 'medium', code: 'medium-path', path: 'install.sh', detail: 'install.sh is a configured Medium path (install.sh)' }]);
  assert.deepEqual(codes(direct(t, { 'contracts/api.json': '{ "version": 2 }\n' })), ['medium:medium-path'], 'a pattern with a wildcard');
  assert.equal(direct(t, { 'contracts/deep/api.json': '{}\n' }).tier, 'routine', '* stays inside one folder');
});

test('Medium: a new package', (t) => {
  const manifest = (dependencies, more = {}) => `${JSON.stringify({ name: 'scratch', dependencies, ...more }, null, 2)}\n`;
  const a = after(t, { 'package.json': manifest({ yaml: '^2.0.0', 'left-pad': '^1.3.0' }) });
  assert.equal(a.tier, 'medium');
  assert.deepEqual(a.reasons, [{ tier: 'medium', code: 'new-package', path: 'package.json', detail: 'package.json adds the package left-pad' }]);

  assert.deepEqual(codes(direct(t, { 'package.json': manifest({ yaml: '^2.0.0' }, { devDependencies: { c8: '^9.0.0' } }) })), ['medium:new-package'], 'a new dev dependency');
  assert.deepEqual(codes(direct(t, { 'packages/web/package.json': '{ "name": "web" }\n' })), ['medium:new-package'], 'a new package manifest');
  assert.equal(direct(t, { 'package.json': manifest({ yaml: '^2.4.0' }, { version: '1.0.1' }) }).tier, 'routine', 'a version bump adds no package');
  assert.equal(direct(t, { 'package.json': manifest({}) }).tier, 'routine', 'a package removed');
});

test('Medium: a migration', (t) => {
  const a = after(t, { 'db/migrations/001_init.sql': 'create table t (id int);\n' });
  assert.equal(a.tier, 'medium');
  assert.deepEqual(a.reasons, [{ tier: 'medium', code: 'migration', path: 'db/migrations/001_init.sql', detail: 'db/migrations/001_init.sql: a migration' }]);
});

/** Task 1 with `open` open tasks and one DONE task waiting on it. */
const waitedOn = (open) => ({
  ...BASE,
  ...Object.fromEntries(Array.from({ length: open }, (_, i) => [taskFile(i + 2), task(i + 2, { depends_on: [T(1)] })])),
  [taskFile(9)]: task(9, { status: 'DONE', depends_on: [T(1)] }),
});

test('Medium: a task with 3 or more direct dependents', (t) => {
  const a = after(t, { [taskFile(1)]: task(1, { status: 'IN_PROGRESS' }) }, { base: waitedOn(3) });
  assert.equal(a.tier, 'medium');
  assert.deepEqual(a.reasons, [{ tier: 'medium', code: 'task-dependents', task: T(1), detail: `${T(1)} has 3 direct dependents` }]);

  const two = direct(t, { [taskFile(1)]: task(1, { status: 'IN_PROGRESS' }) }, { base: waitedOn(2) });
  assert.equal(two.tier, 'routine', 'two open dependents and a closed one are not three');
  const named = direct(t, { 'src/app.mjs': 'export const answer = 42;\n' }, { base: waitedOn(3), tasks: [T(1)] });
  assert.deepEqual(codes(named), ['medium:task-dependents'], '--task names the task of a change that leaves its file alone');
  assert.equal(direct(t, { 'src/app.mjs': 'export const answer = 42;\n' }, { base: waitedOn(3) }).tier, 'routine', 'no task, no dependents');
});

test('the highest tier wins and every reason is listed', (t) => {
  const a = after(t, {
    'guards/pre-commit': '#!/bin/sh\nexit 1\n',
    'tests/app.test.mjs': null,
    [taskFile(1)]: task(1, { checks: { AC1: 'true' } }),
    'install.sh': '#!/bin/sh\n',
    'db/migrate/002.sql': 'alter table t add c int;\n',
    'package.json': `${JSON.stringify({ name: 'scratch', dependencies: { yaml: '^2.0.0', zod: '^3.0.0' } }, null, 2)}\n`,
  }, { base: waitedOn(3) });
  assert.equal(a.tier, 'high');
  assert.deepEqual(codes(a), ['high:acceptance-check-changed', 'high:high-path', 'high:test-deleted', 'medium:medium-path', 'medium:migration', 'medium:new-package', 'medium:task-dependents']);

  const r = run(t, scratch(t).dir, ['HEAD', 'HEAD']);
  assert.equal(r.status, 0, ended(r));
  assert.equal(r.stdout, 'severity: Routine\n', 'in words, an empty change');
});

test('the answer in words lists the tier, then each reason', (t) => {
  const repo = scratch(t);
  const head = commit(repo.dir, { 'guards/pre-commit': '#!/bin/sh\nexit 1\n', 'install.sh': '#!/bin/sh\n' });
  const r = run(t, repo.dir, [repo.base, head]);
  assert.equal(r.status, 0, ended(r));
  assert.equal(r.stdout, 'severity: High\n  High  high-path  guards/pre-commit is a configured High path (guards/**)\n  Medium  medium-path  install.sh is a configured Medium path (install.sh)\n');
});

test('the same two commits give the same answer for any model, harness, folder or working tree', (t) => {
  const repo = scratch(t, waitedOn(3));
  const head = commit(repo.dir, { 'install.sh': '#!/bin/sh\n', [taskFile(1)]: task(1, { status: 'IN_PROGRESS' }) });
  git(repo.dir, 'branch', 'work');
  const first = run(t, repo.dir, [repo.base, head, '--json']);
  assert.equal(first.status, 0, ended(first));
  assert.equal(JSON.parse(first.stdout).tier, 'medium');

  // An uncommitted guard edit, a staged deletion and an untracked migration: none of it is in either commit.
  writeFileSync(path.join(repo.dir, 'guards', 'pre-commit'), '#!/bin/sh\nexit 1\n');
  git(repo.dir, 'rm', '-q', 'tests/app.test.mjs');
  mkdirSync(path.join(repo.dir, 'migrations'));
  writeFileSync(path.join(repo.dir, 'migrations', '001.sql'), 'drop table t;\n');
  const sessions = [
    { CLAUDECODE: '1', CLAUDE_CODE_ENTRYPOINT: 'cli', ANTHROPIC_MODEL: 'claude-opus-5-5' },
    { CODEX_HOME: temp(t, 'codex'), CODEX_SANDBOX: 'seatbelt', OPENAI_MODEL: 'gpt-5' },
    { ORBIT_AGENT: '1', ORBIT_ROLE: 'reviewer', CHAIN_PROVIDER: 'mirror', CI: 'true' },
  ];
  for (const extra of sessions) {
    const again = run(t, path.join(repo.dir, 'src'), ['main~1', 'work', '--json'], extra);
    assert.equal(again.status, 0, ended(again));
    assert.equal(again.stdout, first.stdout, `under ${Object.keys(extra).join(', ')}`);
  }
});

test('without configured lists a project gets only the built-in change types, and says so', (t) => {
  for (const files of [{ ...BASE, '.orbit/config.json': config() }, Object.fromEntries(Object.entries(BASE).filter(([file]) => file !== '.orbit/config.json'))]) {
    const repo = scratch(t, files);
    const listed = commit(repo.dir, { 'guards/pre-commit': '#!/bin/sh\nexit 1\n', 'install.sh': '#!/bin/sh\n' });
    const a = answer(t, repo.dir, repo.base, listed);
    assert.equal(a.tier, 'routine', 'no list, so no path is High or Medium');
    assert.deepEqual(a.lists, { configured: false, high: 0, medium: 0, detail: NO_LISTS });
    const words = run(t, repo.dir, [repo.base, listed]);
    assert.equal(words.stdout, `severity: Routine\n  ${NO_LISTS}\n`);

    const builtin = answer(t, repo.dir, repo.base, commit(repo.dir, { 'tests/app.test.mjs': null, 'db/migrations/1.sql': 'select 1;\n' }));
    assert.equal(builtin.tier, 'high');
    assert.deepEqual(codes(builtin), ['high:test-deleted', 'medium:migration']);
    assert.equal(builtin.lists.detail, NO_LISTS);
  }
});

test('a base or head that cannot be read is unknown with the reason, never Routine', (t) => {
  const repo = scratch(t);
  const missing = '0123456789abcdef0123456789abcdef01234567';
  const cases = [
    [['no-such-branch', repo.base], ['base-unreadable'], /no-such-branch is not a commit/],
    [[repo.base, missing], ['head-unreadable'], /0123456789abcdef0123456789abcdef01234567 is not a commit/],
    [['nope', 'neither'], ['base-unreadable', 'head-unreadable'], /nope is not a commit/],
    [[repo.base, `${repo.base}^{tree}`], ['head-unreadable'], /is not a commit/],
  ];
  for (const [[base, head], expected, detail] of cases) {
    const a = answer(t, repo.dir, base, head);
    assert.equal(a.tier, 'unknown');
    assert.deepEqual(a.unknown.map((u) => u.code), expected);
    assert.match(a.unknown[0].detail, detail);
    assert.deepEqual(a.reasons, []);
  }
  const words = run(t, repo.dir, ['no-such-branch', repo.base]);
  assert.equal(words.status, 0, ended(words));
  assert.match(words.stdout, /^severity: unknown\n {2}unknown {2}base-unreadable {2}no-such-branch is not a commit/);

  // Different content: two scratch repositories made in the same second otherwise share an identical base commit.
  const other = scratch(t, { ...BASE, 'unrelated.txt': 'another history\n' });
  git(repo.dir, 'fetch', '-q', other.dir, 'main:unrelated');
  const apart = answer(t, repo.dir, repo.base, 'unrelated');
  assert.equal(apart.tier, 'unknown');
  assert.deepEqual(apart.unknown.map((u) => u.code), ['merge-base-unreadable']);
});

test('a backlog graph that cannot be read is unknown with the reason, never Routine', (t) => {
  const broken = { ...BASE, 'backlog/t-aaaaaaaaaaa7.md': '---\nid: T-AAAAAAAAAAA7\ndepends_on: [unclosed\n---\n\nBody.\n' };
  for (const files of [{ 'src/app.mjs': 'export const answer = 42;\n' }, { [taskFile(1)]: task(1, { status: 'IN_PROGRESS' }) }, { 'install.sh': '#!/bin/sh\n' }]) {
    const a = after(t, files, { base: broken });
    assert.equal(a.tier, 'unknown', `changing ${Object.keys(files)}`);
    assert.deepEqual(a.unknown.map((u) => u.code), ['backlog-unreadable']);
    assert.match(a.unknown[0].detail, /the backlog graph at the base cannot be read: backlog\/t-aaaaaaaaaaa7\.md: front matter is not valid YAML/);
  }
  const high = direct(t, { 'guards/pre-commit': '#!/bin/sh\nexit 1\n' }, { base: broken });
  assert.equal(high.tier, 'high', 'nothing an unread input holds could raise High');
  assert.deepEqual(high.unknown.map((u) => u.code), ['backlog-unreadable'], 'and it is still reported');

  // The other inputs: the config, a changed task file, a changed manifest, a task that is named but not there.
  const config = direct(t, { 'src/app.mjs': 'export const answer = 42;\n' }, { base: { ...BASE, '.orbit/config.json': '{ "router": ' } });
  assert.deepEqual([config.tier, config.unknown.map((u) => u.code)], ['unknown', ['config-unreadable', 'config-unreadable']], 'the same file at the base and at the head');
  const lists = direct(t, { '.orbit/config.json': `${JSON.stringify({ orbit: 1, name: 'scratch', backlog: { dir: 'backlog' }, router: { severity: { high: 'guards/**' } } })}\n` });
  assert.deepEqual([lists.tier, lists.unknown.map((u) => u.code)], ['unknown', ['config-unreadable']], 'lists that are not lists');
  const file = direct(t, { [taskFile(1)]: '---\nid: [unclosed\n---\n' });
  assert.deepEqual([file.tier, file.unknown.map((u) => u.code), file.reasons], ['unknown', ['task-unreadable'], []]);
  const manifest = direct(t, { 'package.json': '{ "dependencies": ' });
  assert.deepEqual([manifest.tier, manifest.unknown.map((u) => u.code)], ['unknown', ['manifest-unreadable']]);
  const stranger = direct(t, { 'src/app.mjs': 'export const answer = 42;\n' }, { tasks: ['T-NOSUCHTASK00'] });
  assert.deepEqual([stranger.tier, stranger.unknown.map((u) => u.code)], ['unknown', ['task-unreadable']]);
  const none = direct(t, { 'src/app.mjs': 'export const answer = 42;\n' }, { base: { 'src/app.mjs': 'export const answer = 41;\n' }, tasks: [T(1)] });
  assert.deepEqual([none.tier, none.unknown.map((u) => u.code)], ['unknown', ['backlog-unreadable']], 'a task named where no backlog is configured');
});

test('a task with 3 or more depends_on is logged and does not raise the tier', (t) => {
  const base = { ...BASE, [taskFile(2)]: task(2), [taskFile(3)]: task(3), [taskFile(4)]: task(4, { depends_on: [T(1), T(2), T(3)] }) };
  const a = after(t, { [taskFile(4)]: task(4, { status: 'IN_PROGRESS', depends_on: [T(1), T(2), T(3)] }) }, { base });
  assert.equal(a.tier, 'routine');
  assert.deepEqual(a.reasons, []);
  assert.deepEqual(a.logged, [{ code: 'task-prerequisites', task: T(4), count: 3, detail: `${T(4)} has 3 depends_on prerequisites: logged, and it does not raise the tier` }]);

  const repo = scratch(t, base);
  const words = run(t, repo.dir, [repo.base, repo.base, '--task', T(4)]);
  assert.equal(words.stdout, `severity: Routine\n  logged  task-prerequisites  ${T(4)} has 3 depends_on prerequisites: logged, and it does not raise the tier\n`);
  assert.deepEqual(direct(t, { [taskFile(2)]: task(2, { status: 'IN_PROGRESS', depends_on: [T(1), T(3)] }) }, { base }).logged, [], 'two are not logged');
});

test('a change cannot lower its own tier: the graph is the base\'s and a list entry it drops still counts', (t) => {
  // It cuts every dependent loose in the same change.
  const cut = after(t, { [taskFile(1)]: task(1, { status: 'IN_PROGRESS' }), [taskFile(2)]: task(2), [taskFile(3)]: task(3), [taskFile(4)]: task(4) }, { base: waitedOn(3) });
  assert.deepEqual(codes(cut), ['medium:task-dependents']);

  // It takes guards/** off the High list in the same change, and adds src/** to it.
  const dropped = after(t, { '.orbit/config.json': config({ severity: { high: ['ci.yml'], medium: [] } }), 'guards/pre-commit': '#!/bin/sh\nexit 1\n' });
  assert.deepEqual(codes(dropped), ['high:high-path']);
  const added = direct(t, { '.orbit/config.json': config({ severity: { high: ['src/**'] } }), 'src/app.mjs': 'export const answer = 42;\n' });
  assert.deepEqual(codes(added), ['high:high-path'], 'a path the change adds to a list applies to it');
});

test('what changed is read from the merge base, so a base that moved on is not the head undoing it', (t) => {
  const repo = scratch(t);
  git(repo.dir, 'switch', '-q', '-c', 'work');
  const head = commit(repo.dir, { 'src/app.mjs': 'export const answer = 42;\n' });
  git(repo.dir, 'switch', '-q', 'main');
  const moved = commit(repo.dir, { 'tests/later.test.mjs': 'export {};\n', 'guards/pre-push': '#!/bin/sh\n', [taskFile(2)]: task(2, { depends_on: [T(1)] }), [taskFile(3)]: task(3, { depends_on: [T(1)] }), [taskFile(4)]: task(4, { depends_on: [T(1)] }) }, 'main moves on');
  const a = answer(t, repo.dir, 'main', 'work');
  assert.deepEqual([a.tier, a.base, a.head, a.merge_base, a.reasons], ['routine', moved, head, repo.base, []]);
  const waited = answer(t, repo.dir, 'main', 'work', '--task', T(1));
  assert.deepEqual(codes(waited), ['medium:task-dependents'], 'the graph is the base as it is now');
});

test('a wrong call is a usage error, and so is a folder outside any repository', (t) => {
  const repo = scratch(t);
  for (const args of [[], [repo.base], [repo.base, 'HEAD', 'extra'], [repo.base, 'HEAD', '--no-such-flag']]) {
    const r = run(t, repo.dir, args);
    assert.equal(r.status, 2, ended(r));
    assert.match(r.stderr, /orbit router severity <base> <head> \[--task <id>\]\.\.\. \[--json\]/);
    assert.equal(r.stdout, '');
  }
  const outside = run(t, temp(t, 'outside'), ['HEAD~1', 'HEAD'], { GIT_CEILING_DIRECTORIES: tmpdir() });
  assert.equal(outside.status, 2, ended(outside));
  assert.match(outside.stderr, /orbit router severity: .* is not inside a git repository/);
});

test('path patterns, test files and migrations', () => {
  const hit = (pattern, file) => pathMatcher(pattern)(file);
  assert.ok(hit('install.sh', 'install.sh') && !hit('install.sh', 'docs/install.sh') && !hit('install.sh', 'install.sh.bak'));
  assert.ok(hit('guards/**', 'guards/a') && hit('guards/**', 'guards/a/b.sh') && !hit('guards/**', 'guards') && !hit('guards/**', 'myguards/a'));
  assert.ok(hit('guards/', 'guards/a/b.sh'), 'a trailing slash is everything under the folder');
  assert.ok(hit('ops/land*.mjs', 'ops/land.mjs') && hit('ops/land*.mjs', 'ops/land_path.mjs') && !hit('ops/land*.mjs', 'ops/x/land.mjs'));
  assert.ok(hit('**/schema.sql', 'schema.sql') && hit('**/schema.sql', 'a/b/schema.sql') && !hit('**/schema.sql', 'a/myschema.sql'));
  assert.ok(hit('a/**/b.mjs', 'a/b.mjs') && hit('a/**/b.mjs', 'a/x/y/b.mjs'));
  assert.ok(hit('v?.json', 'v1.json') && !hit('v?.json', 'v12.json') && !hit('a.b', 'aXb'), 'a dot is a dot');
  assert.ok(hit('./install.sh', 'install.sh'));

  for (const file of ['tests/a.mjs', 'src/__tests__/a.js', 'spec/models/user_spec.rb', 'src/a.test.ts', 'pkg/a_test.go', 'test_a.py', 'src/UserTest.java']) assert.ok(isTestFile(file), file);
  for (const file of ['src/app.mjs', 'docs/testing.md', 'src/latest.mjs', 'contest/a.mjs']) assert.ok(!isTestFile(file), file);
  for (const file of ['migrations/001.sql', 'db/migrate/20260101_x.rb', 'app/Migrations/1.cs']) assert.ok(isMigration(file), file);
  for (const file of ['src/migrations.mjs', 'docs/migration.md']) assert.ok(!isMigration(file), file);
});

test('the config validator takes router.severity as two lists of repository-relative patterns', () => {
  const problems = (severity) => validate({ orbit: 1, name: 'scratch', router: { severity } }).filter((m) => m.startsWith('router'));
  assert.deepEqual(problems({ high: ['guards/**', 'ci.yml'], medium: ['install.sh'] }), []);
  assert.deepEqual(problems({}), []);
  assert.deepEqual(problems(['guards/**']), ['router.severity: an object: { high, medium }']);
  assert.deepEqual(problems({ high: 'guards/**' }), ['router.severity.high: a list of path patterns']);
  assert.deepEqual(problems({ medium: ['ok', '', 7] }), ['router.severity.medium[1]: a non-empty path pattern', 'router.severity.medium[2]: a non-empty path pattern']);
  assert.deepEqual(problems({ high: ['/etc/passwd', '~/x', 'a/../b'] }), [0, 1, 2].map((i) => `router.severity.high[${i}]: a path pattern relative to the repository, with no ..`));
  assert.deepEqual(problems({ low: [] }), ['router.severity.low: unknown (high, medium)']);
  // The command's own reader holds the same rule.
  assert.throws(() => severityLists({ router: { severity: { high: ['/etc/passwd'] } } }), /router\.severity\.high is not a list of path patterns/);
  assert.throws(() => severityLists({ router: { severity: [] } }), /router\.severity is not an object/);
});

test('this repository lists its own High and Medium paths, and each entry names a file it tracks', () => {
  const own = JSON.parse(readFileSync(path.join(ROOT, '.orbit', 'config.json'), 'utf8'));
  assert.deepEqual(validate(own, { root: ROOT }), []);
  const lists = severityLists(own);
  const tier = (file) => classify({ changes: [{ status: 'M', path: file }], lists }).tier;
  const high = {
    guards: ['.githooks/pre-commit', '.githooks/pre-push', 'plugin/lib/rule-guard.mjs', 'plugin/lib/installed.mjs'],
    hooks: ['plugin/hooks/hooks.json', 'plugin/hooks/installed-copy-guard.mjs', 'plugin/hooks/rule-bypass-guard.mjs', '.claude/settings.json'],
    CI: ['.github/workflows/test.yml', 'ops/test_affected.mjs', 'ops/land.mjs', 'lib/gates/check.mjs'],
    'Router authority': ['lib/router/controller.mjs', 'lib/router/eligibility.mjs', 'lib/router/grants.mjs', 'ops/router.mjs', '.orbit/config.json'],
  };
  const medium = {
    install: ['install.sh', 'bootstrap.sh', 'lib/orbit.mjs'],
    update: ['ops/update.mjs', 'lib/update-transaction.mjs', 'lib/versions.mjs'],
    lifecycle: ['bin/orbit', 'lib/adopt.mjs', 'ops/freeze.mjs', 'ops/maintain.mjs', 'plugin/lib/config.mjs'],
  };
  for (const [expected, groups] of [['high', high], ['medium', medium]]) {
    for (const [group, files] of Object.entries(groups)) for (const file of files) {
      assert.ok(readFileSync(path.join(ROOT, file)), file);
      assert.equal(tier(file), expected, `${file} (${group})`);
    }
  }
  assert.equal(tier('docs/ROUTER.md'), 'routine');

  const tracked = execFileSync('git', ['-C', ROOT, 'ls-files', '-z'], { encoding: 'utf8', env: hermeticEnv(), maxBuffer: 64 * 1024 * 1024 }).split('\0').filter(Boolean);
  for (const pattern of [...lists.high, ...lists.medium]) assert.ok(tracked.some(pathMatcher(pattern)), `${pattern} matches no tracked file`);
});

test('Router eligibility does not read the tier', () => {
  for (const file of ['lib/router/eligibility.mjs', 'lib/router/controller.mjs']) {
    assert.doesNotMatch(readFileSync(path.join(ROOT, file), 'utf8'), /severity/i, file);
  }
});
