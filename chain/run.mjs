#!/usr/bin/env node
// run.mjs: the batch orchestrator's run driver. Everything a run does to its own state
// goes through here, so the run-log event contract and the stop, handover and relaunch
// rules are code rather than prose each session re-derives.
//
// The format of a plan and of the run log, and how to write a plan and start, watch and stop a
// run, are in docs/BATCH.md (orbit chain run is this file).
//
// A run lives in <runs>/<run-id>/ (default <main checkout>/.orbit/chain, gitignored and
// shared by every worktree; CHAIN_RUNS_DIR overrides it). `init` validates the plan with
// plan-check.mjs and snapshots it into run.json; every later command reads the snapshot,
// so editing the plan file mid-run changes nothing for that run.
//
//   init <plan> <run-id> [--first-unit N] [--smoke] [--unit-cap N] [--wall-clock-hours H]
//        [--budget-usd B] [--handover-pct P] [--body-file F] [--adopt]
//   preflight <run-id> <unit>                   launcher checks; prints key=value lines
//   log <run-id> <event> [--json '<fields>'] [--session <id>]
//   ack <run-id> --goal "<sentence>" [--unit N] [--read a,b] [--recovery]
//   boundary <run-id> --unit N [--pct P]        agent: go / continue / handover / stop
//   handover <run-id> <unit> [--body-file F] [--replace]
//   stop <run-id> --unit N --reason "<code>[: detail]"   logs stop, then summary
//   queue-check <run-id>                     supervisor: observe queued PRs once per round
//   next <run-id> [--wait <minutes>]            supervisor: launch / recover / wait / end
//   await-ack <run-id> <unit> --session <id> [--minutes M]   supervisor: did the launched agent ack
//   status <run-id> [--json]
//   supervise <run-id> --dry-run [--ack-timeout-seconds S] [--timeout-seconds S]
//
// Agents take CHAIN_RUN_ID, CHAIN_UNIT and CHAIN_SESSION_ID from the launcher; `--session`
// overrides the session a line is logged under. Exit: 0 ok, 1 refused or invalid,
// 2 usage error, 3 STOP present (preflight only), 4 the account's allowance is spent: <runs>/HOLD
// holds every run until its reset (preflight only; usage-limit.mjs).

import { reason } from '../lib/child-reason.mjs';
import { releaseStartup } from '../lib/activation-entry.mjs';
import { readLog, readRunProgramLog as readProgramLog, runIsLive as sharedRunIsLive, pidAlive as sharedPidAlive } from './run-state.mjs';
export { readLog } from './run-state.mjs';
import { acquireActivation } from '../lib/update-gate.mjs';
import { existsSync, mkdirSync, readFileSync, renameSync, appendFileSync, statSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { spawnFrozen as spawn, lifetimeUpdateFreeze } from "../lib/run-update-freeze.mjs";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { chainSession, codexCapacityIn, codexSessionUsage } from './codex.mjs';
import { claudeSessionUsage } from './usage.mjs';
import { readHold, usageLimitIn, writeHold } from "./usage-limit.mjs";
import { chainConfig, checkPlanObject, parsePlan, unitEntryFor, STANDARD_STOP_CODES, REPO_ROOT as SCRIPT_REPO_ROOT } from "./plan-check.mjs";
import { HARNESS_IDS, harness, isHarness, metering } from "./harnesses.mjs";
import { antigravitySessionUsage } from './antigravity.mjs';
import { mirrorSessionUsage } from './mirror.mjs';

import { programDir, programsDir } from './program-paths.mjs';
import { questionDeadline, unresolvedQuestions, decisionsParagraph } from './messages.mjs';
import { loadProgram, appendProgramEvent } from './program.mjs';
import { dryNow } from './dry-clock.mjs';
import { programBudget, claimFreeze, discoveryDeferred } from './program-model.mjs';
import { surface, containsSurface, programRecords } from './program-check.mjs';
import { runDecision } from '../lib/router/unattended.mjs';
import { buildDecision, unavailableDecision } from '../lib/router/dispatch.mjs';
import { launchContext, logRunLaunchEnd } from '../lib/router/launch-log.mjs';

const HERE = import.meta.dirname;
const LAUNCHER = path.join(HERE, "launch-agent.sh");
// How often next --wait and await-ack look again (CHAIN_WAIT_POLL_MS for the tests).
const WAIT_POLL_MS = Number(process.env.CHAIN_WAIT_POLL_MS) || 5_000;
import { writeAtomic, withLock } from "../plugin/lib/state.mjs";
import { optionalProject } from '../plugin/lib/config.mjs';
import { builtinBacklog } from '../lib/builtin-backlog.mjs';
import { TEMPLATE_POINTER } from '../ops/templates.mjs';
import { TASK_ID as TASK } from "../ops/backlog_cli.mjs";
import { runPath, containedPath } from "../plugin/lib/paths.mjs";

export function repoRoot() {
  return process.env.CHAIN_REPO_ROOT ? path.resolve(process.env.CHAIN_REPO_ROOT) : SCRIPT_REPO_ROOT;
}

/** <main checkout>/.orbit/chain, unless CHAIN_RUNS_DIR says otherwise. */
export function runsDir() {
  if (process.env.CHAIN_RUNS_DIR) return path.resolve(process.env.CHAIN_RUNS_DIR);
  const res = spawnSync("git", ["-C", repoRoot(), "rev-parse", "--path-format=absolute", "--git-common-dir"], { encoding: "utf8" });
  if (res.status !== 0) throw new Error("cannot find the main checkout; set CHAIN_RUNS_DIR");
  return path.join(path.dirname(res.stdout.trim()), ".orbit", "chain");
}

// ---------------------------------------------------------------------------------------
// The run-log event contract. Every line carries ts, event and session_id. The fields
// below are what a watcher may rely on; a writer may add more, and an event name not in
// this table is an extension event that watchers ignore.

const COMMON_OPTIONAL = { note: "string", recovery: "bool", dry_run: "bool" };
export const EVENTS = Object.freeze({
  question: { required: { id: "uuid", to: "enum(supervisor|agent)", unit: "int|null", text: "string", timeout_minutes: "positive-int", context_id: "string" }, when: [{ is: { to: "agent" }, required: { unit: "int" } }] },
  answer: { required: { question_id: "string", via: "enum(run-dir|resume)", outcome: "enum(answered|no-transcript|hook-failed|budget-exhausted|late|unavailable)", text: "string", unit: "int|null" }, when: [{ is: { via: "resume" }, required: { agent_session_id: "string", fork_session_id: "string|null", cost_usd: "number|null" } }] },
  freeze: { required: { id: "uuid", reason: "string", context_id: "string" } },
  decision: { required: { text: "string", question_id: "string|null", freeze_id: "string|null", context_id: "string" } },
  "handover-written": { required: { unit: "int" } },
  "run-init": { required: { run_id: "string", batch: "string", plan: "string", plan_sha256: "string", first_unit: "int" }, optional: { smoke: "bool" } },
  "supervisor-start": { required: { run_id: "string", first_unit: "int" }, optional: { staging_tip: "string", pid: "int" } },
  "agent-launched": { required: { unit: "int", pid: "int", model: "string", budget_usd: "number|null" }, optional: { provider: "harness", agent_minutes: "number", model_provider: "string", host: "string", cli_version: "string", briefs: "briefs" } },
  "agent-time-limit": { required: { unit: "int", minutes: "number" } },
  "agent-usage": { required: { unit: "int", provider: "harness", usage: "usage", cost_usd: "number|null" }, optional: { throttled: "count", model_provider: "string", host: "string", model: "string", cli_version: "string" } },
  // A native-identity monitor's record of how its CLI ended (chain/mirror-agent.mjs): the adapter's state, never a
  // unit outcome. A unit ends only by the agent's own unit-end and the run's evidence; `answered` closes nothing.
  "agent-exited": { required: { unit: "int", provider: "harness", state: "enum(answered|failed|interrupted|unknown)", exit_code: "int|null" }, optional: { failure: "string", model_provider: "string", host: "string", model: "string", cli_version: "string" } },
  "guard-checked": { required: { unit: "int", guard: "guard" } },
  "handover-complete": { required: { unit: "int", agent_session_id: "string", pid: "int" } },
  "ack-timeout": { required: { unit: "int", agent_session_id: "string", pid: "int" } },
  "recovery-launched": { required: { unit: "int", agent_session_id: "string", pid: "int", reason: "string" } },
  "agent-killed": { required: { unit: "int", agent_session_id: "string", pid: "int", reason: "string" } },
  "supervisor-stop": { required: { reason: "reason" }, optional: { cost_usd: "number|null", usage: "usage" } },
  "agent-start": { required: { unit: "int" } },
  "unit-start": { required: { unit: "int", plan_unit: "string" }, optional: { staging_tip: "string", tasks: "tasks" } },
  "unit-dropped": { required: { unit: "int", plan_unit: "string", tasks: "tasks", reason: "string" } },
  "pr-opened": { required: { unit: "int", pr: "int" } },
  "backlog-refreshed": { required: { unit: "int", closable: "int", unblockable: "int", needs_human: "int" } },
  "task-minted": { required: { unit: "int", task: "task", pr: "int|null" }, optional: { title: "string", slot: "positive-int" } },
  "unit-end": {
    required: { unit: "int", pr: "int|null", merge_sha: "string|null", closed: "tasks", routed: "tasks" },
    optional: { filed: "tasks", minted: "tasks", found: "strings", migrations: "strings", usage: "usage", cost_usd: "number|null", throttled: "count", ci_attempts: "positive-int", lesson: "string", queued_files: "strings" },
  },
  "pr-landed": { required: { unit: "int", pr: "int", merge_sha: "string" } },
  "pr-ejected": { required: { unit: "int", pr: "int", reason: "string", head_sha: "string" }, optional: { requeued: "bool" } },
  "queue-revalidated": { required: { unit: "int", pr: "int", ejection_index: "count", files: "strings" }, optional: { queued_index: "count" } },
  "successor-held": { required: { unit: "int", pr: "int", queued_unit: "int", path: "string" } },
  context: { required: { unit: "int", pct: "number" } },
  "handover-ready": { required: { unit: "int", next_unit: "int" } },
  stop: { required: { unit: "int", reason: "reason" }, optional: { pr: "int" } },
  summary: {
    required: { units_done: "ints", prs: "ints", merge_shas: "strings", closed: "tasks", routed: "tasks", minted: "tasks", stop_reason: "reason" },
    optional: { found: "strings", usage: "usage", cost_usd: "number|null" },
  },
});

// A session's token counts (orbit chain usage --json, its `tokens`): these four, each a non-negative integer.
const USAGE_KEYS = ["input", "cache_creation", "cache_read", "output"];
const TTL_KEYS = ['cache_creation_5m', 'cache_creation_1h'];

function countersOk(value) {
  return typeOk(value, 'object') && USAGE_KEYS.every(k => typeOk(value[k], 'count'))
    && Object.keys(value).every(k => [...USAGE_KEYS, ...TTL_KEYS].includes(k))
    && TTL_KEYS.every(k => !(k in value) || typeOk(value[k], 'count|null'));
}

const TS = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/;

export function typeOk(value, type, stopCodes = STANDARD_STOP_CODES) {
  if (type.startsWith("enum(")) return type.slice(5, -1).split("|").includes(value);
  if (type.endsWith("|null")) return value === null || typeOk(value, type.slice(0, -5), stopCodes);
  switch (type) {
    case "object": return value !== null && typeof value === "object" && !Array.isArray(value);
    case "briefs": return typeOk(value, 'object') && Object.keys(value).length === 3
      && ['agent', 'unit', 'supervisor'].every(key => key in value && (value[key] === null
        || typeof value[key] === 'string' && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(value[key])));
    case "uuid": return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
    case "positive-int": return Number.isInteger(value) && value > 0;
    case "time": return typeof value === "string" && TS.test(value) && Number.isFinite(Date.parse(value));
    case "map(string→int)": return typeOk(value, "object") && Object.values(value).every(Number.isInteger);
    case "map(string→string)": return typeOk(value, "object") && Object.values(value).every(v => typeof v === "string");
    case "string": return typeof value === "string" && value !== "";
    case "string|null": return value === null || (typeof value === "string" && value !== "");
    case "int": return Number.isInteger(value);
    case "int|null": return value === null || Number.isInteger(value);
    case "number": return typeof value === "number" && Number.isFinite(value);
    case "number|null": return value === null || (typeof value === "number" && Number.isFinite(value));
    case "count": return Number.isInteger(value) && value >= 0;
    case "usage": {
      if (!typeOk(value, 'object')) return false;
      const { first_request, ...totals } = value;
      return countersOk(totals) && (!('first_request' in value) || first_request === null || countersOk(first_request));
    }
    case "bool": return typeof value === "boolean";
    case "guard": return value === "stopped" || value === "none";
    case "harness": return isHarness(value); // a key of the registry (chain/harnesses.mjs)
    case "task": return typeof value === "string" && TASK.test(value);
    case "tasks": return Array.isArray(value) && value.every((t) => typeof t === "string" && TASK.test(t));
    case "ints": return Array.isArray(value) && value.every(Number.isInteger);
    case "strings": return Array.isArray(value) && value.every((s) => typeof s === "string");
    case "reason": {
      if (typeof value !== "string") return false;
      const code = /^([a-z0-9-]+)(?:: .+)?$/.exec(value)?.[1]; // safety-allow: regular-expression match, no child process
      return Boolean(code && stopCodes.includes(code));
    }
    default: throw new Error(`unknown contract type ${type}`);
  }
}

/** Contract violations in one log line (an empty list when it conforms). */
export function validateEvent(entry, { stopCodes = STANDARD_STOP_CODES, events = EVENTS } = {}) {
  const errors = [];
  if (entry === null || typeof entry !== "object" || Array.isArray(entry)) return ["line is not a JSON object"];
  if (typeof entry.ts !== "string" || !TS.test(entry.ts)) errors.push("ts: must be an ISO-8601 UTC time");
  if (typeof entry.event !== "string" || !/^[a-z][a-z0-9-]*$/.test(entry.event)) errors.push("event: must be a lowercase event name");
  if (!("session_id" in entry) || !typeOk(entry.session_id, "string|null", stopCodes)) errors.push("session_id: must be a session id or null");
  const spec = events[entry.event];
  if (!spec) return errors; // an extension event: only the common fields are promised
  const required = { ...spec.required };
  for (const condition of spec.when ?? []) {
    if (Object.entries(condition.is).every(([key, value]) => entry[key] === value)) Object.assign(required, condition.required);
  }
  for (const [field, type] of Object.entries(required)) {
    if (!(field in entry)) errors.push(`${field}: required on ${entry.event}`);
    else if (!typeOk(entry[field], type, stopCodes)) errors.push(`${field}: must be ${describe(type)}`);
  }
  for (const [field, type] of Object.entries({ ...COMMON_OPTIONAL, ...spec.optional })) {
    if (field in entry && !typeOk(entry[field], type, stopCodes)) errors.push(`${field}: must be ${describe(type)}`);
  }
  if (entry.event === 'unit-end' && 'queued_files' in entry) {
    if (!Number.isInteger(entry.pr) || entry.pr <= 0 || entry.merge_sha !== null) errors.push('queued_files: requires pr and merge_sha: null');
    if (!Array.isArray(entry.queued_files) || !entry.queued_files.length) errors.push('queued_files: must name changed files');
    else for (const file of entry.queued_files) {
      try { if (surface(file).module) throw new Error('not a file'); }
      catch { errors.push('queued_files: must be canonical file paths'); break; }
    }
  }
  return errors;
}

function describe(type) {
  return {
    reason: "\"<code>\" or \"<code>: <detail>\" with a known stop code",
    tasks: "a list of backlog ids", task: "a backlog id", ints: "a list of integers", strings: "a list of strings",
    guard: "\"stopped\" or \"none\"", count: "a non-negative integer", harness: `a harness id (${HARNESS_IDS.join(" or ")})`,
    usage: `an object of ${USAGE_KEYS.join(", ")}, each a non-negative integer`,
  }[type] ?? type;
}

// ---------------------------------------------------------------------------------------
// Run state.

const now = () => new Date(dryNow()).toISOString().replace(/\.\d{3}Z$/, "Z");

/** Everything a command needs about one run. Throws when the run is not initialised. */
export function loadRun(runId) {
  const dir = runPath(runsDir(), runId);
  const file = path.join(dir, "run.json");
  if (!existsSync(file)) {
    throw new Error(`${dir} has no run.json: create the run with \`orbit chain run init <plan> ${runId}\` (--adopt for a run dir that already exists)`);
  }
  const run = JSON.parse(readFileSync(file, "utf8"));
  const plan = run.plan_snapshot;
  return {
    runId, dir, run, plan,
    entries: readLog(dir),
    stopFile: existsSync(path.join(dir, "STOP")),
    stopCodes: [...STANDARD_STOP_CODES, ...plan.stop.extra.map((s) => s.code)],
  };
}



/** The program's current registration; never trust a session supplied in the payload. */
export function runProgram(ctx) {
  if (!ctx.run.program) throw new Error('run is not a member of a program');
  return JSON.parse(readFileSync(path.join(programDir(ctx.run.program, programsDir(repoRoot())), 'program.json'), 'utf8'));
}
function checkMessage(ctx, entry) {
  const { event, session_id: session } = entry;
  if (['question', 'freeze', 'decision'].includes(event) || (event === 'answer' && entry.via === 'resume')) {
    const program = runProgram(ctx);
    if (program.terminal) throw new Error('program is terminal');
    if (!program.session_id || session !== program.session_id) throw new Error('session is not the registered program session');
    if (event !== 'answer' && entry.context_id !== ctx.run.program) throw new Error('context_id is not the run program');
  }
  const entries = ctx.entries;
  if (event === 'question') {
    if (entries.some(e => e.event === 'question' && e.id === entry.id)) throw new Error('question id already exists');
    if (unresolvedQuestions(entries).length) throw new Error('run has an open question; answer it or resolve its timeout with a decision');
  }
  if (event === 'freeze' && entries.some(e => e.event === 'freeze' && e.id === entry.id)) throw new Error('freeze id already exists');
  if (event === 'decision') {
    for (const [key, kind] of [['question_id', 'question'], ['freeze_id', 'freeze']]) {
      if (entry[key] !== null && !entries.some(e => e.event === kind && e.id === entry[key])) throw new Error(`unknown ${kind}`);
    }
  }
  if (event !== 'answer') return;
  const question = entries.find(e => e.event === 'question' && e.id === entry.question_id);
  if (!question) throw new Error('unknown question');
  if (entries.some(e => e.event === 'answer' && e.question_id === question.id && e.outcome !== 'late')) throw new Error('question already has an answer');
  const expired = Date.parse(entry.ts) >= questionDeadline(question);
  if (expired !== (entry.outcome === 'late')) throw new Error(expired ? 'answer is after the deadline; outcome must be late' : 'late answer before the deadline');
  if (entry.unit !== question.unit) throw new Error('answer unit differs from the question');
  if (entry.via === 'run-dir') {
    if (question.to !== 'supervisor') throw new Error('question is not addressed to supervisor');
    const supervisor = entries.filter(e => e.event === 'supervisor-start').at(-1)?.session_id;
    if (!supervisor || session !== supervisor) throw new Error('session is not the registered supervisor');
  } else {
    if (question.to !== 'agent') throw new Error('question is not addressed to agent');
    const ended = entries.filter(e => e.event === 'unit-end' && e.unit === question.unit).at(-1);
    if (!ended || ended.session_id !== entry.agent_session_id) throw new Error('agent_session_id did not end the question unit');
  }
}

/** A unit whose every task dropped at refresh is recorded once, as dropped, instead of started and ended. */
function checkDrop(ctx, entry) {
  if (entry.event === 'unit-start' && Array.isArray(entry.tasks) && !entry.tasks.length) {
    throw new Error('a unit with no task left after the refresh logs unit-dropped, not unit-start');
  }
  if (entry.event === 'unit-dropped' && ctx.entries.some(e => ['unit-start', 'unit-end', 'unit-dropped'].includes(e.event) && e.unit === entry.unit)) {
    throw new Error(`unit ${entry.unit} already started, ended or dropped`);
  }
}

/** Check and append under the same per-run lock, including all other run writers. */
export function appendEvent(ctx, event, fields = {}, session = chainSession() ?? null, { check = () => {}, lateAtDeadline = false } = {}) {
  return withLock(path.join(ctx.dir, 'lock'), () => {
    ctx.entries = readLog(ctx.dir);
    const entry = { ...fields, ts: now(), event, session_id: session || null };
    if (lateAtDeadline && event === 'answer') {
      const question = ctx.entries.find(e => e.event === 'question' && e.id === entry.question_id);
      if (question && Date.parse(entry.ts) >= questionDeadline(question)) entry.outcome = 'late';
    }
    const errors = validateEvent(entry, { stopCodes: ctx.stopCodes });
    if (errors.length) throw new Error(`${event} does not meet the event contract: ${errors.join('; ')}`);
    checkMessage(ctx, entry);
    checkDrop(ctx, entry);
    check(ctx, entry);
    appendFileSync(path.join(ctx.dir, 'log.jsonl'), `${JSON.stringify(entry)}\n`);
    ctx.entries.push(entry);
    // A stop summary is written before the agent exits. Refresh it under this same lock
    // when the monitor supplies the final session total, so persisted summaries include the tail.
    if (event === 'agent-usage') {
      logRunLaunchEnd(ctx.dir, session, entry, s => process.stderr.write(`${s}\n`));
      const previous = ctx.entries.findLast(e => e.event === 'summary');
      if (previous) {
        const summary = { ...summarise(ctx.entries, previous.stop_reason), ts: entry.ts, event: 'summary', session_id: session || null };
        appendFileSync(path.join(ctx.dir, 'log.jsonl'), `${JSON.stringify(summary)}\n`);
        ctx.entries.push(summary);
      }
    }
    // Append first: replay of the freeze remains STOP if file creation is interrupted.
    if (event === 'freeze') { writeAtomic(path.join(ctx.dir, 'STOP'), `${entry.reason}\n`); ctx.stopFile = true; }
    return entry;
  });
}

/** Carry the previous run of this program lane into a replacement run's first handover. */
export function previousRunParagraph(program, plan, runs = runsDir()) {
  if (!existsSync(runs)) return '';
  const order = readLog(programDir(program, programsDir(repoRoot()))).filter(e => ['run-starting', 'run-started'].includes(e.event)).map(e => e.run_id);
  const members = readdirSync(runs, { withFileTypes: true }).filter(e => e.isDirectory()).flatMap(e => {
    const dir = runPath(runs, e.name), file = path.join(dir, 'run.json');
    if (!existsSync(file)) return [];
    const run = JSON.parse(readFileSync(file, 'utf8'));
    return run.program === program && run.plan === plan ? [{ dir, run }] : [];
  }).sort((a, b) => order.lastIndexOf(a.run.run_id) - order.lastIndexOf(b.run.run_id) || a.run.created_at.localeCompare(b.run.created_at) || a.run.run_id.localeCompare(b.run.run_id));
  const previous = members.at(-1);
  return previous ? decisionsParagraph(readLog(previous.dir), { includeFreezes: true }) : '';
}

/** The files an agent reads before its first unit, in order. */
export function readingList(ctx) {
  const { run, plan, dir } = ctx;
  const list = [...plan.briefs.read_first, run.plan];
  if (plan.briefs.unit !== run.plan) list.push(plan.briefs.unit);
  list.push(plan.cursor.path, plan.briefs.agent, path.join(dir, "authorisation.md"));
  return [...new Set(list)];
}

// Preserve the driver's configured project root while sharing read-only lifecycle rules.
export function readRunProgramLog(run, { root = repoRoot() } = {}) {
  return readProgramLog(run, { root });
}
export function runIsLive(entries, { root = repoRoot(), ...options } = {}) {
  return sharedRunIsLive(entries, { root, ...options });
}
export function pidAlive(...args) {
  return sharedPidAlive(...args);
}

export function unitsEnded(entries) {
  return [...new Set(entries.filter((e) => e.event === "unit-end" && Number.isInteger(e.unit)).map((e) => e.unit))].sort((a, b) => a - b);
}

/** Units whose every task dropped at refresh: behind the run like an ended unit, but no unit done and no cap spent. */
export function unitsDropped(entries) {
  return [...new Set(entries.filter((e) => e.event === "unit-dropped" && Number.isInteger(e.unit)).map((e) => e.unit))].sort((a, b) => a - b);
}

/** Launch notifications precede the launch lock: a program boundary may itself start another lane. */
export async function launchBoundary(ctx, unit, { dryRun = false, notify, isAlive = pidAlive } = {}) {
  checkLaunchStops(ctx);
  if (!ctx.run.program) return 'skipped';
  const launched = ctx.entries.findLast(e => e.event === 'agent-launched');
  if (!launched) return 'skipped';
  const ready = ctx.entries.slice(ctx.entries.indexOf(launched) + 1)
    .findLast(e => e.event === 'handover-ready' && e.session_id === launched?.session_id);
  // First launches, crash recoveries and same-unit CI handovers have no ended predecessor.
  if (!ready || ready.next_unit !== unit || ready.unit === unit) return 'skipped';
  if (isAlive(launched.pid, launched.ts)) throw refuse('ended agent pid is still alive; not launching');
  const program = memberContext(ctx);
  const location = { dir: program.dir, runRoot: path.dirname(ctx.dir) };
  if (dryRun) {
    // The program dry driver accepts stub units with synthetic PRs, without GitHub or a model.
    // Do the same here, before its supervisor can publish the successor.
    withLock(path.join(program.dir, 'lock'), () => {
      const fresh = loadProgram(ctx.run.program, location);
      const ended = ctx.entries.findLast(e => e.event === 'unit-end' && e.unit === ready.unit && e.session_id === ready.session_id);
      if (!ended?.dry_run) throw refuse('dry launch boundary needs a dry unit-end');
      if (!fresh.runs.some(r => r.run_id === ctx.runId)) throw refuse('run is not a member of the program');
      if (!fresh.entries.some(e => e.event === 'unit-accepted' && e.run_id === ctx.runId && e.unit === ready.unit)) {
        appendProgramEvent(fresh, 'unit-accepted', { run_id: ctx.runId, unit: ready.unit, pr: ended.pr ?? ready.unit,
          merge_sha: 'dry-run', ci: 'success', dry_run: true }, undefined, new Date(dryNow()).toISOString());
      }
    });
  } else {
    const boundary = notify ?? (await import('./program-runtime.mjs')).boundaryProgram;
    const result = await boundary(ctx.run.program, { runId: ctx.runId, unit: ready.unit });
    if (result.action === 'blocked' || result.action === 'end' || result.reason === 'workspace-refused') {
      throw refuse(`${result.reason ?? 'program boundary refused launch'}${result.detail ? `: ${result.detail}` : ''}`);
    }
  }
  const fresh = loadProgram(ctx.run.program, location);
  return fresh.entries.some(e => e.event === 'unit-accepted' && e.run_id === ctx.runId && e.unit === ready.unit)
    ? 'accepted' : 'pending';
}

function checkLaunchStops(ctx) {
  if (ctx.stopFile || ctx.entries.some(e => e.event === "freeze")) throw refuse("STOP file present (or freeze logged); not launching", 3);
  const programStop = memberStop(ctx);
  if (programStop) throw refuse(programStop, programStop.startsWith('usage-limit') ? 4 : 3);
  const hold = readHold(path.dirname(ctx.dir));
  if (hold) throw refuse(`the account's allowance is spent until ${hold.until ?? "the operator removes it"} (${path.join(path.dirname(ctx.dir), "HOLD")}${hold.reason ? `: ${hold.reason}` : ""}); not launching`, 4);
}

function wallClockExceeded(ctx, at) {
  const start = ctx.entries.find((e) => e.event === "supervisor-start");
  if (!start) return false;
  return at - Date.parse(start.ts) >= ctx.plan.limits.wall_clock_hours * 3_600_000;
}

function capReason(ctx) {
  return ctx.run.smoke ? "smoke-complete" : "unit-cap";
}

export function memberContext(ctx) {
  return ctx.run.program ? (ctx.programContext ?? loadProgram(ctx.run.program, { runRoot: path.dirname(ctx.dir) })) : null;
}

/** Both gates use the same observed program stops; no manager session need be alive. */
export function memberStop(ctx, { at = dryNow(), isAlive = pidAlive, program = memberContext(ctx) } = {}) {
  if (!program) return null;
  const state = program.state, limits = state.snapshot.limits;
  const reason = state.terminal?.reason ?? state.stopping?.reason ?? (program.stopFile ? 'stop-file'
    : programBudget(program, { at, isAlive }).settled >= limits.budget_usd ? 'budget'
    : at >= Date.parse(state.created_at) + limits.wall_clock_hours * 3_600_000 ? 'wall-clock' : null);
  if (reason) return `${['budget', 'wall-clock'].includes(reason) ? reason : 'stop-file'}: program`;
  const hold = program.hold;
  if (hold && (hold.until === null || Date.parse(hold.until) > at)) return `usage-limit: resets ${hold.until ?? 'unknown'}`;
  // A blocks claim froze this lane (section 8.1): STOP at the next unit gate, as a freeze is, until the claim is judged.
  const member = program.runs.find(r => r.run_id === ctx.runId);
  const frozen = member && claimFreeze(program.entries, member.stage, member.lane);
  if (frozen) return `stop-file: lane frozen by blocks claim ${frozen.task}`;
  return null;
}

export function handoverReason(ctx, unit, program = memberContext(ctx)) {
  if (!program) return null;
  const ended = ctx.entries.findLast(e => e.event === 'unit-end' && e.unit === unit);
  if (!ended) return null;
  for (const key of ['routed', 'minted', 'found']) if (ended?.[key]?.length) return key;
  const launch = ctx.entries.findLast(e => e.event === 'agent-launched' && (!ended || e.session_id === ended.session_id));
  if (launch && program.runs.some(r => r.run_id !== ctx.runId && r.entries.some(e => e.event === 'task-minted' && Date.parse(e.ts) >= Date.parse(launch.ts)))) return 'sibling-mint';
  return null;
}

export function unreadDirectives(ctx, session, { delivered = [] } = {}) {
  const seen = new Set(delivered);
  return ctx.entries.flatMap((e, i) => {
    const id = `${i}:${e.event}`;
    if (e.event === 'decision' && !seen.has(id)) return [{ ...e, id }];
    if (e.event === 'freeze' && !ctx.entries.slice(i + 1).some(d => d.event === 'decision' && d.freeze_id === e.id)) return [{ ...e, directive_id: id }];
    return [];
  });
}

/** Only the latest end for each unit can still be waiting for integration. */
export function queuedUnits(ctx, program) {
  if (!ctx.run.program || program === null || !ctx.entries.some(e => e.event === 'unit-end' && Array.isArray(e.queued_files))) return [];
  program ??= memberContext(ctx);
  const ends = new Map();
  ctx.entries.forEach((e, i) => { if (e.event === 'unit-end') ends.set(e.unit, { ...e, index: i }); });
  return [...ends.values()].filter(e => e.pr && !e.merge_sha && Array.isArray(e.queued_files)
    && !ctx.entries.slice(e.index + 1).some(x => x.event === 'pr-landed' && x.unit === e.unit && x.pr === e.pr)
    && !program.entries.some(x => x.event === 'unit-accepted' && x.run_id === ctx.runId && x.unit === e.unit && x.pr === e.pr))
    .map(e => {
      const ejection_index = ctx.entries.findLastIndex((x, i) => x.event === 'pr-ejected' && x.unit === e.unit && x.pr === e.pr);
      return { ...e, ejection_index, ejection: ctx.entries[ejection_index] };
    });
}

function plannedPaths(ctx, unit, program) {
  const paths = unitEntryFor(ctx.plan, unit)?.scope.paths;
  if (paths?.length) return paths;
  const member = program.runs.find(r => r.run_id === ctx.runId);
  return program.state.snapshot.stages.find(s => s.id === member?.stage)?.lanes[member?.lane]?.surfaces ?? [];
}

function queuedOverlap(ctx, unit, files, program) {
  const paths = plannedPaths(ctx, unit, program);
  if (!paths.length) return { path: '(unknown planned paths)' };
  for (const file of files) {
    const candidate = surface(file);
    if (candidate.module) throw new Error(`queued diff is not a file: ${file}`);
    if (paths.some(p => containsSurface(surface(p), candidate))) return { path: file };
  }
  return null;
}

/** The same log-based gate protects supervisor launch and an agent's landing boundary. */
function queuedGate(ctx, unit, program) {
  const pending = queuedUnits(ctx, program);
  if (!pending.length) return null;
  program ??= memberContext(ctx);
  for (const queued of pending) {
    if (queued.unit >= unit) continue;
    const held = ctx.entries.findLast(e => e.event === 'successor-held' && e.unit === unit && e.pr === queued.pr && e.queued_unit === queued.unit);
    if (held) return { action: 'wait', unit, pr: queued.pr, queued_unit: queued.unit, path: held.path, held: true };
    const overlap = queuedOverlap(ctx, unit, queued.queued_files, program);
    if (overlap) return { action: 'wait', unit, pr: queued.pr, queued_unit: queued.unit, ...overlap };
    const records = ctx.records ?? program.records;
    const tasks = unitEntryFor(ctx.plan, unit)?.scope.tasks ?? [];
    // Unknown/pool scope cannot prove independence. Readiness will still run after launch.
    if (!tasks.length) return { action: 'wait', unit, pr: queued.pr, reason: 'queued-pr: task dependencies unknown' };
    const closed = new Set([...queued.closed, ...(unitEntryFor(ctx.plan, queued.unit)?.scope.tasks ?? [])]);
    const rows = new Map((records ?? []).map(r => [r.id, r]));
    const depends = (id, seen = new Set()) => {
      if (closed.has(id)) return id;
      if (seen.has(id)) return null;
      seen.add(id);
      const row = rows.get(id);
      if (!row || !Array.isArray(row.depends_on)) return '(unknown task dependencies)';
      for (const dep of row.depends_on) { const found = depends(dep, seen); if (found) return found; }
      return null;
    };
    for (const task of tasks) {
      const dependency = depends(task);
      if (dependency) return { action: 'wait', unit, pr: queued.pr, queued_unit: queued.unit, dependency };
    }
  }
  return null;
}

const queueRunner = (cmd, args) => spawnSync(cmd, args, { cwd: repoRoot(), encoding: 'utf8', timeout: 30_000, maxBuffer: 8 * 1024 * 1024 });
function queueRead(runner, args) {
  const result = runner('gh', args);
  if ((result.status ?? result.code) !== 0) throw new Error(result.stderr || result.error?.message || 'pull request observation failed');
  return result.stdout;
}
function diffFiles(runner, pr) {
  const files = queueRead(runner, ['pr', 'diff', String(pr), '--name-only']).trim().split('\n').filter(Boolean);
  if (!files.length) throw new Error(`PR #${pr}: empty changed-file observation`);
  for (const file of files) if (surface(file).module) throw new Error(`PR #${pr}: diff must name files`);
  return files;
}

function queueMembership(runner, pr) {
  const query = 'query($owner:String!,$name:String!,$number:Int!){repository(owner:$owner,name:$name){pullRequest(number:$number){id state headRefOid isInMergeQueue autoMergeRequest{enabledAt} mergeCommit{oid}}}}';
  const result = JSON.parse(queueRead(runner, ['api', 'graphql', '-f', `query=${query}`, '-F', 'owner={owner}', '-F', 'name={repo}', '-F', `number=${pr}`]));
  const value = result.data?.repository?.pullRequest;
  if (result.errors?.length || !value?.id || typeof value.isInMergeQueue !== 'boolean' || !['OPEN', 'CLOSED', 'MERGED'].includes(value.state)
    || typeof value.headRefOid !== 'string' || !('autoMergeRequest' in value)) throw new Error(`PR #${pr}: incomplete merge-queue observation`);
  return value;
}

function holdQueuedPR(ctx, successor, runner) {
  const live = queueMembership(runner, successor.pr);
  if (live.state === 'MERGED') {
    if (!live.mergeCommit?.oid) throw new Error(`PR #${successor.pr}: missing merge commit`);
    appendEvent(ctx, 'pr-landed', { unit: successor.unit, pr: successor.pr, merge_sha: live.mergeCommit.oid });
    return false;
  }
  if (live.isInMergeQueue) {
    const query = 'mutation($id:ID!){dequeuePullRequest(input:{id:$id}){mergeQueueEntry{id}}}';
    const result = JSON.parse(queueRead(runner, ['api', 'graphql', '-f', `query=${query}`, '-f', `id=${live.id}`]));
    if (result.errors?.length || !result.data?.dequeuePullRequest) throw new Error(`PR #${successor.pr}: dequeue failed`);
  }
  // gh pr merge --disable-auto is a no-op when already in a native merge queue.
  if (live.autoMergeRequest) queueRead(runner, ['pr', 'merge', String(successor.pr), '--disable-auto']);
  const held = queueMembership(runner, successor.pr);
  if (held.state === 'MERGED') {
    if (!held.mergeCommit?.oid) throw new Error(`PR #${successor.pr}: missing merge commit`);
    appendEvent(ctx, 'pr-landed', { unit: successor.unit, pr: successor.pr, merge_sha: held.mergeCommit.oid });
    return false;
  }
  if (held.isInMergeQueue || held.autoMergeRequest) throw new Error(`PR #${successor.pr}: queue hold not confirmed`);
  return true;
}

/** Once per supervisor round; failed observations refuse rather than implying a landing. */
export function observeQueue(ctx, { runner = queueRunner } = {}) {
  const observed = [];
  if (ctx.stopFile || ctx.entries.some(e => e.event === 'freeze')) return observed;
  for (const queued of queuedUnits(ctx)) {
    const pr = JSON.parse(queueRead(runner, ['pr', 'view', String(queued.pr), '--json', 'state,mergeCommit,autoMergeRequest,mergeStateStatus,headRefOid']));
    if (pr.state === 'MERGED' && pr.mergeCommit?.oid) {
      observed.push(appendEvent(ctx, 'pr-landed', { unit: queued.unit, pr: queued.pr, merge_sha: pr.mergeCommit.oid }));
    } else if (['OPEN', 'CLOSED'].includes(pr.state) && typeof pr.headRefOid === 'string' && 'autoMergeRequest' in pr) {
      let native = false;
      if (pr.state === 'OPEN' && !pr.autoMergeRequest) {
        const live = queueMembership(runner, queued.pr);
        if (live.headRefOid !== pr.headRefOid || live.state !== pr.state) throw new Error(`PR #${queued.pr}: changed during queue observation; retry`);
        native = live.isInMergeQueue;
        pr.autoMergeRequest = live.autoMergeRequest;
      }
      const held = ctx.entries.findLast(e => e.event === 'successor-held' && e.unit === queued.unit);
      if (held && queuedUnits(ctx).some(e => e.unit === held.queued_unit && e.pr === held.pr)) continue;
      const physicalReason = pr.state === 'CLOSED' ? 'pull request closed without merge'
        : !pr.autoMergeRequest && !native ? 'auto-merge disabled or queue ejected'
        : !native && ['DIRTY', 'UNSTABLE'].includes(pr.mergeStateStatus) ? `merge state ${pr.mergeStateStatus}`
        : null;
      const reason = physicalReason ?? (queued.ejection && queued.ejection.head_sha !== pr.headRefOid ? queued.ejection.reason : null);
      if (reason && (!queued.ejection || queued.ejection.head_sha !== pr.headRefOid || queued.ejection.reason !== reason || Boolean(queued.ejection.requeued) !== !physicalReason || (physicalReason && queued.ejection_index < queued.index))) {
        observed.push(appendEvent(ctx, 'pr-ejected', { unit: queued.unit, pr: queued.pr, reason, head_sha: pr.headRefOid, ...(!physicalReason ? { requeued: true } : {}) }));
      }
    } else throw new Error(`PR #${queued.pr}: incomplete queue observation`);
  }
  return observed;
}

/** A new ejection invalidates the launch snapshot, once per observed head. Never signal the worker. */
function revalidateEjections(ctx, queued, program, runner) {
  for (const earlier of queued.filter(e => e.ejection)) {
    const { ejection_index } = earlier;
    let refreshed = ctx.entries.findLast(e => e.event === 'queue-revalidated' && e.unit === earlier.unit && e.pr === earlier.pr && e.ejection_index === ejection_index && e.queued_index === earlier.index);
    const started = [...new Set(ctx.entries.filter(e => e.event === 'unit-start' && e.unit > earlier.unit).map(e => e.unit))];
    if (!started.length) continue;
    if (!refreshed) {
      const files = diffFiles(runner, earlier.pr);
      refreshed = appendEvent(ctx, 'queue-revalidated', { unit: earlier.unit, pr: earlier.pr, ejection_index, queued_index: earlier.index, files });
    }
    for (const unit of started) {
      const overlap = queuedOverlap(ctx, unit, refreshed.files, program);
      if (overlap && !ctx.entries.some(e => e.event === 'successor-held' && e.unit === unit && e.pr === earlier.pr && e.queued_unit === earlier.unit)) {
        const successor = queued.find(e => e.unit === unit);
        if (successor && !holdQueuedPR(ctx, successor, runner)) continue;
        appendEvent(ctx, 'successor-held', { unit, pr: earlier.pr, queued_unit: earlier.unit, path: overlap.path });
      }
    }
  }
}

/**
 * The agent's decision at a unit boundary. Without `pct` it is the start-of-unit gate
 * (go or stop); with `pct` it is the end-of-unit decision (continue, handover or stop).
 */
export function boundary(ctx, { unit, pct = null, at = dryNow(), session = chainSession(), delivered = [], isAlive = pidAlive } = {}) {
  // A local STOP never depends on the availability of the program state.
  if (ctx.stopFile || ctx.entries.some(e => e.event === 'freeze')) {
    return { action: 'stop', unit, reason: 'stop-file', ...(ctx.run.program && pct === null ? { directives: unreadDirectives(ctx, session, { delivered }) } : {}) };
  }
  const program = memberContext(ctx);
  const directives = program && pct === null ? { directives: unreadDirectives(ctx, session, { delivered }) } : {};
  const stop = (reason) => ({ action: "stop", unit, reason, ...directives });
  const programStop = memberStop(ctx, { at, isAlive, program });
  if (programStop) return stop(programStop);
  if (wallClockExceeded(ctx, at)) return stop("wall-clock");
  const ended = unitsEnded(ctx.entries);
  const cap = ctx.plan.limits.unit_cap;
  if (pct === null) {
    const entry = unitEntryFor(ctx.plan, unit);
    if (!entry) return stop("plan-complete");
    if (ended.filter((u) => u !== unit).length >= cap) return stop(capReason(ctx));
    const pending = program?.entries.findLast(e => e.event === 'boundary-pending' && e.run_id === ctx.runId && e.unit === unit - 1);
    if (pending && !program.entries.some(e => e.event === 'boundary-considered' && e.run_id === ctx.runId && e.unit === pending.unit)
      && !discoveryDeferred(program.entries, ctx.runId, pending.unit)) {
      const until = Date.parse(pending.ts) + 15 * 60_000;
      if (until > at) return { action: 'wait', unit, pending_boundary: pending.unit, until: new Date(until).toISOString() };
    }
    const queue = queuedGate(ctx, unit, program);
    if (queue) return { ...queue, ...directives };
    return { action: "go", unit, plan_unit: entry.id, ...directives };
  }
  const queue = queuedGate(ctx, unit, program);
  if (queue) return queue;
  const dropped = unitsDropped(ctx.entries);
  let next = unit + 1;
  while (ended.includes(next) || dropped.includes(next)) next++;
  // A plan run to its end is complete even at its cap; a smoke run always ends at its cap.
  if (ended.length >= cap && (ctx.run.smoke || unitEntryFor(ctx.plan, next))) return stop(capReason(ctx));
  if (!unitEntryFor(ctx.plan, next)) return stop("plan-complete");
  const threshold = ctx.plan.handover.pct;
  // A time-limited harness hands over after every unit, so each successor gets a fresh time allowance (the reason
  // names the harness: `codex-unit`, `mirror-unit`).
  const timed = harness(ctx.plan.engine?.provider).time_limited ? `${ctx.plan.engine.provider}-unit` : null;
  const reason = queuedUnits(ctx, program).some(e => e.unit === unit) ? "queued-pr" : timed ?? handoverReason(ctx, unit, program);
  return { action: pct > threshold || reason ? "handover" : "continue", unit, next_unit: next, pct, threshold, ...(reason ? { reason } : {}) };
}

const isTerminal = (e) => e.event === "handover-ready" || e.event === "stop";

/**
 * The supervisor's next action from logged observations; ejection revalidation refreshes the diff:
 * launch <unit> | recover <unit> | wait | end <reason> | blocked <reason>.
 */
export function decide(ctx, { at = dryNow(), isAlive = pidAlive, runner = queueRunner, revalidate = true, readOnly = false } = {}) {
  const { run, plan, entries, dir } = ctx;
  const has = (f) => existsSync(path.join(dir, f));
  const runs = ctx.runs ?? path.dirname(dir);
  if (!has("authorisation.md")) return { action: "blocked", reason: "authorisation-missing" };
  const question = unresolvedQuestions(entries).find(q => q.to === "supervisor" && questionDeadline(q) > at);
  if (question) return { action: "answer", question };
  const limitStop = (uncapped = false) => {
    if (ctx.stopFile || entries.some(e => e.event === "freeze")) return "stop-file";
    if (!uncapped && unitsEnded(entries).length >= plan.limits.unit_cap) return capReason(ctx);
    if (wallClockExceeded(ctx, at)) return "wall-clock";
    return null;
  };
  const launch = (unit, action = "launch", extra = {}) => {
    // A recovery is never capped out. A plan run to its end is complete even at its cap; a smoke run always ends at its cap.
    const localStop = limitStop(action === "recover" || (!run.smoke && !unitEntryFor(plan, unit)));
    if (localStop) return { action: 'end', reason: localStop, ...(action === 'recover' ? { open_unit: unit } : {}) };
    const programStop = memberStop(ctx, { at, isAlive });
    if (programStop) return { action: 'end', reason: programStop, ...(action === 'recover' ? { open_unit: unit } : {}) };
    if (!unitEntryFor(plan, unit)) {
      const pending = queuedUnits(ctx);
      if (pending.length) return { action: 'wait', unit: pending[0].unit, pr: pending[0].pr, reason: 'queued-pr: awaiting landing' };
      return { action: 'end', reason: 'plan-complete' };
    }
    // The account's allowance is spent (usage-limit.mjs): nothing launches on this machine until the reset.
    const hold = readHold(runs, at, false, { readOnly });
    if (hold) return { action: "wait", hold_until: hold.until, hold_reason: hold.reason, held_by: hold.run_id };
    if (action === 'launch') {
      const queue = queuedGate(ctx, unit);
      if (queue) return queue;
    }
    // A recovery handover is the supervisor's to write, so its absence does not block.
    if (action === "recover") return { action, unit, handover_exists: has(`handover-${unit}.md`), ...extra };
    if (!has(`handover-${unit}.md`)) return { action: "blocked", reason: "no-handover", unit };
    return { action, unit, ...extra };
  };

  const launches = entries.filter((e) => e.event === "agent-launched");
  if (launches.length === 0) return launch(run.first_unit);

  const bySession = (session) => entries.filter((e) => e.session_id === session);
  const terminalOf = (session) => bySession(session).findLast(isTerminal);
  // The unit an agent was working on: it may have continued past the unit it was launched
  // for. If that unit already ended, a crash left nothing half-done and the next unit is
  // the one to relaunch. So is the unit after one it dropped.
  const openUnitOf = (l) => {
    const mine = bySession(l.session_id);
    const started = mine.findLast((e) => (e.event === "unit-start" || e.event === "unit-dropped") && Number.isInteger(e.unit));
    if (!started) return l.unit;
    const ended = started.event === "unit-dropped" || mine.slice(mine.indexOf(started)).some((e) => e.event === "unit-end" && e.unit === started.unit);
    return ended ? started.unit + 1 : started.unit;
  };

  const last = launches.at(-1);
  const provider = last.provider ?? plan.engine?.provider ?? 'claude';
  // A dead agent's own log can name an ending that is no crash: a spent allowance (usage-limit.mjs), whose
  // hold_until the next command writes as the account's HOLD, then a Codex capacity refusal. Either outranks
  // recovery and second-crash, on the ordinary crash path and for a queue-ejected unit's repair alike.
  const loggedEnding = (unit) => {
    // agy streams tool output and responses verbatim. Quoted Claude quota messages cannot hold the machine.
    if (provider === 'antigravity') return null;
    const file = path.join(dir, `agent-${last.unit}-${last.session_id}.log`);
    if (!existsSync(file)) return null;
    const text = readFileSync(file, 'utf8');
    const limit = usageLimitIn(text, { ref: statSync(file).mtimeMs, provider });
    if (limit.hit) return { action: 'end', reason: `usage-limit: resets ${limit.until ?? 'unknown'}`, open_unit: unit, hold_until: limit.until, hold_reason: limit.line };
    const message = provider === 'codex' && codexCapacityIn(text);
    return message ? { action: 'end', reason: `vendor-capacity: ${message}`, open_unit: unit } : null;
  };
  const terminal = terminalOf(last.session_id);
  const explicitStop = terminal?.event === 'stop' && !['plan-complete', capReason(ctx)].includes(terminal.reason);
  const program = !explicitStop && !limitStop(true) && entries.some(e => e.event === 'unit-end' && Array.isArray(e.queued_files)) ? memberContext(ctx) : null;
  const queued = queuedUnits(ctx, program);
  const evidence = queued.find(e => e.ejection);
  const ejected = queued.find(e => e.ejection && !e.ejection.requeued && e.ejection_index > e.index);
  if (evidence && !limitStop(true) && !memberStop(ctx, { at, isAlive, program })) {
    if (!revalidate) return { action: 'wait', unit: evidence.unit, pr: evidence.pr, reason: 'queue-ejected: next must revalidate successors' };
    try { revalidateEjections(ctx, queued, program, runner); }
    catch (error) { return { action: 'wait', unit: evidence.unit, pr: evidence.pr, reason: `queue revalidation: ${error.message}` }; }
    const started = entries.findLast(e => e.event === 'unit-start' && e.session_id === last.session_id)?.unit ?? last.unit;
    const held = queuedGate(ctx, started, program);
    if (isAlive(last.pid, last.ts)) {
      if (held?.held) return { ...held, session_id: last.session_id, pid: last.pid };
    } else if (ejected) {
      const ending = !terminal && loggedEnding(ejected.unit);
      if (ending) return ending;
      if (last.unit === ejected.unit && entries.indexOf(last) > entries.indexOf(ejected.ejection) && !terminal) return { action: 'end', reason: 'second-crash', open_unit: ejected.unit };
      const recoveries = entries.filter(e => e.event === 'recovery-launched' && e.unit === ejected.unit && e.reason?.startsWith('queue-ejected:'));
      if (recoveries.length) return { action: 'end', reason: 'second-crash', open_unit: ejected.unit };
      const next_unit = Math.max(ejected.unit + 1, ...entries.filter(e => e.event === 'handover-ready').map(e => e.next_unit));
      return launch(ejected.unit, 'recover', { crashed_session_id: ejected.session_id, reason: `queue-ejected: ${ejected.ejection.reason}`, pr: ejected.pr, next_unit });
    }
  }
  // A member supervisor has nothing left to launch at terminal handover. The program
  // still waits for the worker's exit and final usage before publishing run-ended.
  if (run.program && !queued.length && terminal?.event === 'handover-ready') {
    const next = launch(terminal.next_unit);
    if (next.action === 'end') return next;
  }
  if (isAlive(last.pid, last.ts)) {
    return { action: "wait", unit: openUnitOf(last), session_id: last.session_id, pid: last.pid, quiescing: Boolean(terminal), last_event_ts: entries.at(-1).ts };
  }
  if (terminal?.event === 'stop' && queued.length) return { action: 'wait', unit: queued[0].unit, pr: queued[0].pr, reason: 'queued-pr: awaiting landing' };
  if (terminal?.event === "stop") return { action: "end", reason: terminal.reason, unit: terminal.unit };
  if (terminal?.event === "handover-ready") return launch(terminal.next_unit);

  // Crash, kill or hang: no terminal event and the process is gone. One recovery per unit.
  let unit = openUnitOf(last);
  const mine = entries.slice(entries.indexOf(last) + 1).filter(e => e.session_id === last.session_id);
  if (mine.some(e => e.event === "agent-time-limit")) {
    const startedUnit = mine.findLast(e => e.event === 'unit-start')?.unit ?? last.unit;
    // A queued unit-end records execution, but this worker can still be waiting
    // through MERGED when its successor overlaps or depends on it.
    unit = queued.find(e => e.session_id === last.session_id && e.unit === startedUnit)?.unit ?? unit;
    // A prepared CI close-out can survive the cap interrupting handover-ready. An
    // inherited handover alone says nothing about this worker's progress.
    const prepared = harness(last.provider ?? plan.engine?.provider).time_limited
      && mine.some(e => e.event === 'pr-opened' && e.unit === unit && Number.isInteger(e.pr))
      && mine.some(e => e.event === 'handover-written' && e.unit === unit)
      && has(`handover-${unit}.md`);
    const recovered = entries.some(e => e.event === 'recovery-launched' && e.unit === unit)
      || launches.some(l => l !== last && (l.unit === unit || bySession(l.session_id).some(e => e.event === 'unit-start' && e.unit === unit)));
    if (prepared && !recovered) return launch(unit, 'recover', { crashed_session_id: last.session_id, reason: 'agent-time-limit: prepared CI handover' });
    return { action: "end", reason: "budget: agent time limit", open_unit: unit };
  }
  const ending = loggedEnding(unit);
  if (ending) return ending;
  const failed = launches.filter((l) => !terminalOf(l.session_id) && openUnitOf(l) === unit);
  if (failed.length >= 2) return { action: "end", reason: "second-crash", open_unit: unit };
  return launch(unit, "recover", { crashed_session_id: last.session_id });
}

export function summarise(entries, stopReason) {
  const ends = entries.filter((e) => e.event === "unit-end");
  const uniq = (xs) => [...new Set(xs.filter((x) => x !== null && x !== undefined))];
  const summary = {
    units_done: unitsEnded(entries),
    prs: uniq(ends.map((e) => e.pr)).filter(Number.isInteger),
    merge_shas: uniq(ends.map((e) => e.merge_sha)).filter((s) => typeof s === "string"),
    closed: uniq(ends.flatMap((e) => (Array.isArray(e.closed) ? e.closed : []))),
    routed: uniq(ends.flatMap((e) => (Array.isArray(e.routed) ? e.routed : []))),
    minted: uniq(entries.filter((e) => e.event === "task-minted").map((e) => e.task)),
    stop_reason: stopReason,
  };
  const found = uniq(ends.flatMap((e) => (Array.isArray(e.found) ? e.found : [])));
  if (found.length) summary.found = found;
  return { ...summary, ...usageTotals(entries) };
}

/**
 * The run's usage and cost so far: each session's last unit-end or final agent-usage counts once. `usage` sums
 * the sessions that logged one; `cost_usd` is null when any session's latest figure has no cost. A log with no
 * figures at all gives neither.
 */
export function usageTotals(entries) {
  const last = new Map();
  for (const e of entries) if (e.event === "unit-end" || e.event === "agent-usage") last.set(e.session_id, e);
  const ends = [...last.values()];
  if (!ends.some((e) => "usage" in e || "cost_usd" in e)) return {};
  const usage = Object.fromEntries(USAGE_KEYS.map((k) => [k, 0]));
  for (const e of ends) if (typeOk(e.usage, "usage")) for (const k of USAGE_KEYS) usage[k] += e.usage[k];
  for (const k of TTL_KEYS) if (ends.some(e => e.usage && k in e.usage)) {
    usage[k] = ends.every(e => typeOk(e.usage?.[k], 'count')) ? ends.reduce((sum, e) => sum + e.usage[k], 0) : null;
  }
  const known = ends.every((e) => typeof e.cost_usd === "number" && Number.isFinite(e.cost_usd));
  return { ...(ends.some(e => typeOk(e.usage, "usage")) ? { usage } : {}), cost_usd: known ? Math.round(ends.reduce((a, e) => a + e.cost_usd, 0) * 1e6) / 1e6 : null };
}

/** The handover prompt for `unit`: a header generated from the plan, the body, the read-then-ack line. */
export function renderHandover(ctx, unit, body = "") {
  const entry = unitEntryFor(ctx.plan, unit);
  if (!entry) throw new Error(`the plan has no unit ${unit}`);
  const bodyLines = body.trim() ? body.trim().split("\n") : [];
  if (bodyLines.length > ctx.plan.handover.max_lines) {
    throw new Error(`handover body is ${bodyLines.length} lines; the plan allows ${ctx.plan.handover.max_lines}`);
  }
  const project = optionalProject(repoRoot());
  const templates = builtinBacklog(project?.main ?? repoRoot(), project?.backlog) ? ["", TEMPLATE_POINTER] : [];
  const read = readingList(ctx).map((p) => `\`${p}\``).join(", ");
  // A smoke run says so in the header, so an agent knows it from the handover alone (the
  // 2026-10-01 smoke run's first handover did not, and only run.json carried it).
  const smoke = ctx.run?.smoke === true
    ? ["", `**This is a SMOKE run** (\`smoke: true\` in run.json): do no unit work. Follow "Smoke mode" in \`${ctx.plan.briefs.agent}\`: no worktree, no PR, no backlog change, no mint; it stops after ${ctx.plan.limits.unit_cap} unit(s) with \`smoke-complete\`.`]
    : [];
  return [
    `# Handover: run ${ctx.runId}, unit ${unit}${ctx.run?.smoke === true ? " (SMOKE RUN)" : ""}`,
    "",
    `You are the implementation agent for unit ${unit} of batch run ${ctx.runId} (batch \`${ctx.plan.batch}\`, plan \`${ctx.run.plan}\`). Unit ${unit} is plan unit \`${entry.id}\`: ${entry.title}. Its scope and acceptance are in the plan.`,
    ...smoke,
    "",
    `Read, in order: ${read}. Git and the backlog outrank all of them, and the run's authorisation.md outranks the plan for this run.`,
    ...templates,
    ...(bodyLines.length ? ["", ...bodyLines] : []),
    ...(unit === ctx.run.first_unit && ctx.run.program_handover ? ["", ctx.run.program_handover] : []),
    decisionsParagraph(ctx.entries ?? [], { unit }),
    "",
    ...(ctx.plan.engine?.provider === 'codex' ? [
      'Codex unit: after reading, wait for `$CHAIN_SESSION_FILE` to appear. In each tool shell using `$CHAIN_SESSION_ID`, first `export CHAIN_SESSION_ID=$(cat "$CHAIN_SESSION_FILE")`, including before the ack. This is your real thread ID; run commands also resolve it automatically. Usage/context commands read Codex via `CHAIN_PROVIDER=codex` (or `--provider codex`); never use a Claude transcript. If context is unavailable, use `boundary --pct 100` without logging a measured context. Each unit hands over; the launcher enforces `limits.agent_minutes` instead of a dollar cap. Record `cost_usd: null`.',
      '',
    ] : ctx.plan.engine?.provider === 'mirror' ? [
      // The Mirror unit (chain/mirror-agent.mjs; docs/BATCH.md, "Mirror workers"): one unattended `mirror exec` turn on
      // this handover, approvals granted, in the main checkout; Mirror assigns the session id and the monitor publishes it.
      'Mirror unit: this handover runs as one unattended Mirror turn (`mirror exec`, every tool call approved): nobody answers a question, so route what only the operator can decide and finish the rest. After reading, wait for `$CHAIN_SESSION_FILE` to appear. In each tool shell using `$CHAIN_SESSION_ID`, first `export CHAIN_SESSION_ID=$(cat "$CHAIN_SESSION_FILE")`, including before the ack. This is your real Mirror conversation id; run commands also resolve it automatically. Usage comes from Mirror\'s own records at `unit-end` (`orbit chain usage --provider mirror --session $CHAIN_SESSION_ID` reads them); there is no context reader, so use `boundary --pct 100` without logging a measured context. Each unit hands over; the launcher enforces `limits.agent_minutes` instead of a dollar cap, and the hosted provider holds the spend cap. Record `cost_usd: null`. Never end your turn while something you started is still running.',
      '',
    ] : ctx.plan.engine?.provider === 'antigravity' ? [
      'Antigravity runs this handover as one unattended agy turn. After reading, wait for `$CHAIN_SESSION_FILE` and export `CHAIN_SESSION_ID=$(cat "$CHAIN_SESSION_FILE")` in each tool shell before the ack or other chain duties. Use `boundary --pct 100` to hand over after this unit. Log unit-end with `cost_usd: null` until result usage is available. The monitor records final usage after the turn exits. Finish all work within limits.agent_minutes.',
      '',
    ] : []),
    // The read comes before the ack in so many words: "Your first action is ... ack" had
    // the 2026-10-02 first-test-batch agents ack before reading anything.
    `**Read first, then ack.** Read every file listed above, in order, before you run anything else. Only then ack (section 0 of \`${ctx.plan.briefs.agent}\`): \`orbit chain run ack ${ctx.runId} --goal "<one sentence>"\`, where the sentence restates plan unit \`${entry.id}\`'s goal, from its scope and acceptance in the plan. Do no other work before the ack.`,
    "",
  ].join("\n");
}

// ---------------------------------------------------------------------------------------
// Commands.

function parseArgs(argv, flagSpec) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) {
      positional.push(a);
      continue;
    }
    const name = a.slice(2);
    if (!(name in flagSpec)) throw usageError(`unknown flag ${a}`);
    if (flagSpec[name] === "bool") flags[name] = true;
    else {
      const value = argv[++i];
      if (value === undefined) throw usageError(`${a} needs a value`);
      if (flagSpec[name] === "int") {
        if (!/^-?\d+$/.test(value)) throw usageError(`${a} must be an integer`);
        flags[name] = Number(value);
      } else if (flagSpec[name] === "number") {
        if (!Number.isFinite(Number(value))) throw usageError(`${a} must be a number`);
        flags[name] = Number(value);
      } else flags[name] = value;
    }
  }
  return { positional, flags };
}

function usageError(message) {
  return Object.assign(new Error(message), { exitCode: 2 });
}

function refuse(message, exitCode = 1) {
  return Object.assign(new Error(message), { exitCode });
}

const out = (x) => process.stdout.write(typeof x === "string" ? `${x}\n` : `${JSON.stringify(x)}\n`);
const isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const envUnit = () => (process.env.CHAIN_UNIT && /^\d+$/.test(process.env.CHAIN_UNIT) ? Number(process.env.CHAIN_UNIT) : undefined);

function applyOverrides(fm, flags) {
  // Run-level overrides go into the front matter before validation, so an override
  // is held to the same ranges as the plan itself.
  
  const overrides = {};
  const override = (flag, block, key) => {
    if (flags[flag] === undefined) return;
    fm[block] = { ...(fm[block] ?? {}), [key]: flags[flag] };
    overrides[flag] = flags[flag];
  };
  override("unit-cap", "limits", "unit_cap");
  override("wall-clock-hours", "limits", "wall_clock_hours");
  override("budget-usd", "limits", "budget_usd_per_agent");
  override("handover-pct", "handover", "pct");
  if (flags.smoke) {
    // A smoke run does no unit work and hands over after every unit.
    if (flags["handover-pct"] === undefined) fm.handover = { ...(fm.handover ?? {}), pct: 0 };
    if (flags["unit-cap"] === undefined && isObject(fm.limits)) fm.limits = { ...fm.limits, unit_cap: 2 };
  }
  return overrides;
}

const COMMANDS = {
  init: {
    flags: { "first-unit": "int", smoke: "bool", "unit-cap": "int", "wall-clock-hours": "number", "budget-usd": "number", "handover-pct": "int", "body-file": "string", adopt: "bool", session: "string", program: "string" },
    run({ positional: [planArg, runId], flags }) {
      if (!planArg || !runId) throw usageError("init <plan> <run-id>");
      runPath(runsDir(), runId);
      const root = repoRoot();
      const planAbs = path.resolve(root, planArg);
      const planPath = path.relative(root, planAbs).split(path.sep).join("/");
      if (planPath.startsWith("..")) throw refuse(`${planArg} is outside the repository ${root}`);
      containedPath(root, planPath);
      const text = readFileSync(planAbs, "utf8");
      const parsed = parsePlan(text);
      if (parsed.error) throw refuse(`${planPath} is not a valid batch plan:\n  - ${parsed.error}`);

      const fm = parsed.frontMatter;
      const overrides = applyOverrides(fm, flags);
      const checked = checkPlanObject(fm, parsed.body, { planPath, root });
      if (!checked.ok) throw refuse(`${planPath} is not a valid batch plan${Object.keys(overrides).length ? " with these overrides" : ""}:\n${checked.errors.map((e) => `  - ${e}`).join("\n")}`);
      const plan = checked.plan;
      const firstUnit = flags["first-unit"] ?? 1;
      if (!unitEntryFor(plan, firstUnit)) throw refuse(`the plan has no unit ${firstUnit}`);

      if (flags.program) {
        const state = JSON.parse(readFileSync(path.join(programDir(flags.program, programsDir(root)), 'program.json'), 'utf8'));
        if (!state.snapshot.stages.some(s => s.lanes.some(l => l.plan === planPath))) throw refuse('plan is not a lane of the program');
      }
      const run = {
        run_version: 1,
        ...(flags.program ? { program: flags.program, program_handover: previousRunParagraph(flags.program, planPath) } : {}),
        run_id: runId,
        batch: plan.batch,
        plan: planPath,
        plan_sha256: createHash("sha256").update(text).digest("hex"),
        first_unit: firstUnit,
        smoke: Boolean(flags.smoke),
        created_at: now(),
        overrides,
        plan_snapshot: plan,
      };
      // Everything that can fail is done before anything is written, so a refused init
      // leaves no half-made run behind.
      const dir = runPath(runsDir(), runId);
      if (existsSync(path.join(dir, "run.json"))) throw refuse(`${dir} already has a run.json`);
      if (existsSync(dir) && !flags.adopt) throw refuse(`${dir} exists; pass --adopt to attach a plan to a run dir made before run.json existed`);
      if (flags.adopt && !existsSync(dir)) throw refuse(`--adopt needs an existing run dir; ${dir} does not exist`);
      // Select at snapshot creation; active runs only revalidate this immutable engine on later launches.
      const routingContext = launchContext(root);
      if (!flags.smoke && routingContext.config.router?.policy) {
        const engine = plan.engine;
        const routed = runDecision({ dir: root, run: `${runId}:engine`, role: 'implement', context: routingContext,
          fixed: { harness: engine.provider, model: engine.model, effort: engine.reasoning_effort ?? null },
          snapshot: fm.engine?.model || fm.engine?.reasoning_effort ? engine : null, readOnly: false, permission: 'unrestricted-write',
          summary: plan.title, scope: plan.units.flatMap(u => u.scope.paths),
          acceptance: plan.units.flatMap(u => u.acceptance.map((text, i) => ({ id: `${u.id}-${i}`, text }))) });
        if (routingContext.mode === 'automatic' && routed.decision) {
          if (!routed.decision.choice) throw refuse(`engine routing held: ${routed.decision.reasons.map(r => r.detail).join('; ')}`);
          const choice = routed.decision.choice;
          plan.engine = { ...engine, model: choice.model, reasoning_effort: choice.effort,
            ...(['codex', 'mirror'].includes(choice.harness) && ['deepseek', 'reflection'].includes(choice.provider) ? { model_provider: choice.provider } : {}) };
          run.router_engine = routed.decision;
        }
      }
      const handoverFile = path.join(dir, `handover-${firstUnit}.md`);
      let handover = null;
      if (!existsSync(handoverFile)) {
        let body = "This is the first unit of the run. Nothing is handed over yet: take the state from the cursor, git and the backlog.";
        if (flags["body-file"]) {
          try {
            body = readFileSync(flags["body-file"], "utf8");
          } catch (e) {
            throw refuse(`cannot read --body-file: ${e.message}`);
          }
        }
        try {
          handover = renderHandover({ runId, dir, run, plan, stopCodes: [] }, firstUnit, body);
        } catch (e) {
          throw refuse(e.message);
        }
      }

      mkdirSync(dir, { recursive: true });
      writeAtomic(path.join(dir, "run.json"), `${JSON.stringify(run, null, 2)}\n`);
      if (handover) writeAtomic(handoverFile, handover);
      const ctx = loadRun(runId);
      appendEvent(ctx, "run-init", { run_id: runId, batch: plan.batch, plan: planPath, plan_sha256: run.plan_sha256, first_unit: firstUnit, smoke: run.smoke }, flags.session ?? chainSession() ?? null);
      out(`run ${runId} initialised in ${dir}`);
      const row = harness(plan.engine.provider);
      const cap = row.time_limited ? `${Math.min(plan.limits.agent_minutes, plan.limits.wall_clock_hours * 60)} minutes per ${row.title} agent; ${row.metering === 'tokens' ? 'tokens only' : 'dollars capped at the hosted provider, unknown here'}` : `$${plan.limits.budget_usd_per_agent} per agent`;
      out(`  plan ${planPath} (${plan.units.length} unit(s)), first unit ${firstUnit}, unit cap ${plan.limits.unit_cap}, ${plan.limits.wall_clock_hours} h, ${cap}${run.smoke ? ", SMOKE" : ""}`);
      if (!existsSync(path.join(dir, "authorisation.md"))) out(`  next: record the run's grant in ${path.join(dir, "authorisation.md")}, then start the supervisor (orbit chain start; docs/BATCH.md)`);
    },
  },

  'route-unit': {
    flags: { dir: 'string' },
    run({ positional: [runId, unitArg], flags }) {
      const ctx = loadRun(runId), unit = Number(unitArg), entry = unitEntryFor(ctx.plan, unit);
      checkLaunchStops(ctx);
      if (!entry || !flags.dir) throw usageError('route-unit <run-id> <unit> --dir <launch directory>');
      if (launchContext(flags.dir).mode === 'fixed') return;
      const output = path.join(ctx.dir, 'router-decision.json');
      if (launchContext(flags.dir).config.router?.policy && !entry.scope.tasks?.length) {
        const engine = ctx.plan.engine;
        const result = runDecision({ dir: flags.dir, run: `${runId}:unit-${unit}`, role: 'implement',
          fixed: { harness: engine.provider, model: engine.model, effort: engine.reasoning_effort ?? null },
          snapshot: engine, readOnly: false, permission: 'unrestricted-write', summary: entry.goal ?? entry.id, scope: [ctx.plan.workspace.worktree],
          acceptance: entry.acceptance ?? [] });
        const decision = result.decision ?? unavailableDecision('practical activation unavailable');
        decision.batch = { run: runId, unit, acceptance: entry.acceptance ?? [] };
        writeAtomic(output, `${JSON.stringify(decision)}\n`);
        return;
      }

      if (!entry.scope.tasks?.length) {
        // A pool's task is picked by its worker, after launch. It cannot inherit a prior unit's generated choice.
        // Keep explicit operator-supplied files compatible with the existing manual route workflow.
        if (existsSync(output)) {
          let prior;
          try { prior = JSON.parse(readFileSync(output, 'utf8')); } catch { return; }
          if (prior?.dispatch?.boundary === 'batch-plan') writeAtomic(output,
            `${JSON.stringify({ ...unavailableDecision('input pending: this unit has no task yet'), dispatch: { task: null, boundary: 'batch-plan' } })}\n`);
        }
        return;
      }
      let dir = flags.dir;
      try {
        // The plan authorizes this unit's branch and worktree. Prepare it before asking, so its own lower mode
        // and durable plan apply, and the worker can reuse it without moving a running session's checkout.
        dir = path.resolve(repoRoot(), ctx.plan.workspace.worktree.replaceAll('{unit}', String(unit)));
        const branch = ctx.plan.workspace.branch.replaceAll('{unit}', String(unit));
        const git = args => {
          const r = spawnSync('git', args, { cwd: flags.dir, encoding: 'utf8', timeout: 5000 });
          if (r.error || r.status !== 0) throw new Error(reason(r));
          return r.stdout.trim();
        };
        if (!existsSync(dir)) {
          const branches = git(['for-each-ref', '--format=%(refname:short)', `refs/heads/${branch}`]).split('\n');
          git(branches.includes(branch) ? ['worktree', 'add', dir, branch] : ['worktree', 'add', '-b', branch, dir, 'HEAD']);
        }
        const registered = git(['worktree', 'list', '--porcelain', '-z']).split('\0').includes(`worktree ${dir}`);
        if (!registered || git(['-C', dir, 'branch', '--show-current']) !== branch) throw new Error('the unit worktree does not match the run plan');
        const built = buildDecision({ dir, task: entry.scope.tasks[0], boundary: 'batch-plan',
          harness: ctx.plan.engine.provider ?? 'claude', output,
          scope: { kind: 'run', id: runId }, snapshot: launchContext(flags.dir).config.router?.policy ? ctx.plan.engine : null, step: `unit-${unit}` });
        built.decision.batch = { run: runId, unit, acceptance: entry.acceptance ?? [] };
        writeAtomic(output, `${JSON.stringify(built.decision)}\n`);
        out(`workdir=${dir}`);
      } catch (e) {
        writeAtomic(output, `${JSON.stringify(unavailableDecision(`unit routing input: ${e.message}`))}\n`);
      }
    },
  },

  preflight: {
    flags: {},
    run({ positional: [runId, unitArg] }) {
      if (!runId || !/^\d+$/.test(unitArg ?? "")) throw usageError("preflight <run-id> <unit>");
      const ctx = loadRun(runId);
      const unit = Number(unitArg);
      checkLaunchStops(ctx);
      if (!unitEntryFor(ctx.plan, unit)) throw refuse(`the plan has no unit ${unit}`);
      const handover = path.join(ctx.dir, `handover-${unit}.md`);
      if (!existsSync(handover) || readFileSync(handover, "utf8").trim() === "") throw refuse(`missing handover ${handover}`);
      const root = repoRoot();
      for (const p of [ctx.plan.briefs.agent, ctx.plan.briefs.unit, ...ctx.plan.briefs.read_first]) {
        if (!existsSync(path.join(root, p))) throw refuse(`the plan's brief ${p} does not exist under ${root}`);
      }
      if (existsSync(path.join(root, ctx.run.plan))) {
        const sha = createHash("sha256").update(readFileSync(path.join(root, ctx.run.plan))).digest("hex");
        if (sha !== ctx.run.plan_sha256) process.stderr.write(`run.mjs: note: ${ctx.run.plan} changed since init; this run keeps the plan it was started with\n`);
      }
      const caps = chainConfig(root).launch; // the project's chain.launch, read fresh for each launch
      // A program enrolled in a design-map study (ops/design_map_study.mjs): the launcher adds the unit's frozen exposure.
      const enrolment = ctx.run.program ? path.join(programDir(ctx.run.program, programsDir(root)), 'study.json') : null;
      let study = null;
      if (enrolment && existsSync(enrolment)) {
        try { study = JSON.parse(readFileSync(enrolment, 'utf8')).dir; } catch { /* refused below */ }
        if (typeof study !== 'string' || !study || study.includes('\n')) throw refuse(`malformed study enrolment ${enrolment}; not launching`);
      }
      out([`task=${unitEntryFor(ctx.plan, unit)?.scope.tasks?.[0] ?? ""}`, `provider=${ctx.plan.engine.provider ?? "claude"}`, `agent_minutes=${Math.min(ctx.plan.limits.agent_minutes ?? 60, ctx.plan.limits.wall_clock_hours * 60)}`, `reasoning_effort=${ctx.plan.engine.reasoning_effort ?? ""}`, `model_provider=${ctx.plan.engine.model_provider ?? ""}`, `model=${ctx.plan.engine.model}`, `budget_usd=${ctx.plan.limits.budget_usd_per_agent}`, `plan=${ctx.run.plan}`, `batch=${ctx.plan.batch}`, `handover=${handover}`,
        `subagents=${caps.subagents}`, `subagent_depth=${caps.subagentDepth}`, `processes=${caps.processes}`, ...(study ? [`study=${study}`] : [])].join("\n"));
    },
  },

  log: {
    flags: { json: "string", session: "string" },
    run({ positional: [runId, event], flags }) {
      if (!runId || !event) throw usageError("log <run-id> <event> [--json '<fields>']");
      let fields = {};
      if (flags.json) {
        try {
          fields = JSON.parse(flags.json);
        } catch (e) {
          throw usageError(`--json is not valid JSON: ${e.message}`);
        }
        if (fields === null || typeof fields !== "object" || Array.isArray(fields)) throw usageError("--json must be an object");
        for (const k of ["ts", "event", "session_id"]) if (k in fields) throw usageError(`--json may not set ${k}`);
      }
      const ctx = loadRun(runId);
      try {
        const programWriter = ['question', 'freeze', 'decision'].includes(event) || (event === 'answer' && fields.via === 'resume');
        if (event === 'unit-end') {
          const session = flags.session ?? chainSession();
          const launch = ctx.entries.find(e => e.event === 'agent-launched' && e.session_id === session);
          const provider = ctx.plan.engine.provider;
          const measure = { codex: codexSessionUsage, mirror: mirrorSessionUsage, antigravity: antigravitySessionUsage }[provider] ?? claudeSessionUsage;
          const measured = measure(session ?? '', { model: launch?.model, log: launch ? path.join(ctx.dir, `agent-${launch.unit}-${session}.log`) : null });
          // agy reports cumulative usage only in its result. Until then the unit has no measurement.
          if (provider === 'antigravity') delete fields.usage;
          if (metering(provider) !== 'dollars') fields.cost_usd = null;
          if (measured) {
            fields.usage = measured.tokens;
            fields.cost_usd = measured.cost_usd;
            if (measured.throttled !== undefined) fields.throttled = measured.throttled;
          }
        }
        out(appendEvent(ctx, event, fields, flags.session ?? (programWriter ? process.env.CHAIN_PROGRAM_SESSION_ID : chainSession()) ?? null));
      } catch (e) {
        throw refuse(e.message);
      }
    },
  },

  ack: {
    flags: { goal: "string", unit: "int", read: "string", recovery: "bool", session: "string" },
    run({ positional: [runId], flags }) {
      const unit = flags.unit ?? envUnit();
      const session = flags.session ?? chainSession();
      if (!runId || unit === undefined || !flags.goal) throw usageError("ack <run-id> --goal \"<sentence>\" (unit from --unit or CHAIN_UNIT)");
      if (!session) throw usageError("no session: set CHAIN_SESSION_ID or pass --session");
      const ctx = loadRun(runId);
      const ack = {
        session_id: session,
        unit,
        read: flags.read ? flags.read.split(",").map((s) => s.trim()).filter(Boolean) : readingList(ctx),
        restated_goal: flags.goal,
        started_at: now(),
      };
      writeAtomic(path.join(ctx.dir, `ack-${unit}.json`), `${JSON.stringify(ack)}\n`);
      appendEvent(ctx, "agent-start", { unit, ...(flags.recovery ? { recovery: true } : {}) }, session);
      out(ack);
    },
  },

  boundary: {
    flags: { unit: "int", pct: "number", wait: "number", session: "string" },
    async run({ positional: [runId], flags }) {
      // --unit is required, never taken from CHAIN_UNIT: an agent that continued is past
      // the unit it was launched for.
      if (!runId || flags.unit === undefined) throw usageError("boundary <run-id> --unit N [--pct P]");
      if (flags.wait !== undefined && (flags.wait < 0 || flags.wait > 15)) throw usageError('--wait must be between 0 and 15 minutes');
      const session = flags.session ?? chainSession();
      const until = Date.now() + (flags.wait ?? 0) * 60_000;
      const gate = async () => {
        const ctx = loadRun(runId);
        const records = !ctx.stopFile && !ctx.entries.some(e => e.event === 'freeze') && queuedUnits(ctx).length ? await programRecords(repoRoot()) : undefined;
        ctx.records = records;
        if (!ctx.run.program || flags.pct !== undefined) return boundary(ctx, { unit: flags.unit, pct: flags.pct ?? null });
        if (!session || !/^[a-zA-Z0-9-]+$/.test(session)) throw refuse('member boundary needs a safe session id');
        return withLock(path.join(ctx.dir, 'lock'), () => {
          let fresh = loadRun(runId);
          if (!fresh.stopFile && !fresh.entries.some(e => e.event === 'freeze')) {
            // Refresh the member after observing consideration, so its preceding
            // ruling is included even when a fixture appends without the run lock.
            const programContext = memberContext(fresh);
            fresh = { ...loadRun(runId), programContext, records };
          }
          const file = path.join(ctx.dir, `directives-read-${session}.json`);
          const delivered = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
          const result = boundary(fresh, { unit: flags.unit, session, delivered });
          if (result.directives) writeAtomic(file, `${JSON.stringify([...new Set([...delivered, ...result.directives.filter(e => e.event === 'decision').map(e => e.id)])])}\n`);
          return result;
        });
      };
      let result = await gate();
      while (result.action === 'wait' && Date.now() < until) {
        await sleep(Math.min(WAIT_POLL_MS, Math.max(0, Math.min(until, result.until ? Date.parse(result.until) : until) - Date.now())));
        result = await gate();
      }
      out(result);
    },
  },

  handover: {
    flags: { "body-file": "string", replace: "bool" },
    run({ positional: [runId, unitArg], flags }) {
      if (!runId || !/^\d+$/.test(unitArg ?? "")) throw usageError("handover <run-id> <unit> [--body-file F] [--replace]");
      const dir = runPath(runsDir(), runId);
      withLock(path.join(dir, 'lock'), () => {
        const ctx = loadRun(runId);
        const unit = Number(unitArg);
        const file = path.join(ctx.dir, `handover-${unit}.md`);
        const body = flags["body-file"] ? readFileSync(flags["body-file"], "utf8") : "";
        let text;
        try {
          text = renderHandover(ctx, unit, body);
        } catch (e) {
          throw refuse(e.message);
        }
        if (existsSync(file)) {
          if (!flags.replace) throw refuse(`${file} exists; pass --replace to keep it as a .prev copy and write a new one`);
          renameSync(file, path.join(ctx.dir, `handover-${unit}.prev-${now().replace(/[:]/g, "")}.md`));
        }
        writeAtomic(file, text);
        appendFileSync(path.join(ctx.dir, 'log.jsonl'), `${JSON.stringify({ ts: now(), event: 'handover-written', session_id: chainSession() ?? null, unit })}\n`);
        out(file);
      });
    },
  },

  stop: {
    flags: { unit: "int", reason: "string", session: "string" },
    run({ positional: [runId], flags }) {
      const unit = flags.unit;
      if (!runId || unit === undefined || !flags.reason) throw usageError("stop <run-id> --unit N --reason \"<code>[: detail]\"");
      const ctx = loadRun(runId);
      const session = flags.session ?? chainSession() ?? null;
      try {
        appendEvent(ctx, "stop", { unit, reason: flags.reason }, session);
        out(appendEvent(ctx, "summary", summarise(ctx.entries, flags.reason), session));
      } catch (e) {
        throw refuse(e.message);
      }
    },
  },

  "queue-check": {
    flags: {},
    run({ positional: [runId] }) {
      if (!runId) throw usageError('queue-check <run-id>');
      out(observeQueue(loadRun(runId)));
    },
  },

  next: {
    flags: { wait: "number" },
    // --wait: block up to that many minutes while the answer is wait, so a supervisor session needs one
    // command per stretch of waiting instead of a polling loop of its own. A wait it gives up on carries
    // idle_minutes, the time since the run log's last line, for the supervisor's hang check.
    async run({ positional: [runId], flags }) {
      if (!runId) throw usageError("next <run-id> [--wait <minutes>]");
      const until = Date.now() + (flags.wait ?? 0) * 60_000;
      const refresh = async () => {
        const ctx = loadRun(runId);
        const localStop = ctx.stopFile || ctx.entries.some(e => e.event === 'freeze');
        const last = ctx.entries.findLast(e => e.event === 'agent-launched');
        const terminal = last && ctx.entries.findLast(e => e.session_id === last.session_id && isTerminal(e));
        const explicitStop = terminal?.event === 'stop' && !['plan-complete', capReason(ctx)].includes(terminal.reason);
        if (!localStop && !explicitStop && queuedUnits(ctx).length && !memberStop(ctx)) ctx.records = await programRecords(repoRoot());
        return ctx;
      };
      let ctx = await refresh();
      let d = decide(ctx);
      // A hold is the account's allowance, spent until its reset: say so at once rather than wait through it.
      while (d.action === "wait" && !("hold_until" in d) && Date.now() < until) {
        await sleep(Math.min(WAIT_POLL_MS, Math.max(0, until - Date.now())));
        ctx = await refresh();
        d = decide(ctx);
      }
      if (d.action === "wait" && flags.wait !== undefined) {
        const lastTs = Date.parse(ctx.entries.at(-1)?.ts ?? "");
        d = { ...d, idle_minutes: Number.isNaN(lastTs) ? null : Math.round((Date.now() - lastTs) / 6_000) / 10 };
      }
      if (d.action === "end" && 'hold_until' in d) writeHold(path.dirname(ctx.dir), { until: d.hold_until, reason: d.hold_reason, run_id: ctx.runId });
      out(d);
    },
  },

  "await-ack": {
    flags: { session: "string", minutes: "number" },
    // The supervisor's handshake after a launch: whether the launched session acked the unit within the
    // plan's ack timeout (or --minutes). Exit 0 either way; the answer is in the JSON.
    async run({ positional: [runId, unitArg], flags }) {
      if (!runId || !/^\d+$/.test(unitArg ?? "") || !flags.session) throw usageError("await-ack <run-id> <unit> --session <id> [--minutes M]");
      const ctx = loadRun(runId);
      const minutes = flags.minutes ?? ctx.plan.limits.ack_timeout_minutes;
      const file = path.join(ctx.dir, `ack-${unitArg}.json`);
      const acked = () => { try { return JSON.parse(readFileSync(file, "utf8")).session_id === flags.session; } catch { return false; } };
      const started = Date.now(), until = started + minutes * 60_000;
      while (!acked() && Date.now() < until) await sleep(Math.min(WAIT_POLL_MS, Math.max(0, until - Date.now())));
      out({ acked: acked(), unit: Number(unitArg), session_id: flags.session, waited_seconds: Math.round((Date.now() - started) / 1000) });
    },
  },

  status: {
    flags: { json: "bool" },
    run({ positional: [runId], flags }) {
      if (!runId) throw usageError("status <run-id> [--json]");
      const ctx = loadRun(runId);
      const status = runStatus(ctx);
      if (flags.json) return out(status);
      const last = status.last_event;
      out(`run ${status.run_id} (batch ${status.batch}), plan ${status.plan}`);
      out(`  ${status.live ? "LIVE" : "not live"}; units done: ${status.units_done.join(", ") || "none"} (cap ${status.unit_cap}); wall clock ${status.hours_elapsed ?? "-"} of ${status.wall_clock_hours} h${status.stop_file ? "; STOP file present" : ""}`);
      if (status.agent) out(`  agent: unit ${status.agent.unit}, session ${status.agent.session_id}, pid ${status.agent.pid}, ${status.agent.alive ? "running" : "exited"}`);
      if (status.usage && status.cost_usd === null) out(`  tokens so far: ${JSON.stringify(status.usage)}; dollar cost unavailable`);
      if (typeof status.cost_usd === "number") {
        const u = status.usage;
        if (!u) out(`  cost so far: $${status.cost_usd.toFixed(2)}; token usage unavailable`);
        else out(`  cost so far: $${status.cost_usd.toFixed(2)} (estimated from chain/prices.json; ${u.input} in, ${u.cache_creation} cache write, ${u.cache_read} cache read, ${u.output} out)`);
      }
      if (last) out(`  last event: ${last.ts} ${last.event}${last.unit !== undefined ? ` unit ${last.unit}` : ""}${last.reason ? ` (${last.reason})` : ""}`);
      out(`  next: ${status.next.action}${status.next.unit !== undefined ? ` unit ${status.next.unit}` : ""}${status.next.reason ? ` (${status.next.reason})` : ""}`);
    },
  },

  supervise: {
    flags: { "dry-run": "bool", "ack-timeout-seconds": "number", "timeout-seconds": "number" },
    async run({ positional: [runId], flags }) {
      if (!runId) throw usageError("supervise <run-id> --dry-run");
      if (!flags["dry-run"]) {
        throw refuse("supervise runs only with --dry-run. A real run is supervised by a session following the plan's supervisor brief (docs/BATCH.md).");
      }
      return superviseDryRun(runId, { ackTimeoutMs: (flags["ack-timeout-seconds"] ?? 30) * 1000, timeoutMs: (flags["timeout-seconds"] ?? 120) * 1000 });
    },
  },
};

export function runStatus(ctx, { at = dryNow(), isAlive = pidAlive } = {}) {
  const start = ctx.entries.find((e) => e.event === "supervisor-start");
  // A status query observes the machine-wide HOLD without removing an expired one; execution paths still remove it.
  const observed = ctx.run.program && !ctx.programContext
    ? { ...ctx, programContext: loadProgram(ctx.run.program, { runRoot: path.dirname(ctx.dir), at, readOnly: true }) } : ctx;
  const agent = ctx.entries.findLast((e) => e.event === "agent-launched");
  return {
    run_id: ctx.runId,
    batch: ctx.plan.batch,
    plan: ctx.run.plan,
    live: runIsLive(ctx.entries, { run: ctx.run, runId: ctx.runId, programEntries: ctx.programContext?.entries, isAlive }),
    units_done: unitsEnded(ctx.entries),
    unit_cap: ctx.plan.limits.unit_cap,
    wall_clock_hours: ctx.plan.limits.wall_clock_hours,
    hours_elapsed: start ? Math.round(((at - Date.parse(start.ts)) / 3_600_000) * 10) / 10 : null,
    stop_file: ctx.stopFile,
    agent: agent ? { unit: agent.unit, session_id: agent.session_id, pid: agent.pid, alive: isAlive(agent.pid, agent.ts) } : null,
    last_event: ctx.entries.at(-1) ?? null,
    ...usageTotals(ctx.entries),
    next: decide(observed, { at, isAlive, revalidate: false, readOnly: true }),
  };
}

// Await a dry launch without blocking the supervisor's deadlines or termination cleanup.
// The ordinary stub publishes its receipt before duties, so even a never-acking stub is bounded.
function launchDryAgent(runId, unit, { dir, deadline, ackTimeoutMs }) {
  return new Promise(resolve => {
    const child = spawn("bash", [LAUNCHER, runId, String(unit), "--dry-run"], { env: process.env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '', error, timedOut, publishedAt, agentSession;
    const kill = () => { if (child.pid) try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ } };
    // Program dry runs terminate their supervisor group before removing private state. Forward to this group.
    const handlers = new Map([['SIGTERM', 143], ['SIGINT', 130], ['SIGHUP', 129]].map(([signal, code]) => [signal, () => {
      kill(); process.exit(code);
    }]));
    for (const [signal, handler] of handlers) process.once(signal, handler);
    child.stdout.on('data', chunk => {
      stdout += chunk;
      if (!publishedAt && /pid=\d+ session=([0-9a-f-]{36})/.test(stdout)) {
        agentSession = /session=([0-9a-f-]{36})/.exec(stdout)[1]; // safety-allow: regular-expression match, no child process
        publishedAt = Date.now();
      }
    });
    child.stderr.on('data', chunk => { stderr += chunk; });
    const timer = setInterval(() => {
      if (Date.now() >= deadline) { timedOut = 'deadline'; kill(); return; }
      if (!publishedAt || Date.now() - publishedAt < ackTimeoutMs) return;
      try { if (JSON.parse(readFileSync(path.join(dir, `ack-${unit}.json`), 'utf8')).session_id === agentSession) return; } catch { /* not acked */ }
      timedOut = 'ack'; kill();
    }, 25);
    child.once('error', e => { error = e; });
    child.once('close', status => {
      clearInterval(timer);
      for (const [signal, handler] of handlers) process.removeListener(signal, handler);
      resolve({ status, stdout, stderr, error, timedOut, published: !!publishedAt });
    });
  });
}

/**
 * A deterministic supervisor loop for dry runs: the supervisor brief's mechanics
 * (launch, handshake, wait for exit, successor or recovery, end) with the stub agent.
 */
async function superviseDryRun(runId, options) {
  const freeze = lifetimeUpdateFreeze(`run ${runId}`);
  releaseStartup();
  try { return await superviseDryRunProtected(runId, options); }
  finally { freeze.release(); }
}
async function superviseDryRunProtected(runId, { ackTimeoutMs, timeoutMs }) {
  const session = chainSession() || randomUUID();
  const deadline = Date.now() + timeoutMs;
  let ctx = loadRun(runId);
  const first = decide(ctx);
  if (first.action === "blocked") throw refuse(`cannot start: ${first.reason}${first.unit !== undefined ? ` (unit ${first.unit})` : ""}`);
  appendEvent(ctx, "supervisor-start", { run_id: runId, first_unit: ctx.run.first_unit, pid: process.pid, dry_run: true }, session);
  const stopWith = (reason) => {
    const ending = loadRun(runId);
    // Program fixtures also exercise start/pre-flight health codes as synthetic run endings.
    if (process.env.CHAIN_DRY_PROGRAM_RUN_FAULT === reason) ending.stopCodes.push(reason.split(':')[0]);
    appendEvent(ending, "supervisor-stop", { reason, cost_usd: 0, dry_run: true }, session);
    out(`supervisor-stop: ${reason}`);
    if (/^(hang|launch-failed|crash-limit|ack-timeout)/.test(reason)) throw new Error(reason);
  };
  const waitUntil = async (predicate, ms) => {
    const until = Date.now() + ms;
    while (Date.now() < until) {
      if (predicate()) return true;
      await sleep(100);
    }
    return predicate();
  };

  if (process.env.CHAIN_DRY_PROGRAM_RUN_FAULT) return stopWith(process.env.CHAIN_DRY_PROGRAM_RUN_FAULT);

  for (;;) {
    if (Date.now() > deadline) return stopWith(`hang: dry run exceeded ${timeoutMs / 1000} s`);
    ctx = loadRun(runId);
    const d = decide(ctx);
    if (d.action === 'answer') {
      appendEvent(ctx, 'answer', { question_id: d.question.id, via: 'run-dir', outcome: 'answered',
        text: 'Dry supervisor: no unit work is performed.', unit: d.question.unit, dry_run: true }, session);
      continue;
    }
    if (d.action === "wait") {
      await sleep(100);
      continue;
    }
    if (d.action === "end" || d.action === "blocked") return stopWith(d.reason);

    if (d.action === "recover" && !d.handover_exists) {
      // What a real supervisor writes from the evidence; the dry run has none to read.
      writeAtomic(path.join(ctx.dir, `handover-${d.unit}.md`), renderHandover(ctx, d.unit, `Dry run: recovery of unit ${d.unit} after ${d.crashed_session_id} exited without a handover.`));
    }
    const launched = await launchDryAgent(runId, d.unit, { dir: ctx.dir, deadline, ackTimeoutMs });
    if (launched.timedOut === 'deadline') return stopWith(`hang: dry run exceeded ${timeoutMs / 1000} s`);
    if (launched.status === 3 && !launched.published) return stopWith("stop-file");
    if (launched.status !== 0 && !launched.published) return stopWith(`launch-failed: ${(launched.stderr || launched.stdout || launched.error?.message || '').trim().split("\n").at(-1)}`);
    const pid = Number(/pid=(\d+)/.exec(launched.stdout)?.[1]); // safety-allow: regular-expression match, no child process
    const agentSession = /session=([0-9a-f-]{36})/.exec(launched.stdout)?.[1]; // safety-allow: regular-expression match, no child process
    if (!pid || !agentSession) return stopWith(`launch-failed: unreadable launcher output ${launched.stdout.trim()}`);
    // A killed fast stub cannot record its skipped guard check; preserve the launcher's observation on failure.
    if (launched.status !== 0 && !readLog(ctx.dir).some(e => e.event === 'guard-checked' && e.session_id === agentSession)) {
      appendEvent(loadRun(runId), 'guard-checked', { unit: d.unit, guard: 'none', dry_run: true }, agentSession);
    }
    if (d.action === "recover") {
      appendEvent(loadRun(runId), "recovery-launched", { unit: d.unit, agent_session_id: agentSession, pid, reason: d.reason ?? `crash of ${d.crashed_session_id}`, dry_run: true }, session);
    }

    const ackFile = path.join(ctx.dir, `ack-${d.unit}.json`);
    const acked = launched.timedOut !== 'ack' && await waitUntil(() => {
      try {
        return JSON.parse(readFileSync(ackFile, "utf8")).session_id === agentSession;
      } catch {
        return false;
      }
    }, ackTimeoutMs);
    if (!acked) {
      try {
        process.kill(pid);
      } catch {
        // already gone
      }
      await waitUntil(() => !pidAlive(pid), 10_000);
      appendEvent(loadRun(runId), "ack-timeout", { unit: d.unit, agent_session_id: agentSession, pid, dry_run: true }, session);
      continue;
    }
    appendEvent(loadRun(runId), "handover-complete", { unit: d.unit, agent_session_id: agentSession, pid, dry_run: true }, session);
  }
}

export async function main(argv) {
  let release;
  try {
    if (argv[0] === 'init') release = acquireActivation();
    return await mainActivated(argv);
  } catch (e) { process.stderr.write(`run.mjs: ${e.message}\n`); return 1; }
  finally { release?.(); releaseStartup(); }
}

async function mainActivated(argv) {
  const [command, ...rest] = argv;
  const spec = COMMANDS[command];
  if (!spec) {
    process.stderr.write(`run.mjs: unknown command ${command ?? "(none)"}; one of ${Object.keys(COMMANDS).join(", ")}\n`);
    return 2;
  }
  try {
    const args = parseArgs(rest, spec.flags);
    if (["init", "ack", "stop"].includes(command)) {
      withLock(path.join(runsDir(), ".commands.lock"), () => spec.run(args));
    } else await spec.run(args);
    return 0;
  } catch (e) {
    process.stderr.write(`run.mjs ${command}: ${e.message}\n`);
    return e.exitCode ?? 1;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
