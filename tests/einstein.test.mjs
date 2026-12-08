import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { endPids, ownedProcesses } from './helpers/owned-processes.mjs';
import { readPidFile } from './helpers/pid-file.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { switchFile } from '../plugin/lib/autonomy.mjs';
import { validate, resolveConfig } from '../plugin/lib/config.mjs';
import { fixtureActivation } from './helpers/practical-router.mjs';
import { POLICY_VERSION } from '../lib/router/profiles.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { brainstormServers, unexpectedServers } from '../ops/brainstorm.mjs';
import { POLICY_STUB, permissionsBlock, promptInput } from './helpers/codex-policy-stub.mjs';
import { createHandler, serverOptions, turnArgs } from '../ops/socrates_mcp.mjs';
import { einsteinLaunch } from '../ops/einstein.mjs';
import { claudeToolCall, NO_CLAUDE_SANDBOX } from './helpers/seedling-sandbox.mjs';

const orbit = resolve('bin/orbit');
function fixture(t, { provider = 'claude', yolo = false, mode = 'none', agentMinutes = 1, einstein = {} } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'einstein-')));
  const track = ownedProcesses(t, root);
  const main = join(root, 'repo'), home = join(root, 'home'), bin = join(root, 'bin'), ideas = join(root, 'ideas'), state = join(main, '.orbit');
  for (const d of [main, home, bin]) mkdirSync(d);
  spawnSync('git', ['init', '-q', main]); hermeticGit(main);
  adoptFixture(main, { backlog: false, chain: false, adapter: false, extra: { paths: { ideas, worktrees: join(root, 'wt') }, einstein: { provider, budgetUsd: 3, agentMinutes, ...einstein }, yolo: {} } });
  const env = { ...withoutOrbitEnv(), HOME: home, CODEX_HOME: join(home, '.codex'), CLAUDE_CONFIG_DIR: join(home, '.claude'), PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, ORBIT_IDEAS: ideas, ORBIT_STATE_DIR: state, CALLS: join(root, 'calls.jsonl'), MODE: mode }; // path-allow: git, bash and node run the scratch orbit command with stubbed providers
  for (const key of Object.keys(env)) if (key.startsWith('CHAIN_')) delete env[key];
  if (yolo) { mkdirSync(dirname(switchFile(env)), { recursive: true }); writeFileSync(switchFile(env), JSON.stringify({ [main]: { since: '2026-01-01T00:00:00Z' } })); }
  const script = (name, body) => writeFileSync(join(bin, name), `#!${process.execPath}\n${body}`, { mode: 0o755 });
  // A stub that stays up publishes its pid by rename, so the test's teardown never reads a prefix of it as a pid.
  const announce = suffix => `fs.writeFileSync(process.env.CALLS+'${suffix}.next', String(process.pid)); fs.renameSync(process.env.CALLS+'${suffix}.next', process.env.CALLS+'${suffix}');`;
  script('orbit', `const fs=require('fs'); if(process.env.PREFLIGHT==='headroom') { ${announce('.preflight-pid')} process.on('SIGTERM',()=>{}); setInterval(()=>{},1000); } else { require('fs').appendFileSync(process.env.CALLS, JSON.stringify({ tool: 'headroom', argv: process.argv.slice(2) })+'\\n'); console.log(JSON.stringify({block: process.env.BLOCK ? [{detail:'quota exhausted'}] : [],warn:[]})); process.exit(process.env.BLOCK ? 1 : 0); }`);
  // codex debug prompt-input: the profile its own words name, as the real CLI reports when nothing replaces it
  // POLICY_REPLACED: Codex reports a read-only sandbox instead (a user config, or a release that changes precedence).
  const agent = `const fs=require('fs'), args=process.argv.slice(2);
if(args.includes('prompt-input') && process.env.POLICY_REPLACED) { process.stdout.write(${JSON.stringify(promptInput(permissionsBlock({ sandbox: 'read-only' })))}); process.exit(0); }
${POLICY_STUB}
if(args.includes('mcp') && process.env.PREFLIGHT==='inventory') { ${announce('.preflight-pid')} process.on('SIGTERM',()=>{}); setInterval(()=>{},1000); }
else if(args.includes('mcp')) { console.log(JSON.stringify(process.env.BAD_MCP ? [{name:'rogue',enabled:true,transport:{command:'rogue'}}] : [])); process.exit(0); }
if(!args.includes('mcp')) fs.appendFileSync(process.env.CALLS, JSON.stringify({tool:require('path').basename(process.argv[1]),argv:args,tokens:['GH_TOKEN','GITHUB_TOKEN','SUPABASE_ACCESS_TOKEN'].filter(k=>process.env[k])})+'\\n');
if(!args.includes('mcp')) {
const brief=args.at(-1), dir=brief.match(/^Run folder: (.+)$/m)[1], id=brief.match(/^Run: (.+)$/m)[1];
if(process.env.MODE==='hang') { ${announce('.pid')} process.on('SIGTERM',()=>{}); setInterval(()=>{},1000); }
else if(process.env.MODE==='failed') { console.error('agent failed'); process.exit(7); }
else {
 const header='---\\nrun: '+id+'\\nlenses: [verification-gaps]\\nwhy: Sparse recent coverage\\n---\\n# Proposals\\n## Scan\\nChecked history.\\n## Problems\\n';
 const body=process.env.MODE==='proposals' ? '\\x60\\x60\\x60yaml\\n- id: P1\\n  title: Missing check\\n  lens: verification-gaps\\n  family: verification\\n  statement: Observed in tests/check.mjs\\n  hypothesis: Missing input\\n  test_result: Trace confirms\\n  impact: One check\\n  confidence: high, direct\\n  rank: 1\\n  solutions: []\\n  verdict: "solution unknown: investigate"\\n\\x60\\x60\\x60\\n' : 'No recommendations\\n';
 if(process.env.NOTES) fs.writeFileSync(dir+'/SHORTLIST.md','# Shortlist\\n');
 if(process.env.MODE!=='missing') fs.writeFileSync(dir+'/PROPOSALS.md', header+body+'## Refutations\\nNone.\\n## Socrates\\nReviewed once.\\n');
 console.log(JSON.stringify(require('path').basename(process.argv[1])==='claude' ? {subtype:process.env.MODE==='budget'?'error_max_budget_usd':'success',result:'done',total_cost_usd:0.25} : {type:'item.completed',item:{type:'agent_message',text:'done'}}));
 if(process.env.MODE==='budget') process.exit(1);
}
}`;
  script('claude', agent); script('codex', agent);
  const run = (args = [], extra = {}) => spawnExited(orbit, ['einstein', 'run', ...args], { cwd: main, env: { ...env, ...extra }, encoding: 'utf8', timeout: 15000 });
  const rows = () => readFileSync(join(state, 'einstein', 'runs.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  const calls = () => existsSync(env.CALLS) ? readFileSync(env.CALLS, 'utf8').trim().split('\n').map(JSON.parse) : []; // safety-allow: read after run returns (spawnSync) or after the child has closed
  return { root, main, home, ideas, state, env, run, rows, calls, track };
}

for (const provider of ['claude', 'codex']) for (const yolo of [false, true]) {
  test(`dry-run preserves the ${provider} sandbox with yolo ${yolo}`, t => {
    const f = fixture(t, { provider, yolo });
    const before = readdirSync(f.root, { recursive: true });
    const r = f.run(['--lens', 'verification-gaps', '--dry-run']);
    assert.equal(r.status, 0, r.stderr);
    const launch = JSON.parse(r.stdout), args = launch.argv;
    assert.equal(launch.provider, provider); assert.equal(launch.cwd, f.main);
    assert.match(args.at(-1), /portable SKILL\.md skill candidate only when 3 or more distinct runs/);
    assert.match(args.at(-1), /never author or install a skill or edit plugin\/skills\//);
    assert.deepEqual(readdirSync(f.root, { recursive: true }), before); assert.deepEqual(f.calls(), []);
    assert.match(launch.runDir, /einstein\/\d{4}-\d{2}-\d{2}-verification-gaps-/);
    if (provider === 'claude') {
      assert.ok(args.includes('-p')); assert.ok(args.includes('--strict-mcp-config'));
      assert.equal(args[args.indexOf('--max-budget-usd') + 1], '3');
      assert.match(args[args.indexOf('--session-id') + 1], /^[0-9a-f-]{36}$/);
      const settings = JSON.parse(args[args.indexOf('--settings') + 1]);
      assert.equal(settings.sandbox.enabled, true); assert.equal(settings.sandbox.failIfUnavailable, true);
      assert.equal(settings.sandbox.allowUnsandboxedCommands, false);
      assert.deepEqual(settings.sandbox.filesystem.allowWrite, [launch.runDir]);
      assert.ok(settings.sandbox.filesystem.denyWrite.includes(f.main));
      const hooks = settings.hooks.PreToolUse.filter(h => h.matcher.startsWith('Edit|Write'));
      assert.equal(hooks.length, 1, 'one edit guard');
      assert.ok(hooks[0].hooks[0].command.endsWith(`edit-guard --allow ${launch.runDir} || exit 2`), 'the run folder alone');
      assert.deepEqual(settings.permissions.allow.filter(r => /^(Edit|Write)\(/.test(r)), [`Edit(/${launch.runDir}/**)`, `Write(/${launch.runDir}/**)`], 'each edit rule once');
      const denies = args[args.indexOf('--disallowedTools') + 1].split(',');
      assert.ok(denies.includes('EnterWorktree')); assert.ok(!denies.includes('Write')); assert.ok(!denies.includes('Edit'));
      assert.equal(args.includes('--dangerously-skip-permissions'), yolo);
    } else {
      assert.equal(args[0], 'exec'); assert.ok(args.includes('--json'));
      assert.ok(args.includes('permissions.brainstorm.extends=":read-only"'));
      assert.ok(args.includes('permissions.brainstorm.network.enabled=true'));
      assert.ok(args.some(a => a.startsWith('permissions.brainstorm.filesystem=') && a.includes(JSON.stringify(launch.runDir)+'="write"')));
      assert.ok(args.includes('approval_policy="never"')); assert.ok(args.includes('multi_agent'));
      assert.ok(!args.includes('-s')); assert.ok(!args.includes('--max-budget-usd'));
      assert.equal(launch.timeoutMs, 60000);
    }
  });
}

for (const provider of ['claude', 'codex']) for (const mode of ['none', 'proposals', 'failed', 'missing']) {
  test(`${provider} records ${mode} exactly once and releases the lock`, t => {
    const f = fixture(t, { provider, mode }); const r = f.run();
    assert.equal(r.status, ['failed', 'missing'].includes(mode) ? 1 : 0, r.stderr);
    const [row] = f.rows(); assert.equal(f.rows().length, 1);
    assert.equal(row.outcome, mode === 'missing' ? 'failed' : mode);
    assert.equal(row.provider, provider); assert.equal(row.proposals, mode === 'proposals' ? 1 : 0);
    assert.equal(row.cost_usd, provider === 'codex' || mode === 'failed' ? null : 0.25);
    assert.ok(row.id && row.started && row.why); assert.ok(Array.isArray(row.lenses));
    assert.ok(!existsSync(join(f.state, 'einstein', 'live.lock')));
    assert.deepEqual(f.calls()[0].argv, ['chain', 'headroom', '--json', '--provider', provider]);
    assert.equal(f.calls().filter(c => c.tool === provider).length, 1);
  });
}

// T-MW1GMTFSD3XN: the investigator's sandbox cannot run socrates.mjs with the other provider's login, so its one
// critique goes through the seedling's host-side review server, bound to the run's SHORTLIST.md.
const optionOf = (args, flag) => args[args.indexOf(flag) + 1];
const dryLaunch = (f) => { const r = f.run(['--dry-run']); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
const claudeSocrates = (launch) => JSON.parse(optionOf(launch.argv, '--mcp-config')).mcpServers.socrates;
const codexSocrates = (launch) => {
  const word = launch.argv.find(a => a.startsWith('mcp_servers.socrates='));
  if (!word) return undefined;
  return { args: JSON.parse(word.match(/args=(\[[^\]]*\])/)[1]), command: JSON.parse(word.match(/command=("[^"]*")/)[1]), word };
};

test('einsteinLaunch for claude carries the socrates server bound to SHORTLIST.md', t => {
  const f = fixture(t), launch = dryLaunch(f), args = launch.argv;
  const server = claudeSocrates(launch);
  assert.ok(server, 'the claude launch defines a socrates MCP server');
  assert.equal(server.type, 'stdio'); assert.equal(server.command, 'node');
  assert.equal(server.args[0], resolve('ops/socrates_mcp.mjs'));
  assert.equal(optionOf(server.args, '--note'), join(launch.runDir, 'SHORTLIST.md'));
  assert.equal(optionOf(server.args, '--ideas'), launch.runDir);
  assert.equal(optionOf(server.args, '--reviewer'), 'codex');
  assert.equal(optionOf(server.args, '--context'), f.main);
  assert.ok(!server.args.includes('--profile'), 'no profile configured: Socrates\' default applies');
  // dontAsk refuses any tool without an allow rule: the review tool must be pre-approved and never denied.
  assert.equal(optionOf(args, '--permission-mode'), 'dontAsk');
  const settings = JSON.parse(optionOf(args, '--settings'));
  assert.ok(settings.permissions.allow.includes('mcp__socrates'), 'the review tool runs without a prompt');
  assert.ok(!settings.permissions.deny.some(r => r.startsWith('mcp__socrates')));
  assert.ok(!optionOf(args, '--disallowedTools').split(',').some(r => r.startsWith('mcp__socrates')));
  // The server's own launch options are exactly what socrates_mcp.mjs accepts.
  assert.deepEqual(serverOptions(server.args.slice(1)), { note: join(launch.runDir, 'SHORTLIST.md'), ideas: launch.runDir, reviewer: 'codex', context: f.main, profile: null });
});

test('einsteinLaunch for codex carries the socrates server with reviewer claude', t => {
  const f = fixture(t, { provider: 'codex' }), launch = dryLaunch(f);
  const server = codexSocrates(launch);
  assert.ok(server, 'the codex launch defines a socrates MCP server');
  assert.equal(server.command, 'node'); assert.equal(server.args[0], resolve('ops/socrates_mcp.mjs'));
  assert.equal(optionOf(server.args, '--note'), join(launch.runDir, 'SHORTLIST.md'));
  assert.equal(optionOf(server.args, '--ideas'), launch.runDir);
  assert.equal(optionOf(server.args, '--reviewer'), 'claude');
  assert.equal(optionOf(server.args, '--context'), f.main);
  assert.match(server.word, /default_tools_approval_mode="approve"/);
  assert.match(server.word, /tool_timeout_sec=1500/, 'the long review timeout, not Codex\'s 60 s default');
  // The run's MCP inventory check accepts exactly this server, and still refuses a stand-in at another path.
  const allowed = brainstormServers({ main: f.main });
  const listed = { name: 'socrates', enabled: true, transport: { command: server.command, args: server.args } };
  assert.deepEqual(unexpectedServers([listed], allowed), []);
  assert.deepEqual(unexpectedServers([{ ...listed, transport: { command: 'node', args: ['/elsewhere/socrates_mcp.mjs'] } }], allowed), ['socrates']);
});

test('the routed codex run starts with the socrates server in its effective inventory', t => {
  const f = routedEinstein(t), r = f.run(['--scheduled']);
  assert.equal(r.status, 0, r.stderr);
  const socrates = f.calls().filter(c => c.tool === 'exec-config').at(-1).config.mcp_servers.socrates;
  assert.ok(socrates, 'the inventory check let the socrates server through');
  assert.equal(socrates.args[socrates.args.indexOf('--reviewer') + 1], 'claude');
  assert.equal(socrates.tool_timeout_sec, 1500);
});

test('a configured einstein.socratesProfile reaches the review turn', async t => {
  for (const provider of ['claude', 'codex']) {
    const f = fixture(t, { provider, einstein: { socratesProfile: 'precise' } }), launch = dryLaunch(f);
    const server = provider === 'claude' ? claudeSocrates(launch) : codexSocrates(launch);
    assert.equal(optionOf(server.args, '--profile'), 'precise', `${provider}: the server is launched with the profile`);
    // The server hands that profile to its socrates.mjs turn; the tool's own argument stays file alone.
    const options = serverOptions(server.args.slice(1));
    assert.equal(options.profile, 'precise');
    mkdirSync(launch.runDir, { recursive: true });
    const shortlist = join(launch.runDir, 'SHORTLIST.md'); writeFileSync(shortlist, '# Shortlist\n');
    const critique = join(launch.runDir, 'SHORTLIST.socrates-x.md'); writeFileSync(critique, 'A critique.\n');
    const turns = [];
    const handle = createHandler({ ...options, turn: async (turn) => { turns.push(turn); return { code: 0, out: `${critique}\n`, err: '' }; } });
    await handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
    const refused = await handle({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'review', arguments: { file: shortlist, profile: 'other' } } });
    assert.equal(refused.result.isError, true, 'a profile is never a tool argument');
    const done = await handle({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'review', arguments: { file: shortlist } } });
    assert.equal(done.result.isError, false, done.result.content[0].text);
    assert.equal(turns.length, 1); assert.equal(turns[0].profile, 'precise');
    const argv = turnArgs(turns[0]);
    assert.equal(optionOf(argv, '--profile'), 'precise'); assert.equal(optionOf(argv, '--reviewer'), provider === 'claude' ? 'codex' : 'claude');
    assert.ok(argv.includes('--deny-credentials'));
  }
  // With none configured, the turn passes no --profile, so Socrates' own default applies.
  const plain = turnArgs({ file: '/ideas/run/SHORTLIST.md', reviewer: 'codex', context: '/repo', profile: null });
  assert.ok(!plain.includes('--profile'));
});

// BF-MW3DJJNCI3M5: the agent starts the GitHub door with its own environment, so a run that deleted gh's token
// variables from the agent left the door without a login on a machine whose only one is GH_TOKEN. The agent keeps
// them; its shells still lose them (Claude's sandbox.credentials, Codex's shell_environment_policy.exclude).
for (const provider of ['claude', 'codex']) test(`einstein run keeps the door login or has no door: ${provider}`, t => {
  const f = fixture(t, { provider });
  const r = f.run([], { GH_TOKEN: 'gh-fixture-value', GITHUB_TOKEN: 'github-fixture-value', SUPABASE_ACCESS_TOKEN: 'supabase-fixture-value' });
  assert.equal(r.status, 0, r.stderr);
  const [agent] = f.calls().filter(c => c.tool === provider), args = agent.argv;
  const door = provider === 'claude'
    ? JSON.parse(optionOf(args, '--mcp-config')).mcpServers.github_read
    : args.find(a => a.startsWith('mcp_servers.github_read='));
  assert.ok(door, 'the run has the door');
  assert.deepEqual(agent.tokens, ['GH_TOKEN', 'GITHUB_TOKEN'], 'so the agent that starts it keeps its login, and no other credential');
  if (provider === 'claude') {
    const denied = JSON.parse(optionOf(args, '--settings')).sandbox.credentials.envVars.filter(v => v.mode === 'deny').map(v => v.name);
    for (const name of ['GH_TOKEN', 'GITHUB_TOKEN', 'SUPABASE_ACCESS_TOKEN']) assert.ok(denied.includes(name), `${name} stays out of the shell`);
  } else {
    const exclude = JSON.parse(args.find(a => a.startsWith('shell_environment_policy.exclude=')).slice('shell_environment_policy.exclude='.length));
    for (const name of ['GH_TOKEN', 'GITHUB_TOKEN', 'SUPABASE_ACCESS_TOKEN']) assert.ok(exclude.includes(name), `${name} stays out of the shell`);
  }
});

test('blocked headroom and another live run are skipped without launching', t => {
  const f = fixture(t);
  let r = f.run([], { BLOCK: '1' }); assert.equal(r.status, 1); assert.match(f.rows()[0].reason, /quota exhausted/);
  const lock = join(f.state, 'einstein', 'live.lock'); mkdirSync(lock);
  r = f.run(); assert.equal(r.status, 1); assert.match(f.rows()[1].reason, /live|busy/);
  assert.ok(existsSync(lock)); assert.ok(f.calls().every(c => c.tool === 'headroom'));
  assert.deepEqual(f.rows().map(r => r.outcome), ['skipped', 'skipped']);
});

// BF-MW3DJISP8OAW: the run passed no temporary folder (so a here-document in its shell was refused, as a seedling's
// was), and its unattended codex exec had no policy check. It now passes the seedling's shared preflight.
test('einstein codex run has a temporary folder and a policy check', t => {
  const f = fixture(t, { provider: 'codex', mode: 'proposals' }), temp = join(f.root, 'temp'); mkdirSync(temp);
  let r = f.run([], { TMPDIR: temp });
  assert.equal(r.status, 0, r.stderr);
  const [exec] = f.calls().filter(c => c.tool === 'codex'), args = exec.argv;
  const tmp = args.find(a => a.startsWith('shell_environment_policy.set.TMPDIR=')).match(/="(.*)"$/)[1];
  assert.equal(dirname(tmp), temp, 'a folder of its own under the temporary root the run inherited');
  assert.match(tmp, /\/orbit-seedling-[^/]+$/);
  assert.ok(args.includes(`shell_environment_policy.set.TMPPREFIX="${tmp}/zsh"`), 'zsh makes its here-documents there');
  assert.ok(args.some(a => a.startsWith('permissions.brainstorm.filesystem=') && a.includes(`${JSON.stringify(tmp)}="write"`)), 'the profile writes it');
  assert.deepEqual(readdirSync(temp), [], 'and the run removes it when it ends');
  assert.match(r.stdout + r.stderr, /checking the Codex policy/);
  // The policy Codex reports is not the profile: refused before the run, and the folder still goes.
  r = f.run([], { TMPDIR: temp, POLICY_REPLACED: '1' });
  assert.equal(r.status, 1);
  assert.equal(f.rows()[1].outcome, 'failed');
  assert.match(f.rows()[1].reason, /Codex would run this session under sandbox_mode read-only, not the brainstorm permission profile/);
  assert.equal(f.calls().filter(c => c.tool === 'codex').length, 1, 'no second run started');
  assert.deepEqual(readdirSync(temp), [], 'a refused run leaves no folder either');
  // One preflight: the seedling's check is the same function Einstein calls.
  const source = file => readFileSync(resolve(file), 'utf8');
  assert.match(source('ops/einstein.mjs'), /codexPreflight\(\{ config: checked\.inventory, dir: main, env, allowed, network \}\)/);
  assert.match(source('ops/einstein.mjs'), /checkedCodexLaunch\(\{ launch, rebuild: names => buildLaunch\(routed\.env, names\), main, env: routed\.env, signal: cancellation\.signal,\n\s+allowed: brainstormServers\(/);
  assert.match(source('ops/brainstorm.mjs'), /export function checkCodexSeedling\([^)]*\) \{\n  codexPreflight\(/);
});

test('Claude budget exhaustion and an unsafe Codex inventory are recorded', t => {
  const f = fixture(t, { mode: 'budget' }); assert.equal(f.run().status, 1); assert.equal(f.rows()[0].outcome, 'capped');
  const r = f.run(['--provider', 'codex'], { BAD_MCP: '1' }); assert.equal(r.status, 1);
  assert.equal(f.rows()[1].outcome, 'failed'); assert.match(f.rows()[1].reason, /MCP|rogue/);
  assert.ok(!f.calls().some(c => c.tool === 'codex'));
});

// Use the real unattended Router boundary; only the native provider is a stand-in.
function routedEinstein(t, config = '') {
  const f = fixture(t, { provider: 'codex' });
  const { homes } = fixtureActivation(f.main, f.home, { stubs: false, reflection: false });
  const file = join(f.main, '.orbit/config.json');
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), router: { mode: 'automatic', policy: POLICY_VERSION } }));
  mkdirSync(join(f.state, 'einstein'), { recursive: true });
  writeFileSync(join(f.state, 'einstein/schedule.json'), JSON.stringify({ cadence: 'daily' }));
  mkdirSync(f.env.CODEX_HOME, { recursive: true });
  writeFileSync(join(f.env.CODEX_HOME, 'config.toml'), '[mcp_servers.operator_only]\ncommand="operator-tool"\n[mcp_servers.operator_only.env]\nSETTING="value"\n');
  writeFileSync(join(homes.openai, 'config.toml'), config);
  const codex = join(f.root, 'bin/codex');
  const original = readFileSync(codex, 'utf8').split('\n').slice(1).join('\n');
  writeFileSync(codex, `#!${process.execPath}
if (process.argv.includes('--version')) { console.log('fixture'); process.exit(0); }
{
  const fs = require('fs'), args = process.argv.slice(2), home = process.env.CODEX_HOME;
  const toml = require(${JSON.stringify(resolve('node_modules/@iarna/toml'))});
  const path = home + '/config.toml';
  const config = fs.existsSync(path) ? toml.parse(fs.readFileSync(path, 'utf8')) : {};
  const merge = (a, b) => { for (const [k, v] of Object.entries(b)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) merge(a[k] ??= {}, v); else a[k] = v;
  } };
  for (let i = 0; i < args.length; i++) if (args[i] === '-c') merge(config, toml.parse(args[++i]));
  fs.appendFileSync(process.env.CALLS, JSON.stringify({tool: args.includes('mcp') ? 'inventory' : args.includes('prompt-input') ? 'policy' : 'exec-config', home, config, argv: args})+'\\n');
  for (const server of Object.values(config.mcp_servers ?? {})) {
    if (!!server.command === !!server.url) { console.error('invalid transport'); process.exit(2); }
  }
  if (args.includes('mcp')) {
    if (process.env.FAIL_WORKER_INVENTORY && home === ${JSON.stringify(homes.openai)}) { console.error('worker inventory failed'); process.exit(3); }
    console.log(JSON.stringify(Object.entries(config.mcp_servers ?? {}).map(([name, s]) => ({ name, enabled: s.enabled !== false, transport: s }))));
    process.exit(0);
  }
}
${original}`);
  return { ...f, worker: homes.openai };
}

for (const config of ['', '[mcp_servers.worker_only]\nurl="https://worker.invalid/mcp"\n']) {
  test(`routed Einstein inventories the worker home (${config ? 'URL server' : 'empty config'})`, t => {
    const f = routedEinstein(t, config), r = f.run(['--scheduled']);
    assert.equal(r.status, 0, r.stderr);
    const calls = f.calls().filter(c => ['inventory', 'policy', 'exec-config'].includes(c.tool));
    assert.deepEqual(calls.map(c => c.tool), ['inventory', 'policy', 'inventory', 'exec-config'], 'discover, then the shared preflight, then the run');
    assert.deepEqual(calls.map(c => c.home), [f.worker, f.worker, f.worker, f.worker]);
    const effective = calls.at(-1).config.mcp_servers;
    assert.equal(effective.operator_only, undefined, 'operator config never becomes a worker override');
    if (config) {
      assert.equal(effective.worker_only.enabled, false);
      assert.equal(effective.worker_only.url, 'https://worker.invalid/mcp');
      assert.equal(effective.worker_only.command, undefined, 'URL transport is preserved');
    }
    const args = calls.at(-1).argv;
    assert.match(args[args.indexOf('-m') + 1], /^gpt-/, 'routing model survives rebuilding config');
    assert.ok(args.includes('permissions.brainstorm.extends=":read-only"'));
  });
}

test('routed Einstein refuses a failed worker inventory before exec', t => {
  const f = routedEinstein(t), r = f.run(['--scheduled'], { FAIL_WORKER_INVENTORY: '1' });
  assert.equal(r.status, 1, r.stderr);
  assert.match(f.rows()[0].reason, /codex mcp list failed: worker inventory failed/);
  assert.ok(f.calls().some(c => c.tool === 'inventory' && c.home === f.worker));
  assert.ok(!f.calls().some(c => ['exec-config', 'codex'].includes(c.tool)));
  assert.ok(!existsSync(join(f.state, 'einstein/live.lock')));
});

test('Codex time cap terminates a process that ignores SIGTERM', t => {
  const f = fixture(t, { provider: 'codex', mode: 'hang', agentMinutes: 0.1 });
  const r = f.run(); assert.equal(r.status, 1, r.stderr); assert.equal(f.rows()[0].outcome, 'capped');
  assert.equal(f.rows()[0].cost_usd, null); assert.match(f.rows()[0].reason, /time limit/);
  const pid = readPidFile(f.env.CALLS+'.pid');
  assert.notEqual(pid, null, 'the capped agent published a valid pid');
  assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
});

test('a concurrent invocation cannot launch while the first agent is running', async t => {
  const f = fixture(t, { provider: 'codex', mode: 'hang', agentMinutes: 1 });
  const child = spawn(orbit, ['einstein', 'run'], { cwd: f.main, env: f.env, stdio: 'ignore' });
  const closed = new Promise(resolve => child.on('close', resolve));
  t.after(() => { if (child.exitCode === null) child.kill('SIGTERM'); });
  for (let n=0; n<750 && !existsSync(f.env.CALLS+'.pid'); n++) await sleep(20);
  assert.ok(existsSync(f.env.CALLS+'.pid'));
  assert.equal(f.run().status, 1); assert.equal(f.rows()[0].outcome, 'skipped');
  child.kill('SIGTERM'); await closed;
  assert.equal(f.rows().length, 2); assert.ok(!existsSync(join(f.state, 'einstein', 'live.lock')));
});

for (const preflight of ['headroom', 'inventory']) test(`interrupted ${preflight} preflight records its outcome and releases the lock`, async t => {
  const f = fixture(t, { provider: 'codex' });
  const child = spawn(orbit, ['einstein', 'run'], { cwd: f.main, env: { ...f.env, PREFLIGHT: preflight }, stdio: 'ignore' });
  const closed = new Promise(resolve => child.on('close', resolve));
  const pidFile = f.env.CALLS+'.preflight-pid';
  t.after(() => {
    if (child.exitCode === null) child.kill('SIGTERM');
    const pid = readPidFile(pidFile); // published by rename; a pid that is not positive never reaches kill
    if (pid !== null) { try { process.kill(pid, 'SIGKILL'); } catch {} }
  });
  for (let n=0; n<750 && !existsSync(pidFile); n++) await sleep(20);
  assert.ok(existsSync(pidFile)); child.kill('SIGTERM'); await closed;
  assert.ok(!existsSync(join(f.state, 'einstein', 'live.lock')));
  assert.equal(f.rows().length, 1); assert.equal(f.rows()[0].outcome, 'capped');
  assert.match(f.rows()[0].reason, /SIGTERM/);
  assert.ok(!f.calls().some(c => c.tool === 'codex'));
});

test('config defaults and invalid Einstein values are validated', () => {
  const base = { orbit: 1, name: 'fixture', branches: { base: 'main', protected: ['main'] } };
  assert.deepEqual(resolveConfig(base, '/repo').einstein, { provider: 'claude', budgetUsd: 5, agentMinutes: 60, socratesProfile: null, maxOpenProposals: 10, replay: { timeoutSeconds: 60, outputBytes: 65536 } });
  for (const value of [[], { provider: 'other' }, { budgetUsd: 0 }, { budgetUsd: '5' }, { agentMinutes: -1 }, { agentMinutes: Infinity }, { socratesProfile: '../escape' }, { typo: true }, { replay: { timeoutSeconds: 0 } }]) assert.ok(validate({ ...base, einstein: value }).some(e => e.startsWith('einstein')));
});

// The run is visible while it lasts: a live-state file the Ops page reads, phase lines and the run folder's notes
// on the terminal, and a Stop that ends only a real Einstein runner.
const view = await import('../ops/einstein_view.mjs');
async function liveRun(t, f, extra = {}) {
  const child = spawn(orbit, ['einstein', 'run'], { cwd: f.main, env: { ...f.env, ...extra }, stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = ''; child.stderr.on('data', d => { stderr += d; });
  const closed = new Promise(resolve => child.on('close', resolve));
  t.after(() => { if (child.exitCode === null) child.kill('SIGKILL'); });
  for (let n = 0; n < 750 && !existsSync(f.env.CALLS + '.pid'); n++) await sleep(20);
  assert.ok(existsSync(f.env.CALLS + '.pid'), 'the agent started');
  return { child, closed, stderr: () => stderr };
}

test('a live run publishes its phase, provider and run folder, and removes it when it ends', async t => {
  const f = fixture(t, { provider: 'codex', mode: 'hang', agentMinutes: 1 });
  const live = join(f.state, 'einstein', 'live.json');
  const run = await liveRun(t, f);
  const state = JSON.parse(readFileSync(live, 'utf8'));
  assert.equal(state.phase, 'investigating'); assert.equal(state.provider, 'codex');
  assert.match(state.id, /^\d{4}-\d{2}-\d{2}-signal-scan-/); assert.ok(existsSync(state.runDir));
  assert.ok(Number.isSafeInteger(state.pid)); process.kill(state.pid, 0);
  assert.ok(Date.parse(state.started) <= Date.now()); assert.deepEqual(state.caps, { budgetUsd: null, agentMinutes: 1 });
  assert.match(run.stderr(), /▸ checking headroom/); assert.match(run.stderr(), /▸ investigating/);
  run.child.kill('SIGTERM'); await run.closed;
  assert.ok(!existsSync(live), 'live state goes with the run'); assert.ok(!existsSync(join(f.state, 'einstein', 'live.lock')));
});

test('a finished run prints its notes and a one-line outcome, and leaves no live state', t => {
  const f = fixture(t, { mode: 'proposals' });
  const r = f.run([], { NOTES: '1' }); assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /SHORTLIST\.md/); assert.match(r.stderr, /PROPOSALS\.md/);
  assert.match(r.stderr, /✓ Einstein · 1 proposal · \$0\.25 · \d+s/);
  assert.ok(!existsSync(join(f.state, 'einstein', 'live.json')));
  const failed = f.run([], { MODE: 'failed' }); assert.equal(failed.status, 1);
  assert.match(failed.stderr, /✗ Einstein · failed · agent exited 7/);
});

test('Stop ends the live runner through its own SIGTERM path and refuses a process that is not one', async t => {
  const f = fixture(t, { provider: 'codex', mode: 'hang', agentMinutes: 1 });
  const env = { ...f.env, ORBIT_MAIN: f.main };
  const run = await liveRun(t, f);
  const stop = spawnExited(process.execPath, [resolve('ops/einstein_view.mjs'), 'stop', '--main', f.main], { env, encoding: 'utf8' });
  assert.equal(stop.status, 0, stop.stderr); assert.match(stop.stdout, /stopping/i);
  await run.closed;
  const [row] = f.rows(); assert.equal(row.outcome, 'capped'); assert.match(row.reason, /SIGTERM/);
  assert.ok(!existsSync(join(f.state, 'einstein', 'live.json')));
  const none = spawnExited(process.execPath, [resolve('ops/einstein_view.mjs'), 'stop', '--main', f.main], { env, encoding: 'utf8' });
  assert.equal(none.status, 1); assert.match(none.stderr, /no live Einstein run/);
  // a live file whose pid is some other process (a reused pid, a hand-written file) is never signalled
  const other = spawn('sleep', ['30']); t.after(() => other.kill('SIGKILL'));
  writeFileSync(join(f.state, 'einstein', 'live.json'), JSON.stringify({ id: 'x', pid: other.pid, started: new Date().toISOString(), provider: 'claude', lenses: [], runDir: f.root, phase: 'investigating' }));
  const refused = spawnExited(process.execPath, [resolve('ops/einstein_view.mjs'), 'stop', '--main', f.main], { env, encoding: 'utf8' });
  assert.equal(refused.status, 1); assert.match(refused.stderr, /not an Einstein run/);
  process.kill(other.pid, 0);
  assert.equal(view.readLive(join(f.state, 'einstein')).stale, true, 'a live file without the runner reads as stale');
});

for (const stage of ['turn', 'headroom', 'inventory', 'closed-output']) test(`a closed terminal (SIGHUP) ends the run, its provider group and its lock: ${stage}`, { timeout: 25000 }, async t => {
  let child;
  t.after(async () => { if (child?.pid) await endPids([child.pid]); });
  const f = fixture(t, { provider: 'codex', mode: 'hang' });
  const track = f.track;
  child = spawn(orbit, ['einstein', 'run'], { cwd: f.main, env: { ...f.env, ...(['turn', 'closed-output'].includes(stage) ? {} : { PREFLIGHT: stage }) }, stdio: stage === 'closed-output' ? ['ignore', 'pipe', 'pipe'] : 'ignore' });
  const closed = new Promise(resolve => child.on('exit', (code, signal) => resolve({ code, signal })));
  const pidFile = f.env.CALLS + (['turn', 'closed-output'].includes(stage) ? '.pid' : '.preflight-pid');
  for (let n = 0; n < 750 && !existsSync(pidFile); n++) await sleep(20);
  const pid = readPidFile(pidFile);
  assert.ok(pid, 'the held provider published its pid');
  track(pid);
  if (stage === 'closed-output') { child.stdout.destroy(); child.stderr.destroy(); }
  child.kill('SIGHUP');
  const exit = await closed;
  assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' }, 'the provider is gone');
  assert.throws(() => process.kill(-pid, 0), { code: 'ESRCH' }, 'the whole provider group is gone');
  assert.deepEqual(exit, { code: 1, signal: null });
  assert.ok(!existsSync(join(f.state, 'einstein', 'live.lock')));
  assert.ok(!existsSync(join(f.state, 'einstein', 'live.json')));
  assert.equal(f.rows().length, 1);
  assert.equal(f.rows()[0].outcome, 'capped');
  assert.match(f.rows()[0].reason, /SIGHUP/);
  assert.equal(f.run([], { MODE: 'none' }).status, 0, 'the next run is not skipped');
});

test('einsteinLaunch pre-approves sandboxed Bash under dontAsk', async t => {
  const f = fixture(t, { provider: 'claude', yolo: false });
  const runDir = join(f.ideas, 'bugbash-run');
  mkdirSync(join(runDir, 'reproducers'), { recursive: true });
  mkdirSync(join(runDir, 'evidence'), { recursive: true });
  const launch = einsteinLaunch({
    provider: 'claude',
    main: f.main,
    runDir,
    worktrees: join(f.root, 'wt'),
    brief: 'Investigate.',
    budgetUsd: 3,
    agentMinutes: 1,
    session: '11111111-1111-4111-8111-111111111111',
    project: { model: null, servers: {} },
    yolo: false,
    env: f.env,
    topic: 'Bugbash',
    review: null,
    open: ['reproducers', 'evidence'],
    network: false,
  });
  assert.ok(!launch.argv.includes('--dangerously-skip-permissions'), 'yolo: false omits --dangerously-skip-permissions');
  assert.equal(optionOf(launch.argv, '--permission-mode'), 'dontAsk');
  const settings = JSON.parse(optionOf(launch.argv, '--settings'));
  assert.ok(settings.permissions.allow.includes('Bash'), 'sandboxed Bash is pre-approved for dontAsk');
  assert.ok(settings.permissions.allow.includes(`Write(/${runDir}/**)`));

  if (!NO_CLAUDE_SANDBOX) {
    const reproducer = join(runDir, 'reproducers', 'probe.test.mjs');
    const escape = join(f.main, 'escape.mjs');
    const writeReproducer = await claudeToolCall({
      tool: 'Bash',
      input: { command: `cat <<'EOF' > ${JSON.stringify(reproducer)}\nimport { spawnSync } from 'node:child_process';\nconsole.log(typeof spawnSync);\nEOF` },
      settings,
      home: f.home,
      cwd: f.main,
      settingSources: 'user',
      userSettings: { permissions: { defaultMode: 'auto' } },
      permissionMode: 'dontAsk',
    });
    assert.ok(existsSync(reproducer), `reproducer written under dontAsk + defaultMode: auto (result: ${writeReproducer})`);
    await claudeToolCall({
      tool: 'Bash',
      input: { command: `touch ${JSON.stringify(escape)}` },
      settings,
      home: f.home,
      cwd: f.main,
      settingSources: 'user',
      userSettings: { permissions: { defaultMode: 'auto' } },
      permissionMode: 'dontAsk',
    });
    assert.ok(!existsSync(escape), 'Seatbelt still blocks writes outside runDir');
  }
});
