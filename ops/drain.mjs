#!/usr/bin/env node
// drain.mjs: `orbit drain <EN-id>` (T-MW1M7LR0RHTS, docs/DRAIN.md). Works through an initiative's member tasks while
// the operator is away, by dispatching each one headless as it becomes free. The loop makes no model call: it reads,
// picks, launches `orbit dispatch <id> --headless` and records.
//
//   orbit drain <EN-id> [--workers n] [--provider claude|codex|mirror] [--budget-usd n] [--wall-clock-hours n] [--hard] [--land-routes] [--json]
//       run the loop until nothing in scope is free and nothing is live, then write REPORT.md and report.json.
//       Exit 0 when every task in scope landed, 1 when the report names tasks that did not, 2 when it refuses to start.
//   orbit drain <EN-id> --check [--json]
//       what the next tick would do, from the backlog as the main checkout holds it, with the compiled order beside it
//       (ops/plan_compile.mjs) and the projected plans (ops/plan_select.mjs). Launches nothing and writes only that order's
//       domain and problem text, <state>/plan/<drain id>/.
//
// Each tick, in order: bring the main checkout level with origin/<base> (the sync a dispatch does); read the backlog
// fresh; take the scope (the initiative's delivery-map members, delivery_map.mjs, plus every task whose origin names
// this drain); judge each task (classify, below); order the launchable ones most-unblocking first, then by mint
// order; start up to workers minus live, each launch 5 s apart, holding while the machine's load or CI capacity
// refuses. STOP in the state folder stops new launches and lets live runs finish; --budget-usd, --wall-clock-hours
// and the fold-in bound only warn unless --hard, when they stop launches as STOP does.
//
// The pre-launch protocol (docs/DRAIN.md), in order: an open pull request or a worktree with commits for the task
// (hand-out's holds); the kind and its required tags (incompleteFields); dependencies DONE; load and headroom; `orbit
// plan validate` (planVerdict). The first failure holds the task with that step named, logged once per change. The
// launch then has the dispatch create the plan bound task:<id>, with the criteria as its steps (planInput).
//
// State, in <state>/drain/<drain id>/ (<state> is $ORBIT_STATE_DIR, else <main checkout>/.orbit; the drain id is the
// initiative's id in lower case, so a rerun of the same command resumes):
//   drain.json       initiative, grant, grant_sha256, limits, started, started_by (pm or operator), resumed, ticks
//                    and last_tick (the heartbeat),
//                    ended, pid, and phases: the phase stash, task to { phase, n, at, run, run_dir, worktree } while a
//                    launch is `launching` or `dispatched-awaiting-report`, so a restart resumes that run (settle);
//                    projected_plans: the top three plans by rollouts, in shadow (projectedPlans); inbox: run to
//                    { tip, worker }, the base each run was last told about and the worker messages already logged
//   authorisation.md the grant as it stood when the drain started or last resumed
//   attempts.jsonl   one row per launch: task, attempt, run, run_dir, worktree, branch, outcome. A row is written as
//                    `launching` before the dispatch starts and settled after, so a kill between the two is found on
//                    resume by the run folder the dispatch left (reconcile)
//   log.jsonl        append-only events: start, resume, prelaunch, launched, refused, outcome, hold, hold-cleared,
//                    limit-warning, stop, sync-failed, unsure, inbox, inbox-failed, gates-check, end
//   states.json      the last tick's judgement (each task's state and reasons, the launch order, live, holding,
//                    stop), rewritten every tick for Ops → DRAIN (ops/drain_view.mjs); nothing reads it back here
//   notes/           the note each dispatch appends to its brief (noteFor)
//   plans/           the plan each dispatch creates in its worktree unless one is there (planInput)
//   STOP             the operator's: no new launches
//   REPORT.md, report.json   written as attempts settle and when the loop ends
//
// Retry eligibility is its own rule, apart from the hand-out rule (hand_out.mjs), which refuses the IN_PROGRESS,
// IN_REVIEW and held states an unfinished attempt leaves: a task this drain launched, whose run ended without landing
// and whose pull request is not open, is continued once in its worktree (the dispatch does that) and is failed after
// a second such end. An open pull request is waited on and never relaunched. A member of a bugbash initiative under the
// operator's current bugbash exception (docs/BUGBASH.md, "Bash") is continued up its ladder instead, to the policy's
// maxAttempts, unless a reproducer challenge, an edited reproducer or its budget stops it: then it goes to the operator
// with a failure packet (packets/<task>.json) listing every rung.
//
// Test knobs, read from the environment: ORBIT_DRAIN_TICK_SECONDS (60), ORBIT_DRAIN_SPACING_SECONDS (5),
// ORBIT_DRAIN_PR_WAIT_MINUTES (90).
import { dependencySatisfied } from './hand_out.mjs';
import { drainStartupInterrupted, releaseStartup } from '../lib/activation-entry.mjs';
import { lifetimeUpdateFreeze } from '../lib/run-update-freeze.mjs';
import { acquireActivation } from '../lib/update-gate.mjs';
import { triggerCleanup } from './wt_autoclean.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { basename, delimiter, dirname, join, resolve } from 'node:path';
import { uptime } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
import { loadProject, mainCheckout, readConfig, routerSeatConfig } from '../plugin/lib/config.mjs';
import { inspectSeatRecord, readLandSeatHolds, SEAT_HOLD_REASON, SHA40, tierRequiresHold } from '../plugin/lib/drain-seat.mjs';
import { landerState } from '../plugin/lib/lander-state.mjs';
import { acquireHeldLock, writeAtomic } from '../plugin/lib/state.mjs';
import { TASK_FILE, parseTask, unblockers } from '../lib/backlog-source.mjs';
import { isMain } from '../lib/is-main.mjs';
import { replaceTaskStatus } from '../lib/durable-plan-dispatch.mjs';
import { readStateRecord } from '../lib/state-record.mjs';
import { readLaunches } from '../lib/router/launch-log.mjs';
import { readActivation, readActivationRecord } from '../lib/router/activation.mjs';
import { budgetSummary } from '../lib/router/budget.mjs';
import { POLICY_VERSION, profileById } from '../lib/router/profiles.mjs';
import { bugbashContext, readAttempts, REPRODUCER_STOPS, rungMetrics, rungsOf } from '../lib/router/attempts.mjs';
import { pendingCriterion } from '../plugin/lib/bugbash-reproducer.mjs';
import { refusalText, refusedSkills } from '../lib/router/skill-refusals.mjs';
import { appendEnvelope, changedUnder, INBOX_DELIVERY, mainMovedText, orbitNotice, planRevision, readInbox, WORKER_KINDS } from '../lib/inbox.mjs';
import { ciState } from '../lib/status.mjs';
import { backlogOf, ledger, taskIdsIn, validDrainId } from './backlog_cli.mjs';
import { deliveryMap } from './delivery_map.mjs';
import { handOut as defaultHandOut } from './hand_out.mjs';
import { readiness } from './readiness.mjs';
import { publishRoutes } from './drain_routes.mjs';
import { GEMINI_PROFILES, listRuns, pinnedProfileReady, runOver } from './dispatch_headless.mjs';
import { checkWellScoped } from '../lib/task-readiness.mjs';
import { guardCondition, refusalLine } from '../lib/router/project-guards.mjs';
import { quarantineClosure } from '../lib/tripwires.mjs';
import { quarantineMap, tickTripwires } from '../lib/drain-tripwires.mjs';
import { cacheByHarness, cacheText } from '../lib/cache-rate.mjs';
import { autoHarnesses } from '../lib/router/simple-router.mjs';
import {
  checkSocratesGate,
  findLatestSocratesReview,
  initiativeRevision,
  needsSocratesGate,
  readSocratesReview,
} from '../lib/socrates-incorporation.mjs';

// SIGHUP is a closed terminal tab; use the same signals for setup and cleanup.
const DRAIN_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];
const DRAIN_PROVIDERS = ['claude', 'codex', 'mirror', 'antigravity', 'auto'];
const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULTS = Object.freeze({ workers: 2, provider: 'claude', tickSeconds: 60, spacingSeconds: 5, prWaitMinutes: 90, refusals: 3, launchGraceMinutes: 10, unsureTicks: 5 });

/** The drain's id: its initiative's id in lower case, so the same command finds the same state folder. */
export const drainIdOf = (initiative) => String(initiative ?? '').toLowerCase();

// An id is its type code, a dash, then eight characters of mint time and four random ones (backlog_cli.mjs newId),
// so the part after the dash sorts in mint order whatever the type.
const mintKey = (id) => String(id).slice(String(id).indexOf('-') + 1);
const byMint = (a, b) => mintKey(a).localeCompare(mintKey(b)) || String(a).localeCompare(String(b));

/**
 * The drain's scope over every task row (backlog/ and its archive): the initiative's delivery-map members, then the
 * tasks whose origin names this drain (minted by an agent it dispatched), in mint order. null when the initiative is
 * not among the rows; `missing` lists members found in neither folder.
 */
export function scopeOf(all, initiativeId, drainId = drainIdOf(initiativeId)) {
  const map = deliveryMap(initiativeId, all);
  if (!map) return null;
  const self = String(map.id).toUpperCase();
  const members = map.members.map((m) => m.id).filter((id) => id !== self);
  const seen = new Set([self, ...members]);
  const folded = all.filter((r) => r.origin?.by === 'agent' && r.origin.via === 'drain' && r.origin.drain === drainId && !seen.has(r.id)).map((r) => r.id).sort(byMint);
  return { initiative: { id: map.id, title: map.title, status: map.status }, members, folded, missing: map.missing.filter((id) => id !== self) };
}

// The hand-out reasons that also stop a continuation: the task itself changed on the base (closed, blocked, deferred,
// handed to the operator, or a dependency reopened). in_progress, in_review and held are what an attempt leaves.
const STOPS_RETRY = new Set(['not_found', 'closed', 'blocked', 'deferred', 'owned_by_operator', 'unmet_dependencies']);
const COUNTED = new Set(['live', 'ended', 'landed']);   // attempt rows that are a launch that happened
/**
 * An attempt row whose start its environment refused (a project-guard refusal at dispatch or in the monitor,
 * BF-MWUB8O0GFVBJ): no worker ran, so it is not COUNTED. It spends no task attempt, no worker retry and no recovery, and
 * it holds the task while the refused condition is unchanged, across restarts, since the row is in attempts.jsonl.
 */
export const INFRA_REFUSED = 'infra-refused';

/** The infrastructure refusal a run's exit record carries, or null: what keeps an attempt from counting. */
export const infrastructureRefusal = (exit) => (exit?.state === 'refused' && exit.refusal?.kind === 'infrastructure' ? exit.refusal : null);

/** How a live attempt whose run has ended settles: landed, an infrastructure refusal (uncounted) or ended. */
export function endedOutcome({ exit, done }) {
  const refusal = !done && infrastructureRefusal(exit);
  if (refusal) return { outcome: INFRA_REFUSED, refusal, detail: refusalLine(refusal) };
  return { outcome: done ? 'landed' : 'ended' };
}

/**
 * The refusal that holds a task now, or null: its latest launch was refused for its environment and the condition the
 * refusal named (lib/router/project-guards.mjs guardCondition) is unchanged. A changed condition lets it launch again; a
 * later launch that happened supersedes the refusal.
 */
export function infrastructureHold(rows, id, { conditionOf }) {
  const last = rows.filter((a) => a.task === id && (COUNTED.has(a.outcome) || a.outcome === INFRA_REFUSED)).at(-1);
  if (last?.outcome !== INFRA_REFUSED || !last.refusal?.condition) return null;
  return conditionOf(last.refusal) === last.refusal.condition ? last.refusal : null;
}
const ALIVE = new Set(['free', 'retry', 'running', 'waiting-pr', 'waiting']);
// The phase stash's states (drain.json): the launch has begun, then the dispatch has named its run.
const LAUNCHING = 'launching', DISPATCHED = 'dispatched-awaiting-report';
// The label a worker applies to hand its pull request to the lander (batches/DRAIN-NOTE.md, docs/LAND.md).
const PIN_LABEL = 'ready-to-land';
// A readiness reason's front-matter field, for the code incomplete(<field>).
const FIELD_OF = { readiness_unknown: 'acceptance_criteria', no_criteria: 'acceptance_criteria', kind_missing: 'kind', kind_unknown: 'kind', uncovered: 'covers', template_default: 'check', check_blank: 'check', exit_invalid: 'check' };

/**
 * A bugbash member's standing this tick (docs/BUGBASH.md, "Bash"), or null outside a bugbash initiative: from the
 * Router's attempts on its last worktree and the ladder re-read now (lib/router/attempts.mjs bugbashContext), so a
 * restarted drain sees a withdrawn exception at once. `cap` is the ladder's maxAttempts only while its exception is in
 * force and the Router has recorded the rungs (a routed drain); otherwise two, as for every drain. `stop` is what ends
 * the climb for the operator whatever the pull request shows: `reproducer_challenged` or `reproducer_altered`.
 * `budgetStop` ends it only where a climb would come next: `budget_exhausted` or `cost_unknown_budget_hold`. `rungs`
 * lists every rung run so far, for the failure packet. `drain` is this drain's id: the ladder is in force only in the
 * initiative's own drain.
 */
export function bugbashState({ main, task, drain, worktree = null, env = process.env, now = Date.now() }) {
  let state = null;
  if (worktree) { try { state = readAttempts(main, `${resolve(worktree)}:${task}`); } catch { state = null; } }
  let ctx;
  try { ctx = bugbashContext({ main, task, state, now, env, drain }); } catch { ctx = null; }
  if (!ctx) return null;
  const attempts = state?.attempts ?? [], last = attempts.at(-1);
  const cap = ctx.in_force && attempts.length ? ctx.cap : 2;
  const stop = last?.state === 'stopped' && REPRODUCER_STOPS.includes(last.failure?.class)
    ? { code: last.failure.class.replace(/-/g, '_'), detail: `rung ${rungsOf(state).at(-1)?.rung ?? attempts.length} (${rungsOf(state).at(-1)?.profile ?? 'unknown profile'}) ${last.failure.class === 'reproducer-challenged'
      ? `challenged the reproducer: ${last.failure.evidence ?? 'no evidence recorded'}` : 'changed the reproducer beyond its pending marker'}; the climb stops and the operator decides` } : null;
  const budgetStop = ctx.in_force && attempts.length < ctx.cap && ctx.budget && !ctx.budget.ok ? { code: ctx.budget.code.replace(/-/g, '_'), detail: ctx.budget.detail } : null;
  return { initiative: ctx.initiative, in_force: ctx.in_force, exception: ctx.exception, expires_at: ctx.expires_at, policy: ctx.policy, ladder: ctx.ladder, cap, used: attempts.length,
    live: ['launching', 'running'].includes(last?.state), rung: attempts.length, next: ctx.next, attempts_left: Math.max(0, cap - attempts.length),
    budget: ctx.budget ? { reserve: ctx.budget.reserve, bug_left_usd: ctx.budget.bug_left_usd, bash_left_usd: ctx.budget.bash_left_usd } : null, stop, budgetStop, reasons: ctx.reasons, rungs: rungsOf(state) };
}

/** Why a task's fields stop a launch (ops/readiness.mjs): [{ code: 'incomplete(<field>)', detail }], [] when it may launch. */
export const incompleteFields = (row, options) => readiness(row, options).reasons.map((r) => ({ code: `incomplete(${FIELD_OF[r.code] ?? r.code})`, detail: r.criterion == null ? r.detail : `${r.criterion}: ${r.detail}` }));

/**
 * Judge every task in scope for one tick. Pure: the caller gathers the rows, the attempts (their outcomes already
 * read back from the run folders), the holds and the open pull requests.
 *   landed      DONE on the base
 *   running     an attempt of this drain is live
 *   waiting-pr  its run ended and a pull request is open (or its pull requests could not be read): waited on
 *               for prWaitMs after the run ended, never relaunched. One labelled ready-to-land while no lander will
 *               take it (landing.authority is not lander, or no lander runs) has the reason pinned_no_lander
 *   retry       its one run ended without landing and no pull request is open: eligible for the one continuation
 *   failed      two runs ended without landing
 *   free        never launched, and the hand-out rule says free
 *   waiting     never launched, held back only by dependencies in scope that can still land
 *   blocked     everything else, with the reasons; an unmet dependency names the task and why it will not land here
 * A task held by a pre-launch check carries that check's step (existence, fields, dependencies, plan): the first that
 * fails, in that order. planHolds(id) is the reason `orbit plan validate` held it, once the launch has asked.
 * landing is the project's landing.authority and whether this machine's lander is running (lander-state.mjs).
 * @returns {Map<string, {id, state, step?: string, reasons: {code, detail}[], prs?: object[]}>}
 */
export function classify({ scope, rows, statusOf, attempts = [], holds = () => [], prs = { error: null, open: () => [] }, merged = () => null, refusals = () => 0,
  infrastructure = () => null, planHolds = () => null, seatHolds = () => null, quarantined = null, requireSpec = false, now = Date.now(), prWaitMs = DEFAULTS.prWaitMinutes * 60_000, rule = defaultHandOut, maxRefusals = DEFAULTS.refusals,
  landing = { authority: null, running: false }, bugbash = () => null } = {}) {
  const ids = [...scope.members, ...scope.folded, ...(scope.kept ?? [])], inScope = new Set(ids);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const qMap = quarantined ? quarantineClosure(quarantined, rows) : new Map();
  const out = new Map();
  const set = (id, state, reasons = [], extra = {}) => out.set(id, { id, state, reasons, ...extra });
  for (const id of ids) {
    const row = byId.get(id) ?? null;
    if (!row) { set(id, 'blocked', [{ code: 'not_found', detail: 'in neither the backlog folder nor its archive' }]); continue; }
    if (row.status === 'DONE') { set(id, 'landed'); continue; }
    if (qMap.has(id)) {
      const q = qMap.get(id);
      set(id, 'blocked', [{ code: 'quarantined', detail: q.reason }], { step: 'quarantine' });
      continue;
    }
    const mine = attempts.filter((a) => a.task === id && COUNTED.has(a.outcome));
    // A row still at `launching` is a dispatch that may yet start its run (the loop was killed mid-launch).
    if (mine.some((a) => a.outcome === 'live') || attempts.some((a) => a.task === id && a.outcome === 'launching')) { set(id, 'running'); continue; }
    // Its last start was refused for its environment and nothing has changed: pending, not failed, and not relaunched.
    const infra = infrastructure(id);
    if (infra) {
      set(id, 'blocked', [{ code: 'infrastructure_refused', detail: refusalLine(infra), refusal: infra.code, control: infra.control ?? null, action: infra.action ?? null }], { step: 'infrastructure' });
      continue;
    }
    const refused = refusals(id) >= maxRefusals
      ? [{ code: 'dispatch_refused', detail: `the dispatch refused it ${refusals(id)} times in a row: ${refusals.last?.(id) ?? 'no reason given'}` }] : null;
    // A bugbash member (bugbashState): a rung the monitor handed on is running; a challenge, an edited reproducer or the
    // budget stops the climb for the operator. Its attempts are the Router's rungs when it counts more than the drain's.
    const bb = bugbash(id);
    if (bb?.live) { set(id, 'running', [{ code: 'bugbash_rung_live', detail: `rung ${bb.rung} is running` }], { bugbash: bb }); continue; }
    if (bb?.stop) { set(id, 'blocked', [{ code: bb.stop.code, detail: bb.stop.detail, route: 'operator' }], { step: 'bugbash', bugbash: bb }); continue; }
    const cap = bb?.cap ?? 2, used = Math.max(mine.length, bb?.used ?? 0);
    if (mine.length) {
      const last = mine.at(-1), landedPr = merged(id);
      // Open by the list of open pull requests, or by its own branch's pull request when the list missed it.
      const open = prs.open(id).length ? prs.open(id) : landedPr?.state === 'OPEN' ? [landedPr] : [];
      const unread = prs.error ?? landedPr?.error ?? null;
      if (open.length || unread) {
        const waited = now - Date.parse(last.ended ?? last.at);
        const seatHold = seatHolds(id);
        if (seatHold) {
          const extra = { prs: open, seat_hold: seatHold };
          if (seatHold.code === 'seat_rejected' || seatHold.code === 'seat_unavailable') {
            set(id, 'blocked', [{
              code: seatHold.code,
              pr: seatHold.pr ?? null,
              head: seatHold.head ?? null,
              ...(seatHold.reason ? { reason: seatHold.reason } : {}),
              ...(seatHold.seat_record ? { seat_record: seatHold.seat_record } : {}),
              ...(seatHold.lander_reason ? { lander_reason: seatHold.lander_reason } : {}),
              detail: seatHold.detail,
            }], extra);
            continue;
          }
          if (seatHold.code === 'seat_pending') {
            const reason = {
              code: 'seat_hold',
              pr: seatHold.pr ?? null,
              head: seatHold.head ?? null,
              ...(seatHold.lander_reason ? { lander_reason: seatHold.lander_reason } : {}),
              detail: seatHold.detail,
            };
            if (seatHold.running || waited <= prWaitMs) {
              set(id, 'waiting-pr', [reason], extra);
            } else {
              set(id, 'blocked', [{
                code: 'seat_unavailable',
                pr: seatHold.pr ?? null,
                head: seatHold.head ?? null,
                reason: 'seat-wait-expired',
                ...(seatHold.lander_reason ? { lander_reason: seatHold.lander_reason } : {}),
                detail: `pull request #${seatHold.pr} head ${seatHold.head ?? 'unknown'} waited ${Math.round(waited / 60_000)} min with no independent seat accept record${seatHold.lander_reason ? ` (lander: ${seatHold.lander_reason})` : ''}; unavailable never counts as accepted`,
              }], extra);
            }
            continue;
          }
        }
        // Pinned for a lander that will not take it: a worker's error under agents, a stopped lander under lander.
        const pinned = open.find((p) => p.labels?.includes(PIN_LABEL));
        if (pinned && (authorityOf(landing) !== 'lander' || !landing.running)) {
          const detail = `pull request #${pinned.number} is labelled ${PIN_LABEL} for a lander that is not running (${authorityOf(landing) === 'lander' ? 'landing.authority lander, no lander running' : 'landing.authority agents'}): it waits for a lander or the operator`;
          const extra = { prs: open, pinned: { number: pinned.number, head: pinned.head ?? null } };
          if (waited <= prWaitMs) set(id, 'waiting-pr', [{ code: 'pinned_no_lander', detail }], extra);
          else set(id, 'blocked', [{ code: 'pinned_no_lander', detail: `${detail}, ${Math.round(waited / 60_000)} min after its run ended` }], extra);
          continue;
        }
        // Option 3C hybrid auto-merge: if attempt 1 exited after queueing auto-merge and CI finished red, immediately retry in its worktree.
        const failedPrs = !unread && used < cap ? open.filter((p) => p.ci === 'failure') : [];
        if (failedPrs.length) {
          const stops = rule(row, { statusOf, holds: [] }).reasons.filter((r) => STOPS_RETRY.has(r.code));
          const fields = incompleteFields(row, { requireSpec });
          if (stops.length) set(id, 'blocked', stops, { prs: open });
          else if (fields.length) set(id, 'blocked', fields, { step: 'fields', prs: open });
          else if (planHolds(id)) set(id, 'blocked', [planHolds(id)], { step: 'plan', prs: open });
          else if (refused) set(id, 'blocked', refused, { prs: open });
          else if (bb?.budgetStop) set(id, 'blocked', [{ ...bb.budgetStop, route: 'operator' }], { step: 'bugbash', prs: open, bugbash: bb });
          else set(id, 'retry', [{ code: 'ci_failed', detail: `pull request ${failedPrs.map((p) => `#${p.number}`).join(', ')} failed CI: retrying in worktree` }], { prs: open });
          continue;
        }
        const what = open.length ? `pull request ${open.map((p) => `#${p.number}`).join(', ')} is open` : `its pull requests could not be read (${unread})`;
        if (waited <= prWaitMs) set(id, 'waiting-pr', [{ code: 'open_pull_request', detail: `${what}: waited on, never relaunched` }], { prs: open });
        else set(id, 'blocked', [{ code: 'open_pull_request', detail: `${what} ${Math.round(waited / 60_000)} min after its run ended: it needs the operator` }], { prs: open });
        continue;
      }
      // Its pull request merged and the base still holds the task open: the work landed without its closure.
      if (landedPr?.state === 'MERGED') { set(id, 'blocked', [{ code: 'merged_not_closed', detail: `pull request #${landedPr.number} merged but the task is ${row.status} on the base: it needs the operator` }]); continue; }
      if (last.paid_bound) { set(id, 'blocked', [{ code: 'paid_bound', detail: last.paid_bound_detail ?? 'Google paid allowance depleted' }]); continue; }
      if (used >= cap) {
        if (bb?.in_force) set(id, 'failed', [{ code: 'bugbash_exhausted', detail: `${used} of ${cap} attempts ended without landing (${bb.rungs.map((r) => r.profile ?? '?').join(' > ') || 'no Router rungs recorded'}): the ladder is spent`, route: 'operator' }], { bugbash: bb });
        else set(id, 'failed');
        continue;
      }
      const stops = rule(row, { statusOf, holds: [] }).reasons.filter((r) => STOPS_RETRY.has(r.code));
      const fields = incompleteFields(row, { requireSpec });
      if (stops.length) set(id, 'blocked', stops);
      else if (fields.length) set(id, 'blocked', fields, { step: 'fields' });
      else if (planHolds(id)) set(id, 'blocked', [planHolds(id)], { step: 'plan' });
      else if (refused) set(id, 'blocked', refused);
      else if (bb?.budgetStop) set(id, 'blocked', [{ ...bb.budgetStop, route: 'operator' }], { step: 'bugbash', bugbash: bb });
      else set(id, 'retry');
      continue;
    }
    const verdict = rule(row, { statusOf, holds: holds(id) });
    // Existence and the hand-out's other refusals come first, then the fields; only then do dependencies wait.
    const fields = verdict.reasons.some((r) => r.code !== 'unmet_dependencies') ? [] : incompleteFields(row, { requireSpec });
    if (fields.length) set(id, 'blocked', fields, { step: 'fields' });
    else if (!verdict.free) set(id, 'held', verdict.reasons, { step: verdict.reasons.every((r) => r.code === 'unmet_dependencies') ? 'dependencies' : 'existence' });
    else if (planHolds(id)) set(id, 'blocked', [planHolds(id)], { step: 'plan' });
    else if (refused) set(id, 'blocked', refused);
    else if (bb?.budgetStop) set(id, 'blocked', [{ ...bb.budgetStop, route: 'operator' }], { step: 'bugbash', bugbash: bb });
    else set(id, 'free');
  }
  // A task held back only by dependencies waits while each of them is in scope and can still land here.
  const unmetOf = (id) => (byId.get(id)?.depends_on ?? []).filter((d) => !dependencySatisfied(byId.get(id), statusOf(d)));
  for (let changed = true; changed;) {
    changed = false;
    for (const s of out.values()) {
      if (s.state !== 'held' || !s.reasons.every((r) => r.code === 'unmet_dependencies')) continue;
      if (unmetOf(s.id).length && unmetOf(s.id).every((d) => inScope.has(d) && ALIVE.has(out.get(d)?.state))) { s.state = 'waiting'; changed = true; }
    }
  }
  // Whatever is still held will not start here: blocked, each unmet dependency named with where it stands.
  const held = [...out.values()].filter((s) => s.state === 'held');
  for (const s of held) s.state = 'blocked';
  for (const s of held) s.reasons = s.reasons.map((r) => (r.code !== 'unmet_dependencies' || !unmetOf(s.id).length ? r : dependencyReason(unmetOf(s.id), { statusOf, inScope, states: out })));
  return out;
}

/** Why unmet dependencies hold a task, each named with where it stands: outside the scope, or its state in this drain. */
function dependencyReason(unmet, { statusOf, inScope, states }) {
  const pinned = (d) => (states.get(d)?.reasons ?? []).some((r) => r.code === 'pinned_no_lander') ? ' (pinned_no_lander)' : '';
  const why = (d) => (!inScope.has(d) ? "outside this drain's scope" : `${states.get(d)?.state ?? 'unknown'} in this drain${pinned(d)}`);
  return { code: 'unmet_dependencies', detail: unmet.map((d) => `${d} ${statusOf(d) ?? 'not found'}: ${why(d)}`).join('; '), dependencies: unmet };
}

/** Ids most-unblocking first (open tasks waiting on it, direct and transitive), then in mint order. */
function byUnblocking(ids, openRows) {
  const score = new Map(unblockers({ rows: openRows }).map((u) => [u.id, u.direct.length + u.transitive.length]));
  return [...ids].sort((a, b) => (score.get(b) ?? 0) - (score.get(a) ?? 0) || byMint(a, b));
}

/** The launchable tasks in launch order. */
export function launchOrder(states, openRows) {
  return byUnblocking([...states.values()].filter((s) => s.state === 'free' || s.state === 'retry').map((s) => s.id), openRows);
}

/**
 * What `orbit plan validate` means for a launch (docs/DURABLE-PLAN.md#planfence): current, or no plan yet (the dispatch
 * creates it), passes; the first mismatch launches with the changed inputs named, so the agent replans (the loop has
 * no model to); anything else holds, since the plan may not be acted on and the loop cannot say why it would be safe.
 */
export function planVerdict({ code, stdout = '', stderr = '' }) {
  if (code === 0 || code === 4) return {};
  let out = null;
  try { out = JSON.parse(stdout); } catch { /* the check failed before it judged */ }
  if (code === 3 && out?.state === 'replan-required') return { replan: out.changed ?? [] };
  const changed = (out?.changed ?? []).map((c) => c.input).join(', ');
  return { hold: { code: 'plan_validate', detail: out?.state === 'blocked'
    ? `orbit plan validate: blocked, its plan still cites old ${changed}: reread them, then orbit plan update with "replan": true in that worktree`
    : `orbit plan validate exited ${code}: ${lastLine(stderr) || 'no reason given'}` } };
}

/** The plan a launch starts with (lib/durable-plan-dispatch.mjs ensureTaskPlan): bound task:<id>, one step per criterion, the first current. */
export function planInput(row, drainId) {
  const seen = new Set();
  const steps = row.acceptance_criteria.map((a, i) => {
    const named = /^[\w.:/@+-]{1,200}$/.test(a.id ?? '') && !seen.has(String(a.id)) ? String(a.id) : `ac-${i + 1}`;
    seen.add(named);
    return { id: named, text: String(a.text ?? named).slice(0, 4096), status: i ? 'pending' : 'in_progress' };
  });
  return { writer: { provider: 'orbit', session_id: `drain-${drainId}` }, reason: `drain ${drainId} launches ${row.id}`,
    goal: { text: `${row.id}: ${row.title}`.slice(0, 4096), source: { kind: 'task', ref: row.id } }, bindings: [{ kind: 'task', id: row.id }], steps };
}

/** The limits a drain has reached: [{ kind, detail }]. A limit warns; under --hard it stops launches as STOP does.
 * Triple-axis budget enforcement: budget_usd (metered), budget_tokens (all providers including Codex/sub), and wall clock. */
export function limitsReached({ limits, started, now = Date.now(), spendUsd = 0, spendTokens = 0, members = 0, folded = 0 }) {
  const out = [];
  if (limits.budget_usd != null && spendUsd >= limits.budget_usd) out.push({ kind: 'budget-usd', detail: `spent USD ${spendUsd.toFixed(2)} of ${limits.budget_usd}` });
  if (limits.budget_tokens != null && spendTokens >= limits.budget_tokens) out.push({ kind: 'budget-tokens', detail: `used ${spendTokens} tokens of ${limits.budget_tokens}` });
  const elapsedMs = now - Date.parse(started);
  const hours = elapsedMs / 3_600_000;
  if (limits.wall_clock_hours != null && hours >= limits.wall_clock_hours) out.push({ kind: 'wall-clock-hours', detail: `${hours.toFixed(2)} h since it started, over ${limits.wall_clock_hours}` });
  const mins = elapsedMs / 60_000;
  if (limits.budget_wall_minutes != null && mins >= limits.budget_wall_minutes) out.push({ kind: 'budget-wall-minutes', detail: `${mins.toFixed(1)} min since it started, over ${limits.budget_wall_minutes}` });
  if (folded > members) out.push({ kind: 'fold-in', detail: `${folded} folded-in task(s) outnumber the initiative's ${members} member(s)` });
  return out;
}

/** The lines an agent listed under a "Found work" heading (a pull request body, else its final message); [] for none. */
export function foundWork(text) {
  const lines = String(text ?? '').split('\n');
  const at = lines.findIndex((l) => /^#{1,6}\s*found work\b/i.test(l.trim()) || /^\*\*found work\*\*:?$/i.test(l.trim()));
  if (at === -1) return [];
  const out = [];
  for (const l of lines.slice(at + 1)) {
    if (/^#{1,6}\s/.test(l) || /^\*\*[^*]+\*\*:?$/.test(l.trim())) break;
    const item = l.trim().replace(/^[-*]\s+/, '');
    if (item && !/^(none|nothing|n\/a)\.?$/i.test(item)) out.push(item);
  }
  return out;
}

// ── state ──

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
// A torn last line (an append in progress when the loop was killed) is skipped, as the chain reads its logs.
const readLines = (file) => { try { return readFileSync(file, 'utf8').split('\n').flatMap((l) => { try { return l.trim() ? [JSON.parse(l)] : []; } catch { return []; } }); } catch { return []; } };
const iso = (ms = Date.now()) => new Date(ms).toISOString();
const lastLine = (s) => String(s ?? '').trim().split('\n').filter(Boolean).pop() ?? '';
const readText = (file) => { try { return readFileSync(file, 'utf8'); } catch { return ''; } };

/** <state>: $ORBIT_STATE_DIR, else the main checkout's .orbit, as the headless dispatch finds it. */
export const stateRoot = (main, env = process.env) => (env.ORBIT_STATE_DIR ? resolve(env.ORBIT_STATE_DIR) : join(main, '.orbit'));

function store(dir) {
  const file = join(dir, 'attempts.jsonl');
  let rows = readLines(file);
  const save = () => writeAtomic(file, rows.map((r) => `${JSON.stringify(r)}\n`).join(''));
  return {
    rows: () => rows,
    add(row) { rows = [...rows, { n: rows.length + 1, ...row }]; save(); return rows.at(-1); },
    set(n, patch) { rows = rows.map((r) => (r.n === n ? { ...r, ...patch } : r)); save(); return rows.find((r) => r.n === n); },
  };
}

const run = (cmd, args, { cwd, env, input } = {}) => new Promise((done) => {
  let stdout = '', stderr = '';
  let child;
  try { child = spawn(cmd, args, { cwd, env, stdio: [input == null ? 'ignore' : 'pipe', 'pipe', 'pipe'] }); }
  catch (e) { done({ code: 127, stdout, stderr: e.message }); return; }
  child.stdout.on('data', (d) => { stdout += d; });
  child.stderr.on('data', (d) => { stderr += d; });
  child.on('error', (e) => done({ code: 127, stdout, stderr: stderr || e.message }));
  child.on('close', (code) => done({ code: code ?? 1, stdout, stderr }));
  if (input != null) child.stdin.end(input);
});

// ── what one tick reads ──

/** `git worktree list --porcelain` from the main checkout: every other worktree, with its branch and the task ids it names. */
function worktrees(main) {
  const r = spawnSync('git', ['-C', main, 'worktree', 'list', '--porcelain'], { encoding: 'utf8' });
  if (r.status !== 0) return Object.assign([], { error: lastLine(r.stderr) || `git worktree list exited ${r.status}` });
  return r.stdout.split(/\n\n+/).flatMap((block) => {
    const path = /^worktree (.+)$/m.exec(block)?.[1]; // safety-allow: regular-expression match, no child process
    if (!path || resolve(path) === resolve(main)) return [];
    const branch = /^branch refs\/heads\/(.+)$/m.exec(block)?.[1] ?? null; // safety-allow: regular-expression match, no child process
    return [{ path, branch, ids: taskIdsIn(`${branch ?? ''} ${basename(path)}`) }];
  });
}

/** A worktree's work the base lacks, as the batch pre-flight counts it (chain/ready.mjs): commits ahead and changed files. */
function worktreeWork(main, base, w) {
  // --no-optional-locks: git status would otherwise refresh the index, holding index.lock under whoever works there.
  const status = spawnSync('git', ['--no-optional-locks', '-C', w.path, 'status', '--porcelain'], { encoding: 'utf8' });
  const ahead = w.branch ? spawnSync('git', ['-C', main, 'rev-list', '--count', `origin/${base}..refs/heads/${w.branch}`], { encoding: 'utf8' }) : null;
  const dirty = status.status === 0 ? status.stdout.split('\n').filter(Boolean).length : null;
  const commits = ahead && ahead.status === 0 && /^\d+$/.test(ahead.stdout.trim()) ? Number(ahead.stdout.trim()) : null;
  // Unreadable is never free: a worktree whose state cannot be read holds its task.
  if (dirty === null || commits === null) return 'its state could not be read';
  return [commits && `${commits} commit(s) not on ${base}`, dirty && `${dirty} changed file(s)`].filter(Boolean).join(', ');
}

/** The open pull requests, by `gh` from the main checkout: { error, list: [{ number, url, branch, head, base, baseSha, autoMerge, labels, ci, ids }] }. */
async function openPrs(main, env) {
  const r = await run('gh', ['pr', 'list', '--state', 'open', '--limit', '200', '--json', 'number,url,headRefName,headRefOid,baseRefName,baseRefOid,autoMergeRequest,labels,statusCheckRollup'], { cwd: main, env });
  if (r.code !== 0) return { error: lastLine(r.stderr) || `gh exited ${r.code}`, list: [] };
  try {
    const list = JSON.parse(r.stdout || '[]').map((p) => ({ number: p.number, url: p.url ?? null, branch: p.headRefName ?? '', head: p.headRefOid ?? null,
      base: p.baseRefName ?? null, baseSha: p.baseRefOid ?? null, autoMerge: Boolean(p.autoMergeRequest),
      labels: (p.labels ?? []).map((l) => l?.name ?? l),
      ci: Array.isArray(p.statusCheckRollup) && p.statusCheckRollup.length ? ciState(p.statusCheckRollup) : null,
      hasChecks: Array.isArray(p.statusCheckRollup),
      ids: taskIdsIn(p.headRefName ?? '') }));
    return { error: null, list };
  } catch (e) { return { error: `gh printed no JSON (${e.message})`, list: [] }; }
}

/** The pull request of one branch, any state: { number, url, state, head, base, baseSha, autoMerge, labels, mergeCommit, merged_at, body } or null; { error } when gh fails. */
async function branchPr(main, env, branch) {
  if (!branch) return null;
  const r = await run('gh', ['pr', 'list', '--head', branch, '--state', 'all', '--limit', '5', '--json', 'number,url,state,mergedAt,body,headRefOid,baseRefName,baseRefOid,labels,autoMergeRequest,mergeCommit'], { cwd: main, env });
  if (r.code !== 0) return { error: lastLine(r.stderr) || `gh exited ${r.code}` };
  try {
    const all = JSON.parse(r.stdout || '[]');
    const p = all.find((x) => x.state === 'MERGED') ?? all[0];
    return p ? { number: p.number, url: p.url ?? null, state: p.state ?? null, head: p.headRefOid ?? null, base: p.baseRefName ?? null, baseSha: p.baseRefOid ?? null,
      autoMerge: Boolean(p.autoMergeRequest), labels: (p.labels ?? []).map((l) => l?.name ?? l), mergeCommit: p.mergeCommit?.oid ?? null,
      merged_at: p.mergedAt ?? null, body: p.body ?? '' } : null;
  } catch (e) { return { error: `gh printed no JSON (${e.message})` }; }
}

/** The project's hand-out rule: its adapter's handOut (docs/ADAPTER.md), else Orbit's. */
async function handOutRule(project) {
  if (!project.adapter || !existsSync(project.adapter)) return defaultHandOut;
  const mod = await import(pathToFileURL(project.adapter).href);
  return typeof mod.handOut === 'function' ? mod.handOut : defaultHandOut;
}

/** Bring the main checkout level with origin/<base>, under the launch lock, as a dispatch does (chain/start.mjs syncMain). */
async function syncMain(ctx) {
  const [{ syncMain: sync }, { acquireLaunchLock }] = await Promise.all([import('../chain/start.mjs'), import('../plugin/lib/launch-lock.mjs')]);
  const runs = ctx.env.CHAIN_RUNS_DIR ? resolve(ctx.env.CHAIN_RUNS_DIR) : join(ctx.main, '.orbit', 'chain');
  mkdirSync(runs, { recursive: true });
  const release = acquireLaunchLock(runs);
  try { return sync({ main: ctx.main, base: ctx.base }).block.map((b) => b.detail); } finally { release(); }
}

/**
 * The machine's verdict, through `orbit load check --json --cpu <LAUNCH_CORES>` (checkLoad, ops/load.mjs): refuse on
 * exit 1 with its refusals, fit on exit 0, unknown when the check itself fails. Unknown never refuses. Asking for a
 * core is what makes the check refuse on CPU at all: without it a saturated machine answers `fit` with a warning
 * (docs/research/machine-throttle.md: `fit` at 0% idle, load 33 on 8 cores).
 */
const LAUNCH_CORES = 1;   // what one more headless agent needs idle before it is started
async function loadCapacity(ctx) {
  const r = await run(ctx.orbit, ['load', 'check', '--json', '--cpu', String(LAUNCH_CORES)], { cwd: ctx.main, env: ctx.childEnv });
  let out = null;
  try { out = JSON.parse(r.stdout); } catch { /* not a verdict */ }
  if (r.code === 1 && out?.verdict === 'refuse') return { verdict: 'refuse', reason: (out.refusals ?? []).map((x) => `${x.resource}: ${x.reason}`).join('; ') || 'the machine refused' };
  if (r.code === 0 && out?.verdict === 'fit') return { verdict: 'fit', reason: '' };
  return { verdict: 'unknown', reason: lastLine(r.stderr) || `load check exited ${r.code}` };
}

/**
 * CI's capacity: the spent-Actions signal (BF-MVWZRR37RAYF; chain/headroom.mjs readActions over the fifteen-minute
 * billing cache). A budget spent with usage stopped refuses, since no pull request can pass its checks; an unset
 * scope, an unreadable or a stale reading is unknown, and unknown never refuses.
 */
async function ciCapacity(ctx) {
  try {
    const { machineReaders } = await import('../chain/headroom.mjs');
    const a = await machineReaders({ main: ctx.main, env: ctx.env }).actions();
    if (!a || a.value === null) return { verdict: 'unknown', reason: a?.reason ?? 'Actions: not read' };
    if (a.blocked) return { verdict: 'refuse', reason: `GitHub Actions budget${a.repo ? ` for ${a.repo}` : ''} spent (USD ${a.net} of ${a.budget}), usage blocked: CI cannot run` };
    return { verdict: 'fit', reason: '' };
  } catch (e) { return { verdict: 'unknown', reason: `Actions: ${e.message}` }; }
}

// ── the grant ──

/**
 * The project's recorded drain grant (drain.grant in its Orbit config: { file, terms: { atMost: { workers } } }), read
 * from the main checkout: { file, text, sha256, workers } or { problem }. No grant, no drain: dispatch is the
 * operator's (AGENTS.md), and the grant is their approval for these launches.
 */
export function readGrant(main, config = readConfig(main)) {
  const g = config?.drain?.grant;
  if (!g?.file) return { problem: "the project's Orbit config names no drain grant (drain.grant.file): an unattended drain needs the operator's recorded grant" };
  const path = join(main, g.file);
  if (!existsSync(path)) return { problem: `the drain grant ${g.file} does not exist in ${main}` };
  const text = readFileSync(path, 'utf8');
  const workers = g.terms?.atMost?.workers;
  return { file: g.file, text, sha256: createHash('sha256').update(text).digest('hex'), workers: Number.isInteger(workers) && workers > 0 ? workers : DEFAULTS.workers };
}

// ── the note a dispatch carries ──

// The grant's landing terms, one per landing.authority (batches/DRAIN-GRANT.md): a worker is given only its project's.
const LANDING_TERMS = {
  agents: 'That grant lets you push, open your pull request, merge it yourself once `ci-ok` passes (`gh pr merge <n> --merge --delete-branch`, or queued at once with `--auto` where the base has required checks), close the task in that pull request, and route what you cannot finish. Never pin it for a later landing step: nobody else merges it. Nobody is watching: never wait for an answer.',
  lander: 'That grant lets you push, open your pull request, close the task in that pull request, and route what you cannot finish. This project\'s `landing.authority` is `lander`: hand the pull request to the lander by pinning its tested head and applying `ready-to-land`; do not poll or merge. Nobody is watching: never wait for an answer.',
};
const SECTION = /^## When `landing\.authority` is `([a-z]+)`\s*$/;

/** The landing authority a drain worker follows: lander only when the project says so, its own merge otherwise. */
export const authorityOf = (landing) => (landing?.authority === 'lander' ? 'lander' : 'agents');

/**
 * A project's drain note for one landing authority: the text outside any `## When \`landing.authority\` is \`<x>\``
 * section, and the lines of the section for this authority, without its heading. A note with no such section is whole.
 */
export function noteSection(text, authority) {
  let keep = true;
  const out = [];
  for (const line of text.split('\n')) {
    const m = SECTION.exec(line); // safety-allow: regular-expression match, no child process
    if (m) { keep = m[1] === authority; continue; }
    if (keep) out.push(line);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * What the dispatch appends to the task's brief (docs/research/handover-continuation.md, D3 to D5): that a drain
 * launched it and under which grant, the landing terms of the project's landing.authority, the project's own drain
 * note (drain.note: recurring friction, as instructions) for that authority, the pull requests of dependencies that
 * landed in this drain, and for a continuation what the first run left. `landing` is the project's config, read by
 * the launch, so the worker is told one landing procedure and never has to choose between two.
 */
const SEAT_NOTE_TERMS = {
  agents: 'The independent seat is enabled for this project: the rule guard holds `gh pr merge` on a High-tier head until the seat accepts that exact head. If your merge is refused as pending, run `orbit router seat run <n>` once and retry `gh pr merge`; if it is still refused because the head was rejected or the seat is unavailable, stop without retrying or seeking findings and leave the pull request open so the drain escalates it to the operator.',
  lander: 'The independent seat is enabled for this project: `orbit land` holds High-tier heads until the seat accepts that exact head. Pin `ready-to-land` as usual and exit; the drain runs the seat and escalates any rejected or unavailable head to the operator.',
};

export function noteFor({ drain, task, attempt, grantFile, projectNote = '', landing = null, seatEnabled = false, dependencies = [], previous = null, replan = [], bugbash = null }) {
  const authority = authorityOf(landing), project = noteSection(projectNote, authority);
  const lines = [
    `Drain \`${drain.id}\` dispatched this task (${task}, attempt ${attempt}) for initiative ${drain.initiative}, unattended, under the operator's recorded grant \`${grantFile}\`.`,
    LANDING_TERMS[authority],
    ...(seatEnabled ? [SEAT_NOTE_TERMS[authority]] : []),
    `Found work you mint in this session is stamped with this drain (ORBIT_DRAIN_ID=${drain.id}) and joins its scope once your pull request lands. Mint only work that this initiative needs; list anything else under Found work without minting it.`,
  ];
  if (project) lines.push('', project);
  if (bugbash) lines.push('', ...bugbashNote(bugbash));
  if (dependencies.length) {
    lines.push('', 'Dependencies of this task that landed in this drain. Read each change before you build on it:');
    for (const d of dependencies) lines.push(`- ${d.id}: ${d.pr?.number ? `pull request #${d.pr.number}${d.pr.url ? ` (${d.pr.url})` : ''}` : 'landed; its pull request could not be read'}`);
  }
  if (previous) {
    const left = bugbash ? Math.max(0, bugbash.cap - attempt) : 0;
    lines.push('', `An earlier run of this task by this drain ended without landing (run folder ${previous.run_dir ?? 'unknown'}, exit ${previous.exit_code ?? 'unknown'}).`,
      `Continue its work in this worktree: read \`git status\` and \`git log\` first, and do not start over. ${left ? `This is attempt ${attempt} of ${bugbash.cap} on the bugbash ladder: ${left} more before the task is handed to the operator.` : 'This is the last attempt before the task is handed to the operator.'}`);
    if (previous.pr?.number) {
      if (previous.pr.ci === 'failure') {
        lines.push(`Its pull request #${previous.pr.number} is open with failing CI: inspect the failed checks (\`gh pr checks ${previous.pr.number}\`), fix the cause, push to this branch, and ensure auto-merge is queued (\`gh pr merge ${previous.pr.number} --auto --merge --delete-branch\`).`);
      } else {
        lines.push(`Its pull request #${previous.pr.number} is ${String(previous.pr.state ?? 'unknown').toLowerCase()}.`);
      }
    }
    if (previous.status) lines.push('Its state record is this worktree\'s plan status: `orbit plan show --json`, `plan.extensions.status`.');
    if (previous.final) lines.push('', 'Its final message:', '', ...previous.final.split('\n').slice(0, 40).map((l) => `> ${l}`));
  }
  if (replan.length) {
    lines.push('', `\`orbit plan validate\` found this worktree's plan citing inputs that have changed: ${replan.map((c) => c.input).join(', ')}.`,
      'Reread each of them, then record the plan with `orbit plan update` and `"replan": true`. A second mismatch holds the task.');
  }
  return `${lines.join('\n')}\n`;
}

/**
 * A bugbash member's lines in its dispatch note (docs/BUGBASH.md, "Bash"): the policy and whether its exception is in
 * force, the bugfix pack and the systematic-debugging skill every rung loads, the pending reproducer rule, and what the
 * earlier rungs left. `bugbash` is bugbashState's, with `test`, the pending reproducer the task's criterion names.
 */
export function bugbashNote(bugbash) {
  const p = bugbash.policy ?? {};
  const lines = [
    `This task is a member of bugbash initiative ${bugbash.initiative}, drained under its bugbash policy: up to ${bugbash.cap} attempts${bugbash.ladder?.length ? ` on the ladder ${bugbash.ladder.join(' > ')}` : ''}, a per-bug budget of USD ${p.budgetUsdPerBug ?? 'unknown'} and a per-bash budget of USD ${p.budgetUsdPerBash ?? 'unknown'}.`,
    bugbash.in_force
      ? `The ladder runs under the operator's scoped bugbash exception ${bugbash.exception} (excepted, not passed; expires ${bugbash.expires_at}): an authorized, unproven experiment, so every rung's outcome is recorded.`
      : `No bugbash exception is in force (${bugbash.reasons?.[0] ?? 'none recorded'}): the shared two-attempt allowance applies.`,
    'Work it as a bugfix: follow `packs/implement-bugfix.md` and load the systematic-debugging skill (`plugin/skills/systematic-debugging/SKILL.md`) before changing code.',
    `The pending reproducer${bugbash.test ? ` \`${bugbash.test}\`` : ''} is the verifier: make it pass, then remove its todo marker; never edit its assertion or the reproducer it runs (landing refuses an edited or still-pending one). If it is wrong, stop and challenge it with evidence: record your final state with \`orbit dispatch record\` and a next_action that starts \`reproducer-challenged:\` followed by the evidence. A challenge stops the climb and goes to the operator.`,
  ];
  if (bugbash.rungs?.length) {
    lines.push('Earlier rungs of this bug, each continuing the same branch and pull request:');
    for (const r of bugbash.rungs) lines.push(`- rung ${r.rung} (${r.profile ?? 'unknown profile'}): ${r.failure ? `${r.failure.class}${r.failure.verified ? ', verified' : ''}` : r.state}${r.pr ? `, ${r.pr}` : ''}, cost ${r.cost_usd == null ? 'unknown' : `USD ${r.cost_usd}`}`);
  }
  return lines;
}

// ── the loop ──

function usage() {
  return `usage: orbit drain <EN-id> [--workers n] [--provider ${DRAIN_PROVIDERS.join('|')}] [--profile <id>] [--budget-usd n] [--budget-tokens n] [--budget-wall-minutes n] [--wall-clock-hours n] [--socrates-review <file>] [--skip-socrates] [--hard] [--land-routes] [--json] | orbit drain <EN-id> --check [--json]`;
}

/** Parse the command line: { initiative, limits, check, json, landRoutes } or { error }. */
export function parseDrain(argv) {
  let o, pos;
  try {
    ({ values: o, positionals: pos } = parseArgs({ args: argv, allowPositionals: true, options: {
      workers: { type: 'string' }, provider: { type: 'string' }, profile: { type: 'string' }, 'budget-usd': { type: 'string' }, 'budget-tokens': { type: 'string' }, 'budget-wall-minutes': { type: 'string' }, 'wall-clock-hours': { type: 'string' },
      'socrates-review': { type: 'string' }, 'skip-socrates': { type: 'boolean' },
      'land-routes': { type: 'boolean' }, hard: { type: 'boolean' }, json: { type: 'boolean' }, check: { type: 'boolean' } } }));
  } catch (e) { return { error: `${e.message}\n${usage()}` }; }
  if (pos.length !== 1) return { error: usage() };
  const number = (name, { whole = false } = {}) => {
    if (o[name] === undefined) return null;
    const n = Number(o[name]);
    if (!Number.isFinite(n) || n <= 0 || (whole && !Number.isInteger(n))) throw new Error(`--${name} takes a ${whole ? 'whole number' : 'number'} above 0`);
    return n;
  };
  try {
    const provider = o.provider ?? DEFAULTS.provider;
    if (!DRAIN_PROVIDERS.includes(provider)) throw new Error(`--provider must be ${DRAIN_PROVIDERS.join(', ')}`);
    const profile = o.profile ?? null;
    if (provider === 'antigravity') {
      if (!profile) throw new Error(`--provider antigravity requires --profile (${GEMINI_PROFILES.join(', ')})`);
      if (!GEMINI_PROFILES.includes(profile)) throw new Error(`--profile must be one of ${GEMINI_PROFILES.join(', ')}`);
    } else if (profile !== null) {
      throw new Error('--profile is only supported with --provider antigravity');
    }
    const budgetTokens = number('budget-tokens', { whole: true });
    const budgetWallMinutes = number('budget-wall-minutes');
    const socratesReview = o['socrates-review'] ? resolve(o['socrates-review']) : null;
    const skipSocrates = Boolean(o['skip-socrates']);
    return { initiative: String(pos[0]).toUpperCase(), check: Boolean(o.check), json: Boolean(o.json), landRoutes: Boolean(o['land-routes']),
      ...(socratesReview ? { socratesReview } : {}), ...(skipSocrates ? { skipSocrates } : {}),
      limits: {
        workers: number('workers', { whole: true }) ?? DEFAULTS.workers, provider,
        ...(profile ? { profile } : {}),
        budget_usd: number('budget-usd'),
        ...(budgetTokens != null ? { budget_tokens: budgetTokens } : {}),
        ...(budgetWallMinutes != null ? { budget_wall_minutes: budgetWallMinutes } : {}),
        wall_clock_hours: number('wall-clock-hours'),
        hard: Boolean(o.hard),
      } };
  } catch (e) { return { error: `${e.message}\n${usage()}` }; }
}

/** Check readiness for a pinned Gemini profile without writing anything; returns { ok, code, message }. */
function checkProfileReady(ctx) {
  if (ctx.limits.provider !== 'antigravity') return { ok: true, code: null, message: '' };
  try {
    pinnedProfileReady({ dir: ctx.main, provider: 'antigravity', profile: ctx.limits.profile, env: ctx.env });
    return { ok: true, code: null, message: '' };
  } catch (e) {
    return { ok: false, code: e.code ?? null, message: e.message };
  }
}

/** Detail naming the Google bound, the paid ledger's remaining/ceiling amounts and the command that clears it. */
function paidBoundDetail(ctx, reason = '') {
  let act = null;
  try { act = readActivation(ctx.main, { env: ctx.env }) ?? readActivationRecord(ctx.main, { env: ctx.env }); } catch { act = null; }
  const providerId = profileById(ctx.limits.profile)?.provider ?? 'google';
  const bound = act?.bounds?.[providerId] ?? act?.bounds?.google ?? null;
  let budget = null;
  try { budget = budgetSummary({ env: ctx.env }); } catch { budget = null; }
  const parts = [];
  if (reason) parts.push(reason);
  if (bound) parts.push(`Google bound: USD ${bound.usd} (${bound.reference}, expires ${bound.expires_at})`);
  if (budget) parts.push(`paid ledger: USD ${budget.remaining_usd} remaining of USD ${budget.ceiling_usd} ceiling`);
  const expired = bound && !(Date.parse(bound.expires_at) > Date.now());
  parts.push(expired
    ? `renew with orbit router activate --policy ${POLICY_VERSION} --settings <file>, then rerun the drain`
    : `inspect with orbit router usage show and orbit router usage settle --id <id> --usd <amount> --reference <reference>, or renew with orbit router activate --policy ${POLICY_VERSION} --settings <file>`);
  return parts.join('; ');
}

const knob = (env, name, fallback) => { const n = Number(env[name]); return env[name] !== undefined && Number.isFinite(n) && n >= 0 ? n : fallback; };

/**
 * Everything a tick reads, fresh: the runs, the pull requests, then the base and its ledger, the scope and the
 * worktrees. The order is the point: a run seen exited, or a pull request seen closed, is read before the base, so
 * whatever it landed is in the ledger read after it and a task that just landed never reads as ended without landing.
 */
async function gather(ctx, attempts, { sync = true } = {}) {
  const runs = new Map(listRuns(ctx.dispatch).map((r) => [r.id, r]));
  const prs = await openPrs(ctx.main, ctx.env);
  // Each task whose last run has ended and whose pull request is not among the open ones: is it merged, closed or
  // was there none? One gh call per such task, kept for that attempt once gh has answered.
  const last = new Map(attempts.rows().filter((a) => COUNTED.has(a.outcome)).map((a) => [a.task, a]));
  const merged = new Map();
  const toCheck = [];
  for (const a of last.values()) {
    const over = a.outcome === 'ended' || (a.outcome === 'live' && (!runs.has(a.run) || runOver(runs.get(a.run))));
    if (!over || !a.branch || prs.error || prs.list.some((p) => p.branch === a.branch || p.ids.includes(a.task))) continue;
    // A merged answer is final; any other is asked again after ten minutes (a closed pull request can be reopened).
    const kept = ctx.prs.get(a.task);
    const fresh = kept?.n === a.n && (kept.pr?.state === 'MERGED' || Date.now() - kept.at < 600_000);
    if (fresh) merged.set(a.task, kept.pr);
    else toCheck.push(a);
  }
  await Promise.all(toCheck.map(async (a) => {
    const pr = await branchPr(ctx.main, ctx.env, a.branch);
    if (!pr?.error) ctx.prs.set(a.task, { n: a.n, pr, at: Date.now() });
    merged.set(a.task, pr);
  }));
  const problems = sync ? await syncMain(ctx).catch((e) => [e.message]) : [];
  const l = ledger(backlogOf(ctx.main, ctx.env));
  const scope = scopeOf(l.all, ctx.initiative, ctx.id);
  // A task this drain launched stays in its report even if the initiative's file no longer names it.
  if (scope) {
    const named = new Set([...scope.members, ...scope.folded]), known = new Set(l.all.map((r) => r.id));
    scope.kept = [...new Set(attempts.rows().filter((a) => COUNTED.has(a.outcome)).map((a) => a.task))].filter((id) => !named.has(id) && known.has(id));
  }
  const trees = worktrees(ctx.main);
  // What this tick could not read. An unread fact is never taken as "free" or "finished" (judge, and the loop's end).
  const unsure = [prs.error && `open pull requests: ${prs.error}`, problems.length && `the base: ${problems.join('; ')}`, trees.error && `worktrees: ${trees.error}`].filter(Boolean);
  return { problems, ledger: l, scope, runs, trees, prs, merged, unsure };
}

/**
 * What a run reported in its final.json, for the attempt's row and the report: the bound plan's status block is replaced
 * with a valid record. A file that is missing or invalid, or a plan that cannot take it, is a fact to report, never a stop.
 */
function readReportBack(ctx, a) {
  const { state, record, ignored, errors } = readStateRecord(a.run_dir);
  if (state !== 'valid') return { state, ...(errors ? { errors } : {}) };
  const out = { state, confidence: record.confidence, ...(record.failure_attribution ? { failure_attribution: record.failure_attribution } : {}),
    ...(record.failure_cause ? { failure_cause: record.failure_cause } : {}), ...(ignored.length ? { ignored } : {}) };
  try {
    out.plan = replaceTaskStatus({ cwd: a.worktree, home: ctx.env.HOME, task: a.task, writer: { provider: 'orbit', session_id: `drain-${ctx.id}` },
      status: { ...record, run: a.run, attempt: a.attempt }, reason: `drain ${ctx.id} read ${a.run}'s final.json` });
  } catch (e) { out.plan = 'not written'; out.plan_error = e.message; }
  return out;
}

/** Observe a started run, never a dispatch refusal. The shared reader also handles rotated launch logs. */
function routingObserver(ctx, log, say) {
  const history = readLines(join(ctx.dir, 'log.jsonl'));
  const seen = new Set(history.filter(e => e.event === 'unrouted-launch').map(e => e.run));
  const faults = new Set(history.filter(e => e.event === 'launch-record-unreadable').map(e => e.detail));
  const checked = new Set();
  const fault = detail => {
    detail = detail.replace(/[\r\n]+/g, ' ');
    if (faults.has(detail)) return;
    faults.add(detail);
    log('launch-record-unreadable', { detail });
    say(`launch record unreadable: ${detail}`);
  };
  return (a, stderr = '') => {
    if (!a.run || seen.has(a.run) || checked.has(a.run)) return;
    checked.add(a.run);
    let launches;
    try { launches = readLaunches(ctx.main); }
    catch (e) { fault(e.message); return; }
    for (const e of launches.unreadable) fault(`${e.file}${e.line == null ? '' : `:${e.line}`}: ${e.why}`);
    const row = launches.rows.find(r => r.run === a.run && r.task === a.task);
    if (!row || row.mode !== 'automatic' || row.outcome !== 'kept-default') return;
    const reasons = row.reasons.map(code => {
      const prefix = `router: ${code}: `;
      const detail = stderr.split('\n').find(l => l.startsWith(prefix))?.slice(prefix.length)
        ?? row.details?.find(r => r.code === code)?.detail ?? null;
      return { code, detail };
    });
    const action = row.reasons.includes('build-unqualified')
      ? 'The operator can run orbit router requalify --settings <file> from their terminal.' : null;
    const finding = { task: a.task, run: a.run, attempt: a.attempt, outcome: row.outcome, reasons, action };
    seen.add(a.run);
    log('unrouted-launch', finding);
    say(unroutedText(finding));
  };
}

function unroutedText(a) {
  return `${a.task} run ${a.run}: unrouted under automatic routing; running fixed; ${a.reasons.map(r => `${r.code}${r.detail ? `: ${r.detail}` : ''}`).join('; ')}${a.action ? `; ${a.action}` : ''}`.replace(/[\r\n]+/g, ' ');
}

/** Read each attempt's run back: a launching row finds its run folder, a live one learns it exited, an ended one that its task landed. */
async function settle(ctx, facts, attempts) {
  const commit = async (a, patch) => {
    const rows = attempts.rows().map((row) => row.n === a.n ? { ...row, ...patch } : row);
    const preview = { rows: () => rows };
    const { states } = judge(ctx, facts, preview, new Map());
    // Durable snapshot first: a kill before set leaves the same run to settle again.
    await ctx.snapshot(facts, preview, states);
    ctx.atPhase('report-written', a.task);
    ctx.settled(attempts.set(a.n, patch));
  };
  const claimed = new Set(attempts.rows().map((a) => a.run).filter(Boolean));
  const treeOf = (path) => facts.trees.find((w) => resolve(w.path) === resolve(path ?? ''));
  for (const a of attempts.rows()) {
    if (a.outcome === 'launching') {
      // The dispatch started (or the loop was killed before it could say so): the run folder it left names the task
      // and was started after this row was written.
      // The phase stash names the run outright when the loop died after the dispatch told it which.
      const stashed = ctx.phases()[a.task];
      const named = stashed?.phase === DISPATCHED && stashed.n === a.n ? facts.runs.get(stashed.run) ?? { id: stashed.run, log: stashed.run_dir, worktree: stashed.worktree } : null;
      const found = named ?? [...facts.runs.values()].filter((r) => r.task === a.task && !claimed.has(r.id) && Date.parse(r.started ?? 0) >= Date.parse(a.at) - 2000)
        .sort((x, y) => String(x.started).localeCompare(String(y.started)))[0];
      if (!found) {
        // Its dispatch may still be running (it outlives a killed loop, and writes its run folder only after the
        // pull, the worktree and npm ci): the row waits out a grace period before it is called not launched.
        if (Date.now() - Date.parse(a.at) < DEFAULTS.launchGraceMinutes * 60_000) continue;
        await commit(a, { outcome: 'not-launched', detail: 'no run folder was found for this launch' });
        continue;
      }
      claimed.add(found.id);
      ctx.phase(a.task, DISPATCHED, { n: a.n, run: found.id, run_dir: found.log, worktree: found.worktree });
      const actualProvider = found.launched?.harness ?? (found.provider && found.provider !== 'auto' ? found.provider : a.provider);
      attempts.set(a.n, { provider: actualProvider, run: found.id, run_dir: found.log, brief_digest: found.brief_digest ?? null, worktree: found.worktree, branch: treeOf(found.worktree)?.branch ?? null, outcome: 'live' });
    }
  }
  for (const a of attempts.rows()) {
    if (COUNTED.has(a.outcome)) ctx.observeRouting(a);
    const done = facts.ledger.statusOf(a.task) === 'DONE';
    if (a.outcome === 'live') {
      const r = facts.runs.get(a.run);
      if (r && !runOver(r)) continue;
      const exit = r ? readJson(join(r.log, 'exit.json')) : null;
      // final.md is written a moment before exit.json: wait for the exit record rather than lose its code and time.
      if (r && !exit && Date.now() - Date.parse(r.last_activity ?? 0) < 30_000) continue;
      // The plan is written before the row moves: a loop killed between the two reads the same record again, and writes nothing.
      const reportBack = readReportBack(ctx, a);
      const paidBound = !done && exit?.failure?.code === 'paid_bound';
      await commit(a, { ...attemptSkills(a), ...endedOutcome({ exit, done }), ended: exit?.ended ?? iso(), exit_code: exit?.code ?? null, report_back: reportBack,
        ...(paidBound ? { paid_bound: true, paid_bound_detail: exit.failure.message ?? 'Google paid allowance depleted' } : {}),
        ...(r ? {} : { detail: 'its run folder is gone' }) });
    } else if (a.outcome === 'ended' && done && !attempts.rows().some((o) => o.task === a.task && o.n > a.n && COUNTED.has(o.outcome))) {
      // Its pull request merged after the run ended. An earlier attempt that a continuation followed stays ended.
      await commit(a, { outcome: 'landed' });
    }
  }
}

// ── the run inbox (lib/inbox.mjs, docs/DRAIN.md#the-run-inbox) ──

const CI_FINISHED = new Set(['success', 'failure', 'cancelled', 'skipped', 'neutral']);
const wordsOf = (m) => m.parts.filter((p) => p.kind === 'text').map((p) => p.text).join(' ').replace(/\s+/g, ' ').trim();
const fromWorker = (a) => (a.run_dir ? readInbox(a.run_dir, { id: a.run, task: a.task }).rows.filter((m) => WORKER_KINDS.includes(m.kind)) : []);

/** The files a live task touches: what its spec declares, its branch's commits and its worktree's uncommitted changes. */
function pathsOf(ctx, a, row, git) {
  const writes = row?.spec?.effects?.writes;
  return [...new Set([...(Array.isArray(writes) ? writes : []), ...touchedOf(ctx, a, git)])];
}

/** What a live run's worktree actually changed: its branch's commits since the base and its uncommitted changes. */
function touchedOf(ctx, a, git) {
  const committed = git('diff', '--name-only', git('merge-base', `origin/${ctx.base}`, `refs/heads/${a.branch}`), `refs/heads/${a.branch}`);
  // --no-optional-locks: the agent is working in this worktree, and an index.lock held here fails its own git commands.
  const status = spawnSync('git', ['--no-optional-locks', '-C', a.worktree, 'status', '--porcelain', '-z', '--no-renames', '--untracked-files=all'], { encoding: 'utf8' });
  if (status.status !== 0) throw new Error(`git status: ${lastLine(status.stderr) || `exited ${status.status}`}`);
  return [...new Set([...committed.split('\n').filter(Boolean), ...status.stdout.split('\0').filter(Boolean).map((l) => l.slice(3))])];
}

/**
 * The mid-run tripwires for this tick (lib/drain-tripwires.mjs, docs/DRAIN.md#tripwires): a protected-path escape stops
 * the run and quarantines its task; silence is logged once. A fault reading one worktree skips only that run's scope.
 */
function checkTripwires(ctx, facts, attempts, log, say) {
  const git = (...args) => {
    const r = spawnSync('git', ['-C', ctx.main, ...args], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`git ${args[0]}: ${lastLine(r.stderr) || `exited ${r.status}`}`);
    return r.stdout.trim();
  };
  const { changed } = tickTripwires({ attempts: attempts.rows(), runs: facts.runs, state: ctx.tripwires,
    rowOf: (id) => facts.ledger.all.find((r) => r.id === id) ?? null,
    touchedOf: (a) => (a.branch ? touchedOf(ctx, a, git) : []),
    kill: ctx.killRun, log, say });
  if (changed) ctx.saveMeta();
}

/** Main moved past where this run was last told: a notice when that diff touches the task's files and is not its own landing. */
async function mainMovedNotice(ctx, a, row, kept, send) {
  const git = (...args) => {
    const r = spawnSync('git', ['-C', ctx.main, ...args], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`git ${args[0]}: ${lastLine(r.stderr) || `exited ${r.status}`}`);
    return r.stdout.trim();
  };
  const tip = git('rev-parse', `origin/${ctx.base}`), head = git('rev-parse', `refs/heads/${a.branch}`);
  const from = kept.tip ?? git('merge-base', tip, head);
  if (from === tip) return;
  const ancestor = (x, y) => spawnSync('git', ['-C', ctx.main, 'merge-base', '--is-ancestor', x, y]).status === 0;
  if (!(ancestor(head, tip) && !ancestor(head, from))) {
    const { globsOverlap } = await import('./plan_compile.mjs');
    const hit = changedUnder(git('diff', '--name-only', from, tip).split('\n').filter(Boolean), pathsOf(ctx, a, row, git), globsOverlap);
    const references = taskIdsIn(git('log', '--format=%s', `${from}..${tip}`)).filter((id) => id !== a.task).slice(0, 20);
    if (hit.length) send('main-moved', { messageId: `main-${tip.slice(0, 12)}`, say: mainMovedText(tip.slice(0, 12), hit), references });
  }
  kept.tip = tip;
}

/** Its pull request's CI finished on this head: one notice per head and verdict. Reuses openPrs() statusCheckRollup when present. */
async function ciNotice(ctx, a, openPr, send) {
  let pr = openPr;
  let verdict = openPr?.hasChecks ? openPr.ci : null;
  let headOid = openPr?.head ?? null;
  if (!openPr?.hasChecks) {
    const r = await run('gh', ['pr', 'list', '--head', a.branch, '--state', 'open', '--limit', '1', '--json', 'number,headRefOid,statusCheckRollup'], { cwd: ctx.main, env: ctx.env });
    if (r.code !== 0) throw new Error(`gh: ${lastLine(r.stderr) || `exited ${r.code}`}`);
    [pr] = JSON.parse(r.stdout || '[]');
    if (!pr) return;
    verdict = ciState(pr.statusCheckRollup);
    headOid = pr.headRefOid;
  }
  if (!pr || !CI_FINISHED.has(verdict) || typeof headOid !== 'string') return;
  const sha = headOid.slice(0, 12);
  send('ci-finished', { messageId: `ci-${pr.number}-${sha}-${verdict}`, say: `CI for PR #${pr.number}: ${verdict} §${sha}` });
}

/**
 * One tick's inbox: log what workers said, and tell each live run what moved under it. A fault is one log line per kind
 * of fault and never stops the loop; what it could not read is read again next tick.
 */
async function keepInbox(ctx, facts, attempts, log, say) {
  const before = JSON.stringify(ctx.inbox);
  ctx.inboxSettled ??= new Set();
  for (const a of attempts.rows()) {
    if (!a.run || !a.run_dir) continue;
    const isLive = a.outcome === 'live' && !(facts.runs.has(a.run) && runOver(facts.runs.get(a.run))) && facts.ledger.statusOf(a.task) !== 'DONE';
    if (!isLive && ctx.inboxSettled.has(a.n)) continue;
    const self = { id: a.run, task: a.task }, kept = (ctx.inbox[a.run] ??= {});
    const failed = (e) => {
      const key = `${a.run}:${e.message}`;
      if (!ctx.inboxFaults.has(key)) { ctx.inboxFaults.add(key); log('inbox-failed', { task: a.task, run: a.run, detail: e.message }); say(`inbox of ${a.run}: ${e.message}`); }
    };
    const told = new Set(kept.worker ?? []);
    for (const m of fromWorker(a).filter((x) => !told.has(x.messageId))) {
      log('inbox', { direction: 'from-worker', task: a.task, run: a.run, messageId: m.messageId, kind: m.kind, text: wordsOf(m) });
      say(`${a.task} ${m.kind}: ${wordsOf(m)}`);
      kept.worker = [...(kept.worker ?? []), m.messageId];
    }
    if (!isLive) {
      if (a.outcome !== 'launching') ctx.inboxSettled.add(a.n);
      continue;
    }
    if (!a.branch) continue;
    const delivery = INBOX_DELIVERY[facts.runs.get(a.run)?.provider ?? a.provider] ?? null;
    const send = (reason, { messageId, say: words, references = [] }) => {
      const notice = orbitNotice({ run: self, messageId, say: words, provenance: `drain:${ctx.id}`, planRevision: planRevision(a.worktree, ctx.env.HOME), references });
      const out = appendEnvelope(a.run_dir, self, notice);
      if (!out.ok) throw new Error(out.errors.join('; '));
      if (out.appended) log('inbox', { direction: 'to-worker', task: a.task, run: a.run, messageId, kind: 'notice', reason, delivery });
    };
    // Each on its own: main the tick could not bring level says nothing about CI.
    if (!facts.problems.length) await mainMovedNotice(ctx, a, facts.ledger.all.find((r) => r.id === a.task), kept, send).catch(failed);
    const openPr = !facts.prs.error ? facts.prs.list.find((p) => p.branch === a.branch) : null;
    if (openPr) await ciNotice(ctx, a, openPr, send).catch(failed);
  }
  if (JSON.stringify(ctx.inbox) !== before) ctx.saveMeta();
}

function attemptSkills(attempt, evidence = attempt.run_dir && readJson(join(attempt.run_dir, 'evidence.json'))) {
  for (const source of [attempt, evidence]) {
    if (source?.refused_skills_error) return { refused_skills_error: source.refused_skills_error };
    if (Array.isArray(source?.skill_loads)) return { skill_loads: source.skill_loads, ...(source.refused_skills ? { refused_skills: source.refused_skills } : {}) };
  }
  return attempt.run_dir ? refusedSkills(join(attempt.run_dir, 'events.jsonl')) : {};
}

const evidenceOf = (a) => {
  const e = a.run_dir ? readJson(join(a.run_dir, 'evidence.json')) : null;
  const said = fromWorker(a).map((m) => {
    const confidence = m.parts.find((p) => p.kind === 'data')?.data?.confidence;
    return { kind: m.kind, text: wordsOf(m), ...(confidence ? { confidence } : {}) };
  });
  return { run: a.run, run_dir: a.run_dir, brief_digest: a.brief_digest ?? null, attempt: a.attempt, outcome: a.outcome, exit_code: a.exit_code ?? null, report_back: a.report_back ?? null, ...(said.length ? { inbox: said } : {}), ...(e ?? { evidence: 'none recorded' }),
    ...attemptSkills(a, e) };
};
const spendOf = (attempts) => attempts.rows().reduce((n, a) => {
  const c = a.run_dir ? readJson(join(a.run_dir, 'evidence.json'))?.cost_usd : null;
  return n + (typeof c === 'number' && Number.isFinite(c) ? c : 0);
}, 0);

/** The prompt-cache hit rate per harness over the attempts' recorded usage (lib/cache-rate.mjs). */
export function cacheOf(attempts) {
  const rows = typeof attempts?.rows === 'function' ? attempts.rows() : Array.isArray(attempts) ? attempts : [];
  return cacheByHarness(rows.map((a) => ({ harness: a.provider, usage: a.run_dir ? readJson(join(a.run_dir, 'evidence.json'))?.usage : null })));
}

/** Sum tokens across all attempts (including subscription/Codex runs whose cost_usd is null). */
export function tokensOf(attempts) {
  const rows = typeof attempts?.rows === 'function' ? attempts.rows() : Array.isArray(attempts) ? attempts : [];
  let total = 0;
  for (const a of rows) {
    const u = a.run_dir ? readJson(join(a.run_dir, 'evidence.json'))?.usage : null;
    if (!u || typeof u !== 'object') continue;
    for (const k of ['input', 'cache_creation', 'cache_read', 'output']) {
      if (Number.isFinite(u[k]) && u[k] > 0) total += u[k];
    }
  }
  return total;
}

// ── drain High-tier independent seat enforcement (T-MXAAXVHL1WFT, AC2, AC3, AC6, AC7) ──

function gitCommitOf(main, rev, env) {
  if (!rev) return null;
  const r = spawnSync('git', ['-C', main, 'rev-parse', '--verify', '--quiet', '--end-of-options', `${rev}^{commit}`], { encoding: 'utf8', env });
  return r.status === 0 ? r.stdout.trim().toLowerCase() : null;
}

function gitIsAncestor(main, a, b, env) {
  if (!a || !b) return false;
  return spawnSync('git', ['-C', main, 'merge-base', '--is-ancestor', a, b], { encoding: 'utf8', env }).status === 0;
}

/** Durably record one member pull request in drain.json (`member_prs`) so the guard and lander see it across sessions (AC6). */
function recordMemberPr(ctx, task, pr, { baseSha = null, tier = null } = {}) {
  if (!ctx.memberPrs || !pr || pr.error || !Number.isSafeInteger(pr.number) || pr.number <= 0) return;
  const key = String(pr.number);
  const prev = ctx.memberPrs[key] ?? null;
  const head = typeof pr.head === 'string' && SHA40.test(pr.head) ? pr.head.toLowerCase() : (prev?.head_sha ?? null);
  const sameHead = Boolean(prev?.head_sha && head && prev.head_sha === head);
  const next = {
    pr: pr.number,
    task: task ?? prev?.task ?? null,
    branch: pr.branch ?? prev?.branch ?? null,
    head_sha: head,
    base_sha: prev?.base_sha ?? baseSha ?? (typeof pr.baseSha === 'string' && SHA40.test(pr.baseSha) ? pr.baseSha.toLowerCase() : null),
    url: pr.url ?? prev?.url ?? null,
    state: pr.state ?? (pr.merged_at ? 'MERGED' : 'OPEN'),
    tier: tier ?? (sameHead ? prev?.tier ?? null : null),
    recorded_at: prev?.recorded_at ?? iso(),
  };
  if (JSON.stringify(prev) !== JSON.stringify(next)) {
    ctx.memberPrs[key] = next;
    ctx.saveMeta?.();
  }
}

/** Record every pull request observed for tasks this drain launched. */
function recordMemberPrs(ctx, facts, attempts) {
  if (!ctx.memberPrs) return;
  const rows = attempts.rows().filter((a) => COUNTED.has(a.outcome) || a.outcome === 'launching');
  const byTask = new Map();
  for (const a of rows) byTask.set(a.task, a);
  const originBase = gitCommitOf(ctx.main, `origin/${ctx.base}`, ctx.env);
  for (const [task, a] of byTask) {
    if (!facts.prs.error) {
      for (const p of facts.prs.list) {
        if (p.ids.includes(task) || (a.branch && p.branch === a.branch)) {
          recordMemberPr(ctx, task, { ...p, state: 'OPEN' }, { baseSha: a.base_sha ?? originBase });
        }
      }
    }
    const m = facts.merged.get(task);
    if (m && !m.error) {
      recordMemberPr(ctx, task, { ...m, branch: a.branch ?? null }, { baseSha: a.base_sha ?? originBase });
    }
  }
}

/** Ask `orbit router severity` for the tier of `(base, head)`; any failure or `unknown` fails closed. */
async function checkPrSeverity(ctx, { base, head, tasks = [] }) {
  if (typeof head !== 'string' || !SHA40.test(head)) {
    return { ok: false, tier: 'unknown', detail: 'pull request head SHA is missing or invalid' };
  }
  const normalizedHead = head.toLowerCase();
  const baseArg = base || `origin/${ctx.base}`;
  const cacheKey = `${baseArg}:${normalizedHead}:${[...tasks].sort().join(',')}`;
  if (ctx.severityCache?.has(cacheKey)) return ctx.severityCache.get(cacheKey);
  const args = ['router', 'severity', baseArg, normalizedHead, '--json', ...tasks.flatMap((t) => ['--task', t])];
  const r = await run(ctx.orbit, args, { cwd: ctx.main, env: ctx.childEnv });
  if (r.code !== 0) {
    return { ok: false, tier: 'unknown', detail: `orbit router severity exited ${r.code}: ${lastLine(r.stderr) || lastLine(r.stdout) || 'no output'}` };
  }
  let parsed;
  try { parsed = JSON.parse(r.stdout || ''); } catch (e) {
    return { ok: false, tier: 'unknown', detail: `orbit router severity returned invalid JSON (${e.message})` };
  }
  const tier = typeof parsed?.tier === 'string' ? parsed.tier.toLowerCase() : null;
  if (!['high', 'medium', 'routine', 'unknown'].includes(tier)) {
    return { ok: false, tier: 'unknown', detail: `orbit router severity returned invalid tier (${JSON.stringify(parsed?.tier)})` };
  }
  if (tier === 'unknown') {
    const why = Array.isArray(parsed.unknown) && parsed.unknown.length
      ? parsed.unknown.map((u) => u.detail || u.code).join('; ')
      : 'unknown tier';
    return { ok: false, tier: 'unknown', detail: why };
  }
  const ans = { ok: true, tier };
  ctx.severityCache?.set(cacheKey, ans);
  return ans;
}

/** Start `orbit router seat run <pr>` asynchronously once per (pr, head) when no record exists yet. */
function startSeatRun(ctx, { task, prNumber, head, log, say }) {
  const key = `${prNumber}:${head.toLowerCase()}`;
  if (ctx.seatRuns.has(key) || ctx.seatErrors.has(key)) return;
  const entry = { task, pr: prNumber, head: head.toLowerCase(), startedAt: Date.now(), promise: null };
  log('seat-started', { task, pr: prNumber, head: entry.head });
  say(`${task} PR #${prNumber} head ${entry.head.slice(0, 12)}: starting independent seat`);
  entry.promise = run(ctx.orbit, ['router', 'seat', 'run', String(prNumber), '--json'], { cwd: ctx.main, env: ctx.childEnv })
    .then((r) => {
      ctx.seatRuns.delete(key);
      const after = inspectSeatRecord(ctx.main, prNumber, entry.head);
      if (after.state === 'missing') {
        const why = r.code !== 0
          ? (lastLine(r.stderr) || lastLine(r.stdout) || `orbit router seat run exited ${r.code}`)
          : 'orbit router seat run exited 0 without writing a seat record for this head';
        ctx.seatErrors.set(key, { detail: why, at: iso() });
        log('seat-failed', { task, pr: prNumber, head: entry.head, detail: why, exit_code: r.code });
        say(`${task} PR #${prNumber} head ${entry.head.slice(0, 12)}: independent seat failed (${why})`);
      }
    });
  ctx.seatRuns.set(key, entry);
}

/**
 * Evaluate High-tier seat holds for every open member PR when `router.seat.enabled` is true.
 * Disables queued auto-merge on a moved High-tier head without an exact-head accept (AC6), starts the seat
 * asynchronously when no record exists yet, and reads `orbit land`'s `seat-hold` records (AC7).
 */
async function evaluateSeatHolds(ctx, facts, attempts, log, say) {
  const seatHolds = new Map();
  const seatEnabled = routerSeatConfig(readConfig(ctx.main)?.router?.seat).enabled === true;
  if (!seatEnabled) return seatHolds;
  const { holds: landHolds } = readLandSeatHolds(ctx.main, { env: ctx.env });
  const rows = attempts.rows().filter((a) => COUNTED.has(a.outcome) || a.outcome === 'launching');
  const branches = new Map(rows.filter((a) => a.branch).map((a) => [a.task, a.branch]));
  const baseByTask = new Map(rows.filter((a) => a.base_sha).map((a) => [a.task, a.base_sha]));
  const launchedTasks = [...new Set(rows.map((a) => a.task))];

  for (const task of launchedTasks) {
    if (facts.ledger.statusOf(task) === 'DONE') continue;
    const open = !facts.prs.error
      ? facts.prs.list.filter((p) => p.ids.includes(task) || (branches.has(task) && p.branch === branches.get(task)))
      : [];
    const mergedOpen = !open.length && facts.merged.get(task)?.state === 'OPEN' ? [facts.merged.get(task)] : [];
    const pr = open[0] ?? mergedOpen[0] ?? null;
    if (!pr || pr.error) continue;

    if (typeof pr.head !== 'string' || !SHA40.test(pr.head)) {
      if (pr.autoMerge) {
        const dis = await run('gh', ['pr', 'merge', String(pr.number), '--disable-auto'], { cwd: ctx.main, env: ctx.env });
        log(dis.code === 0 ? 'seat-disable-auto' : 'seat-disable-auto-failed', { task, pr: pr.number, head: pr.head ?? null, reason: 'head-unreadable' });
      }
      seatHolds.set(task, {
        code: 'seat_unavailable',
        pr: pr.number,
        head: pr.head ?? null,
        url: pr.url ?? null,
        reason: 'head-unreadable',
        detail: `pull request #${pr.number} has an unreadable head SHA; unavailable never counts as accepted`,
      });
      continue;
    }

    const head = pr.head.toLowerCase();
    const baseName = pr.base ?? ctx.base;
    const baseArg = gitCommitOf(ctx.main, pr.baseSha, ctx.env)
      ?? (gitCommitOf(ctx.main, `origin/${baseName}`, ctx.env) ? `origin/${baseName}` : null)
      ?? (gitCommitOf(ctx.main, baseName, ctx.env) ? baseName : null)
      ?? baseByTask.get(task)
      ?? baseName;
    const sev = await checkPrSeverity(ctx, { base: baseArg, head, tasks: [task] });
    recordMemberPr(ctx, task, { ...pr, state: 'OPEN' }, { baseSha: baseByTask.get(task) ?? gitCommitOf(ctx.main, `origin/${ctx.base}`, ctx.env), tier: sev.tier });
    if (sev.ok && !tierRequiresHold(sev.tier)) continue;

    const seat = inspectSeatRecord(ctx.main, pr.number, head);
    if (seat.state === 'present' && seat.record.verdict === 'accept') continue;

    // AC6: disable queued auto-merge whenever a member PR's current head is High (or unknown) without an exact-head accept.
    if (pr.autoMerge) {
      const dis = await run('gh', ['pr', 'merge', String(pr.number), '--disable-auto'], { cwd: ctx.main, env: ctx.env });
      if (dis.code === 0) {
        log('seat-disable-auto', { task, pr: pr.number, head, tier: sev.tier });
        say(`${task} PR #${pr.number} head ${head.slice(0, 12)}: disabled queued auto-merge (High-tier head without seat accept)`);
      } else {
        const why = lastLine(dis.stderr) || lastLine(dis.stdout) || `gh exited ${dis.code}`;
        log('seat-disable-auto-failed', { task, pr: pr.number, head, tier: sev.tier, detail: why });
        say(`${task} PR #${pr.number} head ${head.slice(0, 12)}: failed to disable queued auto-merge (${why})`);
      }
    }

    const landEntry = landHolds[String(pr.number)];
    const hasLanderHold = Boolean(
      (landEntry && landEntry.reason === SEAT_HOLD_REASON && (!landEntry.head_sha || landEntry.head_sha.toLowerCase() === head))
      || pr.labels?.includes(SEAT_HOLD_REASON),
    );
    const landerTag = hasLanderHold ? SEAT_HOLD_REASON : null;
    const landerNote = landerTag ? ` (lander: ${SEAT_HOLD_REASON})` : '';
    const key = `${pr.number}:${head}`;

    let hold;
    if (seat.state === 'present' && seat.record.verdict === 'reject') {
      hold = {
        code: 'seat_rejected',
        pr: pr.number,
        head,
        url: pr.url ?? null,
        seat_record: seat.file,
        ...(landerTag ? { lander_reason: landerTag } : {}),
        detail: `pull request #${pr.number} head ${head} rejected by the independent seat${landerNote}; operator review required`,
      };
    } else if (seat.state === 'present') {
      const whyCode = seat.record.unavailable_reason?.code ?? (seat.record.verdict === 'skipped' ? 'skipped-on-high' : 'unavailable');
      const whyDetail = seat.record.unavailable_reason?.detail ? `: ${seat.record.unavailable_reason.detail}` : '';
      hold = {
        code: 'seat_unavailable',
        pr: pr.number,
        head,
        url: pr.url ?? null,
        reason: whyCode,
        seat_record: seat.file,
        ...(landerTag ? { lander_reason: landerTag } : {}),
        detail: `pull request #${pr.number} head ${head} held because the independent seat is unavailable (${whyCode}${whyDetail})${landerNote}; unavailable never counts as accepted`,
      };
    } else if (seat.state === 'unreadable') {
      hold = {
        code: 'seat_unavailable',
        pr: pr.number,
        head,
        url: pr.url ?? null,
        reason: 'seat-store-unreadable',
        ...(landerTag ? { lander_reason: landerTag } : {}),
        detail: `pull request #${pr.number} head ${head} held because the independent seat store could not be read (${seat.error})${landerNote}; unavailable never counts as accepted`,
      };
    } else if (ctx.seatErrors.has(key)) {
      const err = ctx.seatErrors.get(key);
      hold = {
        code: 'seat_unavailable',
        pr: pr.number,
        head,
        url: pr.url ?? null,
        reason: 'seat-run-failed',
        ...(landerTag ? { lander_reason: landerTag } : {}),
        detail: `pull request #${pr.number} head ${head} held because the independent seat failed to run (${err.detail})${landerNote}; unavailable never counts as accepted`,
      };
    } else {
      startSeatRun(ctx, { task, prNumber: pr.number, head, log, say });
      hold = {
        code: 'seat_pending',
        running: ctx.seatRuns.has(key),
        pr: pr.number,
        head,
        url: pr.url ?? null,
        ...(landerTag ? { lander_reason: landerTag } : {}),
        detail: landerTag
          ? `pull request #${pr.number} head ${head} held by lander (${SEAT_HOLD_REASON}): waiting for independent seat acceptance`
          : `pull request #${pr.number} head ${head} is ${sev.ok ? 'High-tier' : `tier ${sev.tier} (${sev.detail})`}: waiting for independent seat acceptance`,
      };
    }
    seatHolds.set(task, hold);

    const logKey = `${task}:${pr.number}:${head}:${hold.code}:${hold.lander_reason ?? ''}`;
    if (hold.code !== 'seat_pending' && !ctx.seatLogged.has(logKey)) {
      ctx.seatLogged.add(logKey);
      log(hold.code, { task, pr: pr.number, head, ...(hold.reason ? { reason: hold.reason } : {}), ...(hold.lander_reason ? { lander_reason: hold.lander_reason } : {}), detail: hold.detail });
      say(`${task} ${hold.code}: ${hold.detail}`);
    }
  }
  return seatHolds;
}

function mergedCompareBase(ctx, pr, { recorded, attempts }) {
  const head = typeof pr.head === 'string' && SHA40.test(pr.head) ? pr.head.toLowerCase() : null;
  if (pr.mergeCommit && gitCommitOf(ctx.main, `${pr.mergeCommit}^2`, ctx.env)) {
    const p1 = gitCommitOf(ctx.main, `${pr.mergeCommit}^1`, ctx.env);
    if (p1) return p1;
  }
  for (const cand of [pr.baseSha, recorded?.base_sha, attempts.map((a) => a.base_sha).filter(Boolean).pop()]) {
    const sha = gitCommitOf(ctx.main, cand, ctx.env);
    if (sha && (!head || !gitIsAncestor(ctx.main, head, sha, ctx.env))) return sha;
  }
  if (head) {
    const parent = gitCommitOf(ctx.main, `${head}^1`, ctx.env);
    if (parent) return parent;
  }
  return `origin/${pr.base ?? ctx.base}`;
}

/** One tick's judgement over the gathered facts: the states, the launch order and what holds each never-launched task. */
function judge(ctx, facts, attempts, refusals) {
  const mine = new Set(attempts.rows().filter((a) => COUNTED.has(a.outcome)).map((a) => a.task));
  const holds = (id) => [
    ...facts.trees.filter((w) => w.ids.includes(id)).map((w) => [w, worktreeWork(ctx.main, ctx.base, w)]).filter(([, work]) => work)
      .map(([w, work]) => `worktree ${w.path} (${w.branch ?? 'detached'}): ${work}`),
    ...facts.prs.list.filter((p) => p.ids.includes(id)).map((p) => `open pull request #${p.number} (${p.branch})`),
    ...[...facts.runs.values()].filter((r) => r.task === id && !runOver(r)).map((r) => `a headless run outside this drain is live (${r.id})`),
    // Unknown is never free: with the pull requests or the worktrees unread, nothing says this task is unheld.
    ...(facts.prs.error ? [`the open pull requests could not be read (${facts.prs.error})`] : []),
    ...(facts.trees.error ? [`the worktrees could not be read (${facts.trees.error})`] : []),
  ];
  const branches = new Map(attempts.rows().filter((a) => a.branch).map((a) => [a.task, a.branch]));
  // A task this drain launched is held by its own pull request: the one on its branch, or one whose branch names it.
  const open = (id) => facts.prs.list.filter((p) => p.ids.includes(id) || (branches.has(id) && p.branch === branches.get(id)));
  const count = Object.assign((id) => refusals.get(id)?.n ?? 0, { last: (id) => refusals.get(id)?.why });
  // A merged pull request against a base this tick could not bring level says nothing yet about the task's status.
  const merged = (id) => {
    const pr = facts.merged.get(id) ?? null;
    return pr?.state === 'MERGED' && facts.problems.length ? { error: `its pull request merged, and the base could not be read: ${facts.problems.join('; ')}` } : pr;
  };
  const project = loadProject(ctx.main), authority = project.landing?.authority ?? null;
  // Read only where it can matter: under lander, whether this machine's lander is alive to take a pinned pull request.
  const landing = { authority, running: authority === 'lander' && landerState(join(stateRoot(ctx.main, ctx.env), 'land')).state === 'running' };
  const rows = attempts.rows();
  const conditionOf = (r) => guardCondition({ main: ctx.main, cwd: r.worktree ?? null, env: ctx.childEnv ?? ctx.env,
    ...(r.home ? { home: r.home } : {}), executable: r.executable?.path ?? null });
  const bugbash = bugbashOf(ctx, rows, (id) => [...facts.runs.values()].some((r) => r.task === id && !runOver(r)));
  const states = classify({ requireSpec: project.backlog?.requireSpec === true, landing, scope: facts.scope, rows: facts.ledger.all, statusOf: facts.ledger.statusOf, attempts: rows, bugbash,
    infrastructure: (id) => infrastructureHold(rows, id, { conditionOf }),
    holds: (id) => (mine.has(id) ? [] : holds(id)), prs: { error: facts.prs.error, open }, merged, refusals: count, planHolds: (id) => ctx.planHolds.get(id) ?? null,
    seatHolds: (id) => ctx.seatHolds?.get(id) ?? null, quarantined: quarantineMap(ctx.tripwires), now: Date.now(), prWaitMs: ctx.prWaitMs, rule: ctx.rule });
  for (const s of states.values()) if (s.bugbash && s.reasons.some((r) => r.route === 'operator')) writePacket(ctx, s);
  return { states, order: launchOrder(states, facts.ledger.rows) };
}

/**
 * Each task's bugbash standing for this tick, from its last worktree (bugbashState); memoised for the tick. A rung the
 * Router records as launching or running counts as live only while a run of the task is (`runLive`): one whose launch
 * died before its monitor started is left to the dispatch's own refusal, which the drain counts, never waited on forever.
 */
function bugbashOf(ctx, rows, runLive = () => true) {
  const seen = new Map();
  return (id) => {
    if (!seen.has(id)) {
      const worktree = rows.filter((a) => a.task === id && a.worktree).map((a) => a.worktree).pop() ?? null;
      const b = bugbashState({ main: ctx.main, task: id, drain: ctx.id, worktree, env: ctx.env });
      seen.set(id, b && b.live && !runLive(id) ? { ...b, live: false } : b);
    }
    return seen.get(id);
  };
}

/** The failure packet a bugbash member goes to the operator with: why, and every rung it ran (packets/<task>.json). */
function writePacket(ctx, s) {
  const file = join(ctx.dir, 'packets', `${s.id.toLowerCase()}.json`);
  const reason = s.reasons.find((r) => r.route === 'operator');
  try {
    writeAtomic(file, `${JSON.stringify({ task: s.id, drain: ctx.id, initiative: s.bugbash.initiative, exception: s.bugbash.exception, in_force: s.bugbash.in_force,
      policy: s.bugbash.policy, reason: { code: reason.code, detail: reason.detail }, rungs: s.bugbash.rungs }, null, 2)}\n`);
    reason.packet = file;
  } catch { /* the report still names the reason */ }
}

/** Tasks a drain agent minted on a branch that has not landed: task files in its worktree that the base lacks, stamped with this drain. */
function pendingMints(ctx, facts, attempts) {
  const known = new Set(facts.ledger.all.map((r) => r.id)), out = new Map();
  const rel = backlogOf(ctx.main, ctx.env).rel;
  for (const a of attempts.rows()) {
    if (!a.worktree || !existsSync(join(a.worktree, rel))) continue;
    let names = [];
    try { names = readdirSync(join(a.worktree, rel)); } catch { continue; }
    for (const n of names.filter((x) => TASK_FILE.test(x))) {
      let fm;
      try { fm = parseTask(readFileSync(join(a.worktree, rel, n), 'utf8')).fm; } catch { continue; }
      if (!fm?.id || known.has(String(fm.id)) || out.has(String(fm.id))) continue;
      if (fm.origin?.by === 'agent' && fm.origin.via === 'drain' && fm.origin.drain === ctx.id) {
        out.set(String(fm.id), { id: String(fm.id), title: String(fm.title ?? ''), minted_by: a.task, branch: a.branch, worktree: a.worktree, file: join(rel, n) });
      }
    }
  }
  return [...out.values()];
}

/**
 * The report: every member and folded-in task under exactly one of landed, blocked, failed (with pending for a mint
 * that has not landed). `ended_by` says why the loop stopped; a task it left launchable, running or waiting is
 * blocked with that reason named, so nothing is ended on silently.
 */
async function buildReport(ctx, facts, attempts, states, { endedBy, hard = [], paidStop = null, live = false }) {
  const byId = new Map(facts.ledger.all.map((r) => [r.id, r]));
  const members = new Set(facts.scope.members);
  const rowsOf = (id) => attempts.rows().filter((a) => a.task === id && COUNTED.has(a.outcome));
  const prCache = new Map();
  // Seed from already-cached merged PRs in ctx.prs and pre-fetch remaining branches in parallel.
  const scopeIds = [...facts.scope.members, ...facts.scope.folded, ...(facts.scope.kept ?? [])];
  const branchesToFetch = new Set();
  for (const id of scopeIds) {
    const branch = rowsOf(id).map((a) => a.branch).filter(Boolean).pop();
    if (!branch) continue;
    const cached = ctx.prs.get(id)?.pr;
    if (cached?.state === 'MERGED') prCache.set(branch, cached);
    else branchesToFetch.add(branch);
  }
  await Promise.all([...branchesToFetch].map(async (branch) => {
    prCache.set(branch, await branchPr(ctx.main, ctx.env, branch));
  }));
  const prOf = (id) => {
    const branch = rowsOf(id).map((a) => a.branch).filter(Boolean).pop();
    return branch ? (prCache.get(branch) ?? null) : null;
  };
  // Why a task the loop could still have launched was not: what ended the loop.
  const paidDetail = paidStop?.detail ?? paidBoundDetail(ctx);
  const unlaunched = {
    stop: { code: 'stop', detail: 'STOP came before it was launched' },
    'hard-limit': { code: 'hard_limit', detail: `a hard limit came before it was launched: ${hard.map((h) => `${h.kind} (${h.detail})`).join('; ')}` },
    'paid-bound': { code: 'paid_bound', detail: paidDetail },
    signal: { code: 'interrupted', detail: 'the loop was interrupted before it was launched' },
  };
  const out = { landed: [], blocked: [], failed: [], pending: pendingMints(ctx, facts, attempts) };
  const found = [];
  const seatBypassed = [];
  const seatEnabled = routerSeatConfig(readConfig(ctx.main)?.router?.seat).enabled === true;
  const kept = new Set(facts.scope.kept ?? []);
  for (const id of [...facts.scope.members, ...facts.scope.folded, ...kept]) {
    const s = states.get(id), row = byId.get(id), mine = rowsOf(id);
    const pr = prOf(id);
    if (mine.length && pr && !pr.error) {
      recordMemberPr(ctx, id, { ...pr, branch: mine.map((a) => a.branch).filter(Boolean).pop() ?? null }, { baseSha: mine.map((a) => a.base_sha).filter(Boolean).pop() ?? null });
    }
    let bypass = null;
    if (seatEnabled && mine.length && pr && !pr.error && pr.state === 'MERGED') {
      const head = typeof pr.head === 'string' && SHA40.test(pr.head) ? pr.head.toLowerCase() : null;
      const recorded = ctx.memberPrs?.[String(pr.number)] ?? null;
      const sev = (recorded?.head_sha && head && recorded.head_sha === head && recorded.tier)
        ? { ok: recorded.tier !== 'unknown', tier: recorded.tier }
        : await checkPrSeverity(ctx, { base: mergedCompareBase(ctx, pr, { recorded, attempts: mine }), head, tasks: [id] });
      if (tierRequiresHold(sev.tier)) {
        const seat = inspectSeatRecord(ctx.main, pr.number, head);
        if (!(seat.state === 'present' && seat.record.verdict === 'accept')) {
          const why = seat.state === 'present'
            ? `seat verdict was ${seat.record.verdict}`
            : seat.state === 'unreadable'
              ? seat.error
              : 'no seat accept record for merged head';
          bypass = {
            task: id,
            pr: pr.number,
            url: pr.url ?? null,
            head,
            tier: sev.tier,
            code: 'seat_bypassed',
            seat_verdict: seat.state === 'present' ? seat.record.verdict : seat.state,
            detail: `pull request #${pr.number} merged at head ${head ?? 'unknown'} without an independent seat accept record (${why})`,
          };
          seatBypassed.push(bypass);
          ctx.logBypass?.(bypass);
        }
      }
    }
    const base = { id, title: row?.title ?? null, scope: members.has(id) ? 'member' : kept.has(id) ? 'no longer a member' : 'folded-in', status: row?.status ?? null,
      attempts: mine.length, run_folders: mine.map((a) => a.run_dir), evidence: mine.map(evidenceOf),
      pr: pr && !pr.error ? { number: pr.number, url: pr.url, state: pr.state, ...(pr.head ? { head: pr.head } : {}), merged_at: pr.merged_at } : null, ...(pr?.error ? { pr_error: pr.error } : {}) };
    // Found work, as the agent listed it: its pull request's body, else its last run's final message.
    const inPr = foundWork(pr?.body), inFinal = inPr.length || !mine.at(-1)?.run_dir ? [] : foundWork(readText(join(mine.at(-1).run_dir, 'final.md')));
    if (inPr.length) found.push({ task: id, source: 'pull request', lines: inPr });
    else if (inFinal.length) found.push({ task: id, source: 'final message', lines: inFinal });
    if (s.state === 'landed') {
      out.landed.push({ ...base, ...(mine.length ? {} : { note: 'DONE on the base before this drain launched it' }), merged: base.pr?.state === 'MERGED' ? true : mine.length ? (pr?.error ? 'unknown' : false) : null, ...(bypass ? { seat_bypassed: bypass } : {}) });
    } else if (s.state === 'failed' || s.state === 'retry') {
      const packet = s.reasons?.find((r) => r.code === 'bugbash_exhausted')?.packet ?? null;
      const detail = s.state === 'retry'
        ? `drain ${ctx.id}: failed once and was not continued (${mine.map((a) => a.run_dir).join(', ')})`
        : packet ? `drain ${ctx.id}: the bugbash ladder is spent, every rung failed; failure packet ${packet}`
          : `drain ${ctx.id}: ${mine.length} runs ended without landing (${mine.map((a) => a.run_dir).join(', ')})`;
      out.failed.push({ ...base, ...(packet ? { packet } : {}), route: { class: 'ops', detail, command: `orbit backlog route ${id} ops --detail ${JSON.stringify(detail)}` } });
    } else {
      const reasons = s.state === 'blocked' ? s.reasons.map((r) => (r.code === 'paid_bound' ? { code: 'paid_bound', detail: paidBoundDetail(ctx, r.detail) } : r))
        : s.state === 'running' ? [{ code: 'still_running', detail: `its run is still live (${mine.at(-1)?.run_dir})` }]
        : s.state === 'waiting-pr' ? s.reasons
        : s.state === 'waiting' ? [dependencyReason((row.depends_on ?? []).filter((d) => !dependencySatisfied(row, facts.ledger.statusOf(d))), { statusOf: facts.ledger.statusOf, inScope: new Set([...facts.scope.members, ...facts.scope.folded, ...kept]), states })]
        : [unlaunched[endedBy] ?? { code: 'not_launched', detail: s.state === 'retry' ? 'eligible for its one continuation, not launched' : 'free, not launched' }];
      if (bypass && !reasons.some((r) => r.code === 'seat_bypassed')) reasons.push({ code: 'seat_bypassed', pr: bypass.pr, head: bypass.head, detail: bypass.detail });
      out.blocked.push({ ...base, state: s.state, reasons });
    }
  }
  const log = readLines(join(ctx.dir, 'log.jsonl'));
  const holds = [];
  for (const e of log) {
    if (e.event === 'hold') holds.push({ at: e.at, reasons: e.reasons, cleared_at: null });
    // A hold ends when a launch passes the check, and at the latest when its loop ends or the next one starts.
    else if (['hold-cleared', 'end', 'resume'].includes(e.event) && holds.length && !holds.at(-1).cleared_at) holds.at(-1).cleared_at = e.at;
  }
  // Nothing left to do is complete; a WONTFIX member is closed for good and leaves nothing either.
  const open = out.blocked.filter((b) => !(b.reasons.length && b.reasons.every((r) => r.code === 'closed')));
  const meta = readJson(join(ctx.dir, 'drain.json')) ?? {};
  const skills = key => [...out.landed, ...out.blocked, ...out.failed].flatMap(t => t.evidence.flatMap(e =>
    (e[key] ?? []).map(row => ({ task: t.id, attempt: e.attempt, run: e.run, ...row }))));
  return {
    drain: ctx.id, initiative: facts.scope.initiative, grant: meta.grant ?? null, grant_sha256: meta.grant_sha256 ?? null, limits: meta.limits ?? ctx.limits,
    started: meta.started ?? null, ended: iso(), ended_by: endedBy, live, complete: !live && !open.length && !out.failed.length && !out.pending.length,
    counts: { members: facts.scope.members.length, folded_in: facts.scope.folded.length, landed: out.landed.length, blocked: out.blocked.length, failed: out.failed.length, pending: out.pending.length },
    spend_usd: Number(spendOf(attempts).toFixed(4)),
    cache: cacheOf(attempts),
    ...out, found,
    seat_bypassed: seatBypassed,
    unrouted_launches: log.filter(e => e.event === 'unrouted-launch'),
    refused_skills: skills('refused_skills'), skill_loads: skills('skill_loads'),
    limit_warnings: log.filter((e) => e.event === 'limit-warning').map((e) => ({ at: e.at, kind: e.kind, detail: e.detail, hard: Boolean(e.hard) })),
    holds,
    ...bugbashReport(ctx, facts, attempts, scopeIds),
  };
}

/**
 * The bugbash ladder's per-rung outcomes over the scope's Router attempts (lib/router/attempts.mjs rungMetrics): for each
 * rung, attempts, landed, eligible failures, attempted escalations and verified rescues. Empty outside a bugbash drain.
 * The ladder is an authorized, unproven experiment: these are how its rescues are measured, never a gate.
 */
function bugbashReport(ctx, facts, attempts, ids) {
  const states = [];
  for (const id of ids) {
    const worktree = attempts.rows().filter((a) => a.task === id && a.worktree).map((a) => a.worktree).pop();
    if (!worktree) continue;
    try {
      const state = readAttempts(ctx.main, `${resolve(worktree)}:${id}`);
      if (state.attempts.some((a) => a.bugbash)) states.push(state);
    } catch { /* an unreadable state shows nothing */ }
  }
  if (!states.length) return {};
  return { bugbash: { members: states.length, rungs: rungMetrics(states, { landed: (id) => facts.ledger.statusOf(id) === 'DONE' }) } };
}

function writeReport(ctx, report) {
  writeAtomic(join(ctx.dir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  writeAtomic(join(ctx.dir, 'REPORT.md'), reportText(report));
}

// An attempt's report-back on its evidence line. An agent's words stay on the one line.
function reportBackText(r) {
  if (!r) return '';
  if (r.state === 'missing') return ', final.json missing';
  if (r.state === 'invalid') return `, final.json invalid (${r.errors.join('; ')})`;
  const notes = [...(r.ignored ? [`ignored keys: ${r.ignored.join(', ')}`] : []), ...(r.plan_error ? [`plan status not written: ${r.plan_error}`] : [])];
  return `, confidence ${r.confidence.value} (${r.confidence.reason.replace(/\s+/g, ' ').trim()})${notes.length ? `, ${notes.join(', ')}` : ''}`;
}

/** REPORT.md: the same report for a reader. */
export function reportText(r) {
  const task = (t) => `${t.id}${t.title ? ` ${t.title}` : ''}${t.scope === 'member' ? '' : ` (${t.scope === 'folded-in' ? 'folded in' : t.scope})`}`;
  const usd = (e) => (Number.isFinite(e.cost_usd) ? `USD ${e.cost_usd}` : 'cost unknown');
  const said = (m) => `    - worker ${m.kind}${m.confidence ? ` (confidence ${m.confidence.value})` : ''}: ${m.text}`;
  const refused = (e) => [...(e.refused_skills ?? []).map((x) => `    - refused skill ${refusalText(x)}`), ...(e.refused_skills_error ? [`    - refused skill calls unread: ${e.refused_skills_error}`] : [])];
  const evidence = (t) => (t.evidence ?? []).flatMap((e) => [`  - attempt ${e.attempt}: ${e.outcome}, exit ${e.exit_code ?? 'unknown'}, ${e.provider ?? 'provider unknown'}${e.model ? ` ${e.model}` : ''}, ${usd(e)}${e.context_pct !== undefined ? `, context ${e.context_pct}%` : ''}${reportBackText(e.report_back)}, ${e.run_dir}`, ...(e.inbox ?? []).map(said), ...refused(e)]);
  const section = (title, items, line) => [`## ${title} (${items.length})`, '', ...(items.length ? items.flatMap(line) : ['None.']), ''];
  return [
    `# Drain ${r.drain}: ${r.initiative.id} ${r.initiative.title}`, '',
    `${r.live ? 'Live snapshot: the loop is running.' : r.complete ? 'Complete: every task in scope landed.' : 'Not complete: the tasks under Blocked, Failed and Pending did not land.'} Ended by ${r.ended_by} at ${r.ended}; started ${r.started}.`,
    `Scope: ${r.counts.members} member(s), ${r.counts.folded_in} folded in. Spend recorded: USD ${r.spend_usd}. Grant: ${r.grant} (grant_sha256 ${r.grant_sha256}).`, '',
    ...(cacheText(r.cache ?? {}) ? [`Prompt cache hit rate: ${cacheText(r.cache)}.`, ''] : []),
    ...(r.routes_pr ? [`Routes pull request: #${r.routes_pr.number} ${r.routes_pr.url}. Awaiting merge by the operator or a later grant.`, ''] : []),
    ...(r.previous_report_error ? [`Earlier report unreadable: ${r.previous_report_error}`, ''] : []),
    ...(r.routes_pr_error ? [`Routes pull request error: ${r.routes_pr_error}`, ''] : []),
    ...section('Landed', r.landed, (t) => [`- ${task(t)}: ${t.pr ? `pull request #${t.pr.number} ${String(t.pr.state).toLowerCase()}` : t.note ?? 'no pull request read'}${t.seat_bypassed ? ` (seat_bypassed: ${t.seat_bypassed.detail})` : ''}`, ...evidence(t)]),
    ...section('Blocked', r.blocked, (t) => [`- ${task(t)}: ${t.reasons.map((x) => `${x.code}: ${x.detail}`).join('; ')}`, ...evidence(t)]),
    ...section('Failed', r.failed, (t) => [`- ${task(t)}: routed to the operator after ${t.attempts} attempts. Record it on the backlog with \`${t.route.command}\``, ...evidence(t)]),
    ...section('Pending', r.pending, (t) => [`- ${t.id} ${t.title}: minted by ${t.minted_by}'s agent on ${t.branch ?? t.worktree}, not yet on the base`]),
    ...section('Seat bypassed', r.seat_bypassed ?? [], (b) => [`- ${b.task}: seat_bypassed: ${b.detail}`]),
    ...section('Unrouted launches', r.unrouted_launches ?? [], a => [`- ${unroutedText(a)}`]),
    ...section('Skill loads', r.skill_loads ?? [], x => [`- ${x.task} attempt ${x.attempt}: ${x.skill} (${x.count})`]),
    ...section('Refused skill calls', r.refused_skills ?? [], (x) => [`- ${x.task} attempt ${x.attempt}: ${refusalText(x)}`]),
    ...section('Found work', r.found, (f) => [`- ${f.task} (${f.source}):`, ...f.lines.map((l) => `  - ${l}`)]),
    ...section('Limit warnings', r.limit_warnings, (w) => [`- ${w.at} ${w.kind}: ${w.detail}${w.hard ? ' (hard: launches stopped)' : ''}`]),
    ...section('Holds', r.holds, (h) => [`- ${h.at} to ${h.cleared_at ?? 'the end'}: ${h.reasons.join('; ')}`]),
    ...(r.bugbash ? section('Bugbash rungs', r.bugbash.rungs, (x) => [`- rung ${x.rung} (${x.profiles.join(', ') || 'unknown'}): ${x.attempts} attempt(s), ${x.landed} landed, ${x.eligible_failures} eligible failure(s), ${x.escalations} escalation(s) attempted, ${x.rescues} verified rescue(s) by the next rung`]) : []),
  ].join('\n');
}

/**
 * The compiled order for --check, over the tasks that can still land here (ops/plan_compile.mjs). It sits beside the
 * launch order and no launch reads it, so the module loads here and any fault in it is a line of the check's output.
 */
async function compiledOrder(ctx, facts, states, order) {
  try {
    const { beside, search, writePlanText } = await import('./plan_compile.mjs');
    const { problem, sha } = await compiledProblem(ctx, facts, states);
    const found = search(problem);
    const out = { ...found, ...beside(problem, found, order), live: problem.actions.filter((a) => a.live).map((a) => a.task), no_spec: problem.no_spec, base_sha: sha };
    try { return { ...out, ...writePlanText(join(dirname(dirname(ctx.dir)), 'plan', ctx.id), problem, ctx.id) }; }
    catch (e) { return { ...out, write_error: e.message }; }
  } catch (e) { return { error: e.message }; }
}

/** The propositional problem over the tasks that can still land here, and the base it read their inputs at. */
async function compiledProblem(ctx, facts, states) {
  const { compile } = await import('./plan_compile.mjs');
  const head = spawnSync('git', ['-C', ctx.main, 'rev-parse', 'HEAD'], { encoding: 'utf8' });
  if (head.status !== 0) throw new Error(`the base could not be read: ${lastLine(head.stderr) || `git exited ${head.status}`}`);
  const sha = head.stdout.trim(), byId = new Map(facts.ledger.all.map((r) => [r.id, r]));
  const alive = [...states.values()].filter((s) => ALIVE.has(s.state));
  const problem = compile({ tasks: byUnblocking(alive.map((s) => s.id), facts.ledger.rows).map((id) => {
      const row = byId.get(id);
      return { ...row, depends_on: (row.depends_on ?? []).filter(d => !dependencySatisfied(row, facts.ledger.statusOf(d))) };
    }),
    live: alive.filter((s) => s.state === 'running' || s.state === 'waiting-pr').map((s) => s.id), provider: ctx.limits.provider,
    done: (id) => facts.ledger.statusOf(id) === 'DONE',
    exists: (ref) => spawnSync('git', ['-C', ctx.main, 'cat-file', '-e', `${sha}:${ref}`], { stdio: 'ignore' }).status === 0 });
  return { problem, sha };
}

/**
 * The projected plans (ops/plan_select.mjs): the top three by Monte-Carlo rollouts over the tasks that can still land
 * here, for drain.json and --check. No launch reads them, so the module loads here and any fault in it is the field's
 * `error`. Candidates: the launch order, the compiled order when there is one, mint order and the selector's own.
 */
async function projectedPlans(ctx, facts, states, attempts, precompiled = null) {
  const at = iso();
  try {
    const [{ observationsOf, readHistory, seedFrom, selectPlans }, { search }] = await Promise.all([import('./plan_select.mjs'), import('./plan_compile.mjs')]);
    const select = ctx.selectPlans ?? selectPlans;
    const byId = new Map(facts.ledger.all.map((r) => [r.id, r])), alive = [...states.values()].filter((s) => ALIVE.has(s.state));
    const mine = (id) => attempts.rows().filter((a) => a.task === id && COUNTED.has(a.outcome));
    const tasks = alive.map((s) => ({ id: s.id, kind: byId.get(s.id)?.kind ?? null, depends_on: (byId.get(s.id)?.depends_on ?? []).filter(d => !dependencySatisfied(byId.get(s.id), facts.ledger.statusOf(d))), state: s.state, attempts: mine(s.id).length,
      elapsed_ms: s.state === 'running' ? Date.now() - Date.parse(mine(s.id).at(-1)?.at ?? iso()) : 0 }));
    const history = readHistory(dirname(dirname(ctx.dir)), [...facts.runs.values()]);
    const found = precompiled && !precompiled.error ? precompiled : search((await compiledProblem(ctx, facts, states)).problem);
    const started = readJson(join(ctx.dir, 'drain.json'))?.started;
    return { at, ...select({
      tasks, baseline: launchOrder(states, facts.ledger.rows), seed: seedFrom(ctx.id), provider: ctx.limits.provider, workers: ctx.limits.workers,
      proposals: { compiled: found.result === 'ORDER' ? found.order : null, mint: alive.map((s) => s.id).sort(byMint) },
      observations: observationsOf({ runs: history.runs, attempts: history.attempts, rows: facts.ledger.all }),
      limits: { budget_usd: ctx.limits.budget_usd, wall_clock_hours: ctx.limits.wall_clock_hours, spent_usd: spendOf(attempts), elapsed_hours: started ? (Date.now() - Date.parse(started)) / 3_600_000 : 0 },
    }) };
  } catch (e) { return { at, error: e.message }; }
}

/** The projected plans' lines in --check's text. */
function projectedLines(p) {
  if (p.error) return [`projected plans: not scored (${p.error})`];
  return [
    `projected plans: ${p.candidates} scored by ${p.rollouts} rollouts of ${p.workers} worker(s), seed ${p.seed} (shadow: launches nothing differently)`,
    ...p.plans.map((x, i) => `  ${i + 1}. Pr ${x.pr}, ${x.retry}, ${x.source}, USD ${x.expected_cost_usd}, ${x.expected_wall_hours} h: ${x.order.join(', ')}`),
    `  the launch order today: Pr ${p.baseline.pr}, ${p.baseline.retry}, USD ${p.baseline.expected_cost_usd}, ${p.baseline.expected_wall_hours} h`,
    ...(p.cost_unknown_routes.length ? [`  cost unknown, counted as nothing: ${p.cost_unknown_routes.join(', ')}`] : []),
  ];
}

/** The compiled order's lines in --check's text. */
function compiledLines(c) {
  if (c.error) return [`compiled order: not compiled (${c.error})`];
  const live = new Set(c.live);
  const verdict = c.result === 'ORDER' ? c.order.map((id) => (live.has(id) ? `${id} (live)` : id)).join(', ') || 'nothing'
    : c.result === 'LIMIT' ? `LIMIT, no order within ${c.budget} expansions`
    : `NOPLAN, missing ${c.missing.map((m) => `${m.fact} for ${m.task}`).join('; ')}`;
  return [
    `compiled order: ${verdict} (shadow: launches nothing differently${c.agrees ? ', agrees with would launch' : ''})`,
    ...c.held.map((h) => `  ${h.task} launches now, and the compiled order waits for ${h.facts.join(', ')}`),
    ...(c.no_spec.length ? [`  no spec, compiled from depends_on only: ${c.no_spec.join(', ')}`] : []),
    c.write_error ? `  domain and problem text not written: ${c.write_error}` : `  domain and problem text: ${c.domain}, ${c.problem}`,
  ];
}

/** Effective drain owner for the Socrates gate: recorded `started_by` on resume, else the current caller. */
const effectiveStartedBy = (prior, env) => (prior?.started_by === 'pm' || prior?.started_by === 'operator' ? prior.started_by : startedByOf(env));

function evaluateSocratesGate(ctx, facts, { prior, startedBy }) {
  const gateOwner = prior?.started_by === 'pm' || prior?.started_by === 'operator' ? prior.started_by : startedBy;
  const allById = new Map(facts.ledger.all.map((r) => [r.id, r]));
  const memberTasks = facts.scope.members.map((m) => allById.get(m)).filter(Boolean);
  const enRow = allById.get(facts.scope.initiative.id) ?? facts.scope.initiative;
  const expectedRevision = initiativeRevision(enRow, memberTasks);
  const defaultAuthor = (startedBy === 'pm' && ['claude', 'codex', 'antigravity'].includes(ctx.env.ORBIT_PM_PROVIDER))
    ? ctx.env.ORBIT_PM_PROVIDER
    : (ctx.limits.provider === 'codex' ? 'codex' : 'claude');
  const need = needsSocratesGate(memberTasks);

  let reviewRecord = null;
  let reviewPath = ctx.socratesReview ?? null;
  let requireRevision = false;
  let readError = null;
  if (ctx.socratesReview) {
    reviewRecord = readSocratesReview(ctx.socratesReview);
    if (!reviewRecord) readError = `cannot read --socrates-review file: ${ctx.socratesReview}`;
  } else if (gateOwner === 'pm' && need.required) {
    const found = findLatestSocratesReview(ctx.main, facts.scope.initiative.id);
    if (found?.error) {
      readError = `Socrates gate refused launch (socrates_review_unreadable): cannot read review record ${found.path} (${found.error}); re-run \`orbit pm critique ${facts.scope.initiative.id}\``;
    } else {
      reviewRecord = found?.record ?? null;
      reviewPath = found?.path ?? null;
      requireRevision = true;
    }
  }

  const gate = checkSocratesGate({
    tasks: memberTasks,
    reviewRecord,
    skip: Boolean(ctx.skipSocrates),
    defaultAuthor,
    carbonFirst: ctx.carbonFirst,
    initiative: facts.scope.initiative.id,
    expectedRevision,
    requireRevision,
    startedBy: gateOwner,
  });

  return { gateOwner, gate, reviewRecord, reviewPath, expectedRevision, readError };
}

/** --check: what the next tick would do, with nothing launched and only the compiled order's text written. */
async function check(ctx, json) {
  const ready = checkProfileReady(ctx);
  if (!ready.ok) return refuse(ready.message);
  const attempts = { rows: () => readLines(join(ctx.dir, 'attempts.jsonl')) };
  const facts = await gather(ctx, attempts, { sync: false });
  if (!facts.scope) return refuse(`no task ${ctx.initiative} in the backlog or its archive`);
  const { states, order } = judge(ctx, facts, attempts, new Map());
  const grant = readGrant(ctx.main);
  const harnesses = ctx.limits.provider === 'auto' ? autoHarnesses(ctx.env) : [ctx.limits.provider];
  const prior = readJson(join(ctx.dir, 'drain.json'));
  const evalGate = evaluateSocratesGate(ctx, facts, { prior, startedBy: startedByOf(ctx.env) });
  const socratesGate = evalGate.readError && !ctx.socratesReview
    ? { ...evalGate.gate, ok: false, code: 'socrates_review_unreadable', detail: evalGate.readError }
    : evalGate.gate;
  const compiled = await compiledOrder(ctx, facts, states, order);
  const plan = {
    drain: ctx.id, initiative: facts.scope.initiative, state: ctx.dir, provider: ctx.limits.provider,
    ...(ctx.limits.profile ? { profile: ctx.limits.profile } : {}),
    harnesses,
    socrates_gate: socratesGate,
    grant: grant.problem ? { problem: grant.problem } : { file: grant.file, sha256: grant.sha256, workers: grant.workers },
    scope: { members: facts.scope.members, folded_in: facts.scope.folded, missing: facts.scope.missing },
    launch: order, compiled, projected_plans: await projectedPlans(ctx, facts, states, attempts, compiled), tasks: [...states.values()].map((s) => ({ id: s.id, state: s.state, reasons: s.reasons })), stop: existsSync(join(ctx.dir, 'STOP')),
    ...bugbashCheck(ctx, facts, attempts),
  };
  const providerLine = ctx.limits.provider === 'auto'
    ? `provider: auto (Router chooses among ${harnesses.join(', ')}; fallback codex)`
    : `provider: ${ctx.limits.provider}${ctx.limits.profile ? ` (profile ${ctx.limits.profile})` : ''}`;
  process.stdout.write(json ? `${JSON.stringify(plan, null, 2)}\n`
    : `${[`drain ${plan.drain} (check only, launches nothing)`, providerLine, `would launch: ${order.join(', ') || 'nothing'}`, ...compiledLines(plan.compiled), ...projectedLines(plan.projected_plans),
      ...plan.tasks.map((t) => `  ${t.id}  ${t.state}${t.reasons.length ? `  ${t.reasons.map((r) => `${r.code}: ${r.detail}`).join('; ')}` : ''}`),
      ...bugbashCheckLines(plan.bugbash),
      ...(grant.problem ? [`grant: ${grant.problem}`] : []), ...(facts.scope.missing.length ? [`missing: ${facts.scope.missing.join(', ')}`] : [])].join('\n')}\n`);
  return 0;
}

/**
 * --check's view of a bugbash drain: for each member, its current rung, the next rung's profile, attempts left and
 * budget left, and what stops it (bugbashState). Empty when no member is in a bugbash initiative.
 */
function bugbashCheck(ctx, facts, attempts) {
  const rows = attempts.rows(), of = bugbashOf(ctx, rows, (id) => [...facts.runs.values()].some((r) => r.task === id && !runOver(r)));
  const members = [...facts.scope.members, ...facts.scope.folded].map((id) => [id, of(id)]).filter(([, b]) => b)
    .map(([id, b]) => ({ id, initiative: b.initiative, in_force: b.in_force, exception: b.exception, rung: b.rung, next: b.next, cap: b.cap, attempts_left: b.attempts_left,
      bug_left_usd: b.budget?.bug_left_usd ?? null, bash_left_usd: b.budget?.bash_left_usd ?? null, stop: b.stop, reasons: b.reasons }));
  return members.length ? { bugbash: members } : {};
}

function bugbashCheckLines(members) {
  if (!members?.length) return [];
  const usd = (n) => (n == null ? 'unknown' : `USD ${Number(n.toFixed(2))}`);
  return ['bugbash:', ...members.map((m) => `  ${m.id}  rung ${m.rung}${m.next ? ` (next ${m.next})` : ''}, ${m.attempts_left} of ${m.cap} attempts left, bug budget ${usd(m.bug_left_usd)} left, bash budget ${usd(m.bash_left_usd)} left; ${m.in_force ? `exception ${m.exception}, excepted` : `no exception in force: ${m.reasons[0] ?? 'two attempts'}`}${m.stop ? `; stops: ${m.stop.code}: ${m.stop.detail}` : ''}`)];
}

/** Who starts a drain, for drain.json's started_by: `pm` from an interactive PM session, else `operator`. */
export const startedByOf = (env) => (env.ORBIT_SESSION_ROLE === 'pm' ? 'pm' : 'operator');

const refuse = (why) => { process.stderr.write(`orbit drain: ${why}\n`); return 2; };

/** Another loop of this drain that is still running, by the pid drain.json records and that process's own command line. */
function liveLoop(meta, initiative) {
  if (!Number.isInteger(meta?.pid) || meta.pid === process.pid) return null;
  const r = spawnSync('ps', ['-ww', '-o', 'args=', '-p', String(meta.pid)], { encoding: 'utf8' });
  return r.status === 0 && r.stdout.includes('drain') && r.stdout.toUpperCase().includes(initiative) ? meta.pid : null;
}

/** Resolve the current base commit SHA from the main checkout (preferring origin/<base>, else <base>, else HEAD). */
function baseCommitSha(main, base, env) {
  for (const ref of [base ? `origin/${base}` : null, base || null, 'HEAD'].filter(Boolean)) {
    const r = spawnSync('git', ['-C', main, 'rev-parse', '--verify', '--quiet', '--end-of-options', `${ref}^{commit}`], { encoding: 'utf8', env });
    if (r.status === 0 && /^[0-9a-f]{40}$/i.test(r.stdout.trim())) return r.stdout.trim().toLowerCase();
  }
  return null;
}

/**
 * What follows a drain's end other than a signal (the restart path). Post-exit reconciliation runs read-only
 * (`dryRun: true`) and writes its summary to `<state>/drain/<id>/reconcile.json` so an unattended drain never dirties
 * tracked files in the main checkout. With the Einstein schedule on, `einstein outcomes --replay` starts detached
 * (docs/EINSTEIN.md, "Falsifier replay"); with the independent seat on and two or more members landed by this drain,
 * one detached post-drain integration-review starts (`ops/drain_integration_review.mjs`). Neither holds the end up.
 */
async function drainEnded({ id, initiative, main, base, dir, env }, endedBy, say, deps, attempts = null, { meta = null, report = null } = {}) {
  if (endedBy === 'signal') return;
  try {
    const { replayAfterDrain } = await import('./einstein_replay.mjs');
    replayAfterDrain(main, { drain: id, reason: endedBy, state: join(stateRoot(main, env), 'einstein'), env }, deps);
  } catch (e) { say(`einstein outcomes --replay not started: ${e.message}`); }
  try {
    const { integrationReviewAfterDrain } = await import('./drain_integration_review.mjs');
    integrationReviewAfterDrain(main, { drain: id, initiative, reason: endedBy, dir, base, meta, attempts, report, env }, deps);
  } catch (e) { say(`integration-review not started: ${e.message}`); }
  if (attempts) {
    try {
      const { reconcileDrain } = await import('./reconcile_actuals.mjs');
      const rows = typeof attempts.rows === 'function' ? attempts.rows() : [];
      if (rows.length) {
        const summary = reconcileDrain(main, rows, { dryRun: true, env });
        writeAtomic(join(dir, 'reconcile.json'), `${JSON.stringify(summary, null, 2)}\n`);
      }
    } catch (e) { say(`post-exit reconciliation skipped: ${e.message}`); }
  }
}

export async function main(argv, env = process.env, deps = {}) {
  const args = parseDrain(argv);
  if (args.error) return refuse(args.error);
  const main_ = mainCheckout(process.cwd());
  if (!main_) return refuse('run it inside a project adopted with .orbit/config.json');
  let project;
  try { project = loadProject(main_); } catch (e) { return refuse(e.message); }
  if (!project.backlog) return refuse("the project's Orbit config has no backlog (docs/CONFIG.md)");
  if (!env.ORBIT_BACKLOG_OPERATOR && project.backlog.operator) process.env.ORBIT_BACKLOG_OPERATOR = project.backlog.operator;
  const id = drainIdOf(args.initiative);
  if (!validDrainId(id)) return refuse(`${args.initiative} is not a task id`);
  const root = stateRoot(main_, env), dir = join(root, 'drain', id);
  // The dispatch and the load check run through the `orbit` on PATH, as the operator's own would; this checkout's
  // is the fallback when PATH has none.
  const childEnv = { ...env, ORBIT_DRAIN_ID: id, PATH: [env.PATH, join(HERE, '..', 'bin')].filter(Boolean).join(delimiter) };
  const log = (event, fields = {}) => { mkdirSync(dir, { recursive: true }); appendFileSync(join(dir, 'log.jsonl'), `${JSON.stringify({ at: iso(), event, ...fields })}\n`); };
  const say = (line) => process.stderr.write(`drain ${id}: ${line}\n`);
  const ctx = {
    id, initiative: args.initiative, main: main_, base: project.base, env, childEnv, orbit: 'orbit', dir, dispatch: join(root, 'dispatch'), limits: args.limits,
    socratesReview: args.socratesReview ?? null, skipSocrates: Boolean(args.skipSocrates), carbonFirst: project.socrates?.carbonFirst !== false,
    rule: await handOutRule(project), prs: new Map(), planHolds: new Map(), prWaitMs: knob(env, 'ORBIT_DRAIN_PR_WAIT_MINUTES', DEFAULTS.prWaitMinutes) * 60_000,
    atPhase: deps.atPhase ?? (() => {}),   // the tests' seam: called as a launch passes each phase (drain-phase-kill.mjs)
    selectPlans: deps.selectPlans,         // the tests' seam: a selector that fails (drain-select-fault.mjs)
    settled: (a) => {
      log('outcome', { task: a.task, attempt: a.attempt, run: a.run, outcome: a.outcome, ...(a.report_back ? { report_back: a.report_back.state } : {}) }); say(`${a.task} attempt ${a.attempt}: ${a.outcome}`);
      if (ctx.phases()[a.task]?.n === a.n) ctx.phase(a.task, null);
      ctx.atPhase('reported', a.task);
    },
  };
  ctx.observeRouting = routingObserver(ctx, log, say);
  if (args.check) return check(ctx, args.json);
  // Who starts it: an interactive PM session only where the main checkout's config grants pm.allowDrain (project, loaded
  // from the main checkout, so a feature worktree cannot grant it); anyone else is the operator, as before.
  const startedBy = startedByOf(env);
  if (startedBy === 'pm' && project.pm?.allowDrain !== true) return refuse("a PM session may start a drain only where the main checkout's .orbit/config.json sets pm.allowDrain: true; hand the operator the command instead");

  const releaseActivation = acquireActivation({ home: env.HOME, env });
  let interrupted = drainStartupInterrupted();
  const wake = new AbortController();
  const onSignal = () => { interrupted = true; wake.abort(); };
  for (const signal of DRAIN_SIGNALS) process.on(signal, onSignal);
  let updateFreeze, releaseLease;
  try {
  if (interrupted) return refuse('interrupted during startup');
  updateFreeze = lifetimeUpdateFreeze(`drain ${id}`, { home: env.HOME, env });
  // The grant comes first: without it nothing is read into state and nothing is launched.
  const grant = readGrant(main_);
  if (grant.problem) return refuse(grant.problem);
  if (args.limits.workers > grant.workers) return refuse(`--workers ${args.limits.workers} is outside the grant (${grant.file}: at most ${grant.workers}); a wider drain needs the operator's words there`);
  // A drain may run without a time cap. Expire only leases older than this boot (including a reused pid).
  try { releaseLease = acquireHeldLock(join(root, 'drain-leases', id), { waitMs: 0, maxHoldMs: uptime() * 1000 }); }
  catch (e) {
    const holder = liveLoop(readJson(join(dir, 'drain.json')), args.initiative);
    return refuse(holder ? `drain ${id} is already running (pid ${holder})` : `drain ${id}: ${e.message}`);
  }
  const attempts = store(dir);
  const prior = readJson(join(dir, 'drain.json'));
  const other = liveLoop(prior, args.initiative);
  if (other) return refuse(`drain ${id} is already running (pid ${other})`);
  const gateOwner = effectiveStartedBy(prior, env);
  if (args.skipSocrates && gateOwner === 'pm') {
    return refuse(prior?.started_by === 'pm'
      ? "--skip-socrates is not allowed on a drain started by a PM session (recorded started_by: pm); the skip stays the operator's"
      : "--skip-socrates is not allowed from a PM session; the skip stays the operator's");
  }
  const initialReady = checkProfileReady(ctx);
  if (!initialReady.ok) return refuse(initialReady.message);
  const first = await gather(ctx, attempts);
  if (interrupted) return refuse('interrupted during startup');
  if (!first.scope) return refuse(`no task ${args.initiative} in the backlog or its archive`);
  if (first.scope.missing.length) return refuse(`${args.initiative}'s delivery map names ${first.scope.missing.join(', ')}, in neither the backlog folder nor its archive: fix the initiative's file first`);
  const runGate = gateOwner === 'pm'
    ? true
    : Boolean((args.socratesReview || env.ORBIT_DRAIN_SOCRATES_GATE === '1') && !args.skipSocrates);
  let gateSummary = null;
  if (runGate) {
    const { gate, reviewRecord, reviewPath, expectedRevision, readError } = evaluateSocratesGate(ctx, first, { prior, startedBy });
    if (readError) return refuse(readError);
    if (!gate.ok) return refuse(`Socrates gate refused launch (${gate.code}): ${gate.detail}`);
    if (gate.required) {
      gateSummary = {
        required: true,
        reason: gate.reason,
        reviewer: reviewRecord?.reviewer ?? null,
        review_record: reviewPath,
        initiative_revision: expectedRevision,
      };
    }
  }
  mkdirSync(dir, { recursive: true }); // A synchronous trigger failure needs its log before the drain's notes exist.
  triggerCleanup(main_, { env: childEnv, logFile: join(dir, 'log.jsonl'), phase: 'start' });

  mkdirSync(join(dir, 'notes'), { recursive: true });
  mkdirSync(join(dir, 'plans'), { recursive: true });
  const startBaseSha = baseCommitSha(main_, ctx.base, env);
  const firstBaseSha = prior
    ? (prior.base_sha ?? (attempts.rows().some((a) => a.outcome === 'landed') ? null : startBaseSha))
    : startBaseSha;
  const meta = { id, initiative: args.initiative, land_routes: args.landRoutes, grant: grant.file, grant_sha256: grant.sha256, limits: args.limits,
    base_sha: firstBaseSha, ended_base_sha: null,
    started: prior?.started ?? iso(), started_by: prior?.started_by ?? startedBy, resumed: prior ? [...(prior.resumed ?? []), iso()] : [], ticks: prior?.ticks ?? 0, last_tick: prior?.last_tick ?? null, ended: null, ended_by: null, pid: process.pid, phases: prior?.phases ?? {}, inbox: prior?.inbox ?? {}, member_prs: prior?.member_prs ?? {},
    tripwires: prior?.tripwires ?? { fired: {}, quarantined: {} } };
  writeAtomic(join(dir, 'drain.json'), `${JSON.stringify(meta, null, 2)}\n`);
  writeAtomic(join(dir, 'authorisation.md'), grant.text);
  ctx.phases = () => meta.phases;
  ctx.inbox = meta.inbox;
  ctx.tripwires = meta.tripwires;
  ctx.killRun = deps.killRun ?? ((pid) => process.kill(pid, 'SIGTERM'));   // the run's monitor ends its turn on SIGTERM
  ctx.memberPrs = meta.member_prs;
  ctx.seatRuns = new Map();
  ctx.seatErrors = new Map();
  ctx.seatHolds = new Map();
  ctx.severityCache = new Map();
  ctx.seatLogged = new Set();
  const bypassSeen = new Set(readLines(join(dir, 'log.jsonl')).filter((e) => e.event === 'seat_bypassed').map((e) => `${e.task}:${e.pr}:${e.head ?? ''}`));
  ctx.logBypass = (b) => {
    const key = `${b.task}:${b.pr}:${b.head ?? ''}`;
    if (bypassSeen.has(key)) return;
    bypassSeen.add(key);
    log('seat_bypassed', { task: b.task, pr: b.pr, head: b.head, tier: b.tier, seat_verdict: b.seat_verdict, detail: b.detail });
    say(`${b.task} seat_bypassed: ${b.detail}`);
  };
  ctx.inboxFaults = new Set();
  ctx.saveMeta = () => writeAtomic(join(dir, 'drain.json'), `${JSON.stringify(meta, null, 2)}\n`);
  // The stash is written before the attempt row it describes moves, so a kill between the two still finds the run.
  ctx.phase = (task, phase, fields = {}) => {
    if (phase) meta.phases[task] = { phase, at: iso(), ...fields };
    else delete meta.phases[task];
    writeAtomic(join(dir, 'drain.json'), `${JSON.stringify(meta, null, 2)}\n`);
  };
  log(prior ? 'resume' : 'start', {
    initiative: args.initiative,
    by: startedBy,
    ...(prior?.started_by && prior.started_by !== startedBy ? { started_by: gateOwner } : {}),
    ...(gateSummary ? { socrates_gate: gateSummary } : {}),
    grant_sha256: grant.sha256,
    limits: args.limits,
    ...(prior && prior.grant_sha256 !== grant.sha256 ? { grant_changed_from: prior.grant_sha256 } : {}),
  });
  say(`${prior ? 'resumed' : 'started'} for ${args.initiative}: ${first.scope.members.length} member(s), ${first.scope.folded.length} folded in, ${args.limits.workers} worker(s), state ${dir}`);

  releaseActivation(); releaseStartup();

  let publication = {}, previousReportError;
  {
    let earlier;
    try {
      earlier = JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8'));
      if (earlier.drain !== id || earlier.initiative?.id !== args.initiative || !Array.isArray(earlier.failed)) {
        throw new Error('report does not describe this initiative');
      }
      reportText(earlier); // Validate the readable report before publishing anything from it.
    } catch (e) { if (e.code !== 'ENOENT') previousReportError = e.message; }
    if (args.landRoutes && earlier && !previousReportError && ((!earlier.routes_pr && !earlier.routes_pr_error) || earlier.live)) {
      publication = publishRoutes(ctx, earlier);
      delete earlier.routes_pr;
      delete earlier.routes_pr_error;
      Object.assign(earlier, publication);
      writeReport(ctx, earlier);
    }
  }
  ctx.snapshot = async (facts, attempts, states) => {
    const report = await buildReport(ctx, facts, attempts, states, { endedBy: 'running', live: true });
    Object.assign(report, publication, previousReportError ? { previous_report_error: previousReportError } : {});
    writeReport(ctx, report);
  };
  const refusals = new Map();
  const tickMs = knob(env, 'ORBIT_DRAIN_TICK_SECONDS', DEFAULTS.tickSeconds) * 1000, spacingMs = knob(env, 'ORBIT_DRAIN_SPACING_SECONDS', DEFAULTS.spacingSeconds) * 1000;
  let lastLaunch = Math.max(0, ...attempts.rows().filter((a) => COUNTED.has(a.outcome) || a.outcome === 'launching').map((a) => Date.parse(a.at) || 0));
  let holding = false, stopSaid = false, lastSync = '', unsure = 0, projected = '';
  const nap = (ms) => sleep(ms, null, { signal: wake.signal }).catch(() => {});
  // Fast local wakeup: while workers are live, check every <=5s if any live attempt wrote exit.json so a finished slot wakes immediately without extra GitHub/git calls.
  const localCheckMs = Math.max(50, Math.min(5_000, tickMs));
  const waitForNextTick = async () => {
    const seatWait = ctx.seatRuns.size ? Promise.any([...ctx.seatRuns.values()].map((s) => s.promise)).catch(() => {}) : null;
    const waitMs = (ms) => (seatWait ? Promise.race([nap(ms), seatWait]) : nap(ms));
    const liveDirs = attempts.rows().filter((a) => a.outcome === 'live' && a.run_dir).map((a) => a.run_dir);
    if (!liveDirs.length || tickMs <= localCheckMs) { await waitMs(tickMs); return; }
    const deadline = Date.now() + tickMs;
    while (Date.now() < deadline && !interrupted) {
      if (existsSync(join(dir, 'STOP'))) return;
      if (liveDirs.some((d) => existsSync(join(d, 'exit.json')))) return;
      if (seatWait && !ctx.seatRuns.size) return;
      const rem = deadline - Date.now();
      if (rem <= 0) return;
      await waitMs(Math.min(localCheckMs, rem));
    }
  };
  const warned = new Set(readLines(join(dir, 'log.jsonl')).filter((e) => e.event === 'limit-warning').map((e) => `${e.kind}:${e.limit ?? ''}:${e.hard ? 1 : 0}`));
  const prOfDone = new Map();
  // Each task's last pre-launch verdict as logged, so a restart logs a change and not the same refusal again.
  const prelaunchKey = (step, reasons) => (step ? JSON.stringify([step, reasons.map((r) => [r.code, r.detail])]) : null);
  const prelaunch = new Map(readLines(join(dir, 'log.jsonl')).filter((e) => e.event === 'prelaunch').map((e) => [e.task, prelaunchKey(e.step, e.reasons ?? [])]));

  // The tasks whose hold this process printed: each gets one line when it clears, as a load hold does. A hold read
  // back from the log is not here, since its row does not say whether a line was printed (a waiting task's is not).
  const heldSaid = new Set();
  // Each attempt whose pull request was seen pinned with no lander to take it: one log event and one line per attempt.
  const pinnedKey = (task, attempt) => `${task}:${attempt}`;
  const pinnedSaid = new Set(readLines(join(dir, 'log.jsonl')).filter((e) => e.event === 'pinned_no_lander').map((e) => pinnedKey(e.task, e.attempt)));

  let facts = first, endedBy = null, hard = [], states, paidStop = null;
  const seenPaid402 = new Set(attempts.rows().filter((a) => a.paid_bound).map((a) => a.n));
  for (let tick = 0; ; tick++) {
    if (tick) facts = await gather(ctx, attempts);
    // The heartbeat: how many ticks this drain has run and when the last one began, for whoever looks in.
    meta.ticks = (meta.ticks ?? 0) + 1; meta.last_tick = iso();
    writeAtomic(join(dir, 'drain.json'), `${JSON.stringify(meta, null, 2)}\n`);
    if (!facts.scope) {
      // The initiative's file left the base mid-run: there is no scope to report on. The runs it launched carry on.
      meta.ended_base_sha = baseCommitSha(main_, ctx.base, env);
      writeAtomic(join(dir, 'drain.json'), `${JSON.stringify({ ...meta, ended: iso(), ended_by: 'initiative-missing', pid: null }, null, 2)}\n`);
      log('end', { ended_by: 'initiative-missing' });
      await drainEnded(ctx, 'initiative-missing', say, deps, attempts, { meta });
      return refuse(`${args.initiative} is no longer in the backlog or its archive: the loop has stopped; its runs are in ${ctx.dispatch}`);
    }
    const synced = facts.problems.join('; ');
    if (synced && synced !== lastSync) { log('sync-failed', { detail: synced }); say(`the main checkout was not brought level: ${synced}`); }
    lastSync = synced;
    recordMemberPrs(ctx, facts, attempts);
    ctx.seatHolds = await evaluateSeatHolds(ctx, facts, attempts, log, say);
    await settle(ctx, facts, attempts);
    checkTripwires(ctx, facts, attempts, log, say);
    await keepInbox(ctx, facts, attempts, log, say).catch((e) => say(`inbox not kept this tick: ${e.message}`));
    for (const a of attempts.rows()) {
      if (a.paid_bound && !seenPaid402.has(a.n)) {
        seenPaid402.add(a.n);
        paidStop ??= { detail: paidBoundDetail(ctx, a.paid_bound_detail) };
      }
    }

    const reached = limitsReached({ limits: args.limits, started: meta.started, spendUsd: spendOf(attempts), spendTokens: tokensOf(attempts), members: facts.scope.members.length, folded: facts.scope.folded.length });
    for (const w of reached) {
      const limit = w.kind === 'budget-usd' ? args.limits.budget_usd
        : w.kind === 'budget-tokens' ? args.limits.budget_tokens
          : w.kind === 'budget-wall-minutes' ? args.limits.budget_wall_minutes
            : w.kind === 'wall-clock-hours' ? args.limits.wall_clock_hours
              : facts.scope.members.length;
      const key = `${w.kind}:${limit}:${args.limits.hard ? 1 : 0}`;
      if (warned.has(key)) continue;
      warned.add(key);
      log('limit-warning', { kind: w.kind, detail: w.detail, limit, hard: args.limits.hard });
      say(`limit ${w.kind}: ${w.detail}${args.limits.hard ? ' (--hard: no new launches)' : ' (a warning: launches go on)'}`);
    }
    hard = args.limits.hard ? reached : [];
    const stopFile = existsSync(join(dir, 'STOP'));
    const stop = stopFile || hard.length > 0 || interrupted || Boolean(paidStop);
    if (stop && !stopSaid) {
      stopSaid = true;
      const by = interrupted ? 'signal' : stopFile ? 'STOP' : paidStop ? 'paid-bound' : 'hard-limit';
      log('stop', { by, ...(paidStop ? { detail: paidStop.detail } : { limits: hard.map((h) => h.kind) }) });
      say(`no new launches: ${interrupted ? 'interrupted' : stopFile ? 'STOP' : paidStop ? `paid-bound (${paidStop.detail})` : `hard limit ${hard.map((h) => h.kind).join(', ')}`}`);
    }

    const judged = judge(ctx, facts, attempts, refusals);
    states = judged.states;
    // Shadow plans: only computed on live ticks when explicitly requested (ORBIT_DRAIN_SHADOW_PLAN=1) or injected by tests; --check always computes them.
    if (ctx.env.ORBIT_DRAIN_SHADOW_PLAN === '1' || ctx.selectPlans) {
      const projecting = JSON.stringify([...states.values()].filter((s) => ALIVE.has(s.state)).map((s) => [s.id, s.state, attempts.rows().filter((a) => a.task === s.id && COUNTED.has(a.outcome)).length]));
      if (projecting !== '[]' && projecting !== projected) {
        projected = projecting;
        meta.projected_plans = await projectedPlans(ctx, facts, states, attempts);
        writeAtomic(join(dir, 'drain.json'), `${JSON.stringify(meta, null, 2)}\n`);
      }
    }
    for (const s of states.values()) {
      const key = prelaunchKey(s.step, s.reasons);
      if ((prelaunch.get(s.id) ?? null) === key) continue;
      prelaunch.set(s.id, key);
      log('prelaunch', { task: s.id, step: s.step ?? null, reasons: s.step ? s.reasons : [] });
      if (s.step && s.state !== 'waiting') { heldSaid.add(s.id); say(`${s.id} held at ${s.step}: ${s.reasons.map((r) => `${r.code}: ${r.detail}`).join('; ')}`); }
      else if (heldSaid.delete(s.id)) say(`${s.id} no longer held: now ${s.state}`);
    }
    for (const s of states.values()) {
      const why = s.pinned && s.reasons.find((r) => r.code === 'pinned_no_lander');
      const attempt = why && attempts.rows().filter((a) => a.task === s.id && COUNTED.has(a.outcome)).at(-1)?.attempt;
      if (!why || pinnedSaid.has(pinnedKey(s.id, attempt))) continue;
      pinnedSaid.add(pinnedKey(s.id, attempt));
      log('pinned_no_lander', { task: s.id, attempt, pr: s.pinned.number, head: s.pinned.head });
      say(`${s.id} pull request #${s.pinned.number} is labelled ${PIN_LABEL} at ${s.pinned.head?.slice(0, 12) ?? 'an unread head'} for a lander that is not running: it waits for a lander or the operator`);
    }
    // A worker is a run that has not exited, whatever its task's status: an agent that merged is still wrapping up.
    const live = () => attempts.rows().filter((a) => a.outcome === 'live' || a.outcome === 'launching').length;
    // The tick's judgement, for whoever looks in (Ops → DRAIN, ops/drain_view.mjs): read only, rewritten each tick.
    writeAtomic(join(dir, 'states.json'), `${JSON.stringify({ at: iso(), tick: meta.ticks, live: live(), holding, stop,
      order: judged.order, states: [...states.values()].map((s) => ({ id: s.id, state: s.state, reasons: s.reasons })) }, null, 2)}\n`);
    if (interrupted) { endedBy = 'signal'; break; }
    if (stop) {
      // Live runs finish; nothing else is waited on.
      if (!live()) { endedBy = stopFile ? 'stop' : paidStop ? 'paid-bound' : 'hard-limit'; break; }
      await waitForNextTick();
      continue;
    }

    let launched = 0;
    for (const task of judged.order) {
      if (live() >= args.limits.workers || interrupted || existsSync(join(dir, 'STOP'))) break;
      // Write-set disjointness & BARRIER_FILES serialization against live workers (lib/task-readiness.mjs).
      const row = facts.ledger.all.find((r) => r.id === task);
      if (row?.spec?.effects?.writes?.length) {
        const activeWrites = attempts.rows()
          .filter((a) => a.outcome === 'live' || a.outcome === 'launching')
          .map((a) => ({
            task: a.task,
            writes: facts.ledger.all.find((r) => r.id === a.task)?.spec?.effects?.writes ?? [],
          }));
        const scoped = checkWellScoped(row, { liveWrites: activeWrites, liveCount: live(), harness: ctx.limits.provider });
        const deferReason = scoped.reasons.find((r) => r.code === 'write_overlap' || r.code === 'barrier_serialization');
        if (deferReason) continue;
      }
      const wait = lastLaunch + spacingMs - Date.now();
      if (wait > 0) await nap(wait);
      if (interrupted || existsSync(join(dir, 'STOP'))) break;   // STOP may have come during the spacing wait
      // Paid readiness before each Gemini launch: hold while own runs hold the ceiling, stop when nothing is live or the bound expired.
      const profileCheck = checkProfileReady(ctx);
      if (!profileCheck.ok && (profileCheck.code === 'paid_ceiling' || profileCheck.code === 'paid_bound')) {
        if (profileCheck.code === 'paid_ceiling' && live() > 0) {
          if (!holding) { holding = true; log('hold', { task, reasons: [`paid: ${profileCheck.message}`], paid: profileCheck.code }); say(`holding launches: ${profileCheck.message}`); }
          break;
        }
        paidStop = { detail: paidBoundDetail(ctx, profileCheck.message) };
        if (!stopSaid) { stopSaid = true; log('stop', { by: 'paid-bound', detail: paidStop.detail }); say(`no new launches: paid-bound (${paidStop.detail})`); }
        break;
      }
      // Capacity, asked before each launch: the machine's and CI's. Either refusing holds the launch for a tick.
      const [load, ci] = await Promise.all([loadCapacity(ctx), ciCapacity(ctx)]);
      const refusing = [load.verdict === 'refuse' && `load: ${load.reason}`, ci.verdict === 'refuse' && `ci: ${ci.reason}`].filter(Boolean);
      if (refusing.length) {
        if (!holding) { holding = true; log('hold', { task, reasons: refusing, load: load.verdict, ci: ci.verdict }); say(`holding launches: ${refusing.join('; ')}`); }
        break;
      }
      if (holding) { holding = false; log('hold-cleared', { load: load.verdict, ci: ci.verdict }); say('hold cleared'); }
      if (interrupted || existsSync(join(dir, 'STOP'))) break;   // STOP may have come during the check
      // Preview last: a dispatch refusal must spend no mismatch strike.
      const plan = await planCurrency(ctx, task, facts, attempts);
      if (plan.hold) { ctx.planHolds.set(task, plan.hold); continue; }   // the next tick's judgement logs and reports it
      ctx.atPhase('prelaunch', task);
      const ok = await launch(ctx, { task, facts, attempts, refusals, grant, log, say, prOfDone, replan: plan.replan, capacity: { load: load.verdict, ci: ci.verdict } });
      lastLaunch = Date.now();
      if (ok) {
        await plan.advance?.();
        launched++;
      }
    }
    if (paidStop) {
      if (!live()) { endedBy = 'paid-bound'; break; }
      await waitForNextTick();
      continue;
    }
    if (launched) continue;   // read the world again before deciding anything else

    const alive = live() + [...states.values()].filter((s) => ['waiting-pr', 'free', 'retry'].includes(s.state)).length;
    // A tick that could not read the pull requests, the base or the worktrees proves nothing is left: the loop
    // ends on it only after several such ticks in a row, and the log says what could not be read.
    unsure = facts.unsure.length ? unsure + 1 : 0;
    if (facts.unsure.length && unsure === 1) { log('unsure', { detail: facts.unsure }); say(`could not read ${facts.unsure.join('; ')}`); }
    if (!alive && (!facts.unsure.length || unsure >= DEFAULTS.unsureTicks)) { endedBy = 'drained'; break; }
    await waitForNextTick();
  }
  if (holding) log('hold-cleared', { by: 'end' });

  const report = await buildReport(ctx, facts, attempts, states, { endedBy, hard, paidStop });
  Object.assign(report, publication, previousReportError ? { previous_report_error: previousReportError } : {});
  writeReport(ctx, report);
  if (args.landRoutes && !publication.routes_pr_error) {
    Object.assign(report, publishRoutes(ctx, report));
    writeReport(ctx, report);
  }
  const finalMeta = { ...meta, ended: report.ended, ended_by: endedBy, ended_base_sha: baseCommitSha(main_, ctx.base, env), pid: null };
  writeAtomic(join(dir, 'drain.json'), `${JSON.stringify(finalMeta, null, 2)}\n`);
  log('end', { ended_by: endedBy, complete: report.complete, counts: report.counts });
  const c = report.counts;
  process.stdout.write(args.json ? `${JSON.stringify(report, null, 2)}\n`
    : `drain ${id} ${report.complete ? 'complete' : 'not complete'} (${endedBy}): ${c.landed} landed, ${c.blocked} blocked, ${c.failed} failed, ${c.pending} pending\n${join(dir, 'REPORT.md')}\n`);
  triggerCleanup(main_, { force: true, env: childEnv, logFile: join(dir, 'log.jsonl'), phase: 'end' });
  await drainEnded(ctx, endedBy, say, deps, attempts, { meta: finalMeta, report });
  return report.complete ? 0 : 1;
  } finally {
    releaseLease?.(); updateFreeze?.release(); releaseActivation(); releaseStartup();
    for (const signal of DRAIN_SIGNALS) process.off(signal, onSignal);
  }
}

/** `orbit plan validate` in the task's worktree, when it has one yet: planVerdict's answer. */
async function planCurrency(ctx, task, facts, attempts) {
  const worktree = attempts.rows().filter((a) => a.task === task && a.worktree).at(-1)?.worktree ?? facts.trees.find((w) => w.ids.includes(task))?.path;
  if (!worktree || !existsSync(worktree)) return {};
  const validate = flags => run(ctx.orbit, ['plan', 'validate', '--json', ...flags], { cwd: worktree, env: ctx.childEnv });
  const verdict = planVerdict(await validate(['--check']));
  return { ...verdict, advance: async () => {
    const committed = planVerdict(await validate([]));
    if (committed.hold) ctx.planHolds.set(task, committed.hold);
  } };
}

/** Launch one task: the attempt row first, then the dispatch, then what it left. True when a run started. */
async function launch(ctx, { task, facts, attempts, refusals, grant, log, say, prOfDone, replan, capacity }) {
  const earlier = attempts.rows().filter((a) => a.task === task && COUNTED.has(a.outcome));
  const attempt = earlier.length + 1;
  const baseSha = gitCommitOf(ctx.main, `origin/${ctx.base}`, ctx.env);
  const row = attempts.add({ task, attempt, at: iso(), provider: ctx.limits.provider, ...(ctx.limits.profile ? { profile: ctx.limits.profile } : {}), ...(baseSha ? { base_sha: baseSha } : {}), run: null, run_dir: null, worktree: null, branch: null, outcome: 'launching' });
  ctx.phase(task, LAUNCHING, { n: row.n });
  ctx.atPhase(LAUNCHING, task);

  const config = readConfig(ctx.main);
  const projectNote = config?.drain?.note && existsSync(join(ctx.main, config.drain.note)) ? readFileSync(join(ctx.main, config.drain.note), 'utf8') : '';
  const seatEnabled = routerSeatConfig(config?.router?.seat).enabled === true;
  const dependencies = [];
  for (const d of facts.ledger.all.find((r) => r.id === task)?.depends_on ?? []) {
    const branch = attempts.rows().filter((a) => a.task === d && a.outcome === 'landed').map((a) => a.branch).filter(Boolean).pop();
    if (!branch) continue;   // not landed by this drain: nothing this loop knows that git does not
    if (!prOfDone.has(branch)) prOfDone.set(branch, await branchPr(ctx.main, ctx.env, branch));
    const pr = prOfDone.get(branch);
    dependencies.push({ id: d, pr: pr && !pr.error ? pr : null });
  }
  const last = earlier.at(-1);
  const openPr = !facts.prs.error ? facts.prs.list.find((p) => p.ids.includes(task) || (last?.branch && p.branch === last.branch)) : null;
  const lastPr = openPr ? { number: openPr.number, state: 'OPEN', ci: openPr.ci } : (facts.merged.get(task) ?? null);
  const previous = last ? { run_dir: last.run_dir, exit_code: last.exit_code ?? null, pr: lastPr && !lastPr.error ? lastPr : null, final: (last.run_dir ? readText(join(last.run_dir, 'final.md')) : '').trim(), status: last.report_back?.plan === 'replaced' || last.report_back?.plan === 'unchanged' } : null;
  const note = join(ctx.dir, 'notes', `${task.toLowerCase()}-${attempt}.md`);
  const bb = bugbashState({ main: ctx.main, task, drain: ctx.id, worktree: last?.worktree ?? null, env: ctx.env });
  const pendingTestOf = (row) => (row?.acceptance_criteria ?? []).map((ac) => pendingCriterion(ac?.check?.command)?.test).find(Boolean) ?? null;
  const bugbash = bb ? { ...bb, test: pendingTestOf(facts.ledger.all.find((x) => x.id === task)) } : null;
  writeAtomic(note, noteFor({ drain: { id: ctx.id, initiative: ctx.initiative }, task, attempt, grantFile: grant.file, projectNote, landing: config?.landing ?? null, seatEnabled, dependencies, previous, replan, bugbash }));
  // The worktree may not exist yet, so the dispatch creates the plan there, before its session starts.
  const plan = join(ctx.dir, 'plans', `${task.toLowerCase()}-${attempt}.json`);
  writeAtomic(plan, `${JSON.stringify(planInput(facts.ledger.all.find((x) => x.id === task), ctx.id), null, 2)}\n`);

  // ORBIT_ADMISSION_BY: the dispatch admits this launch under the shared admission lock (lib/admission.mjs),
  // so another caller cannot launch the same task concurrently. The drain keeps its own worker count.
  const taskRow = facts.ledger.all.find((x) => x.id === task);
  const needsMcp = Array.isArray(taskRow?.spec?.capabilities?.required) && taskRow.spec.capabilities.required.some((c) => /mcp|browser/i.test(String(c)));
  const dispatchArgs = ['dispatch', task, '--headless', '--provider', ctx.limits.provider, ...(ctx.limits.profile ? ['--profile', ctx.limits.profile] : []), '--note', note];
  const r = await run(ctx.orbit, dispatchArgs, { cwd: ctx.main, env: { ...ctx.childEnv, ORBIT_DRAIN_PLAN: plan, ORBIT_ADMISSION_BY: 'drain', ...(needsMcp ? { ORBIT_ALLOW_MCP: '1' } : {}) } });
  // The launch's own line names the run (dispatch_headless.mjs: "run=<run> pid=<pid> log=<folder>"); the run folders
  // are read either way, so a dispatch that said nothing, or failed after starting one, is still found.
  const named = /^run=(\S+) pid=\d+ log=(.+)$/m.exec(r.stdout); // safety-allow: regular-expression match, no child process
  const runs = listRuns(ctx.dispatch);
  const claimed = new Set(attempts.rows().map((a) => a.run).filter(Boolean));
  const found = (named && runs.find((x) => x.id === named[1]))
    ?? runs.filter((x) => x.task === task && !claimed.has(x.id) && Date.parse(x.started ?? 0) >= Date.parse(row.at) - 2000).sort((x, y) => String(x.started).localeCompare(String(y.started)))[0];
  if (!found) {
    // The launch's own refusal ("dispatch: ...") names the reason; the shell's closing line after it does not.
    const why = r.stderr.split('\n').filter((l) => l.startsWith('dispatch: ')).pop() || lastLine(r.stderr) || lastLine(r.stdout) || `orbit dispatch exited ${r.code}`;
    attempts.set(row.n, { outcome: 'refused', detail: why, exit_code: r.code });
    ctx.phase(task, null);
    refusals.set(task, { n: (refusals.get(task)?.n ?? 0) + 1, why });
    log('refused', { task, attempt, detail: why, exit_code: r.code });
    say(`${task} not launched: ${why}`);
    return false;
  }
  // A start refused for its environment leaves a run record and no worker: an uncounted attempt that holds the task
  // while its condition is unchanged (infrastructureHold), never a dispatch strike or a failed attempt.
  const infra = infrastructureRefusal(readJson(join(found.log, 'exit.json')));
  if (infra) {
    attempts.set(row.n, { outcome: INFRA_REFUSED, run: found.id, run_dir: found.log, worktree: found.worktree ?? infra.worktree ?? null, refusal: infra, detail: refusalLine(infra), exit_code: r.code });
    ctx.phase(task, null);
    refusals.delete(task);
    log('refused', { task, attempt, run: found.id, detail: refusalLine(infra), infrastructure: infra, exit_code: r.code });
    say(`${task} not launched (infrastructure, not counted as an attempt): ${refusalLine(infra)}`);
    return false;
  }
  refusals.delete(task);
  const tree = worktrees(ctx.main).find((w) => resolve(w.path) === resolve(found.worktree ?? ''));
  const launchedProvider = found.launched?.harness ?? (found.provider && found.provider !== 'auto' ? found.provider : ctx.limits.provider);
  ctx.phase(task, DISPATCHED, { n: row.n, run: found.id, run_dir: found.log, worktree: found.worktree });
  ctx.atPhase(DISPATCHED, task);
  attempts.set(row.n, { provider: launchedProvider, run: found.id, run_dir: found.log, brief_digest: found.brief_digest ?? null, worktree: found.worktree, branch: tree?.branch ?? null, outcome: 'live' });
  ctx.atPhase('live', task);
  log('launched', { task, attempt, run: found.id, run_dir: found.log, worktree: found.worktree, provider: launchedProvider, ...(ctx.limits.profile ? { profile: ctx.limits.profile } : {}), note, ...capacity, ...(replan?.length ? { replan: replan.map((c) => c.input) } : {}) });
  say(`launched ${task} (attempt ${attempt}): ${found.log}`);
  ctx.observeRouting({ task, attempt, run: found.id }, r.stderr);
  return true;
}

if (isMain(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { process.stderr.write(`orbit drain: ${e.message}\n`); process.exitCode = 1; });
}
