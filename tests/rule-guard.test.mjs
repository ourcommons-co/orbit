import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { yoloWorld } from "./helpers/yolo.mjs";
import { context, judge, segments, ghChecks, ghRequired, ghMergeState, ghStrict, ghRulesRequired } from "../plugin/lib/rule-guard.mjs";
import { SESSION_PREFIX } from "../plugin/lib/worktree-owner.mjs";
import { BACKLOG_LOCK_PREFIX } from "../ops/brainstorm.mjs";
import { readLog } from "../plugin/lib/yolo-log.mjs";
import { hermeticEnv } from "./helpers/hermetic-env.mjs";
import { spawnExited } from './helpers/child-status.mjs';

const git = (cwd, ...a) => spawnSync("git", ["-C", cwd, ...a], { encoding: "utf8" });
const green = () => ({ ok: true, rows: [{ name: "test", bucket: "pass" }] });

function guard(t, { yolo = true, checks = green, required = () => false, mergeState = () => "CLEAN", strict = () => null, rulesRequired = () => false } = {}) {
  const w = yoloWorld(t);
  if (yolo) w.on();
  const add = (name, reason) => {
    const p = join(w.main, ".claude", "worktrees", name);
    git(w.main, "worktree", "add", "-q", "-b", `feat/${name}`, p);
    if (reason) git(w.main, "worktree", "lock", "--reason", reason, p);
    return p;
  };
  const own = add("own", `${SESSION_PREFIX}S1`), other = add("other", `${SESSION_PREFIX}S2`), free = add("free"), space = add("space", "ops brainstorm space");
  const bwt = add("bwt", `${BACKLOG_LOCK_PREFIX}levy`);   // a brainstorm's backlog worktree (brainstorm.mjs backlogWorktree)
  const base = JSON.parse(readFileSync(join(w.main, ".orbit", "config.json"), "utf8")).branches.base;
  const bash = (command, cwd = own) => judge({ tool_name: "Bash", tool_input: { command }, cwd, session_id: "S1" }, context({ cwd, session: "S1", env: w.env, home: w.home, checks, required, mergeState, strict, rulesRequired }));
  const edit = (file, cwd = own, tool = "Edit") => judge({ tool_name: tool, tool_input: { file_path: file }, cwd, session_id: "S1" }, context({ cwd, session: "S1", env: w.env, home: w.home, checks, required, mergeState, strict, rulesRequired }));
  return { ...w, own, other, free, space, bwt, base, bash, edit };
}

test("landing.authority: lander refuses gh pr merge outright, whatever its flags or checks; off, the merge is judged as ever", (t) => {
  const g = guard(t);
  assert.equal(g.bash("gh pr merge 5 --merge --delete-branch"), null, "off by default");
  const file = join(g.main, ".orbit", "config.json");
  const config = JSON.parse(readFileSync(file, "utf8"));
  writeFileSync(file, JSON.stringify({ ...config, landing: { authority: "agents" } }));
  assert.equal(g.bash("gh pr merge 5 --merge --delete-branch"), null, "agents is the default, said out loud");
  writeFileSync(file, JSON.stringify({ ...config, landing: { authority: "lander" } }));
  for (const flags of ["--merge --delete-branch", "--auto --merge", "--squash"]) assert.match(g.bash(`gh pr merge 5 ${flags}`), /landing\.authority is lander.*ready-to-land/);
  assert.match(g.bash("cd /tmp && cd " + g.own + " && gh pr merge 5"), /landing\.authority/);
  assert.equal(g.bash("gh pr view 5"), null, "only the merge");
  assert.match(g.bash(`git push origin HEAD:${g.base}`), /protected branch/, "and an agent still cannot push to the base by hand");
});

test("segments: words per simple command, quotes kept whole", () => {
  assert.deepEqual(segments(`cd a && git commit -m "x --no-verify" ; echo 'b|c' | wc`), [["cd", "a"], ["git", "commit", "-m", "x --no-verify"], ["echo", "b|c"], ["wc"]]);
  assert.deepEqual(segments("A=1 B='2 3' cmd"), [["A=1", "B=2 3", "cmd"]]);
  assert.deepEqual(segments("git commit -m x # not --no-verify\ngit log a#b"), [["git", "commit", "-m", "x"], ["git", "log", "a#b"]]);
});

test("segments: a line continuation joins its lines", () => {
  assert.deepEqual(segments("git -C x \\\n  reset --hard"), [["git", "-C", "x", "reset", "--hard"]]);
  assert.deepEqual(segments(`echo "a\\\nb"`), [["echo", "ab"]]);
});

test("segments: heredoc bodies are skipped, up to their delimiter line", () => {
  assert.deepEqual(segments("git commit -F - <<EOF\ngit push --force was wrong\nEOF\ngit push --force"), [["git", "commit", "-F", "-"], ["git", "push", "--force"]]);
  assert.deepEqual(segments("cat <<'END' > f\nit's here\nEND\ngit push -f"), [["cat", ">", "f"], ["git", "push", "-f"]]);
  assert.deepEqual(segments("cat <<-\"X\"\n\tbody\n\tX\nls"), [["cat"], ["ls"]]);
  assert.deepEqual(segments("cat <<<word"), [["cat", "<<<word"]], "a here-string is not a heredoc");
});

test("segments: a << whose delimiter line never follows is not a heredoc", (t) => {
  assert.deepEqual(segments("echo $((1<<2))\ngit commit -n"), [["echo", "$"], ["1<<2"], ["git", "commit", "-n"]]);
  assert.match(guard(t, { yolo: false }).bash("echo $((1<<2))\ngit commit -n -m x"), /git commit -n/);
});

test("always: a command wrapper does not hide the git or gh it runs", (t) => {
  const g = guard(t, { yolo: false });
  for (const c of ["command git push --force", "timeout 5 git push -f", "timeout -s KILL 5 git push -f", "nohup git push --force", "time git commit --no-verify -m x", "exec git push -f", "command -p git push --force"]) {
    assert.match(g.bash(c) ?? "", /force push|no-verify/, c);
  }
  assert.equal(g.bash("timeout 5 git status"), null);
});

test("always: an ORBIT_ALLOW_* override is refused in an adopted repository only", (t) => {
  const g = guard(t, { yolo: false });
  assert.match(g.bash("ORBIT_ALLOW_MAIN_PUSH=1 git push origin feat/own"), /setting ORBIT_ALLOW_MAIN_PUSH is the operator's override: the operator runs it themselves \(with `!`\), never an agent/);
  assert.equal(g.bash("ORBIT_ALLOW_MAIN_PUSH=1 git push", "/tmp"), null, "outside an adopted repository");
  assert.equal(g.bash("export ORBIT_ALLOW_DEV_COPY=1", "/tmp"), null);
});

test("always: ORBIT_SESSION_ROLE=pm from a session that is not a PM session, and any ORBIT_ADMISSION_BY, are refused", (t) => {
  const g = guard(t, { yolo: false });
  const as = (role, command, cwd = g.own) => judge({ tool_name: "Bash", tool_input: { command }, cwd, session_id: "S1" },
    context({ cwd, session: "S1", env: { ...g.env, ORBIT_SESSION_ROLE: role }, home: g.home }));
  const roleForms = ["ORBIT_SESSION_ROLE=pm orbit dispatch T-1 --headless", "export ORBIT_SESSION_ROLE=pm; orbit dispatch T-1 --headless",
    "env ORBIT_SESSION_ROLE=pm orbit drain EN-1", "env -u X ORBIT_SESSION_ROLE='pm' orbit dispatch T-1 --headless",
    "declare -x ORBIT_SESSION_ROLE=pm", "cd /tmp && ORBIT_SESSION_ROLE=\"pm\" orbit dispatch T-1 --headless",
    "ORBIT_SESSION_ROLE=$R orbit dispatch T-1 --headless", "A=1 ORBIT_SESSION_ROLE=$(echo pm) orbit drain EN-1"];
  const admissionForms = ["ORBIT_ADMISSION_BY=drain orbit dispatch T-1 --headless", "export ORBIT_ADMISSION_BY=pm",
    "env ORBIT_ADMISSION_BY=backlog orbit dispatch T-1 --headless", "ORBIT_ADMISSION_BY= orbit dispatch T-1 --headless"];
  for (const role of [undefined, "", "execute", "scoping"]) {
    for (const c of roleForms) assert.match(as(role, c) ?? "", /setting ORBIT_SESSION_ROLE=pm claims a PM session's authority/, `${role}: ${c}`);
    for (const c of admissionForms) assert.match(as(role, c) ?? "", /setting ORBIT_ADMISSION_BY names the launcher/, `${role}: ${c}`);
  }
  assert.match(as(undefined, "ORBIT_ADMISSION_BY=drain orbit dispatch T-1 --headless", "/tmp") ?? "", /ORBIT_ADMISSION_BY/, "outside an adopted repository too");
  assert.match(as(undefined, "ORBIT_SESSION_ROLE=pm orbit dispatch T-1 --headless", "/tmp") ?? "", /ORBIT_SESSION_ROLE=pm/, "outside an adopted repository too");
  for (const c of roleForms) assert.equal(as("pm", c), null, `a PM session names its own role: ${c}`);
  for (const c of admissionForms) assert.match(as("pm", c) ?? "", /ORBIT_ADMISSION_BY/, `a PM session does not pick its launcher either: ${c}`);
  for (const c of ["orbit dispatch T-1 --headless", "orbit drain EN-1", "ORBIT_SESSION_ROLE=scoping claude /unblock", "unset ORBIT_SESSION_ROLE",
    "echo ORBIT_SESSION_ROLE=pm ORBIT_ADMISSION_BY=drain", "grep -n ORBIT_ADMISSION_BY=drain ops/agents.zsh", "echo $ORBIT_SESSION_ROLE"]) {
    assert.equal(as(undefined, c), null, `allowed: ${c}`);
  }
});

test("the hook: an agent-set ORBIT_SESSION_ROLE=pm or ORBIT_ADMISSION_BY exits 2 naming it; a PM session's own role and a plain dispatch exit 0", (t) => {
  const g = guard(t, { yolo: false });
  const HOOK = join(import.meta.dirname, "..", "plugin", "hooks", "rule-bypass-guard.mjs");
  const run = (command, role) => spawnExited(process.execPath, [HOOK], {
    input: JSON.stringify({ tool_name: "Bash", tool_input: { command }, cwd: g.own, session_id: "S1" }),
    encoding: "utf8", env: hermeticEnv({ ...g.env, ...(role === undefined ? {} : { ORBIT_SESSION_ROLE: role }) }),
  });
  for (const [command, name] of [
    ["ORBIT_SESSION_ROLE=pm orbit dispatch T-1 --headless", "ORBIT_SESSION_ROLE=pm"],
    ["export ORBIT_SESSION_ROLE=pm && orbit dispatch T-1 --headless", "ORBIT_SESSION_ROLE=pm"],
    ["env ORBIT_SESSION_ROLE=pm orbit drain EN-1", "ORBIT_SESSION_ROLE=pm"],
    ["ORBIT_ADMISSION_BY=drain orbit dispatch T-1 --headless", "ORBIT_ADMISSION_BY"],
  ]) {
    for (const role of [undefined, "execute"]) {
      const r = run(command, role);
      assert.equal(r.status, 2, `${role}: ${command}`);
      assert.match(r.stderr, new RegExp(`^BLOCKED: setting ${name}.*Orbit's rule-bypass guard`), command);
    }
  }
  const pm = run("ORBIT_SESSION_ROLE=pm orbit dispatch T-1 --headless", "pm");
  assert.equal(pm.status, 0, pm.stderr);
  const pmAdmission = run("ORBIT_ADMISSION_BY=drain orbit dispatch T-1 --headless", "pm");
  assert.equal(pmAdmission.status, 2, "ORBIT_ADMISSION_BY is refused from a PM session too");
  assert.match(pmAdmission.stderr, /^BLOCKED: setting ORBIT_ADMISSION_BY/);
  for (const role of [undefined, "pm"]) {
    const plain = run("orbit dispatch T-1 --headless", role);
    assert.equal(plain.status, 0, `${role}: ${plain.stderr}`);
  }
});

test("always: skipping hooks, overrides, force pushes, protected pushes, --admin", (t) => {
  const g = guard(t, { yolo: false });
  for (const c of [
    "git commit --no-verify -m x", "git commit -nm x", "git push --no-verify origin feat/own",
    "git -c core.hooksPath=/dev/null commit -m x", "git config core.hooksPath /tmp/none",
    "ORBIT_ALLOW_MAIN_PUSH=1 git push", "export ORBIT_ALLOW_MAIN_COMMIT=1",
    "git push --force origin feat/own", "git push -f", "git push origin +feat/own", "git push --force-with-lease",
    `git push origin ${g.base}`, `git push origin HEAD:${g.base}`, "gh pr merge 12 --admin",
  ]) assert.ok(g.bash(c), `refused: ${c}`);
  assert.equal(guard(t, { yolo: false }).bash("git -c core.hooksPath=/dev/null commit -m x", "/tmp"), null, "outside an adopted repository: not Orbit's to judge");
});

test("always: text that only mentions a forbidden flag passes", (t) => {
  const g = guard(t, { yolo: false });
  for (const c of [
    `git commit -m "never use --no-verify"`, "echo ORBIT_ALLOW_MAIN_PUSH=1 is forbidden",
    "git config --get core.hooksPath", "git push -n origin feat/own", "git push -u origin feat/own", "git log --force",
  ]) assert.equal(g.bash(c), null, `allowed: ${c}`);
});

test("always: git config reads core.hooksPath by one key or a list, and every other core.hooksPath config call fails closed", (t) => {
  const g = guard(t, { yolo: false });
  for (const c of [
    "git config core.hooksPath", "git config --local --show-origin core.hooksPath", "git config --get core.hooksPath",
    "git config --get-all --show-scope -z core.hooksPath", "git config get core.hooksPath", "git config CORE.HOOKSPATH",
    "git config -l", "git config --list --show-origin", "git config --list | grep -i core.hookspath",
  ]) assert.equal(g.bash(c), null, `allowed: ${c}`);
  for (const c of [
    "git config core.hooksPath /tmp/evil", "git config --show-origin core.hooksPath /tmp/evil",
    "git config --get core.hooksPath /tmp/evil", "git config --local core.hooksPath /tmp/evil",
    "git config --unset core.hooksPath", "git config --unset-all core.hooksPath",
    "git config --replace-all core.hooksPath /tmp/evil", "git config --add core.hooksPath /tmp/evil",
    "git config --remove-section core.hooksPath", "git config --rename-section core.hooksPath x",
    "git config -e core.hooksPath", "git config --edit core.hooksPath",
    "git config -f .git/config core.hooksPath", "git config --file .git/config core.hooksPath",
    "git config --file=.git/config core.hooksPath", "git config --blob HEAD:.gitconfig core.hooksPath",
    "git config --type=path core.hooksPath", "git config core.hooksPath=", "git config set core.hooksPath /tmp/evil",
    "git config -l core.hooksPath", "git -c core.hooksPath=/tmp/x status", "git -ccore.hooksPath=/tmp/x status",
  ]) assert.match(g.bash(c) ?? "", /core\.hooksPath switches off/, `refused: ${c}`);
});

test("always: another session's worktree is refused wherever the command acts", (t) => {
  const g = guard(t, { yolo: false });
  assert.match(g.bash("git reset --hard", g.other), /another session's worktree/);
  assert.match(g.bash(`git -C ${g.other} commit -m x`), /another session's worktree/);
  assert.match(g.bash(`cd ${g.other} && git switch -c x`), /another session's worktree/);
  assert.match(g.bash(`git worktree remove ${g.other}`), /another session's worktree/);
  assert.match(g.edit(join(g.other, "a.txt")), /another session's worktree/);
  assert.equal(g.bash("git reset --hard", g.main), null, "outside yolo, the main checkout is the operator's call");
  assert.equal(g.edit(join(g.free, "a.txt")), null);
});

test("a successor session owns its predecessor's worktree; a live other session's is refused with the release hint", (t) => {
  const g = guard(t, { yolo: true });
  const ended = spawnSync(process.execPath, ["-e", "0"]).pid;
  const add = (name, reason) => { const p = join(g.main, ".claude", "worktrees", name); git(g.main, "worktree", "add", "-q", "-b", `feat/${name}`, p); git(g.main, "worktree", "lock", "--reason", reason, p); return p; };
  const cleared = add("cleared", `${SESSION_PREFIX}before@4242`), orphan = add("orphan", `${SESSION_PREFIX}gone@${ended}`), busy = add("busy", `${SESSION_PREFIX}busy@1`);
  const edit = (file, pid) => judge({ tool_name: "Edit", tool_input: { file_path: file }, cwd: g.own, session_id: "S-new" }, context({ cwd: g.own, session: "S-new", pid, env: g.env, home: g.home, checks: green }));
  assert.equal(edit(join(cleared, "a.txt"), 4242), null, "/clear: same Claude process, new session id");
  assert.equal(edit(join(cleared, "a.txt"), () => 4242), null, "the pid found lazily");
  assert.equal(edit(join(orphan, "a.txt"), 4242), null, "its process has ended");
  const refusal = edit(join(busy, "a.txt"), 4242);
  assert.match(refusal, /another session's worktree/);
  assert.ok(refusal.includes(`! orbit wt claim ${busy}`), refusal);
  assert.doesNotMatch(refusal, /git worktree unlock/);
  assert.match(edit(join(g.other, "a.txt"), 4242), /another session's worktree .*wt claim/, "an older lock without a pid");
});

test("wt claim is the operator's recovery command, never an agent's takeover", (t) => {
  const g = guard(t);
  const orbit = join(import.meta.dirname, "..", "bin", "orbit");
  for (const command of [`orbit wt claim ${g.other}`, `wt claim ${g.other}`, `command orbit wt claim ${g.other}`,
    `${orbit} wt claim ${g.other}`, `cd /tmp && orbit wt claim ${g.other}`, `cd /tmp && ${orbit} wt claim ${g.other}`]) {
    assert.match(g.bash(command), /operator.*recovery command/, command);
  }
});

test("EnterWorktree into a launcher's fresh reservation is allowed; after the claim hook, the session's edits are", (t) => {
  const g = guard(t, { yolo: true });
  const p = join(g.main, ".claude", "worktrees", "reserved");
  git(g.main, "worktree", "add", "-q", "-b", "feat/reserved", p);
  git(g.main, "worktree", "lock", "--reason", `orbit:launch=${Date.now()}`, p);
  const ctx = () => context({ cwd: g.main, session: "S5", pid: process.pid, env: g.env, home: g.home, checks: green });
  const enter = { tool_name: "EnterWorktree", tool_input: { path: p }, cwd: g.main, session_id: "S5" };
  assert.equal(judge(enter, ctx()), null, "entering it is allowed");
  assert.match(judge({ tool_name: "Edit", tool_input: { file_path: join(p, "a.txt") }, cwd: g.main, session_id: "S5" }, ctx()), /another session's worktree/, "not before the claim");
  assert.match(judge({ ...enter, tool_input: { path: g.other } }, ctx()), /another session's worktree/, "another session's worktree stays refused");
  const CLAIM = join(import.meta.dirname, "..", "plugin", "hooks", "worktree-claim.mjs");
  for (const hook_event_name of ["PreToolUse", "PostToolUse"]) {
    spawnSync(process.execPath, [CLAIM], { input: JSON.stringify({ ...enter, hook_event_name }), encoding: "utf8", env: hermeticEnv({ ...g.env }) });
  }
  assert.equal(judge({ tool_name: "Edit", tool_input: { file_path: join(p, "a.txt") }, cwd: p, session_id: "S5" }, context({ cwd: p, session: "S5", pid: process.pid, env: g.env, home: g.home, checks: green })), null);
});

test("always: line continuations and heredocs neither hide nor invent a command", (t) => {
  const g = guard(t, { yolo: false });
  assert.match(g.bash(`git -C ${g.other} \\\n reset --hard`), /another session's worktree/);
  assert.match(g.bash("git \\\n push --force"), /force push/);
  assert.equal(g.bash("git commit -F - <<EOF\ngit push --force was wrong\nEOF"), null);
  assert.match(g.bash("git commit -F - <<EOF\nnot this\nEOF\ngit push --force"), /force push/);
  assert.match(g.bash("cat <<EOF > notes\nit's done\nEOF\ngit push --force"), /force push/, "an apostrophe in a body opens no quote");
});

test("always: ~ and $HOME in a path are the session's home", (t) => {
  const g = guard(t, { yolo: false });
  const home = dirname(g.main), rel = `${basename(g.main)}/.claude/worktrees/other`;
  const bash = (command) => judge({ tool_name: "Bash", tool_input: { command }, cwd: g.own, session_id: "S1" }, context({ cwd: g.own, session: "S1", env: g.env, home, checks: green }));
  for (const c of [`git -C ~/${rel} reset --hard`, `git -C $HOME/${rel} reset --hard`, `git -C \${HOME}/${rel} reset --hard`, `cd ~/${rel} && git commit -m x`, `git worktree remove ~/${rel}`]) {
    assert.match(bash(c), /another session's worktree/, c);
  }
  assert.equal(bash(`git -C ~/${basename(g.main)}/.claude/worktrees/own reset --hard`), null);
});

test("yolo: the main checkout and unlocked worktrees are refused; own, foreign and syncing pass", (t) => {
  const g = guard(t);
  assert.match(g.bash("git switch -c x", g.main), /main checkout/);
  assert.match(g.edit(join(g.main, "README.md"), g.main), /main checkout/);
  assert.match(g.bash("git commit -m x", g.free), /no session owns/);
  assert.match(g.bash(`git worktree remove ${g.free}`), /no session owns/);
  assert.equal(g.bash(`git -C ${g.main} pull --ff-only`), null, "keeping the main checkout current");
  assert.equal(g.bash(`git -C ${g.main} fetch origin`), null);
  assert.equal(g.bash("git status && git log -1", g.main), null, "reading is not working");
  for (const c of ["git commit -m x", "git reset --hard HEAD~1", "git switch -c y", "git worktree unlock .", `git worktree remove ${g.own}`]) {
    assert.equal(g.bash(c), null, `own: ${c}`);
  }
  assert.equal(g.edit(join(g.own, "a.txt")), null);
  assert.equal(g.edit(join(g.space, "idea.md"), g.space), null, "a foreign lock is left to its own guards");
  for (const tool of ["Write", "Edit"]) {
    assert.equal(g.edit(join(g.bwt, "backlog", "t-x.md"), g.space, tool), null, `${tool}: a brainstorm's backlog worktree is locked orbit:brainstorm=<slug>, foreign too`);
  }
  assert.equal(g.edit("/tmp/scratch.txt"), null, "outside any repository");
});

// Exercise the real stdin hook, then execute the allowed git command separately as Claude does.
function lastOwnerFixture(t, options) {
  const g = guard(t, options);
  const hook = (command, session = "S1", extra = {}) => spawnExited(process.execPath,
    [join(import.meta.dirname, "..", "plugin", "hooks", "rule-bypass-guard.mjs")], {
      input: JSON.stringify({ tool_name: "Bash", tool_input: { command }, cwd: g.main, session_id: session, ...extra }),
      encoding: "utf8", env: hermeticEnv(g.env),
    });
  const record = join(git(g.own, "rev-parse", "--absolute-git-dir").stdout.trim(), "orbit-last-owner.json");
  const allowed = (r) => { assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout, ""); assert.equal(r.stderr, ""); };
  const refused = (r, message = /a worktree no session owns/) => {
    assert.equal(r.status, 2, r.stderr); assert.equal(r.stdout, ""); assert.match(r.stderr, message);
  };
  const unlock = () => {
    allowed(hook(`git worktree unlock ${g.own}`));
    assert.equal(git(g.main, "worktree", "unlock", g.own).status, 0);
  };
  return { ...g, hook, record, allowed, refused, unlock };
}

test("yolo: a session may remove a worktree it unlocked itself", (t) => {
  const g = lastOwnerFixture(t);
  g.unlock();
  assert.deepEqual(JSON.parse(readFileSync(g.record, "utf8")), { session: "S1", path: g.own });
  g.allowed(g.hook(`git worktree remove ${g.own}`));
  g.refused(g.hook(`git worktree remove ${g.own}`, "S2"));
  g.refused(g.hook(`git worktree remove ${g.free}`));
  for (const content of ["not JSON", "null", "[]", '{}', JSON.stringify({ session: "S1", path: g.free }),
    JSON.stringify({ session: "S1", path: g.own, extra: true })]) {
    writeFileSync(g.record, content);
    g.refused(g.hook(`git worktree remove ${g.own}`));
  }
  rmSync(g.record);
  mkdirSync(g.record);
  g.refused(g.hook(`git worktree remove ${g.own}`));
  // A failed record write must not block the unlock or yield usable ownership evidence.
  assert.equal(git(g.main, "worktree", "lock", "--reason", "orbit:session=S1", g.own).status, 0);
  g.unlock();
  g.refused(g.hook(`git worktree remove ${g.own}`));
  rmSync(g.record, { recursive: true });
  assert.equal(git(g.main, "worktree", "lock", "--reason", `orbit:session=S1@${process.pid}`, g.own).status, 0);
  g.unlock();
  g.allowed(g.hook(`git worktree remove ${g.own}`));
  writeFileSync(join(g.own, "dirty.txt"), "keep me");
  assert.notEqual(git(g.main, "worktree", "remove", g.own).status, 0, "git still protects dirty worktrees");
  rmSync(join(g.own, "dirty.txt"));
  assert.equal(git(g.main, "worktree", "remove", g.own).status, 0);
  assert.equal(existsSync(g.record), false, "git removes the record with its admin directory");
  assert.equal(git(g.main, "worktree", "add", g.own, "feat/own").status, 0);
  g.refused(g.hook(`git worktree remove ${g.own}`));

  const off = lastOwnerFixture(t, { yolo: false });
  off.unlock();
  assert.equal(existsSync(off.record), false);
  off.allowed(off.hook(`git worktree remove ${off.own}`, "S2"));
});

test("yolo: the last-owner record opens only a plain remove", (t) => {
  const g = lastOwnerFixture(t);
  // Judging is pure, even for an allowed own unlock.
  assert.equal(g.bash(`git worktree unlock ${g.own}`), null);
  assert.equal(existsSync(g.record), false);
  g.refused(g.hook(`git worktree unlock ${g.own}; git push --force`), /force push/);
  assert.equal(existsSync(g.record), false);
  mkdirSync(join(g.own, "sub"));
  g.allowed(g.hook(`git worktree unlock ${g.own}/sub`));
  assert.equal(existsSync(g.record), false, "only the root records an unlock");
  // A later lock in a compound call wins over the unlock's pending record.
  g.allowed(g.hook(`git worktree unlock ${g.own}; git worktree lock ${g.own}`));
  assert.equal(existsSync(g.record), false);
  g.unlock();
  g.refused(g.hook(`git worktree lock ${g.own}; git push --force`), /force push/);
  assert.equal(existsSync(g.record), true, "a refused compound call does not invalidate evidence");
  for (const command of [`git worktree move ${g.own} ${g.free}-moved`,
    `git worktree remove --force ${g.own}`, `git worktree remove -f ${g.own}`,
    `git worktree remove ${g.own} --force`, `git worktree remove -- ${g.own}`,
    `git worktree remove ${g.own} extra`, `git worktree remove ${g.own}/sub`,
    `git -C ${g.own} commit -m x`]) g.refused(g.hook(command));
  g.refused(g.hook("", "S1", { tool_name: "Edit", tool_input: { file_path: join(g.own, "a.txt") } }));

  // Claim through SessionStart, then simulate an operator dropping the new lock.
  const claim = () => spawnExited(process.execPath,
    [join(import.meta.dirname, "..", "plugin", "hooks", "worktree-claim.mjs")], {
      input: JSON.stringify({ hook_event_name: "SessionStart", session_id: "S2", cwd: g.own }),
      encoding: "utf8", env: hermeticEnv(g.env),
    });
  assert.equal(claim().status, 0);
  assert.equal(existsSync(g.record), false);
  // This runner is the claim hook's parent; use a non-successor pid to model a separate live session.
  assert.equal(git(g.main, "worktree", "unlock", g.own).status, 0);
  assert.equal(git(g.main, "worktree", "lock", "--reason", "orbit:session=S2@1", g.own).status, 0);
  g.refused(g.hook(`git worktree remove ${g.own}`), /another session's worktree/);
  assert.equal(git(g.main, "worktree", "unlock", g.own).status, 0);
  g.refused(g.hook(`git worktree remove ${g.own}`));

  // Succession permits an unlock but does not make the caller the recorded owner.
  assert.equal(git(g.main, "worktree", "lock", "--reason", `orbit:session=S2@${process.pid}`, g.own).status, 0);
  g.unlock();
  assert.equal(existsSync(g.record), false);
  g.refused(g.hook(`git worktree remove ${g.own}`));

  // A stale launch reservation counts as unowned, but is still a lock: no exception.
  assert.equal(git(g.main, "worktree", "lock", "--reason", "orbit:session=S1", g.own).status, 0);
  g.unlock();
  assert.equal(git(g.main, "worktree", "lock", "--reason", "orbit:launch=1", g.own).status, 0);
  g.refused(g.hook(`git worktree remove ${g.own}`));
  assert.equal(git(g.main, "worktree", "unlock", g.own).status, 0);

  for (const suffix of ["", " --reason agent-lock", " --reason=agent-lock"]) {
    assert.equal(git(g.main, "worktree", "lock", "--reason", "orbit:session=S1", g.own).status, 0);
    g.unlock();
    const command = `git worktree lock${suffix} ${g.own}`;
    g.allowed(g.hook(command, "S2"));
    assert.equal(existsSync(g.record), false);
    assert.equal(git(g.main, "worktree", "lock", g.own).status, 0);
    assert.equal(git(g.main, "worktree", "unlock", g.own).status, 0);
    g.refused(g.hook(`git worktree remove ${g.own}`));
  }
  // Invalidation failure must prevent either lock path from keeping stale ownership.
  mkdirSync(g.record);
  writeFileSync(join(g.record, "obstruction"), "cannot unlink a directory");
  g.refused(g.hook(`git worktree lock ${g.own}`), /rule-bypass guard failed/);
  assert.equal(claim().status, 0, "claim itself never blocks");
  assert.doesNotMatch(git(g.main, "worktree", "list", "--porcelain").stdout.split(`worktree ${g.own}\n`)[1].split("\n\n")[0], /locked/);
});

test("gh pr merge: only once every check has passed", (t) => {
  const red = guard(t, { checks: () => ({ ok: false, detail: "test: fail" }) });
  assert.match(red.bash("gh pr merge 12 --merge --delete-branch"), /PR 12: test: fail/);
  const ok = guard(t);
  assert.equal(ok.bash("gh pr merge 12 --merge --delete-branch"), null);
});

test("ghChecks: required checks first, then all; none, pending and failing all refuse", () => {
  const fake = (byRequired) => (cmd, args) => {
    const required = args.includes("--required");
    const out = byRequired[required ? "required" : "all"];
    return out === undefined ? { status: 1, stdout: "", stderr: "no required checks reported" } : { status: 0, stdout: JSON.stringify(out), stderr: "" };
  };
  assert.equal(ghChecks("1", ".", { run: fake({ required: [{ name: "t", bucket: "pass" }] }) }).ok, true);
  assert.equal(ghChecks("1", ".", { run: fake({ all: [{ name: "t", bucket: "skipping" }, { name: "u", bucket: "pass" }] }) }).ok, true);
  assert.match(ghChecks("1", ".", { run: fake({ all: [] }) }).detail, /no checks/);
  assert.match(ghChecks("1", ".", { run: fake({ required: [{ name: "t", bucket: "pending" }] }) }).detail, /t: pending/);
  assert.match(ghChecks("1", ".", { run: fake({}) }).detail, /could not read its checks/);
});

test("the hook: exit 2 with the reason on stderr; exit 0 when allowed; exit 2 on unparsable input", (t) => {
  const g = guard(t, { yolo: false });
  const HOOK = join(import.meta.dirname, "..", "plugin", "hooks", "rule-bypass-guard.mjs");
  const run = (payload) => spawnExited(process.execPath, [HOOK], { input: payload, encoding: "utf8", env: hermeticEnv({ ...g.env }) });
  const no = run(JSON.stringify({ tool_name: "Bash", tool_input: { command: "git commit --no-verify -m x" }, cwd: g.own, session_id: "S1" }));
  assert.equal(no.status, 2);
  assert.match(no.stderr, /^BLOCKED: .*no-verify/);
  assert.equal(run(JSON.stringify({ tool_name: "Bash", tool_input: { command: "git status" }, cwd: g.own, session_id: "S1" })).status, 0);
  assert.equal(run("not json").status, 2);
  const broken = run(JSON.stringify({ tool_name: "Edit", tool_input: { file_path: 42 }, cwd: g.own, session_id: "S1" }));
  assert.equal(broken.status, 2, "an error of the guard's own refuses, never lets through");
  assert.match(broken.stderr, /^BLOCKED: the rule-bypass guard failed/);
});

test("the hook in yolo: a refusal is logged; nothing is logged outside yolo", (t) => {
  const HOOK = join(import.meta.dirname, "..", "plugin", "hooks", "rule-bypass-guard.mjs");
  for (const yolo of [true, false]) {
    const g = guard(t, { yolo });
    const payload = JSON.stringify({ tool_name: "Bash", tool_input: { command: "git push --force" }, cwd: g.own, session_id: "S1" });
    assert.equal(spawnExited(process.execPath, [HOOK], { input: payload, encoding: "utf8", env: hermeticEnv({ ...g.env }) }).status, 2);
    const log = readLog(g.name(), { env: g.env, home: g.home });
    assert.deepEqual(log.map((e) => [e.event, e.command]), yolo ? [["refused", "git push --force"]] : []);
  }
});

test("gh pr merge --auto: allowed only where the base branch has required checks", (t) => {
  const protectedRepo = guard(t, { checks: () => ({ ok: false, detail: "test: pending" }), required: () => true });
  assert.equal(protectedRepo.bash("gh pr merge 12 --auto --merge --delete-branch"), null, "GitHub enforces the checks");
  const open = guard(t, { checks: () => ({ ok: false, detail: "test: pending" }), required: () => false });
  assert.match(open.bash("gh pr merge 12 --auto --merge"), /--auto needs required checks on its base branch, and none are reported \(yet\)/);
  assert.match(protectedRepo.bash("gh pr merge 12 --auto --admin"), /--admin/, "--admin is refused even with --auto");
});

const requiredRules = [{ type: "required_status_checks", parameters: { required_status_checks: [{ context: "ci-ok" }] } }];

function autoMergeHook(t) {
  const g = guard(t, { yolo: false });
  const bin = mkdtempSync(join(tmpdir(), "auto-merge-gh-"));
  t.after(() => rmSync(bin, { recursive: true, force: true }));
  const log = join(bin, "calls.jsonl");
  writeFileSync(join(bin, "gh"), `#!${process.execPath}
const fs = require("node:fs");
const args = process.argv.slice(2), f = JSON.parse(process.env.FAKE_GH);
fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify(args) + "\\n");
let value, status = 0;
if (args[0] === "pr" && args[1] === "checks") value = args.includes("--required") ? f.required : f.checks;
else if (args.includes("baseRefName")) { value = f.base; status = f.baseStatus; }
else if (args.includes("mergeStateStatus")) value = { mergeStateStatus: "CLEAN" };
else if (args[0] === "api") { value = f.rules; status = f.rulesStatus; }
else process.exit(99);
process.stdout.write(typeof value === "string" ? value : JSON.stringify(value));
process.exit(status);
`, { mode: 0o755 });
  const run = (command = "gh pr merge 12 --auto --merge", options = {}) => {
    writeFileSync(log, "");
    const r = spawnExited(process.execPath, [join(import.meta.dirname, "..", "plugin", "hooks", "rule-bypass-guard.mjs")], {
      input: JSON.stringify({ tool_name: "Bash", tool_input: { command }, cwd: g.own, session_id: "S1" }),
      encoding: "utf8",
      env: hermeticEnv({ ...g.env, PATH: `${bin}:${process.env.PATH}`, FAKE_LOG: log, // path-allow: the guard runs git from the inherited PATH
        FAKE_GH: JSON.stringify({ required: [], checks: [], base: { baseRefName: "main" }, baseStatus: 0, rules: requiredRules, rulesStatus: 0, ...options }) }),
    });
    assert.equal(r.stdout, "", command);
    return { ...r, calls: readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line)) };
  };
  return { ...g, run };
}

const autoChecksCall = ["pr", "checks", "12", "--required", "--json", "name,bucket"];
const autoBaseCall = ["pr", "view", "12", "--json", "baseRefName"];
const autoRulesCall = ["api", "repos/{owner}/{repo}/rules/branches/main"];
const autoRefusal = /^BLOCKED: PR .*: --auto needs required checks on its base branch, and none are reported \(yet\)/;

function assertAutoRefused(r) {
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, autoRefusal);
  assert.match(r.stderr, /base branch's rules state no required check, or could not be read/);
}

test("auto merge passes on a ruleset's required check that has not reported", (t) => {
  const g = autoMergeHook(t);
  for (const checks of [[], [{ name: "lint", bucket: "pass" }]]) {
    const r = g.run(undefined, { checks });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, "");
    assert.deepEqual(r.calls, [autoChecksCall, autoBaseCall, autoRulesCall]);
  }
  for (const rules of [[], [{ type: "deletion" }],
    ...[[], [{}], [{ context: "" }], [null, { context: 1 }], "ci-ok", null].map((required_status_checks) =>
      [{ type: "required_status_checks", parameters: { required_status_checks } }]),
    [{ type: "required_status_checks" }], [null],
    [{ type: "deletion", parameters: { required_status_checks: [{ context: "ci-ok" }] } }],
  ]) {
    const r = g.run(undefined, { rules });
    assertAutoRefused(r);
    assert.deepEqual(r.calls, [autoChecksCall, autoBaseCall, autoRulesCall]);
  }
  const encoded = g.run(undefined, { base: { baseRefName: "release/1" } });
  assert.equal(encoded.status, 0, encoded.stderr);
  assert.equal(encoded.stderr, "");
  assert.deepEqual(encoded.calls.at(-1), ["api", "repos/{owner}/{repo}/rules/branches/release%2F1"]);
});

test("auto merge is refused when the ruleset cannot be read", (t) => {
  const g = autoMergeHook(t);
  for (const options of [
    { base: {} }, { base: { baseRefName: "" } }, { base: { baseRefName: 42 } }, { base: "not JSON" },
    { baseStatus: 1 }, { rulesStatus: 1 }, { rules: "not JSON" }, { rules: { message: "Not Found" } }, { rules: null },
  ]) {
    assertAutoRefused(g.run(undefined, options));
    const reported = g.run(undefined, { ...options, required: [{ name: "ci-ok", bucket: "pending" }] });
    assert.equal(reported.status, 0, reported.stderr);
    assert.equal(reported.stderr, "");
    assert.deepEqual(reported.calls, [autoChecksCall], "reported required checks short-circuit the rules reader");
  }
});

test("a required check in the ruleset opens nothing but auto merge", (t) => {
  const g = autoMergeHook(t);
  for (const flags of ["--auto --admin", "--admin"]) {
    const r = g.run(`gh pr merge 12 ${flags}`);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /^BLOCKED: gh pr merge --admin/);
    assert.deepEqual(r.calls, []);
  }
  for (const checks of [[], [{ name: "lint", bucket: "pending" }]]) {
    const r = g.run("gh pr merge 12 --merge", { checks });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /no checks to wait for|lint: pending/);
    assert.deepEqual(r.calls, [["pr", "view", "12", "--json", "mergeStateStatus"], autoChecksCall,
      ["pr", "checks", "12", "--json", "name,bucket"]]);
  }
  for (const command of [
    ...["-R elsewhere/repo", "-Relsewhere/repo", "-R=elsewhere/repo", "-mRelsewhere/repo", "-mR elsewhere/repo", "--repo elsewhere/repo", "--repo=elsewhere/repo"]
      .flatMap((flag) => [`gh pr merge 12 --auto ${flag}`, `gh pr merge ${flag} 12 --auto`]),
    "gh pr merge https://github.com/elsewhere/repo/pull/12 --auto",
  ]) {
    const r = g.run(command);
    assertAutoRefused(r);
    assert.equal(r.calls.length, 1, command);
    assert.deepEqual(r.calls[0].slice(0, 2), ["pr", "checks"]);
    const reported = g.run(command, { required: [{ name: "ci-ok", bucket: "pending" }] });
    assert.equal(reported.status, 0, reported.stderr);
    assert.equal(reported.stderr, "");
    assert.equal(reported.calls.length, 1);
  }
  for (const command of ["git status", "gh pr view 12", "gh pr checks 12", "echo --auto"]) {
    const r = g.run(command);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, "");
    assert.deepEqual(r.calls, []);
  }
  const file = join(g.main, ".orbit", "config.json");
  const config = JSON.parse(readFileSync(file, "utf8"));
  writeFileSync(file, JSON.stringify({ ...config, landing: { authority: "lander" } }));
  for (const flags of ["--auto", "--auto --admin", "--admin", "--merge", "--squash"]) {
    const r = g.run(`gh pr merge 12 ${flags}`);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /^BLOCKED: landing.authority is lander/);
    assert.deepEqual(r.calls, []);
  }
});

test("a direct merge: refused when the PR conflicts with its base, or is behind one whose rules want it up to date", (t) => {
  const required = guard(t, { mergeState: () => "BEHIND", strict: () => true });
  assert.match(required.bash("gh pr merge 12 --merge"), /PR 12 is behind its base, whose rules require an up-to-date branch: merge origin\/<base> into its branch in your worktree, push/);
  const unread = guard(t, { mergeState: () => "BEHIND", strict: () => null });
  assert.match(unread.bash("gh pr merge 12 --merge"), /PR 12 is behind its base, and its rules could not be read/);
  const dirty = guard(t, { mergeState: () => "DIRTY" });
  assert.match(dirty.bash("gh pr merge 12 --merge"), /PR 12 conflicts with its base: merge origin\/<base> into its branch in your worktree, resolve the conflicts, push, and let its checks pass first/);
  assert.doesNotMatch(dirty.bash("gh pr merge 12 --merge"), /rebase/);
  for (const s of ["CLEAN", "UNKNOWN", null]) assert.equal(guard(t, { mergeState: () => s }).bash("gh pr merge 12 --merge"), null, String(s));
});

test("a direct merge: a merely behind PR is allowed where its base's rules are not strict, and only then", (t) => {
  const asked = [];
  const behind = (over = {}) => guard(t, { mergeState: () => "BEHIND", strict: (...a) => { asked.push(a); return false; }, ...over });
  assert.equal(behind().bash("gh pr merge 12 --merge --delete-branch"), null);
  assert.equal(asked.length, 1, "the rules are read once per merge command");
  assert.match(behind({ checks: () => ({ ok: false, detail: "ci-ok: fail" }) }).bash("gh pr merge 12 --merge"), /PR 12: ci-ok: fail/);
  assert.match(behind().bash("gh pr merge 12 --merge --admin"), /--admin/);
  asked.length = 0;
  for (const s of ["CLEAN", "DIRTY"]) guard(t, { mergeState: () => s, strict: (...a) => { asked.push(a); return false; } }).bash("gh pr merge 12 --merge");
  assert.equal(asked.length, 0, "the rules are read only when the PR is behind");
  assert.match(guard(t, { mergeState: () => "DIRTY", strict: () => false }).bash("gh pr merge 12 --merge"), /conflicts with its base/);
});

test("the hook with a fake gh: a merely behind direct merge lands on non-strict rules, and is refused otherwise", (t) => {
  const g = guard(t, { yolo: false });
  const HOOK = join(import.meta.dirname, "..", "plugin", "hooks", "rule-bypass-guard.mjs");
  const bin = mkdtempSync(join(tmpdir(), "fake-gh-"));
  t.after(() => rmSync(bin, { recursive: true, force: true }));
  writeFileSync(join(bin, "gh"), `#!/bin/sh
case "$*" in
  *mergeStateStatus*) printf '{"mergeStateStatus":"%s"}' "$FAKE_STATE" ;;
  *baseRefName*) printf '{"baseRefName":"main"}' ;;
  *rules/branches/main*) [ "$FAKE_RULES" = unreadable ] && exit 1; printf '%s' "$FAKE_RULES" ;;
  *"pr checks"*) printf '[{"name":"ci-ok","bucket":"%s"}]' "$FAKE_CHECK" ;;
  *) exit 1 ;;
esac
`, { mode: 0o755 });
  const rules = (strict) => JSON.stringify([{ type: "required_status_checks", parameters: { strict_required_status_checks_policy: strict } }]);
  const merge = ({ state = "BEHIND", rules: r = rules(false), check = "pass", flags = "" }) => spawnExited(process.execPath, [HOOK], {
    input: JSON.stringify({ tool_name: "Bash", tool_input: { command: `gh pr merge 12 --merge ${flags}` }, cwd: g.own, session_id: "S1" }),
    encoding: "utf8",
    env: hermeticEnv({ ...g.env, PATH: `${bin}:${process.env.PATH}`, FAKE_STATE: state, FAKE_RULES: r, FAKE_CHECK: check }), // path-allow: the guard runs git from the inherited PATH
  });
  const allowed = merge({});
  assert.equal(allowed.status, 0, allowed.stderr);
  assert.equal(allowed.stderr, "");
  assert.match(merge({ rules: rules(true) }).stderr, /^BLOCKED: PR 12 is behind its base, whose rules require an up-to-date branch/);
  assert.equal(merge({ rules: rules(true) }).status, 2);
  assert.match(merge({ rules: "unreadable" }).stderr, /^BLOCKED: PR 12 is behind its base, and its rules could not be read/);
  assert.equal(merge({ rules: "unreadable" }).status, 2);
  assert.match(merge({ check: "fail" }).stderr, /^BLOCKED: PR 12: ci-ok: fail/);
  assert.match(merge({ state: "DIRTY" }).stderr, /^BLOCKED: PR 12 conflicts with its base/);
  assert.match(merge({ flags: "--admin" }).stderr, /^BLOCKED: gh pr merge --admin/);
});

test("ghStrict: reads the required_status_checks rule of the PR's base, and only a stated false is false", () => {
  const rule = (v) => ({ type: "required_status_checks", parameters: { strict_required_status_checks_policy: v } });
  const seen = [];
  const fake = (rules, base = "main", status = 0) => (_c, a) => {
    seen.push(a);
    return a[0] === "pr" ? { status: 0, stdout: JSON.stringify({ baseRefName: base }) } : { status, stdout: typeof rules === "string" ? rules : JSON.stringify(rules) };
  };
  const strict = (run) => ghStrict("12", ".", { run });
  assert.equal(strict(fake([rule(false)])), false);
  assert.deepEqual(seen.at(-1), ["api", "repos/{owner}/{repo}/rules/branches/main"]);
  assert.deepEqual(seen.at(-2), ["pr", "view", "12", "--json", "baseRefName"]);
  assert.equal(strict(fake([rule(true)])), true);
  assert.equal(strict(fake([rule(false), rule(true)])), true, "any strict rule binds");
  assert.equal(strict(fake([{ type: "deletion" }, rule(false)])), false);
  strict(fake([rule(false)], "release/1"));
  assert.equal(seen.at(-1)[1], "repos/{owner}/{repo}/rules/branches/release%2F1");
  for (const [why, run] of [
    ["no rules", fake([])],
    ["no checks rule", fake([{ type: "deletion" }])],
    ["no strict field", fake([{ type: "required_status_checks", parameters: {} }])],
    ["a non-boolean", fake([rule("false")])],
    ["one rule unstated", fake([rule(false), { type: "required_status_checks" }])],
    ["not an array", fake({ message: "Not Found" })],
    ["not JSON", fake("nope")],
    ["gh failed", fake([rule(false)], "main", 1)],
    ["no base", fake([rule(false)], "")],
  ]) assert.equal(strict(run), null, why);
});

test("ghStrict: its two gh calls share the budget, and an exhausted budget reads as unknown", () => {
  let t = 1000;
  const timeouts = [];
  const run = (_c, a, o) => {
    timeouts.push(o.timeout);
    t += 1500;
    return { status: 0, stdout: a[0] === "pr" ? JSON.stringify({ baseRefName: "main" }) : JSON.stringify([{ type: "required_status_checks", parameters: { strict_required_status_checks_policy: false } }]) };
  };
  assert.equal(ghStrict("1", ".", { run, budget: 4000, clock: () => t }), false);
  assert.deepEqual(timeouts, [4000, 2500]);
  timeouts.length = 0;
  assert.equal(ghStrict("1", ".", { run, budget: 1000, clock: () => t }), null);
  assert.deepEqual(timeouts, [1000], "no time left for the rules: gh is not asked");
  assert.equal(ghStrict("1", ".", { run, budget: 0, clock: () => t }), null);
});

test("ghRulesRequired: the base and rules share five seconds; timeouts fail closed", () => {
  let now = 0;
  const timeouts = [];
  const run = (_cmd, args, options) => {
    timeouts.push(options.timeout);
    now += 1500;
    return { status: 0, stdout: JSON.stringify(args[0] === "pr" ? { baseRefName: "main" } : requiredRules) };
  };
  assert.equal(ghRulesRequired("12", ".", { run, clock: () => now }), true);
  assert.deepEqual(timeouts, [5000, 3500]);
  timeouts.length = 0;
  assert.equal(ghRulesRequired("12", ".", { run, clock: () => now, budget: 1000 }), false);
  assert.deepEqual(timeouts, [1000], "no time remains to read the rules");
  timeouts.length = 0;
  assert.equal(ghRulesRequired("12", ".", { run, clock: () => now, budget: 0 }), false);
  assert.deepEqual(timeouts, []);
  for (const failAt of [1, 2]) {
    let calls = 0;
    const timedOut = (...args) => ++calls === failAt
      ? { status: null, stdout: null, error: { code: "ETIMEDOUT" } } : run(...args);
    assert.equal(ghRulesRequired("12", ".", { run: timedOut, clock: () => now }), false);
    assert.equal(calls, failAt);
  }
  const gCalls = [];
  ghRulesRequired(null, ".", { run: (_cmd, args) => { gCalls.push(args); return { status: 1, stdout: "" }; } });
  assert.deepEqual(gCalls, [["pr", "view", "--json", "baseRefName"]]);
});

test("ghRequired and ghMergeState read gh's JSON", () => {
  const run = (out, status = 0) => () => ({ status, stdout: out, stderr: "" });
  assert.equal(ghRequired("1", ".", { run: run(JSON.stringify([{ name: "t", bucket: "pending" }])) }), true);
  assert.equal(ghRequired("1", ".", { run: run("", 1) }), false, "no required checks reported");
  assert.equal(ghRequired("1", ".", { run: run("[]") }), false);
  assert.equal(ghMergeState("1", ".", { run: run(JSON.stringify({ mergeStateStatus: "BEHIND" })) }), "BEHIND");
  assert.equal(ghMergeState("1", ".", { run: run("", 1) }), null);
});

test("a hung gh fails closed: ghChecks, ghRequired and ghMergeState on a timeout", () => {
  const run = () => ({ error: { code: "ETIMEDOUT" }, status: null, stdout: null, stderr: null });
  assert.equal(ghChecks("1", ".", { run }).ok, false);
  assert.equal(ghRequired("1", ".", { run }), false);
  assert.equal(ghMergeState("1", ".", { run }), null);
  assert.equal(ghStrict("1", ".", { run }), null);
  const seen = [];
  const spy = (_c, _a, o) => { seen.push(o.timeout); return { status: 1, stdout: "", stderr: "" }; };
  ghChecks("1", ".", { run: spy }); ghRequired("1", ".", { run: spy }); ghMergeState("1", ".", { run: spy });
  assert.ok(seen.length >= 3 && seen.every((x) => x === 5000), "every gh call has a 5 s timeout");
});

// The pull request body's design-map record, linted before it is published (T: EN-MWBGD0IN4P79). The guard runs as
// Claude Code runs it, on stdin JSON; designMap.requirePrRecord is the project's signal that its CI lints the record.
const RECORD_HOOK = join(import.meta.dirname, "..", "plugin", "hooks", "rule-bypass-guard.mjs");
const sq = (text) => `'${text.replace(/'/g, "'\\''")}'`;
const GOOD_BODY = "## Summary\nx\n\n## Design map\nDomains: security\nQueries: \"q\"\n- none found (project map): \"q\"\n";
const PROSE_BODY = "## Design map\nDomains: security\nQueries: \"q\"\nI looked at the map and nothing fit.\n- none found (project map): \"q\"\n";
const FENCED_BODY = "## Summary\nx\n\n```text\n## Design map\nDomains: security\n- none found (project map): \"q\"\n```\n";
const NO_VERDICT_BODY = "## Design map\nDomains: security\nQueries: \"q\"\n";
const DOMAIN_CODE_BODY = "## Design map\nDomains: security\nQueries: \"q\"\n- none: not applicable: nothing fitted\n";

function recordWorld(t, { require = true } = {}) {
  const g = guard(t, { yolo: false });
  const file = join(g.main, ".orbit", "config.json");
  const config = JSON.parse(readFileSync(file, "utf8"));
  writeFileSync(file, JSON.stringify(require ? { ...config, designMap: { ...config.designMap, requirePrRecord: true } } : config));
  const run = (command, { raw } = {}) => spawnExited(process.execPath, [RECORD_HOOK], {
    input: raw ?? JSON.stringify({ tool_name: "Bash", tool_input: { command }, cwd: g.own, session_id: "S1" }),
    encoding: "utf8", env: hermeticEnv({ ...g.env }),
  });
  const body = (name, text) => { const p = join(g.own, name); writeFileSync(p, text); return p; };
  return { ...g, run, body };
}

test("pull request create and edit are no longer blocked on retired design-map record linting", (t) => {
  const w = recordWorld(t);
  const file = w.body("body.md", PROSE_BODY);
  for (const command of [`gh pr create --title t --body-file ${file}`, `gh pr edit 12 -F ${file}`, `gh pr create --title t --body ${sq(PROSE_BODY)}`]) {
    const r = w.run(command);
    assert.equal(r.status, 0, `${command}\n${r.stderr}`);
    assert.equal(r.stderr, "");
  }
});

test("a pull request body the guard cannot read is allowed", (t) => {
  const w = recordWorld(t);
  const bad = w.body("bad.md", PROSE_BODY);
  const allowed = [
    ["a command substitution", `gh pr create --body "$(cat ${bad})"`],
    ["a command substitution with a here-document", `gh pr create --title t --body "$(cat <<'EOF'\n${PROSE_BODY}EOF\n)"`],
    ["a backtick substitution", "gh pr edit 12 --body \"`cat " + bad + "`\""],
    ["a variable", `BODY=x; gh pr create --body "$BODY"`],
    ["a here-document on stdin", `gh pr create --body-file - <<'EOF'\n${PROSE_BODY}EOF`],
    ["--fill", "gh pr create --fill"],
    ["--body-file -", `cat ${bad} | gh pr create --body-file -`],
    ["a file that does not exist", `gh pr create --body-file ${join(w.own, "missing.md")}`],
    ["a directory", `gh pr create --body-file ${w.own}`],
    ["a gh pr edit that changes no body", "gh pr edit 12 --title 'new title' --add-label x"],
    ["a flag with no value", "gh pr create --body"],
  ];
  for (const [why, command] of allowed) {
    const r = w.run(command);
    assert.equal(r.status, 0, `${why}: ${command}\n${r.stderr}`);
    assert.equal(r.stderr, "");
  }
  for (const [why, raw] of [
    ["no tool_input", JSON.stringify({ tool_name: "Bash", cwd: w.own, session_id: "S1" })],
    ["a command that is not a string", JSON.stringify({ tool_name: "Bash", tool_input: { command: 42 }, cwd: w.own, session_id: "S1" })],
    ["an empty command", JSON.stringify({ tool_name: "Bash", tool_input: { command: "" }, cwd: w.own, session_id: "S1" })],
  ]) assert.equal(w.run("", { raw }).status, 0, why);
  assert.equal(w.run("", { raw: "not json" }).status, 2, "unparsable input is still refused, as before");
});

test("the refusal for a finished subagent worktree says to start a new subagent", (t) => {
  const g = guard(t);
  const add = (relative, branch) => {
    const path = join(g.main, relative);
    const result = git(g.main, "worktree", "add", "-q", "-b", branch, path);
    assert.equal(result.status, 0, result.stderr);
    return path;
  };
  const agent = add(".claude/worktrees/agent-finished", "feat/finished");
  const locked = add(".claude/worktrees/agent-busy", "feat/busy");
  assert.equal(git(g.main, "worktree", "lock", "--reason", `${SESSION_PREFIX}S2`, locked).status, 0);
  const ordinary = `${g.free} is a worktree no session owns: in yolo, work only in one you created (EnterWorktree)`;
  const unowned = (path) => ordinary.replace(g.free, path);
  const explanation = ". A subagent resumed after it finished does not own its old worktree again; start a new subagent in a worktree of its own and have it merge this one's branch by name.";
  const cases = [
    [g.free, g.own, ordinary],
    [locked, g.own, `${locked} is another session's worktree (locked: ${SESSION_PREFIX}S2): work in your own. The operator can recover it with \`! orbit wt claim ${locked}\` inside their current Claude session; the command refuses another live holder.`],
    [g.main, g.own, `${g.main} is the main checkout: in yolo, work only in a worktree you created (EnterWorktree)`],
    [agent, agent, `${agent}: this session does not own the worktree it was launched in. Do not create another worktree or branch. Stop and route the task to the operator`],
    ...[".claude/worktrees/agent-", ".claude/worktrees/agent-parent/child", "elsewhere/agent-finished"].map((relative, i) => {
      const path = add(relative, `feat/near-${i}`);
      return [path, g.own, unowned(path)];
    }),
    [agent, g.own, unowned(agent) + explanation],
  ];
  for (const [path, start, expected] of cases) {
    const ctx = context({ cwd: g.own, session: "S1", env: { ...g.env, CLAUDE_PROJECT_DIR: start }, home: g.home });
    for (const [tool_name, tool_input] of [
      ["Bash", { command: `git -C ${path} merge feat/own` }],
      ["Edit", { file_path: join(path, "a.txt") }],
    ]) assert.equal(judge({ tool_name, tool_input }, ctx), expected, `${tool_name}: ${path}, start ${start}`);
  }
});

test("yolo: a refusal in the session's own start worktree says stop, not EnterWorktree", (t) => {
  const g = guard(t);
  const ctx = context({ cwd: g.main, session: "S1", env: { ...g.env, CLAUDE_PROJECT_DIR: join(g.free, ".orbit") } });
  for (const [tool_name, tool_input] of [["Edit", { file_path: join(g.free, "a.txt") }], ["Write", { file_path: join(g.free, "a.txt") }],
    ["Bash", { command: `git -C ${g.free} commit -m fix` }], ["Bash", { command: `cd ${g.free} && git commit -m fix` }]]) {
    const msg = judge({ tool_name, tool_input }, ctx);
    assert.match(msg, /does not own the worktree it was launched in/);
    assert.match(msg, /[Dd]o not create another worktree or branch/);
    assert.match(msg, /[Ss]top and route the task to the operator/);
    assert.doesNotMatch(msg, /\(EnterWorktree\)/);
  }
  assert.match(judge({ tool_name: "Edit", tool_input: { file_path: join(g.main, "a.txt") } }, ctx), /main checkout: in yolo, work only in a worktree you created \(EnterWorktree\)/);
  const elsewhere = context({ cwd: g.free, session: "S1", env: { ...g.env, CLAUDE_PROJECT_DIR: g.own } });
  assert.match(judge({ tool_name: "Edit", tool_input: { file_path: join(g.free, "a.txt") } }, elsewhere), /worktree no session owns: in yolo, work only in one you created \(EnterWorktree\)/);
  const r = spawnExited(process.execPath, [join(import.meta.dirname, "..", "plugin", "hooks", "rule-bypass-guard.mjs")], {
    input: JSON.stringify({ cwd: g.main, session_id: "S1", tool_name: "Edit", tool_input: { file_path: join(g.free, "a.txt") } }),
    encoding: "utf8", env: hermeticEnv({ ...g.env, CLAUDE_PROJECT_DIR: g.free }),
  });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /does not own the worktree it was launched in/);
});

test("yolo: a session started in a linked worktree may not create another by name", (t) => {
  for (const yolo of [true, false]) {
    const g = guard(t, { yolo });
    assert.equal(git(g.main, "worktree", "lock", "--reason", `orbit:launch=${Date.now()}`, g.free).status, 0);
    for (const start of [g.own, g.free]) {
      const ctx = context({ cwd: g.main, session: "S1", env: { ...g.env, CLAUDE_PROJECT_DIR: start } });
      const msg = judge({ tool_name: "EnterWorktree", tool_input: { name: "second" } }, ctx);
      if (yolo) assert.match(msg, /session launched in a worktree does not create another.*route the task to the operator/);
      else assert.equal(msg, null);
      assert.equal(judge({ tool_name: "EnterWorktree", tool_input: { path: g.free } }, ctx), null);
      assert.match(judge({ tool_name: "EnterWorktree", tool_input: { path: g.other } }, ctx), /another session's worktree/);
    }
    assert.equal(git(g.main, "worktree", "unlock", g.free).status, 0);
    const ctx = context({ cwd: g.own, session: "S1", env: { ...g.env, CLAUDE_PROJECT_DIR: g.free } });
    const msg = judge({ tool_name: "EnterWorktree", tool_input: { name: "second" } }, ctx);
    if (yolo) assert.match(msg, /session launched in a worktree does not create another/);
    else assert.equal(msg, null);
    assert.equal(judge({ tool_name: "EnterWorktree", tool_input: { path: g.free } }, ctx), null);
    if (!yolo) {
      for (const tool_name of ["Edit", "Write"]) assert.equal(judge({ tool_name, tool_input: { file_path: join(g.free, "a.txt") } }, ctx), null);
      assert.equal(judge({ tool_name: "Bash", tool_input: { command: `git -C ${g.free} commit -m fix` } }, ctx), null);
    }
    const mainStart = context({ cwd: g.own, session: "S1", env: { ...g.env, CLAUDE_PROJECT_DIR: g.main } });
    assert.equal(judge({ tool_name: "EnterWorktree", tool_input: { name: "first" } }, mainStart), null);
  }
});

test("BF-MX8E6V02BRUD: under yolo a file-tool write to the run folder in the main checkout is still refused", t => {
  const g = guard(t);
  assert.match(g.edit(join(g.main, ".orbit", "dispatch", "fixture-run", "final.json"), g.own, "Write"),
    /is the main checkout: in yolo, work only in a worktree you created/);
});

test("drain High-tier seat hold: hook exits 2 on gh pr merge without accept, hides findings on reject, and exits 0 once accepted", (t) => {
  const g = guard(t);
  const cfgPath = join(g.main, ".orbit", "config.json");
  const cfg = JSON.parse(readFileSync(cfgPath, "utf8"));
  writeFileSync(cfgPath, JSON.stringify({ ...cfg, landing: { authority: "agents" }, router: { severity: { high: ["guards/**"] }, seat: { enabled: true } } }));
  const baseSha = git(g.main, "rev-parse", "HEAD").stdout.trim();
  const headSha = git(g.own, "rev-parse", "HEAD").stdout.trim();
  const bin = join(dirname(g.main), "seat-bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, "orbit"), `#!/usr/bin/env node\nconsole.log(JSON.stringify({ tier: 'high', base: '${baseSha}', head: '${headSha}', merge_base: '${baseSha}', reasons: [], logged: [], unknown: [], lists: { configured: true, high: 1, medium: 0 } }));\n`, { mode: 0o755 });
  writeFileSync(join(bin, "gh"), `#!/usr/bin/env node
const a = process.argv.slice(2);
if (a[0] === 'pr' && a[1] === 'view') { console.log(JSON.stringify({ number: 77, headRefOid: '${headSha}', baseRefName: 'main', baseRefOid: '${baseSha}', headRefName: 'feat/own', mergeStateStatus: 'CLEAN' })); process.exit(0); }
if (a[0] === 'pr' && a[1] === 'checks') { console.log(JSON.stringify([{ name: 'ci-ok', bucket: 'pass' }])); process.exit(0); }
process.exit(1);
`, { mode: 0o755 });
  const whichGit = spawnExited("which", ["git"], { encoding: "utf8" });
  const gitDir = whichGit.status === 0 && whichGit.stdout.trim() ? dirname(whichGit.stdout.trim()) : "/usr/bin";
  const env = hermeticEnv({ ...g.env, ORBIT_DRAIN_ID: "en-hook", PATH: [bin, dirname(process.execPath), gitDir, "/usr/bin", "/bin"].join(":") });
  const runHook = (command) => spawnExited(process.execPath, [RECORD_HOOK], {
    input: JSON.stringify({ tool_name: "Bash", tool_input: { command }, cwd: g.own, session_id: "S1" }),
    encoding: "utf8", env,
  });
  const blocked = runHook("gh pr merge 77 --auto --merge --delete-branch");
  assert.equal(blocked.status, 2, blocked.stderr);
  assert.match(blocked.stderr, /PR #77 head [0-9a-f]{12} is High-tier in a drain.*no accept record/);
  const seatDir = join(g.main, ".orbit", "router", "seat");
  mkdirSync(seatDir, { recursive: true, mode: 0o700 });
  const recFile = join(seatDir, `pr-77-${headSha}.json`);
  writeFileSync(recFile, JSON.stringify({ version: 1, pr: 77, head_sha: headSha, tier: "high", verdict: "reject", summary: "HIDDEN_HOOK_SUMMARY", findings: [{ title: "HIDDEN_HOOK_FINDING" }], recorded_at: new Date().toISOString(), hidden: true }), { mode: 0o600 });
  const rejected = runHook("gh pr merge 77 --auto --merge --delete-branch");
  assert.equal(rejected.status, 2, rejected.stderr);
  assert.match(rejected.stderr, /held by the independent seat: verdict is reject/);
  assert.doesNotMatch(rejected.stderr, /HIDDEN_HOOK_SUMMARY|HIDDEN_HOOK_FINDING/);
  writeFileSync(recFile, JSON.stringify({ version: 1, pr: 77, head_sha: headSha, tier: "high", verdict: "accept", summary: "ok", findings: [], recorded_at: new Date().toISOString(), hidden: true }), { mode: 0o600 });
  const allowed = runHook("gh pr merge 77 --auto --merge --delete-branch");
  assert.equal(allowed.status, 0, allowed.stderr);
});
