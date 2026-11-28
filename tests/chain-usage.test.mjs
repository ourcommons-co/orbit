// A unit's cost for the run log (chain/usage.mjs): a session's cumulative token usage from its own transcript,
// each assistant message counted once by id, priced from chain/prices.json (an unknown model is a null cost, never a
// guess), and the rate-limit retries the CLI wrote to the agent's log.
import "./helpers/no-chain-env.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { projectDir } from "../plugin/lib/claude-paths.mjs";
import { PRICES, priceFor, readUsage, RETRY_LINE, throttledIn } from "../chain/usage.mjs";
import { hermeticGit } from "./helpers/hermetic-git.mjs";

const SCRIPT = fileURLToPath(new URL("../chain/usage.mjs", import.meta.url));

const assistant = (id, model, usage, extra = {}) => JSON.stringify({ type: "assistant", timestamp: "2026-10-06T08:00:00Z", message: { id, model, usage }, ...extra });
// One message spans an entry per content block; the last carries the final output count.
const A1 = assistant("msg_a", "claude-opus-5-5", { input_tokens: 10, cache_creation_input_tokens: 1000, cache_read_input_tokens: 5000, output_tokens: 3, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 1000 } });
const A2 = assistant("msg_a", "claude-opus-5-5", { input_tokens: 10, cache_creation_input_tokens: 1000, cache_read_input_tokens: 5000, output_tokens: 200, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 1000 } });
// No TTL breakdown: the API's default 5-minute write.
const B = assistant("msg_b", "claude-sonnet-5-5", { input_tokens: 5, cache_creation_input_tokens: 40, cache_read_input_tokens: 100, output_tokens: 50 });
const FIRST_A = { input: 10, cache_creation: 1000, cache_read: 5000, output: 200, cache_creation_5m: 0, cache_creation_1h: 1000 };
const mixedTokens = { input: 15, cache_creation: 1040, cache_read: 5100, output: 250, cache_creation_5m: null, cache_creation_1h: null, first_request: FIRST_A };
const SYNTHETIC = assistant("msg_s", "<synthetic>", { input_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 0 });
const USER = JSON.stringify({ type: "user", message: { role: "user", content: "go" } });
// A 429 retry as the installed CLI writes it (`API error (attempt N/M): <status> <message>`), and a 529 that is not one.
const RETRY = 'API error (attempt 2/11): 429 {"type":"error","error":{"type":"rate_limit_error","message":"This request would exceed your account\'s rate limit. Please try again later."}}';
const OVERLOADED = 'API error (attempt 1/11): 529 {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}';

test("a transcript's usage: four token counts, each message once, the last model, priced by the table", () => {
  const r = readUsage([USER, A1, A2, SYNTHETIC, B, "{not json"].join("\n"));
  assert.deepEqual(r.tokens, mixedTokens);
  assert.equal(r.model, "claude-sonnet-5-5");
  assert.equal(r.messages, 2);
  // opus 5.5: 10 x 4 + 1000 x 8 (1-hour write) + 5000 x 0.2 + 200 x 20; sonnet 5.5: 5 x 2 + 40 x 2.5 + 100 x 0.2 + 50 x 10
  assert.equal(r.cost_usd, 0.01367);
});

test("a resumed transcript repeats message ids: each still counts once", () => {
  const once = readUsage([A1, A2, B].join("\n"));
  const resumed = readUsage([A1, A2, B, USER, A1, A2, B].join("\n"));
  assert.deepEqual(resumed, once);
});

test("a model the table lacks: the tokens still, and cost_usd null; so is fast mode, which the table does not price", () => {
  const unknown = readUsage([A2, assistant("msg_x", "claude-unknown-9", { input_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 1 })].join("\n"));
  assert.deepEqual(unknown.tokens, { input: 11, cache_creation: 1000, cache_read: 5000, output: 201, cache_creation_5m: null, cache_creation_1h: null, first_request: FIRST_A });
  assert.equal(unknown.model, "claude-unknown-9");
  assert.equal(unknown.cost_usd, null);
  const fast = readUsage(assistant("msg_f", "claude-opus-5-5", { input_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 1, speed: "fast" }));
  assert.equal(fast.cost_usd, null);
  assert.equal(readUsage(USER), null, "no assistant usage at all");
});

test("the price table: keyed by model id prefix, the longest match wins, every rate a non-negative number", () => {
  assert.equal(priceFor("claude-opus-5-5").input, 4);
  assert.equal(priceFor("claude-opus-5").input, 5, "claude-opus-5 is not claude-opus-5-5");
  assert.equal(priceFor("claude-sonnet-5-5-20261001")?.output, 10, "a dated id matches its prefix");
  assert.equal(priceFor("gpt-5"), null);
  assert.ok(Object.keys(PRICES.models).length > 0);
  for (const [model, rates] of Object.entries(PRICES.models)) {
    assert.deepEqual(Object.keys(rates).sort(), ["cache_read", "cache_write_1h", "cache_write_5m", "input", "output"], model);
    for (const v of Object.values(rates)) assert.ok(typeof v === "number" && v >= 0, model);
  }
});

test("throttled: the count of 429 retry lines the CLI wrote to the agent's log", () => {
  assert.match(RETRY, RETRY_LINE, "the pinned pattern matches its fixture line");
  assert.equal(throttledIn(["launch-agent: started", RETRY, OVERLOADED, RETRY.replace("2/11", "3/11"), "done"].join("\n")), 2);
  assert.equal(throttledIn(""), 0);
});

test("CLI: --transcript and --session read the same way as context-pct, --log adds throttled, --json prints the figures", (t) => {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), "chain-usage-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const transcript = path.join(dir, "t.jsonl"), log = path.join(dir, "agent.log");
  writeFileSync(transcript, [A1, A2, B].join("\n"));
  writeFileSync(log, `${RETRY}\n${RETRY}\n`);
  const run = (args, env = {}) => spawnExited(process.execPath, [SCRIPT, ...args], { cwd: dir, encoding: "utf8", env: { ...withoutOrbitEnv(), HOME: dir, CLAUDE_CONFIG_DIR: path.join(dir, 'claude'), ...env } });

  const j = run(["--transcript", transcript, "--log", log, "--json"]);
  assert.equal(j.status, 0, j.stderr);
  const out = JSON.parse(j.stdout);
  assert.deepEqual(out.tokens, mixedTokens);
  assert.equal(out.throttled, 2);
  assert.equal(typeof out.cost_usd, "number");
  assert.equal(out.transcript, transcript);
  assert.ok(!("throttled" in JSON.parse(run(["--transcript", transcript, "--json"]).stdout)), "no --log, no throttled");
  assert.match(run(["--transcript", transcript]).stdout, /^\$0\.\d+ \(15 in, 1040 cache write, 5100 cache read, 250 out; claude-sonnet-5-5\)\n$/);

  // --session: the transcript in the Claude projects folder of the checkout, as context-pct finds it.
  const session = "11111111-2222-3333-4444-555555555555";
  const env = { CLAUDE_CONFIG_DIR: path.join(dir, "claude") };
  const missing = run(["--session", session, "--json"], env);
  assert.equal(missing.status, 2, "no transcript yet");
  assert.match(missing.stderr, new RegExp(`cannot read .*${session}\\.jsonl`));
  mkdirSync(projectDir(dir, env), { recursive: true });
  writeFileSync(path.join(projectDir(dir, env), `${session}.jsonl`), [A2, B].join("\n"));
  const found = run(["--session", session, "--json"], env);
  assert.equal(found.status, 0, found.stderr);
  assert.deepEqual(JSON.parse(found.stdout).tokens, out.tokens);

  assert.equal(run(["--session", "not-a-uuid"]).status, 1);
  assert.equal(run([]).status, 1);
  writeFileSync(transcript, USER);
  assert.equal(run(["--transcript", transcript]).status, 2, "no assistant usage");
});

// Real exec events and rollout snapshots: input_tokens includes cached_input_tokens.
const codexTurn = (input, cache, output) => JSON.stringify({ type: 'turn.completed', usage: { input_tokens: input, cached_input_tokens: cache, output_tokens: output } });
const codexCount = (input, cache, output, window = 1000) => JSON.stringify({ type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: { input_tokens: input, cached_input_tokens: cache, output_tokens: output }, last_token_usage: { input_tokens: 100, cached_input_tokens: 50, output_tokens: 10 }, model_context_window: window } } });
import { readCodexUsage, measureCodex, codexTranscript, codexSessionUsage } from '../chain/codex.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { readLog, summarise, typeOk, usageTotals } from '../chain/run.mjs';
import { programBudget } from '../chain/program-model.mjs';
import { spawnExited } from './helpers/child-status.mjs';

test('cache-write TTL split and first request use final deduplicated counters from the transcript breakdown', () => {
  const second = assistant('msg_second', 'claude-opus-5-5', { input_tokens: 2, cache_creation_input_tokens: 300,
    cache_read_input_tokens: 1000, output_tokens: 7, cache_creation: { ephemeral_5m_input_tokens: 200, ephemeral_1h_input_tokens: 100 } });
  const sidechain = assistant('msg_side', 'claude-opus-5-5', { input_tokens: 1, output_tokens: 1,
    cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 0 } }, { isSidechain: true });
  const result = readUsage([USER, SYNTHETIC, sidechain, A1, A2, second, A1, A2].join('\n'));
  assert.deepEqual(result.tokens, { input: 13, cache_creation: 1300, cache_read: 6000, output: 208,
    cache_creation_5m: 200, cache_creation_1h: 1100, first_request: FIRST_A });
  assert.equal(result.messages, 3);
  assert.ok(typeOk(result.tokens, 'usage'), 'the unit-end contract accepts all reported fields');
});

test('without a cache_creation breakdown the original counters and price remain, and new fields are null', () => {
  const result = readUsage(B);
  assert.deepEqual(result.tokens, { input: 5, cache_creation: 40, cache_read: 100, output: 50,
    cache_creation_5m: null, cache_creation_1h: null, first_request: null });
  assert.equal(result.cost_usd, 0.00063);
  assert.ok(typeOk(result.tokens, 'usage'));
  assert.ok(typeOk({ input: 1, cache_creation: 0, cache_read: 0, output: 1 }, 'usage'), 'old logs remain valid');
});

test('partial, invalid or mixed TTL evidence stays unknown; zero is a measured split', () => {
  for (const cache_creation of [{ ephemeral_1h_input_tokens: 0 }, { ephemeral_5m_input_tokens: -1, ephemeral_1h_input_tokens: 1 },
    { ephemeral_5m_input_tokens: 4, ephemeral_1h_input_tokens: 0 }]) {
    const result = readUsage(assistant('msg_partial', 'claude-opus-5-5', { cache_creation }));
    assert.equal(result.tokens.cache_creation_5m, null);
    assert.equal(result.tokens.cache_creation_1h, null);
    assert.equal(result.tokens.first_request, null);
  }
  assert.deepEqual(readUsage([A2, B].join('\n')).tokens, mixedTokens);
  const zero = readUsage(assistant('msg_zero', 'claude-opus-5-5', { cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 0 } }));
  assert.equal(zero.tokens.cache_creation_5m, 0);
  assert.equal(zero.tokens.cache_creation_1h, 0);
  assert.equal(zero.tokens.first_request.output, 0);
  const missing = assistant('msg_a', 'claude-opus-5-5', { input_tokens: 10, cache_creation_input_tokens: 1000, cache_read_input_tokens: 5000, output_tokens: 200 });
  assert.deepEqual(readUsage([missing, A2].join('\n')).tokens.first_request, FIRST_A, 'equally complete block can add TTL evidence');
  for (const bad of [{ ...zero.tokens, cache_creation_1h: -1 }, { ...zero.tokens, first_request: { input: 1 } },
    { ...zero.tokens, first_request: { ...FIRST_A, output: 1.5 } }, { ...zero.tokens, extra: 0 }]) assert.equal(typeOk(bad, 'usage'), false);
});

const CHAIN = path.dirname(SCRIPT);
const RUN = path.join(CHAIN, 'run.mjs');
const SESSION = '11111111-2222-3333-4444-555555555555';

function usageProject(t) {
  const home = realpathSync(mkdtempSync(path.join(tmpdir(), 'chain-usage-project-')));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const root = path.join(home, 'project'), bin = path.join(home, 'bin');
  cpSync(new URL('./fixtures/project/', import.meta.url), root, { recursive: true });
  mkdirSync(bin);
  const env = { ...withoutOrbitEnv(),
    HOME: home, CLAUDE_CONFIG_DIR: path.join(home, 'claude'), CHAIN_REPO_ROOT: root, CHAIN_RUNS_DIR: path.join(home, 'runs'),
    PATH: `${bin}${path.delimiter}${process.env.PATH}` }; // path-allow: bash, git and node run the launcher and the fixture provider
  const exec = (cmd, args) => spawnExited(cmd, args, { cwd: root, env, encoding: 'utf8', timeout: 40_000 });
  const git = (...args) => { const r = exec('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args]); assert.equal(r.status, 0, r.stderr); };
  git('init', '-q', '-b', 'staging'); hermeticGit(root); git('add', '.'); git('commit', '-qm', 'usage fixture'); git('remote', 'add', 'origin', root);
  const cli = (...args) => exec(process.execPath, [RUN, ...args]);
  const init = cli('init', 'plans/two-unit/PLAN.md', 'usage-run'); assert.equal(init.status, 0, init.stderr);
  const dir = path.join(env.CHAIN_RUNS_DIR, 'usage-run');
  writeFileSync(path.join(dir, 'authorisation.md'), 'fixture grant');
  mkdirSync(projectDir(root, env), { recursive: true });
  return { home, root, bin, env, dir, exec, cli };
}

for (const [name, transcript, expected] of [
  ['with TTL breakdown', [A1, A2].join('\n'), { ...FIRST_A, first_request: FIRST_A }],
  ['without TTL breakdown', B, { input: 5, cache_creation: 40, cache_read: 100, output: 50, cache_creation_5m: null, cache_creation_1h: null, first_request: null }],
]) test(`unit-end CLI captures counters ${name} in a scratch repository`, t => {
  const f = usageProject(t);
  writeFileSync(path.join(projectDir(f.root, f.env), `${SESSION}.jsonl`), transcript);
  const logged = f.cli('log', 'usage-run', 'unit-end', '--session', SESSION, '--json', JSON.stringify({ unit: 1, pr: null, merge_sha: null, closed: [], routed: [] }));
  assert.equal(logged.status, 0, logged.stderr);
  assert.deepEqual(JSON.parse(logged.stdout).usage, expected);
  assert.deepEqual(readLog(f.dir).at(-1).usage, expected);
});

test('a Claude tail turn after unit-end changes settled run usage, summary and program cost exactly once', t => {
  const f = usageProject(t);
  const initial = readUsage(A2), final = readUsage([A2, B].join('\n'));
  writeFileSync(path.join(f.bin, 'claude'), `#!/usr/bin/env node
if (process.argv[2] === '--version') process.exit(1);
const fs = require('node:fs'), cp = require('node:child_process'), path = require('node:path');
const transcript = path.join(${JSON.stringify(projectDir(f.root, f.env))}, process.env.CHAIN_SESSION_ID + '.jsonl');
fs.writeFileSync(transcript, ${JSON.stringify(A2 + '\n')});
const run = (...args) => { const r = cp.spawnSync(process.execPath, [${JSON.stringify(RUN)}, ...args], { encoding: 'utf8' }); if (r.status) { console.error(r.stderr); process.exit(9); } };
run('log', 'usage-run', 'unit-end', '--json', JSON.stringify({ unit: 1, pr: null, merge_sha: null, closed: [], routed: [] }));
run('stop', 'usage-run', '--unit', '1', '--reason', 'operator');
fs.appendFileSync(transcript, ${JSON.stringify(B + '\n' + A2 + '\n')});
`, { mode: 0o755 });
  const launched = f.exec('bash', [path.join(CHAIN, 'launch-agent.sh'), 'usage-run', '1']);
  assert.equal(launched.status, 0, launched.stderr);
  const entries = readLog(f.dir), end = entries.find(e => e.event === 'unit-end'), settled = entries.find(e => e.event === 'agent-usage');
  assert.deepEqual(end.usage, initial.tokens);
  assert.ok(settled, 'the launcher records usage after the child exits');
  assert.deepEqual(settled.usage, final.tokens);
  assert.equal(settled.provider, 'claude');
  const { first_request, ...totals } = final.tokens;
  const status = f.cli('status', 'usage-run', '--json'); assert.equal(status.status, 0, status.stderr);
  assert.deepEqual(JSON.parse(status.stdout).usage, totals);
  assert.equal(JSON.parse(status.stdout).cost_usd, final.cost_usd);
  const summaries = entries.filter(e => e.event === 'summary');
  assert.equal(summaries[0].cost_usd, initial.cost_usd);
  assert.deepEqual(summaries.at(-1).usage, totals);
  assert.equal(summaries.at(-1).cost_usd, final.cost_usd);
  assert.ok(final.cost_usd > initial.cost_usd);
  assert.equal(summarise([...entries, settled], 'operator').cost_usd, final.cost_usd, 'cumulative readings are never added twice');
  const budget = programBudget({ state: { snapshot: { limits: { budget_usd: 10 } } }, entries: [],
    runs: [{ run_id: 'usage-run', entries, plan: { limits: { budget_usd_per_agent: 1 } } }] }, { at: Date.now(), isAlive: () => false });
  assert.equal(budget.settled, final.cost_usd);
  assert.equal(budget.cost_unknown, false);
});

test('settled totals count each session once and preserve unknown costs and TTL evidence', () => {
  const a = readUsage(A2), b = readUsage(B);
  const snapshot = { event: 'unit-end', session_id: 'a', usage: a.tokens, cost_usd: a.cost_usd };
  const final = { ...snapshot, event: 'agent-usage', usage: readUsage([A2, A2].join('\n')).tokens };
  assert.equal(usageTotals([snapshot, final]).usage.cache_creation_1h, 1000);
  const legacy = { input: 5, cache_creation: 40, cache_read: 100, output: 50 };
  const summed = usageTotals([snapshot, final, { event: 'unit-end', session_id: 'b', usage: legacy, cost_usd: b.cost_usd }]);
  assert.equal(summed.usage.input, 15);
  assert.equal(summed.usage.cache_creation_1h, null);
  assert.equal(summed.cost_usd, a.cost_usd + b.cost_usd);
  assert.equal(usageTotals([snapshot, { ...final, cost_usd: null }]).cost_usd, null);
});

test('Claude monitor preserves failure exit codes and captures available usage even without unit-end', t => {
  const f = usageProject(t);
  writeFileSync(path.join(f.bin, 'claude'), '#!/usr/bin/env node\nprocess.exit(7);\n', { mode: 0o755 });
  const args = [path.join(CHAIN, 'claude-agent.mjs'), 'usage-run', '1', SESSION, '-p'];
  assert.equal(f.exec(process.execPath, args).status, 7);
  assert.equal(readLog(f.dir).filter(e => e.event === 'agent-usage').length, 0, 'missing telemetry is not a zero reading');
  writeFileSync(path.join(projectDir(f.root, f.env), `${SESSION}.jsonl`), A2);
  const failed = f.exec(process.execPath, args);
  assert.equal(failed.status, 7, failed.stderr);
  const entries = readLog(f.dir);
  assert.equal(entries.some(e => e.event === 'unit-end'), false);
  assert.deepEqual(entries.at(-1).usage, readUsage(A2).tokens);
  assert.equal(usageTotals(entries).cost_usd, readUsage(A2).cost_usd);
});

test('Codex exec sums completed turns, splits cached input, and never invents a dollar cost', () => {
  assert.deepEqual(readCodexUsage([codexTurn(100, 80, 10), codexTurn(50, 20, 5), '{unfinished'].join('\n')), {
    tokens: { input: 50, cache_creation: 0, cache_read: 100, output: 15 }, model: null, messages: 2, cost_usd: null,
  });
  assert.equal(readCodexUsage(codexTurn(10, 20, 1)), null);
  assert.equal(readCodexUsage(codexTurn(-1, 0, 1)), null);
  assert.equal(readCodexUsage('{}'), null);
});

test('Codex rollout snapshots use the latest cumulative total and last-turn context window', () => {
  const text = [JSON.stringify({ type: 'turn_context', payload: { model: 'gpt-fixture' } }), codexCount(100, 80, 10), codexCount(500, 300, 50), codexCount(500, 300, 50)].join('\n');
  assert.deepEqual(readCodexUsage(text).tokens, { input: 200, cache_creation: 0, cache_read: 300, output: 50 });
  assert.equal(readCodexUsage(text).model, 'gpt-fixture');
  assert.deepEqual(measureCodex(text), { tokens: 110, window: 1000, pct: 11 });
  assert.equal(measureCodex('{}'), null);
});

test('Codex usage/context CLI reads the exact thread rollout and falls back to exec JSONL', (t) => {
  const home = mkdtempSync(path.join(tmpdir(), 'codex-usage-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const session = '11111111-2222-3333-4444-555555555555';
  const env = { ...withoutOrbitEnv(), HOME: home, CODEX_HOME: path.join(home, 'codex'), OPS_CODEX_SESSIONS: '', CHAIN_PROVIDER: 'codex' };
  const log = path.join(home, 'agent.log'); writeFileSync(log, codexTurn(100, 80, 10));
  const run = (script, args) => spawnExited(process.execPath, [script, ...args], { cwd: home, env, encoding: 'utf8' });
  const args = ['--session', session, '--provider', 'codex', '--json'];
  const fallback = run(SCRIPT, [...args, '--log', log]);
  assert.equal(fallback.status, 0, fallback.stderr);
  assert.equal(JSON.parse(fallback.stdout).cost_usd, null);
  const dir = path.join(env.CODEX_HOME, 'sessions', '2026', '10', '08'); mkdirSync(dir, { recursive: true });
  const rollout = path.join(dir, `rollout-date-${session}.jsonl`);
  writeFileSync(rollout, codexCount(500, 300, 50));
  writeFileSync(path.join(dir, 'rollout-other-thread.jsonl'), codexCount(999, 999, 999));
  assert.equal(codexTranscript(session, env), rollout);
  const usage = run(SCRIPT, args); assert.equal(usage.status, 0, usage.stderr);
  assert.equal(JSON.parse(usage.stdout).tokens.output, 50);
  const context = run(path.join(path.dirname(SCRIPT), 'context-pct.mjs'), args);
  assert.equal(context.status, 0, context.stderr); assert.equal(JSON.parse(context.stdout).pct, 11);
});


test('Codex final exec usage wins over a rollout that has not flushed its last snapshot', t => {
  const home = mkdtempSync(path.join(tmpdir(), 'codex-final-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const session = '11111111-2222-3333-4444-555555555555';
  const env = { HOME: home, CODEX_HOME: home };
  mkdirSync(path.join(home, 'sessions'));
  writeFileSync(path.join(home, 'sessions', `rollout-date-${session}.jsonl`), codexCount(100, 80, 10));
  const log = path.join(home, 'agent.log'); writeFileSync(log, codexTurn(150, 90, 20));
  assert.deepEqual(codexSessionUsage(session, { env, log }).tokens, { input: 60, cache_creation: 0, cache_read: 90, output: 20 });
});
