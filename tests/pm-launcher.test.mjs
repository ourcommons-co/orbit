// EN-MX4M70W9HFDW: the PM launcher (`orbit pm`, ops/pm.mjs) opens a session whose Claude allowlist and brief carry
// exactly the orchestration authority the main checkout's `pm` block grants (docs/PM.md, "Orchestration authority").
// Each test runs the real CLI with --print-cmd over a scratch adopted repository and a scratch HOME, and reads the
// command it prints: nothing is launched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const PM_CLI = fileURLToPath(new URL('../ops/pm.mjs', import.meta.url));
const ALL = { allowDispatch: true, allowDrain: true, allowMerge: true };
const RULES = { allowDispatch: 'Bash(orbit dispatch * --headless*)', allowDrain: 'Bash(orbit drain *)', allowMerge: 'Bash(gh pr merge *)' };

function project(t, pm) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-pm-launcher-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'repo'), home = join(base, 'home'), ideas = join(base, 'ideas');
  mkdirSync(join(main, '.orbit'), { recursive: true });
  mkdirSync(home);
  const env = hermeticEnv({ HOME: home, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), ORBIT_PERSONAL_SYNC: 'off' });
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Fixture\n\temail = fixture@localhost.invalid\n');
  const config = { orbit: 1, name: 'launcher-app', branches: { base: 'main', protected: ['main'] }, paths: { worktrees: join(base, 'wt'), ideas }, ...(pm ? { pm } : {}) };
  writeFileSync(join(main, '.orbit', 'config.json'), JSON.stringify(config));
  const git = (...a) => { const r = spawnExited('git', a, { cwd: main, env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
  git('init', '-q', '-b', 'main'); hermeticGit(main);
  git('add', '-A');
  git('commit', '-q', '-m', 'fixture');
  const printCmd = (cwd = main) => spawnExited(process.execPath, [PM_CLI, '--provider', 'claude', '--print-cmd', '--no-fetch', '--offline', '--json'], { cwd, env, encoding: 'utf8' });
  return { base, main, config, env, git, printCmd };
}

/** The --settings JSON the printed Claude command carries: its permissions.allow list. */
function allowOf(r) {
  assert.equal(r.status, 0, r.stderr);
  const { command } = JSON.parse(r.stdout);
  const settings = / --settings '(\{.*?\})' -- /s.exec(command)?.[1]; // safety-allow: regular-expression match, no child process
  assert.ok(settings, `no --settings in ${command.slice(0, 200)}`);
  return { allow: JSON.parse(settings.replaceAll("'\\''", "'")).permissions.allow, command };
}

test('with no pm block the PM session gets no dispatch, drain or merge rule, and its brief grants nothing', (t) => {
  const { allow, command } = allowOf(project(t, null).printCmd());
  for (const rule of Object.values(RULES)) assert.ok(!allow.includes(rule), `${rule} is not allowed`);
  assert.ok(allow.every((r) => !r.includes('orbit drain') || r.includes('--check')), 'only the read-only drain check');
  assert.doesNotMatch(command, /Orchestration authority/);
});

test('each pm flag that is true adds its own rule and brief line, and no other', async (t) => {
  for (const flag of Object.keys(RULES)) await t.test(flag, (t) => {
    const { allow, command } = allowOf(project(t, { [flag]: true }).printCmd());
    for (const [other, rule] of Object.entries(RULES)) assert.equal(allow.includes(rule), other === flag, `${rule} under ${flag}`);
    assert.match(command, /Orchestration authority/);
    assert.match(command, new RegExp(`pm\\.${flag}`));
    assert.match(command, /--admin. or .--bypass. is always refused/);
  });
  const { allow } = allowOf(project(t, ALL).printCmd());
  for (const rule of Object.values(RULES)) assert.ok(allow.includes(rule), rule);
  assert.ok(!allow.some((r) => /gh pr create|git (commit|push)|orbit pm mint\b/.test(r)), 'creation and mutation still prompt or are blocked');
});

test("a linked worktree's own pm block raises nothing: the launcher reads the main checkout", (t) => {
  const p = project(t, null);
  const linked = join(p.base, 'linked');
  p.git('worktree', 'add', '-q', '--detach', linked);
  writeFileSync(join(linked, '.orbit', 'config.json'), JSON.stringify({ ...p.config, pm: ALL }));
  const { allow, command } = allowOf(p.printCmd(linked));
  for (const rule of Object.values(RULES)) assert.ok(!allow.includes(rule), `${rule} is not allowed from the worktree's config`);
  assert.doesNotMatch(command, /Orchestration authority/);
});

test('a malformed pm flag refuses the launch, naming the key, rather than opening a session', (t) => {
  const r = project(t, { allowMerge: 'yes' }).printCmd();
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stderr, /pm\.allowMerge: true or false/);
  assert.equal(r.stdout, '');
});
