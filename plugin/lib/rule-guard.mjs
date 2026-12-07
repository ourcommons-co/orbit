// The rule-bypass guard's judgement (docs/superpowers/specs/2026-10-06-yolo-mode-design.md §2): refuses the commands
// that get around a repository rule, not work. Always: skipping hooks, ORBIT_ALLOW_* overrides, force pushes, pushes
// to a protected branch, --admin merges, --auto merges where the base branch has no required checks, direct merges
// that are conflicted, not green or behind a base whose rules want it up to date, and touching another session's
// worktree, and under landing.authority: lander every gh pr merge and orbit land unhold. Anywhere: an assignment of
// ORBIT_ADMISSION_BY, or of ORBIT_SESSION_ROLE=pm from a session that is not itself a PM session (the launch authority
// both name is Orbit's launchers' to set, in code). In yolo, also working in the main checkout or in a worktree no
// session owns. It lexes command lines: direct forms, not every disguise.
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { autonomy } from "./autonomy.mjs";
import { activePass, reproducerHold } from "./bugbash-reproducer.mjs";
import { CONFIG_FILE, mainCheckout, readConfig, routerSeatConfig } from "./config.mjs";
import { findDrainMembership, hasAnyDrainState, inspectSeatRecord, SHA40, tierRequiresHold } from "./drain-seat.mjs";
import { listTrees, owner, real, standing, treeAt, wasLastOwner } from "./worktree-owner.mjs";

// For each segment segments() returns: the indexes of its words that carry a shell expansion ($VAR, $(...), a
// backtick), whose text the lexer cannot know. Kept aside so the segments stay plain arrays of strings.
const EXPANDING = new WeakMap();

export function segments(command) {
  const out = [];
  let words = [], word = null, q = null, expands = false, expanding = new Set();
  const endWord = () => { if (word !== null) { if (expands) expanding.add(words.length); words.push(word); word = null; expands = false; } };
  const endSeg = () => { endWord(); if (words.length) { EXPANDING.set(words, expanding); out.push(words); } words = []; expanding = new Set(); };
  // A $ with something after it, or a backtick, is an expansion in an unquoted or double-quoted word.
  const expansion = (i) => command[i] === "`" || (command[i] === "$" && i + 1 < command.length && !" \t\n\"'".includes(command[i + 1]));
  const heredocs = [];   // { delim, tabs }: bodies to skip once the current line ends
  // A heredoc's delimiter word after << or <<-, its quotes and backslashes removed; returns the index of its last char.
  const delimiter = (i) => {
    while (command[i] === " " || command[i] === "\t") i++;
    let d = "", dq = null;
    for (; i < command.length; i++) {
      const c = command[i];
      if (dq) { if (c === dq) dq = null; else d += c; continue; }
      if (c === "'" || c === '"') { dq = c; continue; }
      if (c === "\\" && i + 1 < command.length) { d += command[++i]; continue; }
      if (" \t\n;&|()<>".includes(c)) break;
      d += c;
    }
    return { d, end: i - 1 };
  };
  // Skips the heredoc bodies that start after the newline at `i`; returns the index of the last newline skipped.
  const skipBodies = (i) => {
    while (heredocs.length) {
      const { delim, tabs } = heredocs.shift();
      for (;;) {
        if (i >= command.length) return i;
        const nl = command.indexOf("\n", i + 1), stop = nl === -1 ? command.length : nl;
        const line = command.slice(i + 1, stop);
        i = stop;
        if ((tabs ? line.replace(/^\t+/, "") : line) === delim) break;
      }
    }
    return i;
  };
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    if (q === "'") { if (c === "'") q = null; else word += c; continue; }
    if (q === '"') {
      if (c === '"') q = null;
      else if (c === "\\" && command[i + 1] === "\n") i++;   // a line continuation
      else if (c === "\\" && i + 1 < command.length) word += command[++i];
      else { if (expansion(i)) expands = true; word += c; }
      continue;
    }
    if (c === "'" || c === '"') { q = c; word ??= ""; continue; }
    if (c === "\\" && command[i + 1] === "\n") { i++; continue; }   // a line continuation joins the lines
    if (c === "\\" && i + 1 < command.length) { word = (word ?? "") + command[++i]; continue; }
    if (c === " " || c === "\t") { endWord(); continue; }
    if (c === "#" && word === null) { while (i + 1 < command.length && command[i + 1] !== "\n") i++; continue; }
    if (c === "<" && command.startsWith("<<<", i)) { word = (word ?? "") + "<<<"; i += 2; continue; }   // a here-string
    if (c === "<" && command[i + 1] === "<") {
      const tabs = command[i + 2] === "-";
      const { d, end } = delimiter(i + (tabs ? 3 : 2));
      // A heredoc only when its delimiter line follows; else (a shift, as in $((1<<2))) the text is lexed as it is.
      const nl = command.indexOf("\n", end + 1);
      const closes = d && nl !== -1 && command.slice(nl + 1).split("\n").some((l) => (tabs ? l.replace(/^\t+/, "") : l) === d);
      if (!closes) { word = (word ?? "") + "<<"; i++; continue; }
      endWord();
      heredocs.push({ delim: d, tabs });
      i = end;
      continue;
    }
    if (c === "\n") { endSeg(); i = skipBodies(i); continue; }
    if (";&|()".includes(c)) { endSeg(); continue; }
    if (expansion(i)) expands = true;
    word = (word ?? "") + c;
  }
  endSeg();
  return out;
}

const ASSIGN = /^[A-Za-z_][A-Za-z0-9_]*=/;
const OVERRIDE = /^ORBIT_ALLOW_(MAIN_COMMIT|MAIN_PUSH|DEV_COPY)=/;
// Launch authority keyed on the caller's environment (ops/agents.zsh _task_headless, ops/drain.mjs): ORBIT_ADMISSION_BY
// is set only by Orbit's own launchers (drain, Morse, BACKLOG, a PM dispatch) in code, and ORBIT_SESSION_ROLE=pm only
// by `orbit pm` when it starts the session. An agent that names either in a command would be admitted as that launcher.
const ADMISSION = /^ORBIT_ADMISSION_BY=/;
const ROLE = /^ORBIT_SESSION_ROLE=/;
const DECLARE = new Set(["export", "env", "declare", "typeset", "local", "readonly"]);
const WRAPPERS = new Set(["command", "time", "nohup", "exec"]);   // run the command that follows (timeout: below)
const MUTATES = new Set(["commit", "reset", "checkout", "switch", "stash", "merge", "rebase", "cherry-pick", "revert", "pull", "am", "apply", "rm", "mv", "add", "restore", "clean"]);
const MERGE_VALUE_FLAGS = new Set(["-t", "--subject", "-b", "--body", "-F", "--body-file", "-A", "--author-email", "--match-head-commit", "-R", "--repo"]);

// mainCheckout() runs git -C, which needs a directory that exists: the nearest one at or above `p`.
const existingDir = (p) => { let d = real(p); while (d !== dirname(d) && !(existsSync(d) && statSync(d).isDirectory())) d = dirname(d); return d; };
const currentBranch = (cwd) => spawnSync("git", ["-C", cwd, "branch", "--show-current"], { encoding: "utf8" }).stdout.trim();

export function ghChecks(pr, cwd, { run = spawnSync, env } = {}) {
  const opts = { cwd, encoding: "utf8", timeout: 5000, ...(env ? { env } : {}) };
  const ask = (required) => run("gh", ["pr", "checks", ...(pr ? [pr] : []), ...(required ? ["--required"] : []), "--json", "name,bucket"], opts);
  const parse = (r) => { try { const v = JSON.parse(r.stdout); return Array.isArray(v) ? v : null; } catch { return null; } };
  let r = ask(true), rows = parse(r);
  if (!rows?.length) { r = ask(false); rows = parse(r); }
  if (!rows) return { ok: false, detail: `could not read its checks (${(r.stderr || "").trim() || "gh failed"})` };
  if (!rows.length) return { ok: false, detail: "it has no checks to wait for" };
  const bad = rows.filter((x) => !["pass", "skipping"].includes(x.bucket));
  return bad.length ? { ok: false, detail: bad.map((x) => `${x.name}: ${x.bucket}`).join(", "), rows } : { ok: true, rows };
}

/** The base branch has required checks for this PR, so GitHub enforces them (and auto-merge waits for them). */
export function ghRequired(pr, cwd, { run = spawnSync, env } = {}) {
  const r = run("gh", ["pr", "checks", ...(pr ? [pr] : []), "--required", "--json", "name,bucket"], { cwd, encoding: "utf8", timeout: 5000, ...(env ? { env } : {}) });
  try { const v = JSON.parse(r.stdout); return Array.isArray(v) && v.length > 0; } catch { return false; }
}

/** GitHub's mergeStateStatus for the PR (CLEAN, BEHIND, DIRTY, BLOCKED, UNKNOWN, ...), or null when gh cannot say. */
export function ghMergeState(pr, cwd, { run = spawnSync, env } = {}) {
  const r = run("gh", ["pr", "view", ...(pr ? [pr] : []), "--json", "mergeStateStatus"], { cwd, encoding: "utf8", timeout: 5000, ...(env ? { env } : {}) });
  try { return JSON.parse(r.stdout).mergeStateStatus ?? null; } catch { return null; }
}

// Read the PR's base and its rules with one shared budget, in milliseconds.
function ghBaseRules(pr, cwd, { run = spawnSync, env, budget = 5000, clock = Date.now } = {}) {
  const deadline = clock() + budget;
  const read = (args) => {
    const timeout = deadline - clock();
    if (timeout <= 0) return null;
    const r = run("gh", args, { cwd, encoding: "utf8", timeout, ...(env ? { env } : {}) });
    try { return r.status === 0 ? JSON.parse(r.stdout) : null; } catch { return null; }
  };
  const base = read(["pr", "view", ...(pr ? [pr] : []), "--json", "baseRefName"])?.baseRefName;
  if (typeof base !== "string" || !base) return null;
  const rules = read(["api", `repos/{owner}/{repo}/rules/branches/${encodeURIComponent(base)}`]);
  return Array.isArray(rules) ? rules : null;
}

/** Structural PR metadata for the drain High-tier seat check; never reads PR prose. */
export function ghPrInfo(pr, cwd, { run = spawnSync, env, repo = null } = {}) {
  const args = ["pr", "view", ...(pr ? [pr] : []), ...(repo ? ["-R", repo] : []), "--json", "number,headRefOid,baseRefName,baseRefOid,headRefName"];
  const r = run("gh", args, { cwd, encoding: "utf8", timeout: 5000, ...(env ? { env } : {}) });
  if (r.error || r.status !== 0) {
    return { ok: false, detail: `gh pr view failed (${(r.stderr || r.error?.message || `exit ${r.status}`).trim()})` };
  }
  let v;
  try { v = JSON.parse(r.stdout || ""); } catch (e) {
    return { ok: false, detail: `gh pr view returned invalid JSON (${e.message})` };
  }
  if (!v || typeof v !== "object" || !Number.isSafeInteger(v.number) || v.number <= 0) {
    return { ok: false, detail: "gh pr view returned no valid pull request number" };
  }
  if (typeof v.headRefOid !== "string" || !SHA40.test(v.headRefOid)) {
    return { ok: false, detail: `pull request #${v.number} has no valid headRefOid` };
  }
  return {
    ok: true,
    number: v.number,
    headRefOid: v.headRefOid.toLowerCase(),
    baseRefName: typeof v.baseRefName === "string" && v.baseRefName.trim() ? v.baseRefName.trim() : null,
    baseRefOid: typeof v.baseRefOid === "string" && SHA40.test(v.baseRefOid) ? v.baseRefOid.toLowerCase() : null,
    headRefName: typeof v.headRefName === "string" && v.headRefName.trim() ? v.headRefName.trim() : null,
  };
}

/** Run `orbit router severity <base> <head> --json`; any failure or `unknown` tier returns `{ ok: false, tier: "unknown", detail }`. */
export function orbitSeverity(base, head, cwd, { run = spawnSync, env, tasks = [] } = {}) {
  const args = ["router", "severity", base, head, "--json"];
  for (const t of tasks) args.push("--task", t);
  const r = run("orbit", args, { cwd, encoding: "utf8", timeout: 8000, ...(env ? { env } : {}) });
  if (r.error || r.status !== 0) {
    return { ok: false, tier: "unknown", detail: `orbit router severity failed (${(r.stderr || r.error?.message || `exit ${r.status}`).trim()})` };
  }
  let v;
  try { v = JSON.parse(r.stdout || ""); } catch (e) {
    return { ok: false, tier: "unknown", detail: `orbit router severity returned invalid JSON (${e.message})` };
  }
  const tier = typeof v?.tier === "string" ? v.tier.toLowerCase() : null;
  if (!["high", "medium", "routine", "unknown"].includes(tier)) {
    return { ok: false, tier: "unknown", detail: `orbit router severity returned invalid tier (${JSON.stringify(v?.tier)})` };
  }
  if (tier === "unknown") {
    const why = Array.isArray(v.unknown) && v.unknown.length ? v.unknown.map((u) => u.detail || u.code).join("; ") : "unknown tier";
    return { ok: false, tier: "unknown", detail: why };
  }
  return { ok: true, tier };
}

/** The base branch's rules explicitly require a named check, even before it reports on this PR. */
export function ghRulesRequired(pr, cwd, options) {
  const rules = ghBaseRules(pr, cwd, options);
  return rules?.some((rule) => rule?.type === "required_status_checks"
    && Array.isArray(rule.parameters?.required_status_checks)
    && rule.parameters.required_status_checks.some((check) => typeof check?.context === "string" && check.context.length > 0)) ?? false;
}

/**
 * Whether the PR's base branch rules require an up-to-date branch (strict): true or false as a required_status_checks
 * rule states it, null when unreadable or when no such rule says. Both gh calls share one budget, in milliseconds.
 */
export function ghStrict(pr, cwd, options) {
  const rules = ghBaseRules(pr, cwd, options);
  if (!rules) return null;
  const strict = rules.filter((x) => x?.type === "required_status_checks").map((x) => x.parameters?.strict_required_status_checks_policy);
  if (strict.includes(true)) return true;
  return strict.length && strict.every((v) => v === false) ? false : null;
}

// pid: the caller's Claude process (a number, or a function that finds it when a lock needs it), so a successor
// session in it, or in place of one that has ended, owns that session's worktree (worktree-owner.mjs standing).
export function context({
  cwd, session, pid = null, env = process.env, home = env.HOME || homedir(), now = Date.now(),
  checks = (pr, c) => ghChecks(pr, c, { env }),
  required = (pr, c) => ghRequired(pr, c, { env }),
  mergeState = (pr, c) => ghMergeState(pr, c, { env }),
  strict = (pr, c, opts) => ghStrict(pr, c, { env, ...opts }),
  rulesRequired = (pr, c, opts) => ghRulesRequired(pr, c, { env, ...opts }),
  prInfo = (pr, c, opts) => ghPrInfo(pr, c, { env, ...opts }),
  severity = (base, head, c, opts) => orbitSeverity(base, head, c, { env, ...opts }),
  reproducerRun = (test, c) => spawnSync(process.execPath, ["--test", test], { cwd: c, encoding: "utf8", timeout: 60_000, maxBuffer: 1024 * 1024, env: Object.fromEntries(Object.entries(env).filter(([k]) => k !== "NODE_TEST_CONTEXT")) }),
}) {
  let found;
  const me = typeof pid === "function" ? () => (found ??= pid()) : pid;
  const repos = new Map();
  const repoOf = (path) => {
    const main = mainCheckout(existingDir(path));
    if (!main) return null;
    if (!repos.has(main)) {
      let r = null;
      try {
        if (existsSync(join(main, CONFIG_FILE))) {
          const config = readConfig(main);
          const a = autonomy(main, { env, home });
          r = {
            main,
            name: config.name,
            base: config.branches?.base ?? null,
            protected: config.branches?.protected ?? [],
            yolo: a.yolo,
            landing: config.landing?.authority ?? null,
            seatEnabled: routerSeatConfig(config.router?.seat).enabled === true,
            backlogDir: config.backlog?.dir ?? "backlog",
            pendingDir: config.bugbash?.pendingTest?.dir ?? "tests/bugbash",
            trees: listTrees(main),
          };
        }
      } catch { r = null; }
      repos.set(main, r);
    }
    return repos.get(main);
  };
  // CLAUDE_PROJECT_DIR stays at the launch project even when the shell's cwd moves. Never infer the
  // start from cwd: a session launched at main may later create and enter its own linked worktree.
  const start = () => {
    if (!env.CLAUDE_PROJECT_DIR) return null;
    const r = repoOf(env.CLAUDE_PROJECT_DIR);
    const tree = r && treeAt(r.trees, env.CLAUDE_PROJECT_DIR);
    return tree && !tree.main ? { path: tree.path, yolo: r.yolo } : null;
  };
  return {
    cwd, session, now, env, checks, required, mergeState, strict, rulesRequired, prInfo, severity, reproducerRun, home, start,
    drainId: typeof env?.ORBIT_DRAIN_ID === "string" && env.ORBIT_DRAIN_ID.trim() ? env.ORBIT_DRAIN_ID.trim() : null,
    role: env.ORBIT_SESSION_ROLE ?? null,   // the session's own role, from the hook's environment: a command cannot change it
    worktreeUnlocks: new Set(), worktreeLocks: new Set(),
    at(path) {
      const r = repoOf(path);
      if (!r) return null;
      const tree = treeAt(r.trees, path);
      return {
        isStart: !!tree && tree.path === start()?.path,
        standing: standing(tree, session, now, me),
        kind: owner(tree, now).kind,
        yolo: r.yolo,
        path: tree?.path ?? path,
        reason: tree?.locked ?? null,
        base: r.base,
        protected: r.protected,
        landing: r.landing,
        seatEnabled: r.seatEnabled,
        backlogDir: r.backlogDir,
        pendingDir: r.pendingDir,
        main: r.main,
        name: r.name,
      };
    },
  };
}

// orphanFolder(path): path is an orphaned worktree folder (ops/agents.zsh _wt_orphan): its .git is a file naming
// <git dir>/worktrees/<name>, and that admin folder is missing or does not point back at it. No session owns one,
// and git cannot check its work, so removing one (`wt drop`) is the operator's. Unreadable or malformed: not one.
export function orphanFolder(path) {
  try {
    const gitfile = join(path, ".git");
    if (!lstatSync(gitfile).isFile()) return false;
    const line = readFileSync(gitfile, "utf8").split("\n")[0];
    if (!line.startsWith("gitdir: ") || line.length === 8) return false;
    const target = resolve(path, line.slice(8));
    if (basename(dirname(target)) !== "worktrees") return false;
    let back;
    try { back = realpathSync(resolve(target, readFileSync(join(target, "gitdir"), "utf8").split("\n")[0])); } catch { return true; }
    return back !== realpathSync(gitfile);
  } catch { return false; }
}

// A path word as the shell would see it: a leading ~ or $HOME expanded (the lexer does not expand), then made absolute.
// The lexer has already removed quotes, so a quoted '~' is expanded too: the guard then judges more, never less.
const pathOf = (ctx, cwd, p) => resolve(cwd, p.replace(/^(~|\$HOME|\$\{HOME\})(?=\/|$)/, () => ctx.home));

function place(s) {
  if (!s) return null;
  if (s.standing === "other") {
    const path = /^[A-Za-z0-9_./-]+$/.test(s.path) ? s.path : `'${s.path.replace(/'/g, "'\\''")}'`;
    return `${s.path} is another session's worktree (locked: ${s.reason}): work in your own. The operator can recover it with \`! orbit wt claim ${path}\` inside their current Claude session; the command refuses another live holder.`;
  }
  if (s.yolo && s.standing === "main") return `${s.path} is the main checkout: in yolo, work only in a worktree you created (EnterWorktree)`;
  if (s.yolo && s.standing === "unlocked" && s.isStart) {
    return `${s.path}: this session does not own the worktree it was launched in. Do not create another worktree or branch. Stop and route the task to the operator`;
  }
  if (s.yolo && s.standing === "unlocked") {
    const refusal = `${s.path} is a worktree no session owns: in yolo, work only in one you created (EnterWorktree)`;
    return /\/\.claude\/worktrees\/agent-[^/]+$/.test(s.path)
      ? refusal + ". A subagent resumed after it finished does not own its old worktree again; start a new subagent in a worktree of its own and have it merge this one's branch by name."
      : refusal;
  }
  return null;
}

// Flags that only read or scope a `git config` lookup. Anything else (a write, --file, --blob, --edit, an unknown
// flag) fails closed. A bare `git config -l`/`--list` names no key, so the hooksPath rule never judges it.
const CONFIG_READ_FLAGS = new Set([
  "--get", "--get-all", "--get-regexp", "--local", "--worktree", "--global", "--system",
  "--includes", "--no-includes", "--show-origin", "--show-scope", "-z", "--null",
]);

/** True only for a single-key read of core.hooksPath: `git config [read flags] core.hooksPath`, or `git config get` the same. */
function hooksPathRead(rest) {
  if (!rest.every((w) => !w.startsWith("-") || CONFIG_READ_FLAGS.has(w))) return false;
  const pos = rest.filter((w) => !w.startsWith("-"));
  const keys = pos[0] === "get" ? pos.slice(1) : pos;
  return keys.length === 1 && /^core\.hookspath$/i.test(keys[0]);
}

function judgeGit(args, cwd, ctx) {
  let i = 0, hooksOff = false;
  for (; i < args.length; i++) {
    const a = args[i];
    if (a === "-C") { cwd = pathOf(ctx, cwd, args[++i] ?? "."); continue; }
    if (a === "-c" || (a.startsWith("-c") && a.length > 2 && !a.startsWith("--"))) {
      const kv = a === "-c" ? (args[++i] ?? "") : a.slice(2);
      if (/^core\.hookspath=/i.test(kv)) hooksOff = true;
      continue;
    }
    if (["--git-dir", "--work-tree", "--namespace"].includes(a)) { i++; continue; }
    if (a.startsWith("-")) continue;
    break;
  }
  const sub = args[i], rest = args.slice(i + 1);
  const s = ctx.at(cwd);
  if (!s) return null;   // not an adopted repository
  if (hooksOff) return "git -c core.hooksPath switches off the repository's git hooks";
  if (!sub) return null;
  if (sub === "config" && rest.some((w) => /core\.hookspath/i.test(w)) && !hooksPathRead(rest)) {
    return "changing core.hooksPath switches off the repository's git hooks";
  }
  if (["commit", "push", "merge", "am", "rebase"].includes(sub) && rest.includes("--no-verify")) return `git ${sub} --no-verify skips the repository's git hooks`;
  if (sub === "commit" && rest.some((w) => /^-[A-Za-z]*n[A-Za-z]*$/.test(w))) return "git commit -n is --no-verify: it skips the pre-commit hook";
  if (sub === "push") {
    if (rest.some((w) => /^--force(-with-lease|-if-includes)?(=.*)?$/.test(w) || /^-[A-Za-z]*f[A-Za-z]*$/.test(w) || (w.startsWith("+") && w.length > 1))) {
      return "a force push rewrites published history";
    }
    const pos = rest.filter((w) => !w.startsWith("-"));
    const targets = (pos.length > 1 ? pos.slice(1) : ["HEAD"]).map((spec) => {
      const dst = spec.split(":").pop().replace(/^refs\/heads\//, "");
      return dst === "HEAD" || dst === "" ? currentBranch(cwd) : dst;
    });
    const hit = targets.find((b) => s.protected.includes(b));
    if (hit) return `pushing to ${hit}, a protected branch: land it through a pull request`;
  }
  if (sub === "stash" && ["list", "show"].includes(rest[0])) return null;
  if (MUTATES.has(sub) && !(sub === "pull" && rest.includes("--ff-only"))) return place(s);
  if (sub === "worktree" && ["remove", "unlock", "move", "lock"].includes(rest[0])) {
    // --reason consumes a value; it is not the worktree path.
    const positional = [];
    for (let j = 1; j < rest.length; j++) {
      if (rest[0] === "lock" && rest[j] === "--reason") { j++; continue; }
      if (!rest[j].startsWith("-")) positional.push(rest[j]);
    }
    const target = positional[0];
    const path = target ? real(pathOf(ctx, cwd, target)) : null;
    const t = path ? ctx.at(path) : null;
    const root = t && t.path === path && t.kind !== "main";
    if (rest[0] === "lock") {
      // Invalidate outside yolo too: switching modes must not preserve an earlier owner's evidence.
      if (root) ctx.worktreeLocks.add(path);
      return null;
    }
    if (t?.standing === "other") return place(t);
    if (t?.yolo && root && rest[0] === "unlock" && rest.length === 2 && ctx.session) {
      const o = owner({ locked: t.reason });
      if (o.kind === "session" && o.id === ctx.session) ctx.worktreeUnlocks.add(path);
    }
    if (t?.yolo && t.standing === "unlocked" && rest[0] !== "unlock") {
      if (root && t.reason === null && rest[0] === "remove" && rest.length === 2
        && wasLastOwner(path, ctx.session)) return null;
      return place(t);
    }
  }
  return null;
}

function numericPr(pr) {
  if (typeof pr !== "string" || !pr) return null;
  const plain = pr.replace(/^#/, "");
  if (/^[1-9]\d*$/.test(plain)) return Number(plain);
  const url = /\/pull\/([1-9]\d*)(?:[/?#]|$)/.exec(pr); // safety-allow: regular-expression match, no child process
  return url ? Number(url[1]) : null;
}

function parseMergeFlags(rest) {
  let pr = null, repo = null, matchHead = null;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === "-R" || a === "--repo") { repo = rest[++i] ?? null; continue; }
    if (a.startsWith("--repo=")) { repo = a.slice("--repo=".length) || null; continue; }
    if (a === "--match-head-commit") { matchHead = rest[++i] ?? null; continue; }
    if (a.startsWith("--match-head-commit=")) { matchHead = a.slice("--match-head-commit=".length) || null; continue; }
    if (MERGE_VALUE_FLAGS.has(a)) { i++; continue; }
    if (!a.startsWith("-") && pr === null) { pr = a; }
  }
  const disableAuto = rest.includes("--disable-auto") && !rest.includes("--auto");
  return { pr, repo, matchHead, disableAuto };
}

function resolveSeverityBase(prInfo, s, cwd, env) {
  const baseName = prInfo.baseRefName || s.base || "main";
  const hasCommit = (rev) => rev && spawnSync("git", ["-C", cwd, "rev-parse", "--verify", "--quiet", "--end-of-options", `${rev}^{commit}`], { encoding: "utf8", ...(env ? { env } : {}) }).status === 0;
  if (hasCommit(prInfo.baseRefOid)) return prInfo.baseRefOid;
  if (hasCommit(`origin/${baseName}`)) return `origin/${baseName}`;
  if (hasCommit(baseName)) return baseName;
  return baseName;
}

/**
 * Drain High-tier independent seat hold (T-MXAAXVHL1WFT, AC1 & AC6).
 * Active only when the main checkout enables router.seat and either ORBIT_DRAIN_ID is set or durable drain state
 * names the pull request. Fails closed on unreadable PR head, failed/unknown severity, or unreadable seat store.
 * Never reveals findings or reviewer summary to the author.
 */
function judgeDrainSeatHold(flags, cwd, s, ctx) {
  if (!s.seatEnabled) return null;
  const inDrainEnv = Boolean(ctx.drainId);
  const name = flags.pr ?? "(this branch)";
  let prMeta = null;
  let membership = null;

  if (!inDrainEnv) {
    if (!hasAnyDrainState(s.main, { env: ctx.env })) return null;
    prMeta = ctx.prInfo(flags.pr, cwd, flags.repo ? { repo: flags.repo } : {});
    if (!prMeta?.ok) {
      const localCheck = findDrainMembership(s.main, { pr: numericPr(flags.pr), branch: currentBranch(cwd) }, { env: ctx.env });
      if (localCheck.member || localCheck.unreadable.length > 0) {
        return `PR ${name}: cannot read pull request head for the drain High-tier seat check (${prMeta?.detail ?? "gh pr view failed"}); failing closed and refusing merge`;
      }
      return null;
    }
    membership = findDrainMembership(s.main, { pr: prMeta.number, branch: prMeta.headRefName }, { env: ctx.env });
    if (!membership.member && membership.unreadable.length === 0) return null;
  } else {
    prMeta = ctx.prInfo(flags.pr, cwd, flags.repo ? { repo: flags.repo } : {});
    if (!prMeta?.ok) {
      return `PR ${name}: cannot read pull request head for the drain High-tier seat check (${prMeta?.detail ?? "gh pr view failed"}); failing closed and refusing merge`;
    }
    membership = findDrainMembership(s.main, { pr: prMeta.number, branch: prMeta.headRefName }, { env: ctx.env });
  }

  if (flags.matchHead && SHA40.test(flags.matchHead) && flags.matchHead.toLowerCase() !== prMeta.headRefOid) {
    return `PR #${prMeta.number}: --match-head-commit ${flags.matchHead.slice(0, 12)} does not match current head ${prMeta.headRefOid.slice(0, 12)}; refusing merge under the drain High-tier seat hold`;
  }

  const tasks = [...new Set((membership?.matches ?? []).map((m) => m.task).filter(Boolean))];
  const baseArg = resolveSeverityBase(prMeta, s, cwd, ctx.env);
  const sev = ctx.severity(baseArg, prMeta.headRefOid, cwd, { tasks });
  if (sev?.ok && !tierRequiresHold(sev.tier)) return null;

  const shortHead = prMeta.headRefOid.slice(0, 12);
  const seat = inspectSeatRecord(s.main, prMeta.number, prMeta.headRefOid);
  if (seat.state === "present" && seat.record.verdict === "accept") return null;
  if (seat.state === "unreadable") {
    return `PR #${prMeta.number} head ${shortHead}: the independent seat store could not be read (${seat.error}); failing closed and refusing merge. Stop without merging so the drain reports this to the operator`;
  }
  if (seat.state === "present" && seat.record.verdict === "reject") {
    return `PR #${prMeta.number} head ${shortHead} is held by the independent seat: verdict is reject (findings stay hidden from the author). Do not merge or retry; leave the pull request open so the drain escalates it to the operator`;
  }
  if (seat.state === "present") {
    const why = seat.record.unavailable_reason?.code ? ` (${seat.record.unavailable_reason.code})` : "";
    return `PR #${prMeta.number} head ${shortHead} is held by the independent seat: verdict is ${seat.record.verdict}${why} and never counts as accepted. Do not merge; leave the pull request open so the drain escalates it to the operator`;
  }
  const sevNote = sev?.ok ? "is High-tier" : `severity could not be read (${sev?.detail ?? "unknown tier"}), failing closed as High-tier`;
  return `PR #${prMeta.number} head ${shortHead} ${sevNote} in a drain with the independent seat on, and has no accept record for this exact head. Run \`orbit router seat run ${prMeta.number}\` once and retry \`gh pr merge\`; if it is still refused (rejected or unavailable), stop without merging so the drain escalates it to the operator`;
}

/**
 * Bugbash reproducer landing (docs/BUGBASH.md, "Bash"; plugin/lib/bugbash-reproducer.mjs). Only where the base holds a
 * pending reproducer: a merge whose change closes a bugbash member, or touches its pending test, lands only with that
 * test un-marked, its assertion and reproducer as approved, reached by the project's test command, and run here on the
 * pull request's head, executed and passing. Fails closed when the pull request or its commits cannot be read.
 */
function judgeReproducers(flags, cwd, s, ctx) {
  const git = (args) => { const r = spawnSync("git", ["-C", cwd, ...args], { encoding: "utf8", timeout: 10_000, maxBuffer: 8 * 1024 * 1024 }); return { code: r.status ?? 1, stdout: r.stdout ?? "" }; };
  const baseName = s.base || "main";
  const baseRef = [`origin/${baseName}`, baseName].find((ref) => git(["rev-parse", "--verify", "--quiet", "--end-of-options", `${ref}^{commit}`]).code === 0);
  if (!baseRef || !git(["grep", "-l", "-e", "bugbash-pending", baseRef, "--", s.pendingDir]).stdout.trim()) return null;   // the cheap gate before gh
  const name = flags.pr ?? "(this branch)";
  const prMeta = ctx.prInfo(flags.pr, cwd, flags.repo ? { repo: flags.repo } : {});
  if (!prMeta?.ok) return `PR ${name}: cannot read the pull request to check its bugbash reproducers (${prMeta?.detail ?? "gh pr view failed"}); failing closed and refusing merge`;
  const head = prMeta.headRefOid;
  if (git(["cat-file", "-e", `${head}^{commit}`]).code !== 0) return `PR #${prMeta.number}: its head ${head.slice(0, 12)} is not in this checkout, so its bugbash reproducers cannot be checked: merge from the worktree at that head`;
  const here = git(["rev-parse", "HEAD"]).stdout.trim() === head;
  const hold = reproducerHold({ git, baseRef: prMeta.baseRefOid && git(["cat-file", "-e", `${prMeta.baseRefOid}^{commit}`]).code === 0 ? prMeta.baseRefOid : baseRef, head, backlogDir: s.backlogDir, pendingDir: s.pendingDir,
    passing: (test) => (here ? activePass(ctx.reproducerRun(test, cwd)) : null) });
  return hold ? `PR #${prMeta.number}: ${hold.code}: ${hold.detail}. Leave the pull request open; a reproducer you believe wrong is challenged with evidence, never edited (docs/BUGBASH.md, "Bash")` : null;
}

function judgeMerge(rest, cwd, ctx) {
  const s = ctx.at(cwd);
  if (!s) return null;
  if (s.landing === "lander") return "landing.authority is lander here: orbit land alone lands on the base. Apply ready-to-land and pin the head instead (docs/LAND.md); never gh pr merge";
  if (rest.includes("--admin")) return "gh pr merge --admin bypasses the branch's required checks";
  const flags = parseMergeFlags(rest);
  if (flags.disableAuto) return null;
  const seatHold = judgeDrainSeatHold(flags, cwd, s, ctx);
  if (seatHold) return seatHold;
  const reproducer = judgeReproducers(flags, cwd, s, ctx);
  if (reproducer) return reproducer;
  const pr = flags.pr;
  const name = pr ?? "(this branch)";
  if (rest.includes("--auto")) {
    if (ctx.required(pr, cwd)) return null;
    // API placeholders refer to the checkout, not a repository selected by a flag or PR URL.
    const elsewhere = rest.some((arg) => /^-[^-]*R/.test(arg) || arg === "--repo" || arg.startsWith("--repo="))
      || /^https?:\/\//i.test(pr ?? "");
    return !elsewhere && ctx.rulesRequired(pr, cwd) ? null
      : `PR ${name}: --auto needs required checks on its base branch, and none are reported (yet), and its base branch's rules state no required check, or could not be read, so GitHub could merge at once. Wait with gh pr checks ${pr ?? "<n>"} --watch --interval 60 --fail-fast, then merge; or retry --auto once gh pr checks ${pr ?? "<n>"} --required lists them`;
  }
  const asked = Date.now();
  const state = ctx.mergeState(pr, cwd);
  if (state === "BEHIND") {
    // The merge state and the rules share one 5 s, so a hung gh stays inside the hook's own timeout.
    const strict = ctx.strict(pr, cwd, { budget: 5000 - (Date.now() - asked) });
    if (strict === true) return `PR ${name} is behind its base, whose rules require an up-to-date branch: merge origin/<base> into its branch in your worktree, push, and let its checks pass first`;
    if (strict !== false) return `PR ${name} is behind its base, and its rules could not be read to say whether that is allowed: retry the merge, or merge origin/<base> into its branch in your worktree, push, and let its checks pass first`;
  }
  if (state === "DIRTY") return `PR ${name} conflicts with its base: merge origin/<base> into its branch in your worktree, resolve the conflicts, push, and let its checks pass first`;
  const c = ctx.checks(pr, cwd);
  return c.ok ? null : `PR ${name}: ${c.detail}. Merge only once every required check has passed (gh pr checks ${pr ?? "<n>"} --watch --interval 60 --fail-fast)`;
}

// orbit land unhold, as the shell would run it: through the orbit command, or ops/land.mjs under node or by its path.
// The action is the command's first argument (ops/land.mjs parseLand), so `orbit land status` is not one.
function unholds(w) {
  if (basename(w[0] ?? "") === "orbit") return w[1] === "land" && w[2] === "unhold";
  let i = 0;
  if (basename(w[0] ?? "") === "node") { i = 1; while (i < w.length && w[i].startsWith("-")) i++; }
  return basename(w[i] ?? "") === "land.mjs" && w[i + 1] === "unhold";
}

// Under landing.authority: lander a hold is the operator's to release (docs/LAND.md, "Red batches"): the lander could
// not tell whose fault the failure is, so an agent does not jump its own pull request through it on its own word.
function judgeUnhold(cwd, ctx) {
  if (ctx.at(cwd)?.landing !== "lander") return null;
  return "orbit land unhold is the operator's: a held batch is released by the operator, never an agent. If your pull request fixes the hold's cause, say so in that pull request, then stop (docs/LAND.md, \"Red batches\")";
}

export function judge(input, ctx) {
  const tool = input.tool_name, ti = input.tool_input ?? {};
  if (tool === "Bash") {
    let cwd = ctx.cwd;
    for (const words of segments(String(ti.command ?? ""))) {
      // Past assignments, declarations and command wrappers (with their flags, and timeout's duration) to the command.
      let k = 0, opts = false;
      while (k < words.length) {
        const x = words[k];
        if (ASSIGN.test(x)) {
          if (OVERRIDE.test(x) && ctx.at(cwd)) return `setting ${x.split("=")[0]} is the operator's override: the operator runs it themselves (with \`!\`), never an agent`;
          if (ADMISSION.test(x)) return "setting ORBIT_ADMISSION_BY names the launcher a dispatch is admitted as: only Orbit's own launchers (drain, Morse, BACKLOG, a PM dispatch) set it, never an agent's command";
          // A value the lexer cannot know ($VAR, $(...)) may be pm, so it is judged as pm.
          if (ROLE.test(x) && ctx.role !== "pm" && (x.slice(x.indexOf("=") + 1) === "pm" || EXPANDING.get(words)?.has(k))) {
            return "setting ORBIT_SESSION_ROLE=pm claims a PM session's authority: only `orbit pm` starts a PM session, and this session is not one";
          }
          k++;
        } else if (x === "env") {
          // env's own options, with their arguments: `env -u NAME cmd` and `env -C dir cmd` still run cmd.
          k++;
          while (words[k]?.startsWith("-")) k += ["-u", "--unset", "-C", "--chdir", "-S", "--split-string", "-P"].includes(words[k]) ? 2 : 1;
          opts = false;
        } else if (DECLARE.has(x) || WRAPPERS.has(x)) { opts = true; k++; }
        else if (x === "timeout") {
          k++;
          while (words[k]?.startsWith("-")) k += ["-s", "-k", "--signal", "--kill-after"].includes(words[k]) ? 2 : 1;
          k++;   // the duration
          opts = false;
        } else if (opts && x.startsWith("-")) k++;
        else break;
      }
      const w = words.slice(k);
      if (w[0] === "cd") { cwd = pathOf(ctx, cwd, w[1] ?? "~"); continue; }
      const claimPath = basename(w[0] ?? "") === "orbit" && w[1] === "wt" && w[2] === "claim" ? w[3]
        : w[0] === "wt" && w[1] === "claim" ? w[2] : null;
      if (claimPath && (ctx.at(cwd) || ctx.at(pathOf(ctx, cwd, claimPath)))) {
        return "wt claim is the operator's recovery command: the operator runs `! orbit wt claim <path>`, never an agent";
      }
      const wtArgs = basename(w[0] ?? "") === "orbit" && w[1] === "wt" ? w.slice(2)
        : w[0] === "wt" ? w.slice(1) : [];
      if (["drop", "archive"].includes(wtArgs[0]) && wtArgs[1] && !(wtArgs[0] === "archive" && wtArgs[1] === "list")) {
        const target = pathOf(ctx, cwd, wtArgs[1]);
        const refusal = place(ctx.at(target));
        if (refusal) return refusal;
        if (wtArgs[0] === "drop" && orphanFolder(target)) {
          return `${target} is an orphaned worktree folder: no session owns it and git cannot check its work, so removing it is the operator's: they run \`! orbit wt drop <path>\` or press d on its WORKTREES row`;
        }
      }
      const r = w[0] === "git" ? judgeGit(w.slice(1), cwd, ctx)
        : w[0] === "gh" && w[1] === "pr" && w[2] === "merge" ? judgeMerge(w.slice(3), cwd, ctx)
        : unholds(w) ? judgeUnhold(cwd, ctx) : null;
      if (r) return r;
    }
    return null;
  }
  if (["Edit", "Write", "MultiEdit", "NotebookEdit"].includes(tool)) {
    const file = ti.file_path || ti.notebook_path;
    return file ? place(ctx.at(pathOf(ctx, ctx.cwd, file))) : null;
  }
  if (tool === "EnterWorktree" && ti.name && !ti.path && ctx.start()?.yolo) {
    return "a session launched in a worktree does not create another. Stop and route the task to the operator";
  }
  if (tool === "EnterWorktree" && ti.path) {
    const s = ctx.at(pathOf(ctx, ctx.cwd, ti.path));
    // A launcher's fresh reservation is entered by the session it was made for, which the claim hook then locks to.
    return s?.standing === "other" && s.kind !== "launch" ? place(s) : null;
  }
  return null;
}
