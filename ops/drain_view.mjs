#!/usr/bin/env node
// drain_view.mjs: Ops → 🌪️ DRAIN (docs/OPS-MENU.md, "DRAIN: an initiative, unattended"; docs/DRAIN.md). Reads the
// drain state folders (<state>/drain/<id>/, ops/drain.mjs) and draws the menu row, the menu pane, the drain list, one
// drain's detail and the new-drain picker. It never launches anything and never edits a drain's records: the only
// write is `stop <id>`, which creates the drain's STOP file, the operator's documented control.
//
//   drain_view.mjs --repo <main> pane [--row-file <f>]   the Ops pane; --row-file writes "<level>\t<label>" for the row
//   drain_view.mjs --repo <main> rows                    the drain list: "<id>\t<label>", then "__new__\t＋ New drain"
//   drain_view.mjs --repo <main> detail <id>             one drain: live view, or its report once it ended
//   drain_view.mjs --repo <main> initiatives             new-drain picker rows: "<EN-id>\t<label>"
//   drain_view.mjs --repo <main> initiative <EN-id>      the picker's preview header (scope and grant)
//   drain_view.mjs --repo <main> grant                   the grant's worker ceiling, or nothing when there is no grant
//   drain_view.mjs --repo <main> state <id>              one word: the drain's state (the zsh view branches on it)
//   drain_view.mjs --repo <main> stop <id>               write <id>/STOP: no new launches; live runs finish
//
// Placeholders that wait on the first real drain (T-MW31AHWT1E2Y) carry the tag DRAIN-TRIAL: grep for it.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { roles, reset, secondary, sgr } from './style.mjs';

// The roles style.mjs names, plus the spinner's magenta and the readable secondary grey (docs/STYLE.md).
const ROLES = { ...roles, spinner: sgr('35'), secondary };
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
const readLines = (file) => { try { return readFileSync(file, 'utf8').split('\n').flatMap((l) => { try { return l.trim() ? [JSON.parse(l)] : []; } catch { return []; } }); } catch { return []; } };
const paint = (role, text) => `${ROLES[role] ?? ''}${text}${reset}`;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// One state a drain, in precedence order. `level` is what the Ops row and FOR YOU act on:
// needs (input red, FOR YOU), holding (yellow), stopping (yellow), live (spinner), idle (dim).
export const STATES = Object.freeze({
  unreadable: { glyph: '✗', role: 'fail', level: 'needs' },
  'needs you': { glyph: '✋', role: 'input', level: 'needs' },
  complete: { glyph: '✓', role: 'ok', level: 'idle' },
  stalled: { glyph: '✗', role: 'fail', level: 'needs' },
  stopping: { glyph: '■', role: 'warn', level: 'stopping' },
  holding: { glyph: '⚠', role: 'warn', level: 'holding' },
  working: { glyph: '⠋', role: 'ok', level: 'live' },
  waiting: { glyph: '○', role: 'dim', level: 'live' },
  ended: { glyph: '○', role: 'warn', level: 'idle' },
});
const LEVELS = ['needs', 'holding', 'stopping', 'live', 'idle'];

// ── reading ──

/** One drain's records, as files: nothing is inferred here. */
export function readDrain(dir) {
  const id = dir.split('/').filter(Boolean).pop();
  return {
    id, dir,
    meta: readJson(join(dir, 'drain.json')),
    attempts: readLines(join(dir, 'attempts.jsonl')),
    log: readLines(join(dir, 'log.jsonl')),
    states: readJson(join(dir, 'states.json')),   // written each tick by ops/drain.mjs; absent before its first tick
    report: readJson(join(dir, 'report.json')),
    stop: existsSync(join(dir, 'STOP')),
  };
}

/** Every drain under <state>/drain, newest start first. */
export function readDrains(stateRoot) {
  const root = join(stateRoot, 'drain');
  let names = [];
  try { names = readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch { return []; }
  return names.map((n) => readDrain(join(root, n)))
    .sort((a, b) => String(b.meta?.started ?? '').localeCompare(String(a.meta?.started ?? '')) || a.id.localeCompare(b.id));
}

/** Is the loop that drain.json names still running? The same rule as drain.mjs liveLoop: the pid's own command line. */
export function loopAlive(meta, initiative = meta?.initiative) {
  if (!Number.isInteger(meta?.pid)) return false;
  const r = spawnSync('ps', ['-ww', '-o', 'args=', '-p', String(meta.pid)], { encoding: 'utf8' });
  return r.status === 0 && r.stdout.includes('drain') && r.stdout.toUpperCase().includes(String(initiative ?? '').toUpperCase());
}

// ── judging ──

const LIVE = new Set(['live', 'launching']);
const TRIPWIRE_CODES = new Set([
  'repeated_failure',
  'high_churn_no_progress',
  'protected_scope_escape',
  'token_velocity_exceeded',
  'silent_or_wedged',
]);

/** The hold the log leaves open: a `hold` with no `hold-cleared`, `resume` or `end` after it. */
export function openHold(log) {
  let hold = null;
  for (const e of log) {
    if (e.event === 'hold') hold = e;
    else if (['hold-cleared', 'resume', 'start', 'end'].includes(e.event)) hold = null;
  }
  return hold;
}

/** Worker `help` or `clarify` inbox messages for tasks that have not landed yet. */
export function openInboxQuestions(d) {
  const landed = new Set(
    (d.states?.states ?? []).filter((s) => s.state === 'landed').map((s) => s.id)
      .concat((d.attempts ?? []).filter((a) => a.outcome === 'landed').map((a) => a.task)),
  );
  const seen = new Set();
  const out = [];
  for (const e of d.log ?? []) {
    if (e?.event !== 'inbox' || e.direction !== 'from-worker' || !['help', 'clarify'].includes(e.kind)) continue;
    if (e.task && landed.has(e.task)) continue;
    const key = e.messageId || `${e.task ?? ''}:${e.kind}:${e.text ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ task: e.task ?? 'unknown', kind: e.kind, text: String(e.text ?? '').replace(/\s+/g, ' ').trim(), run: e.run ?? null });
  }
  return out;
}

const isQuarantinedTask = (t) => t?.step === 'quarantine' || Boolean(t?.reasons?.some((r) => r?.code === 'quarantined'));

/** Quarantined task IDs recorded in states.json, drain.json or log.jsonl. */
export function quarantinedTasks(d) {
  const ids = new Set();
  for (const s of d.states?.states ?? []) if (isQuarantinedTask(s) && s.id) ids.add(String(s.id));
  const q = d.meta?.quarantined;
  if (Array.isArray(q)) {
    for (const item of q) {
      const id = typeof item === 'string' ? item : item?.task ?? item?.id;
      if (id) ids.add(String(id));
    }
  } else if (q && typeof q === 'object') {
    for (const id of Object.keys(q)) ids.add(String(id));
  }
  for (const e of d.log ?? []) {
    if (!e || typeof e !== 'object') continue;
    const kind = String(e.event ?? e.type ?? e.kind ?? '');
    const code = String(e.code ?? e.reason ?? '');
    if (/quarantin/i.test(kind) || e.step === 'quarantine' || code === 'quarantined') {
      const id = e.task ?? e.task_id ?? e.id;
      if (id) ids.add(String(id));
    }
  }
  return [...ids];
}

const SEAT_BLOCK_CODES = new Set(['seat_rejected', 'seat_unavailable']);

/**
 * Unresolved High-tier independent seat escalations for a drain (T-MXAAXVHL1WFT, AC2 & AC3):
 * `seat_rejected`, `seat_unavailable` (cleared when the task lands DONE/WONTFIX), and `seat_bypassed`.
 * Clears completely once the initiative itself is DONE, WONTFIX, or archived.
 */
export function seatEscalations(d, { byId } = {}) {
  const initRow = byId && d.meta?.initiative ? byId.get(String(d.meta.initiative).toUpperCase()) : null;
  if (initRow && (initRow.status === 'DONE' || initRow.status === 'WONTFIX' || initRow.archived === true)) return [];
  const seen = new Set();
  const out = [];
  const push = (entry) => {
    const key = `${entry.task}:${entry.code}:${entry.pr ?? ''}:${entry.head ?? ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(entry);
  };
  const resolved = (taskId) => {
    const row = byId?.get(taskId);
    return row?.status === 'DONE' || row?.status === 'WONTFIX';
  };
  for (const t of d.report?.blocked ?? []) {
    if (!t?.id || resolved(t.id)) continue;
    for (const r of t.reasons ?? []) {
      if (!SEAT_BLOCK_CODES.has(r?.code)) continue;
      push({
        task: t.id,
        code: r.code,
        pr: r.pr ?? t.pr?.number ?? null,
        head: r.head ?? t.pr?.head ?? null,
        detail: String(r.detail ?? '').replace(/\s+/g, ' ').trim(),
      });
    }
  }
  if (!d.meta?.ended) {
    for (const s of d.states?.states ?? []) {
      if (!s?.id || s.state !== 'blocked' || resolved(s.id)) continue;
      for (const r of s.reasons ?? []) {
        if (!SEAT_BLOCK_CODES.has(r?.code)) continue;
        push({
          task: s.id,
          code: r.code,
          pr: r.pr ?? null,
          head: r.head ?? null,
          detail: String(r.detail ?? '').replace(/\s+/g, ' ').trim(),
        });
      }
    }
  }
  for (const b of d.report?.seat_bypassed ?? []) {
    if (!b || typeof b !== 'object') continue;
    push({
      task: b.task ?? b.id ?? 'unknown',
      code: 'seat_bypassed',
      pr: b.pr ?? null,
      head: b.head ?? null,
      detail: String(b.detail ?? '').replace(/\s+/g, ' ').trim(),
    });
  }
  return out;
}

/** Tripwire events logged by the drain. */
export function tripwireEvents(d) {
  const out = [];
  for (const e of d.log ?? []) {
    if (!e || typeof e !== 'object') continue;
    const kind = String(e.event ?? e.type ?? e.kind ?? '');
    const code = String(e.code ?? e.reason ?? '');
    if (/tripwire/i.test(kind) || TRIPWIRE_CODES.has(code) || (Array.isArray(e.trips) && e.trips.length > 0)) {
      out.push({
        task: e.task ?? e.task_id ?? null,
        code: code || (Array.isArray(e.trips) ? e.trips.map((t) => t.code ?? t).join(', ') : kind),
        detail: e.detail ?? e.reason ?? '',
      });
    }
  }
  return out;
}

/** Landed and total, from the freshest record there is: the report, the tick's snapshot, else the attempts. */
export function progress(d, counts = d.report?.counts) {
  if (counts) {
    const { landed, blocked, failed, pending = 0 } = counts;
    return { landed, total: landed + blocked + failed + pending, known: true };
  }
  if (d.states?.states) {
    const s = d.states.states;
    return { landed: s.filter((x) => x.state === 'landed').length, total: s.length, known: true };
  }
  const landed = new Set(d.attempts.filter((a) => a.outcome === 'landed').map((a) => a.task)).size;
  return { landed, total: null, known: false };
}

const needsBacklog = (d) => d.meta?.ended && d.report?.complete === false;
const reportedClosed = (t) => t.reasons?.length > 0 && t.reasons.every((r) => r.code === 'closed');

/** Reconcile only the report's leftovers. Keep original counts for entries with no current evidence. */
function reconcile(report, byId) {
  const counts = { ...report.counts };
  const remaining = {};
  const closedSince = [];
  for (const kind of ['failed', 'blocked', 'pending']) {
    remaining[kind] = [];
    for (const t of report[kind] ?? []) {
      const row = byId?.get(t.id);
      if (kind === 'blocked' && reportedClosed(t) && row?.status !== 'DONE') {
        counts.blocked--;
      } else if (row?.status === 'DONE' || row?.status === 'WONTFIX') {
        counts[kind]--;
        if (row.status === 'DONE') counts.landed++;
        closedSince.push({ id: t.id, status: row.status });
      } else {
        remaining[kind].push(row?.archived && t.route ? { ...t, route: null } : t);
      }
    }
  }
  return { counts, remaining, closedSince };
}

/**
 * A drain's state, pure over its records, loop liveness and the main checkout's backlog rows.
 * For an incomplete report, DONE leftovers landed since the drain ended and WONTFIX closes a leftover.
 * The view judges these statuses without rewriting report.json.
 *   unreadable  drain.json could not be read
 *   complete    ended, the report is complete, every leftover has closed, or the initiative itself is DONE, WONTFIX or archived
 *   ended       the report still has open failed, blocked or pending tasks
 *   needs you   a live worker asked for input, or an ended drain has no readable report
 *   stalled     not ended, and the loop's process is gone (killed, a reboot): rerunning the command resumes it
 *   stopping    STOP is present: no new launches, live runs finishing
 *   holding     the machine or CI refused the last launch, and nothing has cleared it
 *   working     a run is live or launching
 *   waiting     the loop is alive with nothing live: pull requests or dependencies pending
 */
export function drainState(d, { alive = false, byId } = {}) {
  const meta = d.meta;
  const live = d.attempts.filter((a) => LIVE.has(a.outcome)).length;
  const overlay = meta?.ended && d.report?.counts ? reconcile(d.report, needsBacklog(d) ? byId : undefined) : null;
  const base = { live, ...progress(d, overlay?.counts), ...(overlay && { overlay }) };
  if (!meta) return { word: 'unreadable', ...base, why: 'drain.json could not be read' };
  if (meta.ended) {
    if (d.report?.complete) return { word: 'complete', ...base, why: `ended ${meta.ended_by ?? ''}`.trim() };
    if (!overlay) return { word: 'needs you', ...base, total: null, known: false, why: 'its report is missing' };
    const c = overlay.counts;
    if (!c.failed && !c.blocked && !c.pending) {
      const verb = overlay.closedSince.every((t) => t.status === 'DONE') ? 'landed' : 'closed';
      const why = overlay.closedSince.length ? `leftovers ${verb} since the drain ended` : 'no open leftovers';
      return { word: 'complete', ...base, why };
    }
    // The operator closed the initiative itself: what its report left over is settled with it.
    const initiative = byId && meta.initiative ? byId.get(String(meta.initiative).toUpperCase()) : null;
    if (initiative?.status === 'DONE' || initiative?.status === 'WONTFIX' || initiative?.archived === true) return { word: 'complete', ...base, why: 'initiative closed' };
    const why = [c.failed && `${c.failed} failed`, c.blocked && `${c.blocked} blocked`, c.pending && `${c.pending} pending`].filter(Boolean).join(', ');
    return { word: 'ended', ...base, why };
  }
  if (!alive) return { word: 'stalled', ...base, why: `loop gone${Number.isInteger(meta.pid) ? ` (pid ${meta.pid})` : ''}` };
  if (d.stop) return { word: 'stopping', ...base, why: `${plural(live, 'run')} finishing` };
  const questions = openInboxQuestions(d);
  if (questions.length) {
    const first = questions[0];
    const clip = first.text.length > 60 ? `${first.text.slice(0, 59)}…` : first.text;
    const why = questions.length === 1 ? `${first.kind} (${first.task}): ${clip || 'worker asked for input'}` : `${questions.length} worker questions`;
    return { word: 'needs you', ...base, why, questions };
  }
  const hold = openHold(d.log);
  if (hold) return { word: 'holding', ...base, why: (hold.reasons ?? []).join('; ') || 'capacity refused a launch', since: hold.at };
  if (live) return { word: 'working', ...base, why: `${live} live` };
  return { word: 'waiting', ...base, why: 'nothing free to launch' };
}

// ── the Ops row and pane ──

const shortId = (id) => String(id);
const fraction = (s) => (s.total != null ? `${s.landed}/${s.total} landed` : `${s.landed} landed`);

/** The Ops row: "<level>\t<label>". One drain shows its own state; several show counts by state. */
export function drainRow(judged) {
  if (!judged.length) return 'idle\tDRAIN: an initiative, unattended';
  const level = LEVELS.find((l) => judged.some(({ state }) => STATES[state.word].level === l)) ?? 'idle';
  const current = judged.filter(({ state }) => !['complete'].includes(state.word));
  if (!current.length) return `idle\tDRAIN: an initiative, unattended · last ${shortId(judged[0].d.id)} complete`;
  if (current.length === 1) {
    const { d, state } = current[0];
    const tail = state.word === 'working' ? fraction(state) : state.word === 'waiting' ? `${state.why} · ${fraction(state)}` : state.why;
    return `${level}\tDRAIN · ${state.word} · ${shortId(d.id)} · ${tail}`;
  }
  const counts = new Map();
  for (const { state } of current) counts.set(state.word, (counts.get(state.word) ?? 0) + 1);
  const order = Object.keys(STATES);
  return `${level}\tDRAIN · ${[...counts].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([w, n]) => `${n} ${w === 'needs you' && n > 1 ? 'need you' : w}`).join(' · ')}`;
}

// Leave a cell (or percentage point) for open leftovers when rounding a nearly complete drain.
const filled = (done, total, width, open) => Math.max(0, Math.min(open ? width - 1 : width, Math.round(done / total * width)));

/** A progress bar of `width` cells: █ landed, ░ left. */
export function bar(done, total, width = 24, open = false) {
  if (!total) return paint('dim', '░'.repeat(width));
  const n = filled(done, total, width, open);
  return `${paint('ok', '█'.repeat(n))}${paint('dim', '░'.repeat(width - n))}`;
}

const stateLabel = (state) => paint(STATES[state.word].role, state.word);
const glyph = (state) => paint(STATES[state.word].role, STATES[state.word].glyph);

/** The Ops pane: what DRAIN is, the drains this checkout holds, and the grant. */
export function drainPane(judged, { grant = null } = {}) {
  const lines = [
    paint('bold', 'DRAIN: work through an initiative while you are away'),
    'Starts a headless agent on each of an initiative\'s tasks as it becomes free, up to the',
    'grant\'s workers, and keeps going until nothing is left. The loop makes no model call.',
    '',
    paint('info', 'Drains on this checkout'),
  ];
  if (!judged.length) lines.push(paint('dim', '  none yet: enter, then New drain'));
  for (const { d, state } of judged) {
    const quar = quarantinedTasks(d), trips = tripwireEvents(d);
    const extras = [
      state.live ? `${state.live} live` : '',
      quar.length ? `${quar.length} quarantined` : '',
      trips.length ? `${plural(trips.length, 'tripwire')}` : '',
    ].filter(Boolean).join(' · ');
    lines.push(`${glyph(state)} ${d.id}  ${stateLabel(state)} ${paint('dim', `· ${fraction(state)}${extras ? ` · ${extras}` : ''}`)}`);
    if (state.total) {
      const open = state.word === 'ended';
      const percent = filled(state.landed, state.total, 100, open);
      lines.push(`  ${bar(state.landed, state.total, 26, open)}  ${paint('dim', `${percent}%`)}`);
    }
    if (state.word === 'ended' || STATES[state.word].level === 'needs') lines.push(`  ${paint('warn', state.why)}`);
  }
  const backlogError = judged.find(({ state }) => state.backlogError)?.state.backlogError;
  if (backlogError) lines.push(paint('warn', `Backlog read failed: ${backlogError}`));
  lines.push('', paint('info', 'Grant'));
  lines.push(grant?.problem ? `${paint('fail', '✗')} ${grant.problem}`
    : `${paint('ok', '✓')} ${grant.file} ${paint('dim', `· at most ${plural(grant.workers, 'worker')} · this backlog only`)}`);
  // DRAIN-TRIAL: the mockup shows "Capacity now" (load and CI) here. It costs an `orbit load check` and an Actions
  // read on every pane build; decide after the trial whether the menu pane carries it or only the detail does.
  lines.push('', paint('dim', 'enter opens the drain list · New drain starts one there'));
  return lines.join('\n');
}

// ── the drain list and one drain's detail ──

/** The drain list's rows: running first, then ended, then the New drain row. */
export function drainRows(judged) {
  const running = judged.filter(({ d }) => !d.meta?.ended), ended = judged.filter(({ d }) => d.meta?.ended);
  return [...running, ...ended].map(({ d, state }) => `${d.id}\t${glyph(state)} ${d.id} ${stateLabel(state)}${d.meta?.ended && state.word !== 'ended' ? paint('dim', ' · ended') : ''}`)
    .concat(`__new__\t${paint('accent', '＋')} New drain`).join('\n');
}

const minutes = (ms) => {
  const m = Math.max(0, Math.round(ms / 60_000));
  return m < 60 ? `${m} m` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} m`;
};
const ago = (at, now) => {
  const s = Math.max(0, Math.round((now - Date.parse(at)) / 1000));
  return Number.isFinite(s) ? (s < 90 ? `${s} s ago` : `${minutes(s * 1000)} ago`) : 'unknown';
};
const TASK = {
  landed: ['✓', 'ok'], running: ['⠋', 'spinner'], 'waiting-pr': ['⏳', 'warn'], retry: ['↻', 'accent'], failed: ['✗', 'fail'],
  quarantined: ['⊘', 'fail'], free: ['▸', 'accent'], waiting: ['○', 'dim'], blocked: ['⚠', 'warn'],
};
const evidenceOf = (a) => (a.run_dir ? readJson(join(a.run_dir, 'evidence.json')) : null);
const costOf = (a) => {
  const c = evidenceOf(a)?.cost_usd;
  return typeof c === 'number' && Number.isFinite(c) ? c : null;
};
const tokensOfAttempt = (a) => {
  const u = evidenceOf(a)?.usage;
  if (!u || typeof u !== 'object') return 0;
  return ['input', 'cache_creation', 'cache_read', 'output'].reduce((n, k) => n + (Number.isFinite(u[k]) ? u[k] : 0), 0);
};
const isSubscriptionAttempt = (a) => {
  if (costOf(a) !== null) return false;
  return ['codex', 'antigravity'].includes(a.provider) || tokensOfAttempt(a) > 0;
};
export function formatSpend(attempts) {
  let usd = 0, metered = false, sub = false, tokens = 0;
  for (const a of attempts) {
    const c = costOf(a);
    if (c !== null) { usd += c; metered = true; }
    else if (isSubscriptionAttempt(a)) sub = true;
    tokens += tokensOfAttempt(a);
  }
  const tokStr = tokens > 0 ? ` · ${tokens >= 1_000_000 ? `${(tokens / 1_000_000).toFixed(2)}M` : tokens >= 1_000 ? `${Math.round(tokens / 1_000)}k` : tokens} tok` : '';
  if (!metered && sub) return { usd: 0, metered: false, sub: true, tokens, label: `— (sub)${tokStr}` };
  return { usd, metered, sub, tokens, label: `USD ${usd.toFixed(2)}${sub ? ' + sub' : ''}${tokStr}` };
}

/** One task's line in the live detail: its state from the tick's snapshot, its attempts from attempts.jsonl. */
function taskLine(t, attempts, { now }) {
  const displayState = isQuarantinedTask(t) ? 'quarantined' : t.state;
  const [g, role] = TASK[displayState] ?? ['·', 'dim'];
  const mine = attempts.filter((a) => a.task === t.id && ['live', 'ended', 'landed'].includes(a.outcome));
  const last = mine.at(-1);
  const facts = [];
  if (t.state === 'running' && last) facts.push(`attempt ${last.attempt}${last.attempt > 1 ? ', continuing in its worktree' : ''}`, minutes(now - Date.parse(last.at)));
  else if (mine.length) facts.push(plural(mine.length, 'run'));
  const sp = formatSpend(mine);
  if (sp.metered && sp.usd > 0) facts.push(`USD ${sp.usd.toFixed(2)}`);
  else if (sp.sub) facts.push('— (sub)');
  if (['waiting-pr', 'blocked', 'waiting', 'failed', 'quarantined'].includes(displayState) && t.reasons?.length) facts.push(t.reasons.map((r) => r.detail).join('; '));
  const flag = t.state === 'failed' || t.state === 'blocked' || displayState === 'quarantined' ? ` ${paint('boldInput', '✋ needs you')}` : '';
  return `${paint(role, g)} ${t.id.padEnd(16)} ${paint(role, displayState.padEnd(11))}${flag} ${paint('dim', facts.join(' · '))}`;
}

/** The detail of a drain whose loop has not ended. */
export function liveDetail(d, state, { now = Date.now() } = {}) {
  const meta = d.meta ?? {};
  const sp = formatSpend(d.attempts);
  const spend = sp.usd;
  const limits = meta.limits ?? {};
  const lines = [
    paint('bold', `Drain ${d.id}: ${meta.initiative ?? ''}`),
    // DRAIN-TRIAL: the initiative's title is not in drain.json; the mockup shows it. Add it to drain.json at start,
    // or read it from the backlog here, once the trial shows which the operator needs.
    '',
    `${paint('info', 'Landed ')}  ${bar(state.landed, state.total ?? 0, 28)}  ${state.total != null ? `${state.landed}/${state.total}` : `${state.landed} landed`}`,
    `${paint('info', 'Spend  ')}  ${limits.budget_usd ? bar(spend, limits.budget_usd, 28) : paint('dim', '░'.repeat(28))}  ${sp.label}${limits.budget_usd ? ` of ${limits.budget_usd}` : paint('dim', ' · no budget set')}`,
    '',
    `${paint('info', 'State:')} ${stateLabel(state)}: ${state.why}${meta.started ? paint('dim', ` · since ${meta.started} · ${minutes(now - Date.parse(meta.started))}`) : ''}`,
    `${paint('info', 'Heartbeat:')} tick ${meta.ticks ?? 0} ${paint('dim', '·')} ${meta.last_tick ? ago(meta.last_tick, now) : 'none yet'}${Number.isInteger(meta.pid) ? paint('dim', ` · loop pid ${meta.pid}`) : ''}`,
  ];
  if (state.word === 'stalled') lines.push(`${paint('info', 'Next:')} enter resumes it: the same command picks up its state folder`);
  else if (state.word === 'stopping') lines.push(`${paint('info', 'Next:')} live runs finish, then the loop writes its report`);
  else if (d.states?.order?.length) lines.push(`${paint('info', 'Next:')} launch ${d.states.order.join(', ')} as workers free up`);
  const questions = openInboxQuestions(d);
  if (questions.length) {
    lines.push('', paint('boldInput', `Inbox questions · ${questions.length}`));
    for (const q of questions) lines.push(`  ${paint('input', '✋')} ${q.task} ${paint('dim', `[${q.kind}]`)} ${q.text}`);
  }
  lines.push('', paint('info', 'Tasks'));
  if (d.states?.states?.length) for (const t of d.states.states) lines.push(taskLine(t, d.attempts, { now }));
  else {
    // Before the loop's first tick (or from a loop older than states.json) only the launched tasks are known.
    const tasks = [...new Set(d.attempts.map((a) => a.task))];
    if (!tasks.length) lines.push(paint('dim', '  none launched yet; the first tick lists the scope'));
    for (const id of tasks) {
      const last = d.attempts.filter((a) => a.task === id).at(-1);
      lines.push(`${paint('dim', '·')} ${id.padEnd(16)} ${paint('dim', `${last.outcome} · attempt ${last.attempt}`)}`);
    }
  }
  const hold = openHold(d.log);
  lines.push('', `${paint('info', 'Holds:')} ${hold ? paint('warn', `${(hold.reasons ?? []).join('; ')} since ${hold.at}`) : 'none'}`);
  const quar = quarantinedTasks(d), trips = tripwireEvents(d);
  if (quar.length || trips.length) {
    const parts = [quar.length ? `${quar.length} quarantined (${quar.join(', ')})` : '', trips.length ? `${plural(trips.length, 'tripwire')} (${[...new Set(trips.map((t) => t.code))].join(', ')})` : ''].filter(Boolean);
    lines.push(`${paint('info', 'Safety:')} ${paint('warn', parts.join(' · '))}`);
  }
  const limitParts = [
    `budget ${limits.budget_usd ?? 'none'}`,
    ...(limits.budget_tokens != null ? [`tokens ${sp.tokens}/${limits.budget_tokens}`] : []),
    ...(limits.budget_wall_minutes != null ? [`wall ${limits.budget_wall_minutes} m`] : []),
    `wall clock ${limits.wall_clock_hours ?? 'none'} h`,
    `workers ${limits.workers ?? '?'}`,
    `--hard ${limits.hard ? 'on' : 'off'}`,
  ];
  lines.push(`${paint('info', 'Limits:')} ${paint('dim', limitParts.join(' · '))}`);
  const warnings = d.log.filter((e) => e.event === 'limit-warning');
  for (const w of warnings) lines.push(`  ${paint('warn', '⚠')} ${w.kind}: ${w.detail}`);
  const gate = d.meta?.socrates_gate ?? d.states?.socrates_gate ?? null;
  if (gate && typeof gate === 'object') {
    const gateRole = gate.ok ? 'ok' : gate.skipped ? 'dim' : 'warn';
    const gateLabel = gate.ok ? 'passed' : gate.skipped ? 'skipped' : `blocked (${gate.reason ?? 'review required'})`;
    lines.push(`${paint('info', 'Socrates gate:')} ${paint(gateRole, gateLabel)}`);
  }
  lines.push(`${paint('info', 'Grant:')} ${meta.grant ?? 'unknown'}${d.log.some((e) => e.grant_changed_from) ? paint('warn', ' · changed between runs') : paint('dim', ' · unchanged since start')}`);
  return lines.join('\n');
}

/** The detail of a drain that ended: its report, routed items first, as Program status's completion view orders it. */
export function reportDetail(d, state, { now = Date.now() } = {}) {
  const r = d.report ?? {};
  const remaining = state.overlay?.remaining ?? r;
  const closedSince = state.overlay?.closedSince ?? [];
  const timing = [
    `ended by ${r.ended_by ?? d.meta?.ended_by ?? 'unknown'}`,
    r.started && `started ${r.started}`,
    r.ended ? `report as of ${r.ended} · ${ago(r.ended, now)}` : `ended ${d.meta?.ended} · report time unavailable`,
  ].filter(Boolean).join(' · ');
  const lines = [
    paint('bold', `Drain ${d.id}: ${r.initiative?.id ?? d.meta?.initiative ?? ''} ${r.initiative?.title ?? ''}`.trimEnd()),
    `${paint('info', 'State:')} ${stateLabel(state)} ${paint('dim', `· ${timing}`)}`,
    `${paint('info', 'Landed ')}  ${bar(state.landed, state.total ?? 0, 28, state.word === 'ended')}  ${state.landed}/${state.total ?? '?'} ${paint('dim', `· spend USD ${r.spend_usd ?? 0}${r.counts?.landed ? ` · USD ${(r.spend_usd / r.counts.landed).toFixed(2)} a landed task` : ''}`)}`,
    '',
  ];
  if (state.backlogError) lines.push(paint('warn', `Backlog read failed: ${state.backlogError}`), '');
  const routed = [...(remaining.failed ?? []).map((t) => ({ t, kind: 'failed' })), ...(remaining.blocked ?? []).filter((t) => !reportedClosed(t)).map((t) => ({ t, kind: 'blocked' }))];
  lines.push(`${paint('boldInput', 'Routed to you')} ${paint('dim', `· ${routed.length}`)}`);
  if (!routed.length) lines.push(paint('dim', '  nothing'));
  for (const { t, kind } of routed) {
    lines.push(`${paint(kind === 'failed' ? 'fail' : 'warn', kind === 'failed' ? '✗' : '⚠')} ${t.id} ${paint(kind === 'failed' ? 'fail' : 'warn', kind)} ${paint('dim', `· ${kind === 'failed' ? `${t.attempts} runs ended without landing` : (t.reasons ?? []).map((x) => `${x.code}: ${x.detail}`).join('; ')}`)}`);
    if (t.route?.command) lines.push(`    ${paint('accent', 'r')} ${paint('dim', t.route.command)}`);
    if (t.pr?.url) lines.push(`    ${paint('accent', 'p')} ${paint('dim', `pull request #${t.pr.number} ${String(t.pr.state ?? '').toLowerCase()}`)}`);
  }
  if (r.seat_bypassed?.length) {
    lines.push('', `${paint('boldInput', 'Seat bypassed')} ${paint('dim', `· ${r.seat_bypassed.length}`)}`);
    for (const b of r.seat_bypassed) lines.push(`${paint('fail', '⚠')} ${b.task} ${paint('dim', `· ${b.detail}`)}`);
  }
  if (remaining.pending?.length) {
    lines.push('', `${paint('info', 'Pending')} ${paint('dim', `· minted on a branch that has not landed · ${remaining.pending.length}`)}`);
    for (const t of remaining.pending) lines.push(`${paint('dim', '○')} ${t.id} ${t.title} ${paint('dim', `· by ${t.minted_by}`)}`);
  }
  lines.push('', `${paint('info', 'Tasks closed')} ${paint('dim', `· ${(r.landed?.length ?? 0) + closedSince.length}`)}`);
  for (const t of r.landed ?? []) lines.push(`${paint('ok', '✓')} ${t.id} ${paint('dim', t.pr ? `#${t.pr.number}${t.attempts > 1 ? ` · on run ${t.attempts}` : ''}` : (t.note ?? ''))}`);
  for (const t of closedSince) {
    const landed = t.status === 'DONE';
    lines.push(`${landed ? paint('ok', '✓') : paint('dim', '·')} ${t.id} ${paint('dim', landed ? 'landed since the drain ended' : 'closed WONTFIX')}`);
  }
  if (r.found?.length) {
    lines.push('', `${paint('info', 'Found work')} ${paint('dim', `· listed by agents, not minted · ${r.found.reduce((n, f) => n + f.lines.length, 0)}`)}`);
    for (const f of r.found) for (const l of f.lines) lines.push(`${paint('dim', `from ${f.task}:`)} ${l}`);
  }
  lines.push('', paint('info', 'Holds and limits'));
  const quar = quarantinedTasks(d), trips = tripwireEvents(d);
  if (quar.length) lines.push(`${paint('fail', '⊘')} quarantined: ${quar.join(', ')}`);
  for (const t of trips) lines.push(`${paint('warn', '⚠')} tripwire ${t.code}${t.task ? ` (${t.task})` : ''}${t.detail ? ` · ${t.detail}` : ''}`);
  for (const h of r.holds ?? []) lines.push(`${paint('warn', '⚠')} ${h.at} → ${h.cleared_at ?? 'the end'} ${paint('dim', `· ${(h.reasons ?? []).join('; ')}`)}`);
  for (const w of r.limit_warnings ?? []) lines.push(`${paint('warn', '⚠')} ${w.kind}: ${w.detail}${w.hard ? ' (hard: launches stopped)' : ''}`);
  if (!(r.holds?.length || r.limit_warnings?.length || quar.length || trips.length)) lines.push(paint('dim', 'no holds · no limit warnings'));
  lines.push('', paint('dim', `Full report: ${join(d.dir, 'REPORT.md')}`));
  return lines.join('\n');
}

export const drainDetail = (d, state, opts) => (d.meta?.ended ? reportDetail(d, state, opts) : liveDetail(d, state, opts));

// ── the new-drain picker ──

/**
 * Initiatives a drain could take: open EN rows that name members (delivery_map.mjs), with their member counts.
 * DRAIN-TRIAL: an EN with ordinary dependencies also names members, so it lists here too. Decide after the trial
 * whether initiatives get a marker of their own (a tag or kind) so this list holds only real umbrellas.
 */
export function initiativeChoices(all, deliveryMap) {
  const open = new Set(['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED']);
  return all.filter((r) => r.type === 'EN' && open.has(r.status) && !r.archived).flatMap((r) => {
    const map = deliveryMap(r.id, all);
    const members = (map?.members ?? []).filter((m) => m.id !== r.id);
    if (!members.length) return [];
    const done = members.filter((m) => m.status === 'DONE' || m.status === 'WONTFIX').length;
    const points = members.reduce((n, m) => n + (Number(m.points) || 0), 0);
    return [{ id: r.id, title: r.title, members: members.length, open: members.length - done, points, missing: map.missing?.length ?? 0 }];
  }).filter((c) => c.open > 0).sort((a, b) => (a.missing - b.missing) || (b.open - a.open) || a.id.localeCompare(b.id));
}

export function initiativeRows(choices) {
  return choices.map((c) => `${c.id}\t${c.missing ? paint('fail', '✗') : paint('accent', '▸')} ${c.id} ${paint('dim', `· ${plural(c.open, 'open task')} of ${c.members} · ${c.points} pts${c.missing ? ` · ${c.missing} missing` : ''}`)}  ${paint('secondary', c.title ?? '')}`).join('\n');
}

// ── the CLI ──

async function context(repo) {
  const [{ stateRoot, readGrant }, { loadProject }] = await Promise.all([import('./drain.mjs'), import('../plugin/lib/config.mjs')]);
  const main = resolve(repo);
  let grant;
  try { grant = readGrant(main); } catch (e) { grant = { problem: e.message }; }
  try { loadProject(main); } catch { /* the view reads what it can */ }
  return { main, root: stateRoot(main), grant };
}

export async function judgeAll(drains, loadRows, isAlive = loopAlive) {
  let byId, backlogError;
  if (drains.some(needsBacklog)) {
    try { byId = new Map((await loadRows()).map((row) => [row.id, row])); }
    catch (err) { backlogError = err?.message || String(err); }
  }
  return drains.map((d) => {
    const state = drainState(d, { byId, alive: !d.meta?.ended && isAlive(d.meta) });
    if (backlogError && needsBacklog(d)) state.backlogError = backlogError;
    return { d, state };
  });
}

export async function main(argv) {
  const at = argv.indexOf('--repo');
  const repo = at >= 0 ? argv[at + 1] : process.cwd();
  const args = argv.filter((_, i) => i !== at && i !== at + 1);
  const [cmd, arg] = args;
  const ctx = await context(repo);
  const loadRows = async () => {
    const { ledger, backlogOf } = await import('./backlog_cli.mjs');
    return ledger(backlogOf(ctx.main)).all;
  };
  const one = () => {
    const dir = join(ctx.root, 'drain', String(arg ?? '').toLowerCase());
    if (!arg || !existsSync(dir)) throw new Error(`no drain ${arg ?? '(none named)'} in ${join(ctx.root, 'drain')}`);
    return readDrain(dir);
  };
  switch (cmd) {
    case 'pane': {
      const judged = await judgeAll(readDrains(ctx.root), loadRows);
      const rf = args.find((a) => a.startsWith('--row-file='))?.slice('--row-file='.length) ?? (args.includes('--row-file') ? args[args.indexOf('--row-file') + 1] : null);
      if (rf) writeFileSync(rf, `${drainRow(judged)}\n`);
      process.stdout.write(`${drainPane(judged, { grant: ctx.grant })}\n`);
      return 0;
    }
    case 'rows': process.stdout.write(`${drainRows(await judgeAll(readDrains(ctx.root), loadRows))}\n`); return 0;
    case 'detail': {
      if (arg === '__new__') { process.stdout.write('Pick an initiative, check what the drain would launch, then start it.\n'); return 0; }
      const [{ d, state }] = await judgeAll([one()], loadRows);
      process.stdout.write(`${drainDetail(d, state)}\n`);
      return 0;
    }
    case 'state': process.stdout.write(`${(await judgeAll([one()], loadRows))[0].state.word}\n`); return 0;
    case 'grant': if (!ctx.grant.problem) process.stdout.write(`${ctx.grant.workers}\n`); return ctx.grant.problem ? 1 : 0;
    case 'initiatives': case 'initiative': {
      const [all, { deliveryMap }] = await Promise.all([loadRows(), import('./delivery_map.mjs')]);
      const choices = initiativeChoices(all, deliveryMap);
      if (cmd === 'initiatives') { process.stdout.write(`${initiativeRows(choices)}\n`); return 0; }
      const c = choices.find((x) => x.id === String(arg).toUpperCase());
      process.stdout.write(`${c ? `${paint('bold', `${c.id} ${c.title ?? ''}`)}\n${paint('dim', `${plural(c.open, 'open task')} of ${c.members} · ${c.points} pts`)}` : `${arg}: not an open initiative`}\n`
        + `${ctx.grant.problem ? `${paint('fail', '✗')} ${ctx.grant.problem}` : `${paint('ok', '✓')} grant ${ctx.grant.file} ${paint('dim', `· at most ${plural(ctx.grant.workers, 'worker')}`)}`}\n\n`);
      return 0;
    }
    case 'stop': {
      const d = one();
      if (d.meta?.ended) throw new Error(`drain ${d.id} has ended; there is nothing to stop`);
      writeFileSync(join(d.dir, 'STOP'), `stopped from Ops at ${new Date().toISOString()}\n`);
      process.stdout.write(`STOP ${d.id} · no new launches · ${plural(d.attempts.filter((a) => LIVE.has(a.outcome)).length, 'run')} finishing\n`);
      return 0;
    }
    default:
      throw new Error('usage: drain_view.mjs --repo <main> pane [--row-file f] | rows | detail <id> | state <id> | grant | initiatives | initiative <EN-id> | stop <id>');
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { process.stderr.write(`drain_view: ${e.message}\n`); process.exitCode = 1; });
}
