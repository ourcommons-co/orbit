#!/usr/bin/env node
// handoff-save.mjs: saves a session's handoff for /handoff (the Orbit plugin), so the next session after /clear
// starts from it. Spec: tests/handoff.test.mjs, tests/handoff-diagnostics.test.mjs.
//
// The handoff comes on stdin and goes to <claude home>/projects/<slug of the session's folder's real path>/handoff.md
// (lib/handoff.mjs), so each worktree has its own and a symlink alias of the folder names the same one.
// hooks/handoff-load.mjs loads it on the next Claude Code /clear in that folder, once. It is also copied to the
// clipboard when pbcopy, wl-copy or xclip is on PATH, as a backup; a missing or failing clipboard never fails the save.
//
// It reports three lines, each on its own: disk (saved, or the write error), clipboard (copied, or what each tool did)
// and next (what the operator does now). Only Claude Code runs the loader: Codex, or a caller it cannot tell, is
// given a manual recovery instead of a /clear promise. No line carries the handoff's text.
//
// Usage: node handoff-save.mjs [--cwd <dir>] < handoff.md      (dir defaults to the current directory)
// Exit codes: 0 saved · 1 empty handoff or usage error · 3 write error.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalDir, handoffDir, handoffProvider } from "../lib/handoff.mjs";

import { writeAtomic, withLock } from "../lib/state.mjs";
import { containedPath } from "../lib/paths.mjs";

const CLIPBOARDS = [["pbcopy"], ["wl-copy"], ["xclip", "-selection", "clipboard"]];
const CLIPBOARD_TIMEOUT_MS = 3000;
const LOADER = fileURLToPath(new URL("../hooks/handoff-load.mjs", import.meta.url));

/** What one clipboard tool's run came to, when it did not copy. */
function clipboardFailure(cmd, r) {
  if (r.error?.code === "ENOENT") return `${cmd} not found`;
  if (r.error?.code === "ETIMEDOUT") return `${cmd} timed out after ${CLIPBOARD_TIMEOUT_MS} ms`;
  if (r.error) return `${cmd} could not run: ${r.error.code ?? r.error.message}`;
  return r.signal ? `${cmd} ended by ${r.signal}` : `${cmd} exited ${r.status}`;
}

/** Copies text to the first clipboard tool that takes it: { copied: its name or null, failures: [what each did] }. */
function copyToClipboard(text) {
  const failures = [];
  for (const [cmd, ...args] of CLIPBOARDS) {
    // xclip stays alive to serve the selection: ignore its output so the wait ends when it detaches.
    const r = spawnSync(cmd, args, { input: text, stdio: ["pipe", "ignore", "ignore"], timeout: CLIPBOARD_TIMEOUT_MS });
    if (!r.error && r.status === 0) return { copied: cmd, failures };
    failures.push(clipboardFailure(cmd, r));
  }
  return { copied: null, failures };
}

/** The clipboard line's text. */
function clipboardOutcome({ copied, failures }) {
  if (copied) return `copied to the clipboard with ${copied}`;
  const why = failures.every(f => f.endsWith(" not found"))
    ? `no clipboard tool on PATH: ${CLIPBOARDS.map(([cmd]) => cmd).join(", ")}` : failures.join("; ");
  return `not copied (${why}); the saved file is unaffected`;
}

/** The next line's text: what carries this handoff into the next session, for the provider that ran the save. */
function nextStep(provider, { file, cwd, copied }) {
  const byHand = `give the next session the handoff by hand: ${copied ? "paste it from the clipboard, or " : ""}ask it to read ${file}`;
  if (provider === "claude") {
    return `type /clear. Orbit's SessionStart hook loads this handoff into the new session once, within 24 hours. If the new session does not start from it, check it with: node "${LOADER}" --status --cwd "${cwd}"`;
  }
  const pending = `The file stays pending: a Claude Code /clear in ${cwd} within 24 hours would still load it once.`;
  if (provider === "codex") return `Codex does not run Orbit's handoff loader, so /clear there will not load this handoff; ${byHand}. ${pending}`;
  return `no Orbit handoff loader is known to run for this caller. In Claude Code with the Orbit plugin, type /clear in ${cwd} to load it once within 24 hours; anywhere else, ${byHand}.`;
}

const argv = process.argv.slice(2);
let cwd = process.cwd();
if (argv.length) {
  if (argv[0] !== "--cwd" || !argv[1] || argv.length > 2) {
    process.stderr.write("usage: node handoff-save.mjs [--cwd <dir>] < handoff.md\n");
    process.exit(1);
  }
  cwd = resolve(argv[1]);
}
cwd = canonicalDir(cwd);

const text = readFileSync(0, "utf8");
if (!text.trim()) {
  process.stderr.write("handoff-save: the handoff is empty; nothing saved\n");
  process.exit(1);
}

const dir = handoffDir(cwd);
const file = join(dir, "handoff.md");
try {
  withLock(join(dir, ".handoff.lock"), () => writeAtomic(containedPath(dir, "handoff.md"), text));
} catch (e) {
  process.stderr.write(`handoff-save: disk: write failed: ${e.message}\n`);
  process.stderr.write("handoff-save: clipboard: not attempted (the save failed first)\n");
  process.stderr.write("handoff-save: next: nothing was saved and nothing will load on /clear; show the operator the handoff so they can copy it by hand.\n");
  process.exit(3);
}

const clip = copyToClipboard(text);
process.stdout.write(`handoff-save: disk: saved ${file}\n`);
process.stdout.write(`handoff-save: clipboard: ${clipboardOutcome(clip)}\n`);
process.stdout.write(`handoff-save: next: ${nextStep(handoffProvider(), { file, cwd, copied: clip.copied })}\n`);
