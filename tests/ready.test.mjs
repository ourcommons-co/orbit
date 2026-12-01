// The fire-time pre-flight (chain/ready.mjs): fixture facts for every block, drop and warn, the hand-out rule
// it drops by (the adapter's, else Orbit's default), and `gather` against a scripted git world and a stub
// adapter. The project is the fixture project (tests/helpers/chain-project.mjs): base branch staging.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import "./helpers/chain-project.mjs";
import { REPO_ROOT, STANDING_GRANT } from "../chain/plan-check.mjs";
import { DEFAULT_ADAPTER, dryRunPlan, formatVerdict, gather, judge, main, parseWorktrees, projectAdapter, spawnRunner } from "../chain/ready.mjs";
import { extractTaskIds, frontMatter, loadBacklogRecords } from "../chain/backlog_records.mjs";
import { handOut, HAND_OUT_REASONS } from "../ops/hand_out.mjs";
import { makeProject } from './helpers/project.mjs';
import { hermeticGit } from "./helpers/hermetic-git.mjs";

// A shell inside an adopted project exports that project's operator name (ORBIT_BACKLOG_OPERATOR); these tests
// judge rows owned by Orbit's default name, so they must not inherit it.
delete process.env.ORBIT_BACKLOG_OPERATOR;

const T1 = "T-AAAAAAAAAAAA", T2 = "T-BBBBBBBBBBBB", T3 = "T-CCCCCCCCCCCC", T4 = "T-DDDDDDDDDDDD", T5 = "T-EEEEEEEEEEEE",
  T6 = "T-FFFFFFFFFFFF", T7 = "T-GGGGGGGGGGGG", T8 = "T-HHHHHHHHHHHH", T9 = "T-JJJJJJJJJJJJ", DEP = "T-KKKKKKKKKKKK";
const PLAN = "plans/two-unit/PLAN.md";

test('BF-MUZ3K8GI8I0Z: pre-flight warns only for a live supervisor, not an orphan ending at handover-ready', async (t) => {
  const runs = mkdtempSync(path.join(tmpdir(), 'ready-live-'));
  t.after(() => rmSync(runs, { recursive: true, force: true }));
  const now = new Date().toISOString();
  for (const id of ['orphan', 'live', 'stopped', 'unknown']) {
    const dir = path.join(runs, id);
    mkdirSync(dir);
    writeFileSync(path.join(dir, 'run.json'), JSON.stringify({ run_id: id }));
    const entries = [{ event: 'supervisor-start', run_id: id, pid: id === 'unknown' ? null : process.pid, ts: id === 'orphan' ? '2000-01-01T00:00:00Z' : now },
      { event: 'handover-ready', unit: 2, next_unit: 3, ts: now }];
    if (id === 'stopped') entries.push({ event: 'supervisor-stop', ts: now });
    writeFileSync(path.join(dir, 'log.jsonl'), entries.map(e => JSON.stringify(e)).join('\n') + '\n');
  }
  const text = readFileSync(path.join(REPO_ROOT, PLAN), 'utf8');
  const sh = (cmd, args) => ({ code: 0, stdout: args.includes('show') ? text : args.includes('--show-current') ? 'staging\n' : args.includes('rev-list') ? '0\n' : '', stderr: '' });
  const facts = await gather({ planPath: PLAN, runId: 'new', sh, main: REPO_ROOT, runs, adapter: {}, records: [], dryRun: false, headroom: null });
  assert.deepEqual(facts.liveRuns, ['live']);
  assert.deepEqual(judge(facts).warn.filter(w => w.code === 'live-run').map(w => w.detail), ['chain run live is live (its supervisor is running)']);
});

const row = (id, status = "TODO", extra = {}) => ({ id, status, owner: "agent", depends_on: [], kind: 'feature',
  acceptance_criteria: ['behaviour-test', 'docs-updated', 'suite-green'].map(covers => ({ covers, check: { command: 'npm test' } })), ...extra });
const noPrs = () => ({ error: null, holds: {}, unknown: [], locks: [] });

/** Facts for a run that is clear to start: one free task, nothing else going on. */
function clean() {
  return {
    planPath: "plans/demo/PLAN.md", runId: "demo-2026-10-02", main: "/main", base: "staging",
    plan: { ok: true, errors: [], tasks: [{ unit: 1, plan_unit: "first", task: T1 }] },
    planOnBase: { found: true, same: true },
    mainCheckout: { branch: "staging", dirty: [], behind: 0 },
    authorisation: { run: null, plan: "/main/plans/demo/authorisation.md" },
    baseCi: { status: "green", detail: "staging tip abc green" },
    prs: noPrs(), worktrees: [], liveRuns: [], stale: [],
    rows: { [T1]: row(T1) }, depStatus: {}, readinessRequired: true,
    dryRun: { ran: true, ok: true, detail: "dry run complete" },
  };
}
const codes = (list) => list.map((x) => x.code);

test("a run with nothing in its way: no block, no drop, no warn", () => {
  assert.deepEqual(judge(clean()), { block: [], drop: [], warn: [] });
});

test("blocks, drops and warns: each class from its own facts", () => {
  const f = clean();
  // BLOCK: every condition at once.
  Object.assign(f, {
    plan: { ...f.plan, ok: false, errors: ["limits.unit_cap: must be a positive integer"] },
    planOnBase: { found: true, same: false },
    baseCi: { status: "red", detail: "staging push run 9 concluded failure" },
    mainCheckout: { branch: "staging", dirty: [" M src/x.ts"], behind: 0 },
    authorisation: { run: null, plan: null },
    dryRun: { ran: true, ok: false, detail: "supervise --dry-run: unit 1 never ended" },
  });
  const v = judge(f);
  assert.deepEqual(codes(v.block), ["plan-invalid", "plan-not-landed", "base-red", "main-dirty", "authorisation-missing", "dry-run-failed"]);
  assert.match(v.block[1].detail, /differs from origin\/staging's copy/);
  assert.deepEqual(judge({ ...clean(), planOnBase: { found: false, same: false } }).block,
    [{ code: "plan-not-landed", detail: "plans/demo/PLAN.md is not on origin/staging: plans land through a PR before a run" }]);
  assert.deepEqual(codes(judge({ ...clean(), mainCheckout: { branch: "fix/x", dirty: [], behind: 0 } }).block), ["main-not-base"]);
  assert.match(judge({ ...clean(), mainCheckout: { branch: "staging", dirty: [], behind: 3 } }).block[0].detail, /3 commit\(s\) behind origin\/staging/);
  assert.deepEqual(codes(judge({ ...clean(), baseCi: { status: "indeterminate", detail: "could not read staging" } }).block), ["base-red"], "an unreadable base CI fails closed");
  assert.deepEqual(judge({ ...clean(), authorisation: { run: "/runs/demo/authorisation.md", plan: null } }).block, [], "the run's own grant is enough");
  assert.deepEqual(judge({ ...clean(), authorisation: { run: null, plan: null, standing: "/main/plans/STANDING-GRANT.md", outside: [] } }).block, [], "so is the standing grant, for a plan inside it");

  // DROP: one task per reason the default hand-out rule gives, and one free task kept.
  const d = clean();
  d.plan.tasks = [T1, T2, T3, T4, T5, T6, T7, T8, T9].map((task, i) => ({ unit: i < 5 ? 1 : 2, plan_unit: i < 5 ? "first" : "second", task }));
  d.rows = {
    [T1]: row(T1), // free
    [T2]: row(T2, "DONE"),
    [T3]: row(T3, "BLOCKED"),
    [T4]: row(T4, "TODO", { owner: "operator" }),
    [T5]: row(T5, "TODO", { depends_on: [DEP] }),
    [T6]: row(T6, "IN_PROGRESS"),
    [T7]: row(T7), // another lane's worktree with commits not on the base
    [T8]: row(T8), // held by an open PR, by the adapter's reading
    [T9]: null, // not in the ledger
  };
  d.depStatus = { [DEP]: "IN_PROGRESS" };
  d.worktrees = [
    { path: "/main/.claude/worktrees/chore-t-gggggggggggg-x", branch: "chore/t-gggggggggggg-x", ids: [T7], dirty: 0, ahead: 2 },
    { path: "/main/.claude/worktrees/chore-t-aaaaaaaaaaaa-merged", branch: "chore/t-aaaaaaaaaaaa-merged", ids: [T1], dirty: 0, ahead: 0 },
  ];
  d.prs = { ...noPrs(), holds: { [T8]: ["open PR #1101 declares it"] } };
  const dv = judge(d, { handOut: (r, c) => handOut(r, c) });
  assert.deepEqual(dv.block, []);
  const prev = process.env.ORBIT_BACKLOG_OPERATOR;
  process.env.ORBIT_BACKLOG_OPERATOR = "operator";
  try {
    assert.deepEqual(judge(d, { handOut }).drop.map((x) => [x.task, codes(x.reasons)]), [
      [T2, ["closed"]], [T3, ["blocked"]], [T4, ["owned_by_operator"]], [T5, ["unmet_dependencies"]],
      [T6, ["in_progress"]], [T7, ["held"]], [T8, ["held"]], [T9, ["not_found"]],
    ], `${T1} is free: a merged, clean worktree naming it holds nothing`);
  } finally { if (prev === undefined) delete process.env.ORBIT_BACKLOG_OPERATOR; else process.env.ORBIT_BACKLOG_OPERATOR = prev; }
  assert.match(dv.drop.find((x) => x.task === T5).reasons[0].detail, new RegExp(`${DEP} IN_PROGRESS`));
  assert.match(dv.drop.find((x) => x.task === T7).reasons[0].detail, /2 commit\(s\) not on staging/);
  assert.equal(dv.drop.find((x) => x.task === T8).reasons[0].detail, "open PR #1101 declares it");
  assert.deepEqual(dv.drop.find((x) => x.task === T6), { unit: 2, plan_unit: "second", task: T6, reasons: [{ code: "in_progress", detail: "status IN_PROGRESS: another lane has started it" }] });

  // WARN: said, never stopping the start.
  const w = clean();
  Object.assign(w, {
    baseCi: { status: "pending", detail: "staging push run 12 is in_progress" },
    stale: [{ id: "T-MMMMMMMMMMMM", pile: "closable" }, { id: T1, pile: "unblockable" }],
    prs: { ...noPrs(), locks: [{ kind: "migration", detail: "open PR #1200 carries a migration" }, { kind: "ratchet", detail: "open PR #1201 touches a ratchet file" }] },
    liveRuns: ["other-batch-2026-10-01"],
    worktrees: [{ path: "/main/.claude/worktrees/someone-else", branch: "fix/someone-else", ids: [], dirty: 4, ahead: 0 }],
  });
  const wv = judge(w);
  assert.deepEqual(wv.block, []);
  assert.deepEqual(codes(wv.warn), ["base-pending", "stale-rows", "migration-lock", "ratchet-lock", "live-run", "dirty-worktrees"]);
  assert.match(wv.warn[1].detail, /^1 stale row\(s\) outside the plan \(REFRESH them\): T-MMMMMMMMMMMM closable$/, "a stale row inside the plan is the plan's to handle");
  assert.equal(wv.warn[2].detail, "open PR #1200 carries a migration", "a lock warning is the adapter's own words");
  assert.match(formatVerdict(v, { planPath: "p", runId: "r" }), /^BLOCK \(6\): nothing starts until these are fixed$/m);
});

test("a dependency planned for an earlier unit is satisfiable: kept with a WARN; the same or a later unit, outside the plan, or dropped is a drop", () => {
  const f = clean();
  const X = "T-LLLLLLLLLLLL", Y = "T-MMMMMMMMMMMM";
  const units = { [T1]: 1, [X]: 1, [T4]: 1, [T2]: 2, [T3]: 2, [T5]: 3, [T6]: 3, [T7]: 3, [T8]: 3, [Y]: 3 };
  f.plan.tasks = Object.entries(units).map(([task, unit]) => ({ unit, plan_unit: `u${unit}`, task }));
  f.rows = {
    [T1]: row(T1),                                  // free
    [X]: row(X, "BLOCKED"),                         // dropped itself
    [T4]: row(T4, "TODO", { depends_on: [T5] }),    // waits on a later unit
    [T2]: row(T2, "TODO", { depends_on: [T1] }),    // waits on an earlier unit: kept
    [T3]: row(T3, "TODO", { depends_on: [T2] }),    // waits on its own unit
    [T5]: row(T5, "TODO", { depends_on: [DEP] }),   // waits on a task outside the plan
    [T6]: row(T6, "TODO", { depends_on: [X] }),     // waits on a dropped task: the cascade
    [T7]: row(T7, "TODO", { depends_on: [T1, T2] }), // two earlier units, one of them kept itself: kept
    [T8]: row(T8, "IN_PROGRESS", { depends_on: [T1] }), // satisfiable, but held for another reason
    [Y]: row(Y, "TODO", { depends_on: [T1, DEP] }), // one satisfiable, one not
  };
  f.depStatus = { [T1]: "TODO", [T2]: "TODO", [T5]: "TODO", [X]: "BLOCKED", [DEP]: "IN_PROGRESS" };
  const v = judge(f, { handOut });
  assert.deepEqual(v.block, []);
  const detail = (task) => v.drop.find((d) => d.task === task)?.reasons.find((r) => r.code === "unmet_dependencies")?.detail;
  assert.deepEqual(v.drop.map((d) => [d.task, codes(d.reasons)]), [
    [X, ["blocked"]], [T4, ["unmet_dependencies"]], [T3, ["unmet_dependencies"]], [T5, ["unmet_dependencies"]],
    [T6, ["unmet_dependencies"]], [T8, ["unmet_dependencies", "in_progress"]], [Y, ["unmet_dependencies"]],
  ]);
  assert.equal(detail(T4), `${T5} TODO: in a later unit (3), a plan-order fault`);
  assert.equal(detail(T3), `${T2} TODO: in the same unit (2), a plan-order fault`);
  assert.equal(detail(T5), `${DEP} IN_PROGRESS: outside the plan`);
  assert.equal(detail(T6), `${X} BLOCKED: dropped from this run (unit 1)`);
  assert.equal(detail(Y), `${T1} TODO: in an earlier unit (1); ${DEP} IN_PROGRESS: outside the plan`);
  assert.equal(detail(T8), `${T1} TODO: in an earlier unit (1)`);
  assert.deepEqual(v.warn.filter((w) => w.code === "in-plan-dependency"), [
    { code: "in-plan-dependency", task: T2, unit: 2, waits_on: [{ task: T1, unit: 1 }],
      detail: `${T2} (unit 2) waits on ${T1} (unit 1): kept, as units land in order; its unit's refresh drops it if that is still not DONE` },
    { code: "in-plan-dependency", task: T7, unit: 3, waits_on: [{ task: T1, unit: 1 }, { task: T2, unit: 2 }],
      detail: `${T7} (unit 3) waits on ${T1} (unit 1), ${T2} (unit 2): kept, as units land in order; its unit's refresh drops it if that is still not DONE` },
  ], "one WARN per kept task, naming the units it waits on");
  assert.match(formatVerdict(v, { planPath: "p", runId: "r" }), new RegExp(`^  in-plan-dependency +${T2} \\(unit 2\\) waits on`, "m"));

  // A project's own hand-out rule that drops for its own reason is not overridden.
  const own = judge(f, { handOut: (r, c) => (r.id === T2 ? { free: false, reasons: [{ code: "project_rule", detail: "no" }] } : handOut(r, c)) });
  assert.deepEqual(codes(own.drop.find((d) => d.task === T2).reasons), ["project_rule"]);
  assert.ok(own.drop.some((d) => d.task === T7), "and a task that waits on it cascades");
});

test("the default hand-out rule, and the adapter's replaces it", async () => {
  assert.deepEqual(handOut(row(T1)), { free: true, reasons: [] });
  assert.equal(handOut(row(T1, "IN_REVIEW")).reasons[0].code, "in_review");
  assert.deepEqual(handOut(null).reasons.map((r) => r.code), ["not_found"]);
  assert.deepEqual(handOut(row(T1, "BLOCKED", { owner: "operator", depends_on: [DEP] }), { statusOf: () => "TODO", holds: ["open PR #9 declares it"] }).reasons.map((r) => r.code),
    ["blocked", "owned_by_operator", "unmet_dependencies", "held"], "every reason is listed, in HAND_OUT_REASONS order");
  assert.ok(HAND_OUT_REASONS.includes("held"));
  assert.equal(DEFAULT_ADAPTER.handOut, handOut, "with no adapter the pre-flight uses Orbit's default rule");

  // A project's adapter: its own exports win; anything it does not export keeps Orbit's default.
  const dir = mkdtempSync(path.join(tmpdir(), "ready-adapter-"));
  const adapter = path.join(dir, "adapter.mjs");
  writeFileSync(adapter, "export const handOut = () => ({ free: false, reasons: [{ code: 'project_rule', detail: 'the project said no' }] });\nexport const unrelated = 1;\n");
  const proj = mkdtempSync(path.join(tmpdir(), "ready-adapter-project-"));
  spawnRunner("git", ["init", "-q", proj]); hermeticGit(proj);
  mkdirSync(path.join(proj, ".orbit"));
  writeFileSync(path.join(proj, ".orbit", "config.json"), JSON.stringify({ orbit: 1, name: "p", branches: { base: "main", protected: ["main"] }, adapter: "adapter.mjs" }));
  writeFileSync(path.join(proj, "adapter.mjs"), readFileSync(adapter));
  const a = await projectAdapter(proj);
  assert.equal(a.handOut(row(T1)).reasons[0].code, "project_rule");
  assert.equal(a.staleRows, DEFAULT_ADAPTER.staleRows);
  assert.ok(!("unrelated" in a), "only the adapter interface is taken from the module");
  rmSync(dir, { recursive: true, force: true });
  rmSync(proj, { recursive: true, force: true });
});

test("an incomplete open-PR reading is unknown, never free: a plan task no PR is seen to hold blocks the start", async () => {
  const f = clean();
  f.plan.tasks = [T1, T2].map((task) => ({ unit: 1, plan_unit: "first", task }));
  f.rows = { [T1]: row(T1), [T2]: row(T2) };
  f.prs = { error: "#1150 head moved twice while its files were read", holds: { [T1]: ["open PR #1101 declares it"] }, unknown: [T2], locks: [] };
  const v = judge(f);
  assert.deepEqual(codes(v.block), ["open-prs-unknown"]);
  assert.match(v.block[0].detail, new RegExp(`^the open-PR reading is incomplete \\(#1150 head moved twice[^)]*\\): whether an open PR holds ${T2} is unknown`));
  assert.deepEqual(v.drop.map((d) => [d.task, d.reasons.map((r) => r.detail)]), [[T1, ["open PR #1101 declares it"]]], "a positive hold stays a hold");
  // Every task held anyway: nothing unknown to block on, but the lock warnings may be short.
  f.plan.tasks = [{ unit: 1, plan_unit: "first", task: T1 }];
  f.prs = { ...f.prs, unknown: [] };
  assert.deepEqual([codes(judge(f).block), codes(judge(f).warn)], [[], ["open-prs-incomplete"]]);
  assert.deepEqual(codes(judge({ ...f, prs: { ...f.prs, error: null } }).warn), [], "a whole reading warns of nothing");

  // gather: an adapter that throws reading the PRs makes every plan task unknown, never free.
  const text = readFileSync(path.join(REPO_ROOT, PLAN), "utf8");
  const sh = (cmd, args) => ({ code: 0, stdout: args.includes("show") ? text : args.includes("--show-current") ? "staging\n" : args.includes("rev-list") ? "0\n" : "", stderr: "" });
  const facts = await gather({ planPath: PLAN, runId: "r", sh, main: REPO_ROOT, runs: path.join(REPO_ROOT, "no-such-runs-dir"), records: [], dryRun: false, headroom: null,
    adapter: { openPrHolds: () => { throw new Error("HTTP 502: Bad Gateway"); } } });
  assert.match(facts.prs.error, /^could not read the open PRs: HTTP 502: Bad Gateway$/);
  const planned = judge({ ...facts, plan: { ...facts.plan, tasks: [{ unit: 1, plan_unit: "first", task: T3 }] }, prs: { ...facts.prs, unknown: [T3] }, rows: { [T3]: row(T3) } });
  assert.ok(codes(planned.block).includes("open-prs-unknown"), "never read as no open PR holding it");
  assert.deepEqual(planned.drop, []);
});

test("headroom: gather reads it through the injected reader, and judge adds its blocks and warns", async () => {
  const at = Date.parse("2026-10-06T12:00:00Z");
  const readings = {
    at, memory: { level: 4, name: "critical", source: "kern.memorystatus_vm_pressure_level" }, cpu_idle_pct: 5, gpu: { utilization_pct: 20 },
    processes: { count: 100, limit: 2666 }, sessions: { count: 1, stale: 0, source: "registry" }, github: { remaining: 100, limit: 5000, reset: null },
    claude: { windows: [{ label: "7d", pct: 100, resets_at: "2026-10-09T10:00:00Z" }] }, codex: { windows: [] }, ci: { value: null, reason: "CI: gh run list: HTTP 502" },
    actions: { net: 1, budget: 100, pct: 1, blocked: false, resets_at: null },
  };
  const text = readFileSync(path.join(REPO_ROOT, PLAN), "utf8");
  const sh = (cmd, args) => ({ code: 0, stdout: args.includes("show") ? text : args.includes("--show-current") ? "staging\n" : args.includes("rev-list") ? "0\n" : "", stderr: "" });
  let askedFor = null;
  const facts = await gather({ planPath: PLAN, runId: "r", sh, main: REPO_ROOT, runs: path.join(REPO_ROOT, "no-such-runs-dir"), adapter: {}, records: [], dryRun: false,
    headroom: async (m) => { askedFor = m; return readings; } });
  assert.equal(askedFor, REPO_ROOT, "the headroom reader gets the main checkout");
  assert.deepEqual(facts.headroom.readings, readings);
  assert.equal(facts.headroom.thresholds.claudeBlockPct, 100, "the defaults, under the fixture project's own (it sets none)");
  const v = judge(facts);
  assert.deepEqual(codes(v.block).filter((c) => c.startsWith("headroom")), ["headroom-memory", "headroom-quota"]);
  assert.deepEqual(codes(v.warn).filter((c) => c.startsWith("headroom")), ["headroom-cpu", "headroom-github", "headroom-unknown"]);
  assert.deepEqual(codes(judge({ ...clean(), headroom: null }).block), [], "no headroom gathered: nothing added");
  const claudeLane = judge({ ...clean(), headroom: { readings: { ...readings,
    memory: { level: 1, name: "normal" }, claude: { windows: [] },
    codex: { windows: [{ label: "5h", pct: 100, resets_at: "2026-10-09T10:00:00Z" }] },
  }, thresholds: facts.headroom.thresholds } });
  assert.ok(![...claudeLane.block, ...claudeLane.warn].some(x => x.code === "headroom-quota"),
    "the actual chain launcher runs Claude: a full Codex account must not warn or gate it");

  assert.deepEqual(codes(judge({ ...clean(), headroom: { readings: { ...readings, memory: { level: 1, name: "normal", source: "x" }, claude: { windows: [] } }, thresholds: facts.headroom.thresholds } }).block), [],
    "a soft reading never blocks");
});

test("parseWorktrees reads git's porcelain list", () => {
  const text = "worktree /main\nHEAD abc\nbranch refs/heads/staging\n\nworktree /main/.claude/worktrees/x\nHEAD def\nbranch refs/heads/chore/t-aaaaaaaaaaaa-x\n\nworktree /tmp/detached\nHEAD 123\ndetached\n";
  assert.deepEqual(parseWorktrees(text), [
    { path: "/main", branch: "staging" }, { path: "/main/.claude/worktrees/x", branch: "chore/t-aaaaaaaaaaaa-x" }, { path: "/tmp/detached", branch: null },
  ]);
});

test("the default backlog reader and task-id extractor", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ready-records-"));
  mkdirSync(path.join(dir, "archive", "2026-10"), { recursive: true });
  writeFileSync(path.join(dir, "t-aaaaaaaaaaaa.md"), `---\nid: ${T1}\nstatus: TODO\nowner: agent\ndepends_on:\n  - ${DEP}\n---\n\nbody\n`);
  writeFileSync(path.join(dir, "archive", "2026-10", "t-kkkkkkkkkkkk.md"), `---\nid: ${DEP}\nstatus: DONE\n---\n`);
  writeFileSync(path.join(dir, "README.md"), "no front matter\n");
  const recs = loadBacklogRecords(dir).sort((a, b) => a.id.localeCompare(b.id));
  assert.deepEqual(recs, [
    { id: T1, status: "TODO", owner: "agent", depends_on: [DEP], kind: null, acceptance_criteria: [] },
    { id: DEP, status: "DONE", owner: null, depends_on: [], kind: null, acceptance_criteria: [] },
  ]);
  assert.equal(frontMatter("no front matter"), null);
  assert.deepEqual(extractTaskIds("chore/t-aaaaaaaaaaaa-x", "t-bbbbbbbbbbbb-y", "feat/nothing"), [T1, T2]);
  // a typed id (backlog_cli.mjs TYPES), in a branch and a folder name; a word that only looks like one is not
  assert.deepEqual(extractTaskIds("feat/bf-aaaaaaaaaaaa-fix-it", "nf-bbbbbbbbbbbb-new", "docs/the-installation"), ["BF-AAAAAAAAAAAA", "NF-BBBBBBBBBBBB"]);
  rmSync(dir, { recursive: true, force: true });
});

test("gather reads the plan, the main checkout, the adapter's answers, worktrees and the ledger, read-only", async () => {
  const text = readFileSync(path.join(REPO_ROOT, PLAN), "utf8");
  const WT = path.join(REPO_ROOT, ".claude/worktrees/chore-t-cccccccccccc-other");
  const calls = [];
  const ok = (stdout = "") => ({ code: 0, stdout, stderr: "" });
  const sh = (cmd, args) => {
    calls.push([cmd, ...args].join(" "));
    if (cmd === "git" && args.includes("show")) return ok(text);
    if (cmd === "git" && args.includes("--show-current")) return ok("staging\n");
    if (cmd === "git" && args.includes("worktree")) return ok(`worktree ${REPO_ROOT}\nbranch refs/heads/staging\n\nworktree ${WT}\nbranch refs/heads/chore/t-cccccccccccc-other\n`);
    if (cmd === "git" && args.includes("status")) return ok(args[1] === WT ? " M a.ts\n" : "");
    if (cmd === "git" && args.includes("rev-list")) return ok(args[1] === WT ? "1\n" : "0\n");
    return ok();
  };
  const records = [
    { id: T1, status: "TODO", owner: "agent", depends_on: [] },
    { id: T3, status: "IN_REVIEW", owner: "agent", depends_on: [] },
  ];
  const asked = [];
  const adapter = {
    baseCiStatus: ({ base }) => { asked.push(`ci ${base}`); return { status: "pending", detail: "staging push run 5 is in_progress" }; },
    openPrHolds: ({ tasks }) => { asked.push(`prs ${tasks.length}`); assert.ok(tasks.every((t) => "id" in t && "status" in t)); return { error: null, holds: {}, unknown: [], locks: [{ kind: "migration", detail: "open PR #77 carries a migration" }] }; },
    staleRows: (all) => all.filter((r) => r.status === "IN_REVIEW").map((r) => ({ id: r.id, pile: "closable" })),
  };
  const facts = await gather({ planPath: PLAN, runId: "ready-test", sh, main: REPO_ROOT, runs: path.join(REPO_ROOT, "no-such-runs-dir"), adapter, records, dryRun: false, headroom: null });
  assert.deepEqual(facts.plan, { provider: "claude", ok: true, errors: [], tasks: [], supervisorBrief: "briefs/SUPERVISOR-BRIEF.md", unitBrief: PLAN }, "a pool-only plan names no tasks to drop");
  assert.deepEqual(facts.planOnBase, { found: true, same: true });
  assert.deepEqual(facts.mainCheckout, { branch: "staging", dirty: [], behind: 0 });
  assert.equal(facts.baseCi.status, "pending");
  assert.deepEqual(asked, ["ci staging", "prs 0"]);
  assert.deepEqual(facts.worktrees, [{ path: WT, branch: "chore/t-cccccccccccc-other", ids: [T3], dirty: 1, ahead: 1 }]);
  assert.deepEqual(facts.stale, [{ id: T3, pile: "closable" }]);
  assert.deepEqual(facts.liveRuns, []);
  // Judge the verbs, not the checkout path: a worktree named for its branch can contain "merge".
  const verbs = calls.map((c) => c.split(REPO_ROOT).join("<repo>"));
  assert.ok(!verbs.some((c) => /^git .*\b(commit|push|merge|reset|checkout|switch|worktree (add|remove))\b|^gh pr (merge|create|close)/.test(c)), `read-only: ${verbs.join(" | ")}`);
  assert.ok(calls.includes(`git -C ${REPO_ROOT} fetch -q origin staging`), "the project's base branch is fetched");
  assert.deepEqual(codes(judge(facts).warn), ["base-pending", "stale-rows", "migration-lock", "dirty-worktrees"]);
  assert.deepEqual(codes(judge(facts).block), ["authorisation-missing"], "the fixture plan has no grant beside it");
});

test("the standing grant covers a plan inside it that has no grant of its own; outside it, or with the grant missing, the start blocks", async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "ready-grant-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const insidePlan = path.join(dir, "PLAN.md");
  writeFileSync(insidePlan, readFileSync(path.join(REPO_ROOT, PLAN), "utf8").replace("merge: none", "merge: coordinator"));
  const sh = (cmd, args) => ({ code: 0, stdout: args.includes("--show-current") ? "staging\n" : args.includes("rev-list") ? "0\n" : "", stderr: "" });
  const facts = (planPath, opts = {}) => gather({ planPath, runId: "r", sh, main: REPO_ROOT, runs: path.join(dir, "runs"), adapter: {}, records: [], dryRun: false, headroom: null, ...opts });
  const missingGrant = (f) => judge(f).block.find((b) => b.code === "authorisation-missing")?.detail;

  const inside = await facts(insidePlan);
  assert.deepEqual(inside.authorisation, { run: null, plan: null, standing: path.join(REPO_ROOT, STANDING_GRANT), outside: [], limits: [] });
  assert.equal(missingGrant(inside), undefined, "inside the standing grant: no grant of its own needed");

  const outside = await facts(PLAN);
  assert.deepEqual([outside.authorisation.standing, outside.authorisation.outside], [null, ["authorisation.merge is none, not coordinator"]]);
  assert.equal(missingGrant(outside), "no authorisation.md for run r, and none beside the plan, and the standing grant does not cover it (authorisation.merge is none, not coordinator)");

  const gone = path.join(dir, "no-such-grant.md");
  const missing = await facts(insidePlan, { standing: gone });
  assert.deepEqual([missing.authorisation.standing, missing.authorisation.outside], [null, [`${gone} is missing`]]);
  assert.match(missingGrant(missing), /the standing grant does not cover it \(.*no-such-grant\.md is missing\)$/);

  const none = await facts(insidePlan, { standing: null });
  assert.deepEqual(none.authorisation.outside, ["the project has no standing grant"], "a project without one");

  writeFileSync(path.join(dir, "authorisation.md"), "# Run authorisation: test\n");
  const own = await facts(insidePlan, { standing: gone });
  assert.equal(own.authorisation.plan, path.join(dir, "authorisation.md"));
  assert.equal(missingGrant(own), undefined, "a grant beside the plan still counts without the standing grant");
});

test("fails closed: a failed fetch or an unreadable behind-count blocks the start, never reads as up to date", async () => {
  assert.deepEqual(judge({ ...clean(), fetch: { ok: false, detail: "fatal: unable to access origin" } }).block,
    [{ code: "fetch-failed", detail: "could not fetch origin/staging (fatal: unable to access origin): every comparison with it would be stale" }]);
  const unread = judge({ ...clean(), mainCheckout: { branch: "staging", dirty: [], behind: null, behindError: "fatal: bad revision" } }).block;
  assert.deepEqual(codes(unread), ["main-not-base"]);
  assert.match(unread[0].detail, /cannot tell how far \/main is behind origin\/staging \(fatal: bad revision\)/);
  const text = readFileSync(path.join(REPO_ROOT, PLAN), "utf8");
  const world = (fail) => (cmd, args) => {
    if (cmd === "git" && args.includes("fetch") && fail === "fetch") return { code: 128, stdout: "", stderr: "fatal: could not read from remote repository\n" };
    if (cmd === "git" && args.includes("rev-list") && fail === "count") return { code: 128, stdout: "", stderr: "fatal: bad revision 'HEAD..origin/staging'\n" };
    if (cmd === "git" && args.includes("rev-list") && fail === "garbage") return { code: 0, stdout: "\n", stderr: "" };
    const out = args.includes("show") ? text : args.includes("--show-current") ? "staging\n" : args.includes("rev-list") ? "0\n" : "";
    return { code: 0, stdout: out, stderr: "" };
  };
  const facts = (fail) => gather({ planPath: PLAN, runId: "r", sh: world(fail), main: REPO_ROOT, runs: path.join(REPO_ROOT, "no-such-runs-dir"), adapter: {}, records: [], dryRun: false, headroom: null });
  const ok = await facts(null);
  assert.deepEqual([ok.fetch, ok.mainCheckout.behind], [{ ok: true, detail: "" }, 0]);
  const noFetch = await facts("fetch");
  assert.deepEqual(noFetch.fetch, { ok: false, detail: "fatal: could not read from remote repository" });
  assert.ok(codes(judge(noFetch).block).includes("fetch-failed"));
  for (const fail of ["count", "garbage"]) {
    const f = await facts(fail);
    assert.equal(f.mainCheckout.behind, null, `${fail}: unread, not zero`);
    assert.ok(codes(judge(f).block).includes("main-not-base"), fail);
  }
});

test("the dry run drives the plan through stub agents in a temporary runs dir", () => {
  const r = dryRunPlan({ sh: spawnRunner, main: REPO_ROOT, planPath: PLAN });
  assert.deepEqual([r.ran, r.ok], [true, true], r.detail);
  const bad = dryRunPlan({ sh: spawnRunner, main: REPO_ROOT, planPath: "plans/no-such-plan.md" });
  assert.deepEqual([bad.ran, bad.ok], [true, false]);
  assert.match(bad.detail, /^init: /);
});

test("CLI: usage errors exit 2", async () => {
  const err = { b: "", write(s) { this.b += s; } };
  assert.equal(await main(["only-a-plan.md"], { err }), 2);
  assert.equal(await main(["p.md", "bad id"], { err }), 2);
  assert.equal(await main(["p.md", "r", "--frobnicate"], { err }), 2);
  assert.match(err.b, /usage: ready\.mjs <plan> <run-id>/);
});


test('BATCH ready gates the plan provider rather than the supervisor provider', () => {
  const f = clean();
  f.plan.provider = 'codex';
  f.headroom = { readings: { at: Date.parse('2026-10-08T00:00:00Z'), memory: { level: 1 }, cpu_idle_pct: 90,
    processes: { count: 10, limit: 1000 }, github: { remaining: 90, limit: 100 }, ci: { queued: 0, in_progress: 0 },
    claude: { windows: [{ label: 'weekly', pct: 100, resets_at: '2026-10-09T00:00:00Z' }] }, codex: { windows: [] } }, thresholds: { claudeWarnPct: 80, claudeBlockPct: 100, codexWarnPct: 80, codexBlockPct: 100 } };
  assert.ok(![...judge(f).block, ...judge(f).warn].some(e => e.code === 'headroom-quota'));
  f.headroom.readings.codex.windows = [{ label: 'weekly', pct: 100, resets_at: '2026-10-09T00:00:00Z' }];
  assert.equal(judge(f).block.find(e => e.code === 'headroom-quota').provider, 'codex');
});

test("BF-MV3X4U6U59H7: a fetch that loses the ref-lock race is retried, up to three tries; other failures are not", async () => {
  const { fetchBase, FETCH_LOCK_RACE } = await import("../chain/ready.mjs");
  const race = { code: 1, stdout: "", stderr: "error: cannot lock ref 'refs/remotes/origin/main': is at 23b573b but expected f411127\n" };
  const ok = { code: 0, stdout: "", stderr: "" };
  const remote = { code: 128, stdout: "", stderr: "fatal: could not read from remote repository\n" };
  const stub = (answers) => { const calls = []; const sh = (cmd, args) => { calls.push([cmd, args]); return answers[Math.min(calls.length, answers.length) - 1]; }; return { sh, calls }; };
  const once = stub([race, ok]);
  assert.equal(fetchBase(once.sh, "/main", "main", { waitMs: 0 }).code, 0);
  assert.equal(once.calls.length, 2);
  assert.deepEqual(once.calls[0], ["git", ["-C", "/main", "fetch", "-q", "origin", "main"]]);
  const always = stub([race, race, race, ok]);
  assert.equal(fetchBase(always.sh, "/main", "main", { waitMs: 0 }).code, 1, "the third failure is returned");
  assert.equal(always.calls.length, 3);
  const dead = stub([remote, ok]);
  assert.equal(fetchBase(dead.sh, "/main", "main", { waitMs: 0 }).code, 128, "a remote error is not a race");
  assert.equal(dead.calls.length, 1);
  for (const line of ["error: cannot lock ref 'refs/remotes/origin/main'", "error: unable to update local ref", "error: cannot lock ref: '.git/refs/remotes/origin/main.lock': File exists"]) assert.ok(FETCH_LOCK_RACE.test(line), line);
  assert.ok(!FETCH_LOCK_RACE.test("fatal: could not read from remote repository"));
});

test('readiness drops drafts and cascades to planned dependents, while ready rows remain unchanged', () => {
  const f = clean();
  f.readinessRequired = true;
  const criteria = ['behaviour-test', 'docs-updated', 'suite-green'].map(covers => ({ covers, check: { command: 'npm test' } }));
  f.rows[T1] = row(T1, 'TODO', { kind: 'feature', acceptance_criteria: criteria });
  assert.deepEqual(judge(f), { block: [], drop: [], warn: [] });
  f.rows[T1].acceptance_criteria = [];
  f.plan.tasks.push({ unit: 2, plan_unit: 'second', task: T2 });
  f.rows[T2] = row(T2, 'TODO', { kind: 'feature', acceptance_criteria: criteria, depends_on: [T1] });
  f.depStatus[T1] = 'TODO';
  const v = judge(f);
  assert.deepEqual(v.drop.map(d => d.task), [T1, T2]);
  assert.deepEqual(v.drop[0].reasons.map(r => r.code), ['not_ready']);
  assert.deepEqual(v.drop[0].reasons[0].reasons.map(r => r.code), ['no_criteria']);
  assert.match(v.drop[1].reasons[0].detail, /dropped from this run/);
});

test('adapter readiness stays unknown without criteria or without opting in, never a DROP', () => {
  for (const extra of [{}, { acceptance_criteria: [] }]) {
    const f = clean();
    f.readinessRequired = false;
    f.rows[T1] = row(T1, 'TODO', extra);
    const v = judge(f);
    assert.deepEqual(v.drop, []);
    assert.deepEqual(v.warn.map(w => w.code), ['readiness-unknown']);
  }
  const f = clean();
  f.readinessRequired = true;
  delete f.rows[T1].acceptance_criteria;
  assert.deepEqual(judge(f).drop, []);
  assert.ok(judge(f).warn.some(w => w.code === 'readiness-unknown'));
});


test('gather carries builtin criteria into the real judge; custom record readers stay warning-only', async t => {
  const root = makeProject({ patch: c => { c.backlog.cli = 'bin/backlog_cli.mjs'; } });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(path.join(root, 'bin', 'backlog_cli.mjs'), '// fixture built-in CLI marker\n');
  const file = path.join(root, PLAN);
  const text = readFileSync(file, 'utf8').replaceAll('pool: "nothing: the dry agent does no unit work"', `tasks: [${T1}]`);
  writeFileSync(file, text);
  writeFileSync(path.join(root, 'backlog', 'readiness.md'), `---\n${JSON.stringify(row(T1, 'TODO', { acceptance_criteria: [] }))}\n---\n`);
  const sh = (cmd, args) => ({ code: 0, stdout: args.includes('show') ? text : args.includes('--show-current') ? 'staging\n' : args.includes('rev-list') ? '0\n' : '', stderr: '' });
  const opts = { planPath: PLAN, runId: 'readiness-test', main: root, sh, dryRun: false, headroom: null };
  const facts = await gather(opts);
  assert.equal(facts.plan.ok, true, facts.plan.errors.join('; '));
  assert.equal(facts.readinessRequired, true);
  assert.equal(facts.rows[T1].kind, 'feature');
  assert.deepEqual(facts.rows[T1].acceptance_criteria, []);
  assert.ok(judge(facts).drop.every(d => d.reasons.some(r => r.code === 'not_ready')));
  assert.equal(judge(facts).drop.length, 2);
  for (const record of [row(T1, 'TODO', { acceptance_criteria: [] }), { id: T1, status: 'TODO', owner: 'agent', depends_on: [] }]) {
    const custom = await gather({ ...opts, adapter: { loadBacklogRecords: () => [record] } });
    assert.equal(custom.readinessRequired, false);
    assert.deepEqual(judge(custom).drop, []);
    assert.equal(judge(custom).warn.filter(w => w.code === 'readiness-unknown').length, 2);
  }
});

test('BATCH and PROGRAM pre-flight gathers requireSpec and preserves sound specs before judging', async t => {
  const root = makeProject({ patch: c => { c.backlog.cli = 'bin/backlog_cli.mjs'; c.backlog.requireSpec = true; } });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(path.join(root, 'bin', 'backlog_cli.mjs'), '// fixture built-in CLI marker\n');
  const file = path.join(root, PLAN);
  const text = readFileSync(file, 'utf8').replaceAll('pool: "nothing: the dry agent does no unit work"', `tasks: [${T1}]`);
  writeFileSync(file, text);
  const taskFile = path.join(root, 'backlog', 'spec.md');
  const task = row(T1);
  task.acceptance_criteria.forEach((a, i) => { a.id = `AC${i + 1}`; });
  const save = () => writeFileSync(taskFile, `---\n${JSON.stringify(task)}\n---\n`);
  save();
  const sh = (cmd, args) => ({ code: 0, stdout: args.includes('show') ? text : args.includes('--show-current') ? 'staging\n' : args.includes('rev-list') ? '0\n' : '', stderr: '' });
  const gatherFacts = () => gather({ planPath: PLAN, runId: 'spec-test', main: root, sh, dryRun: false, headroom: null });
  const held = judge(await gatherFacts());
  assert.equal(held.drop.length, 2);
  assert.ok(held.drop.every(d => d.reasons.some(r => r.code === 'not_ready' && r.reasons.some(r => r.code === 'spec_missing'))));
  task.spec = { outputs: [{ kind: 'path', ref: 'x.mjs', ac: ['AC1', 'AC2'] }], effects: { writes: ['x.mjs'] } };
  save();
  assert.deepEqual(judge(await gatherFacts()).drop, [], 'gather must retain the block rather than dropping every task');
});

test('WONTFIX closure parity: BATCH preserves tags from files and keeps adapter refusals authoritative', async t => {
  const root = makeProject({ patch: c => { c.backlog.cli = 'bin/backlog_cli.mjs'; } });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(path.join(root, 'bin', 'backlog_cli.mjs'), '// fixture built-in CLI marker\n');
  const text = readFileSync(path.join(root, PLAN), 'utf8').replaceAll('pool: "nothing: the dry agent does no unit work"', `tasks: [${T1}]`);
  writeFileSync(path.join(root, PLAN), text);
  const file = path.join(root, 'backlog', 'closure.md');
  const put = tags => writeFileSync(file, `---\n${JSON.stringify(row(T1, 'TODO', { tags, depends_on: [DEP] }))}\n---\n`);
  writeFileSync(path.join(root, 'backlog', 'member.md'), `---\n${JSON.stringify(row(DEP, 'WONTFIX'))}\n---\n`);
  const sh = (cmd, args) => ({ code: 0, stdout: args.includes('show') ? text : args.includes('--show-current') ? 'staging\n' : args.includes('rev-list') ? '0\n' : '', stderr: '' });
  const opts = { planPath: PLAN, runId: 'closure-parity', main: root, sh, dryRun: false, headroom: null };
  put(['initiative-closure']);
  const facts = await gather(opts);
  assert.deepEqual(facts.rows[T1].tags, ['initiative-closure']);
  assert.equal(facts.depStatus[DEP], 'WONTFIX');
  assert.deepEqual(judge(facts).drop, []);
  const refusal = { code: 'unmet_dependencies', detail: 'adapter requires DONE for all edges' };
  assert.ok(judge(facts, { handOut: () => ({ free: false, reasons: [refusal] }) }).drop.every(d => d.reasons[0].detail === refusal.detail));
  put([]);
  const ordinary = await gather(opts);
  assert.equal(judge(ordinary).drop.length, 2);
  assert.ok(judge(ordinary).drop.every(d => d.reasons[0].code === 'unmet_dependencies'));
  for (const f of [facts, ordinary]) {
    f.depStatus[DEP] = null;
    assert.ok(judge(f).drop.every(d => /not found/.test(d.reasons[0].detail)));
  }
  // A WONTFIX member outside the plan must not hide a viable earlier open member.
  const waiting = clean();
  waiting.plan.tasks = [{ task: T1, unit: 1 }, { task: T2, unit: 2 }];
  waiting.rows[T2] = row(T2, 'TODO', { tags: ['initiative-closure'], depends_on: [T1, DEP] });
  waiting.depStatus = { [T1]: 'TODO', [DEP]: 'WONTFIX' };
  const verdict = judge(waiting);
  assert.deepEqual(verdict.drop, []);
  assert.deepEqual(verdict.warn.find(w => w.code === 'in-plan-dependency').waits_on, [{ task: T1, unit: 1 }]);
});
