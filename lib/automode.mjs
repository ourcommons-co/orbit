import { writeAtomic, withLock } from "../plugin/lib/state.mjs";
// automode.mjs: every adopted project's auto-mode rules, in Claude Code's user settings.
//
// Claude Code reads `autoMode` only from user, managed and --settings scopes, never from a repository's
// .claude/settings.json, so a project's auto-mode rules cannot ship with it. Each project lists them in
// its Orbit config (autoMode.environment, autoMode.soft_deny and, rarely, autoMode.allow), and Orbit
// writes them into ~/.claude/settings.json on every machine that adopts it (orbit adopt, install.sh).
//
// Orbit replaces only the rules it wrote itself. It remembers them in ~/.config/orbit/automode.json, so a
// rule a project drops is removed on the next run, and a rule someone added by hand is kept, ahead of
// Orbit's. A rule that is already there, word for word, is not written twice.
import { existsSync, readFileSync } from "node:fs";

const OWNED = ["environment", "soft_deny", "allow"];

/** The autoMode lists for a set of projects' configs (each { autoMode }), in order, without repeats. */
export function mergedAutoMode(configs) {
  const out = { environment: [], soft_deny: [], allow: [] };
  for (const c of configs) {
    for (const [k, list] of Object.entries(c.autoMode ?? {})) {
      if (!(k in out)) continue;
      for (const rule of list) if (!out[k].includes(rule)) out[k].push(rule);
    }
  }
  return out;
}

/**
 * settings with these autoMode lists, or null when they are already there. `owned` is what Orbit wrote last
 * time: those rules are replaced; every other rule in a list is kept, ahead of Orbit's.
 */
export function applyAutoMode(settings, lists, owned = {}) {
  const current = settings.autoMode ?? {};
  const next = { ...current };
  for (const k of OWNED) {
    const want = lists[k] ?? [];
    const mine = new Set(owned[k] ?? []);
    const keep = (current[k] ?? []).filter((r) => !mine.has(r) && !want.includes(r));
    const merged = [...keep, ...want];
    if (merged.length || k in current) next[k] = merged;
  }
  if (JSON.stringify(next) === JSON.stringify(current)) return null;
  return { ...settings, autoMode: next };
}

const readJson = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback);

/** Write through a temp file and rename: through a symlink to its target, keeping the file's mode (0600 when new). */


/**
 * Write the lists into a settings file: "ok" (already there), "would" (check) or "set". `stateFile` holds the
 * rules Orbit wrote, updated with them.
 */
export function writeAutoMode(file, lists, options = {}) {
  return options.check ? writeAutoModeUnlocked(file, lists, options) : withLock(`${file}.orbit-lock`, () => writeAutoModeUnlocked(file, lists, options));
}

function writeAutoModeUnlocked(file, lists, { check = false, stateFile } = {}) {
  const settings = readJson(file, {});
  const owned = stateFile ? readJson(stateFile, {}) : {};
  const next = applyAutoMode(settings, lists, owned);
  const ownedNext = Object.fromEntries(OWNED.map((k) => [k, lists[k] ?? []]));
  const stateStale = stateFile && JSON.stringify(owned) !== JSON.stringify(ownedNext);
  if (!next && !stateStale) return "ok";
  if (check) return next ? "would" : "ok";
  if (next) writeAtomic(file, `${JSON.stringify(next, null, 2)}\n`);
  if (stateFile) writeAtomic(stateFile, `${JSON.stringify(ownedNext, null, 2)}\n`);
  return next ? "set" : "ok";
}
