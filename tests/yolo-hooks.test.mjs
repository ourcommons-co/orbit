import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { yoloWorld } from "./helpers/yolo.mjs";
import { readLog } from "../plugin/lib/yolo-log.mjs";
import { orbitStateDir } from "../plugin/lib/autonomy.mjs";
import { askingInProse, claimAsk, judgeAsk } from "../plugin/lib/yolo-asks.mjs";
import { hermeticEnv } from "./helpers/hermetic-env.mjs";
import { spawnExited } from './helpers/child-status.mjs';
import { keepCredential, sessionsFolder } from "../lib/morse/session.mjs";

const HOOKS = join(import.meta.dirname, "..", "plugin", "hooks");
// CI sets CI=true, which the ask guard reads as headless: the tests clear it and set it only where they mean to.
const runHook = (w, file, payload, env = {}) => spawnExited(process.execPath, [join(HOOKS, file)], { input: JSON.stringify(payload), encoding: "utf8", env: hermeticEnv({ ORBIT_HEADLESS: "", ORBIT_SESSION_ROLE: "", CI: "", ...w.env, ...env }) });
const nameOf = (w) => w.name();

test("yolo-session: the rules for every source in yolo, nothing when off", (t) => {
  const w = yoloWorld(t);
  assert.equal(runHook(w, "yolo-session.mjs", { hook_event_name: "SessionStart", source: "startup", cwd: w.main, session_id: "S1" }).stdout, "");
  w.on();
  for (const source of ["startup", "resume", "clear", "compact"]) {
    const r = runHook(w, "yolo-session.mjs", { hook_event_name: "SessionStart", source, cwd: w.main, session_id: "S1" });
    assert.equal(r.status, 0);
    const ctx = JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
    assert.match(ctx, /^YOLO is on for this repository/, source);
  }
  assert.equal(readLog(nameOf(w), { env: w.env, home: w.home }).filter((e) => e.event === "session").length, 4);
});

const q = (header, first = "Do it (Recommended)") => ({ question: "?", header, multiSelect: false, options: [{ label: first, description: "" }, { label: "Other way", description: "" }] });

test("judgeAsk: tags, the recommendation, the cap, headless", () => {
  assert.deepEqual(judgeAsk([q("premise")]), { allow: true, tags: ["premise"] });
  assert.deepEqual(judgeAsk([q("access", "Paste the token")]), { allow: true, tags: ["access"] }, "access needs no recommendation");
  assert.equal(judgeAsk([q("Approach")]).why, "untagged");
  assert.equal(judgeAsk([q("premise"), q("Scope")]).why, "untagged", "every question in the call is tagged");
  assert.equal(judgeAsk([q("rule-clash", "Push to main")]).why, "no-recommendation");
  assert.equal(judgeAsk([q("premise")], { asked: 2 }).why, "cap");
  assert.equal(judgeAsk([q("premise")], { headless: true }).why, "headless");
});

test("ask-guard: denies in yolo with the reason, allows a tagged ask twice, passes everything when off", (t) => {
  const w = yoloWorld(t);
  const ask = (questions, session = "S1", env = {}) => runHook(w, "ask-guard.mjs", { hook_event_name: "PreToolUse", tool_name: "AskUserQuestion", tool_input: { questions }, cwd: w.main, session_id: session }, env);
  assert.equal(ask([q("Approach")]).status, 0, "yolo off: asking is normal");
  w.on();
  const denied = ask([q("Approach")]);
  assert.equal(denied.status, 2);
  assert.match(denied.stderr, /Yolo: do not ask/);
  assert.equal(ask([q("premise")]).status, 0);
  assert.equal(ask([q("irreversible")]).status, 0);
  assert.equal(ask([q("premise")]).status, 2, "the third exception is over the cap");
  assert.equal(ask([q("premise")], "S2").status, 0, "the cap is per session");
  assert.equal(ask([q("access", "x")], "S3", { ORBIT_HEADLESS: "1" }).status, 2, "headless: always denied");
  const events = readLog(nameOf(w), { env: w.env, home: w.home }).map((e) => e.event);
  assert.deepEqual(events.filter((e) => e.startsWith("ask")), ["ask-denied", "ask-allowed", "ask-allowed", "ask-denied", "ask-allowed", "ask-denied"]);
});

test("ask-guard: switching yolo off mid-session lets questions through at once", (t) => {
  const w = yoloWorld(t); w.on();
  const ask = () => runHook(w, "ask-guard.mjs", { hook_event_name: "PreToolUse", tool_name: "AskUserQuestion", tool_input: { questions: [q("Approach")] }, cwd: w.main, session_id: "S1" });
  assert.equal(ask().status, 2);
  spawnSync("bash", [join(import.meta.dirname, "..", "bin", "orbit"), "yolo", "off", w.main], { env: hermeticEnv({ ...w.env }) });
  assert.equal(ask().status, 0);
});

test("claimAsk: counts up to the cap, then refuses without writing; unreadable state is null", (t) => {
  const w = yoloWorld(t);
  const opts = { env: w.env, home: w.home };
  assert.deepEqual(claimAsk("S1", opts), { claimed: true, count: 1 });
  assert.deepEqual(claimAsk("S1", opts), { claimed: true, count: 2 });
  assert.deepEqual(claimAsk("S1", opts), { claimed: false, count: 2 });
  assert.deepEqual(claimAsk("S2", opts), { claimed: true, count: 1 });
  writeFileSync(join(orbitStateDir(w.env, w.home), "yolo-asks.json"), "not json");
  assert.equal(claimAsk("S1", opts), null);
});

test("ask-guard: a corrupt count file denies a tagged ask (the cap fails closed)", (t) => {
  const w = yoloWorld(t); w.on();
  const dir = orbitStateDir(w.env, w.home);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "yolo-asks.json"), "not json");
  const r = runHook(w, "ask-guard.mjs", { hook_event_name: "PreToolUse", tool_name: "AskUserQuestion", tool_input: { questions: [q("premise")] }, cwd: w.main, session_id: "S1" });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /exception questions/);
  assert.equal(readLog(nameOf(w), { env: w.env, home: w.home }).find((e) => e.event === "ask-denied")["count-failed"], true);
});

test("ask-guard: the ask guard names orbit morse ask for an enrolled interactive session", (t) => {
  const w = yoloWorld(t); w.on();
  // The plugin enrolled the session at start and kept its credential by session id; the hook has no ORBIT_MORSE_TOKEN.
  keepCredential("S1", { dir: join(w.home, "morse"), token: "tok", address: "claude:S1" }, w.home);
  const ask = (session) => runHook(w, "ask-guard.mjs", { hook_event_name: "PreToolUse", tool_name: "AskUserQuestion", tool_input: { questions: [q("Approach")] }, cwd: w.main, session_id: session }, { ORBIT_MORSE_TOKEN: "" });
  const enrolled = ask("S1");
  assert.equal(enrolled.status, 2);
  assert.match(enrolled.stderr, /Yolo: do not ask/);
  assert.match(enrolled.stderr, /orbit morse ask/);
  const unenrolled = ask("S2");
  assert.equal(unenrolled.status, 2);
  assert.match(unenrolled.stderr, /Yolo: do not ask/);
  assert.doesNotMatch(unenrolled.stderr, /morse/i, "an unenrolled session's message is unchanged");
  writeFileSync(join(sessionsFolder(w.home), "S3.json"), "not json");
  assert.doesNotMatch(ask("S3").stderr, /morse/i, "an unreadable kept credential is no enrollment");
});

test("askingInProse: a final permission question, unless tagged", () => {
  for (const s of ["Done the refactor.\n\nShould I go ahead and merge it?", "Want me to open the PR?", "Which option would you prefer: A or B?", "I can also add tests. Let me know if you want that."]) {
    assert.equal(askingInProse(s), true, s);
  }
  for (const s of ["Merged #12. result: done", "[access] I need the staging token: where is it kept?", "Why did it fail? The lock was stale; fixed and merged.\n\nAll checks green.", ""]) {
    assert.equal(askingInProse(s), false, s);
  }
});

test("stop-guard: blocks one prose question in yolo, never twice, never outside yolo", (t) => {
  const w = yoloWorld(t);
  const dir = mkdtempSync(join(tmpdir(), "orbit-stop-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const transcript = join(dir, "t.jsonl");
  writeFileSync(transcript, [
    JSON.stringify({ type: "user", message: { content: "go" } }),
    JSON.stringify({ type: "assistant", message: { content: [{ type: "text", text: "Tests pass. Should I merge it?" }] } }),
  ].join("\n"));
  const stop = (extra = {}) => runHook(w, "stop-guard.mjs", { hook_event_name: "Stop", cwd: w.main, session_id: "S1", transcript_path: transcript, stop_hook_active: false, ...extra });
  assert.equal(stop().stdout, "", "off: nothing");
  w.on();
  const r = stop();
  assert.equal(r.status, 0);
  assert.equal(JSON.parse(r.stdout).decision, "block");
  assert.match(JSON.parse(r.stdout).reason, /Yolo: do not ask/);
  assert.equal(stop({ stop_hook_active: true }).stdout, "", "a second stop goes through");
  assert.equal(stop({ last_assistant_message: "Merged #4." }).stdout, "", "a field in the payload wins over the transcript");
});


test("scoping hooks: ordinary questions remain uncapped and every verdict logs its role", t => {
  const w = yoloWorld(t); w.on();
  const payload = { cwd: w.main, session_id: "scope", tool_input: { questions: [q("Scope", "Small") ] } };
  for (let n = 0; n < 4; n++) {
    const r = runHook(w, "ask-guard.mjs", payload, { ORBIT_SESSION_ROLE: "scoping" });
    assert.equal(r.status, 0, r.stderr);
  }
  const r = runHook(w, "stop-guard.mjs", { ...payload, last_assistant_message: "Which scope would you prefer?" }, { ORBIT_SESSION_ROLE: "scoping" });
  assert.equal(r.stdout, "");
  const events = readLog(nameOf(w), { env: w.env, home: w.home });
  assert.equal(events.filter(e => e.event === "ask-allowed").length, 4);
  assert.ok(events.every(e => e.role === "scoping"));
  assert.equal(events.at(-1).event, "stop-allowed");
  assert.deepEqual(claimAsk("scope", { env: w.env, home: w.home }), { claimed: true, count: 1 }, "scoping does not consume execute exceptions");
});

test("scoping session context asks for operator decisions while retaining the landing and never rules", t => {
  const w = yoloWorld(t); w.on();
  const payload = { cwd: w.main, session_id: "scope", source: "startup" };
  const context = role => JSON.parse(runHook(w, "yolo-session.mjs", payload, { ORBIT_SESSION_ROLE: role }).stdout).hookSpecificOutput.additionalContext;
  const scope = context("scoping"), execute = context("");
  for (const word of ["premise", "scope", "acceptance", "priority", "trade-offs", "recommendation first", "implementation detail", "Operator decision (YYYY-MM-DD)"]) assert.ok(scope.includes(word), word);
  assert.equal(scope.slice(scope.indexOf("3. Missing")), execute.slice(execute.indexOf("3. Missing")), "rules 3-8 stay identical");
  assert.equal(readLog(nameOf(w), { env: w.env, home: w.home })[0].role, "scoping");
});

test("headless denial wins over scoping for tool and prose questions, including tagged prose", t => {
  const w = yoloWorld(t); w.on();
  for (const role of ["scoping", "execute"]) for (const headless of [{ ORBIT_HEADLESS: "1" }, { CI: "true" }]) {
    const env = { ORBIT_SESSION_ROLE: role, ...headless }, payload = { cwd: w.main, session_id: "headless" };
    const ask = runHook(w, "ask-guard.mjs", { ...payload, tool_input: { questions: [q("Scope")] } }, env);
    assert.equal(ask.status, 2);
    assert.match(ask.stderr, /headless/);
    for (const text of ["Which scope?", "[access] Where is the token?"]) {
      const stop = runHook(w, "stop-guard.mjs", { ...payload, last_assistant_message: text }, env);
      assert.equal(JSON.parse(stop.stdout).decision, "block");
      assert.match(JSON.parse(stop.stdout).reason, /headless/);
    }
  }
  assert.ok(readLog(nameOf(w), { env: w.env, home: w.home }).every(e => ["scoping", "execute"].includes(e.role)));
});

test("minting found work does not promote an execute session to scoping", t => {
  const w = yoloWorld(t); w.on();
  const minted = spawnExited(process.execPath, [join(HOOKS, "..", "..", "ops", "backlog_cli.mjs"), "new", "Found work"], { cwd: w.main, env: hermeticEnv({ ...w.env, ORBIT_SESSION_ROLE: "execute" }), encoding: "utf8" });
  assert.equal(minted.status, 0, minted.stderr);
  const payload = { cwd: w.main, session_id: "execution", tool_input: { questions: [q("Scope")] } };
  assert.equal(runHook(w, "ask-guard.mjs", payload).status, 2);
  assert.equal(JSON.parse(runHook(w, "stop-guard.mjs", { ...payload, last_assistant_message: "Which scope?" }).stdout).decision, "block");
  for (let n = 0; n < 2; n++) assert.equal(runHook(w, "ask-guard.mjs", { ...payload, tool_input: { questions: [q("premise")] } }).status, 0);
  assert.equal(runHook(w, "ask-guard.mjs", { ...payload, tool_input: { questions: [q("premise")] } }).status, 2);
  assert.ok(readLog(nameOf(w), { env: w.env, home: w.home }).every(e => e.role === "execute"));
});
