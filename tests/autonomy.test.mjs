import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { yoloWorld } from "./helpers/yolo.mjs";
import { ASK_TAGS, autonomy, launchFlags, switchFile, yoloRules, YOLO_POINTER } from "../plugin/lib/autonomy.mjs";
import { logEvent, readLog } from "../plugin/lib/yolo-log.mjs";
import { hermeticEnv } from "./helpers/hermetic-env.mjs";
import { spawnExited } from "./helpers/child-status.mjs";

const AUTONOMY = join(import.meta.dirname, "..", "plugin", "lib", "autonomy.mjs");

test("autonomy: on only when the repository allows it and this machine switched it on", (t) => {
  const w = yoloWorld(t);
  assert.deepEqual(autonomy(w.main, { env: w.env, home: w.home }), { yolo: false, role: "execute" }, "allowed, not switched on");
  w.on();
  const a = autonomy(w.main, { env: w.env, home: w.home });
  assert.equal(a.yolo, true);
  assert.equal(a.migrations, "destructive-staging");
  assert.equal(a.since, "2026-10-06T00:00:00.000Z");
  assert.equal(a.main, w.main);
  assert.equal(a.name, w.name(), "carries the config's name");
});

test("autonomy: a worktree resolves to its main checkout's switch", (t) => {
  const w = yoloWorld(t); w.on();
  const wt = join(w.main, ".claude", "worktrees", "lane");
  spawnSync("git", ["-C", w.main, "worktree", "add", "-q", "-b", "feat/lane", wt]);
  assert.equal(autonomy(wt, { env: w.env, home: w.home }).yolo, true);
});

test("autonomy: never fails open", (t) => {
  const w = yoloWorld(t); w.on();
  writeFileSync(switchFile(w.env, w.home), "not json");
  assert.deepEqual(autonomy(w.main, { env: w.env, home: w.home }), { yolo: false, role: "execute" }, "an unreadable switch");
  w.on();
  writeFileSync(join(w.main, ".orbit", "config.json"), "{ broken");
  assert.deepEqual(autonomy(w.main, { env: w.env, home: w.home }), { yolo: false, role: "execute" }, "an unreadable config");
  const cfg = { orbit: 1, name: "fixture", branches: { base: "staging", protected: ["staging"] } };
  writeFileSync(join(w.main, ".orbit", "config.json"), JSON.stringify(cfg));
  assert.deepEqual(autonomy(w.main, { env: w.env, home: w.home }), { yolo: false, role: "execute" }, "the allowance removed while switched on");
  assert.deepEqual(autonomy(w.home, { env: w.env, home: w.home }), { yolo: false, role: "execute" }, "outside git");
});

// T-MVQXB6W2QU0J: a merged change can add a config key before this machine's orbit update; yolo must not drop off.
test("autonomy: a config key this Orbit does not know leaves yolo on", (t) => {
  const w = yoloWorld(t); w.on();
  const file = join(w.main, ".orbit", "config.json");
  const cfg = JSON.parse(readFileSync(file, "utf8"));
  writeFileSync(file, JSON.stringify({ ...cfg, newerKey: { enabled: true } }));
  const a = autonomy(w.main, { env: w.env, home: w.home });
  assert.equal(a.yolo, true, "an unknown top-level key alone");
  assert.equal(a.migrations, "destructive-staging");
  writeFileSync(file, JSON.stringify({ ...cfg, designMap: { rerank: { future: true } }, yolo: { migrations: "none", extra: true } }));
  const nested = autonomy(w.main, { env: w.env, home: w.home });
  assert.equal(nested.yolo, true, "unknown nested keys do not disable unattended launches");
  assert.equal(nested.migrations, "none", "known ceilings still apply");
  for (const [why, bad] of [
    ["a malformed ceiling", { ...cfg, newerKey: 1, yolo: { migrations: "everything" } }],
    ["a bad nested known type", { ...cfg, designMap: { rerank: { k: "fifty", future: true } } }],
    ["a bad known type", { ...cfg, newerKey: 1, name: 7 }],
  ]) {
    writeFileSync(file, JSON.stringify(bad));
    assert.deepEqual(autonomy(w.main, { env: w.env, home: w.home }), { yolo: false, role: "execute" }, why);
  }
});

test("autonomy: the ceiling defaults to additive", (t) => {
  const w = yoloWorld(t, { yolo: {} }); w.on();
  assert.equal(autonomy(w.main, { env: w.env, home: w.home }).migrations, "additive");
});

test("launchFlags: the bypass flag per tool in yolo, nothing otherwise", (t) => {
  const w = yoloWorld(t);
  const o = { env: w.env, home: w.home };
  assert.deepEqual(launchFlags("claude", w.main, o), []);
  w.on();
  assert.deepEqual(launchFlags("claude", w.main, o), ["--dangerously-skip-permissions"]);
  assert.deepEqual(launchFlags("codex", w.main, o), ["--dangerously-bypass-approvals-and-sandbox"]);
  assert.throws(() => launchFlags("vim", w.main, o), /unknown tool vim/);
});

test("the CLI prints flags one per line, and the rules only in yolo", (t) => {
  const w = yoloWorld(t);
  const run = (...a) => spawnSync(process.execPath, [AUTONOMY, ...a], { encoding: "utf8", env: hermeticEnv({ ...w.env }) });
  assert.equal(run("flags", "claude", w.main).stdout, "");
  assert.equal(run("rules", w.main).stdout, "");
  w.on();
  assert.equal(run("flags", "claude", w.main).stdout, "--dangerously-skip-permissions\n");
  assert.match(run("rules", w.main).stdout, /^YOLO is on for this repository/);
});

test("yolo rule 7 says a resumed subagent does not own its old worktree", (t) => {
  const w = yoloWorld(t); w.on();
  const result = spawnExited(process.execPath, [AUTONOMY, "rules", w.main], { encoding: "utf8", env: hermeticEnv(w.env) });
  assert.equal(result.status, 0, result.stderr);
  const rule7 = result.stdout.split("\n").find((line) => line.startsWith("7. Worktrees."));
  const original = "7. Worktrees. Work only in a worktree you created (EnterWorktree), or the one you were launched in when nobody else holds it. A session launched in a worktree does not create another; if ownership fails, stop and route the task to the operator. Never edit or commit in the main checkout, never touch another session's worktree: do not edit in it, cd into it or run git -C against it, since Orbit's hold scan reads any of those as working there and blocks that task's dispatch. To look at one, read its files by absolute path, or run git log or git show <branch>:<path> from your own worktree.";
  assert.equal(rule7, original + " A subagent resumed after it finished does not own its old worktree again; give its work to a new subagent in a worktree of its own.");
});

test("yoloRules: names the ceiling, the tags, the decision line and the never-list", () => {
  const r = yoloRules({ migrations: "additive", since: "2026-10-06T00:00:00.000Z" });
  assert.match(r, /switched on 2026-10-06/);
  assert.match(r, /Agent decision \(YYYY-MM-DD, yolo\)/);
  assert.match(r, /Additive migrations only/);
  for (const tag of Object.keys(ASK_TAGS)) assert.ok(r.includes(`\`${tag}\``), tag);
  assert.match(r, /gh pr checks <n> --watch --interval 60 --fail-fast/);
  assert.match(r, /gh pr merge <n> --auto/);
  assert.match(r, /merge origin\/<base>/);
  assert.match(r, /finish without waiting for the merge to land/);
  assert.match(r, /never override the repository's rules/);
  assert.match(r, /Never, yolo or not:/);
  // DO-MVFY8EB7VJZI: a read-only look by cd or git -C still blocks that task's dispatch (the hold scan)
  assert.match(r, /7\. Worktrees\..*cd into it or run git -C against it.*blocks that task's dispatch.*read its files by absolute path/);
  assert.match(r, /run git log or git show <branch>:<path> from your own worktree/);
  assert.match(r, /On Orbit's built-in backlog, route with `backlog_cli\.mjs route <id> <class> --detail "<tag>: <why>"`: class product for `premise` or `rule-clash`, ops for `access`, irreversible for `irreversible`/);
  assert.match(yoloRules({ migrations: "destructive-staging", since: "2026-10-06" }), /only in environments other than production/);
  assert.match(YOLO_POINTER, /orbit yolo rules/);
});

test("yolo rule 4 reads required checks from the base branch rules too", () => {
  const rule4 = yoloRules({ migrations: "none", since: "2026-10-06" }).split("\n").find((line) => line.startsWith("4. Landing."));
  assert.ok(rule4.includes("(`gh pr checks <n> --required` lists any, or its base branch's rules (`rules/branches/<base>`) require one)"));
});

test("yolo rule 4, the agent brief and the drain note: merge the base only on a conflict, never when merely behind", () => {
  const root = join(import.meta.dirname, "..");
  const flat = (file) => readFileSync(join(root, file), "utf8").replace(/\n\s*/g, " ");
  const rule4 = yoloRules({ migrations: "none", since: "2026-10-06" }).split("\n").find((l) => l.startsWith("4. Landing."));
  assert.ok(rule4.includes("Only when GitHub reports a conflict (DIRTY), merge origin/<base> into your branch"));
  assert.ok(rule4.includes("A branch that is merely behind lands as it is: never merge the base for that"));
  assert.ok(rule4.includes("record the cause `conflict` in `## CI attempts`"));
  assert.doesNotMatch(rule4, /says the branch is behind its base/);
  const brief = flat("chain/briefs/AGENT.md");
  assert.ok(brief.includes("Only a pull request that conflicts with the base (GitHub reports `DIRTY`): `git merge origin/<base>`"));
  assert.ok(brief.includes("A pull request that is merely behind lands as it is: never merge the base for that"));
  assert.ok(brief.includes("record the cause `conflict` in `## CI attempts`"));
  assert.doesNotMatch(brief, /behind or conflicts with the base/);
  const note = flat("batches/DRAIN-NOTE.md");
  assert.ok(note.includes("Merge `origin/<base>` into your branch only when the lander reports `conflict` with its exact tip"));
  assert.ok(note.includes("Finish after handoff; do not poll or merge"));
  assert.ok(note.includes("With `landing.authority: agents`, merge `origin/<base>` into your branch only when GitHub reports a conflict (`DIRTY`)"));
  assert.ok(note.includes("A branch that is merely behind lands as it is: never merge the base for that"));
  assert.ok(note.includes("record the cause `conflict` in `## CI attempts`"));
});

test("yolo rule 4 under landing.authority: lander says apply ready-to-land and never gh pr merge; off, it is unchanged", (t) => {
  const rule4 = (o) => yoloRules({ migrations: "none", since: "2026-10-06", ...o }).split("\n").find((l) => l.startsWith("4. Landing."));
  const on = rule4({ landing: "lander" });
  assert.match(on, /apply ready-to-land/);
  assert.match(on, /Never `gh pr merge`/);
  assert.match(on, /Never merge the base unless the lander comments `conflict`/);
  assert.doesNotMatch(on, /queue the merge at once/);
  for (const off of [rule4({}), rule4({ landing: null }), rule4({ landing: "agents" })]) {
    assert.match(off, /queue the merge at once/);
    assert.doesNotMatch(off, /ready-to-land/);
  }
  const w = yoloWorld(t);
  w.on();
  assert.equal(autonomy(w.main, { env: w.env, home: w.home }).landing, null);
  const file = join(w.main, ".orbit", "config.json");
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), landing: { authority: "lander" } }));
  assert.match(yoloRules(autonomy(w.main, { env: w.env, home: w.home })), /apply ready-to-land/);
});

test("the lander rule says to push nothing after the pin", () => {
  // Batch b-358866745199: a task-file record pushed 21 seconds after the pin. The rule, where an agent reads it, says the pin
  // is the last thing it does; the lander's settle tick is what holds a harness that runs no plugin hook.
  const root = join(import.meta.dirname, "..");
  const flat = (file) => readFileSync(join(root, file), "utf8").replace(/\n\s*/g, " ");
  const rule4 = yoloRules({ migrations: "none", since: "2026-10-06", landing: "lander" }).split("\n").find((l) => l.startsWith("4. Landing."));
  const sentence = "The pin is the last thing you do: push every commit, the task-file record included, before `ready-to-land: <sha>`, and push nothing after it unless the lander comments.";
  assert.ok(rule4.includes(sentence), "yolo rule 4 under lander");
  assert.ok(flat("chain/briefs/AGENT.md").includes(sentence), "the agent brief's lander bullet");
});

test("the event log: one JSON line per event, never throws", (t) => {
  const w = yoloWorld(t);
  const o = { env: w.env, home: w.home, now: new Date("2026-10-06T01:02:03.000Z") };
  logEvent("fixture", "refused", { rule: "no-verify" }, o);
  logEvent("fixture", "session", { session: "S1" }, o);
  assert.deepEqual(readLog("fixture", o), [
    { at: "2026-10-06T01:02:03.000Z", event: "refused", rule: "no-verify" },
    { at: "2026-10-06T01:02:03.000Z", event: "session", session: "S1" },
  ]);
  assert.doesNotThrow(() => logEvent("fixture", "x", {}, { env: { XDG_CONFIG_HOME: "/dev/null/nope" }, home: w.home }));
});


test("autonomy: the launcher role resolves independently of yolo and never changes permission flags", (t) => {
  const w = yoloWorld(t);
  for (const on of [false, true]) {
    if (on) w.on();
    for (const [value, role] of [["scoping", "scoping"], [undefined, "execute"], ["Scoping", "execute"], ["unknown", "execute"]]) {
      const opts = { env: { ...w.env, ORBIT_SESSION_ROLE: value }, home: w.home };
      assert.equal(autonomy(w.main, opts).role, role);
      assert.equal(autonomy(w.main, opts).yolo, on);
      assert.deepEqual(launchFlags("claude", w.main, opts), on ? ["--dangerously-skip-permissions"] : []);
      assert.deepEqual(launchFlags("codex", w.main, opts), on ? ["--dangerously-bypass-approvals-and-sandbox"] : []);
    }
  }
  assert.deepEqual(autonomy(w.home, { env: { ...w.env, ORBIT_SESSION_ROLE: "scoping" } }), { yolo: false, role: "scoping" });
});

test("yolo rule 4 says so when the lander is stopped", (t) => {
  const rule4 = (o) => yoloRules({ migrations: "none", since: "2026-10-06", landing: "lander", ...o }).split("\n").find((l) => l.startsWith("4. Landing."));
  const stopped = rule4({ lander: "stopped" });
  assert.match(stopped, /apply ready-to-land/);
  assert.match(stopped, /Never `gh pr merge`/);
  assert.doesNotMatch(stopped, /so nobody waits on it/);
  assert.match(stopped, /no lander is running on this machine/);
  assert.match(stopped, /final message must say the pull request waits for the operator to start one/);
  for (const same of ["running", "absent", "unavailable", undefined]) assert.equal(rule4({ lander: same }), rule4({}), `lander ${same}`);
  assert.equal(rule4({ lander: "stopped", landing: null }), yoloRules({ migrations: "none", since: "2026-10-06" }).split("\n").find((l) => l.startsWith("4. Landing.")));

  // from local state: the session hook's rules follow lander.json and STOP
  const w = yoloWorld(t); w.on();
  const file = join(w.main, ".orbit", "config.json");
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), landing: { authority: "lander" } }));
  const land = join(w.main, ".orbit", "land");
  const hook = () => {
    const r = spawnExited(process.execPath, [join(import.meta.dirname, "..", "plugin", "hooks", "yolo-session.mjs")], { input: JSON.stringify({ cwd: w.main }), encoding: "utf8", env: { ...hermeticEnv(), ...w.env } });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
  };
  assert.match(hook(), /so nobody waits on it/, "no local state");
  mkdirSync(land, { recursive: true });
  writeFileSync(join(land, "lander.json"), JSON.stringify({ pid: null, ended: "2026-11-11T00:01:00.000Z", ended_by: "stop" }));
  assert.match(hook(), /no lander is running on this machine/, "ended");
  rmSync(join(land, "lander.json"));
  writeFileSync(join(land, "STOP"), "2026-11-11T00:01:00.000Z\n");
  assert.match(hook(), /no lander is running on this machine/, "STOP alone");
  rmSync(join(land, "STOP"));
  writeFileSync(join(land, "lander.json"), "{not json");
  assert.match(hook(), /so nobody waits on it/, "unreadable state is not claimed stopped");
});
