#!/usr/bin/env node
// rule-bypass-guard.mjs: Claude Code PreToolUse hook (the Orbit plugin) on Bash, the edit tools and EnterWorktree.
// Exits 2 to refuse a command that gets around a repository rule (plugin/lib/rule-guard.mjs says which). Acts only
// in a repository with .orbit/config.json. Unparsable input, and any error of its own, is refused. In yolo, each refusal (and each merge it
// lets through) is logged. A gh pr create or edit body is linted for its design-map record where the project asks. Spec: tests/rule-guard.test.mjs.
import { readFileSync } from "node:fs";
import { context, judge } from "../lib/rule-guard.mjs";
import { claudePid, forgetLastOwner, rememberLastOwner } from "../lib/worktree-owner.mjs";
import { logEvent } from "../lib/yolo-log.mjs";

let input;
try { input = JSON.parse(readFileSync(0, "utf8") || "{}"); } catch { console.error("BLOCKED: the rule-bypass guard could not parse its input"); process.exit(2); }
if (!input || typeof input !== "object" || Array.isArray(input)) { console.error("BLOCKED: invalid hook input"); process.exit(2); }
const cwd = input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
// CI's record lint, loaded only for a gh pr create or edit: the guard runs on every Bash call, so nothing else pays for it.
// A lint that cannot load leaves the body unread, and an unread body is allowed.
let lint = null;
if (input.tool_name === "Bash" && /\bgh\b[\s\S]*\bpr\b[\s\S]*\b(create|edit)\b/.test(String(input.tool_input?.command ?? ""))) {
  try { lint = (await import("../../lib/design-map-pr.mjs")).lintDesignMapRecord; } catch { lint = null; }
}
let reason, merging, here;
try {
  const ctx = context({ cwd, session: input.session_id, pid: claudePid, lint });
  reason = judge(input, ctx);
  if (!reason) {
    // A lock in the same call takes precedence, even if shell control flow later skips it.
    for (const path of ctx.worktreeLocks) forgetLastOwner(path);
    for (const path of ctx.worktreeUnlocks) {
      if (!ctx.worktreeLocks.has(path)) {
        try { rememberLastOwner(path, input.session_id); } catch { /* unlock stays allowed without evidence */ }
      }
    }
  }
  merging = input.tool_name === "Bash" && /\bgh\s+pr\s+merge\b/.test(String(input.tool_input?.command ?? ""));
  here = reason || merging ? ctx.at(cwd) : null;   // only to log: skip the git calls on everything else
} catch (e) {
  // Fail closed: a guard that cannot judge must not let the call through (exit 1 would be non-blocking).
  process.stderr.write(`BLOCKED: the rule-bypass guard failed (${e?.message ?? e}). Do not retry this another way; report it to the operator.\n`);
  process.exit(2);
}
if (reason) {
  if (here?.yolo) logEvent(here.name, "refused", { session: input.session_id, tool: input.tool_name, reason, command: input.tool_input?.command ?? input.tool_input?.file_path });
  process.stderr.write(`BLOCKED: ${reason} (Orbit's rule-bypass guard). Do not retry this another way. If the task cannot be finished without it, route the task to the operator with the reason.\n`);
  process.exit(2);
}
if (merging && here?.yolo) {
  logEvent(here.name, "merged", { session: input.session_id, command: input.tool_input.command });
}
process.exit(0);
