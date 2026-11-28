// Orbit H1 step 4: the attention roll-up is a pure function of the JSONL.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CLASSES, classify, collapse, parseLog, parseSince, renderTable, rollup, runRollup } from "../lib/session-rollup.mjs";

const claude = (over = {}) => ({ engine: "claude-code", session_id: "s1", start: "2026-09-21T03:05:41.216Z", end: "2026-09-21T03:06:59+00:00",
  cwd: "/w", branch: "fix/x", first_prompt: "Implement the thing", turns: 6, tool_calls: 2, tokens: { input: 12, output: 9253, cache_read: 397543, cache_create: 209545 }, ...over });
const codex = (over = {}) => ({ engine: "codex", session_id: "c1", turn_id: "t", start: null, end: "2026-09-21T10:02:39+00:00", cwd: "/w", branch: "b",
  first_prompt: "You are a fresh-context verifier for backlog task D.418", turns: 1, tool_calls: null, tokens: null, usage_export: "usage_export_unavailable", ...over });
const jsonl = (entries) => `${entries.map((e) => JSON.stringify(e)).join("\n")}\n`;

test("classification: first matching rule wins, every class is reachable, empty is other", () => {
  const cases = {
    "merge-poll": ["Run the merge coordinator prepare on #857", "poll the PR checks until green", "drain the PR queue"],
    verify: ["You are a fresh-context verifier for backlog task D.418", "Verify that the fix holds", "falsify the test"],
    triage: ["Write a brief catch-up for a user returning to this Codex task", "what else remains outstanding for project orbit", "Generate a concise, single-line task title of at most 36 characters"],
    decide: ["Is Deepseek a viable option? Assess the feasibility", "should we change the way we work", "go/no-go on pilot 4"],
    plan: ["You are the planner model (Codex). Your counterpart is the reviewer model", "Design the sizing proposal", "debate the hitlist"],
    implement: ["# Orbit lane: merge coordinator rows 26 and 28 (task T-11CM2PP8SP0W)\n\nYou are the implementer", "Fix the robots matching", "# Codex handoff — unit 30"],
    other: ["hello there", "ok"],
    unlabelled: ["", null, "   "],
  };
  for (const [expected, prompts] of Object.entries(cases)) for (const p of prompts) assert.equal(classify(p), expected, JSON.stringify(p));
  assert.deepEqual(Object.keys(cases).sort(), [...CLASSES].sort());
  // The Orbit lane brief above mentions "merge coordinator": the merge-poll rule is first, so it is merge-poll only when phrased as polling/merging.
  assert.equal(classify("# Orbit lane: legislation source URLs and provenance-warning works (task T-P7S10QHB9JKC)\n\nYou are the implementer"), "implement");
});

test("parseLog skips bad lines and non-objects without losing the rest", () => {
  const entries = parseLog(`${JSON.stringify(claude())}\nnot json\n[1,2]\n\n${JSON.stringify(codex())}\n`);
  assert.deepEqual(entries.map((e) => e.engine), ["claude-code", "codex"]);
});

test("collapse: a Claude session's Stop lines fold to one record spanning first start to last end with the last counts; Codex lines are turns", () => {
  const sessions = collapse([
    claude(), claude({ end: "2026-09-21T03:18:36+00:00", turns: 7, tool_calls: 2, tokens: { input: 14, output: 10132, cache_read: 502222, cache_create: 210765 } }),
    codex(), codex({ end: "2026-09-21T10:12:00+00:00" }), codex({ end: "2026-09-21T10:30:00+00:00" }),
    codex({ session_id: "c2", end: "2026-09-21T11:00:00+00:00", first_prompt: "" }),
  ]);
  assert.equal(sessions.length, 3);
  const [s1, c1, c2] = sessions;
  assert.equal(s1.engine, "claude-code"); assert.equal(s1.turns, 7); assert.equal(s1.tokens.output, 10132);
  assert.equal(s1.start, Date.parse("2026-09-21T03:05:41.216Z")); assert.equal(s1.end, Date.parse("2026-09-21T03:18:36+00:00"));
  assert.ok(Math.abs(s1.hours - (Date.parse("2026-09-21T03:18:36+00:00") - Date.parse("2026-09-21T03:05:41.216Z")) / 3_600_000) < 1e-9, "first start to last end");
  assert.equal(s1.class, "implement");
  assert.equal(c1.turns, 3); assert.equal(c1.tokens, null); assert.equal(c1.class, "verify");
  assert.ok(Math.abs(c1.hours - 27.35 / 60) < 1e-6, "first to last turn end");
  assert.equal(c2.hours, 0, "a single-line session has no span"); assert.equal(c2.class, "unlabelled");
});

test("parseSince accepts Nd, Nh and ISO, and rejects the rest", () => {
  const now = Date.parse("2026-09-22T00:00:00Z");
  assert.equal(parseSince("7d", now), now - 7 * 86_400_000);
  assert.equal(parseSince("36h", now), now - 36 * 3_600_000);
  assert.equal(parseSince("2026-09-20T00:00:00Z", now), Date.parse("2026-09-20T00:00:00Z"));
  assert.throws(() => parseSince("yesterday", now), /Nd, Nh or an ISO/);
});

test("Codex cumulative snapshots retain the latest known tokens without adding turns or losing usage on a missing line", () => {
  const [session] = collapse([
    codex(),
    codex({ tokens: { input: 10, output: 2, cache_read: 30, cache_create: 0 } }),
    codex({ tokens: { input: 300, output: 45, cache_read: 900, cache_create: 0 } }),
    codex(),
  ]);
  assert.equal(session.turns, 4);
  assert.deepEqual(session.tokens, { input: 300, output: 45, cache_read: 900, cache_create: 0 });
});

test("roll-up CLI totals Codex tokens per class and engine and counts only unknown sessions as no-usage", t => {
  const dir = mkdtempSync(join(tmpdir(), "orbit-codex-rollup-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const log = join(dir, "sessions.jsonl");
  writeFileSync(log, jsonl([
    claude({ first_prompt: "Verify usage", tokens: { input: 5, output: 6, cache_read: 7, cache_create: 8 } }),
    codex({ tokens: { input: 10, output: 2, cache_read: 30, cache_create: 0 } }),
    codex({ tokens: { input: 300, output: 45, cache_read: 900, cache_create: 0 } }),
    codex(),
    codex({ session_id: "unknown" }),
    codex({ session_id: "zero", tokens: { input: 0, output: 0, cache_read: 0, cache_create: 0 } }),
  ]));
  const args = [join(import.meta.dirname, "..", "lib", "session-rollup.mjs"), "--log", log, "--since", "2026-09-01T00:00:00Z"];
  const r = JSON.parse(execFileSync(process.execPath, [...args, "--json"], { encoding: "utf8" }));
  assert.deepEqual(r.engines.codex.tokens, { input: 300, output: 45, cache_read: 900, cache_create: 0 });
  assert.equal(r.engines.codex.turns, 5);
  assert.equal(r.engines.codex.token_sessions, 2);
  assert.equal(r.engines.codex.untokened_sessions, 1);
  assert.deepEqual(r.classes.verify.tokens, { input: 305, output: 51, cache_read: 907, cache_create: 8 });
  assert.equal(r.classes.verify.untokened_sessions, 1);
  assert.deepEqual(r.total.tokens, { input: 305, output: 51, cache_read: 907, cache_create: 8 });
  const table = execFileSync(process.execPath, args, { encoding: "utf8" });
  assert.match(table, /^codex\s+3\s+0\.00\s+5\s+45\s+900\s+1$/mu);
  assert.match(table, /^verify\s+4\s+[\d.]+\s+100%\s+11\s+51\s+907\s+1$/mu);
  assert.doesNotMatch(table, /every Codex line|usage_export_unavailable/u);
});

test("rollup filters by end within the window and totals hours, turns and tokens per class and engine", () => {
  const sessions = collapse([
    claude(), claude({ end: "2026-09-21T03:18:36+00:00", turns: 7, tokens: { input: 14, output: 10132, cache_read: 502222, cache_create: 210765 } }),
    claude({ session_id: "old", start: "2026-09-10T00:00:00Z", end: "2026-09-10T01:00:00Z" }),
    codex(), codex({ end: "2026-09-21T10:32:39+00:00" }),
  ]);
  const r = rollup(sessions, { since: Date.parse("2026-09-15T00:00:00Z") });
  assert.equal(r.sessions, 2);
  assert.deepEqual(r.active_days, ["2026-09-21"]);
  assert.equal(r.classes.implement.sessions, 1); assert.equal(r.classes.implement.tokens.output, 10132);
  assert.equal(r.classes.verify.sessions, 1); assert.equal(r.classes.verify.untokened_sessions, 1); assert.equal(r.classes.verify.turns, 2);
  assert.equal(r.engines.codex.sessions, 1); assert.equal(r.engines["claude-code"].sessions, 1);
  assert.ok(Math.abs(r.total.hours - (r.classes.implement.hours + r.classes.verify.hours)) < 1e-9);
  assert.ok(Math.abs(Object.values(r.share).reduce((a, b) => a + b, 0) - 1) < 1e-9, "shares sum to one");
  const table = renderTable(r);
  for (const c of CLASSES) assert.match(table, new RegExp(`^${c}\\s`, "mu"));
  assert.match(table, /^total\s+2\s/mu);
  assert.match(table, /2 sessions on 1 active days/u);
  const empty = rollup(sessions, { since: Date.parse("2026-09-22T00:00:00Z") });
  assert.equal(empty.sessions, 0); assert.equal(empty.share.implement, 0);
});

test("the CLI reads a log path, honours --since and --json, and writes nothing", () => {
  const dir = mkdtempSync(join(tmpdir(), "orbit-rollup-"));
  const log = join(dir, "orbit-sessions.jsonl");
  writeFileSync(log, jsonl([claude(), codex()]));
  const out = JSON.parse(execFileSync(process.execPath, [join(import.meta.dirname, "..", "lib", "session-rollup.mjs"), "--log", log, "--since", "2026-09-01T00:00:00Z", "--json"], { encoding: "utf8" }));
  assert.equal(out.sessions, 2); assert.equal(out.log, log); assert.equal(out.table, undefined);
  const text = execFileSync(process.execPath, [join(import.meta.dirname, "..", "lib", "session-rollup.mjs"), "--log", log, "--since", "2026-09-01T00:00:00Z"], { encoding: "utf8" });
  assert.match(text, /^orbit-sessions roll-up:/u);
  assert.equal(runRollup({ log, since: "1d", now: Date.parse("2026-09-21T12:00:00Z") }).sessions, 2);
  assert.throws(() => runRollup({ log: join(dir, "missing.jsonl") }), /log not found/);
});
