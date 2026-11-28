// reconcile.mjs: how the Morse host settles an action whose outcome it does not know (docs/MORSE.md, "Launches"), each
// tick, before it acts again. Such an action was recorded as intended and never completed (the host ended mid-call), or
// completed as uncertain (the call's result was lost). Each kind is settled by what it would have left behind: a launch by
// its run folder, a Codex reply by its question's state. An action no rule settles is counted once a tick and, after
// ESCALATE_AFTER ticks, escalated: it stops being retried, and the operator sees it among the actions needing attention.
// Spec: tests/morse-host.test.mjs.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { receipt } from './contracts.mjs';
import { transact } from './store.mjs';

/** How long after its intent a launch's run folder may still appear: `orbit dispatch` writes it before it returns. */
export const LAUNCH_WINDOW_MS = 15 * 60_000;
/** The ticks an action no rule settles is checked before it is escalated to the operator. */
export const ESCALATE_AFTER = 10;
/** The clock slack allowed between an action's intent and its run folder's start, both written on this machine. */
const SKEW_MS = 60_000;

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };

/** The run folders under a dispatch folder, finished or not: [{ id, task, started }]. */
export function runFolders(root) {
  let names;
  try { names = readdirSync(root); } catch { return []; }
  return names.flatMap((name) => {
    const run = readJson(join(root, name, 'run.json'));
    return run?.id === name && typeof run.task === 'string' ? [{ id: run.id, task: run.task, started: run.started ?? null }] : [];
  });
}

/**
 * The verdict on one unsettled action: { outcome: 'applied' | 'failed' | null, evidence, reason, counts }. Pure: `runs`
 * are the project's run folders (null when there is no dispatch folder to read). A null outcome waits; `counts` says
 * whether that wait counts toward escalation (a launch inside its window does not: the window settles it).
 */
export function verdict(state, action, { runs = null, now = Date.now(), window = LAUNCH_WINDOW_MS } = {}) {
  const wait = (reason, counts = true) => ({ outcome: null, evidence: null, reason, counts });
  if (action.kind === 'launch') {
    if (!runs) return wait('no dispatch folder to look for its run in');
    const since = Date.parse(action.intended);
    const run = runs.filter((r) => r.task === action.target && !(Date.parse(r.started) < since - SKEW_MS)).sort((a, b) => String(a.started).localeCompare(String(b.started)))[0];
    if (run) return { outcome: 'applied', evidence: run.id, reason: null, counts: false };
    if (now - since > window) return { outcome: 'failed', evidence: null, reason: `no run folder for ${action.target} within ${Math.round(window / 60_000)} minutes of the launch`, counts: false };
    return wait('inside the launch window', false);
  }
  if (action.kind === 'codex-reply') {
    const revision = Number(String(action.key).split(':').at(-1));
    const q = state.questions[action.target];
    if (!q) return { outcome: 'failed', evidence: null, reason: `its question ${action.target} is gone`, counts: false };
    if (q.state === 'resolved' && q.decision?.revision === revision) {
      const applied = q.receipts.filter((r) => r.stage === 'applied' && r.revision === revision).at(-1);
      return { outcome: 'applied', evidence: applied?.evidence ?? `${action.target} resolved`, reason: null, counts: false };
    }
    if (['closed', 'cancelled', 'stale'].includes(q.state)) return { outcome: 'failed', evidence: null, reason: `its question was ${q.state}${q.close_reason ? `: ${q.close_reason}` : ''}`, counts: false };
    if (q.decision?.revision !== revision) return { outcome: 'failed', evidence: null, reason: `its question moved on from revision ${revision}`, counts: false };
    if (q.delivery === 'failed') return { outcome: 'failed', evidence: null, reason: 'its question\'s delivery failed', counts: false };
    return wait(`its question is ${q.state}, delivery ${q.delivery}`);
  }
  return wait(`no rule settles a ${action.kind} action`);
}

/**
 * Settle one unsettled action from its verdict: { id, outcome, reason } for the tick's report, or null while it waits
 * uncounted. A settled launch is also recorded as a launch, so the next attempt's key moves on and its lineage keeps it.
 */
export function reconcileAction(dir, action, { dispatchRoot = null, now = new Date(), window = LAUNCH_WINDOW_MS, escalateAfter = ESCALATE_AFTER } = {}) {
  return transact(dir, (state, emit) => {
    const a = state.actions[action.id];
    if (!a || !['intended', 'uncertain'].includes(a.state)) return null;
    const v = verdict(state, a, { runs: dispatchRoot ? runFolders(dispatchRoot) : null, now: +now, window });
    if (v.outcome) {
      emit('action.completed', { id: a.id, outcome: v.outcome, receipt: receipt(v.outcome, 'morse-reconcile', { evidence: v.evidence, reason: v.reason, now }) });
      if (a.kind === 'launch') {
        const n = Object.values(state.launches).filter((l) => l.task === a.target).length + 1;
        const previous = Object.values(state.launches).filter((l) => l.task === a.target).map((l) => l.run).filter(Boolean);
        emit('launch.recorded', { id: `launch-${a.target.toLowerCase()}-${n}`, task: a.target, run: v.evidence, outcome: v.outcome === 'applied' ? 'launched' : 'lost', detail: v.reason, previous });
      }
      return { id: a.id, outcome: `reconciled-${v.outcome}`, reason: v.reason ?? v.evidence };
    }
    if (!v.counts) return null;
    const checks = (a.checks ?? 0) + 1;
    const escalation = checks >= escalateAfter ? `Morse could not settle this ${a.kind} of ${a.target} in ${checks} ticks (${v.reason}): the operator decides whether it happened` : null;
    emit('action.checked', { id: a.id, escalation });
    return escalation ? { id: a.id, outcome: 'escalated', reason: escalation } : null;
  }, { now });
}
