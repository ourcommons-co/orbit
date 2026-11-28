// Headroom (chain/headroom.mjs): one reading per shared resource a machine's agents draw on, each null with a reason
// when it cannot be read, and the pre-flight's verdict on them. Every read goes through an injected reader, so this
// runs the same on macOS and Linux.
import { spawnSync } from "node:child_process";
import { adoptFixture, withoutOrbitEnv } from "./helpers/ops-fixture.mjs";
import { hermeticEnv } from "./helpers/hermetic-env.mjs";
import { hermeticGit } from "./helpers/hermetic-git.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ACTIONS_MAX_AGE, CI_MAX_AGE, CI_TTL, DEFAULT_THRESHOLDS, machineReaders, meteredCaveat, modelAdvice, readActions, readGpu, readCodex, judgeHeadroom, readCi, readClaude, readCpu, readGithub, readHeadroom, readMemory, readProcesses, readSessions, thresholdsFrom, headroomLine } from "../chain/headroom.mjs";
import { spawnExited } from './helpers/child-status.mjs';

const AT = Date.parse("2026-10-06T12:00:00Z");
const ok = (stdout) => ({ code: 0, stdout, stderr: "" });
const fail = (stderr) => ({ code: 1, stdout: "", stderr });
const VM_STAT = "Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages free:                               10000.\nPages active:                            200000.\nPages inactive:                          150000.\nPages speculative:                         5000.\nPages purgeable:                           2500.\n";
const MEMINFO = (avail, total = 16_000_000) => `MemTotal:       ${total} kB\nMemFree:          500000 kB\nMemAvailable:   ${avail} kB\n`;

/** A full set of readings, every resource readable and comfortable. */
const fine = () => ({
  at: AT,
  memory: { level: 1, name: "normal", reclaimable_pages: 157500, page_size: 16384, source: "kern.memorystatus_vm_pressure_level" },
  cpu_idle_pct: 60,
  gpu: { utilization_pct: 20 },
  processes: { count: 600, limit: 2666 },
  sessions: { count: 2, stale: 0, source: "registry" },
  github: { remaining: 4900, limit: 5000, reset: "2026-10-06T12:30:00Z" },
  actions: { net: 61, budget: 100, pct: 61, blocked: false, resets_at: "2026-11-01T00:00:00Z" },
  claude: { windows: [{ label: "5h", pct: 10, resets_at: "2026-10-06T14:00:00Z" }, { label: "7d", pct: 30, resets_at: "2026-10-09T10:00:00Z" }] },
  codex: { windows: [{ label: "5h", pct: 20, resets_at: "2026-10-06T14:00:00Z" }] },
  ci: { queued: 0, in_progress: 1 },
});
const codes = (list) => list.map((x) => x.code);

test("memory: macOS's pressure level and reclaimable pages; Linux's level from MemAvailable over MemTotal; null with a reason otherwise", () => {
  const mac = (level) => (cmd, args) => (cmd === "sysctl" ? ok(`${level}\n`) : args?.[0] === undefined && cmd === "vm_stat" ? ok(VM_STAT) : ok(VM_STAT));
  assert.deepEqual(readMemory({ platform: "darwin", sh: mac(1) }), { level: 1, name: "normal", reclaimable_pages: 157500, page_size: 16384, source: "kern.memorystatus_vm_pressure_level" });
  assert.equal(readMemory({ platform: "darwin", sh: mac(2) }).name, "warn");
  assert.equal(readMemory({ platform: "darwin", sh: mac(4) }).name, "critical");
  assert.deepEqual(readMemory({ platform: "darwin", sh: () => fail("unknown oid") }), { value: null, reason: "sysctl kern.memorystatus_vm_pressure_level: unknown oid" });
  assert.equal(readMemory({ platform: "darwin", sh: mac(7) }).value, null, "a level the kernel does not define is unreadable, not a guess");
  const linux = (avail) => readMemory({ platform: "linux", readFile: () => MEMINFO(avail) });
  assert.deepEqual([linux(8_000_000).level, linux(2_400_000).level, linux(1_000_000).level], [1, 2, 4], "50%, 15% and 6% available");
  assert.equal(linux(8_000_000).available_pct, 50);
  assert.equal(readMemory({ platform: "linux", readFile: () => { throw new Error("ENOENT"); } }).reason, "/proc/meminfo: ENOENT");
  assert.equal(readMemory({ platform: "linux", readFile: () => "MemTotal: 1 kB\n" }).value, null);
  assert.equal(readMemory({ platform: "win32" }).reason, "no memory reading on win32");
});

test("cpu: the idle share over a short sample; processes: the user's count against the per-user limit", async () => {
  let n = 0;
  const times = () => (n++ === 0 ? [{ times: { user: 100, nice: 0, sys: 100, idle: 800, irq: 0 } }] : [{ times: { user: 150, nice: 0, sys: 150, idle: 900, irq: 0 } }]);
  assert.equal(await readCpu({ cpuTimes: times, sampleMs: 1 }), 50);
  assert.deepEqual(await readCpu({ cpuTimes: () => [], sampleMs: 1 }), { value: null, reason: "no CPU times" });
  const sh = (cmd) => (cmd === "ps" ? ok("1\n2\n3\n") : ok("2666\n"));
  assert.deepEqual(readProcesses({ platform: "darwin", sh, uid: 501 }), { count: 3, limit: 2666 });
  assert.deepEqual(readProcesses({ platform: "linux", sh, uid: 1000, readFile: () => "Limit                     Soft Limit           Hard Limit           Units\nMax processes             63000                63000                processes\n" }), { count: 3, limit: 63000 });
  assert.deepEqual(readProcesses({ platform: "linux", sh, uid: 1000, readFile: () => "Max processes             unlimited            unlimited            processes\n" }), { count: 3, limit: null });
  assert.equal(readProcesses({ platform: "darwin", sh: () => fail("ps: no"), uid: 501 }).value, null);
  assert.equal(readProcesses({ platform: "darwin", sh: (cmd) => (cmd === "ps" ? ok("1\n") : fail("bad")), uid: 501 }).reason, "sysctl kern.maxprocperuid: bad");
});

test("github and claude: through the readers ops/tokens.mjs keeps; ci: gh run list, cached a minute", async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "headroom-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const gh = path.join(dir, "tokens-gh.json");
  writeFileSync(gh, JSON.stringify({ at: AT - 1000, rate_limit: { resources: { core: { limit: 5000, remaining: 4000, reset: 1791298800 } } }, login: "x", actions: null, error: null }));
  assert.deepEqual(await readGithub({ cacheFile: gh, now: AT }), { remaining: 4000, limit: 5000, reset: "2026-10-06T15:00:00Z" });
  writeFileSync(gh, JSON.stringify({ at: AT - 1000, rate_limit: null, error: "gh not found" }));
  assert.deepEqual(await readGithub({ cacheFile: gh, now: AT }), { value: null, reason: "GitHub: gh not found" });
  assert.equal((await readGithub({ cacheFile: path.join(dir, "none.json"), now: AT, cachedOnly: true })).reason, "GitHub: not read yet (the pane reads only the cache)");

  const rl = path.join(dir, "claude-rate-limits.json");
  writeFileSync(rl, JSON.stringify({ at: AT, rate_limits: { five_hour: { used_percentage: 42, resets_at: 1791306000 }, seven_day: { used_percentage: 81, resets_at: "2026-10-09T10:00:00Z" } } }));
  assert.deepEqual(readClaude({ file: rl, now: AT }), { windows: [{ label: "5h", pct: 42, resets_at: "2026-10-06T17:00:00Z" }, { label: "7d", pct: 81, resets_at: "2026-10-09T10:00:00Z" }] });
  assert.equal(readClaude({ file: path.join(dir, "none.json"), now: AT }).reason, "Claude: no account or status-line rate-limit reading");

  const cache = path.join(dir, "ci.json");
  let calls = 0;
  const runs = (cmd, args) => { calls++; assert.deepEqual([cmd, ...args.slice(0, 2)], ["gh", "run", "list"]); return ok(JSON.stringify([{ status: "queued" }, { status: "in_progress" }, { status: "in_progress" }, { status: "completed" }, { status: "waiting" }])); };
  assert.deepEqual(await readCi({ cacheFile: cache, sh: runs, main: dir, now: AT }), { queued: 2, in_progress: 2 });
  assert.deepEqual(await readCi({ cacheFile: cache, sh: runs, main: dir, now: AT + 30_000 }), { queued: 2, in_progress: 2 });
  assert.equal(calls, 1, "a second read within the minute uses the cache");
  await readCi({ cacheFile: cache, sh: runs, main: dir, now: AT + 61_000 });
  assert.equal(calls, 2, "a minute later it asks again");
  assert.equal((await readCi({ cacheFile: path.join(dir, "ci2.json"), sh: () => fail("HTTP 502"), main: dir, now: AT })).reason, "CI: gh run list: HTTP 502");
  assert.equal((await readCi({ cacheFile: path.join(dir, "ci3.json"), sh: runs, main: dir, now: AT, cachedOnly: true })).reason, "CI: not read yet (the pane reads only the cache)");
});

test("R1: a cached CI reading two hours old reads stale, not busy, and the pane shows its age", async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "headroom-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cache = path.join(dir, "ci.json"), busy = { queued: 3, in_progress: 2 };
  const never = () => assert.fail("cachedOnly never runs gh");
  writeFileSync(cache, JSON.stringify({ at: AT - 2 * 3600_000, reading: busy }));
  const stale = await readCi({ cacheFile: cache, sh: never, main: dir, now: AT, cachedOnly: true });
  assert.equal(stale.value, null);
  assert.equal(stale.stale_ms, 2 * 3600_000);
  assert.equal(stale.reason, "CI: the cached reading is 2h old, over the 10m bound (the pane reads only the cache)");
  const r = { ...fine(), at: AT, ci: stale };
  assert.ok(!judgeHeadroom(r).warn.some(w => w.code === "headroom-ci"), "a stale reading is unknown, never headroom-ci");
  assert.match(headroomLine(r, DEFAULT_THRESHOLDS, { compact: true }), / · CI stale 2h$/);
  assert.match(headroomLine(r, DEFAULT_THRESHOLDS), / · CI stale 2h$/);
  // Inside the bound the cached reading still counts, past the sixty-second refresh.
  assert.ok(CI_MAX_AGE > CI_TTL);
  writeFileSync(cache, JSON.stringify({ at: AT - CI_MAX_AGE + 1000, reading: busy }));
  assert.deepEqual(await readCi({ cacheFile: cache, sh: never, main: dir, now: AT, cachedOnly: true }), busy);
  // Without cachedOnly a stale cache is refreshed by gh, as before.
  writeFileSync(cache, JSON.stringify({ at: AT - 2 * 3600_000, reading: busy }));
  assert.deepEqual(await readCi({ cacheFile: cache, sh: () => ok("[]"), main: dir, now: AT }), { queued: 0, in_progress: 0 });
});

test("R1: a malformed or timeless CI cache reads unknown under cachedOnly, never its reading", async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "headroom-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cache = path.join(dir, "ci.json"), never = () => assert.fail("cachedOnly never runs gh");
  writeFileSync(cache, "{not json");
  assert.equal((await readCi({ cacheFile: cache, sh: never, main: dir, now: AT, cachedOnly: true })).reason, "CI: not read yet (the pane reads only the cache)");
  writeFileSync(cache, JSON.stringify({ reading: { queued: 9, in_progress: 9 } }));
  assert.equal((await readCi({ cacheFile: cache, sh: never, main: dir, now: AT, cachedOnly: true })).reason, "CI: not read yet (the pane reads only the cache)");
});

test("readHeadroom: every resource through its reader, a reader that throws reads null with why", async () => {
  const r = await readHeadroom({ at: AT, readers: {
    memory: () => fine().memory, cpu: () => 60, gpu: () => fine().gpu, processes: () => fine().processes, sessions: () => fine().sessions, github: async () => fine().github, actions: () => fine().actions,
    claude: () => fine().claude, codex: () => fine().codex, ci: async () => { throw new Error("boom"); } } });
  assert.deepEqual(Object.keys(r), ["at", "memory", "cpu_idle_pct", "gpu", "processes", "sessions", "github", "actions", "claude", "codex", "ci"]);
  assert.deepEqual(r.ci, { value: null, reason: "ci: boom" });
  assert.equal(r.at, AT);
});

test("judgeHeadroom: each threshold at, above and below; a null reading warns headroom-unknown and never blocks", () => {
  const T = DEFAULT_THRESHOLDS;
  assert.deepEqual(T, { claudeBlockPct: 100, codexBlockPct: 100, claudeWarnPct: 80, codexWarnPct: 80, processesBlockPct: 50, cpuIdleWarnPct: 10, githubWarnPct: 20, gpuWarnPct: 90, macosConcurrency: 5, ciWarnRuns: 4, sessionsHoldCount: 5, sessionsIdleMinutes: 10, actionsWarnPct: 80, actionsBlock: true });
  assert.deepEqual(judgeHeadroom(fine(), T), { block: [], warn: [] });
  const with_ = (change) => judgeHeadroom({ ...fine(), ...change }, T);
  const verdict = (change) => { const v = with_(change); return [codes(v.block), codes(v.warn)]; };

  // memory: level 4 blocks, 2 warns, 1 is fine
  assert.deepEqual(verdict({ memory: { ...fine().memory, level: 4, name: "critical" } }), [["headroom-memory"], []]);
  assert.deepEqual(verdict({ memory: { ...fine().memory, level: 2, name: "warn" } }), [[], ["headroom-memory"]]);
  // claude: block at 100 with the reset ahead; at 100 with the reset passed, only a warn; warn at 80, not at 79
  const claude = (pct, resets_at = "2026-10-06T14:00:00Z") => ({ claude: { windows: [{ label: "5h", pct, resets_at }] } });
  assert.deepEqual(verdict(claude(100)), [["headroom-quota"], []]);
  assert.deepEqual(verdict(claude(101)), [["headroom-quota"], []]);
  assert.deepEqual(verdict(claude(100, "2026-10-06T11:00:00Z")), [[], ["headroom-quota"]], "the window has reset since the reading");
  assert.deepEqual(verdict(claude(80)), [[], ["headroom-quota"]]);
  assert.deepEqual(verdict(claude(79)), [[], []]);
  assert.deepEqual(verdict({ claude: { windows: [{ label: "5h", pct: null, resets_at: null }] } }), [[], []], "a window that reset since the reading has no share");
  // processes: block at half the limit
  assert.deepEqual(verdict({ processes: { count: 1333, limit: 2666 } }), [["headroom-processes"], []]);
  assert.deepEqual(verdict({ processes: { count: 1400, limit: 2666 } }), [["headroom-processes"], []]);
  assert.deepEqual(verdict({ processes: { count: 1332, limit: 2666 } }), [[], []]);
  assert.deepEqual(verdict({ processes: { count: 50000, limit: null } }), [[], []], "an unlimited limit is no limit");
  // cpu: warn below 10% idle
  assert.deepEqual(verdict({ cpu_idle_pct: 9 }), [[], ["headroom-cpu"]]);
  assert.deepEqual(verdict({ cpu_idle_pct: 10 }), [[], []]);
  assert.deepEqual(verdict({ cpu_idle_pct: 11 }), [[], []]);
  // github: warn below 20% remaining
  assert.deepEqual(verdict({ github: { remaining: 999, limit: 5000, reset: null } }), [[], ["headroom-github"]]);
  assert.deepEqual(verdict({ github: { remaining: 1000, limit: 5000, reset: null } }), [[], []]);
  assert.deepEqual(verdict({ github: { remaining: 1001, limit: 5000, reset: null } }), [[], []]);
  // ci: warn at 4 queued or running
  assert.deepEqual(verdict({ ci: { queued: 2, in_progress: 2 } }), [[], ["headroom-ci"]]);
  assert.deepEqual(verdict({ ci: { queued: 5, in_progress: 0 } }), [[], ["headroom-ci"]]);
  assert.deepEqual(verdict({ ci: { queued: 1, in_progress: 2 } }), [[], []]);
  // unreadable: a warn naming it, never a block
  const unknown = judgeHeadroom({ at: AT, memory: { value: null, reason: "m" }, cpu_idle_pct: { value: null, reason: "c" }, gpu: { value: null, reason: "u" }, processes: { value: null, reason: "p" },
    sessions: { value: null, reason: "s" }, github: { value: null, reason: "g" }, actions: { value: null, reason: "a" }, claude: { value: null, reason: "q" }, codex: { value: null, reason: "x" }, ci: { value: null, reason: "i" } }, T);
  assert.deepEqual(unknown.block, []);
  assert.deepEqual(unknown.warn.map((w) => [w.code, w.detail]), ["m", "c", "u", "p", "s", "g", "a", "q", "x", "i"].map((r) => ["headroom-unknown", r]));

  // a project's own thresholds
  const own = thresholdsFrom({ claudeBlockPct: 95, ciWarnRuns: 10 });
  assert.deepEqual([own.claudeBlockPct, own.ciWarnRuns, own.claudeWarnPct], [95, 10, 80]);
  assert.deepEqual(codes(judgeHeadroom({ ...fine(), ...claude(96) }, own).block), ["headroom-quota"]);
  assert.deepEqual(codes(judgeHeadroom({ ...fine(), ci: { queued: 5, in_progress: 0 } }, own).warn), []);
});

test("macOS concurrency: the key sets the CI warning; 6 queued jobs warn at the default 5 and not at 50", () => {
  const verdict = (own) => codes(judgeHeadroom({ ...fine(), ci: { queued: 6, in_progress: 0 } }, thresholdsFrom(own)).warn);
  assert.deepEqual(verdict(undefined), ["headroom-ci"], "the default stays the Free, Pro and Team value of five");
  assert.deepEqual(verdict({ macosConcurrency: 5 }), ["headroom-ci"]);
  assert.deepEqual(verdict({ macosConcurrency: 50 }), []);
  assert.equal(thresholdsFrom({ macosConcurrency: 50 }).ciWarnRuns, 49, "one under the limit, as four is under five");
});

test("macOS concurrency: an explicit ciWarnRuns wins, the smallest limit still has a warning, and a second pass changes nothing", () => {
  assert.equal(thresholdsFrom({ macosConcurrency: 50, ciWarnRuns: 3 }).ciWarnRuns, 3);
  assert.equal(thresholdsFrom({ macosConcurrency: 1 }).ciWarnRuns, 1, "never zero: an idle queue must not warn");
  assert.equal(thresholdsFrom(thresholdsFrom({ macosConcurrency: 50 })).ciWarnRuns, 49);
  assert.equal(thresholdsFrom(null).ciWarnRuns, 4);
});

test("sessions: Claude Code's per-process registry, counting only records whose pid is alive; unreadable is unknown, never zero", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "headroom-sessions-"));
  try {
    writeFileSync(path.join(dir, "100.json"), JSON.stringify({ pid: 100, sessionId: "a", kind: "interactive" }));
    writeFileSync(path.join(dir, "200.json"), JSON.stringify({ pid: 200, sessionId: "b", kind: "interactive" }));
    writeFileSync(path.join(dir, "300.json"), "{ not json");
    writeFileSync(path.join(dir, "400.json"), JSON.stringify({ sessionId: "no pid" }));
    writeFileSync(path.join(dir, "100.abc.key"), "secret");
    writeFileSync(path.join(dir, "notes.txt"), "ignored");
    const alive = (pid) => pid === 100;
    assert.deepEqual(readSessions({ dir, alive }), { count: 1, idle: 0, spare: 0, stale: 1, source: dir }, "one live record, one whose pid is gone; malformed and pidless records are ignored");
    assert.deepEqual(readSessions({ dir, alive: () => true }), { count: 2, idle: 0, spare: 0, stale: 0, source: dir });
    const missing = readSessions({ dir: path.join(dir, "none"), alive });
    assert.equal(missing.value, null); assert.match(missing.reason, /Claude sessions: .*none/);
    assert.deepEqual(readSessions({ dir, alive: () => { throw new Error("no kill"); } }), { count: 0, idle: 0, spare: 0, stale: 2, source: dir }, "a pid that cannot be probed counts as gone");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("sessions: the daemon spare is not a session", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "headroom-sessions-"));
  const now = Date.parse("2026-10-28T00:40:00Z");
  try {
    writeFileSync(path.join(dir, "100.json"), JSON.stringify({ pid: 100, sessionId: "a", kind: "interactive", status: "busy", statusUpdatedAt: now - 5_000 }));
    // the observed shape: registered when the operator opened the agent view, kept warm for the next new session
    writeFileSync(path.join(dir, "19902.json"), JSON.stringify({ pid: 19902, sessionId: "s", kind: "bg", spare: true, status: "idle", statusUpdatedAt: Date.parse("2026-10-28T00:31:48Z") }));
    const r = readSessions({ dir, alive: () => true, now });
    assert.equal(r.count, 1, "the spare sends no requests and is never a conversation");
    assert.equal(r.spare, 1);
    assert.equal(r.idle, 0, "a spare is reported as spare, not idle");
    assert.equal(readSessions({ dir, alive: (pid) => pid === 100, now }).spare, 0, "a spare whose pid is gone is stale, like any other record");
    writeFileSync(path.join(dir, "19902.json"), JSON.stringify({ pid: 19902, kind: "bg", spare: "yes", status: "busy" }));
    assert.equal(readSessions({ dir, alive: () => true, now }).count, 2, "only `spare: true` is a spare: anything else counts");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("sessions: a long-idle record is reported, not counted; unknown status counts", () => {
  const now = Date.parse("2026-10-28T12:00:00Z");
  const min = 60_000;
  const cases = [
    ["busy", { status: "busy", statusUpdatedAt: now - 60 * min }, "count"],
    ["idle for 2 minutes", { status: "idle", statusUpdatedAt: now - 2 * min }, "count"],
    ["idle for 30 minutes", { status: "idle", statusUpdatedAt: now - 30 * min }, "idle"],
    ["no status", { statusUpdatedAt: now - 30 * min }, "count"],
    ["idle, statusUpdatedAt not a number", { status: "idle", statusUpdatedAt: "2026-10-28T11:00:00Z" }, "count"],
    ["idle, no statusUpdatedAt", { status: "idle" }, "count"],
    ["idle, statusUpdatedAt in the future", { status: "idle", statusUpdatedAt: now + 30 * min }, "count"],
  ];
  for (const [name, fields, where] of cases) {
    const dir = mkdtempSync(path.join(tmpdir(), "headroom-sessions-"));
    try {
      writeFileSync(path.join(dir, "100.json"), JSON.stringify({ pid: 100, kind: "interactive", ...fields }));
      const r = readSessions({ dir, alive: () => true, now });
      assert.deepEqual({ count: r.count, idle: r.idle, spare: r.spare }, { count: where === "count" ? 1 : 0, idle: where === "idle" ? 1 : 0, spare: 0 }, name);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  const dir = mkdtempSync(path.join(tmpdir(), "headroom-sessions-"));
  try {
    writeFileSync(path.join(dir, "100.json"), JSON.stringify({ pid: 100, status: "idle", statusUpdatedAt: now - 30 * min }));
    assert.equal(readSessions({ dir, alive: () => true, now, idleMinutes: 60 }).count, 1, "a project's own idle threshold");
    assert.equal(readSessions({ dir, alive: () => true, now: now + 31 * min, idleMinutes: 60 }).idle, 1);
    writeFileSync(path.join(dir, "100.json"), JSON.stringify({ pid: 100, status: "busy", statusUpdatedAt: now }));
    assert.equal(readSessions({ dir, alive: () => true, now: now + 60 * min }).count, 1, "an idle tab that wakes counts again at the next reading");
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.match(headroomLine({ ...fine(), sessions: { count: 4, idle: 2, spare: 1, stale: 0, source: "registry" } }, DEFAULT_THRESHOLDS), / · sessions 4 \(2 idle, 1 spare\) · /, "the line shows the exclusions beside the count");
  assert.match(headroomLine({ ...fine(), sessions: { count: 5, idle: 2, spare: 1, stale: 0, source: "registry" } }, DEFAULT_THRESHOLDS, { compact: true }), / · sessions 5 \(2 idle, 1 spare\) · /,
    "the Ops PROGRAMS pane shows the count and its exclusions: it reads no occupancy, so the hold itself never shows there");
  assert.match(headroomLine({ ...fine(), sessions: { count: 5, idle: 0, spare: 0, stale: 0, source: "registry" } }, DEFAULT_THRESHOLDS, { compact: true }), / · sessions 5 · /);
});

test("headroom-sessions: five live Claude sessions hold a second lane, never the first; unknown holds nothing", () => {
  const T = DEFAULT_THRESHOLDS;
  const judge = (count, occupied) => codes(judgeHeadroom({ ...fine(), sessions: count === null ? { value: null, reason: "Claude sessions: none" } : { count, stale: 0, source: "registry" } }, T, { occupied }).warn);
  assert.deepEqual(judge(5, 0), [], "the first lane is never held by it");
  assert.deepEqual(judge(9, 0), []);
  assert.deepEqual(judge(5, 1), ["headroom-sessions"], "admitting a second lane at five live sessions");
  assert.deepEqual(judge(6, 2), ["headroom-sessions"]);
  assert.deepEqual(judge(4, 1), [], "under the knee");
  assert.deepEqual(judge(null, 1), ["headroom-unknown"], "an unknown count holds nothing, and is reported");
  assert.deepEqual(judge(5, undefined), [], "no occupancy given (the pre-flight, the CLI): no hold");
  const own = thresholdsFrom({ sessionsHoldCount: 3 });
  assert.deepEqual(codes(judgeHeadroom({ ...fine(), sessions: { count: 3, stale: 0, source: "registry" } }, own, { occupied: 1 }).warn), ["headroom-sessions"], "a project's own knee");
  const v = judgeHeadroom({ ...fine(), sessions: { count: 7, stale: 1, source: "registry" } }, T, { occupied: 1 });
  assert.deepEqual(v.block, [], "a warn, never a block: it refuses admission, not the operator's start");
  assert.match(v.warn[0].detail, /7 live Claude Code sessions/);
  assert.match(headroomLine({ ...fine(), sessions: { count: 7, stale: 0, source: "registry" } }, T), / · sessions 7 · /, "the line shows the count; the hold needs occupancy");
  assert.match(headroomLine({ ...fine(), sessions: { value: null, reason: "x" } }, T, { compact: true }), / · sessions \? · /);
});

test("headroomLine: one line for the BATCH pane, saying what is short", () => {
  assert.equal(headroomLine(fine(), DEFAULT_THRESHOLDS), "Headroom  ok · memory normal · cpu 60% idle · gpu 20% · processes 600/2666 · sessions 2 · GitHub 4900/5000 · Actions $61 of $100 · Claude 5h 10% 7d 30% · Codex 5h 20% · CI 1 running");
  assert.match(headroomLine({ ...fine(), memory: { ...fine().memory, level: 4, name: "critical" }, ci: { value: null, reason: "CI: not read yet" } }, DEFAULT_THRESHOLDS),
    /^Headroom  BLOCK headroom-memory · memory critical · .* · CI \?$/);
  // the pane's: states, not numbers, so a moving CPU figure does not republish it
  assert.equal(headroomLine(fine(), DEFAULT_THRESHOLDS, { compact: true }), "Headroom  ok · memory ok · cpu ok · gpu ok · processes ok · sessions 2 · GitHub ok · Actions ok · Claude ok · Codex ok · CI ok");
  assert.equal(headroomLine({ ...fine(), cpu_idle_pct: 61 }, DEFAULT_THRESHOLDS, { compact: true }), headroomLine(fine(), DEFAULT_THRESHOLDS, { compact: true }));
  assert.equal(headroomLine({ ...fine(), cpu_idle_pct: 3, github: { value: null, reason: "x" }, claude: { windows: [{ label: "7d", pct: 100, resets_at: "2026-10-09T10:00:00Z" }] } }, DEFAULT_THRESHOLDS, { compact: true }),
    "Headroom  BLOCK · memory ok · cpu warn 3% idle · gpu ok · processes ok · sessions 2 · GitHub ? · Actions ok · Claude BLOCK 7d 100% · Codex ok · CI ok");
});

test('Codex headroom reads account windows, including expired resets, through the TOKENS reader', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'headroom-codex-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cacheFile = path.join(dir, 'codex-plan-limits.json');
  writeFileSync(cacheFile, JSON.stringify({ at: AT, windows: [{ label: '5h', pct: 85, resets_at: AT + 3600000 }, { label: '7d', pct: 100, resets_at: AT - 1 }] }));
  assert.deepEqual(readCodex({ root: dir, cacheFile, now: AT }), { as_of: AT, windows: [
    { label: '5h', pct: 85, resets_at: '2026-10-06T13:00:00Z' }, { label: '7d', pct: null, resets_at: '2026-10-06T11:59:59Z' },
  ] });
});

for (const [claude, codex, prefer] of [[80, 20, 'codex'], [20, 80, 'claude'], [20, 30, null], [95, 85, 'codex'], [85, 95, 'claude'], [90, 90, null], [20, 100, 'claude'], [99.6, 20, 'codex']]) {
  test(`model steering: Claude ${claude}, Codex ${codex} prefers ${prefer} and blocks an exhausted provider`, () => {
    const window = pct => ({ windows: [{ label: '5h', pct, resets_at: '2026-10-06T14:00:00Z' }] });
    const r = { ...fine(), claude: window(claude), codex: window(codex) };
    const advice = modelAdvice(r);
    assert.equal(advice.prefer, prefer);
    assert.deepEqual(advice.codex, { pct: codex, resets_at: '2026-10-06T14:00:00Z' });
    assert.equal(judgeHeadroom(r).block.length, codex === 100 ? 1 : 0);
    if ((claude >= 80 && codex < 80) || (codex >= 80 && codex < 100 && claude < 80)) {
      assert.ok(judgeHeadroom(r).warn.some(w => w.code === 'headroom-quota' && w.detail.includes(`route new work to ${prefer === 'claude' ? 'Claude' : 'Codex'}`)));
    }
  });
}

test('model steering: highest window, thresholds, unknown and reset readings', () => {
  const r = fine();
  r.claude.windows[1].pct = 90;
  assert.deepEqual(modelAdvice(r).claude, { pct: 90, resets_at: '2026-10-09T10:00:00Z' });
  assert.equal(modelAdvice(r).prefer, 'codex');
  assert.equal(modelAdvice({ ...r, codex: { value: null } }).prefer, null, 'unknown is not spare capacity');
  assert.equal(modelAdvice(r, thresholdsFrom({ claudeWarnPct: 95 })).prefer, null);
  assert.equal(modelAdvice({ ...r, at: Date.parse('2026-10-10') }).prefer, null);
});

test('EN-MVHRENGU7JFE: meteredCaveat names the harness whose model rows name a provider, and nothing for one that selects none', () => {
  assert.equal(meteredCaveat('claude'), null);
  assert.match(meteredCaveat('codex'), /^Codex windows are the account's plan limits; a plan naming engine\.model_provider \(openai, deepseek, openrouter\) draws on that provider's account, which they do not cover/);
  assert.equal(meteredCaveat(null), null);
  assert.throws(() => meteredCaveat('other'), TypeError);
});

test('headroom --json exposes account readings and steering in an adopted scratch repository', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'headroom-cli-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const home = path.join(dir, 'home'), repo = path.join(dir, 'repo');
  mkdirSync(home); mkdirSync(repo);
  const env = { ...withoutOrbitEnv(), HOME: home, CODEX_HOME: path.join(home, '.codex'),
    CLAUDE_CONFIG_DIR: path.join(home, '.claude'), OPS_CODEX_SESSIONS: path.join(home, '.codex', 'sessions'), CHAIN_REPO_ROOT: repo };
  assert.equal(spawnExited('git', ['init', '-q', repo], { env }).status, 0); hermeticGit(repo);
  const config = adoptFixture(repo);
  config.chain.headroom = { processesBlockPct: 100, claudeWarnPct: 80, codexWarnPct: 80 };
  writeFileSync(path.join(repo, '.orbit', 'config.json'), JSON.stringify(config));
  const cache = path.join(home, '.cache', 'orbit'); mkdirSync(cache, { recursive: true });
  for (const [provider, pct] of [['claude', 85], ['codex', 30]]) {
    writeFileSync(path.join(cache, `${provider}-plan-limits.json`), JSON.stringify({ at: Date.now(), windows: [{ label: '5h', pct, resets_at: Date.now() + 3600000 }] }));
  }
  const r = spawnExited(process.execPath, [path.resolve('chain/headroom.mjs'), '--json', '--cached'], { cwd: repo, env, encoding: 'utf8' });
  const j = JSON.parse(r.stdout);
  assert.equal(r.status, j.block.length ? 1 : 0, r.stderr);
  assert.ok(j.block.every(b => ['headroom-memory', 'headroom-processes'].includes(b.code)), 'only actual machine pressure can block this scratch command');
  assert.equal(j.models.prefer, 'codex');
  assert.equal(j.readings.codex.windows[0].pct, 30);
  assert.ok(j.warn.some(w => w.code === 'headroom-quota' && /Codex/.test(w.detail)));
  const scoped = spawnSync(process.execPath, [path.resolve('chain/headroom.mjs'), '--json', '--cached', '--provider', 'codex'], { cwd: repo, env, encoding: 'utf8' });
  const lane = JSON.parse(scoped.stdout);
  assert.equal(lane.provider, 'codex');
  assert.equal(lane.models.prefer, null, 'this Codex lane already has room');
  assert.ok(!lane.warn.some(w => w.code === 'headroom-quota'));
  // EN-MVHRENGU7JFE: the Codex windows are the account's plan limits; a plan naming engine.model_provider draws on
  // that provider's account, which they do not cover. Claude selects no provider, so no caveat.
  assert.match(lane.caveat, /engine\.model_provider/); assert.match(lane.caveat, /plan limits|windows/i);
  assert.match(lane.caveat, /do not cover/);
  const text = spawnSync(process.execPath, [path.resolve('chain/headroom.mjs'), '--cached', '--provider', 'codex'], { cwd: repo, env, encoding: 'utf8' });
  assert.match(text.stdout, /^  NOTE  .*engine\.model_provider.*do not cover/m);
  const claude = spawnSync(process.execPath, [path.resolve('chain/headroom.mjs'), '--json', '--cached', '--provider', 'claude'], { cwd: repo, env, encoding: 'utf8' });
  assert.equal(JSON.parse(claude.stdout).caveat, null);
  assert.equal('caveat' in j, false, 'the account overview carries no lane caveat');
  const invalid = spawnExited(process.execPath, [path.resolve('chain/headroom.mjs'), '--provider', 'unknown'], { cwd: repo, env, encoding: 'utf8' });
  assert.equal(invalid.status, 2);

});

for (const provider of ['claude', 'codex']) {
  test(`a ${provider} lane ignores the other provider's quota warning and exhausted window`, () => {
    const other = provider === 'claude' ? 'codex' : 'claude';
    const r = { ...fine(), [other]: { windows: [{ label: '5h', pct: 100, resets_at: '2026-10-06T14:00:00Z' }] } };
    const scoped = judgeHeadroom(r, DEFAULT_THRESHOLDS, { provider });
    assert.deepEqual(scoped, { block: [], warn: [] });
    assert.equal(modelAdvice(r, DEFAULT_THRESHOLDS, { provider }).prefer, null);
    assert.doesNotMatch(headroomLine(r, DEFAULT_THRESHOLDS, { provider, compact: true }), /warn|BLOCK/);
    r[provider].windows[0].pct = 85;
    r[other].windows[0].pct = 20;
    const own = judgeHeadroom(r, DEFAULT_THRESHOLDS, { provider });
    assert.equal(own.warn.length, 1);
    assert.equal(own.warn[0].provider, provider);
    assert.equal(modelAdvice(r, DEFAULT_THRESHOLDS, { provider }).prefer, other);
    r[other] = { value: null, reason: 'other account unavailable' };
    assert.equal(judgeHeadroom(r, DEFAULT_THRESHOLDS, { provider }).warn.length, 1, 'unused account unavailability does not warn this lane');
  });
}

test('account overview tags each provider quota warning and blocks the selected exhausted provider', () => {
  const r = fine(); r.claude.windows[0].pct = 85; r.codex.windows[0].pct = 85;
  assert.deepEqual(judgeHeadroom(r).warn.map(w => w.provider), ['claude', 'codex']);
  r.claude.windows[0].pct = 100;
  assert.equal(judgeHeadroom(r, DEFAULT_THRESHOLDS, { provider: 'claude' }).block[0].provider, 'claude');
});


test('Codex quota block threshold, future reset and scoped provider', () => {
  const r = fine(); r.codex.windows = [{ label: 'weekly', pct: 95, resets_at: '2026-10-06T14:00:00Z' }];
  const t = thresholdsFrom({ codexBlockPct: 95 });
  assert.equal(judgeHeadroom(r, t, { provider: 'codex' }).block[0].provider, 'codex');
  assert.equal(judgeHeadroom(r, t, { provider: 'claude' }).block.length, 0);
  r.codex.windows[0].resets_at = '2026-10-06T00:00:00Z';
  assert.equal(judgeHeadroom(r, t, { provider: 'codex' }).block.length, 0);
});

test('GPU: macOS PerformanceStatistics and Linux multi-device CSV, with exact reader commands', () => {
  const mac = readGpu({ platform: 'darwin', sh: (cmd, args) => {
    assert.deepEqual([cmd, ...args], ['ioreg', '-r', '-d', '1', '-c', 'IOAccelerator']);
    return ok('"PerformanceStatistics" = {"Device Utilization %"=12,"Renderer Utilization %"=9}\n"PerformanceStatistics" = {"Device Utilization %"=91}');
  } });
  assert.equal(mac.utilization_pct, 91);
  assert.deepEqual(mac.devices, [{ utilization_pct: 12 }, { utilization_pct: 91 }]);
  const linux = readGpu({ platform: 'linux', sh: (cmd, args) => {
    assert.deepEqual([cmd, ...args], ['nvidia-smi', '--query-gpu=utilization.gpu,memory.used,memory.total', '--format=csv,noheader,nounits']);
    return ok('20, 512, 8192\n95, 1024.5, 16384\n');
  } });
  assert.equal(linux.utilization_pct, 95);
  assert.deepEqual(linux.devices[1], { utilization_pct: 95, memory_used_mib: 1024.5, memory_total_mib: 16384 });
  for (const platform of ['darwin', 'linux']) {
    assert.match(readGpu({ platform, sh: () => fail('ENOENT') }).reason, /ENOENT/);
    for (const stdout of ['', 'N/A, 5, 10', '101, 5, 10', '50, , 10', '50, 11, 10', '"Device Utilization %"=50', '"PerformanceStatistics" = {"Renderer Utilization %"=20}']) {
      const r = readGpu({ platform, sh: () => ok(stdout) });
      assert.equal(r.value, null, stdout);
      assert.match(r.reason, /unparseable/);
    }
  }
  assert.deepEqual(readGpu({ platform: 'win32' }), { value: null, reason: 'no GPU reading on win32' });
});

test('GPU warns at and above gpuWarnPct, never blocks, and unknown warns with its reason', () => {
  for (const threshold of [90, 75]) for (const pct of [threshold - 1, threshold, threshold + 1]) {
    const r = { ...fine(), gpu: { utilization_pct: pct } };
    const t = thresholdsFrom({ gpuWarnPct: threshold });
    assert.deepEqual(codes(judgeHeadroom(r, t).warn), pct >= threshold ? ['headroom-gpu'] : []);
    assert.deepEqual(judgeHeadroom(r, t).block, []);
    assert.match(headroomLine(r, t), new RegExp(`gpu ${pct}%`));
  }
  const r = { ...fine(), gpu: { value: null, reason: 'nvidia-smi missing' } };
  assert.deepEqual(judgeHeadroom(r).warn, [{ code: 'headroom-unknown', detail: 'nvidia-smi missing' }]);
});

// ── BF-MVWZRR37RAYF AC7: GitHub Actions spend ──

const BLOCKED = { net: 1002.98, budget: 100, pct: 1003, blocked: true, resets_at: "2026-11-01T00:00:00Z" };
const SPENT = "GitHub Actions budget spent: $1002.98 of $100, usage blocked; CI cannot run, so no unit can pass ci-ok";

test("actions: a blocked budget blocks the pre-flight, for any lane, unless the project's actionsBlock is false", () => {
  const v = judgeHeadroom({ ...fine(), actions: BLOCKED });
  assert.deepEqual(v.block, [{ code: "headroom-actions-budget", detail: SPENT }]);
  assert.deepEqual(v.warn, []);
  for (const provider of ["claude", "codex"]) assert.deepEqual(codes(judgeHeadroom({ ...fine(), actions: BLOCKED }, DEFAULT_THRESHOLDS, { provider }).block), ["headroom-actions-budget"]);
  const opted = judgeHeadroom({ ...fine(), actions: BLOCKED }, thresholdsFrom({ actionsBlock: false }));
  assert.deepEqual(opted.block, []);
  assert.deepEqual(opted.warn, [{ code: "headroom-actions-budget", detail: SPENT }], "opting out leaves a warning");
});

test("actions: at or above actionsWarnPct it warns; below, or with no budget, it is fine", () => {
  const at = (pct, t) => judgeHeadroom({ ...fine(), actions: { net: pct, budget: 100, pct, blocked: false, resets_at: "2026-11-01T00:00:00Z" } }, t);
  assert.deepEqual([at(80).block, codes(at(80).warn)], [[], ["headroom-actions-budget"]]);
  assert.equal(at(80).warn[0].detail, "GitHub Actions budget 80% used: $80 of $100, resets 2026-11-01T00:00:00Z");
  assert.deepEqual(codes(at(150).warn), ["headroom-actions-budget"], "over budget with usage still allowed warns, never blocks");
  assert.deepEqual(at(150).block, []);
  assert.deepEqual([at(79).block, at(79).warn], [[], []]);
  assert.deepEqual(codes(at(60, thresholdsFrom({ actionsWarnPct: 60 })).warn), ["headroom-actions-budget"]);
  assert.deepEqual(judgeHeadroom({ ...fine(), actions: { net: 5000, budget: null, pct: null, blocked: false, resets_at: null } }), { block: [], warn: [] });
});

test("actions: an unconfigured or unreadable reading is headroom-unknown and never blocks", () => {
  for (const reason of ["Actions: no github.enterprise or github.org in the machine file", "Actions: HTTP 403"]) {
    const v = judgeHeadroom({ ...fine(), actions: { value: null, reason } });
    assert.deepEqual(v, { block: [], warn: [{ code: "headroom-unknown", detail: reason }] });
  }
});

test("actions: the lines name it", () => {
  const compact = (actions) => headroomLine({ ...fine(), actions }, DEFAULT_THRESHOLDS, { compact: true });
  const full = (actions) => headroomLine({ ...fine(), actions }, DEFAULT_THRESHOLDS);
  assert.match(compact(fine().actions), / · GitHub ok · Actions ok · Claude /);
  assert.match(compact(BLOCKED), /^Headroom {2}BLOCK · .* · Actions BLOCK \$1002\.98 of \$100 · Claude /);
  assert.match(compact({ ...fine().actions, net: 85, pct: 85 }), / · Actions warn \$85 of \$100 · /);
  assert.match(compact({ value: null, reason: "x" }), / · Actions \? · /);
  assert.match(compact({ value: null, reason: "x", stale_ms: 2 * 3600_000 }), / · Actions stale 2h · /);
  assert.match(full(BLOCKED), /^Headroom {2}BLOCK headroom-actions-budget · .* · Actions \$1002\.98 of \$100 blocked · /);
  assert.match(full({ net: 5, budget: null, pct: null, blocked: false }), / · Actions \$5 · /);
  assert.match(full({ value: null, reason: "x" }), / · Actions \? · /);
});

test("actions: read through TOKENS's billing cache: never gh with cachedOnly, unknown when unset, unread, stale or last month's", async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "headroom-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "tokens-gh-billing.json"), scope = "enterprises/octo-ent", period = "2026-10";
  const github = { enterprise: "octo-ent" };
  // A gh that fails if it is ever run, whatever the mode.
  const env = { ORBIT_TOKENS_GH: path.join(dir, "no-gh") };
  const read = (over = {}) => readActions({ file, github, env, now: AT, cachedOnly: true, ...over });
  assert.deepEqual(await read({ github: {} }), { value: null, reason: "Actions: no github.enterprise or github.org in the machine file" });
  assert.deepEqual(await read(), { value: null, reason: "Actions: not read yet (the pane reads only the cache)" });
  const reading = { at: AT - 60_000, period, gross: 1302.99, discount: 300.01, net: 1002.98, budget: 100, blocked: true, by_repo: [], by_sku: [] };
  writeFileSync(file, JSON.stringify({ at: AT - 60_000, period, scope, reading, error: null }));
  assert.deepEqual(await read(), { net: 1002.98, budget: 100, pct: 1003, blocked: true, resets_at: "2026-11-01T00:00:00Z", allowance: { covered: 300.01, included: null, pct: null } });
  assert.equal((await read({ github: { org: "other" } })).reason, "Actions: not read yet (the pane reads only the cache)", "another scope's figures say nothing");
  const stale = await read({ now: AT + ACTIONS_MAX_AGE });
  assert.equal(stale.value, null, "a block too old to trust never holds a start");
  assert.equal(stale.stale_ms, ACTIONS_MAX_AGE + 60_000);
  assert.match(stale.reason, /^Actions: the last reading is 1h old/);
  const month = await read({ now: Date.UTC(2026, 10, 1, 0, 1) });
  assert.equal(month.value, null, "a new month is a new bill");
  writeFileSync(file, JSON.stringify({ at: AT - 60_000, period, scope, reading: null, error: "HTTP 403: Must have admin rights" }));
  assert.deepEqual(await read(), { value: null, reason: "Actions: HTTP 403: Must have admin rights" });
  // Not cachedOnly, a due read runs the (missing) gh and fails: unknown, never a block.
  rmSync(file);
  const live = await read({ cachedOnly: false });
  assert.equal(live.value, null);
  assert.match(live.reason, /no-gh not found/);
});

// ── T-MW3D1HUOOO2T: the allowance and repository budgets, through TOKENS's billing cache ──

const billedReading = (over = {}) => ({ at: AT - 60_000, period: "2026-10", gross: 268.88, discount: 269.29, net: 0, budget: 200, blocked: false, by_repo: [], by_sku: [], repo_budgets: [], ...over });
function billingCache(t, over) {
  const dir = mkdtempSync(path.join(tmpdir(), "headroom-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "tokens-gh-billing.json");
  writeFileSync(file, JSON.stringify({ at: AT - 60_000, period: "2026-10", scope: "organizations/acme", reading: billedReading(over), error: null }));
  return { dir, file, read: (github, more = {}) => readActions({ file, github: { org: "acme", ...github }, env: { ORBIT_TOKENS_GH: path.join(dir, "no-gh") }, now: AT, cachedOnly: true, ...more, repository: () => more.repository }) };
}

test("actions allowance: the reported month warns, naming the allowance, where the budget reads 0%", async (t) => {
  const { read } = billingCache(t);
  const a = await read({ includedUsd: 300 });
  assert.deepEqual(a.allowance, { covered: 269.29, included: 300, pct: 90 });
  const v = judgeHeadroom({ ...fine(), actions: a });
  assert.deepEqual(v.block, []);
  assert.deepEqual(v.warn, [{ code: "headroom-actions-budget", detail: "GitHub Actions allowance 90% used: $269.29 of $300, resets 2026-11-01T00:00:00Z; paid usage starts when it ends" }]);
  assert.match(headroomLine({ ...fine(), actions: a }, DEFAULT_THRESHOLDS, { compact: true }), / · Actions warn \$0 of \$200, allowance 90% · /);
  assert.match(headroomLine({ ...fine(), actions: a }, DEFAULT_THRESHOLDS), / · Actions \$0 of \$200, allowance 90% · /);
  assert.deepEqual(judgeHeadroom({ ...fine(), actions: a }, thresholdsFrom({ actionsWarnPct: 95 })).warn, [], "below the threshold it stays quiet");
});

test("actions allowance: with the key unset no percentage warns, and the line still says what it covered", async (t) => {
  const { read } = billingCache(t);
  const a = await read({});
  assert.deepEqual(a.allowance, { covered: 269.29, included: null, pct: null });
  assert.deepEqual(judgeHeadroom({ ...fine(), actions: a }).warn, []);
  assert.match(headroomLine({ ...fine(), actions: a }, DEFAULT_THRESHOLDS), / · Actions \$0 of \$200, allowance covered \$269\.29 · /);
});

test("actions repository budget: a spent one blocks that repository's checkout and no other", async (t) => {
  const spent = { repo: "widgets", net: 50, budget: 50, blocked: true };
  const { read } = billingCache(t, { net: 64, budget: 500, repo_budgets: [spent] });
  const a = await read({}, { repository: "acme/widgets" });
  assert.deepEqual([a.net, a.budget, a.pct, a.blocked, a.repo], [50, 50, 100, true, "widgets"]);
  assert.deepEqual(judgeHeadroom({ ...fine(), actions: a }).block, [{ code: "headroom-actions-budget", detail: "GitHub Actions budget for widgets spent: widgets $50 of $50, usage blocked; CI cannot run, so no unit can pass ci-ok" }]);
  assert.deepEqual(codes(judgeHeadroom({ ...fine(), actions: a }, thresholdsFrom({ actionsBlock: false })).warn), ["headroom-actions-budget"], "actionsBlock false still makes it a warning");
  assert.equal((await read({}, { repository: "ACME/Widgets" })).blocked, true, "GitHub names are case-insensitive");
  for (const repository of ["acme/gears", "elsewhere/widgets", null, undefined]) {
    const other = await read({}, { repository });
    assert.deepEqual([other.net, other.budget, other.blocked, other.repo], [64, 500, false, undefined], `${repository} reads the organization's budget`);
    assert.deepEqual(judgeHeadroom({ ...fine(), actions: other }).block, []);
  }
  const named = billingCache(t, { net: 64, budget: 500, repo_budgets: [{ ...spent, repo: "acme/widgets" }] });
  assert.equal((await named.read({}, { repository: "acme/widgets" })).blocked, true, "owner/repo names it too");
  assert.equal((await named.read({}, { repository: "other/widgets" })).blocked, false);
});

test("actions repository budget: nearing it warns when it is the tighter; a stopped organization budget still speaks first", async (t) => {
  const near = { repo: "widgets", net: 45, budget: 50, blocked: false };
  const { read } = billingCache(t, { net: 64, budget: 500, repo_budgets: [near] });
  const a = await read({}, { repository: "acme/widgets" });
  assert.equal(judgeHeadroom({ ...fine(), actions: a }).warn[0].detail, "GitHub Actions budget for widgets 90% used: widgets $45 of $50, resets 2026-11-01T00:00:00Z");
  const org = billingCache(t, { net: 500, budget: 500, blocked: true, repo_budgets: [{ ...near, blocked: true }] });
  const both = await org.read({}, { repository: "acme/widgets" });
  assert.deepEqual([both.net, both.budget, both.repo], [500, 500, undefined]);
  assert.equal(both.blocked, true);
  // A $0 repository budget with nothing billed has no percentage: it never replaces the organization's reading.
  const free = billingCache(t, { net: 64, budget: 500, repo_budgets: [{ repo: "widgets", net: 0, budget: 0, blocked: false }] });
  assert.deepEqual(await free.read({}, { repository: "acme/widgets" }).then(r => [r.net, r.budget, r.repo]), [64, 500, undefined]);
  // No budget row for the repository: the organization's figures, as before this reading knew repositories.
  const old = billingCache(t, { net: 61, budget: 100, repo_budgets: undefined });
  assert.deepEqual(await old.read({}, { repository: "acme/widgets" }).then(r => [r.net, r.budget, r.pct, r.blocked]), [61, 100, 61, false]);
});

test("actions repository budget: machineReaders reads the project's own repository from its origin", async (t) => {
  const { dir, file } = billingCache(t, { net: 64, budget: 500, repo_budgets: [{ repo: "widgets", net: 50, budget: 50, blocked: true }] });
  const home = path.join(dir, "home");
  mkdirSync(path.join(home, ".config", "orbit"), { recursive: true }); mkdirSync(path.join(home, ".cache", "orbit"), { recursive: true });
  writeFileSync(path.join(home, ".config", "orbit", "tokens.json"), JSON.stringify({ github: { org: "acme" } }));
  renameSync(file, path.join(home, ".cache", "orbit", "tokens-gh-billing.json"));
  const checkout = (name, origin) => {
    const main = path.join(dir, name);
    mkdirSync(main);
    assert.equal(spawnExited("git", ["init", "-q", main]).status, 0); hermeticGit(main);
    if (origin) assert.equal(spawnExited("git", ["-C", main, "remote", "add", "origin", origin]).status, 0);
    return main;
  };
  const read = (main) => machineReaders({ main, env: hermeticEnv({ HOME: home, ORBIT_TOKENS_GH: path.join(dir, "no-gh") }), now: AT, cachedOnly: true }).actions();
  assert.equal((await read(checkout("widgets", "https://github.com/acme/widgets.git"))).blocked, true);
  assert.equal((await read(checkout("ssh", "git@github.com:acme/widgets.git"))).blocked, true);
  assert.equal((await read(checkout("gears", "https://github.com/acme/gears.git"))).blocked, false);
  assert.equal((await read(checkout("none", null))).blocked, false, "no origin: the organization's budget alone");
});


test("Actions allocation selection preserves sub-percent stop-threshold differences", async (t) => {
  const { read } = billingCache(t, { net: 94.9, budget: 100,
    repo_budgets: [{ repo: "widgets", net: 95.1, budget: 100, blocked: false }] });
  const result = await read({}, { repository: "acme/widgets" });
  assert.equal(result.net, 95.1);
  assert.equal(result.budget, 100);
  assert.equal(result.repo, "widgets");
  assert.equal(result.pct, 95, "display rounding does not choose the governing allocation");
});
