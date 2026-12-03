#!/usr/bin/env node
// worktree-claim.mjs: Claude Code SessionStart / PreToolUse / PostToolUse / PostToolUseFailure hook. Never blocks.
// Locks to this session (orbit:session=<id>@<pid>, pid the Claude process) the worktree it creates, and at
// SessionStart the worktree it starts in when unheld (unlocked or a stale launch reservation), reserved by a
// launcher (orbit:launch=<ms>), or its session lock is claimable
// (left by this Claude process before /clear, or by one that has ended). Created: EnterWorktree by name, or a Bash
// command that creates one (git worktree add, wt, the project's newWorktree command); only a new, unlocked worktree
// is claimed, and for Bash only when the command text names its path or branch, or its output has a creation
// receipt naming the path. An entered path (EnterWorktree path) is claimed while unlocked, reserved or claimable.
// Any other tool call exits before git runs. A repository without an Orbit config is left alone.
// Spec: tests/worktree-claim.test.mjs; docs/superpowers/specs/2026-10-06-yolo-mode-design.md §2.
import { readFileSync } from "node:fs";

const CREATES = /\borbit\s+chain\s+run\s+unit-shell-start\b|\bgit\b[^;&|\n]*\bworktree\s+add\b|\bwt\s+\S|newWorktree|new_worktree/;
const CREATED = "orbit-worktree-created: ";
let input;
try { input = JSON.parse(readFileSync(0, "utf8") || "{}"); } catch { process.exit(0); }
const session = input?.session_id;
if (!session) process.exit(0);
const event = input.hook_event_name, tool = input.tool_name;
const relevant = tool === "EnterWorktree" || (tool === "Bash" && CREATES.test(input.tool_input?.command ?? ""));
if (event !== "SessionStart" && !relevant) process.exit(0);   // most Bash calls: no git, no further imports

const { existsSync, mkdirSync, rmSync, writeFileSync } = await import("node:fs");
const { dirname, isAbsolute, join, resolve } = await import("node:path");
const { autonomy, orbitStateDir } = await import("../lib/autonomy.mjs");
const { CONFIG_FILE, mainCheckout } = await import("../lib/config.mjs");
const { claim, claudePid, listTrees, owner, real, standing, treeAt } = await import("../lib/worktree-owner.mjs");
const { logEvent } = await import("../lib/yolo-log.mjs");

const cwd = input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
const main = mainCheckout(cwd);
if (!main || !existsSync(join(main, CONFIG_FILE))) process.exit(0);

const snap = join(orbitStateDir(), "worktree-snap", `${String(session).replace(/[^A-Za-z0-9_-]/g, "_")}.json`);
const noted = (t) => { const a = autonomy(cwd); if (a.yolo) logEvent(a.name, "worktree-claimed", { session, path: t.path }); };
let pid = null;
const me = () => (pid ??= claudePid());

try {
  const trees = listTrees(main);
  if (event === "SessionStart") {
    const t = treeAt(trees, cwd), kind = owner(t).kind;
    const mine = kind === "unlocked" || kind === "launch" || (kind === "session" && standing(t, session, Date.now(), me) === "own");
    if (mine && claim(t, session, Date.now(), me())) noted(t);
  } else if (event === "PreToolUse") {
    mkdirSync(dirname(snap), { recursive: true });
    writeFileSync(snap, JSON.stringify(trees.map((t) => t.path)));
  } else if (event === "PostToolUse" || event === "PostToolUseFailure") {
    const before = existsSync(snap) ? new Set(JSON.parse(readFileSync(snap, "utf8"))) : null;
    rmSync(snap, { force: true });
    const fresh = before ? trees.filter((t) => !before.has(t.path) && owner(t).kind === "unlocked") : [];
    const cmd = input.tool_input?.command ?? "";
    const name = input.tool_input?.name;
    // The one-shell start emits this only after git worktree add succeeds; shell variables need no evaluation.
    // Failed Bash calls carry their output in error, not tool_response.stdout (Claude Code hooks reference).
    const output = event === "PostToolUseFailure" ? input.error : input.tool_response?.stdout;
    const created = new Set((typeof output === "string" ? output : "").split("\n").filter((line) => line.startsWith(CREATED) && line.length > CREATED.length)
      .map((line) => line.slice(CREATED.length))
      .map((path) => real(isAbsolute(path) ? path : `${cwd}/${path}`)));
    const pick = fresh.filter((t) => tool === "Bash"
      ? cmd.includes(t.path) || (t.branch && cmd.includes(t.branch)) || created.has(t.path)
      : name ? t.path.endsWith(`/${name}`) : event === "PostToolUse");
    const entered = event === "PostToolUse" && tool === "EnterWorktree" && input.tool_input?.path ? treeAt(trees, resolve(cwd, input.tool_input.path)) : null;
    if (entered && !entered.main && !pick.includes(entered)) pick.push(entered);
    for (const t of pick) if (claim(t, session, Date.now(), me())) noted(t);
  }
} catch { /* never blocks */ }
process.exit(0);
