#!/usr/bin/env node
// morse.mjs: Claude Code hook (SessionStart, SessionEnd, PreToolUse AskUserQuestion, PostToolUse, PostToolUseFailure, Stop), the Orbit
// plugin. Morse's Claude adapter (lib/morse/claude.mjs; docs/MORSE.md, "Claude Code"). Spec: tests/morse-claude.test.mjs.
//
// It fires on every tool call, so a session Morse has not enrolled leaves before it imports anything: past SessionStart,
// the test is one file named by the session id. The adapter lives in Orbit's lib/: in a checkout two folders up;
// installed as a plugin, in the installed copy. It never blocks a session: it exits 0, and input it cannot read ends it
// quietly. A state error is one stderr line.
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

let payload;
try { payload = JSON.parse(readFileSync(0, "utf8") || "null"); } catch { process.exit(0); }
if (!payload || typeof payload !== "object") process.exit(0);
const session = String(payload.session_id ?? "");
if (payload.hook_event_name !== "SessionStart"
  && !(/^[\w.-]{1,128}$/.test(session) && existsSync(join(homedir(), ".config", "orbit", "morse", "sessions", `${session}.json`)))) process.exit(0);
try {
  const ADAPTER = join("lib", "morse", "claude.mjs");
  const local = fileURLToPath(new URL(`../../${ADAPTER}`, import.meta.url));
  let file = existsSync(local) ? local : null;
  if (!file) {
    const { installedCopies } = await import("../lib/installed.mjs");
    try { file = installedCopies().map((c) => join(c, ADAPTER)).find((p) => existsSync(p)) ?? null; } catch { /* none */ }
  }
  if (!file) process.exit(0);
  const { handleMorseHook } = await import(pathToFileURL(file).href);
  const out = await handleMorseHook(payload);
  if (out?.error) process.stderr.write(`morse: ${out.error}\n`);
  else if (out) process.stdout.write(`${JSON.stringify(out)}\n`);
} catch { /* never block a session */ }
process.exit(0);
