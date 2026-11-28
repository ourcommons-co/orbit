#!/usr/bin/env node
// pack-delivery.mjs: Claude Code hook (SessionStart, PreCompact), the Orbit plugin. Spec: tests/hooks-packs.test.mjs;
// contract: docs/PACKS.md#delivery.
//
// In a worktree dispatch wrote .orbit/pack.md to, a session start (startup, resume, clear, compact) gets the pack's
// ## Pinned section word for word and a pointer to the file; PreCompact writes .orbit/checkpoint.md (Pinned and the
// latest state record), and the post-compact session start injects that file. A worktree without a pack gets nothing.
//
// The adapter lives in Orbit's lib/ (lib/pack-delivery.mjs), next to the state record and the plan store: in a checkout
// this file finds it two folders up; installed as a plugin, in the installed copy. Without either it does nothing.
// It never blocks: it always exits 0, and input it cannot read ends it quietly. A file error is one stderr line.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { installedCopies } from "../lib/installed.mjs";

const ADAPTER = join("lib", "pack-delivery.mjs");
try {
  let payload;
  try { payload = JSON.parse(readFileSync(0, "utf8") || "null"); } catch { process.exit(0); }
  const local = fileURLToPath(new URL(`../../${ADAPTER}`, import.meta.url));
  let file = existsSync(local) ? local : null;
  if (!file) { try { file = installedCopies().map((c) => join(c, ADAPTER)).find((p) => existsSync(p)) ?? null; } catch { /* none */ } }
  if (!file) process.exit(0);
  const { handlePackHook } = await import(pathToFileURL(file).href);
  const out = handlePackHook(payload);
  if (out?.error) process.stderr.write(`pack-delivery: ${out.error}\n`);
  else if (out) process.stdout.write(`${JSON.stringify(out)}\n`);
} catch { /* never block a session */ }
process.exit(0);
