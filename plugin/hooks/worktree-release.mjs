#!/usr/bin/env node
// SessionEnd: release only this session's lock in its ending worktree. Never block exit.
// --sweep <dir>: the worktree probe (ops/agents.zsh _wt_probe) releases, in dir's repository, each Claude session lock
// whose process ended without SessionEnd (worktree-owner.mjs releaseEnded). One receipt line per release on stdout;
// exit 0, 1 when a lock or the worktree list could not be read or released, 75 when the transition stayed busy
// past SWEEP_WAIT_MS. Every lock it could not judge stays.
import { readFileSync } from "node:fs";

if (process.argv[2] === "--sweep") {
  let status = 1;
  try { status = await sweep(process.argv.slice(3)); } catch (e) { process.stderr.write(`Orbit kept session locks: ${e.message}\n`); }
  process.exit(status);
}

try {
  const input = JSON.parse(readFileSync(0, "utf8") || "{}");
  if (input?.hook_event_name !== "SessionEnd" || input.agent_id ||
      ["clear", "resume"].includes(input.reason) ||
      typeof input.session_id !== "string" || !/^[A-Za-z0-9_-]+$/.test(input.session_id) ||
      typeof input.cwd !== "string" || !input.cwd) process.exit(0);

  // Irrelevant events leave before loading modules that run git.
  const { existsSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { CONFIG_FILE, mainCheckout } = await import("../lib/config.mjs");
  const { alive, claudePid, compareAndUnlock, listTrees, owner, treeAt } = await import("../lib/worktree-owner.mjs");
  const main = mainCheckout(input.cwd);
  if (!main || !existsSync(join(main, CONFIG_FILE))) process.exit(0);
  const tree = treeAt(listTrees(main), input.cwd), hold = owner(tree);
  // Node's process probe accepts signed 32-bit PIDs; an out-of-range tag identifies no process.
  if (hold.kind !== "session" || hold.id !== input.session_id || hold.pid === null || hold.pid > 2147483647 ||
      (hold.pid !== claudePid() && alive(hold.pid))) process.exit(0);
  if (compareAndUnlock(tree, tree.locked, { rememberSession: true })) {
    process.stdout.write(`Orbit released session lock: ${tree.path}\n`);
  }
} catch { /* malformed input, unavailable git or a failed release must never block session exit */ }
process.exit(0);

async function sweep(args) {
  if (args.length !== 1 || !args[0]) { process.stderr.write("usage: worktree-release.mjs --sweep <dir>\n"); return 2; }
  const { existsSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { CONFIG_FILE, mainCheckout } = await import("../lib/config.mjs");
  const { releaseEnded } = await import("../lib/worktree-owner.mjs");
  const main = mainCheckout(args[0]);
  if (!main || !existsSync(join(main, CONFIG_FILE))) return 0;   // not an adopted repository: no lock here is Orbit's
  const r = releaseEnded(main);
  for (const path of r.released) process.stdout.write(`Orbit released session lock: ${path}\n`);
  for (const k of r.kept) process.stderr.write(`Orbit kept session lock: ${k.path}: ${k.error}\n`);
  return r.busy ? 75 : r.kept.length ? 1 : 0;
}
