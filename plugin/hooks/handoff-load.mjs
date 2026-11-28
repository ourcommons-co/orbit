#!/usr/bin/env node
// handoff-load.mjs: Claude Code hook (SessionStart, matcher clear), the Orbit plugin. Spec: tests/handoff.test.mjs,
// tests/handoff-delivery.test.mjs.
//
// /handoff saves the session's handoff with scripts/handoff-save.mjs to <claude home>/projects/<slug of its folder's
// real path>/handoff.md (lib/handoff.mjs). When the operator then types /clear, this hook gives the fresh session that
// handoff as its context, and renames the file to handoff.consumed.md first, so it loads once. Each other outcome is
// told apart: missing says nothing (the common case); already consumed and expired (older than 24 hours, ignored and
// left alone, so a forgotten one never surprises a later session) each write one stderr line; failed (the state could
// not be read or the file not moved: nothing is injected) also shows the operator one line naming the file. None of
// them prints the handoff's text.
//
// Like the session log and the installed-copy guard it acts in every session, adopted repository or not. It never
// blocks: it always exits 0, and input it cannot read ends it quietly.
//
// Diagnosis: node handoff-load.mjs --status [--cwd <dir>] prints the handoff's state for dir (default: the current
// directory) as one JSON line, { outcome: pending|expired|consumed|missing|failed, file, saved_at?, error? }, without
// consuming it or printing its text. Exit codes: 0 · 1 usage error.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { consumeHandoff, handoffDir, handoffStatus } from "../lib/handoff.mjs";

const argv = process.argv.slice(2);
if (argv.length) {
  const ok = argv[0] === "--status" && (argv.length === 1 || (argv.length === 3 && argv[1] === "--cwd" && argv[2]));
  if (!ok) {
    process.stderr.write("usage: node handoff-load.mjs --status [--cwd <dir>]   (as a hook: the SessionStart payload on stdin)\n");
    process.exit(1);
  }
  let state;
  try { state = handoffStatus(handoffDir(argv[2] ?? process.cwd())); }
  catch (e) { state = { outcome: "failed", file: null, error: e.code ?? e.message }; }
  process.stdout.write(`${JSON.stringify(state)}\n`);
  process.exit(0);
}

const say = (out) => process.stdout.write(`${JSON.stringify(out)}\n`);
try {
  let input;
  try { input = JSON.parse(readFileSync(0, "utf8") || "{}"); } catch { process.exit(0); }
  if (typeof input?.cwd !== "string" || !input.cwd) process.exit(0);
  let dir, r;
  try {
    dir = handoffDir(input.cwd);
    r = consumeHandoff(dir);
  } catch (e) {
    r = { outcome: "failed", file: dir ? join(dir, "handoff.md") : input.cwd, error: e.code ?? e.message };
  }
  if (r.outcome === "delivered") {
    say({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: `HANDOFF from the previous session (saved ${r.saved_at} with /handoff, before /clear). Take it as where this session starts:\n\n${r.text}` } });
  } else if (r.outcome === "consumed") {
    process.stderr.write(`handoff-load: already consumed: ${r.file}; not loaded again\n`);
  } else if (r.outcome === "expired") {
    process.stderr.write(`handoff-load: expired: ${r.file} was saved ${r.saved_at}, over 24 hours ago; not loaded, left in place\n`);
  } else if (r.outcome === "failed") {
    process.stderr.write(`handoff-load: failed: ${r.file}: ${r.error}\n`);
    say({ systemMessage: `Orbit /handoff: could not load the handoff at ${r.file} (${r.error}). Nothing was loaded and the file was not moved; check the folder's permissions, then /clear again or read it by hand.` });
  }
} catch { /* never block a session */ }
process.exit(0);
