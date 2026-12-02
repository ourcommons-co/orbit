#!/usr/bin/env node
// ready.mjs: the fire-time pre-flight for a batch run: block, drop, warn.
//
// Usage: orbit chain ready <plan> <run-id> [--json] [--no-dry-run]     (node chain/ready.mjs ...)
//
// Run from the project (its main checkout or a worktree of it); it reads the main checkout, where
// `run.mjs init` and the supervisor run. <base> is the project's base branch (branches.base). Three classes:
//
//   BLOCK  nothing starts until it is fixed:
//            plan-invalid         plan-check rejects the plan
//            fetch-failed         origin/<base> could not be fetched, so every comparison with it is stale
//            plan-not-landed      the plan is not on origin/<base>, or the main checkout's copy differs
//            base-red             the base tip's CI is red, or its state cannot be read (the adapter's
//                                 baseCiStatus; a project without one is not checked)
//            main-dirty           the main checkout has uncommitted changes
//            main-not-base        the main checkout is not on <base>, is behind origin/<base>, or how far
//                                 behind it is cannot be read
//            authorisation-missing  neither the run's authorisation.md nor the grant landed beside the plan,
//                                 and the plan is outside the project's standing grant (chain.standingGrant)
//            dry-run-failed       the plan's dry run (stub agents, a temp runs dir) does not finish
//            open-prs-unknown     the adapter's open-PR reading was incomplete, so whether an open PR
//                                 holds a plan task is unknown: never free
//            headroom-memory, headroom-quota, headroom-processes   the machine or the account cannot take another
//                                 lane: critical memory pressure, a spent Claude window with its reset ahead, the
//                                 user's processes at the block share of the limit (headroom.mjs)
//            headroom-actions-budget   a GitHub Actions budget spent with usage stopped: CI cannot run, so no unit
//                                 can pass ci-ok (chain.headroom.actionsBlock false makes it a warning)
//   DROP   a plan task to leave out of this run, with the operator's OK (start.mjs asks): any task the
//          hand-out rule (the adapter's handOut, else ops/hand_out.mjs) says is not free, meaning closed,
//          BLOCKED, the operator's own, unmet dependencies, or in another lane's hands (IN_PROGRESS,
//          IN_REVIEW, a branch or worktree naming it with edits or commits not on the base, or an open PR
//          the adapter says holds it). An unmet dependency's detail says which case it is: outside the plan,
//          in the same or a later unit (a plan-order fault), or dropped from this run (the cascade).
//          not_ready: built-in criteria fail ops/readiness.mjs; these drops cascade too.
//   WARN   readiness-unknown: custom records have no criteria or have not opted into the built-in verdict;
//          said, never stopping the start: in-plan-dependency, a task whose only hand-out reasons are
//          dependencies planned for earlier units of this plan and not dropped (kept: units land in order, and
//          each unit's refresh drops it if its dependency is still not DONE then); stale rows outside the plan (the adapter's staleRows), the
//          adapter's lock holders (and that some may be missing, when the open-PR reading was incomplete
//          but every plan task is held anyway), a base CI run still in flight, a live chain run, other
//          lanes' dirty worktrees, and the softer headroom readings (headroom-memory at warn, -quota, -cpu,
//          -github, -ci, -actions-budget, and headroom-unknown for any resource that could not be read: never a block;
//          headroom-sessions is program admission's alone, judged with the occupied lane count)
//
// Read-only: it fetches origin/<base> and reads git, gh and the ledger, and it never lands, merges,
// enqueues or waits on another lane's work. The dry run uses a temporary runs dir. `gather` collects the
// facts (every effect through an injectable runner, the adapter through an injectable module) and `judge`
// is pure but for the hand-out rule, which gather's adapter supplies.
//
// The adapter (docs/ADAPTER.md) may export: loadBacklogRecords(main, backlogDir), staleRows(records),
// baseCiStatus({ main, base, sh }), openPrHolds({ main, sh, tasks: [{ id, status }] }), extractTaskIds(...names), handOut.
//
// Exit: 0 no block, 1 a block, 2 usage.
import { dependencySatisfied } from '../ops/hand_out.mjs';
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadProject, optionalProject } from "../plugin/lib/config.mjs";
import { githubWaitFacts } from '../lib/backlog-wait-facts.mjs';
import { builtinBacklog } from '../lib/builtin-backlog.mjs';
import { readiness } from '../ops/readiness.mjs';
import { handOut as defaultHandOut } from "../ops/hand_out.mjs";
import { extractTaskIds as defaultExtractTaskIds, loadBacklogRecords as readBacklogRecords } from "./backlog_records.mjs";
import { CHAIN, checkPlan, REPO_ROOT, STANDING_GRANT, standingGrantLimitProblems, standingGrantProblems } from "./plan-check.mjs";
import { pidAlive, readLog, runIsLive } from "./run.mjs";
import { judgeHeadroom, machineReaders, readHeadroom, thresholdsFrom } from "./headroom.mjs";

const HERE = import.meta.dirname;
import { runPath, validRunId } from "../plugin/lib/paths.mjs";
const BASE = CHAIN.base;
const TRUNK = `origin/${BASE}`;

/** Orbit's defaults for everything the pre-flight asks a project (docs/ADAPTER.md). */
export const DEFAULT_ADAPTER = Object.freeze({
  loadBacklogRecords: (main, backlogDir, options) => (backlogDir ? readBacklogRecords(path.join(main, backlogDir), options) : []),
  staleRows: () => [],
  baseCiStatus: () => ({ status: "green", detail: "not checked: the project's adapter has no baseCiStatus" }),
  openPrHolds: () => ({ error: null, holds: {}, unknown: [], locks: [] }),
  extractTaskIds: defaultExtractTaskIds,
  handOut: defaultHandOut,
});

/** The project's adapter over the defaults: its Orbit config's adapter module, if any. */
export async function projectAdapter(main) {
  const file = optionalProject(main)?.adapter;
  if (!file) return { ...DEFAULT_ADAPTER };
  const mod = await import(pathToFileURL(file).href);
  return { ...DEFAULT_ADAPTER, ...Object.fromEntries(Object.entries(mod).filter(([k, v]) => k in DEFAULT_ADAPTER && typeof v === "function")) };
}

// The adapter the last gather used, for judge's hand-out rule (start.mjs calls gather, then judge).
let lastAdapter = DEFAULT_ADAPTER;

/** Default runner: never throws, returns {code, stdout, stderr}. */
export function spawnRunner(cmd, args, { cwd, env, timeout } = {}) {
  const r = spawnSync(cmd, args, { cwd, timeout, env: { GIT_TERMINAL_PROMPT: "0", ...process.env, ...(env ?? {}) }, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  return { code: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr || r.error?.message || "" };
}

const lastLine = (s) => String(s || "").trim().split("\n").filter(Boolean).pop() || "";

/** Two fetches into one .git at the same moment race on a ref lock (BF-MV3X4U6U59H7: a unit launched while its
 * predecessor's merge was being fetched elsewhere). That is transient, so it is retried; anything else is not. */
export const FETCH_LOCK_RACE = /cannot lock ref|unable to update local ref|\.lock': File exists/;
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
export function fetchBase(sh, main, base, { attempts = 3, waitMs = 1000 } = {}) {
  let r;
  for (let n = 1; n <= attempts; n++) {
    r = sh("git", ["-C", main, "fetch", "-q", "origin", base]);
    if (r.code === 0 || !FETCH_LOCK_RACE.test(`${r.stderr}\n${r.stdout}`) || n === attempts) return r;
    pause(waitMs);
  }
  return r;
}

/** The main checkout: the parent of the shared git dir, so a run from any worktree of the project finds it. */
export function mainCheckout(sh = spawnRunner, from = REPO_ROOT) {
  const r = sh("git", ["-C", from, "rev-parse", "--path-format=absolute", "--git-common-dir"]);
  if (r.code !== 0) throw new Error(`cannot find the main checkout: ${lastLine(r.stderr)}`);
  return path.dirname(r.stdout.trim());
}

/** `git worktree list --porcelain` as [{path, branch}] (branch without refs/heads/, or null). */
export function parseWorktrees(text) {
  const out = [];
  for (const block of String(text).split(/\n\n+/)) {
    const wt = /^worktree (.+)$/m.exec(block)?.[1]; // safety-allow: regular-expression match, no child process
    if (!wt) continue;
    out.push({ path: wt, branch: /^branch refs\/heads\/(.+)$/m.exec(block)?.[1] ?? null }); // safety-allow: regular-expression match, no child process
  }
  return out;
}

/** Every task a plan names, with the unit it sits in. */
export const planTasks = (plan) => (plan?.units ?? []).flatMap((u, i) => (u.scope?.tasks ?? []).map((task) => ({ unit: i + 1, plan_unit: u.id, task })));

/**
 * Collect the facts `judge` needs. Every git, gh and file read goes through `sh`, the adapter or the
 * injected records, so a test can hand in a world. Returns plain data.
 */
export async function gather({ planPath, runId, sh = spawnRunner, main = mainCheckout(sh), runs = path.join(main, ".orbit", "chain"),
  adapter = null, records = null, dryRun = true, standing = STANDING_GRANT ? path.join(main, STANDING_GRANT) : null, backlogDir = null, isAlive = pidAlive,
  headroom = (m) => readHeadroom({ readers: machineReaders({ main: m }) }) } = {}) {
  runPath(runs, runId);
  const a = adapter ? { ...DEFAULT_ADAPTER, ...adapter } : await projectAdapter(main);
  lastAdapter = a;
  const abs = path.resolve(main, planPath);
  const rel = path.relative(main, abs).split(path.sep).join("/");
  const facts = { planPath: rel, runId, main, base: BASE };

  // The plan, as plan-check reads it, and as origin/<base> holds it.
  const text = existsSync(abs) ? readFileSync(abs, "utf8") : null;
  const checked = text === null ? { ok: false, errors: [`${rel} does not exist in ${main}`], plan: null } : checkPlan(text, { planPath: rel, root: main });
  facts.plan = { provider: checked.plan?.engine.provider ?? "claude", ok: checked.ok, errors: checked.errors ?? [], tasks: checked.ok ? planTasks(checked.plan) : [],
    supervisorBrief: checked.plan?.briefs?.supervisor ?? null, unitBrief: checked.plan?.briefs?.unit ?? null };
  // A failed fetch is a block of its own (judge): every origin/<base> read below would be stale.
  const fetched = fetchBase(sh, main, BASE);
  facts.fetch = { ok: fetched.code === 0, detail: fetched.code === 0 ? "" : lastLine(fetched.stderr || fetched.stdout) || `git fetch exited ${fetched.code}` };
  const onBase = sh("git", ["-C", main, "show", `${TRUNK}:${rel}`]);
  facts.planOnBase = { found: onBase.code === 0, same: onBase.code === 0 && onBase.stdout === text };

  // The main checkout the supervisor and the agents start from.
  const branch = sh("git", ["-C", main, "branch", "--show-current"]).stdout.trim();
  const status = sh("git", ["-C", main, "status", "--porcelain"]);
  // An unreadable count is null, never zero: judge blocks on it rather than calling the checkout up to date.
  const behind = sh("git", ["-C", main, "rev-list", "--count", `HEAD..${TRUNK}`]);
  const count = behind.code === 0 && /^\d+$/.test(behind.stdout.trim()) ? Number(behind.stdout.trim()) : null;
  facts.mainCheckout = { branch, dirty: status.code !== 0 ? ["cannot read git status"] : status.stdout.split("\n").filter(Boolean), behind: count };
  if (count === null) facts.mainCheckout.behindError = lastLine(behind.stderr || behind.stdout) || `git rev-list exited ${behind.code}`;

  // The grant: the run's own, the one landed beside the plan, or the project's standing grant for a plan
  // inside it (start.mjs puts the first it finds of the last two in the run). `outside` is why the standing
  // grant does not cover this plan, for the block's detail.
  const grantPaths = { run: path.join(runs, runId, "authorisation.md"), plan: path.join(path.dirname(abs), "authorisation.md"), standing };
  const outside = !checked.ok ? ["the plan does not validate"] : !standing ? ["the project has no standing grant"]
    : !existsSync(standing) ? [`${standing} is missing`] : standingGrantProblems(checked.plan);
  facts.authorisation = { run: existsSync(grantPaths.run) ? grantPaths.run : null, plan: existsSync(grantPaths.plan) ? grantPaths.plan : null,
    standing: outside.length ? null : grantPaths.standing, outside,
    limits: checked.ok ? standingGrantLimitProblems(checked.plan) : [] };

  // The base branch's CI at its tip, by the project's own reading.
  try {
    const c = await a.baseCiStatus({ main, base: BASE, sh });
    facts.baseCi = { status: c.status, detail: c.detail };
  } catch (e) { facts.baseCi = { status: "indeterminate", detail: `could not read ${BASE}'s CI: ${e.message}` }; }

  // Worktrees: which carry edits or commits not on the base, and which ids they name.
  const worktrees = sh("git", ["-C", main, "worktree", "list", "--porcelain"]);
  if (worktrees.code !== 0) throw new Error("cannot inspect worktrees");
  const wts = parseWorktrees(worktrees.stdout).filter((w) => path.resolve(w.path) !== path.resolve(main));
  facts.worktrees = wts.map((w) => {
    const status = sh("git", ["-C", w.path, "status", "--porcelain"]);
    const count = sh("git", ["-C", w.path, "rev-list", "--count", `${TRUNK}..HEAD`]);
    if (status.code !== 0 || count.code !== 0 || !/^\d+$/.test(count.stdout.trim())) throw new Error("cannot inspect worktree changes");
    const dirty = status.stdout.split("\n").filter(Boolean).length;
    const ahead = Number(count.stdout.trim());
    return { path: w.path, branch: w.branch, ids: a.extractTaskIds(w.branch ?? "", path.basename(w.path)), dirty, ahead };
  });

  // The ledger, as the main checkout holds it (behind origin/<base> is a block of its own).
  let dir = backlogDir;
  if (dir === null) dir = optionalProject(main)?.backlog?.dir ?? "";
  const project = optionalProject(main);
  // Only Orbit's built-in records opt into its kind/criteria semantics. Custom adapters keep their contract.
  facts.requireSpec = project?.backlog?.requireSpec === true;
  facts.readinessRequired = builtinBacklog(main, project?.backlog) && a.loadBacklogRecords === DEFAULT_ADAPTER.loadBacklogRecords;
  const all = records ?? await a.loadBacklogRecords(main, dir, { typedWaits: facts.readinessRequired });
  const byId = new Map(all.map((r) => [r.id, r]));
  facts.rows = Object.fromEntries(facts.plan.tasks.map(({ task }) => {
    const f = byId.get(task);
    return [task, f ? { id: f.id, status: f.status, owner: f.owner ?? null, route: f.route ?? null, depends_on: f.depends_on ?? [],
      ...(facts.readinessRequired && Object.hasOwn(f, 'waits_for') ? { waits_for: f.waits_for } : {}),
      ...(Object.hasOwn(f, 'tags') ? { tags: f.tags } : {}),
      ...(Object.hasOwn(f, 'kind') ? { kind: f.kind } : {}),
      ...(Object.hasOwn(f, 'spec') ? { spec: f.spec } : {}),
      ...(Object.hasOwn(f, 'acceptance_criteria') ? { acceptance_criteria: f.acceptance_criteria } : {}) } : null];
  }));
  const planRows = Object.values(facts.rows);
  facts.waitFacts = githubWaitFacts(planRows, main, (args, cwd) => {
    const result = sh('gh', args, { cwd, timeout: 4000 });
    return result.code === 0 ? result.stdout : '';
  });
  const refs = planRows.flatMap(r => [...(r?.depends_on ?? []),
    ...(Array.isArray(r?.waits_for) ? r.waits_for.filter(w => w?.kind === 'task').map(w => w.ref) : [])]);
  facts.depStatus = Object.fromEntries([...new Set(refs)].map((d) => [d, byId.get(d)?.status ?? null]));
  facts.stale = await a.staleRows(all);

  // Open PRs, by the project's own rule: which hold which plan task (each with its status, for a rule that
  // judges an archive by it), which hold a lock, and whether the reading was whole (error: why not; unknown:
  // plan tasks no PR is seen to hold but none can be ruled out).
  const planTasks_ = facts.plan.tasks.map((t) => ({ id: t.task, status: facts.rows[t.task]?.status ?? null }));
  try {
    const prs = await a.openPrHolds({ main, sh, tasks: planTasks_ });
    facts.prs = { error: prs.error ?? null, holds: prs.holds ?? {}, unknown: prs.unknown ?? [], locks: prs.locks ?? [] };
  } catch (e) {
    facts.prs = { error: `could not read the open PRs: ${e.message}`, holds: {}, unknown: planTasks_.map((t) => t.id), locks: [] };
  }

  // The same PID-aware liveness as status, Ops tiles and BACKLOG claims.
  facts.liveRuns = existsSync(runs) ? readdirSync(runs, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).filter((id) => {
    const dir = path.join(runs, id), file = path.join(dir, 'run.json');
    const run = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
    return runIsLive(readLog(dir), { run, runId: id, root: main, isAlive });
  }) : [];

  // The machine's and the account's headroom (headroom.mjs): null when the caller reads none.
  facts.headroom = headroom ? { readings: await headroom(main), thresholds: thresholdsFrom(CHAIN.headroom) } : null;

  facts.dryRun = dryRun ? dryRunPlan({ sh, main, planPath: rel }) : { ran: false, ok: true, detail: "skipped (--no-dry-run)" };
  return facts;
}

/** The plan's dry run: stub agents through run.mjs in a temporary runs dir, two units at most. */
export function dryRunPlan({ sh = spawnRunner, main, planPath }) {
  const dir = mkdtempSync(path.join(tmpdir(), "chain-ready-"));
  const env = { CHAIN_RUNS_DIR: dir, CHAIN_REPO_ROOT: main };
  const run = path.join(HERE, "run.mjs");
  try {
    const init = sh("node", [run, "init", planPath, "dry", "--unit-cap", "2"], { cwd: main, env });
    if (init.code !== 0) return { ran: true, ok: false, detail: `init: ${lastLine(init.stderr || init.stdout)}` };
    writeFileSync(path.join(dir, "dry", "authorisation.md"), "dry run: the pre-flight's own grant\n");
    const sup = sh("node", [run, "supervise", "dry", "--dry-run"], { cwd: main, env });
    return sup.code === 0 ? { ran: true, ok: true, detail: lastLine(sup.stdout) } : { ran: true, ok: false, detail: `supervise --dry-run: ${lastLine(sup.stderr || sup.stdout)}` };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** Apply the yolo grant to a verdict; callers report the separate limit fault at their existing refusal point. */
export function yoloVerdict(verdict, facts, yolo) {
  return {
    ...verdict,
    block: yolo.yolo ? verdict.block.filter(b => b.code !== 'authorisation-missing') : verdict.block,
    limit: yolo.yolo && facts.authorisation.limits?.length
      ? { code: 'yolo-limits', detail: facts.authorisation.limits.join('; ') } : null,
  };
}

/**
 * The verdict, from facts alone. Pure, given the hand-out rule (default: the adapter gather last used).
 * @returns {{block: {code, detail}[], drop: {unit, plan_unit, task, reasons}[], warn: {code, detail}[]}}
 */
export function judge(f, { handOut = lastAdapter.handOut } = {}) {
  const block = [], drop = [], warn = [];
  const B = (code, detail) => block.push({ code, detail }), W = (code, detail) => warn.push({ code, detail });
  const base = f.base ?? BASE, trunk = `origin/${base}`;

  if (!f.plan.ok) B("plan-invalid", f.plan.errors.join("; "));
  if (f.fetch?.ok === false) B("fetch-failed", `could not fetch ${trunk}${f.fetch.detail ? ` (${f.fetch.detail})` : ""}: every comparison with it would be stale`);
  if (!f.planOnBase.found) B("plan-not-landed", `${f.planPath} is not on ${trunk}: plans land through a PR before a run`);
  else if (!f.planOnBase.same) B("plan-not-landed", `${f.planPath} in ${f.main} differs from ${trunk}'s copy`);
  if (f.baseCi.status === "red" || f.baseCi.status === "indeterminate") B("base-red", f.baseCi.detail);
  else if (f.baseCi.status === "pending") W("base-pending", f.baseCi.detail);
  if (f.mainCheckout.dirty.length) B("main-dirty", `${f.main} has ${f.mainCheckout.dirty.length} uncommitted change(s): ${f.mainCheckout.dirty.slice(0, 3).join("; ")}`);
  if (f.mainCheckout.branch !== base) B("main-not-base", `${f.main} is on ${f.mainCheckout.branch || "a detached HEAD"}, not ${base}`);
  else if (!Number.isInteger(f.mainCheckout.behind)) B("main-not-base", `cannot tell how far ${f.main} is behind ${trunk}${f.mainCheckout.behindError ? ` (${f.mainCheckout.behindError})` : ""}: pull it (Ops PULL) and run the pre-flight again`);
  else if (f.mainCheckout.behind > 0) B("main-not-base", `${f.main} is ${f.mainCheckout.behind} commit(s) behind ${trunk}: pull it (Ops PULL)`);
  if (!f.authorisation.run && !f.authorisation.plan && !f.authorisation.standing) {
    const why = f.authorisation.outside?.length ? `, and the standing grant does not cover it (${f.authorisation.outside.join("; ")})` : "";
    B("authorisation-missing", `no authorisation.md for run ${f.runId}, and none beside the plan${why}`);
  }
  if (f.dryRun.ran && !f.dryRun.ok) B("dry-run-failed", f.dryRun.detail);

  // DROP: the plan's named tasks, judged by the one hand-out rule. The open PRs that hold one come from
  // the project's open-PR rule; no diff is read here, and a BLOCKED row is dropped anyway. An incomplete
  // reading proves no task free: one no PR is seen to hold is unknown, and blocks.
  const unknown = new Set(f.prs.unknown);
  if (unknown.size) B("open-prs-unknown", `the open-PR reading is incomplete (${f.prs.error ?? "no reason given"}): whether an open PR holds ${[...unknown].join(", ")} is unknown, and lock holders may be missing; read it again (run the pre-flight again)`);
  const holdsFor = (id) => [
    ...(f.prs.holds[id] ?? []),
    ...f.worktrees.filter((w) => w.ids.includes(id) && (w.dirty || w.ahead)).map((w) => `worktree ${w.path} (${w.branch ?? "detached"}): ${[w.ahead && `${w.ahead} commit(s) not on ${base}`, w.dirty && `${w.dirty} changed file(s)`].filter(Boolean).join(", ")}`),
  ];
  // A dependency planned for an earlier unit of this plan is satisfiable: units land in order, each through a merged
  // pull request before the next starts. A task held back by such dependencies alone is kept, with a WARN, unless
  // the dependency itself is dropped (the cascade); a dependency in the same or a later unit is a plan-order fault.
  // The tasks are judged in unit order, so a dependency's own verdict is known before its dependents'.
  const unitOf = new Map();
  for (const t of f.plan.tasks) if (!unitOf.has(t.task)) unitOf.set(t.task, t.unit);
  const dropped = new Set();
  const statusOf = (d) => f.depStatus[d] ?? null;
  const depCase = (d, unit) => {
    const u = unitOf.get(d);
    if (u === undefined) return { ok: false, why: "outside the plan" };
    if (dropped.has(d)) return { ok: false, why: `dropped from this run (unit ${u})` };
    if (u === unit) return { ok: false, why: `in the same unit (${u}), a plan-order fault` };
    if (u > unit) return { ok: false, why: `in a later unit (${u}), a plan-order fault` };
    return { ok: true, why: `in an earlier unit (${u})` };
  };
  for (const t of [...f.plan.tasks].sort((a, b) => a.unit - b.unit)) {
    const row = f.rows[t.task] ?? null;
    const verdict = handOut(row, { statusOf, waitFacts: f.waitFacts, holds: holdsFor(t.task) });
    const ready = row ? readiness(row, { requireSpec: f.requireSpec }) : null;
    const readinessReasons = [];
    if (row && (ready.unknown || !f.readinessRequired)) {
      warn.push({ code: 'readiness-unknown', task: t.task, unit: t.unit,
        detail: `${t.task}: ${ready.unknown ? 'the row supplies no acceptance criteria' : 'custom backlog readiness has not opted into the built-in verdict'}; its hand-out rule still decides dispatch` });
    } else if (ready && !ready.ready) {
      readinessReasons.push({ code: 'not_ready', detail: ready.reasons.map(r => `${r.code}${r.criterion != null ? ` (${r.criterion})` : ''}: ${r.detail}`).join('; '), reasons: ready.reasons });
    }
    if (verdict.free && !readinessReasons.length) continue;
    const unmet = (row?.depends_on ?? []).filter((d) => !dependencySatisfied(row, statusOf(d))).map((d) => ({ d, ...depCase(d, t.unit) }));
    const reasons = [...verdict.reasons, ...readinessReasons].map((r) => (r.code === "unmet_dependencies" && unmet.length
      ? { ...r, detail: unmet.map((u) => `${u.d} ${statusOf(u.d) ?? "not found"}: ${u.why}`).join("; ") } : r));
    if (unmet.length && unmet.every((u) => u.ok) && reasons.every((r) => r.code === "unmet_dependencies")) {
      const waits = unmet.map((u) => ({ task: u.d, unit: unitOf.get(u.d) }));
      warn.push({ code: "in-plan-dependency", task: t.task, unit: t.unit, waits_on: waits,
        detail: `${t.task} (unit ${t.unit}) waits on ${waits.map((w) => `${w.task} (unit ${w.unit})`).join(", ")}: kept, as units land in order; its unit's refresh drops it if that is still not DONE` });
      continue;
    }
    dropped.add(t.task);
    drop.push({ ...t, reasons });
  }

  const inPlan = new Set(f.plan.tasks.map((t) => t.task));
  const stale = f.stale.filter((s) => !inPlan.has(s.id));
  if (stale.length) W("stale-rows", `${stale.length} stale row(s) outside the plan (REFRESH them): ${stale.map((s) => `${s.id} ${s.pile}`).join(", ")}`);
  for (const l of f.prs.locks) W(`${l.kind}-lock`, l.detail);
  if (f.prs.error && !unknown.size) W("open-prs-incomplete", `the open-PR reading is incomplete (${f.prs.error}): lock holders may be missing`);
  for (const id of f.liveRuns) W("live-run", `chain run ${id} is live (its supervisor is running)`);
  if (f.headroom?.readings) {
    // Admission follows the unit plan; the supervisor remains Claude.
    const h = judgeHeadroom(f.headroom.readings, f.headroom.thresholds, { provider: f.plan.provider ?? "claude" });
    block.push(...h.block);
    warn.push(...h.warn);
  }
  const dirtyOthers = f.worktrees.filter((w) => w.dirty && !w.ids.some((id) => inPlan.has(id)));
  if (dirtyOthers.length) W("dirty-worktrees", `${dirtyOthers.length} other lane worktree(s) with uncommitted edits: ${dirtyOthers.slice(0, 5).map((w) => w.path).join(", ")}${dirtyOthers.length > 5 ? ", ..." : ""}`);
  return { block, drop, warn };
}

/** Explicit outside handoffs are authoritative drops even when the backlog still says TODO.
 * This runs after the injectable pre-flight, so every member start uses the program log evidence. */
export function outsideProgramDrops(verdict, entries, stage, plan) {
  const outside = new Map(entries.filter(e => e.event === 'task-dispatched-outside' && e.stage === stage).map(e => [e.task, e]));
  const drops = verdict.drop.map(d => ({ ...d, reasons: [...d.reasons] }));
  plan.units.forEach((unit, i) => {
    for (const task of unit.scope.tasks ?? []) {
      const e = outside.get(task);
      if (!e) continue;
      const reason = { code: 'dispatched_outside_program', detail: `dispatched outside the program at ${e.ts} in ${e.worktree}` };
      const existing = drops.find(d => d.task === task && d.unit === i + 1);
      if (existing) existing.reasons.unshift(reason);
      else drops.push({ task, unit: i + 1, plan_unit: unit.id, reasons: [reason] });
    }
  });
  return { ...verdict, drop: drops };
}

/** The verdict for a person. */
export function formatVerdict(v, { planPath, runId }) {
  const lines = [`pre-flight for run ${runId} on ${planPath}`];
  lines.push(`BLOCK (${v.block.length})${v.block.length ? ": nothing starts until these are fixed" : ""}`);
  for (const b of v.block) lines.push(`  ${b.code.padEnd(22)} ${b.detail}`);
  lines.push(`DROP (${v.drop.length})${v.drop.length ? ": plan tasks to leave out of this run, with the operator's OK" : ""}`);
  for (const d of v.drop) lines.push(`  unit ${d.unit} ${d.task}  ${d.reasons.map((r) => `${r.code}: ${r.detail}`).join("; ")}`);
  lines.push(`WARN (${v.warn.length})`);
  for (const w of v.warn) lines.push(`  ${w.code.padEnd(22)} ${w.detail}`);
  return lines.join("\n");
}

export async function main(argv, { out = process.stdout, err = process.stderr, ...opts } = {}) {
  const flags = new Set(argv.filter((a) => a.startsWith("--")));
  const [planPath, runId, ...rest] = argv.filter((a) => !a.startsWith("--"));
  const unknown = [...flags].filter((f) => !["--json", "--no-dry-run"].includes(f));
  if (!planPath || !validRunId(runId) || rest.length || unknown.length) {
    err.write("usage: ready.mjs <plan> <run-id> [--json] [--no-dry-run]\n");
    return 2;
  }
  const facts = await gather({ planPath, runId, dryRun: !flags.has("--no-dry-run"), ...opts });
  const verdict = judge(facts);
  out.write(flags.has("--json") ? `${JSON.stringify({ ...verdict, facts }, null, 2)}\n` : `${formatVerdict(verdict, { planPath: facts.planPath, runId })}\n`);
  return verdict.block.length ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}
