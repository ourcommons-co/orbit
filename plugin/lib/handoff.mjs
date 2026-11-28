// handoff.mjs: where /handoff keeps a session's handoff and what state it is in, shared by scripts/handoff-save.mjs
// and hooks/handoff-load.mjs (the Orbit plugin). Spec: tests/handoff.test.mjs, tests/handoff-delivery.test.mjs.
//
// Both sides key the folder by the canonical directory (its real path), so a symlink alias of the session's folder
// names the same handoff as the folder itself; a lexical path would give the two sides different folders and the
// handoff would never load. A handoff is one of: pending (saved, under 24 hours old), expired (older; left alone),
// consumed (loaded once, renamed handoff.consumed.md) or missing. Delivering renames it to consumed before anyone
// sees its text, so a file that cannot be moved is never injected, let alone twice.
import { readFileSync, realpathSync, renameSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { claudeHome, projectSlug } from "./claude-paths.mjs";
import { containedPath } from "./paths.mjs";
import { withLock } from "./state.mjs";

export const MAX_AGE_MS = 24 * 3600 * 1000;

/** dir's real path; a folder that does not exist yet keeps its absolute path. */
export function canonicalDir(dir) {
  const abs = resolve(dir);
  try { return realpathSync(abs); } catch { return abs; }
}

/** <claude home>/projects/<slug of cwd's canonical folder>: where cwd's handoff lives. */
export function handoffDir(cwd, env = process.env) {
  return join(claudeHome(env), "projects", projectSlug(canonicalDir(cwd)));
}

/** The handoff's state in dir, without changing anything: { outcome, file, saved_at? }. Throws when it cannot tell. */
export function handoffStatus(dir, now = Date.now()) {
  const file = containedPath(dir, "handoff.md");
  const saved = statSync(file, { throwIfNoEntry: false });
  if (saved) {
    if (!saved.isFile()) throw Object.assign(new Error(`${file} is not a regular file`), { code: "ENOTFILE" });
    return { outcome: now - saved.mtimeMs > MAX_AGE_MS ? "expired" : "pending", file, saved_at: saved.mtime.toISOString() };
  }
  const consumed = containedPath(dir, "handoff.consumed.md");
  const was = statSync(consumed, { throwIfNoEntry: false });
  return was?.isFile() ? { outcome: "consumed", file: consumed, saved_at: was.mtime.toISOString() } : { outcome: "missing", file };
}

/**
 * Takes a pending handoff once: renames it to handoff.consumed.md, then returns { outcome: "delivered", text, ... }.
 * Any other state comes back as handoffStatus gives it, untouched. Throws when the state cannot be read or the
 * rename fails, having delivered nothing.
 */
export function consumeHandoff(dir, now = Date.now()) {
  const before = handoffStatus(dir, now);
  if (before.outcome !== "pending") return before;
  return withLock(join(dir, ".handoff.lock"), () => {
    const state = handoffStatus(dir, now);
    if (state.outcome !== "pending") return state;
    const text = readFileSync(state.file, "utf8");
    renameSync(state.file, containedPath(dir, "handoff.consumed.md"));
    return { ...state, outcome: "delivered", text };
  });
}

/** Which provider ran the caller, from its environment: claude, codex, or unknown when neither or both. */
export function handoffProvider(env = process.env) {
  const claude = Boolean(env.CLAUDECODE), codex = Boolean(env.CODEX_THREAD_ID);
  return claude === codex ? "unknown" : claude ? "claude" : "codex";
}
