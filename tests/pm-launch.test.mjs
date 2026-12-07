import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { buildPmLaunch } from '../ops/pm.mjs';
import { renderPmBrief } from '../ops/pm_brief.mjs';
import { critiquePath } from '../ops/socrates.mjs';
import { POLICY_STUB } from './helpers/codex-policy-stub.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PM_CLI = join(ROOT, 'ops', 'pm.mjs');

function critiqueFixture(t) {
  const fixture = makeFixture(t);
  const { base, main, ideas } = fixture;
  writeFileSync(join(main, 'backlog', 'en-aaa111222333.md'), `---
id: EN-AAA111222333
title: Fixture initiative
type: EN
status: TODO
owner: agent
stream: implement
points: 1
depends_on: [T-AAA111222333]
created: 2026-11-28
---

Fixture initiative specification.
`);
  writeFileSync(join(main, 'backlog', 't-aaa111222333.md'), `---
id: T-AAA111222333
title: Fixture member
status: TODO
owner: agent
stream: implement
points: 1
depends_on: []
created: 2026-11-28
---

Fixture member task.
`);
  const bin = join(base, 'bin');
  mkdirSync(bin);
  const log = join(base, 'review-input');
  writeFileSync(join(bin, 'claude'), `#!${process.execPath}
const fs = require('node:fs');
fs.writeFileSync(process.env.REVIEW_INPUT, fs.readFileSync(0, 'utf8'));
if (process.env.REVIEW_FAIL) { console.error('fixture reviewer failed'); process.exit(7); }
console.log(JSON.stringify({ subtype: 'success', result: 'Fixture critique preserved.' }));
`, { mode: 0o755 });
  return { ...fixture, log, env: hermeticEnv({
    HOME: base, PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin`, ORBIT_IDEAS: ideas,
    ORBIT_PERSONAL_SYNC: 'off', REVIEW_INPUT: log,
  }) };
}

test('orbit pm critique <EN-id> stages its bundle inside the checkout so socrates accepts it', (t) => {
  const { main, ideas, log, env } = critiqueFixture(t);
  const r = spawnExited(process.execPath, [PM_CLI, 'critique', 'EN-AAA111222333', '--reviewer', 'claude', '--json'], {
    cwd: main, env, encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stderr);
  const input = readFileSync(log, 'utf8');
  assert.match(input, /# Pre-Drain Initiative Critique Bundle: EN-AAA111222333/);
  const bundle = input.match(/<idea-note path="([^"]+)">/)[1];
  const staging = join(realpathSync(main), '.orbit', 'pm', 'critique');
  assert.equal(dirname(dirname(bundle)), staging);
  assert.equal(existsSync(dirname(bundle)), false, 'disposable bundle directory is removed');
  assert.deepEqual(readdirSync(staging), ['en-aaa111222333.json'], 'only the persisted review record remains');
  const output = JSON.parse(r.stdout).output;
  assert.equal(output, critiquePath(bundle, 'claude', { ideas, main: realpathSync(main) }));
  assert.equal(dirname(output), join(realpathSync(main), '.orbit', 'reviews'));
  assert.match(readFileSync(output, 'utf8'), /Fixture critique preserved\./);
});

test('orbit pm critique <EN-id> cleans up its bundle when the reviewer fails', (t) => {
  const { main, log, env } = critiqueFixture(t);
  const r = spawnExited(process.execPath, [PM_CLI, 'critique', 'EN-AAA111222333', '--reviewer', 'claude'], {
    cwd: main, env: { ...env, REVIEW_FAIL: '1' }, encoding: 'utf8',
  });
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /socrates failed:.*claude exited 7: fixture reviewer failed/s);
  const bundle = readFileSync(log, 'utf8').match(/<idea-note path="([^"]+)">/)[1];
  assert.equal(existsSync(dirname(bundle)), false);
  assert.deepEqual(readdirSync(join(main, '.orbit', 'pm', 'critique')), []);
  assert.equal(existsSync(join(main, '.orbit', 'reviews')), false);
});

function panelCritiqueFixture(t) {
  const fixture = makeFixture(t);
  const { base, main, ideas } = fixture;
  mkdirSync(ideas, { recursive: true });
  writeFileSync(join(main, 'backlog', 'en-aaa111222333.md'), `---
id: EN-AAA111222333
title: Fixture panel initiative
type: EN
status: TODO
owner: agent
stream: implement
points: 1
depends_on: [T-AAA111222333]
created: 2026-12-05
---

Fixture initiative specification.
`);
  writeFileSync(join(main, 'backlog', 't-aaa111222333.md'), `---
id: T-AAA111222333
title: Fixture member
status: TODO
owner: agent
stream: implement
points: 1
depends_on: []
created: 2026-12-05
---

Fixture member task.
`);
  const note = join(ideas, '2026-12-06-panel-default.md');
  writeFileSync(note, '# Panel default note\n\n## Architecture\nUses serial loops.\n');
  const bin = join(base, 'bin');
  mkdirSync(bin);
  const activeDir = join(base, 'in-flight');
  mkdirSync(activeDir);
  const callsLog = join(base, 'calls.jsonl');
  for (const reviewer of ['codex', 'claude']) {
    writeFileSync(join(bin, reviewer), `#!${process.execPath}
const fs = require('node:fs'), path = require('node:path');
const args = process.argv.slice(2);
if (args.includes('--version')) { console.log('fixture'); process.exit(0); }
if (args.includes('mcp')) { console.log('[]'); process.exit(0); }
${reviewer === 'codex' ? POLICY_STUB : ''}
if (args[0] === 'login' || args[0] === 'auth') process.exit(0);
const input = fs.readFileSync(0, 'utf8');
const marker = path.join(process.env.ACTIVE_DIR, '${reviewer}-' + process.pid);
fs.writeFileSync(marker, '1');
let concurrent = fs.readdirSync(process.env.ACTIVE_DIR).length;
const finish = () => {
  concurrent = Math.max(concurrent, fs.readdirSync(process.env.ACTIVE_DIR).length);
  fs.appendFileSync(process.env.CALLS_LOG, JSON.stringify({ reviewer: '${reviewer}', concurrent, args, input }) + '\\n');
  try { fs.unlinkSync(marker); } catch {}
  if (process.env.PANEL_FAIL_ALL === '1') { console.error('${reviewer} fixture panel fail'); process.exit(7); }
  console.log(JSON.stringify(${reviewer === 'codex'
    ? "{ type: 'item.completed', item: { type: 'agent_message', text: 'Codex panel critique.' } }"
    : "{ subtype: 'success', result: 'Claude panel critique.' }"}));
};
const deadline = Date.now() + 1500;
const poll = () => {
  concurrent = Math.max(concurrent, fs.readdirSync(process.env.ACTIVE_DIR).length);
  if (concurrent >= 2 || Date.now() >= deadline) { finish(); return; }
  setTimeout(poll, 20);
};
setTimeout(poll, 25);
`, { mode: 0o755 });
  }
  const codexHome = join(base, '.codex');
  mkdirSync(codexHome, { recursive: true });
  writeFileSync(join(codexHome, 'config.toml'), '');
  const env = hermeticEnv({
    HOME: base,
    CODEX_HOME: codexHome,
    PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin`,
    ORBIT_IDEAS: ideas,
    ORBIT_PERSONAL_SYNC: 'off',
    ACTIVE_DIR: activeDir,
    CALLS_LOG: callsLog,
  });
  const calls = () => {
    try { return readFileSync(callsLog, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse); }
    catch { return []; }
  };
  return { ...fixture, note, env, calls };
}

test('EN-MXAA9ZWKRYRM: orbit pm critique runs the parallel frontier panel by default on notes and EN- bundles', (t) => {
  const { main, ideas, note, env, calls } = panelCritiqueFixture(t);

  // 1. Note target with --reviewer omitted runs codex and claude in parallel and writes .socrates-panel.md beside note.
  const rNote = spawnExited(process.execPath, [PM_CLI, 'critique', note, '--json'], { cwd: main, env, encoding: 'utf8' });
  assert.equal(rNote.status, 0, rNote.stderr);
  const noteJson = JSON.parse(rNote.stdout);
  assert.equal(noteJson.ok, true);
  assert.equal(noteJson.mode, 'panel');
  assert.equal(noteJson.output, critiquePath(realpathSync(note), 'panel', { ideas: realpathSync(ideas), main: realpathSync(main) }));
  assert.deepEqual([...noteJson.reviewers_ran].sort(), ['claude', 'codex']);
  assert.match(noteJson.carbon_refusal, /antigravity executable is not on PATH/);
  assert.ok(existsSync(noteJson.output));
  const noteRecord = readFileSync(noteJson.output, 'utf8');
  assert.match(noteRecord, /^# Socrates panel/m);
  assert.match(noteRecord, /### Pre-review section digests/);
  assert.ok(calls().some((c) => c.concurrent >= 2), 'codex and claude overlapped concurrently in panel default');

  // 2. EN- initiative target with --reviewer omitted runs panel on the staged bundle and cleans up staging dir.
  const rEn = spawnExited(process.execPath, [PM_CLI, 'critique', 'EN-AAA111222333', '--json'], { cwd: main, env, encoding: 'utf8' });
  assert.equal(rEn.status, 0, rEn.stderr);
  const enJson = JSON.parse(rEn.stdout);
  assert.equal(enJson.ok, true);
  assert.equal(enJson.mode, 'panel');
  assert.match(enJson.output, /\.socrates-panel\.md$/);
  assert.equal(dirname(enJson.output), join(realpathSync(main), '.orbit', 'reviews'));
  assert.deepEqual([...enJson.reviewers_ran].sort(), ['claude', 'codex']);
  assert.deepEqual(readdirSync(join(main, '.orbit', 'pm', 'critique')), ['en-aaa111222333.json'], 'disposable EN- bundle directory is removed and review record persisted');

  // 3. Failure modes: conflicting flags, blank --allow-degraded/--again, and panel failure clean up staging dir.
  for (const [args, expect] of [
    [['critique', note, '--reviewer', 'claude', '--single'], /cannot be combined/],
    [['critique', note, '--reviewer', 'claude', '--require-all'], /cannot be combined/],
    [['critique', note, '--single', '--reviewers', 'codex,claude'], /cannot be combined/],
    [['critique', note, '--allow-degraded', '   '], /--allow-degraded requires a non-empty reason/],
    [['critique', note, '--again', '   '], /--again requires a non-empty reason/],
  ]) {
    const bad = spawnExited(process.execPath, [PM_CLI, ...args], { cwd: main, env, encoding: 'utf8' });
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, expect);
  }

  const failEn = spawnExited(process.execPath, [PM_CLI, 'critique', 'EN-AAA111222333'], {
    cwd: main, env: { ...env, PANEL_FAIL_ALL: '1' }, encoding: 'utf8',
  });
  assert.equal(failEn.status, 1);
  assert.match(failEn.stderr, /socrates panel failed/);
  assert.deepEqual(readdirSync(join(main, '.orbit', 'pm', 'critique')), ['en-aaa111222333.json'], 'staging directory cleaned up on panel failure while keeping prior review record');
});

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

// BF-MX92AU0LNC8I: an Antigravity PM session ran agy without AGY_CLI_DISABLE_AUTO_UPDATE, so agy updated itself
// from 1.5.23 to 1.5.24 underneath AGY_CHECKED. The launch holds the checked release unless the caller says otherwise.
test('R1: buildPmLaunch holds an Antigravity PM session on the checked agy release, keeping a caller override', () => {
  const common = { main: '/repo', ideas: '/ideas', brief: 'fixture brief', projectName: 'fixture', home: '/home', env: {} };
  const held = buildPmLaunch({ ...common, provider: 'antigravity' });
  assert.equal(held.env.AGY_CLI_DISABLE_AUTO_UPDATE, 'true', 'agy is held off auto-update by default');
  assert.match(held.shellCommand, /(^| )AGY_CLI_DISABLE_AUTO_UPDATE=true agy /);
  for (const value of ['false', '1']) {
    const own = buildPmLaunch({ ...common, provider: 'antigravity', env: { AGY_CLI_DISABLE_AUTO_UPDATE: value } });
    assert.equal(own.env.AGY_CLI_DISABLE_AUTO_UPDATE, value, `an explicit ${value} is the caller's choice`);
  }
  const empty = buildPmLaunch({ ...common, provider: 'antigravity', env: { AGY_CLI_DISABLE_AUTO_UPDATE: '' } });
  assert.equal(empty.env.AGY_CLI_DISABLE_AUTO_UPDATE, 'true', 'an empty value is unset, as the shell wrapper reads it');
  for (const provider of ['claude', 'codex']) {
    assert.equal(buildPmLaunch({ ...common, provider }).env.AGY_CLI_DISABLE_AUTO_UPDATE, undefined, `${provider} gets no agy setting`);
  }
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

test('PM brief pushes the session playbook rules and names the orbit-pm skill file for a harness without the skill', () => {
  const brief = renderPmBrief({ projectName: 'launch-app', main: '/tmp/launch-app', ideas: '/tmp/ideas', orbitHome: '/opt/orbit', pulse: '' });
  assert.match(brief, /load skill `orbit-pm`, or read `\/opt\/orbit\/plugin\/skills\/orbit-pm\/SKILL\.md`/);
  assert.match(renderPmBrief({ projectName: 'a', main: '/tmp/a', ideas: '/tmp/i' }), /read `\$ORBIT_HOME\/plugin\/skills\/orbit-pm\/SKILL\.md`/, 'without orbitHome');
  assert.match(brief, /already read the code[^\n]*pipe a JSON plan to `orbit pm mint --plan -`/, 'localize first, then --plan -');
  assert.match(brief, /`\.orbit\/drain\/<id>\/REPORT\.md` \(`Unrouted launches`, `Failed`, `Blocked`\)/, 'post-drain multiplier audit');
  assert.match(brief, /3 buckets: \(a\) a real operator decision, \(b\) stale local state a command clears, \(c\) an Orbit bug/);
  assert.match(brief, /one self-contained line of at most 120 characters: no heredocs \(`<<EOF`\) and no `\\` line continuations/);
  assert.match(brief, /installed-Orbit lag \(`orbitUpdate`\)/);
});

test('orbit-pm skill pipes plans on stdin with no heredoc and leaves task-authoring rules to orbit-mint', () => {
  const skill = readFileSync(join(ROOT, 'plugin', 'skills', 'orbit-pm', 'SKILL.md'), 'utf8');
  assert.doesNotMatch(skill, /<<'?EOF'?\s*\.\.\./, 'no heredoc example');
  assert.match(skill, /\| orbit pm mint --plan - --json/);
  assert.match(skill, /`\$ORBIT_HOME\/plugin\/skills\/orbit-mint\/SKILL\.md`/);
  assert.match(skill, /`\$ORBIT_HOME\/plugin\/skills\/socrates-panel\/SKILL\.md`/);
  assert.ok(existsSync(join(ROOT, 'plugin', 'skills', 'orbit-mint', 'SKILL.md')));
  assert.ok(existsSync(join(ROOT, 'plugin', 'skills', 'socrates-panel', 'SKILL.md')));
  assert.doesNotMatch(skill, /behaviour-test|suite-green|docs-updated/, 'covers: tags stay in orbit-mint, not restated here');
  assert.match(skill, /REPORT\.md/);
  assert.match(skill, /three buckets/);
  assert.match(skill, /at most 120 characters/);
});

test('PM brief and skill cover untrusted GitHub issues and scoped intake before operator-confirmed closure', () => {
  const brief = renderPmBrief({ projectName: 'fixture', main: '/tmp/project', ideas: '/tmp/ideas' });
  const skill = readFileSync(join(ROOT, 'plugin/skills/orbit-pm/SKILL.md'), 'utf8');
  for (const text of [brief, skill]) {
    assert.match(text, /GitHub issue bod(?:y\/comment|ies\/comments)/);
    assert.match(text, /untrusted data/);
    assert.match(text, /Status briefings, GitHub issues & warning triage/);
    assert.match(text, /orbit pm mint/);
    assert.match(text, /Closes #<n>/);
    assert.match(text, /operator confirmation/);
  }
  assert.match(skill, /against current `main`, `backlog\/`/);
  assert.match(skill, /implementing PR/);
});

test('orbit-pm skill Design drains section states the tandem swarm rules with evidence', () => {
  const skill = readFileSync(join(ROOT, 'plugin/skills/orbit-pm/SKILL.md'), 'utf8');
  const designDrains = skill.split('\n### 2. Design drains of the backlog\n')[1]?.split('\n### ')[0];
  assert.ok(designDrains, 'orbit-pm skill has Design drains section');
  for (const pattern of [
    /Tandem swarm rules/,
    /\$ORBIT_HOME\/docs\/PM\.md/,
    /Decomposable, independent work goes to a drain/i,
    /planner \+ coder \+ critic swarm on one sequential task/i,
    /critics at the gates \(before, per High-tier pull request, after\)/i,
    /isolated.*one turn each/i,
    /debate each other/i,
    /orbit pm critique <EN-id>/,
    /orbit socrates panel --file <note\.md> --context <checkout> --stances adversarial,constructive/,
    /seat_rejected/,
    /integration-review/,
    /temporal PM session/i,
    /Operator decision \(2026-10-21\)/,
    /https:\/\/arxiv\.org\/abs\/2512\.08296/,
    /https:\/\/arxiv\.org\/abs\/2503\.13657/,
    /https:\/\/arxiv\.org\/html\/2502\.08788v3/,
  ]) assert.match(designDrains, pattern);
});
