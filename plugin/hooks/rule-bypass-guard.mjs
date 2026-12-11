#!/usr/bin/env node
// rule-bypass-guard.mjs: Claude Code PreToolUse hook (the Orbit plugin) on Bash, the edit tools and EnterWorktree.
// Exits 2 to refuse a command that gets around a repository rule (plugin/lib/rule-guard.mjs says which). Acts only
// in a repository with .orbit/config.json. Unparsable input, and any error of its own, is refused. Each refusal is logged with its
// rule id (plugin/lib/guard-log.mjs); in yolo it (and each merge it lets through) also goes to the yolo log. Spec: tests/rule-guard.test.mjs.
import { readFileSync } from "node:fs";

const PM_READ_TOOLS_FAST = new Set(["Read", "read_file", "view_file"]);
let input;
try { input = JSON.parse(readFileSync(0, "utf8") || "{}"); } catch { console.error("BLOCKED: the rule-bypass guard could not parse its input"); process.exit(2); }
if (!input || typeof input !== "object" || Array.isArray(input)) { console.error("BLOCKED: invalid hook input"); process.exit(2); }
if (PM_READ_TOOLS_FAST.has(input.tool_name) && process.env.ORBIT_SESSION_ROLE !== "pm") process.exit(0);

const cwd = input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
if (process.env.ORBIT_SESSION_ROLE === "pm") {
  const { judgePm, PM_EDIT_TOOLS, PM_READ_TOOLS } = await import("../lib/pm-guard.mjs");
  let pmReason;
  try {
    const ti = input.tool_input ?? {};
    const target = ti.file_path || ti.notebook_path || "";
    pmReason = judgePm({
      tool: input.tool_name,
      targets: PM_EDIT_TOOLS.has(input.tool_name) && target ? [String(target)] : [],
      readPath: PM_READ_TOOLS.has(input.tool_name) ? String(target) : "",
      command: input.tool_name === "Bash" ? String(ti.command ?? "") : "",
      cwd,
    });
  } catch (e) {
    process.stderr.write(`BLOCKED: Orbit's PM guard failed (${e?.message ?? e}).\n`);
    process.exit(2);
  }
  if (pmReason) {
    process.stderr.write(`BLOCKED: ${pmReason}\n`);
    process.exit(2);
  }
  if (PM_READ_TOOLS.has(input.tool_name)) process.exit(0);
}
const [{ context, judge }, { claudePid, forgetLastOwner, rememberLastOwner }, { logEvent }, { logRefusal }] = await Promise.all([
  import("../lib/rule-guard.mjs"),
  import("../lib/worktree-owner.mjs"),
  import("../lib/yolo-log.mjs"),
  import("../lib/guard-log.mjs"),
]);
let reason, merging, here;
try {
  const ctx = context({ cwd, session: input.session_id, pid: claudePid });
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
  const command = input.tool_input?.command ?? input.tool_input?.file_path;
  if (here?.yolo) logEvent(here.name, "refused", { session: input.session_id, tool: input.tool_name, reason, command });
  // Every refusal, yolo or not, with its rule id and versions (plugin/lib/guard-log.mjs).
  logRefusal(here?.name ?? "unknown", { session: input.session_id, tool: input.tool_name, reason, command, yolo: Boolean(here?.yolo), harness: "claude" });
  process.stderr.write(`BLOCKED: ${reason} (Orbit's rule-bypass guard). Do not retry this another way. If the task cannot be finished without it, route the task to the operator with the reason.\n`);
  process.exit(2);
}
if (merging && here?.yolo) {
  logEvent(here.name, "merged", { session: input.session_id, command: input.tool_input.command });
}
process.exit(0);
