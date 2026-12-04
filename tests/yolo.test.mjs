import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { yoloWorld } from "./helpers/yolo.mjs";
import { autonomy, switchFile, yoloRules } from "../plugin/lib/autonomy.mjs";
import { HOWTO } from "../plugin/lib/yolo-asks.mjs";
import { readLog } from "../plugin/lib/yolo-log.mjs";
import { CLAUSE, status, switchOff, switchOn } from "../lib/yolo.mjs";
import { adoptFixture, withoutOrbitEnv } from "./helpers/ops-fixture.mjs";
import { hermeticEnv } from "./helpers/hermetic-env.mjs";
import { spawnExited } from './helpers/child-status.mjs';

const ORBIT = join(import.meta.dirname, "..", "bin", "orbit");
const opts = (w, extra = {}) => ({ env: w.env, home: w.home, now: new Date("2026-10-06T09:00:00.000Z"), installed: () => false, ...extra });
const nameOf = (w) => w.name();

test("orbit yolo on: switches on, warns when the rules file lacks the clause, logs it", (t) => {
  const w = yoloWorld(t);
  const r = switchOn(w.main, opts(w));
  assert.equal(r.ok, true);
  assert.match(r.message, /yolo on for .* \(migrations: destructive-staging\)/);
  assert.ok(r.warning.includes(CLAUSE), "no clause yet: the warning carries it");
  assert.deepEqual(JSON.parse(readFileSync(switchFile(w.env, w.home), "utf8")), { [w.main]: { since: "2026-10-06T09:00:00.000Z" } });
  assert.equal(autonomy(w.main, { env: w.env, home: w.home }).yolo, true);
  assert.deepEqual(readLog(nameOf(w), { env: w.env, home: w.home }).map((e) => e.event), ["on"]);
  writeFileSync(join(w.main, "AGENTS.md"), `# Rules\n\n${CLAUSE}\n`);
  assert.equal(switchOn(w.main, opts(w)).warning, null, "clause present: no warning");
});

test("orbit yolo on refuses: no allowance, the installed copy, not adopted, outside git", (t) => {
  const none = yoloWorld(t, { yolo: null });
  assert.match(switchOn(none.main, opts(none)).message, /does not allow yolo: add "yolo"/);
  const w = yoloWorld(t);
  assert.match(switchOn(w.main, opts(w, { installed: () => true })).message, /installed copy of Orbit/);
  spawnSync("git", ["-C", w.main, "rm", "-q", ".orbit/config.json"]);
  assert.match(switchOn(w.main, opts(w)).message, /has not adopted Orbit/);
  assert.match(switchOn(w.home, opts(w)).message, /not inside a git repository/);
  assert.equal(switchOn(w.home, opts(w)).ok, false);
});

test("orbit yolo off and status", (t) => {
  const w = yoloWorld(t);
  assert.equal(status(w.main, opts(w)), "off (allowed here) · migration policy: destructive-staging (not enforced)");
  switchOn(w.main, opts(w));
  assert.equal(status(w.main, opts(w)), "on since 2026-10-06T09:00:00.000Z · unrestricted · migration policy: destructive-staging (not enforced)");
  assert.equal(switchOff(w.main, opts(w)).ok, true);
  assert.equal(autonomy(w.main, { env: w.env, home: w.home }).yolo, false);
  assert.deepEqual(readLog(nameOf(w), { env: w.env, home: w.home }).map((e) => e.event), ["on", "off"]);
  const none = yoloWorld(t, { yolo: null });
  assert.equal(status(none.main, opts(none)), "not allowed (no yolo block in .orbit/config.json)");
});

test("bin/orbit yolo: dispatches to lib/yolo.mjs", (t) => {
  const w = yoloWorld(t);
  const r = spawnExited("bash", [ORBIT, "yolo", "status", w.main], { encoding: "utf8", env: hermeticEnv({ ...w.env }) });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^off \(allowed here/);
  const bad = spawnExited("bash", [ORBIT, "yolo", "sideways"], { encoding: "utf8", env: hermeticEnv({ ...w.env }) });
  assert.equal(bad.status, 2);
});

test("bin/orbit yolo rules: prints nothing when off, the rules when on", (t) => {
  const w = yoloWorld(t);
  const run = () => spawnExited("bash", [ORBIT, "yolo", "rules", w.main], { encoding: "utf8", env: hermeticEnv({ ...w.env }) });
  const off = run();
  assert.equal(off.status, 0, off.stderr);
  assert.equal(off.stdout, "");
  w.on();
  const on = run();
  assert.equal(on.status, 0, on.stderr);
  assert.match(on.stdout, /^YOLO is on for this repository/);
});

test("the yolo landing rule watches checks once a minute, stopping at the first failure, and fixes two rounds, as the agent brief does", () => {
  const r = yoloRules({ migrations: "none", since: "2026-10-06" });
  assert.match(r, /gh pr checks <n> --watch --interval 60 --fail-fast/);
  assert.match(r, /up to two rounds/);
  assert.match(r, /Still red after two: leave the pull request open and route the task/);
  assert.doesNotMatch(r, /three rounds|after three/);
});


// EN-MW1S8FDF8MPS: instruction-content pins for rule 4, under either landing authority; not proof of agent compliance.
test("yolo rule 4 keeps two repair rounds and counts two CI recovery reruns apart, with the second on new evidence", () => {
  for (const o of [{}, { landing: "lander" }, { landing: "lander", lander: "stopped" }]) {
    const rule4 = yoloRules({ migrations: "none", since: "2026-10-06", ...o }).split("\n").find((l) => l.startsWith("4. Landing."));
    assert.match(rule4, /up to two rounds/);
    assert.doesNotMatch(rule4, /three rounds|after three/);
    assert.ok(rule4.includes("A CI recovery rerun is not a repair round"));
    assert.ok(rule4.includes("a separate CI recovery allowance of at most two reruns for the same work, across heads, agents and replacement pull requests, never a third"));
    assert.ok(rule4.includes("an uncertain diagnostic rerun included"));
    assert.ok(rule4.includes("a patch that fixes a defect is a repair round whatever it is labelled"));
    // No-test-verdict infrastructure: evidence first, a bounded wait, then the rerun.
    assert.ok(rule4.includes("Read the job evidence before reproducing locally: a failure with no test verdict (no runner, a service fault) waits for a recovery signal or one ten-minute backoff, then reruns."));
    // Changed signature alone, a local pass alone, and the same failure with nothing new.
    assert.ok(rule4.includes("A second rerun needs new evidence of a transient cause; a changed signature alone, or a local pass alone, is not that, and the same failure without new evidence goes to diagnosis, repair or routing."));
    assert.ok(rule4.includes("when the recovery history is unknown, do not rerun: route the task with the gap"));
    assert.ok(rule4.includes("record the request there first"));
    assert.ok(rule4.includes("`CI recovery: declined`"));
  }
});

test("yolo decision instructions require two rejected options and the PR decision section", () => {
  const format = "Alternatives: <option> (rejected: <reason>); <option> (rejected: <reason>)";
  for (const text of [yoloRules({ migrations: "none", since: "2026-10-13" }), HOWTO]) {
    assert.ok(text.includes(format), text);
    assert.match(text, /at least two/);
    assert.ok(text.includes("## Agent decisions"), text);
  }
});

// T-MWC1PDTW6O2T: a config newer than this Orbit, read past the way loadProject and the autonomy check read it.
const ahead = (w, router) => {
  const file = join(w.main, ".orbit", "config.json");
  const c = JSON.parse(readFileSync(file, "utf8"));
  writeFileSync(file, `${JSON.stringify({ ...c, yolo: {}, futureKey: true, router }, null, 2)}\n`);
};

test("orbit yolo on and status do not ask whether a path the config names exists", (t) => {
  const w = yoloWorld(t);
  const file = join(w.main, ".orbit", "config.json");
  const c = JSON.parse(readFileSync(file, "utf8"));
  writeFileSync(file, `${JSON.stringify({ ...c, yolo: {}, adapter: "missing/adapter.mjs" }, null, 2)}\n`);
  const on = switchOn(w.main, opts(w));
  assert.equal(on.ok, true, on.message);
  assert.match(status(w.main, opts(w)), /^on since /);
});

test("R1: orbit yolo on, off and status read past keys this Orbit does not know, naming them once", (t) => {
  const w = yoloWorld(t);
  ahead(w, { mode: "fixed", futureMember: 1 });
  const warned = [];
  const o = opts(w, { warn: (m) => warned.push(m) });
  const on = switchOn(w.main, o);
  assert.equal(on.ok, true, on.message);
  assert.equal(warned.length, 1);
  assert.match(warned[0], /ignoring futureKey, router\.futureMember, unknown to this Orbit/);
  warned.length = 0;
  assert.match(status(w.main, o), /^on since /);
  assert.equal(warned.length, 1);
  assert.equal(switchOff(w.main, o).ok, true);
  assert.match(status(w.main, opts(w, { warn: () => {} })), /^off \(allowed here/);
  const cli = spawnExited("bash", [ORBIT, "yolo", "status", w.main], { encoding: "utf8", env: hermeticEnv({ ...w.env }) });
  assert.equal(cli.status, 0, cli.stderr);
  assert.match(cli.stdout, /^off \(allowed here/);
  assert.equal(cli.stderr.match(/futureKey/g)?.length, 1, cli.stderr);
  assert.match(cli.stderr, /router\.futureMember/);
});

test("R2: a malformed known key still refuses orbit yolo on and status, naming it", (t) => {
  const w = yoloWorld(t);
  ahead(w, { mode: "sideways", futureMember: 1 });
  const o = opts(w, { warn: () => {} });
  const on = switchOn(w.main, o);
  assert.equal(on.ok, false);
  assert.match(on.message, /is invalid:[\s\S]*router\.mode/);
  assert.match(status(w.main, o), /^not allowed \([\s\S]*router\.mode/);
});


test("EN-MX8E8MBFNQLP: orbit yolo status --json reports state, limits and migration policy", (t) => {
  const w = yoloWorld(t);
  const run = (dir = w.main, args = ["--json", dir]) => {
    const r = spawnExited("bash", [ORBIT, "yolo", "status", ...args], {
      cwd: dir, encoding: "utf8", env: withoutOrbitEnv(hermeticEnv(w.env)),
    });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  const expected = (state, policy, since = null, reason = null) => ({
    state, since, reason, limits: "unrestricted", migrations: { policy, enforced: false },
  });
  for (const policy of ["none", "additive", "destructive-staging"]) {
    adoptFixture(w.main, { extra: { yolo: { migrations: policy } } });
    assert.deepEqual(run(), expected("off", policy));
    w.on();
    assert.deepEqual(run(), expected("on", policy, "2026-10-06T00:00:00.000Z"));
    switchOff(w.main, opts(w));
  }
  adoptFixture(w.main, { extra: { yolo: {} } });
  assert.deepEqual(run(w.main, ["--json"]), expected("off", "additive"), "default cwd and policy");
  assert.deepEqual(run(w.main, [w.main, "--json"]), expected("off", "additive"), "flag after dir");
  adoptFixture(w.main);
  assert.deepEqual(run(), expected("not-allowed", null, null, "no yolo block in .orbit/config.json"));
  const outside = run(w.home);
  assert.deepEqual(outside, expected("not-allowed", null, null, outside.reason));
  assert.match(outside.reason, /not inside a git repository/);
  writeFileSync(join(w.main, ".orbit", "config.json"), "{broken");
  const unreadable = run();
  assert.deepEqual(unreadable, expected("not-allowed", null, null, unreadable.reason));
  assert.match(unreadable.reason, /config.json/);
});
