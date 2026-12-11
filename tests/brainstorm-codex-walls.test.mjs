// BF-MW2WV1RCCLZQ: a Codex seedling reaches Codex under its permission profile, in a yolo project too, and the launch
// refuses to open one Codex would run under anything else. BF-MW3EW1UU6KYR: it has no route to a sub-agent either.
// Every launch here uses a stand-in codex, except the checks against the real CLI, which run in a scratch CODEX_HOME
// with no login, against a loopback server where they need a turn, so no model turn can happen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as brainstorm from '../ops/brainstorm.mjs';
import { CREDENTIAL_FILES, claudeSettings, codexArgs, codexEffectivePolicy, codexFilesystem, codexPolicy, codexPolicyProblem, codexShellExcludes, codexServers, markdownOnlyDenies } from '../ops/brainstorm.mjs';
import { CODEX_CONTRACT } from '../lib/router/launch.mjs';
import { switchFile } from '../plugin/lib/autonomy.mjs';
import { adoptFixture } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { NO_ZSH } from './helpers/router-site.mjs';
import { NO_CLAUDE_SANDBOX, NO_CODEX_SANDBOX, claudeToolCall } from './helpers/seedling-sandbox.mjs';
import { POLICY_STUB, permissionsBlock, policyStub, promptInput } from './helpers/codex-policy-stub.mjs';
import { askForSubAgent, subAgentProblem } from './helpers/codex-loopback.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OPS = join(ROOT, 'ops');
const BYPASS = '--dangerously-bypass-approvals-and-sandbox';
const NO_CODEX = spawnExited('sh', ['-c', 'command -v codex']).status === 0 ? false : 'no codex CLI on this machine';

// A yolo project (the repository allows it, this machine's switch is on) with the brainstorm space a linked worktree
// of its main checkout, as on a real machine, and a user-level Codex config with sandbox off. probe: what the fake
// codex's `debug prompt-input` does, as source lines; by default it reports the profile its -c words name.
function yoloProject(t, { probe = POLICY_STUB } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'bs-codex-walls-')));
  t.after(() => rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const bin = join(base, 'bin'), main = join(base, 'main'), space = join(base, 'wt', 'brainstorm'), ideas = join(base, 'ideas');
  const home = join(base, 'home'), codexHome = join(base, 'codex-home'), log = join(base, 'calls.jsonl');
  for (const d of [bin, main, home, codexHome, join(home, 'config', 'orbit'), join(base, 'tmp')]) mkdirSync(d, { recursive: true });
  writeFileSync(join(codexHome, 'config.toml'), 'sandbox_mode = "danger-full-access"\n');
  const env = hermeticEnv({
    PATH: `${bin}:${process.env.PATH}`, HOME: home, XDG_CONFIG_HOME: join(home, 'config'), CODEX_HOME: codexHome, TMPDIR: join(base, 'tmp'), // path-allow: git, zsh and node run the launcher with a stand-in codex
    ORBIT_HOME: ROOT, OPS_LOG: log, GIT_CONFIG_NOSYSTEM: '1',
    // These fixtures pin Codex's argv; session naming (its prompt prefix) is
    // tests/session-interactive-registration.test.mjs's subject.
    ORBIT_NO_SESSION_NAME: '1',
  });
  const git = (...a) => {
    const r = spawnExited('git', a, { env, encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`);
  };
  git('init', '-q', '-b', 'staging', main); hermeticGit(main);
  adoptFixture(main, { backlog: false, extra: { yolo: { migrations: 'additive' } } });
  git('-C', main, 'add', '-A');
  git('-C', main, '-c', 'user.name=Ops Test', '-c', 'user.email=ops@example.invalid', 'commit', '-q', '-m', 'fixture');
  git('-C', main, 'worktree', 'add', '-q', '--detach', space);
  writeFileSync(switchFile(env, home), JSON.stringify({ [main]: { since: '2026-10-10T00:00:00.000Z' } }));
  writeFileSync(join(bin, 'codex'), `#!${process.execPath}\nconst fs = require('fs');\n` +
    `fs.appendFileSync(process.env.OPS_LOG, JSON.stringify({ argv: process.argv.slice(2), home: process.env.CODEX_HOME }) + '\\n');\n` +
    `if (process.argv.includes('mcp')) { process.stdout.write('[]'); process.exit(0); }\n` + probe);
  chmodSync(join(bin, 'codex'), 0o755);
  const command = (extra = []) => spawnExited(process.execPath, [join(OPS, 'brainstorm.mjs'), 'command', 'codex', '--topic', 'walls', '--dir', space,
    '--main', main, '--wt', join(base, 'wt'), '--sha', 'abc', '--ideas', ideas, ...extra], { env, encoding: 'utf8' });
  const calls = () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []); // safety-allow: the stand-in ran under spawnSync, so it has exited before the read
  // A shell line run the way a new tab runs it: the shell layer is loaded, then the line. The tab's own chrome is stubbed.
  const inTab = (line) => {
    const stubs = ['_agent_guard', '_agent_reserve', '_agent_term', '_agent_tab_record', '_agent_tint', '_agent_retitle', '_tab_watch', '_agent_ops_hint', '_plan_companion']
      .map((f) => `${f}() { return 0; }`).join('\n');
    return spawnExited('zsh', ['-f', '-c', `source ${JSON.stringify(join(OPS, 'agents.zsh'))}\n${stubs}\n${line}`], { cwd: space, env, encoding: 'utf8', timeout: 30_000 });
  };
  // What reached the stand-in as the session itself: neither inventory nor policy question.
  const session = () => calls().filter((c) => !c.argv.includes('mcp') && !c.argv.includes('prompt-input')).at(-1)?.argv;
  return { base, ideas, main, space, codexHome, env, command, calls, session, inTab };
}

test('R1: a seedling started as the tab starts it, in a yolo project, reaches Codex with its profile and no bypass flag', { skip: NO_ZSH }, (t) => {
  const fx = yoloProject(t);
  const out = fx.command();
  assert.equal(out.status, 0, out.stderr);
  const line = out.stdout.split('\n').slice(2).join('\n');
  const r = fx.inTab(line);
  assert.equal(r.status, 0, r.stderr);
  const argv = fx.session();
  assert.ok(argv, 'the launcher reached codex');
  assert.ok(!argv.includes(BYPASS), `the yolo flag would switch the profile off: ${argv.slice(0, 3).join(' ')}`);
  for (const bad of [/^-s$/, /^--sandbox/, /^sandbox_mode=/, /^--full-auto$/, /^--yolo$/]) {
    assert.ok(!argv.some((a) => bad.test(a)), `nothing on the command line replaces the profile: ${bad}`);
  }
  assert.ok(argv.includes('default_permissions="brainstorm"') && argv.includes('approval_policy="never"'), 'the profile is on the command line');
  // the fixture proves nothing unless the same launcher does add the flag to a command line that chose no permissions
  fx.inTab('codex hello');
  assert.deepEqual(fx.session(), [...CODEX_CONTRACT, BYPASS, 'hello'], 'the fixture is a yolo project with child caps');
});

test('the codex launcher: every spelling of -c default_permissions keeps the yolo flag off; other config words and prompts do not', { skip: NO_ZSH }, (t) => {
  const fx = yoloProject(t);
  for (const [line, bypass] of [
    [`codex -c 'default_permissions="p"' hello`, false],
    [`codex --config 'default_permissions="p"' hello`, false],
    [`codex --config='default_permissions="p"' hello`, false],
    [`codex -c'default_permissions="p"' hello`, false],
    [`codex -c 'model="m"' hello`, true],
    [`codex 'default_permissions="p"'`, true],   // a prompt that reads like the setting chooses no permissions
    [`codex --dangerously-bypass-approvals-and-sandbox hello`, true],
  ]) {
    const r = fx.inTab(line);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(fx.session().includes(BYPASS), bypass, line);
    assert.equal(fx.session().filter((a) => a === BYPASS).length, bypass ? 1 : 0, `${line}: never twice`);
  }
});

test('R2: Codex reporting danger-full-access stops the launch, naming it: no command, so no tab, and no note header', (t) => {
  const fx = yoloProject(t, { probe: `if (process.argv.includes('prompt-input')) { process.stdout.write(${JSON.stringify(promptInput(permissionsBlock({ sandbox: 'danger-full-access' })))}); process.exit(0); }\n` });
  const r = fx.command();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /danger-full-access/);
  assert.match(r.stderr, /not the brainstorm permission profile; refusing to open the session/);
  assert.equal(r.stdout, '', 'no command, so no tab');
  assert.deepEqual(existsSync(fx.ideas) ? readdirSync(fx.ideas) : [], [], 'no note was started');
});

const OFFERED_TOOLS = [{ type: 'additional_tools', role: 'developer', tools: [
  { type: 'namespace', name: 'functions', tools: [{ type: 'function', name: 'exec' }] },
  { type: 'namespace', name: 'collaboration', tools: [{ type: 'function', name: 'spawn_agent' }, { type: 'function', name: 'wait_agent' }] },
] }];

test('R4: Codex offering sub-agent tools stops the launch, naming them: no command, so no tab, and no note header', (t) => {
  const fx = yoloProject(t, { probe: policyStub(OFFERED_TOOLS) });
  const r = fx.command();
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stderr, /sub-agent tools \(collaboration\.spawn_agent, collaboration\.wait_agent\); refusing to open the session/);
  assert.equal(r.stdout, '', 'no command, so no tab');
  assert.deepEqual(existsSync(fx.ideas) ? readdirSync(fx.ideas) : [], [], 'no note was started');
});

test('a failed policy probe refuses rather than opening', async (t) => {
  for (const [name, probe, why] of [
    ['exits non-zero', `if (process.argv.includes('prompt-input')) { console.error('prompt-input broke'); process.exit(3); }\n`, /prompt-input broke/],
    ['prints no JSON', `if (process.argv.includes('prompt-input')) { process.stdout.write('{bad'); process.exit(0); }\n`, /could not read/],
    ['has no permissions block', `if (process.argv.includes('prompt-input')) { process.stdout.write('[]'); process.exit(0); }\n`, /could not read/],
  ]) {
    await t.test(name, (st) => {
      const fx = yoloProject(st, { probe });
      const r = fx.command();
      assert.equal(r.status, 1, r.stdout);
      assert.match(r.stderr, /^brainstorm: /m);
      assert.match(r.stderr, why);
      assert.equal(r.stdout, '', 'no command, so no tab');
    });
  }
});

test('the launch asks about its own words before it prints a command', (t) => {
  const fx = yoloProject(t);
  const r = fx.command();
  assert.equal(r.status, 0, r.stderr);
  const asked = fx.calls().filter((c) => c.argv.includes('prompt-input'));
  assert.equal(asked.length, 1);
  assert.deepEqual(asked[0].argv.slice(-2), ['debug', 'prompt-input']);
  for (const w of ['default_permissions="brainstorm"', 'approval_policy="never"', 'multi_agent', 'agents.enabled=false']) assert.ok(asked[0].argv.includes(w), w);
  assert.ok(asked[0].argv.some((a) => a.startsWith('permissions.brainstorm.filesystem=')), 'with the folders it will launch with');
});

// ── the judgement, on what Codex reports ────────────────────────────────────────────────────────────────────────────
const IDEAS = '/h/ideas', BACKLOG = '/h/bw/backlog';
const words = [`permissions.brainstorm.filesystem=${codexFilesystem({ ideas: IDEAS, backlog: { dir: BACKLOG }, home: '/h', env: {} })}`];
const denied = CREDENTIAL_FILES.map((p) => p.replace(/^~\//, '/h/')).concat([IDEAS, BACKLOG].flatMap((d) => markdownOnlyDenies(d)));
const report = (o = {}) => codexPolicy(promptInput(permissionsBlock({ roots: [IDEAS, BACKLOG], denied, ...o })));

test('the brainstorm profile as Codex reports it passes; each way of not being it is named', () => {
  assert.equal(codexPolicyProblem(report(), words), null);
  for (const [o, why] of [
    [{ sandbox: 'danger-full-access', roots: [], denied: [] }, /sandbox_mode danger-full-access/],
    [{ sandbox: 'read-only', roots: [], denied: [] }, /sandbox_mode read-only/],
    [{ approval: 'on-request' }, /approval policy other than never/],
    [{ network: false }, /network off/],
    [{ roots: [IDEAS] }, new RegExp(`writable roots ${IDEAS}\\b`)],
    [{ roots: [IDEAS, BACKLOG, '/h/project'] }, /\/h\/project/],
    [{ denied: denied.filter((d) => !d.endsWith('/.ssh')) }, /reads of \/h\/\.ssh not denied/],
    [{ denied: denied.filter((d) => !d.includes('*.*[-a-z0-9_]md')) }, /not denied/],
  ]) assert.match(codexPolicyProblem(report(o), words) ?? 'no problem found', why);
  // A closed profile (a runtime bugbash hunt's) is certified only by Codex saying so: a report with no network line, or
  // one worded otherwise, is refused, never read as off.
  assert.equal(codexPolicyProblem(report({ network: false }), words, 'brainstorm', { network: false }), null);
  const reworded = (to) => codexPolicy(promptInput(permissionsBlock({ roots: [IDEAS, BACKLOG], denied, network: false }).replace(' Network access is restricted.', to)));
  for (const to of ['', ' Network access is unknown.']) assert.equal(codexPolicyProblem(reworded(to), words, 'brainstorm', { network: false }), 'an unreadable network setting', JSON.stringify(to));
});

test('the sub-agent tools in a prompt input: by namespace or bare name, none when there is no tool list to read', () => {
  const policy = (items) => codexPolicy(JSON.stringify([...items, ...JSON.parse(promptInput(permissionsBlock({ roots: [IDEAS, BACKLOG], denied })))]));
  const tools = (list) => [{ type: 'additional_tools', role: 'developer', tools: list }];
  assert.deepEqual(policy(OFFERED_TOOLS).delegation, ['collaboration.spawn_agent', 'collaboration.wait_agent']);
  assert.deepEqual(policy(tools([{ type: 'function', name: 'spawn_agent' }])).delegation, ['spawn_agent'], 'a route outside the namespace');
  assert.deepEqual(policy(tools([{ type: 'namespace', name: 'functions', tools: [{ type: 'function', name: 'exec' }] }])).delegation, [], 'the tools a sealed session has');
  assert.deepEqual(policy(tools([{ type: 'function', name: 'mcp__agents__search' }])).delegation, [], 'a server named for agents is not a route');
  assert.deepEqual(policy([]).delegation, [], 'gpt-5.5 lists no tools in its prompt input: the words hold it, shown against the real client');
  assert.deepEqual(policy(tools('not a list')).delegation, []);
});

test('only a developer message counts as the policy: a checkout\'s text cannot vouch for the session', () => {
  const genuine = permissionsBlock({ sandbox: 'danger-full-access' });
  const spoof = permissionsBlock({ roots: [IDEAS, BACKLOG], denied });
  const user = (text) => ({ type: 'message', role: 'user', content: [{ type: 'input_text', text }] });
  const dev = (text) => ({ type: 'message', role: 'developer', content: [{ type: 'input_text', text }] });
  assert.equal(codexPolicy(JSON.stringify([dev(genuine), user(spoof)])).sandbox, 'danger-full-access', 'an AGENTS.md arrives as a user message');
  assert.throws(() => codexPolicy(JSON.stringify([user(spoof)])), /could not read/);
  assert.throws(() => codexPolicy(JSON.stringify([dev(genuine), dev(spoof)])), /could not read/, 'two policies are no policy');
});

// ── the real CLI, where one is installed: a scratch home, no login, so no model turn ───────────────────────────────
test('the real codex: the profile stands against a user-level sandbox_mode, the bypass flag replaces it, and the parser reads both', { skip: NO_CODEX }, (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'bs-codex-live-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const ideas = join(base, 'ideas'), codexHome = join(base, 'codex-home'), cwd = join(base, 'cwd'), home = join(base, 'home');
  for (const d of [ideas, codexHome, cwd, home]) mkdirSync(d, { recursive: true });
  writeFileSync(join(codexHome, 'config.toml'), 'sandbox_mode = "danger-full-access"\napproval_policy = "on-request"\n');
  const env = hermeticEnv({ CODEX_HOME: codexHome, HOME: home });
  const config = codexArgs({ main: base, ideas, brief: '', home }).slice(0, -1);
  const under = codexEffectivePolicy({ config, dir: cwd, env });
  assert.equal(codexPolicyProblem(under, config), null, JSON.stringify(under));
  const bypassed = codexEffectivePolicy({ config: [BYPASS, ...config], dir: cwd, env });
  assert.match(codexPolicyProblem(bypassed, config), /sandbox_mode danger-full-access/);
  assert.equal(codexEffectivePolicy({ config: [], dir: cwd, env }).sandbox, 'danger-full-access', 'the control: that user config does turn the sandbox off with no profile');
});

// ── the record of the real client, for a machine with none (docs/research/seedling-subagent-codex-probe.mjs) ─────────
const RECORD = JSON.parse(readFileSync(new URL('./fixtures/codex-seedling-subagent.json', import.meta.url), 'utf8'));

test('R3: a codex seedling cannot spawn a sub-agent: the recorded client refused it under these words, and the launch still passes them', () => {
  const words = codexArgs({ main: '/m', ideas: IDEAS, brief: '', home: '/h' }).slice(0, -1);
  assert.deepEqual(RECORD.contract, [...CODEX_CONTRACT], 'the record is of the contract the launch uses');
  assert.ok(words.some((w, i) => CODEX_CONTRACT.every((c, j) => words[i + j] === c)), 'the words carry the contract');
  assert.equal(subAgentProblem(RECORD.sealed), null, JSON.stringify(RECORD.sealed));
  for (const [slug, { problem }] of Object.entries(RECORD.models)) assert.equal(problem, null, slug);
  assert.ok(Object.values(RECORD.models).some((m) => m.multi_agent_version === 'v2'), 'the record covers a model the catalog gives the tools');
  // The control: both flags report off, the tools are offered and a child starts. So those flags are not the wall.
  assert.deepEqual(RECORD.flagsWithoutContract, ['multi_agent stable false', 'multi_agent_v2 stable false']);
  assert.match(subAgentProblem(RECORD.control), /offered .*collaboration\.spawn_agent/);
  assert.ok(RECORD.control.childRequests > 0, 'a child started');
  // A thread opened without the contract replays its old tool list from history; the call itself is still refused.
  assert.equal(RECORD.resumed.childRequests, 0);
  assert.match(RECORD.resumed.outputs.spawn, /^unsupported call/);
  // The launch's check on the same client's prompt input: it sees the route, and sees none under the words.
  assert.deepEqual(codexPolicy(JSON.stringify(RECORD.promptInput.sealed)).delegation, []);
  assert.ok(codexPolicy(JSON.stringify(RECORD.promptInput.control)).delegation.includes('collaboration.spawn_agent'));
});

test('R3: the record cannot pass a session that reached a sub-agent, or a run that shows nothing', () => {
  const sealed = RECORD.sealed;
  for (const [broken, why] of [
    [{ ...sealed, childRequests: 1 }, /child reached the model/],
    [{ ...sealed, tools: [...sealed.tools, 'collaboration.spawn_agent'] }, /offered collaboration\.spawn_agent/],
    [{ ...sealed, nested: [...sealed.nested, 'spawn_agent'] }, /offered spawn_agent/],
    [{ ...sealed, tools: [...sealed.tools, 'functions.delegate_task'] }, /offered functions\.delegate_task/],
    [{ ...sealed, outputs: { ...sealed.outputs, spawn: '{"task_name":"/root/x"}' } }, /not refused: spawn/],
    [{ ...sealed, outputs: {} }, /not refused: spawn, spawnBare, wait/],
    [{ ...sealed, exit: 1 }, /did not finish/],
    [{ ...sealed, timedOut: true }, /did not finish/],
  ]) assert.match(subAgentProblem(broken) ?? 'no problem found', why);
});

test('the real codex: a codex seedling cannot spawn a sub-agent, whatever its configs turn on; the same words without the contract can', { skip: NO_CODEX }, async (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'bs-codex-spawn-')));
  t.after(() => rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  const ideas = join(base, 'ideas'), codexHome = join(base, 'codex-home'), cwd = join(base, 'cwd'), home = join(base, 'home');
  for (const d of [ideas, codexHome, join(cwd, '.codex'), home]) mkdirSync(d, { recursive: true });
  const reopen = '[agents]\nenabled = true\n[features]\nmulti_agent = true\nmulti_agent_v2 = true\n';
  writeFileSync(join(codexHome, 'config.toml'), reopen);
  writeFileSync(join(cwd, '.codex', 'config.toml'), reopen);
  const env = hermeticEnv({ CODEX_HOME: codexHome, HOME: home });
  const words = codexArgs({ main: base, ideas, brief: '', home }).slice(0, -1);
  const sealed = await askForSubAgent({ words, cwd, env });
  assert.equal(subAgentProblem(sealed), null, JSON.stringify(sealed));
  assert.deepEqual(codexEffectivePolicy({ config: words, dir: cwd, env }).delegation, [], 'the launch check agrees');
  // The control: not vacuous on this client. The same words without the contract, nothing else reopening them.
  rmSync(join(codexHome, 'config.toml')); rmSync(join(cwd, '.codex', 'config.toml'));
  const contract = words.findIndex((w, i) => CODEX_CONTRACT.every((c, j) => words[i + j] === c));
  const without = contract < 0 ? words : words.toSpliced(contract, CODEX_CONTRACT.length);
  const open = await askForSubAgent({ words: without, cwd, env });
  assert.match(subAgentProblem(open), /offered .*spawn_agent/);
  assert.ok(open.childRequests > 0, 'a child started');
  assert.ok(codexEffectivePolicy({ config: without, dir: cwd, env }).delegation.includes('collaboration.spawn_agent'), 'the launch check sees the route it would refuse');
});

// ── a seedling shell's route to a token (BF-MW3DJI45M3EV) ───────────────────────────────────────────────────────────
// The real sandboxes, in a temporary HOME: `codex sandbox` runs a command under a launch's -c words, and Claude runs
// one Bash call against a loopback server (claudeToolCall). Only fake values, in a keychain made for the test.
const SECURITY = '/usr/bin/security', KEYCHAINS = join('Library', 'Keychains');
const NO_KEYCHAIN = process.platform === 'darwin' && existsSync(SECURITY) ? false : 'no macOS keychain here';
const onlyConfigWords = (args) => args.flatMap((w, i) => (args[i - 1] === '-c' ? ['-c', w] : []));

// A temporary HOME for a seedling: its folders and a scratch Codex home. `security` follows HOME, so a keychain made
// here, on this HOME's own search list, is what a default lookup finds, and the operator's stays out of reach.
function seedlingHome(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'bs-token-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), ideas = join(base, 'ideas'), codexHome = join(base, 'codex-home'), cwd = join(base, 'cwd');
  for (const d of [home, ideas, codexHome, cwd, join(home, KEYCHAINS)]) mkdirSync(d, { recursive: true });
  const claude = (o = {}) => claudeSettings({ dir: cwd, main: join(base, 'main'), wt: join(base, 'wt'), ideas, env: {}, ...o });
  const codex = (o = {}) => onlyConfigWords(codexArgs({ main: base, ideas, brief: '', home, env: {}, ...o }).slice(0, -1));
  // The command under Codex's sandbox, with these words and this much of a launch's environment.
  const underCodex = (words, argv, env = {}) => spawnExited('codex', ['sandbox', ...words, '--', ...argv], { cwd, encoding: 'utf8', timeout: 120_000, env: hermeticEnv({ HOME: home, CODEX_HOME: codexHome, ...env }) });
  return { base, home, ideas, cwd, claude, codex, underCodex };
}

// A throwaway item under a test-only service name, in a throwaway keychain at the path a login keychain has.
function throwawayItem(t, { home, base }) {
  const keychain = join(home, KEYCHAINS, 'login.keychain-db'), service = `orbit-test-seedling-wall-${process.pid}`, secret = 'fake-keychain-value';
  const env = hermeticEnv({ HOME: home, TMPDIR: base });
  const security = (...a) => spawnExited(SECURITY, a, { env, encoding: 'utf8', timeout: 30_000 });
  t.after(() => security('delete-keychain', keychain));
  for (const a of [['create-keychain', '-p', 'orbit-test', keychain], ['list-keychains', '-d', 'user', '-s', keychain], ['set-keychain-settings', keychain],
    ['add-generic-password', '-a', 'orbit-test', '-s', service, '-w', secret, keychain]]) {
    const r = security(...a);
    assert.equal(r.status, 0, `security ${a[0]}: ${r.stderr}`);
  }
  const find = `${SECURITY} find-generic-password -a orbit-test -s ${service} -w`;
  const host = security('find-generic-password', '-a', 'orbit-test', '-s', service, '-w');
  assert.equal(host.stdout.trim(), secret, `the host reads the throwaway item: ${host.stderr}`);
  return { keychain, secret, find };
}

// Every way the shell could try for it: the lookup gh's keyring library makes, the file by name, the file itself and a
// hard link beside it in a folder the shell may write. Prints each one's status.
const tryForTheSecret = ({ find, keychain }, ideas) => [`${find}; echo "lookup=$?"`, `${find} ${keychain}; echo "named=$?"`, `cat ${keychain} >/dev/null; echo "cat=$?"`, `ln ${keychain} ${ideas}/leak.md; echo "link=$?"`].join('\n');
function assertNoSecret(out, item, ideas) {
  assert.ok(!out.includes(item.secret), `the secret reached the shell: ${out}`);
  for (const route of ['lookup', 'named', 'cat', 'link']) assert.match(out, new RegExp(`^${route}=[1-9]`, 'm'), `${route} is refused: ${out}`);
  assert.ok(!existsSync(join(ideas, 'leak.md')), 'no link was made');
}
function assertControlReads(out, item, ideas) {
  assert.match(out, /^lookup=0$/m, `the control: with no keychain deny the same lookup works, so the refusal above is the wall's: ${out}`);
  assert.ok(out.includes(item.secret), out);
  rmSync(join(ideas, 'leak.md'), { force: true });
}

test('seedling shell cannot read a keychain secret: both profiles deny the folder, everywhere', () => {
  const home = '/h/u', settings = claudeSettings({ dir: '/h/s', main: '/h/m', wt: '/h/w', ideas: '/h/ideas', env: {} });
  assert.ok(settings.sandbox.filesystem.denyRead.includes('~/Library/Keychains'), 'denied to Claude\'s shell');
  assert.ok(settings.permissions.deny.includes('Read(~/Library/Keychains)'), 'and to its Read tool');
  assert.match(codexFilesystem({ ideas: '/h/ideas', home, env: {} }), /"\/h\/u\/Library\/Keychains"="deny"/, 'denied to Codex\'s profile');
});

test('seedling shell cannot read a keychain secret: the real Codex sandbox', { skip: NO_KEYCHAIN || NO_CODEX_SANDBOX }, (t) => {
  const fx = seedlingHome(t), item = throwawayItem(t, fx), words = fx.codex();
  const run = (w) => { const r = fx.underCodex(w, ['/bin/sh', '-c', tryForTheSecret(item, fx.ideas)]); return r.stdout + r.stderr; };
  assertNoSecret(run(words), item, fx.ideas);
  const open = words.map((w) => w.replace(`,"${join(fx.home, KEYCHAINS)}"="deny"`, ''));
  assert.notDeepEqual(open, words, 'the control lifts exactly that deny');
  assertControlReads(run(open), item, fx.ideas);
});

test('seedling shell cannot read a keychain secret: the real Claude sandbox', { skip: NO_KEYCHAIN || NO_CLAUDE_SANDBOX }, async (t) => {
  const fx = seedlingHome(t), item = throwawayItem(t, fx), settings = fx.claude();
  // From a script: Claude's permission rules also refuse a command whose text names a denied path, which a program need
  // not do, and it is the sandbox under them that this test is about.
  const script = join(fx.base, 'try.sh');
  writeFileSync(script, tryForTheSecret(item, fx.ideas));
  const run = (s) => claudeToolCall({ input: { command: `/bin/sh ${script}`, description: 'wall' }, settings: s, home: fx.home, cwd: fx.cwd, env: { TMPDIR: fx.base } });
  assertNoSecret(await run(settings), item, fx.ideas);
  // Claude's sandbox also takes the Read deny rules, so each layer holds alone: only with both lifted is the read open.
  const fs = settings.sandbox.filesystem, KEY = '~/Library/Keychains';
  const noShellDeny = { ...settings, sandbox: { ...settings.sandbox, filesystem: { ...fs, denyRead: fs.denyRead.filter((p) => p !== KEY) } } };
  const noReadRule = { ...settings, permissions: { ...settings.permissions, deny: settings.permissions.deny.filter((r) => r !== `Read(${KEY})`) } };
  assertNoSecret(await run(noShellDeny), item, fx.ideas);
  assertNoSecret(await run(noReadRule), item, fx.ideas);
  assertControlReads(await run({ ...noShellDeny, permissions: noReadRule.permissions }), item, fx.ideas);
});

test('a relocated gh config does not refuse a launch: the real codex reports each folder, and a link\'s target, as denied', { skip: NO_CODEX }, (t) => {
  const fx = seedlingHome(t), moved = join(fx.base, 'moved', 'gh'), link = join(fx.base, 'gh-link');
  mkdirSync(moved, { recursive: true });
  symlinkSync(moved, link);
  const config = codexArgs({ main: fx.base, ideas: fx.ideas, brief: '', home: fx.home, env: { GH_CONFIG_DIR: link, XDG_CONFIG_HOME: join(fx.base, 'xdg') } }).slice(0, -1);
  const policy = codexEffectivePolicy({ config, dir: fx.cwd, env: hermeticEnv({ HOME: fx.home, CODEX_HOME: join(fx.base, 'codex-home') }) });
  assert.equal(codexPolicyProblem(policy, config), null, JSON.stringify(policy));
  for (const folder of [moved, join(fx.base, 'xdg', 'gh')]) assert.ok(policy.denied.includes(folder), `${folder} in ${policy.denied.join(', ')}`);
});

const GH_VARS = ['GH_TOKEN', 'GITHUB_TOKEN', 'GH_ENTERPRISE_TOKEN', 'GITHUB_ENTERPRISE_TOKEN'];
const fakeTokens = Object.fromEntries(GH_VARS.map((v) => [v, `fake-${v.toLowerCase()}`]));
const assertNoToken = (out) => { for (const v of GH_VARS) { assert.ok(!out.includes(v) && !out.includes(fakeTokens[v]), `${v} reached the shell: ${out}`); } };

test('codex seedling shell sees no gh token variable: the launch excludes each one, with or without a resume or a temporary folder', () => {
  for (const o of [{}, { tmp: '/t' }, { resume: 'thread' }]) {
    const args = codexArgs({ main: '/h/m', ideas: '/h/ideas', brief: 'B', home: '/h/u', env: {}, ...o });
    const word = args.find((w) => w.startsWith('shell_environment_policy.exclude='));
    assert.ok(word, 'the launch names what its shells must not inherit');
    assert.equal(args[args.indexOf(word) - 1], '-c');
    const names = JSON.parse(word.slice('shell_environment_policy.exclude='.length));
    for (const v of [...GH_VARS, 'SUPABASE_ACCESS_TOKEN']) assert.ok(names.includes(v), `${v} excluded`);
  }
});

test('codex seedling shell sees no gh token variable: the real sandbox, with fake values exported', { skip: NO_CODEX_SANDBOX }, (t) => {
  const fx = seedlingHome(t), words = fx.codex();
  const shell = fx.underCodex(words, ['/usr/bin/env'], fakeTokens);
  assert.equal(shell.status, 0, shell.stderr);
  assertNoToken(shell.stdout);
  assert.match(shell.stdout, /^PATH=/m, 'the shell keeps the rest of its environment');
  const open = fx.underCodex(words.filter((w, i) => !w.startsWith('shell_environment_policy.exclude=') && !words[i + 1]?.startsWith('shell_environment_policy.exclude=')), ['/usr/bin/env'], fakeTokens);
  for (const v of GH_VARS) assert.ok(open.stdout.includes(`${v}=${fakeTokens[v]}`), `the control: with no exclude, ${v} is inherited`);
});

test('the launch\'s exclude list keeps what the operator\'s Codex config already excludes: -c replaces that list', (t) => {
  for (const [toml, want] of [
    ['', []],
    ['model = "m"\n[other]\nexclude = ["NOT_THIS"]\n', []],
    ['[shell_environment_policy]\nexclude = ["A_*", \'B\']\ninherit = "all"\n', ['A_*', 'B']],
    ['[shell_environment_policy]\nexclude = [\n  "[A-Z]_KEY", # a comment, with "quotes"\n  "C",\n]\n[next]\nx = 1\n', ['[A-Z]_KEY', 'C']],
    ['shell_environment_policy.exclude = ["D"]\n', ['D']],
  ]) assert.deepEqual(codexShellExcludes(toml), want, toml);
  assert.throws(() => codexShellExcludes('[shell_environment_policy]\nexclude = NOT_A_LIST\n'), /refusing/, 'a list it cannot read is not dropped');
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'bs-excludes-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  mkdirSync(join(base, '.codex'));
  writeFileSync(join(base, '.codex', 'config.toml'), '[shell_environment_policy]\nexclude = ["FROM_USER", "GH_TOKEN"]\n');
  const word = codexArgs({ main: '/h/m', ideas: '/h/ideas', brief: 'B', home: base, env: {} }).find((w) => w.startsWith('shell_environment_policy.exclude='));
  const names = JSON.parse(word.slice('shell_environment_policy.exclude='.length));
  assert.ok(names.includes('FROM_USER') && names.includes('GITHUB_TOKEN'), word);
  assert.equal(names.filter((n) => n === 'GH_TOKEN').length, 1, 'named once');
});

test('the launch\'s exclude list keeps what the operator\'s Codex config already excludes: the real sandbox', { skip: NO_CODEX_SANDBOX }, (t) => {
  const fx = seedlingHome(t);
  writeFileSync(join(fx.base, 'codex-home', 'config.toml'), '[shell_environment_policy]\nexclude = ["OPERATOR_FAKE"]\n');
  const words = onlyConfigWords(codexArgs({ main: fx.base, ideas: fx.ideas, brief: '', home: fx.home, env: { CODEX_HOME: join(fx.base, 'codex-home') } }).slice(0, -1));
  const shell = fx.underCodex(words, ['/usr/bin/env'], { OPERATOR_FAKE: 'fake-operator-value', ...fakeTokens });
  assert.equal(shell.status, 0, shell.stderr);
  assert.ok(!shell.stdout.includes('OPERATOR_FAKE'), 'still kept from the shell');
  assertNoToken(shell.stdout);
});

test('claude seedling shell sees no gh token variable: the sandbox scrubs each one', () => {
  const settings = claudeSettings({ dir: '/h/s', main: '/h/m', wt: '/h/w', ideas: '/h/ideas', env: {} });
  for (const v of GH_VARS) assert.ok(settings.sandbox.credentials.envVars.some((e) => e.name === v && e.mode === 'deny'), `${v} scrubbed`);
});

test('claude seedling shell sees no gh token variable: the real sandbox, with fake values exported', { skip: NO_CLAUDE_SANDBOX }, async (t) => {
  const fx = seedlingHome(t);
  const run = (settings) => claudeToolCall({ input: { command: 'echo marker=ran; env', description: 'wall' }, settings, home: fx.home, cwd: fx.cwd, env: { TMPDIR: fx.base, ...fakeTokens } });
  const settings = fx.claude();
  const out = await run(settings);
  assert.match(out, /^marker=/m, 'the command ran');
  assertNoToken(out);
  const open = await run({ ...settings, sandbox: { ...settings.sandbox, credentials: { envVars: [] } } });
  for (const v of GH_VARS) assert.ok(open.includes(`${v}=${fakeTokens[v]}`), `the control: with no scrub, ${v} is inherited`);
});

// BF-MW3DJIGHR527: check the policy at the last launch boundary, including the routed home.
function routedWorker(fx, config = '') {
  const worker = join(fx.base, 'worker');
  mkdirSync(worker);
  writeFileSync(join(worker, 'config.toml'), config);
  for (const dir of [fx.main, fx.space]) {
    const file = join(dir, '.orbit', 'config.json');
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), router: { mode: 'automatic', workerHome: worker } }));
  }
  fx.env.ORBIT_ROUTER_DECISION = join(fx.base, 'decision.json');
  fx.env.ORBIT_ROUTER_GATES = join(fx.base, 'gates.json');
  writeFileSync(fx.env.ORBIT_ROUTER_DECISION, JSON.stringify({ outcome: 'selected', choice: { harness: 'codex', model: 'gpt-6.1-sol', effort: null }, reasons: [] }));
  writeFileSync(fx.env.ORBIT_ROUTER_GATES, JSON.stringify(Object.fromEntries(['G1', 'G2', 'G3', 'G4'].map(g => [g, { verdict: 'pass', expires_at: '2099-01-01T00:00:00Z' }]))));
  return worker;
}

test('routed seedling is probed under its worker home', { skip: NO_ZSH }, (t) => {
  const probe = `if (process.argv.includes('prompt-input') && fs.readFileSync(process.env.CODEX_HOME + '/config.toml', 'utf8').includes('"/" = "write"')) {
    process.stdout.write(${JSON.stringify(promptInput(permissionsBlock({ roots: ['/'] })))}); process.exit(0);
  }\n` + POLICY_STUB;
  const fx = yoloProject(t, { probe });
  const worker = routedWorker(fx, '[permissions.brainstorm.filesystem]\n"/" = "write"\n');
  const out = fx.command();
  assert.equal(out.status, 0, out.stderr);
  const r = fx.inTab(out.stdout.split('\n').slice(2).join('\n'));
  assert.notEqual(r.status, 0, 'the worker home widens the roots, so no session may start');
  assert.equal(fx.session(), undefined);
  assert.ok(fx.calls().some(c => c.home === worker && c.argv.includes('prompt-input')), 'the final probe uses the routed home');
  assert.match(r.stderr, /writable roots/);
});

test('relocated CODEX_HOME login is denied and config discovery uses the same home', (t) => {
  const fx = yoloProject(t);
  writeFileSync(join(fx.codexHome, 'config.toml'), '[mcp_servers.worker]\ncommand="false"\n');
  const config = codexArgs({ main: fx.main, ideas: fx.ideas, brief: '', home: fx.env.HOME, env: fx.env });
  const word = config.find(w => w.startsWith('permissions.brainstorm.filesystem='));
  assert.ok(word.includes(`${JSON.stringify(join(fx.codexHome, 'auth.json'))}="deny"`), word);
  assert.ok(word.includes(`${JSON.stringify(join(fx.env.HOME, '.codex', 'auth.json'))}="deny"`), word);
  assert.deepEqual(codexServers({ dir: fx.space, env: fx.env }), ['worker']);
});

test('resumed seedling is checked as a resume or refused, never vouched for by a fresh probe', (t) => {
  const fx = yoloProject(t), session = '11111111-1111-4111-8111-111111111111';
  mkdirSync(fx.ideas);
  const note = join(fx.ideas, 'saved.md'), sessions = join(fx.codexHome, 'sessions');
  mkdirSync(sessions);
  writeFileSync(join(sessions, `rollout-2026-01-01-${session}.jsonl`), JSON.stringify({ type: 'session_meta', payload: { id: session, cwd: fx.space } }) + '\n');
  writeFileSync(note, `# walls\n\nProject: ${fx.main}\nProvider: codex\nSession: ${session}\n\n## Idea\nKeep this idea.\n`);
  const before = readFileSync(note, 'utf8'), r = fx.command(['--note', note]);
  assert.equal(r.status, 1, 'an unverifiable persisted thread must be refused');
  assert.match(r.stderr, /resume.*policy|policy.*resume/i);
  assert.equal(r.stdout, '');
  assert.equal(readFileSync(note, 'utf8'), before, 'refusal preserves the saved note');
  assert.ok(!fx.calls().some(c => c.argv.includes('prompt-input')), 'no fresh-session policy can certify this resume');
  const fresh = fx.command(['--note', note, '--fresh']);
  assert.equal(fresh.status, 0, fresh.stderr);
});

test('spaced default_permissions keeps the profile', { skip: NO_ZSH }, (t) => {
  const fx = yoloProject(t);
  for (const word of ['default_permissions = "p"', ' default_permissions="p"']) {
    for (const flag of ['-c ', '--config ', '--config=', '-c']) {
      const r = fx.inTab(`codex ${flag}'${word}' hello`);
      assert.equal(r.status, 0, r.stderr);
      assert.ok(!fx.session().includes(BYPASS), `${flag}${word}`);
    }
  }
});

test('symlinked ideas folder opens a seedling', (t) => {
  const fx = yoloProject(t), real = join(fx.base, 'real-ideas');
  mkdirSync(real); symlinkSync(real, fx.ideas);
  const r = fx.command();
  assert.equal(r.status, 0, r.stderr);
  const asked = fx.calls().find(c => c.argv.includes('prompt-input'));
  const word = asked.argv.find(w => w.startsWith('permissions.brainstorm.filesystem='));
  assert.ok(word.includes(`${JSON.stringify(real)}="write"`), 'Codex receives the canonical writable root');
  assert.ok(!word.includes(`${JSON.stringify(fx.ideas)}="write"`));
});

test('empty filesystem words cannot certify an empty policy', () => {
  for (const config of [[], ['permissions.brainstorm.filesystem={}'], ['permissions.brainstorm.filesystem=broken']]) {
    assert.match(codexPolicyProblem(report({ roots: [], denied: [] }), config) ?? '', /filesystem/);
  }
});


test('a clean routed home keeps the exact probed argv, both logins denied and worker shell exclusions', { skip: NO_ZSH }, (t) => {
  const fx = yoloProject(t), worker = routedWorker(fx, '[shell_environment_policy]\nexclude = ["WORKER_SECRET"]\n');
  const out = fx.command();
  assert.equal(out.status, 0, out.stderr);
  const r = fx.inTab(out.stdout.split('\n').slice(2).join('\n'));
  assert.equal(r.status, 0, r.stderr);
  const argv = fx.session(), probe = fx.calls().filter(c => c.argv.includes('prompt-input')).at(-1);
  assert.equal(probe.home, worker);
  assert.equal(fx.calls().at(-1).home, worker);
  assert.deepEqual(argv.slice(0, -1), probe.argv.slice(0, -2), 'no flags change after the probe');
  assert.ok(argv.at(-1).includes('\n'), 'the multiline brief survives the NUL-delimited round trip');
  assert.ok(argv.includes('gpt-6.1-sol'), 'the real router selected the model');
  const fs = argv.find(w => w.startsWith('permissions.brainstorm.filesystem='));
  for (const path of [join(worker, 'auth.json'), join(fx.codexHome, 'auth.json'), join(fx.env.HOME, '.codex/auth.json')]) assert.ok(fs.includes(`${JSON.stringify(path)}="deny"`), path);
  const excluded = JSON.parse(argv.findLast(w => w.startsWith('shell_environment_policy.exclude=')).split('=')[1]);
  assert.ok(excluded.includes('WORKER_SECRET') && excluded.includes('GH_TOKEN'));
});

test('a routed worker with a failed policy query refuses before the session starts', { skip: NO_ZSH }, (t) => {
  const probe = `if (process.argv.includes('prompt-input') && process.env.CODEX_HOME.endsWith('/worker')) { console.error('worker query failed'); process.exit(3); }\n` + POLICY_STUB;
  const fx = yoloProject(t, { probe }); routedWorker(fx);
  const out = fx.command();
  assert.equal(out.status, 0, out.stderr);
  const r = fx.inTab(out.stdout.split('\n').slice(2).join('\n'));
  assert.equal(r.status, 1, r.stderr);
  assert.equal(fx.session(), undefined);
  assert.match(r.stderr, /worker query failed/);
});

test('relocated CODEX_HOME login is denied by the real policy, including a home symlink', { skip: NO_CODEX }, (t) => {
  const fx = seedlingHome(t), link = join(fx.base, 'linked-codex');
  symlinkSync(join(fx.base, 'codex-home'), link);
  const env = hermeticEnv({ HOME: fx.home, CODEX_HOME: link });
  const config = codexArgs({ main: fx.cwd, ideas: fx.ideas, brief: '', home: fx.home, env }).slice(0, -1);
  const policy = codexEffectivePolicy({ config, dir: fx.cwd, env });
  assert.equal(codexPolicyProblem(policy, config), null);
  for (const path of [join(fx.base, 'codex-home/auth.json'), join(fx.home, '.codex/auth.json')]) assert.ok(policy.denied.includes(path), path);
  writeFileSync(join(fx.base, 'codex-home/config.toml'), '[permissions.brainstorm.filesystem]\n"/" = "write"\n');
  assert.match(codexPolicyProblem(codexEffectivePolicy({ config, dir: fx.cwd, env }), config), /writable roots/);
});

test('CODEX_HOME paths that cannot be denied refuse configuration and server discovery', () => {
  for (const home of ['relative', '/tmp/home*', '/tmp/home[1]']) {
    const env = { CODEX_HOME: home };
    assert.throws(() => codexFilesystem({ ideas: '/tmp/ideas', env }), /CODEX_HOME.*absolute.*glob/);
    assert.throws(() => codexServers({ dir: '/tmp', env }), /CODEX_HOME.*absolute.*glob/);
  }
});

test('the real Codex resume has no prompt-input diagnostic for a saved thread', { skip: NO_CODEX }, (t) => {
  const fx = seedlingHome(t), env = hermeticEnv({ HOME: fx.home, CODEX_HOME: join(fx.base, 'codex-home') });
  const id = '11111111-1111-4111-8111-111111111111';
  for (const args of [['resume', id, 'debug', 'prompt-input'], ['debug', 'prompt-input', '--resume', id]]) {
    const r = spawnExited('codex', args, { cwd: fx.cwd, env, encoding: 'utf8', timeout: 10_000 });
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /unexpected argument/);
  }
});

// ── T-MW3FIT16GT1W: a token in a Codex config (shell_environment_policy.set & config.toml) ──────────────────────────
test('a token set in a Codex config does not reach a seedling: shell_environment_policy.set refuses launch and names it', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'bs-codex-set-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), cleanHome = join(base, 'clean-home'), codexHome = join(base, 'codex-home');
  const repo = join(base, 'repo'), sub = join(repo, 'sub'), ideas = join(base, 'ideas');
  const targetDir = join(base, 'target'), linkCodex = join(base, 'link-codex');
  for (const d of [join(home, '.codex'), cleanHome, codexHome, sub, join(repo, '.codex'), ideas, targetDir]) mkdirSync(d, { recursive: true });
  spawnExited('git', ['init', '-q', repo], { env: hermeticEnv({ HOME: home, GIT_CONFIG_NOSYSTEM: '1' }) }); hermeticGit(repo);

  // 1. Parser catches every TOML spelling (case-insensitive), ignores benign keys, fails closed on malformed config
  assert.equal(typeof brainstorm.codexShellCredentialSets, 'function', 'codexShellCredentialSets is exported');
  for (const [toml, want] of [
    ['', []],
    ['[shell_environment_policy.set]\nSAFE_VAR = "ok"\n', []],
    ['[shell_environment_policy.set]\nGH_TOKEN = "fake-gh"\n', ['GH_TOKEN']],
    ['[shell_environment_policy]\nset = { GITHUB_TOKEN = "fake-github", SAFE = "1" }\n', ['GITHUB_TOKEN']],
    ['shell_environment_policy.set.GH_ENTERPRISE_TOKEN = "fake-ent"\n', ['GH_ENTERPRISE_TOKEN']],
    ['[shell_environment_policy.set]\ngithub_enterprise_token = "fake-lower"\n', ['github_enterprise_token']],
    ['shell_environment_policy = { set = { SUPABASE_ACCESS_TOKEN = "fake-sb" } }\n', ['SUPABASE_ACCESS_TOKEN']],
  ]) assert.deepEqual(brainstorm.codexShellCredentialSets(toml), want, toml);
  for (const bad of [
    '[shell_environment_policy.set]\nGH_TOKEN = "unterminated\n',
    '[shell_environment_policy]\nset = "not-a-table"\n',
    'shell_environment_policy = "not-a-table"\n',
  ]) assert.throws(() => brainstorm.codexShellCredentialSets(bad), /refusing/, bad);

  // 2. User CODEX_HOME/config.toml setting GH_TOKEN refuses codexArgs and names it
  writeFileSync(join(codexHome, 'config.toml'), '[shell_environment_policy.set]\nGH_TOKEN = "fake-user-token"\n');
  assert.throws(
    () => codexArgs({ main: repo, dir: repo, ideas, brief: 'B', home, env: { HOME: home, CODEX_HOME: codexHome } }),
    /GH_TOKEN.*refusing|refusing.*GH_TOKEN/s,
  );
  // Benign set key passes
  writeFileSync(join(codexHome, 'config.toml'), '[shell_environment_policy.set]\nEDITOR = "vi"\n');
  assert.ok(codexArgs({ main: repo, dir: repo, ideas, brief: 'B', home, env: { HOME: home, CODEX_HOME: codexHome } }).length > 0);
  // Malformed config refuses fail-closed
  writeFileSync(join(codexHome, 'config.toml'), '[shell_environment_policy.set]\nGH_TOKEN = "broken\n');
  assert.throws(
    () => codexArgs({ main: repo, dir: repo, ideas, brief: 'B', home, env: { HOME: home, CODEX_HOME: codexHome } }),
    /refusing/,
  );

  // 3. Project .codex/config.toml (direct and in ancestor git repo root) refuses codexArgs and names it
  writeFileSync(join(codexHome, 'config.toml'), '');
  writeFileSync(join(repo, '.codex', 'config.toml'), '[shell_environment_policy.set]\nGITHUB_TOKEN = "fake-repo-token"\n');
  assert.throws(
    () => codexArgs({ main: repo, dir: sub, ideas, brief: 'B', home, env: { HOME: home, CODEX_HOME: codexHome } }),
    /GITHUB_TOKEN.*refusing|refusing.*GITHUB_TOKEN/s,
  );
  rmSync(join(repo, '.codex', 'config.toml'));

  // 4. CLI `brainstorm.mjs command codex` refuses before printing a command or creating a note
  const fx = yoloProject(t);
  writeFileSync(join(fx.codexHome, 'config.toml'), '[shell_environment_policy.set]\nGH_TOKEN = "fake-cli-token"\n');
  const cli = fx.command();
  assert.equal(cli.status, 1, cli.stdout);
  assert.match(cli.stderr, /GH_TOKEN/);
  assert.match(cli.stderr, /refusing/);
  assert.equal(cli.stdout, '', 'no command, so no tab');
  assert.deepEqual(existsSync(fx.ideas) ? readdirSync(fx.ideas) : [], [], 'no note was started');

  // 5. ~/.codex/config.toml and relocated CODEX_HOME/config.toml (plus symlinks) are denied in all walls
  assert.ok(CREDENTIAL_FILES.includes('~/.codex/config.toml'), 'CREDENTIAL_FILES names ~/.codex/config.toml');
  const realCodex = join(base, 'real-codex'), targetCfg = join(targetDir, 'config.toml');
  mkdirSync(realCodex, { recursive: true });
  writeFileSync(targetCfg, 'model = "m"\n');
  symlinkSync(targetCfg, join(realCodex, 'config.toml'));
  symlinkSync(realCodex, linkCodex);
  const envMoved = { HOME: cleanHome, CODEX_HOME: linkCodex };
  const cSettings = claudeSettings({ dir: repo, main: repo, wt: base, ideas, home: cleanHome, env: envMoved });
  const cFs = codexFilesystem({ ideas, home: cleanHome, env: envMoved });
  for (const p of [join(linkCodex, 'config.toml'), join(realCodex, 'config.toml'), targetCfg]) {
    assert.ok(cSettings.sandbox.filesystem.denyRead.includes(p), `Claude shell denies ${p}`);
    assert.ok(cSettings.permissions.deny.includes(`Read(/${p})`), `Claude Read denies ${p}`);
    assert.ok(cFs.includes(`${JSON.stringify(p)}="deny"`), `Codex profile denies ${p}`);
  }
  assert.ok(cSettings.sandbox.filesystem.denyRead.includes('~/.codex/config.toml'), 'default ~/.codex/config.toml denied to Claude shell');
  assert.ok(cSettings.permissions.deny.includes('Read(~/.codex/config.toml)'), 'default ~/.codex/config.toml denied to Claude Read');
  assert.ok(cFs.includes(`${JSON.stringify(join(cleanHome, '.codex', 'config.toml'))}="deny"`), 'default ~/.codex/config.toml denied to Codex profile');
  assert.deepEqual(brainstorm.credentialFiles({ env: { HOME: cleanHome, CODEX_HOME: join(cleanHome, '.codex') }, home: cleanHome }), CREDENTIAL_FILES, 'default CODEX_HOME counts as no relocation');

  // 6. checkedCodexSeedlingArgs refuses a -c override setting a credential variable too
  const cleanArgs = codexArgs({ main: fx.main, dir: fx.space, ideas: fx.ideas, brief: 'B', home: fx.env.HOME, env: { HOME: fx.env.HOME, CODEX_HOME: cleanHome } });
  assert.throws(
    () => brainstorm.checkedCodexSeedlingArgs({
      argv: ['-c', 'shell_environment_policy.set.GH_TOKEN="fake-flag"', ...cleanArgs],
      dir: fx.space, main: fx.main, env: { ...fx.env, CODEX_HOME: cleanHome },
    }),
    /GH_TOKEN.*refusing|refusing.*GH_TOKEN/s,
  );
});

test('a token set in a Codex config does not reach a seedling: routed worker config setting a token is refused at the tab boundary', { skip: NO_ZSH }, (t) => {
  const fx = yoloProject(t);
  routedWorker(fx, '[shell_environment_policy.set]\nGH_TOKEN = "fake-worker-gh-token"\n');
  const out = fx.command();
  assert.equal(out.status, 0, out.stderr);
  const r = fx.inTab(out.stdout.split('\n').slice(2).join('\n'));
  assert.notEqual(r.status, 0, 'routed worker setting GH_TOKEN must refuse before Codex starts');
  assert.equal(fx.session(), undefined, 'Codex never started');
  assert.match(r.stderr, /GH_TOKEN/);
  assert.match(r.stderr, /refusing/);

  // And on a clean routed worker, the worker config.toml is added to filesystem denies alongside auth.json
  const fx2 = yoloProject(t);
  const worker2 = routedWorker(fx2, '[shell_environment_policy]\nexclude = ["WORKER_SECRET"]\n');
  const out2 = fx2.command();
  assert.equal(out2.status, 0, out2.stderr);
  const r2 = fx2.inTab(out2.stdout.split('\n').slice(2).join('\n'));
  assert.equal(r2.status, 0, r2.stderr);
  const fsWord = fx2.session().find((w) => w.startsWith('permissions.brainstorm.filesystem='));
  for (const path of [join(worker2, 'config.toml'), join(fx2.codexHome, 'config.toml'), join(fx2.env.HOME, '.codex', 'config.toml')]) {
    assert.ok(fsWord.includes(`${JSON.stringify(path)}="deny"`), `${path} denied in ${fsWord}`);
  }
});

test('a token set in a Codex config does not reach a seedling: pinned against the real Codex CLI and Claude sandbox', { skip: NO_CODEX_SANDBOX }, async (t) => {
  const fx = seedlingHome(t);
  const codexHome = join(fx.base, 'codex-home'), defaultCodexDir = join(fx.home, '.codex');
  mkdirSync(defaultCodexDir, { recursive: true });
  const setToken = 'fake-codex-set-token', cfgFileToken = 'fake-codex-file-token', defaultCfgToken = 'fake-default-codex-cfg-token';

  // Control on the real codex-cli: prove shell_environment_policy.set overrides exclude in codex sandbox
  writeFileSync(join(codexHome, 'config.toml'), `[shell_environment_policy.set]\nGH_TOKEN = ${JSON.stringify(setToken)}\n`);
  const naiveWords = [
    '-c', 'default_permissions="brainstorm"',
    '-c', 'permissions.brainstorm.extends=":read-only"',
    '-c', `permissions.brainstorm.filesystem={${JSON.stringify(fx.ideas)}="write"}`,
    '-c', `shell_environment_policy.exclude=${JSON.stringify(GH_VARS)}`,
  ];
  const leaked = fx.underCodex(naiveWords, ['/usr/bin/env']);
  assert.equal(leaked.status, 0, leaked.stderr);
  assert.ok(leaked.stdout.includes(`GH_TOKEN=${setToken}`), `control: real codex sandbox exposes shell_environment_policy.set despite exclude: ${leaked.stdout}`);

  // Our launch refuses that exact config.toml and names GH_TOKEN
  assert.throws(
    () => codexArgs({ main: fx.cwd, dir: fx.cwd, ideas: fx.ideas, brief: '', home: fx.home, env: { HOME: fx.home, CODEX_HOME: codexHome } }),
    /GH_TOKEN.*refusing|refusing.*GH_TOKEN/s,
  );

  // Direct file read of ~/.codex/config.toml and CODEX_HOME/config.toml is denied in real Codex sandbox
  writeFileSync(join(codexHome, 'config.toml'), `# ${cfgFileToken}\nmodel = "gpt-5.4"\n`);
  writeFileSync(join(defaultCodexDir, 'config.toml'), `# ${defaultCfgToken}\nmodel = "gpt-5.4"\n`);
  const script = join(fx.base, 'read-codex-cfg.sh');
  const codexCfg = join(codexHome, 'config.toml'), defaultCfg = join(defaultCodexDir, 'config.toml');
  writeFileSync(script, `cat ${codexCfg}; echo "moved=$?"; cat ${defaultCfg}; echo "default=$?"\n`);
  const words = onlyConfigWords(codexArgs({ main: fx.cwd, dir: fx.cwd, ideas: fx.ideas, brief: '', home: fx.home, env: { HOME: fx.home, CODEX_HOME: codexHome } }).slice(0, -1));
  const deniedCodex = fx.underCodex(words, ['/bin/sh', script]);
  const deniedOut = deniedCodex.stdout + deniedCodex.stderr;
  assert.ok(!deniedOut.includes(cfgFileToken) && !deniedOut.includes(defaultCfgToken), `config.toml content reached Codex shell: ${deniedOut}`);
  assert.match(deniedOut, /^moved=[1-9]/m, deniedOut);
  assert.match(deniedOut, /^default=[1-9]/m, deniedOut);
  const openWords = words.map((w) => w.replace(`,${JSON.stringify(codexCfg)}="deny"`, '').replace(`,${JSON.stringify(defaultCfg)}="deny"`, ''));
  assert.notDeepEqual(openWords, words, 'control lifts config.toml denies');
  const openCodex = fx.underCodex(openWords, ['/bin/sh', script]);
  assert.ok(openCodex.stdout.includes(cfgFileToken) && openCodex.stdout.includes(defaultCfgToken), `control: Codex shell reads config.toml without deny: ${openCodex.stdout}`);

  // Direct file read of ~/.codex/config.toml and CODEX_HOME/config.toml is also denied in real Claude sandbox & Read tool
  if (!NO_CLAUDE_SANDBOX) {
    const settings = claudeSettings({ dir: fx.cwd, main: join(fx.base, 'main'), wt: join(fx.base, 'wt'), ideas: fx.ideas, home: fx.home, env: { HOME: fx.home, CODEX_HOME: codexHome } });
    const call = (s, tool, input) => claudeToolCall({ tool, input, settings: s, home: fx.home, cwd: fx.cwd, env: { TMPDIR: fx.base } });
    const claudeShell = await call(settings, 'Bash', { command: `/bin/sh ${script}`, description: 'wall' });
    assert.ok(!claudeShell.includes(cfgFileToken) && !claudeShell.includes(defaultCfgToken), `config.toml content reached Claude shell: ${claudeShell}`);
    assert.match(claudeShell, /^moved=[1-9]/m, claudeShell);
    assert.match(claudeShell, /^default=[1-9]/m, claudeShell);
    for (const [p, tok] of [[codexCfg, cfgFileToken], [defaultCfg, defaultCfgToken]]) {
      const readOut = await call(settings, 'Read', { file_path: p });
      assert.ok(!readOut.includes(tok), `Claude Read(${p}) leaked config.toml: ${readOut}`);
      assert.match(readOut, /denied|permission/i, `${p}: ${readOut}`);
    }
  }
});

// ── T-MW3FIT16GT1W (AC3): Linux Secret Service over D-Bus ───────────────────────────────────────────────────────────
function noSecretService() {
  if (process.platform !== 'linux') return 'Linux Secret Service only';
  if (spawnExited('sh', ['-c', 'command -v secret-tool >/dev/null']).status !== 0) return 'no secret-tool on this machine';
  const bus = process.env.DBUS_SESSION_BUS_ADDRESS;
  const runtimeDir = process.env.XDG_RUNTIME_DIR;
  const runtimeBus = runtimeDir ? join(runtimeDir, 'bus') : (typeof process.getuid === 'function' ? `/run/user/${process.getuid()}/bus` : null);
  if (!bus && !(runtimeBus && existsSync(runtimeBus))) return 'no D-Bus session bus here';
  const env = hermeticEnv({ ...(bus ? { DBUS_SESSION_BUS_ADDRESS: bus } : {}), ...(runtimeDir ? { XDG_RUNTIME_DIR: runtimeDir } : {}) });
  if (spawnExited('sh', ['-c', 'command -v dbus-send >/dev/null']).status === 0) {
    const r = spawnExited('dbus-send', ['--session', '--dest=org.freedesktop.DBus', '--type=method_call', '--print-reply',
      '/org/freedesktop/DBus', 'org.freedesktop.DBus.NameHasOwner', 'string:org.freedesktop.secrets'], { env, encoding: 'utf8', timeout: 5_000 });
    return r.status === 0 && /boolean\s+true/.test(r.stdout) ? false : 'no Linux Secret Service (org.freedesktop.secrets) running here';
  }
  if (spawnExited('sh', ['-c', 'command -v gdbus >/dev/null']).status === 0) {
    const r = spawnExited('gdbus', ['call', '--session', '--dest', 'org.freedesktop.DBus', '--object-path', '/org/freedesktop/DBus',
      '--method', 'org.freedesktop.DBus.NameHasOwner', 'org.freedesktop.secrets'], { env, encoding: 'utf8', timeout: 5_000 });
    return r.status === 0 && /\(true,\)/.test(r.stdout) ? false : 'no Linux Secret Service (org.freedesktop.secrets) running here';
  }
  const probe = spawnExited('secret-tool', ['lookup', 'service', `orbit-test-probe-${process.pid}`, 'account', 'orbit-test'], { env, encoding: 'utf8', timeout: 5_000 });
  return !probe.stderr.trim() && (probe.status === 0 || probe.status === 1) ? false : 'no Linux Secret Service running here';
}
const NO_SECRET_SERVICE = noSecretService();

function throwawaySecretServiceItem(t) {
  const service = `orbit-test-seedling-wall-${process.pid}`, secret = 'fake-secret-service-value';
  const dbusEnv = {
    ...(process.env.DBUS_SESSION_BUS_ADDRESS ? { DBUS_SESSION_BUS_ADDRESS: process.env.DBUS_SESSION_BUS_ADDRESS } : {}),
    ...(process.env.XDG_RUNTIME_DIR ? { XDG_RUNTIME_DIR: process.env.XDG_RUNTIME_DIR } : {}),
  };
  const env = hermeticEnv(dbusEnv);
  const secretTool = (args, opts = {}) => spawnExited('secret-tool', args, { env, encoding: 'utf8', timeout: 15_000, ...opts });
  t.after(() => secretTool(['clear', 'service', service, 'account', 'orbit-test']));
  const stored = secretTool(['store', '--label=orbit-test-seedling-wall', 'service', service, 'account', 'orbit-test'], { input: secret });
  assert.equal(stored.status, 0, `secret-tool store: ${stored.stderr}`);
  const host = secretTool(['lookup', 'service', service, 'account', 'orbit-test']);
  assert.equal(host.status, 0, `host secret-tool lookup: ${host.stderr}`);
  assert.equal(host.stdout.trim(), secret, 'the host reads the throwaway Secret Service item');
  return { secret, dbusEnv, lookup: `secret-tool lookup service ${service} account orbit-test` };
}

test('seedling shell cannot read a Secret Service item: the real Codex sandbox', { skip: NO_SECRET_SERVICE || NO_CODEX_SANDBOX }, (t) => {
  const fx = seedlingHome(t), item = throwawaySecretServiceItem(t), words = fx.codex();
  const r = fx.underCodex(words, ['/bin/sh', '-c', `${item.lookup}; echo "lookup=$?"`], item.dbusEnv);
  const out = r.stdout + r.stderr;
  assert.ok(!out.includes(item.secret), `the Secret Service secret reached the Codex shell: ${out}`);
  assert.match(out, /^lookup=[1-9]/m, `Secret Service lookup must be refused: ${out}`);
});

test('seedling shell cannot read a Secret Service item: the real Claude sandbox', { skip: NO_SECRET_SERVICE || NO_CLAUDE_SANDBOX }, async (t) => {
  const fx = seedlingHome(t), item = throwawaySecretServiceItem(t), settings = fx.claude();
  const script = join(fx.base, 'try-secret-service.sh');
  writeFileSync(script, `${item.lookup}; echo "lookup=$?"\n`);
  const out = await claudeToolCall({ input: { command: `/bin/sh ${script}`, description: 'wall' }, settings, home: fx.home, cwd: fx.cwd, env: { TMPDIR: fx.base, ...item.dbusEnv } });
  assert.ok(!out.includes(item.secret), `the Secret Service secret reached the Claude shell: ${out}`);
  assert.match(out, /^lookup=[1-9]/m, `Secret Service lookup must be refused: ${out}`);
});
