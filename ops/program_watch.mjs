#!/usr/bin/env node
// Ops PROGRAMS' read-only browser: local status, then committed records when runtime state is gone.
// Live detail uses `program status`, never `next` (which writes). No model calls or fresh network probes.
import { existsSync, readdirSync, writeFileSync, writeSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { ansiPattern, ansiPrefix, ansiTokens, paint, reset } from './style.mjs';
import { fingerprint, probe, programFiles, reloadAction } from './change_probe.mjs';

const SELF = fileURLToPath(import.meta.url);

/**
 * `--changed --programs <dir> --runs <dir> --stamp <file>`, the view's tick: prints the fzf action that redraws
 * the rows and the preview when a program's program.json or log.jsonl, or a member run's log.jsonl, changed
 * since the stamp, and nothing otherwise. It writes only the stamp.
 */
function changedMain(args) {
  try {
    const { values: v } = parseArgs({ args, options: {
      changed: { type: 'boolean' }, repo: { type: 'string' }, programs: { type: 'string' }, runs: { type: 'string' }, stamp: { type: 'string' },
    } });
    if (!v.programs || !v.runs || !v.stamp) throw new Error('--changed needs --programs, --runs and --stamp');
    const programs = path.resolve(v.programs), runs = path.resolve(v.runs);
    const draw = [process.execPath, SELF, ...(v.repo ? ['--repo', path.resolve(v.repo)] : []), '--programs', programs];
    const action = probe(v.stamp, fingerprint(programFiles(programs, runs)), reloadAction(draw));
    if (action) writeSync(1, `${action}\n`);
    return 0;
  } catch (e) { console.error(`program_watch: ${e.message}`); return 2; }
}

// The tick answers before the views' modules load: under 50 ms besides node's own start.
const isMain = process.argv[1] && path.resolve(process.argv[1]) === SELF;
if (isMain && process.argv.includes('--changed')) process.exit(changedMain(process.argv.slice(2)));

const [{ mainCheckout, programDir, programsDir, queryProgram }, { pidAlive, readLog }, { age: ago, bar, browserRows: runRows, readRuns, runLine, tile },
  { visibleWidth }, { committedDetail, committedPrograms }] = await Promise.all([
  import('../chain/program.mjs'), import('../chain/run.mjs'), import('./chain_watch.mjs'), import('./clean_view.mjs'), import('./program_record.mjs')]);

const EMPTY = 'No program has been initialised yet and no committed program record is available. Programs are retired. Use DRAIN (orbit drain) to run a set of tasks; the project needs its own drain.grant.';

export function readPrograms(dir, { root } = {}) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); }
  catch (e) { if (e.code === 'ENOENT') entries = []; else throw e; }
  const local = entries.filter(entry => {
    if (!entry.isDirectory()) return false;
    // Only program ids can become fzf keys and command arguments; ignore unrelated directories.
    try { return existsSync(path.join(programDir(entry.name, dir), 'program.json')); }
    catch { return false; }
  }).map(entry => entry.name);
  return [...new Set([...local, ...committedPrograms(root).keys()])].sort();
}

const STATE_COLOURS = { ok: 'ok', warn: 'warn', fail: 'fail', input: 'input', dim: 'dim' };
const state = (name, role, since, text) => ({ name, role, since: since ?? null, text });

// A wait only the operator ends: a logged hold the wait names, a parked worktree wait, an untimed HOLD.
function operatorHolds(status) {
  const { decision, worktree_wait } = status;
  const heldIds = new Set([decision.held ?? []].flat().map(h => h.id));
  const logged = decision.action === 'wait' ? (status.holds ?? []).filter(h => heldIds.has(h.id)) : [];
  return [...logged.map(h => ({ what: h.reason, ts: h.ts, clears: `orbit chain program wake ${status.program} --release ${h.id}` })),
    ...(worktree_wait?.parked ? [{ what: 'worktree', ts: worktree_wait.held_since, clears: `orbit chain program wake ${status.program}` }] : []),
    ...('hold_until' in decision && decision.hold_until === null ? [{ what: 'usage-limit', ts: null, clears: `remove the runs folder's HOLD, then orbit chain program wake ${status.program}` }] : [])];
}

// What is gone when nothing will move the program, from the status's `gone` (or its waiter, for an older status).
const goneWhat = status => {
  const what = status.gone?.what ?? (status.waiter ? 'waiter' : 'none');
  return what === 'none' ? 'no waiter' : `${what} gone`;
};

/**
 * One state a program, pure over the status query (or `{ recorded: true }` for a committed record with no local
 * state, or `{ error }` for one the query could not read): `{ name, role, since, text }`, the list's label, its
 * colour role, when the state began and the detail's `State:` line. The words say who owns the next move
 * (docs/research/orchestrator-legibility.md, "Status surface"). Precedence: a terminal reason (`complete`,
 * `stopped`, `ended: <reason>`), the drain (`stopping`), `working` (a member run live or starting, or a boundary
 * session deciding), `held` (only the operator moves it: a logged hold the wait names, a parked worktree wait or an
 * untimed HOLD; its text starts `needs you`), `parked` (a live waiter re-enters it at its next wake, rechecking any
 * admission hold or worktree wait), else `stalled`: nothing will move it, and its text names what is gone.
 * The program log's entries, when given, date a working member run from its `run-started`.
 */
export function programState(status, { entries = [] } = {}) {
  if (status.error) return state('unreadable', 'fail', null, `unreadable: ${status.error}`);
  if (status.recorded) return state('recorded', 'dim', null, 'recorded: committed record only');
  const { terminal, stopping, waiter, waiter_alive, boundary, boundary_alive, worktree_wait } = status;
  const at = ts => (ts ? ` at ${ts}` : ''), since = ts => (ts ? ` since ${ts}` : '');
  if (terminal) {
    return terminal.reason === 'program-complete' ? state('complete', 'dim', terminal.at, `complete${at(terminal.at)}`)
      : terminal.reason === 'operator' ? state('stopped', 'dim', terminal.at, `stopped by operator${at(terminal.at)}`)
      : state(`ended: ${terminal.reason}`, 'dim', terminal.at, `ended: ${terminal.reason}${at(terminal.at)}`);
  }
  if (stopping) return state('stopping', 'warn', stopping.since, `stopping: ${stopping.reason}${since(stopping.since)}`);
  const running = status.lanes.flatMap(l => [...l.live, ...l.starting.map(s => s.run_id)]);
  if (running.length) {
    const started = entries.findLast(e => e.event === 'run-started' && running.includes(e.run_id))?.ts ?? null;
    return state('working', 'ok', started, `working: member run${running.length > 1 ? 's' : ''} ${running.join(', ')}${since(started)}`);
  }
  if (boundary_alive) return state('working', 'ok', boundary.since, `working: boundary session · lease ${boundary.lease}${since(boundary.since)}`);
  const first = list => list.map(h => h.ts).filter(Boolean).sort()[0] ?? null;
  const held = operatorHolds(status);
  if (held.length) {
    const from = first(held);
    return state('held', 'input', from, `needs you: ${[...new Set(held.map(h => h.what))].join(', ')}${since(from)} · ${held[0].clears}`);
  }
  if (waiter_alive) {
    const rechecks = [...(status.admission_holds ?? []).map(h => ({ what: h.codes.join(', '), ts: h.ts })),
      ...(worktree_wait ? [{ what: 'worktree', ts: worktree_wait.held_since }] : [])];
    const from = first(rechecks);
    return state('parked', 'dim', from, `parked: ${rechecks.length ? `${[...new Set(rechecks.map(h => h.what))].join(', ')} · ` : ''}next wake ${waiter.at ?? 'unknown'} by waiter ${waiter.pid}`);
  }
  const from = status.last_event?.ts ?? null;
  return state('stalled', 'fail', from, `stalled: ${goneWhat(status)}${status.gone?.what === 'waiter' || (!status.gone && waiter) ? ` (pid ${waiter.pid})` : status.gone?.what === 'boundary' ? ` (lease ${status.gone.lease})` : ''}${since(from)}`);
}

const when = (ts, at) => `${ts}${Number.isFinite(Date.parse(ts)) ? ` (${Date.parse(ts) > at ? `in ${age(Date.parse(ts) - at)}` : 'due'})` : ''}`;
const joined = parts => parts.filter(v => v !== undefined && v !== null && v !== '').join(' · ');
const WAITS = {
  retry: w => `retry until ${w.until ?? 'unknown'} (${w.code})`, response: w => `${w.action} (${w.code})`,
  hold: w => `held: ${w.reason}`, freeze: w => `frozen: ${w.reason}`, pending: w => `PR #${w.pr ?? '?'} unit ${w.unit} pending acceptance`,
};

/**
 * A lane's line: `lane <i> · <plan> · <provider>/<model> · <state> · <waits on> · last ending: <reason> → <response>`,
 * from the status's lane facts and the program log's latest ending on the lane and the health that answered it.
 */
export function laneLine(lane, entries = []) {
  const e = lane.engine;
  const engine = e ? `${e.provider ?? 'default'}/${e.model ?? 'default'}${e.reason ? ` (${e.reason})` : ''}` : null;
  const ended = entries.findLast(x => ['run-ended', 'start-refused'].includes(x.event) && x.stage === lane.stage && x.lane === lane.lane);
  const health = ended && endingHealth(ended, entries);
  return joined([`lane ${lane.lane}`, lane.plan, engine, lane.state, (lane.waits_on ?? []).map(w => WAITS[w.kind]?.(w) ?? w.kind).join(', '),
    ended ? `last ending: ${ended.reason ?? ended.code}${health ? ` → ${health.response}` : ''}` : null]);
}

/** The health event that answered a run-ended or start-refused ending on its lane, or undefined. */
function endingHealth(ended, entries) {
  const code = ended.code ?? ended.reason?.split(':')[0];
  const ending = ended.event === 'start-refused' ? `start:${ended.attempt}` : `run:${ended.run_id}`;
  return entries.slice(entries.indexOf(ended) + 1).find(x => x.event === 'health' && x.stage === ended.stage && x.lane === ended.lane
    && (x.ending_id ? x.ending_id === ending : x.run_id === ended.run_id) && (x.source_code ?? x.code) === code);
}

/**
 * The legibility lines under Next (docs/research/orchestrator-legibility.md): who fires the next wake, the last
 * recorded decision, what has surfaced for the operator and what clears it, and for a stalled program what is gone,
 * the last event, the logged cause (or that none is logged) and the command that re-enters it.
 */
function legibilityLines(status, current, at) {
  if (!('last_decision' in status)) return []; // an older status without the facts
  const { program, waiter, waiter_alive, boundary, boundary_alive, terminal } = status;
  const out = [];
  if (!terminal && current.name !== 'stopping') {
    out.push(`Next wake: ${current.name === 'held' ? 'none: held for the operator'
      : waiter_alive && waiter.at ? `${when(waiter.at, at)} · by waiter ${waiter.pid}`
      : boundary_alive ? `${status.next_wake ? when(status.next_wake, at) : 'now'} · by boundary lease ${boundary.lease}`
      : current.name === 'stalled' ? 'none: stalled' : 'none: a member run is working'}`);
  }
  const d = status.last_decision;
  out.push(`Last decision: ${d ? joined([d.event, d.last_action ?? d.response ?? d.decision ?? d.outcome, d.reason ?? d.code, d.detail, d.ts]) : 'none logged'}`);
  const surfaced = status.surfaced ?? [];
  out.push(surfaced.length ? `Surfaced: ${surfaced.length} open` : 'Surfaced: nothing open',
    ...surfaced.map(x => `  ${joined([x.since ?? 'undated', x.why, x.clears])}`));
  if (current.name === 'stalled' && status.gone) {
    const g = status.gone, e = status.last_event, c = g.cause;
    out.push(`Gone: ${g.what === 'waiter' ? `waiter ${g.pid} gone (registered ${g.registered_at ?? 'unknown'} for ${g.wake_at ?? 'unknown'}, generation ${g.generation ?? 'unknown'})`
      : g.what === 'boundary' ? `boundary lease ${g.lease} pid ${g.pid} gone without boundary-ended${g.registered_at ? ` (since ${g.registered_at})` : ''}`
      : `no waiter or boundary session${g.registered_at ? ` since the boundary ended at ${g.registered_at}` : ''}`}`,
    `Last event: ${e ? joined([e.event, e.reason ?? e.code, e.detail, e.ts]) : 'none'}`,
    `Cause: ${c ? joined([c.event, c.response, c.reason ?? c.code, c.detail, c.ts]) : 'none logged'}`,
    `Re-enter: orbit chain program wake ${program}`);
  }
  return out;
}

/** The list's rows, `<id>\t<id>  <state>`: the id first (fzf's key, --id-nth=1), then the state painted by its role. */
export function browserRows(rows) {
  const width = Math.max(0, ...rows.map(r => r.id.length));
  return rows.map(r => `${r.id}\t${r.id.padEnd(width)}  ${paint(STATE_COLOURS[r.state.role] ?? 'dim', `${r.state.role === 'input' ? '✋ ' : r.state.role === 'fail' ? '✗ ' : ''}${r.state.name}`)}`).join('\n') || `__empty__\t${EMPTY}`;
}

function readingText(code, r) {
  const unknown = 'reading unavailable';
  switch (code) {
    case 'headroom-memory': return `memory pressure ${{ 1: 'normal', 2: 'warn', 4: 'critical' }[r.memory?.level] ?? unknown}`;
    case 'headroom-cpu': return `CPU idle ${r.cpu_idle_pct ?? '?'}%`;
    case 'headroom-processes': return `processes ${r.processes?.count ?? '?'}/${r.processes?.limit ?? '?'}`;
    case 'headroom-github': return `GitHub ${r.github?.remaining ?? '?'}/${r.github?.limit ?? '?'} remaining${r.github?.reset ? `, reset ${r.github.reset}` : ''}`;
    case 'headroom-ci': return `CI ${r.ci?.queued ?? '?'} queued, ${r.ci?.in_progress ?? '?'} running`;
    case 'headroom-actions-budget': return `Actions $${r.actions?.net ?? '?'} of $${r.actions?.budget ?? '?'}, usage blocked`;
    case 'headroom-quota': return ['claude', 'codex'].flatMap(p => (r[p]?.windows ?? []).map(w => `${p} ${w.label} ${w.pct}%${w.resets_at ? `, reset ${w.resets_at}` : ''}`)).join(', ') || unknown;
    default: return '';
  }
}

const age = ms => ms >= 3_600_000 ? `${Math.floor(ms / 3_600_000)}h ${Math.floor(ms % 3_600_000 / 60_000)}m`
  : ms >= 60_000 ? `${Math.floor(ms / 60_000)}m` : `${Math.floor(ms / 1000)}s`;

// A logged `held` event: what it holds, since when, and the one command that releases it (docs/PROGRAM.md 8.2).
const loggedHoldText = (program, h, at) => [
  `${h.reason}${h.detail ? `: ${h.detail}` : ''}`,
  `scope ${h.scope}`,
  h.effective === 'after-stage' ? `after stage ${h.stage}` : h.stage ? `stage ${h.stage}` : null,
  h.lane === undefined ? null : `lane ${h.lane}`,
  h.task ? `task ${h.task}` : null,
  Number.isFinite(Date.parse(h.ts)) ? `held ${age(Math.max(0, at - Date.parse(h.ts)))}` : null,
  `release: orbit chain program wake ${program} --release ${h.id}`,
].filter(Boolean).join(' · ');

// The program queue (docs/PROGRAM.md 8.2), read-only: what is queued, and a STOP suspension with the recommendation
// the terminal path wrote and the one command that lifts it. The view never resumes a queue.
function queueLines(queue) {
  if (!queue) return [];
  if (queue.error) return [`Queue: unreadable: ${queue.error}`];
  const out = [];
  if (queue.suspended) {
    const s = queue.suspended, r = s.recommendation;
    out.push(`Queue: suspended by STOP of ${s.program} (${s.reason}, scope ${s.scope}) at ${s.at}${r ? ` · ${r.verdict}: ${r.text}` : ''} · resume: orbit chain program queue resume`);
  }
  const queued = queue.programs ?? [];
  if (queued.length) out.push(`Queued: ${queued.length} · next ${queued[0].file}${queued[0].refused ? ` (refused ${queued[0].refused.at}: ${queued[0].refused.error.split('\n')[0]})` : ''}${queue.suspended ? '' : ' · starts when no program is active'}`);
  return out;
}

/**
 * The status query's summary lines: the program's state first (programState), then the ideal next step while
 * one is pending (a terminal program has none), with recorded holds explaining why it has not run.
 */
export function statusDetail(status, { at = Date.now(), entries = [], lanes = true } = {}) {
  const { program, decision, budget, boundary, boundary_alive, waiter, waiter_alive, worktree_wait, terminal } = status;
  const current = programState(status, { entries });
  const holds = status.terminal ? [] : status.admission_holds ?? [];
  const logged = status.terminal ? [] : status.holds ?? [];
  // A wait's `held` is one program hold or a lane's holds and freezes; only logged holds carry a reason.
  const heldIds = new Set([decision.held ?? []].flat().map(h => h.id));
  const why = decision.action === 'wait' ? [...new Set(logged.filter(h => heldIds.has(h.id)).map(h => h.reason))] : [];
  const nextHold = holds.find(h => h.stage === decision.stage && (decision.lane === undefined || h.lane === decision.lane));
  const next = `${decision.action}${nextHold ? ` (held: ${nextHold.codes.join(', ')}, rechecks ${nextHold.recheck ?? 0}/8)` : why.length ? ` (held: ${why.join(', ')})` : ''}`;
  const wake = waiter?.at ?? (worktree_wait ? worktree_wait.next_wake : status.next_wake);
  const waiting = holds.map(h => `${h.codes.map(c => [c, readingText(c, h.readings)].filter(Boolean).join(' · ')).join(', ')} · stage ${h.stage}, lane ${h.lane} · rechecks ${h.recheck ?? 0}/8${h.recheck >= 8 ? ' · parked' : ''}`);
  waiting.push(...logged.map(h => loggedHoldText(program, h, at)));
  if (worktree_wait && !status.terminal) {
    const w = worktree_wait;
    waiting.push(`program worktree · holder ${w.session_id} · pid ${w.pid} · held ${age(w.held_ms)} · rechecks ${w.rechecks}/8 · parked: ${w.parked ? 'yes' : 'no'}`);
  }
  return [
    `Program ${program}`,
    `State: ${paint(current.role, `${current.role === 'input' ? '✋ ' : current.role === 'fail' ? '✗ ' : ''}${current.text}`)}`,
    ...(terminal ? [] : [`Next: ${next}${decision.reason ? ` · ${decision.reason}` : ''}${decision.stage ? ` · stage ${decision.stage}` : ''}`]),
    ...(waiting.length ? [`Waiting on: ${waiting.join('; ')} · next wake: ${wake ?? 'none'}`] : []),
    ...legibilityLines(status, current, at),
    `Budget: $${budget.settled.toFixed(2)} settled · $${budget.outstanding.toFixed(2)} outstanding · $${budget.remaining.toFixed(2)} remaining${budget.cost_unknown ? ' · some costs unknown' : ''}`,
    `Waiter: ${waiter ? (waiter_alive ? 'running' : 'not running') : 'none'} · next wake: ${wake ?? 'none'}`,
    ...(boundary ? [`Boundary: ${boundary_alive ? 'running' : 'dead'} · lease ${boundary.lease} · pid ${boundary.pid}`] : []),
    ...queueLines(status.queue),
    ...(lanes ? status.lanes.map(l => `stage ${l.stage} · ${laneLine(l, entries)}`) : []),
  ].join('\n');
}

const CLOSED = ['accepted', 'skipped', 'superseded'];
const wall = ms => { const m = Math.max(0, Math.round(ms / 60_000)); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };
const titled = (id, rows) => (rows.get(id)?.title ? `${id} ${rows.get(id).title}` : id);

/**
 * Ops PROGRAMS' completion view for a terminal program (complete, stopped or ended), pure over the status query,
 * the program log's entries, the member runs (chain_watch readRuns rows) and the backlog records. In order:
 * the headline (the State line, then the first and last event times and the wall-clock duration); Routed to you,
 * the only part that needs action: the status's surfaced items (surfacedItems: open routes, holds) with what clears
 * each, then every other unit-end.routed task, cleared, with the status its record has now; Run stats; Tasks closed
 * (unit-end.closed, with PR and merge SHA); Found work (task-minted, unit-end.minted and minted); Faults and
 * recoveries, each fault with the response the log records. A section with nothing in it is left out, except
 * Routed to you, which says nothing. Every line fits `width`.
 */
export function completionDetail(status, { entries = [], runs = [], records = [], width = 80 } = {}) {
  const rows = new Map(records.map(r => [r.id, r])), mine = runs.filter(r => r.runJson?.program === status.program);
  const runEvents = mine.flatMap(r => r.events.map(e => ({ ...e, run: r.run })));
  const times = [...entries, ...runEvents].map(e => e.ts).concat(status.terminal?.at ?? []).filter(t => Number.isFinite(Date.parse(t))).sort();
  const out = [`State: ${programState(status, { entries }).text}`];
  if (times.length) out.push(`Ran: ${times[0]} → ${times.at(-1)} · ${wall(Date.parse(times.at(-1)) - Date.parse(times[0]))} wall clock`);
  const heading = (title, n, items) => (items.length ? [`${title}: ${n}`, ...items] : []);

  // Routed to you: the surfaced items first, then each unit-end.routed task they no longer carry.
  const surfaced = status.surfaced ?? [], open = [], cleared = [];
  for (const x of surfaced) {
    const route = x.kind === 'routed' ? rows.get(x.task)?.route : null;
    open.push(x.kind === 'routed' ? `${titled(x.task, rows)} · ${route ? `${route.class}: ${route.detail}` : x.why} · clears: ${x.clears}`
      : joined([x.kind, x.why, x.since ? `since ${x.since}` : null, `clears: ${x.clears}`]));
  }
  const seen = new Set(surfaced.map(x => x.task).filter(Boolean));
  for (const e of runEvents) if (e.event === 'unit-end' && Array.isArray(e.routed)) for (const task of e.routed) {
    if (seen.has(task)) continue;
    seen.add(task);
    const row = rows.get(task);
    if (row?.route && !['DONE', 'WONTFIX'].includes(row.status)) open.push(`${titled(task, rows)} · ${row.route.class}: ${row.route.detail} · clears: answer the route, then orbit backlog route ${task} --undo`);
    else cleared.push(`${titled(task, rows)} · cleared: ${!row ? 'no backlog record' : ['DONE', 'WONTFIX'].includes(row.status) ? row.status : `${row.status}, no route`}`);
  }
  out.push(open.length || cleared.length ? `Routed to you: ${joined([open.length ? `${open.length} open` : '', cleared.length ? `${cleared.length} cleared` : ''])}` : 'Routed to you: nothing',
    ...[...open, ...cleared].map(l => `  ${l}`));

  // Run stats.
  const count = event => entries.filter(e => e.event === event).length;
  const accepted = count('unit-accepted'), spent = status.budget.settled + status.budget.outstanding, grant = spent + status.budget.remaining;
  const perUnit = status.metrics?.program?.cost_per_accepted_unit ?? (accepted ? spent / accepted : null);
  out.push(`Run stats: ${joined([`${count('stage-end')} stages ended`, `${new Set(entries.filter(e => e.event === 'run-started').map(e => e.run_id)).size} member runs`,
    `${accepted} units accepted, ${count('unit-skipped')} skipped, ${count('unit-superseded')} superseded`,
    `${new Set(entries.filter(e => e.event === 'unit-accepted' && e.pr != null).map(e => e.pr)).size} PRs merged`,
    `${count('boundary-launched')} boundary sessions`, `${money(spent)} of ${money(grant)}`, accepted && perUnit != null ? `${money(perUnit)} per accepted unit` : null])}`);

  // Tasks closed, with the PR that closed each and its merge.
  const closed = runEvents.filter(e => e.event === 'unit-end').flatMap(e => (e.closed ?? []).map(task => {
    const sha = e.merge_sha ?? entries.findLast(x => x.event === 'unit-accepted' && x.run_id === e.run && x.unit === e.unit)?.merge_sha;
    return joined([titled(task, rows), e.pr != null ? `PR #${e.pr}` : null, sha ? `merged ${sha.slice(0, 9)}` : null]);
  }));
  out.push(...heading('Tasks closed', closed.length, closed.map(l => `  ${l}`)));

  // Found work: what the units minted, then what the boundary minted, each task once.
  const found = new Map();
  for (const e of runEvents) {
    if (e.event === 'task-minted' && e.task && !found.has(e.task)) found.set(e.task, joined([e.title ? `${e.task} ${e.title}` : titled(e.task, rows), `run ${e.run} unit ${e.unit}`, e.pr != null ? `PR #${e.pr}` : null]));
    if (e.event === 'unit-end') for (const task of e.minted ?? []) if (!found.has(task)) found.set(task, joined([titled(task, rows), `run ${e.run} unit ${e.unit}`]));
  }
  for (const e of entries) if (e.event === 'minted' && e.task && !found.has(e.task)) found.set(e.task, joined([titled(e.task, rows), 'minted at the boundary', e.pr != null ? `PR #${e.pr}` : null]));
  out.push(...heading('Found work', found.size, [...found.values()].map(l => `  ${l}`)));

  // Faults and recoveries: each with what answered it in the log. A unit-cap ending is the plan's cap, not a fault.
  const answered = new Set(), faults = [];
  const response = e => { const h = endingHealth(e, entries); if (h) answered.add(h); return h?.response ?? 'no response logged'; };
  for (const e of entries) {
    if (e.event === 'start-refused') faults.push([e, `start-refused ${e.code}${e.detail ? `: ${e.detail}` : ''} → ${response(e)}`]);
    else if (e.event === 'run-ended' && !String(e.reason ?? '').startsWith('unit-cap')) faults.push([e, `run-ended ${e.reason} → ${response(e)}`]);
    else if (e.event === 'held') {
      const freed = entries.find(x => x.event === 'released' && x.held_id === e.id);
      faults.push([e, `held ${e.reason}${e.detail ? `: ${e.detail}` : ''} → ${freed ? `released ${freed.ts}` : 'never released'}`]);
    } else if (e.event === 'boundary-deferred') faults.push([e, `boundary-deferred holder ${e.holder_session_id}, ${e.rechecks} rechecks → ${e.parked ? 'parked' : `next wake ${e.next_wake ?? 'unknown'}`}`]);
    else if (e.event === 'replan') faults.push([e, `replan ${e.reason} → ${e.outcome ?? 'no outcome logged'}`]);
    else if (e.event === 'unit-superseded') faults.push([e, `unit-superseded stage ${e.stage} unit ${e.unit}${e.tasks?.length ? ` (${e.tasks.join(', ')})` : ''} → by stage ${e.by}`]);
  }
  for (const e of entries) if (e.event === 'health' && !answered.has(e)) faults.push([e, `health ${e.code} → ${e.response}`]);
  faults.sort(([a], [b]) => String(a.ts).localeCompare(String(b.ts)) || entries.indexOf(a) - entries.indexOf(b));
  out.push(...heading('Faults and recoveries', faults.length, faults.map(([e, text]) => `  ${e.ts} ${text}`)));

  return out.flatMap(line => (line.startsWith('  ') ? wrapLine(line.slice(2), width, { indent: 2, hang: 4 })
    : labelled(line.replace(/^([^:]+):/, (m, h) => `${paintWords('1', h)}:`), width))).join('\n');
}
export const MARKS = Object.freeze({
  accepted: ['✓', '32'], running: ['▸', '33'], open: ['·', 'dim'], skipped: ['⊘', 'dim'], superseded: ['↷', 'dim'], executed: ['✗', 'fail'],
});
const money = n => `$${n.toFixed(2)}`;
const pctOf = (n, of) => (of > 0 ? Math.min(100, Math.round((n / of) * 100)) : null);
// A titled bar filling the line: "Units  ████░░░░ 3/7  43%".
const barLine = (title, label, pct, width) => {
  const text = `${label} ${pct === null ? '  ?' : String(pct).padStart(3)}%`;
  return `${title.padEnd(7)}${bar(pct, Math.max(4, width - 7 - visibleWidth(text) - 1))} ${text}`;
};

/**
 * Each unit's place in the plan: its disposition, or running when it is the open unit a live (or starting) member
 * run is on (the run's current unit, else the lane's first open unit), and its PR: merged when the unit is
 * accepted (with the merge SHA from its unit-end or the program's unit-accepted event), open when it ended
 * unaccepted or its run logged pr-opened.
 */
export function unitRows(lane, { runs = [], entries = [] } = {}) {
  const members = runs.filter(r => lane.live.includes(r.run) || lane.starting.some(s => s.run_id === r.run));
  const current = members.map(r => r.events.findLast(e => e.event === 'unit-start' && Number.isInteger(e.unit))?.unit)
    .find(u => lane.units.some(x => x.unit === u && x.disposition === 'open'));
  const running = lane.live.length || lane.starting.length ? current ?? lane.first_unit : undefined;
  return lane.units.map(u => {
    const opened = members.flatMap(r => r.events).findLast(e => e.event === 'pr-opened' && e.unit === u.unit);
    const pr = u.end?.pr ?? opened?.pr ?? null;
    const state = u.disposition === 'accepted' ? 'merged' : pr != null && !CLOSED.includes(u.disposition) ? 'open' : null;
    return { ...u, mark: u.disposition === 'open' && u.unit === running ? 'running' : u.disposition, pr, pr_state: state,
      merge_sha: u.end?.merge_sha ?? entries.findLast(e => e.event === 'unit-accepted' && e.run_id === u.end?.run_id && e.unit === u.unit)?.merge_sha ?? null };
  });
}

/**
 * `Updated HH:MM:SS · last event <event> <age>`: when the dashboard was drawn (local time, or timeZone), and the
 * newest event in the program's log and its member runs' logs, so a view that has not changed reads as current.
 */
export function updatedLine({ program, at = Date.now(), entries = [], runs = [], timeZone } = {}) {
  const events = [...entries, ...runs.filter(r => r.runJson?.program === program).flatMap(r => r.events)];
  const last = events.reduce((a, e) => (Date.parse(e.ts) >= (a ? Date.parse(a.ts) : -Infinity) ? e : a), null);
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone }).format(at);
  return `Updated ${time}${last ? ` · last event ${last.event} ${ago(at - Date.parse(last.ts))}` : ''}`;
}

/** The stage the program is on: the decision's, else the first with a busy lane, else the first not closed. */
function currentStage(status, stages) {
  if (status.terminal) return null;
  if (status.decision.stage) return status.decision.stage;
  const busy = status.lanes.find(l => l.live.length || l.starting.length || l.pending.length);
  return busy?.stage ?? stages.find(s => status.lanes.some(l => l.stage === s && l.units.some(u => !CLOSED.includes(u.disposition)))) ?? null;
}

/** Cut a word to its first `n` visible cells: [head, tail]. Only a word wider than its line is cut. */
function cutWord(word, n) {
  let head = '', w = 0, i = 0;
  const toks = word.match(ansiTokens) ?? [];
  for (; i < toks.length; i++) {
    if (!toks[i].startsWith(ansiPrefix)) { if (w + visibleWidth(toks[i]) > n) break; w += visibleWidth(toks[i]); }
    head += toks[i];
  }
  return [head.includes(ansiPrefix) ? `${head}${reset}` : head, toks.slice(i).join('')];
}

/**
 * One line of text word-wrapped to `width` cells: the first line starts `indent` columns in, continuations
 * `hang` columns in (under the text they continue). Spacing between words is kept and a word keeps its own
 * colour; only a word wider than the whole line is cut. Indents give way so at least 20 cells of text remain.
 */
export function wrapLine(text, width, { indent = 0, hang = indent } = {}) {
  const most = Math.max(0, width - 20), first = Math.min(indent, most), next = Math.min(Math.max(hang, first), Math.max(first, most));
  const lines = [];
  let line = ' '.repeat(first), used = first, gap = '', empty = true;
  const breakLine = () => { lines.push(line); line = ' '.repeat(next); used = next; gap = ''; empty = true; };
  for (const tok of text.split(/( +)/)) {
    if (!tok) continue;
    if (tok.startsWith(' ')) { gap = tok; continue; }
    let word = tok;
    if (!empty && used + gap.length + visibleWidth(word) > width) breakLine();
    while (empty && used + visibleWidth(word) > width) {
      const [head, tail] = cutWord(word, width - used);
      if (!visibleWidth(head) || !tail) break;
      line += head; breakLine(); word = tail;
    }
    if (!empty) { line += gap; used += gap.length; }
    line += word; used += visibleWidth(word); gap = ''; empty = false;
  }
  lines.push(line);
  return lines;
}

/** Paint each word on its own, so a line can wrap between words without carrying colour into the indent. */
const paintWords = (code, text) => text.split(/( +)/).map(w => (w && !w.startsWith(' ') ? paint(code, w) : w)).join('');
// A labelled line ("Next: ...") continues under the text after its label.
const labelled = (text, width, indent = 0) =>
  wrapLine(text, width, { indent, hang: indent + (text.replace(ansiPattern, '').match(/^[^\s:]+(?: [^\s:]+)*: /)?.[0].length ?? 2) });

/** Where each task of the program sits: its stage, lane and unit. */
function taskPlaces(lanes) {
  const places = new Map();
  for (const lane of lanes) for (const u of lane.units) for (const id of u.tasks) {
    if (!places.has(id)) places.set(id, { stage: lane.stage, lane: lane.lane, unit: u.unit });
  }
  return places;
}

/**
 * A unit's edges: one per task another unit (or a task outside the program) holds that one of this unit's tasks
 * depends on (backlog `depends_on`, carried by the status as `task_depends`). Outside edges use the status's
 * `task_depend_states`; paint each word so warnings keep their colour when wrapped.
 */
export function unitEdges(unit, lane, lanes, places = taskPlaces(lanes)) {
  const edges = [];
  const multiLane = stage => lanes.filter(l => l.stage === stage).length > 1;
  for (const task of unit.tasks) for (const dep of unit.task_depends?.[task] ?? []) {
    if (unit.tasks.includes(dep)) continue;
    const at = places.get(dep);
    const where = !at ? null : `${at.stage === lane.stage ? '' : `stage ${at.stage} `}${multiLane(at.stage) && (at.stage !== lane.stage || at.lane !== lane.lane) ? `lane ${at.lane} ` : ''}unit ${at.unit}`;
    const depState = unit.task_depend_states?.[dep];
    const done = ['DONE', 'WONTFIX'].includes(depState), open = !where && depState != null && !done;
    const label = depState == null ? 'unknown' : done ? 'done before the program' : 'open, not in this program';
    const edge = paintWords(open ? STATE_COLOURS.warn : STATE_COLOURS.dim, where ? `← after ${where} (${dep})` : `← after ${dep} (${label})`);
    if (!edges.includes(edge)) edges.push(edge);
  }
  return edges;
}

// A unit row: "<mark> <n> <unit id>", its tasks beside it when they fit, else one a line under the unit id, and
// the PR state as the row's last token, at the right edge.
function unitLines(u, edges, width) {
  const [glyph, colour] = MARKS[u.mark];
  const indent = 4, head = `${paint(colour, glyph)} ${u.unit} ${u.id}`, under = indent + visibleWidth(`${glyph} ${u.unit} `);
  const pr = u.pr == null ? '' : `PR #${u.pr} ${u.pr_state === 'merged' ? `merged${u.merge_sha ? ` ${u.merge_sha.slice(0, 9)}` : ''}` : u.pr_state ?? ''}`.trimEnd();
  const tasks = u.tasks.map(id => (u.task_titles?.[id] ? `${id}: ${u.task_titles[id]}` : id));
  const right = (left, used) => (pr ? `${left}${' '.repeat(Math.max(2, width - used - pr.length))}${pr}` : left);
  const beside = tasks.length ? ` · ${tasks.join(', ')}` : '';
  const used = indent + visibleWidth(head) + visibleWidth(beside);
  if (used + (pr ? 2 + pr.length : 0) <= width) return [right(`${' '.repeat(indent)}${head}${beside}`, used),
    ...edges.flatMap(e => wrapLine(e, width, { indent: under, hang: under + 2 }))];
  const top = indent + visibleWidth(head), fits = !pr || top + 2 + pr.length <= width;
  const lines = fits ? [right(`${' '.repeat(indent)}${head}`, top)] : wrapLine(head, width, { indent, hang: under });
  for (const t of tasks) lines.push(...wrapLine(t, width, { indent: under, hang: under + (t.includes(': ') ? t.indexOf(': ') + 2 : 2) }));
  lines.push(...edges.flatMap(e => wrapLine(e, width, { indent: under, hang: under + 2 })));
  if (!fits) lines.push(...wrapLine(pr, width, { indent: under }));
  return lines;
}

/**
 * Ops PROGRAMS' Program status preview, pure over the queryProgram result, the program's log entries and the
 * member runs (chain_watch readRuns): overall progress, budget against the grant, the decision lines, when it was
 * drawn, the plan as a one-lane timeline stage by stage and lane by lane with each unit's dependency edges, the
 * PRs, live member runs and a metrics footer. The full JSON stays with the CLI. Everything fits `width` (the
 * preview's): the bars fill it and every text line is wrapped here on word boundaries, as the preview window does
 * not wrap (ops_fzf --wrap no).
 */
export function renderProgramStatus(status, { width = 80, at = Date.now(), runs = [], entries = [], records = [], isAlive, timeZone } = {}) {
  const units = status.lanes.flatMap(l => l.units), closed = units.filter(u => CLOSED.includes(u.disposition)).length;
  const { budget, forecast } = status;
  const spent = budget.settled + budget.outstanding, grant = spent + budget.remaining;
  const stages = [...new Set(status.lanes.map(l => l.stage))], current = currentStage(status, stages);
  const currentAt = stages.indexOf(current);
  const out = [...labelled(paintWords('1', `Program ${status.program}${status.title ? `: ${status.title}` : ''}`), width),
    ...(status.outcome ? labelled(`Outcome: ${status.outcome}`, width) : []),
    barLine('Units', `${closed}/${units.length}`, pctOf(closed, units.length), width),
    barLine('Budget', `${money(spent)}/${money(grant)}`, pctOf(spent, grant), width)];
  if (forecast?.forecast_usd != null) {
    out.push(...labelled(paintWords(forecast.breach ? 'boldFail' : 'dim', [
      `Forecast: ${money(forecast.forecast_usd)} for ${forecast.open_units} open units at ${money(forecast.cost_per_accepted_unit)} each`,
      forecast.overhead_usd != null ? `overhead ${money(forecast.overhead_usd)} per unit` : 'overhead unknown',
      forecast.interval != null ? `unit-delta interval ${money(forecast.interval.low)}–${money(forecast.interval.high)}` : 'unit-delta interval unknown',
      forecast.samples != null ? `${forecast.samples} samples` : 'samples unknown',
      forecast.breach ? 'over the remaining budget' : '',
    ].filter(Boolean).join(' · ')), width));
  }
  // A terminal program shows what it achieved (completionDetail) in place of the live-state lines.
  // The budget line stays: it is the program's account, not a live state. So do the queue lines: a STOP that
  // suspended the queue is read from the stopped program's status, with the command that resumes it.
  const kept = /^(Budget|Queue|Queued):/;
  const detail = statusDetail(status, { at, entries, lanes: false }).split('\n').slice(1);
  out.push('', ...(status.terminal ? [...completionDetail(status, { entries, runs, records, width }).split('\n'), ...detail.filter(l => kept.test(l))] : detail)
    .flatMap(line => (status.terminal && !kept.test(line) ? [line] : labelled(line.trimStart(), width, line.length - line.trimStart().length))),
    ...labelled(paintWords('dim', updatedLine({ program: status.program, at, entries, runs, timeZone })), width));
  const prs = { merged: 0, open: 0 }, places = taskPlaces(status.lanes);
  stages.forEach((stage, i) => {
    const lanes = status.lanes.filter(l => l.stage === stage);
    const purpose = status.stages?.find(s => s.id === stage);
    const stageUnits = lanes.flatMap(l => l.units), done = stageUnits.filter(u => CLOSED.includes(u.disposition)).length;
    const label = stage === current ? paintWords('1;33', 'current') : currentAt >= 0 && i > currentAt ? paintWords('dim', 'not started')
      : (currentAt >= 0 && i < currentAt) || done === stageUnits.length ? paintWords('32', 'done') : '';
    out.push('', ...labelled(`${paintWords('1', `Stage ${stage}${purpose?.title ? `: ${purpose.title}` : ''}`)}${label ? ` · ${label}` : ''} · ${done}/${stageUnits.length} units closed`, width));
    if (purpose?.outcome) out.push(...labelled(`Outcome: ${purpose.outcome}`, width, 2));
    for (const lane of lanes) {
      out.push(...wrapLine(paintWords('dim', laneLine(lane, entries)), width, { indent: 2, hang: 2 + `lane ${lane.lane} · `.length }));
      for (const u of unitRows(lane, { runs, entries })) {
        if (u.pr_state) prs[u.pr_state]++;
        out.push(...unitLines(u, unitEdges(u, lane, status.lanes, places), width));
      }
    }
  });
  out.push('', ...wrapLine(`PRs: ${prs.merged} merged · ${prs.open} open`, width));
  const live = status.lanes.flatMap(l => [...l.live, ...l.starting.map(s => s.run_id)]);
  const tiles = runs.filter(r => live.includes(r.run)).map(r => tile(r, { at, isAlive }));
  if (tiles.length) out.push('Live runs:', ...tiles.flatMap(t => wrapLine(runLine(t, { at }), width, { indent: 2, hang: 4 })));
  const m = status.metrics?.program;
  if (m) {
    out.push(...labelled(paintWords('dim', [`Metrics: ${m.accepted_units} accepted`,
      m.cost_per_accepted_unit != null ? `${money(m.cost_per_accepted_unit)} per accepted unit` : '',
      m.first_pass_share != null ? `first pass ${Math.round(m.first_pass_share * 100)}% of ${m.accepted_units} accepted` : '',
      m.interventions_recorded > 0 ? `operator interventions: ${m.interventions_recorded} recorded` : ''].filter(Boolean).join(' · ')), width));
  }
  out.push(...labelled(paintWords('dim', `Full JSON: orbit chain program status ${status.program}`), width));
  return out.join('\n');
}

/**
 * Pure counts over local status rows. Starting attempts count as occupied, avoiding double counting. A waiting
 * program's reasons are its admission codes, a held worktree and its active logged holds' reasons. Held programs
 * (the operator owns the next move) and stalled ones (nothing will move them) are counted again with their reasons:
 * what holds them, and what is gone.
 */
export function programCounts(statuses) {
  const waiting = statuses.filter(s => !s.error && !s.terminal && !s.lanes.some(l => l.occupied));
  const reasons = [...new Set(waiting.flatMap(s => [
    ...(s.admission_holds ?? []).flatMap(h => h.codes.map(c => c.replace(/^headroom-/, ''))),
    ...(s.worktree_wait ? ['worktree'] : []),
    ...(s.holds ?? []).map(h => h.reason),
  ]))].sort();
  const named = statuses.filter(s => !s.error).map(s => ({ s, name: programState(s).name }));
  const held = named.filter(x => x.name === 'held').map(x => x.s), stalled = named.filter(x => x.name === 'stalled').map(x => x.s);
  const sorted = list => [...new Set(list)].sort();
  return { waiting: waiting.length, reasons, held: held.length, held_reasons: sorted(held.flatMap(s => operatorHolds(s).map(h => h.what))),
    stalled: stalled.length, stalled_reasons: sorted(stalled.map(goneWhat)) };
}

export function programSummary(statuses) {
  const { waiting, reasons, held, held_reasons, stalled, stalled_reasons } = programCounts(statuses);
  const with_ = list => (list.length ? ` (${list.join(', ')})` : '');
  return [waiting ? `${waiting} waiting to start${with_(reasons)}` : '', held ? `${held} held${with_(held_reasons)}` : '',
    stalled ? `${stalled} stalled${with_(stalled_reasons)}` : ''].filter(Boolean).join(' · ');
}

export async function readProgramStatuses(programs, options = {}) {
  // The menu only needs recorded facts and run liveness; do not resample resources for every program.
  const at = options.at ?? Date.now();
  return Promise.all(readPrograms(programs).map(async id => {
    try { return await queryProgram(id, { readings: { at }, isAlive: pidAlive, ...options, at, dir: programDir(id, programs) }); }
    catch (e) { return { program: id, error: e.message }; }
  }));
}

/** Every listed program with its state: the local status's, else `recorded` for a committed record. Reads only. */
export async function readProgramRows(programs, options = {}) {
  const local = new Map((await readProgramStatuses(programs, options)).map(s => [s.program, s]));
  return readPrograms(programs, { root: options.root }).map(id => ({ id, state: programState(local.get(id) ?? { program: id, recorded: true }) }));
}

export async function browserDetail(programs, id, options = {}) {
  if (id === '__empty__') return EMPTY;
  try {
    const dir = programDir(id, programs);
    if (!existsSync(path.join(dir, 'program.json'))) {
      const file = committedPrograms(options.root).get(id);
      return file ? await committedDetail(options.root, id, file, options)
        : `Program ${id} is no longer available. Refresh to select another program.`;
    }
    const { width, ...query } = options;
    const status = await queryProgram(id, { ...query, dir });
    const entries = readLog(dir);
    const runs = query.runRoot ? readRuns(query.runRoot, { root: query.root }).map(r =>
      r.runJson?.program === id ? { ...r, programEntries: entries } : r) : [];
    // The completion view reads the backlog as it is now, so a routed task closed since shows as cleared.
    const records = !status.terminal ? [] : query.records ?? await import('../chain/program-check.mjs')
      .then(m => m.programRecords(query.root ?? mainCheckout(dir))).catch(() => []);
    return renderProgramStatus(status, { width, at: query.at, entries, runs, records, isAlive: query.isAlive });
  } catch (e) { return `Program ${id}\nUnable to read status: ${e.message}`; }
}

export async function main(args) {
  let values;
  try {
    ({ values } = parseArgs({ args, options: {
      repo: { type: 'string' }, programs: { type: 'string' }, rows: { type: 'boolean' }, detail: { type: 'string' },
      summary: { type: 'boolean' }, 'count-file': { type: 'string' },
      'live-runs': { type: 'string' },
    } }));
  } catch (e) { console.error(`program_watch: ${e.message}`); return 2; }
  try {
    const root = path.resolve(values.repo ?? process.env.ORBIT_MAIN ?? process.cwd());
    const programs = path.resolve(values.programs ?? programsDir(root));
    const ids = readPrograms(programs, { root });
    const runRoot = path.resolve(process.env.CHAIN_RUNS_DIR || path.join(mainCheckout(root), '.orbit', 'chain'));
    if (values.rows) { console.log(browserRows(await readProgramRows(programs, { root, runRoot }))); return 0; }
    if (values['live-runs']) {
      const id = values['live-runs'];
      if (id === '__empty__') { console.log('__empty__\tNo live member run for this program.'); return 0; }
      const dir = programDir(id, programs);
      if (!existsSync(path.join(dir, 'program.json')) && committedPrograms(root).has(id)) {
        console.log('__empty__\tNo live member run for this program.'); return 0;
      }
      const status = await queryProgram(id, { root, runRoot, dir });
      const live = new Set(status.lanes.flatMap(l => l.live));
      const runs = readRuns(runRoot, { root }).filter(r => r.runJson?.program === id && live.has(r.run));
      console.log(runs.length ? runRows(runs) : '__empty__\tNo live member run for this program.');
      return 0;
    }
    if (values.summary) {
      const summary = programSummary(await readProgramStatuses(programs, { root, runRoot }));
      if (values['count-file']) writeFileSync(values['count-file'], summary);
      if (summary) console.log(`PROGRAMS · ${summary}\n`);
      return 0;
    }
    if (!values.detail && !ids.length) { console.log(EMPTY); return 0; }
    for (const id of values.detail ? [values.detail] : ids) {
      console.log(await browserDetail(programs, id, { root, runRoot, width: Math.max(20, Number(process.env.FZF_PREVIEW_COLUMNS) || 80) }));
    }
    return 0;
  } catch (e) { console.error(`program_watch: ${e.message}`); return 1; }
}

if (isMain) process.exitCode = await main(process.argv.slice(2));
