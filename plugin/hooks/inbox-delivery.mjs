#!/usr/bin/env node
// inbox-delivery.mjs: Claude Code hook (PostToolUse, PostToolUseFailure, Stop), the Orbit plugin. Spec: tests/inbox.test.mjs;
// contract: docs/DRAIN.md#the-run-inbox.
//
// In a session `orbit dispatch --headless` started, a turn boundary gets the run's unread notices from Orbit. It fires on
// every tool call in every session, so a session outside a dispatched run leaves before it reads or imports anything.
//
// The adapter lives in Orbit's lib/ (lib/inbox.mjs): in a checkout this file finds it two folders up; installed as a
// plugin, in the installed copy. Without either it does nothing. It never blocks a tool: it always exits 0, and input it
// cannot read ends it quietly. A file error is one stderr line.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const isDispatch = Boolean(process.env.ORBIT_DISPATCH_RUN && process.env.ORBIT_STATE_DIR);
const isPm = process.env.ORBIT_SESSION_ROLE === "pm" && Boolean(process.env.ORBIT_MAIN);
if (!isDispatch && !isPm) process.exit(0);
const ADAPTER = isPm ? join("lib", "pm-notices.mjs") : join("lib", "inbox.mjs");
try {
  let payload;
  try { payload = JSON.parse(readFileSync(0, "utf8") || "null"); } catch { process.exit(0); }
  const local = fileURLToPath(new URL(`../../${ADAPTER}`, import.meta.url));
  let file = existsSync(local) ? local : null;
  if (!file) {
    const { installedCopies } = await import("../lib/installed.mjs");
    try { file = installedCopies().map((c) => join(c, ADAPTER)).find((p) => existsSync(p)) ?? null; } catch { /* none */ }
  }
  if (!file) process.exit(0);
  if (isPm) {
    const { consumePmNotices, formatPmNotices } = await import(pathToFileURL(file).href);
    const notices = consumePmNotices(process.env.ORBIT_MAIN, { session: payload?.session_id || "pm" });
    const text = formatPmNotices(notices);
    if (text) {
      const event = payload?.hook_event_name || "PostToolUse";
      const out = event === "Stop"
        ? { decision: "block", reason: text }
        : { hookSpecificOutput: { hookEventName: event, additionalContext: text } };
      process.stdout.write(`${JSON.stringify(out)}\n`);
    }
    process.exit(0);
  }
  const { handleInboxHook } = await import(pathToFileURL(file).href);
  const out = handleInboxHook(payload);
  if (out?.error) process.stderr.write(`inbox-delivery: ${out.error}\n`);
  else if (out) process.stdout.write(`${JSON.stringify(out)}\n`);
} catch { /* never block a session */ }
process.exit(0);
