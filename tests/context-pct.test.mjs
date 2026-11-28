// The batch orchestrator's handover trigger: context-pct must measure the session's own
// main chain, from the LAST assistant message, and never a subagent's.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { measure, DEFAULT_WINDOW, transcriptCandidates } from "../chain/context-pct.mjs";
import { mainCheckout, projectSlug } from "../plugin/lib/claude-paths.mjs";
import { hermeticEnv } from "./helpers/hermetic-env.mjs";
import { spawnExited } from './helpers/child-status.mjs';

const SCRIPT = fileURLToPath(new URL("../chain/context-pct.mjs", import.meta.url));
const usage = (input, create, read, output) => ({
  input_tokens: input, cache_creation_input_tokens: create, cache_read_input_tokens: read, output_tokens: output,
});
const assistant = (u, over = {}) => ({ type: "assistant", isSidechain: false, message: { model: "claude-opus-5-5", usage: u }, ...over });
const jsonl = (entries) => entries.map((e) => (typeof e === "string" ? e : JSON.stringify(e))).join("\n") + "\n";

test("uses the LAST main-chain assistant usage, summing all four fields", () => {
  const text = jsonl([assistant(usage(1, 1, 1, 1)), { type: "user" }, assistant(usage(2, 2_000, 598_000, 1_000))]);
  assert.deepEqual(measure(text), { tokens: 601_002, window: DEFAULT_WINDOW, pct: 60.1 });
});

test("skips sidechain and synthetic messages even when they come last", () => {
  const text = jsonl([
    assistant(usage(0, 0, 300_000, 0)),
    assistant(usage(0, 0, 900_000, 0), { isSidechain: true }),
    { type: "assistant", isSidechain: false, message: { model: "<synthetic>", usage: usage(0, 0, 950_000, 0) } },
  ]);
  assert.equal(measure(text).tokens, 300_000);
});

test("tolerates a torn final line and missing fields; null when nothing is usable", () => {
  const text = jsonl([assistant({ cache_read_input_tokens: 500 }), '{"type":"assistant","message":{"us']);
  assert.equal(measure(text).tokens, 500);
  assert.equal(measure(jsonl([{ type: "user" }, assistant(null)])), null);
  assert.equal(measure(""), null);
});

test("window override changes the percentage, not the token count", () => {
  const text = jsonl([assistant(usage(0, 0, 100_000, 0))]);
  assert.deepEqual(measure(text, 200_000), { tokens: 100_000, window: 200_000, pct: 50 });
});

test("CLI: --transcript prints the percentage; exit 2 when unmeasurable; exit 1 on bad args", () => {
  const env = hermeticEnv({ CHAIN_PROVIDER: "claude" }); // the fixture is a Claude transcript
  const dir = mkdtempSync(join(tmpdir(), "ctxpct-"));
  const good = join(dir, "good.jsonl");
  writeFileSync(good, jsonl([assistant(usage(0, 0, 612_345, 0))]));
  assert.equal(execFileSync("node", [SCRIPT, "--transcript", good], { encoding: "utf8", env }).trim(), "61.2");
  const asJson = JSON.parse(execFileSync("node", [SCRIPT, "--transcript", good, "--json"], { encoding: "utf8", env }));
  assert.equal(asJson.tokens, 612_345);

  const empty = join(dir, "empty.jsonl");
  writeFileSync(empty, jsonl([{ type: "user" }]));
  assert.equal(spawnExited("node", [SCRIPT, "--transcript", empty], { env }).status, 2);
  assert.equal(spawnExited("node", [SCRIPT, "--transcript", join(dir, "missing.jsonl")], { env }).status, 2);
  assert.equal(spawnExited("node", [SCRIPT], { env }).status, 1);
  assert.equal(spawnExited("node", [SCRIPT, "--session", "not-a-uuid"], { env }).status, 1);
});

test("--session reads the transcript from the main checkout's projects folder under HOME, for any username", () => {
  const home = mkdtempSync(join(tmpdir(), "ctxpct-home-"));
  const session = "0b6c1d2e-3f40-4a5b-8c6d-7e8f9a0b1c2d";
  const dir = join(home, ".claude", "projects", projectSlug(mainCheckout()));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${session}.jsonl`), jsonl([assistant(usage(0, 0, 250_000, 0))]));
  const env = hermeticEnv({ HOME: home, CLAUDE_CONFIG_DIR: "", CHAIN_PROVIDER: "claude" });
  assert.equal(execFileSync("node", [SCRIPT, "--session", session], { encoding: "utf8", env }).trim(), "25");
  // CLAUDE_CONFIG_DIR replaces ~/.claude, as it does for Claude Code.
  const config = mkdtempSync(join(tmpdir(), "ctxpct-config-"));
  const [first] = transcriptCandidates(session, { main: "/home/worker/project", cwd: "/tmp", env: { CLAUDE_CONFIG_DIR: config } });
  assert.equal(first, join(config, "projects", "-home-worker-project", `${session}.jsonl`));
});

test("transcript candidates: main checkout first, then the cwd, deduplicated", () => {
  const env = { CLAUDE_CONFIG_DIR: "/c" };
  assert.deepEqual(transcriptCandidates("s", { main: "/w/repo", cwd: "/w/repo/.claude/worktrees/x", env }), [
    "/c/projects/-w-repo/s.jsonl",
    "/c/projects/-w-repo--claude-worktrees-x/s.jsonl",
  ]);
  assert.deepEqual(transcriptCandidates("s", { main: "/w/repo", cwd: "/w/repo", env }), ["/c/projects/-w-repo/s.jsonl"]);
});
