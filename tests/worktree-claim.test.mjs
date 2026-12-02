import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lanes, yoloWorld } from "./helpers/yolo.mjs";
import { LAUNCH_PREFIX, listTrees, SESSION_PREFIX, standing, treeAt } from "../plugin/lib/worktree-owner.mjs";
import { context, judge } from "../plugin/lib/rule-guard.mjs";
import { hermeticGit } from "./helpers/hermetic-git.mjs";
import { hermeticEnv } from "./helpers/hermetic-env.mjs";
import { spawnExited } from './helpers/child-status.mjs';

const HOOK = join(import.meta.dirname, "..", "plugin", "hooks", "worktree-claim.mjs");
const git = (cwd, ...a) => spawnExited("git", ["-C", cwd, ...a], { encoding: "utf8" });

function hook(t, payload, env = {}) {
  const state = realpathSync(mkdtempSync(join(tmpdir(), "orbit-claim-")));
  t.after(() => rmSync(state, { recursive: true, force: true }));
  const run = (p) => spawnExited(process.execPath, [HOOK], { input: JSON.stringify({ ...payload, ...p }), encoding: "utf8", env: hermeticEnv({ XDG_CONFIG_HOME: state, ...env }) });
  run.snapDir = join(env.XDG_CONFIG_HOME ?? state, "orbit", "worktree-snap");
  return run;
}

test("SessionStart claims the launch reservation of the worktree the session starts in", (t) => {
  const l = lanes(t);
  const wt = l.add("launched", `${LAUNCH_PREFIX}${Date.now()}`);
  const r = hook(t, { session_id: "S7" })({ hook_event_name: "SessionStart", cwd: wt, source: "startup" });
  assert.equal(r.status, 0);
  assert.equal(treeAt(listTrees(l.main), wt).locked, `${SESSION_PREFIX}S7@${process.pid}`);
});

test("SessionStart: a successor takes the lock over (/clear, an ended process); a live session's and an older lock stay", (t) => {
  const l = lanes(t);
  const ended = spawnSync(process.execPath, ["-e", "0"]).pid;
  const cleared = l.add("cleared", `${SESSION_PREFIX}before-clear@${process.pid}`);   // the hook's parent is this runner
  const orphan = l.add("orphan", `${SESSION_PREFIX}gone@${ended}`);
  const busy = l.add("busy", `${SESSION_PREFIX}busy@1`);
  const start = (cwd) => hook(t, { session_id: "S-new" })({ hook_event_name: "SessionStart", cwd, source: "clear" });
  for (const wt of [cleared, orphan, busy, l.other]) assert.equal(start(wt).status, 0);
  const trees = listTrees(l.main);
  assert.equal(treeAt(trees, cleared).locked, `${SESSION_PREFIX}S-new@${process.pid}`, "/clear: same Claude process");
  assert.equal(treeAt(trees, orphan).locked, `${SESSION_PREFIX}S-new@${process.pid}`, "its process has ended");
  assert.equal(treeAt(trees, busy).locked, `${SESSION_PREFIX}busy@1`, "a live, different process keeps it");
  assert.equal(treeAt(trees, l.other).locked, `${SESSION_PREFIX}S2`, "an older lock without a pid keeps it");
  assert.equal(treeAt(trees, l.free).locked, null);
  start(l.free);
  assert.equal(treeAt(listTrees(l.main), l.free).locked, `${SESSION_PREFIX}S-new@${process.pid}`, "an unlocked start worktree is claimed");
});


test("SessionStart claims an unheld worktree the session starts in", { timeout: 15000 }, async (t) => {
  const l = lanes(t);
  const stale = l.add("stale", `${LAUNCH_PREFIX}${Date.now() - 11 * 60 * 1000}`);
  const busy = l.add("busy", `${SESSION_PREFIX}busy@1`);
  const transfer = l.add("transfer", "orbit:transfer=pending");
  const run = hook(t, { session_id: "S-start", hook_event_name: "SessionStart" });
  const sub = join(l.free, "sub");
  mkdirSync(sub);
  for (const cwd of [sub, stale]) {
    assert.equal(run({ cwd }).status, 0);
    assert.equal(treeAt(listTrees(l.main), cwd).locked, `${SESSION_PREFIX}S-start@${process.pid}`);
  }
  for (const cwd of [l.main, l.space, transfer, busy, l.other]) {
    const before = treeAt(listTrees(l.main), cwd).locked;
    assert.equal(run({ cwd }).status, 0);
    assert.equal(treeAt(listTrees(l.main), cwd).locked, before, cwd);
  }

  // Separate, live parent processes: sharing this runner's pid would model /clear instead of competitors.
  const race = l.add("race");
  const starters = ["first", "second"].map((session_id) => {
    const child = spawn(process.execPath, ["--input-type=module", "-e", `
      import { spawnSync } from 'node:child_process';
      const result = spawnSync(process.execPath, [${JSON.stringify(HOOK)}], {
        input: ${JSON.stringify(JSON.stringify({ session_id, cwd: race, hook_event_name: "SessionStart" }))},
        encoding: 'utf8'
      });
      process.stdout.write(String(result.status));
      setInterval(() => {}, 1000);
    `], { env: hermeticEnv(), stdio: ["ignore", "pipe", "pipe"] });
    t.after(() => child.kill());
    const ready = new Promise((resolve, reject) => {
      child.once("error", reject);
      child.stdout.once("data", (data) => { try { assert.equal(data.toString().trim(), "0"); resolve(); } catch (e) { reject(e); } });
      child.once("exit", (code) => reject(new Error(`starter exited early: ${code}`)));
    });
    return { child, session_id, ready };
  });
  await Promise.all(starters.map((s) => s.ready));
  const lock = treeAt(listTrees(l.main), race).locked;
  const winner = starters.find((s) => lock === `${SESSION_PREFIX}${s.session_id}@${s.child.pid}`);
  assert.ok(winner, `one starter owns the lock: ${lock}`);
  const loser = starters.find((s) => s !== winner);
  const ctx = context({ cwd: race, session: loser.session_id, pid: loser.child.pid, env: {} });
  assert.match(judge({ tool_name: "Edit", tool_input: { file_path: join(race, "a.txt") } }, ctx), /another session's worktree/);
});

test("SessionStart in an unheld worktree is told to work here, not to create another", (t) => {
  const l = lanes(t);
  const stale = l.add("stale", `${LAUNCH_PREFIX}${Date.now() - 11 * 60 * 1000}`);
  const busy = l.add("busy", `${SESSION_PREFIX}busy@1`);
  const isolation = (cwd) => {
    const r = spawnExited("bash", [join(import.meta.dirname, "..", "plugin", "hooks", "worktree-isolation-guard.sh")], {
      input: JSON.stringify({ session_id: "S-start", cwd }), encoding: "utf8",
      env: hermeticEnv({ CLAUDE_PROJECT_DIR: cwd }),
    });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
  };
  const run = hook(t, { session_id: "S-start", hook_event_name: "SessionStart" });
  for (const cwd of [l.free, stale]) {
    assert.match(isolation(cwd), /works in its own worktree.*Work here\./);
    assert.equal(run({ cwd }).status, 0);
    assert.match(isolation(cwd), /works in its own worktree.*Work here\./);
    assert.doesNotMatch(isolation(cwd), /EnterWorktree/);
  }
  for (const cwd of [busy, l.space]) {
    assert.match(isolation(cwd), /WORKTREE LAUNCH NOTICE/);
    assert.equal(run({ cwd }).status, 0);
    assert.match(isolation(cwd), /WORKTREE LAUNCH NOTICE/);
  }
});

test("a tool call that is not about worktrees runs no git and takes no snapshot", (t) => {
  const l = lanes(t);
  const bin = realpathSync(mkdtempSync(join(tmpdir(), "orbit-nogit-")));
  t.after(() => rmSync(bin, { recursive: true, force: true }));
  const log = join(bin, "calls");
  writeFileSync(join(bin, "git"), `#!/bin/sh\necho "$*" >> ${JSON.stringify(log)}\nexit 1\n`);
  chmodSync(join(bin, "git"), 0o755);
  const run = (p) => spawnExited(process.execPath, [HOOK], { input: JSON.stringify({ session_id: "S13", cwd: l.main, ...p }), encoding: "utf8", env: hermeticEnv({ PATH: bin }) });
  for (const hook_event_name of ["PreToolUse", "PostToolUse", "PostToolUseFailure"]) {
    assert.equal(run({ hook_event_name, tool_name: "Bash", tool_input: { command: "npm test && git status" } }).status, 0);
  }
  assert.equal(existsSync(log), false, "git never ran");
  run({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "git worktree add x" } });
  assert.equal(existsSync(log), true, "the probe works: a relevant call does run git");
});

test("a worktree the session creates in Bash is locked to it; one that existed before is not", (t) => {
  const l = lanes(t);
  const run = hook(t, { session_id: "S8", cwd: l.main });
  const made = join(l.main, ".claude", "worktrees", "made");
  const bash = { tool_name: "Bash", tool_input: { command: `git worktree add -b feat/made ${made}` } };
  assert.equal(run({ hook_event_name: "PreToolUse", ...bash }).status, 0);
  git(l.main, "worktree", "add", "-q", "-b", "feat/made", made);
  assert.equal(run({ hook_event_name: "PostToolUse", ...bash }).status, 0);
  const trees = listTrees(l.main);
  assert.equal(treeAt(trees, made).locked, `${SESSION_PREFIX}S8@${process.pid}`);
  assert.equal(treeAt(trees, l.free).locked, null, "the pre-existing unlocked worktree is untouched");
});

const ONE_SHELL = 'set -e\ngit worktree add "$WORKTREE" -b "$BRANCH"\nprintf \'orbit-worktree-created: %s\\n\' "$WORKTREE"\ncd "$WORKTREE"';

for (const mode of ["path", "branch", "receipt"]) {
  test(`PostToolUseFailure claims the worktree Bash created before failing, identified by ${mode}`, (t) => {
    const l = lanes(t);
    const session_id = `S-failed-${mode}`;
    const run = hook(t, { session_id, cwd: l.main });
    const made = join(l.main, ".claude", "worktrees", "failed creation");
    const command = (mode === "receipt" ? `${ONE_SHELL}\nfalse`
      : `git worktree add ${mode === "path" ? `'${made}'` : '"$WORKTREE"'} -b ${mode === "path" ? '"$BRANCH"' : "feat/failed"} && false`)
      + ` # pre-existing ${l.free}`;
    const bash = { tool_name: "Bash", tool_input: { command }, tool_use_id: "toolu-failed" };
    assert.equal(run({ hook_event_name: "PreToolUse", ...bash }).status, 0);
    const snapshot = join(run.snapDir, `${session_id}.json`);
    assert.equal(existsSync(snapshot), true);
    const created = spawnExited("bash", ["-c", command], {
      cwd: l.main, encoding: "utf8", env: hermeticEnv({ WORKTREE: made, BRANCH: "feat/failed" }),
    });
    assert.equal(created.status, 1, created.stderr);
    assert.equal(treeAt(listTrees(l.main), made).locked, null, "creation succeeded before the later failure");
    const theirs = l.add("failed-concurrent");
    const result = run({ hook_event_name: "PostToolUseFailure", ...bash,
      error: `Exit code 1\n${created.stdout}${created.stderr}`, is_interrupt: false });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "");
    const trees = listTrees(l.main);
    assert.equal(treeAt(trees, made).locked, `${SESSION_PREFIX}${session_id}@${process.pid}`);
    assert.equal(treeAt(trees, theirs).locked, null, "a concurrent creator keeps its worktree");
    assert.equal(treeAt(trees, l.free).locked, null, "a pre-existing worktree is not claimed");
    assert.equal(treeAt(trees, l.other).locked, `${SESSION_PREFIX}S2`);
    assert.equal(existsSync(snapshot), false, "the failed call consumes its snapshot");
  });
}

test("PostToolUseFailure without a creation receipt leaves concurrent worktrees unclaimed and removes the snapshot", (t) => {
  const l = lanes(t);
  const run = hook(t, { session_id: "S-failed-no-receipt", cwd: l.main });
  const bash = { tool_name: "Bash", tool_input: { command: ONE_SHELL } };
  assert.equal(run({ hook_event_name: "PreToolUse", ...bash }).status, 0);
  const theirs = l.add("failed-unnamed");
  for (const error of [`Exit code 1\ncould not create ${theirs}`, { stdout: `orbit-worktree-created: ${theirs}\n` }]) {
    const result = run({ hook_event_name: "PostToolUseFailure", ...bash, error, is_interrupt: false });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "");
    assert.equal(treeAt(listTrees(l.main), theirs).locked, null);
    assert.equal(existsSync(join(run.snapDir, "S-failed-no-receipt.json")), false);
  }
  const result = run({ hook_event_name: "PostToolUseFailure", ...bash,
    error: `Exit code 1\norbit-worktree-created: ${theirs}\n` });
  assert.equal(result.status, 0);
  assert.equal(treeAt(listTrees(l.main), theirs).locked, null, "a receipt without a snapshot cannot claim");
});

test("PostToolUseFailure of EnterWorktree claims neither the existing path nor a concurrent worktree", (t) => {
  const l = lanes(t);
  const run = hook(t, { session_id: "S-failed-entry", cwd: l.main });
  const enter = { tool_name: "EnterWorktree", tool_input: { path: l.free } };
  assert.equal(run({ hook_event_name: "PreToolUse", ...enter }).status, 0);
  const theirs = l.add("failed-entry-concurrent");
  const result = run({ hook_event_name: "PostToolUseFailure", ...enter, error: "entry failed" });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, "");
  assert.equal(treeAt(listTrees(l.main), l.free).locked, null);
  assert.equal(treeAt(listTrees(l.main), theirs).locked, null);
  assert.equal(existsSync(join(run.snapDir, "S-failed-entry.json")), false);
});


test("SessionStart claims an unheld worktree the session starts in: yolo admits the first Edit and commit", (t) => {
  const w = yoloWorld(t);
  w.on();
  for (const stale of [false, true]) {
    const name = stale ? "expired-launch" : "external-launch";
    const made = join(w.main, ".claude", "worktrees", name);
    assert.equal(git(w.main, "worktree", "add", "-q", "-b", `feat/${name}`, made).status, 0);
    if (stale) assert.equal(git(w.main, "worktree", "lock", "--reason", `${LAUNCH_PREFIX}${Date.now() - 11 * 60 * 1000}`, made).status, 0);
    const session_id = "S-external";
    const run = hook(t, { session_id, cwd: made }, w.env);
    assert.equal(run({ hook_event_name: "SessionStart" }).status, 0);
    assert.equal(treeAt(listTrees(w.main), made).locked, `${SESSION_PREFIX}${session_id}@${process.pid}`);
    for (const [tool_name, tool_input] of [["Edit", { file_path: join(made, "a.txt") }], ["Bash", { command: "git commit -m fix" }]]) {
      const r = spawnExited(process.execPath, [join(import.meta.dirname, "..", "plugin", "hooks", "rule-bypass-guard.mjs")], {
        input: JSON.stringify({ session_id, cwd: made, hook_event_name: "PreToolUse", tool_name, tool_input }),
        encoding: "utf8", env: hermeticEnv({ ...w.env, CLAUDE_PROJECT_DIR: made }),
      });
      assert.equal(r.status, 0, r.stderr);
    }
  }
});

test("AGENT.md one-shell start with environment-only path and branch claims its worktree and admits edits without EnterWorktree", (t) => {
  const w = yoloWorld(t);
  w.on();
  const session_id = "S-one-shell";
  const made = join(w.main, ".claude", "worktrees", "one shell");
  const bash = { tool_name: "Bash", tool_input: { command: 'orbit chain run unit-shell-start "$RUN" --unit "$n" T-FIXTURE00001' } };
  const run = hook(t, { session_id, cwd: w.main }, w.env);
  assert.equal(run({ hook_event_name: "PreToolUse", ...bash }).status, 0);
  const created = spawnExited("bash", ["-c", ONE_SHELL], { cwd: w.main, encoding: "utf8", env: hermeticEnv({ ...w.env, WORKTREE: made, BRANCH: "feat/one-shell" }) });
  assert.equal(created.status, 0, created.stderr);
  const edit = () => spawnExited(process.execPath, [join(import.meta.dirname, "..", "plugin", "hooks", "rule-bypass-guard.mjs")], {
    input: JSON.stringify({ session_id, cwd: made, hook_event_name: "PreToolUse", tool_name: "Edit", tool_input: { file_path: join(made, "a.txt") } }),
    encoding: "utf8", env: hermeticEnv({ ...w.env }),
  });
  const before = edit();
  assert.equal(before.status, 2);
  assert.match(before.stderr, /worktree no session owns/);
  const result = run({ hook_event_name: "PostToolUse", ...bash, tool_response: { stdout: created.stdout, stderr: created.stderr, interrupted: false } });
  assert.equal(result.status, 0);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, "");
  assert.equal(treeAt(listTrees(w.main), made).locked, `${SESSION_PREFIX}${session_id}@${process.pid}`);
  const after = edit();
  assert.equal(after.status, 0, after.stderr);
  assert.equal(after.stdout, "");
  assert.equal(after.stderr, "");
});

test("one-shell creation receipt leaves a concurrent worktree and pre-existing worktrees unclaimed", (t) => {
  const l = lanes(t);
  const run = hook(t, { session_id: "S-concurrent", cwd: l.main });
  const bash = { tool_name: "Bash", tool_input: { command: ONE_SHELL } };
  assert.equal(run({ hook_event_name: "PreToolUse", ...bash }).status, 0);
  const made = join(l.main, ".claude", "worktrees", "mine-receipt");
  const created = spawnExited("bash", ["-c", ONE_SHELL], { cwd: l.main, encoding: "utf8", env: hermeticEnv({ WORKTREE: made, BRANCH: "feat/mine-receipt" }) });
  assert.equal(created.status, 0, created.stderr);
  const theirs = l.add("concurrent");
  const result = run({ hook_event_name: "PostToolUse", ...bash, tool_response: { stdout: created.stdout, stderr: created.stderr, interrupted: false } });
  assert.equal(result.status, 0);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, "");
  const trees = listTrees(l.main);
  assert.equal(treeAt(trees, made).locked, `${SESSION_PREFIX}S-concurrent@${process.pid}`);
  assert.equal(treeAt(trees, theirs).locked, null, "a different command created this worktree during the snapshot window");
  assert.equal(treeAt(trees, l.free).locked, null);
  assert.equal(treeAt(trees, l.other).locked, `${SESSION_PREFIX}S2`);
});

test("one-shell receipts preserve symlink/.. semantics instead of claiming the concurrent lexical path", (t) => {
  for (const relative of [false, true]) {
    const l = lanes(t);
    const root = join(l.main, ".claude", "worktrees");
    mkdirSync(join(root, "elsewhere", "deep"), { recursive: true });
    symlinkSync(join(root, "elsewhere", "deep"), join(root, "alias"), "dir");
    const path = `${relative ? ".claude/worktrees" : root}/alias/../mine`;
    const run = hook(t, { session_id: "S-symlink", cwd: l.main });
    const bash = { tool_name: "Bash", tool_input: { command: ONE_SHELL } };
    assert.equal(run({ hook_event_name: "PreToolUse", ...bash }).status, 0);
    const created = spawnExited("bash", ["-c", ONE_SHELL], { cwd: l.main, encoding: "utf8", env: hermeticEnv({ WORKTREE: path, BRANCH: "feat/symlink" }) });
    assert.equal(created.status, 0, created.stderr);
    const theirs = l.add("mine");
    const result = run({ hook_event_name: "PostToolUse", ...bash, tool_response: { stdout: created.stdout, stderr: created.stderr } });
    assert.equal(result.status, 0);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "");
    const trees = listTrees(l.main);
    assert.equal(treeAt(trees, theirs).locked, null, "the lexical path belongs to the concurrent creator");
    assert.equal(treeAt(trees, join(root, "elsewhere", "mine")).locked, `${SESSION_PREFIX}S-symlink@${process.pid}`);
  }
});

test("a variable-only command without a creation receipt never claims a concurrent worktree", (t) => {
  const l = lanes(t);
  const run = hook(t, { session_id: "S-no-receipt", cwd: l.main });
  const bash = { tool_name: "Bash", tool_input: { command: ONE_SHELL } };
  assert.equal(run({ hook_event_name: "PreToolUse", ...bash }).status, 0);
  const theirs = l.add("only-concurrent");
  const result = run({ hook_event_name: "PostToolUse", ...bash, tool_response: { stdout: "", stderr: "creation failed", interrupted: false } });
  assert.equal(result.status, 0);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, "");
  assert.equal(treeAt(listTrees(l.main), theirs).locked, null);
});

test("creation receipts need an exact stdout path and a pre-tool snapshot", (t) => {
  const l = lanes(t);
  const bash = { tool_name: "Bash", tool_input: { command: ONE_SHELL } };
  for (const mode of ["stderr", "embedded", "longer-path", "malformed", "no-snapshot"]) {
    const run = hook(t, { session_id: `S-${mode}`, cwd: l.main });
    if (mode !== "no-snapshot") assert.equal(run({ hook_event_name: "PreToolUse", ...bash }).status, 0);
    const made = l.add(`receipt-${mode}`);
    const receipt = `orbit-worktree-created: ${made}\n`;
    const tool_response = {
      stderr: mode === "stderr" ? receipt : "",
      stdout: mode === "stderr" ? "" : mode === "embedded" ? `echo ${receipt}` : mode === "longer-path" ? `orbit-worktree-created: ${made}-other\n` : mode === "malformed" ? { receipt } : receipt,
    };
    const result = run({ hook_event_name: "PostToolUse", ...bash, tool_response });
    assert.equal(result.status, 0, mode);
    assert.equal(result.stdout, "", mode);
    assert.equal(result.stderr, "", mode);
    assert.equal(treeAt(listTrees(l.main), made).locked, null, mode);
  }
});

test("creation receipts do not take existing session locks or launch reservations", (t) => {
  const l = lanes(t);
  const run = hook(t, { session_id: "S-receipt-locks", cwd: l.main });
  const bash = { tool_name: "Bash", tool_input: { command: ONE_SHELL } };
  assert.equal(run({ hook_event_name: "PreToolUse", ...bash }).status, 0);
  const reason = `${LAUNCH_PREFIX}${Date.now()}`;
  const reserved = l.add("receipt-reserved", reason);
  const result = run({ hook_event_name: "PostToolUse", ...bash, tool_response: {
    stdout: [reserved, l.free, l.other, l.space].map((path) => `orbit-worktree-created: ${path}\n`).join(""),
  } });
  assert.equal(result.status, 0);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, "");
  const trees = listTrees(l.main);
  assert.equal(treeAt(trees, reserved).locked, reason);
  assert.equal(treeAt(trees, l.free).locked, null);
  assert.equal(treeAt(trees, l.other).locked, `${SESSION_PREFIX}S2`);
  assert.equal(treeAt(trees, l.space).locked, "ops brainstorm space");
});

test("EnterWorktree: a created one and an entered reserved one are claimed; another session's is not", (t) => {
  const l = lanes(t);
  const run = hook(t, { session_id: "S9", cwd: l.main });
  const named = join(l.main, ".claude", "worktrees", "named");
  run({ hook_event_name: "PreToolUse", tool_name: "EnterWorktree", tool_input: { name: "named" } });
  git(l.main, "worktree", "add", "-q", "-b", "worktree-named", named);
  run({ hook_event_name: "PostToolUse", tool_name: "EnterWorktree", tool_input: { name: "named" } });
  assert.equal(treeAt(listTrees(l.main), named).locked, `${SESSION_PREFIX}S9@${process.pid}`);
  const reserved = l.add("reserved", `${LAUNCH_PREFIX}${Date.now()}`);
  run({ hook_event_name: "PreToolUse", tool_name: "EnterWorktree", tool_input: { path: reserved } });
  run({ hook_event_name: "PostToolUse", tool_name: "EnterWorktree", tool_input: { path: reserved } });
  assert.equal(treeAt(listTrees(l.main), reserved).locked, `${SESSION_PREFIX}S9@${process.pid}`);
  run({ hook_event_name: "PostToolUse", tool_name: "EnterWorktree", tool_input: { path: l.other } });
  assert.equal(treeAt(listTrees(l.main), l.other).locked, `${SESSION_PREFIX}S2`, "an older lock without a pid is never taken");
});

test("never blocks: bad input, no session, outside an adopted repository", (t) => {
  const run = hook(t, {});
  for (const input of ["not json", "null", JSON.stringify({ hook_event_name: "PostToolUseFailure", tool_name: "Bash",
    tool_input: { command: "git worktree add absent" }, error: "Exit code 1" })]) {
    const result = spawnExited(process.execPath, [HOOK], { input, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "");
  }
  assert.equal(run({ hook_event_name: "SessionStart", cwd: tmpdir() }).status, 0);
});

test("only a new unlocked worktree the command names is claimed", (t) => {
  const l = lanes(t);
  const run = hook(t, { session_id: "S10", cwd: l.main });
  const made = join(l.main, ".claude", "worktrees", "mine");
  const bash = { tool_name: "Bash", tool_input: { command: `git worktree add -b feat/mine ${made}` } };
  run({ hook_event_name: "PreToolUse", ...bash });
  git(l.main, "worktree", "add", "-q", "-b", "feat/mine", made);
  const theirs = join(l.main, ".claude", "worktrees", "theirs");
  git(l.main, "worktree", "add", "-q", "-b", "feat/theirs", theirs);
  const reserved = join(l.main, ".claude", "worktrees", "resv");
  const reason = `${LAUNCH_PREFIX}${Date.now()}`;
  git(l.main, "worktree", "add", "-q", "-b", "feat/resv", reserved);
  git(l.main, "worktree", "lock", "--reason", reason, reserved);
  run({ hook_event_name: "PostToolUse", ...bash });
  const trees = listTrees(l.main);
  assert.equal(treeAt(trees, made).locked, `${SESSION_PREFIX}S10@${process.pid}`);
  assert.equal(treeAt(trees, theirs).locked, null, "another session's worktree, not named in the command, stays unlocked");
  assert.equal(treeAt(trees, reserved).locked, reason, "a launch reservation is not claimed through Bash");
});

test("a command that does not create a worktree takes no snapshot", (t) => {
  const l = lanes(t);
  const run = hook(t, { session_id: "S11", cwd: l.main });
  for (const command of ["git worktree list", `git worktree remove ${l.free}`]) {
    run({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command } });
  }
  assert.equal(existsSync(run.snapDir), false);
});

test("a repository without an Orbit config is left alone, even for a session with a launch lock", (t) => {
  const plain = realpathSync(mkdtempSync(join(tmpdir(), "orbit-plain-")));
  t.after(() => rmSync(plain, { recursive: true, force: true }));
  git(plain, "init", "-q", "-b", "main"); hermeticGit(plain);
  git(plain, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "init");
  const wt = join(plain, "wt");
  git(plain, "worktree", "add", "-q", "-b", "feat/wt", wt);
  const reason = `${LAUNCH_PREFIX}${Date.now()}`;
  git(plain, "worktree", "lock", "--reason", reason, wt);
  const r = hook(t, { session_id: "S12" })({ hook_event_name: "SessionStart", cwd: wt });
  assert.equal(r.status, 0);
  assert.equal(treeAt(listTrees(plain), wt).locked, reason);
});


test("SessionStart resume in a new process re-locks the same id while refusing a changed id with a live old pid", (t) => {
  const l = lanes(t);
  const wt = l.add("resume-new-process", `${SESSION_PREFIX}original@1`);
  const tree = () => treeAt(listTrees(l.main), wt);
  const start = (session_id) => hook(t, { session_id })({ hook_event_name: "SessionStart", cwd: wt, source: "resume" });
  assert.notEqual(process.pid, 1, "the resumed hook's process differs from the live old pid");
  assert.equal(start("changed").status, 0);
  assert.equal(tree().locked, `${SESSION_PREFIX}original@1`, "changed id does not take a live process's lock");
  assert.equal(start("original").status, 0);
  assert.equal(tree().locked, `${SESSION_PREFIX}original@${process.pid}`, "same id re-locks even while old pid 1 lives");

});

function operatorClaim(t, l, { claude = true } = {}) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "orbit-operator-claim-")));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const sessions = join(home, ".claude", "sessions");
  mkdirSync(sessions, { recursive: true });
  const record = join(sessions, `${process.pid}.json`);
  writeFileSync(record, JSON.stringify({ sessionId: "current", cwd: l.main }));
  const env = hermeticEnv({ HOME: home, CLAUDE_CONFIG_DIR: join(home, ".claude") });
  delete env.OPS_CLAUDE_SESSIONS;
  if (claude) {
    const bin = join(home, "bin");
    mkdirSync(bin);
    // The real live runner stands in for the operator's Claude process. Only its executable name
    // at the OS boundary changes; ancestor pids, registry reads, git and the public CLI stay real.
    writeFileSync(join(bin, "ps"), `#!/bin/sh
if [ "$1" = -o ] && [ "$2" = ppid=,comm= ] && [ "$3" = -p ] && [ "$4" = ${process.pid} ]; then
  printf '%s\\n' '${process.ppid} /fixture/claude'
else exec /bin/ps "$@"; fi
`, { mode: 0o755 });
    env.PATH = `${bin}:${process.env.PATH}`; // path-allow: bash, git and node run the scratch claim hook with a controlled command failure
  }
  const run = (...args) => spawnExited(join(import.meta.dirname, "..", "bin", "orbit"), ["wt", "claim", ...args], {
    cwd: l.main, encoding: "utf8", env,
  });
  return { run, record };
}

test("operator wt claim recovers a refused clean worktree locked to another id in the operator's live process", (t) => {
  const l = lanes(t);
  const initial = l.add("clean-recovery");
  const wt = `${initial} with 'spaces'`;
  assert.equal(git(l.main, "worktree", "move", initial, wt).status, 0);
  assert.equal(git(l.main, "worktree", "lock", "--reason", `${SESSION_PREFIX}previous@${process.pid}`, wt).status, 0);
  const tree = () => treeAt(listTrees(l.main), wt);
  assert.equal(git(wt, "status", "--porcelain").stdout, "", "no dirty or stranded work is needed");
  const edit = () => judge({ tool_name: "Edit", tool_input: { file_path: join(wt, "a.txt") } },
    context({ cwd: l.main, session: "current", pid: 1 }));
  const refusal = edit();
  assert.match(refusal, /another session's worktree/);
  assert.ok(refusal.includes(`! orbit wt claim '${wt.replace(/'/g, "'\\''")}'`), refusal);
  const { run } = operatorClaim(t, l);
  const r = run(wt);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(tree().locked, `${SESSION_PREFIX}current@${process.pid}`);
  assert.equal(standing(tree(), "current"), "own");
  assert.equal(edit(), null, "the claiming session can edit even from a different process");
  assert.equal(git(wt, "status", "--porcelain").stdout, "");
  assert.match(r.stdout, /claimed/);
});

test("operator wt claim refuses a different live holder and prints it without changing the lock", (t) => {
  const l = lanes(t);
  const reason = `${SESSION_PREFIX}busy@1`;
  const wt = l.add("busy-recovery", reason);
  const { run } = operatorClaim(t, l);
  const r = run(wt);
  assert.equal(r.status, 1, r.stderr);
  assert.ok(r.stderr.includes(reason), r.stderr);
  assert.match(r.stderr, /live/);
  assert.equal(treeAt(listTrees(l.main), wt).locked, reason);
});

test("operator wt claim handles ended and pid-less session locks, unlocked trees and its own same-id live lock", (t) => {
  const l = lanes(t);
  const { run } = operatorClaim(t, l);
  const ended = spawnSync(process.execPath, ["-e", "0"]).pid;
  for (const [name, reason] of [["ended", `${SESSION_PREFIX}old@${ended}`], ["legacy", `${SESSION_PREFIX}old`],
    ["codex", `${SESSION_PREFIX}codex:42`], ["unlocked", null], ["same-id", `${SESSION_PREFIX}current@1`]]) {
    const wt = l.add(`claim-${name}`, reason);
    const r = run(wt);
    assert.equal(r.status, 0, `${name}: ${r.stderr}`);
    assert.equal(treeAt(listTrees(l.main), wt).locked, `${SESSION_PREFIX}current@${process.pid}`);
    assert.equal(run(wt).status, 0, "repeating a claim is harmless");
  }
});

test("operator wt claim refuses foreign locks, active launches, main and non-root paths", (t) => {
  const l = lanes(t);
  const reserved = l.add("claim-launch", `${LAUNCH_PREFIX}${Date.now()}`);
  const { run } = operatorClaim(t, l);
  for (const wt of [l.space, reserved, l.main, join(l.free, "chain"), join(l.main, "absent")]) {
    const before = listTrees(l.main);
    const r = run(wt);
    assert.equal(r.status, 1, `${wt}: ${r.stderr}`);
    assert.deepEqual(listTrees(l.main), before, "refusal changes no lock");
  }
  assert.equal(run().status, 2);
  assert.equal(run(l.free, "--force").status, 2, "no live-holder bypass");
});

test("operator wt claim needs a readable current session record and never guesses a session", (t) => {
  const l = lanes(t);
  const { run, record } = operatorClaim(t, l);
  for (const contents of ["not json", "{}", '{"sessionId":""}']) {
    writeFileSync(record, contents);
    const r = run(l.other);
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /current Claude session/);
    assert.equal(treeAt(listTrees(l.main), l.other).locked, `${SESSION_PREFIX}S2`);
  }
  rmSync(record);
  assert.equal(run(l.other).status, 1);
  assert.equal(treeAt(listTrees(l.main), l.other).locked, `${SESSION_PREFIX}S2`);
});

test("operator wt claim ignores a stale session record for a pid reused by a non-Claude ancestor", (t) => {
  const l = lanes(t);
  const { run } = operatorClaim(t, l, { claude: false });
  const r = run(l.other);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /current Claude session/);
  assert.equal(treeAt(listTrees(l.main), l.other).locked, `${SESSION_PREFIX}S2`);
});
