// The yolo event log: one JSON line per hook event, per repository (docs/superpowers/specs/2026-10-06-yolo-mode-design.md §4).
// Hooks write it; agents never do. Writing never throws: a hook must not fail on its log.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { orbitStateDir } from "./autonomy.mjs";

const safe = (name) => String(name || "unnamed").replace(/[^A-Za-z0-9_-]/g, "_");

export function logFile(name, env = process.env, home = env.HOME || homedir()) {
  return join(orbitStateDir(env, home), "yolo", `${safe(name)}.jsonl`);
}

export function logEvent(name, event, fields = {}, { env = process.env, home = env.HOME || homedir(), now = new Date() } = {}) {
  try {
    const f = logFile(name, env, home);
    mkdirSync(dirname(f), { recursive: true });
    appendFileSync(f, `${JSON.stringify({ at: now.toISOString(), event, ...fields })}\n`);
  } catch { /* the log is best effort */ }
}

export function readLog(name, { env = process.env, home = env.HOME || homedir() } = {}) {
  const f = logFile(name, env, home);
  if (!existsSync(f)) return [];
  return readFileSync(f, "utf8").split("\n").filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
}
