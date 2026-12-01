// Who owns a worktree: a git lock whose reason is orbit:session=<session id>@<pid> (docs/superpowers/specs/2026-10-06-yolo-mode-design.md §2),
// pid being the Claude process the session runs in. The same session id owns it from any process. Its successor
// owns it too: a new session id in the same Claude process (/clear, resume), or any session once that process has
// ended. A lock without a pid (an older lock, or
// Codex's orbit:session=codex:<ms>, Mirror's orbit:session=mirror:<ms>, Antigravity's orbit:session=antigravity:<ms>) has no successor.
// Provider SessionStart hooks opt into claiming their reservations, re-keying to the session id. Codex also records
// its Codex process (codexPid); Antigravity stays pid-less because its hook parent may serve multiple conversations.
// A launcher reserves a worktree for the session it starts (orbit:launch=<epoch ms>); that session claims it within
// LAUNCH_WINDOW_MS. A lock with any other reason is foreign: neither refused nor claimed, and never handed out. Two
// such reasons are Orbit's own: the brainstorm space's `ops brainstorm space` and a brainstorm's backlog worktree's
// orbit:brainstorm=<topic slug> (ops/brainstorm.mjs BACKLOG_LOCK_PREFIX), which brainstorm's own guards govern.
import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync, unlinkSync, writeFileSync } from "node:fs";
import { acquireHeldLock, withHeldLock } from "./state.mjs";
import { basename, isAbsolute, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { mainCheckout } from "./config.mjs";
import { claudeHome } from "./claude-paths.mjs";

export const SESSION_PREFIX = "orbit:session=";
export const LAUNCH_PREFIX = "orbit:launch=";
export const LAUNCH_WINDOW_MS = 10 * 60 * 1000;

// realpath, or for a path that does not exist (yet) the realpath of its nearest existing prefix plus the missing tail
// (resolved lexically: a missing name cannot be a symlink). `..` is never collapsed before the kernel sees it.
// realpathSync.native, because the JS realpathSync collapses `..` lexically first. Known limit: a dangling symlink in the path is treated as a missing name.
export function real(p) {
  const abs = isAbsolute(p) ? p : process.cwd() + sep + p;
  try { return realpathSync.native(abs); } catch { /* climb to the nearest existing prefix */ }
  const parts = abs.split(sep);
  for (let i = parts.length - 1; i >= 1; i--) {
    try { return resolve(realpathSync.native(parts.slice(0, i).join(sep) || sep), ...parts.slice(i)); } catch { /* keep climbing */ }
  }
  return resolve(p);
}
const git = (cwd, args) => spawnSync("git", ["-C", cwd, ...args], { encoding: "utf8" });

export function listTrees(main) {
  const r = git(main, ["worktree", "list", "--porcelain"]);
  if (r.status !== 0) throw new Error(`git worktree list failed in ${main}: ${r.stderr.trim()}`);
  const trees = [];
  for (const block of r.stdout.split("\n\n")) {
    const t = { path: null, branch: null, locked: null, main: false };
    for (const line of block.split("\n")) {
      if (line.startsWith("worktree ")) t.path = real(line.slice(9));
      else if (line.startsWith("branch ")) t.branch = line.slice(7).replace(/^refs\/heads\//, "");
      else if (line === "locked") t.locked = "";
      else if (line.startsWith("locked ")) t.locked = line.slice(7);
    }
    if (t.path) trees.push(t);
  }
  if (trees.length) trees[0].main = true;
  return trees;
}

export function treeAt(trees, path) {
  const p = real(path);
  let best = null;
  for (const t of trees) {
    if ((p === t.path || p.startsWith(t.path + sep)) && (!best || t.path.length > best.path.length)) best = t;
  }
  return best;
}

// The Claude process a hook runs under: the hook's parent, or that parent's parent when Claude started the hook
// through a shell that did not exec it (a pid that dies with the hook would make every lock look ended).
export function claudePid(ppid = process.ppid) {
  // In C, macOS escapes Unicode line separators in process names that would otherwise break the row parser.
  const r = spawnSync("ps", ["-o", "ppid=,comm=", "-p", String(ppid)], { encoding: "utf8", env: { ...process.env, LC_ALL: "C" } });
  const m = /^\s*(\d+)\s+(.+?)\s*$/.exec(r.stdout ?? "");   // safety-allow: regular-expression match
  return m && /^-?(sh|bash|zsh|dash|ksh)$/.test(basename(m[2])) ? Number(m[1]) : ppid;
}

/** The process is running (EPERM: it is, only not ours to signal). */
export function alive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; }
}

const pidOf = (pid) => (typeof pid === "function" ? pid() : pid) ?? null;

export function owner(tree, now = Date.now()) {
  if (!tree) return { kind: "outside" };
  if (tree.main) return { kind: "main" };
  if (tree.locked === null) return { kind: "unlocked" };
  if (tree.locked.startsWith(SESSION_PREFIX)) {
    const body = tree.locked.slice(SESSION_PREFIX.length), at = body.lastIndexOf("@");
    const pid = at > 0 && /^[1-9]\d*$/.test(body.slice(at + 1)) ? Number(body.slice(at + 1)) : null;
    return { kind: "session", id: pid ? body.slice(0, at) : body, pid };
  }
  if (tree.locked.startsWith(LAUNCH_PREFIX)) {
    const at = Number(tree.locked.slice(LAUNCH_PREFIX.length));
    return Number.isFinite(at) && now - at < LAUNCH_WINDOW_MS ? { kind: "launch", at } : { kind: "unlocked", stale: true };
  }
  return { kind: "foreign", reason: tree.locked };
}

// pid: the caller's Claude process (a number, or a function that finds it, called only when needed). A session
// lock is own when it names this session, or when it is claimable: its pid is this Claude process, or has ended
// (ended: the kernel says no such process; a pid it cannot probe or that is not ours to signal is not proof).
export function standing(tree, session, now = Date.now(), pid = null) {
  const o = owner(tree, now);
  if (o.kind === "session") return o.id === session || (o.pid !== null && (o.pid === pidOf(pid) || ended(o.pid))) ? "own" : "other";
  if (o.kind === "launch") return "other";
  return o.kind;   // main | unlocked | foreign | outside
}

// Kept in git's per-worktree admin directory: removal/recreation cannot inherit this evidence.
const LAST_OWNER = "orbit-last-owner.json";
function lastOwnerPath(path) {
  return worktreeRecordPath(path, LAST_OWNER);
}

function worktreeRecordPath(path, name) {
  const r = git(path, ["rev-parse", "--absolute-git-dir"]);
  if (r.status !== 0) throw new Error(`could not find worktree admin directory: ${path}`);
  return join(r.stdout.trim(), name);
}

/** Resume evidence only, never ownership authority. A current lock always takes precedence. */
export function lastSessionReason(path) {
  try {
    const reason = readFileSync(worktreeRecordPath(path, "orbit-last-session"), "utf8").trim();
    return /^orbit:session=[A-Za-z0-9_-]+@[1-9]\d*$/.test(reason) ? reason : null;
  } catch { return null; }
}

export function wasLastOwner(path, session) {
  if (typeof session !== "string" || !session) return false;
  try {
    const v = JSON.parse(readFileSync(lastOwnerPath(path), "utf8"));
    return v !== null && !Array.isArray(v) && typeof v === "object" && Object.keys(v).length === 2
      && v.session === session && v.path === path;
  } catch { return false; }
}

export function forgetLastOwner(path) {
  try { unlinkSync(lastOwnerPath(path)); } catch (e) { if (e.code !== "ENOENT") throw e; }
}

// The hook calls this only after the whole call passes. Recheck under the same transition lock as claims,
// so a concurrent new owner cannot invalidate the record and then have this hook put it back.
export function rememberLastOwner(path, session) {
  return withTransition(path, () => {
    const main = mainCheckout(path);
    const tree = main && treeAt(listTrees(main), path);
    const o = owner(tree);
    if (!tree || tree.path !== path || o.kind !== "session" || o.id !== session) return;
    forgetLastOwner(path);
    writeFileSync(lastOwnerPath(path), JSON.stringify({ session, path }), { flag: "wx" });
  });
}

export function lockTo(tree, reason) {
  forgetLastOwner(tree.path);   // a failed invalidation must leave the existing lock intact
  if (tree.locked !== null) git(tree.path, ["worktree", "unlock", tree.path]);
  const r = git(tree.path, ["worktree", "lock", "--reason", reason, tree.path]);
  if (r.status !== 0) throw new Error(`could not lock ${tree.path}: ${r.stderr.trim()}`);
  tree.locked = reason;
}

// The per-repository transition lock (T-MWER8SVF7PY4): every change of a worktree's lock that reads it first, then
// unlocks and locks again, runs inside it, so two of them cannot both read the same lock and both win. A folder in the
// repository's git common folder (plugin/lib/state.mjs acquireHeldLock): a holder that has died, or held it past a
// minute, is taken over; a live holder is waited on for a bounded time (ORBIT_OWNER_WAIT seconds, default 5), then
// refused by name. Clean-up in ops/agents.zsh takes the same folder (_wt_transition, through `transition-take`).
export const TRANSITION_LOCK = "orbit-owner.lock";
const transitionWaitMs = (env = process.env) => {
  const s = Number(env.ORBIT_OWNER_WAIT);
  return env.ORBIT_OWNER_WAIT && Number.isFinite(s) && s >= 0 ? s * 1000 : 5000;
};

export function transitionLockPath(path) {
  const r = git(path, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  if (r.status !== 0) throw new Error(`not a git repository: ${path}`);
  return join(real(r.stdout.trim()), TRANSITION_LOCK);
}

export function withTransition(path, fn, { waitMs = transitionWaitMs() } = {}) {
  return withHeldLock(transitionLockPath(path), fn, { waitMs });
}

/** The worktree's current lock, read afresh (inside a transition), or undefined when it is not a linked worktree. */
function current(tree) {
  const main = mainCheckout(tree.path);
  const fresh = main && treeAt(listTrees(main), tree.path);
  return fresh && fresh.path === tree.path ? fresh.locked : undefined;
}

/**
 * Compare and unlock: drop tree's lock only if it is still `expected`, inside the transition. True when it went; false,
 * with tree.locked updated, when it is another lock now (or the worktree is no longer registered: nothing to drop).
 */
export function compareAndUnlock(tree, expected, { rememberSession = false, waitMs } = {}) {
  return withTransition(tree.path, () => {
    const now = current(tree);
    tree.locked = now ?? null;
    if (now === undefined || now !== expected) return false;
    // Save before unlocking, under the same transition: a failed write keeps the lock and its resume id.
    if (rememberSession) writeFileSync(worktreeRecordPath(tree.path, "orbit-last-session"), `${now}\n`);
    const r = git(tree.path, ["worktree", "unlock", tree.path]);
    if (r.status !== 0) throw new Error(`could not unlock ${tree.path}: ${r.stderr.trim()}`);
    tree.locked = null;
    return true;
  }, waitMs === undefined ? {} : { waitMs });
}

/** The process has verifiably ended: the kernel says no such process. Any other answer (EPERM, a pid it cannot probe) is not proof. */
export function ended(pid) {
  try { process.kill(pid, 0); return false; } catch (e) { return e.code === "ESRCH"; }
}

// The worktree probe's sweep (ops/agents.zsh _wt_probe, BF-MWTFMEIHMRWH) waits on a busy transition this long, once.
export const SWEEP_WAIT_MS = 1000;

/**
 * Release each Claude session lock (orbit:session=<id>@<pid>, an id with no provider prefix) in main's repository whose
 * process has ended: a session that crashed or was killed before SessionEnd. The exact reason is saved as resume
 * evidence before the unlock (compareAndUnlock), and a lock that changed since `trees` was read stays. Live, pid-less,
 * launch, brainstorm, transfer, Codex, Mirror, Antigravity and foreign locks are never touched, nor is any worktree
 * removed. A busy transition, waited on for at most waitMs, ends the sweep with every remaining lock kept.
 * { released: [path], kept: [{ path, error }], busy }.
 */
export function releaseEnded(main, { trees = listTrees(main), waitMs = SWEEP_WAIT_MS } = {}) {
  const out = { released: [], kept: [], busy: false };
  for (const tree of trees) {
    const o = owner(tree);
    if (o.kind !== "session" || o.pid === null || !/^[A-Za-z0-9_-]+$/.test(o.id) || !ended(o.pid)) continue;
    try {
      if (compareAndUnlock(tree, tree.locked, { rememberSession: true, waitMs })) out.released.push(tree.path);
    } catch (e) {
      out.kept.push({ path: tree.path, error: e.message });
      if (e.message.startsWith("lock busy:")) { out.busy = true; break; }
    }
  }
  return out;
}

// A Codex launcher's reservation (reserveIn, --codex): the session lock orbit:session=codex:<launch ms>.
export const isCodexReserve = (o) => o?.kind === "session" && /^codex:\d+$/.test(o.id);
const isProviderReserve = (o, provider) => o?.kind === "session" && o.pid === null
  && (provider === "codex" || provider === "antigravity")
  && o.id.startsWith(`${provider}:`) && /^\d+$/.test(o.id.slice(provider.length + 1));

// Locks tree to session@pid: an unlocked or reserved worktree, or a session lock that is own (claimable, or this
// session's from another process). False when there is nothing to change or it is not this session's to take. The
// judgement is made again inside the transition, on the lock as it is then. acceptReserve opts a provider's
// SessionStart into taking only that provider's reservation; acceptCodexReserve retains the existing Codex API.
// Default callers cannot take provider reservations. Once claimed, normal session ownership applies.
export function claim(tree, session, now = Date.now(), pid = null, { acceptReserve = null, acceptCodexReserve = false } = {}) {
  if (!tree || !session) return false;
  const p = pidOf(pid), reason = `${SESSION_PREFIX}${session}${p ? `@${p}` : ""}`;
  if (tree.locked === reason) return false;
  const may = (t) => {
    const o = owner(t, now);
    return o.kind === "unlocked" || o.kind === "launch"
      || (o.kind === "session" && (standing(t, session, now, p) === "own"
        || isProviderReserve(o, acceptReserve ?? (acceptCodexReserve ? "codex" : null))));
  };
  if (!may(tree)) return false;
  return withTransition(tree.path, () => {
    const fresh = current(tree);
    if (fresh !== undefined) tree.locked = fresh;
    if (tree.locked === reason || !may(tree)) return false;
    lockTo(tree, reason);
    return true;
  });
}

// A Claude process by its name at the OS boundary: its executable (`claude`, `/…/claude`), or a process a background
// session retitled (`claude bg-spare`, `claude bg-pty-host`), whose first word is `claude`.
export const claudeComm = (comm) => basename(comm) === "claude" || /^claude\s/.test(comm);

// A Codex process by its name at the OS boundary: its executable (`codex`, `/…/codex`, or the npm package's native
// `codex-<target triple>`), or a retitled `codex <word>` process.
export const codexComm = (comm) => /^codex(-[A-Za-z0-9_.-]+)?$/.test(basename(comm)) || /^codex\s/.test(comm);
// Codex processes that serve many sessions at once: their pid identifies no one session, so it is never a lock's pid.
const CODEX_SHARED = new Set(["app-server", "mcp-server"]);

// The Codex process a Codex hook runs under: the nearest ancestor that is a Codex process (codexComm), found by
// walking `ps` up from the hook's parent, so a shell, or the npm launcher's node, between them does not matter.
// Null when there is none, ps fails, or the ancestor is a shared server (CODEX_SHARED): the claim is then pid-less,
// owned by its session id alone, with no successor.
export function codexPid(ppid = process.ppid) {
  const ps = (fields, pid) => spawnSync("ps", ["-o", fields, "-p", String(pid)], { encoding: "utf8", env: { ...process.env, LC_ALL: "C" } });
  let pid = ppid;
  for (let i = 0; i < 64 && pid > 1; i++) {
    const r = ps("ppid=,comm=", pid);
    const m = /^\s*(\d+)\s+(.+?)\s*$/.exec(r.stdout ?? "");   // safety-allow: regular-expression match
    if (r.status !== 0 || !m) return null;
    if (codexComm(m[2])) {
      const args = ps("args=", pid);
      if (args.status !== 0) return null;
      return CODEX_SHARED.has(String(args.stdout ?? "").trim().split(/\s+/)[1]) ? null : pid;
    }
    const parent = Number(m[1]);
    if (parent <= 0 || parent === pid) return null;
    pid = parent;
  }
  return null;
}

// The operator runs `! orbit wt claim <path>` inside Claude. Only a session record for an ancestor
// process identifies that session; never guess from the newest transcript or an unrelated live session.
// The first Claude ancestor decides: a background session's record is its `claude bg-spare` process's, and the
// `claude bg-pty-host` and daemon above it are never consulted.
export function operatorSession(env = process.env) {
  const sessions = env.OPS_CLAUDE_SESSIONS || join(claudeHome(env), "sessions");
  let pid = process.ppid;
  for (let i = 0; i < 64 && pid > 1; i++) {
    const r = spawnSync("ps", ["-o", "ppid=,comm=", "-p", String(pid)], { encoding: "utf8", env: { ...process.env, LC_ALL: "C" } });
    const m = /^\s*(\d+)\s+(.+?)\s*$/.exec(r.stdout ?? "");   // safety-allow: regular-expression match
    if (r.status !== 0 || !m) return null;
    if (claudeComm(m[2])) {
      try {
        const record = JSON.parse(readFileSync(join(sessions, `${pid}.json`), "utf8"));
        return typeof record.sessionId === "string" && /^[A-Za-z0-9_-]+$/.test(record.sessionId)
          ? { session: record.sessionId, pid } : null;
      } catch { return null; }   // never borrow an outer session's identity
    }
    const parent = Number(m[1]);
    if (parent <= 0 || parent === pid) return null;
    pid = parent;
  }
  return null;
}

// Explicit operator recovery also covers clean worktrees and pid-less locks. It never overrides a
// different live session/process, an active launch, or a foreign lock. Automatic claim/standing stay stricter.
function operatorClaim(dir) {
  const current = operatorSession();
  if (!current) return { ok: false, message: "cannot identify the current Claude session; run `! orbit wt claim <path>` inside that session" };
  const path = real(dir), main = mainCheckout(path);
  const first = main && treeAt(listTrees(main), path);
  if (!first || first.main || first.path !== path) return { ok: false, message: `${path} is not a linked worktree root` };
  return withTransition(path, () => {
    const tree = treeAt(listTrees(main), path);
    return tree ? operatorClaimIn(tree, path, current) : { ok: false, message: `${path} is not a linked worktree root` };
  });
}

// Exported for its tests; the command reaches it only through operatorClaim, inside the transition.
export function operatorClaimIn(tree, path, current) {
  const o = owner(tree);
  if (o.kind === "foreign" || o.kind === "launch") return { ok: false, message: `${path} is locked (${tree.locked}): not available to claim` };
  if (o.kind === "session" && o.id !== current.session && o.pid !== null && o.pid !== current.pid && !ended(o.pid)) {
    return { ok: false, message: `${path} has a live holder (locked: ${tree.locked}); use its existing session` };
  }
  const reason = `${SESSION_PREFIX}${current.session}@${current.pid}`;
  if (tree.locked !== reason) lockTo(tree, reason);
  return { ok: true, message: `${path} claimed by session ${current.session} (pid ${current.pid})` };
}

export function reserve(dir, { now = Date.now(), takeover = false, codex = false, mirror = false, antigravity = false } = {}) {
  const main = mainCheckout(dir);
  if (!main) return { ok: false, message: `${dir} is not inside a git repository` };
  const first = treeAt(listTrees(main), dir);
  if (!first || first.main) return { ok: false, message: `${dir} is not a linked worktree` };
  // Read and lock inside one transition: two reservations started together cannot both see it free (T-MWER8SVF7PY4).
  // A transition that cannot be taken is a refusal, and the launch can be retried.
  try {
    return reserveIn(first, main, dir, { now, takeover, codex, mirror, antigravity });
  } catch (e) { return { ok: false, message: `${first.path}: ${e.message}` }; }
}

function reserveIn(first, main, dir, { now, takeover, codex, mirror, antigravity }) {
  return withTransition(first.path, () => {
    const tree = treeAt(listTrees(main), dir);
    if (!tree || tree.main) return { ok: false, message: `${dir} is not a linked worktree` };
    const o = owner(tree, now);
    if (o.kind === "foreign") return { ok: false, message: `${tree.path} is locked (${o.reason}): not Orbit's to hand out` };
    if ((o.kind === "session" || o.kind === "launch") && !takeover) {
      const who = o.kind === "session" ? `session ${o.id}` : "another launch";
      return { ok: false, message: `${tree.path} is held by ${who}. If that session has finished, resume it from Ops (wt stranded), which takes it over.` };
    }
    // Provider reservations last until claimed or explicitly released; Mirror has no claim hook.
    const reason = codex ? `${SESSION_PREFIX}codex:${now}` : mirror ? `${SESSION_PREFIX}mirror:${now}` : antigravity ? `${SESSION_PREFIX}antigravity:${now}` : `${LAUNCH_PREFIX}${now}`;
    lockTo(tree, reason);
    return { ok: true, message: `${tree.path} reserved`, reason };
  });
}

// Drop the reservation a launcher made (the reason reserve wrote), when the launch it was for never started. Any other
// lock by then (the session claimed it, another launch took it over, a transfer) stays.
export function release(dir, reason) {
  const main = mainCheckout(dir);
  const tree = main && treeAt(listTrees(main), dir);
  if (!tree || tree.main || tree.path !== real(dir)) return { ok: true, message: `${dir}: not a linked worktree; nothing to release` };
  try {
    return compareAndUnlock(tree, reason)
      ? { ok: true, message: `${tree.path} released` }
      : { ok: true, message: `${tree.path} kept: its lock is ${tree.locked === null ? "gone" : tree.locked} now, not this launch's` };
  } catch (e) { return { ok: false, message: `${tree.path}: ${e.message}` }; }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, dir, ...flags] = process.argv.slice(2);
  if (cmd === "claim") {
    if (!dir || flags.length) { process.stderr.write("usage: orbit wt claim <path>\n"); process.exit(2); }
    try {
      const r = operatorClaim(dir);
      (r.ok ? process.stdout : process.stderr).write(`${r.message}\n`);
      process.exit(r.ok ? 0 : 1);
    } catch (e) { process.stderr.write(`could not claim ${dir}: ${e.message}\n`); process.exit(1); }
  }
  // transition-take <path> --holder <pid>: take the transition lock for another process (clean-up's shell, which
  // releases it itself: ops/agents.zsh _wt_transition). Prints the lock folder and the hold's token, one per line.
  if (cmd === "transition-take" && dir && flags[0] === "--holder" && /^[1-9]\d*$/.test(flags[1] ?? "") && flags.length === 2) {
    try {
      const lock = transitionLockPath(dir);
      const { token } = acquireHeldLock(lock, { waitMs: transitionWaitMs(), holderPid: Number(flags[1]) });
      process.stdout.write(`${lock}\n${token}\n`);
      process.exit(0);
    } catch (e) { process.stderr.write(`${e.message}\n`); process.exit(75); }
  }
  if (cmd === "release" && dir && flags.length === 1) {
    const r = release(dir, flags[0]);
    (r.ok ? process.stdout : process.stderr).write(`${r.message}\n`);
    process.exit(r.ok ? 0 : 1);
  }
  if (cmd === "owner" && dir) {   // the kind of hold on dir: session | launch (unexpired) | unlocked | foreign | main | outside
    const main = mainCheckout(dir);
    process.stdout.write(`${main ? owner(treeAt(listTrees(main), dir)).kind : "outside"}\n`);
    process.exit(0);
  }
  if (cmd !== "reserve" || !dir) { process.stderr.write("usage: worktree-owner.mjs reserve <dir> [--takeover] [--codex|--mirror|--antigravity] | release <dir> <reason> | owner <dir> | transition-take <path> --holder <pid>\n"); process.exit(2); }
  const r = reserve(dir, { takeover: flags.includes("--takeover"), codex: flags.includes("--codex"), mirror: flags.includes("--mirror"), antigravity: flags.includes("--antigravity") });
  // A reservation also prints the reason it wrote (reason=<lock reason>), so its launcher can release only that one.
  (r.ok ? process.stdout : process.stderr).write(`${r.message}\n${r.ok ? `reason=${r.reason}\n` : ""}`);
  process.exit(r.ok ? 0 : 1);
}
