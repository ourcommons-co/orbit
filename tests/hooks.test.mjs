// The plugin's hooks, through their executable specs in tests/hooks/*.test.sh: each runs the REAL hook
// against throwaway repositories (adopted ones carry a .orbit/config.json) and exits non-zero on a failure.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { hermeticEnv } from './helpers/hermetic-env.mjs';

const DIR = join(import.meta.dirname, "hooks");
const has = (bin) => spawnSync("sh", ["-c", `command -v ${bin}`]).status === 0;

test("worktree-claim registers PostToolUseFailure with the successful-call matcher and timeout", () => {
  const { hooks } = JSON.parse(readFileSync(join(DIR, "../../plugin/hooks/hooks.json"), "utf8"));
  const registration = (event) => hooks[event]?.flatMap((entry) => entry.hooks
    .filter((hook) => hook.command.includes("worktree-claim.mjs"))
    .map((hook) => ({ matcher: entry.matcher, ...hook })));
  assert.deepEqual(registration("PostToolUseFailure"), [{
    matcher: "Bash|EnterWorktree", type: "command", command: '"${CLAUDE_PLUGIN_ROOT}/hooks/worktree-claim.mjs"', timeout: 10,
  }]);
  assert.deepEqual(registration("PostToolUseFailure"), registration("PostToolUse"));
});

test("worktree-release is registered on SessionEnd", () => {
  const { hooks } = JSON.parse(readFileSync(join(DIR, "../../plugin/hooks/hooks.json"), "utf8"));
  const releases = Object.entries(hooks).flatMap(([event, entries]) => entries.flatMap(entry =>
    entry.hooks.filter(hook => hook.command.includes("worktree-release.mjs"))
      .map(hook => ({ event, matcher: entry.matcher, ...hook }))));
  assert.deepEqual(releases, [{ event: "SessionEnd", matcher: "", type: "command",
    command: '"${CLAUDE_PLUGIN_ROOT}/hooks/worktree-release.mjs"', timeout: 10 }]);
});

test("every script hooks.json runs is committed executable", () => {
  // Claude runs each command directly, so a script stored 100644 fails with exit 126 on every adopter.
  const { hooks } = JSON.parse(readFileSync(join(DIR, "../../plugin/hooks/hooks.json"), "utf8"));
  const scripts = [...new Set(Object.values(hooks).flat().flatMap((entry) => entry.hooks)
    .map((hook) => hook.command.match(/^"\$\{CLAUDE_PLUGIN_ROOT\}\/(hooks\/[^"]+)"/)?.[1]).filter(Boolean))].sort();
  assert.ok(scripts.includes("hooks/morse.mjs"), `hooks.json commands not parsed: ${scripts}`);
  const r = spawnExited("git", ["ls-files", "-s", "--", ...scripts.map((script) => `plugin/${script}`)], { cwd: join(DIR, "../.."), encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const modes = Object.fromEntries(r.stdout.trim().split("\n").map((line) => [line.split("\t")[1], line.split(" ")[0]]));
  const plain = scripts.filter((script) => modes[`plugin/${script}`] !== "100755");
  assert.deepEqual(plain, [], `not committed executable (git update-index --chmod=+x): ${plain}`);
});

for (const spec of readdirSync(DIR).filter((f) => f.endsWith(".test.sh")).sort()) {
  test(`tests/hooks/${spec}`, { skip: !has("jq") || !has("python3") ? "needs jq and python3" : false }, () => {
    const r = spawnExited("bash", [join(DIR, spec)], { encoding: "utf8" });
    assert.equal(r.status, 0, `${spec} failed:\n${r.stdout}\n${r.stderr}`);
  });
}

import { mkdtempSync, mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { yoloWorld } from './helpers/yolo.mjs';
test('R16: the memory lint SessionStart wrapper executes in an adopted fixture', t => {
  const root = mkdtempSync(join(tmpdir(), 'orbit-lint-hook-')); t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, '.orbit')); writeFileSync(join(root, '.orbit/config.json'), '{}');
  const r = spawnExited('bash', [join(DIR, '../../plugin/hooks/memory-index-lint.sh')], {
    cwd: root, input: '{}', encoding: 'utf8', env: hermeticEnv({ HOME: root, CLAUDE_CONFIG_DIR: join(root, '.claude'), CLAUDE_PROJECT_DIR: root, CLAUDE_PLUGIN_ROOT: join(DIR, '../../plugin') }),
  });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /MEMORY|memory/i);
});

// EN-MVHOHDFNT08E: the operations-list SessionStart hook, run as Claude Code runs it (stdin JSON, a throwaway HOME).
const OPS_HOOK = join(DIR, '../../plugin/hooks/operations-list.mjs');
function opsWorld(t, { adopted = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'orbit-ops-hook-')); t.after(() => rmSync(root, { recursive: true, force: true }));
  const repo = join(root, 'repo'), home = join(root, 'home');
  mkdirSync(repo); mkdirSync(home);
  spawnSync('git', ['init', '-q', repo]); hermeticGit(repo);
  if (adopted) { mkdirSync(join(repo, '.orbit')); writeFileSync(join(repo, '.orbit/config.json'), '{}'); }
  const run = (input) => spawnExited(process.execPath, [OPS_HOOK], { input, encoding: 'utf8', env: hermeticEnv({ HOME: home, CLAUDE_PROJECT_DIR: '' }) });
  return { root, repo, home, run };
}

test('operations-list hook: the list as SessionStart context in an adopted repository, for every source', t => {
  const w = opsWorld(t);
  for (const source of ['startup', 'resume', 'clear', 'compact']) {
    const r = w.run(JSON.stringify({ hook_event_name: 'SessionStart', source, cwd: w.repo, session_id: 'S1' }));
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout).hookSpecificOutput;
    assert.equal(out.hookEventName, 'SessionStart');
    assert.match(out.additionalContext, /^Orbit operations \(this repository has adopted Orbit\)\. For these requests run the command/, source);
    assert.match(out.additionalContext, /`orbit backlog new`, skill `orbit-mint`/);
    assert.match(out.additionalContext, /`orbit status`/);
    assert.match(out.additionalContext, /: docs\/AGENT-REFERENCE\.md\./, 'no installed copy: the doc named relatively');
  }
});

test('operations-list hook: a session that is an active Router parent also gets the managed delegation section', async t => {
  const { practicalFixture } = await import('./helpers/practical-router.mjs');
  const { revokeParent } = await import('../lib/router/children.mjs');
  const w = opsWorld(t), f = practicalFixture(t, { readOnly: false });
  const run = () => spawnExited(process.execPath, [OPS_HOOK], { input: JSON.stringify({ hook_event_name: 'SessionStart', source: 'startup', cwd: w.repo }),
    encoding: 'utf8', env: hermeticEnv({ HOME: w.home, CLAUDE_PROJECT_DIR: '', ORBIT_ROUTER_PARENT: f.parent }) });
  let r = run();
  assert.equal(r.status, 0, r.stderr);
  let context = JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
  assert.match(context, /^Orbit operations/);
  assert.match(context, /## Delegating read-only sub-work/);
  assert.match(context, /orbit router child run --input child\.json/);
  assert.doesNotMatch(context, /orbit-child:/, 'no native route until the interactive guard passes ordinary subagents through');
  revokeParent(f.parent);
  r = run();
  context = JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
  assert.doesNotMatch(context, /Delegating read-only sub-work/, 'a revoked parent adds nothing');
});

test('operations-list hook: the native route under the passthrough guard; nothing for a strict (unattended) assignment', async t => {
  const { practicalFixture } = await import('./helpers/practical-router.mjs');
  const w = opsWorld(t), f = practicalFixture(t, { readOnly: false }), assignment = join(w.root, 'assignment.json');
  const run = () => JSON.parse(spawnExited(process.execPath, [OPS_HOOK], { input: JSON.stringify({ hook_event_name: 'SessionStart', source: 'startup', cwd: w.repo }),
    encoding: 'utf8', env: hermeticEnv({ HOME: w.home, CLAUDE_PROJECT_DIR: '', ORBIT_ROUTER_PARENT: f.parent, ORBIT_ROUTER_ASSIGNMENT: assignment }) }).stdout).hookSpecificOutput.additionalContext;
  writeFileSync(assignment, JSON.stringify({ status: 'active', passthrough: true, children: { parent: f.parent } }));
  const passthrough = run();
  assert.match(passthrough, /`orbit-child:<key>`/, 'passthrough: the native route too');
  assert.match(passthrough, /Your other Agent calls are not\n {3}affected/);
  assert.doesNotMatch(passthrough, /Agent call is denied/, 'the strict-guard sentence is not true here');
  writeFileSync(assignment, JSON.stringify({ status: 'active', model: 'claude-opus-5-5[1m]', children: { parent: f.parent } }));
  assert.doesNotMatch(run(), /Delegating read-only sub-work/, 'a routed unattended session has the section in its brief already');
});

test('operations-list hook: the installed copy named in ~/.zshrc gives the reference its real path', t => {
  const w = opsWorld(t);
  const copy = join(w.root, 'orbit');
  mkdirSync(join(copy, 'docs'), { recursive: true });
  writeFileSync(join(copy, 'docs/AGENT-REFERENCE.md'), '# Agent reference\n');
  writeFileSync(join(w.home, '.zshrc'), `# >>> orbit (install.sh manages this block) >>>\nexport ORBIT_HOME="${copy}"\n# <<< orbit <<<\n`);
  const r = w.run(JSON.stringify({ hook_event_name: 'SessionStart', source: 'startup', cwd: w.repo }));
  assert.equal(r.status, 0, r.stderr);
  const real = realpathSync(copy);
  assert.ok(JSON.parse(r.stdout).hookSpecificOutput.additionalContext.includes(`: ${join(real, 'docs/AGENT-REFERENCE.md')}.`));
});

test('operations-list hook: nothing outside an adopted repository, and malformed input exits 0 without output', t => {
  const w = opsWorld(t, { adopted: false });
  const plain = w.run(JSON.stringify({ hook_event_name: 'SessionStart', source: 'startup', cwd: w.repo }));
  assert.equal(plain.status, 0, plain.stderr);
  assert.equal(plain.stdout, '');
  const outside = w.run(JSON.stringify({ hook_event_name: 'SessionStart', source: 'startup', cwd: w.home }));
  assert.equal(outside.status, 0);
  assert.equal(outside.stdout, '', 'not a git checkout');
  for (const input of ['{not json', '[1,2]', 'null', '"text"']) {
    const r = w.run(input);
    assert.equal(r.status, 0, `${input}: ${r.stderr}`);
    assert.equal(r.stdout, '', input);
  }
});

// T-MWCXBBGYGE2C: the rule-bypass guard on `orbit land unhold`, run as Claude Code runs it (stdin JSON for a Bash call).
const RULE_HOOK = join(DIR, '../../plugin/hooks/rule-bypass-guard.mjs');
function landWorld(t, { authority = 'lander' } = {}) {
  const w = yoloWorld(t);
  if (authority) {
    const file = join(w.main, '.orbit', 'config.json');
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), landing: { authority } }));
  }
  const send = (input, cwd = w.main) => spawnExited(process.execPath, [RULE_HOOK], { input, cwd, encoding: 'utf8', env: hermeticEnv({ ...w.env, CLAUDE_PROJECT_DIR: '' }) });
  const run = (command, cwd = w.main) => send(JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, cwd, session_id: 'S1' }), cwd);
  return { ...w, send, run };
}

test('rule-bypass guard: under landing.authority lander, orbit land unhold is refused as the operator\'s', t => {
  const w = landWorld(t);
  for (const command of [
    'orbit land unhold --with 12', 'orbit land unhold', 'orbit land unhold b-2026 --json', '~/orbit/bin/orbit land unhold --with 12',
    'node ops/land.mjs unhold --with 12', 'node --no-warnings /opt/orbit/ops/land.mjs unhold', './ops/land.mjs unhold',
    `cd /tmp && cd ${w.main} && orbit land unhold --with 12`, 'orbit land status; timeout 60 orbit land unhold',
  ]) {
    const r = w.run(command);
    assert.equal(r.status, 2, `${command}: ${r.stderr}`);
    assert.equal(r.stdout, '', command);
    assert.match(r.stderr, /^BLOCKED: orbit land unhold is the operator's: a held batch is released by the operator, never an agent\. If your pull request fixes the hold's cause, say so in that pull request, then stop \(docs\/LAND\.md, "Red batches"\) \(Orbit's rule-bypass guard\)/, command);
  }
});

test('rule-bypass guard: orbit land status, --shadow and the other land actions are allowed under lander', t => {
  const w = landWorld(t);
  for (const command of ['orbit land status', 'orbit land status --json', 'orbit land --shadow', 'orbit land --shadow --once --json', 'orbit land stop', 'node ops/land.mjs status', 'echo orbit land unhold', 'grep -n unhold docs/LAND.md']) {
    const r = w.run(command);
    assert.equal(r.status, 0, `${command}: ${r.stderr}`);
    assert.equal(r.stderr, '', command);
    assert.equal(r.stdout, '', command);
  }
});

test('rule-bypass guard: orbit land unhold runs where the guard refuses no gh pr merge, and a malformed Bash call is allowed', t => {
  // The operator's own shell (a terminal, or `!` in Claude Code) fires no PreToolUse hook, so nothing here stands in
  // their way. The guard itself judges an agent session only under lander, in an adopted repository.
  for (const authority of [null, 'agents']) {
    const w = landWorld(t, { authority });
    const r = w.run('orbit land unhold --with 12');
    assert.equal(r.status, 0, `${authority}: ${r.stderr}`);
    assert.equal(r.stderr, '', String(authority));
  }
  const w = landWorld(t);
  const outside = w.run('orbit land unhold --with 12', w.home);
  assert.equal(outside.status, 0, `not an adopted repository: ${outside.stderr}`);
  // Malformed: a Bash call with no command to read. Allowed, with no crash and no output.
  for (const input of [
    { tool_name: 'Bash', cwd: w.main, session_id: 'S1' },
    { tool_name: 'Bash', tool_input: null, cwd: w.main, session_id: 'S1' },
    { tool_name: 'Bash', tool_input: {}, cwd: w.main },
    { tool_name: 'Bash', tool_input: { command: 42 }, cwd: w.main, session_id: 'S1' },
    { tool_name: 'Bash', tool_input: { command: ['orbit', 'land', 'unhold'] }, cwd: w.main, session_id: 'S1' },
    { tool_name: 'Bash', tool_input: { command: 'orbit land' }, cwd: w.main, session_id: 'S1' },
    { tool_name: 'Bash', tool_input: { command: 'node' }, session_id: 'S1' },
    {},
  ]) {
    const r = w.send(JSON.stringify(input));
    assert.equal(r.status, 0, `${JSON.stringify(input)}: ${r.stderr}`);
    assert.equal(r.stderr, '', JSON.stringify(input));
  }
});
