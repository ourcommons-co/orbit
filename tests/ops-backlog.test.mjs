// Ops → BACKLOG, the backlog in six lenses (docs/OPS-MENU.md, "BACKLOG"). A flat list of every actionable row
// mixes work already in flight with work only the operator can do, and says nothing of which tasks a live agent
// is on; BACKLOG tells them apart:
//   lens membership               ready to dispatch, for me, in flight, blocked, map and all open, as pure functions
//                                 over the backlog CLI's list --json rows in ops/backlog_view.mjs
//   for me orders by unblocks     within each For me group, the row that frees the most open rows first
//   in flight tags                exactly one tag per in-flight row, from agent_holds.mjs joined to the
//                                 worktree-to-task mapping, against fake processes, worktrees and branches
//   blocked shows why             blocked_reason, and the unmet prerequisites by id
//   map lens                      the blocker map (backlog_map.mjs) from the same list rows, quadrant first, each
//                                 row tagged ready, blocked, cycle or in flight; its preview the banners, table and flow
//   mint with a type              MINT's type picker, backlog_mint.mjs --type, and the typed id it mints
//   type codes                    each row's type code and the per-type counts in the header
//   one hand-out rule             the adapter's handOut, else ops/hand_out.mjs, is the only "free to hand out" rule
//   backlog row                   the menu row, the view through ops_fzf, task and the ⌘3 picker opening it
//   no double dispatch            an in-flight row continues or points at the live agent, never re-dispatches
//   backlog counts                the lens counts on the menu row and in the view header
//   stranded tag                  a task only on an unlanded branch, from stranded_tasks.mjs
//   batch claims                  the tasks a live batch run will take (batch_claims.mjs): in flight, tagged 🧩 batch,
//                                 never in Ready, and refused by the guard until the run is no longer live
//   draft tag                     a Ready row ops/readiness.mjs finds not ready reads draft (<codes>), still in Ready,
//                                 on Orbit's built-in backlog only
//   view writes nothing           the data path runs read-only queries and leaves the tree as it was
// The operator's owner value is "operator" here (backlog.operator in the fixture config). CI's Linux runner has
// no zsh, so the zsh wiring is pinned twice: source-level assertions that always run, and the real functions
// against a throwaway main checkout wherever zsh exists.
import { pgrepFixture, markedProcess } from './helpers/pgrep-fixture.mjs';
import { removeAfterScans, zshFixture as backlogZshFixture } from './helpers/backlog-zsh-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { spawnExited } from './helpers/child-status.mjs';
import { createHash } from 'node:crypto';
import { chmodSync, closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { collect, format } from '../ops/agent_holds.mjs';
import { HARNESSES } from '../chain/harnesses.mjs';
import { LENSES, agentPhrase, counts, countsLine, cut, fullText, guard, hasDetail, header, inFlightTag, laneResumeTarget, lensMembers, listWidth, loadLedger, mapPreviewText, paragraphs, parseLive, previewText, textCols, useHandOut, useReadiness, viewRow, wrap } from '../ops/backlog_view.mjs';
import { project } from './helpers/backlog-fixture.mjs';
import { ledger, parseTask, readTasks } from '../ops/backlog_cli.mjs';
import { projectRows, rowOf } from '../lib/backlog-source.mjs';
import { handOut as defaultHandOut } from '../ops/hand_out.mjs';
import { draftTag } from '../ops/readiness.mjs';
import { backlogKeyHints } from '../ops/help_view.mjs';
import { blockerMap } from '../ops/backlog_map.mjs';
import { mintBrief } from '../ops/backlog_mint_brief.mjs';
import { batchClaims, readBatchRuns, scanBatchClaims } from '../ops/batch_claims.mjs';
import { BACKLOG_LOCK_PREFIX } from '../ops/brainstorm.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { NO_SIBLING_PTY, shellQuote, siblingPicker } from './helpers/sibling-producer-fixture.mjs';

// The fixture project's facts, for the views judged in this process (the shell exports them for its own).
process.env.ORBIT_BASE = 'staging';
process.env.ORBIT_BACKLOG_OPERATOR = 'operator';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const OPS = join(ROOT, 'ops');
const VIEW_MJS = join(OPS, 'backlog_view.mjs');
const HAND_OUT = join(OPS, 'hand_out.mjs');
const read = (f) => readFileSync(f, 'utf8');
const AGENTS = read(join(OPS, 'agents.zsh'));
const BACKLOG = read(join(OPS, 'backlog.zsh'));
const MENU = read(join(OPS, 'ops_menu.zsh'));
const NO_ZSH = spawnSync('sh', ['-c', 'command -v zsh']).status === 0 ? false : 'zsh is not installed here (the CI runner); the source-level tests pin this contract';
const plain = (s) => String(s).replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
const body = (src, name) => src.match(new RegExp(`^${name}\\(\\) \\{[^\\n]*\\n([\\s\\S]*?)^\\}$`, 'm'))?.[1] ?? assert.fail(`defines ${name}()`);
const ids = (entries) => entries.map((e) => e.id);

// ── A fixture ledger: list --json rows plus what the other three queries say about them ──

const row = (id, status, owner, stream, title = `task ${id}`, extra = {}) => ({ id, status, owner, stream, title, points: 3, depends_on: [], blocked_reason: null, ...extra });
const ROWS = [
  row('T-RDY0PLAN0001', 'TODO', 'either', 'plan'),
  row('T-RDY0IMPL0001', 'TODO', 'agent', 'implement'),
  row('T-RDY0ASSESS01', 'TODO', 'agent', 'assess_cause'),
  row('T-RDY0ADJUD001', 'TODO', 'agent', 'adjudicate'),
  row('T-RDY0IMPL0002', 'TODO', 'agent', 'implement', 'held by a worktree', { depends_on: ['T-DONE00000001'] }),
  row('T-NOT0VERIFY01', 'TODO', 'agent', 'verify'),
  row('T-NOT0OPERAT01', 'TODO', 'agent', 'needs_operator'),
  row('T-INPROGRESS01', 'IN_PROGRESS', 'agent', 'implement', 'started, agent working'),
  row('T-INREVIEW0001', 'IN_REVIEW', 'agent', 'implement', 'in review, waiting on you'),
  row('T-INPROGRESS02', 'IN_PROGRESS', 'agent', 'implement', 'started, agent done'),
  row('T-INPROGRESS03', 'IN_PROGRESS', 'agent', 'implement', 'worktree, no agent'),
  row('T-INPROGRESS04', 'IN_PROGRESS', 'either', 'plan', 'branch only'),
  row('D.901', 'IN_PROGRESS', 'agent', 'implement', 'stale status'),
  row('T-OPER0BUILD01', 'TODO', 'operator', 'implement', 'operator builds, unblocks 3'),
  row('T-OPER0DECIDE1', 'TODO', 'operator', 'implement', 'Decide whether to keep it'),
  row('T-OPER0OPER001', 'TODO', 'operator', 'needs_operator', 'operator operates'),
  row('T-OPER0BUILD02', 'TODO', 'operator', 'plan', 'operator plans, unblocks 0'),
  row('T-OPER0INTENT1', 'TODO', 'operator', 'resolve_intent', 'what did we mean'),
  row('T-OPER0BUILD03', 'TODO', 'operator', 'implement', 'operator builds, unblocks 3 too'),
  row('T-OPER0VERIFY1', 'TODO', 'operator', 'verify', 'operator verifies'),
  row('T-OPER0BLOCK01', 'BLOCKED', 'operator', 'implement', 'operator blocked', { blocked_reason: 'waiting on the accountant' }),
  row('T-BLOCKED00001', 'BLOCKED', 'agent', 'implement', 'blocked on a vendor', { blocked_reason: 'vendor API not live yet' }),
  row('T-WAITSDEPS001', 'TODO', 'agent', 'implement', 'waits on two', { depends_on: ['T-BLOCKED00001', 'T-WONTFIX00001'] }),
  row('T-DEFERRED0001', 'DEFERRED', 'agent', 'implement', 'later'),
];
const NOT_ACTIONABLE = new Set(['T-OPER0BLOCK01', 'T-BLOCKED00001', 'T-WAITSDEPS001', 'T-DEFERRED0001']);
const LEDGER = {
  rows: ROWS,
  actionable: ROWS.filter((r) => !NOT_ACTIONABLE.has(r.id)).map((r) => r.id),
  blockers: [
    { id: 'T-OPER0BLOCK01', status: 'BLOCKED', reasons: [{ kind: 'status', detail: 'waiting on the accountant' }] },
    { id: 'T-BLOCKED00001', status: 'BLOCKED', reasons: [{ kind: 'status', detail: 'vendor API not live yet' }] },
    { id: 'T-WAITSDEPS001', status: 'TODO', reasons: [{ kind: 'dependency', edges: [{ id: 'T-BLOCKED00001', state: 'unsatisfied' }, { id: 'T-WONTFIX00001', state: 'unsatisfied' }] }] },
  ],
  unblockers: [
    { id: 'T-OPER0BUILD01', direct: [{ id: 'a' }, { id: 'b' }], transitive: [{ id: 'c' }] },
    { id: 'T-OPER0BUILD02', direct: [], transitive: [] },
    { id: 'T-OPER0BUILD03', direct: [{ id: 'a' }], transitive: [{ id: 'd' }, { id: 'e' }] },
    { id: 'T-OPER0OPER001', direct: [{ id: 'z' }], transitive: [] },
  ],
};

// ── Live facts against fake sources: processes and Claude sessions (the OPS_PROCS pattern), worktrees, branches ──

function liveFixture(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-backlog-live-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'main');
  const W = { working: 'chore-t-inprogress01-a', waiting: 'chore-t-inreview0001-b', done: 'chore-t-inprogress02-c', idle: 'chore-t-inprogress03-d', heldTodo: 'feat-t-rdy0impl0002-e' };
  for (const k of Object.keys(W)) { W[k] = join(base, 'wt', W[k]); mkdirSync(W[k], { recursive: true }); }
  const sessions = join(base, 'sessions');
  mkdirSync(sessions);
  const claude = (pid, status, cwd, kind = 'interactive') => writeFileSync(join(sessions, `${pid}.json`), JSON.stringify({ pid, sessionId: `s-${pid}`, status, cwd, kind, name: `agent ${pid}` }));
  claude(101, 'busy', W.working); claude(102, 'waiting', W.waiting, 'bg'); claude(103, 'idle', W.done); claude(104, 'busy', W.heldTodo);
  const procs = join(base, 'procs.json');
  writeFileSync(procs, JSON.stringify([
    { pid: 101, ppid: 1, args: 'claude', cwd: W.working, started: 1000 },
    { pid: 102, ppid: 1, args: 'claude', cwd: W.waiting, started: 1000 },
    { pid: 103, ppid: 1, args: 'claude', cwd: W.done, started: 1000 },
    { pid: 104, ppid: 1, args: 'claude', cwd: W.heldTodo, started: 1000 },
  ]));
  const env = { OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: sessions, OPS_CLAUDE_PROJECTS: join(base, 'projects'), OPS_CODEX_SESSIONS: join(base, 'codex') };
  const holds = format(collect({ worktrees: [main, ...Object.values(W)], main, env }));
  // the gather's WT records (ids as _wt_tasks prints them) and BR records, then agent_holds.mjs's records
  const records = [
    `WT\t${W.working}\tchore/t-inprogress01-a\tT-INPROGRESS01`,
    `WT\t${W.waiting}\tchore/t-inreview0001-b\tT-INREVIEW0001`,
    `WT\t${W.done}\tchore/t-inprogress02-c\tT-INPROGRESS02`,
    `WT\t${W.idle}\tchore/t-inprogress03-d\tT-INPROGRESS03`,
    `WT\t${W.heldTodo}\tfeat/t-rdy0impl0002-e\tT-RDY0IMPL0002`,
    'BR\tstaging', 'BR\tchore/t-inprogress01-a', 'BR\tplan/t-inprogress04-branch-only', 'BR\tfeat/d9010-not-this-one',
    holds,
  ].join('\n');
  return { base, W, live: { ...parseLive(records), stranded: [], at: Date.parse('2026-10-02T07:00:00Z') } };
}

// The live facts with a live batch run's claims (batch_claims.mjs): a free TODO row, a TODO row a live agent already
// holds in its worktree, and an IN_PROGRESS row a worktree carries; only the first reads as the batch's.
const CLAIM = { batch: 'program-plumbing', run: 'program-plumbing-2026-10-06', unit: 4 };
const withBatch = (live) => ({ ...live, batch: { 'T-RDY0PLAN0001': CLAIM, 'T-RDY0IMPL0002': { ...CLAIM, unit: 5 }, 'T-INPROGRESS03': { ...CLAIM, unit: 6 } } });

// A run dir under runs: run.json with its plan snapshot (units of scope.tasks or scope.pool) and a log of events.
function runDir(runs, runId, units, events, { firstUnit = 1, batch = runId.replace(/-\d{4}-.*$/, '') } = {}) {
  const dir = join(runs, runId);
  mkdirSync(dir, { recursive: true });
  const plan = { batch, units: units.map((scope, i) => ({ id: `u${i + 1}`, title: `unit ${i + 1}`, scope: { tasks: [], pool: null, paths: [], ...scope }, acceptance: ['done'], checks: [], repeat: false })) };
  writeFileSync(join(dir, 'run.json'), JSON.stringify({ run_id: runId, first_unit: firstUnit, plan: `batches/${batch}.md`, plan_snapshot: plan }));
  writeFileSync(join(dir, 'log.jsonl'), events.map((e, i) => `${JSON.stringify({ ts: `2026-10-06T0${i}:00:00Z`, session_id: null, ...e })}\n`).join(''));
  return dir;
}
const START = { event: 'supervisor-start', run_id: 'r', first_unit: 1, pid: process.pid, ts: new Date().toISOString() };
const STOP = { event: 'supervisor-stop' };
const UNIT_END = (unit) => ({ event: 'unit-end', unit });

// ── lens membership (AC1) ──

test('lens membership: each lens is a pure function over the backlog CLI\'s list --json rows, in a node module under ops/', (t) => {
  const m = lensMembers(LEDGER, null);
  // Ready to dispatch: TODO, actionable, owner agent or either, implement first, then plan, assess_cause, adjudicate
  assert.deepEqual(ids(m.ready), ['T-RDY0IMPL0001', 'T-RDY0IMPL0002', 'T-RDY0PLAN0001', 'T-RDY0ASSESS01', 'T-RDY0ADJUD001']);
  for (const kept of ['T-INPROGRESS01', 'T-OPER0BUILD01', 'T-NOT0VERIFY01', 'T-NOT0OPERAT01', 'T-WAITSDEPS001', 'T-DEFERRED0001']) {
    assert.ok(!ids(m.ready).includes(kept), `${kept} is not ready to dispatch`);
  }
  // once the live scan lands, a TODO row a worktree carries is no longer free to hand out
  const { live } = liveFixture(t);
  assert.ok(!ids(lensMembers(LEDGER, live).ready).includes('T-RDY0IMPL0002'), 'held by a live agent in its worktree');
  // ...and it is in flight instead, after the started rows: dispatched, though the ledger still says TODO
  assert.deepEqual(ids(lensMembers(LEDGER, live).flight), [...ids(m.flight), 'T-RDY0IMPL0002'], 'a dispatched TODO row is in flight, not in no lens');
  for (const id of ['T-RDY0PLAN0001', 'T-WAITSDEPS001']) assert.ok(!ids(lensMembers(LEDGER, live).flight).includes(id), `${id}: TODO and carried by nothing, so not in flight`);
  // a TODO row a live batch run will take is in flight too, not Ready: the run is about to start it
  const batched = lensMembers(LEDGER, withBatch(live));
  assert.ok(!ids(batched.ready).includes('T-RDY0PLAN0001'), 'a batch run\'s task is not ready to dispatch');
  assert.deepEqual(ids(batched.flight), [...ids(m.flight), 'T-RDY0PLAN0001', 'T-RDY0IMPL0002'], 'in flight, in ledger order');
  // For me: owner operator and actionable, decisions, then needs_operator, then plan and implement, then the rest
  assert.deepEqual(m.me.map((e) => `${e.group} ${e.id}`), [
    'decide T-OPER0DECIDE1', 'decide T-OPER0INTENT1', 'operator T-OPER0OPER001',
    'build T-OPER0BUILD01', 'build T-OPER0BUILD03', 'build T-OPER0BUILD02', 'other T-OPER0VERIFY1',
  ]);
  assert.ok(!ids(m.me).includes('T-OPER0BLOCK01'), 'a BLOCKED row of the operator\'s is not actionable');
  assert.deepEqual(ids(m.flight), ['T-INPROGRESS01', 'T-INREVIEW0001', 'T-INPROGRESS02', 'T-INPROGRESS03', 'T-INPROGRESS04', 'D.901']);
  assert.deepEqual(ids(m.blocked), ['T-OPER0BLOCK01', 'T-BLOCKED00001', 'T-WAITSDEPS001']);
  assert.deepEqual(ids(m.all), ids(ROWS), 'All open: every open row');
  // the lenses live in the node module, not in more zsh
  for (const word of ['READY_STREAMS', 'resolve_intent', 'needs_operator', 'IN_REVIEW']) assert.ok(!BACKLOG.includes(word) && !AGENTS.includes(word), `${word} stays out of the zsh`);
});

// ── routed tasks: the class decides where a For me row sits, and its line says it ──

test('for me groups routes: irreversible first, then product, then the other operator rows, then ops; a row without route as before', () => {
  const routed = (id, cls) => row(id, 'TODO', 'operator', 'needs_operator', `routed ${cls}`, { route: { class: cls, detail: `why ${cls}` } });
  const extra = [routed('EN-ROUTEOPS001', 'ops'), routed('EN-ROUTEPROD01', 'product'), routed('EN-ROUTEIRREV1', 'irreversible')];
  const l = { ...LEDGER, rows: [...LEDGER.rows, ...extra], actionable: [...LEDGER.actionable, ...ids(extra)] };
  const me = lensMembers(l, null).me;
  assert.deepEqual(me.map((e) => `${e.group} ${e.id}`), [
    'irreversible EN-ROUTEIRREV1', 'product EN-ROUTEPROD01',
    'decide T-OPER0DECIDE1', 'decide T-OPER0INTENT1', 'operator T-OPER0OPER001', 'ops EN-ROUTEOPS001',
    'build T-OPER0BUILD01', 'build T-OPER0BUILD03', 'build T-OPER0BUILD02', 'other T-OPER0VERIFY1',
  ]);
  const line = (id) => plain(viewRow(me.find((e) => e.id === id), 'me').split('\t')[2]);
  assert.match(line('EN-ROUTEIRREV1'), /  irreversible\?  routed irreversible$/);
  assert.match(line('EN-ROUTEPROD01'), /  product\?  routed product$/);
  assert.match(line('EN-ROUTEOPS001'), /  ops\?  routed ops$/);
  assert.equal(viewRow(lensMembers(LEDGER, null).me.find((e) => e.id === 'T-OPER0OPER001'), 'me'), viewRow(me.find((e) => e.id === 'T-OPER0OPER001'), 'me'), 'a row with no route renders as before');
  assert.doesNotMatch(line('T-OPER0OPER001'), /\?/);
  assert.match(plain(viewRow({ ...extra[0] }, 'all').split('\t')[2]), /ops\?  routed ops$/, 'the marker is on the row in any lens');
});

// ── for me orders by unblocks (AC2) ──

test('for me orders by unblocks: within a group the row that unblocks the most open rows leads, ties keep ledger order, zero goes last', () => {
  const build = lensMembers(LEDGER, null).me.filter((e) => e.group === 'build');
  assert.deepEqual(build.map((e) => [e.id, e.unblocks]), [['T-OPER0BUILD01', 3], ['T-OPER0BUILD03', 3], ['T-OPER0BUILD02', 0]]);
  // groups come first: a decision that unblocks nothing still leads an operator task that unblocks one
  const me = lensMembers(LEDGER, null).me;
  assert.ok(me.findIndex((e) => e.id === 'T-OPER0INTENT1') < me.findIndex((e) => e.id === 'T-OPER0OPER001'));
  // the count is the one behind backlog.sh unblockers: direct plus transitive
  const flipped = { ...LEDGER, unblockers: [...LEDGER.unblockers, { id: 'T-OPER0BUILD02', direct: [{ id: 'q' }], transitive: [{ id: 'r' }, { id: 's' }, { id: 'u' }] }].slice(1) };
  assert.deepEqual(lensMembers(flipped, null).me.filter((e) => e.group === 'build').map((e) => e.id), ['T-OPER0BUILD02', 'T-OPER0BUILD03', 'T-OPER0BUILD01']);
});

// ── in flight tags (AC3) ──

test('in flight tags: one tag per row (live agent working, waiting or done; worktree with no agent; branch only; none) from agent_holds joined to the worktree mapping', (t) => {
  const { live, W } = liveFixture(t);
  const tag = (id) => inFlightTag(id, live);
  assert.deepEqual([tag('T-INPROGRESS01').kind, tag('T-INPROGRESS01').state, tag('T-INPROGRESS01').worktree], ['agent', 'working', W.working]);
  assert.deepEqual([tag('T-INREVIEW0001').kind, tag('T-INREVIEW0001').state], ['agent', 'waiting']);
  assert.deepEqual([tag('T-INPROGRESS02').kind, tag('T-INPROGRESS02').state], ['agent', 'done'], 'an idle Claude session reads done');
  assert.deepEqual(tag('T-INPROGRESS03'), { kind: 'worktree', worktree: W.idle });
  assert.deepEqual(tag('T-INPROGRESS04'), { kind: 'branch', branch: 'plan/t-inprogress04-branch-only' });
  assert.deepEqual(tag('D.901'), { kind: 'none' }, 'd9010 is not d901: the token must end at a dash or the end');
  const flight = lensMembers(LEDGER, live).flight;
  assert.ok(flight.every((e) => e.tag && ['agent', 'worktree', 'branch', 'none'].includes(e.tag.kind)), 'exactly one tag each');
  const shown = flight.map((e) => plain(viewRow(e, 'flight').split('\t')[2]));
  for (const [i, words] of [[0, '⏳ working'], [1, '✋ waiting on you'], [2, '○ agent idle'], [3, '📁 worktree, no agent'], [4, '🌿 branch only'], [5, '·  none (stale status)']]) {
    assert.ok(shown[i].includes(words), `${shown[i]} shows ${words}`);
  }
  const dispatched = flight.find((e) => e.id === 'T-RDY0IMPL0002');
  assert.match(plain(viewRow(dispatched, 'flight')), /⏳ working\s+dispatched/, 'a TODO row an agent carries reads dispatched');
  assert.match(plain(viewRow(flight[0], 'flight')), /started/);
  // before the scan lands the rows draw anyway, tagged as scanning
  assert.ok(lensMembers(LEDGER, null).flight.every((e) => e.tag === null));
  assert.match(plain(viewRow(lensMembers(LEDGER, null).flight[0], 'flight')), /…  scanning/);
  // a live batch run's task: one batch tag, unless a live agent or worktree already has it; then that tag, still
  // naming the batch (the run's unit agent at work in its worktree), so every task a run holds reads 🧩
  const b = withBatch(live);
  assert.deepEqual(inFlightTag('T-RDY0PLAN0001', b), { kind: 'batch', ...CLAIM });
  assert.equal(inFlightTag('T-RDY0IMPL0002', b).kind, 'agent', 'a live agent wins over the batch');
  assert.deepEqual(inFlightTag('T-RDY0IMPL0002', b).batch, { ...CLAIM, unit: 5 }, 'and keeps its batch');
  assert.deepEqual(inFlightTag('T-INPROGRESS03', b), { kind: 'worktree', worktree: W.idle, batch: { ...CLAIM, unit: 6 } }, 'a worktree wins over the batch, and keeps it');
  assert.equal(inFlightTag('T-RDY0IMPL0002', live).batch, undefined, 'no batch, no batch field');
  const flightB = lensMembers(LEDGER, b).flight;
  const queued = flightB.find((e) => e.id === 'T-RDY0PLAN0001');
  assert.match(plain(viewRow(queued, 'flight')), /🧩 batch program-plumbing unit 4\s+queued\s+task T-RDY0PLAN0001/);
  assert.match(plain(viewRow(flightB.find((e) => e.id === 'T-RDY0IMPL0002'), 'flight')), /🧩 batch program-plumbing unit 5 · ⏳ working\s+dispatched/);
  assert.match(plain(viewRow(flightB.find((e) => e.id === 'T-INPROGRESS03'), 'flight')), /🧩 batch program-plumbing unit 6 · 📁 no agent\s+started/);
  assert.equal(counts(lensMembers(LEDGER, b), b).waiting, counts(lensMembers(LEDGER, live), live).waiting, 'a batch agent waiting on you still counts');
  // a row waiting on it shows that prerequisite in flight
  const onBatch = { ...LEDGER, blockers: LEDGER.blockers.map((x) => (x.id === 'T-WAITSDEPS001' ? { ...x, reasons: [{ kind: 'dependency', edges: [{ id: 'T-RDY0PLAN0001', state: 'unsatisfied' }] }] } : x)) };
  assert.match(plain(viewRow(lensMembers(onBatch, b).blocked.find((e) => e.id === 'T-WAITSDEPS001'), 'blocked')), /⏸ waits on T-RDY0PLAN0001 \(in flight\)$/);
  // liveness is never a stored claim: the gather joins _wt_tasks and _agent_holds
  const gather = body(BACKLOG, '_backlog_live_records');
  assert.ok(gather.includes('_wt_tasks "$w" "$b" "$jobs"') && gather.includes('_agent_holds'), gather);
  assert.match(body(BACKLOG, '_backlog_live'), /records=\$\(mktemp "\$1\/\.records\.XXXXXX"\)/);
  assert.match(body(BACKLOG, '_backlog_live'), /_backlog_live_records "\$mode" > "\$records" \|\|/);
  assert.match(body(BACKLOG, '_backlog_live'), /node .*backlog_view\.mjs.*< "\$records"/);
});

// ── blocked shows why (AC4) ──

test('blocked shows why: blocked_reason on every BLOCKED row, the unmet prerequisite ids on every dependency-blocked row', (t) => {
  const blocked = lensMembers(LEDGER, null).blocked;
  const shown = Object.fromEntries(blocked.map((e) => [e.id, plain(viewRow(e, 'blocked').split('\t')[2])]));
  assert.match(shown['T-BLOCKED00001'], /✗ vendor API not live yet/);
  assert.match(shown['T-OPER0BLOCK01'], /✗ waiting on the accountant/);
  assert.match(shown['T-WAITSDEPS001'], /⏸ waits on T-BLOCKED00001, T-WONTFIX00001$/);
  assert.doesNotMatch(shown['T-WAITSDEPS001'], /✗/, 'not BLOCKED itself: no reason line');
  // a prerequisite already in flight says so: the row waits on work under way, not on nothing
  const { live } = liveFixture(t);
  const onFlying = { ...LEDGER, blockers: LEDGER.blockers.map((b) => (b.id === 'T-WAITSDEPS001'
    ? { ...b, reasons: [{ kind: 'dependency', edges: [{ id: 'T-RDY0IMPL0002', state: 'unsatisfied' }, { id: 'T-BLOCKED00001', state: 'unsatisfied' }] }] } : b)) };
  const waiting = lensMembers(onFlying, live).blocked.find((e) => e.id === 'T-WAITSDEPS001');
  assert.match(plain(viewRow(waiting, 'blocked')), /⏸ waits on T-RDY0IMPL0002 \(in flight\), T-BLOCKED00001$/);
  const noReason = lensMembers({ ...LEDGER, rows: LEDGER.rows.map((r) => (r.id === 'T-BLOCKED00001' ? { ...r, blocked_reason: null } : r)) }, null);
  assert.match(plain(viewRow(noReason.blocked.find((e) => e.id === 'T-BLOCKED00001'), 'blocked')), /✗ vendor API not live yet/, 'falls back to the CLI\'s reason');
});

test('map lens: one row per blocker in rank order, from the list rows the view already reads, tagged ready, blocked or cycle', async (t) => {
  // T-BLOCKED00001 is the fixture's one blocker: BLOCKED with no open prerequisite (external, hard), one 3-point waiter
  const m = lensMembers(LEDGER, null);
  assert.deepEqual(m.map, blockerMap(LEDGER.rows, { operator: 'operator' }).blockers, 'the module, over the list rows alone');
  assert.deepEqual(m.map.map((e) => [e.id, e.quadrant, e.kind, e.impact, e.state]), [['T-BLOCKED00001', 'minor-hard', 'external', 3, 'blocked']]);
  // more blockers: the module's order, major-easy first, a cycle's rows last, each with its quadrant and start tag
  const rows = [...ROWS,
    row('T-MAJOREASY001', 'TODO', 'operator', 'needs_operator', 'sign off the schema'),
    ...[1, 2].map((n) => row(`T-WAITSMAJOR0${n}`, 'TODO', 'agent', 'implement', 'waits on the schema', { depends_on: ['T-MAJOREASY001'] })),
    row('T-WAITSMAJOR03', 'TODO', 'agent', 'implement', 'waits on a wait', { depends_on: ['T-WAITSMAJOR01'] }),
    row('T-RING00000001', 'TODO', 'agent', 'implement', 'ring one', { depends_on: ['T-RING00000002'] }),
    row('T-RING00000002', 'TODO', 'agent', 'implement', 'ring two', { depends_on: ['T-RING00000001'] }),
  ];
  const more = lensMembers({ ...LEDGER, rows }, null).map;
  assert.deepEqual(more.map((e) => [e.id, e.state]), [['T-MAJOREASY001', 'ready'], ['T-BLOCKED00001', 'blocked'], ['T-WAITSMAJOR01', 'blocked'], ['T-RING00000001', 'cycle'], ['T-RING00000002', 'cycle']]);
  const shown = (e) => plain(viewRow(e, 'map').split('\t')[2]);
  assert.match(shown(more[0]), /^T-MAJOREASY001 +3pt {2}🔥 major·easy {2}ready {6}signoff {6}impact {3}9 {2}sign off the schema$/);
  assert.match(shown(more[1]), /🧱 minor·hard {2}blocked {4}external {5}impact {3}3 {2}blocked on a vendor$/);
  assert.match(shown(more[2]), /🧱 minor·hard {2}blocked {4}build {8}impact {3}3 {2}waits on the schema$/);
  assert.match(shown(more[3]), /⟳ {2}cycle {7}cycle {6}build {8}impact {3}0 {2}ring one$/);
  assert.equal(textCols(shown(more[0])) - textCols('sign off the schema'), textCols(shown(more[3])) - textCols('ring one'), 'the columns line up');
  // after blocked in the tab cycle, and in the header
  const { LENSES, nextLens } = await import('../ops/backlog_view.mjs');
  assert.deepEqual(LENSES, ['ready', 'me', 'flight', 'blocked', 'map', 'all']);
  assert.equal(nextLens('blocked', 'next'), 'map');
  assert.equal(nextLens('map', 'next'), 'all');
  assert.match(plain(header('map', counts(m, null), null)), /blocked 3 {3}MAP 1 {3}all 24\n/);
});

test('map lens: a blocker in flight (a batch run will take it, an agent or worktree has it, or started) reads in flight, never ready, and ranks after the free ones of its quadrant', () => {
  const rows = [...ROWS,
    row('T-MAJOREASY001', 'TODO', 'operator', 'needs_operator', 'sign off the schema'),
    row('T-MAJOREASY002', 'TODO', 'operator', 'needs_operator', 'sign off the format'),
    ...[1, 2].map((n) => row(`T-WAITSMAJOR0${n}`, 'TODO', 'agent', 'implement', 'waits on both', { depends_on: ['T-MAJOREASY001', 'T-MAJOREASY002'] })),
    row('T-WAITSMAJOR03', 'TODO', 'agent', 'implement', 'waits on a wait', { depends_on: ['T-WAITSMAJOR01'] }),
  ];
  const ledger = { ...LEDGER, rows };
  const free = lensMembers(ledger, null).map;
  assert.deepEqual(free.slice(0, 2).map((e) => [e.id, e.state]), [['T-MAJOREASY001', 'ready'], ['T-MAJOREASY002', 'ready']]);
  const live = { worktrees: [], agents: [], holds: [], branches: [], stranded: [], batch: { 'T-MAJOREASY001': CLAIM, 'T-WAITSMAJOR01': { ...CLAIM, unit: 5 } } };
  const map = lensMembers(ledger, live).map;
  assert.deepEqual(map.slice(0, 2).map((e) => [e.id, e.state]), [['T-MAJOREASY002', 'ready'], ['T-MAJOREASY001', 'flight']], 'the free one first');
  const claimed = map.find((e) => e.id === 'T-MAJOREASY001');
  assert.equal(claimed.flight, 'batch program-plumbing unit 4');
  assert.match(plain(viewRow(claimed, 'map').split('\t')[2]), /🔥 major·easy {2}in flight {2}signoff/);
  const after = map.find((e) => e.id === 'T-WAITSMAJOR01');
  assert.deepEqual([after.state, after.waits_on], ['flight', ['T-MAJOREASY001', 'T-MAJOREASY002']], 'a claimed blocker that waits keeps what it waits on');
  // the preview says so, where it said ready to start
  const text = plain(mapPreviewText(ledger, 'T-MAJOREASY001', 90, live)).replace(/│/g, ' ').replace(/\s+/g, ' ');   // the table's cells wrap; their other column is empty here
  assert.ok(text.includes('in flight: batch program-plumbing unit 4'), text);
  assert.ok(text.includes('in flight: batch program-plumbing unit 5, blocked on T-MAJOREASY001, T-MAJOREASY002'), text);
  assert.ok(!plain(mapPreviewText(ledger, 'T-MAJOREASY001', 90, null)).includes('in flight'), 'before the scan: the graph alone');
  // a started row is in flight on the map too, scan or none, in the list and in the preview alike
  const started = { ...ledger, rows: rows.map((r) => (r.id === 'T-MAJOREASY002' ? { ...r, status: 'IN_PROGRESS' } : r)) };
  assert.equal(lensMembers(started, live).map.find((e) => e.id === 'T-MAJOREASY002').flight, 'in progress');
  assert.equal(lensMembers(started, null).map.find((e) => e.id === 'T-MAJOREASY002').flight, 'in progress');
  assert.ok(plain(mapPreviewText(started, 'T-MAJOREASY002', 90, null)).replace(/│/g, ' ').replace(/\s+/g, ' ').includes('in flight: in progress'));
  // the view's rows carry the CLI's blockers: a dependency it reports unsatisfied but lists no longer still blocks
  const onGone = { ...LEDGER, rows: [...ROWS, row('T-ONGONE000001', 'TODO', 'agent', 'implement', 'waits on a wontfix', { depends_on: ['T-GONE00000001'] }), row('T-W00000000001', 'TODO', 'agent', 'implement', 'waits', { depends_on: ['T-ONGONE000001'] })],
    blockers: [...LEDGER.blockers, { id: 'T-ONGONE000001', reasons: [{ kind: 'dependency', edges: [{ id: 'T-GONE00000001', state: 'unsatisfied' }] }] }] };
  const gone = lensMembers(onGone, null).map.find((e) => e.id === 'T-ONGONE000001');
  assert.deepEqual([gone.state, gone.waits_on], ['blocked', ['T-GONE00000001']]);
});

test('map lens preview: at the pane\'s width, the cycle banners, the table, then the selected blocker\'s group of the flow, it marked', () => {
  const rows = [...ROWS,
    row('T-MAJOREASY001', 'TODO', 'operator', 'needs_operator', 'sign off the schema'),
    ...[1, 2].map((n) => row(`T-WAITSMAJOR0${n}`, 'TODO', 'agent', 'implement', 'waits on the schema', { depends_on: ['T-MAJOREASY001'] })),
    row('T-RING00000001', 'TODO', 'agent', 'implement', 'ring one', { depends_on: ['T-RING00000002'] }),
    row('T-RING00000002', 'TODO', 'agent', 'implement', 'ring two', { depends_on: ['T-RING00000001'] }),
  ];
  const ledger = { ...LEDGER, rows };
  for (const width of [50, 62, 90]) {
    const out = plain(mapPreviewText(ledger, 'T-MAJOREASY001', width)).trimEnd().split('\n');
    for (const l of out) assert.ok(textCols(l) <= width, `${width}: ${l}`);
    const table = out.findIndex((l) => l.startsWith('┌'));
    const flow = out.findIndex((l) => l.startsWith('top-down flow'));
    assert.ok(out[0].startsWith('⟳ CYCLE  T-RING00000001 → '), 'the banner first');
    const banner = out.slice(0, table).join(' ').replace(/\s+/g, ' ');
    assert.ok(banner.includes('⟳ CYCLE T-RING00000001 → T-RING00000002 → T-RING00000001') && banner.includes('one depends_on must be broken'), banner);
    assert.ok(table > 1 && flow > table, 'then the table, then the flow');
    assert.ok(out.slice(table, flow).some((l) => l.includes('▶ T-MAJOREASY001')), 'the blocker marked in the table');
    assert.ok(out.slice(flow).some((l) => l.includes('▶T-MAJOREASY001')), 'and in the flow');
    const inFlow = out.slice(flow).join('\n');
    assert.ok(inFlow.includes('T-WAITSMAJOR01') && inFlow.includes('T-WAITSMAJOR02'), 'its group');
    assert.ok(!inFlow.includes('T-BLOCKED00001') && !inFlow.includes('T-RING00000001'), 'and no other group');
  }
  assert.equal(mapPreviewText(ledger, 'T-RDY0IMPL0001', 80), null, 'a row that is no blocker: the ordinary preview');
});

// ── one hand-out rule (AC5) ──

test('one hand-out rule: Orbit\'s default imports nothing, the Ready lens and the guard call it, and the adapter\'s replaces it', async () => {
  const src = read(HAND_OUT);
  const imports = [...src.matchAll(/^\s*import\s[^;]*?from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]);
  assert.deepEqual(imports, [], 'hand_out.mjs has no imports at all');
  assert.doesNotMatch(src.replace(/^\s*(\/\/|\*|\/\*\*).*$/gm, ''), /fzf|require\(|import\(/, 'nor any in its code');
  const { handOut } = await import(HAND_OUT);
  assert.equal(handOut({ id: 'T-X', status: 'TODO', owner: 'agent', depends_on: [] }).free, true);
  assert.deepEqual(handOut({ id: 'T-X', status: 'IN_PROGRESS', owner: 'agent' }).reasons.map((r) => r.code), ['in_progress']);
  // the view's two callers go through the one rule rather than restating it
  const view = read(VIEW_MJS);
  assert.match(view, /^import \{ handOut as defaultHandOut, operatorOwner \} from '\.\/hand_out\.mjs';$/m);
  assert.match(view, /useHandOut\(\(await loadAdapter\(\{ handOut: defaultHandOut \}\)\)\.handOut\)/, 'main() takes the adapter\'s rule');
  for (const fn of ['lensMembers', 'guard']) {
    const s2 = view.slice(view.indexOf(`export function ${fn}(`));
    assert.match(s2.slice(0, s2.indexOf('\n}\n')), /handOut\(/, `${fn} judges by handOut`);
  }
  assert.doesNotMatch(view, /'BLOCKED' \|\| r\.status === 'DEFERRED'|owner !== /, 'no second copy of the rule');
  // the chain pre-flight's DROP class defaults to the same module
  assert.match(read(join(ROOT, 'chain', 'ready.mjs')), /import \{ handOut as defaultHandOut \} from "\.\.\/ops\/hand_out\.mjs";/);
});

// ── backlog row replaces dispatch (AC6) ──

test('Gemini chooser wiring previews readiness and passes the pinned profile', () => {
  const pick = body(AGENTS, '_task_pick');
  const preview = body(AGENTS, '_engine_preview');
  assert.match(pick, /gemini "\$\{OPS_ACCENT\}Gemini \(via Antigravity\), headless/);
  assert.match(preview, /gemini\) node "\$OPS_DIR\/router_dispatch_choice\.mjs" "\$ORBIT_MAIN" "\$2" --gemini-preview/);
  assert.match(pick, /--gemini-profiles/);
  assert.match(pick, /_task_headless "\$id" antigravity '' "\$outside_program" '' "\$gprofile" \|\| return 1/);
});

test('backlog row replaces dispatch: WORK leads with PM then BACKLOG, enter opens the view on Ready to dispatch, and task and the ⌘3 picker open the same view (source)', () => {
  const rows = spawnSync('sh', [join(OPS, 'ops_view.sh'), 'rows', '0', '0', 'on'], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean).map((l) => l.split('\t'));
  const work = rows.findIndex(([id]) => id === '__sep_work__');
  assert.ok(work >= 0);
  assert.equal(rows[work + 1][0], '__pm__');
  assert.equal(rows[work + 2][0], '__backlog__');
  assert.match(plain(rows[work + 2][1]), /^ {2}📋 {2}BACKLOG/);
  assert.ok(!rows.some(([k, l]) => k === '__task__' || /DISPATCH/.test(plain(l))), 'no DISPATCH row');
  assert.match(MENU, /^ {4}__backlog__\) _ops_run BACKLOG _ops_backlog ;;$/m);
  assert.doesNotMatch(MENU, /_ops_dispatch|__task__\)/);
  assert.match(body(MENU, '_ops_backlog') + MENU.match(/^_ops_backlog\(\) .*$/m)?.[0], /_task_pick/);
  assert.match(AGENTS, /^task\(\) \{[\s\S]*?_orbit_here \|\| return 1; _task_pick "\$@"/m, 'the task command, for the project the shell is in');
  assert.match(body(AGENTS, '_wt_pick'), /__task__\) _task_pick codex ;;/, 'the in-place Codex picker');
  assert.match(body(AGENTS, '_task_pick'), /picked=\$\(_task_select "\$c"\)/);
  assert.ok(!/^_task_select\(\)/m.test(AGENTS) && /^_task_select\(\)/m.test(BACKLOG), '_task_select is the BACKLOG view');
  const view = body(BACKLOG, '_task_select');
  assert.match(view, /lens=\$\{2:-\$\{OPS_BACKLOG_LENS:-ready\}\}/, 'it defaults to Ready to dispatch, with the scoped failed-lanes entry point');
  assert.match(view, /ops_fzf --title backlog --prompt task --mode multi --size wide/);   // multi: Ready marks rows (EN-MWLIA25VT8YS)
  // the preview and the lens keys serve the files each draw leaves (preview.<id>, rows.<lens>: ops_view.sh task and
  // lens, sh alone), and fall back to backlog_view.mjs when the file is not drawn (tests/ops-latency.test.mjs)
  assert.match(view, /--preview="\$view task \$\{\(q\)c\} \{1\} \\\$FZF_PREVIEW_COLUMNS \|\| node \$\{\(q\)OPS_DIR\}\/backlog_view\.mjs preview \{1\} --repo \$\{\(q\)main\} --cache \$\{\(q\)c\} --width \\\$FZF_PREVIEW_COLUMNS"/, 'the view draws the preview at the pane\'s width');
  // a lens key draws first, then shows: a reload chained with transform-header shows the old header (fzf runs
  // the transform before the reload's command has written the new one)
  // (EN-MWLIA25VT8YS: in Ready, tab marks a row instead; outside it, the lens step is unchanged.)
  assert.match(view, /--bind="tab:transform:\[ \\"\\\$\(cat \$\{\(q\)c\}\/lens\)\\" = ready \] && echo toggle\+down \|\| \$view lens \$\{\(q\)c\} next \|\| \$rows --lens next --actions"/);
  assert.match(view, /--bind="shift-tab:transform:\$view lens \$\{\(q\)c\} prev \|\| \$rows --lens prev --actions"/);
  assert.doesNotMatch(view, /reload-sync\(\$rows/);
  assert.doesNotMatch(view, /--track|--id-nth/, 'no tracking: while fzf hunts a tracked row gone from the new lens it shows no header change');
  assert.match(view, /every\(1\):bg-transform:sh \$\{\(q\)OPS_DIR\}\/ops_view\.sh regen/, 'the tags fill in by themselves');
  assert.match(AGENTS, /^source "\$OPS_DIR\/backlog\.zsh"$/m);
});

test('backlog row replaces dispatch: the view opens through ops_fzf on the Ready lens, steps lenses on tab, and the tick reloads once the tags land', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t);
  const r = fx.run('_task_select');
  assert.equal(r.status, 0, r.stderr);
  const [call] = fx.calls('fzf');
  assert.ok(call, 'one fzf');
  assert.ok(call.argv.includes('--border-label= backlog '));
  assert.ok(call.argv.some((a) => a.startsWith('--preview=') && /backlog_view\.mjs preview \{1\} .* --width \$FZF_PREVIEW_COLUMNS$/.test(a)));
  const hdr = plain(call.argv.find((a) => a.startsWith('--header=')));
  assert.match(hdr, / READY 2 .*for me 1.*in flight 1.*blocked 0.*all 4/s, hdr);
  assert.deepEqual(call.stdin.trim().split('\n').map((l) => l.split('\t')[0]), ['T-RDY0IMPL0001', 'T-RDY0PLAN0001'], 'the Ready lens rows');
  // the tab bind's command, run as fzf would: it draws the next lens, rows and header both, and only then
  // prints the actions that show them; the tick reloads once per scan
  const tab = call.argv.find((a) => a.startsWith('--bind=tab:transform:')).slice('--bind=tab:transform:'.length);
  const cache = mkdtempSync(join(fx.base, 'tmp', 'c-'));
  // a cache this draw has not filled (no rows.<lens> yet): the sh lens step gives way to backlog_view.mjs, which draws
  const key = tab.replace(/lens \S+ next/, `lens ${cache} next`).replace(/--cache \S+/, `--cache ${cache}`);
  const next = fx.shell(`print -r -- ready > ${cache}/lens; ${key}`);
  assert.equal(next.stdout.trim(), `transform-header(cat '${cache}/header')+reload-sync(cat '${cache}/rows')+refresh-preview`, 'the map lens draws its preview differently, so the preview is redrawn too');
  assert.deepEqual(read(join(cache, 'rows')).trim().split('\n').map((l) => l.split('\t')[0]), ['T-OPER0BUILD01']);
  assert.match(plain(read(join(cache, 'header'))), /^ready 2 {2} FOR ME 1 /, 'the header already names the new lens');
  assert.equal(read(join(cache, 'lens')).trim(), 'me');
  // that draw left every lens: the next tab is sh alone (ops_view.sh lens), showing the drawn files
  for (const lens of ['ready', 'me', 'flight', 'blocked', 'map', 'all']) assert.ok(existsSync(join(cache, `rows.${lens}`)) && existsSync(join(cache, `header.${lens}`)), `${lens} drawn`);
  const again = fx.shell(key);
  assert.equal(again.stdout.trim(), `transform-header(cat '${cache}/header.flight')+reload-sync(cat '${cache}/rows.flight')+refresh-preview`);
  assert.equal(read(join(cache, 'lens')).trim(), 'flight');
  assert.deepEqual(read(join(cache, 'rows.flight')).trim().split('\n').map((l) => l.split('\t')[0]), ['T-INPROGRESS01']);
  // and the preview command serves the drawn preview at the drawn width, falling back to backlog_view.mjs otherwise
  const preview = call.argv.find((a) => a.startsWith('--preview=')).slice('--preview='.length).replace(/task \S+ \{1\}/, `task ${cache} {1}`).replace(/--cache \S+/, `--cache ${cache}`);
  const pane = read(join(cache, 'pwidth')).trim();
  const served = fx.run(preview.replaceAll('{1}', 'T-INPROGRESS01'), { FZF_PREVIEW_COLUMNS: pane });   // run: the pane width in the environment, as fzf gives it
  assert.ok(!existsSync(join(cache, 'preview.T-INPROGRESS01')), 'a row with no summary or criteria has no drawn preview: its preview is the CLI\'s show, through the fallback');
  const drawn = fx.shell(`node ${JSON.stringify(VIEW_MJS)} preview T-INPROGRESS01 --repo ${JSON.stringify(fx.main)} --cache ${cache} --width ${pane}`);
  assert.equal(served.stdout, drawn.stdout, 'the same text backlog_view.mjs preview draws');
  assert.equal(fx.run(preview.replaceAll('{1}', 'T-INPROGRESS01'), { FZF_PREVIEW_COLUMNS: String(Number(pane) + 7) }).stdout,
    fx.shell(`node ${JSON.stringify(VIEW_MJS)} preview T-INPROGRESS01 --repo ${JSON.stringify(fx.main)} --cache ${cache} --width ${Number(pane) + 7}`).stdout, 'another width: the fallback, at that width');
  const regen = () => spawnSync('sh', [join(OPS, 'ops_view.sh'), 'regen', cache], { encoding: 'utf8' }).stdout.trim();
  assert.equal(regen(), '', 'no scan yet');
  writeFileSync(join(cache, 'gen'), '1\n');
  assert.equal(regen(), `transform-header(cat '${cache}/header')+reload-sync(cat '${cache}/rows')`);
  assert.equal(regen(), '', 'once per scan');
  // task and the ⌘3 picker's backlog row open the same view
  for (const cmd of ['task', '_task_pick codex']) {
    const before = fx.calls('fzf').length;
    assert.equal(fx.run(cmd).status, 0);
    assert.ok(fx.calls('fzf').slice(before)[0]?.argv.includes('--border-label= backlog '), `${cmd} opens the view`);
  }
});

// ── the preview and the full view (T-MUVZAAOTUCQ5) ──

// A task as Orbit's own CLI lists it: the summary keeps the file's hard wrap at about 118 columns.
const SUMMARY = [
  'The BACKLOG view\'s preview is hard to read (operator\'s screenshot, 2026-10-06). It prints the backlog CLI\'s `show`',
  'text, whose summary keeps the task file\'s hard wrap at about 118 columns, so fzf re-wraps every line in the',
  'narrower preview pane and splits words onto lines of their own.',
  '',
  'Wanted: a preview that reads at a glance and a full view of the task on enter:',
  '- the id, type and title, then its state, what it waits on and what it blocks, and the acceptance criteria as one',
  '  line each with a met count',
  '- dispatch moves into the full view',
  '',
  'Related: the per-criterion progress marks arrive later.',
].join('\n');
const DETAILED = row('NF-PREVIEW0001', 'TODO', 'agent', 'implement', 'Make the BACKLOG preview easy to read, and open a task\'s full view on enter', {
  type: 'NF', points: 5, depends_on: ['T-BLOCKED00001', 'T-DONE00000001'], summary: SUMMARY, file: 'backlog/nf-preview0001.md',
  acceptance_criteria: [
    { id: 'AC1', text: 'The BACKLOG preview is drawn by ops/backlog_view.mjs from the list --json rows the view already caches,\nnot from the backlog CLI\'s show text.', check: { command: 'node --test tests/ops-backlog.test.mjs', expected_exit: 0 } },
    { id: 'AC2', text: 'No line of the preview is longer than the width it was given.', done: true, check: { command: 'node --test tests/ops-backlog.test.mjs', expected_exit: 0 } },
    { id: 'AC3', text: 'The whole suite passes.', check: { command: 'npm test', expected_exit: 0 } },
  ],
});
const PREVIEW_LEDGER = {
  ...LEDGER,
  rows: [...LEDGER.rows, DETAILED],
  unblockers: [...LEDGER.unblockers, { id: 'NF-PREVIEW0001', direct: [{ id: 'T-RDY0PLAN0001' }], transitive: [{ id: 'x' }, { id: 'y' }] }],
};

test('the preview reads at a glance: id, type and title; state; waits on; blocks; one line per criterion under its met count; the first paragraph', () => {
  const out = plain(previewText(DETAILED, PREVIEW_LEDGER, 80)).split('\n');
  assert.match(out[0], /^NF-PREVIEW0001 {2}NF {2}Make the BACKLOG preview easy to read/);
  const at = (re) => out.findIndex((l) => re.test(l));
  const order = [/^TODO · owner agent · 5 pt · implement$/, /^Waits on$/, /^Blocks$/, /^Acceptance 1\/3$/, /^The BACKLOG view's preview is hard/, /^enter for the full task$/].map(at);
  assert.ok(order.every((i, n) => i > 0 && (n === 0 || i > order[n - 1])), `in order: ${order} in\n${out.join('\n')}`);
  // waits on: the open dependency with its status and title, never the DONE one; blocks: the open rows waiting on it
  assert.match(out[at(/^Waits on$/) + 1], /^ {2}T-BLOCKED00001 {2}BLOCKED {2}blocked on a vendor$/);
  assert.ok(!out.some((l) => l.includes('T-DONE00000001')), 'a DONE dependency is not waited on');
  assert.match(out[at(/^Blocks$/) + 1], /^ {2}T-RDY0PLAN0001 {2}TODO {2}task T-RDY0PLAN0001$/);
  assert.match(out[at(/^Blocks$/) + 2], /and 2 more after those/);
  // the criteria, one line each: mark, id, text cut with an ellipsis; no check commands
  const acs = out.slice(at(/^Acceptance/) + 1, at(/^Acceptance/) + 4);
  assert.match(acs[0], /^· AC1 The BACKLOG preview is drawn by ops\/backlog_view\.mjs .*…$/);
  assert.equal(acs[1], '✓ AC2 No line of the preview is longer than the width it was given.');
  assert.equal(acs[2], '· AC3 The whole suite passes.');
  assert.ok(!out.some((l) => /check:|node --test|npm test/.test(l)), 'the full check commands are not in the preview');
  // the summary is cut after its first paragraph
  assert.ok(!out.some((l) => /Wanted:|Related:/.test(l)), 'only the first paragraph');
  // nothing to wait on or block says so
  const lone = plain(previewText(row('T-LONE00000001', 'TODO', 'agent', 'implement', 'alone', { summary: 'x' }), LEDGER, 60));
  assert.match(lone, /^Waits on nothing$/m);
  assert.match(lone, /^Blocks nothing$/m);
  assert.match(lone, /^Acceptance 0\/0$/m);
});

test('the preview fits its width: the hard wrap is undone and re-wrapped at word boundaries, at 60, 80 and 120 columns, no word broken', () => {
  const words = (s) => plain(s).split(/\s+/).filter(Boolean);
  for (const width of [60, 80, 120]) {
    for (const text of [previewText(DETAILED, PREVIEW_LEDGER, width), fullText(DETAILED, PREVIEW_LEDGER, width)]) {
      for (const l of text.replace(/\n$/, '').split('\n')) assert.ok(textCols(l) <= width, `${textCols(l)} > ${width}: ${plain(l)}`);
    }
    // the summary's words come out whole and in order: lines break only between words
    const shown = plain(previewText(DETAILED, PREVIEW_LEDGER, width)).split('\n\n').find((b) => b.startsWith("The BACKLOG view's preview"));
    assert.deepEqual(words(shown), words(SUMMARY.split('\n\n')[0]), `at ${width}`);
    const full = plain(fullText(DETAILED, PREVIEW_LEDGER, width));
    assert.deepEqual(words(full.slice(full.indexOf('\nSummary\n') + 9, full.indexOf('\nfile '))), words(SUMMARY), `the whole summary at ${width}`);
    const title = plain(previewText(DETAILED, PREVIEW_LEDGER, width)).split('\nTODO')[0];
    assert.deepEqual(words(title).slice(2), words(DETAILED.title), `the title at ${width}`);
  }
  // the paragraph is joined: one sentence the file split across lines reads on one line when there is room
  assert.ok(plain(previewText(DETAILED, PREVIEW_LEDGER, 200)).includes("It prints the backlog CLI's `show` text, whose summary keeps"));
  // a list item keeps its marker and its later lines sit under its text
  const full = plain(fullText(DETAILED, PREVIEW_LEDGER, 60)).split('\n');
  const item = full.findIndex((l) => l.startsWith('- the id, type and title'));
  assert.ok(item > 0 && full[item + 1].startsWith('  ') && !full[item + 1].startsWith('   '), full.slice(item, item + 3).join('\n'));
  assert.ok(full.some((l) => l === '- dispatch moves into the full view'));
});

test('the text layout: wrap never splits a word that fits a line, cut ends in an ellipsis, paragraphs keep blank lines and list items', () => {
  assert.deepEqual(wrap('aaa bbb ccc ddd', 7), ['aaa bbb', 'ccc ddd']);
  assert.deepEqual(wrap('one two three', 9, '  ', '- '), ['- one two', '  three']);
  assert.deepEqual(wrap('x'.repeat(25), 10), ['xxxxxxxxxx', 'xxxxxxxxxx', 'xxxxx'], 'only a word no line holds is split');
  assert.equal(cut('abcdef', 4), 'abc…');
  assert.equal(cut('abc', 4), 'abc');
  assert.equal(textCols('📋 ab'), 5);
  assert.deepEqual(paragraphs('a\nb\n\n- c\n  d\n- e\n\n\nf').map((b) => [b.kind, b.text]),
    [['para', 'a b'], ['blank', ''], ['item', 'c d'], ['item', 'e'], ['blank', ''], ['para', 'f']]);
});

test('the full view: the same head, every criterion\'s whole text with its check command, the whole summary, wrapped', () => {
  const out = plain(fullText(DETAILED, PREVIEW_LEDGER, 80));
  assert.match(out, /^Acceptance 1\/3$/m);
  assert.match(out, /^· AC1 The BACKLOG preview is drawn by ops\/backlog_view\.mjs from the list --json\n {4}rows the view already caches, not from the backlog CLI's show text\.$/m);
  assert.match(out, /^ {4}check: node --test tests\/ops-backlog\.test\.mjs \(expect exit 0\)$/m);
  assert.match(out, /^✓ AC2 /m);
  assert.match(out, /^ {4}check: npm test \(expect exit 0\)$/m);
  for (const p of ['Wanted: a preview', 'Related: the per-criterion progress marks arrive later.']) assert.ok(out.includes(p), p);
  assert.doesNotMatch(out, /enter for the full task/);
});

test('the preview draws from the cached list rows, and falls back to the CLI\'s show <id> for a row with no summary or criteria', (t) => {
  const fx = repoFixture(t);
  writeFileSync(join(fx.base, 'ledger.json'), JSON.stringify(PREVIEW_LEDGER));
  assert.equal(fx.node(['rows']).status, 0);   // the view's first draw caches the ledger
  const before = fx.calls().length;
  const r = fx.node(['preview', 'NF-PREVIEW0001', '--width', '60']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(plain(r.stdout), /^NF-PREVIEW0001 {2}NF {2}Make the BACKLOG preview/);
  assert.match(plain(r.stdout), /^Acceptance 1\/3$/m);
  const full = fx.node(['full', 'NF-PREVIEW0001', '--width', '60']);
  assert.match(plain(full.stdout), /check: npm test/);
  assert.deepEqual(fx.calls().slice(before), [], 'drawn from the cache: no CLI call');
  // the fixture CLI's own rows carry neither: its show text, as before
  const fb = fx.node(['preview', 'T-RDY0IMPL0001', '--width', '60']);
  assert.equal(fb.status, 0, fb.stderr);
  assert.equal(fb.stdout, "T-RDY0IMPL0001  shown by the project's own CLI\nits summary line\n");
  assert.deepEqual(fx.calls().slice(before), ['show T-RDY0IMPL0001']);
  // and wrapped to the width all the same
  assert.ok(hasDetail(DETAILED) && !hasDetail(ROWS[0]) && !hasDetail(undefined));
});

test('the lens description fits the list pane: wrapped under the tabs at the width the terminal leaves it, never cut off', () => {
  const c = counts(lensMembers(LEDGER, null), null);
  for (const cols of [100, 160, 240]) {
    const w = listWidth(cols);
    assert.ok(w > 20 && w < cols, `${cols}: ${w}`);
    for (const lens of ['ready', 'me', 'flight', 'blocked', 'map', 'all']) {
      const lines = header(lens, c, Date.parse('2026-10-06T07:00:00Z'), w).split('\n').slice(1);
      for (const l of lines) assert.ok(textCols(l) <= w, `${lens} at ${cols}: ${plain(l)}`);
      assert.ok(plain(lines.join(' ')).includes('agents scanned'), 'the whole line is there, wrapped');
    }
  }
  assert.equal(listWidth(60), 55, 'under 40 columns the preview drops below, leaving the list the whole width');
  // the zsh gives the first draw its columns; every fzf key's command has FZF_COLUMNS; the view keeps them
  assert.match(body(BACKLOG, '_task_select'), /eval "\$rows --cols \$\{COLUMNS:-0\}"/);
  assert.match(body(BACKLOG, '_task_select'), /--bind="resize:transform:\$rows --actions"/);
  assert.match(read(VIEW_MJS), /process\.env\.FZF_COLUMNS/);
});

test('enter opens the full view and d dispatches from it (source): the list stays open behind it, and the keys say so', () => {
  const view = body(BACKLOG, '_task_select');
  assert.match(view, /help_view\.mjs" backlog-keys/);
  assert.match(backlogKeyHints(), /^enter open,/);
  assert.doesNotMatch(view, /enter dispatch/);
  // enter runs the full view inside the list (execute), so esc comes back to the same lens and row; only d's pick accepts
  assert.match(view, /--bind="enter:execute\(\$src; _backlog_open \$\{\(q\)c\} \{1\} \{2\}\)\+transform\(\[ -s \$\{\(q\)c\}\/pick \] && echo accept \|\| :\)"/);
  assert.match(view, /\[\[ -s \$c\/pick \]\] && cat "\$c\/pick"/, 'the pick is the row d chose');
  const open = body(BACKLOG, '_backlog_open');
  assert.match(open, /backlog_view\.mjs" full "\$id" .*--width "\$width"/);
  assert.match(open, /ops_fzf --mode view --title "\$id" --keys='d dispatch,o open file,esc back' -- --no-sort --bind=d:accept --bind=left:abort/);
  // the same dispatch path: _task_pick takes the pick through the guard and the agent choice, unchanged
  assert.match(body(AGENTS, '_task_pick'), /picked=\$\(_task_select "\$c"\)/);
});

test('enter, d and esc through the fake fzf: esc leaves the list open with nothing picked, d hands the row to _task_pick\'s guard and agent choice', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t);
  const r = fx.run('_task_select');
  assert.equal(r.status, 0, r.stderr);
  const enter = fx.calls('fzf')[0].argv.find((a) => a.startsWith('--bind=enter:')).slice('--bind=enter:'.length);
  const [, exec, transform] = enter.match(/^execute\((.*)\)\+transform\((.*)\)$/);
  const cache = mkdtempSync(join(fx.base, 'tmp', 'c-'));
  const cached = JSON.parse(read(join(fx.base, 'ledger.json')));
  cached.rows = cached.rows.map((r) => (r.id === 'T-RDY0IMPL0001' ? { ...r, summary: SUMMARY, acceptance_criteria: DETAILED.acceptance_criteria } : r));
  writeFileSync(join(cache, 'ledger.json'), JSON.stringify(cached));
  const open = exec.replace(/^source \S+; /, '').replace(/_backlog_open \S+/, `_backlog_open ${cache}`).replace('{1}', 'T-RDY0IMPL0001').replace('{2}', "'free task'");
  const accept = () => spawnSync('sh', ['-c', transform.replace(/\S+\/pick/, `${cache}/pick`)], { encoding: 'utf8' }).stdout.trim();
  // esc (or ←) in the full view: nothing picked, so the list does not accept and stays where it was
  const before = fx.calls('fzf').length;
  assert.equal(fx.run(open, { FZF_COLUMNS: '100' }).status, 0);
  const [full] = fx.calls('fzf').slice(before);
  assert.ok(full.argv.includes('--border-label= T-RDY0IMPL0001 ') && full.argv.includes('--no-input'), 'the full view, read only');
  assert.match(full.argv.find((a) => a.startsWith('--footer=')), /d dispatch · o open file · esc back$/);
  assert.ok(full.argv.includes('--bind=left:abort'));
  for (const l of full.stdin.replace(/\n$/, '').split('\n')) assert.ok(textCols(l) <= 94, `fits the terminal: ${plain(l)}`);
  assert.match(plain(full.stdin), /^T-RDY0IMPL0001  task T-RDY0IMPL0001$/m);
  assert.match(plain(full.stdin), /^ {4}check: npm test \(expect exit 0\)$/m, 'every criterion with its check');
  assert.ok(!existsSync(join(cache, 'pick')));
  assert.equal(accept(), '', 'esc: the list stays open');
  // d: the row goes to <cache>/pick and the list accepts
  assert.equal(fx.run(open, { FAKE_FZF: 'return 0' }).status, 0);
  assert.equal(read(join(cache, 'pick')), 'T-RDY0IMPL0001\tfree task\n');
  assert.equal(accept(), 'accept');
  // the whole path: the list's enter, then d, ends in _task_pick's guard and agent choice for that row
  const picked = fx.run('_task_pick', { FAKE_FZF: [
    "if (argv.includes('--border-label= backlog ')) {",
    "  const c = argv.find((a) => a.startsWith('--bind=enter:')).match(/_backlog_open (\\S+)/)[1];",
    "  fs.writeFileSync(c + '/pick', 'T-RDY0IMPL0001\\tfree task\\n'); return 0; }",
    'return 130;'].join('\n') });
  assert.equal(picked.status, 0, picked.stderr);
  const choice = fx.calls('fzf').at(-1);
  assert.ok(choice.argv.includes('--border-label= who works on it '), 'on to the agent choice, as enter did before');
  assert.ok(choice.argv.includes('--header=T-RDY0IMPL0001  free task'));
});

// ── no double dispatch (AC6) ──

// BF-MVEX7TIP7717: a planning session, idle in its own worktree, once named a task's worktree with git -C; its
// isolation guard refused the call, yet the dispatch guard answered goto for that task, naming the idle session.
function pathHoldFixture(t, { status, command, refused, cwdInTask = false, childInTask = false }) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-backlog-pathhold-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'main'), own = join(base, 'wt', 'plan-own'), task = join(base, 'wt', 'feat-t-rdy0impl0001-x');
  for (const d of [main, own, task, join(base, 'sessions'), join(base, 'projects', '-enc')]) mkdirSync(d, { recursive: true });
  const cwd = cwdInTask ? task : own;
  writeFileSync(join(base, 'sessions', '105.json'), JSON.stringify({ pid: 105, sessionId: 's-105', status, cwd, kind: 'interactive', name: 'planning' }));
  const ts = '2026-10-19T07:00:00.000Z';
  writeFileSync(join(base, 'projects', '-enc', 's-105.jsonl'), [
    { type: 'assistant', timestamp: ts, cwd, message: { content: [{ type: 'tool_use', id: 'u1', name: 'Bash', input: { command: command(task) } }] } },
    { type: 'user', timestamp: ts, cwd, message: { content: [{ type: 'tool_result', tool_use_id: 'u1', is_error: refused, content: refused ? `This session is isolated in the worktree ${own}, but this command names git in a form too complex to verify that it stays inside the worktree. Refusing to run it.` : '' }] } },
  ].map((r) => JSON.stringify(r)).join('\n') + '\n');
  const procs = join(base, 'procs.json');
  writeFileSync(procs, JSON.stringify([
    { pid: 105, ppid: 1, args: 'claude', cwd, started: 1000 },
    ...(childInTask ? [{ pid: 106, ppid: 105, args: 'npm run dev', cwd: task, started: 1000 }] : []),
  ]));
  const env = { OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: join(base, 'sessions'), OPS_CLAUDE_PROJECTS: join(base, 'projects'), OPS_CODEX_SESSIONS: join(base, 'codex') };
  const holds = format(collect({ worktrees: [main, own, task], main, env }));
  return guard('T-RDY0IMPL0001', LEDGER, { ...parseLive([`WT\t${task}\tfeat/t-rdy0impl0001-x\tT-RDY0IMPL0001`, holds].join('\n')), stranded: [] });
}

test('dispatch is not stopped by an idle session\'s refused or by-path mention of the task worktree, only by work there', (t) => {
  const gitC = (wt) => `git -C ${wt} status --short`, cd = (wt) => `cd ${wt} && ls`;
  assert.equal(pathHoldFixture(t, { status: 'idle', command: gitC, refused: true }).action, 'dispatch', 'a refused git -C touched nothing');
  assert.equal(pathHoldFixture(t, { status: 'idle', command: cd, refused: false }).action, 'dispatch', 'an idle session\'s old cd holds nothing, as wt clean reads it');
  assert.equal(pathHoldFixture(t, { status: 'busy', command: cd, refused: false }).action, 'goto', 'a working session\'s cd there still holds it');
  assert.equal(pathHoldFixture(t, { status: 'idle', command: cd, refused: true, cwdInTask: true }).action, 'goto', 'an idle session sitting in the worktree still holds it');
  assert.equal(pathHoldFixture(t, { status: 'busy', command: gitC, refused: true }).action, 'dispatch', 'a refused call holds nothing even while the session works');
  assert.equal(pathHoldFixture(t, { status: 'idle', command: cd, refused: false, childInTask: true }).action, 'goto', 'a process an idle session started still runs there');
});

test('BF-MVFY8EG09GCY: a working session inspecting a task with read-only git leaves dispatch free', (t) => {
  for (const args of ['status', 'log', 'show HEAD', 'diff', 'rev-parse --show-toplevel', 'branch --list', 'stash list']) {
    const result = pathHoldFixture(t, { status: 'busy', command: (wt) => `git -C ${wt} ${args}`, refused: false });
    assert.equal(result.action, 'dispatch', args);
  }
  for (const args of ['add .', 'branch new-topic', 'stash', 'diff --output=out', 'unknown-subcommand']) {
    const result = pathHoldFixture(t, { status: 'busy', command: (wt) => `git -C ${wt} ${args}`, refused: false });
    assert.equal(result.action, 'goto', args);
  }
});

test('agentPhrase names every harness by its registry title', () => {
  for (const [tool, { title }] of Object.entries(HARNESSES)) {
    const tag = { agent: { tool, pid: 42, kind: 'interactive' }, state: 'working', worktree: '/w/task' };
    assert.equal(agentPhrase(tag), `${title} (pid 42), working, in /w/task`);
  }
});

test('no double dispatch: the guard points at a live agent, continues work with none, refuses closed, blocked and stranded rows', (t) => {
  const { live, W } = liveFixture(t);
  const g = (id, l = live) => guard(id, LEDGER, l);
  assert.equal(g('T-INPROGRESS01').action, 'goto');
  assert.match(g('T-INPROGRESS01').why, /Claude \(pid 101\).*working, in .*chore-t-inprogress01-a/);
  assert.match(g('T-INREVIEW0001').why, /background Claude session.*Agent View \(claude agents\).*⌘2.*waiting on you/);
  assert.equal(g('T-INPROGRESS02').action, 'goto', 'a live agent whose turn is done still holds it');
  assert.match(g('T-INPROGRESS03').why, /^IN_PROGRESS, its worktree .*chore-t-inprogress03-d$/)
  assert.equal(g('T-INPROGRESS03').action, 'continue');
  assert.match(g('T-INPROGRESS04').why, /its branch plan\/t-inprogress04-branch-only/);
  assert.match(g('D.901').why, /a stale status/);
  assert.equal(g('T-RDY0IMPL0001').action, 'dispatch');
  assert.equal(g('T-OPER0BUILD01').action, 'dispatch', 'the operator may hand their own task to an agent');
  assert.match(g('T-BLOCKED00001').why, /^blocked: status BLOCKED/);
  assert.match(g('T-WAITSDEPS001').why, /^unmet dependencies: T-BLOCKED00001 BLOCKED, T-WONTFIX00001 WONTFIX/);
  assert.equal(g('T-NOPE00000000').action, 'refuse');
  // where the existing work is, so _task_pick continues or goes to exactly that
  assert.match(g('T-INPROGRESS01').where, /\/wt\/chore-t-inprogress01-a$/);
  assert.match(g('T-INPROGRESS03').where, /\/wt\/chore-t-inprogress03-d$/);
  assert.equal(g('T-INPROGRESS04').where, 'plan/t-inprogress04-branch-only');
  // a task a live batch run will take is refused, naming the batch, run and unit; once the run is not live, it dispatches
  assert.deepEqual(g('T-RDY0PLAN0001', withBatch(live)), { action: 'refuse', why: 'T-RDY0PLAN0001 is in batch program-plumbing, run program-plumbing-2026-10-06, unit 4: the run will take it', where: '' });
  assert.equal(g('T-RDY0PLAN0001').action, 'dispatch', 'no live run claims it: dispatchable again');
  assert.equal(g('T-RDY0IMPL0002', withBatch(live)).action, 'goto', 'a live agent already on it: goto, as before');
  // the run's worktree with no live agent on it (between the unit agent's end and the unit's end, or a relaunch):
  // still the run's, never a second agent in its worktree
  assert.deepEqual(g('T-INPROGRESS03', withBatch(live)), { action: 'refuse', why: `T-INPROGRESS03 is in batch program-plumbing, run program-plumbing-2026-10-06, unit 6: the run will take it (its worktree ${W.idle.replace(process.env.HOME || "\0", "~")} has no live agent)`, where: '' });
  assert.equal(g('T-INPROGRESS03').action, 'continue', 'no live run claims it: continued in its worktree, as before');
  // with no live facts nobody can tell whether an agent holds an in-flight row: refused, never guessed
  assert.deepEqual([guard('T-INPROGRESS01', LEDGER, null).action, guard('T-RDY0IMPL0001', LEDGER, null).action], ['refuse', 'refuse']);
  assert.match(guard('T-INPROGRESS01', LEDGER, null).why, /live agent scan is unavailable/);
  const stranded = { ...live, stranded: [{ id: 'T-STRANDED0001', title: 'never landed', status: 'TODO', branches: [{ branch: 'chore/mint-x', pushed: false }] }] };
  assert.match(g('T-STRANDED0001', stranded).why, /not on origin\/staging yet \(stranded on chore\/mint-x\): land it first/);
  // _task_pick stops on goto and refuse before anything is dispatched
  const pick = body(AGENTS, '_task_pick');
  assert.ok(pick.indexOf('_backlog_guard "$c" "$id"') < pick.indexOf('engine=$(printf'), 'the guard runs before the agent choice');
  assert.match(pick, /goto\) [\s\S]*?return 0 ;;/);
  assert.match(pick, /refuse\) [\s\S]*?return 0 ;;/);
});

test('the guard judges by the project\'s own hand-out rule: an adapter rule that refuses an incomplete dependency review refuses that row', async (t) => {
  const gap = row('T-REVIEWGAP001', 'TODO', 'agent', 'implement', 'names an open task', {
    dependency_review: 'none', dependency_review_derived: { stored_ok: true, complete: false, unresolved: ['T-RDY0IMPL0001'], stale: [] } });
  const ledger = { ...LEDGER, rows: [...LEDGER.rows, gap] };
  assert.equal(guard(gap.id, ledger, parseLive("")).action, 'dispatch', 'Orbit\'s default rule: dispatched');
  // A project's own rule (its adapter's handOut) is the guard's: one that refuses an incomplete dependency review.
  useHandOut((r, ctx) => {
    const v = defaultHandOut(r, ctx);
    if (r?.dependency_review_derived?.complete === false) v.reasons.push({ code: 'dependency_review_incomplete', detail: `unresolved ${r.dependency_review_derived.unresolved.join(', ')}` });
    return { free: v.reasons.length === 0, reasons: v.reasons };
  });
  t.after(() => useHandOut(null));
  assert.deepEqual(guard(gap.id, ledger, parseLive("")), { action: 'refuse', why: 'dependency review incomplete: unresolved T-RDY0IMPL0001', where: '' });
  assert.equal(guard('T-RDY0IMPL0001', ledger, parseLive('')).action, 'dispatch', 'a row with no derived gap still dispatches');
});

test('no double dispatch: picking a task a live agent holds dispatches nothing', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t);
  const wt = join(fx.main, '.claude', 'worktrees', 'chore-t-inprogress01-a');
  spawnExited('git', ['-C', fx.main, 'worktree', 'add', '-q', '-b', 'chore/t-inprogress01-a', wt], { env: fx.env });
  const holds = [`AGENT\tclaude:77\tclaude\t77\t\tbg\tworking\t1\t${wt}\tlane\t`, `HOLD\t${wt}\tclaude:77\tfolder\t1\t`].join('\n');
  const r = fx.run(`_task_select() { printf '%s\\t%s\\n' T-INPROGRESS01 'started'; }; _task_pick claude`, { STUB_HOLDS: holds });
  assert.equal(r.status, 0, r.stderr);
  assert.match(plain(r.stdout), /T-INPROGRESS01 is already in flight: background Claude session.*\(lane\).*working, in .*chore-t-inprogress01-a/);
  assert.deepEqual(fx.calls('claude'), [], 'no second session');
  assert.equal(fx.calls('fzf').length, 0, 'not even the agent choice');
  const free = fx.run(`_task_select() { printf '%s\\t%s\\n' T-RDY0IMPL0001 'free'; }; _task_pick`);
  assert.equal(free.status, 0, free.stderr);
  assert.ok(fx.calls('fzf').at(-1)?.argv.includes("--border-label= who works on it "), 'a free row goes on to the agent choice');
});

test('no double dispatch: an in-flight task with no live agent continues in the worktree the guard found, even one that carries it only in a commit', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t, ['T-INPROGRESS03']);
  const wt = join(fx.main, '.claude', 'worktrees', 'chore-unit-x');
  for (const a of [['-C', fx.main, 'worktree', 'add', '-q', '-b', 'chore/unit-x', wt, 'origin/staging'], ['-C', wt, 'commit', '-q', '--allow-empty', '-m', 'work on T-INPROGRESS03']]) {
    assert.equal(spawnExited('git', a, { env: fx.env }).status, 0, a.join(' '));
  }
  const r = fx.run(`_task_select() { printf '%s\\t%s\\n' T-INPROGRESS03 'worktree, no agent'; }; _task_pick claude`);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(plain(r.stdout), /T-INPROGRESS03 is in flight with no live agent \(IN_PROGRESS, its worktree .*chore-unit-x\): continuing it/);
  const [call, ...more] = fx.calls('claude');
  assert.ok(call && !more.length, `one session: ${r.stdout}${r.stderr}`);
  assert.equal(realpathSync(call.cwd), realpathSync(wt), 'started in that worktree, not a fresh one from origin/staging');
  assert.deepEqual(readdirSync(join(fx.main, '.claude', 'worktrees')), ['chore-unit-x'], 'no second worktree');
});

test('a dispatch verdict with an empty reason keeps its where', { skip: NO_ZSH }, async (t) => {
  const fx = zshFixture(t);
  const wt = join(fx.main, '.claude', 'worktrees', 'chore-unit-x');
  for (const a of [['-C', fx.main, 'worktree', 'add', '-q', '-b', 'chore/unit-x', wt, 'origin/staging'], ['-C', wt, 'commit', '-q', '--allow-empty', '-m', 'work on T-RDY0IMPL0001']]) {
    assert.equal(spawnExited('git', a, { env: fx.env }).status, 0, a.join(' '));
  }
  const setup = `_task_select() { printf '%s\\t%s\\n' T-RDY0IMPL0001 'free task'; }
    _task_existing() { printf 'existing <%s> <%s>\\n' "$1" "$2"; exit 0; }`;
  for (const command of ['_task_pick claude', '_task_headless T-RDY0IMPL0001 codex']) {
    await t.test(command, () => {
      const r = fx.run(`${setup}\n${command}`, { ORBIT_ADMISSION_BY: 'test' });
      assert.equal(r.status, 0, r.stderr + r.stdout);
      assert.ok(r.stdout.includes(`existing <T-RDY0IMPL0001> <${wt}>`), r.stdout);
      assert.deepEqual(readdirSync(join(fx.main, '.claude', 'worktrees')), ['chore-unit-x']);
      assert.deepEqual(fx.calls('claude'), [], 'the argument probe launches nothing');
    });
  }
  await t.test('all guard readers, including outside-program confirmation', () => {
    assert.doesNotMatch(AGENTS, /IFS=\$'\\t' read[^\n]*_backlog_guard/);
  });
});

test('deleted crashed worktree paths never become branches on headless re-dispatch', { skip: NO_ZSH }, async (t) => {
  for (const mode of ['deleted branch', 'retained branch', 'branch in where', 'malformed branch']) {
    await t.test(mode, (t) => {
      const fx = zshFixture(t);
      adoptFixture(fx.main, { commands: { newWorktree: 'git worktree add' } });
      const id = 'T-RDY0IMPL0001';
      const branch = mode === 'retained branch' ? 'feat-t-rdy0impl0001-crashed' : 'feat/t-rdy0impl0001-crashed';
      const wt = join(fx.main, '.claude', 'worktrees', branch.replaceAll('/', '-'));
      const git = (...args) => {
        const r = spawnExited('git', ['-C', fx.main, ...args], { env: fx.env, encoding: 'utf8' });
        assert.equal(r.status, 0, r.stderr);
        return r.stdout.trim();
      };
      git('worktree', 'add', '-q', '-b', branch, wt, 'origin/staging');
      git('worktree', 'remove', wt);
      if (mode === 'deleted branch' || mode === 'malformed branch') git('branch', '-D', branch);
      assert.equal(existsSync(wt), false);
      const where = mode === 'branch in where' ? branch : mode === 'malformed branch' ? 'invalid..branch' : wt;
      const r = fx.run(`
        _main_sync() { return 0; }
        _backlog_guard() { printf 'continue\\tlane: crashed\\t%s\\n' ${shellQuote(where)}; }
        # Stop after real branch/worktree creation, before any agent is launched.
        _agent_guard() { printf 'recovered branch=%s dir=%s\\n' "$ebr" "$2"; exit 0; }
        _task_headless ${id} codex
      `, { ORBIT_ADMISSION_BY: 'test' });
      assert.equal(r.status, 0, r.stderr + r.stdout);
      assert.match(r.stderr, /lane: crashed/);
      assert.doesNotMatch(r.stderr, /not a valid branch name/);
      const recovered = (r.stdout + r.stderr).match(/recovered branch=(\S+) dir=(.+)/);
      assert.ok(recovered, r.stdout + r.stderr);
      const [, actualBranch, actualDir] = recovered;
      git('check-ref-format', '--branch', actualBranch);
      assert.equal(existsSync(actualDir), true);
      assert.equal(spawnExited('git', ['-C', actualDir, 'branch', '--show-current'], { env: fx.env, encoding: 'utf8' }).stdout.trim(), actualBranch);
      if (mode === 'retained branch' || mode === 'branch in where') assert.equal(actualBranch, branch);
      else assert.notEqual(actualBranch, where);
    });
  }
});

// T-MX8KUIOXUM5A: _task_existing's fallback globbed refs/heads/*<token>*, and a git ref glob's star stops at a slash,
// so a retained feat/<token>-… branch was missed and re-dispatch derived a fresh branch beside the existing work.
test('slash-prefixed branch recovery: headless re-dispatch after a crashed worktree is removed', { skip: NO_ZSH }, async (t) => {
  const id = 'T-RDY0IMPL0001';
  const crashed = 'feat/t-rdy0impl0001-crashed';
  for (const mode of ['retained slash-prefixed branch', 'no matching branch']) {
    await t.test(mode, (t) => {
      const fx = zshFixture(t);
      adoptFixture(fx.main, { commands: { newWorktree: 'git worktree add' } });
      const wt = join(fx.main, '.claude', 'worktrees', crashed.replaceAll('/', '-'));
      const git = (...args) => {
        const r = spawnExited('git', ['-C', fx.main, ...args], { env: fx.env, encoding: 'utf8' });
        assert.equal(r.status, 0, r.stderr);
        return r.stdout.trim();
      };
      // A decoy: another task's slash-prefixed branch, whose token the lookup must not take for this task's.
      git('branch', 'feat/t-rdy0impl0002-other', 'origin/staging');
      git('worktree', 'add', '-q', '-b', crashed, wt, 'origin/staging');
      git('worktree', 'remove', wt);
      if (mode === 'no matching branch') git('branch', '-D', crashed);
      assert.equal(existsSync(wt), false);
      const r = fx.run(`
        _main_sync() { return 0; }
        _backlog_guard() { printf 'continue\\tlane: crashed\\t%s\\n' ${shellQuote(wt)}; }
        # Stop after real branch/worktree creation, before any agent is launched.
        _agent_guard() { printf 'recovered branch=%s dir=%s\\n' "$ebr" "$2"; exit 0; }
        _task_headless ${id} codex
      `, { ORBIT_ADMISSION_BY: 'test' });
      assert.equal(r.status, 0, r.stderr + r.stdout);
      const recovered = (r.stdout + r.stderr).match(/recovered branch=(\S*) dir=(.+)/);
      assert.ok(recovered, r.stdout + r.stderr);
      const [, ebr, dir] = recovered;
      assert.equal(existsSync(dir), true);
      const current = spawnExited('git', ['-C', dir, 'branch', '--show-current'], { env: fx.env, encoding: 'utf8' }).stdout.trim();
      const branches = git('for-each-ref', '--format=%(refname:short)', 'refs/heads/').split('\n');
      if (mode === 'retained slash-prefixed branch') {
        assert.equal(ebr, crashed, 'the existing branch is the work continued');
        assert.equal(current, crashed, 'the new worktree is on the retained branch');
        assert.deepEqual(branches.filter(b => b.includes('t-rdy0impl0001')), [crashed], 'no second branch derived');
      } else {
        assert.equal(ebr, current, 'the derived branch is the one dispatched');
        assert.notEqual(current, 'feat/t-rdy0impl0002-other', 'another task\'s branch is not taken');
        assert.match(current, /^feat\/t-rdy0impl0001-/, 'a fresh branch derived for the task');
        assert.notEqual(current, crashed);
        git('check-ref-format', '--branch', current);
      }
    });
  }
});

test('a job record with an empty project keeps its task ids', { skip: NO_ZSH }, async (t) => {
  const fx = zshFixture(t);
  const wt = join(fx.main, '.claude', 'worktrees', 'landed-task');
  const a = ['-C', fx.main, 'worktree', 'add', '-q', '-b', 'chore/t-rdy0impl0001-landed', wt, 'origin/staging'];
  assert.equal(spawnExited('git', a, { env: fx.env }).status, 0, a.join(' '));
  const setup = `_agent_jobs() { printf '\\tT-RDY0IMPL0001\\tlane name\\tworking\\n'; }`;
  await t.test('cleanup keeps the landed worktree for the named job', () => {
    const r = fx.run(`${setup}\n_wt_clean -n`);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.match(plain(r.stdout), /keep: .*lane name \(working\)/);
    assert.match(plain(r.stdout), /would remove 0 · kept 1/);
    assert.ok(existsSync(wt));
  });
  await t.test('taking the worktree refuses the named job', () => {
    const r = fx.run(`${setup}\n_wt_take ${JSON.stringify(wt)} --check`);
    assert.equal(r.status, 1, r.stderr + r.stdout);
    assert.match(r.stderr, /already has an Agent View job \(lane name, working\)/);
  });
});

// ── backlog counts (AC7) ──

test('backlog counts: the menu row and the view header show every lens count, with the in-flight agents waiting on you', (t) => {
  assert.equal(countsLine({ ready: 12, me: 99, flight: 25, waiting: 3, blocked: 21, all: 230 }), '12 ready · 99 for you · 25 in flight, 3 waiting on you · 21 blocked');
  assert.equal(countsLine({ ready: 1, me: 0, flight: 2, waiting: null, blocked: 0, all: 3 }), '1 ready · 0 for you · 2 in flight · 0 blocked', 'before the scan: no waiting count');
  const { live } = liveFixture(t);
  const c = counts(lensMembers(LEDGER, live), live);
  assert.deepEqual(c, { ready: 4, me: 7, flight: 7, waiting: 1, blocked: 3, map: 1, all: 24, types: {} });
  assert.equal(countsLine(c), '4 ready · 7 for you · 7 in flight, 1 waiting on you · 3 blocked');
  const hdr = plain(header('flight', c, live.at));
  assert.match(hdr, /^ready 4 {2}for me 7 {3}IN FLIGHT 7 \(1 WAITING ON YOU\) {3}blocked 3 {2}map 1 {2}all 24\n/);
  assert.match(hdr, /agents scanned \d\d:\d\d:\d\d$/);
  // a live batch run's TODO task counts in flight, not ready
  const cb = counts(lensMembers(LEDGER, withBatch(live)), withBatch(live));
  assert.deepEqual([cb.ready, cb.flight], [3, 8]);
  assert.equal(countsLine(cb), '3 ready · 7 for you · 8 in flight, 1 waiting on you · 3 blocked');
  assert.match(plain(header('ready', cb, live.at)), /^ READY 3 {3}for me 7 {2}in flight 8 \(1 waiting on you\)/);
  // the menu row carries the counts once the background build has them
  const r = spawnExited('sh', [join(OPS, 'ops_view.sh'), 'rows', '0', '0', 'on', '0', countsLine(c)], { encoding: 'utf8' });
  assert.equal(plain(r.stdout.split('\n').find(l => l.startsWith('__backlog__\t'))), `__backlog__\t  📋  BACKLOG  ${countsLine(c)}`);
  assert.match(body(MENU, '_ops_menu_state'), /\[\[ -r \$c\/backlog\.count \]\] && backlog=\$\(<"\$c\/backlog\.count"\)/);
  assert.match(body(MENU, '_ops_menu_state'), /rows "\$\{behind:-0\}" "\$\{ahead:-0\}" on "\$\{stranded:-0\}" "\$backlog"/);
  assert.match(body(MENU, '_ops_cache_build'), /_ops_local_collect "\$stage" "\$local_at"/);
  assert.match(body(MENU, '_ops_local_publish'), /_ops_menu_state "\$c"/);
  assert.match(body(BACKLOG, '_backlog_pane'), /pane --repo "\$ORBIT_MAIN" --cache "\$bc" \$\{1:\+--count-file=\$1\/backlog\.count\}/);
});

// ── stranded tag (AC8) and view writes nothing (AC9): the data path against a fixture repository ──

// A main checkout on staging with a bare origin, a branch carrying a task file origin/staging lacks, and a
// scripts/backlog.sh that answers the four queries from LEDGER and logs every call outside the repository. cli
// names the CLI elsewhere: scripts/backlog_cli.mjs is Orbit's built-in backlog to the view (lib/builtin-backlog.mjs).
function repoFixture(t, { traceGit = false, ledger = LEDGER, cli = 'scripts/backlog.sh' } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-backlog-repo-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'main'), origin = join(base, 'origin.git'), home = join(base, 'home'), cache = join(base, 'cache');
  for (const d of [join(main, 'scripts'), join(main, 'docs', 'backlog'), home, cache]) mkdirSync(d, { recursive: true });
  const env = { ...withoutOrbitEnv(), ...(traceGit ? { GIT_TRACE2_EVENT: join(base, 'git-trace.jsonl') } : {}), HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1', BACKLOG_CALLS: join(base, 'calls.log'), PATH: `${join(base, 'bin')}:${process.env.PATH}` }; // path-allow: git, zsh and node exercise backlog commands against scratch repositories
  // Setup must finish writing before treeState: Git's detached automatic maintenance can otherwise
  // remove .git/objects/maintenance.lock after the snapshot. Cover the bare origin as well as main.
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Ops Test\n\temail = ops@example.invalid\n[maintenance]\n\tauto = false\n[gc]\n\tauto = 0\n');
  mkdirSync(join(base, 'bin'));
  writeFileSync(join(base, 'bin', 'gh'), '#!/bin/sh\necho "[]"\n'); chmodSync(join(base, 'bin', 'gh'), 0o755);
  writeFileSync(join(base, 'ledger.json'), JSON.stringify(ledger));
  writeFileSync(join(main, cli), `#!${process.execPath}\n` +
    `${cli.endsWith('.mjs') ? "import fs from 'node:fs';" : "const fs = require('fs');"} const a = process.argv.slice(2);\n` +
    "fs.appendFileSync(process.env.BACKLOG_CALLS, a.join(' ') + '\\n');\n" +
    `const l = JSON.parse(fs.readFileSync(${JSON.stringify(join(base, 'ledger.json'))}, 'utf8'));\n` +
    "if (a[0] === 'show') { process.stdout.write(`${a[1]}  shown by the project's own CLI\\nits summary line\\n`); process.exit(0); }\n" +
    "const data = a[0] === 'blockers' ? l.blockers : a[0] === 'unblockers' ? l.unblockers : a.includes('--actionable') ? l.rows.filter((r) => l.actionable.includes(r.id)) : l.rows;\n" +
    "process.stdout.write(JSON.stringify({ ok: true, data }));\n");
  chmodSync(join(main, cli), 0o755);
  const git = (...a) => { const r = spawnExited('git', a, { env, encoding: 'utf8' }); assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`); return r.stdout; };
  adoptFixture(main, { extra: { backlog: { dir: 'docs/backlog', cli, operator: 'operator' } } });
  if (cli.endsWith('backlog_cli.mjs')) {
    // Real source files for the built-in observer; custom adapters still answer the fixture contract.
    const configFile = join(main, '.orbit/config.json');
    const config = JSON.parse(read(configFile)); config.backlog.liveIndex = { enabled: false };
    writeFileSync(configFile, JSON.stringify(config));
    for (const r of [...ledger.rows, { id: 'T-DONE00000001', status: 'DONE', title: 'Landed prerequisite' }]) {
      writeFileSync(join(main, 'docs/backlog', `${r.id.toLowerCase()}.md`), `---\n${JSON.stringify(r)}\n---\n`);
    }
  }
  writeFileSync(join(main, '.gitignore'), '.orbit/\n');
  git('init', '-q', '-b', 'staging', main); hermeticGit(main);
  git('-C', main, 'add', '.'); git('-C', main, 'commit', '-q', '-m', 'fixture');
  git('init', '-q', '--bare', '-b', 'staging', origin); hermeticGit(origin);
  git('-C', main, 'remote', 'add', 'origin', origin); git('-C', main, 'push', '-q', 'origin', 'staging'); git('-C', main, 'fetch', '-q', 'origin');
  git('-C', main, 'switch', '-q', '-c', 'chore/mint-stranded');
  writeFileSync(join(main, 'docs', 'backlog', 't-strand000001.md'), '---\nid: T-STRAND000001\ntitle: "A mint that never landed"\nstatus: TODO\n---\n');
  git('-C', main, 'add', 'docs/backlog/t-strand000001.md'); git('-C', main, 'commit', '-q', '-m', 'mint');
  git('-C', main, 'switch', '-q', 'staging');
  const node = (args, input = '') => spawnExited(process.execPath, [VIEW_MJS, ...args, '--repo', main, '--cache', cache], { env, encoding: 'utf8', input });
  return { base, main, cache, env, node, calls: () => (existsSync(env.BACKLOG_CALLS) ? read(env.BACKLOG_CALLS).trim().split('\n') : []) };
}

test('mint with a type: MINT asks for the work type, and the file, branch and brief carry the prefixed id', (t) => {
  const fx = repoFixture(t);
  const wt = join(fx.base, 'wt');
  const mint = (...a) => spawnExited(process.execPath, [join(OPS, 'backlog_mint.mjs'), ...a], { cwd: fx.main, env: fx.env, encoding: 'utf8' });
  const r = mint('--root', wt, '--type', 'BF', 'Fix the parser');
  assert.equal(r.status, 0, r.stderr);
  const m = JSON.parse(r.stdout);
  assert.match(m.id, /^BF-[0-9A-Z]{12}$/);
  assert.equal(m.branch, 'chore/mint-fix-the-parser');
  const file = join(m.worktree, 'docs', 'backlog', `${m.id.toLowerCase()}.md`);
  assert.match(read(file), /^type: BF$/m, 'the task file, on the mint branch, carries the code');
  const brief = mintBrief({ ...m, title: 'Fix the parser' }, { ORBIT_BACKLOG_DIR: 'docs/backlog', ORBIT_BACKLOG_CLI: 'scripts/backlog.sh' });
  assert.ok(brief.includes(`docs/backlog/${m.id.toLowerCase()}.md`) && brief.includes(m.id), 'the brief names the typed id');
  assert.match(brief, /set `type` to the code that fits \(AR architecture, DB data or schema, BF bug fix or remediation/);
  const untyped = JSON.parse(mint('--root', wt, 'Plain task').stdout);
  assert.match(untyped.id, /^T-/, 'no --type: untyped');
  assert.equal(mint('--root', wt, '--type', 'ZZ', 'Bad').status, 1);
  // a title that starts with - is an unknown option on its own, and the title after --
  assert.match(mint('--root', wt, '--type', 'BF', '-BT label is wrong').stderr, /Unknown option '-B'/);
  const dashed = mint('--root', wt, '--type', 'BF', '--', '-BT label is wrong');
  assert.equal(dashed.status, 0, dashed.stderr);
  assert.equal(JSON.parse(dashed.stdout).branch, 'chore/mint-bt-label-is-wrong');
  // the picker's rows: untyped first, then the table
  const types = mint('--types');
  assert.equal(types.status, 0, types.stderr);
  assert.deepEqual(types.stdout.trim().split('\n').map((l) => l.split('\t')[0]), ['T', 'AR', 'DB', 'BF', 'NF', 'EN', 'CH', 'DO', 'RS']);
  // MINT asks for it before minting, only when the project mints with Orbit's backlog_mint.mjs (another mint command takes no --type)
  const wtMint = AGENTS.match(/^_wt_mint\(\) \{[^\n]*\n([\s\S]*?)^\}$/m)[1];
  assert.match(wtMint, /\[\[ \$ORBIT_CMD_MINT == \*backlog_mint\.mjs\* \]\]/);
  assert.match(wtMint, /node "\$OPS_DIR\/backlog_mint\.mjs" --types [^\n]*\| ops_fzf --title 'work type'/);
  // the flags as separate words, and -- before the title for Orbit's own mint command (run in the test below)
  assert.ok(wtMint.includes('[[ -n $type ]] && flags=(--type "$type")'));
  assert.ok(wtMint.includes('[[ $ORBIT_CMD_MINT == *backlog_mint.mjs* ]] && flags+=(--)'));
  assert.ok(wtMint.includes('json=$(ORBIT_MINT_ORIGIN=$d_origin _orbit_worktree_env mint _orbit_cmd mint --root "$ORBIT_WT" $flags "$title")'));
  assert.ok(wtMint.indexOf('--types') < wtMint.indexOf('_orbit_cmd mint --root'), 'asked before it mints');
});

for (const [name, send, producerExit] of [
  ['selects BF', '\x1b[B\x1b[B\x1b[B\r', 0], ['Escape cancels', '\x1b', 0], ['producer error cancels', '\x1b', 1],
]) {
  test(`sibling producer: MINT work type retains raw mode after Node exits; ${name}`, { skip: NO_SIBLING_PTY }, t => {
    const fx = zshFixture(t);
    const mint = join(fx.base, 'minted'), tab = join(fx.base, 'tab');
    const q = shellQuote;
    const r = siblingPicker(fx, { producer: 'backlog_mint.mjs', command: '_wt_mint', producerExit,
      extraArgs: producerExit ? '--invalid-fixture-option' : '',
      setup: `ORBIT_CMD_MINT='node ops/backlog_mint.mjs'
        ORBIT_WT=${q(join(fx.base, 'wt'))}
        _wt_mint_desc() { REPLY='Fixture description'; }
        _ops_preview() { print fixture; }
        _orbit_cmd() {
          if [[ $1 == mint ]]; then
            print -r -- "$*" > ${q(mint)}
            print -r -- ${q(JSON.stringify({ id: 'BF-AAAAAAAAAAAA', branch: 'chore/mint-fixture', worktree: fx.main }))}
          else print -r -- 'Fixture brief'; fi
        }
        _agent_tab() { print -rl -- "$@" > ${q(tab)}; }`,
      keys: [{ after: producerExit ? 'work type' : 'bug fix', send }],
    });
    if (name === 'selects BF') {
      assert.equal(read(mint), `mint --root ${join(fx.base, 'wt')} --type BF -- Fixture title\n`);
      assert.match(read(tab), /mint BF-AAAAAAAAAAAA\nORBIT_SESSION_ROLE=scoping claude /);
    } else {
      assert.equal(existsSync(mint), false, 'no mint command on cancellation');
      assert.equal(existsSync(tab), false, 'no agent tab on cancellation');
    }
    if (producerExit) assert.match(r.output, /Unknown option '--invalid-fixture-option'/);
  });
}

test('MINT hands the mint command --type and its code as two words, and -- before the title for Orbit\'s own mint', { skip: NO_ZSH }, () => {
  const wtMint = AGENTS.match(/^_wt_mint\(\) \{[^\n]*\n([\s\S]*?)^\}$/m)[1];
  // the words MINT hands the mint command: --type and its code apart (one "--type BF" word is an unknown option),
  // and, for Orbit's own command, -- before the title so a title that starts with - stays the title
  const build = wtMint.match(/^ {2}\[\[ -n \$type \]\][\s\S]*?^ {2}json=\$\(ORBIT_MINT_ORIGIN=\$d_origin _orbit_worktree_env mint _orbit_cmd mint [^\n]*\)/m)[0].replace(/\) \|\|.*$/, ')');
  const argv = (env) => {
    // the newWorktree install hint's wrapper runs the command it is given (agents.zsh _orbit_worktree_env)
    const r = spawnExited('zsh', ['-f', '-c', `_orbit_cmd() { print -rl -- "$@"; }\n_orbit_worktree_env() { shift; "$@"; }\nlocal -a flags\n{ ${build} } >/dev/null\nprint -r -- "$json"`],
      { encoding: 'utf8', env: { PATH: process.env.PATH, ORBIT_WT: '/wt', title: '-BT label is wrong', ...env } }); // path-allow: git, zsh and node exercise backlog commands against scratch repositories
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim().split('\n');
  };
  const own = 'node ops/backlog_mint.mjs';
  assert.deepEqual(argv({ ORBIT_CMD_MINT: own, type: 'BF' }), ['mint', '--root', '/wt', '--type', 'BF', '--', '-BT label is wrong']);
  assert.deepEqual(argv({ ORBIT_CMD_MINT: own, type: '' }), ['mint', '--root', '/wt', '--', '-BT label is wrong']);
  assert.deepEqual(argv({ ORBIT_CMD_MINT: 'scripts/mint.sh', type: '' }), ['mint', '--root', '/wt', '-BT label is wrong'], "a project's own mint: no --");
});

// BF-MV3FHHWZD479: MINT took its description through one fzf input line, and on 2026-10-11 a pasted block of about
// 1 KB reached the minting session cut at "tell th". The description now comes from $EDITOR on a temp file (else a
// multi-line vared). The fixture: a stub mint command, the real backlog_mint_brief.mjs, an editor that types the
// description above the scissors line, and an _agent_tab that keeps the command the tab would run.
function mintDescFixture(t) {
  const fx = zshFixture(t);
  const dir = join(fx.base, 'wt', 'chore-mint-fixture');
  const mintLog = join(fx.base, 'mint.log');
  const mint = join(fx.base, 'mint-stub.cjs');
  writeFileSync(mint, `const fs = require('fs');\nfs.appendFileSync(${JSON.stringify(mintLog)}, JSON.stringify(process.argv.slice(2)) + '\\n');\n` +
    `fs.mkdirSync(${JSON.stringify(dir)}, { recursive: true });\n` +
    `console.log(JSON.stringify({ id: 'BF-ABCDEFGHIJKL', branch: 'chore/mint-fixture', worktree: ${JSON.stringify(dir)} }));\n`);
  // the editor: put the description file's text above what is there, as typing at the top of the file does
  const editor = join(fx.base, 'editor.cjs');
  writeFileSync(editor, `const fs = require('fs'); const f = process.argv[2];\n` +
    `if (process.env.EDITOR_EXIT) process.exit(Number(process.env.EDITOR_EXIT));\n` +
    `fs.writeFileSync(f, fs.readFileSync(process.env.DESC_FILE, 'utf8') + fs.readFileSync(f, 'utf8'));\n`);
  const descFile = join(fx.base, 'desc.txt');
  const tab = join(fx.base, 'tab.cmd');
  const env = {
    FIXTURE_MINT: `node ${JSON.stringify(mint)}`, FIXTURE_BRIEF: `node ${JSON.stringify(join(OPS, 'backlog_mint_brief.mjs'))}`, EDITOR: `node ${JSON.stringify(editor)}`, DESC_FILE: descFile,
  };
  const stubs = [
    // the name box types the title; the code before the fix asked for the description in a second box, which keeps one line
    `ops_fzf() { case "$*" in *'describe it'*) print -r -- "\${$(<$DESC_FILE)%%$'\\n'*}" ;; *) print -r -- 'Fixture' ;; esac; }`,
    `_agent_tab() { print -r -- "$4" > ${JSON.stringify(tab)}; }`,
    // sourcing agents.zsh loaded the fixture's config: the stub mint command, then Orbit's own brief
    'ORBIT_CMD_MINT=$FIXTURE_MINT ORBIT_CMD_MINT_BRIEF=$FIXTURE_BRIEF',
  ];
  const wtMint = (desc, extra = {}) => {
    writeFileSync(descFile, desc);
    rmSync(tab, { force: true });
    // no terminal here: the prompt's helper answers with FALLBACK_DESC (the real vared, on a terminal: wtMintOnTty)
    return fx.run([...stubs, '_ops_vared() { REPLY=$FALLBACK_DESC; }', '_wt_mint'].join('\n'), { ...env, ...extra });
  };
  // MINT as the Ops menu runs it (_ops_run MINT _wt_mint: its pipeline, on a terminal) with no editor set, so the real
  // vared takes the description; `reply` is typed once the prompt is up (vared's bracketed-paste switch)
  const wtMintOnTty = (reply, extra = {}) => {
    writeFileSync(descFile, '');
    rmSync(tab, { force: true });
    return fx.runTty([...stubs, '_ops_run MINT _wt_mint'].join('\n'), { marker: '\\x1b[?2004h', reply, extra: { ...env, EDITOR: '', ...extra } });
  };
  // the brief the tab's claude starts on: split the command as the shell will, and take claude's one argument
  const brief = () => {
    const r = spawnExited('zsh', ['-f', '-c', 'args=( ${(z)"$(<$1)"} ); print -r -- ${(Q)args[-1]}', 'zsh', tab], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  const expected = (desc) => {
    const r = spawnExited(process.execPath, [join(OPS, 'backlog_mint_brief.mjs'), 'BF-ABCDEFGHIJKL', 'chore/mint-fixture', dir, 'Fixture', desc], { cwd: fx.main, env: fx.env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  const mints = () => (existsSync(mintLog) ? read(mintLog).trim().split('\n').map((l) => JSON.parse(l)) : []);
  return { ...fx, tab, wtMint, wtMintOnTty, brief, expected, mints };
}

// About 4.5 KB over many lines, with what an editor or shell could eat: # lines, quotes, $vars, backticks, a scissors
// look-alike, and "tell the operator" well past the first 1 KB (where the paste was cut on 2026-10-11).
const LONG_DESC = [
  '# What is wrong',
  ...Array.from({ length: 40 }, (_, i) => `Line ${i + 1}: the "wt mint" box keeps one line; it's $HOME and \`date\` and 100% literal.`),
  '# ------------------------ 8< not the scissors',
  'When the merge lands, tell the operator which tasks it closed, and never guess.',
  ...Array.from({ length: 20 }, (_, i) => `  - criterion ${i + 1}: \\n stays a backslash and an n; tabs\tstay tabs.`),
  'Done: the description reaches the brief whole.',
].join('\n');

test('R16: wt mint passes a 4 KB multi-line description, written in $EDITOR, to the minting brief whole (BF-MV3FHHWZD479)', { skip: NO_ZSH }, (t) => {
  assert.ok(Buffer.byteLength(LONG_DESC) >= 4096 && LONG_DESC.split('\n').length > 60, 'the fixture is the size of the paste that was cut, and more');
  assert.ok(LONG_DESC.indexOf('tell the operator') > 1024);
  const fx = mintDescFixture(t);
  const r = fx.wtMint(`${LONG_DESC}\n`);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.deepEqual(fx.mints().map((argv) => argv.at(-1)), ['Fixture'], 'one mint, of the title');
  const brief = fx.brief();
  assert.ok(brief.includes(`> ${LONG_DESC.replace(/\n/g, '\n> ')}\n`), 'every line of the description is quoted, none cut, none dropped');
  assert.equal(brief, fx.expected(LONG_DESC), 'byte for byte the brief the description gives');
  assert.doesNotMatch(brief, /Do not change or remove the line above/, 'nothing from below the scissors line');
  assert.deepEqual(readdirSync(fx.env.TMPDIR).filter((f) => f.startsWith('orbit-mint.')), [], 'the temp file is removed');
});

test('wt mint description: an empty editor skips it, a failed editor cancels the mint, and with no editor a multi-line answer still arrives whole', { skip: NO_ZSH }, (t) => {
  const fx = mintDescFixture(t);
  // left as opened: no description
  let r = fx.wtMint('');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.equal(fx.brief(), fx.expected(''));
  assert.doesNotMatch(fx.brief(), /as the operator typed it/);
  // the editor quits with an error (:cq): nothing is minted and no tab opens
  r = fx.wtMint(LONG_DESC, { EDITOR_EXIT: '1' });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stderr, /exited 1: cancelled/);
  assert.equal(fx.mints().length, 1, 'no second mint');
  assert.equal(existsSync(fx.tab), false, 'no minting session');
  // no $VISUAL or $EDITOR: the multi-line prompt (_ops_vared; the real vared runs in the tests below), whose answer arrives whole
  r = fx.wtMint('', { EDITOR: '', FALLBACK_DESC: LONG_DESC });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.equal(fx.brief(), fx.expected(LONG_DESC));
  // $VISUAL wins over $EDITOR, as for git
  r = fx.wtMint('From VISUAL.\nTwo lines.', { VISUAL: fx.env.EDITOR ?? `node ${JSON.stringify(join(fx.base, 'editor.cjs'))}`, EDITOR: 'false' });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.ok(fx.brief().includes('> From VISUAL.\n> Two lines.\n'));
});

// BF-MV8ZQSODEG3D: the Ops menu runs every action in _ops_run's pipeline, a subshell, where zsh turns its line editor
// off; there vared refused ("ZLE not enabled"), _wt_mint_desc returned 0 with an empty REPLY and MINT went on without
// the description (the activity log, 2026-10-14 22:42:47). These run the real vared under that shell, with no editor.
const DESC_TYPED = 'line one\nline two\nline three';
// what the operator types: a bracketed paste of two lines (its line break kept), alt-enter for a third line, then enter
const DESC_KEYS = '\\x1b[200~line one\\nline two\\x1b[201~\\x1b\\rline three\\r';

test('R7: MINT under the Ops menu (an interactive zsh, the action in _ops_run\'s pipeline, no ZLE, no $EDITOR) reads a multi-line description with the real vared (BF-MV8ZQSODEG3D)', { skip: NO_ZSH }, (t) => {
  const fx = mintDescFixture(t);
  const r = fx.wtMintOnTty(DESC_KEYS);
  const out = plain(r.stdout);
  assert.doesNotMatch(out, /ZLE not enabled/, out);
  assert.equal(r.status, 0, r.stderr + out);
  assert.deepEqual(fx.mints().map((argv) => argv.at(-1)), ['Fixture'], 'one mint, of the title');
  const brief = fx.brief();
  assert.ok(brief.includes('> line one\n> line two\n> line three\n'), `every typed line, as typed: ${brief}`);
  assert.equal(brief, fx.expected(DESC_TYPED), 'byte for byte the brief the description gives');
});

test('MINT description with no terminal to ask on: _wt_mint_desc refuses and names the editor route, never "ZLE not enabled" then a mint without it (BF-MV8ZQSODEG3D)', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t);
  // the pipeline subshell of an interactive zsh, as under _ops_run, in a session with no terminal (CI)
  const r = fx.runNoTty('{ print -r -- "zle=$options[zle]"; _wt_mint_desc Fixture; print -r -- "rc=$? REPLY=[$REPLY]" } 2>&1 | cat', { EDITOR: '', VISUAL: '' });
  const out = plain(r.stdout);
  assert.match(out, /^zle=off$/m, `the shell the menu's actions run in: ${out}`);
  assert.doesNotMatch(out, /ZLE not enabled/, out);
  assert.match(out, /^rc=1 REPLY=\[\]$/m, `refused, with no description: ${out}`);
  assert.match(out, /no terminal[^\n]*\$VISUAL or \$EDITOR/, `names the editor route: ${out}`);
});

test('MINT description prompt: _wt_mint_desc asks through _ops_vared, a zsh child on /dev/tty where the shell has no line editor', () => {
  const desc = body(AGENTS, '_wt_mint_desc');
  assert.doesNotMatch(desc, /^\s*vared /m, 'never a bare vared: it refuses in a subshell, where every Ops menu action runs');
  assert.match(desc, /_ops_vared "description: " "\$draft" "\$hint"/);
  const helper = body(AGENTS, '_ops_vared');
  assert.match(helper, /\[\[ -o zle \]\]/, "the shell's own vared where ZLE is on");
  assert.match(helper, /zsh -f -c '[^\n]*vared -p "\$1"[^\n]*' zsh "\$prompt" "\$text" <\/dev\/tty/, 'else a zsh child, whose vared opens the terminal itself (from the starting text)');
  assert.match(helper, /\{ : <\/dev\/tty \} 2>\/dev\/null \|\| return 2/, 'no terminal: a refusal, never an empty answer');
});

test('type codes: each row shows its code when the CLI gives one, and the header counts the open rows by type', () => {
  const typed = { ...LEDGER, rows: LEDGER.rows.map((r, i) => ({ ...r, type: i % 3 ? 'T' : 'BF' })) };
  const m = lensMembers(typed, null);
  const shown = plain(viewRow(m.ready[0], 'ready').split('\t')[2]);
  assert.match(shown, /^T-RDY0IMPL0001 {4}T {4}3pt {2}/);
  const c = counts(m, null);
  assert.deepEqual(c.types, { BF: 8, T: 16 });
  assert.match(plain(header('ready', c, null)), /\ntypes: T 16 · BF 8\n/, 'most first');
  // a backlog CLI that gives no type: no code, no types line
  const none = counts(lensMembers(LEDGER, null), null);
  assert.deepEqual(none.types, {});
  assert.doesNotMatch(plain(header('ready', none, null)), /types:/);
  assert.match(plain(viewRow(lensMembers(LEDGER, null).ready[0], 'ready').split('\t')[2]), /^T-RDY0IMPL0001 +3pt {2}/);
});

test('origin: each row says who minted it, so typing by:agent or by:operator in the view filters on it; a row without origin as before', () => {
  const minted = { ...LEDGER, rows: LEDGER.rows.map((r, i) => (i === 0 ? { ...r, origin: { by: 'agent', program: 'p-1', run: 'r-1', unit: 4 } } : i === 1 ? { ...r, origin: { by: 'operator' } } : r)) };
  const shown = (r, lens) => plain(viewRow(r, lens).split('\t')[2]);   // the field fzf matches (--with-nth=3..)
  for (const lens of ['ready', 'all']) {
    const m = lensMembers(minted, null)[lens];
    assert.match(shown(m.find((e) => e.id === minted.rows[0].id), lens), / {2}by:agent$/, lens);
    assert.match(shown(m.find((e) => e.id === minted.rows[1].id), lens), / {2}by:operator$/, lens);
  }
  const before = lensMembers(LEDGER, null).all, after = lensMembers(minted, null).all;
  const untouched = after.find((e) => !e.origin);
  assert.equal(viewRow(untouched, 'all'), viewRow(before.find((e) => e.id === untouched.id), 'all'), 'no origin: the row renders as before');
  assert.doesNotMatch(shown(untouched, 'all'), /by:/);
  assert.match(BACKLOG, /--with-nth=3\.\./, 'fzf matches the shown line, where the token is');
  // the preview says where it came from
  const at = (r) => plain(previewText(r, minted, 100));
  assert.match(at(minted.rows[0]), /minted by run r-1 unit 4 \(program p-1\)/);
  assert.match(at(minted.rows[1]), /minted by the operator/);
  assert.doesNotMatch(at(minted.rows[2]), /minted by/);
});

// ── draft tag (EN-MVRUA1RRAF8T): a row free to hand out whose criteria ops/readiness.mjs finds not ready ──

// An ops-view row's criteria (templates/kinds/ops-view.md requires view-test, docs-updated and suite-green), each with
// a check; the Ready rows below drop or break some of them. The other rows keep no acceptance_criteria field at all.
const crit = (id, covers, check) => ({ id, covers, text: `criterion ${id}`, check });
const SPECIFIED = [crit('AC1', 'view-test', { command: 'node --test tests/ops-backlog.test.mjs', expected_exit: 0 }), crit('AC2', 'docs-updated', { command: "grep -q 'draft (' docs/OPS-MENU.md" }), crit('AC3', 'suite-green', { command: 'npm test' })];
const DRAFTS = {
  'T-RDY0IMPL0001': [],                                                                                    // no_criteria
  'T-RDY0PLAN0001': SPECIFIED.slice(0, 1),                                                                 // uncovered, twice
  'T-RDY0ASSESS01': [...SPECIFIED.slice(0, 2), crit('AC3', 'suite-green', { command: 'npm test', expected_exit: 256 })],   // exit_invalid
  'T-RDY0ADJUD001': [crit('AC1', 'view-test', { command: 'node --test tests/ops-backlog.test.mjs', expected_exit: -1 })], // uncovered, exit_invalid
  'T-RDY0IMPL0002': SPECIFIED,                                                                             // ready
};
const DRAFT_LEDGER = { ...LEDGER, rows: ROWS.map((r) => (DRAFTS[r.id] ? { ...r, kind: 'ops-view', acceptance_criteria: DRAFTS[r.id] } : r)) };
const draftRow = (id) => DRAFT_LEDGER.rows.find((r) => r.id === id);

test('draft tag: draftTag names each code readiness(row) refuses a row for once, in the verdict\'s order; a ready row, or one with no criteria field, has none', () => {
  assert.equal(draftTag(draftRow('T-RDY0IMPL0001')), 'draft (no_criteria)');
  assert.equal(draftTag(draftRow('T-RDY0PLAN0001')), 'draft (uncovered)', 'two uncovered tags, one code');
  assert.equal(draftTag(draftRow('T-RDY0ASSESS01')), 'draft (exit_invalid)');
  assert.equal(draftTag(draftRow('T-RDY0ADJUD001')), 'draft (uncovered, exit_invalid)');
  assert.equal(draftTag(draftRow('T-RDY0IMPL0002')), '', 'every required tag covered, every check valid');
  assert.equal(draftTag(ROWS[0]), '', 'a row the CLI gives no acceptance_criteria: readiness unknown, so no tag');
});

test('draft tag: the Ready lens shows draft (<codes>) before the title of a row readiness(row) finds not ready, and its membership is unchanged', (t) => {
  t.after(() => useReadiness(null));
  const untagged = lensMembers(DRAFT_LEDGER, null).ready;
  useReadiness(draftTag);
  const ready = lensMembers(DRAFT_LEDGER, null).ready;
  assert.deepEqual(ids(ready), ids(untagged), 'the same rows in the same order, tagged or not');
  assert.deepEqual(ids(ready), ids(lensMembers(LEDGER, null).ready), 'and the same as with no criteria at all');
  const shown = Object.fromEntries(ready.map((e) => [e.id, plain(viewRow(e, 'ready').split('\t')[2])]));
  assert.match(shown['T-RDY0IMPL0001'], /^T-RDY0IMPL0001 +3pt {2}draft \(no_criteria\) {2}task T-RDY0IMPL0001$/);
  assert.match(shown['T-RDY0PLAN0001'], / {2}draft \(uncovered\) {2}task T-RDY0PLAN0001$/);
  assert.match(shown['T-RDY0ASSESS01'], / {2}draft \(exit_invalid\) {2}task T-RDY0ASSESS01$/);
  assert.match(shown['T-RDY0ADJUD001'], / {2}draft \(uncovered, exit_invalid\) {2}task T-RDY0ADJUD001$/);
  assert.match(shown['T-RDY0IMPL0002'], /^T-RDY0IMPL0002 +3pt {2}held by a worktree$/, 'a fully specified row shows no tag');
  // the tag is in the line fzf matches, and only in the Ready lens
  assert.equal(plain(viewRow(lensMembers(DRAFT_LEDGER, null).all.find((e) => e.id === 'T-RDY0IMPL0001'), 'all')).includes('draft ('), false);
  // with no readiness rule (a project's own backlog CLI) the rows read as before
  useReadiness(null);
  assert.deepEqual(lensMembers(DRAFT_LEDGER, null).ready.map((e) => viewRow(e, 'ready')), untagged.map((e) => viewRow(e, 'ready')));
  for (const e of untagged) assert.doesNotMatch(plain(viewRow(e, 'ready')), /draft \(/, e.id);
});

test('draft tag: the view judges readiness on Orbit\'s built-in backlog only; a project\'s own backlog CLI keeps its Ready rows untagged', (t) => {
  const ready = (fx) => {
    const r = fx.node(['rows', '--lens', 'ready']);
    assert.equal(r.status, 0, r.stderr);
    return Object.fromEntries(r.stdout.trim().split('\n').map((l) => [l.split('\t')[0], plain(l.split('\t')[2])]));
  };
  const builtin = ready(repoFixture(t, { ledger: DRAFT_LEDGER, cli: 'scripts/backlog_cli.mjs' }));
  const custom = ready(repoFixture(t, { ledger: DRAFT_LEDGER }));
  assert.deepEqual(Object.keys(builtin), Object.keys(custom), 'the same rows either way');
  assert.deepEqual(Object.keys(builtin), ids(lensMembers(LEDGER, null).ready));
  assert.match(builtin['T-RDY0IMPL0001'], / {2}draft \(no_criteria\) {2}task T-RDY0IMPL0001$/);
  assert.match(builtin['T-RDY0ADJUD001'], / {2}draft \(uncovered, exit_invalid\) {2}task T-RDY0ADJUD001$/);
  assert.doesNotMatch(builtin['T-RDY0IMPL0002'], /draft \(/);
  for (const [id, line] of Object.entries(custom)) assert.doesNotMatch(line, /draft \(/, id);
});

// Every file under dir as path -> mtime and content hash. A file that vanishes mid-walk (a lock another process
// held for a moment) is recorded as such rather than failing the walk, so a change names its path (BF-MVFC51PRDC2J).
function treeState(dir) {
  const state = new Map();
  const walk = (d) => {
    for (const f of readdirSync(d).sort()) {
      const p = join(d, f);
      let s;
      try { s = statSync(p); } catch (e) { if (e.code !== 'ENOENT') throw e; state.set(relative(dir, p), 'vanished during walk'); continue; }
      if (s.isDirectory()) walk(p);
      else {
        let content;
        try { content = readFileSync(p); } catch (e) { if (e.code !== 'ENOENT') throw e; state.set(relative(dir, p), 'vanished during walk'); continue; }
        state.set(relative(dir, p), `mtime ${s.mtimeMs}, sha256 ${createHash('sha256').update(content).digest('hex').slice(0, 12)}`);
      }
    }
  };
  walk(dir);
  return state;
}
// What changed between two treeState snapshots: one line per added, removed or changed path.
function treeChanges(before, after) {
  return [...new Set([...before.keys(), ...after.keys()])].sort().filter((k) => before.get(k) !== after.get(k))
    .map((k) => !before.has(k) ? `${k}: added (${after.get(k)})` : !after.has(k) ? `${k}: removed (was ${before.get(k)})` : `${k}: ${before.get(k)} -> ${after.get(k)}`);
}

test('treeChanges names each added, removed and changed path, and nothing for an unchanged tree', (t) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'ops-backlog-tree-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, '.git')); writeFileSync(join(dir, 'keep'), 'k'); writeFileSync(join(dir, 'gone'), 'g'); writeFileSync(join(dir, 'edit'), 'e');
  const before = treeState(dir);
  assert.deepEqual(treeChanges(before, treeState(dir)), []);
  rmSync(join(dir, 'gone')); writeFileSync(join(dir, 'edit'), 'changed'); writeFileSync(join(dir, '.git', 'index.lock'), '');
  assert.deepEqual(treeChanges(before, treeState(dir)).map((l) => l.split(':')[0]), ['.git/index.lock', 'edit', 'gone']);
});

test('stranded tag: a task only on an unlanded branch shows in All open tagged stranded, from stranded_tasks.mjs, never in Ready', (t) => {
  const fx = repoFixture(t);
  { const r0 = fx.node(['rows']); assert.equal(r0.status, 0, r0.stderr); }
  const live = fx.node(['live'], 'BR\tstaging\nBR\tchore/mint-stranded\n');
  assert.equal(live.status, 0, live.stderr);
  const all = fx.node(['rows', '--lens', 'all']);
  const stranded = all.stdout.split('\n').find((l) => l.startsWith('T-STRAND000001\t'));
  assert.ok(stranded, all.stdout);
  assert.match(plain(stranded), /A mint that never landed {2}📤 stranded: chore\/mint-stranded$/);
  assert.ok(!fx.node(['rows', '--lens', 'ready']).stdout.includes('T-STRAND000001'));
  assert.equal(fx.node(['guard', 'T-STRAND000001']).stdout.split('\t')[0], 'refuse');
  // the guard's own rescan skips the stranded scan (and its network calls): the id is refused anyway
  assert.equal(fx.node(['live', '--no-stranded'], 'BR\tstaging\n').status, 0);
  assert.deepEqual(JSON.parse(read(join(fx.cache, 'live.json'))).stranded, []);
  assert.equal(fx.node(['guard', 'T-STRAND000001']).stdout.split('\t')[0], 'refuse');
  // one detector: the view imports scanStranded and runs no git of its own
  const view = read(VIEW_MJS);
  assert.match(view, /^import \{ scanStranded \} from '\.\/stranded_tasks\.mjs';$/m);
  assert.doesNotMatch(view, /'git'|ls-tree|for-each-ref/);
});

test('stranded brainstorm: NOT LANDED lists a brainstorm backlog worktree\'s new and edited tasks, committed or not, and not an untouched one', (t) => {
  const fx = repoFixture(t);
  const git = (...a) => { const r = spawnExited('git', a, { env: fx.env, encoding: 'utf8' }); assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`); return r.stdout; };
  const task = (id, title) => `---\nid: ${id}\ntitle: "${title}"\nstatus: TODO\n---\n\nWhy.\n`;
  // a task already on staging, which brainstorms will edit
  mkdirSync(join(fx.main, 'docs', 'backlog'), { recursive: true });
  writeFileSync(join(fx.main, 'docs', 'backlog', 't-exist0000001.md'), task('T-EXIST0000001', 'Already landed'));
  git('-C', fx.main, 'add', '.'); git('-C', fx.main, 'commit', '-q', '-m', 'a landed task'); git('-C', fx.main, 'push', '-q', 'origin', 'staging'); git('-C', fx.main, 'fetch', '-q', 'origin');
  // each locked as brainstorm.mjs backlogWorktree cuts it: orbit:brainstorm=<topic slug>, a foreign lock to the yolo guard
  const wt = (name) => {
    const d = join(fx.base, 'wt', `chore-mint-brainstorm-${name}`);
    git('-C', fx.main, 'worktree', 'add', '-q', '--no-track', '-b', `chore/mint-brainstorm-${name}`, d, 'origin/staging');
    git('-C', fx.main, 'worktree', 'lock', '--reason', `${BACKLOG_LOCK_PREFIX}${name}`, d);
    return d;
  };
  const fresh = wt('fresh'), edited = wt('edited'), committed = wt('committed');
  wt('idle');
  writeFileSync(join(fresh, 'docs', 'backlog', 't-brain0000001.md'), task('T-BRAIN0000001', 'Minted in a brainstorm'));   // new, uncommitted
  writeFileSync(join(edited, 'docs', 'backlog', 't-exist0000001.md'), task('T-EXIST0000001', 'Already landed, sharper criteria'));   // edit, uncommitted
  writeFileSync(join(committed, 'docs', 'backlog', 't-exist0000001.md'), task('T-EXIST0000001', 'Already landed, committed edit'));
  git('-C', committed, 'commit', '-q', '-am', 'edit in a brainstorm');   // edit, committed by the operator, not pushed
  const r = spawnExited(process.execPath, [join(ROOT, 'ops', 'stranded_tasks.mjs'), '--repo', fx.main, '--json'], { env: fx.env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const { tasks } = JSON.parse(r.stdout);
  const branchesOf = (id) => (tasks.find((x) => x.id === id)?.branches ?? []).map((b) => [b.branch, b.uncommitted, b.pushed]);
  assert.deepEqual(branchesOf('T-BRAIN0000001'), [['chore/mint-brainstorm-fresh', true, false]], 'a new task, uncommitted');
  assert.deepEqual(branchesOf('T-EXIST0000001').sort(), [['chore/mint-brainstorm-committed', false, false], ['chore/mint-brainstorm-edited', true, false]], 'an edit to a task already on staging, committed or not');
  assert.ok(tasks.every((x) => x.branches.every((b) => b.branch !== 'chore/mint-brainstorm-idle')), 'an untouched brainstorm worktree is not listed');
  assert.equal(tasks.find((x) => x.id === 'T-EXIST0000001').title.startsWith('Already landed'), true);
  assert.equal(tasks.find((x) => x.id === 'T-BRAIN0000001').branches[0].worktree, fresh, 'the locked worktree is named by path');
  // the plain list (`wt stranded`) names the worktree path too
  const text = spawnExited(process.execPath, [join(ROOT, 'ops', 'stranded_tasks.mjs'), '--repo', fx.main], { env: fx.env, encoding: 'utf8' });
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, new RegExp(`^    chore/mint-brainstorm-fresh  not committed \\(${fresh}\\)$`, 'm'), text.stdout);
});

// Git 2.55 can leave its automatic maintenance lock alive after a setup commit/fetch returns. A delayed
// cleanup reproduces the snapshot failure on .git/objects/maintenance.lock. Trace actual Git children so the
// regression is deterministic on every Git version, without relying on the daemon winning a scheduling race.
test('BF-MVFC51PRDC2J: repository fixture setup launches no automatic maintenance that can outlive its snapshot', (t) => {
  const fx = repoFixture(t, { traceGit: true });
  const starts = read(join(fx.base, 'git-trace.jsonl')).trim().split('\n').map((l) => JSON.parse(l))
    .filter((e) => e.event === 'start');
  assert.ok(starts.some((e) => e.argv.includes('commit')) && starts.some((e) => e.argv.includes('fetch')), 'the setup writes were traced');
  assert.deepEqual(starts.filter((e) => e.argv.includes('maintenance') && e.argv.includes('--auto')).map((e) => e.argv),
    [], 'setup must not launch a background writer before the read-only snapshot');
});

test('view writes nothing: the data path calls only read-only backlog queries and leaves the fixture tree unchanged', (t) => {
  const fx = repoFixture(t);
  const run = join(fx.main, '.orbit/dispatch/failed-lane'); mkdirSync(run, { recursive: true });
  writeFileSync(join(run, 'run.json'), JSON.stringify({ id: 'failed-lane', task: 'T-INPROGRESS03', worktree: fx.main }));
  writeFileSync(join(run, 'exit.json'), JSON.stringify({ code: 1 }));
  const before = treeState(fx.main);
  const head = spawnSync('git', ['-C', fx.main, 'rev-parse', 'HEAD', 'chore/mint-stranded'], { env: fx.env, encoding: 'utf8' }).stdout;
  for (const lens of ['ready', 'me', 'flight', 'blocked', 'all', 'next', 'prev']) assert.equal(fx.node(['rows', '--lens', lens]).status, 0);
  // the map lens and its preview, drawn from the cached rows
  assert.equal(fx.node(['rows', '--lens', 'map']).status, 0);
  const map = fx.node(['preview', 'T-BLOCKED00001', '--width', '70']);
  assert.equal(map.status, 0, map.stderr);
  assert.match(plain(map.stdout), /^┌─+┬─+┬─+┐$/m, 'on the map lens the preview is the map');
  assert.match(plain(map.stdout), /┃▶T-BLOCKED00001/);
  assert.equal(fx.node(['rows', '--refresh']).status, 0);
  assert.equal(fx.node(['live'], 'BR\tstaging\n').status, 0);
  for (const id of ['T-RDY0IMPL0001', 'T-INPROGRESS01', 'T-BLOCKED00001']) assert.equal(fx.node(['guard', id]).status, 0);
  assert.match(plain(fx.node(['pane', '--count-file', join(fx.cache, 'count')]).stdout), /^5 ready · 7 for you · 6 in flight, 0 waiting on you · 3 blocked$/m);
  const gemini = spawnExited(process.execPath, [join(OPS, 'router_dispatch_choice.mjs'), fx.main, 'T-RDY0IMPL0001', '--gemini-preview'],
    { env: fx.env, encoding: 'utf8' });
  assert.equal(gemini.status, 0, gemini.stderr);
  assert.match(plain(gemini.stdout), /Pinned profile carbon-medium/);
  const verbs = new Set(fx.calls().map((c) => c.split(' ')[0]));
  assert.deepEqual([...verbs].sort(), ['blockers', 'list', 'unblockers'], 'only read-only queries');
  for (const c of fx.calls()) assert.ok(c.endsWith('--json'), c);
  assert.deepEqual(treeChanges(before, treeState(fx.main)), [], 'the fixture tree is unchanged (files, contents and mtimes)');
  assert.equal(spawnSync('git', ['-C', fx.main, 'rev-parse', 'HEAD', 'chore/mint-stranded'], { env: fx.env, encoding: 'utf8' }).stdout, head);
  // its own files go to the cache it is given, which the zsh makes under $TMPDIR, outside the repository
  assert.ok(readdirSync(fx.cache).includes('ledger.json') && readdirSync(fx.cache).includes('live.json'));
  for (const fn of ['_task_select', '_backlog_pane']) assert.match(body(BACKLOG, fn), /mktemp -d "\$\{TMPDIR:-\/tmp\}\/ops-backlog\.XXXXXX"/);
  assert.match(body(AGENTS, '_task_pick'), /c=\$\(mktemp -d "\$\{TMPDIR:-\/tmp\}\/ops-backlog\.XXXXXX"\)/);
});

test('backlog generations: counter is replaced whole', (t) => {
  const fx = repoFixture(t);
  writeFileSync(join(fx.cache, 'ledger.json'), JSON.stringify(LEDGER));
  const counter = join(fx.cache, 'gen');
  writeFileSync(counter, '41\n');
  // Keep the reader's old file open across publication: replacement preserves it, while an in-place
  // write changes it. This detects the unsafe write deterministically, without racing the truncate window.
  const reader = openSync(counter, 'r');
  try {
    const live = fx.node(['live', '--no-stranded'], 'BR\tstaging\n');
    assert.equal(live.status, 0, live.stderr);
    assert.equal(read(counter), '42\n', 'new readers see the completed scan');
    assert.equal(readFileSync(reader, 'utf8'), '41\n', 'publication must replace, never truncate, the reader\'s counter');
  } finally { closeSync(reader); }
});

test('backlog generations: missing and existing counters', async (t) => {
  for (const [name, initial, first] of [['missing', null, 1], ['invalid', 'invalid\n', 1], ['empty', '', 1], ['existing', '41\n', 42]]) {
    await t.test(name, (t) => {
      const fx = repoFixture(t);
      writeFileSync(join(fx.cache, 'ledger.json'), JSON.stringify(LEDGER));
      const counter = join(fx.cache, 'gen');
      if (initial !== null) writeFileSync(counter, initial);
      const regen = () => {
        const r = spawnExited('sh', [join(OPS, 'ops_view.sh'), 'regen', fx.cache], { env: fx.env, encoding: 'utf8' });
        assert.equal(r.status, 0, r.stderr);
        return r.stdout;
      };
      if (initial === null) assert.equal(regen(), '', 'no publication yet');
      for (const expected of [first, first + 1]) {
        const live = fx.node(['live', '--no-stranded'], 'BR\tstaging\n');
        assert.equal(live.status, 0, live.stderr);
        assert.equal(read(counter), `${expected}\n`, 'one increment per completed scan');
        assert.deepEqual(JSON.parse(read(join(fx.cache, 'live.json'))).branches, ['staging']);
        assert.ok(existsSync(join(fx.cache, 'rows')) && existsSync(join(fx.cache, 'header')), 'the scan drew rows and header');
        assert.equal(regen(), `transform-header(cat '${fx.cache}/header')+reload-sync(cat '${fx.cache}/rows')\n`);
        assert.equal(read(join(fx.cache, 'seen')), `${expected}\n`);
        assert.equal(regen(), '', 'no reload without a generation change');
      }
    });
  }
});

// ── in-flight progress (T-MUVZAARE8429): the marks a task's worktree holds, read without anything pushed ──

// Exercise the actual subscriber and scan with identical observer replies, without starting an observer.
function progressSnapshots(t, states) {
  const fx = repoFixture(t, { cli: 'scripts/backlog_cli.mjs' });
  const script = `
    import { mock } from 'node:test';
    import { readFileSync, writeFileSync } from 'node:fs';
    const states = ${JSON.stringify(states)};
    let current;
    mock.module(${JSON.stringify(pathToFileURL(join(ROOT, 'lib/backlog-state.mjs')).href)}, {
      namedExports: { snapshot: async (_repo, options) => {
        if (options?.onSnapshot) options.onSnapshot(current);
        return current;
      } }
    });
    const view = await import(${JSON.stringify(pathToFileURL(VIEW_MJS).href)});
    const results = [];
    for (current of states) {
      const live = view.parseLive('');
      live.worktrees = current.worktrees;
      live.marks = { obsolete: {} }; live.markErrors = { obsolete: 'previous failure' };
      writeFileSync(${JSON.stringify(join(fx.cache, 'live.json'))}, JSON.stringify(live));
      await view.main(['subscribe', '--repo', ${JSON.stringify(fx.main)}, '--cache', ${JSON.stringify(fx.cache)}]);
      const updated = JSON.parse(readFileSync(${JSON.stringify(join(fx.cache, 'live.json'))}, 'utf8'));
      const scanned = await view.gatherMarks(current.worktrees, ${JSON.stringify(fx.cache)}, ${JSON.stringify(fx.main)});
      const row = current.landed[0];
      results.push({ updated, scanned,
        preview: view.previewText(row, current.ledger, 200, updated),
        full: view.fullText(row, current.ledger, 200, updated),
        generation: readFileSync(${JSON.stringify(join(fx.cache, 'gen'))}, 'utf8') });
    }
    console.log(JSON.stringify(results));
  `;
  const result = spawnExited(process.execPath, ['--experimental-test-module-mocks', '--input-type=module', '-e', script], { env: fx.env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

const progressRow = done => row('BF-AAAAAAAAAAAA', 'TODO', 'agent', 'implement', 'Progress fixture', {
  acceptance_criteria: [{ id: 'AC1', text: 'first criterion holds', done }, { id: 'AC2', text: 'second criterion holds', done: false }],
});
function progressSnapshot(worktrees, observations = [], sources = worktrees.map(w => ({ worktree: w.path, state: 'fresh', verifiedAt: 123 }))) {
  const landed = [progressRow(true)];
  return { worktrees, observations, sources, landed, ledger: { rows: landed, actionable: [], blockers: [], unblockers: [] },
    state: 'fresh', generation: 7, observedBaseSha: 'fixture-base' };
}
const progressObservation = (worktree, done = false, delivery = 'local-progress') => ({
  task: 'BF-AAAAAAAAAAAA', worktree, row: progressRow(done), delivery, verifiedAt: 123,
});

test('a worktree not working on a task is not a source of its progress', t => {
  const state = progressSnapshot([
    { path: '/wt/deleted', branch: 'feat/unrelated', tasks: [] },
    { path: '/wt/stale-copy', branch: 'feat/other', tasks: ['BF-BBBBBBBBBBBB'] },
  ], [progressObservation('/wt/deleted', false, 'local-deletion'), progressObservation('/wt/stale-copy')]);
  const single = progressSnapshot([state.worktrees[1]], [state.observations[1]]);
  for (const { updated, preview, full } of progressSnapshots(t, [state, single])) {
    assert.deepEqual(updated.progressSources, {}, 'unrelated observations are not progress sources');
    assert.deepEqual(updated.marks, {}, 'main keeps its marks even with one unrelated observation');
    for (const text of [preview, full].map(plain)) {
      assert.match(text, /Acceptance 1\/2\n✓ AC1 first criterion holds\n/m);
      assert.doesNotMatch(text, /\/wt\/|progress:|^· AC1$/m);
    }
  }
});

test("the live update and the live scan agree on a task's progress sources", t => {
  const tied = { path: '/wt/z-task', branch: 'feat/renamed', tasks: ['BF-AAAAAAAAAAAA'] };
  const token = { path: '/wt/a-task', branch: 'feat/bf-aaaaaaaaaaaa-fix', tasks: [] };
  const states = [
    progressSnapshot([tied], [progressObservation(tied.path)]),
    progressSnapshot([tied, token], [progressObservation(tied.path), progressObservation(token.path, true)]),
    progressSnapshot([tied]), // tied, unchanged: still a source using landed marks
    progressSnapshot([tied], [progressObservation(tied.path)], [{ worktree: tied.path, state: 'stale', errors: ['read failed'] }]),
    progressSnapshot([tied], [progressObservation('/wt/missing')]), // absent topology: ignored, publication succeeds
    progressSnapshot([tied], [], []), // absent freshness record: unavailable
  ];
  const results = progressSnapshots(t, states);
  for (const { updated, scanned, generation } of results) {
    assert.deepEqual(updated.progressSources, scanned.observations);
    assert.deepEqual(updated.marks, scanned.marks);
    assert.deepEqual(updated.markErrors, scanned.errors);
    assert.equal(generation, '7\n', 'the subscriber still publishes');
  }
  for (const text of [results[0].preview, results[0].full].map(plain)) {
    assert.match(text, /Acceptance 0\/2\n  progress: from \/wt\/z-task\n· AC1 first criterion holds/m);
  }
  for (const text of [results[1].preview, results[1].full].map(plain)) {
    assert.match(text, /progress: separate observations in 2 worktrees/);
    assert.match(text, /\/wt\/a-task/); assert.match(text, /\/wt\/z-task/);
    assert.match(text, /✓ AC1/); assert.match(text, /· AC1/);
  }
  assert.equal(results[2].updated.marks['BF-AAAAAAAAAAAA'].criteria[0].done, true);
  assert.deepEqual(results[3].updated.progressSources, {});
  assert.equal(results[4].updated.progressSources['BF-AAAAAAAAAAAA'].length, 1);
  assert.match(results[5].updated.markErrors[tied.path], /source unavailable/);
});

test('in-flight progress: the live scan reads each held task\'s marks from its worktree over main\'s, a row with no worktree here shows main\'s and says so, a failing CLI stops nothing', (t) => {
  const fx = repoFixture(t);
  const acs = (...done) => done.map((d, i) => ({ id: `AC${i + 1}`, text: `criterion ${i + 1} holds`, ...(d ? { done: true } : {}) }));
  // main's ledger: three in-flight tasks with five criteria each, none marked on main
  const flying = ['T-INPROGRESS01', 'T-INPROGRESS03', 'T-INPROGRESS04'];
  writeFileSync(join(fx.base, 'ledger.json'), JSON.stringify({ ...LEDGER, rows: LEDGER.rows.map((r) => (flying.includes(r.id) ? { ...r, summary: 'Why it matters.', acceptance_criteria: acs(false, false, false, false, false) } : r)) }));
  // the worktrees: one whose task file carries two marks main lacks (its CLI logs where it ran), one whose CLI fails
  const calls = join(fx.base, 'wt-calls.log');
  const wt = (name, script) => { const d = join(fx.base, 'wt', name); mkdirSync(join(d, 'scripts'), { recursive: true }); writeFileSync(join(d, 'scripts', 'backlog.sh'), script); chmodSync(join(d, 'scripts', 'backlog.sh'), 0o755); return d; };
  const marked = wt('feat-t-inprogress01-x', `#!${process.execPath}\nconst fs = require('fs');\nfs.appendFileSync(${JSON.stringify(calls)}, process.cwd() + ' ' + process.argv.slice(2).join(' ') + '\\n');\n` +
    `process.stdout.write(JSON.stringify({ ok: true, data: [{ id: 'T-INPROGRESS01', title: 'started, agent working', status: 'TODO', acceptance_criteria: ${JSON.stringify(acs(true, false, true, false, false))} }] }));\n`);
  const broken = wt('feat-t-inprogress03-y', '#!/bin/sh\necho "boom" >&2\nexit 1\n');
  assert.equal(fx.node(['rows']).status, 0);
  const before = fx.calls().length;
  const live = fx.node(['live'], [`WT\t${marked}\tfeat/t-inprogress01-x\tT-INPROGRESS01`, `WT\t${broken}\tfeat/t-inprogress03-y\tT-INPROGRESS03`, 'BR\tstaging', 'BR\tfeat/t-inprogress04-z', ''].join('\n'));
  assert.equal(live.status, 0, live.stderr);
  // the CLI ran as list --json with the worktree as its working directory, and main's CLI was not asked again
  assert.deepEqual(read(calls).trim().split('\n'), [`${marked} list --json`]);
  assert.deepEqual(fx.calls().slice(before), []);
  const l = JSON.parse(read(join(fx.cache, 'live.json')));
  assert.deepEqual(l.marks, { 'T-INPROGRESS01': { worktree: marked, criteria: acs(true, false, true, false, false).map((a) => ({ id: a.id, done: a.done === true })) } }, 'the held task\'s marks, in the cache');
  assert.match(l.markErrors[broken], /scripts\/backlog\.sh list --json failed/);
  assert.equal(Object.keys(l.markErrors).length, 1, 'the failing CLI is one worktree\'s problem');
  // the preview and the full view: the worktree's marks over main's, and where they came from
  const preview = (id) => plain(fx.node(['preview', id, '--width', '80']).stdout);
  const p1 = preview('T-INPROGRESS01');
  assert.match(p1, /^Acceptance 2\/5\n  progress: from .*\/wt\/feat-t-inprogress01-x\n✓ AC1 criterion 1 holds\n· AC2 criterion 2 holds\n✓ AC3 criterion 3 holds\n· AC4 /m, p1);
  const f1 = plain(fx.node(['full', 'T-INPROGRESS01', '--width', '80']).stdout);
  assert.match(f1, /^Acceptance 2\/5\n  progress: from .*feat-t-inprogress01-x\n✓ AC1 criterion 1 holds$/m, f1);
  const p3 = preview('T-INPROGRESS03');
  assert.match(p3, /^Acceptance 0\/5\n  progress: main's marks; the backlog CLI failed in .*feat-t-inprogress03-y\n· AC1 /m, p3);
  const p4 = preview('T-INPROGRESS04');
  assert.match(p4, /^Acceptance 0\/5\n  progress: not on this machine\n· AC1 /m, p4);
  // the flight lens row: the count met next to the points
  const rows = Object.fromEntries(fx.node(['rows', '--lens', 'flight']).stdout.trim().split('\n').map((x) => [x.split('\t')[0], plain(x.split('\t')[2])]));
  assert.match(rows['T-INPROGRESS01'], /^T-INPROGRESS01 +3pt +2\/5 {2}📁 worktree, no agent/);
  assert.match(rows['T-INPROGRESS03'], /^T-INPROGRESS03 +3pt +0\/5 {2}📁 worktree, no agent/);
  assert.match(rows['T-INPROGRESS04'], /^T-INPROGRESS04 +3pt +0\/5 {2}🌿 branch only/);
  assert.match(rows['T-INPROGRESS02'], /^T-INPROGRESS02 +3pt {9}·  none/, 'a row with no criteria: no count');
  // before the scan lands, an in-flight row says so; a row nothing carries has no progress line at all
  rmSync(join(fx.cache, 'live.json'));
  assert.match(preview('T-INPROGRESS01'), /^Acceptance 0\/5\n  progress: scanning…\n/m);
  const todo = { ...DETAILED, acceptance_criteria: acs(true, false) };
  assert.doesNotMatch(plain(previewText(todo, { ...PREVIEW_LEDGER, rows: [...LEDGER.rows, todo] }, 80, null)), /progress:/);
  assert.match(plain(previewText(todo, { ...PREVIEW_LEDGER, rows: [...LEDGER.rows, todo] }, 80, null)), /^Acceptance 1\/2$/m, 'main\'s marks as they are');
});

// Each _task_select starts a detached in-flight scan (_backlog_live) that can still be writing under the fixture when
// the test ends, recreating a cache dir the view removed. On a slow macOS runner rmSync lost that race (ENOTEMPTY),
// and its own maxRetries did not wait between tries. So wait until no process names the fixture, then remove it,
// sleeping between tries.
test('removeAfterScans tolerates non-UTF-8 argv and waits for a real scan', async t => {
  const f = pgrepFixture(t), base = join(f.root, 'scan');
  mkdirSync(base);
  const finished = join(f.root, 'finished');
  await markedProcess(t, base, { finishFile: finished });
  await f.inEnv(() => removeAfterScans(base));
  assert.equal(existsSync(finished), true, 'a failed probe must not end the wait');
  assert.equal(existsSync(base), false);
});

test('removeAfterScans preserves its directory on persistent inspection errors', async t => {
  const f = pgrepFixture(t, { error: true }), base = join(f.root, 'scan');
  mkdirSync(base);
  await f.inEnv(() => assert.throws(() => removeAfterScans(base), /Cannot get process list/));
  assert.equal(existsSync(base), true);
});

// A main checkout for the zsh functions: the stub backlog.sh above (four rows: two ready, one of the operator's, one in
// flight), fake fzf (logs argv and stdin, then esc) and claude, and zsh runs with the live probes stubbed.
function zshFixture(t, extra = []) {
  const ledger = { ...LEDGER, rows: ROWS.filter((r) => ['T-RDY0IMPL0001', 'T-RDY0PLAN0001', 'T-OPER0BUILD01', 'T-INPROGRESS01', ...extra].includes(r.id)), blockers: [] };
  ledger.actionable = ledger.rows.map((r) => r.id);
  return backlogZshFixture(t, { ledger });
}

import { resumeCandidate, resumeRows, resumeContext, worktreeContext, resumeLaunch } from '../ops/stranded_resume.mjs';

// ── batch claims (BF-MUWJ8MNPA9UI): the tasks a live batch run will take, from the runs dir ──

test('BF-MUZ3K8GI8I0Z: batch claims release units 3–9 when a supervisor dies at handover-ready', (t) => {
  const runs = realpathSync(mkdtempSync(join(tmpdir(), 'ops-backlog-orphan-')));
  t.after(() => rmSync(runs, { recursive: true, force: true }));
  runDir(runs, 'orphan', Array.from({ length: 9 }, (_, i) => ({ tasks: [`T-QUEUED00000${i}`] })),
    [{ ...START, ts: '2000-01-01T00:00:00Z' }, UNIT_END(1), UNIT_END(2), { event: 'handover-ready', unit: 2, next_unit: 3 }]);
  assert.deepEqual(scanBatchClaims(runs), { claims: {}, errors: {} });
});

test('T-MVMHTTQI4RG8: a live run releases the tasks of a unit it dropped at refresh', (t) => {
  const runs = realpathSync(mkdtempSync(join(tmpdir(), 'ops-backlog-dropped-')));
  t.after(() => rmSync(runs, { recursive: true, force: true }));
  runDir(runs, 'dropped-2026-10-28', [{ tasks: ['T-DROPPED00001'] }, { tasks: ['T-RDY0NEXT0001'] }],
    [START, { event: 'unit-dropped', unit: 1, plan_unit: 'u1', tasks: ['T-DROPPED00001'], reason: 'T-DROPPED00001 is not ready' }]);
  assert.deepEqual(scanBatchClaims(runs), { claims: { 'T-RDY0NEXT0001': { batch: 'dropped', run: 'dropped-2026-10-28', unit: 2 } }, errors: {} });
});

test('batch claims: a live run\'s units not yet ended claim their scope.tasks; a finished run, an ended unit and a pool unit claim nothing', (t) => {
  const runs = realpathSync(mkdtempSync(join(tmpdir(), 'ops-backlog-runs-')));
  t.after(() => rmSync(runs, { recursive: true, force: true }));
  // live: unit 1 ended, unit 2 names two tasks, unit 3 is a pool
  runDir(runs, 'program-plumbing-2026-10-06', [{ tasks: ['T-ENDED0000001'] }, { tasks: ['T-RDY0PLAN0001', 'BF-QUEUED000001'] }, { pool: 'any small chore' }], [{ event: 'run-init' }, START, UNIT_END(1)]);
  // finished: started, then stopped; its task is dispatchable again
  runDir(runs, 'old-batch-2026-10-01', [{ tasks: ['T-RDY0IMPL0001'] }], [START, { event: 'stop', unit: 1 }, STOP]);
  // never started: no supervisor-start, so not live
  runDir(runs, 'unstarted-2026-10-05', [{ tasks: ['T-RDY0ASSESS01'] }], [{ event: 'run-init' }]);
  // live, started past its first unit: unit 1 is never run, so it claims nothing
  runDir(runs, 'skipped-2026-10-06', [{ tasks: ['T-SKIPPED00001'] }, { tasks: ['T-RDY0ADJUD001'] }], [START], { firstUnit: 2 });
  writeFileSync(join(runs, '.commands.lock'), '');
  const { runs: read_, errors } = readBatchRuns(runs);
  assert.deepEqual(read_.map((r) => r.runId), ['old-batch-2026-10-01', 'program-plumbing-2026-10-06', 'skipped-2026-10-06', 'unstarted-2026-10-05']);
  assert.deepEqual(errors, {});
  const claims = batchClaims(read_);
  assert.deepEqual(claims, {
    'T-RDY0PLAN0001': { batch: 'program-plumbing', run: 'program-plumbing-2026-10-06', unit: 2 },
    'BF-QUEUED000001': { batch: 'program-plumbing', run: 'program-plumbing-2026-10-06', unit: 2 },
    'T-RDY0ADJUD001': { batch: 'skipped', run: 'skipped-2026-10-06', unit: 2 },
  });
  // the same runs, once the live one stops: nothing it left TODO is claimed
  assert.deepEqual(batchClaims(read_.map((r) => ({ ...r, entries: [...r.entries, STOP] }))), {});
  assert.deepEqual(scanBatchClaims(join(runs, 'missing')), { claims: {}, errors: {} }, 'no runs dir: no claims');

  // the live scan records them in live.json beside the worktree and agent facts; the guard refuses, the lens tags
  const fx = repoFixture(t);
  fx.env.CHAIN_RUNS_DIR = runs;
  assert.equal(fx.node(['rows']).status, 0);
  const live = fx.node(['live'], 'BR\tstaging\n');
  assert.equal(live.status, 0, live.stderr);
  const l = JSON.parse(read(join(fx.cache, 'live.json')));
  assert.deepEqual(l.batch, claims);
  assert.deepEqual(l.batchErrors, {});
  assert.deepEqual(l.branches, ['staging'], 'beside the live facts');
  assert.equal(fx.node(['guard', 'T-RDY0PLAN0001']).stdout, 'refuse\tT-RDY0PLAN0001 is in batch program-plumbing, run program-plumbing-2026-10-06, unit 2: the run will take it\t\n');
  assert.equal(fx.node(['guard', 'T-RDY0IMPL0001']).stdout.split('\t')[0], 'dispatch', 'a finished run\'s task dispatches');
  const flight = plain(fx.node(['rows', '--lens', 'flight']).stdout);
  assert.match(flight, /T-RDY0PLAN0001 .*🧩 batch program-plumbing unit 2/);
  assert.doesNotMatch(plain(fx.node(['rows', '--lens', 'ready']).stdout), /T-RDY0PLAN0001|T-RDY0ADJUD001/);
  // the run ends: the next scan drops its claims and the task dispatches again
  writeFileSync(join(runs, 'program-plumbing-2026-10-06', 'log.jsonl'), `${read(join(runs, 'program-plumbing-2026-10-06', 'log.jsonl'))}${JSON.stringify({ ts: '2026-10-06T09:00:00Z', session_id: null, ...STOP })}\n`);
  assert.equal(fx.node(['live'], 'BR\tstaging\n').status, 0);
  assert.equal(fx.node(['guard', 'T-RDY0PLAN0001']).stdout.split('\t')[0], 'dispatch');
});

test('BACKLOG refuses unreadable batch claims', async t => {
  for (const [run, file, broken, diagnostic] of [
    ['bad-run', 'run.json', '{', /JSON/],
    ['bad-log', 'log.jsonl', `{not json\n${JSON.stringify(START)}\n`, /invalid run log JSON at line 1/],
    ['launch.lock-other', 'run.json', '{}', /run.json holds no plan/],
  ]) await t.test(run, t => {
    const fx = repoFixture(t), id = 'T-RDY0IMPL0001';
    const runs = fx.env.CHAIN_RUNS_DIR = join(fx.main, '.orbit', 'chain');
    const dir = runDir(runs, run, [{ tasks: [id] }], [START]);
    writeFileSync(join(dir, file), broken);
    const before = treeState(fx.main);
    assert.equal(fx.node(['rows']).status, 0);
    const scan = fx.node(['live', '--no-stranded'], 'BR\tstaging\n');
    assert.equal(scan.status, 0, scan.stderr);
    const live = JSON.parse(read(join(fx.cache, 'live.json')));
    assert.deepEqual(live.batch, {}, 'unreadable runs cannot supply claims');
    assert.deepEqual(Object.keys(live.batchErrors), [run]);
    assert.match(live.batchErrors[run], diagnostic);
    for (const flags of [[], ['--outside-program']]) {
      const result = fx.node(['guard', id, ...flags]);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout, `refuse\tbatch holds unavailable: run ${run}: ${live.batchErrors[run]}\t\n`);
    }
    assert.equal(fx.node(['rows', '--lens', 'ready']).stdout, '');
    for (const name of ['header', 'header.ready', 'header.flight']) {
      assert.ok(plain(read(join(fx.cache, name))).includes(`batch holds unavailable: run ${run}:`));
    }
    assert.deepEqual(treeState(fx.main), before, 'no run, worktree or publication writes');
    assert.deepEqual([...new Set(fx.calls())].sort(), ['blockers --json', 'list --actionable --json', 'list --json', 'unblockers --json']);
  });
  await t.test('the dispatch path stops before launch or publication', { skip: NO_ZSH }, t => {
    const fx = zshFixture(t);
    const runs = join(fx.base, 'runs'), effects = join(fx.base, 'effects');
    const dir = runDir(runs, 'broken-run', [{ tasks: ['T-RDY0IMPL0001'] }], [START]);
    writeFileSync(join(dir, 'run.json'), '{');
    const before = treeState(fx.main);
    const result = fx.run(`
      _task_select() { printf '%s\\t%s\\n' T-RDY0IMPL0001 'free'; }
      _task_program_handoff() { print handoff >> "$EFFECTS"; return 1; }
      _agent_tab() { print launch >> "$EFFECTS"; return 1; }
      _task_pick`, { CHAIN_RUNS_DIR: runs, EFFECTS: effects });
    assert.equal(result.status, 0, result.stderr);
    assert.match(plain(result.stdout), /batch holds unavailable: run broken-run:/);
    assert.deepEqual(fx.calls('claude'), []);
    assert.deepEqual(fx.calls('fzf'), [], 'refused before choosing an agent');
    assert.equal(existsSync(effects), false);
    assert.deepEqual(treeState(fx.main), before);
    assert.equal(existsSync(fx.env.ORBIT_WT), false, 'no dispatch worktree');
  });
});

test('batch claims: absent runs and only the launch.lock directory leave BACKLOG dispatchable', t => {
  const fx = repoFixture(t), id = 'T-RDY0IMPL0001';
  const runs = fx.env.CHAIN_RUNS_DIR = join(fx.base, 'runs');
  assert.equal(fx.node(['rows']).status, 0);
  for (const locked of [false, true]) {
    if (locked) mkdirSync(join(runs, 'launch.lock'), { recursive: true });
    const scan = fx.node(['live', '--no-stranded']);
    assert.equal(scan.status, 0, scan.stderr);
    for (const flags of [[], ['--outside-program']]) assert.equal(fx.node(['guard', id, ...flags]).stdout, 'dispatch\t\t\n');
    assert.match(fx.node(['rows', '--lens', 'ready']).stdout, /T-RDY0IMPL0001/);
    assert.doesNotMatch(plain(read(join(fx.cache, 'header'))), /holds unavailable/);
  }
});

test('T-MVQBS29NWSAF: batch claims report runs-root read failures', t => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-backlog-root-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  // a regular file where the runs dir belongs: listing it fails (ENOTDIR) on every platform, so it is no absent root
  const root = join(base, 'runs');
  writeFileSync(root, '');
  const read_ = readBatchRuns(root);
  assert.deepEqual(read_.runs, []);
  assert.deepEqual(Object.keys(read_.errors), [root], 'named by its root, which no run id can be');
  assert.match(read_.errors[root], /ENOTDIR/);
  assert.deepEqual(scanBatchClaims(root), { claims: {}, errors: read_.errors });
  // a missing root is still no runs, and no failure
  assert.deepEqual(readBatchRuns(join(base, 'missing')), { runs: [], errors: {} });
  assert.deepEqual(scanBatchClaims(join(base, 'missing')), { claims: {}, errors: {} });

  // BACKLOG's guard refuses on it as on an unreadable run, rather than dispatching past unknown holds
  const fx = repoFixture(t), id = 'T-RDY0IMPL0001';
  fx.env.CHAIN_RUNS_DIR = root;
  assert.equal(fx.node(['rows']).status, 0);
  const scan = fx.node(['live', '--no-stranded']);
  assert.equal(scan.status, 0, scan.stderr);
  assert.deepEqual(JSON.parse(read(join(fx.cache, 'live.json'))).batchErrors, read_.errors);
  const guarded = fx.node(['guard', id]).stdout;
  assert.match(guarded, /^refuse\tbatch holds unavailable: .*ENOTDIR/);
  assert.ok(guarded.includes(root), guarded);
});

test('resume selection is explicit and accepts detector records without parsing task-id prefixes', () => {
  const result = { tasks: [{ id: 'NF-FIXTURE00001', title: 'Refine existing work', path: 'backlog/nf-fixture00001.md', branches: [
    { branch: 'chore/one', worktree: '/w/one', pr: 12 }, { branch: 'chore/two', worktree: null, pr: null },
  ] }] };
  assert.match(resumeRows(result), /NF-FIXTURE00001.*chore\/one.*chore\/two/);
  assert.equal(resumeCandidate(result, 'NF-FIXTURE00001', 'chore/two').worktree, null);
  assert.throws(() => resumeCandidate(result, 'NF-FIXTURE00001', undefined), /no longer stranded/);
  assert.throws(() => resumeCandidate({ tasks: [] }, 'NF-FIXTURE00001', 'chore/two'), /no longer stranded/);
});

test('R7: missing live facts and unknown adapter refusals never allow dispatch', () => {
  const l = { rows: [{ id: 'T-AAAAAAAAAAAA', title: 'Task', status: 'TODO', owner: 'agent', depends_on: [] }], actionable: ['T-AAAAAAAAAAAA'], blockers: [], unblockers: [] };
  assert.equal(guard('T-AAAAAAAAAAAA', l, null).action, 'refuse');
  useHandOut(() => ({ free: false, reasons: [{ code: 'new_project_rule', detail: 'not ready' }] }));
  try { assert.equal(guard('T-AAAAAAAAAAAA', l, { worktrees: [], branches: [], agents: [], holds: [] }).action, 'refuse'); }
  finally { useHandOut(null); }
});

// The scan's own step fails as it does on a machine: exit 1, its reason (if any) on stderr. Everything else is real.
const failingScan = (stderr) => `ORBIT_BACKLOG_BUILTIN=1
  node() {
    if [[ $1 == */backlog_state.mjs ]]; then ${stderr ? `print -u2 -r -- ${JSON.stringify(stderr)}; ` : ''}return 1; fi
    command node "$@"
  }`;

test('a subscriber that fails to start is named in the BACKLOG header and dispatch stays guarded', { skip: NO_ZSH }, async (t) => {
  for (const cause of ['indexed monitoring unavailable', '']) await t.test(cause || 'silent failure', (t) => {
    const fx = zshFixture(t), cache = join(fx.base, 'cache');
    mkdirSync(cache);
    const r = fx.run(`
      ORBIT_BACKLOG_BUILTIN=1
      node() {
        if [[ $1 == */backlog_view.mjs && $2 == subscribe ]]; then
          ${cause ? `print -u2 -r -- ${JSON.stringify(cause)};` : ''} return 1
        fi
        command node "$@"
      }
      _main_sync() { return 0; }
      ops_fzf() {
        cat >/dev/null
        wait $subscriber 2>/dev/null
        sh "$OPS_DIR/ops_view.sh" regen "$c" > "$c/regen.out"
        cat "$c/header" > "$c/header.out"
        print -r -- 'T-RDY0IMPL0001'$'\\t'free > "$c/pick"
        return 0
      }
      _task_select ${JSON.stringify(cache)}
      cat ${JSON.stringify(join(cache, 'regen.out'))} ${JSON.stringify(join(cache, 'header.out'))}
      ${failingScan('fresh dispatch scan failed')}
      _task_select() { cat ${JSON.stringify(join(cache, 'pick'))}; }
      _task_pick claude
    `);
    assert.equal(r.status, 0, r.stderr);
    assert.match(plain(r.stdout), new RegExp('subscriber unavailable: ' + (cause || 'exited with status 1')));
    assert.match(r.stdout, /transform-header\(cat .*header.*\)\+reload-sync/);
    assert.match(plain(r.stdout), /not dispatched: the live agent scan is unavailable: fresh dispatch scan failed/);
    assert.deepEqual(fx.calls('claude'), []);
    assert.equal(fx.calls('fzf').length, 0, 'dispatch guard refuses before the agent choice');
    for (const lens of LENSES) assert.match(plain(read(join(cache, `header.${lens}`))), /subscriber unavailable:/);
  });

  await t.test('healthy subscriber updates the view without an unavailable line', (t) => {
    const fx = zshFixture(t), cache = join(fx.base, 'cache');
    mkdirSync(cache);
    // Reusing a cache must clear an earlier failure before drawing or starting the subscriber.
    writeFileSync(join(cache, 'subscriber.error'), 'old startup failure');
    const r = fx.run(`
      ORBIT_BACKLOG_BUILTIN=1
      node() {
        if [[ $1 == */backlog_view.mjs && $2 == subscribe ]]; then
          command node -e 'const fs = require("fs"); const p = process.argv[1]; const l = JSON.parse(fs.readFileSync(p)); l.rows[0].title = "updated by subscriber"; fs.writeFileSync(p, JSON.stringify(l));' ${JSON.stringify(join(fx.base, 'ledger.json'))}
          command node "$OPS_DIR/backlog_view.mjs" rows --refresh --repo "$ORBIT_MAIN" --cache "$c" >/dev/null
          print -r -- 42 > "$c/gen"
          return 0
        fi
        command node "$@"
      }
      _main_sync() { return 0; }
      _backlog_live() { return 0; }
      ops_fzf() {
        cat >/dev/null
        wait $subscriber
        sh "$OPS_DIR/ops_view.sh" regen "$c" > "$c/regen.out"
        return 130
      }
      _task_select ${JSON.stringify(cache)}
    `);
    assert.equal(r.status, 0, r.stderr);
    assert.match(read(join(cache, 'regen.out')), /transform-header\(cat .*header.*\)\+reload-sync/);
    assert.match(read(join(cache, 'rows')), /updated by subscriber/);
    assert.doesNotMatch(plain(read(join(cache, 'header'))), /subscriber unavailable|old startup failure/);
    assert.equal(existsSync(join(cache, 'subscriber.error')), false);
  });
});

test('a failed live scan names its cause in the dispatch refusal', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t);
  const cause = 'backlog-state unavailable: request deadline exceeded';
  const r = fx.run(`${failingScan(cause)}\n_task_select() { printf '%s\\t%s\\n' T-RDY0IMPL0001 'free'; }; _task_pick claude`);
  assert.equal(r.status, 0, r.stderr);
  assert.match(plain(r.stdout), new RegExp(`T-RDY0IMPL0001 not dispatched: the live agent scan is unavailable: ${cause}`));
  assert.doesNotMatch(plain(r.stdout), /try again/, 'retrying a permanent failure cannot help');
  assert.deepEqual(fx.calls('claude'), [], 'still refused: no session');
  assert.equal(fx.calls('fzf').length, 0, 'not even the agent choice');
});

test('a guard that cannot run names its cause in the dispatch refusal', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t);
  const r = fx.run(`node() {
    if [[ $1 == */backlog_view.mjs && $2 == guard ]]; then
      print -u2 'ledger context'; print -u2 'authoritative ledger unavailable'; return 1
    fi
    command node "$@"
  }
  _task_select() { printf '%s\\t%s\\n' T-RDY0IMPL0001 free; }; _task_pick claude`);
  assert.equal(r.status, 0, r.stderr);
  assert.match(plain(r.stdout), /not dispatched: the double-dispatch guard could not run: authoritative ledger unavailable/);
  assert.doesNotMatch(r.stdout, /ledger context|retry once the scan works/);
  assert.deepEqual(fx.calls('claude'), []);
  assert.equal(fx.calls('fzf').length, 0);
});

test('the backlog pane names why its snapshot is unavailable', { skip: NO_ZSH }, async (t) => {
  for (const step of ['rows', 'live']) await t.test(step, (t) => {
    const fx = zshFixture(t);
    const cause = `${step} source unavailable`;
    const failure = step === 'live' ? failingScan(cause) : `node() {
      if [[ $1 == */backlog_view.mjs && $2 == rows ]]; then
        print -u2 'ledger context'; print -u2 '${cause}'; return 1
      fi
      command node "$@"
    }`;
    const r = fx.run(`${failure}\n_backlog_pane`);
    assert.notEqual(r.status, 0);
    assert.match(plain(r.stdout), new RegExp(`Backlog snapshot unavailable.*${cause}`));
    assert.doesNotMatch(r.stdout, /ledger context/);
  });
});

test('a failed live scan with nothing on stderr keeps the plain refusal', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t);
  const r = fx.run(`${failingScan('')}\n_task_select() { printf '%s\\t%s\\n' T-RDY0IMPL0001 'free'; }; _task_pick claude`);
  assert.equal(r.status, 0, r.stderr);
  assert.match(plain(r.stdout), /T-RDY0IMPL0001 not dispatched: the live agent scan is unavailable; try again/);
  assert.deepEqual(fx.calls('claude'), []);
});

test('a live scan that fails after an earlier failure or a good scan is judged by its own outcome', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t);
  const c = join(fx.base, 'cache');
  mkdirSync(c);
  const guardAfter = (scan) => fx.run(`${scan}\n_backlog_live ${JSON.stringify(c)} --no-stranded >/dev/null 2>&1; node "$OPS_DIR/backlog_view.mjs" rows --repo "$ORBIT_MAIN" --cache ${JSON.stringify(c)} >/dev/null; node "$OPS_DIR/backlog_view.mjs" guard --repo "$ORBIT_MAIN" --cache ${JSON.stringify(c)} T-RDY0IMPL0001`).stdout;
  // live facts that are out of date are removed by a failed scan, never judged as current
  writeFileSync(join(c, 'live.json'), JSON.stringify({ worktrees: [], branches: [], agents: [], holds: [] }));
  assert.match(guardAfter(failingScan('first cause')), /^refuse\tthe live agent scan is unavailable: first cause\t/);
  assert.equal(existsSync(join(c, 'live.json')), false);
  // a later failure says nothing of the earlier one's cause
  assert.match(guardAfter(failingScan('')), /^refuse\tthe live agent scan is unavailable; try again\t/);
  assert.match(guardAfter(failingScan('second cause')), /^refuse\tthe live agent scan is unavailable: second cause\t/);
  // a scan that works clears the cause: the guard judges by its facts
  assert.match(guardAfter('ORBIT_BACKLOG_BUILTIN=0'), /^dispatch\t/);
  assert.equal(existsSync(join(c, 'live.error')), false);
  assert.deepEqual(readdirSync(c).filter((f) => f.startsWith('.')), [], 'no scratch left behind');
});

test('R7: a failed dependency query cannot imply all prerequisites are DONE', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-query-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const old = process.env.ORBIT_BACKLOG_CLI;
  t.after(() => { if (old === undefined) delete process.env.ORBIT_BACKLOG_CLI; else process.env.ORBIT_BACKLOG_CLI = old; });
  process.env.ORBIT_BACKLOG_CLI = 'cli';
  writeFileSync(join(dir, 'cli'), '#!/bin/sh\n[ "$1" = blockers ] && exit 9\nprintf \'{"ok":true,"data":[]}\\n\'\n', { mode: 0o755 });
  await assert.rejects(loadLedger(dir, dir), /blockers.*failed/);
});


// EN-MV3G8PNPWKN9: restore context without consuming /handoff or touching the worktree.
test('resume context: conversation, handoff, task record; fresh bypasses both saved sources', () => {
  const conversation = { engine: 'claude', session: 'saved-thread' };
  const facts = { locked: 'orbit:session=saved-thread@123', conversation, handoff: '# Saved decisions' };
  assert.deepEqual(resumeContext(facts), { source: 'conversation', ...conversation });
  assert.deepEqual(resumeContext({ ...facts, conversation: null }), { source: 'handoff', handoff: facts.handoff });
  assert.deepEqual(resumeContext({ ...facts, conversation: null, handoff: null }), { source: 'task' });
  assert.deepEqual(resumeContext({ ...facts, forceFresh: true }), { source: 'task' });
  assert.deepEqual(resumeContext({ ...facts, engine: 'codex' }), { source: 'handoff', handoff: facts.handoff }, 'changing provider cannot resume the other provider');
  assert.deepEqual(resumeContext({ ...facts, locked: 'someone else' }), { source: 'handoff', handoff: facts.handoff });
  assert.deepEqual(resumeContext({ ...facts, conversation: { ...conversation, session: 'wrong-thread' } }), { source: 'handoff', handoff: facts.handoff });
  const codex = { engine: 'codex', session: 'thread-id' };
  assert.deepEqual(resumeContext({ locked: 'orbit:session=codex:thread-id', conversation: codex }), { source: 'conversation', ...codex });
  assert.deepEqual(resumeContext({ locked: 'orbit:session=codex:123456', conversation: codex }), { source: 'conversation', ...codex });
});

function resumeFixture(t) {
  const fx = zshFixture(t);
  const dir = join(fx.base, 'resume worktree'), branch = 'chore/context-resume';
  const git = (...args) => { const r = spawnExited('git', ['-C', fx.main, ...args], { env: fx.env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
  git('worktree', 'add', '-q', '-b', branch, dir);
  const task = { id: 'NF-CONTEXT00001', title: 'Saved work', path: 'docs/backlog/nf-context00001.md', branch, worktree: dir };
  mkdirSync(dirname(join(dir, task.path)), { recursive: true });
  writeFileSync(join(dir, task.path), '---\nid: NF-CONTEXT00001\ntitle: Saved work\nstatus: TODO\n---\n# Keep existing task edits\n');
  const project = join(fx.env.HOME, '.claude', 'projects', dir.replace(/[^a-zA-Z0-9]/g, '-'));
  mkdirSync(project, { recursive: true });
  const handoff = join(project, 'handoff.md');
  writeFileSync(handoff, '# Prior handoff\nDo the next step.\n');
  const session = '11111111-1111-4111-8111-111111111111';
  const transcript = join(project, `${session}.jsonl`);
  const lock = reason => { git('worktree', 'unlock', dir); git('worktree', 'lock', '--reason', reason, dir); };
  // Start with a lock so lock() can replace it without a failed unlock.
  git('worktree', 'lock', '--reason', `orbit:session=${session}@123`, dir);
  const env = { ...fx.env, CLAUDE_CONFIG_DIR: join(fx.env.HOME, '.claude'), CODEX_HOME: join(fx.env.HOME, '.codex') };
  const rollout = (id, cwd = dir, source = 'cli', extra = {}) => {
    const file = join(env.CODEX_HOME, 'sessions', '2026', '01', '01', `rollout-date-${id}.jsonl`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ type: 'session_meta', payload: { id, cwd, source, ...extra } }) + '\n');
    return file;
  };
  return { ...fx, dir, task, env, git, project, handoff, session, transcript, lock, rollout };
}

test('resume lookup: a lock released at session end still resumes its conversation', t => {
  const fx = resumeFixture(t), options = { env: fx.env, engine: 'claude' };
  const ended = spawnExited(process.execPath, ['-e', '0'], { env: fx.env }).pid;
  fx.lock(`orbit:session=${fx.session}@${ended}`);
  writeFileSync(fx.transcript, '{"type":"user"}\n');
  const expected = { source: 'conversation', engine: 'claude', session: fx.session };
  assert.deepEqual(worktreeContext(fx.dir, options), expected);
  const r = spawnExited(process.execPath, [join(import.meta.dirname, '../plugin/hooks/worktree-release.mjs')], {
    input: JSON.stringify({ hook_event_name: 'SessionEnd', session_id: fx.session, cwd: fx.dir, reason: 'prompt_input_exit' }),
    env: fx.env, encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.equal(r.stdout, `Orbit released session lock: ${fx.dir}\n`);
  assert.doesNotMatch(fx.git('worktree', 'list', '--porcelain'), /locked/);
  assert.deepEqual(worktreeContext(fx.dir, options), expected);
  rmSync(fx.transcript);
  assert.deepEqual(worktreeContext(fx.dir, options), { source: 'handoff', handoff: read(fx.handoff) });
  writeFileSync(fx.transcript, '{"type":"user"}\n');
  const next = '22222222-2222-4222-8222-222222222222';
  writeFileSync(join(fx.project, `${next}.jsonl`), '{"type":"user"}\n');
  fx.git('worktree', 'lock', '--reason', `orbit:session=${next}@${process.pid}`, fx.dir);
  assert.deepEqual(worktreeContext(fx.dir, options), { ...expected, session: next });
  for (const reason of ['operator lock', 'orbit:launch=1', '']) {
    fx.lock(reason);
    assert.deepEqual(worktreeContext(fx.dir, options), { source: 'handoff', handoff: read(fx.handoff) });
  }
});

test('resume lookup: exact Claude lock, missing transcript fallback, handoff stays in place', t => {
  const fx = resumeFixture(t);
  const options = { env: fx.env, engine: 'claude' };
  assert.deepEqual(worktreeContext(fx.dir, options), { source: 'handoff', handoff: read(fx.handoff) });
  writeFileSync(fx.transcript, '{"type":"user"}\n');
  assert.deepEqual(worktreeContext(fx.dir, options), { source: 'conversation', engine: 'claude', session: fx.session });
  const launch = resumeLaunch(fx.task, fx.dir, options);
  assert.deepEqual(launch.args.slice(0, 2), ['--resume', fx.session]);
  assert.match(launch.args.at(-1), /Keep existing task edits/);
  rmSync(fx.transcript);
  const fallback = resumeLaunch(fx.task, fx.dir, options);
  assert.match(fallback.args[0], /Prior handoff[\s\S]*Keep existing task edits/);
  assert.equal(read(fx.handoff), '# Prior handoff\nDo the next step.\n');
  assert.equal(existsSync(join(fx.project, 'handoff.consumed.md')), false);
  rmSync(fx.handoff);
  assert.deepEqual(worktreeContext(fx.dir, options), { source: 'task' });
  assert.doesNotMatch(resumeLaunch(fx.task, fx.dir, options).args[0], /Prior handoff/);
});

test('resume lookup: Codex exact id and legacy timestamp lock resolve only this worktree root thread', t => {
  const fx = resumeFixture(t);
  fx.rollout(fx.session);
  fx.lock(`orbit:session=codex:${fx.session}`);
  const options = { env: fx.env, engine: 'codex' };
  assert.deepEqual(worktreeContext(fx.dir, options), { source: 'conversation', engine: 'codex', session: fx.session });
  assert.deepEqual(resumeLaunch(fx.task, fx.dir, options).args.slice(0, 2), ['resume', fx.session]);
  fx.lock('orbit:session=codex:123456');
  fx.rollout('22222222-2222-4222-8222-222222222222', fx.main);
  fx.rollout('33333333-3333-4333-8333-333333333333', fx.dir, { subagent: { parent_thread_id: fx.session } });
  writeFileSync(join(dirname(fx.rollout('44444444-4444-4444-8444-444444444444', fx.main)), 'rollout-broken.jsonl'), '{broken');
  assert.deepEqual(worktreeContext(fx.dir, options), { source: 'conversation', engine: 'codex', session: fx.session });
  const newerId = '66666666-6666-4666-8666-666666666666';
  const oldFile = fx.rollout(fx.session), newFile = fx.rollout(newerId);
  utimesSync(oldFile, 1000, 1000); utimesSync(newFile, 2000, 2000);
  assert.equal(worktreeContext(fx.dir, options).session, newerId, 'newest eligible root wins');
  rmSync(newFile);
  fx.lock('orbit:session=codex:55555555-5555-4555-8555-555555555555');
  assert.equal(worktreeContext(fx.dir, options).source, 'handoff', 'missing exact thread must not pick another thread');
  fx.lock(`orbit:session=${fx.session}@123`);
  assert.equal(worktreeContext(fx.dir, options).source, 'conversation', 'a real Codex thread lock may have no provider prefix');
});

test('resume lookup: legacy Codex lock reads a metadata line larger than 16 KiB', t => {
  const fx = resumeFixture(t);
  fx.lock('orbit:session=codex:123456');
  fx.rollout(fx.session, fx.dir, 'cli', { base_instructions: { text: 'x'.repeat(25_000) } });
  assert.deepEqual(worktreeContext(fx.dir, { env: fx.env, engine: 'codex' }), { source: 'conversation', engine: 'codex', session: fx.session });
});

test('resume lookup: sessions started in a worktree subdirectory retain their context', t => {
  const fx = resumeFixture(t), subdir = join(fx.dir, 'src');
  mkdirSync(subdir);
  const subproject = join(dirname(fx.project), subdir.replace(/[^a-zA-Z0-9]/g, '-'));
  mkdirSync(subproject);
  writeFileSync(join(subproject, `${fx.session}.jsonl`), '{}\n');
  assert.equal(worktreeContext(fx.dir, { env: fx.env, engine: 'claude' }).session, fx.session);
  fx.lock('orbit:session=codex:123456');
  fx.rollout(fx.session, subdir);
  assert.equal(worktreeContext(fx.dir, { env: fx.env, engine: 'codex' }).session, fx.session);
});

test('resume launch: fresh preserves the task and handoff, live holder prevents launching', { skip: NO_ZSH }, t => {
  const fx = resumeFixture(t);
  writeFileSync(fx.transcript, '{}\n');
  const before = fx.git('-C', fx.dir, 'status', '--porcelain');
  const tab = join(fx.base, 'tab.json');
  const argvFile = tab + '.argv';
  const setup = `ops_fzf() { cat >/dev/null; print "\${STUB_ENGINE:-claude}"; }\n_agent_guard() { return 0; }\n_agent_tab() {
    node -e 'require("fs").writeFileSync(process.argv[1],JSON.stringify(process.argv.slice(2)))' ${JSON.stringify(tab)} "$@"
    (claude() { node -e 'require("fs").writeFileSync(process.argv[1],JSON.stringify(process.argv.slice(2)))' ${JSON.stringify(argvFile)} "$@"; }; codex() { claude "$@"; }; eval "$4")
  }`;

  for (const fresh of ['', '--fresh']) {
    const r = fx.run(`${setup}\n_wt_resume ${fx.task.id} ${fresh}`, fx.env);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const args = JSON.parse(read(tab));
    assert.equal(args[1], fx.dir);
    assert.equal(args[3].includes('--resume'), !fresh, args[3]);
    assert.match(JSON.parse(read(argvFile)).at(-1), /Keep existing task edits/);
  }
  rmSync(fx.transcript);
  assert.equal(fx.run(`${setup}\n_wt_resume ${fx.task.id}`, fx.env).status, 0);
  assert.match(JSON.parse(read(argvFile)).at(-1), /Prior handoff/);
  fx.rollout(fx.session);
  fx.lock(`orbit:session=codex:${fx.session}`);
  assert.equal(fx.run(`${setup}\n_wt_resume ${fx.task.id}`, { ...fx.env, STUB_ENGINE: 'codex' }).status, 0);
  assert.deepEqual(JSON.parse(read(argvFile)).slice(0, 2), ['resume', fx.session]);
  rmSync(tab);
  const held = fx.run(`${setup}\n_wt_resume ${fx.task.id}`, { ...fx.env, STUB_HOLDS: `HOLD\t${fx.dir}\tclaude (pid 999)` });
  assert.equal(held.status, 0, held.stderr);
  assert.match(held.stdout, /already has an agent/);
  assert.equal(existsSync(tab), false);
  assert.equal(read(fx.handoff), '# Prior handoff\nDo the next step.\n');
  assert.equal(fx.git('-C', fx.dir, 'status', '--porcelain'), before);
});

test('resume keys: NOT LANDED r/R and BACKLOG ctrl-o/R select saved or fresh context', () => {
  const stranded = body(AGENTS, '_wt_stranded'), resume = body(AGENTS, '_wt_resume');
  assert.match(stranded, /--expect=r,R/);
  assert.match(stranded, /\$key == R[\s\S]*--fresh/);
  assert.match(resume, /stranded_resume\.mjs.*launch/);
  assert.match(BACKLOG, /ctrl-o:execute\([^\n]*_backlog_resume \$\{\(q\)c\} \{1\}\)/);
  // The list filters on typed text, so fresh is a chord: a bare R fired on every capital R typed into a filter.
  assert.match(BACKLOG, /ctrl-f:execute\([^\n]*_backlog_resume \$\{\(q\)c\} \{1\} --fresh\)/);
  assert.match(backlogKeyHints(), /ctrl-o resume lane\/stranded,ctrl-f fresh,/);
  assert.doesNotMatch(BACKLOG, /--bind="R:/);
});

import { openViewFixture } from './helpers/open-view-fixture.mjs';
test('BACKLOG full view binds o to its cached task file without dispatching or closing', { skip: NO_ZSH }, async t => {
  const fx = openViewFixture(t);
  fx.check(fx.run(`_backlog_open ${fx.quote(fx.cache)} T-1 Task`), /Opened/);
  await fx.waitOpened([[fx.file]]);
  assert.deepEqual(fx.paths(), [[fx.file]]);
  assert.equal(existsSync(join(fx.cache, 'pick')), false, 'opening a viewer never dispatches');
});

test('BACKLOG opener wiring uses the selected id and ledger cache and keeps dispatch separate (source)', () => {
  const open = body(BACKLOG, '_backlog_open');
  assert.match(open, /o open file/);
  assert.match(open, /--bind="o:transform-header:[^\n]*open_file\.mjs[^\n]*--cache[^\n]*--id/);
});


test('MINT tab declares scoping before Claude starts', { skip: NO_ZSH }, t => {
  const fx = mintDescFixture(t), seen = join(fx.base, 'role');
  const r = fx.wtMint('A clear task.'); assert.equal(r.status, 0, r.stderr);
  const run = fx.run(`claude() { print -r -- "$ORBIT_SESSION_ROLE" > ${JSON.stringify(seen)}; }\neval "$(<${JSON.stringify(fx.tab)})"`, { ORBIT_SESSION_ROLE: 'execute' });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(readFileSync(seen, 'utf8').trim(), 'scoping');
});


test('codex daemon task is not Agent View: BACKLOG in-flight tag', () => {
  for (const tool of ['codex', 'claude']) {
    const live = parseLive(`WT\t/w/task\tfeat/task\tT-AAAAAAAAAAAA\nAGENT\t${tool}:42\t${tool}\t42\t\tbg\tworking\t0\t/w/task\t\t\nHOLD\t/w/task\t${tool}:42\tchild\t0\t`);
    const phrase = agentPhrase(inFlightTag('T-AAAAAAAAAAAA', live));
    if (tool === 'codex') {
      assert.match(phrase, /Codex.*codex agents/);
      assert.doesNotMatch(phrase, /Agent View|claude agents/);
    } else assert.match(phrase, /Agent View \(claude agents\)/);
  }
});

test('reuse: the menu\'s collection keeps a custom adapter\'s answers while their inputs hold; an authoritative read and a read without stamps always run the CLI', async (t) => {
  const { gatherMarks, reuseStamps, QUERY_MAX_AGE_MS } = await import('../ops/backlog_view.mjs');
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-reuse-'))); t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'main'), wt = join(base, 'wt'), home = join(base, 'home'), calls = join(base, 'calls'), scratch = join(base, 'scratch');
  for (const dir of [main, home, scratch]) mkdirSync(dir);
  const env = withoutOrbitEnv({ HOME: home, GIT_AUTHOR_NAME: 'Fixture', GIT_AUTHOR_EMAIL: 'fixture@example.invalid', GIT_COMMITTER_NAME: 'Fixture', GIT_COMMITTER_EMAIL: 'fixture@example.invalid' });   // a runner has no identity of its own
  const git = (...args) => assert.equal(spawnExited('git', args, { env, encoding: 'utf8' }).status, 0, args.join(' '));
  git('init', '-q', '-b', 'staging', main); hermeticGit(main);
  // The adapter: logs each call, and answers with the task its folder holds.
  writeFileSync(join(main, 'cli'), `#!/bin/sh\nprintf '%s %s\\n' "$(basename "$PWD")" "$*" >> ${JSON.stringify(calls)}\nprintf '{"ok":true,"data":[{"id":"T-1","acceptance_criteria":[{"id":"AC1","done":%s}]}]}\\n' "$(cat tasks/t-1 2>/dev/null || echo false)"\n`, { mode: 0o755 });
  mkdirSync(join(main, 'tasks')); writeFileSync(join(main, 'tasks', 't-1'), 'false');
  git('-C', main, 'add', '.'); git('-C', main, 'commit', '-q', '-m', 'first'); git('-C', main, 'worktree', 'add', '-q', '-b', 'feat/t-1', wt);
  const old = { cli: process.env.ORBIT_BACKLOG_CLI, dir: process.env.ORBIT_BACKLOG_DIR };
  t.after(() => { for (const [key, value] of [['ORBIT_BACKLOG_CLI', old.cli], ['ORBIT_BACKLOG_DIR', old.dir]]) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
  process.env.ORBIT_BACKLOG_CLI = 'cli'; process.env.ORBIT_BACKLOG_DIR = 'tasks';
  let now = 1_000_000;
  const stamps = () => reuseStamps(main, { env: { ...env, ORBIT_BACKLOG_DIR: 'tasks' }, now: () => now });
  const count = () => { try { return read(calls).trim().split('\n').length; } catch { return 0; } };
  const worktrees = [{ path: wt, branch: 'feat/t-1', tasks: ['T-1'] }];
  const marks = async (s) => (await gatherMarks(worktrees, scratch, null, { stamps: s })).marks['T-1']?.criteria[0].done;

  // The ledger's four queries and the worktree's one run once, then are kept.
  const first = await loadLedger(main, scratch, { stamps: await stamps() }); assert.equal(first.readAt, undefined); assert.equal(count(), 4);
  assert.equal(await marks(await stamps()), false); assert.equal(count(), 5);
  now += 20_000;
  const second = await loadLedger(main, scratch, { stamps: await stamps() }); assert.equal(count(), 5); assert.equal(second.readAt, 1_000_000, 'a kept answer says when it was read');
  assert.deepEqual(second.rows, first.rows); assert.equal(await marks(await stamps()), false); assert.equal(count(), 5);
  // An action reads the backlog itself: authoritative, or with no stamps at all.
  await loadLedger(main, scratch, { authoritative: true, stamps: await stamps() }); assert.equal(count(), 9);
  await loadLedger(main, scratch); assert.equal(count(), 13); assert.equal(await marks(null), false); assert.equal(count(), 14);
  // A file written in the worktree's backlog folder is read at once: that worktree's query runs, the ledger's do not.
  writeFileSync(join(wt, 'tasks', 't-1'), 'true');
  assert.equal(await marks(await stamps()), true); assert.equal(count(), 15);
  await loadLedger(main, scratch, { stamps: await stamps() }); assert.equal(count(), 15);
  // A commit anywhere moves a branch, which every answer was read under.
  git('-C', wt, 'commit', '-q', '-am', 'mark'); await loadLedger(main, scratch, { stamps: await stamps() }); assert.equal(count(), 19);
  assert.equal(await marks(await stamps()), true); assert.equal(count(), 20);
  // An adapter may read what Orbit cannot stamp, so a kept answer also expires.
  now += QUERY_MAX_AGE_MS; assert.equal(await marks(await stamps()), true); assert.equal(count(), 21);
  // A failure is never kept, and a folder that is no worktree is never reused.
  writeFileSync(join(main, 'cli'), '#!/bin/sh\nexit 9\n', { mode: 0o755 }); now += QUERY_MAX_AGE_MS;
  await assert.rejects(loadLedger(main, scratch, { stamps: await stamps() }), /failed/);
  assert.equal((await stamps()).of(base), '');
  // The stamps are read from Git's files: the menu takes them on every rebuild, so they start no process. A commit
  // and a commit over packed refs each change them, and a repository whose refs are not files is asked through Git.
  const path = process.env.PATH; t.after(() => { process.env.PATH = path; });   // path-allow: the test process's own PATH, put back
  process.env.PATH = scratch;
  const before = await stamps().finally(() => { process.env.PATH = path; });
  assert.ok(before.of(main) && before.of(wt), 'read with no git on PATH'); assert.notEqual(before.of(main), before.of(wt));
  git('-C', wt, 'commit', '-q', '--allow-empty', '-m', 'more'); const moved = await stamps();
  assert.notEqual(moved.of(wt), before.of(wt)); assert.notEqual(moved.of(main), before.of(main));
  git('-C', main, 'pack-refs', '--all'); git('-C', wt, 'commit', '-q', '--allow-empty', '-m', 'packed'); const packed = (await stamps()).of(wt);
  assert.notEqual(packed, moved.of(wt), 'a commit over packed refs');
  git('-C', wt, 'switch', '-q', '--detach'); const detached = (await stamps()).of(wt); assert.ok(detached); assert.notEqual(detached, packed);
  const table = join(base, 'table'), tableStamps = () => reuseStamps(table, { env: { ...env, ORBIT_BACKLOG_DIR: 'tasks' } });
  // a Git older than 2.45 has no reftable to make one with
  if (spawnExited('git', ['init', '-q', '--ref-format=reftable', '-b', 'staging', table], { env, encoding: 'utf8' }).status === 0) { hermeticGit(table);
    git('-C', table, 'commit', '-q', '--allow-empty', '-m', 'first');
    assert.equal((await stamps()).of(table), '', 'another repository\'s checkout');
    const first = (await tableStamps()).of(table); assert.ok(first);
    git('-C', table, 'commit', '-q', '--allow-empty', '-m', 'second'); assert.notEqual((await tableStamps()).of(table), first);
  }
  assert.match(read(join(OPS, 'backlog.zsh')), /_backlog_pane\(\) \{[\s\S]*?rows --refresh --reuse[\s\S]*?_backlog_live "\$bc" --no-stranded --reuse/, 'the menu pane reuses');
  assert.doesNotMatch(read(join(OPS, 'backlog.zsh')).split('_backlog_pane() {')[0], /--reuse/, 'dispatch and the BACKLOG view do not');
});

test('dispatch review does not present a gate refusal as Orbit deciding', async () => {
  const { dispatchRouteLabel } = await import('../ops/backlog_view.mjs');
  for (const label of ['unavailable: Codex G1 inconclusive', 'recommendation unavailable', '']) {
    assert.equal(dispatchRouteLabel(label), 'Codex, the standard headless route');
  }
  assert.equal(dispatchRouteLabel('gpt-6-astra · high'), 'Orbit decides: gpt-6-astra · high');
});

// EN-MWLIA25VT8YS: BACKLOG's Ready lens marks rows and dispatches them from one review, the operator's own dispatch
// under the shared admission, never a drain.
test('marked ready tasks dispatch from one review and respect the ceiling', async (t) => {
  const { dispatchReview } = await import('../ops/backlog_view.mjs');
  const live = parseLive('');   // an agent scan that found nobody: the guard refuses without one
  const ready = lensMembers(LEDGER, live).ready.map((e) => e.id);
  assert.ok(ready.includes('T-RDY0PLAN0001') && ready.includes('T-RDY0IMPL0001'), 'two Ready rows in the fixture');
  const route = (id) => `Orbit decides: route for ${id}`;
  // The ceiling splits what starts now from what waits; a task outside Ready and one readiness refuses are named.
  const review = dispatchReview(['T-RDY0PLAN0001', 'T-RDY0IMPL0001', 'T-INPROGRESS01', 'T-RDY0ASSESS01'], { ledger: LEDGER, live, route, ceiling: 2, liveRuns: 1, width: 120,
    ready: (row) => (row.id === 'T-RDY0ASSESS01' ? { ready: false, reasons: ['no acceptance criteria'] } : { ready: true, reasons: [] }) });
  assert.deepEqual(review.start.map((e) => e.id), ['T-RDY0PLAN0001'], 'one slot is left under a ceiling of 2 with 1 live');
  assert.deepEqual(review.wait.map((e) => e.id), ['T-RDY0IMPL0001']);
  assert.deepEqual(review.refused.map((e) => [e.id, e.why]), [['T-INPROGRESS01', 'not in Ready to dispatch'], ['T-RDY0ASSESS01', 'not ready: no acceptance criteria']]);
  const text = plain(review.text);
  assert.match(text, /^DISPATCH 1 TASK · headless$/m);
  assert.match(text, /● 1 start now · ceiling 2 workers, 1 live/);
  assert.match(text, /● T-RDY0PLAN0001 {2}task T-RDY0PLAN0001 {2}· Orbit decides: route for T-RDY0PLAN0001/);
  assert.match(text, /⏸ 1 wait for a slot: not launched now; they stay marked/);
  assert.match(text, /✗ 2 refused tasks, never launched/);
  assert.match(text, /your own dispatch, not a drain/);
  // No ceiling: everything accepted starts; a full ceiling: nothing starts, everything waits.
  assert.equal(dispatchReview(['T-RDY0PLAN0001', 'T-RDY0IMPL0001'], { ledger: LEDGER, live, route }).start.length, 2);
  assert.match(dispatchReview(['T-RDY0PLAN0001'], { ledger: LEDGER, route }).refused[0].why, /live agent scan is unavailable/, 'no scan, no dispatch');
  const full = dispatchReview(['T-RDY0PLAN0001'], { ledger: LEDGER, live, route, ceiling: 2, liveRuns: 2 });
  assert.deepEqual([full.start.length, full.wait.length], [0, 1]);

  // The zsh side: one review, then only what starts now goes to the headless path, named to the shared admission;
  // Escape (the review's cancel) launches nothing.
  // A task that passes readiness (its kind's required tags each have a real check), one that does not, one in flight.
  const docsRow = row('T-RDY0DOCS0001', 'TODO', 'agent', 'implement', 'docs task', { kind: 'docs', acceptance_criteria: [
    { id: 'AC1', covers: 'docs-accurate', text: 'the doc says it', check: { command: "grep -q 'x' docs/X.md", expected_exit: 0 } },
    { id: 'AC2', covers: 'suite-green', text: 'the suite passes', check: { command: 'npm test', expected_exit: 0 } }] });
  const rows = [docsRow, ROWS.find((r) => r.id === 'T-RDY0IMPL0001'), ROWS.find((r) => r.id === 'T-INPROGRESS01')];
  const fx = backlogZshFixture(t, { ledger: { rows, actionable: rows.map((r) => r.id), blockers: [], unblockers: [] } });
  const c = join(fx.base, 'cache'); mkdirSync(c, { recursive: true });
  writeFileSync(join(c, 'live.json'), JSON.stringify(live));   // the view's own scan, as the BACKLOG cache holds it
  const stubs = [
    `_task_headless() { print -r -- "headless $1 $2 $5 by=$ORBIT_ADMISSION_BY ceiling=\${ORBIT_ADMISSION_CEILING:-none}" >> ${JSON.stringify(join(fx.base, 'launches'))}; }`,
  ].join('\n');
  const go = (confirm) => fx.run(`${stubs}\n_backlog_dispatch_confirm() { ${confirm}; }\n_backlog_dispatch_marked ${JSON.stringify(c)} T-RDY0DOCS0001 T-RDY0IMPL0001 T-INPROGRESS01`);
  let r = go(':');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Nothing dispatched\./);
  assert.equal(existsSync(join(fx.base, 'launches')), false, 'escape launches nothing');
  assert.match(plain(read(join(c, 'dispatch.review'))), /DISPATCH 1 TASK[\s\S]*✗ T-RDY0IMPL0001 {2}not ready: the row supplies no acceptance_criteria[\s\S]*✗ T-INPROGRESS01 {2}not in Ready to dispatch/, 'the review was built first');
  r = go('print dispatch');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /BACKLOG: 1 dispatched/);
  assert.deepEqual(read(join(fx.base, 'launches')).trim().split('\n'), ['headless T-RDY0DOCS0001 codex decide by=backlog ceiling=none'], 'only the Ready task, through the chooser\'s headless path, named to the admission');

  // The view's bindings: marks only in Ready; ctrl-d (a chord: typed letters filter) dispatches only with marks, else
  // keeps fzf's delete-char/eof; the footer counts.
  const select = read(join(OPS, 'backlog.zsh')).match(/^_task_select\(\) \{[\s\S]*?^\}$/m)[0];
  assert.match(select, /ops_fzf --title backlog --prompt task --mode multi/);
  assert.match(select, /tab:transform:\[ \\"\\\$\(cat \$\{\(q\)c\}\/lens\)\\" = ready \] && echo toggle\+down \|\| \$view lens/);
  assert.match(select, /ctrl-a:transform:.*= ready \] && echo select-all \|\| echo beginning-of-line/);
  assert.match(select, /left-click:transform:.*= ready \] && echo toggle \|\| :/);
  assert.match(select, /ctrl-d:transform:.*= ready \] && \[ \\"\\\$FZF_SELECT_COUNT\\" -gt 0 \] && echo \\"execute\(\$src; _backlog_dispatch_marked \$\{\(q\)c\} \{\+1\}\)\+clear-selection\\" \|\| echo delete-char\/eof/);
  assert.doesNotMatch(select, /--bind="d:/, 'no bare d: typing filters');
  assert.match(select, /multi:transform-footer:.*marked · ctrl-d dispatches/);
});


// Restore the real readers hidden by zshFixture, while keeping every machine probe in the fixture.
const realConsequentialReads = `source ${JSON.stringify(join(OPS, 'agents.zsh'))}
_agent_holds() { return 0; }
_agent_jobs() { return 0; }
_wt_signal() { return 1; }
_ops_merged_refresh() { return 0; }`;

function rootsReader(fx, rc) {
  const file = join(fx.base, 'bin', 'node');
  writeFileSync(file, `#!/bin/sh
case "$1:$2" in
  */agent_holds.mjs:--roots) echo 'roots-marker: process query unavailable' >&2; exit ${rc} ;;
esac
exec "${process.execPath}" "$@"
`);
  chmodSync(file, 0o755);
  writeFileSync(join(fx.base, 'bin', 'claude'), '#!/bin/sh\necho "[]"\n');
}

test('a failed roots read names its cause', { skip: NO_ZSH }, async (t) => {
  const fx = zshFixture(t), wt = join(fx.base, 'linked');
  assert.equal(spawnExited('git', ['-C', fx.main, 'worktree', 'add', '-q', '-b', 'fix/roots', wt], { env: fx.env }).status, 0);
  rootsReader(fx, 6);
  for (const command of [`_agent_guard codex ${JSON.stringify(wt)}`, '_wt_clean --summary']) {
    await t.test(command, () => {
      const failed = fx.run(`${realConsequentialReads}\n${command}`);
      assert.notEqual(failed.status, 0, failed.stderr + failed.stdout);
      assert.match(failed.stderr, /roots-marker: process query unavailable/);
      if (command.startsWith('_wt_clean')) assert.match(failed.stderr, /cleanup refused: live-agent checks failed/);
    });
  }
  const main = fx.run(`${realConsequentialReads}\n_agent_guard codex "$ORBIT_MAIN"`);
  assert.equal(main.status, 0, main.stderr);
  assert.match(main.stdout + main.stderr, /note:.*cannot verify/);
  assert.match(main.stderr, /roots-marker/);
  const shared = fx.run(`${realConsequentialReads}\nAGENT_SHARE=1 _agent_guard codex ${JSON.stringify(wt)}`);
  assert.equal(shared.status, 0, shared.stderr);
  assert.equal(shared.stderr + shared.stdout, '');
  for (const command of ['_wt_rows', `_wt_preview ${JSON.stringify(wt)}`]) {
    const display = fx.run(`${realConsequentialReads}\n${command}`);
    assert.equal(display.status, 0, display.stderr);
    assert.match(display.stderr, /roots-marker/);
    assert.ok(display.stdout.includes(wt), display.stdout);
  }
  const roots = fx.run(`${realConsequentialReads}\n_agent_roots`);
  assert.equal(roots.status, 6, roots.stderr);
  rootsReader(fx, 0);
  for (const command of [`_agent_guard codex ${JSON.stringify(wt)}`, '_wt_clean --summary']) {
    const clean = fx.run(`${realConsequentialReads}\n${command}`);
    assert.equal(clean.status, 0, clean.stderr + clean.stdout);
    assert.equal(clean.stderr, '', 'a successful read hides its warnings');
  }
});

test('a dispatch whose backlog list cannot be read says why', { skip: NO_ZSH }, async (t) => {
  const fx = zshFixture(t);
  writeFileSync(join(fx.main, 'scripts', 'backlog.sh'), '#!/bin/sh\necho first-line >&2\necho backlog-marker: storage unavailable >&2\nexit 1\n');
  const setup = `_task_select() { print 'T-RDY0IMPL0001\tfree'; }
_backlog_guard() { print 'dispatch'; }
_main_sync() { return 0; }
_bg_wt() { print -u2 unexpected-cut; return 1; }`;
  for (const command of ['_task_pick claude', '_task_headless T-RDY0IMPL0001 codex']) {
    await t.test(command, () => {
      const r = fx.run(`${setup}\n${command}`, { ORBIT_ADMISSION_BY: 'test' });
      assert.notEqual(r.status, 0, r.stderr + r.stdout);
      assert.match(r.stderr + r.stdout, /T-RDY0IMPL0001 not dispatched: cannot read the backlog: backlog-marker: storage unavailable/);
      assert.doesNotMatch(r.stderr + r.stdout, /first-line|unexpected-cut/);
      assert.equal(existsSync(join(fx.main, '.claude', 'worktrees')), false);
      assert.deepEqual(fx.calls('claude'), []);
    });
  }
  const show = fx.run('wt T-RDY0IMPL0001');
  assert.equal(show.status, 1);
  assert.match(show.stderr, /not found in the backlog: backlog-marker: storage unavailable/);
});

test('background sessions preserve either failed pipe status and hide successful warnings', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t), claude = join(fx.base, 'bin', 'claude');
  rootsReader(fx, 0);
  // Valid JSON on a failed producer ensures the parser cannot supply the failure status for it.
  writeFileSync(claude, '#!/bin/sh\necho "[]"\necho sessions-marker: unavailable >&2\nexit 8\n');
  const failed = fx.run(`${realConsequentialReads}\n_bg_sessions`);
  assert.notEqual(failed.status, 0);
  assert.match(failed.stderr, /sessions-marker: unavailable/);
  const probe = fx.run(`${realConsequentialReads}\n_wt_clean --summary`);
  assert.notEqual(probe.status, 0);
  assert.match(probe.stderr, /sessions-marker[^]*cleanup refused: live-agent checks failed/);
  writeFileSync(claude, `#!/bin/sh\necho '[{"kind":"background","pid":77,"id":"session","state":"idle"}]'\necho sessions-warning >&2\n`);
  const clean = fx.run(`${realConsequentialReads}\n_bg_sessions`);
  assert.equal(clean.status, 0, clean.stderr);
  assert.equal(clean.stdout, '77\tsession\tidle\t\t\n', 'preserve the empty cwd and conversation ID');
  assert.equal(clean.stderr, '');
  const python = join(fx.base, 'bin', 'python3');
  writeFileSync(python, '#!/bin/sh\ncat >/dev/null\necho parser-marker: unavailable >&2\nexit 9\n');
  chmodSync(python, 0o755);
  try {
    const parser = fx.run(`${realConsequentialReads}\n_bg_sessions`);
    assert.equal(parser.status, 9, parser.stderr);
    assert.match(parser.stderr, /parser-marker: unavailable/);
  } finally {
    // The fixture's teardown uses python; restore the PATH before it runs.
    rmSync(python);
  }
});


test('an unreadable commit log refuses taking and keeps cleanup; empty successful logs stay quiet', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t), wt = join(fx.base, 'linked'), stub = join(fx.base, 'bin', 'git');
  assert.equal(spawnExited('git', ['-C', fx.main, 'worktree', 'add', '-q', '-b', 'fix/commits', wt], { env: fx.env }).status, 0);
  const git = spawnExited('sh', ['-c', 'command -v git'], { env: fx.env, encoding: 'utf8' }).stdout.trim();
  writeFileSync(stub, `#!/bin/sh
if [ "$1" = -C ] && [ "$2" = "${wt}" ] && [ "$3" = log ]; then
  echo 'commits-marker: missing base ref' >&2
  exit 7
fi
exec "${git}" "$@"
`);
  chmodSync(stub, 0o755);
  const take = fx.run(`_wt_take ${JSON.stringify(wt)} --check`);
  assert.equal(take.status, 1, take.stderr);
  assert.match(take.stderr, /commits-marker: missing base ref[^]*not dispatched: cannot read its commits/);
  const clean = fx.run('_wt_clean -n');
  assert.equal(clean.status, 0, clean.stderr + clean.stdout);
  assert.match(clean.stderr, /commits-marker: missing base ref/);
  assert.match(plain(clean.stdout), /keep: .*cannot read its commits/);
  assert.match(plain(clean.stdout), /would remove 0 · kept 1/);
  assert.ok(existsSync(wt));
  // This successful log is empty; grep's no-match status must not turn it into a failed read.
  writeFileSync(stub, readFileSync(stub, 'utf8').replace('exit 7', 'exit 0'));
  const empty = fx.run(`_wt_tasks ${JSON.stringify(wt)} fix/commits`);
  assert.equal(empty.status, 0, empty.stderr);
  assert.equal(empty.stdout.trim(), '');
  assert.equal(empty.stderr, '');
});

test('backlog reads keep successful JSON quiet and retain a plain missing-task refusal', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t), cli = join(fx.main, 'scripts', 'backlog.sh');
  writeFileSync(cli, `#!/bin/sh\necho backlog-warning >&2\necho '{"ok":true,"data":[]}'\n`);
  const clean = fx.run('_task_backlog_read failed list --json');
  assert.equal(clean.status, 0, clean.stderr);
  assert.deepEqual(JSON.parse(clean.stdout), { ok: true, data: [] });
  assert.equal(clean.stderr, '');
  writeFileSync(cli, '#!/bin/sh\nexit 1\n');
  const missing = fx.run('wt T-RDY0IMPL0001');
  assert.equal(missing.status, 1);
  assert.equal(missing.stderr.trim(), 'wt: T-RDY0IMPL0001 not found in the backlog');
});

test('BACKLOG shows a failed lane on its task', async t => {
  const { laneOutcomes } = await import('../lib/lane-outcomes.mjs');
  const state = mkdtempSync(join(tmpdir(), 'backlog-lanes-'));
  t.after(() => rmSync(state, { recursive: true, force: true }));
  const tasks = ['T-RDY0IMPL0001', 'T-RDY0IMPL0002', 'T-INPROGRESS03'];
  for (const [i, task] of tasks.entries()) {
    const dir = join(state, 'dispatch', `run-${i}`); mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'run.json'), JSON.stringify({ id: `run-${i}`, task, worktree: `/fixture/wt-${i}`, started: '2026-11-01T12:00:00Z' }));
    if (i) writeFileSync(join(dir, 'exit.json'), JSON.stringify({ code: i === 1 ? null : 0, signal: i === 1 ? 'SIGTERM' : null, ended: '2026-11-01T13:00:00Z' }));
  }
  const drain = join(state, 'drain/active'); mkdirSync(drain, { recursive: true });
  writeFileSync(join(drain, 'drain.json'), JSON.stringify({ state: 'running' }));
  writeFileSync(join(drain, 'attempts.jsonl'), JSON.stringify({ task: tasks[1], run: 'run-1', attempt: 1, at: '2026-11-01T12:00:00Z', outcome: 'ended', exit_code: 1 }) + '\n');
  const trees = tasks.map((task, i) => ({ path: `/fixture/wt-${i}`, branch: `feat/${task.toLowerCase()}`, tasks: [task], dirty: 2, unpushed: 1 }));
  const lanes = laneOutcomes({ state, worktrees: trees, tasks: ROWS, probe: () => null });
  assert.equal(lanes.length, 3, 'an active drain does not hide or double-count its failed attempt');
  const live = { ...parseLive(''), worktrees: trees, lanes };
  const before = JSON.stringify(live);
  const members = lensMembers(LEDGER, live);
  assert.deepEqual(tasks.map(id => inFlightTag(id, live).lane.verdict), ['crashed', 'failed', 'unlanded']);
  for (const id of tasks) {
    const entry = members.flight.find(r => r.id === id);
    assert.ok(entry, id);
    assert.match(plain(viewRow(entry, 'flight')), /lane: (crashed|failed|unlanded)/);
    assert.doesNotMatch(plain(viewRow(entry, 'flight')).split('\t')[2], /📁/);
    assert.match(plain(viewRow(members.all.find(r => r.id === id), 'all')), /lane:/);
    assert.ok(!members.ready.some(r => r.id === id), 'failed work is continued, never handed out twice');
    const detail = plain(fullText(ROWS.find(r => r.id === id), LEDGER, 500, live));
    for (const text of ['run run-', 'ended', 'dirty 2', 'unpushed 1', 'ctrl-o resumes', '/fixture/wt-']) assert.ok(detail.includes(text), text);
  }
  assert.match(plain(fullText(ROWS.find(r => r.id === tasks[1]), LEDGER, 500, live)), /signal SIGTERM/);
  assert.deepEqual(guard(tasks[0], LEDGER, live), { action: 'continue', why: 'lane: crashed', where: '/fixture/wt-0' });
  assert.deepEqual(JSON.parse(Buffer.from(laneResumeTarget(tasks[0], live), 'base64url')), { path: '/fixture/wt-0' });
  assert.equal(JSON.stringify(live), before, 'the fixture rows are not mutated');
  const cleared = { ...live, lanes: laneOutcomes({ state, worktrees: trees, tasks: ROWS.map(r => ({ ...r, status: 'DONE' })), probe: () => null }) };
  assert.equal(inFlightTag(tasks[0], cleared).kind, 'worktree');
  assert.equal(laneResumeTarget(tasks[0], cleared), '');
  assert.doesNotMatch(plain(fullText(ROWS.find(r => r.id === tasks[0]), LEDGER, 500, cleared)), /lane:/);
});

test('failed lane resume reuses the guarded worktree chooser and retains stranded resume', { skip: NO_ZSH }, t => {
  const fx = repoFixture(t), id = 'T-INPROGRESS03';
  writeFileSync(join(fx.cache, 'live.json'), JSON.stringify({ lanes: [{ task: id, verdict: 'failed', needs_operator: true, worktree: fx.main }] }));
  const resume = body(BACKLOG, '_backlog_resume');
  assert.match(resume, /_wt_view_action "\$action" "\$target"/);
  assert.match(resume, /_wt_resume "\$id"/);
  const setup = `_backlog_resume() {\n${resume}\n}\n_wt_view_action() { print -r -- "$1 $2"; }\n_wt_resume() { print -r -- "stranded $*"; }`;
  for (const [fresh, action] of [['', 'resume'], ['--fresh', 'fresh']]) {
    const r = spawnExited('zsh', ['-f', '-c', `${setup}\n_backlog_resume "$1" "$2" "$3"`, 'zsh', fx.cache, id, fresh], {
      encoding: 'utf8', env: { ...fx.env, OPS_DIR: OPS, ORBIT_MAIN: fx.main },
    });
    assert.equal(r.status, 0, r.stderr);
    const [actual, token] = r.stdout.trim().split(' ');
    assert.equal(actual, action);
    assert.deepEqual(JSON.parse(Buffer.from(token, 'base64url')), { path: fx.main });
  }
  writeFileSync(join(fx.cache, 'live.json'), JSON.stringify({ lanes: [] }));
  const r = spawnExited('zsh', ['-f', '-c', `${setup}\n_backlog_resume "$1" "$2" --fresh`, 'zsh', fx.cache, id], {
    encoding: 'utf8', env: { ...fx.env, OPS_DIR: OPS, ORBIT_MAIN: fx.main },
  });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, `stranded ${id} --fresh\n`);
});


test('WONTFIX closure parity: hand-out accepts only tagged terminal members and keeps other holds', () => {
  const ordinary = { id: 'EN-TEST00000001', type: 'EN', kind: 'docs', status: 'TODO', owner: 'agent', depends_on: ['BF-TEST00000002'] };
  const closure = { ...ordinary, tags: ['initiative-closure'] };
  assert.equal(defaultHandOut(closure, { statusOf: () => 'WONTFIX' }).free, true);
  assert.deepEqual(defaultHandOut(ordinary, { statusOf: () => 'WONTFIX' }).reasons.map(r => r.code), ['unmet_dependencies']);
  for (const task of [ordinary, closure]) {
    assert.equal(defaultHandOut(task, { statusOf: () => 'DONE' }).free, true);
    const missing = defaultHandOut(task, { statusOf: () => null });
    assert.deepEqual(missing.reasons, [{ code: 'unmet_dependencies', detail: 'BF-TEST00000002 not found' }]);
  }
  for (const [extra, code] of [[{ status: 'BLOCKED' }, 'blocked'], [{ status: 'DEFERRED' }, 'deferred'], [{ owner: 'operator' }, 'owned_by_operator'], [{ status: 'IN_PROGRESS' }, 'in_progress'], [{ status: 'IN_REVIEW' }, 'in_review']]) {
    assert.deepEqual(defaultHandOut({ ...closure, ...extra }, { statusOf: () => 'WONTFIX' }).reasons.map(r => r.code), [code]);
  }
  assert.deepEqual(defaultHandOut(closure, { statusOf: () => 'WONTFIX', holds: ['other lane'] }).reasons.map(r => r.code), ['held']);
});


test('WONTFIX closure parity: backlog projections, Ready/Blocked, map and preview agree', t => {
  const ordinary = rowOf({ id: 'EN-TEST00000001', type: 'EN', kind: 'docs', status: 'TODO', depends_on: ['BF-TEST00000002'] }, '', 'ordinary.md');
  const closure = rowOf({ ...ordinary, id: 'EN-TEST00000003', tags: ['initiative-closure'] }, '', 'closure.md');
  const waiter = rowOf({ ...ordinary, id: 'EN-TEST00000004', depends_on: [ordinary.id, closure.id] }, '', 'waiter.md');
  const terminal = rowOf({ id: 'BF-TEST00000002', status: 'WONTFIX' }, '', 'member.md');
  const ledger = projectRows([ordinary, closure, waiter, terminal]);
  assert.deepEqual(ledger.actionable, [closure.id]);
  assert.deepEqual(ledger.blockers.map(r => r.id), [ordinary.id, waiter.id]);
  const lenses = lensMembers(ledger);
  assert.deepEqual(lenses.ready.map(r => r.id), [closure.id]);
  assert.deepEqual(lenses.blocked.map(r => r.id), [ordinary.id, waiter.id]);
  const map = blockerMap(ledger.rows, { statusOf: id => id === terminal.id ? terminal.status : 'TODO' });
  assert.deepEqual(map.blockers.find(r => r.id === closure.id).waits_on, []);
  assert.equal(map.blockers.find(r => r.id === closure.id).state, 'ready');
  assert.deepEqual(map.blockers.find(r => r.id === ordinary.id).waits_on, [terminal.id]);
  assert.ok(!previewText(closure, ledger).includes(terminal.id));
  const missing = projectRows([ordinary, closure]);
  assert.deepEqual(missing.actionable, []);
  assert.ok(missing.blockers.every(b => b.reasons[0].edges[0].state === 'unknown'));
  assert.deepEqual(lensMembers(missing).ready, []);
  useHandOut(() => ({ free: false, reasons: [{ code: 'adapter_refusal', detail: 'project hold' }] }));
  t.after(() => useHandOut(null));
  assert.deepEqual(lensMembers(ledger).ready, []);
});


test('a second ledger read in one process sees every change to the task files', t => {
  const p = project(t), dir = p.b.dir;
  const file = n => join(dir, `t-cache000000${n}.md`);
  const text = (n, status = 'TODO', done = false) => `---
id: T-CACHE000000${n}
title: Cached task ${n}
status: ${status}
acceptance_criteria:
  - id: AC1
    text: A nested criterion
    done: ${done}
route: {class: ops, detail: Original}
---
Body ${n}
`;
  for (const n of [1, 2, 3, 4, 6]) writeFileSync(file(n), text(n));
  // Explicit subsecond mtimes, independent of test timing and filesystem write cadence.
  const second = Math.floor(Date.now() / 1000) - 10;
  utimesSync(file(1), second + 0.1, second + 0.1);
  const first = ledger(p.b), snapshot = structuredClone(first.all);
  writeFileSync(file(1), text(1, 'DONE'));
  utimesSync(file(1), second + 0.2, second + 0.2);
  assert.equal(Buffer.byteLength(text(1)), Buffer.byteLength(text(1, 'DONE')));
  assert.equal(Math.floor(Number(statSync(file(1)).mtimeMs) / 1000), second);
  writeFileSync(file(2), text(2, 'TODO', true));
  mkdirSync(join(dir, 'archive'));
  renameSync(file(3), join(dir, 'archive', 't-cache0000003.md'));
  rmSync(file(4));
  writeFileSync(file(5), text(5));
  const secondRead = ledger({ ...p.b }); // backlogOf constructs a new descriptor on every drain tick.
  const fresh = spawnExited(process.execPath, ['--input-type=module', '-e', `
    import { ledger } from ${JSON.stringify(pathToFileURL(join(OPS, 'backlog_cli.mjs')).href)};
    console.log(JSON.stringify(ledger(${JSON.stringify(p.b)}).all));
  `], { env: p.env, encoding: 'utf8' });
  assert.equal(fresh.status, 0, fresh.stderr);
  assert.deepEqual(secondRead.all, JSON.parse(fresh.stdout));
  assert.deepEqual(first.all, snapshot, 'refresh leaves earlier rows intact');
  const byId = new Map(secondRead.all.map(r => [r.id, r]));
  assert.equal(byId.get('T-CACHE0000001').status, 'DONE');
  assert.equal(byId.get('T-CACHE0000002').acceptance_criteria[0].done, true);
  assert.equal(byId.get('T-CACHE0000003').archived, true);
  assert.equal(byId.has('T-CACHE0000004'), false);
  assert.equal(byId.has('T-CACHE0000005'), true);
  // Even unchanged records must not share mutable nested data with the cache or earlier reads.
  byId.get('T-CACHE0000006').acceptance_criteria[0].done = true;
  byId.get('T-CACHE0000006').route.detail = 'Caller mutation';
  assert.equal(first.all.find(r => r.id === 'T-CACHE0000006').route.detail, 'Original');
  const raw = readTasks(p.b).find(r => r.fm.id === 'T-CACHE0000006');
  assert.equal(raw.fm.acceptance_criteria[0].done, false);
  raw.fm.route.detail = 'Raw caller mutation';
  assert.equal(ledger(p.b).all.find(r => r.id === raw.fm.id).route.detail, 'Original');
});

test('ledger checks coarse timestamps, inode replacements, archive subfolders and malformed edits', t => {
  const p = project(t), file = join(p.b.dir, 't-cache0000001.md');
  const content = status => `---\nid: T-CACHE0000001\ntitle: Cached\nstatus: ${status}\n---\n`;
  const second = Math.floor(Date.now() / 1000) - 10;
  writeFileSync(file, content('TODO'));
  utimesSync(file, second, second);
  assert.equal(ledger(p.b).all[0].status, 'TODO');
  writeFileSync(file, content('DONE'));
  utimesSync(file, second, second);
  assert.equal(ledger(p.b).all[0].status, 'DONE');
  const replacement = join(p.b.dir, 'replacement');
  writeFileSync(replacement, content('TODO'));
  utimesSync(replacement, second, second);
  renameSync(replacement, file);
  assert.equal(ledger(p.b).all[0].status, 'TODO');
  const folder = join(p.b.dir, 'archive', 'month');
  mkdirSync(folder, { recursive: true });
  renameSync(file, join(folder, 't-cache0000001.md'));
  assert.equal(ledger(p.b).all[0].archived, true);
  writeFileSync(join(folder, 't-cache0000001.md'), 'not front matter');
  assert.deepEqual(ledger(p.b).all, []);
  rmSync(join(p.b.dir, 'archive'), { recursive: true });
  assert.deepEqual(ledger(p.b).all, []);
  writeFileSync(file, content('DONE'));
  assert.equal(ledger(p.b).all[0].status, 'DONE');
});


test('unchanged ledger ticks reuse task parses without reading task bytes', t => {
  const p = project(t), file = join(p.b.dir, 't-cache0000001.md');
  writeFileSync(file, '---\nid: T-CACHE0000001\ntitle: Cached\nstatus: TODO\n---\n');
  const second = Math.floor(Date.now() / 1000) - 10;
  utimesSync(file, second + 0.1, second + 0.1);
  const r = spawnExited(process.execPath, ['--input-type=module', '-e', `
    import fs from 'node:fs';
    import { syncBuiltinESMExports } from 'node:module';
    import { ledger } from ${JSON.stringify(pathToFileURL(join(OPS, 'backlog_cli.mjs')).href)};
    const original = fs.readFileSync;
    let reads = 0;
    fs.readFileSync = function(path, ...args) {
      if (String(path) === ${JSON.stringify(file)}) reads++;
      return original.call(this, path, ...args);
    };
    syncBuiltinESMExports();
    const b = ${JSON.stringify(p.b)};
    ledger(b);
    const first = reads;
    for (let i = 0; i < 5; i++) ledger({ ...b });
    console.log(JSON.stringify({ first, later: reads - first }));
  `], { env: p.env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), { first: 1, later: 0 });
});


test('cached task copies preserve YAML aliases, cycles and explicit collection tags', t => {
  const p = project(t), file = join(p.b.dir, 't-cache0000001.md');
  const content = `---
id: T-CACHE0000001
title: Cached
status: TODO
route: &route {class: ops, detail: Original}
other: *route
cycle: &cycle {self: *cycle}
set: !!set {one: null, two: null}
map: !!omap [{one: 1}, {two: 2}]
binary: !!binary YWJj
---
`;
  writeFileSync(file, content);
  const first = readTasks(p.b)[0], next = readTasks(p.b)[0];
  assert.deepEqual(next, first);
  assert.deepEqual(next.fm, parseTask(content).fm, 'copies retain the types a fresh parse returns');
  assert.equal(next.fm.route, next.fm.other);
  assert.equal(next.fm.cycle, next.fm.cycle.self);
  assert.notEqual(first.fm.route, next.fm.route);
  assert.ok(next.fm.set instanceof Set);
  assert.ok(next.fm.map instanceof Map);
  next.fm.set.add('three');
  next.fm.map.set('one', 3);
  next.fm.binary[0] = 0;
  assert.equal(first.fm.set.has('three'), false);
  assert.equal(first.fm.map.get('one'), 1);
  assert.equal(first.fm.binary[0], 97);
});

for (const [name, builtin, enabled, failure, starts] of [
  ['custom backlog adapter', 0, true, false, false],
  ['disabled liveIndex', 1, false, false, false],
  ['enabled built-in backlog', 1, true, false, true],
  ['default built-in backlog', 1, undefined, false, true],
  ['failed enabled subscriber', 1, true, true, true],
]) test(`BF-MX8JTYFOVSQV: ${name} subscription`, t => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-backlog-subscribe-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const cache = join(base, 'cache'); mkdirSync(cache);
  assert.equal(spawnExited('git', ['init', '-q', base], { env: withoutOrbitEnv() }).status, 0); hermeticGit(base);
  mkdirSync(join(base, 'ops'));
  writeFileSync(join(base, 'ops/backlog_cli.mjs'), '');
  adoptFixture(base, { extra: { backlog: { dir: 'backlog', cli: 'ops/backlog_cli.mjs', liveIndex: { enabled } } } });
  const script = `
    ORBIT_HOME=${JSON.stringify(ROOT)}
    OPS_DIR=${JSON.stringify(OPS)}
    ORBIT_BACKLOG_BUILTIN=${builtin}
    node() {
      if [[ $1 == "$OPS_DIR/backlog_view.mjs" ]]; then
        if [[ $2 == subscribe ]]; then
          print started > ${JSON.stringify(join(cache, 'started'))}
          ${failure ? 'print -u2 "subscription failed"; return 1' : 'return 0'}
        fi
        return 0
      fi
      command node "$@"
    }
    ${read(join(OPS, 'backlog.zsh')).match(/^_backlog_subscribe\(\) \{[\s\S]*?^\}/m)[0]}
    _backlog_subscribe ${JSON.stringify(cache)} ${JSON.stringify(base)}
  `;
  const r = spawnExited('zsh', ['-f', '-c', script], { env: withoutOrbitEnv(), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(existsSync(join(cache, 'started')), starts, 'only supported subscriptions start');
  if (!starts) assert.equal(existsSync(join(cache, 'subscriber.stderr')), false, 'skipped subscriptions open no output files');
  assert.equal(existsSync(join(cache, 'subscriber.error')), failure, 'only an actual subscriber failure publishes an error');
  if (failure) assert.match(read(join(cache, 'subscriber.error')), /subscription failed/);
});

for (const [name, builtin, enabled, failure, starts] of [
  ['disabled', 1, false, false, false],
  ['enabled', 1, true, false, true],
  ['default', 1, undefined, false, true],
  ['custom adapter', 0, true, false, false],
  ['failed subscriber', 1, true, true, true],
]) test(`disabled-liveIndex-menu-watcher: ${name}`, { skip: NO_ZSH }, t => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-menu-subscribe-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const cache = join(base, 'cache');
  mkdirSync(cache);
  mkdirSync(join(base, 'view'));
  symlinkSync(join(base, 'view'), join(cache, 'backlog'));
  adoptFixture(base, { extra: { backlog: { dir: 'backlog', cli: 'ops/backlog_cli.mjs', liveIndex: { enabled } } } });
  assert.equal(spawnExited('git', ['init', '-q', base], { env: withoutOrbitEnv() }).status, 0); hermeticGit(base);
  mkdirSync(join(base, 'ops'));
  writeFileSync(join(base, 'ops/backlog_cli.mjs'), '');
  const started = join(base, 'started');
  const r = spawnExited('zsh', ['-f', '-c', `
    ORBIT_HOME=${JSON.stringify(ROOT)}
    OPS_DIR=${JSON.stringify(OPS)}
    ORBIT_MAIN=${JSON.stringify(base)}
    ORBIT_BACKLOG_BUILTIN=${builtin}
    node() {
      if [[ $1 == "$OPS_DIR/backlog_view.mjs" && $2 == subscribe ]]; then
        print started > ${JSON.stringify(started)}
        return ${failure ? 23 : 0}
      fi
      command node "$@"
    }
    ${MENU.match(/^_ops_backlog_watch\(\) \{[\s\S]*?^\}/m)[0]}
    _ops_backlog_watch ${JSON.stringify(cache)}
  `], { env: withoutOrbitEnv(), encoding: 'utf8', timeout: 10000 });
  assert.equal(existsSync(started), starts, 'only enabled built-in subscriptions start');
  assert.equal(r.status, failure ? 23 : 0, r.stderr);
});
