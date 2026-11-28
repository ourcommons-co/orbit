// Exercise the Claude CLI fixtures inside a Codex agent's environment, even in ordinary CI.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { hermeticEnv } from "./helpers/hermetic-env.mjs";
import { spawnExited } from './helpers/child-status.mjs';

const FIXTURES = fileURLToPath(new URL("./context-pct.test.mjs", import.meta.url));

test("context-pct Claude CLI fixtures pass with CHAIN_PROVIDER=codex exported", () => {
  const env = hermeticEnv({ CHAIN_PROVIDER: "codex" });
  delete env.NODE_TEST_CONTEXT; // start a fresh test runner, as in chain-isolation.test.mjs
  const result = spawnExited(process.execPath, ["--test", FIXTURES], { env, encoding: "utf8" });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});
