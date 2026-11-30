// Ops against the Codex CLI 0.159.3 (docs/audits/2026-10-02-codex-cli-0-159-3-assessment.md).
//   1. the 0.159.3 session format: a trimmed, synthetic rollout in that version's shape pins what
//      ops/tab_status.mjs reads from it (session_meta cwd and source, task_started,
//      task_complete and its last_agent_message, turn_aborted, request_user_input calls and their
//      outputs), that the Codex tab status resolves from it, and that a sub-agent rollout of that
//      version (a spawned agent or a guardian reviewer) never counts as the session;
//   2. the shared app-server daemon (Codex 0.157+, on by default as daemon_auto_start): a plain
//      interactive codex runs on it, so the codex process holds no rollout and starts no tool
//      process; the daemon does both for every session it hosts. The live tab also looks among the
//      daemon's rollouts, agent_holds.mjs hands daemon rollouts and tool processes to the codex in
//      their worktree (the rest to the daemon), and the one-agent guard counts the daemon as infra.
// Nothing here reads real Codex sessions: every rollout is synthetic (made-up ids, paths and text),
// written under a temp folder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { agentStatus, codexStatus, daemonRollouts, findCodexRollout, isCodexDaemon, rolloutMeta, watch } from '../ops/tab_status.mjs';
import { collect, format, processLayer } from '../ops/agent_holds.mjs';
import { waitForWatcherReady } from './helpers/watcher-ready.mjs';
import { ownedProcesses } from './helpers/owned-processes.mjs';
import { localePs } from './helpers/locale-ps.mjs';
import { localeLsof, lsofNames } from './helpers/locale-lsof.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const OPS = fileURLToPath(new URL('../ops/', import.meta.url)).replace(/\/$/, '');
const AGENTS_SRC = readFileSync(join(OPS, 'agents.zsh'), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// A trimmed rollout in the Codex CLI 0.159.3 shape (read off a local 0.159.3 rollout's line types and
// keys, no content kept). The base_instructions text is padded so session_meta, as in 0.159.3, is
// longer than the 16 KB head the readers look in: cwd and source come before it.
const PAD = 'Synthetic base instructions. '.repeat(700);
const LINES = {
  meta: String.raw`{"timestamp":"2026-10-01T08:00:00.000Z","ordinal":0,"type":"session_meta","payload":{"creator_user_id":"user-fixture","creator_account_id":"00000000-0000-4000-8000-000000000000","session_id":"01a0f000-0000-7000-8000-000000000001","id":"01a0f000-0000-7000-8000-000000000001","timestamp":"2026-10-01T08:00:00.000Z","cwd":"__CWD__","runtime_workspace_roots":["__CWD__"],"originator":"codex-tui","cli_version":"0.159.3","source":"vscode","thread_source":"user","model_provider":"openai","base_instructions":{"text":"__PAD__"},"history_mode":"paginated","context_window":{"window_id":"fixture-window-1"}}}`,
  sub: String.raw`{"timestamp":"2026-10-01T08:05:00.000Z","ordinal":0,"type":"session_meta","payload":{"creator_user_id":"user-fixture","creator_account_id":"00000000-0000-4000-8000-000000000000","session_id":"01a0f000-0000-7000-8000-000000000001","id":"01a0f000-0000-7000-8000-000000000002","parent_thread_id":"01a0f000-0000-7000-8000-000000000001","timestamp":"2026-10-01T08:05:00.000Z","cwd":"__CWD__","runtime_workspace_roots":["__CWD__"],"originator":"codex-tui","cli_version":"0.159.3","source":{"subagent":{"thread_spawn":{"parent_thread_id":"01a0f000-0000-7000-8000-000000000001","depth":1,"agent_path":"/root/fixture_review","agent_nickname":"Noether","agent_role":"default"}}},"thread_source":"user","agent_nickname":"Noether","agent_role":"default","agent_path":"/root/fixture_review","model_provider":"openai","base_instructions":{"text":"__PAD__"},"history_mode":"paginated","multi_agent_version":"v1","context_window":{"window_id":"fixture-window-2"}}}`,
  guardian: String.raw`{"timestamp":"2026-10-01T08:06:00.000Z","ordinal":0,"type":"session_meta","payload":{"creator_user_id":"user-fixture","creator_account_id":"00000000-0000-4000-8000-000000000000","session_id":"01a0f000-0000-7000-8000-000000000001","id":"01a0f000-0000-7000-8000-000000000003","parent_thread_id":"01a0f000-0000-7000-8000-000000000001","timestamp":"2026-10-01T08:06:00.000Z","cwd":"__CWD__","runtime_workspace_roots":["__CWD__"],"originator":"codex-tui","cli_version":"0.159.3","source":{"subagent":{"other":"guardian"}},"thread_source":"guardian_review","model_provider":"openai","base_instructions":{"text":"__PAD__"},"history_mode":"paginated","subagent_history_start_ordinal":2,"multi_agent_version":"disabled","context_window":{"window_id":"fixture-window-3"}}}`,
  settings: String.raw`{"timestamp":"2026-10-01T08:00:00.100Z","ordinal":1,"type":"event_msg","payload":{"type":"thread_settings_applied","thread_id":"01a0f000-0000-7000-8000-000000000001","thread_settings":{"approval_policy":"on-request","approvals_reviewer":"user","cwd":"__CWD__","collaboration_mode":{"mode":"default"}}}}`,
  started: String.raw`{"timestamp":"2026-10-01T08:00:01.000Z","ordinal":2,"type":"event_msg","payload":{"type":"task_started","turn_id":"turn-1","root_turn_id":"turn-1","started_at":1790841601,"model_context_window":258400,"collaboration_mode_kind":"default"}}`,
  context: String.raw`{"timestamp":"2026-10-01T08:00:01.100Z","ordinal":3,"type":"turn_context","payload":{"turn_id":"turn-1","root_turn_id":"turn-1","cwd":"__CWD__","workspace_roots":["__CWD__"],"approval_policy":"on-request","approvals_reviewer":"user","sandbox_policy":{"type":"workspace-write"},"model":"fixture-model","collaboration_mode":{"mode":"default"},"multi_agent_version":"v1","effort":"high"}}`,
  user: String.raw`{"timestamp":"2026-10-01T08:00:01.200Z","ordinal":4,"type":"response_item","payload":{"type":"message","id":"msg-1","role":"user","content":[{"type":"input_text","text":"Fixture prompt."}]},"metadata":{"client_authored":true}}`,
  exec: String.raw`{"timestamp":"2026-10-01T08:00:02.000Z","ordinal":5,"type":"response_item","payload":{"type":"custom_tool_call","id":"ctc-1","status":"completed","call_id":"call-exec-1","name":"exec","input":"const r = await tools.exec_command({\"cmd\":\"git status\",\"workdir\":\"__OTHER__\"});\ntext(r.output);"}}`,
  execOut: String.raw`{"timestamp":"2026-10-01T08:00:03.000Z","ordinal":6,"type":"response_item","payload":{"type":"custom_tool_call_output","id":"ctco-1","call_id":"call-exec-1","output":"Fixture output."},"metadata":{"client_authored":false}}`,
  tokens: String.raw`{"timestamp":"2026-10-01T08:00:03.100Z","ordinal":7,"type":"event_msg","payload":{"type":"token_count","info":null,"rate_limits":null}}`,
  ask: String.raw`{"timestamp":"2026-10-01T08:00:04.000Z","ordinal":8,"type":"response_item","payload":{"type":"function_call","id":"fc-1","name":"request_user_input","arguments":"{\"questions\":[{\"id\":\"q1\",\"question\":\"Fixture question?\",\"options\":[{\"label\":\"Yes\"}]}]}","call_id":"call-ask-1"}}`,
  answer: String.raw`{"timestamp":"2026-10-01T08:00:09.000Z","ordinal":9,"type":"response_item","payload":{"type":"function_call_output","id":"fco-1","call_id":"call-ask-1","output":"{\"answers\":{\"q1\":{\"answers\":[\"Yes\"]}}}"},"metadata":{"client_authored":false}}`,
  complete: String.raw`{"timestamp":"2026-10-01T08:00:10.000Z","ordinal":10,"type":"event_msg","payload":{"type":"task_complete","turn_id":"turn-1","last_agent_message":"Fixture turn finished.","started_at":1790841601,"completed_at":1790841610,"duration_ms":9000,"time_to_first_token_ms":800}}`,
  completeAsks: String.raw`{"timestamp":"2026-10-01T08:00:10.000Z","ordinal":10,"type":"event_msg","payload":{"type":"task_complete","turn_id":"turn-1","last_agent_message":"Fixture summary.\n\nShall I land it?","started_at":1790841601,"completed_at":1790841610,"duration_ms":9000,"time_to_first_token_ms":800}}`,
  aborted: String.raw`{"timestamp":"2026-10-01T08:00:10.000Z","ordinal":10,"type":"event_msg","payload":{"type":"turn_aborted","turn_id":"turn-1","reason":"interrupted"}}`,
};
const line = (k, cwd = '/fixture/wt', other = '/fixture/other') => LINES[k].replaceAll('__CWD__', cwd).replaceAll('__OTHER__', other).replace('__PAD__', PAD);
const rollout = (keys, cwd, other) => `${keys.map((k) => line(k, cwd, other)).join('\n')}\n`;
const whole = (...keys) => codexStatus(rollout(keys), { whole: true });
const dayOf = (root, t = new Date()) => {
  const d = join(root, String(t.getFullYear()), String(t.getMonth() + 1).padStart(2, '0'), String(t.getDate()).padStart(2, '0'));
  mkdirSync(d, { recursive: true });
  return d;
};

test('0.159.3 format: the fixture is a trimmed 0.159.3 rollout, its session_meta longer than the 16 KB head', () => {
  for (const k of Object.keys(LINES)) assert.doesNotThrow(() => JSON.parse(line(k)), k);
  const meta = JSON.parse(line('meta')).payload;
  assert.equal(meta.cli_version, '0.159.3');
  assert.equal(meta.history_mode, 'paginated');
  assert.ok(line('meta').length > 16_384, 'session_meta does not fit the head, as in 0.159.3');
  assert.ok(line('meta').indexOf('"source"') < 16_384 && line('meta').indexOf('"cwd"') < 16_384, 'cwd and source come before base_instructions');
});

test('0.159.3 format: rolloutMeta reads the cwd from the head and tells the session from its sub-agents', () => {
  const head = (k, cwd) => rollout([k, 'started'], cwd).slice(0, 16_384);
  assert.deepEqual(rolloutMeta(head('meta', '/fixture/wt')), { cwd: '/fixture/wt', subagent: false });
  assert.deepEqual(rolloutMeta(head('sub', '/fixture/wt')), { cwd: '/fixture/wt', subagent: true }, 'a spawned sub-agent');
  assert.deepEqual(rolloutMeta(head('guardian', '/fixture/wt')), { cwd: '/fixture/wt', subagent: true }, 'a guardian reviewer');
  assert.equal(rolloutMeta(rollout(['meta']).slice(0, 200)), null, 'session_meta cut before its cwd: not written yet');
});

test('0.159.3 format: codexStatus maps a turn start, a question and a completion', () => {
  assert.equal(whole('meta', 'settings'), null, 'no turn yet');
  assert.equal(whole('meta', 'settings', 'started', 'context', 'user', 'exec', 'execOut', 'tokens'), 'working');
  assert.equal(whole('meta', 'started', 'ask'), 'waiting', 'an unanswered request_user_input (Plan mode)');
  assert.equal(whole('meta', 'started', 'ask', 'answer'), 'working', 'answered: the turn goes on');
  assert.equal(whole('meta', 'started', 'exec', 'execOut', 'complete'), 'done');
  assert.equal(whole('meta', 'started', 'completeAsks'), 'waiting', 'a Default-mode turn that completes on a question');
  assert.equal(whole('meta', 'started', 'ask', 'aborted'), 'done', 'an interrupted turn, its question with it');
  assert.equal(codexStatus(`{"cut":\n${line('exec')}\n${line('tokens')}\n`, { whole: false }), 'working', 'a tail without its task_started');
});

test('0.159.3 format: the Codex tab status resolves from the root rollout, never a finished sub-agent', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'ops-codex-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const day = dayOf(root);
  const since = Date.now() - 5000;
  writeFileSync(join(day, 'rollout-2026-10-01T08-00-00-root.jsonl'), rollout(['meta', 'settings', 'started', 'context', 'exec'], '/fixture/wt'));
  await sleep(20);
  writeFileSync(join(day, 'rollout-2026-10-01T08-05-00-sub.jsonl'), rollout(['sub', 'started', 'complete'], '/fixture/wt'));
  writeFileSync(join(day, 'rollout-2026-10-01T08-06-00-guardian.jsonl'), rollout(['guardian', 'started', 'complete'], '/fixture/wt'));
  assert.equal(findCodexRollout({ root, cwd: '/fixture/wt', since }), join(day, 'rollout-2026-10-01T08-00-00-root.jsonl'));
  assert.equal(agentStatus({ tool: 'codex', cwd: '/fixture/wt', since, sources: { codex: root }, cwdOf: new Map() }), 'working');
  appendFileSync(join(day, 'rollout-2026-10-01T08-00-00-root.jsonl'), `${line('completeAsks')}\n`);
  assert.equal(agentStatus({ tool: 'codex', cwd: '/fixture/wt', since, sources: { codex: root }, cwdOf: new Map() }), 'waiting');
});

for (const { name, helperStartupDelayMs = 0, discoveryDelayMs = 0, omitDiscoveryCompletion = false } of [
  { name: '0.159.3 format: a Codex tab follows a 0.159.3 rollout from start to question to done' },
  { name: '0.159.3 regression: first working, waiting and idle titles survive delayed Node helper startup', helperStartupDelayMs: 5500 },
  { name: '0.159.3 regression: delayed daemon discovery completes before readiness and rollout publication', discoveryDelayMs: 8000 },
  { name: '0.159.3 negative control: missing discovery completion rejects readiness with a bounded diagnostic', omitDiscoveryCompletion: true },
]) test(name, async (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-codex-tab-')));
  const bin = join(base, 'bin'), root = join(base, 'sessions'), wt = join(base, 'wt'), log = join(base, 'titles.tsv'), exitFile = join(base, 'exit');
  mkdirSync(bin);
  mkdirSync(wt);
  const traceFile = join(base, 'discovery.trace');
  const trace = () => existsSync(traceFile) ? readFileSync(traceFile, 'utf8') : '';
  // Like the ops-ui watcher fixture, record the real command's last two args
  // without starting another Node runtime inside the title budget.
  writeFileSync(join(bin, 'osascript'), '#!/bin/sh\nwhile [ "$#" -gt 2 ]; do shift; done\nprintf \'%s\\t%s\\n\' "$1" "$2" >> "$OPS_LOG"\nprintf \'title-delivered\\n\' >> "$OPS_DISCOVERY_TRACE"\n');
  chmodSync(join(bin, 'osascript'), 0o755);
  const readyFile = join(base, 'ready');
  // This agent holds no rollout, so lsof falls through to daemon ps discovery.
  // Acknowledge the end of that initial discovery, before spending any title budget.
  writeFileSync(join(bin, 'lsof'), '#!/bin/sh\nprintf \'lsof-return\\n\' >> "$OPS_DISCOVERY_TRACE"\n');
  writeFileSync(join(bin, 'ps'), `#!/bin/sh
[ "$*" = '-axo pid=,args=' ] || exit 2
if [ ! -f "$OPS_DISCOVERY_TRACE.entered" ]; then
  : > "$OPS_DISCOVERY_TRACE.entered"
  printf 'ps-enter\\n' >> "$OPS_DISCOVERY_TRACE"
  ${discoveryDelayMs ? `sleep ${discoveryDelayMs / 1000}` : ':'}
  printf 'ps-return\\n' >> "$OPS_DISCOVERY_TRACE"
  ${omitDiscoveryCompletion ? ':' : `printf 'readiness-published\\n' >> "$OPS_DISCOVERY_TRACE"
  printf ready > "$OPS_WATCHER_READY"`}
fi
`);
  chmodSync(join(bin, 'lsof'), 0o755);
  chmodSync(join(bin, 'ps'), 0o755);
  const helperCalls = join(base, 'helper-calls.jsonl');
  let nodeOptions = process.env.NODE_OPTIONS ?? '';
  if (helperStartupDelayMs) {
    // Reproduce only Node title-helper startup after watcher readiness.
    const delay = join(base, 'helper-startup.cjs');
    writeFileSync(delay, `const fs = require('node:fs');
if (process.argv[1] === ${JSON.stringify(join(bin, 'osascript'))} && fs.existsSync(${JSON.stringify(readyFile)})) {
  fs.appendFileSync(${JSON.stringify(helperCalls)}, JSON.stringify({ pid: process.pid, args: process.argv.slice(2) }) + '\\n');
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ${helperStartupDelayMs});
}
`);
    nodeOptions += ` --require=${delay}`;
  }
  const preload = [];
  if (process.env.OPS_UI_TEST_WATCHER_START_DELAY_MS) {
    const delay = join(base, 'startup.cjs');
    writeFileSync(delay, `Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ${Number(process.env.OPS_UI_TEST_WATCHER_START_DELAY_MS)});\n`);
    preload.push('--require', delay);
  }
  const agent = spawn('sleep', ['60'], { stdio: 'ignore' });
  const agentClosed = new Promise((r) => agent.once('close', r));
  const w = spawn(process.execPath, [...preload, join(OPS, 'tab_status.mjs'), 'watch', '--tool=codex', `--shell=${process.pid}`, `--pid=${agent.pid}`,
    `--cwd=${wt}`, '--badge=🟣', '--label=fixture', `--exit-file=${exitFile}`, '--term=TERM-7'], {
    cwd: wt, detached: true, stdio: ['ignore', 'ignore', 'pipe'], env: hermeticEnv({ HOME: base, NODE_OPTIONS: nodeOptions, OPS_TAB_POLL_MS: '40', OPS_TAB_SPEAK: 'off', OPS_CODEX_SESSIONS: root, OPS_LOG: log, OPS_WATCHER_READY: readyFile, OPS_DISCOVERY_TRACE: traceFile, PATH: `${bin}:${process.env.PATH}` }), // path-allow: zsh and node run the watcher against scratch Codex records
  });
  let stderr = '';
  w.stderr.on('data', (d) => { stderr += d; });
  const exited = new Promise((r) => w.on('exit', r));
  const watcherClosed = new Promise((r) => w.once('close', r));
  t.after(async () => {
    agent.kill();
    // Include an in-flight synchronous helper when an assertion fails.
    try { process.kill(-w.pid, 'SIGKILL'); } catch (e) { if (e.code !== 'ESRCH') throw e; }
    await Promise.all([agentClosed, watcherClosed]);
    if (discoveryDelayMs || omitDiscoveryCompletion) t.diagnostic(`discovery trace:\n${trace()}`);
  });
  // Registered after the hook above, so it runs once the watcher's leader has closed: it waits for the rest of the
  // group (an in-flight helper) to be reaped before it removes base.
  ownedProcesses(t, base)(w.pid);
  const titles = () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((l) => {
    const [term, title] = l.split('\t');
    assert.equal(term, 'TERM-7', 'the watcher addresses its pinned terminal');
    return title;
  }) : []);
  const waitFor = async (n) => {
    for (let i = 0; i < 150 && titles().length < n; i++) await sleep(30);
    if (titles().length < n) appendFileSync(traceFile, 'title-budget-expired\n');
    assert.equal(titles().length, n, `${JSON.stringify(titles())}; helper calls: ${existsSync(helperCalls) ? readFileSync(helperCalls, 'utf8') : 'none'}; discovery trace:\n${trace()} ${stderr}`);
    return titles()[n - 1];
  };
  // As in the ops-ui fixture, wait for startup before writing; title budgets stay unchanged.
  const readiness = waitForWatcherReady({ child: w, file: readyFile, stderr: () => `${stderr}; discovery trace:\n${trace()}` });
  if (omitDiscoveryCompletion) {
    await assert.rejects(readiness, error => {
      assert.match(error.message, /watcher readiness timed out after 15000 ms; child still running/);
      assert.match(error.message, /lsof-return\nps-enter\nps-return/);
      return true;
    });
    assert.equal(existsSync(readyFile), false, 'discovery did not acknowledge completion');
    assert.equal(existsSync(root), false, 'no rollout is published before readiness');
    assert.deepEqual(titles(), [], 'the title budget never starts');
    return;
  }
  await readiness;
  appendFileSync(traceFile, 'readiness-observed\n');
  const file = join(dayOf(root), 'rollout-2026-10-01T08-00-00-fixture.jsonl');
  appendFileSync(file, rollout(['meta', 'settings', 'started', 'context', 'user'], wt));
  appendFileSync(traceFile, 'rollout-published\n');
  assert.equal(await waitFor(1), '🟣 ⏳ fixture');
  appendFileSync(file, rollout(['ask']));
  assert.equal(await waitFor(2), '🟣 🔴 ✋ fixture');
  appendFileSync(file, rollout(['answer', 'complete']));
  assert.equal(await waitFor(3), '🟣 ○ idle fixture');
  writeFileSync(exitFile, '0\n');
  assert.equal(await exited, 0);
  assert.deepEqual(trace().trim().split('\n').slice(0, 5), [
    'lsof-return', 'ps-enter', 'ps-return', 'readiness-published',
    'readiness-observed',
  ]);
});

test('daemon: only `codex app-server` processes are the daemon, and their rollouts are the ones asked for', () => {
  assert.ok(isCodexDaemon('/Users/x/.codex/packages/app-server-daemon/releases/0.160.0-aarch64-apple-darwin/bin/codex app-server --listen unix:// --managed-daemon'));
  assert.ok(isCodexDaemon('codex app-server daemon pid-update-loop'));
  for (const a of ['codex', 'codex --yolo', 'codex resume --last', '/x/codex-code-mode-host', 'node app-server', 'claude app-server', '']) assert.ok(!isCodexDaemon(a), a);
  const asked = [];
  const got = daemonRollouts({
    ps: () => '  5 /x/codex app-server --listen unix:// --managed-daemon\n  6 codex\n  7 node server.js\n',
    lsof: (pid) => { asked.push(pid); return [`/s/rollout-${pid}.jsonl`]; },
  });
  assert.deepEqual(asked, [5], 'lsof only on the daemon');
  assert.deepEqual(got, ['/s/rollout-5.jsonl']);
});

// BF-MVTBA7Z52YA5: under a UTF-8 locale ps prints U+2028 in the daemon's path as itself, and the row regex's `.`
// stops at it. daemonUnder runs daemonRollouts with its own ps, in a UTF-8 caller, and returns the pids lsof is asked.
function daemonUnder(t, rows) {
  const PATH = localePs(t, { args: ['-axo', 'pid=,args='], ...rows });
  const js = `import { daemonRollouts } from ${JSON.stringify(new URL('../ops/tab_status.mjs', import.meta.url).href)};
    process.stdout.write(JSON.stringify(daemonRollouts({ lsof: (pid) => [pid] })));`;
  const r = spawnExited(process.execPath, ['--input-type=module', '-e', js], { encoding: 'utf8', env: hermeticEnv({ PATH, LC_ALL: 'C.UTF-8' }) });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

test('daemon: a Unicode line separator in the daemon\'s path does not hide it', (t) => {
  const rows = (name) => `  5 /opt/${name}/bin/codex app-server --listen unix://\n  6 codex\n`;
  assert.deepEqual(daemonUnder(t, { utf8: rows('\u2028'), c: rows('M-bM^@M-(') }), [5]);
});

test('daemon: non-ASCII and control paths keep the daemon; a ps that fails or prints no rows finds none', (t) => {
  const rows = (name) => `  5 /opt/${name}/bin/codex app-server --listen unix://\n  6 codex\n`;
  assert.deepEqual(daemonUnder(t, { utf8: rows('é'), c: rows('M-CM-)') }), [5]);
  assert.deepEqual(daemonUnder(t, { utf8: rows('a\\011b'), c: rows('a\\011b') }), [5], 'a tab reads \\011 in both locales');
  assert.deepEqual(daemonUnder(t, { error: true }), []);
  const unreadable = 'ps: no rows\n5\ncodex app-server\n';
  assert.deepEqual(daemonUnder(t, { utf8: unreadable, c: unreadable }), [], 'no row is read as the daemon');
});

for (const [name, escaped] of lsofNames) {
  test(`BF-MVTFKAUISYN0: openRollouts resolves a resumed session under sessions-${name}`, t => {
    const base = realpathSync(mkdtempSync(join(tmpdir(), 'lsof-rollout-')));
    t.after(() => rmSync(base, { recursive: true, force: true }));
    const root = join(base, `sessions-${name}`), day = dayOf(root, new Date(Date.now() - 5 * 86_400_000));
    mkdirSync(day, { recursive: true });
    const file = join(day, 'rollout-resumed.jsonl');
    writeFileSync(file, rollout(['meta', 'started'], '/fixture/wt'));
    const PATH = localeLsof(t, [{ args: ['-p', '4242', '-Fn'], utf8: `p4242\nn${file}\n`, c: `p4242\nn${file.replace(name, escaped)}\n` }]);
    const code = `import { openRollouts, findCodexRollout } from ${JSON.stringify(new URL('../ops/tab_status.mjs', import.meta.url).href)};
      console.log(JSON.stringify(findCodexRollout({ root: ${JSON.stringify(root)}, cwd: '/fixture/wt', since: Date.now(), open: openRollouts(4242) })));`;
    for (const LC_ALL of ['C.UTF-8', 'C']) {
      const r = spawnExited(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', env: hermeticEnv({ PATH, LC_ALL }) });
      assert.equal(r.status, 0, r.stderr);
      assert.equal(JSON.parse(r.stdout), file, LC_ALL);
    }
  });
}

for (const [name, escaped] of lsofNames) {
  test(`BF-MVTFKAUISYN0: liveProcs reads by-path holds from rollouts under sessions-${name}`, t => {
    const base = realpathSync(mkdtempSync(join(tmpdir(), 'lsof-holds-')));
    t.after(() => rmSync(base, { recursive: true, force: true }));
    const sessions = join(base, `sessions-${name}`), own = join(base, 'own'), held = join(base, 'held');
    mkdirSync(sessions); mkdirSync(own); mkdirSync(held);
    const file = join(sessions, 'rollout-root.jsonl');
    writeFileSync(file, rollout(['meta', 'started', 'exec'], own, held));
    const rows = `${process.pid} 1 ?? Fri Oct 30 01:00:00 2026 codex\n`;
    const ps = localePs(t, { args: ['-ww', '-axo', 'pid=,ppid=,tty=,lstart=,args='], utf8: rows, c: rows });
    const output = f => `p${process.pid}\nfcwd\nn${own}\nf10\nn${f}\n`;
    const PATH = localeLsof(t, [{ args: ['-n', '-P', '-p', String(process.pid), '-F', 'pfn'], utf8: output(file), c: output(file.replace(name, escaped)) }], ps);
    for (const LC_ALL of ['C.UTF-8', 'C']) {
      const got = collect({ main: base, worktrees: [own, held], env: hermeticEnv({ PATH, LC_ALL, OPS_PROCS: '', OPS_CLAUDE_SESSIONS: join(base, 'claude') }) });
      assert.equal(got.agents.get(`codex:${process.pid}`).status, 'working', LC_ALL);
      assert.ok([...got.holds.values()].some(h => h.wt === held && h.how === 'workdir'), `${LC_ALL}: by-path hold retained`);
    }
  });
}

test('BF-MVTFKAUISYN0: openRollouts keeps its empty result on failed or empty lsof', t => {
  for (const error of [false, true]) {
    const PATH = localeLsof(t, [{ args: ['-p', '4242', '-Fn'], error }]);
    const code = `import { openRollouts } from ${JSON.stringify(new URL('../ops/tab_status.mjs', import.meta.url).href)}; console.log(JSON.stringify(openRollouts(4242)));`;
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', env: hermeticEnv({ PATH, LC_ALL: 'C' }) });
    assert.equal(r.stdout, '[]\n', r.stderr);
  }
});

test('daemon: the live tab finds a resumed daemon session by its daemon-held rollout, any age, never outside the sessions folder', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'ops-codex-daemon-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const old = join(dayOf(root, new Date(Date.now() - 5 * 86_400_000)), 'rollout-2026-09-27T08-00-00-resumed.jsonl');
  writeFileSync(old, rollout(['meta', 'started', 'complete', 'started'], '/fixture/wt'));
  const sub = join(dayOf(root), 'rollout-2026-10-01T08-05-00-sub.jsonl');
  writeFileSync(sub, rollout(['sub', 'started'], '/fixture/wt'));
  const outside = join(mkdtempSync(join(tmpdir(), 'ops-codex-outside-')), 'rollout-x.jsonl');
  t.after(() => rmSync(join(outside, '..'), { recursive: true, force: true }));
  writeFileSync(outside, rollout(['meta', 'started'], '/fixture/wt'));
  const since = Date.now() - 1000;
  assert.equal(findCodexRollout({ root, cwd: '/fixture/wt', since }), null, 'five days old: the day folders never reach it');
  assert.equal(findCodexRollout({ root, cwd: '/fixture/wt', since, shared: [old, sub, outside] }), old, 'the daemon holds it open: this session');
  assert.equal(findCodexRollout({ root, cwd: '/fixture/wt', since, shared: [outside] }), null, 'a path outside the sessions folder is never read');
  assert.equal(findCodexRollout({ root, cwd: '/elsewhere', since, shared: [old] }), null, 'another worktree');
  assert.equal(agentStatus({ tool: 'codex', cwd: '/fixture/wt', since, sources: { codex: root }, cwdOf: new Map(), shared: [old] }), 'working');
  utimesSync(old, new Date(Date.now() - 3_600_000), new Date(Date.now() - 3_600_000));
  const own = join(dayOf(root), 'rollout-2026-10-01T09-00-00-own.jsonl');
  writeFileSync(own, rollout(['meta', 'started', 'complete'], '/fixture/wt'));
  assert.equal(findCodexRollout({ root, cwd: '/fixture/wt', since, open: [own], shared: [old] }), own, 'files the codex holds itself still decide');
});

test('daemon: a watched codex that holds no rollout is followed through the rollouts the daemon holds', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'ops-codex-watch-'));
  const agent = spawn('sleep', ['60'], { stdio: 'ignore', detached: true });
  ownedProcesses(t, root)(agent.pid);
  const old = join(dayOf(root, new Date(Date.now() - 5 * 86_400_000)), 'rollout-2026-09-27T08-00-00-resumed.jsonl');
  writeFileSync(old, rollout(['meta', 'started', 'complete', 'started'], '/fixture/wt'));
  const titles = [];
  const exitFile = join(root, 'exit');
  const done = watch({ tool: 'codex', shell: process.pid, pid: agent.pid, cwd: '/fixture/wt', badge: '🟣', label: 'fixture', exitFile, term: 'TERM-3',
    since: Date.now(), pollMs: 30, sources: { codex: root } }, {
    setTitle: (term, title) => titles.push(title), lsof: () => [], daemon: () => [old], landing: () => null, pr: () => null, ps: () => '',
  });
  for (let i = 0; i < 100 && !titles.length; i++) await sleep(20);
  assert.deepEqual(titles, ['🟣 ⏳ fixture'], 'the resumed turn, found only through the daemon');
  writeFileSync(exitFile, '0\n');
  await done;
  assert.deepEqual(titles, ['🟣 ⏳ fixture', '🟣 ○ exited fixture']);
});

test('daemon: agent_holds hands daemon rollouts and tool processes to the codex in their worktree, the rest to the daemon', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-codex-holds-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const W = Object.fromEntries(['orch', 'u7', 'u9', 'bg', 'idle'].map((k) => [k, join(base, 'wt', k)]));
  const main = join(base, 'main');
  const sessions = join(base, 'codex');
  for (const d of [...Object.values(W), main, sessions]) mkdirSync(d, { recursive: true });
  const files = { root: join(sessions, 'rollout-root.jsonl'), sub: join(sessions, 'rollout-sub.jsonl'), bg: join(sessions, 'rollout-bg.jsonl') };
  writeFileSync(files.root, rollout(['meta', 'started', 'exec', 'execOut', 'complete'], W.orch, W.u7));
  writeFileSync(files.sub, rollout(['sub', 'started'], W.orch));
  writeFileSync(files.bg, rollout(['meta', 'started', 'context'], W.bg));
  const procs = join(base, 'procs.json');
  writeFileSync(procs, JSON.stringify([
    { pid: 4, ppid: 1, args: '/x/codex app-server daemon pid-update-loop', cwd: main, started: 100 },
    { pid: 5, ppid: 4, args: '/x/codex app-server --listen unix:// --managed-daemon', cwd: main, started: 100, files: [files.root, files.sub, files.bg] },
    { pid: 6, ppid: 5, args: 'node scripts/legislation/mcp-server.mjs', cwd: W.orch, started: 200 },
    { pid: 7, ppid: 5, args: 'node server.js', cwd: join(W.u9, 'apps'), started: 300 },
    { pid: 10, ppid: 1, args: 'codex', cwd: W.orch, started: 200 },
  ]));
  const env = { OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: join(base, 'none'), OPS_CLAUDE_PROJECTS: join(base, 'none'), OPS_CODEX_SESSIONS: sessions };
  const lines = format(collect({ worktrees: [main, ...Object.values(W)], main, env })).split('\n').map((l) => l.split('\t'));
  const agents = Object.fromEntries(lines.filter((l) => l[0] === 'AGENT').map((l) => [l[1], l]));
  assert.deepEqual(Object.keys(agents).sort(), ['codex:10', 'codex:5'], 'the daemon is listed for what no codex claims; its watchdog never');
  assert.equal(agents['codex:10'][6], 'working', 'the root turn is done, its sub-agent is mid-turn');
  assert.equal(agents['codex:10'][10], 'Noether', 'the sub-agent, from the daemon-held rollout');
  assert.equal(agents['codex:5'][5], 'bg');
  assert.equal(agents['codex:5'][6], 'working', 'the task left running in the background');
  const holds = lines.filter((l) => l[0] === 'HOLD').map(([, wt, key, how]) => `${wt.slice(base.length + 4)} ${key} ${how}`).sort();
  assert.deepEqual(holds, [
    'bg codex:5 cwd',
    'orch codex:10 folder',
    'u7 codex:10 workdir',
    'u9 codex:5 child',
  ]);
});

test('daemon: the one-agent guard counts interactive codex sessions, never the app-server daemon', () => {
  const layer = (args) => processLayer(args)?.layer ?? null;
  assert.equal(layer('/x/.codex/packages/app-server-daemon/releases/0.160.0/bin/codex app-server daemon pid-update-loop'), 'infra');
  assert.equal(layer('/x/.codex/packages/app-server-daemon/releases/0.160.0/bin/codex app-server --listen unix:// --managed-daemon'), 'infra');
  assert.equal(layer('codex'), 'agent');
  assert.equal(layer('claude'), 'agent');
  assert.match(AGENTS_SRC, /^_agent_roots\(\) \{ _agent_layers \| awk -F'\\t' '\$1 == "agent"/m, '_agent_roots keeps agent rows only');
});
