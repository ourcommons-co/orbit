#!/usr/bin/env node
// ask-guard.mjs: Claude Code PreToolUse hook on AskUserQuestion (the Orbit plugin). Acts only in yolo: it refuses
// execution questions (exit 2, the reason on stderr) unless tagged, recommended and under their cap. Scoping
// questions are uncapped; headless denial wins in either role (plugin/lib/yolo-asks.mjs). Outside yolo, or on
// input it cannot read, asking is normal. Spec: tests/yolo-hooks.test.mjs.
import { readFileSync } from "node:fs";
import { autonomy } from "../lib/autonomy.mjs";
import { claimAsk, DENY, isHeadless, judgeAsk } from "../lib/yolo-asks.mjs";
import { logEvent } from "../lib/yolo-log.mjs";

let input;
try { input = JSON.parse(readFileSync(0, "utf8") || "{}") ?? {}; } catch { process.exit(0); }
const cwd = input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
const a = autonomy(cwd);
if (!a.yolo) process.exit(0);
const session = String(input.session_id ?? "unknown");
const questions = input.tool_input?.questions;
let verdict = judgeAsk(questions, { headless: isHeadless(), role: a.role });
const text = Array.isArray(questions) ? questions.map((q) => q?.question).filter(Boolean) : [];
let countFailed = false;
if (verdict.allow && a.role === "execute") {
  const claim = claimAsk(session);   // one locked read-and-increment: parallel asks cannot both pass the cap
  if (!claim?.claimed) { verdict = { allow: false, why: "cap" }; countFailed = !claim; }
}
if (verdict.allow) {
  logEvent(a.name, "ask-allowed", { session, role: a.role, tags: verdict.tags, questions: text });
  process.exit(0);
}
logEvent(a.name, "ask-denied", { session, role: a.role, why: verdict.why, questions: text, ...(countFailed ? { "count-failed": true } : {}) });
// An enrolled worker has a typed route instead (docs/MORSE.md): Morse answers what its grant covers, or hands it on.
// A launched worker has ORBIT_MORSE_TOKEN; a session the plugin enrolled keeps its credential by session id, since
// hooks do not see what a SessionStart hook exports. A failed lookup only drops the hint, never the denial.
let enrolled = Boolean(process.env.ORBIT_MORSE_TOKEN);
if (!enrolled) { try { enrolled = Boolean((await import("../../lib/morse/session.mjs")).keptCredential(session)); } catch { enrolled = false; } }
const morse = enrolled ?' This session is enrolled with Morse: ask it with `orbit morse ask "<question>" [--option <label>]...`, whose output is the answer.' : "";
process.stderr.write(`${DENY[verdict.why]}${morse}\n`);
process.exit(2);
