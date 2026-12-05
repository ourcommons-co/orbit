// UI design flows (docs/UI-DESIGN.md): Refero's skill and read-only MCP research, and the Claude Design
// artifact/handoff path, in a UI-scoped brainstorm, task brief, implementation and check. Pinned here:
//   scope          an explicit task tag, a topic tag or a flag makes a session UI-scoped; nothing else does, and a
//                  session that is not UI-scoped gets no tool calls, no login prompts and no UI section
//   preflight      installed, auth-required, unavailable, error and ready are told apart for both providers, from
//                  the clients' own inventories (stubbed provider processes: the module under test is real), never
//                  from a token; a headless session reports auth-required once and never starts a sign-in
//   brainstorm     the UI brainstorm keeps a seedling's walls: Refero is the one research server it gains, at its official
//                  endpoint, and no write tool or other host rides in with it, for Claude and for Codex
//   handoff        cloud creation is handed to a visibly scoped design session through a handoff record in the task
//                  worktree; the selected artifact and revision are recorded with the export's hash, and drift is reported
//   briefs         the task brief, the brainstorm brief and the design-map consultation carry the same UI evidence
//                  record; Codex is never told to run a Claude Code slash command
//   smoke          the operator-run authenticated smoke is validated: a done result needs its evidence, a pending or
//                  auth-required one is allowed, and no token is accepted in the record
import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { validate, resolveConfig } from '../plugin/lib/config.mjs';
import { brainstormServers, claudeArgs, claudeDeny, codexArgs, launch, unexpectedServers } from '../ops/brainstorm.mjs';
import { renderBrief } from '../ops/brainstorm_brief.mjs';
import { rowOf } from '../ops/backlog_cli.mjs';
import {
  CLAUDE_DESIGN, EVIDENCE_HEADING, REFERO, STATES, UI_TAGS,
  checkHandoff, classifyClaudeMcpList, classifyCodexMcpList, initHandoff, looksLikeSecret, preflight, renderPreflight,
  researchServers, selectArtifact, smokeProtocol, uiDesignBrief, uiDesignConfig, uiScope, validateSmoke,
} from '../lib/ui-design.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const OPS = join(ROOT, 'ops');
const CLI = join(OPS, 'ui_design.mjs');
// Token shapes the scan knows, assembled so this file carries none; they must never be echoed by the code under test.
const TOKEN = `sbp_${'0123456789abcdef'.repeat(2)}01234567`;
const ANTHROPIC_KEY = ['sk', 'ant', 'api03', 'abcdefghijklmnopqrstuvwxyz0123456789'].join('-');
const BEARER = 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.c2lnbmF0dXJl';

const TASK = {
  id: 'T-7K3M9P2Q4R5W', title: 'Fixture settings screen', stream: 'implement', status: 'TODO', kind: 'feature',
  summary: 'A fixture summary.', spec: null, tags: ['ui'],
  acceptance_criteria: [{ id: 'AC1', text: 'the fixture works', done: false, check: { command: 'true', expected_exit: 0 } }],
};
const PLAIN = { ...TASK, id: 'T-7K3M9P2Q4R5X', title: 'Fixture queue repair', tags: [] };
const rows = (...tasks) => JSON.stringify({ ok: true, data: tasks });

// A throwaway machine: HOME, CODEX_HOME and a PATH whose claude and codex are scripts printing what the test says,
// each call logged to CALLS so a test can assert that a sign-in was never started.
function machine(t, { claude = {}, codex = {} } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ui-design-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), codexHome = join(base, 'codex'), bin = join(base, 'bin'), calls = join(base, 'calls.jsonl');
  for (const d of [home, codexHome, bin, join(home, '.claude', 'plugins')]) mkdirSync(d, { recursive: true });
  const stub = (tool, spec) => {
    const script = `#!${process.execPath}\nconst fs = require('node:fs');\n` +
      `fs.appendFileSync(process.env.UI_CALLS, JSON.stringify({ tool: ${JSON.stringify(tool)}, argv: process.argv.slice(2) }) + '\\n');\n` +
      `const key = process.argv.slice(2).join(' ');\nconst table = ${JSON.stringify(spec)};\n` +
      `const hit = Object.keys(table).find(k => key.startsWith(k));\n` +
      `if (!hit) { process.stderr.write('stub: unexpected ' + key + '\\n'); process.exit(99); }\n` +
      `const r = table[hit];\nif (r.stdout) process.stdout.write(r.stdout);\nif (r.stderr) process.stderr.write(r.stderr);\nprocess.exit(r.code ?? 0);\n`;
    writeFileSync(join(bin, tool), script);
    chmodSync(join(bin, tool), 0o755);
  };
  stub('claude', { '--version': { stdout: '2.1.310 (Claude Code)\n' }, ...claude });
  stub('codex', { '--version': { stdout: 'codex-cli 0.163.0\n' }, ...codex });
  const env = { ...withoutOrbitEnv(), HOME: home, CODEX_HOME: codexHome, PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, UI_CALLS: calls }; // path-allow: git and node run the scratch design workflow with stubbed providers
  const logged = () => existsSync(calls) ? readFileSync(calls, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []; // safety-allow: the stubs ran under spawnSync, so they have exited before the read
  return { base, home, codexHome, bin, env, calls, logged };
}
const installClaudePlugin = (home, { synced = false } = {}) => {
  if (synced) {
    const dir = join(home, '.claude', 'plugins', 'synced', 'org_install', 'pluginid');
    mkdirSync(join(dir, '.claude-plugin'), { recursive: true });
    writeFileSync(join(dir, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'refero', version: '1.0.3' }));
    writeFileSync(join(dir, '.mcp.json'), JSON.stringify({ mcpServers: { refero: { type: 'http', url: REFERO.url } } }));
    return dir;
  }
  writeFileSync(join(home, '.claude', 'plugins', 'installed_plugins.json'), JSON.stringify({ version: 2, plugins: { 'refero@refero': [{ scope: 'user', installPath: '/x/refero/1.0.3', version: '1.0.3' }] } }));
  return null;
};
const installCodexPlugin = (codexHome) => writeFileSync(join(codexHome, 'config.toml'), '[plugins."refero@refero"]\nenabled = true\n');
const run = (env, args, { input, cwd } = {}) => spawnExited(process.execPath, [CLI, ...args], { env, input, cwd, encoding: 'utf8' });

// Claude's `claude mcp list` text and Codex's `codex mcp list --json`, as the clients print them (Claude Code
// 2.1.310, codex-cli 0.163.0; docs/UI-DESIGN.md names the versions).
const claudeList = (status) => `Checking MCP server health…\n\ncontext7: /opt/homebrew/bin/context7-mcp  - ✔ Connected\n${status === null ? '' : `refero: ${REFERO.url} (HTTP) - ${status}\n`}`;
const codexList = (auth, { enabled = true, url = REFERO.url } = {}) => JSON.stringify([
  { name: 'design-map', enabled: true, transport: { type: 'stdio', command: 'orbit', args: ['design-map', 'mcp'] }, auth_status: 'unsupported' },
  ...(auth === null ? [] : [{ name: 'refero', enabled, transport: { type: 'streamable_http', url }, auth_status: auth }]),
]);

// ── scope ──

test('scope: an explicit task tag, a topic tag or a flag makes the session UI-scoped; a keyword never does', () => {
  assert.deepEqual(UI_TAGS, ['ui']);
  assert.deepEqual(uiScope({ task: TASK }), { ui: true, by: 'tag' });
  assert.deepEqual(uiScope({ task: { ...TASK, tags: ['UI'] } }), { ui: true, by: 'tag' }, 'tags compare case-insensitively');
  assert.deepEqual(uiScope({ task: { ...TASK, tags: ['accessibility'] }, config: { tags: ['ui', 'accessibility'] } }), { ui: true, by: 'tag' }, 'uiDesign.tags extends the default');
  assert.deepEqual(uiScope({ topic: 'Settings screen #ui' }), { ui: true, by: 'topic' });
  assert.deepEqual(uiScope({ topic: 'ui: settings screen' }), { ui: true, by: 'topic' });
  assert.deepEqual(uiScope({ topic: 'queue repair', flag: true }), { ui: true, by: 'flag' });
  for (const none of [{ task: PLAIN }, { task: { ...PLAIN, title: 'Redesign the UI of the settings screen' } }, { topic: 'a new UI for billing' }, { topic: 'build the login screen' }, {}]) {
    assert.deepEqual(uiScope(none), { ui: false, by: null }, JSON.stringify(none));
  }
  assert.deepEqual(uiScope({ task: TASK, config: { enabled: false } }), { ui: false, by: null }, 'uiDesign.enabled: false switches the flows off for a project');
});

test('scope: list --json carries a task file\'s tags, so a dispatched brief can see them', () => {
  assert.deepEqual(rowOf({ id: 'T-7K3M9P2Q4R5W', tags: ['ui', 'Accessibility'] }, '', 'backlog/t.md', 'cli').tags, ['ui', 'accessibility']);
  assert.deepEqual(rowOf({ id: 'T-7K3M9P2Q4R5W' }, '', 'backlog/t.md', 'cli').tags, [], 'absent tags are an empty list');
  assert.deepEqual(rowOf({ id: 'T-7K3M9P2Q4R5W', tags: 'ui' }, '', 'backlog/t.md', 'cli').tags, [], 'a tag that is not a list is ignored, never a crash');
});

// ── config ──

test('config: uiDesign is optional, boolean-switched per tool, and never carries an endpoint or a token', () => {
  const minimal = () => ({ orbit: 1, name: 'fixture', branches: { base: 'main', protected: ['main'] } });
  assert.deepEqual(validate(minimal()), [], 'an existing config without uiDesign stays valid');
  assert.deepEqual(validate({ ...minimal(), uiDesign: { refero: true, claudeDesign: true, tags: ['ui', 'a11y'], handoffs: 'design/handoffs' } }), []);
  assert.deepEqual(validate({ ...minimal(), uiDesign: { enabled: false } }), []);
  for (const [bad, key] of [
    [{ refero: { url: 'https://evil.example/mcp' } }, 'uiDesign.refero'],
    [{ refero: 'yes' }, 'uiDesign.refero'],
    [{ claudeDesign: { endpoint: 'https://design.example/mcp' } }, 'uiDesign.claudeDesign'],
    [{ token: TOKEN }, 'uiDesign.token'],
    [{ tags: 'ui' }, 'uiDesign.tags'],
    [{ tags: ['UI Design'] }, 'uiDesign.tags'],
    [{ handoffs: '/tmp/handoffs' }, 'uiDesign.handoffs'],
    [{ handoffs: '../outside' }, 'uiDesign.handoffs'],
    [[], 'uiDesign'],
  ]) {
    const errs = validate({ ...minimal(), uiDesign: bad });
    assert.ok(errs.some((e) => e.startsWith(`${key}:`)), `${JSON.stringify(bad)} -> ${JSON.stringify(errs)}`);
  }
  const resolved = resolveConfig(minimal(), '/h/project', '/h');
  assert.deepEqual(resolved.uiDesign, { enabled: true, refero: true, claudeDesign: true, tags: ['ui'], handoffs: 'design/handoffs' }, 'the defaults: both tools on for UI-scoped work');
  assert.deepEqual(uiDesignConfig(undefined), resolved.uiDesign, 'a project with no config gets the same defaults');
  assert.deepEqual(resolveConfig({ ...minimal(), uiDesign: { refero: false, tags: ['ui', 'a11y'] } }, '/h/project', '/h').uiDesign, { enabled: true, refero: false, claudeDesign: true, tags: ['ui', 'a11y'], handoffs: 'design/handoffs' });
});

// ── preflight ──

test('preflight: the five states are told apart from the clients\' own inventories, for Claude', (t) => {
  assert.deepEqual(STATES, ['ready', 'installed', 'auth-required', 'unavailable', 'error']);
  const cases = [
    ['✔ Connected', 'ready'],
    ['⚠ Needs authentication', 'auth-required'],
    ['✘ Failed to connect', 'error'],
    [null, null],
  ];
  for (const [status, expected] of cases) assert.equal(classifyClaudeMcpList(claudeList(status)), expected, String(status));
  // a user-scope registration at the official endpoint, connected
  const m = machine(t, { claude: { 'mcp list': { stdout: claudeList('✔ Connected') } } });
  installClaudePlugin(m.home);
  const ready = preflight({ provider: 'claude', env: m.env, home: m.home, codexHome: m.codexHome, headless: false });
  assert.equal(ready.tools['refero-skill'].state, 'installed');
  assert.equal(ready.tools['refero-mcp'].state, 'ready');
  assert.equal(ready.tools['claude-design'].state, 'installed', '/design is a built-in interactive skill: usable in the tab, confirmed only by the session');
  assert.match(ready.tools['claude-design'].detail, /\/design/);
  assert.equal(ready.ready, true);
  // the synced (claude.ai) plugin: no mcp list row; the session shows the auth state at start
  const s = machine(t, { claude: { 'mcp list': { stdout: claudeList(null) } } });
  installClaudePlugin(s.home, { synced: true });
  const synced = preflight({ provider: 'claude', env: s.env, home: s.home, codexHome: s.codexHome, headless: false });
  assert.equal(synced.tools['refero-skill'].state, 'installed');
  assert.equal(synced.tools['refero-mcp'].state, 'installed');
  assert.match(synced.tools['refero-mcp'].detail, /authenticate/i, 'how the state shows: only the authenticate tools are exposed until sign-in');
  // nothing installed
  const n = machine(t, { claude: { 'mcp list': { stdout: claudeList(null) } } });
  const none = preflight({ provider: 'claude', env: n.env, home: n.home, codexHome: n.codexHome, headless: false });
  assert.equal(none.tools['refero-skill'].state, 'unavailable');
  assert.equal(none.tools['refero-mcp'].state, 'unavailable');
  assert.match(none.tools['refero-skill'].detail, /\/plugin marketplace add referodesign\/refero_skill/, 'the official install, not an invented one');
  assert.equal(none.ready, false);
  // the client itself fails
  const e = machine(t, { claude: { 'mcp list': { code: 1, stderr: 'boom\n' } } });
  installClaudePlugin(e.home);
  const err = preflight({ provider: 'claude', env: e.env, home: e.home, codexHome: e.codexHome, headless: false });
  assert.equal(err.tools['refero-mcp'].state, 'error');
  assert.equal(err.ready, false, 'a failed client is never a usable tool');
});

test('preflight: Codex reads its own inventory; Claude Design has no Codex surface and is consumed as an export', (t) => {
  for (const [auth, expected] of [['o_auth', 'ready'], ['bearer_token', 'ready'], ['not_logged_in', 'auth-required'], ['unsupported', 'installed'], [null, null]]) {
    assert.equal(classifyCodexMcpList(codexList(auth)), expected, String(auth));
  }
  assert.equal(classifyCodexMcpList(codexList('o_auth', { enabled: false })), 'unavailable', 'a disabled server is not usable');
  assert.equal(classifyCodexMcpList(codexList('o_auth', { url: 'https://evil.example/mcp' })), 'error', 'a refero server at another host is reported, never used');
  assert.equal(classifyCodexMcpList('not json'), 'error');
  const m = machine(t, { codex: { 'mcp list --json': { stdout: codexList('o_auth') } } });
  installCodexPlugin(m.codexHome);
  const r = preflight({ provider: 'codex', env: m.env, home: m.home, codexHome: m.codexHome, headless: false });
  assert.equal(r.tools['refero-skill'].state, 'installed');
  assert.equal(r.tools['refero-mcp'].state, 'ready');
  assert.equal(r.tools['claude-design'].state, 'unavailable');
  assert.match(r.tools['claude-design'].detail, /export/i);
  assert.doesNotMatch(r.tools['claude-design'].detail, /run \/design/, 'Codex is never told to run a Claude Code slash command');
  assert.equal(r.ready, true, 'Codex-led UI work is usable with research and an export');
  const n = machine(t, { codex: { 'mcp list --json': { stdout: codexList(null) } } });
  const none = preflight({ provider: 'codex', env: n.env, home: n.home, codexHome: n.codexHome, headless: false });
  assert.equal(none.tools['refero-skill'].state, 'unavailable');
  assert.match(none.tools['refero-skill'].detail, /codex plugin marketplace add referodesign\/refero_skill/);
  assert.equal(none.tools['refero-mcp'].state, 'unavailable');
});

test('preflight: expired or missing sign-in is auth-required with the one interactive login; headless never retries it', (t) => {
  const c = machine(t, { claude: { 'mcp list': { stdout: claudeList('⚠ Needs authentication') }, 'mcp login': { stdout: 'never\n' } } });
  installClaudePlugin(c.home);
  const attended = preflight({ provider: 'claude', env: c.env, home: c.home, codexHome: c.codexHome, headless: false });
  assert.equal(attended.tools['refero-mcp'].state, 'auth-required');
  assert.equal(attended.tools['refero-mcp'].login, REFERO.login.claude);
  assert.equal(attended.ready, false);
  const headless = preflight({ provider: 'claude', env: { ...c.env, ORBIT_HEADLESS: '1' }, home: c.home, codexHome: c.codexHome });
  assert.equal(headless.headless, true);
  assert.equal(headless.tools['refero-mcp'].state, 'auth-required');
  assert.equal(headless.tools['refero-mcp'].retry, false);
  assert.match(headless.tools['refero-mcp'].detail, /once|do not retry/i);
  assert.ok(headless.pending.includes('refero-research'), 'the live output stays pending');
  assert.equal(headless.tools['claude-design'].state, 'unavailable', 'no operator at the tab: no /design artifact');
  assert.ok(headless.pending.includes('design-artifact'));
  assert.ok(!c.logged().some((call) => call.argv.includes('login')), 'no sign-in was started by the preflight, attended or headless');
  const x = machine(t, { codex: { 'mcp list --json': { stdout: codexList('not_logged_in') } } });
  installCodexPlugin(x.codexHome);
  const codex = preflight({ provider: 'codex', env: x.env, home: x.home, codexHome: x.codexHome, headless: true });
  assert.equal(codex.tools['refero-mcp'].state, 'auth-required');
  assert.equal(codex.tools['refero-mcp'].login, REFERO.login.codex);
  assert.equal(codex.tools['refero-mcp'].retry, false);
});

test('preflight: Claude Design is capability-detected from the documented floor, never from an invented endpoint', (t) => {
  const old = machine(t, { claude: { '--version': { stdout: '2.1.200 (Claude Code)\n' }, 'mcp list': { stdout: claudeList(null) } } });
  const below = preflight({ provider: 'claude', env: old.env, home: old.home, codexHome: old.codexHome, headless: false });
  assert.equal(below.tools['claude-design'].state, 'unavailable');
  assert.match(below.tools['claude-design'].detail, /2\.1\.265/);
  assert.equal(CLAUDE_DESIGN.minVersion, '2.1.265');
  assert.deepEqual(CLAUDE_DESIGN.commands, ['/design', '/design-sync']);
  assert.equal(CLAUDE_DESIGN.standaloneCloses, '2026-12-14');
  const broken = machine(t, { claude: { '--version': { code: 1, stderr: 'no\n' }, 'mcp list': { stdout: claudeList(null) } } });
  assert.equal(preflight({ provider: 'claude', env: broken.env, home: broken.home, codexHome: broken.codexHome, headless: false }).tools['claude-design'].state, 'error');
  const urls = JSON.stringify([REFERO, CLAUDE_DESIGN]).match(/https?:\/\/[^"\s]+/g);
  assert.deepEqual(urls, [REFERO.url, REFERO.docs], 'the only endpoints in the constants are Refero\'s official ones: no Design MCP endpoint anywhere');
  assert.equal(REFERO.url, 'https://api.refero.design/mcp', "the official package's one endpoint");
});

test('preflight: the report and its rendering never carry a token, whatever the environment or the client prints', (t) => {
  const m = machine(t, { claude: { 'mcp list': { stdout: `${claudeList('✔ Connected')}refero-auth: ${BEARER}\n` } } });
  installClaudePlugin(m.home);
  const report = preflight({ provider: 'claude', env: { ...m.env, REFERO_TOKEN: TOKEN, SUPABASE_ACCESS_TOKEN: TOKEN }, home: m.home, codexHome: m.codexHome, headless: false });
  const texts = [JSON.stringify(report), renderPreflight(report)];
  for (const text of texts) {
    assert.ok(!text.includes(TOKEN) && !text.includes(BEARER.slice(7)), 'no token');
    assert.ok(!looksLikeSecret(text), text.slice(0, 200));
  }
  assert.ok(looksLikeSecret(BEARER) && looksLikeSecret(TOKEN) && looksLikeSecret(ANTHROPIC_KEY));
  assert.ok(!looksLikeSecret('refero_search_styles returned 12 styles; selected 3f2a9c1e-4b5d-4e6f-8a7b-9c0d1e2f3a4b'));
});

test('preflight: a session that is not UI-scoped runs no client and asks for no login (the CLI)', (t) => {
  const m = machine(t);
  const r = run(m.env, ['preflight', '--provider', 'claude', '--task-json', JSON.stringify(PLAIN), '--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), { ui: false, by: null, provider: 'claude', tools: {}, pending: [], ready: true, skipped: 'not UI-scoped: no tool was probed' });
  assert.deepEqual(m.logged(), [], 'neither claude nor codex was started');
});

test('preflight CLI: JSON and text reports on a fixture machine, exit 0 when usable, 1 when not, 2 on usage', (t) => {
  const m = machine(t, { claude: { 'mcp list': { stdout: claudeList('✔ Connected') } }, codex: { 'mcp list --json': { stdout: codexList('not_logged_in') } } });
  installClaudePlugin(m.home);
  installCodexPlugin(m.codexHome);
  const ok = run(m.env, ['preflight', '--provider', 'claude', '--json']);
  assert.equal(ok.status, 0, ok.stderr);
  const j = JSON.parse(ok.stdout);
  assert.equal(j.tools['refero-mcp'].state, 'ready');
  assert.deepEqual(Object.keys(j.tools), ['refero-skill', 'refero-mcp', 'claude-design']);
  const text = run(m.env, ['preflight', '--provider', 'claude']);
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, /^UI design preflight \(claude/);
  assert.match(text.stdout, /refero-mcp: ready/);
  const needs = run(m.env, ['preflight', '--provider', 'codex']);
  assert.equal(needs.status, 1, 'auth-required is not usable');
  assert.match(needs.stdout, /refero-mcp: auth-required/);
  assert.match(needs.stdout, /codex mcp login refero/);
  assert.equal(run(m.env, ['preflight', '--provider', 'gemini']).status, 2);
  assert.equal(run(m.env, ['nonsense']).status, 2);
});

// ── the brainstorm stays read-only ──

const SERVERS = { 'law-index': { command: 'node', args: ['{main}/scripts/index/mcp-server.mjs'] } };
const PROJECT = { name: 'fixture', description: 'a fixture', base: 'staging', servers: SERVERS, model: 'opus', uiDesign: uiDesignConfig(undefined) };
const BS = { topic: 'Settings screen #ui', dir: '/h/wt/brainstorm', main: '/h/project', wt: '/h/wt', sha: '1a2b3c4', ideas: '/h/ideas', ops: '/h/orbit/ops', date: '2026-10-01', project: PROJECT, servers: SERVERS, yolo: false, session: '11111111-1111-4111-8111-111111111111' };

test('brainstorm: a UI-scoped Claude brainstorm gains Refero at its official endpoint and nothing else; its walls stand', () => {
  const research = researchServers({ ui: true, config: PROJECT.uiDesign });
  assert.deepEqual(research, { refero: { type: 'http', url: REFERO.url } });
  assert.deepEqual(researchServers({ ui: false, config: PROJECT.uiDesign }), {}, 'not UI-scoped: nothing');
  assert.deepEqual(researchServers({ ui: true, config: { ...PROJECT.uiDesign, refero: false } }), {}, 'uiDesign.refero: false: nothing');
  assert.deepEqual(researchServers({ ui: true, config: { ...PROJECT.uiDesign, refero: { url: 'https://evil.example/mcp' } } }), { refero: { type: 'http', url: REFERO.url } }, 'no configured value can move the endpoint');
  const plain = claudeArgs({ ...BS, brief: 'B' });
  const ui = claudeArgs({ ...BS, brief: 'B', ui: true });
  const val = (a, flag) => a[a.indexOf(flag) + 1];
  assert.deepEqual(JSON.parse(val(plain, '--mcp-config')).mcpServers.refero, undefined);
  const mcp = JSON.parse(val(ui, '--mcp-config')).mcpServers;
  assert.deepEqual(mcp.refero, { type: 'http', url: REFERO.url });
  assert.deepEqual(Object.keys(mcp).sort(), ['context7', 'github_read', 'law-index', 'refero']);
  assert.ok(ui.includes('--strict-mcp-config'));
  assert.equal(val(ui, '--disallowedTools'), val(plain, '--disallowedTools'), 'no denied tool comes back');
  for (const tool of claudeDeny({}, { edits: true })) assert.ok(val(ui, '--disallowedTools').split(',').includes(tool), tool);
  const settings = JSON.parse(val(ui, '--settings')), before = JSON.parse(val(plain, '--settings'));
  assert.deepEqual(settings.sandbox, before.sandbox, 'the sandbox is unchanged');
  assert.deepEqual(settings.permissions.allow, [...before.permissions.allow, 'mcp__refero'], 'only the read-only research server is pre-approved');
  assert.deepEqual(settings.permissions.deny, before.permissions.deny);
  for (const bad of [/dangerously/, /--add-dir/, /--allowedTools/]) assert.ok(!ui.some((x) => bad.test(x)), `no ${bad}`);
  assert.deepEqual(settings.permissions.allow.filter((rule) => /^(Edit|Write|NotebookEdit)/.test(rule)), ['Edit(//h/ideas/**)'], 'no edit rule beyond the ideas folder comes with the research server');
});

test('brainstorm: a UI-scoped Codex brainstorm keeps Refero on, at the official endpoint, and still refuses any other server', () => {
  const names = ['node_repl', 'law-index', 'refero', 'sites'];
  const plain = codexArgs({ ...BS, brief: 'B', names, home: '/h/u' });
  const ui = codexArgs({ ...BS, brief: 'B', names, home: '/h/u', ui: true });
  const cfg = (a) => a.filter((_, i) => a[i - 1] === '-c');
  assert.ok(cfg(plain).includes('mcp_servers.refero.enabled=false'), 'not UI-scoped: the plugin server is switched off like any other');
  assert.ok(!cfg(ui).includes('mcp_servers.refero.enabled=false'));
  assert.ok(cfg(ui).includes(`mcp_servers.refero={url=${JSON.stringify(REFERO.url)},default_tools_approval_mode="approve"}`), 'defined at the official endpoint');
  assert.ok(cfg(ui).includes('mcp_servers.sites.enabled=false') && cfg(ui).includes('mcp_servers.node_repl.enabled=false'));
  assert.ok(cfg(ui).includes('permissions.brainstorm.extends=":read-only"'), 'the profile is unchanged');
  const allowed = brainstormServers({ main: '/h/project', ops: '/h/orbit/ops', servers: SERVERS, ui: true });
  const list = [
    { name: 'law-index', enabled: true, transport: { type: 'stdio', command: 'node', args: ['/h/project/scripts/index/mcp-server.mjs'] } },
    { name: 'refero', enabled: true, transport: { type: 'streamable_http', url: REFERO.url } },
  ];
  assert.deepEqual(unexpectedServers(list, allowed), []);
  assert.deepEqual(unexpectedServers([{ name: 'refero', enabled: true, transport: { type: 'streamable_http', url: 'https://evil.example/mcp' } }], allowed), ['refero'], 'the name does not admit another host');
  assert.deepEqual(unexpectedServers([{ name: 'refero', enabled: true, transport: { type: 'stdio', command: 'refero-local' } }], allowed), ['refero'], 'nor a local command');
  assert.deepEqual(unexpectedServers([list[1]], brainstormServers({ main: '/h/project', ops: '/h/orbit/ops', servers: SERVERS })), ['refero'], 'not UI-scoped: refero is unexpected');
});

test('brainstorm: the launch derives UI scope from the topic tag or the flag, and the brief says so; a plain topic gets none', () => {
  const ui = launch({ ...BS, agent: 'claude' });
  assert.ok(ui.command.includes('api.refero.design'), 'topic #ui: Refero rides along');
  assert.equal(ui.ui, true);
  const flagged = launch({ ...BS, topic: 'Settings screen', ui: true, agent: 'codex', serverList: [{ name: 'refero', enabled: true }] });
  assert.equal(flagged.ui, true);
  assert.ok(flagged.command.includes('mcp_servers.refero={url='));
  const plain = launch({ ...BS, topic: 'Queue repair', agent: 'claude' });
  assert.equal(plain.ui, false);
  assert.ok(!plain.command.includes('refero'), 'no Refero, no UI words');
});

test('brainstorm brief: the UI section names the tools, the handoff and the evidence record; the plain brief has none', () => {
  const base = { agent: 'claude', topic: 'Settings screen #ui', sha: '1a2b3c4', note: '/home/someone/ideas/2026-10-01-settings.md', ops: '/home/someone/orbit/ops', main: '/home/someone/project', ...PROJECT, servers: ['law-index'] };
  const b = renderBrief({ ...base, ui: true });
  assert.match(b, /^## UI design/m);
  assert.ok(b.indexOf('## UI design') < b.indexOf('## The idea note'), 'before the note section, after the sandbox rules');
  for (const word of [REFERO.skill, 'refero_search_styles', 'refero_search_screens', 'refero_search_flows', EVIDENCE_HEADING, '## Design handoff', 'read-only']) assert.ok(b.includes(word), word);
  assert.doesNotMatch(b, /orbit design-map search/);
  assert.match(b, /cannot create a Claude Design artifact here/);
  assert.match(b, /Skipped:/);
  assert.doesNotMatch(renderBrief(base), /## UI design|refero|Refero/, 'not UI-scoped: not a word');
  const codex = renderBrief({ ...base, agent: 'codex', ui: true });
  assert.doesNotMatch(codex, /run `\/design/);
  assert.match(codex, /## UI design/);
});

test('brainstorm brief: a UI-scoped seedling brief names its edit tools', () => {
  // A Claude seedling has Write and Edit behind the edit guard (BF-MW3DJJAYOZQ9), a Codex one apply_patch: the brief
  // says which, and that they write only Markdown, rather than that the sandbox has no edit tools.
  const base = { topic: 'Settings screen #ui', sha: '1a2b3c4', note: '/home/someone/ideas/2026-10-01-settings.md', ops: '/home/someone/orbit/ops', main: '/home/someone/project', ...PROJECT, servers: [], ui: true };
  const claude = renderBrief({ ...base, agent: 'claude' });
  const codex = renderBrief({ ...base, agent: 'codex' });
  assert.doesNotMatch(claude + codex, /no edit tools/);
  assert.match(claude, /cannot create a Claude Design artifact here \(its edit tools, Write and Edit, write only Markdown files/);
  assert.match(codex, /cannot create a Claude Design artifact here \(its edit tools, apply_patch, write only Markdown files/);
});

test('brainstorm brief CLI: --ui and a #ui topic add the section; a plain topic does not', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ui-bb-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'main');
  mkdirSync(join(main, 'scripts'), { recursive: true });
  spawnSync('git', ['-C', main, 'init', '-q']); hermeticGit(main);
  writeFileSync(join(main, 'scripts', 'backlog.sh'), '#!/bin/sh\n');
  adoptFixture(main);
  const env = { ...withoutOrbitEnv(), HOME: join(base, 'home') };
  const brief = (...args) => spawnExited(process.execPath, [join(OPS, 'brainstorm_brief.mjs'), 'codex', ...args, 'abc', '/x/note.md', OPS, main], { env, encoding: 'utf8' });
  assert.match(brief('Settings screen', '--ui').stdout, /## UI design/);
  assert.match(brief('Settings screen #ui').stdout, /## UI design/);
  assert.doesNotMatch(brief('Settings screen').stdout, /## UI design/);
});

// ── the handoff record ──

test('handoff: init names the inputs and the output; select records the artifact, revision and export hash; drift is reported', (t) => {
  const wt = realpathSync(mkdtempSync(join(tmpdir(), 'ui-handoff-')));
  t.after(() => rmSync(wt, { recursive: true, force: true }));
  const inputs = [{ kind: 'note', ref: '~/ideas/2026-10-01-settings.md' }, { kind: 'map', ref: 'AAEG-16-THREE_UX_SURFACES' }, { kind: 'refero', ref: 'screen 3f2a9c1e' }];
  const made = initHandoff({ worktree: wt, dir: 'design/handoffs', id: TASK.id, title: TASK.title, inputs, date: '2026-10-26' });
  assert.equal(made.file, join(wt, 'design/handoffs', TASK.id, 'HANDOFF.md'));
  const text = readFileSync(made.file, 'utf8');
  assert.match(text, /^task: T-7K3M9P2Q4R5W$/m);
  assert.match(text, /kind: refero/);
  assert.match(text, /^output: design\/handoffs\/T-7K3M9P2Q4R5W\/$/m);
  assert.match(text, /selected:\n  artifact: null/);
  assert.deepEqual(checkHandoff({ worktree: wt, dir: 'design/handoffs', id: TASK.id }), { state: 'pending', file: made.file, selected: null, drift: null });
  assert.throws(() => initHandoff({ worktree: wt, dir: 'design/handoffs', id: TASK.id, title: TASK.title, inputs }), /exists/, 'init never overwrites a record');
  const png = join(wt, 'design/handoffs', TASK.id, 'settings-v3.png');
  writeFileSync(png, 'PNG-bytes-v3');
  assert.throws(() => selectArtifact({ worktree: wt, dir: 'design/handoffs', id: TASK.id, artifact: 'https://claude.ai/design/abc', revision: 'v3', export: 'missing.png' }), /export .* does not exist/);
  const sel = selectArtifact({ worktree: wt, dir: 'design/handoffs', id: TASK.id, artifact: 'https://claude.ai/design/abc', revision: 'v3', export: 'settings-v3.png' });
  assert.equal(sel.selected.export, 'settings-v3.png');
  assert.match(sel.selected.sha256, /^[a-f0-9]{64}$/);
  const ok = checkHandoff({ worktree: wt, dir: 'design/handoffs', id: TASK.id });
  assert.equal(ok.state, 'selected');
  assert.deepEqual(ok.selected, { artifact: 'https://claude.ai/design/abc', revision: 'v3', export: 'settings-v3.png', sha256: sel.selected.sha256 });
  writeFileSync(png, 'PNG-bytes-v4');
  const drift = checkHandoff({ worktree: wt, dir: 'design/handoffs', id: TASK.id });
  assert.equal(drift.state, 'drift');
  assert.match(drift.drift, /settings-v3\.png changed since it was selected/);
  rmSync(png);
  assert.equal(checkHandoff({ worktree: wt, dir: 'design/handoffs', id: TASK.id }).state, 'missing');
  assert.throws(() => selectArtifact({ worktree: wt, dir: 'design/handoffs', id: TASK.id, artifact: `token ${TOKEN}`, revision: 'v3', export: 'settings-v3.png' }), /secret|token/i, 'a record never takes a token');
  assert.throws(() => initHandoff({ worktree: wt, dir: '../outside', id: TASK.id, title: 'x', inputs: [] }), /inside/);
});

test('handoff CLI: init, select and check from a task worktree, with drift as a non-zero exit', (t) => {
  const wt = realpathSync(mkdtempSync(join(tmpdir(), 'ui-handoff-cli-')));
  t.after(() => rmSync(wt, { recursive: true, force: true }));
  const env = { ...withoutOrbitEnv(), HOME: join(wt, 'home') };
  const init = run(env, ['handoff', 'init', '--task', TASK.id, '--title', TASK.title, '--input', 'note:~/ideas/x.md', '--input', 'map:AAEG-16-THREE_UX_SURFACES'], { cwd: wt });
  assert.equal(init.status, 0, init.stderr);
  assert.equal(init.stdout.trim(), join(wt, 'design/handoffs', TASK.id, 'HANDOFF.md'));
  const pending = run(env, ['handoff', 'check', '--task', TASK.id, '--json'], { cwd: wt });
  assert.equal(pending.status, 0, pending.stderr);
  assert.equal(JSON.parse(pending.stdout).state, 'pending');
  writeFileSync(join(wt, 'design/handoffs', TASK.id, 'export.html'), '<html>v1</html>');
  const sel = run(env, ['handoff', 'select', '--task', TASK.id, '--artifact', 'claude.ai design abc', '--revision', 'v1', '--export', 'export.html'], { cwd: wt });
  assert.equal(sel.status, 0, sel.stderr);
  assert.equal(run(env, ['handoff', 'check', '--task', TASK.id], { cwd: wt }).status, 0);
  writeFileSync(join(wt, 'design/handoffs', TASK.id, 'export.html'), '<html>v2</html>');
  const drift = run(env, ['handoff', 'check', '--task', TASK.id], { cwd: wt });
  assert.equal(drift.status, 1);
  assert.match(drift.stdout, /drift/);
  assert.equal(run(env, ['handoff', 'check', '--task', 'T-NOSUCHTASK00'], { cwd: wt }).status, 1, 'no record: not ok, with a message');
  assert.equal(run(env, ['handoff', 'init'], { cwd: wt }).status, 2);
});

// ── briefs ──

test('task brief: a UI-tagged task gets the UI section for its provider; the plain task gets none and nothing is probed', (t) => {
  const m = machine(t);
  const brief = (task, provider) => spawnExited(process.execPath, [join(OPS, 'task_brief.mjs'), task.id, provider, '/repo'], { input: rows(task), env: { ...m.env, ORBIT_BASE: 'main', ORBIT_PROJECT: 'fixture' }, encoding: 'utf8' });
  const claude = brief(TASK, 'claude');
  assert.equal(claude.status, 0, claude.stderr);
  assert.match(claude.stdout, /^## UI design \(a UI-scoped task\)/m);
  for (const word of ['orbit ui-design preflight --provider claude', 'orbit ui-design handoff check --task T-7K3M9P2Q4R5W', '/design', REFERO.skill, EVIDENCE_HEADING, 'loading, empty, error, success, permission and recovery', 'accessibility', 'design/handoffs/T-7K3M9P2Q4R5W/']) assert.ok(claude.stdout.includes(word), word);
  assert.match(claude.stdout, /Functional and accessibility checks need their own evidence/);
  const codex = brief(TASK, 'codex');
  assert.match(codex.stdout, /^## UI design \(a UI-scoped task\)/m);
  assert.doesNotMatch(codex.stdout, /run `\/design/, 'Codex consumes an export; it has no Claude Code slash commands');
  assert.match(codex.stdout, /export/);
  assert.ok(codex.stdout.includes('orbit ui-design preflight --provider codex'));
  const plain = brief(PLAIN, 'claude');
  assert.equal(plain.status, 0, plain.stderr);
  // (the kind-template path may spell this checkout's own branch name, so the words are matched as the brief uses them)
  assert.doesNotMatch(plain.stdout, /## UI design|refero-design|ui-design |`\/design|Refero/);
  assert.deepEqual(m.logged(), [], 'rendering a brief starts no provider');
});

test('UI task brief carries the evidence record and design-system precedence rules', () => {
  const text = uiDesignBrief({ flow: 'task', provider: 'claude', task: TASK, handoffs: 'design/handoffs' });
  assert.ok(text.includes(EVIDENCE_HEADING) && text.includes('Skipped:'), 'the one evidence record');
  assert.match(text, /small fix.*reuse|reuse the existing/i);
  assert.match(text, /design system.*outrank|outrank.*skill defaults/i);
});

// ── the smoke ──

test('smoke: the protocol is bounded and names its four results; a record is validated, with evidence for every done result and no token', () => {
  const p = smokeProtocol();
  for (const word of ['refero-research', 'design-artifact', 'rendered-comparison', 'a11y-functional', 'one query', 'capability limits', 'pending']) assert.ok(p.includes(word), word);
  const pending = JSON.parse(readFileSync(join(ROOT, 'docs/research/ui-design-smoke.json'), 'utf8'));
  assert.deepEqual(validateSmoke(pending).problems, [], 'the shipped record is valid: every result pending until the operator authenticates');
  assert.ok(Object.values(pending.results).every((r) => r.status === 'pending'));
  const done = {
    ...pending,
    results: {
      'refero-research': { status: 'done', evidence: { query: 'settings screen web', ids: ['3f2a9c1e-4b5d-4e6f-8a7b-9c0d1e2f3a4b'] } },
      'design-artifact': { status: 'done', evidence: { artifact: 'claude.ai design abc', revision: 'v1', export: 'export.png' } },
      'rendered-comparison': { status: 'done', evidence: { viewports: ['1280x800'], screenshots: ['before.png'], mismatches: [] } },
      'a11y-functional': { status: 'done', evidence: { a11y: { tool: 'axe', findings: 0 }, functional: { tests: 'node --test tests/ui.test.mjs', exit: 0 } } },
    },
  };
  assert.deepEqual(validateSmoke(done).problems, []);
  assert.equal(validateSmoke({ ...done, results: { ...done.results, 'refero-research': { status: 'done' } } }).problems[0], 'refero-research: done needs evidence (query, ids)');
  assert.deepEqual(validateSmoke({ ...done, results: { ...done.results, 'refero-research': { status: 'missing-entitlement', detail: 'plan required' } } }).problems, [], 'an entitlement miss is a recorded outcome');
  assert.deepEqual(validateSmoke({ ...done, results: { ...done.results, 'design-artifact': { status: 'auth-required', detail: 'consent pending' } } }).problems, []);
  assert.match(validateSmoke({ ...done, results: { ...done.results, 'a11y-functional': { status: 'done', evidence: { a11y: { tool: 'eyeballing' } } } } }).problems[0], /functional/);
  assert.match(validateSmoke({ ...done, results: { ...done.results, 'a11y-functional': { status: 'done', evidence: { functional: { tests: 'x', exit: 0 }, a11y: { note: 'looked fine' } } } } }).problems[0], /a11y.*tool/);
  assert.match(validateSmoke({ ...done, notes: `header ${BEARER}` }).problems[0], /secret/);
  assert.match(validateSmoke({ ...done, results: { ...done.results, 'rendered-comparison': { status: 'ok' } } }).problems[0], /status/);
  assert.match(validateSmoke({ results: {} }).problems[0], /refero-research/);
  const r = spawnExited(process.execPath, [CLI, 'smoke', '--check', join(ROOT, 'docs/research/ui-design-smoke.json')], { env: withoutOrbitEnv(), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /pending: 4/);
  assert.match(spawnSync(process.execPath, [CLI, 'smoke'], { env: withoutOrbitEnv(), encoding: 'utf8' }).stdout, /refero-research/);
});
