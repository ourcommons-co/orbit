// adopt.mjs: what `orbit adopt` and `orbit update` do (bin/orbit).
//
// A repository adopts Orbit with one committed file, .orbit/config.json (docs/CONFIG.md), and one command:
//
//   orbit adopt [dir] [--default] [--check]
//
// which, for the repository holding dir (default: the current directory):
//   config     validates the config (nothing else happens while it is invalid)
//   register   adds its main checkout to ~/.config/orbit/projects (the first, or --default, is the default
//              project: the one the shell layer and Agent Deck use outside any adopted repository)
//   hygiene    keeps Time Machine and Spotlight out of its worktree folders and wt clean's trash, turns off automatic
//              git maintenance in its main checkout, then prints the checklist of what Orbit cannot do
//              (lib/hygiene.mjs; --no-hygiene skips it with one line)
//   auto-mode  writes every adopted project's auto-mode rules into ~/.claude/settings.json (lib/automode.mjs)
//   deck       on macOS, compiles ~/Applications/Agent Deck.app for the default project when it changed
//
// The workflow then reaches it without another step: the shell layer (ops/, sourced by Orbit's block in
// ~/.zshrc) finds the project from its config, and the Orbit plugin's hooks act in any repository with a
// config. Every step looks before it writes; --check writes nothing.
//
//   orbit update [--check] [--no-hygiene]
//
// pulls the Orbit checkout (fast-forward only), installs its npm dependencies when they changed, refreshes
// the Claude plugin from the checkout (claude plugin marketplace update orbit; claude plugin update
// orbit@orbit), then re-adopts every registered project, so a change committed in Orbit reaches every
// project with no edit in any of them. It refuses while the checkout has changes of its own (uncommitted, or
// commits its remote does not have): the copy a machine runs matches the remote, and work happens in a dev copy.
//
// adopt, update and deck write this machine's state from the checkout running them, so from any checkout other
// than the one the machine runs (plugin/lib/installed.mjs) they refuse unless --check (devCopyStep, AGENTS.md).
import { reason } from './child-reason.mjs';
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, platform, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { where, installedCopies } from "../plugin/lib/installed.mjs";
import { checkFreezes, describeFreeze } from './freeze.mjs';
import { behindWhat, installedBehind, readFollow } from '../plugin/lib/installed-behind.mjs';
import { CONFIG_FILE, loadProject, mainCheckout, omitUnknown, projects, readConfig, register, registryFile, validate } from "../plugin/lib/config.mjs";
import { mergedAutoMode, writeAutoMode } from "./automode.mjs";
import { builtinBacklog } from './builtin-backlog.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { codexAgentsStep } from './codex-agents.mjs';
import { codexHooksStep, codexWorkerHooksSteps } from './codex-hooks.mjs';
import { antigravityPluginStep } from './antigravity-plugin.mjs';
import { orbitSkillsSteps, personalSyncSteps } from './personal-sync.mjs';
import { inputThemeSteps } from './input-theme.mjs';
import { hygieneStep } from './hygiene.mjs';
import { kindGaps, OPEN, readTasks } from '../ops/backlog_cli.mjs';
import { KINDS } from '../ops/templates.mjs';
import { acquireActivation, updateRecoveryNotice } from './update-gate.mjs';
import { updateTransaction, updateLiveRuns } from './update-transaction.mjs';
import { diagramsStep } from '../ops/diagrams.mjs';
import { toolsStep } from './tools.mjs';
import { parseVersion } from './versions.mjs';

export const ORBIT_HOME = fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "");

const step = (status, name, detail) => ({ status, step: name, detail });
const tilde = (p, home) => (p && p.startsWith(`${home}/`) ? `~/${p.slice(home.length + 1)}` : p);

const appleString = (s) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r/g, "\\r").replace(/\n/g, "\\n");

/** The rendered Agent Deck script for a project: ops/agent-deck.applescript with its paths filled in. */
export function deckScript(r, orbit = ORBIT_HOME) {
  return readFileSync(join(orbit, "ops", "agent-deck.applescript"), "utf8")
    .replace(/__ORBIT_MAIN__|__ORBIT_WT__|__ORBIT_DECK_KEY__/g, key => key === "__ORBIT_DECK_KEY__"
      ? createHash('sha256').update(r.main).digest('hex').slice(0, 24)
      : appleString(key === "__ORBIT_MAIN__" ? r.main : r.worktrees));
}

/** Where Agent Deck.app is compiled: ORBIT_DECK_APP, else ~/Applications/Agent Deck.app. */
export const deckApp = (env = process.env, home = homedir()) => env.ORBIT_DECK_APP || join(home, "Applications", "Agent Deck.app");

/** Orbit's mark for the deck's icon (assets/mark.icns, built by ops/icon.mjs), or null where it was not built. */
export function deckIcon(orbit = ORBIT_HOME) {
  const icon = join(orbit, "assets", "mark.icns");
  return existsSync(icon) ? icon : null;
}

/**
 * Compile Agent Deck for the default project when its script or icon changed: "ok", "would", "set" or "skip:<why>".
 * The SHA-256 of the rendered script and Orbit's mark is kept in the app bundle, so an unchanged deck is never
 * recompiled. The mark replaces the applet's generic icon; without one the deck keeps it, hashed as the script alone.
 */
export function compileDeck(r, { check = false, env = process.env, home = homedir(), orbit = ORBIT_HOME } = {}) {
  const osacompile = env.ORBIT_OSACOMPILE || "osacompile";
  if (!env.ORBIT_OSACOMPILE && platform() !== "darwin") return "skip:not macOS";
  if (spawnSync("sh", ["-c", 'command -v "$1"', "orbit-lookup", osacompile]).status !== 0) return "skip:osacompile not found";
  const app = deckApp(env, home);
  const script = deckScript(r, orbit);
  const icon = deckIcon(orbit);
  const hash = createHash("sha256").update(script);
  if (icon) hash.update(readFileSync(icon));
  const sha = hash.digest("hex");
  const stamp = join(app, "Contents", "Resources", "orbit-deck.sha256");
  if (existsSync(stamp) && readFileSync(stamp, "utf8").trim() === sha) return "ok";
  if (check) return "would";
  const dir = mkdtempSync(join(tmpdir(), "orbit-deck-"));
  try {
    const src = join(dir, "agent-deck.applescript");
    writeFileSync(src, script);
    mkdirSync(dirname(app), { recursive: true });
    const res = spawnSync(osacompile, ["-o", app, src], { encoding: "utf8" });
    if (res.status !== 0) throw new Error(`osacompile failed: ${(res.stderr || "").trim()}`);
    mkdirSync(dirname(stamp), { recursive: true });
    if (icon) setDeckIcon(app, icon);
    writeFileSync(stamp, `${sha}\n`);
    resignDeck(app, stamp, env);
    return "set";
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/**
 * Put Orbit's mark in a compiled applet. osacompile also writes an asset catalog (Assets.car) that Info.plist names
 * as CFBundleIconName, and macOS shows that over CFBundleIconFile (applet.icns), so both go.
 */
function setDeckIcon(app, icon) {
  copyFileSync(icon, join(app, "Contents", "Resources", "applet.icns"));
  rmSync(join(app, "Contents", "Resources", "Assets.car"), { force: true });
  const plist = join(app, "Contents", "Info.plist");
  if (existsSync(plist)) {
    const text = readFileSync(plist, "utf8");
    const kept = text.replace(/\n\s*<key>CFBundleIconName<\/key>\s*<string>[^<]*<\/string>/, "");
    if (kept !== text) writeFileSync(plist, kept);
  }
}

/**
 * osacompile signs the applet ad hoc, sealing Contents/Resources; the icon and the stamp written after it break
 * that seal, and macOS's Automation permission keys on the signature. Sign again (ORBIT_CODESIGN, else codesign)
 * when osacompile signed it; on failure drop the stamp, so the next run compiles again.
 */
function resignDeck(app, stamp, env) {
  if (!existsSync(join(app, "Contents", "_CodeSignature"))) return;
  const res = spawnSync(env.ORBIT_CODESIGN || "codesign", ["--force", "--sign", "-", app], { encoding: "utf8" });
  if (res.error || res.status !== 0) {
    rmSync(stamp, { force: true });
    throw new Error(`codesign failed: ${res.error?.message || (res.stderr || "").trim() || `exit ${res.status}`}`);
  }
}

/** A registered project's config as the runtime reads it: unknown keys omitted and named in `ignored`; a malformed known key throws. */
function readPastUnknown(m) {
  const config = readConfig(m);
  const { errors, ignored } = omitUnknown(config, { root: m });
  if (errors.length) throw new Error(`${m}: ${errors.join("; ")}`);
  return { config, ignored };
}

/**
 * The auto-mode step for the registered projects (plus `extra`, a main checkout not registered yet). A registered
 * project's config is read as the runtime reads it (the project step says which keys it ignores); `orbit adopt`
 * has already validated `extra` strictly.
 */
export function autoModeStep({ check, env, home, extra = null }) {
  const mains = [...new Set([...projects(env, home), ...(extra ? [extra] : [])])].filter((m) => existsSync(join(m, CONFIG_FILE)));
  const file = join(env.CLAUDE_CONFIG_DIR || join(home, ".claude"), "settings.json");
  const where = tilde(file, home);
  try {
    const configs = mains.map((m) => readPastUnknown(m).config);
    const lists = mergedAutoMode(configs);
    const n = lists.environment.length + lists.soft_deny.length + lists.allow.length;
    const state = writeAutoMode(file, lists, { check, stateFile: join(dirname(registryFile(env, home)), "automode.json") });
    return step(state, "auto-mode", state === "ok" ? `${where} carries the ${n} auto-mode rule(s) of ${mains.length} project(s)`
      : `${state === "would" ? "would write" : "wrote"} the ${n} auto-mode rule(s) of ${mains.length} project(s) into ${where}`);
  } catch (e) {
    return step("FAIL", "auto-mode", `could not update ${where}: ${e.message}`);
  }
}

/** The deck step for the default project. */
export function deckStep({ check, env, home, orbit }) {
  const def = projects(env, home).find((m) => existsSync(join(m, CONFIG_FILE)));
  if (!def) return step("ok", "deck", "no adopted project yet");
  let r;
  try { r = loadProject(def, { home }); } catch (e) { return step("FAIL", "deck", e.message); }
  try {
    const state = compileDeck(r, { check, env, home, orbit });
    if (state.startsWith("skip:")) return step("ok", "deck", `Agent Deck skipped (${state.slice(5)})`);
    const noIcon = deckIcon(orbit) ? "" : ": no assets/mark.icns, so the icon was not applied";
    return step(state, "deck", `${state === "ok" ? "Agent Deck is current" : `${state === "would" ? "would compile" : "compiled"} Agent Deck`} for ${tilde(def, home)}${noIcon}`);
  } catch (e) { return step("FAIL", "deck", e.message); }
}

/**
 * orbit deck [--check] [--open]: the deck step, then with --open (not --check) the compiled app opened through
 * ORBIT_OPENER, else macOS's `open`. Nothing opens when the deck step failed or skipped, so there is no app.
 */
export function deckCommand({ check = false, open = false, env = process.env, home = homedir(), orbit = ORBIT_HOME } = {}) {
  const deck = deckStep({ check, env, home, orbit });
  if (!open || check || deck.status === "FAIL" || deck.detail.startsWith("Agent Deck skipped")) return [deck];
  const app = deckApp(env, home);
  const res = spawnSync(env.ORBIT_OPENER || "open", [app], { env, encoding: "utf8" });
  if (res.error || res.status !== 0) return [deck, step("FAIL", "open", `could not open ${tilde(app, home)}: ${res.error?.message || (res.stderr || "").trim() || `exit ${res.status}`}`)];
  return [deck, step("ok", "open", `opened ${tilde(app, home)}`)];
}

/** orbit adopt: the steps for one repository. */
export function adopt({ dir = process.cwd(), check = false, makeDefault = false, hygiene = true, env = process.env, home = homedir(), orbit = ORBIT_HOME } = {}) {
  const out = [];
  const main = mainCheckout(dir);
  if (!main) return [step("FAIL", "config", `${dir} is not inside a git repository`)];
  let config;
  try { config = readConfig(main); } catch (e) { return [step("FAIL", "config", e.message)]; }
  if (!config) return [step("FAIL", "config", `${tilde(main, home)} has no ${CONFIG_FILE}: write it first (docs/CONFIG.md), then run orbit adopt again`)];
  const errs = validate(config, { root: main });
  if (errs.length) return [step("FAIL", "config", `${join(tilde(main, home), CONFIG_FILE)}:\n      ${errs.join("\n      ")}`)];
  out.push(step("ok", "config", `${join(tilde(main, home), CONFIG_FILE)} is valid (${config.name}, base ${config.branches.base})`));

  const list = projects(env, home);
  const isDefault = list[0] === main || (!list.length);
  if (list.includes(main) && (!makeDefault || list[0] === main)) out.push(step("ok", "register", `${tilde(main, home)} is adopted${list[0] === main ? " (the default project)" : ""}`));
  else if (check) out.push(step("would", "register", `add ${tilde(main, home)} to ${tilde(registryFile(env, home), home)}${makeDefault || isDefault ? " as the default project" : ""}`));
  else {
    register(main, { env, home, makeDefault });
    out.push(step("set", "register", `added ${tilde(main, home)} to ${tilde(registryFile(env, home), home)}${makeDefault || isDefault ? " as the default project" : ""}`));
  }
  out.push(...hygieneStep({ mains: [main], check, skip: !hygiene, env, home }));
  const diagrams = diagramsStep(main, { check, env, home });
  if (diagrams) out.push(diagrams);
  out.push(autoModeStep({ check, env, home, extra: main }));
  out.push(deckStep({ check, env, home, orbit }));
  return out;
}

/** orbit adopt --all: the hygiene, auto-mode and deck steps for every registered project (install.sh runs it). */
export function adoptAll({ check = false, hygiene = true, env = process.env, home = homedir(), orbit = ORBIT_HOME, checkBacklog = false } = {}) {
  const list = projects(env, home);
  const out = [], adopted = [];
  for (const m of list) {
    if (!existsSync(join(m, CONFIG_FILE))) { out.push(step("manual", "project", `${tilde(m, home)} is registered but has no ${CONFIG_FILE}: remove it from ${tilde(registryFile(env, home), home)} or restore the config`)); continue; }
    try {
      // The runtime's read (loadProject): a key this Orbit does not know is a warning, not a failed update, since
      // the update is what brings the Orbit that knows it (T-MWBXZLZGVXG5). A malformed known key still fails.
      const config = readConfig(m);
      const { errors: errs, ignored } = omitUnknown(config, { root: m });
      out.push(errs.length ? step("FAIL", "project", `${tilde(m, home)}: ${errs.join("; ")}`)
        : ignored.length ? step("warn", "project", `${tilde(m, home)}: ignoring ${ignored.join(", ")}, unknown to this Orbit; each takes effect once the installed Orbit knows it`)
        : step("ok", "project", `${tilde(m, home)} is adopted`));
      if (!errs.length) adopted.push(m);
      if (!errs.length) { const d = diagramsStep(m, { check, env, home }); if (d) out.push(d); }
      if (!errs.length && checkBacklog) {
        const backlog = backlogStep(m, config.backlog, home);
        if (backlog) out.push(backlog);
      }
    } catch (e) { out.push(step("FAIL", "project", e.message)); }
  }
  if (!list.length) out.push(step("ok", "project", "no project adopted yet: run orbit adopt in each repository"));
  out.push(...hygieneStep({ mains: adopted, check, skip: !hygiene, env, home }));
  out.push(autoModeStep({ check, env, home }));
  out.push(deckStep({ check, env, home, orbit }));
  return out;
}

/** A read-only kind-lint advisory; never run the project's CLI or make an update fail. */
export function backlogStep(main, backlog, home = homedir()) {
  if (!builtinBacklog(main, backlog)) return null;
  const project = tilde(main, home);
  try {
    const tasks = readTasks({ root: main, dir: containedPath(main, backlog.dir) });
    const count = tasks.filter((t) => {
      if (!t.fm || t.archived || !OPEN.includes(t.fm.status)) return false;
      const g = kindGaps(t.fm);
      return (t.fm.kind != null && !KINDS.includes(t.fm.kind)) || g.kindMissing || g.uncovered.length || g.foreign.length;
    }).length;
    return count
      ? step('warn', 'backlog', `${project}: ${count} open task(s) fail the kind lint; in this project run backlog_cli.mjs kind --untagged, then backlog_cli.mjs kind <id> <kind> (using ${backlog.cli}); review remaining errors with backlog_cli.mjs lint`)
      : step('ok', 'backlog', `${project}: open tasks pass the kind lint`);
  } catch (e) {
    return step('warn', 'backlog', `${project}: could not check the backlog kind lint: ${e.message}`);
  }
}

const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: "utf8", ...opts });

/**
 * A FAIL step when orbit is not the checkout this machine runs, else null. adopt, update and deck write the
 * machine's state from the checkout running them (Agent Deck, the pull, the plugin refresh), so run from a dev
 * copy they would leave the machine on unmerged code. Nothing installed yet (a first install) is not refused, and
 * ORBIT_ALLOW_DEV_COPY=1 allows it on purpose.
 */
export function devCopyStep({ env = process.env, home = homedir(), orbit = ORBIT_HOME } = {}) {
  if (env.ORBIT_ALLOW_DEV_COPY === "1") return null;
  const w = where(orbit, { home });
  return w.state === "other"
    ? step("FAIL", "copy", `${tilde(orbit, home)} is not the Orbit this machine runs (${tilde(w.copy, home)}): run this from there, or add --check to only look (AGENTS.md; ORBIT_ALLOW_DEV_COPY=1 overrides)`)
    : null;
}

/** Why the checkout differs from its remote (uncommitted changes, or local commits), or null. */
function localChanges(git) {
  if (git("status", "--porcelain", "--untracked-files=no").stdout.trim()) return "uncommitted changes";
  const ahead = Number(git("rev-list", "--count", "@{u}..HEAD").stdout.trim()) || 0;
  return ahead > 0 ? `${ahead} commit(s) its remote does not have` : null;
}

/**
 * Move the checkout to the newest eligible version, never past it and never back, through this Orbit's own
 * `orbit version target`. The step says which version, or why the copy stays where it is.
 */
function moveToVersion(orbit, git, env, home) {
  const here = tilde(orbit, home), head = git("rev-parse", "--short", "HEAD").stdout.trim();
  const child = run(process.execPath, [join(ORBIT_HOME, "ops", "version.mjs"), "target", "--json"], { env: { ...env, ORBIT_HOME: orbit } });
  let found = null;
  try { found = JSON.parse(child.stdout); } catch { /* reported below */ }
  if (!found?.fetched) return step("FAIL", "pull", `${here} stays at ${head}: ${found?.why ?? `cannot read the versions: ${(child.stderr || "").trim()}`}`);
  if (!found.version) return step("note", "pull", `${here} stays at ${head}: no eligible version: ${found.why}`);
  if (run("git", ["-C", orbit, "merge-base", "--is-ancestor", found.commit, "HEAD"], { env }).status === 0) {
    return git("rev-parse", "HEAD").stdout.trim() === found.commit
      ? step("ok", "pull", `${here} is current at version ${found.version} (${head})`)
      : step("ok", "pull", `${here} stays at ${head}: already past version ${found.version}, the newest eligible, and update never moves back`);
  }
  git("merge", "-q", "--ff-only", found.commit);
  return step("set", "pull", `moved ${here} to version ${found.version}: ${head}..${git("rev-parse", "--short", "HEAD").stdout.trim()}`);
}

/**
 * Prepare an exact-version move under the activation gate. Selection can fail before any transaction
 * starts; a successful selection returns the operation to execute inside the checkout phase. The next plain update moves forward.
 */
function prepareExactMove(orbit, git, env, home, version) {
  const here = tilde(orbit, home), head = git("rev-parse", "--short", "HEAD").stdout.trim();
  if (!parseVersion(version)) return step("FAIL", "pull", `${here} stays at ${head}: ${JSON.stringify(version)} is not a version name (YYYY.MM.DD-N; orbit version names them)`);
  const child = run(process.execPath, [join(ORBIT_HOME, "ops", "version.mjs"), "eligible", version, "--json"], { env: { ...env, ORBIT_HOME: orbit } });
  let found = null;
  try { found = JSON.parse(child.stdout); } catch { /* reported below */ }
  if (!found?.fetched) return step("FAIL", "pull", `${here} stays at ${head}: cannot read origin: ${(child.stderr || "").trim()}`);
  if (!found.eligible) return step("FAIL", "pull", `${here} stays at ${head}: version ${version} is not eligible: ${found.reasons.join("; ")}`);
  if (git("rev-parse", "HEAD").stdout.trim() === found.commit) return () => step("ok", "pull", `${here} is at version ${version} already (${head})`);
  const ancestor = (a, b) => run("git", ["-C", orbit, "merge-base", "--is-ancestor", a, b], { env }).status === 0;
  if (ancestor("HEAD", found.commit)) return () => {
    git("merge", "-q", "--ff-only", found.commit);
    return step("set", "pull", `moved ${here} to version ${version}: ${head}..${git("rev-parse", "--short", "HEAD").stdout.trim()}`);
  };
  if (!ancestor(found.commit, "HEAD")) return step("FAIL", "pull", `${here} stays at ${head}: version ${version} is neither before nor after it on main`);
  return () => {
    git("reset", "-q", "--keep", found.commit);
    return step("set", "pull", `moved ${here} BACK to version ${version}, older than the one it ran: ${head} -> ${git("rev-parse", "--short", "HEAD").stdout.trim()}; the next orbit update moves forward again`);
  };
}

/** The one note for update.soak, a key that is retired: a config that still sets it updates as usual. */
function retiredKeys(orbit) {
  try { return "soak" in (JSON.parse(readFileSync(join(orbit, ".orbit", "config.json"), "utf8")).update ?? {}) ? [step("note", "config", "update.soak is retired and ignored: versions are eligible once CI tags them (docs/CONFIG.md)")] : []; }
  catch { return []; }
}

/**
 * orbit update: move Orbit to its newest eligible version (or main's head, with update.follow: main; or exactly the
 * version `to` names, even an older one), its dependencies, the plugin, then every project.
 */
export function update(options = {}) {
  let release;
  try {
    if (!options.check) release = acquireActivation({ home: options.home, env: options.env, mode: 'update' });
    return updateChecked(options);
  } catch (e) { return [step("FAIL", "update", e.message)]; }
  finally { release?.(); }
}

function updateChecked({ check = false, rollback = false, to, hygiene = true, tools = true, allBrew = false, env = process.env, home = homedir(), orbit = ORBIT_HOME, atPhase, automatic = false } = {}) {
  // update() owns activation before reading freezes; startup registers them under that same gate.
  const frozen = checkFreezes({ scope: 'update', allProjects: true, home, mode: automatic ? 'automatic' : 'press' });
  if (!check && frozen.blocked) return [step('FAIL', 'freeze', [...frozen.blocks.map(describeFreeze), ...frozen.notices].join('; '))];
  const out = [];
  if (rollback && to !== undefined) return [step("FAIL", "update", "--rollback and --to cannot be combined")];
  if (check) orbit = installedCopies({ home })[0] || orbit;
  if (!check) { const refused = devCopyStep({ env, home, orbit }); if (refused) return [refused]; }
  const git = (...a) => {
    const r = run("git", ["-C", orbit, ...a], { env: check ? { ...env, GIT_OPTIONAL_LOCKS: "0" } : env });
    if (r.status !== 0) throw new Error(`git ${a[0]} failed: ${(r.stderr || r.error?.message || "unknown error").trim()}`);
    return r;
  };
  const head = git("rev-parse", "--short", "HEAD").stdout.trim();
  const advisory = check ? installedBehind({ readOnly: true, env, home }) : null;
  const changes = localChanges(git) || (advisory?.blocked ? 'local changes or commits' : null);
  if (changes) return [step("FAIL", "pull", `${tilde(orbit, home)} has ${changes}. It is the copy this machine runs and must match its remote: move that work to a dev copy, then put this checkout back (AGENTS.md, "The installed copy has changes")`)];
  out.push(...retiredKeys(orbit));
  const live = updateLiveRuns(projects(env, home));
  const notices = live.map(name => step('warn', 'live-work', `${check ? 'would update' : 'updating'} under ${name}`));
  if (check) {
    const recovery = updateRecoveryNotice(home);
    if (recovery) out.push(step('warn', 'recovery', recovery));
    if (rollback) return [...out, ...notices, step('would', 'rollback', 'restore the recorded last-good checkout and dependencies; plugin and adopter files are not restored')];
    if (to !== undefined) out.push(step("manual", "pull", `--check judges no version: orbit version eligible ${to} says whether update --to may move there`));
    else out.push(advisory.behind === null ? step('manual', 'pull', 'Orbit update status unknown (no fresh successful cached check); open an Ops menu to refresh')
      : advisory.behind > 0 ? step('would', 'pull', `${tilde(orbit, home)} is ${advisory.behind} commit(s) behind ${behindWhat(advisory)}${advisory.target ? ', the newest eligible' : ''}`)
        : advisory.why ? step('note', 'pull', `no eligible version: ${advisory.why}`)
          : step('ok', 'pull', advisory.target ? `up to date with version ${advisory.target}, the newest eligible` : 'up to date'));
    const toolPreview = toolsStep({ check: true, orbit, env, home, allBrew, automatic, skip: !tools }).steps;
    return [...out, ...notices, ...toolPreview, ...refreshUpdate({ check, hygiene, env, home, orbit })];
  }
  // Resolve an explicit target before journaling: a refused selection has no activation to undo.
  const exactMove = to === undefined ? null : prepareExactMove(orbit, git, env, home, to);
  if (exactMove && typeof exactMove !== "function") return [...out, exactMove];
  return [...out, ...updateTransaction({ orbit, env, home, rollback, atPhase, activate: (phase, steps) => {
    const lockBefore = existsSync(join(orbit, "package-lock.json")) ? readFileSync(join(orbit, "package-lock.json"), "utf8") : "";
    let nodeMajorChanged = false;
    phase('checkout', () => {
      let moved;
      if (exactMove) moved = exactMove();
      else if (!automatic && readFollow(orbit) === "main") {
        git("pull", "-q", "--ff-only");
        const now = git("rev-parse", "--short", "HEAD").stdout.trim();
        moved = step(now === head ? "ok" : "set", "pull", now === head ? `${tilde(orbit, home)} is current (${head})` : `pulled ${tilde(orbit, home)}: ${head}..${now}`);
      } else moved = moveToVersion(orbit, git, env, home);
      if (moved.status === 'FAIL') throw new Error(moved.detail);
      steps.push(moved, ...notices);
      installedBehind({ env, home, allowFetch: false, force: moved.status === "set" });
    });
    phase('tools', () => {
      const result = toolsStep({ check: false, orbit, env, home, allBrew, automatic, skip: !tools });
      nodeMajorChanged = result.nodeMajorChanged;
      steps.push(...result.steps);
    });
    phase('dependencies', () => {
      const lockAfter = existsSync(join(orbit, "package-lock.json")) ? readFileSync(join(orbit, "package-lock.json"), "utf8") : "";
      if (lockAfter && (lockAfter !== lockBefore || nodeMajorChanged || !existsSync(join(orbit, "node_modules")))) {
        const ci = run("npm", ["ci", "--no-audit", "--no-fund", "--silent"], { cwd: orbit, env });
        if (ci.status !== 0) throw new Error(`npm ci failed: ${(ci.stderr || ci.error?.message || '').trim()}`);
        steps.push(step('set', 'dependencies', 'npm ci'));
      } else steps.push(step('ok', 'dependencies', 'unchanged'));
    });
    refreshUpdate({ check, hygiene, env, home, orbit, phase, out: steps });
  } })];
}

function refreshUpdate({ check, hygiene, env, home, orbit, phase = (_name, action) => action(), out = [] }) {
  phase('plugin', () => {
    const claude = env.ORBIT_CLAUDE || "claude";
    if (run("sh", ["-c", 'command -v "$1"', "orbit-lookup", claude], { env }).status !== 0) out.push(step("manual", "plugin", "claude not found: install.sh installs it"));
    else if (check) out.push(step("would", "plugin", "refresh the orbit plugin from the checkout (claude plugin update orbit@orbit)"));
    else {
      const marketplace = run(claude, ["plugin", "marketplace", "update", "orbit"], { env });
      if (marketplace.status !== 0) throw new Error('claude plugin marketplace update orbit failed');
      const up = run(claude, ["plugin", "update", "orbit@orbit"], { env });
      if (up.status !== 0) throw new Error(`claude plugin update orbit@orbit failed: ${reason(up)}`);
      out.push(step('set', 'plugin', 'refreshed orbit@orbit from the checkout (new sessions load it)'));
    }
  });
  const append = steps => {
    out.push(...steps);
    if (!check && steps.some(s => s.status === 'FAIL')) throw new Error(steps.filter(s => s.status === 'FAIL').map(s => s.detail).join('; '));
  };
  phase('codex-agents', () => append([codexAgentsStep({ check, home, orbit })]));
  phase('codex-hooks', () => append([codexHooksStep({ check, home, orbit, env }), ...codexWorkerHooksSteps({ check, home, orbit, env })]));
  phase('agy-plugin', () => append([antigravityPluginStep({ check, home, orbit, env })]));
  phase('personal-sync', () => append([
    ...orbitSkillsSteps({ check, home, orbit, env }),
    ...personalSyncSteps({ check, home, orbit, env }),
  ]));
  phase('input-theme', () => append(inputThemeSteps({ check, home, env })));
  phase('adopters', () => append(adoptAll({ check, hygiene, env, home, orbit, checkBacklog: true })));
  return out;
}

/**
 * The report lines and exit code for a list of steps (install.sh's: 0 done, 2 check would change, 3 manual, 1 failed).
 * Any other status (warn, note) is advice and leaves the code as it is.
 */
export function report(steps) {
  const lines = steps.map((s) => `  ${s.status.padEnd(6)}  ${s.step.padEnd(12)}  ${s.detail}`);
  const has = (st) => steps.some((s) => s.status === st);
  return { text: lines.join("\n"), code: has("FAIL") ? 1 : has("manual") ? 3 : has("would") ? 2 : 0 };
}
