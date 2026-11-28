#!/usr/bin/env node
// durable_plan_view.mjs: the in-tab durable plan view (docs/OPS-MENU.md, "PLAN: the agent tab's durable plan").
//
// Pure rendering over shared observations: a worktree's plan projection (lib/durable-plan-observations.mjs), an
// explicit pull-request check result, the live harness observation for the worktree (PR #1015's shared observer),
// the backlog's worktree-to-task association and, when one exists, the router/supervisor decision packet. It shows
// the goal, the named done/current/remaining steps, what the last revision changed, worktree and branch, task ids,
// PR and check state, and for the current stage the requested versus observed model and effort. Every text is
// quoted data: terminal controls are escaped, lengths are bounded, and nothing here writes, selects a route,
// renews a grant or treats a requested configuration as proof of what ran. Unknown stays unknown.
//
//   node ops/durable_plan_view.mjs [--once] [--compact|--full] [--width n] [--cwd dir] [--json]   one frame
//   node ops/durable_plan_view.mjs --watch [--no-pr] [--pr-interval ms] [--width n] [--cwd dir]  the companion tab
//
// `--once` reads this worktree's record directly (bounded, no observer, no network): the Claude status line's
// compact segment and the plain fallback. `--watch` subscribes to the shared observer's plan projection and redraws
// on every snapshot and on a resize; q quits, r refreshes the PR check (gh, at most every --pr-interval, default
// 60 s, never from a status-line draw); SIGHUP/SIGTERM/SIGINT end it cleanly.
import { execFileSync } from 'node:child_process';
import { basename } from 'node:path';
import { realpathSync } from 'node:fs';
import { isMain } from '../lib/is-main.mjs';
import { cut, textCols } from './markdown_view.mjs';
import { ansiPrefix } from './style.mjs';

// Clear the companion's own screen and home the cursor; only the companion tab draws this, never over another TUI.
const CLEAR = `${ansiPrefix}2J${ansiPrefix}H`;

export const GLYPH = Object.freeze({ completed: '✓', in_progress: '▶', pending: '○', blocked: '⊘' });
const MIN_WIDTH = 20, MAX_WIDTH = 400, COMPACT_LINES = 5, FULL_LINES = 120, TEXT = 4096;

/** Quoted data: controls, escape sequences and bidi overrides become visible escapes; length is bounded. */
export function safe(value, limit = TEXT) {
  const s = String(value ?? '').slice(0, limit);
  return s.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, c => `\\x${c.charCodeAt(0).toString(16).padStart(2, '0')}`)
    .replace(/[‪-‮⁦-⁩]/g, c => `\\u${c.charCodeAt(0).toString(16)}`)
    .replace(/[\t\r\n]+/g, ' ');
}
const clip = (s, n) => cut(safe(s), Math.max(4, n));
const profileText = p => (p ? `${safe(p.provider)}/${safe(p.model)}/${p.effort ? safe(p.effort) : 'effort unknown'}` : 'unknown');

/** A duration since `at` in words; unknown when the time is missing or ahead of now. */
export function ago(at, now) {
  const t = typeof at === 'string' ? Date.parse(at) : at;
  if (!Number.isFinite(t) || !Number.isFinite(now) || now < t) return 'unknown';
  const s = Math.floor((now - t) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

/** The change line: named steps, never "X of N". */
export function changeText(change) {
  if (!change) return 'change unknown';
  if (change.new) return change.operation === 'create' ? 'new plan' : `new plan (${safe(change.operation)})`;
  const parts = [];
  if (change.goal) parts.push('goal changed');
  if (change.added.length) parts.push(`+${change.added.length} step${change.added.length > 1 ? 's' : ''} [${change.added.map(x => safe(x)).join(', ')}]`);
  if (change.removed.length) parts.push(`−${change.removed.length} step${change.removed.length > 1 ? 's' : ''} [${change.removed.map(x => safe(x)).join(', ')}]`);
  if (change.reordered) parts.push('reordered');
  for (const s of change.status) parts.push(`[${safe(s.id)}] ${safe(s.from)}→${safe(s.to)}`);
  if (change.renamed.length) parts.push(`renamed [${change.renamed.map(x => safe(x)).join(', ')}]`);
  if (change.semantic?.length) parts.push(`requirements changed [${change.semantic.map(x => safe(x)).join(', ')}]`);
  if (!parts.length) parts.push(['attach', 'revise', 'receipt', 'retire', 'status'].includes(change.operation) ? safe(change.operation) : 'no step change');
  return `r${change.from}→ ${parts.join(' · ')}`;
}

/** PR and check state. A check that was not observed for this worktree's head is never passed. */
export function prText(plan, pr, head, now) {
  const recorded = plan?.pr ? `PR ${safe(plan.pr)}` : null;
  if (!pr) return `${recorded ?? 'PR: none recorded'} · checks unknown (not checked here)`;
  if (pr.error) return `${pr.number ? `PR #${pr.number}` : recorded ?? 'PR: none recorded'} · checks unknown (${safe(pr.error, 80)})`;
  if (!pr.number) return `${recorded ?? 'PR: none open for this branch'} · checks unknown (no open PR found${pr.checkedAt ? `, checked ${ago(pr.checkedAt, now)}` : ''})`;
  const checked = pr.head ? pr.head.slice(0, 7) : null;
  const current = checked && head ? head.startsWith(pr.head) || pr.head.startsWith(head) : null;
  const state = { success: 'checks passed', pending: 'checks pending', failure: 'checks failed', missing: 'no ci-ok check', cancelled: 'checks cancelled', unknown: 'checks unknown' }[pr.ci] ?? `checks unknown${pr.ci ? ` (${safe(pr.ci, 20)})` : ''}`;
  const headPart = checked ? `head ${checked}${current === false ? ` ≠ worktree ${head.slice(0, 7)} (stale)` : ''}` : 'head unknown';
  return `PR #${pr.number} · ${headPart} · ${current === false && pr.ci === 'success' ? 'checks passed for an older head' : state} · checked ${ago(pr.checkedAt, now)}`;
}

/** The current stage's requested versus observed tuple. Observation is evidence of a live process, never "applied". */
export function stageLines(plan, harness, now, { compact = false } = {}) {
  const routing = plan?.routing;
  if (!routing) return [];
  if (!routing.supported) return [`routing: extension v${safe(routing.version)} unsupported · preserved, nothing eligible`];
  const stage = routing.stages.find(s => s.current) ?? null;
  const lines = [];
  if (!stage) lines.push(plan.current_step ? `stage [${safe(plan.current_step)}]: no assignment recorded` : 'stage: no current step · no assignment to show');
  else {
    const state = { needs_revalidation: 'needs revalidation', needs_revision: 'stale: needs revision after replan', invalidated: 'invalidated', unassigned: 'unassigned', unsupported: 'unsupported' }[stage.state] ?? safe(stage.state);
    const who = compact ? '' : ` · ${safe(stage.provenance.kind)}:${clip(stage.provenance.ref, 40)}`;
    lines.push(`stage [${safe(stage.step_id)}]: requested ${profileText(stage.requested)} · r${stage.decision_revision} ${safe(stage.mode)}${stage.operator_lock ? ' locked' : ''}${who} · ${state}`);
    const r = stage.receipt;
    if (!r) lines.push('applied: unknown (no execution receipt)');
    else if (!r.actual || r.observation === 'unknown') lines.push(`applied: unknown · receipt ${safe(r.attempt_id)} observation unknown${r.actual ? ` (claimed ${profileText(r.actual)})` : ''}`);
    else lines.push(`applied: ${profileText(r.actual)} · receipt ${safe(r.attempt_id)}${r.observation === 'mismatch' ? ' · MISMATCH with requested' : r.actual.effort ? '' : ' · effort unknown'}`);
  }
  if (harness) lines.push(`observed live: ${safe(harness.harness)}/${harness.model ? safe(harness.model) : 'model unknown'} (effort not observed)${harness.activity ? ` · ${safe(harness.activity)}` : ''} · ${ago(harness.observedAt, now)} · evidence of a process, not an applied decision`);
  else lines.push('observed live: no harness observation');
  if (routing.withheld.length) lines.push(`withheld: assignments for deleted steps [${routing.withheld.map(x => safe(x)).join(', ')}]`);
  return lines;
}

/** The router/supervisor decision packet as recorded, or the explicit gap. The view never recommends on its own. */
export function packetLines(packet, routing) {
  if (!packet) return routing ? ['decision: none recorded (evidence gap: no router or supervisor packet)'] : [];
  const lines = [`decision: ${safe(packet.status).toUpperCase()}${packet.work ? ` ${safe(packet.work)}` : ''}${packet.step ? ` step ${safe(packet.step)}` : ''}${packet.attempt ? ` attempt ${safe(packet.attempt)}` : ''}${packet.scope ? ` (${safe(packet.scope)})` : ''}`];
  const applied = packet.applied && typeof packet.applied === 'object' ? `${safe(packet.applied.harness)}/${safe(packet.applied.model)}/${packet.applied.effort ? safe(packet.applied.effort) : 'effort unknown'}` : 'unknown';
  lines.push(`  applied: ${applied}`);
  if (packet.failure) lines.push(`  ${packet.status === 'warning' ? 'warning' : 'failure'}: ${safe(packet.failure.code)}: ${safe(packet.failure.detail)}`);
  for (const e of packet.evidence ?? []) lines.push(`  evidence: ${safe(e)}`);
  lines.push(...(packet.alternatives?.length ? packet.alternatives.map(a => `  alternative: ${safe(a)}`) : ['  alternative: none supported']));
  for (const x of packet.exclusions ?? []) lines.push(`  excluded: ${safe(x)}`);
  lines.push(packet.recommendation ? `  next: ${safe(packet.recommendation)}` : '  next: no supported recommendation (evidence gap)');
  if (packet.missing) lines.push(`  missing: ${safe(packet.missing)}`);
  lines.push('  a recommendation is not a launch grant');
  return lines;
}

function freshness(projection, now) {
  if (!projection) return 'plan: no observation';
  const { state, error, plan } = projection;
  if (state === 'none') return 'plan: none for this worktree (orbit plan create)';
  if (state === 'unavailable') return `plan unavailable: ${safe(error ?? 'unknown error', 120)}`;
  const base = `plan r${plan.revision}${plan.lifecycle === 'retired' ? ' retired' : ''} · ${safe(plan.writer.provider)} · updated ${ago(plan.updated_at, now)} · observed ${ago(projection.observedAt, now)}`;
  return state === 'stale' ? `${base} · STALE: ${safe(error ?? 'record not re-read', 120)} (last good r${plan.revision}, verified ${ago(projection.verifiedAt, now)})` : base;
}

function staleFlags(projection, backlog) {
  const flags = [];
  const plan = projection?.plan;
  if (!plan) return flags;
  const detached = b => typeof b !== 'string' || b.startsWith('detached:');
  if (projection.branch && !detached(plan.branch) && !detached(projection.branch) && plan.branch !== projection.branch) flags.push(`plan branch ${safe(plan.branch)} ≠ worktree ${safe(projection.branch)}`);
  const bound = plan.bindings.filter(b => b.kind === 'task').map(b => b.id);
  if (backlog?.tasks && bound.length && !bound.some(id => backlog.tasks.includes(id))) flags.push(`backlog associates ${backlog.tasks.length ? backlog.tasks.map(x => safe(x)).join(', ') : 'no task'} with this worktree`);
  if (plan.lifecycle === 'retired') flags.push('retired');
  return flags;
}

const names = (steps, n, len) => (steps.length ? `${steps.slice(0, n).map(s => clip(s.text, len)).join('; ')}${steps.length > n ? ` +${steps.length - n} more` : ''}` : 'none');

/**
 * Render one worktree's view. `sources` is `{ plan, pr, harness, backlog, packet }` (each may be null); `mode` is
 * `compact` (the status line: at most five lines) or `full` (the companion tab). Lines are cut to `width`.
 */
export function render(sources = {}, { width = 80, mode = 'full', now = Date.now() } = {}) {
  const w = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.floor(Number(width) || 80)));
  const { plan: projection = null, pr = null, harness = null, backlog = null, packet = null } = sources;
  const plan = projection?.plan ?? null;
  const lines = [];
  const where = projection?.worktree ? basename(projection.worktree) : 'worktree unknown';
  const branch = projection?.branch ? safe(projection.branch) : 'branch unknown';
  const tasks = plan ? plan.bindings.map(b => `${b.kind === 'task' ? '' : `${b.kind}:`}${safe(b.id)}`) : [];
  const flags = staleFlags(projection, backlog);
  if (!plan) {
    // The status line stays silent for a worktree that has no plan; the companion says so.
    if (mode === 'compact' && projection?.state === 'none') return { mode, width: w, lines: [] };
    lines.push(freshness(projection, now), `worktree: ${where} · branch ${branch}${backlog?.tasks?.length ? ` · backlog: ${backlog.tasks.map(x => safe(x)).join(', ')}` : ''}`);
    if (mode === 'full') lines.push(prText(null, pr, projection?.head, now), ...packetLines(packet, null));
    return { mode, width: w, lines: lines.slice(0, mode === 'compact' ? COMPACT_LINES : FULL_LINES).map(l => cut(l, w)) };
  }
  const done = plan.steps.filter(s => s.status === 'completed'), current = plan.steps.find(s => s.id === plan.current_step) ?? null;
  const left = plan.steps.filter(s => s.status === 'pending' || s.status === 'blocked');
  if (mode === 'compact') {
    const stateTag = projection.state === 'stale' ? ' · STALE' : plan.lifecycle === 'retired' ? ' · retired' : '';
    lines.push(`Goal: ${clip(plan.goal.text, Math.max(16, w - 28 - stateTag.length))} · plan r${plan.revision} · ${changeText(plan.change)}${stateTag}`);
    lines.push(`${GLYPH.completed} ${names(done, 2, 28)} ${GLYPH.in_progress} ${current ? clip(current.text, 40) : 'current not selected'} · left: ${names(left, 2, 24)}`);
    lines.push(`worktree: ${where} · branch ${branch}${tasks.length ? ` · ${tasks.length > 1 ? 'tasks' : 'task'}: ${tasks.join(', ')}` : ''}${flags.length ? ` · ${flags.join(' · ')}` : ''}`);
    lines.push(prText(plan, pr, projection.head, now));
    const stage = stageLines(plan, harness, now, { compact: true });
    if (stage.length) lines.push(stage[0] + (stage[1] ? ` · ${stage[1]}` : ''));
    return { mode, width: w, lines: lines.slice(0, COMPACT_LINES).map(l => cut(l, w)) };
  }
  lines.push(`Goal: ${clip(plan.goal.text, w - 6)}`, `  r${plan.revision}: ${changeText(plan.change)}`, `  source ${safe(plan.goal.source.kind)}:${clip(plan.goal.source.ref, 60)} · plan ${safe(plan.plan_id)}`);
  if (plan.event?.reason) lines.push(`  last revision: ${safe(plan.event.operation)} (${clip(plan.event.reason, 80)})`);
  lines.push('');
  lines.push(`Steps (${done.length} done, ${current ? 'current' : 'no current step'}, ${left.length} left${plan.deleted ? `, ${plan.deleted} deleted` : ''})`);
  for (const s of plan.steps) {
    const deps = s.depends_on.length ? ` · after ${s.depends_on.map(x => safe(x)).join(', ')}` : '';
    lines.push(`  ${GLYPH[s.status] ?? '?'} [${safe(s.id)}] ${clip(s.text, Math.max(16, w - 12 - textCols(safe(s.id))))}${s.status === 'blocked' ? ' (blocked)' : ''}${deps}${s.native ? ` · native ${s.native}` : ''}`);
  }
  if (!current) lines.push('  current step: not selected');
  const stage = stageLines(plan, harness, now);
  if (stage.length) lines.push('', 'Routing (recorded intent and receipts; the router revalidates before any execution)', ...stage.map(l => `  ${l}`));
  const decision = packetLines(packet, plan.routing);
  if (decision.length) lines.push('', ...decision);
  lines.push('', `worktree: ${where} · branch ${branch}${tasks.length ? ` · ${tasks.length > 1 ? 'tasks' : 'task'}: ${tasks.join(', ')}` : ''}`);
  if (projection.worktree) lines.push(`  ${safe(projection.worktree)}`);
  for (const f of flags) lines.push(`  ⚠ ${f}`);
  if (backlog?.state && backlog.state !== 'fresh') lines.push(`  backlog association ${safe(backlog.state)}${backlog.error ? `: ${clip(backlog.error, 80)}` : ''}`);
  lines.push(prText(plan, pr, projection.head, now));
  lines.push('', freshness(projection, now));
  if (projection.record) lines.push(`  record ${safe(projection.record)}`);
  return { mode, width: w, lines: lines.slice(0, FULL_LINES).map(l => cut(l, w)) };
}

// ── The command: one frame or the companion tab ──

const stripEnv = env => Object.fromEntries(Object.entries(env).filter(([k]) => !k.startsWith('GIT_') && !k.startsWith('ORBIT_')));
function gitHere(cwd, args, env = process.env) {
  return execFileSync('git', ['-c', 'core.fsmonitor=false', ...args], { cwd, env: stripEnv(env), encoding: 'utf8', timeout: 5000, maxBuffer: 1 << 20, stdio: ['ignore', 'pipe', 'pipe'] }).trimEnd();
}

/** This worktree's plan projection, read directly and bounded (no observer, no network): the status line's path. */
export async function readLocal(cwd = process.cwd(), { home, env = process.env } = {}) {
  const { planIdentity } = await import('../lib/durable-plan-store.mjs');
  const { PlanObservations } = await import('../lib/durable-plan-observations.mjs');
  const { identity, branch } = planIdentity(cwd);
  let head = null;
  try { head = gitHere(cwd, ['rev-parse', 'HEAD'], env); } catch { /* unborn branch: head unknown */ }
  const engine = new PlanObservations(home ? { home } : {});
  return engine.observe(identity.repository, { path: identity.worktree, branch, head });
}

/** The explicit PR check for a branch through gh (bounded); an error is reported, never guessed. */
export function checkPr(cwd, branch, { now = Date.now(), run = execFileSync, env = process.env } = {}) {
  if (!branch || branch.startsWith('detached:')) return { number: null, head: null, ci: null, checkedAt: now, error: 'no branch to look up' };
  try {
    const out = run('gh', ['pr', 'list', '--head', branch, '--state', 'open', '--json', 'number,headRefOid,statusCheckRollup', '--limit', '5'],
      { cwd, env: { ...env, GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1' }, encoding: 'utf8', timeout: 15000, maxBuffer: 4 << 20, stdio: ['ignore', 'pipe', 'pipe'] });
    const rows = JSON.parse(out);
    if (!Array.isArray(rows)) throw new Error('unexpected gh output');
    if (!rows.length) return { number: null, head: null, ci: null, checkedAt: now, error: null };
    const p = rows[0];
    return { number: p.number, head: typeof p.headRefOid === 'string' ? p.headRefOid : null, ci: ciStateOf(p.statusCheckRollup), checkedAt: now, error: null };
  } catch (e) { return { number: null, head: null, ci: null, checkedAt: now, error: e.code === 'ENOENT' ? 'gh unavailable' : 'gh failed (offline or not authenticated)' }; }
}
let ciStateFn;
function ciStateOf(checks) { return ciStateFn ? ciStateFn(checks) : 'unknown'; }

export function parseArgs(argv) {
  const o = { mode: 'full', watch: false, width: null, cwd: process.cwd(), json: false, pr: true, prInterval: 60000, colour: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--once') o.watch = false;
    else if (a === '--watch') o.watch = true;
    else if (a === '--compact') o.mode = 'compact';
    else if (a === '--full') o.mode = 'full';
    else if (a === '--json') o.json = true;
    else if (a === '--no-pr') o.pr = false;
    else if (a === '--width') o.width = Number(argv[++i]);
    else if (a === '--cwd') o.cwd = argv[++i];
    else if (a === '--pr-interval') o.prInterval = Math.max(5000, Number(argv[++i]) || 60000);
    else throw new Error(`unknown option ${a}; usage: orbit plan view [--once|--watch] [--compact|--full] [--width n] [--cwd dir] [--json] [--no-pr] [--pr-interval ms]`);
  }
  if (!o.cwd || !o.cwd.startsWith('/')) throw new Error('--cwd must be absolute');
  return o;
}

const widthOf = o => o.width || process.stdout.columns || Number(process.env.COLUMNS) || 80;

async function once(o) {
  let plan;
  try { plan = await readLocal(o.cwd); }
  catch (e) { plan = { schemaVersion: 1, worktree: o.cwd, branch: null, head: null, record: null, state: 'unavailable', error: e.code ? `${e.code}: ${e.message}` : 'not a Git worktree or no plan state', sourceRevision: null, verifiedAt: null, plan: null, observedAt: Date.now() }; }
  const sources = { plan, pr: null, harness: null, backlog: null, packet: null };
  if (o.json) { process.stdout.write(`${JSON.stringify(sources)}\n`); return; }
  const { lines } = render(sources, { width: widthOf(o), mode: o.mode });
  if (lines.length) process.stdout.write(`${lines.join('\n')}\n`);
}

async function watchView(o) {
  ({ ciState: ciStateFn } = await import('../lib/status.mjs'));
  const { planSnapshot, harnessSnapshot } = await import('../lib/backlog-state.mjs');
  const { selectPlan } = await import('../lib/durable-plan-observations.mjs');
  const worktree = (() => { try { return realpathSync(o.cwd); } catch { return o.cwd; } })();
  const tty = process.stdout.isTTY;
  const sources = { plan: null, pr: null, harness: null, backlog: null, packet: null };
  let banner = null, frames = 0, prAt = 0, closing = false;
  const draw = () => {
    const out = render(sources, { width: widthOf(o), mode: o.mode });
    const text = [...(banner ? [cut(banner, out.width)] : []), ...out.lines, '', cut(`q quit · r refresh PR check${o.pr ? '' : ' (off)'} · frame ${++frames}`, out.width)].join('\n');
    process.stdout.write(tty ? `${CLEAR}${text}\n` : `${text}\n\f`);
  };
  const refreshPr = (force = false) => {
    if (!o.pr) return;
    const now = Date.now();
    if (!force && now - prAt < o.prInterval) return;
    prAt = now;
    sources.pr = checkPr(worktree, sources.plan?.branch ?? null, { now });
  };
  const applyPlan = snapshot => {
    if (snapshot?.error) { banner = `shared observer: ${safe(snapshot.error, 100)}`; return; }
    const mine = selectPlan(snapshot, worktree);
    sources.plan = mine ?? { schemaVersion: 1, worktree, branch: null, head: null, record: null, state: snapshot?.state === 'unavailable' ? 'unavailable' : 'none', error: snapshot?.error ?? (snapshot?.state === 'unavailable' ? 'projection unavailable' : null), sourceRevision: null, verifiedAt: null, plan: null, observedAt: snapshot?.observedAt ?? Date.now() };
    banner = snapshot?.state === 'stale' && mine?.state === 'fresh' ? 'shared observer: another worktree\'s record is degraded' : null;
  };
  const applyHarness = snapshot => {
    const live = (snapshot?.observations ?? []).filter(x => x.worktrees?.includes(worktree) && x.presence !== 'exited' && !x.kind);
    const pick = live.find(x => x.activity && x.activity !== 'unknown') ?? live[0] ?? null;
    sources.harness = pick ? { harness: pick.harness, model: pick.model ?? null, activity: pick.activity ?? null, observedAt: pick.observedAt ?? snapshot.observedAt ?? null } : null;
  };
  const finish = code => { if (closing) return; closing = true; if (tty && process.stdin.isTTY) { try { process.stdin.setRawMode(false); } catch { /* already restored */ } } process.exit(code); };
  for (const s of ['SIGHUP', 'SIGTERM', 'SIGINT']) process.on(s, () => finish(0));
  process.on('SIGWINCH', draw);
  if (process.stdin.isTTY) {
    process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.setEncoding('utf8');
    process.stdin.on('data', k => { if (k === 'q' || k === '\u0003' || k === '\u0004') finish(0); if (k === 'r') { refreshPr(true); draw(); } });
  }
  let direct = null;
  const fallback = async () => {
    try { sources.plan = await readLocal(worktree); }
    catch (e) { sources.plan = { schemaVersion: 1, worktree, branch: null, head: null, record: null, state: 'unavailable', error: e.message, sourceRevision: null, verifiedAt: null, plan: null, observedAt: Date.now() }; }
    refreshPr(); draw();
  };
  try {
    const first = await planSnapshot(worktree);
    applyPlan(first); refreshPr(); draw();
    planSnapshot(worktree, { onSnapshot: s => { applyPlan(s); refreshPr(); draw(); } }).then(() => { banner = 'shared observer disconnected'; draw(); }).catch(e => { banner = `shared observer: ${safe(e.message, 100)}`; draw(); });
    harnessSnapshot(worktree, { onSnapshot: s => { applyHarness(s); draw(); } }).catch(() => { sources.harness = null; });
  } catch (e) {
    banner = `direct bounded reads every 5 s · shared observer unavailable: ${safe(e.message, 100)}`;
    await fallback();
    direct = setInterval(fallback, 5000);
  }
  await new Promise(() => {});   // until a signal or q
  clearInterval(direct);
}

export async function main(argv = process.argv.slice(2)) {
  const o = parseArgs(argv);
  if (o.watch) await watchView(o); else await once(o);
}

if (isMain(import.meta.url)) main().catch(e => { process.stderr.write(`orbit plan view: ${e.message}\n`); process.exit(2); });
