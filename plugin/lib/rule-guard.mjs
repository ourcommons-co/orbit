// The rule-bypass guard's judgement (docs/superpowers/specs/2026-10-06-yolo-mode-design.md §2): refuses the commands
// that get around a repository rule, not work. Always: skipping hooks, ORBIT_ALLOW_* overrides, force pushes, pushes
// to a protected branch, --admin merges, --auto merges where the base branch has no required checks, direct merges
// that are conflicted, not green or behind a base whose rules want it up to date, and touching another session's
// worktree, under landing.authority: lander every gh pr merge and orbit land unhold, Morse's operator commands (orbit morse answer, grant, run, stop and the rest), and (where designMap.requirePrRecord asks) a pull request body whose design-map record fails CI's lint. In yolo, also working in the main checkout or in a worktree no session owns. It lexes command lines: direct forms, not every disguise.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { autonomy } from "./autonomy.mjs";
import { CONFIG_FILE, mainCheckout, readConfig } from "./config.mjs";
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
const DECLARE = new Set(["export", "env", "declare", "typeset", "local", "readonly"]);
const WRAPPERS = new Set(["command", "time", "nohup", "exec"]);   // run the command that follows (timeout: below)
const MUTATES = new Set(["commit", "reset", "checkout", "switch", "stash", "merge", "rebase", "cherry-pick", "revert", "pull", "am", "apply", "rm", "mv", "add", "restore", "clean"]);
const MERGE_VALUE_FLAGS = new Set(["-t", "--subject", "-b", "--body", "-F", "--body-file", "-A", "--author-email", "--match-head-commit", "-R", "--repo"]);

// mainCheckout() runs git -C, which needs a directory that exists: the nearest one at or above `p`.
const existingDir = (p) => { let d = real(p); while (d !== dirname(d) && !(existsSync(d) && statSync(d).isDirectory())) d = dirname(d); return d; };
const currentBranch = (cwd) => spawnSync("git", ["-C", cwd, "branch", "--show-current"], { encoding: "utf8" }).stdout.trim();

export function ghChecks(pr, cwd, { run = spawnSync } = {}) {
  const ask = (required) => run("gh", ["pr", "checks", ...(pr ? [pr] : []), ...(required ? ["--required"] : []), "--json", "name,bucket"], { cwd, encoding: "utf8", timeout: 5000 });
  const parse = (r) => { try { const v = JSON.parse(r.stdout); return Array.isArray(v) ? v : null; } catch { return null; } };
  let r = ask(true), rows = parse(r);
  if (!rows?.length) { r = ask(false); rows = parse(r); }
  if (!rows) return { ok: false, detail: `could not read its checks (${(r.stderr || "").trim() || "gh failed"})` };
  if (!rows.length) return { ok: false, detail: "it has no checks to wait for" };
  const bad = rows.filter((x) => !["pass", "skipping"].includes(x.bucket));
  return bad.length ? { ok: false, detail: bad.map((x) => `${x.name}: ${x.bucket}`).join(", "), rows } : { ok: true, rows };
}

/** The base branch has required checks for this PR, so GitHub enforces them (and auto-merge waits for them). */
export function ghRequired(pr, cwd, { run = spawnSync } = {}) {
  const r = run("gh", ["pr", "checks", ...(pr ? [pr] : []), "--required", "--json", "name,bucket"], { cwd, encoding: "utf8", timeout: 5000 });
  try { const v = JSON.parse(r.stdout); return Array.isArray(v) && v.length > 0; } catch { return false; }
}

/** GitHub's mergeStateStatus for the PR (CLEAN, BEHIND, DIRTY, BLOCKED, UNKNOWN, ...), or null when gh cannot say. */
export function ghMergeState(pr, cwd, { run = spawnSync } = {}) {
  const r = run("gh", ["pr", "view", ...(pr ? [pr] : []), "--json", "mergeStateStatus"], { cwd, encoding: "utf8", timeout: 5000 });
  try { return JSON.parse(r.stdout).mergeStateStatus ?? null; } catch { return null; }
}

// Read the PR's base and its rules with one shared budget, in milliseconds.
function ghBaseRules(pr, cwd, { run = spawnSync, budget = 5000, clock = Date.now } = {}) {
  const deadline = clock() + budget;
  const read = (args) => {
    const timeout = deadline - clock();
    if (timeout <= 0) return null;
    const r = run("gh", args, { cwd, encoding: "utf8", timeout });
    try { return r.status === 0 ? JSON.parse(r.stdout) : null; } catch { return null; }
  };
  const base = read(["pr", "view", ...(pr ? [pr] : []), "--json", "baseRefName"])?.baseRefName;
  if (typeof base !== "string" || !base) return null;
  const rules = read(["api", `repos/{owner}/{repo}/rules/branches/${encodeURIComponent(base)}`]);
  return Array.isArray(rules) ? rules : null;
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
export function context({ cwd, session, pid = null, env = process.env, home = env.HOME || homedir(), now = Date.now(), checks = ghChecks, required = ghRequired, mergeState = ghMergeState, strict = ghStrict, rulesRequired = ghRulesRequired, lint = null }) {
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
          r = { main, name: config.name, protected: config.branches?.protected ?? [], yolo: a.yolo, landing: config.landing?.authority ?? null, prRecord: config.designMap?.requirePrRecord === true, trees: listTrees(main) };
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
    cwd, session, now, checks, required, mergeState, strict, rulesRequired, lint, home, start,
    worktreeUnlocks: new Set(), worktreeLocks: new Set(),
    at(path) {
      const r = repoOf(path);
      if (!r) return null;
      const tree = treeAt(r.trees, path);
      return { isStart: !!tree && tree.path === start()?.path, standing: standing(tree, session, now, me), kind: owner(tree, now).kind, yolo: r.yolo, path: tree?.path ?? path, reason: tree?.locked ?? null, protected: r.protected, landing: r.landing, prRecord: r.prRecord, main: r.main, name: r.name };
    },
  };
}

// A path word as the shell would see it: a leading ~ or $HOME expanded (the lexer does not expand), then made absolute.
// The lexer has already removed quotes, so a quoted '~' is expanded too: the guard then judges more, never less.
const pathOf = (ctx, cwd, p) => resolve(cwd, p.replace(/^(~|\$HOME|\$\{HOME\})(?=\/|$)/, () => ctx.home));

function place(s) {
  if (!s) return null;
  // A worktree mid-transfer (lib/morse/transfer.mjs): its former owner released it and its successor has not yet
  // acknowledged the handoff snapshot, so nobody writes there.
  if (typeof s.reason === "string" && s.reason.startsWith("orbit:transfer=")) {
    return `${s.path} is being handed over by Morse (${s.reason.slice("orbit:transfer=".length)}): nobody writes there until its successor acknowledges it (orbit morse transfer ack), or the transfer is aborted`;
  }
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
  if (sub === "config" && rest.some((w) => /^core\.hookspath$/i.test(w)) && !rest.some((w) => ["--get", "--get-all", "--get-regexp", "-l", "--list", "--show-origin"].includes(w))) {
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

function judgeMerge(rest, cwd, ctx) {
  const s = ctx.at(cwd);
  if (!s) return null;
  if (s.landing === "lander") return "landing.authority is lander here: orbit land alone lands on the base. Apply ready-to-land and pin the head instead (docs/LAND.md); never gh pr merge";
  if (rest.includes("--admin")) return "gh pr merge --admin bypasses the branch's required checks";
  let pr = null;
  for (let i = 0; i < rest.length; i++) {
    if (MERGE_VALUE_FLAGS.has(rest[i])) { i++; continue; }
    if (!rest[i].startsWith("-")) { pr = rest[i]; break; }
  }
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

// Morse's operator commands (docs/MORSE.md): answering for the operator, granting, stopping, qualifying, launching and
// requesting transfers are the operator's. Through the orbit command, or ops/morse.mjs under node or by its path.
const MORSE_OPERATOR = new Set(["answer", "respond", "close", "settle", "grant", "run", "stop", "qualify", "schedule", "enroll", "sessions"]);
function morseOperator(w) {
  let i = 0;
  if (basename(w[0] ?? "") === "orbit") { if (w[1] !== "morse") return false; i = 2; }
  else {
    if (basename(w[0] ?? "") === "node") { i = 1; while (i < w.length && w[i].startsWith("-")) i++; }
    if (basename(w[i] ?? "") !== "morse.mjs") return false;
    i++;
  }
  return MORSE_OPERATOR.has(w[i]) || (w[i] === "transfer" && w[i + 1] === "request");
}

// Under landing.authority: lander a hold is the operator's to release (docs/LAND.md, "Red batches"): the lander could
// not tell whose fault the failure is, so an agent does not jump its own pull request through it on its own word.
function judgeUnhold(cwd, ctx) {
  if (ctx.at(cwd)?.landing !== "lander") return null;
  return "orbit land unhold is the operator's: a held batch is released by the operator, never an agent. If your pull request fixes the hold's cause, say so in that pull request, then stop (docs/LAND.md, \"Red batches\")";
}

const BODY_FLAGS = new Set(["--body", "-b", "--body-file", "-F"]);
const BODY_LIMIT = 1 << 20;

/**
 * gh pr create and gh pr edit: the body's `## Design map` record, linted with CI's own lint (ctx.lint) before the body
 * reaches GitHub, in a project that asks for it (designMap.requirePrRecord). Only a body the guard can read is judged:
 * a --body or --body-file whose text holds a shell expansion, `--body-file -`, a file that is missing, not a regular
 * file or over 1 MiB, and a command with no body flag are allowed.
 */
function judgePrBody(args, cwd, ctx, dynamic) {
  if (!ctx.lint) return null;
  let flag = null, value = null, at = -1;
  for (let i = 0; i < args.length; i++) {
    const a = args[i], eq = a.indexOf("=");
    if (BODY_FLAGS.has(a)) { flag = a; value = args[i + 1] ?? null; at = i + 1; i++; }
    else if (eq > 0 && ["--body", "--body-file"].includes(a.slice(0, eq))) { flag = a.slice(0, eq); value = a.slice(eq + 1); at = i; }
  }
  if (flag === null || value === null || dynamic(at)) return null;
  const s = ctx.at(cwd);
  if (!s?.prRecord) return null;
  let body = value, file = "<file>";
  if (flag === "--body-file" || flag === "-F") {
    if (value === "-") return null;
    try {
      const path = pathOf(ctx, cwd, value), st = statSync(path);
      if (!st.isFile() || st.size > BODY_LIMIT) return null;
      body = readFileSync(path, "utf8");
    } catch { return null; }
    file = /^[A-Za-z0-9_./-]+$/.test(value) ? value : `'${value.replace(/'/g, "'\\''")}'`;
  }
  let r;
  try { r = ctx.lint(body); } catch { return null; }
  if (!r || r.ok) return null;
  return `the pull request body's ## Design map record fails the format check CI runs, so it is refused before it is published: ${r.errors.join("; ")}. Fix the body in a file, run \`orbit design-map check-pr --body-file ${file} --format-only\` until it passes, then publish it with --body-file; no CI run is needed`;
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
      if (morseOperator(w) && ctx.at(cwd)) {
        return "this orbit morse command is the operator's: Morse's answers, grant, host, launches and transfers are theirs. Ask with `orbit morse ask`; the operator answers in Ops (FOR YOU) or with `orbit morse answer` in a terminal (docs/MORSE.md)";
      }
      const r = w[0] === "git" ? judgeGit(w.slice(1), cwd, ctx)
        : w[0] === "gh" && w[1] === "pr" && w[2] === "merge" ? judgeMerge(w.slice(3), cwd, ctx)
        : unholds(w) ? judgeUnhold(cwd, ctx)
        : w[0] === "gh" && w[1] === "pr" && (w[2] === "create" || w[2] === "edit") ? judgePrBody(w.slice(3), cwd, ctx, (n) => EXPANDING.get(words)?.has(n + k + 3) ?? false) : null;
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
