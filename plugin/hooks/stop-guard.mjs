#!/usr/bin/env node
// stop-guard.mjs: Claude Code Stop hook (the Orbit plugin). In yolo, a final message that asks the operator for
// permission or a choice (plugin/lib/yolo-asks.mjs askingInProse), without an exception tag, is sent back once with
// the yolo rule. Scoping questions pass unless headless; stop_hook_active lets the next stop through. Outside yolo it does nothing. Spec: tests/yolo-hooks.test.mjs.
import { readFileSync } from "node:fs";
import { autonomy } from "../lib/autonomy.mjs";
import { askingInProse, DENY, isHeadless, lastAssistantText, STOP_REASON } from "../lib/yolo-asks.mjs";
import { logEvent } from "../lib/yolo-log.mjs";

let input;
try { input = JSON.parse(readFileSync(0, "utf8") || "{}") ?? {}; } catch { process.exit(0); }
if (input.stop_hook_active) process.exit(0);
const cwd = input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
const a = autonomy(cwd);
if (!a.yolo) process.exit(0);
const text = typeof input.last_assistant_message === "string" ? input.last_assistant_message : lastAssistantText(input.transcript_path);
const headless = isHeadless();
if (!askingInProse(text, { headless })) process.exit(0);
if (a.role === "scoping" && !headless) {
  logEvent(a.name, "stop-allowed", { session: input.session_id, role: a.role, text: text.slice(-300) });
  process.exit(0);
}
logEvent(a.name, "stop-blocked", { role: a.role, session: input.session_id, text: text.slice(-300) });
process.stdout.write(`${JSON.stringify({ decision: "block", reason: headless ? DENY.headless : STOP_REASON })}\n`);
process.exit(0);
