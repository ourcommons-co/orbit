#!/usr/bin/env node
// yolo-session.mjs: Claude Code SessionStart hook (the Orbit plugin). Never blocks. In yolo
// (plugin/lib/autonomy.mjs), gives the session the yolo rules as context, on startup, resume, /clear and compaction
// alike, so they outlive the brief. Spec: tests/yolo-hooks.test.mjs.
import { readFileSync } from "node:fs";
import { autonomy, yoloRules } from "../lib/autonomy.mjs";
import { logEvent } from "../lib/yolo-log.mjs";

let input = {};
try { input = JSON.parse(readFileSync(0, "utf8") || "{}") ?? {}; } catch { process.exit(0); }
const cwd = input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
const a = autonomy(cwd);
if (!a.yolo) process.exit(0);
logEvent(a.name, "session", { session: input.session_id, role: a.role, cwd, source: input.source });
process.stdout.write(`${JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: yoloRules(a) } })}\n`);
process.exit(0);
