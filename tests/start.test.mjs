// start.mjs: it brings the main checkout level, fires only on a pre-flight with no block and agreed
// drops, then initialises the run, puts the grant in place (the plan's own, or the standing grant for
// a plan inside it) and opens a supervisor tab on the project's supervisor model. The checkout sync, the tab opener and the prompts
// are stubbed (the sync's own test stubs its git runner); `run.mjs init` runs for real on the fixture
// plan in a temporary runs dir.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chainEnv } from "./helpers/chain-project.mjs";
import { BACKLOG_UNIT_BRIEF, REPO_ROOT, STANDING_GRANT } from "../chain/plan-check.mjs";
import { spawnRunner } from "../chain/ready.mjs";
import { askTerminal, dropParagraph, inPlanParagraph, main, standingGrantRecord, startRun, SUPERVISOR_PERMISSION_MODE, supervisorPermissionMode, syncMain, yoloGrantRecord } from "../chain/start.mjs";
import { programFixture } from './helpers/program-fixture.mjs';
import { acquireLaunchLock } from '../plugin/lib/launch-lock.mjs';
import { queryProgram } from '../chain/program.mjs';
import { readLog } from '../chain/run.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const PLAN = "plans/two-unit/PLAN.md";
const T1 = "T-AAAAAAAAAAAA", T6 = "T-FFFFFFFFFFFF";

/** A world: pre-flight facts (clear unless changed), a temp runs dir, a grant beside the "plan", recorders. */
function world(t, change = (f) => f, { answers = [] } = {}) {
  const base = mkdtempSync(path.join(tmpdir(), "chain-start-test-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const runs = path.join(base, "runs"), grant = path.join(base, "authorisation.md");
  writeFileSync(grant, "# Run authorisation: test\n\n1. Merges: none.\n");
  const facts = change({
    planPath: PLAN, runId: "demo", main: REPO_ROOT,
    plan: { ok: true, errors: [], tasks: [{ unit: 1, plan_unit: "first", task: T1 }], supervisorBrief: "briefs/SUPERVISOR-BRIEF.md" },
    base: "staging", planOnBase: { found: true, same: true }, mainCheckout: { branch: "staging", dirty: [], behind: 0 },
    authorisation: { run: null, plan: grant }, baseCi: { status: "green", detail: "green" },
    prs: { error: null, holds: {}, unknown: [], locks: [] }, worktrees: [], liveRuns: [], stale: [],
    rows: { [T1]: { id: T1, status: "TODO", owner: "agent", depends_on: [] } }, depStatus: {},
    dryRun: { ran: true, ok: true, detail: "dry run complete" },
  });
  const calls = { sh: [], tabs: [], asked: [] };
  const queue = [...answers];
  const out = { b: "", write(s) { this.b += s; } };
  const opts = {
    main: REPO_ROOT, runs, out,
    yoloOf: () => ({ yolo: false }),   // never the machine's own switch
    sync: () => ({ block: [], behind: 0, fastForwarded: false }),
    gatherFacts: async () => facts,
    sh: (cmd, args, o = {}) => { calls.sh.push([cmd, ...args]); return spawnRunner(cmd, args, { ...o, env: chainEnv(o.env) }); },
    ask: async (q) => { calls.asked.push(q); return queue.shift() ?? false; },
    openTab: (tab) => { calls.tabs.push(tab); return { ok: true, detail: `tab "${tab.title}"` }; },
  };
  return { runs, grant, calls, out, opts };
}

test("start refuses to fire with a block: nothing initialised, no prompt, no tab", async (t) => {
  const w = world(t, (f) => ({ ...f, mainCheckout: { branch: "staging", dirty: [" M x"], behind: 0 }, baseCi: { status: "red", detail: "staging push run 9 concluded failure" } }));
  const r = await startRun({ planPath: PLAN, runId: "demo", ...w.opts });
  assert.deepEqual(r, { fired: false, reason: "block" });
  assert.deepEqual([w.calls.sh, w.calls.tabs, w.calls.asked], [[], [], []]);
  assert.ok(!existsSync(path.join(w.runs, "demo")));
  assert.match(w.out.b, /BLOCK \(2\)/);
  assert.match(w.out.b, /refusing to fire: 2 block\(s\)/);
  assert.equal(await main([PLAN, "demo", "--no-smoke"], w.opts), 1, "the CLI exits 1");
});

test("start stops when the operator does not agree the drops, and names them in the first handover when they do", async (t) => {
  const dropping = (f) => ({ ...f, plan: { ...f.plan, tasks: [...f.plan.tasks, { unit: 2, plan_unit: "second", task: T6 }] },
    rows: { ...f.rows, [T6]: { id: T6, status: "IN_PROGRESS", owner: "agent", depends_on: [] } } });
  const no = world(t, dropping, { answers: [false] });
  assert.deepEqual(await startRun({ planPath: PLAN, runId: "demo", ...no.opts }), { fired: false, reason: "drops-declined" });
  assert.match(no.calls.asked[0], /Leave these 1 plan task\(s\) out of run demo\?/);
  assert.deepEqual([no.calls.sh, no.calls.tabs], [[], []]);

  const yes = world(t, dropping, { answers: [true, false] });
  const r = await startRun({ planPath: PLAN, runId: "demo", ...yes.opts });
  assert.deepEqual([r.fired, r.runId, r.smoke], [true, "demo", false]);
  const handover = readFileSync(path.join(yes.runs, "demo", "handover-1.md"), "utf8");
  assert.ok(handover.includes(dropParagraph([{ unit: 2, task: T6, reasons: [{ code: "in_progress", detail: "status IN_PROGRESS: another lane has started it" }] }])), handover);
});

test("the first handover names which kept unit waits on which, in its own paragraph after the drops", async (t) => {
  const T2 = "T-BBBBBBBBBBBB";
  const waiting = (f) => ({ ...f, plan: { ...f.plan, tasks: [...f.plan.tasks, { unit: 2, plan_unit: "second", task: T2 }, { unit: 2, plan_unit: "second", task: T6 }] },
    rows: { ...f.rows, [T2]: { id: T2, status: "TODO", owner: "agent", depends_on: [T1] }, [T6]: { id: T6, status: "IN_PROGRESS", owner: "agent", depends_on: [] } },
    depStatus: { [T1]: "TODO" } });
  const w = world(t, waiting, { answers: [true] });
  const r = await startRun({ planPath: PLAN, runId: "demo", smoke: false, ...w.opts });
  assert.equal(r.fired, true);
  const handover = readFileSync(path.join(w.runs, "demo", "handover-1.md"), "utf8");
  const kept = inPlanParagraph([{ code: "in-plan-dependency", task: T2, unit: 2, waits_on: [{ task: T1, unit: 1 }], detail: "" }]);
  assert.match(kept, new RegExp(`^- ${T2} \\(unit 2\\) waits on ${T1} \\(unit 1\\)$`, "m"));
  assert.ok(handover.includes(kept), handover);
  assert.ok(handover.indexOf(kept) > handover.indexOf(`- ${T6} (unit 2)`), "after the drops");

  // kept dependencies alone, no drop: the paragraph still reaches the handover, and nothing is asked
  const alone = world(t, (f) => ({ ...waiting(f), rows: { ...waiting(f).rows, [T6]: { id: T6, status: "TODO", owner: "agent", depends_on: [] } } }));
  assert.equal((await startRun({ planPath: PLAN, runId: "demo", smoke: false, ...alone.opts })).fired, true);
  assert.deepEqual(alone.calls.asked, []);
  assert.ok(readFileSync(path.join(alone.runs, "demo", "handover-1.md"), "utf8").includes(kept));
});

test("start initialises the run, copies the grant beside the plan, and opens a fresh Fable supervisor tab", async (t) => {
  const w = world(t, undefined, { answers: [] });
  const r = await startRun({ planPath: PLAN, runId: "demo", smoke: false, ...w.opts });
  assert.equal(r.fired, true);
  const run = JSON.parse(readFileSync(path.join(w.runs, "demo", "run.json"), "utf8"));
  assert.deepEqual([run.run_id, run.smoke], ["demo", false]);
  assert.equal(readFileSync(path.join(w.runs, "demo", "authorisation.md"), "utf8"), readFileSync(w.grant, "utf8"));
  assert.deepEqual(w.calls.asked, [], "--no-smoke asks nothing");
  assert.equal(w.calls.tabs.length, 1);
  const tab = w.calls.tabs[0];
  assert.deepEqual([tab.role, tab.cwd, tab.title], ["claude", REPO_ROOT, "🔵 batch demo"]);
  assert.equal(tab.command, `unset ORBIT_SESSION_ROLE; node --import '${path.resolve('lib/activation-entry.mjs')}' '${path.resolve('lib/run-update-freeze-cli.mjs')}' 'run demo' ` + "claude --model 'opus' --permission-mode 'manual' 'You are the supervisor of batch run `demo`. Read `briefs/SUPERVISOR-BRIEF.md` and follow it.'");
  assert.match(w.out.b, /dry run: passed/);
  assert.match(w.out.b, /supervisor started on opus/);
});

test("the supervisor never starts in auto mode: its command pins --permission-mode manual, in the tab and when printed", async (t) => {
  // On 2026-10-02 the first-test-batch-2026-10-02 supervisor opened in the user's default auto
  // mode, which ignores the project's Bash(*) allow; its classifier refused the run-log
  // reads, the ack wait and the guard kills.
  const w = world(t);
  await startRun({ planPath: PLAN, runId: "demo", smoke: false, ...w.opts, openTab: (tab) => { w.calls.tabs.push(tab); return { ok: false, detail: "not in Ghostty" }; } });
  const { command } = w.calls.tabs[0];
  assert.match(command, /^unset ORBIT_SESSION_ROLE; node --import .*run-update-freeze-cli\.mjs' 'run demo' claude --model 'opus' --permission-mode 'manual' '/);
  assert.equal(command.match(/--permission-mode/g).length, 1);
  assert.doesNotMatch(command, /--permission-mode (auto|acceptEdits|bypassPermissions)|--dangerously-skip-permissions/);
  assert.ok(w.out.b.includes(`run\n  ${command}`), "the printed fallback is the same command");
});

test("start offers a smoke run and, taken, initialises <run-id>-smoke with --smoke", async (t) => {
  const w = world(t, undefined, { answers: [true] });
  const r = await startRun({ planPath: PLAN, runId: "demo", ...w.opts });
  assert.deepEqual([r.fired, r.runId, r.smoke], [true, "demo-smoke", true]);
  assert.match(w.calls.asked[0], /smoke run first/);
  assert.equal(JSON.parse(readFileSync(path.join(w.runs, "demo-smoke", "run.json"), "utf8")).smoke, true);
  assert.ok(!existsSync(path.join(w.runs, "demo")), "the real run waits until the smoke run has passed");
  assert.match(w.calls.tabs[0].command, /supervisor of batch run `demo-smoke`/);
  assert.match(w.out.b, /start the real run with: orbit chain start .* demo --no-smoke/);
});

test("outside Ghostty the supervisor command is printed to run by hand; usage errors exit 2", async (t) => {
  const w = world(t);
  const r = await startRun({ planPath: PLAN, runId: "demo", smoke: false, ...w.opts, openTab: () => ({ ok: false, detail: "not in Ghostty" }) });
  assert.equal(r.fired, true);
  assert.match(w.out.b, /could not open a tab \(not in Ghostty\): in .*, run\n {2}unset ORBIT_SESSION_ROLE; node --import .*run-update-freeze-cli\.mjs' 'run demo' claude --model 'opus' --permission-mode 'manual' '/);
  const err = { b: "", write(s) { this.b += s; } };
  assert.equal(await main([PLAN], { err }), 2);
  assert.equal(await main([PLAN, "demo", "--first-unit", "0"], { err }), 2);
  assert.equal(await main([PLAN, "demo", "--bogus"], { err }), 2);
});

// ── the main checkout brought level, the standing grant, a start with no prompt ──

/** A git runner for syncMain: a main checkout in `state`, every call recorded. */
function gitWorld(state = {}) {
  const st = { fetch: 0, branch: "staging", status: "", head: "a".repeat(40), target: "b".repeat(40), ancestor: 0, behind: "3", merge: 0, ...state };
  const calls = [];
  const sh = (cmd, args) => {
    calls.push([cmd, ...args].join(" "));
    const a = args.slice(2); // past -C <main>
    const r = (code, stdout = "", stderr = "") => ({ code, stdout, stderr });
    if (a[0] === "fetch") return st.fetch ? r(st.fetch, "", "fatal: could not read from remote repository\n") : r(0);
    if (a[0] === "branch") return r(0, `${st.branch}\n`);
    if (a[0] === "status") return r(0, st.status);
    if (a[0] === "rev-parse") return r(0, `${a[2] === "HEAD^{commit}" ? st.head : st.target}\n`);
    if (a[0] === "merge-base") return r(st.ancestor);
    if (a[0] === "rev-list") return r(0, `${st.behind}\n`);
    if (a[0] === "merge") return st.merge ? r(st.merge, "", "fatal: Unable to create '/m/.git/index.lock': File exists.\n") : r(0);
    return r(1, "", `unexpected git ${a.join(" ")}`);
  };
  return { sh, calls };
}

test("syncMain fast-forwards a clean main checkout on its base (staging here), and leaves a dirty, off-base or diverged one as it is, as a block", t => {
  const home = mkdtempSync(path.join(tmpdir(), 'sync-freeze-home-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const moved = (calls) => calls.filter((c) => /^git -C \/m (merge|reset|checkout|switch|stash|pull|rebase|clean) /.test(c));
  const behind = gitWorld();
  assert.deepEqual(syncMain({ sh: behind.sh, main: "/m", home }), { block: [], behind: 3, fastForwarded: true });
  assert.deepEqual(moved(behind.calls), [`git -C /m merge -q --ff-only ${"b".repeat(40)}`], "fast-forward only, to the commit it judged");
  assert.equal(behind.calls[0], "git -C /m fetch -q origin staging");

  const level = gitWorld({ target: "a".repeat(40) });
  assert.deepEqual(syncMain({ sh: level.sh, main: "/m", home }), { block: [], behind: 0, fastForwarded: false });
  assert.deepEqual(moved(level.calls), []);

  for (const [name, state, code, detail] of [
    ["dirty", { status: " M apps/web/x.ts\n?? notes.md\n" }, "main-dirty", /^\/m has 2 uncommitted change\(s\):  M apps\/web\/x\.ts; \?\? notes\.md; the main checkout was left as it is$/],
    ["off staging", { branch: "fix/x" }, "main-not-base", /^\/m is on fix\/x, not staging; the main checkout was left as it is$/],
    ["detached", { branch: "" }, "main-not-base", /a detached HEAD, not staging/],
    ["diverged", { ancestor: 1 }, "main-diverged", /^\/m holds commits origin\/staging lacks, so it cannot fast-forward; the main checkout was left as it is$/],
    ["uncomparable", { ancestor: 128 }, "main-not-base", /cannot compare \/m with origin\/staging/],
    ["unfetched", { fetch: 128 }, "fetch-failed", /could not fetch origin\/staging \(fatal: could not read from remote repository\)/],
  ]) {
    const w = gitWorld(state);
    const r = syncMain({ sh: w.sh, main: "/m", home });
    assert.deepEqual([r.fastForwarded, r.block.map((b) => b.code)], [false, [code]], name);
    assert.match(r.block[0].detail, detail, name);
    assert.deepEqual(moved(w.calls), [], `${name}: nothing touched`);
  }
  const locked = syncMain({ sh: gitWorld({ merge: 128 }).sh, main: "/m", home });
  assert.deepEqual(locked.block.map((b) => b.code), ["main-not-base"]);
  assert.match(locked.block[0].detail, /could not fast-forward to origin\/staging \(fatal: Unable to create/);
});

test("start brings the main checkout level before the pre-flight, and a checkout it may not move refuses to fire", async (t) => {
  const ff = world(t);
  const order = [];
  const r = await startRun({ planPath: PLAN, runId: "demo", smoke: false, ...ff.opts,
    sync: () => { order.push("sync"); return { block: [], behind: 4, fastForwarded: true }; },
    gatherFacts: async (...a) => { order.push("pre-flight"); return ff.opts.gatherFacts(...a); } });
  assert.equal(r.fired, true);
  assert.deepEqual(order, ["sync", "pre-flight"], "the pre-flight reads the checkout after it is level");
  assert.match(ff.out.b, /^main checkout: fast-forwarded 4 commit\(s\) to origin\/staging$/m);

  const diverged = world(t);
  const block = { code: "main-diverged", detail: "/m holds commits origin/staging lacks, so it cannot fast-forward; the main checkout was left as it is" };
  const d = await startRun({ planPath: PLAN, runId: "demo", smoke: false, ...diverged.opts, sync: () => ({ block: [block], behind: 0, fastForwarded: false }) });
  assert.deepEqual(d, { fired: false, reason: "block" });
  assert.match(diverged.out.b, /BLOCK \(1\)[^\n]*\n {2}main-diverged +\/m holds commits origin\/staging lacks/);
  assert.deepEqual([diverged.calls.sh, diverged.calls.tabs, diverged.calls.asked], [[], [], []]);
  assert.ok(!existsSync(path.join(diverged.runs, "demo")), "nothing initialised");

  // the same block from both is said once, in the pre-flight's words
  const dirty = world(t, (f) => ({ ...f, mainCheckout: { branch: "staging", dirty: [" M x"], behind: 0 } }));
  await startRun({ planPath: PLAN, runId: "demo", smoke: false, ...dirty.opts, sync: () => ({ block: [{ code: "main-dirty", detail: "sync's words" }], behind: 0, fastForwarded: false }) });
  assert.match(dirty.out.b, /BLOCK \(1\)/);
  assert.doesNotMatch(dirty.out.b, /sync's words/);
});

test("the standing grant: a plan inside it with no grant of its own starts on it; outside it, or with it missing, start refuses", async (t) => {
  const grantText = readFileSync(path.join(REPO_ROOT, STANDING_GRANT), "utf8");
  const standing = (f) => ({ ...f, authorisation: { run: null, plan: null, standing: path.join(REPO_ROOT, STANDING_GRANT), outside: [] } });
  const inside = world(t, standing);
  const r = await startRun({ planPath: PLAN, runId: "demo", smoke: false, ...inside.opts });
  assert.equal(r.fired, true);
  const recorded = readFileSync(path.join(inside.runs, "demo", "authorisation.md"), "utf8");
  assert.equal(recorded, standingGrantRecord({ runId: "demo", planPath: PLAN, text: grantText }));
  assert.match(recorded, /^# Run authorisation: demo\n\nThe plan `plans\/two-unit\/PLAN\.md` is inside the project's standing grant/);
  assert.ok(recorded.includes("## Standing grant (fixture)\n"), "the grant, its headings one level down");
  assert.ok(recorded.includes("`limits.unit_cap` above 8"), "the grant's own terms, as the main checkout held them");
  assert.match(inside.out.b, /authorisation\.md: the project's standing grant \(plans\/STANDING-GRANT\.md\); the plan is inside it/);

  // the plan's own grant, when it has one, comes before the standing grant
  const own = world(t, (f) => ({ ...f, authorisation: { ...standing(f).authorisation, plan: f.authorisation.plan } }));
  await startRun({ planPath: PLAN, runId: "demo", smoke: false, ...own.opts });
  assert.equal(readFileSync(path.join(own.runs, "demo", "authorisation.md"), "utf8"), readFileSync(own.grant, "utf8"));

  for (const [name, outside] of [["outside", ["limits.unit_cap 12 is above 8"]], ["missing", [`${path.join(REPO_ROOT, STANDING_GRANT)} is missing`]]]) {
    const w = world(t, (f) => ({ ...f, authorisation: { run: null, plan: null, standing: null, outside } }));
    assert.deepEqual(await startRun({ planPath: PLAN, runId: "demo", smoke: false, ...w.opts }), { fired: false, reason: "block" }, name);
    assert.match(w.out.b, new RegExp(`authorisation-missing +no authorisation\\.md for run demo, and none beside the plan, and the standing grant does not cover it \\(${outside[0].replace(/[.*()[\]/\\]/g, "\\$&")}\\)`), name);
    assert.deepEqual([w.calls.sh, w.calls.tabs], [[], []], `${name}: nothing initialised`);
  }
});

test("a clean pre-flight starts with no further prompt: no smoke run for a plan on the standard backlog unit brief; any block or drop stops", async (t) => {
  const onStandard = (f) => ({ ...f, plan: { ...f.plan, unitBrief: BACKLOG_UNIT_BRIEF } });
  const clean = world(t, onStandard);
  const r = await startRun({ planPath: PLAN, runId: "demo", ...clean.opts });
  assert.deepEqual([r.fired, r.runId, r.smoke], [true, "demo", false]);
  assert.deepEqual(clean.calls.asked, [], "no question at all");
  assert.match(clean.out.b, /no smoke run: the plan is on the standard backlog unit brief/);
  assert.equal(JSON.parse(readFileSync(path.join(clean.runs, "demo", "run.json"), "utf8")).smoke, false);
  assert.equal(clean.calls.tabs.length, 1, "the supervisor tab opened");

  // a drop still stops and asks; with no terminal to ask on, the answer is no and it says how to go on
  const dropping = world(t, (f) => ({ ...onStandard(f), plan: { ...onStandard(f).plan, tasks: [...f.plan.tasks, { unit: 2, plan_unit: "second", task: T6 }] },
    rows: { ...f.rows, [T6]: { id: T6, status: "BLOCKED", owner: "agent", depends_on: [] } } }));
  const said = { b: "", write(s) { this.b += s; } };
  const d = await startRun({ planPath: PLAN, runId: "demo", ...dropping.opts, ask: (q) => askTerminal(q, { input: { isTTY: false }, output: said }) });
  assert.deepEqual(d, { fired: false, reason: "drops-declined" });
  assert.match(said.b, /^Leave these 1 plan task\(s\) out of run demo\? \[y\/N\] no terminal to answer on: no$/m);
  assert.match(dropping.out.b, /run start again with --yes-drops/);
  assert.deepEqual([dropping.calls.sh, dropping.calls.tabs], [[], []]);
  // and --yes-drops is the operator's OK given in the session
  const agreed = world(t, (f) => ({ ...onStandard(f), plan: { ...onStandard(f).plan, tasks: [...f.plan.tasks, { unit: 2, plan_unit: "second", task: T6 }] },
    rows: { ...f.rows, [T6]: { id: T6, status: "BLOCKED", owner: "agent", depends_on: [] } } }));
  assert.equal((await startRun({ planPath: PLAN, runId: "demo", yesDrops: true, ...agreed.opts })).fired, true);
  assert.deepEqual(agreed.calls.asked, []);
});

const YOLO = { yolo: true, migrations: "destructive-staging", since: "2026-10-06T00:00:00.000Z" };

test("yolo: the supervisor starts with bypassPermissions, and drops and the smoke question are agreed without asking", async (t) => {
  const w = world(t, (f) => ({ ...f, plan: { ...f.plan, tasks: [...f.plan.tasks, { unit: 2, plan_unit: "second", task: T6 }], unitBrief: "briefs/CUSTOM.md" },
    rows: { ...f.rows, [T6]: { id: T6, status: "IN_PROGRESS", owner: "agent", depends_on: [] } } }));
  const r = await startRun({ planPath: PLAN, runId: "demo", ...w.opts, yoloOf: () => YOLO });
  assert.deepEqual([r.fired, r.smoke], [true, false]);
  assert.match(w.calls.tabs[0].command, /^unset ORBIT_SESSION_ROLE; node --import .*run-update-freeze-cli\.mjs' 'run demo' claude --model 'opus' --permission-mode 'bypassPermissions' '/);
  assert.deepEqual(w.calls.asked, [], "nothing asked");
});

test("yolo: a plan with no grant of its own gets the yolo grant", async (t) => {
  const w = world(t, (f) => ({ ...f, authorisation: { run: null, plan: null, standing: null } }));
  await startRun({ planPath: PLAN, runId: "demo", smoke: false, ...w.opts, yoloOf: () => YOLO });
  const text = readFileSync(path.join(w.runs, "demo", "authorisation.md"), "utf8");
  assert.equal(text, yoloGrantRecord({ runId: "demo", planPath: PLAN, migrations: "destructive-staging", since: YOLO.since }));
  for (const line of ["merge: coordinator", "mint: unattended", "migrations: destructive-staging", "production: never"]) assert.ok(text.includes(line), line);
  assert.ok(text.includes("A plan's own narrower authorisation terms (e.g. merge: none) still win."), text);
});

test("yolo: the plan's own grant still wins", async (t) => {
  const w = world(t);
  await startRun({ planPath: PLAN, runId: "demo", smoke: false, ...w.opts, yoloOf: () => YOLO });
  assert.match(readFileSync(path.join(w.runs, "demo", "authorisation.md"), "utf8"), /Merges: none/);
});

test("yolo: the standing grant's atMost limits still apply, and nothing is written", async (t) => {
  const w = world(t, (f) => ({ ...f, authorisation: { run: null, plan: null, standing: null, limits: ["limits.unit_cap 12 is above 10"] } }));
  const r = await startRun({ planPath: PLAN, runId: "demo", smoke: false, ...w.opts, yoloOf: () => YOLO });
  assert.deepEqual(r, { fired: false, reason: "yolo-limits" });
  assert.match(w.out.b, /not started: the plan exceeds the project's limits: limits\.unit_cap 12 is above 10/);
  assert.deepEqual([w.calls.sh, w.calls.tabs], [[], []]);
  assert.equal(existsSync(path.join(w.runs, "demo", "authorisation.md")), false);
});

test("yolo: another block alongside a missing grant still refuses", async (t) => {
  const w = world(t, (f) => ({ ...f, authorisation: { run: null, plan: null, standing: null }, mainCheckout: { branch: "staging", dirty: [" M x"], behind: 0 } }));
  const r = await startRun({ planPath: PLAN, runId: "demo", smoke: false, ...w.opts, yoloOf: () => YOLO });
  assert.deepEqual(r, { fired: false, reason: "block" });
  assert.match(w.out.b, /refusing to fire: 1 block\(s\)/);
  assert.deepEqual([w.calls.sh, w.calls.tabs], [[], []]);
});

test("not yolo: a plan with no grant still stops on authorisation-missing", async (t) => {
  const w = world(t, (f) => ({ ...f, authorisation: { run: null, plan: null, standing: null } }));
  const r = await startRun({ planPath: PLAN, runId: "demo", smoke: false, ...w.opts });
  assert.deepEqual(r, { fired: false, reason: "block" });
  assert.match(w.out.b, /authorisation-missing/);
  assert.deepEqual(w.calls.tabs, []);
});

test("not yolo: the supervisor's mode stays manual", async (t) => {
  const w = world(t);
  await startRun({ planPath: PLAN, runId: "demo", smoke: false, ...w.opts, yoloOf: () => ({ yolo: false }) });
  assert.match(w.calls.tabs[0].command, /--permission-mode 'manual'/);
});

// `claude --help`'s --permission-mode choices, Claude Code 2.1.307 (2026-10-22). `default` is no longer listed:
// it is the config value of the mode the CLI names `manual`, and a release may stop accepting it on the command line.
const LISTED_PERMISSION_MODES = ["acceptEdits", "auto", "bypassPermissions", "manual", "dontAsk", "plan"];

test("the supervisor passes a --permission-mode that claude --help lists, never the unlisted default", async (t) => {
  for (const yolo of [false, true]) {
    const mode = supervisorPermissionMode({ yolo });
    assert.ok(LISTED_PERMISSION_MODES.includes(mode), `${mode} is a listed --permission-mode choice`);
    assert.notEqual(mode, "default");
  }
  assert.equal(SUPERVISOR_PERMISSION_MODE, "manual", "outside yolo: the ask-before-acting mode under its listed name");
  assert.equal(supervisorPermissionMode({ yolo: true }), "bypassPermissions", "the yolo start is unchanged");
  const w = world(t);
  await startRun({ planPath: PLAN, runId: "demo", smoke: false, ...w.opts, yoloOf: () => ({ yolo: false }) });
  const passed = w.calls.tabs[0].command.match(/--permission-mode '([^']+)'/)[1];
  assert.ok(LISTED_PERMISSION_MODES.includes(passed) && passed !== "default", passed);
});

async function memberWorld(t) {
  const f = await programFixture(t), publications = [], calls = [];
  f.log('stage-start', { stage: 'engine' });
  const grant = path.join(f.dir, 'authorisation.md');
  const facts = { planPath: PLAN, authorisation: { plan: grant }, plan: { supervisorBrief: 'briefs/SUPERVISOR-BRIEF.md' } };
  const opts = { program: f.id, runId: 'member', planPath: PLAN, main: f.root, runs: f.runRoot, out: { write() {} },
    yoloOf: () => ({ yolo: false }), sync: () => { assert.ok(existsSync(path.join(f.runRoot, 'launch.lock'))); calls.push('sync'); return { block: [] }; },
    sh: (cmd, args, options) => { calls.push(args); return spawnRunner(cmd, args, { ...options, env: { ...f.env, ...options.env } }); },
    openTab: () => { throw new Error('member must never open a tab'); },
    member: { dir: f.dir, isAlive: pid => f.alive.has(pid), check: () => ({ facts, block: [], warn: [], drop: [] }),
      launch: info => {
        assert.ok(existsSync(path.join(f.runRoot, 'launch.lock')));
        assert.ok(!existsSync(path.join(f.dir, 'lock')), 'spawn precedes the final publication lock');
        const p = { info, pid: 3456, released: false, cancelled: false }; publications.push(p);
        return { pid: p.pid, release() {
          assert.ok(existsSync(path.join(f.dir, 'lock')), 'recheck, append and release share one state lock');
          assert.equal(f.entries().at(-1).event, 'run-started'); p.released = true; f.alive.add(p.pid);
        }, cancel() { p.cancelled = true; } };
      },
    },
  };
  return { f, opts, publications, calls };
}

test('member start flag publishes a held headless supervisor with its allowance and attempt before release', async t => {
  const { f, opts, publications } = await memberWorld(t);
  assert.equal(await main([PLAN, 'member', '--program', f.id, '--first-unit', '1', '--yes-drops'], opts), 0);
  const state = JSON.parse(readFileSync(path.join(f.runRoot, 'member/run.json'))); assert.equal(state.program, f.id);
  const [starting, started] = f.entries().filter(e => ['run-starting', 'run-started'].includes(e.event));
  assert.match(starting.attempt, /^[a-f0-9-]{36}$/); assert.equal(started.attempt, starting.attempt);
  assert.equal(started.supervisor_pid, publications[0].pid);
  assert.equal(publications[0].info.env.CHAIN_PROVIDER, 'claude');
  assert.equal(publications[0].info.env.CHAIN_SESSION_FILE, '');
  assert.equal(publications[0].released, true); assert.equal(publications[0].cancelled, false);
  const args = publications[0].info.args; assert.equal(args[0], '-p');
  assert.equal(args[args.indexOf('--session-id') + 1], started.supervisor_session_id);
  assert.equal(args[args.indexOf('--max-budget-usd') + 1], '1');
  assert.match(args.at(-1), /supervisor[\s\S]*SUPERVISOR-BRIEF/);
  const q = await queryProgram(f.id, f.opts);
  assert.equal(q.lanes[0].starting.length, 1, 'publication is not supervisor acknowledgment');
  assert.equal(existsSync(path.join(f.runRoot, 'launch.lock')), false);
});

for (const source of ['sync', 'preflight']) test(`member ${source} refusal records code and never initializes or launches`, async t => {
  const { f, opts, publications } = await memberWorld(t);
  if (source === 'sync') opts.sync = () => ({ block: [{ code: 'main-dirty', detail: 'Fixture dirty main' }] });
  else opts.member.check = () => ({ facts: { planPath: PLAN }, block: [{ code: 'base-red', detail: 'Fixture CI failure' }], warn: [], drop: [] });
  const r = await startRun(opts); assert.equal(r.fired, false); assert.equal(publications.length, 0);
  assert.equal(f.entries().at(-1).event, 'start-refused'); assert.equal(f.entries().at(-1).code, source === 'sync' ? 'main-dirty' : 'base-red');
  assert.equal(existsSync(path.join(f.runRoot, 'member/run.json')), false);
  assert.equal(existsSync(path.join(f.runRoot, 'launch.lock')), false);
});

for (const change of ['stopping', 'terminal', 'STOP', 'HOLD', 'budget', 'held', 'freeze', 'attempt']) test(`member publication rechecks ${change}, refuses and kills the held process`, async t => {
  const { f, opts, publications } = await memberWorld(t), original = opts.member.launch;
  opts.member.launch = info => {
    const held = original(info);
    if (change === 'stopping') f.edit(s => { s.stopping = { reason: 'operator' }; });
    if (change === 'terminal') f.edit(s => { s.terminal = { reason: 'operator' }; });
    if (change === 'STOP') writeFileSync(path.join(f.dir, 'STOP'), 'stop');
    if (change === 'HOLD') writeFileSync(path.join(f.runRoot, 'HOLD'), JSON.stringify({ until: null, reason: 'quota' }));
    if (change === 'budget') f.edit(s => { s.snapshot.limits.budget_usd = 1; });
    if (change === 'held') f.log('held', { id: '00000000-0000-4000-8000-000000000001', scope: 'lane', stage: 'engine', lane: 0, reason: 'route', effective: 'now', detail: 'Product' });
    if (change === 'attempt') f.log('run-starting', { attempt: '00000000-0000-4000-8000-000000000001', stage: 'engine', lane: 0, run_id: 'other', first_unit: 1 });
    if (change === 'freeze') {
      const file = path.join(f.runRoot, 'member/log.jsonl');
      writeFileSync(file, `${readFileSync(file, 'utf8')}${JSON.stringify({ event: 'freeze', id: 'freeze', reason: 'interface', ts: new Date().toISOString() })}\n`);
    }
    return held;
  };
  const result = await startRun(opts); assert.equal(result.fired, false);
  assert.equal(publications[0].released, false); assert.equal(publications[0].cancelled, true);
  assert.equal(f.entries().at(-1).event, 'start-refused'); assert.equal(f.entries().some(e => e.event === 'run-started'), false);
  assert.equal(existsSync(path.join(f.runRoot, 'member/run.json')), true);
});

test('publication refusal retains initialized run for the next eligible attempt', async t => {
  const { f, opts, publications, calls } = await memberWorld(t), original = opts.member.launch;
  opts.member.launch = info => { const held = original(info); writeFileSync(path.join(f.dir, 'STOP'), 'stop'); return held; };
  assert.equal((await startRun(opts)).fired, false);
  rmSync(path.join(f.dir, 'STOP')); opts.member.launch = original;
  // stop-file is a normal end according to the existing playbook resolver.
  const next = await queryProgram(f.id, { ...f.opts, write: true });
  assert.equal(next.action, 'start'); assert.equal(next.run_id, 'member');
  assert.equal((await startRun(opts)).fired, true);
  assert.equal(calls.filter(c => Array.isArray(c) && c[1] === 'init').length, 1);
  assert.equal(publications[1].released, true);
  assert.equal(readLog(path.join(f.runRoot, 'member')).filter(e => e.event === 'run-init').length, 1);
});

test('launch lock waits for two minutes by default and never steals an existing lock', async t => {
  const { f } = await memberWorld(t), release = acquireLaunchLock(f.runRoot);
  assert.throws(() => acquireLaunchLock(f.runRoot, { retries: 1, delayMs: 1 }), /state lock busy.*inspect the writer/);
  assert.ok(existsSync(path.join(f.runRoot, 'launch.lock'))); release();
  acquireLaunchLock(f.runRoot)();
  const text = readFileSync(path.resolve('plugin/lib/launch-lock.mjs'), 'utf8'); assert.match(text, /retries: 4800, delayMs: 25/);
  assert.match(readFileSync(path.resolve('chain/launch-agent.sh'), 'utf8'), /launch-lock\.mjs/);
  assert.match(readFileSync(path.resolve('ops/agents.zsh'), 'utf8'), /launch-lock\.mjs.*--sync/);
});

test('program start records the exact primary preflight code and first unit before init', async t => {
  const { f, opts, publications } = await memberWorld(t);
  const fault = { code: 'fetch-failed', detail: 'network unavailable; original preflight fix' };
  opts.member.check = () => ({ facts: { planPath: PLAN }, block: [fault], warn: [], drop: [] });
  const r = await startRun(opts); assert.equal(r.fired, false);
  const refusal = f.entries().at(-1); assert.equal(refusal.event, 'start-refused');
  assert.equal(refusal.first_unit, 1); assert.equal(refusal.code, fault.code); assert.equal(refusal.detail, fault.detail);
  assert.equal(publications.length, 0); assert.equal(existsSync(path.join(f.runRoot, 'member/run.json')), false);
});

test('program start preserves syncMain detail and prioritizes guard refusals over retryable blocks', async t => {
  for (const source of ['sync', 'preflight']) {
    const { f, opts } = await memberWorld(t), fault = { code: 'launch-failed', detail: 'BLOCKED: the dispatch guard refused; do not retry' };
    const block = [{ code: 'fetch-failed', detail: 'network unavailable' }, fault];
    if (source === 'sync') opts.sync = () => ({ block });
    else opts.member.check = () => ({ facts: { planPath: PLAN }, block, warn: [], drop: [] });
    await startRun(opts); const refusal = f.entries().at(-1);
    assert.equal(refusal.code, fault.code); assert.equal(refusal.detail, fault.detail);
  }
});

test('program start defers pending base CI while ordinary starts retain warn-only behavior', async t => {
  const { f, opts } = await memberWorld(t), check = opts.member.check;
  opts.member.check = () => ({ ...check(), warn: [{ code: 'base-pending', detail: 'base checks still running' }] });
  assert.equal((await startRun(opts)).reason, 'base-pending'); assert.equal(f.entries().at(-1).code, 'base-pending');
  const w = world(t, f => ({ ...f, baseCi: { status: 'pending', detail: 'base checks still running' } }));
  assert.equal((await startRun({ planPath: PLAN, runId: 'demo', smoke: false, ...w.opts })).fired, true);
});

test('program start records yolo-limits as a plan fault', async t => {
  const { f, opts } = await memberWorld(t), check = opts.member.check;
  opts.member.check = () => { const v = check(); v.facts.authorisation.limits = ['unit cap too high']; return v; };
  opts.yoloOf = () => ({ yolo: true });
  assert.equal((await startRun(opts)).reason, 'yolo-limits');
  assert.match(f.entries().at(-1).detail, /unit cap too high/);
});


test('member preflight keeps GPU warnings advisory when starting a lane', async t => {
  const { f, opts, publications } = await memberWorld(t), check = opts.member.check;
  opts.member.check = () => ({ ...check(), warn: [{ code: 'headroom-gpu', detail: 'GPU 100% utilised' }] });
  assert.equal(await main([PLAN, 'member', '--program', f.id, '--first-unit', '1', '--yes-drops'], opts), 0);
  assert.ok(publications.length > 0);
});


test("standalone supervisor tab and fallback command clear inherited scoping", async t => {
  for (const fallback of [false, true]) {
    const w = world(t), bin = path.join(w.runs, 'bin'); mkdirSync(bin, { recursive: true });
    writeFileSync(path.join(bin, 'claude'), '#!/bin/sh\nprintf "%s" "${ORBIT_SESSION_ROLE-unset}"\n', { mode: 0o755 });
    const opts = fallback ? { openTab: () => ({ ok: false, detail: 'not in Ghostty' }) } : {};
    assert.equal((await startRun({ planPath: PLAN, runId: 'demo', smoke: false, ...w.opts, ...opts })).fired, true);
    const command = fallback ? w.out.b.split('run\n  ').at(-1).trim() : w.calls.tabs[0].command;
    const r = spawnExited('sh', ['-c', command], { env: { ...chainEnv(), HOME: path.dirname(w.runs), PATH: `${bin}:${process.env.PATH}`, ORBIT_SESSION_ROLE: 'scoping' }, encoding: 'utf8' }); // path-allow: sh, bash and node run the generated start command with a stubbed provider
    assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout, 'unset');
  }
});
