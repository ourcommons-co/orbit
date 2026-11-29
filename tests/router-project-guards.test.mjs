import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { requireProjectGuards } from '../lib/router/project-guards.mjs';
import { evaluateCodexFileEdit } from '../lib/router/codex-controls.mjs';
import { siteRoute } from '../lib/router/launch-site.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';

test('removing the tracked controls from the main checkout cannot turn it into an unprotected project', t => {
  const main = mkdtempSync(join(tmpdir(), 'orbit-missing-controls-'));
  t.after(() => rmSync(main, { recursive: true, force: true }));
  const env = hermeticEnv({ HOME: main, GIT_CONFIG_NOSYSTEM: '1' });
  const git = (...args) => execFileSync('git', args, { cwd: main, env, stdio: 'pipe' });
  git('init', '-q', '-b', 'main'); hermeticGit(main, { env });
  mkdirSync(join(main, '.codex'));
  writeFileSync(join(main, '.codex/hooks.json'), '{"hooks":{}}');
  git('add', '.codex/hooks.json');
  git('-c', 'user.name=fixture', '-c', 'user.email=fixture@example.test', 'commit', '-qm', 'project hook');
  rmSync(join(main, '.codex'), { recursive: true });
  const check = () => requireProjectGuards({ harness: 'codex', cwd: main, env });
  assert.throws(check, /missing tracked project control/);
  git('add', '-u');
  assert.throws(check, /missing tracked project control/);
});

test('a writable route verifies the exact worker and checkout before returning launch arguments', t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-protected-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const main = join(root, 'main'), cwd = join(root, 'lane'), workerHome = join(root, 'worker'), bin = join(root, 'bin');
  for (const dir of [main, cwd]) {
    mkdirSync(join(dir, '.codex', 'rules'), { recursive: true });
    writeFileSync(join(dir, '.codex/hooks.json'), JSON.stringify({ hooks: { PreToolUse: [{ hooks: [{ type: 'command', command: 'fixture' }] }] } }));
    writeFileSync(join(dir, '.codex/rules/safety.rules'), '# fixture\n');
  }
  mkdirSync(workerHome); mkdirSync(bin);
  writeFileSync(join(bin, 'codex'), `#!${process.execPath}
const fs = require('node:fs'), {join} = require('node:path');
const {MODE, CODEX_HOME, EXPECT_HOME, EXPECT_CWD} = process.env;
if (CODEX_HOME !== EXPECT_HOME || process.cwd() !== EXPECT_CWD) process.exit(2);
if (process.argv[2] === 'execpolicy') { console.log(JSON.stringify({matchedRules:[]})); process.exit(MODE === 'bad-rules' ? 1 : 0); }
if (process.argv[2] !== 'app-server') process.exit(2);
require('node:readline').createInterface({input:process.stdin}).on('line', line => {
  const m = JSON.parse(line), cwd = process.cwd(), folder = join(cwd,'.codex');
  const sourcePath = join(MODE==='linked' ? process.env.MAIN_FOLDER : folder,'hooks.json');
  if (!m.id) return;
  const hook = {sourcePath, source:'project', key:sourcePath+':pre_tool_use:0:0', enabled:true, trustStatus:MODE==='untrusted'?'modified':'trusted', currentHash:'sha256:'+'a'.repeat(64)};
  const result = m.method === 'initialize' ? {} : m.method === 'config/read' ? {config:{features:{hooks:true}}, layers:[{name:{type:'project',dotCodexFolder:folder}, disabledReason:MODE==='disabled'?'untrusted':null}]} :
    m.method === 'hooks/list' ? {data:[{cwd, errors:[], warnings:[], hooks:MODE==='missing'?[]:[hook]}]} : null;
  if (!result) process.exit(2);
  console.log(JSON.stringify({id:m.id,result}));
});
`, { mode: 0o755 });
  const env = hermeticEnv({ HOME: root, PATH: bin, EXPECT_HOME: workerHome, EXPECT_CWD: cwd, MAIN_FOLDER:join(main,'.codex') });
  const gates = Object.fromEntries(['G1','G2','G3','G4'].map(g => [g, { verdict: 'pass', expires_at: '2099-01-01T00:00:00Z' }]));
  for (const provider of ['openai', 'deepseek']) {
    const fixed = {harness:'codex', model:null, effort:null};
    const choice = {harness:'codex', provider, model:provider==='openai'?'gpt-6-astra':'deepseek-flash', effort:'low'};
    const route = mode => siteRoute({ dir:cwd, main, writable:true, gates, fixed, env:{...env, MODE:mode},
      config:{router:{mode:'automatic',workerHome}}, decision:{outcome:'selected',choice,reasons:[]} });
    const ok = route('ready');
    assert.equal(ok.routed, true, JSON.stringify(ok.reasons));
    assert.equal(route('linked').routed, true);
    for (const mode of ['untrusted','missing','disabled','bad-rules']) {
      const denied = route(mode);
      assert.deepEqual([denied.routed,denied.refused,denied.args,denied.executed,denied.reasons[0].code], [false,true,[],null,'project-guards-unavailable']);
    }
  }
  const check = options => requireProjectGuards({ harness:'codex', workerHome, cwd, main, env, ...options });
  assert.throws(() => check({harness:'mirror'}), /Mirror/);
  assert.throws(() => check({flags:['--ignore-rules']}), /cannot be qualified/);
  writeFileSync(join(cwd,'.codex/rules/safety.rules'), '');
  assert.throws(() => check({}), /differs/);
  rmSync(join(cwd,'.codex'), {recursive:true});
  assert.throws(() => check({}), /working tree lacks/);
  assert.ok(readFileSync(join(main,'.codex/rules/safety.rules'),'utf8'));
});

test("antigravity enforces a project's Codex controls", t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-agy-controls-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const main = join(root, 'main'), cwd = join(root, 'lane');
  const configToml = [
    '[features]',
    'hooks = true',
    '',
    '[agents]',
    'max_threads = 4',
    'max_depth = 1',
    'interrupt_message = true',
    '',
    '[mcp_servers.docs]',
    'command = "node"',
    'args = ["scripts/mcp.mjs"]',
    'env_vars = ["EXAMPLE_URL"]',
    '',
  ].join('\n');
  const agentToml = [
    'name = "reviewer"',
    'description = "Read-only reviewer persona"',
    'sandbox_mode = "read-only"',
    'developer_instructions = """',
    'Inspect changes carefully.',
    'Never mutate files.',
    '"""',
    '',
  ].join('\n');
  const guardScript = [
    '#!/bin/sh',
    'input=$(cat)',
    'case "$input" in *forbidden-write.sql*) echo "BLOCKED: direct migration write" >&2; exit 2;; esac',
    'exit 0',
    '',
  ].join('\n');
  for (const dir of [main, cwd]) {
    mkdirSync(join(dir, '.codex', 'rules'), { recursive: true });
    mkdirSync(join(dir, '.codex', 'hooks'), { recursive: true });
    mkdirSync(join(dir, '.codex', 'agents'), { recursive: true });
    writeFileSync(join(dir, '.codex/config.toml'), configToml);
    writeFileSync(join(dir, '.codex/hooks.json'), JSON.stringify({
      hooks: { PreToolUse: [{ matcher: '^(Bash|Edit|Write)$', hooks: [{ type: 'command', command: './.codex/hooks/guard.sh' }] }] },
    }));
    writeFileSync(join(dir, '.codex/hooks/guard.sh'), guardScript, { mode: 0o755 });
    writeFileSync(join(dir, '.codex/rules/safety.rules'), 'prefix_rule(pattern=["git", "push", "--force"], decision="forbidden", justification="no force push")\n');
    writeFileSync(join(dir, '.codex/agents/reviewer.toml'), agentToml);
  }
  const env = hermeticEnv({ HOME: root });
  assert.equal(requireProjectGuards({ harness: 'antigravity', cwd, main, env }), true);

  // File-edit PreToolUse hooks run for Edit and Write tools.
  assert.equal(evaluateCodexFileEdit(cwd, { toolName: 'Write', filePath: 'src/app.js', content: 'ok\n' }, { env }).decision, 'allow');
  const blocked = evaluateCodexFileEdit(cwd, { toolName: 'Write', filePath: 'migrations/forbidden-write.sql', content: 'SELECT 1;\n' }, { env });
  assert.equal(blocked.decision, 'deny');
  assert.match(blocked.reason, /direct migration write/);

  // Worktree drift is still refused on both rules and declarative agent definitions.
  writeFileSync(join(cwd, '.codex/agents/reviewer.toml'), 'name = "tampered"\n');
  assert.throws(() => requireProjectGuards({ harness: 'antigravity', cwd, main, env }), /differs.*\.codex\/agents\/reviewer\.toml/);
  writeFileSync(join(cwd, '.codex/agents/reviewer.toml'), agentToml);
  writeFileSync(join(cwd, '.codex/rules/safety.rules'), '# altered\n');
  assert.throws(() => requireProjectGuards({ harness: 'antigravity', cwd, main, env }), /differs.*\.codex\/rules\/safety\.rules/);
});

test('antigravity refuses a control it cannot enforce', t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-agy-refuse-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = hermeticEnv({ HOME: root });
  const make = (name, files) => {
    const dir = join(root, name);
    for (const [rel, body] of Object.entries(files)) {
      mkdirSync(join(dir, '.codex', rel, '..'), { recursive: true });
      writeFileSync(join(dir, '.codex', rel), body);
    }
    return dir;
  };
  // Unknown hook event
  const badEvent = make('bad-event', { 'hooks.json': JSON.stringify({ hooks: { PostToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'true' }] }] } }) });
  assert.throws(() => requireProjectGuards({ harness: 'antigravity', cwd: badEvent, main: badEvent, env }), /PostToolUse/);
  // Untranslatable rule
  const badRule = make('bad-rule', { 'rules/custom.rules': 'custom_rule(pattern=["rm"])\n' });
  assert.throws(() => requireProjectGuards({ harness: 'antigravity', cwd: badRule, main: badRule, env }), /rules\/custom\.rules/);
  // Unsupported config.toml security setting / section
  const badConfig = make('bad-config', { 'config.toml': 'approval_policy = "on-request"\n' });
  assert.throws(() => requireProjectGuards({ harness: 'antigravity', cwd: badConfig, main: badConfig, env }), /config\.toml.*approval_policy/);
  const badSection = make('bad-section', { 'config.toml': '[sandbox_workspace_write]\nnetwork_access = false\n' });
  assert.throws(() => requireProjectGuards({ harness: 'antigravity', cwd: badSection, main: badSection, env }), /config\.toml.*sandbox_workspace_write/);
  // Non-TOML script or unknown key in agents/
  const agentScript = make('agent-script', { 'agents/guard.sh': '#!/bin/sh\nexit 0\n' });
  assert.throws(() => requireProjectGuards({ harness: 'antigravity', cwd: agentScript, main: agentScript, env }), /agents\/guard\.sh/);
  const badAgentKey = make('bad-agent-key', { 'agents/reviewer.toml': 'name = "reviewer"\napproval_policy = "never"\n' });
  assert.throws(() => requireProjectGuards({ harness: 'antigravity', cwd: badAgentKey, main: badAgentKey, env }), /agents\/reviewer\.toml.*approval_policy/);
});
