#!/usr/bin/env node
// config.mjs: a project's Orbit config, the one file a repository commits to adopt Orbit
// (.orbit/config.json at its root). Everything Orbit's workflow needs to know about a project comes
// from here: its base and protected branches, where worktrees and idea notes live, its backlog and
// the commands that drive it, the adapter module that answers project questions in code, the BATCH
// chain's plans and briefs, the brainstorm's MCP servers, and the auto-mode rules Claude Code must
// carry for it. docs/CONFIG.md describes every key.
//
// It lives in the plugin so the plugin's hooks are self-contained; the shell layer (ops/), the chain
// engine (chain/) and bin/orbit import it from here.
//
//   node config.mjs check [dir]        validate the config of the repository holding dir; exit 1 on errors
//   node config.mjs env [dir]          the resolved config as shell exports (export ORBIT_MAIN=..., one per line)
//   node config.mjs get <key> [dir]    one resolved value (dotted key: branches.base); JSON for objects
//   node config.mjs main [dir]         the main checkout of the repository holding dir
//   node config.mjs projects           the adopted projects, one main checkout per line (the first is the default)
//   node config.mjs default            the project the shell uses outside any adopted repository
import { builtinBacklog } from "./builtin-backlog.mjs";
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { writeAtomic, withLock } from "./state.mjs";
import { containedPath } from "./paths.mjs";
import { DOMAINS } from "./design-map-domains.mjs";
import { projectPronunciation } from "./pronunciation.mjs";
export const DECLARED = { consequence: { values: ['low', 'high'], low: 'low' }, ambiguity: { values: ['low', 'high'], low: 'low' }, reversibility: { values: ['reversible', 'irreversible'], low: 'reversible' }, verifiability: { values: ['independent', 'worker-only', 'none'], low: 'independent' } };

export const CONFIG_FILE = ".orbit/config.json";
export const FORMAT = 1;

export const DEFAULT_DESIGN_MAP_EMBED = {
  model: "intfloat/e5-base-v2",
  command: "",
};

export const DEFAULT_DESIGN_MAP_RERANK = {
  model: "cross-encoder/ms-marco-MiniLM-L-6-v2",
  command: "",
  k: 50,
};

/** The migration ceilings a repository's yolo allowance may name (docs/CONFIG.md `yolo.migrations`). */
/** The System One doors `gates.backends` can name (lib/gates/systemone-client.mjs, docs/GATES.md). */
export const GATE_DOORS = ["typesafe", "openrouter", "llamacpp"];
/** The gates and modes `gates.modes` can name (lib/gates/registry.mjs, docs/GATES.md). */
/** Who lands on the base: `agents` merge their own pull requests, the default; `lander` is `orbit land` alone. */
export const LANDING_AUTHORITIES = ["agents", "lander"];
/** When the lander lands a lone pull request on its own check: `never`, the default, or `when-idle` (docs/LAND.md). */
export const LANDING_DIRECT = ["never", "when-idle"];
export const GATE_IDS = ["ci-failure-class", "macos-only-class", "risk-tier", "needs-socrates", "stuck-worker"];
export const GATE_MODES = ["audit", "enforce"];
export const MORSE_STAGES = ["observe", "answer", "coordinate", "transfer"];
export const MORSE_LAUNCH_PROVIDERS = ["claude", "codex"];
export const YOLO_MIGRATIONS = ["none", "additive", "destructive-staging"];

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isString = (v) => typeof v === "string" && v.length > 0;
const BRANCH_RE = /^[A-Za-z0-9._/-]+$/;
export const validBranch = name => typeof name === 'string' && BRANCH_RE.test(name)
  && !name.startsWith('-') && name !== 'HEAD' && !name.includes('..') && !name.endsWith('.')
  && name.split('/').every(part => part && !part.startsWith('.') && !part.endsWith('.lock'));
const NAME_RE = /^[a-z0-9][a-z0-9-]*$/;

/** The commands a project may name (docs/CONFIG.md, "commands"); each is a shell command run in its main checkout. */
export const COMMANDS = {
  newWorktree: "cut a worktree: <path> -b <branch> <base>, or <path> <existing branch> (default: git worktree add)",
  mint: "mint a backlog task in its own worktree: --root <worktrees> <title>; prints {id, branch, worktree} JSON",
  mintBrief: "the minting session's brief: <id> <branch> <worktree> <title> [description]",
  taskBrief: "a dispatched task's brief, reading backlog rows (JSON) on stdin: <id> <claude|codex> <main> [branch] [worktree] [fresh] [inside]; <id> --branch <main> prints the branch for a new worktree",
  batchPlanBrief: "deprecated standalone batch planner command; accepted for compatibility, unused by Ops",
  programBrief: "override Orbit's default program brief: --workspace <main> prints <branch>\\n<worktree>; <branch> <worktree> [--program <id>] prints the brief",
  refresh: "close or unblock stale backlog rows (the REFRESH row)",
  refreshSummary: "the REFRESH row's preview text",
  mergeStatus: "the merge queue's status: --pane --width=N, or --json (the MERGE QUEUE row)",
  land: "land a host-published pull request in place of gh pr merge, under yolo: <pr number>; ORBIT_LAND_HEAD/BASE/BRANCH/REPO in its environment; exits 0 once merged or queued",
};

/** ~ and ~/ expanded against home. */
export function expandHome(p, home = homedir()) {
  if (p === "~") return home;
  return p.startsWith("~/") ? join(home, p.slice(2)) : p;
}

/** The inverse of expandHome: a path under home written as ~/…, so tracked files never name a home folder. */
export function homeRelative(p, home = homedir()) {
  if (p === home) return "~";
  return p.startsWith(home + "/") ? "~/" + p.slice(home.length + 1) : p;
}

/** The main checkout of the repository holding `from` (a worktree resolves to its main checkout); null outside git. */
export function mainCheckout(from = process.cwd()) {
  // The shell already resolved this main checkout. Confirm its ordinary on-disk
  // layout instead of forking Git in every view import. Linked worktrees, subdirs,
  // separate Git dirs and explicit Git environment overrides still ask Git.
  if (process.env.ORBIT_MAIN && resolve(from) === resolve(process.env.ORBIT_MAIN)
      && !['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE'].some(key => process.env[key])) {
    const git = join(from, '.git');
    try {
      if (lstatSync(git).isDirectory() && !existsSync(join(git, 'commondir')) && statSync(join(git, 'HEAD')).isFile()
          && statSync(join(git, 'objects')).isDirectory() && statSync(join(git, 'refs')).isDirectory()) return realpathSync(from);
    } catch { /* Git diagnoses an absent or nonstandard checkout below. */ }
  }
  const r = spawnSync("git", ["-C", from, "rev-parse", "--path-format=absolute", "--git-common-dir"], { encoding: "utf8" });
  if (r.status !== 0 || !r.stdout.trim()) return null;
  return dirname(r.stdout.trim());
}

/** The top level of the checkout holding `from` (a worktree is its own top level); null outside git. */
export function topLevel(from = process.cwd()) {
  const r = spawnSync("git", ["-C", from, "rev-parse", "--show-toplevel"], { encoding: "utf8" });
  return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : null;
}

/** The config file's text in `root`, parsed; null when the repository has not adopted Orbit. Throws on bad JSON. */
export function readConfig(root) {
  const file = join(root, CONFIG_FILE);
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (err) {
    throw new Error(`${file}: not valid JSON (${err.message})`);
  }
}

/** The bugbash escalation ladder a policy without its own takes: Router profile ids, lowest rung first (docs/CONFIG.md). */
export const BUGBASH_LADDER = Object.freeze(["hydrogen-sub-xhigh", "opus-high", "neon-sub-xhigh", "astra-high"]);
const KNOWN_KEYS = new Set(["$comment", "orbit", "name", "description", "branches", "paths", "environments", "backlog", "commands", "adapter", "chain", "brainstorm", "socrates", "designMap", "projectMap", "einstein", "bugbash", "autoMode", "yolo", "memory", "ci", "update", "speech", "uiDesign", "router", "drain", "diagrams", "gates", "landing", "morse", "worktrees", "pm", "cloud"]);
const UNKNOWN_KEY = "unknown key (docs/CONFIG.md lists them)";

/** The top-level keys of a config that this Orbit does not read: a newer Orbit's, or a misspelling. */
export const unknownKeys = (config) => (isObject(config) ? Object.keys(config).filter((k) => !KNOWN_KEYS.has(k)) : []);

/**
 * validate()'s problems minus keys this Orbit does not know: what the runtime refuses. A merged change
 * can add a key before the installed Orbit is updated, and a key it does not read cannot change what it does;
 * `orbit config check` still refuses them (BF-MVNDHDIGBEV5, T-MVQXB6W2QU0J).
 */
export function runtimeProblems(config, opts) {
  return configProblems(config, opts).filter((p) => !p.unknown).map((p) => p.message);
}

/**
 * Every problem with a config, as "<key>: <what is wrong>" strings; [] when it is valid. With root, the
 * paths it names (backlog dir, backlog CLI, adapter, chain briefs) must exist there.
 */
export function validate(config, opts) {
  return configProblems(config, opts).map((p) => p.message);
}

/**
 * What a valid config sets that has no effect, for `orbit config check` to say without refusing: a project may keep
 * landing.direct while its landing.authority is not lander, as Orbit's own config does while the lander is off.
 */
export function configNotes(config) {
  const ld = isObject(config) && isObject(config.landing) ? config.landing : {};
  return ld.direct === "when-idle" && ld.authority !== "lander" ? ["landing.direct: when-idle is ignored: only the lander lands directly, and landing.authority is not lander"] : [];
}

/**
 * The runtime's read of a config, shared by loadProject and orbit update's project and auto-mode steps
 * (lib/adopt.mjs): { errors, ignored }. When a known key is malformed, `errors` holds every problem, the unknown
 * ones included, and nothing is changed. When keys this Orbit does not know are the only problems, they are
 * deleted from the in-memory `config` and their paths returned as `ignored`, for the caller to warn about: a
 * merged change can add a key before the installed Orbit is updated, and a key it does not read cannot change
 * what it does. The file on disk keeps every key, and `orbit config check` still refuses them (BF-MVNDHDIGBEV5,
 * T-MWBXZLZGVXG5).
 */
export function omitUnknown(config, opts) {
  const problems = configProblems(config, opts);
  if (problems.some((p) => !p.unknown)) return { errors: problems.map((p) => p.message), ignored: [] };
  for (const { object, key } of problems.map((p) => p.unknown)) delete object[key];
  return { errors: [], ignored: problems.map((p) => p.unknown.path) };
}

// Keep classification separate from diagnostic text. An unknown member records its actual parent and key,
// so runtime loading can omit it without parsing dotted paths (user-defined names may themselves contain dots).
function validateRouterRules(rules, err) {
  if (Array.isArray(rules)) { err("router.rules", "an object: { version, rows }"); return; }
  if (!isObject(rules)) { err("router.rules", "an object: { version, rows }"); return; }
  for (const k of Object.keys(rules)) if (!["version", "rows"].includes(k)) { err(`router.rules.${k}`, "unknown (version, rows)"); }
  if (!isString(rules.version)) err("router.rules.version", "a string");
  if (!Array.isArray(rules.rows)) { err("router.rules.rows", "an array of rows"); return; }
  for (const [i, row] of rules.rows.entries()) {
    if (!isObject(row)) { err(`router.rules.rows[${i}]`, "a row object"); continue; }
    for (const k of Object.keys(row)) if (!["role", "consequence", "ambiguity", "reversibility", "verifiability", "prefer"].includes(k)) err(`router.rules.rows[${i}].${k}`, "unknown (role, consequence, ambiguity, reversibility, verifiability, prefer)");
    if (!isString(row.role)) err(`router.rules.rows[${i}].role`, "a string role");
    for (const field of ["consequence", "ambiguity", "reversibility", "verifiability"]) {
      if (row[field] === undefined) err(`router.rules.rows[${i}].${field}`, "required");
      else if (row[field] !== DECLARED[field].low) err(`router.rules.rows[${i}].${field}`, DECLARED[field].low);
    }
    if (!Array.isArray(row.prefer) || row.prefer.length === 0) { err(`router.rules.rows[${i}].prefer`, "a non-empty ordered list of preferred configurations"); }
    else for (const [j, pref] of row.prefer.entries()) {
      if (!isObject(pref)) { err(`router.rules.rows[${i}].prefer[${j}]`, "a configuration object { harness, model, effort? }"); continue; }
      for (const k of Object.keys(pref)) if (!["harness", "model", "effort"].includes(k)) err(`router.rules.rows[${i}].prefer[${j}].${k}`, "unknown (harness, model, effort)");
      if (!isString(pref.harness)) err(`router.rules.rows[${i}].prefer[${j}].harness`, "a string");
      if (!isString(pref.model)) err(`router.rules.rows[${i}].prefer[${j}].model`, "a string");
      if (pref.effort !== undefined && pref.effort !== null && !isString(pref.effort)) err(`router.rules.rows[${i}].prefer[${j}].effort`, "a string or null");
    }
  }
}

export const DEFAULT_ROUTER_SEAT = Object.freeze({
  enabled: false,
  maxBudgetUsd: 1,
  maxCostShare: 0.1,
  timeoutSeconds: 600,
  maxConcurrent: 1,
  pollSeconds: 60,
  useLoadSlot: true,
});

export function routerSeatConfig(seat) {
  const s = isObject(seat) ? seat : {};
  return {
    enabled: s.enabled === true,
    maxBudgetUsd: typeof s.maxBudgetUsd === "number" && Number.isFinite(s.maxBudgetUsd) && s.maxBudgetUsd > 0 ? s.maxBudgetUsd : DEFAULT_ROUTER_SEAT.maxBudgetUsd,
    maxCostShare: typeof s.maxCostShare === "number" && Number.isFinite(s.maxCostShare) && s.maxCostShare > 0 && s.maxCostShare <= 1 ? s.maxCostShare : DEFAULT_ROUTER_SEAT.maxCostShare,
    timeoutSeconds: typeof s.timeoutSeconds === "number" && Number.isFinite(s.timeoutSeconds) && s.timeoutSeconds > 0 ? s.timeoutSeconds : DEFAULT_ROUTER_SEAT.timeoutSeconds,
    maxConcurrent: Number.isInteger(s.maxConcurrent) && s.maxConcurrent >= 1 ? s.maxConcurrent : DEFAULT_ROUTER_SEAT.maxConcurrent,
    pollSeconds: Number.isInteger(s.pollSeconds) && s.pollSeconds >= 5 ? s.pollSeconds : DEFAULT_ROUTER_SEAT.pollSeconds,
    useLoadSlot: s.useLoadSlot !== undefined ? s.useLoadSlot === true : DEFAULT_ROUTER_SEAT.useLoadSlot,
  };
}

// The independent seat (docs/ROUTER.md, "Independent seat"): off unless enabled; bounds spend, time, and concurrency.
function validateRouterSeat(seat, err, unknown) {
  const keys = ["enabled", "maxBudgetUsd", "maxCostShare", "timeoutSeconds", "maxConcurrent", "pollSeconds", "useLoadSlot"];
  if (!isObject(seat)) { err("router.seat", `an object: { ${keys.join(", ")} }`); return; }
  for (const k of Object.keys(seat)) if (!keys.includes(k)) unknown(`router.seat.${k}`, `unknown (${keys.join(", ")})`, seat, k);
  if (seat.enabled !== undefined && typeof seat.enabled !== "boolean") err("router.seat.enabled", "true or false");
  if (seat.useLoadSlot !== undefined && typeof seat.useLoadSlot !== "boolean") err("router.seat.useLoadSlot", "true or false");
  if (seat.maxBudgetUsd !== undefined && !(typeof seat.maxBudgetUsd === "number" && Number.isFinite(seat.maxBudgetUsd) && seat.maxBudgetUsd > 0 && seat.maxBudgetUsd <= 100)) {
    err("router.seat.maxBudgetUsd", "a positive finite number of dollars, at most 100");
  }
  if (seat.maxCostShare !== undefined && !(typeof seat.maxCostShare === "number" && Number.isFinite(seat.maxCostShare) && seat.maxCostShare > 0 && seat.maxCostShare <= 1)) {
    err("router.seat.maxCostShare", "a share above 0 and at most 1");
  }
  if (seat.timeoutSeconds !== undefined && !(typeof seat.timeoutSeconds === "number" && Number.isFinite(seat.timeoutSeconds) && seat.timeoutSeconds > 0 && seat.timeoutSeconds <= 3600)) {
    err("router.seat.timeoutSeconds", "a positive number of seconds, at most 3600");
  }
  if (seat.maxConcurrent !== undefined && !(Number.isInteger(seat.maxConcurrent) && seat.maxConcurrent >= 1 && seat.maxConcurrent <= 8)) {
    err("router.seat.maxConcurrent", "a whole number from 1 to 8");
  }
  if (seat.pollSeconds !== undefined && !(Number.isInteger(seat.pollSeconds) && seat.pollSeconds >= 5 && seat.pollSeconds <= 3600)) {
    err("router.seat.pollSeconds", "a whole number of seconds from 5 to 3600");
  }
}

// The severity lists (docs/ROUTER.md, "Severity tiers"): path patterns relative to the repository. The same rule as
// patternProblem in lib/router/severity.mjs, kept here because the plugin imports nothing outside itself.
function validateRouterSeverity(severity, err, unknown) {
  if (!isObject(severity)) { err("router.severity", "an object: { high, medium }"); return; }
  for (const k of Object.keys(severity)) if (!["high", "medium"].includes(k)) unknown(`router.severity.${k}`, "unknown (high, medium)", severity, k);
  for (const tier of ["high", "medium"]) {
    if (severity[tier] === undefined) continue;
    if (!Array.isArray(severity[tier])) { err(`router.severity.${tier}`, "a list of path patterns"); continue; }
    for (const [i, pattern] of severity[tier].entries()) {
      if (!isString(pattern) || !pattern.trim()) err(`router.severity.${tier}[${i}]`, "a non-empty path pattern");
      else if (pattern.startsWith("/") || pattern.startsWith("~") || pattern.split("/").includes("..")) err(`router.severity.${tier}[${i}]`, "a path pattern relative to the repository, with no ..");
    }
  }
}

/** Where a key may go: https anywhere, plain http only to this machine, and never with a credential in the URL itself. */
function gateEndpoint(value) {
  let url;
  try { url = new URL(value); } catch { return false; }
  if (url.username || url.password) return false;
  return url.protocol === "https:" || (url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname));
}

function configProblems(config, { root } = {}) {
  const errs = [];
  const err = (key, msg) => errs.push({ message: `${key}: ${msg}` });
  const unknown = (path, msg, object, key) => errs.push({ message: `${path}: ${msg}`, unknown: { path, object, key } });
  if (!isObject(config)) return [{ message: "config: must be a JSON object" }];
  for (const k of unknownKeys(config)) unknown(k, UNKNOWN_KEY, config, k);
  if (config.orbit !== FORMAT) err("orbit", `must be ${FORMAT}, the config format this Orbit reads`);
  if (!isString(config.name) || !NAME_RE.test(config.name)) err("name", "a short lower-case name: letters, digits and -");
  if (config.description !== undefined && !isString(config.description)) err("description", "one line saying what the project is");

  if (config.ci !== undefined) {
    if (!isObject(config.ci)) err("ci", "an object: { reuse: boolean }");
    else {
      for (const k of Object.keys(config.ci)) if (k !== "reuse") unknown(`ci.${k}`, "unknown (reuse)", config.ci, k);
      if (config.ci.reuse !== undefined && typeof config.ci.reuse !== "boolean") err("ci.reuse", "a boolean");
    }
  }

  if (config.update !== undefined) {
    if (!isObject(config.update)) err("update", "an object: { follow: \"tags\" }");
    else {
      // update.soak is retired: any value is accepted and ignored, and orbit update says so (lib/adopt.mjs).
      for (const k of Object.keys(config.update)) if (!["soak", "follow"].includes(k)) unknown(`update.${k}`, "unknown (follow)", config.update, k);
      if (config.update.follow !== undefined && !["tags", "main"].includes(config.update.follow)) err("update.follow", "\"tags\" or \"main\"");
    }
  }

  if (config.router !== undefined) {
    if (!isObject(config.router)) err("router", "an object: { mode, workerHome, rules }");
    else {
      for (const k of Object.keys(config.router)) if (!["mode", "workerHome", "rules", "policy", "severity", "seat"].includes(k)) unknown(`router.${k}`, "unknown (mode, workerHome, rules, policy, severity, seat)", config.router, k);
      // orbit-best-guess-v1 still opts in: it is superseded by v2 (EN-MX5EMS5HMMFF), and practical routing runs the current policy.
      if (config.router.policy !== undefined && !['orbit-best-guess-v2', 'orbit-best-guess-v1'].includes(config.router.policy)) err('router.policy', 'orbit-best-guess-v2 (orbit-best-guess-v1 also opts in)');
      if (config.router.mode !== undefined && !["fixed", "shadow", "automatic"].includes(config.router.mode)) err("router.mode", "fixed, shadow or automatic");
      if (config.router.workerHome !== undefined && !isString(config.router.workerHome)) err("router.workerHome", "a path to a dedicated, logged-in CODEX_HOME");
      if (config.router.rules !== undefined) validateRouterRules(config.router.rules, err);
      if (config.router.severity !== undefined) validateRouterSeverity(config.router.severity, err, unknown);
      if (config.router.seat !== undefined) validateRouterSeat(config.router.seat, err, unknown);
    }
  }

  if (config.speech !== undefined) {
    if (!isObject(config.speech)) err("speech", "an object: { pronunciationFile }");
    else {
      for (const k of Object.keys(config.speech)) if (k !== "pronunciationFile") unknown(`speech.${k}`, "unknown (pronunciationFile)", config.speech, k);
      if (config.speech.pronunciationFile !== undefined && !isString(config.speech.pronunciationFile)) err("speech.pronunciationFile", "a project-local JSON file");
    }
  }
  if (root) {
    try { projectPronunciation(root, config.speech?.pronunciationFile); }
    catch (e) { errs.push({ message: e.message }); }
  }

  const b = config.branches;
  if (!isObject(b)) err("branches", "required: { base, protected }");
  else {
    if (!isString(b.base) || !validBranch(b.base)) err("branches.base", "the integration branch every worktree is cut from");
    if (!Array.isArray(b.protected) || !b.protected.length || !b.protected.every((x) => isString(x) && validBranch(x))) {
      err("branches.protected", "a non-empty list of branch names agents never commit or push to directly");
    } else if (isString(b.base) && !b.protected.includes(b.base)) err("branches.protected", `must include the base branch ${b.base}`);
    if (b.prefixes !== undefined && (!Array.isArray(b.prefixes) || !b.prefixes.length || !b.prefixes.every((x) => isString(x) && /^[a-z]+$/.test(x)))) {
      err("branches.prefixes", "a non-empty list of lower-case branch types (fix, chore, feat, ...)");
    }
  }

  if (config.paths !== undefined) {
    if (!isObject(config.paths)) err("paths", "an object");
    else for (const [k, v] of Object.entries(config.paths)) {
      if (!["worktrees", "ideas"].includes(k)) unknown(`paths.${k}`, "unknown (worktrees, ideas)", config.paths, k);
      else if (!isString(v) || !(v.startsWith("~/") || isAbsolute(v))) err(`paths.${k}`, "an absolute path or one under ~/");
    }
  }

  if (config.environments !== undefined) {
    if (!isObject(config.environments)) err("environments", "an object of named targets");
    else for (const [name, e] of Object.entries(config.environments)) {
      if (!isObject(e)) { err(`environments.${name}`, "an object"); continue; }
      for (const [k, v] of Object.entries(e)) {
        if (k === "readOnly") { if (typeof v !== "boolean") err(`environments.${name}.readOnly`, "true or false"); }
        else if (k === "hosts") { if (!Array.isArray(v) || !v.every(isString)) err(`environments.${name}.hosts`, "a list of host names"); }
        else if (!isString(v)) err(`environments.${name}.${k}`, "a string");
      }
    }
  }

  const bl = config.backlog;
  if (bl !== undefined) {
    if (!isObject(bl)) err("backlog", "an object: { dir, cli }");
    else {
      // The folder need not exist yet (an empty backlog has none in git); the CLI must.
      if (!isString(bl.dir)) err("backlog.dir", "the folder holding the task files, relative to the repository");
      if (!isString(bl.cli)) err("backlog.cli", "the backlog CLI (list --json, show <id> [--json]), relative to the repository");
      else if (root && !existsSync(join(root, bl.cli))) err("backlog.cli", `${bl.cli} does not exist`);
      if (bl.operator !== undefined && !isString(bl.operator)) err("backlog.operator", "the owner value that means the human operator");
      if (bl.liveIndex !== undefined) {
        if (!isObject(bl.liveIndex)) err("backlog.liveIndex", "an object: { enabled }");
        else {
          if (bl.liveIndex.enabled !== undefined && typeof bl.liveIndex.enabled !== 'boolean') err("backlog.liveIndex.enabled", "a boolean");
          for (const k of Object.keys(bl.liveIndex)) if (k !== 'enabled') unknown(`backlog.liveIndex.${k}`, "unknown (enabled)", bl.liveIndex, k);
        }
      }
      // optional (the default): a spec block is the planner's choice. starter: `backlog kind` gives a new spec-kind task
      // a starter block that lint refuses until it is filled (docs/TEMPLATES.md, "The typed spec block").
      if (bl.specBlock !== undefined && !["optional", "starter"].includes(bl.specBlock)) err("backlog.specBlock", "optional or starter");
      if (bl.requireSpec !== undefined && typeof bl.requireSpec !== "boolean") err("backlog.requireSpec", "true or false");
      if (bl.generalityScan !== undefined && typeof bl.generalityScan !== "boolean") err("backlog.generalityScan", "true or false");
      if (bl.preflight !== undefined) {
        if (!Array.isArray(bl.preflight)) err("backlog.preflight", "a list of { name, run, deps }");
        else bl.preflight.forEach((entry, i) => {
          if (!isObject(entry) || !isString(entry.name) || !isString(entry.run) || typeof entry.deps !== 'boolean'
            || Object.keys(entry).some(k => !['name', 'run', 'deps'].includes(k))) {
            err(`backlog.preflight.${i}`, "{ name: nonempty string, run: nonempty string, deps: boolean }");
          }
        });
      }
      // write: the verbs of a project's own backlog CLI that a seedling changeset may call (ops/backlog_changeset.mjs).
      if (bl.write !== undefined) {
        const w = bl.write, verb = /^[a-z][a-z0-9-]*$/;
        if (!isObject(w)) err("backlog.write", "an object: { verbs, create, ifRevision }");
        else {
          if (!Array.isArray(w.verbs) || !w.verbs.length || w.verbs.some(v => typeof v !== "string" || !verb.test(v)) || new Set(w.verbs).size !== w.verbs.length) {
            err("backlog.write.verbs", "a nonempty list of distinct verb names (lowercase letters, digits, -): the backlog CLI subcommands a seedling changeset may call");
          }
          if (w.create !== undefined && (typeof w.create !== "string" || !Array.isArray(w.verbs) || !w.verbs.includes(w.create))) {
            err("backlog.write.create", "one of backlog.write.verbs: the verb that creates a task and answers its id as data.id");
          }
          if (w.ifRevision !== undefined && (typeof w.ifRevision !== "string" || !/^--[a-z][a-z0-9-]*$/.test(w.ifRevision))) {
            err("backlog.write.ifRevision", "the CLI flag that refuses a write to a task that moved past a revision, such as --if-revision");
          }
          for (const k of Object.keys(w)) if (!["verbs", "create", "ifRevision"].includes(k)) unknown(`backlog.write.${k}`, "unknown (verbs, create, ifRevision)", w, k);
        }
      }
      for (const k of Object.keys(bl)) if (!["dir", "cli", "operator", "liveIndex", "specBlock", "requireSpec", "generalityScan", "preflight", "write"].includes(k)) unknown(`backlog.${k}`, "unknown (dir, cli, operator, liveIndex, specBlock, requireSpec, generalityScan, preflight, write)", bl, k);
    }
  }

  if (config.commands !== undefined) {
    if (!isObject(config.commands)) err("commands", "an object of shell commands");
    else for (const [k, v] of Object.entries(config.commands)) {
      if (!(k in COMMANDS)) unknown(`commands.${k}`, `unknown (${Object.keys(COMMANDS).join(", ")})`, config.commands, k);
      else if (!isString(v)) err(`commands.${k}`, "a shell command");
    }
  }

  if (config.adapter !== undefined) {
    if (!isString(config.adapter) || !/\.m?js$/.test(config.adapter)) err("adapter", "a JavaScript module, relative to the repository");
    else if (root && !existsSync(join(root, config.adapter))) err("adapter", `${config.adapter} does not exist`);
  }

  const c = config.chain;
  if (c !== undefined) {
    if (!isObject(c)) err("chain", "an object: { plans, briefs, standingGrant, programGrant, stopCodes, supervisorModel }");
    else {
      for (const k of Object.keys(c)) if (!["plans", "briefs", "standingGrant", "programGrant", "stopCodes", "supervisorModel", "programModel", "defaultProvider", "orchestratorDoc", "launch", "headroom", "transport"].includes(k)) unknown(`chain.${k}`, "unknown (plans, briefs, standingGrant, programGrant, stopCodes, supervisorModel, programModel, defaultProvider, orchestratorDoc, launch, headroom, transport)", c, k);
      if (c.defaultProvider !== undefined && !['claude', 'codex'].includes(c.defaultProvider)) err('chain.defaultProvider', 'claude or codex');
      if (!isString(c.plans)) err("chain.plans", "the folder holding batch plans (<plans>/<batch>/PLAN.md)");
      const briefs = c.briefs ?? {};
      if (!isObject(briefs)) err("chain.briefs", "an object: { agent, supervisor, backlogUnit }");
      else {
        for (const k of ["agent", "supervisor"]) {
          if (!isString(briefs[k])) err(`chain.briefs.${k}`, "required: the default brief, relative to the repository");
          else if (root && !existsSync(join(root, briefs[k]))) err(`chain.briefs.${k}`, `${briefs[k]} does not exist`);
        }
        if (briefs.backlogUnit !== undefined && !isString(briefs.backlogUnit)) err("chain.briefs.backlogUnit", "a path relative to the repository");
        // chain.briefs.program is retired; accepted as a backward-compatible no-op for adopting projects.
      }
      if (c.transport !== undefined) {
        if (!isObject(c.transport)) err("chain.transport", "an object: { nudge }");
        else for (const [k, v] of Object.entries(c.transport)) {
          if (k !== "nudge") unknown(`chain.transport.${k}`, "unknown (nudge)", c.transport, k);
          else if (typeof v !== "boolean") err("chain.transport.nudge", "a boolean");
        }
      }
      const g = c.standingGrant;
      if (g !== undefined) {
        if (!isObject(g) || !isString(g.file) || !isObject(g.terms)) err("chain.standingGrant", "{ file, terms: { exactly: {key: value}, atMost: {key: number} } }");
        else {
          if (root && !existsSync(join(root, g.file))) err("chain.standingGrant.file", `${g.file} does not exist`);
          for (const k of Object.keys(g.terms)) if (!["exactly", "atMost"].includes(k)) unknown(`chain.standingGrant.terms.${k}`, "unknown (exactly, atMost)", g.terms, k);
          if (g.terms.exactly !== undefined && !isObject(g.terms.exactly)) err("chain.standingGrant.terms.exactly", "an object of plan keys and the value each must have");
          if (g.terms.atMost !== undefined && !(isObject(g.terms.atMost) && Object.values(g.terms.atMost).every((n) => typeof n === "number"))) err("chain.standingGrant.terms.atMost", "an object of plan keys and the number each may not exceed");
        }
      }
      // chain.programGrant is retired (programs replaced by orbit drain); accepted as a backward-compatible no-op.
      if (c.stopCodes !== undefined && !(Array.isArray(c.stopCodes) && c.stopCodes.every((x) => isString(x) && /^[a-z0-9-]+$/.test(x)))) err("chain.stopCodes", "a list of lower-case stop codes the project adds");
      for (const k of ["supervisorModel", "programModel", "orchestratorDoc"]) if (c[k] !== undefined && !isString(c[k])) err(`chain.${k}`, "a string");
      // What the launcher caps each agent at (chain/launch-agent.sh): its concurrent subagents, their nesting depth,
      // and its ulimit -u. A project's test suite decides the right process budget.
      if (c.launch !== undefined) {
        if (!isObject(c.launch)) err("chain.launch", "an object: { subagents, subagentDepth, processes, childCaps }");
        else for (const [k, v] of Object.entries(c.launch)) {
          if (k === 'childCaps') {
            if (typeof v !== 'boolean') err('chain.launch.childCaps', 'a boolean');
            continue;
          }
          const min = { subagents: 1, subagentDepth: 0, processes: 64 }[k];
          if (min === undefined) unknown(`chain.launch.${k}`, "unknown (subagents, subagentDepth, processes, childCaps)", c.launch, k);
          else if (!Number.isInteger(v) || v < min) err(`chain.launch.${k}`, `a whole number from ${min}`);
        }
      }
      // The pre-flight's headroom thresholds (chain/headroom.mjs, DEFAULT_THRESHOLDS): percentages, and counts.
      if (c.headroom !== undefined) {
        const counts = ["macosConcurrency", "ciWarnRuns", "sessionsHoldCount", "sessionsIdleMinutes"];
        const keys = ["claudeBlockPct", "codexBlockPct", "claudeWarnPct", "codexWarnPct", "processesBlockPct", "cpuIdleWarnPct", "gpuWarnPct", "githubWarnPct", "actionsWarnPct", "actionsBlock", ...counts];
        if (!isObject(c.headroom)) err("chain.headroom", `an object of thresholds: { ${keys.join(", ")} }`);
        else for (const [k, v] of Object.entries(c.headroom)) {
          if (!keys.includes(k)) unknown(`chain.headroom.${k}`, `unknown (${keys.join(", ")})`, c.headroom, k);
          else if (k === "actionsBlock") { if (typeof v !== "boolean") err("chain.headroom.actionsBlock", "true or false"); }
          else if (counts.includes(k) ? !(Number.isInteger(v) && v >= 1) : !(typeof v === "number" && v >= 0 && v <= 100)) err(`chain.headroom.${k}`, counts.includes(k) ? "a whole number from 1" : "a percentage from 0 to 100");
        }
      }
    }
  }

  const einstein = config.einstein;
  if (einstein !== undefined) {
    if (!isObject(einstein)) err("einstein", "an object: { provider, budgetUsd, agentMinutes, socratesProfile, maxOpenProposals, replay }");
    else {
      for (const k of Object.keys(einstein)) if (!["provider", "budgetUsd", "agentMinutes", "socratesProfile", "maxOpenProposals", "replay"].includes(k)) unknown(`einstein.${k}`, "unknown (provider, budgetUsd, agentMinutes, socratesProfile, maxOpenProposals, replay)", einstein, k);
      const replay = einstein.replay;
      if (replay !== undefined) {
        if (!isObject(replay)) err("einstein.replay", "an object: { timeoutSeconds, outputBytes }");
        else {
          for (const k of Object.keys(replay)) if (!["timeoutSeconds", "outputBytes"].includes(k)) unknown(`einstein.replay.${k}`, "unknown (timeoutSeconds, outputBytes)", replay, k);
          if (replay.timeoutSeconds !== undefined && !(typeof replay.timeoutSeconds === "number" && Number.isFinite(replay.timeoutSeconds) && replay.timeoutSeconds > 0 && replay.timeoutSeconds <= 600)) err("einstein.replay.timeoutSeconds", "a positive number of seconds, at most 600");
          if (replay.outputBytes !== undefined && !(Number.isSafeInteger(replay.outputBytes) && replay.outputBytes > 0 && replay.outputBytes <= 1048576)) err("einstein.replay.outputBytes", "a positive integer, at most 1048576");
        }
      }
      if (einstein.maxOpenProposals !== undefined && !(Number.isSafeInteger(einstein.maxOpenProposals) && einstein.maxOpenProposals > 0)) err("einstein.maxOpenProposals", "a positive safe integer");
      if (einstein.provider !== undefined && !["claude", "codex"].includes(einstein.provider)) err("einstein.provider", "claude or codex");
      for (const k of ["budgetUsd", "agentMinutes"]) if (einstein[k] !== undefined && !(typeof einstein[k] === "number" && Number.isFinite(einstein[k]) && einstein[k] > 0 && (k !== "agentMinutes" || einstein[k] <= 1440))) err(`einstein.${k}`, "a positive finite number (agentMinutes at most 1440)");
      if (einstein.socratesProfile !== undefined && (typeof einstein.socratesProfile !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(einstein.socratesProfile))) err("einstein.socratesProfile", "a profile name: letters, digits, - or _");
    }
  }

  const bugbash = config.bugbash;
  if (bugbash !== undefined) {
    if (!isObject(bugbash)) err("bugbash", "an object: { pendingTest, ladder, app, staging }");
    else {
      for (const k of Object.keys(bugbash)) if (!["pendingTest", "ladder", "app", "staging"].includes(k)) unknown(`bugbash.${k}`, "unknown (pendingTest, ladder, app, staging)", bugbash, k);
      // The runtime hunt's targets (docs/BUGBASH.md, "Runtime sources"): a local app Orbit starts, on loopback only, and
      // the staging URLs a run may name. Production is never one; only the main checkout's list counts (bugbashRuntime).
      const app = bugbash.app;
      if (app !== undefined) {
        if (!isObject(app)) err("bugbash.app", "an object: { start, reset, baseUrl, readyPath, startTimeoutSeconds }");
        else {
          for (const k of Object.keys(app)) if (!BUGBASH_APP_KEYS.includes(k)) unknown(`bugbash.app.${k}`, `unknown (${BUGBASH_APP_KEYS.join(", ")})`, app, k);
          for (const k of ["start", "reset"]) if ((k === "start" || app[k] !== undefined) && !(isString(app[k]) && app[k].trim() && !/[\0\r\n]/.test(app[k]))) err(`bugbash.app.${k}`, "a one-line shell command");
          const base = targetUrlProblem(app.baseUrl);
          if (base) err("bugbash.app.baseUrl", base);
          else if (!isLoopbackHost(new URL(app.baseUrl).hostname)) err("bugbash.app.baseUrl", "a loopback URL (localhost, 127.0.0.1 or [::1]): Orbit starts the app on this machine and drives nothing else");
          if (app.readyPath !== undefined && !(isString(app.readyPath) && app.readyPath.startsWith("/") && !/[\s\0#]/.test(app.readyPath))) err("bugbash.app.readyPath", "a path starting with /");
          if (app.startTimeoutSeconds !== undefined && !(typeof app.startTimeoutSeconds === "number" && Number.isFinite(app.startTimeoutSeconds) && app.startTimeoutSeconds > 0 && app.startTimeoutSeconds <= 600)) err("bugbash.app.startTimeoutSeconds", "a number of seconds above 0, at most 600");
        }
      }
      const staging = bugbash.staging;
      if (staging !== undefined) {
        if (!Array.isArray(staging)) err("bugbash.staging", "a list of staging URLs");
        else {
          // An origin, not a path: the hunt's containment admits a whole origin, so a path would promise a narrower
          // boundary than the proxy holds (a sibling path on the same host could be production).
          staging.forEach((u, i) => { const why = targetUrlProblem(u) ?? (new URL(u).pathname === "/" ? null : "an origin (scheme, host and port) with no path: the hunt admits the whole origin"); if (why) err(`bugbash.staging[${i}]`, why); });
          if (new Set(staging).size !== staging.length) err("bugbash.staging", "a list without repeats");
        }
      }
      // The default escalation ladder: Router profile ids, lowest rung first (docs/BUGBASH.md, "Bash"). The Router refuses a
      // rung that names no current profile when it reaches it; here only the shape is checked, as the plugin has no profiles.
      if (bugbash.ladder !== undefined && !(Array.isArray(bugbash.ladder) && bugbash.ladder.length > 0 && bugbash.ladder.length <= 8
        && bugbash.ladder.every(id => isString(id) && /^[a-z0-9][a-z0-9-]*$/.test(id)) && new Set(bugbash.ladder).size === bugbash.ladder.length)) err("bugbash.ladder", "a list of 1 to 8 distinct Router profile ids, lowest rung first");
      const pending = bugbash.pendingTest;
      if (pending !== undefined) {
        if (!isObject(pending)) err("bugbash.pendingTest", "an object: { dir, marker }");
        else {
          for (const k of Object.keys(pending)) if (!["dir", "marker"].includes(k)) unknown(`bugbash.pendingTest.${k}`, "unknown (dir, marker)", pending, k);
          // The pending reproducers' folder: relative to the repository, inside it, never its root or a hidden folder.
          if (pending.dir !== undefined && !(isString(pending.dir) && !isAbsolute(pending.dir) && !/[\0\r\n\\]/.test(pending.dir)
            && pending.dir.split("/").every(part => part && part !== "." && part !== ".." && !part.startsWith(".")))) err("bugbash.pendingTest.dir", "a relative folder inside the repository, without . or .. parts or hidden folders");
          if (pending.marker !== undefined && !["todo", "skip"].includes(pending.marker)) err("bugbash.pendingTest.marker", "todo or skip (node:test's options)");
        }
      }
    }
  }

  if (config.projectMap !== undefined) {
    if (!isObject(config.projectMap)) err("projectMap", "an object: { dir, memory }");
    else for (const [key, value] of Object.entries(config.projectMap)) {
      if (!["dir", "memory"].includes(key)) unknown(`projectMap.${key}`, "unknown (dir, memory)", config.projectMap, key);
      else if (!isString(value) || !value.trim() || value.includes("\0")) err(`projectMap.${key}`, "a nonempty folder path");
    }
  }
  const dm = config.designMap;
  if (dm !== undefined) {
    if (!isObject(dm)) err("designMap", "an object: { dir, embed, rerank, log, routing, sections, requirePrRecord }");
    else {
      for (const k of Object.keys(dm)) if (!["dir", "embed", "rerank", "log", "routing", "sections", "requirePrRecord"].includes(k)) unknown(`designMap.${k}`, "unknown (dir, embed, rerank, log, routing, sections, requirePrRecord)", dm, k);
      if (dm.routing !== undefined) {
        if (!isObject(dm.routing)) err("designMap.routing", "an object keyed by kind:<kind>, type:<TYPE> or flow:<flow>");
        else for (const [key, route] of Object.entries(dm.routing)) {
          const path = `designMap.routing.${key}`;
          if (!/^(kind:[a-z][a-z0-9-]*|type:[A-Z][A-Z0-9]*|flow:(brainstorm|mint|program|einstein))$/.test(key)) err(path, "a kind:<kind>, type:<TYPE> or supported flow:<flow> key");
          if (!isObject(route)) { err(path, "an object: { required, onTag }"); continue; }
          for (const [field, domains] of Object.entries(route)) {
            if (!["required", "onTag"].includes(field)) unknown(`${path}.${field}`, "unknown (required, onTag)", route, field);
            else if (!Array.isArray(domains) || domains.some(domain => !DOMAINS.includes(domain))) err(`${path}.${field}`, `an array of known domains (${DOMAINS.join(", ")})`);
          }
        }
      }
      if (dm.dir !== undefined && (!isString(dm.dir) || !dm.dir.trim() || dm.dir.includes("\0"))) err("designMap.dir", "a nonempty folder path");
      if (dm.sections !== undefined && typeof dm.sections !== "boolean") err("designMap.sections", "true or false");
      if (dm.requirePrRecord !== undefined && typeof dm.requirePrRecord !== "boolean") err("designMap.requirePrRecord", "true or false");
      if (dm.log !== undefined && (!isString(dm.log) || !dm.log.trim() || dm.log.includes("\0"))) err("designMap.log", "a nonempty file path");
      if (dm.rerank !== undefined) {
        if (!isObject(dm.rerank)) err("designMap.rerank", "an object: { model, command, k, jev }");
        else for (const [key, value] of Object.entries(dm.rerank)) {
          if (!["model", "command", "k", "jev"].includes(key)) unknown(`designMap.rerank.${key}`, "unknown (model, command, k, jev)", dm.rerank, key);
          else if (key === "k") {
            if (!Number.isSafeInteger(value) || value < 1) err("designMap.rerank.k", "a positive integer");
          } else if (key === "jev") {
            // The design map's Jev leg (docs/DESIGN-MAP.md, Jev reranking): a switch, never a command or a key.
            if (typeof value !== "boolean") err("designMap.rerank.jev", "true or false");
          } else if (!isString(value) || !value.trim() || value.includes("\0")) err(`designMap.rerank.${key}`, "a nonempty string without NUL");
        }
      }
      if (dm.embed !== undefined) {
        if (!isObject(dm.embed)) err("designMap.embed", "an object: { model, command, queryPrefix, passagePrefix }");
        else for (const [key, value] of Object.entries(dm.embed)) {
          if (!["model", "command", "queryPrefix", "passagePrefix"].includes(key)) unknown(`designMap.embed.${key}`, "unknown (model, command, queryPrefix, passagePrefix)", dm.embed, key);
          else if (["queryPrefix", "passagePrefix"].includes(key)) {
            if (typeof value !== "string" || value.includes("\0")) err(`designMap.embed.${key}`, "a string without NUL (empty allowed)");
          }
          else if (!isString(value) || !value.trim() || value.includes("\0")) err(`designMap.embed.${key}`, "a nonempty string without NUL");
        }
      }
    }
  }

  const soc = config.socrates;
  if (soc !== undefined) {
    if (!isObject(soc)) err("socrates", "an object: { profilesDir, defaultProfile, researchPanel, carbonFirst, specPanelGate }");
    else {
      for (const k of Object.keys(soc)) if (!["profilesDir", "defaultProfile", "researchPanel", "carbonFirst", "specPanelGate"].includes(k)) unknown(`socrates.${k}`, "unknown (profilesDir, defaultProfile, researchPanel, carbonFirst, specPanelGate)", soc, k);
      if (soc.researchPanel !== undefined && typeof soc.researchPanel !== "boolean") err("socrates.researchPanel", "a boolean");
      if (soc.carbonFirst !== undefined && typeof soc.carbonFirst !== "boolean") err("socrates.carbonFirst", "a boolean");
      if (soc.specPanelGate !== undefined && typeof soc.specPanelGate !== "boolean") err("socrates.specPanelGate", "a boolean");
      if (soc.profilesDir !== undefined && (!isString(soc.profilesDir) || !(soc.profilesDir.startsWith("~/") || isAbsolute(soc.profilesDir)))) err("socrates.profilesDir", "an absolute path or one under ~/");
      if (soc.defaultProfile !== undefined && (typeof soc.defaultProfile !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(soc.defaultProfile))) err("socrates.defaultProfile", "a profile name: letters, digits, - or _");
    }
  }

  const bs = config.brainstorm;
  if (bs !== undefined) {
    if (!isObject(bs)) err("brainstorm", "an object");
    else {
      for (const k of Object.keys(bs)) if (!["model", "mcpServers", "reviewerServers", "splitMaxChildren"].includes(k)) unknown(`brainstorm.${k}`, "unknown (model, mcpServers, reviewerServers, splitMaxChildren)", bs, k);
      if (bs.model !== undefined && !isString(bs.model)) err("brainstorm.model", "a Claude model alias");
      if (bs.splitMaxChildren !== undefined && !(Number.isSafeInteger(bs.splitMaxChildren) && bs.splitMaxChildren >= 0)) {
        err("brainstorm.splitMaxChildren", "a whole number of approved Seedling split children that may be outstanding at once in this project (0, the default, disables split launches)");
      }
      if (bs.reviewerServers !== undefined && !(Array.isArray(bs.reviewerServers) && bs.reviewerServers.every((n) => isString(n) && isObject(bs.mcpServers) && n in bs.mcpServers))) {
        err("brainstorm.reviewerServers", "a list of brainstorm.mcpServers names the Socrates reviewer may run");
      }
      if (bs.mcpServers !== undefined) {
        if (!isObject(bs.mcpServers)) err("brainstorm.mcpServers", "an object of read-only MCP servers");
        else for (const [name, s] of Object.entries(bs.mcpServers)) {
          if (!isObject(s) || !isString(s.command) || (s.args !== undefined && !(Array.isArray(s.args) && s.args.every((a) => typeof a === "string")))) {
            err(`brainstorm.mcpServers.${name}`, "{ command, args } (args are strings; {main} and {ops} are filled in)");
          }
          if (isObject(s) && s.deny !== undefined && !(Array.isArray(s.deny) && s.deny.every(isString))) err(`brainstorm.mcpServers.${name}.deny`, "a list of the server's tool names a brainstorm never gets (those that change something)");
          if (isObject(s)) for (const k of Object.keys(s)) if (!["command", "args", "deny"].includes(k)) unknown(`brainstorm.mcpServers.${name}.${k}`, "unknown (command, args, deny)", s, k);
        }
      }
    }
  }

  // The UI design tools (docs/UI-DESIGN.md): switches, tags and a folder. An endpoint or a token never belongs
  // here: the clients own sign-in, and the endpoints are the vendors' official ones, fixed in lib/ui-design.mjs.
  const ud = config.uiDesign;
  if (ud !== undefined) {
    if (!isObject(ud)) err("uiDesign", "an object: { enabled, refero, claudeDesign, tags, handoffs }");
    else {
      for (const k of Object.keys(ud)) if (!["enabled", "refero", "claudeDesign", "tags", "handoffs"].includes(k)) unknown(`uiDesign.${k}`, "unknown (enabled, refero, claudeDesign, tags, handoffs); no endpoint or token belongs in this file", ud, k);
      for (const k of ["enabled", "refero", "claudeDesign"]) if (ud[k] !== undefined && typeof ud[k] !== "boolean") err(`uiDesign.${k}`, "a boolean: the tool is on or off; its endpoint and sign-in belong to the client, never to this file");
      if (ud.tags !== undefined && !(Array.isArray(ud.tags) && ud.tags.length && ud.tags.every((t) => isString(t) && /^[a-z][a-z0-9-]*$/.test(t)))) err("uiDesign.tags", "a nonempty list of lower-case task tags (letters, digits and -) that make a task UI-scoped");
      if (ud.handoffs !== undefined && (!isString(ud.handoffs) || !ud.handoffs.trim() || /[\0\r\n]/.test(ud.handoffs) || isAbsolute(ud.handoffs) || ud.handoffs.split(/[\\/]/).includes(".."))) err("uiDesign.handoffs", "a repository-relative folder for design handoff records, without .. (default design/handoffs)");
    }
  }

  const wt = config.worktrees;
  if (wt !== undefined) {
    if (!isObject(wt)) err("worktrees", "an object: { autoClean }");
    else for (const [k, v] of Object.entries(wt)) {
      if (k !== "autoClean") unknown(`worktrees.${k}`, "unknown (autoClean)", wt, k);
      else if (typeof v !== "boolean") err("worktrees.autoClean", "true or false");
    }
  }
  const am = config.autoMode;
  if (am !== undefined) {
    if (!isObject(am)) err("autoMode", "an object: { environment, soft_deny }");
    else for (const [k, v] of Object.entries(am)) {
      if (!["environment", "soft_deny", "allow"].includes(k)) unknown(`autoMode.${k}`, "unknown (environment, soft_deny, allow)", am, k);
      else if (!Array.isArray(v) || !v.every(isString)) err(`autoMode.${k}`, "a list of rule strings");
    }
  }

  if (config.memory !== undefined) {
    if (!isObject(config.memory)) err("memory", "an object: { staleMonths }");
    else for (const [k, v] of Object.entries(config.memory)) {
      if (k !== "staleMonths") unknown(`memory.${k}`, "unknown (staleMonths)", config.memory, k);
      else if (!Number.isSafeInteger(v) || v < 1) err("memory.staleMonths", "a whole number of months from 1");
    }
  }

  // The PM session's opt-in authority (docs/PM.md, "Orchestration authority"): each flag a strict boolean, false unless set.
  const pm = config.pm;
  if (pm !== undefined) {
    if (!isObject(pm)) err("pm", `an object: { ${PM_AUTHORITY_KEYS.join(", ")} }`);
    else for (const [k, v] of Object.entries(pm)) {
      if (!PM_AUTHORITY_KEYS.includes(k)) unknown(`pm.${k}`, `unknown (${PM_AUTHORITY_KEYS.join(", ")})`, pm, k);
      else if (typeof v !== "boolean") err(`pm.${k}`, "true or false");
    }
  }

  // A cloud Claude Code session's per-session setup (docs/CLOUD.md): one shell command run in the repository's root.
  const cloud = config.cloud;
  if (cloud !== undefined) {
    if (!isObject(cloud)) err("cloud", 'an object: { "setup": "<shell command>" }');
    else for (const [k, v] of Object.entries(cloud)) {
      if (k !== "setup") unknown(`cloud.${k}`, "unknown (setup)", cloud, k);
      else if (typeof v !== "string" || !v.trim()) err("cloud.setup", "a non-empty shell command");
    }
  }

  const y = config.yolo;
  if (y !== undefined) {
    if (!isObject(y)) err("yolo", 'an object: { "migrations": "none" | "additive" | "destructive-staging" }');
    else for (const [k, v] of Object.entries(y)) {
      if (k !== "migrations") unknown(`yolo.${k}`, "unknown (migrations)", y, k);
      else if (!YOLO_MIGRATIONS.includes(v)) err("yolo.migrations", "none, additive or destructive-staging");
    }
  }
  // The drain loop (ops/drain.mjs, docs/DRAIN.md): the operator's recorded grant, its worker ceiling and the note
  // every dispatch of a drain carries.
  const dr = config.drain;
  if (dr !== undefined) {
    if (!isObject(dr)) err("drain", "an object: { grant: { file, terms: { atMost: { workers } } }, note }");
    else {
      for (const k of Object.keys(dr)) if (!["grant", "note"].includes(k)) unknown(`drain.${k}`, "unknown (grant, note)", dr, k);
      const g = dr.grant;
      if (g !== undefined) {
        if (!isObject(g) || !isString(g.file)) err("drain.grant", "{ file, terms: { atMost: { workers: number } } }");
        else {
          for (const k of Object.keys(g)) if (!["file", "terms"].includes(k)) unknown(`drain.grant.${k}`, "unknown (file, terms)", g, k);
          if (root && !existsSync(join(root, g.file))) err("drain.grant.file", `${g.file} does not exist`);
          const most = g.terms?.atMost;
          if (g.terms !== undefined && !(isObject(g.terms) && Object.keys(g.terms).every((k) => k === "atMost") && isObject(most)
              && Object.keys(most).every((k) => k === "workers") && (most.workers === undefined || (Number.isInteger(most.workers) && most.workers > 0)))) {
            err("drain.grant.terms", "{ atMost: { workers: a whole number above 0 } }");
          }
        }
      }
      if (dr.note !== undefined) {
        if (!isString(dr.note)) err("drain.note", "the path of a Markdown file appended to each drain dispatch's brief");
        else if (root && !existsSync(join(root, dr.note))) err("drain.note", `${dr.note} does not exist`);
      }
    }
  }
  // Morse, the project coordinator (lib/morse/, docs/MORSE.md): whether sessions enroll, its delivery stage, its
  // reasoning model, the waits, whether participating Claude launches accept Morse's delivery without a prompt, and how a
  // headless Codex run is launched (`exec`, the default, or Orbit's managed `app-server` client), and the reasoning turns
  // an hour kept back for workers' questions while the operator's conversation queues, and the message log's bounds.
  const mo = config.morse;
  if (mo !== undefined) {
    const keys = ["enabled", "stage", "provider", "model", "askWaitSeconds", "hookWaitSeconds", "inbound", "codex", "conversationReserve", "messageLog", "notify"];
    if (!isObject(mo)) err("morse", `an object: { ${keys.join(", ")} }`);
    else {
      for (const k of Object.keys(mo)) if (!keys.includes(k)) unknown(`morse.${k}`, `unknown (${keys.join(", ")})`, mo, k);
      if (mo.enabled !== undefined && typeof mo.enabled !== "boolean") err("morse.enabled", "true or false");
      if (mo.stage !== undefined && !MORSE_STAGES.includes(mo.stage)) err("morse.stage", MORSE_STAGES.join(", "));
      if (mo.provider !== undefined && !MORSE_LAUNCH_PROVIDERS.includes(mo.provider)) err("morse.provider", MORSE_LAUNCH_PROVIDERS.join(" or "));
      if (mo.model !== undefined && !isString(mo.model)) err("morse.model", "a Claude model id");
      if (mo.askWaitSeconds !== undefined && !(Number.isInteger(mo.askWaitSeconds) && mo.askWaitSeconds >= 0 && mo.askWaitSeconds <= 600)) err("morse.askWaitSeconds", "a whole number of seconds from 0 to 600");
      // Below the hook's own 120-second timeout (plugin/hooks/hooks.json), which would end it mid-write.
      if (mo.hookWaitSeconds !== undefined && !(Number.isInteger(mo.hookWaitSeconds) && mo.hookWaitSeconds >= 0 && mo.hookWaitSeconds <= 100)) err("morse.hookWaitSeconds", "a whole number of seconds from 0 to 100");
      if (mo.inbound !== undefined && !["accept", "unchanged"].includes(mo.inbound)) err("morse.inbound", "accept or unchanged");
      if (mo.codex !== undefined && !["exec", "app-server"].includes(mo.codex)) err("morse.codex", "exec or app-server");
      if (mo.conversationReserve !== undefined && !(Number.isInteger(mo.conversationReserve) && mo.conversationReserve >= 0 && mo.conversationReserve <= 100)) err("morse.conversationReserve", "a whole number of reasoning turns from 0 to 100");
      // Desktop notifications for questions that need the operator (ops/for_you.mjs notifyPlan).
      const nt = mo.notify;
      if (nt !== undefined) {
        const notifyKeys = ["enabled", "afterSeconds", "perHour"];
        if (!isObject(nt)) err("morse.notify", `an object: { ${notifyKeys.join(", ")} }`);
        else {
          for (const k of Object.keys(nt)) if (!notifyKeys.includes(k)) unknown(`morse.notify.${k}`, `unknown (${notifyKeys.join(", ")})`, nt, k);
          if (nt.enabled !== undefined && typeof nt.enabled !== "boolean") err("morse.notify.enabled", "true or false");
          if (nt.afterSeconds !== undefined && !(Number.isInteger(nt.afterSeconds) && nt.afterSeconds >= 0 && nt.afterSeconds <= 86400)) err("morse.notify.afterSeconds", "a whole number of seconds from 0 to 86400");
          if (nt.perHour !== undefined && !(Number.isInteger(nt.perHour) && nt.perHour >= 1 && nt.perHour <= 60)) err("morse.notify.perHour", "a whole number from 1 to 60");
        }
      }
      // The message log (lib/morse/messages.mjs logLimits, which uses these bounds).
      const ml = mo.messageLog;
      if (ml !== undefined) {
        const logKeys = ["maxBytes", "keep", "days"];
        if (!isObject(ml)) err("morse.messageLog", `an object: { ${logKeys.join(", ")} }`);
        else {
          for (const k of Object.keys(ml)) if (!logKeys.includes(k)) unknown(`morse.messageLog.${k}`, `unknown (${logKeys.join(", ")})`, ml, k);
          if (ml.maxBytes !== undefined && !(Number.isInteger(ml.maxBytes) && ml.maxBytes >= 4096 && ml.maxBytes <= 1024 ** 3)) err("morse.messageLog.maxBytes", "a whole number of bytes from 4096 to 1073741824");
          if (ml.keep !== undefined && !(Number.isInteger(ml.keep) && ml.keep >= 1 && ml.keep <= 64)) err("morse.messageLog.keep", "a whole number of files from 1 to 64");
          if (ml.days !== undefined && !(Number.isInteger(ml.days) && ml.days >= 1 && ml.days <= 36500)) err("morse.messageLog.days", "a whole number of days from 1 to 36500");
        }
      }
    }
  }
  // System One backends (lib/gates/systemone-client.mjs, docs/GATES.md): a door, and the name of a key variable, never a key.
  const gt = config.gates;
  if (gt !== undefined) {
    if (!isObject(gt)) err("gates", "an object: { rerank, backends, modes }");
    else {
      for (const k of Object.keys(gt)) if (!["rerank", "backends", "modes"].includes(k)) unknown(`gates.${k}`, "unknown (rerank, backends, modes)", gt, k);
      if (gt.backends !== undefined && !isObject(gt.backends)) err("gates.backends", "an object: { <name>: { door, endpoint, model, snapshot, keyEnv, enabled } }");
      else for (const [name, spec] of Object.entries(gt.backends ?? {})) {
        const at = `gates.backends.${name}`;
        if (!/^[a-z][a-z0-9-]*$/.test(name)) err(at, "a name of lowercase letters, digits and hyphens");
        if (!isObject(spec)) { err(at, "an object: { door, endpoint, model, snapshot, keyEnv, enabled }"); continue; }
        for (const k of Object.keys(spec)) if (!["door", "endpoint", "model", "snapshot", "keyEnv", "enabled"].includes(k)) unknown(`${at}.${k}`, "unknown (door, endpoint, model, snapshot, keyEnv, enabled)", spec, k);
        if (!GATE_DOORS.includes(spec.door ?? name)) err(`${at}.door`, `one of ${GATE_DOORS.join(", ")}; it defaults to the backend's name`);
        if (spec.endpoint !== undefined && !gateEndpoint(spec.endpoint)) err(`${at}.endpoint`, "an https URL, or an http one on the loopback address, with no credential in it");
        if (spec.model !== undefined && !isString(spec.model)) err(`${at}.model`, "a string");
        if (spec.snapshot !== undefined && spec.snapshot !== null && !isString(spec.snapshot)) err(`${at}.snapshot`, "a string, or null for no pinned snapshot");
        if (spec.keyEnv !== undefined && spec.keyEnv !== null && !(isString(spec.keyEnv) && /^[A-Za-z_][A-Za-z0-9_]*$/.test(spec.keyEnv))) err(`${at}.keyEnv`, "the name of an environment variable, or null for no key");
        if (spec.enabled !== undefined && typeof spec.enabled !== "boolean") err(`${at}.enabled`, "true or false");
      }
      if (gt.modes !== undefined && !isObject(gt.modes)) err("gates.modes", "an object: { <gate>: audit | enforce }");
      else for (const [gate, mode] of Object.entries(gt.modes ?? {})) {
        if (!GATE_IDS.includes(gate)) unknown(`gates.modes.${gate}`, `unknown (${GATE_IDS.join(", ")})`, gt.modes, gate);
        else if (!GATE_MODES.includes(mode)) err(`gates.modes.${gate}`, `one of ${GATE_MODES.join(", ")}`);
      }
      if (gt.rerank !== undefined && !(isObject(gt.backends) && Object.hasOwn(gt.backends, gt.rerank))) err("gates.rerank", "the name of a backend in gates.backends");
    }
  }
  // Who lands on the base (ops/land.mjs, docs/LAND.md): agents, unless the operator says lander.
  const ld = config.landing;
  if (ld !== undefined) {
    if (!isObject(ld)) err("landing", "an object: { authority, direct, workflow, rerun, quarantine, darwinQuarantine }");
    else {
      for (const k of Object.keys(ld)) if (!["authority", "direct", "workflow", "rerun", "quarantine", "darwinQuarantine"].includes(k)) unknown(`landing.${k}`, "unknown (authority, direct, workflow, rerun, quarantine, darwinQuarantine)", ld, k);
      if (ld.authority !== undefined && !LANDING_AUTHORITIES.includes(ld.authority)) err("landing.authority", `one of ${LANDING_AUTHORITIES.join(", ")}`);
      if (ld.direct !== undefined && !LANDING_DIRECT.includes(ld.direct)) err("landing.direct", `one of ${LANDING_DIRECT.join(", ")}`);
      for (const k of ["workflow", "rerun"]) if (ld[k] !== undefined && (typeof ld[k] !== "string" || !ld[k].trim())) err(`landing.${k}`, "a non-empty string");
      for (const k of ["quarantine", "darwinQuarantine"]) if (ld[k] !== undefined && !(Array.isArray(ld[k]) && ld[k].every((f) => typeof f === "string" && f))) err(`landing.${k}`, "a list of test file paths");
    }
  }
  // Architecture diagrams (ops/diagrams.mjs, docs/DIAGRAMS.md): a project command that checks and renders each
  // diagram from its rules file, with no model; the DIAGRAMS row and the daily check run it.
  const dg = config.diagrams;
  if (dg !== undefined) {
    if (!isObject(dg)) err("diagrams", "an object: { command, items: [{ id, label, rules }] }");
    else {
      for (const k of Object.keys(dg)) if (!["command", "items"].includes(k)) unknown(`diagrams.${k}`, "unknown (command, items)", dg, k);
      if (!isString(dg.command)) err("diagrams.command", "a shell command run in the main checkout as `<command> check|render <rules>`");
      if (!Array.isArray(dg.items) || dg.items.length === 0) err("diagrams.items", "a non-empty list of { id, label, rules }");
      else {
        const seen = new Set();
        dg.items.forEach((it, i) => {
          const at = `diagrams.items[${i}]`;
          if (!isObject(it)) { err(at, "{ id, label, rules }"); return; }
          for (const k of Object.keys(it)) if (!["id", "label", "rules"].includes(k)) unknown(`${at}.${k}`, "unknown (id, label, rules)", it, k);
          if (!isString(it.id) || !NAME_RE.test(it.id)) err(`${at}.id`, "lowercase letters, digits and hyphens");
          else if (seen.has(it.id)) err(`${at}.id`, `duplicate id ${it.id}`);
          else seen.add(it.id);
          if (!isString(it.label)) err(`${at}.label`, "the name shown in the DIAGRAMS row");
          if (!isString(it.rules)) err(`${at}.rules`, "the path of the diagram's rules file");
          else {
            try { containedPath(root ?? process.cwd(), it.rules); } catch (e) { err(`${at}.rules`, e.message); }
            if (root && !existsSync(join(root, it.rules))) err(`${at}.rules`, `${it.rules} does not exist`);
          }
        });
      }
    }
  }
  const relativePaths = [
    ["drain.grant.file", config.drain?.grant?.file], ["drain.note", config.drain?.note],
    ["speech.pronunciationFile", config.speech?.pronunciationFile],
    ["backlog.dir", bl?.dir], ["backlog.cli", bl?.cli], ["adapter", config.adapter],
    ["chain.plans", c?.plans], ["chain.orchestratorDoc", c?.orchestratorDoc],
    ["chain.standingGrant.file", c?.standingGrant?.file],
    ...Object.entries(isObject(c?.briefs) ? c.briefs : {}).filter(([k]) => k !== "program").map(([k, v]) => [`chain.briefs.${k}`, v]),
  ];
  for (const [key, value] of relativePaths) if (value !== undefined) {
    try { containedPath(root ?? process.cwd(), value); } catch (e) { err(key, e.message); }
  }
  return errs;
}

/** The config with every default filled in and paths expanded, for the main checkout `main`. */
export function resolveConfig(config, main, home = homedir()) {
  const p = config.paths ?? {};
  const worktrees = p.worktrees ? expandHome(p.worktrees, home) : `${main}-wt`;
  return {
    name: config.name,
    description: config.description ?? "",
    main,
    base: config.branches.base,
    protected: config.branches.protected,
    prefixes: config.branches.prefixes ?? ["fix", "chore", "feat", "docs"],
    worktrees,
    worktreesConfig: { autoClean: config.worktrees?.autoClean ?? true },
    ideas: p.ideas ? expandHome(p.ideas, home) : `${main}-ideas`,
    brainstorm: join(worktrees, "brainstorm"),
    environments: config.environments ?? {},
    backlog: config.backlog ?? null,
    commands: config.commands ?? {},
    adapter: config.adapter ? join(main, config.adapter) : null,
    ci: config.ci ?? null,
    landing: config.landing ?? null,
    router: { mode: config.router?.mode ?? "fixed", policy: config.router?.policy, seat: routerSeatConfig(config.router?.seat) },
    chain: config.chain ?? null,
    brainstormConfig: config.brainstorm ?? {},
    einstein: { provider: config.einstein?.provider ?? "claude", budgetUsd: config.einstein?.budgetUsd ?? 5, agentMinutes: config.einstein?.agentMinutes ?? 60, socratesProfile: config.einstein?.socratesProfile ?? null, maxOpenProposals: config.einstein?.maxOpenProposals ?? 10, replay: { timeoutSeconds: config.einstein?.replay?.timeoutSeconds ?? 60, outputBytes: config.einstein?.replay?.outputBytes ?? 65536 } },
    bugbash: { pendingTest: { dir: config.bugbash?.pendingTest?.dir ?? "tests/bugbash", marker: config.bugbash?.pendingTest?.marker ?? "todo" }, ladder: [...(config.bugbash?.ladder ?? BUGBASH_LADDER)], ...bugbashRuntimeOf(config.bugbash) },
    socrates: { researchPanel: config.socrates?.researchPanel ?? true, carbonFirst: config.socrates?.carbonFirst ?? true, specPanelGate: config.socrates?.specPanelGate ?? false, profilesDir: config.socrates?.profilesDir ? expandHome(config.socrates.profilesDir, home) : join(main, ".orbit", "socrates"), defaultProfile: config.socrates?.defaultProfile ?? "default" },
    designMap: { dir: config.designMap?.dir ? resolve(main, expandHome(config.designMap.dir, home)) : join(main, ".orbit", "design-map"),
      sections: config.designMap?.sections === true,
      requirePrRecord: config.designMap?.requirePrRecord === true,
      ...(config.designMap?.routing ? { routing: config.designMap.routing } : {}),
      ...(config.designMap?.log ? { log: resolve(main, expandHome(config.designMap.log, home)) } : {}),
      embed: { ...DEFAULT_DESIGN_MAP_EMBED, ...config.designMap?.embed }, rerank: { ...DEFAULT_DESIGN_MAP_RERANK, ...config.designMap?.rerank } },
    autoMode: config.autoMode ?? {},
    projectMap: Object.fromEntries(Object.entries(config.projectMap ?? {}).map(([key, value]) => [key, resolve(main, expandHome(value, home))])),
    speech: projectPronunciation(main, config.speech?.pronunciationFile),
    memory: { staleMonths: config.memory?.staleMonths ?? 6 },
    uiDesign: uiDesignConfig(config.uiDesign),
    diagrams: isObject(config.diagrams) ? { command: config.diagrams.command, items: config.diagrams.items ?? [] } : null,
    gates: isObject(config.gates) ? config.gates : null,
    morse: isObject(config.morse) ? config.morse : null,
    pm: pmAuthorityOf(config.pm),
    cloud: { setup: isObject(config.cloud) && typeof config.cloud.setup === "string" ? config.cloud.setup : null },
  };
}

/** The flags of a project's `pm` block (docs/PM.md): what an interactive PM session may launch or merge. */
export const PM_AUTHORITY_KEYS = Object.freeze(["allowDispatch", "allowDrain", "allowMerge"]);

/** A `pm` block's authority with the defaults filled in: a flag holds only when it is literally true. */
export function pmAuthorityOf(value) {
  const v = isObject(value) ? value : {};
  return Object.fromEntries(PM_AUTHORITY_KEYS.map((k) => [k, v[k] === true]));
}

/**
 * The PM authority of the project holding `from`, read from its main checkout's config whatever checkout `from` is in,
 * so a feature worktree's config cannot raise it. Every flag is false when there is no main checkout, no config, or a
 * config that does not load: the authority fails closed.
 */
export function pmAuthority(from = process.cwd(), { home = homedir() } = {}) {
  try {
    const main = mainCheckout(from);
    if (!main || !existsSync(join(main, CONFIG_FILE))) return pmAuthorityOf(null);
    return loadProject(main, { home, warn: () => {} }).pm;
  } catch {
    return pmAuthorityOf(null);
  }
}

/** The keys of `bugbash.app`: how Orbit resets, starts and waits for a project's local app (docs/CONFIG.md). */
export const BUGBASH_APP_KEYS = Object.freeze(["start", "reset", "baseUrl", "readyPath", "startTimeoutSeconds"]);

/**
 * A loopback host name as URL.hostname gives it: localhost, 127.0.0.1 or [::1]. The rest of 127.0.0.0/8 is left out:
 * the probes' Seatbelt filter names loopback as `localhost`, which does not cover it.
 */
export function isLoopbackHost(host) {
  return ["localhost", "127.0.0.1", "[::1]"].includes(host);
}

/** Why a runtime target URL is malformed (an absolute http(s) URL without credentials, query or fragment), or null. */
export function targetUrlProblem(value) {
  if (!isString(value)) return "an absolute http or https URL";
  let url;
  try { url = new URL(value); } catch { return "an absolute http or https URL"; }
  if (!["http:", "https:"].includes(url.protocol)) return "an http or https URL";
  if (url.username || url.password) return "a URL without credentials";
  if (url.search || url.hash || value.includes("#") || value.includes("?")) return "a URL without a query or fragment";
  return null;
}

/** A `bugbash` block's runtime targets with the defaults filled in: { app: null | {...}, staging: [] }. */
export function bugbashRuntimeOf(value) {
  const v = isObject(value) ? value : {};
  const app = isObject(v.app) ? { start: v.app.start, reset: v.app.reset ?? null, baseUrl: v.app.baseUrl, readyPath: v.app.readyPath ?? "/", startTimeoutSeconds: v.app.startTimeoutSeconds ?? 60 } : null;
  return { app, staging: Array.isArray(v.staging) ? [...v.staging] : [] };
}

/**
 * The bugbash runtime targets of the project holding `from`, read from its main checkout's config whatever checkout
 * `from` is in, as pmAuthority reads the PM flags: a feature worktree's config cannot add a staging URL or change the
 * app Orbit starts. No main checkout, no config or one that does not load gives no app and no staging: it fails closed.
 */
export function bugbashRuntime(from = process.cwd(), { home = homedir() } = {}) {
  try {
    const main = mainCheckout(from);
    if (!main || !existsSync(join(main, CONFIG_FILE))) return bugbashRuntimeOf(null);
    const { app, staging } = loadProject(main, { home, warn: () => {} }).bugbash;
    return { app, staging };
  } catch {
    return bugbashRuntimeOf(null);
  }
}

/** The UI design tools' defaults: both on for UI-scoped work, the `ui` tag, handoff records under design/handoffs. */
export const DEFAULT_UI_DESIGN = Object.freeze({ enabled: true, refero: true, claudeDesign: true, tags: Object.freeze(["ui"]), handoffs: "design/handoffs" });

/** A project's uiDesign with the defaults filled in; a raw config value, a resolved one or nothing all give one shape. */
export function uiDesignConfig(value) {
  const v = isObject(value) ? value : {};
  const tags = Array.isArray(v.tags) && v.tags.length ? v.tags.filter(isString).map((t) => t.toLowerCase()) : [...DEFAULT_UI_DESIGN.tags];
  return {
    enabled: v.enabled !== false,
    refero: v.refero !== false,
    claudeDesign: v.claudeDesign !== false,
    tags: tags.length ? tags : [...DEFAULT_UI_DESIGN.tags],
    handoffs: isString(v.handoffs) && v.handoffs.trim() ? v.handoffs.trim() : DEFAULT_UI_DESIGN.handoffs,
  };
}

const warned = new Set();
/** loadProject's default warning: stderr, once per message, since one command can load the config many times. */
function warnOnce(message) {
  if (process.env.ORBIT_OPS_PANE === "1" || warned.has(message)) return;
  warned.add(message);
  process.stderr.write(`orbit: ${message}\n`);
}

/**
 * Load, validate and resolve the config of the repository holding `from`; throws with every problem. When the only
 * problems are keys this Orbit does not know, it warns instead and loads: a merged change can add a key
 * before the installed Orbit is updated, and a key it does not read cannot change what it does. `orbit config
 * check` still refuses them, so a misspelling is caught before it lands (BF-MVNDHDIGBEV5).
 */
export function loadProject(from = process.cwd(), { home = homedir(), fromMain = true, warn = warnOnce } = {}) {
  const main = mainCheckout(from);
  if (!main) throw new Error(`${from} is not inside a git repository`);
  const root = fromMain ? main : topLevel(from) ?? main;
  const config = readConfig(root);
  if (!config) throw new Error(`${root} has not adopted Orbit (no ${CONFIG_FILE})`);
  // Only the freshly read in-memory config is changed; check and the file on disk retain every key.
  const { errors, ignored } = omitUnknown(config, { root });
  if (errors.length) throw new Error(`${join(root, CONFIG_FILE)}:\n  ${errors.join("\n  ")}`);
  if (ignored.length) warn(`${join(root, CONFIG_FILE)}: ignoring ${ignored.join(", ")}, unknown to this Orbit, which is likely older than the config: an orbit update is likely due`);
  return resolveConfig(config, main, home);
}

/** A value quoted for zsh/bash: single quotes, with ' written as '\''. */
export const shq = (v) => `'${String(v).replace(/'/g, "'\\''")}'`;
const envName = (k) => k.replace(/([a-z])([A-Z])/g, "$1_$2").toUpperCase();

/** The resolved config as shell exports the Ops layer evals (exported, so its helpers and fzf's shells see them). */
/** Optional adoption, without treating malformed configuration as an unadopted project. */
export function optionalProject(from = process.cwd()) {
  const root = mainCheckout(from) ?? topLevel(from) ?? from;
  return existsSync(join(root, CONFIG_FILE)) ? loadProject(from) : null;
}

export function shellEnv(r, { stamp = "" } = {}) {
  const lines = {
    ORBIT_PROJECT: r.name,
    ORBIT_DESCRIPTION: r.description,
    ORBIT_MAIN: r.main,
    ORBIT_BASE: r.base,
    ORBIT_PROTECTED: r.protected.join(" "),
    ORBIT_PREFIXES: r.prefixes.join(" "),
    ORBIT_WT: r.worktrees,
    ORBIT_WT_AUTO_CLEAN: r.worktreesConfig?.autoClean === false ? "0" : "1",
    ORBIT_IDEAS: r.ideas,
    ORBIT_BRAINSTORM: r.brainstorm,
    ORBIT_BACKLOG_BUILTIN: builtinBacklog(r.main, r.backlog) ? "1" : "",
    ORBIT_BACKLOG_DIR: r.backlog?.dir ?? "",
    ORBIT_BACKLOG_CLI: r.backlog?.cli ?? "",
    // 1: seedling changesets apply through the project's own CLI (backlog.write; ops/backlog_changeset.mjs).
    ORBIT_BACKLOG_WRITE: r.backlog?.write?.verbs?.length && !builtinBacklog(r.main, r.backlog) ? "1" : "",
    ORBIT_BACKLOG_OPERATOR: r.backlog?.operator ?? "",
    ORBIT_ADAPTER: r.adapter ?? "",
    ORBIT_CHAIN_PLANS: r.chain?.plans ?? "",
    ORBIT_DIAGRAMS: r.diagrams?.items?.length ? String(r.diagrams.items.length) : "",
    ORBIT_MORSE_ENABLED: r.morse?.enabled === true ? "1" : "",
    ORBIT_CONFIG_STAMP: stamp,
  };
  for (const k of Object.keys(COMMANDS)) lines[`ORBIT_CMD_${envName(k)}`] = r.commands[k] ?? "";
  return Object.entries(lines).map(([k, v]) => `export ${k}=${shq(v)}`).join("\n");
}

/**
 * The config file's modification time in whole seconds, as zsh's zstat prints it: ORBIT_CONFIG_STAMP, which the
 * Ops layer compares to tell exports loaded before the config last changed (ops/agents.zsh, _orbit_stale).
 */
export function configStamp(main) {
  return String(Math.floor(statSync(join(main, CONFIG_FILE)).mtimeMs / 1000));
}

/** A dotted key's value from an object; undefined when absent. */
export function getKey(obj, key) {
  if (key === "worktrees.autoClean" && obj.worktreesConfig) return obj.worktreesConfig.autoClean;
  return key.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

// --- the adopted-projects registry: ~/.config/orbit/projects, one main checkout per line ---------
export function registryFile(env = process.env, home = homedir()) {
  return join(env.XDG_CONFIG_HOME || join(home, ".config"), "orbit", "projects");
}

export function projects(env = process.env, home = homedir()) {
  const f = registryFile(env, home);
  if (!existsSync(f)) return [];
  return readFileSync(f, "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
}

/** Add a main checkout to the registry (once); the first project added is the default. Returns true when it changed. */
export function register(main, options = {}) {
  if (/[\r\n]/.test(main)) throw new Error("registry path must be one line");
  return withLock(`${registryFile(options.env, options.home)}.lock`, () => registerUnlocked(main, options));
}

function registerUnlocked(main, { env = process.env, home = homedir(), makeDefault = false } = {}) {
  const f = registryFile(env, home);
  const list = projects(env, home).filter((p) => existsSync(p) || p === main);
  const without = list.filter((p) => p !== main);
  const next = makeDefault ? [main, ...without] : list.includes(main) ? list : [...list, main];
  if (JSON.stringify(next) === JSON.stringify(projects(env, home))) return false;
  mkdirSync(dirname(f), { recursive: true });
  writeAtomic(f, `# Orbit's adopted projects (orbit adopt): one main checkout per line; the first is the default.\n${next.join("\n")}\n`);
  return true;
}

/**
 * The project the shell layer uses for `from`: the adopted repository holding it, else the one ORBIT_MAIN
 * names (the project loaded last, or a test's fixture), else the registry's default.
 */
export function currentProject(from = process.cwd(), env = process.env, home = homedir()) {
  const main = mainCheckout(from);
  if (main && existsSync(join(main, CONFIG_FILE))) return main;
  if (env.ORBIT_MAIN && existsSync(join(env.ORBIT_MAIN, CONFIG_FILE))) return env.ORBIT_MAIN;
  return projects(env, home).find((p) => existsSync(join(p, CONFIG_FILE))) ?? null;
}

function main(argv) {
  const [cmd, ...rest] = argv;
  const dirArg = (i) => (rest[i] ? resolve(rest[i]) : process.cwd());
  switch (cmd) {
    case "check": {
      const root = topLevel(dirArg(0));
      if (!root) throw new Error(`${dirArg(0)} is not inside a git repository`);
      const config = readConfig(root);
      if (!config) throw new Error(`${root} has not adopted Orbit (no ${CONFIG_FILE})`);
      const errs = validate(config, { root });
      if (errs.length) throw new Error(`${join(root, CONFIG_FILE)}:\n  ${errs.join("\n  ")}`);
      return [`ok ${join(root, CONFIG_FILE)}`, ...configNotes(config).map((n) => `note: ${n}`)].join("\n");
    }
    case "env": {
      const from = rest[0] ? resolve(rest[0]) : currentProject();
      if (!from) throw new Error("no adopted project here and none registered: run orbit adopt in a repository");
      const r = loadProject(from);
      return shellEnv(r, { stamp: configStamp(r.main) });
    }
    case "get": {
      const v = getKey(loadProject(dirArg(1)), rest[0]);
      if (v === undefined) throw new Error(`no value for ${rest[0]}`);
      return isObject(v) || Array.isArray(v) ? JSON.stringify(v) : String(v);
    }
    case "main": {
      const m = mainCheckout(dirArg(0));
      if (!m) throw new Error(`${dirArg(0)} is not inside a git repository`);
      return realpathSync(m);
    }
    case "projects":
      return projects().join("\n");
    case "default":
      return currentProject() ?? "";
    default:
      throw new Error("usage: config.mjs check [dir] | env [dir] | get <key> [dir] | main [dir] | projects | default");
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const out = main(process.argv.slice(2));
    if (out) process.stdout.write(`${out}\n`);
  } catch (e) {
    process.stderr.write(`orbit config: ${e.message}\n`);
    process.exit(1);
  }
}
