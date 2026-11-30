// hygiene.mjs: the machine hygiene step of orbit adopt, orbit adopt --all, orbit update and install.sh (lib/adopt.mjs).
//
// Orbit's worktree model makes file events in bulk: each new worktree's install writes hundreds of thousands of files,
// and each clean-up deletes them again. On macOS three consumers read every one of them: fseventsd, Spotlight (mds) and
// Time Machine; a laptop's fseventsd once sat at 100 to 166% CPU and 3 GB resident for 19 days, until a reboot
// (docs/OPS-MENU.md, WORKTREES). This step keeps two of those consumers away from the folders those events happen in
// and turns off the git maintenance that walks them. For each adopted project, its worktrees folder (paths.worktrees)
// and <main>/.claude/worktrees, and once for wt clean's trash, ~/.cache/wt-trash:
//   Time Machine   tmutil addexclusion (sticky, per folder: the reliable half); the folder is made if missing
//   Spotlight      a .metadata_never_index file in the folder: best effort, since recent macOS honours it only at a
//                  volume's root; never where git would see it (a folder inside a checkout that does not ignore it)
// and in each project's main checkout (every platform), maintenance.auto false and gc.auto 0 in its git config. Then,
// on macOS, the checklist of what Orbit cannot do or check: Spotlight's own privacy list for the same folders, and the
// reboot a wedged fseventsd needs. On every platform, an advisory note names occupied nested worktree folders
// missing from the root watchman ignore_dirs, when watchman is installed; no watchman command runs.
//
// One report line per action: ok (already so), set (done now), would (--check: would do), FAIL (the line names the
// folder and the error; never a thrown error). A second run reports every line ok. The checklist's status is note,
// which leaves the exit code 0 (report() in adopt.mjs): Orbit cannot read Spotlight's privacy list (it lives in the
// volume's root-owned configuration), so a manual line would make every update exit 3. --no-hygiene (skip) prints one
// line instead. tmutil is ORBIT_TMUTIL when set (the tests' stand-in); every command runs through `run`.
import { spawnSync } from "node:child_process";
import { accessSync, constants, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { loadProject } from "../plugin/lib/config.mjs";

export const MARKER = ".metadata_never_index";

const step = (status, name, detail) => ({ status, step: name, detail });
const tilde = (p, home) => (p && p.startsWith(`${home}/`) ? `~/${p.slice(home.length + 1)}` : p);
const lastLine = (s) => (s || "").trim().split("\n").pop();

/**
 * A command's { code, stdout, stderr }; a command that cannot start, or runs past its minute, is a nonzero code with
 * its error. tmutil addexclusion can take ten seconds or more on a busy Mac; only the first run makes those calls.
 */
export function runner(cmd, args, { env = process.env } = {}) {
  const r = spawnSync(cmd, args, { env, encoding: "utf8", timeout: 60_000 });
  return { code: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr || r.error?.message || "" };
}

/** The checklist the step prints on macOS, for the folders it excluded. */
export function checklist(folders, home = homedir()) {
  return [
    "what Orbit cannot do or check for you:",
    `      1. System Settings > Spotlight > Search Privacy: add ${folders.map((f) => tilde(f, home)).join(", ")} (Spotlight may ignore their ${MARKER})`,
    "      2. If orbit load check warns fseventsd-wedged, reboot: sudo killall fseventsd and sudo launchctl kickstart -k system/com.apple.fseventsd both fail under System Integrity Protection",
  ].join("\n");
}

/** The folders each main checkout's worktrees live in: paths.worktrees and <main>/.claude/worktrees. */
function projectFolders(main, home) {
  const r = loadProject(main, { home, warn: () => {} });
  return [r.worktrees, join(main, ".claude", "worktrees")];
}

/** Find the executable without invoking it: even a version query can start watchman's daemon. */
function watchmanInstalled(env) {
  const command = env.ORBIT_WATCHMAN || "watchman";
  const candidates = command.includes("/") ? [command] : (env.PATH || "").split(delimiter).map((p) => join(p, command));
  return candidates.some((p) => {
    try { accessSync(p, constants.X_OK); return statSync(p).isFile(); } catch { return false; }
  });
}

const inside = (main, folder) => {
  const rel = relative(main, folder);
  return rel !== "" && rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
};

function holdsWorktrees(folder) {
  try {
    return readdirSync(folder, { withFileTypes: true }).some((entry) => {
      if (!entry.isDirectory()) return false;
      try { return statSync(join(folder, entry.name, ".git")).isFile(); } catch { return false; }
    });
  } catch { return false; }
}

/** Advisory only: root config coverage says nothing about an already-running watch. */
function watchmanNote(main, folders, home) {
  const occupied = [...new Set(folders)].filter((f) => inside(main, f) && holdsWorktrees(f));
  if (!occupied.length) return null;
  let ignores = [], problem = "";
  try {
    const config = JSON.parse(readFileSync(join(main, ".watchmanconfig"), "utf8"));
    if (!config || typeof config !== "object" || Array.isArray(config) ||
        (config.ignore_dirs !== undefined && (!Array.isArray(config.ignore_dirs) || config.ignore_dirs.some((p) => typeof p !== "string")))) {
      throw new Error("expected an object with an optional ignore_dirs array of strings");
    }
    ignores = config.ignore_dirs || [];
  } catch (e) {
    if (e.code !== "ENOENT") problem = `cannot read or malformed .watchmanconfig (${e.message.replace(/\s+/g, " ")}); `;
  }
  const uncovered = occupied.filter((f) => !ignores.some((p) => {
    if (!p || isAbsolute(p)) return false;
    const ignored = resolve(main, p);
    return ignored === f || inside(ignored, f);
  }));
  if (!uncovered.length) return null;
  const names = uncovered.map((f) => JSON.stringify(relative(main, f))).join(", ");
  return step("note", "hygiene", `${tilde(main, home)}: watchman: ${problem}an enclosing watched root can include worktrees in ${uncovered.map((f) => tilde(f, home)).join(", ")}; run the project's test clients with watchman off, then add ${names} to the root .watchmanconfig ignore_dirs (a client in an ignored nested worktree can see no files); after editing, run watchman watch-del ${JSON.stringify(main)} and re-add the watch: watchman reads config only when a watch starts (docs/OPS-MENU.md, WORKTREES)`);
}

/** The nearest folder of p that exists, so git can be asked about a path not made yet. */
function existing(p) {
  let d = p;
  while (!existsSync(d) && dirname(d) !== d) d = dirname(d);
  return d;
}

/**
 * The hygiene step for the main checkouts in `mains`: an array of report steps (see the header). check writes
 * nothing; skip (--no-hygiene) returns its one line. With no main checkout there is nothing to do.
 */
export function hygieneStep({ mains = [], check = false, skip = false, env = process.env, home = homedir(), platform = process.platform, run = runner } = {}) {
  if (skip) return [step("ok", "hygiene", "skipped (--no-hygiene): no Time Machine or Spotlight exclusions, no git maintenance change")];
  if (!mains.length) return [];
  const out = [], folders = [];
  const mac = platform === "darwin";
  const tmutil = env.ORBIT_TMUTIL || "tmutil";
  const watchman = watchmanInstalled(env);
  for (const main of mains) {
    try {
      const project = projectFolders(main, home);
      for (const f of project) if (!folders.includes(f)) folders.push(f);
      const note = watchman && watchmanNote(main, project, home);
      if (note) out.push(note);
    } catch (e) { out.push(step("FAIL", "hygiene", `${tilde(main, home)}: cannot read its worktrees folder: ${e.message}`)); }
  }
  const trash = join(home, ".cache", "wt-trash");
  if (!folders.includes(trash)) folders.push(trash);

  for (const f of folders) {
    const where = tilde(f, home);
    if (!mac) {
      out.push(step("ok", "hygiene", `${where}: Time Machine exclusion: not macOS`));
      out.push(step("ok", "hygiene", `${where}: Spotlight ${MARKER}: not macOS`));
      continue;
    }
    // Time Machine: tmutil isexcluded, else addexclusion (the folder made first, so the exclusion has a target).
    const there = existsSync(f);
    const now = there ? run(tmutil, ["isexcluded", f], { env }) : null;
    if (now && now.code === 0 && now.stdout.includes("[Excluded]")) out.push(step("ok", "hygiene", `${where}: excluded from Time Machine`));
    else if (check) out.push(step("would", "hygiene", `${where}: ${there ? "" : "make the folder and "}exclude it from Time Machine (tmutil addexclusion)`));
    else {
      let failed = null;
      try { mkdirSync(f, { recursive: true }); } catch (e) { failed = `cannot make the folder: ${e.message}`; }
      const r = failed ? null : run(tmutil, ["addexclusion", f], { env });
      if (r && r.code !== 0) failed = `tmutil addexclusion failed: ${lastLine(r.stderr || r.stdout) || `exit ${r.code}`}`;
      out.push(failed ? step("FAIL", "hygiene", `${where}: ${failed}`) : step("set", "hygiene", `${where}: excluded from Time Machine (tmutil addexclusion)`));
    }
    // Spotlight: the marker, unless git would see it (a folder inside a checkout that does not ignore the path).
    const marker = join(f, MARKER);
    if (existsSync(marker)) { out.push(step("ok", "hygiene", `${where}: ${MARKER} present (Spotlight, best effort)`)); continue; }
    const ignored = run("git", ["-C", existing(f), "check-ignore", "-q", marker], { env });
    if (ignored.code === 1) { out.push(step("ok", "hygiene", `${where}: no ${MARKER}: git would see it there (Spotlight, best effort; the checklist covers the folder)`)); continue; }
    if (check) { out.push(step("would", "hygiene", `${where}: write ${MARKER} (Spotlight, best effort)`)); continue; }
    try {
      mkdirSync(f, { recursive: true });
      writeFileSync(marker, "");
      out.push(step("set", "hygiene", `${where}: wrote ${MARKER} (Spotlight, best effort)`));
    } catch (e) { out.push(step("FAIL", "hygiene", `${where}: cannot write ${MARKER}: ${e.message}`)); }
  }

  // Git: no automatic maintenance or gc in the main checkout (the git-maintenance warning of orbit load check).
  for (const main of mains) {
    const where = tilde(main, home);
    for (const [key, type, value] of [["maintenance.auto", "bool", "false"], ["gc.auto", "int", "0"]]) {
      const r = run("git", ["-C", main, "config", `--type=${type}`, "--get", key], { env });
      if (r.code === 0 && r.stdout.trim() === value) out.push(step("ok", "hygiene", `${where}: git ${key} is ${value}`));
      else if (check) out.push(step("would", "hygiene", `${where}: git config ${key} ${value}`));
      else {
        const w = run("git", ["-C", main, "config", key, value], { env });
        out.push(w.code === 0 ? step("set", "hygiene", `${where}: git ${key} is ${value} now (git config ${key} ${value})`)
          : step("FAIL", "hygiene", `${where}: git config ${key} ${value} failed: ${lastLine(w.stderr) || `exit ${w.code}`}`));
      }
    }
  }
  if (mac) out.push(step("note", "checklist", checklist(folders, home)));
  return out;
}
