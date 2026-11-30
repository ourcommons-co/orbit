import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { buildPmLaunch } from '../ops/pm.mjs';
import { renderPmBrief } from '../ops/pm_brief.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PM_CLI = join(ROOT, 'ops', 'pm.mjs');

function makeFixture(t) {
  const base = mkdtempSync(join(tmpdir(), 'orbit-pm-launch-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'repo');
  const ideas = join(base, 'ideas');
  const wt = join(base, 'wt');
  mkdirSync(main, { recursive: true });
  mkdirSync(wt, { recursive: true });
  assert.equal(spawnExited('git', ['init', '-b', 'main', main], { encoding: 'utf8' }).status, 0); hermeticGit(main);
  mkdirSync(join(main, '.orbit'), { recursive: true });
  mkdirSync(join(main, 'backlog'), { recursive: true });
  mkdirSync(join(main, 'scripts'), { recursive: true });
  writeFileSync(join(main, 'scripts', 'backlog.sh'), '#!/bin/sh\nexec node "$ORBIT_OPS/backlog_cli.mjs" "$@"\n', { mode: 0o755 });
  writeFileSync(join(main, '.orbit', 'config.json'), JSON.stringify({
    orbit: 1,
    name: 'launch-app',
    description: 'Fixture launch project',
    branches: { base: 'main', protected: ['main'] },
    paths: { worktrees: wt, ideas },
    backlog: { dir: 'backlog', cli: 'scripts/backlog.sh', operator: 'operator' },
  }, null, 2));
  assert.equal(spawnExited('git', ['-C', main, 'add', '.'], { encoding: 'utf8' }).status, 0);
  assert.equal(spawnExited('git', ['-C', main, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@localhost.invalid', 'commit', '-m', 'init'], { encoding: 'utf8' }).status, 0);
  return { base, main, ideas, wt };
}

test('buildPmLaunch configures Claude, Codex, and Antigravity with no yolo bypass and full web/browser access', () => {
  const common = { main: '/tmp/repo', base: 'main', ideas: '/tmp/ideas', startSha: 'abc1234', brief: 'Hello PM', projectName: 'demo' };

  const claude = buildPmLaunch({ ...common, provider: 'claude', model: 'opus' });
  assert.equal(claude.command, 'claude');
  assert.equal(claude.env.ORBIT_SESSION_ROLE, 'pm');
  assert.equal(claude.env.ORBIT_PM_PROVIDER, 'claude');
  assert.equal(claude.env.ORBIT_INTERACTIVE_NO_YOLO, '1');
  assert.equal(claude.env.ORBIT_PM_START_SHA, 'abc1234');
  assert.ok(!claude.args.includes('--dangerously-skip-permissions'), 'never pass yolo bypass');
  assert.ok(!claude.args.includes('--no-chrome'), 'browser control stays enabled');
  assert.ok(claude.args.includes('--settings'));
  const settings = JSON.parse(claude.args[claude.args.indexOf('--settings') + 1]);
  assert.equal(settings.permissions.defaultMode, 'default');
  assert.ok(settings.permissions.allow.includes('WebFetch(domain:*)'));

  const codex = buildPmLaunch({ ...common, provider: 'codex', effort: 'high' });
  assert.equal(codex.command, 'codex');
  assert.equal(codex.env.ORBIT_INTERACTIVE_NO_YOLO, '1');
  assert.ok(codex.args.includes('approval_policy="on-request"'));
  assert.ok(!codex.args.includes('--dangerously-bypass-approvals-and-sandbox'));
  assert.throws(() => buildPmLaunch({ ...common, provider: 'codex', resume: true }), /--resume is not supported for Codex/);

  const agy = buildPmLaunch({ ...common, provider: 'antigravity', model: 'gemini-4-neon', effort: 'high' });
  assert.equal(agy.command, 'agy');
  assert.equal(agy.env.ORBIT_SESSION_ROLE, 'pm');
  assert.ok(!agy.args.includes('--dangerously-skip-permissions'));
  assert.ok(agy.args.includes('--model'));
  assert.ok(agy.args.includes('--effort'));
  const pi = agy.args.indexOf('--prompt-interactive');
  assert.ok(pi >= 0, 'agy requires --prompt-interactive for interactive prompts');
  assert.equal(agy.args[pi + 1], common.brief);
  assert.equal(agy.args.length, pi + 2, 'brief must not be passed as a bare positional argument');

  const agyContinue = buildPmLaunch({ ...common, provider: 'antigravity', resume: true });
  assert.ok(agyContinue.args.includes('--continue'));
  const agyResume = buildPmLaunch({ ...common, provider: 'antigravity', resume: 'conv-42' });
  assert.equal(agyResume.args[agyResume.args.indexOf('--resume') + 1], 'conv-42');
});

test('orbit pm --print-cmd creates zero worktrees and zero files on open; --record-session writes last-session.json', (t) => {
  const { main, ideas, wt } = makeFixture(t);
  const env = hermeticEnv({ ORBIT_IDEAS: ideas, ORBIT_PERSONAL_SYNC: 'off' });

  const r = spawnExited(process.execPath, [PM_CLI, '--provider', 'claude', '--print-cmd', '--no-fetch', '--json'], {
    cwd: main, env, encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stderr);
  const parsed = JSON.parse(r.stdout);
  assert.equal(parsed.provider, 'claude');
  assert.match(parsed.title, /PM · launch-app/);
  assert.match(parsed.command, /ORBIT_SESSION_ROLE=pm/);
  assert.match(parsed.command, /ORBIT_INTERACTIVE_NO_YOLO=1/);

  // Zero files in ideas/ and zero linked worktrees created on plain --print-cmd
  assert.equal(existsSync(ideas), false, 'ideas dir should not be created on --print-cmd');
  assert.equal(existsSync(join(main, '.orbit', 'pm', 'last-session.json')), false, 'plain --print-cmd stays read-only');
  assert.deepEqual(readdirSync(wt), [], 'zero worktrees created on PM open');

  const rec = spawnExited(process.execPath, [PM_CLI, '--provider', 'antigravity', '--print-cmd', '--record-session', '--no-fetch', '--json'], {
    cwd: main, env, encoding: 'utf8',
  });
  assert.equal(rec.status, 0, rec.stderr);
  const recParsed = JSON.parse(rec.stdout);
  assert.match(recParsed.command, /--prompt-interactive/);
  const lastSession = JSON.parse(readFileSync(join(main, '.orbit', 'pm', 'last-session.json'), 'utf8'));
  assert.equal(lastSession.provider, 'antigravity');
});

test('orbit pm CLI subcommands (status, health, orbit-info, pulse, notebook) and orbit-pm skill run cleanly', (t) => {
  const { main, ideas } = makeFixture(t);
  const env = hermeticEnv({ ORBIT_IDEAS: ideas, ORBIT_PERSONAL_SYNC: 'off' });

  for (const args of [['status', '--offline', '--json'], ['health', '--json'], ['orbit-info', '--json'], ['pulse', '--offline'], ['notebook', '--json']]) {
    const r = spawnExited(process.execPath, [PM_CLI, ...args], { cwd: main, env, encoding: 'utf8' });
    assert.equal(r.status, 0, `${args.join(' ')} failed: ${r.stderr}`);
    if (args.includes('--json')) JSON.parse(r.stdout);
  }

  const skill = readFileSync(join(ROOT, 'plugin', 'skills', 'orbit-pm', 'SKILL.md'), 'utf8');
  assert.match(skill, /^---\nname: orbit-pm\n/);
  const brief = renderPmBrief({ projectName: 'launch-app', main, ideas, startSha: 'deadbee', pulse: '## Project Pulse' });
  assert.match(brief, /Temporal Shift-Work PM/);
  assert.match(brief, /orbit pm mint/);
  assert.match(brief, /orbit pm critique/);
});
