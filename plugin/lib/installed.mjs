#!/usr/bin/env node
// installed.mjs: which Orbit checkout this machine runs, its "installed copy", so that improving Orbit never means
// editing the code in use (AGENTS.md). install.sh records it in two places, and either counts:
//   - the Orbit block in ~/.zshrc (export ORBIT_HOME="..."): the shell layer and the orbit command run from there;
//   - the orbit marketplace in ~/.claude/plugins/known_marketplaces.json: the Claude plugin is refreshed from there.
// Both normally name one folder. A folder that no longer exists is not an installed copy. Paths are compared after
// resolving symlinks (and, on macOS, case), so ~/orbit and a symlink to it are one copy.
//
//   node plugin/lib/installed.mjs              print each installed copy, one per line
//   node plugin/lib/installed.mjs where <dir>  print "installed <copy>" (dir is inside an installed copy),
//                                              "other <copy>" (an installed copy exists and dir is not in it)
//                                              or "none" (nothing is installed on this machine)
//   node plugin/lib/installed.mjs behind      print "<behind|unknown> <ahead-or-dirty 0|1|unknown> <epoch ms>"
//                                              --cached only reads the cache; --pane renders the incoming commits
import { readFileSync, realpathSync, lstatSync, readlinkSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ZSH_BEGIN = "# >>> orbit (install.sh manages this block) >>>";
const ZSH_END = "# <<< orbit <<<";

const real = (p) => { try { return realpathSync.native(p); } catch { return null; } };

/** The installed copies named on this machine, resolved, without duplicates. Missing registry files name none; unreadable or malformed registries refuse the check. */
export function installedCopies({ home = homedir() } = {}) {
  const named = [];
  try {
    const rc = readFileSync(join(home, ".zshrc"), "utf8");
    const from = rc.indexOf(ZSH_BEGIN), to = rc.indexOf(ZSH_END, from);
    const m = from >= 0 && to > from && rc.slice(from, to).match(/^export ORBIT_HOME="((?:[^"\\]|\\.)+)"$/m);
    if (m) named.push(m[1].replace(/\\([\\"$`])/g, "$1"));
  } catch (e) { if (e.code !== "ENOENT") throw e; }
  try {
    const known = JSON.parse(readFileSync(join(home, ".claude", "plugins", "known_marketplaces.json"), "utf8"));
    if (known?.orbit?.source?.source === "directory" && known.orbit.source.path) named.push(known.orbit.source.path);
  } catch (e) { if (e.code !== "ENOENT") throw e; }
  return [...new Set(named.map(real).filter(Boolean))];
}

/** A path resolved through its nearest existing folder, so a file that does not exist yet still resolves. */
export function resolvePath(p, cwd = process.cwd(), depth = 0) {
  if (typeof p !== "string" || !p || p.includes("\0")) throw new Error("invalid path in installed-copy check");
  if (depth > 40) throw new Error("too many symlinks in installed-copy check");
  // Walk components before normalising '..': a symlink followed by '..' refers to its target's parent.
  let current = isAbsolute(p) ? sep : resolvePath(cwd, process.cwd(), depth + 1);
  for (const part of p.split(sep)) {
    if (!part || part === ".") continue;
    if (part === "..") { current = dirname(current); continue; }
    const next = join(current, part);
    try {
      current = lstatSync(next).isSymbolicLink()
        ? resolvePath(readlinkSync(next), current, depth + 1) : (real(next) ?? next);
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
      current = next;
    }
  }
  return current;
}

/** The installed copy holding path, or null. */
export function copyHolding(path, copies) {
  return copies.find((c) => path === c || path.startsWith(c.endsWith(sep) ? c : c + sep)) ?? null;
}

/** Where dir stands: { state: "installed" | "other" | "none", copy }. */
export function where(dir, { home = homedir() } = {}) {
  const copies = installedCopies({ home });
  if (!copies.length) return { state: "none", copy: null };
  const holding = copyHolding(resolvePath(dir), copies);
  return holding ? { state: "installed", copy: holding } : { state: "other", copy: copies[0] };
}

if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) {
  const [cmd, dir] = process.argv.slice(2);
  if (!cmd) {
    for (const c of installedCopies()) console.log(c);
  } else if (cmd === "behind") {
    // Let this module finish loading before the advisory imports installedCopies from it.
    import('./installed-behind.mjs').then(({ installedBehind, updatePane }) => {
      const s = installedBehind({ cachedOnly: process.argv.includes('--cached') });
      if (process.argv.includes('--pane')) process.stdout.write(updatePane(s));
      else console.log(`${s.behind ?? 'unknown'} ${s.blocked === null ? 'unknown' : Number(s.blocked)} ${s.checkedAt} ${s.previous ?? '-'}`);   // previous: ROLL BACK's version
    });
  } else if (cmd === "where" && dir) {
    const w = where(dir);
    console.log(w.copy ? `${w.state} ${w.copy}` : w.state);
  } else {
    console.error("usage: node plugin/lib/installed.mjs [where <dir> | behind [--cached] [--pane]]");
    process.exitCode = 2;
  }
}
