#!/usr/bin/env node
// durable-plan.mjs: Claude Code hook (SessionStart, UserPromptSubmit, PostToolUse TaskCreate|TaskUpdate), the Orbit
// plugin. Spec: tests/durable-plan-claude*.test.mjs; contract: docs/DURABLE-PLAN.md#claude-code-adapter.
//
// Keeps the worktree's durable plan (orbit plan) and the session in step: a successful native TaskCreate/TaskUpdate
// becomes a plan revision; a session start (startup, resume, clear, compact) restores a bounded capsule of the plan
// the session is attached to; a prompt re-delivers it only when its revision changed or it was retired. It does
// nothing in a worktree without an active plan, and on a machine that never made one it exits before running git.
//
// The adapter lives in Orbit's lib/ (lib/durable-plan-claude.mjs), next to the plan store: in a checkout this file
// finds it two folders up; installed as a plugin, in the installed copy. Without either it does nothing.
// It never blocks: it always exits 0, and input it cannot read ends it quietly. A storage error is one stderr line.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { installedCopies } from "../lib/installed.mjs";
import { claudePid } from "../lib/worktree-owner.mjs";

const ADAPTER = join("lib", "durable-plan-claude.mjs");
try {
  let payload;
  try { payload = JSON.parse(readFileSync(0, "utf8") || "null"); } catch { process.exit(0); }
  const local = fileURLToPath(new URL(`../../${ADAPTER}`, import.meta.url));
  let file = existsSync(local) ? local : null;
  if (!file) { try { file = installedCopies().map((c) => join(c, ADAPTER)).find((p) => existsSync(p)) ?? null; } catch { /* none */ } }
  if (!file) process.exit(0);
  const { handleHook } = await import(pathToFileURL(file).href);
  const out = handleHook(payload, { pid: () => claudePid() });
  if (out?.error) process.stderr.write(`durable-plan: ${out.error}\n`);
  else if (out) process.stdout.write(`${JSON.stringify(out)}\n`);
} catch { /* never block a session */ }
process.exit(0);
