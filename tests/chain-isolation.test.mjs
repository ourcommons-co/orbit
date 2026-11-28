import { spawnSync } from 'node:child_process';
// The chain tests under a chain agent: chain/launch-agent.sh exports CHAIN_REPO_ROOT, CHAIN_RUNS_DIR and the
// run's ids to every agent, and the agent runs `npm test` with them. The chain tests must pass as they do
// without them, and never resolve, pull or write the repository or runs dir those name: here both name a
// scratch git repository holding a marker file, which must be exactly as it was after the tests have run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { hermeticGit } from "./helpers/hermetic-git.mjs";
import { hermeticEnv } from "./helpers/hermetic-env.mjs";
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const CHAIN_TESTS = ["tests/plan-check.test.mjs", "tests/start.test.mjs", "tests/run.test.mjs"];

/** Every file and directory under `dir`, with its size, mtime and (for a file) contents. */
function snapshot(dir) {
  return readdirSync(dir, { recursive: true }).sort().map((rel) => {
    const p = path.join(dir, rel), st = statSync(p);
    return [rel, st.isDirectory() ? "dir" : readFileSync(p, "utf8"), st.size, st.mtimeMs];
  });
}

test("the chain tests pass with a launched agent's CHAIN_* variables set, and leave the repository and runs dir they name untouched", (t) => {
  const scratch = mkdtempSync(path.join(tmpdir(), "chain-isolation-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const git = (...args) => spawnSync("git", ["-C", scratch, ...args], { encoding: "utf8" });
  git("init", "-q", "-b", "main"); hermeticGit(scratch);
  writeFileSync(path.join(scratch, "MARKER"), "a chain agent's real repository and runs dir\n");
  git("add", "MARKER");
  git("-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-q", "-m", "marker");
  const before = snapshot(scratch);

  const env = hermeticEnv({ CHAIN_REPO_ROOT: scratch, CHAIN_RUNS_DIR: scratch, CHAIN_RUN_ID: "x", CHAIN_UNIT: "1",
    CHAIN_SESSION_ID: "s", CHAIN_PLAN: "batches/x/PLAN.md" });
  delete env.NODE_TEST_CONTEXT; // a fresh test runner, not a child of this one
  const res = spawnExited(process.execPath, ["--test", "--test-reporter=dot", ...CHAIN_TESTS], { cwd: ROOT, env, encoding: "utf8" });
  assert.equal(res.status, 0, `${res.stdout}\n${res.stderr}`);
  assert.deepEqual(snapshot(scratch), before, "the scratch repository and runs dir are unchanged");
});
