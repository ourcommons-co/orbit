import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const orbit = resolve('bin/orbit');
const builtin = resolve('ops/backlog_cli.mjs');

function project(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-backlog-command-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), root = join(base, 'project with spaces');
  const sub = join(root, 'src', 'nested');
  mkdirSync(home);
  mkdirSync(sub, { recursive: true });
  const outside = Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !k.startsWith('CHAIN_')));
  const env = { ...outside, HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n name = Fixture\n email = fixture@example.invalid\n[commit]\n gpgsign = false\n');
  const git = (...args) => {
    const r = spawnExited('git', args, { cwd: root, env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  };
  git('init', '-q', '-b', 'main'); hermeticGit(root);
  const config = adoptFixture(root, {
    base: 'main', adapter: false, chain: false,
    extra: { backlog: { dir: 'backlog', cli: 'bin/backlog cli', operator: 'operator' }, commands: {} },
  });
  mkdirSync(join(root, 'bin'));
  // Paths are argv to node, not interpolated into shell source.
  writeFileSync(join(root, config.backlog.cli), '#!/bin/sh\nexec "$TEST_NODE" "$TEST_BACKLOG" "$@"\n', { mode: 0o755 });
  Object.assign(env, { TEST_NODE: process.execPath, TEST_BACKLOG: builtin });
  const run = (command, args, cwd = root) => spawnExited(command, args, { cwd, env, encoding: 'utf8' });
  const wrapped = (args, cwd = root) => run(orbit, ['backlog', ...args], cwd);
  const direct = args => run(join(root, config.backlog.cli), args);
  return { base, home, root, sub, env, config, git, run, wrapped, direct };
}

function sameResult(actual, expected) {
  assert.equal(actual.status, expected.status, actual.stderr);
  assert.equal(actual.stdout, expected.stdout);
  assert.equal(actual.stderr, expected.stderr);
}

for (const nested of [false, true]) {
  test(`built-in backlog verbs match the configured CLI from ${nested ? 'a subfolder' : 'the root'}`, t => {
    const p = project(t), cwd = nested ? p.sub : p.root;
    const title = 'A title with spaces, "quotes", $HOME and $(false)';
    const expected = p.direct(['new', title]);
    const actual = p.wrapped(['new', title], cwd);
    assert.equal(expected.status, 0, expected.stderr);
    assert.equal(actual.status, expected.status, actual.stderr);
    const pattern = /T-[0-9A-Z]{12}\tbacklog\/t-[0-9a-z]{12}\.md\n/;
    assert.match(actual.stdout, pattern);
    // new generates a fresh ID on each invocation; compare everything else verbatim.
    const normalize = text => text.replace(/T-[0-9A-Z]{12}/g, 'TASK').replace(/t-[0-9a-z]{12}/g, 'task');
    assert.equal(normalize(actual.stdout), normalize(expected.stdout));
    assert.equal(actual.stderr, expected.stderr);
    const [id, file] = actual.stdout.trim().split('\t');
    const shown = p.direct(['show', id, '--json']);
    assert.equal(JSON.parse(shown.stdout).data.title, title);
    const blocked = p.direct(['new', 'Dependent', '--depends-on', id]);
    assert.equal(blocked.status, 0, blocked.stderr);
    for (const args of [['ready', id, '--json'], ['blockers', '--json'], ['unblockers', '--json'], ['show', id], ['lint'], ['show', 'T-000000000000'], ['unknown-verb']]) {
      sameResult(p.wrapped(args, cwd), p.direct(args));
    }
    assert.equal(p.wrapped(['ready', id, '--json'], cwd).status, 1);
    assert.equal(JSON.parse(p.wrapped(['blockers', '--json'], cwd).stdout).data.length, 1);
    assert.equal(JSON.parse(p.wrapped(['unblockers', '--json'], cwd).stdout).data[0].id, id);
    // Pin success as well as failure for readiness, and failure as well as success for lint.
    const text = readFileSync(join(p.root, file), 'utf8');
    writeFileSync(join(p.root, file), text.replace('acceptance_criteria: []', 'kind: feature\nacceptance_criteria:\n  - id: AC1\n    text: The feature works\n    covers: [behaviour-test, docs-updated, suite-green]\n    check: { command: "node --test tests/feature.test.mjs", expected_exit: 0 }'));
    sameResult(p.wrapped(['ready', id, '--json'], cwd), p.direct(['ready', id, '--json']));
    const ready = p.wrapped(['ready', id, '--json'], cwd);
    assert.equal(ready.status, 0, ready.stdout + ready.stderr);
    writeFileSync(join(p.root, 'backlog', 't-000000000bad.md'), '---\nid: T-000000000BAD\nstatus: TODO\n---\n');
    sameResult(p.wrapped(['lint'], cwd), p.direct(['lint']));
    assert.equal(p.wrapped(['lint'], cwd).status, 1);
  });
}

test('custom CLI gets literal args, project-root cwd, both streams and its exit status', t => {
  const p = project(t);
  writeFileSync(join(p.root, p.config.backlog.cli), '#!/bin/sh\nprintf "cwd=%s\\n" "$PWD"\nprintf "arg=%s\\n" "$@"\nprintf "custom stderr\\n" >&2\nexit 37\n');
  const args = ['custom-verb', 'two words', '', '$HOME; $(false)', '*', '--json', '--help', '-h', '--'];
  for (const cwd of [p.root, p.sub]) sameResult(p.wrapped(args, cwd), p.direct(args));
  assert.equal(p.wrapped(args).status, 37);
});

test('worktrees use their own backlog configuration and root despite inherited project facts', t => {
  const p = project(t);
  p.git('add', '.');
  p.git('commit', '-qm', 'fixture');
  const wt = join(p.base, 'task worktree');
  p.git('worktree', 'add', '-qb', 'task', wt);
  const config = { ...p.config, backlog: { ...p.config.backlog, cli: 'bin/worktree-cli' } };
  writeFileSync(join(wt, '.orbit', 'config.json'), JSON.stringify(config));
  writeFileSync(join(wt, config.backlog.cli), '#!/bin/sh\nprintf "worktree=%s\\n" "$PWD"\n', { mode: 0o755 });
  const sub = join(wt, 'nested'); mkdirSync(sub);
  Object.assign(p.env, { ORBIT_MAIN: p.root, ORBIT_BACKLOG_CLI: 'bin/absent' });
  const r = p.wrapped(['show', 'anything'], sub);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, `worktree=${wt}\n`);
});

test('outside an adopted project exits 2 and names .orbit/config.json', t => {
  const p = project(t);
  rmSync(join(p.root, '.orbit', 'config.json'));
  for (const cwd of [p.home, p.root, p.sub]) {
    const r = p.wrapped(['lint'], cwd);
    assert.equal(r.status, 2, r.stderr);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /\.orbit\/config\.json/);
  }
});

test('malformed configuration fails without invoking the CLI', t => {
  const p = project(t);
  writeFileSync(join(p.root, '.orbit', 'config.json'), '{bad');
  const r = p.wrapped(['lint']);
  assert.equal(r.status, 2);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /\.orbit\/config\.json.*not valid JSON/);
});

test('without a configured CLI, the built-in CLI supplies its backlog-configuration diagnostic', t => {
  const p = project(t);
  delete p.config.backlog;
  writeFileSync(join(p.root, '.orbit', 'config.json'), JSON.stringify(p.config));
  const direct = p.run(builtin, ['lint']);
  assert.equal(direct.status, 1);
  assert.match(direct.stderr, /config has no backlog/);
  sameResult(p.wrapped(['lint'], p.sub), direct);
});
