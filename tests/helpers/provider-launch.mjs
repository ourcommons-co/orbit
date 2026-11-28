// A real `chain/launch-agent.sh` launch of the fixture plan with a fake `claude`, `codex` or `mirror` binary on PATH
// that records the command line it was given, so the launcher's and monitor's argument lists, environment and events
// can be asserted without a model (tests/run.test.mjs, tests/launch-agent.test.mjs, tests/mirror-workers.test.mjs).
// Hermetic: a fresh fixture project, a temporary HOME, no network. The fake mirror reproduces what mirror 0.1.1's
// exec prints and records (tests/helpers/mirror-fixture.mjs names the provenance); beside it, stub `claude` and
// `codex` only log, so a Mirror launch can assert neither ran.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { stringify } from 'yaml';
import { chainEnv } from './chain-project.mjs';
import { makeProject } from './project.mjs';
import { withoutOrbitEnv } from './ops-fixture.mjs';
import { parsePlan } from '../../chain/plan-check.mjs';
import { pidAlive, readLog } from '../../chain/run.mjs';
import { BEAM_MODEL, recordScript } from './mirror-fixture.mjs';
import { spawnExited } from './child-status.mjs';

const CHAIN = fileURLToPath(new URL('../../chain/', import.meta.url));
const RUN = path.join(CHAIN, 'run.mjs');
export const LAUNCHER = path.join(CHAIN, 'launch-agent.sh');
export const FIXTURE = 'plans/two-unit/PLAN.md';
/** The conversation id the fake mirror assigns (uuid4().hex, as Mirror prints it). */
export const MIRROR_SESSION = 'c3334ad2c1634cf0ba526ac94e72190c';
/** What the fake mirror prints to `--version`: the launch probe records it as cli_version. */
export const MIRROR_VERSION = 'mirror 0.1.1 (fixture)';

// The fake mirror. In exec mode it reads the brief on stdin, logs its call, then as FAKE_MODE says: `complete`
// (prints its session, records the conversation and two usage records, runs the unit's chain duties, answers),
// `answer-only` (session, records, an answer, no chain duties: a turn that ends without closing the unit), `approval`
// (session, then exec's approval refusal, exit 1, no usage record), `malformed-store` (as complete, with a truncated
// usage record beside a good one), `timeout` (session, ack, then a SIGTERM-ignoring descendant holding the output
// pipe), `silent-exit` (exit 0 with no session and no answer).
const mirrorFake = (mode) => `#!/usr/bin/env node
const fs = require('fs'), cp = require('child_process'), path = require('path');
const argv = process.argv.slice(2);
if (argv[0] === '--version') { console.log(${JSON.stringify(MIRROR_VERSION)}); process.exit(0); }
const home = process.env.FAKE_HOME, exec = argv.includes('exec');
const stdin = exec ? fs.readFileSync(0, 'utf8') : '';
const model = argv[argv.indexOf('--model') + 1];
fs.writeFileSync(path.join(home, 'argv.json'), JSON.stringify({ pid: process.pid, args: argv, cwd: process.cwd(), stdin, env: Object.fromEntries(Object.entries(process.env).filter(([k]) => /^(CHAIN_|ORBIT_HEADLESS|CI$|MIRROR_)/.test(k))), key_set: Boolean(argv[argv.indexOf('--api') + 1] === 'reflection' ? process.env.REFLECTION_API_KEY : process.env.OPENROUTER_API_KEY), limit: cp.spawnSync('bash', ['-c', 'ulimit -S -u'], {encoding:'utf8'}).stdout.trim() })); // env-allow: the stand-in provider records the environment it was given
const mode = process.env.FAKE_MODE || 'complete';
if (mode === 'silent-exit') process.exit(0);
if (mode === 'silent-timeout') { setInterval(() => {}, 1000); return; }
if (mode === 'malformed-session') { process.stderr.write('mirror: session invalid\\n'); process.stdout.write('Done.\\n'); process.exit(0); }
const record = (usage) => { ${recordScript({ session: MIRROR_SESSION })} };
if (mode === 'fragmented-session') {
  process.stderr.write('mirror: sess');
  setTimeout(() => process.stderr.write('ion ${MIRROR_SESSION}\\n'), 50);
} else process.stderr.write('mirror: session ${MIRROR_SESSION}\\n');
if (mode === 'approval') { record('none'); process.stderr.write('mirror: tool approval required; rerun interactively to review the action. exec never grants an approval\\n'); process.exit(1); }
if (mode === 'answer-only') { record('known'); process.stdout.write('Done without any chain duty.\\n'); process.exit(0); }
const timer = setInterval(() => {
  if (!fs.existsSync(process.env.CHAIN_SESSION_FILE)) return;
  clearInterval(timer);
  const run = (...args) => { const r = cp.spawnSync(process.execPath, [${JSON.stringify(RUN)}, ...args], {env:process.env,encoding:'utf8'}); if (r.status) { console.error(r.stderr); process.exit(9); } }; // env-allow: the stand-in provider forwards the environment it was given
  run('ack', process.env.CHAIN_RUN_ID, '--goal', 'fake Mirror unit');
  if (mode === 'timeout') {
    // Keep the monitor's pipe open after the provider exits, forcing the adapter's SIGKILL escalation. Publish
    // readiness only after the descendant ignores SIGTERM.
    cp.spawn(process.execPath, ['-e', 'const fs = require("fs"), path = require("path"), home = process.env.FAKE_HOME; process.on("SIGTERM",()=>fs.writeFileSync(path.join(home,"helper.term"),"ignored")); fs.writeFileSync(path.join(home,"helper.pid"),String(process.pid)); setInterval(()=>{},100)'], {stdio:['ignore','inherit','ignore']});
    setInterval(() => {}, 100); return;
  }
  record(mode === 'malformed-store' ? 'malformed' : 'known');
  run('log', process.env.CHAIN_RUN_ID, 'unit-end', '--json', JSON.stringify({unit:1,pr:null,merge_sha:null,closed:[],routed:[],cost_usd:99}));
  run('stop', process.env.CHAIN_RUN_ID, '--unit', '1', '--reason', 'operator');
  process.stdout.write('The unit is done.\\n');
  process.exit(0);
}, 10);
`;
const otherFake = (tool) => `#!/usr/bin/env node
require('fs').appendFileSync(require('path').join(process.env.FAKE_HOME, 'other-calls.log'), JSON.stringify({ tool: '${tool}', argv: process.argv.slice(2) }) + '\\n');
`;
const events = (entries, name) => entries.filter(e => e.event === name);

/**
 * Launch unit 1 of the fixture plan on `provider` through the real launcher, with a fake binary of that name. `mode`
 * shapes the fake Codex: `complete` (acks, logs unit-end and stops), `timeout` (outlives the time cap), `quota`
 * (a usage-limit turn.failed), `no-thread` (exits without thread.started). `engine` replaces the plan's engine
 * block; the default is the provider with its fixture model (and `reasoning_effort: high` for Codex). `config` is
 * merged into the project's committed .orbit/config.json (a `router` block, say); `setup({ root, dir, home })` runs
 * after the run's init and before the launch (to write the run folder's router decision and gates).
 * `expectedStatus` lets a caller inspect an expected launch failure without requiring a provider process.
 */
export function providerLaunch(t, provider, mode = 'complete', { engine = null, mirror: { trust = true, key = true } = {}, config = null, setup = null, task = null, expectedStatus = 0 } = {}) {
  const root = makeProject(), home = mkdtempSync(path.join(tmpdir(), 'chain-provider-home-'));
  t.after(() => { rmSync(root, { recursive: true, force: true }); rmSync(home, { recursive: true, force: true }); });
  const bin = path.join(home, 'bin'); mkdirSync(bin);
  const parsed = parsePlan(readFileSync(path.join(root, FIXTURE), 'utf8'));
  parsed.frontMatter.engine = engine ?? (provider === 'mirror' ? { provider, model: BEAM_MODEL, model_provider: 'openrouter', reasoning_effort: 'high' }
    : { provider, model: provider === 'codex' ? 'gpt-fixture' : 'claude-opus-5-5[1m]', ...(provider === 'codex' ? { reasoning_effort: 'high' } : {}) });
  if (task) parsed.frontMatter.units[0].scope = { tasks: [task] };
  if (mode === 'timeout' || mode === 'silent-timeout') parsed.frontMatter.limits.agent_minutes = 0.1;
  writeFileSync(path.join(root, FIXTURE), `---\n${stringify(parsed.frontMatter)}---\n${parsed.body}`);
  const env = { ...withoutOrbitEnv(chainEnv()), HOME: home, CODEX_HOME: path.join(home, '.codex'), OPS_CODEX_SESSIONS: path.join(home, '.codex', 'sessions'), CLAUDE_CONFIG_DIR: path.join(home, '.claude'),
    PATH: `${bin}${path.delimiter}${process.env.PATH}`, CHAIN_REPO_ROOT: root, CHAIN_RUNS_DIR: path.join(home, 'runs'), FAKE_HOME: home, FAKE_MODE: mode, // path-allow: bash, git and node exercise the launcher with fixture providers
    ...(provider === 'mirror' && key ? { [parsed.frontMatter.engine.model_provider === 'reflection' ? 'REFLECTION_API_KEY' : 'OPENROUTER_API_KEY']: 'fixture-key-not-real' } : {}) };
  const git = (...args) => { const r = spawnExited('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
  if (config) {
    const file = path.join(root, '.orbit', 'config.json');
    writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), ...config }, null, 2)}\n`);
    git('add', file);
  }
  git('add', FIXTURE); git('commit', '-qm', 'provider fixture'); git('remote', 'add', 'origin', root);
  if (provider === 'mirror') {
    // Mirror's consent file: the usage notice accepted, the main checkout trusted by the operator (never by Orbit).
    mkdirSync(path.join(home, '.mirror'), { recursive: true });
    writeFileSync(path.join(home, '.mirror', 'config.json'), JSON.stringify({ usage_warning_acknowledged: true, trusted_directories: trust ? [realpathSync(root)] : [], install_id: 'fixture' }));
    writeFileSync(path.join(bin, 'mirror'), mirrorFake(mode), { mode: 0o755 });
    for (const tool of ['claude', 'codex']) writeFileSync(path.join(bin, tool), otherFake(tool), { mode: 0o755 });
  } else writeFileSync(path.join(bin, provider), `#!/usr/bin/env node
const fs = require('fs'), cp = require('child_process'), path = require('path');
if (process.argv[2] === '--version') { console.log(${JSON.stringify(provider === 'codex' ? 'codex-cli 0.119.0' : '2.1.285 (Claude Code)')}); process.exit(0); }
const home = process.env.FAKE_HOME;
fs.writeFileSync(path.join(home, 'argv.json'), JSON.stringify({ pid: process.pid, args: process.argv.slice(2), cwd: process.cwd(), env: Object.fromEntries(Object.entries(process.env).filter(([k]) => /^(CHAIN_|ORBIT_HEADLESS|CI$|CLAUDE_CODE_|ORBIT_ROUTER_)/.test(k))), codex_home: process.env.CODEX_HOME, limit: cp.spawnSync('bash', ['-c', 'ulimit -S -u'], {encoding:'utf8'}).stdout.trim() })); // env-allow: the stand-in provider records the environment it was given
if (${JSON.stringify(provider)} === 'claude' || process.env.FAKE_MODE === 'no-thread') process.exit(0);
const id = '0199a213-81c0-7800-8aa1-bbab2a035a53';
console.log(JSON.stringify({type:'thread.started', thread_id:id}));
console.error('fake Codex startup diagnostic');
const timer = setInterval(() => {
  if (!fs.existsSync(process.env.CHAIN_SESSION_FILE)) return;
  clearInterval(timer);
  const run = (...args) => { const r = cp.spawnSync(process.execPath, [${JSON.stringify(RUN)}, ...args], {env:process.env,encoding:'utf8'}); if (r.status) { console.error(r.stderr); process.exit(9); } }; // env-allow: the stand-in provider forwards the environment it was given
  run('ack', process.env.CHAIN_RUN_ID, '--goal', 'fake Codex unit');
  if (process.env.FAKE_MODE === 'timeout') {
    // Keep the monitor's pipe open after the provider exits, forcing its SIGKILL
    // escalation. Publish readiness only after the descendant ignores SIGTERM.
    cp.spawn(process.execPath, ['-e', 'const fs = require("fs"), path = require("path"), home = process.env.FAKE_HOME; process.on("SIGTERM",()=>fs.writeFileSync(path.join(home,"helper.term"),"ignored")); fs.writeFileSync(path.join(home,"helper.pid"),String(process.pid)); setInterval(()=>{},100)'], {stdio:['ignore','inherit','ignore']});
    setInterval(() => {}, 100); return;
  }
  if (process.env.FAKE_MODE === 'quota') { console.log(JSON.stringify({type:'turn.failed',error:{message:"You've hit your usage limit. Try again in 2 hours 5 minutes."}})); return; }
  const dir = path.join(process.env.CODEX_HOME, 'sessions', '2026', '10', '08'); fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir, 'rollout-date-'+id+'.jsonl'), JSON.stringify({type:'event_msg',payload:{type:'token_count',info:{total_token_usage:{input_tokens:100,cached_input_tokens:80,output_tokens:10}}}}));
  run('log', process.env.CHAIN_RUN_ID, 'unit-end', '--json', JSON.stringify({unit:1,pr:null,merge_sha:null,closed:[],routed:[],cost_usd:99}));
  run('stop', process.env.CHAIN_RUN_ID, '--unit', '1', '--reason', 'operator');
  console.log(JSON.stringify({type:'turn.completed',usage:{input_tokens:100,cached_input_tokens:80,output_tokens:10}}));
}, 10);
`, { mode: 0o755 });
  const cli = (...args) => spawnExited(process.execPath, [RUN, ...args], { cwd: root, env, encoding: 'utf8' });
  const init = cli('init', FIXTURE, 'provider-run'); assert.equal(init.status, 0, init.stderr);
  const dir = path.join(env.CHAIN_RUNS_DIR, 'provider-run'); writeFileSync(path.join(dir, 'authorisation.md'), 'test grant');
  setup?.({ root, dir, home, env });
  const launched = spawnExited('bash', [LAUNCHER, 'provider-run', '1'], { cwd: root, env, encoding: 'utf8', timeout: 40_000 });
  const otherCalls = () => { try { return readFileSync(path.join(home, 'other-calls.log'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)); } catch { return []; } };
  const argvOf = () => JSON.parse(readFileSync(path.join(home, 'argv.json'), 'utf8'));
  if (mode === 'no-thread') {
    assert.equal(launched.status, 1, launched.stderr);
    assert.match(launched.stderr, /did not publish a thread id/);
    assert.equal(events(readLog(dir), 'agent-launched').length, 0);
    return;
  }
  // A Mirror launch the launcher refused (preflight, or no session published): the caller asserts the reason.
  if (provider === 'mirror' && launched.status !== 0) return { home, root, dir, env, cli, launched, pid: null, argv: existsSync(path.join(home, 'argv.json')) ? argvOf() : null, otherCalls };
  assert.equal(launched.status, expectedStatus, launched.stderr);
  if (expectedStatus !== 0) return { home, root, dir, env, cli, launched, pid: null, argv: existsSync(path.join(home, 'argv.json')) ? argvOf() : null, otherCalls };
  const pid = Number(/pid=(\d+)/.exec(launched.stdout)?.[1]);
  t.after(() => { if (pidAlive(pid)) { try { process.kill(pid); } catch {} } });
  return { home, root, dir, env, cli, launched, pid, argv: argvOf(), otherCalls, relaunch: () => spawnExited('bash', [LAUNCHER, 'provider-run', '1'], { cwd: root, env, encoding: 'utf8', timeout: 40_000 }) };
}
export async function waitExit(pid, isAlive = pidAlive) {
  for (let i = 0; i < 300 && isAlive(pid); i++) await delay(50);
  assert.equal(isAlive(pid), false, 'unit monitor exits with its child');
}

