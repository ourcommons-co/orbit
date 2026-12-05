#!/usr/bin/env node
// backlog_view.mjs: the Ops BACKLOG view (docs/OPS-MENU.md, "BACKLOG").
//
// One view with six lenses over the project's backlog CLI (backlog.cli in its Orbit config; the CLI
// contract is in docs/CONFIG.md), so rows already in flight and rows only you can do are told apart, and
// each says which live agent is on it:
//
//   ready    Ready to dispatch: TODO, every dependency DONE, owner agent or either, and free to hand out
//            (the adapter's handOut, else hand_out.mjs); implement rows first, then plan, assess_cause and
//            adjudicate. On Orbit's built-in backlog a row whose criteria readiness.mjs finds not ready stays,
//            tagged "draft (<codes>)" before its title
//   me       For me: owner the operator (backlog.operator) and actionable in the CLI's sense, grouped irreversible
//            routes (a row's route.class), then product routes, then decisions (resolve_intent rows and titles
//            starting "Decide"), then the other needs_operator rows, then ops routes, then plan and implement, then
//            the rest; within a group the row that unblocks the most open rows (the CLI's unblockers) first. A routed
//            row's line says its class (irreversible?, product?, ops?) before the title, in any lens
//   flight   In flight: IN_PROGRESS and IN_REVIEW, then TODO rows a live agent or worktree carries (dispatched)
//            or a live batch run will take (batch_claims.mjs), each tagged live agent (working, waiting on you,
//            done), worktree with no agent, batch run (its batch and unit), branch only, or none (a stale status),
//            and its criteria met ("2/5"), as its worktree's task file marks them
//   blocked  Blocked: BLOCKED rows with their blocked_reason, and rows waiting on unmet prerequisites, named,
//            each prerequisite already in flight marked so
//   map      Blocker map: every open row other open rows wait on, by the points clearing it frees and its effort,
//            major-easy first, a cycle's rows last, each tagged ready, blocked, cycle or in flight (backlog_map.mjs, from the list
//            rows alone, so any backlog CLI gets it); its preview is the map itself (backlog_map_render.mjs): the
//            cycle banners, the quadrant table and the selected blocker's group of the top-down flow, it marked ▶
//   all      All open: every open row, plus the tasks stranded on a branch that never landed (stranded_tasks.mjs)
//
// Read-only. The ledger comes from four read-only backlog CLI queries run side by side (list, list
// --actionable, blockers, unblockers); the live facts (which agent holds which worktree, which worktree or
// branch carries which task, the stranded tasks) come from agents.zsh's _backlog_live, and with them the
// in-flight marks: the scan runs the backlog CLI's list --json in each local worktree that holds a task, so a
// criterion the agent marked done there (backlog_cli.mjs ac, committed on its branch) shows here before anything
// is pushed. A failing CLI in one worktree leaves its rows on main's marks and stops nothing. Everything this writes
// goes to the view's cache folder, which the caller makes outside the repository; the only write the view can
// lead to is the dispatch it hands to the existing dispatch path (_task_pick).
//
//   node backlog_view.mjs rows  --repo <main> --cache <dir> [--lens <lens>|next|prev] [--refresh] [--actions]
//        a lens's rows ("<id><TAB><title><TAB><shown line>", also kept in <dir>/rows) and <dir>/header; with
//        --actions it prints the fzf actions that show both instead (a lens key's transform: drawn first, then shown).
//        Every draw (this, and live below) also writes every lens (<dir>/rows.<lens>, <dir>/header.<lens>), every
//        row's preview at the pane's width (<dir>/preview.<id>; <dir>/map.<id> for the blocker map's rows) and that
//        width (<dir>/pwidth), so the view's lens keys and preview are sh over those files (ops_view.sh lens and
//        task), not a node start per key (docs/research/ops-latency.md)
//   node backlog_view.mjs live  --repo <main> --cache <dir> [--no-stranded]   < records
//        the live half: WT <path> <branch> <task ids> and BR <branch> records, then agent_holds.mjs's AGENT and
//        HOLD records; reads each held task's marks in its worktree and the tasks the live batch runs will take
//        (CHAIN_RUNS_DIR, else <main>/.orbit/chain); writes <dir>/live.json whole, then the
//        current lens's rows and header, then <dir>/gen
//   node backlog_view.mjs guard --repo <main> --cache <dir> <id>
//        the dispatch key's guard: "<dispatch|continue|goto|refuse><TAB><why><TAB><worktree or branch>"
//   node backlog_view.mjs pane  --repo <main> --cache <dir> [--count-file <file>]
//        the Ops menu's BACKLOG pane; --count-file also writes the counts line the menu row shows
//   node backlog_view.mjs preview <id> --repo <main> --cache <dir> --width <n>
//        the view's preview of one row, every line within n columns (fzf's $FZF_PREVIEW_COLUMNS), from the cached
//        list rows, an in-flight row's marks from its worktree (<dir>/live.json) over main's; a row with no summary
//        or acceptance_criteria falls back to the backlog CLI's show <id>. On the map lens (<dir>/lens) it is the
//        blocker map with that blocker marked (mapPreviewText)
//   node backlog_view.mjs full <id> --repo <main> --cache <dir> --width <n>
//        the task's full view (enter on a row): the same head, every criterion with its check, the whole summary
// rows, live and the lens keys also take the terminal's columns (--cols, else fzf's $FZF_COLUMNS) and keep them in
// <dir>/cols, so the header's lens description wraps to the list pane rather than being cut off.
import { dependencySatisfied } from './hand_out.mjs';
import { backgroundLabel } from './agent_labels.mjs';
import { HARNESSES } from '../chain/harnesses.mjs';
import { paint, pathLink, taskLink } from './style.mjs';
import { cut, flat, layout, paragraphs, renderMarkdown, textCols, wrap } from './markdown_view.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { loadProject, shq } from '../plugin/lib/config.mjs';
import { handOut as defaultHandOut, operatorOwner } from './hand_out.mjs';
import { backlogCli, backlogDir, ensureProjectEnv, loadAdapter, trunkRef } from './project.mjs';
import { builtinBacklog } from '../lib/builtin-backlog.mjs';
import { scanStranded } from './stranded_tasks.mjs';
import { readLanes, failedLanes, lanesUnavailable } from './lane_status.mjs';
import { blockerMap, rankBlockers } from './backlog_map.mjs';
import { mapPreview } from './backlog_map_render.mjs';
import { TASK_ID } from './backlog_cli.mjs';
const programPhrase = claim => `planned in program ${claim.program}, stage ${claim.stage}`;
const programErrors = errors => Object.entries(errors ?? {}).map(([id, why]) => `program ${id}: ${why}`).join('; ');

function holdsUnavailable(live) {
  const programs = programErrors(live?.programErrors);
  // launch.lock is the shared launcher's directory sentinel, not an unreadable run.
  const batches = Object.entries(live?.batchErrors ?? {}).filter(([id]) => id !== 'launch.lock')
    .map(([id, why]) => `run ${id}: ${why}`).join('; ');
  return [programs && `program holds unavailable: ${programs}`, batches && `batch holds unavailable: ${batches}`].filter(Boolean).join('; ');
}

// The hand-out rule: the project's adapter's handOut when it has one (main() loads it), else Orbit's default.
let handOut = defaultHandOut;
/** Use another hand-out rule (the adapter's; the tests pass their own). */
export function useHandOut(fn) { handOut = fn ?? defaultHandOut; }

// The readiness tag: readiness.mjs's draftTag on Orbit's built-in backlog (main() loads it there), else none, as the
// BATCH pre-flight judges only built-in rows by it (chain/ready.mjs) and a project's own rows keep their contract.
let draftOf = null;
/** Tag Ready rows by this rule (row → "draft (<codes>)" or ''), or by none (null). */
export function useReadiness(fn) { draftOf = fn ?? null; }

export const LENSES = ['ready', 'me', 'flight', 'blocked', 'map', 'all'];
export const LENS_LABEL = { ready: 'ready to dispatch', me: 'for me', flight: 'in flight', blocked: 'blocked', map: 'blocker map', all: 'all open' };
const LENS_ABOUT = {
  ready: 'TODO, dependencies DONE, owner agent or either, nothing holding it · implement first',
  get me() { return `owner ${operatorOwner()}, actionable: decisions, operator tasks, then plan and implement · most unblocking first`; },
  flight: 'IN_PROGRESS, IN_REVIEW and dispatched TODO, tagged from live agents, worktrees and branches · d continues, never re-dispatches',
  blocked: 'BLOCKED with its reason, or waiting on unmet prerequisites, named',
  map: 'what other open rows wait on, by the points clearing it frees and its effort · major-easy first · ready, blocked, in a cycle or in flight',
  all: 'every open row, and the tasks stranded on a branch that never landed',
};
export const READY_STREAMS = ['implement', 'plan', 'assess_cause', 'adjudicate'];   // the order they list in
export const ME_GROUPS = ['irreversible', 'product', 'decide', 'operator', 'ops', 'build', 'other'];
export const QUERIES = [['list', '--json'], ['list', '--actionable', '--json'], ['blockers', '--json'], ['unblockers', '--json']];

const data = (j) => (Array.isArray(j?.data) ? j.data : []);

// ── The ledger ──

/** Run one read-only backlog CLI query into a file (piped --json output can be cut short) and parse it. */
function query(repo, args, dir, n) {
  const tmp = mkdtempSync(join(dir, `.q${n}-`));
  const out = join(tmp, 'result.json');
  const fd = openSync(out, 'wx', 0o600);
  return new Promise((resolve, reject) => {
    const p = spawn(join(repo, backlogCli()), args, { cwd: repo, stdio: ['ignore', fd, 'ignore'] });
    const timeout = setTimeout(() => { p.kill('SIGKILL'); }, 5000);
    let finished = false;
    const done = (code, error) => {
      if (finished) return;
      finished = true; clearTimeout(timeout);
      closeSync(fd);
      try {
        if (error || code !== 0) throw new Error(`${backlogCli()} ${args.join(' ')} failed (${error?.message ?? code})`);
        const parsed = JSON.parse(readFileSync(out, 'utf8'));
        if (parsed?.ok === false || !Array.isArray(parsed?.data)) throw new Error(`${backlogCli()} ${args.join(' ')} returned an invalid answer`);
        resolve(parsed);
      } catch (e) { reject(e); }
      finally { rmSync(tmp, { recursive: true, force: true }); }
    };
    p.on('error', error => done(null, error));
    p.on('close', code => done(code));
  });
}

// ── Reused answers ──
//
// A custom adapter's backlog is read by running its CLI: four queries for the ledger and one for every worktree that
// holds a task or a branch. The Ops menu's background collection did that every ten seconds, about 65 process starts
// a minute at over a CPU second each (docs/research/machine-throttle.md). That collection (and only it: `--reuse`)
// keeps each answer and runs the query again when what the answer was read from changes: the worktree's commit, any
// local or origin branch, or a file in the worktree's backlog folder. An adapter may read more than Orbit can stamp,
// so a kept answer also expires after QUERY_MAX_AGE_MS. The dispatch guard, the BACKLOG view and ctrl-r never pass
// `--reuse`: an action reads the backlog itself.
export const QUERY_MAX_AGE_MS = 60_000;
const sha = (text) => createHash('sha256').update(text).digest('hex');
const answersDir = (env = process.env) => join(env.HOME || homedir(), '.cache', 'orbit', 'backlog-queries');

/** What a worktree's answers were read from, as one string; '' (never reuse) when Git cannot say. */
export async function reuseStamps(repo, { env = process.env, now = Date.now } = {}) {
  const { refs, head: headOf } = await (await import('../lib/backlog-index.mjs')).checkoutState(repo);
  const folder = (dir) => {
    const parts = [];
    const walk = (d, depth) => {
      let entries;
      try { entries = readdirSync(d, { withFileTypes: true }); } catch { parts.push(`${d}:absent`); return; }
      for (const e of entries.sort((x, y) => x.name.localeCompare(y.name))) {
        const path = join(d, e.name);
        if (e.isDirectory()) { parts.push(`${path}/`); if (depth < 2) walk(path, depth + 1); continue; }
        try { const st = statSync(path); parts.push(`${path}:${st.size}:${st.mtimeMs}`); } catch { parts.push(`${path}:gone`); }
      }
    };
    walk(dir, 0);
    return parts.join('\n');
  };
  return {
    now, dir: answersDir(env), reused: [],
    of(worktree) {
      const head = headOf(worktree) ?? headOf(realpath(worktree));
      if (refs === null || !head) return '';
      return sha([head, refs, backlogDir(env) ? folder(join(worktree, backlogDir(env))) : ''].join('\0'));
    },
  };
}
const realpath = (path) => { try { return realpathSync(path); } catch { return path; } };

/** One query, or its kept answer while its stamp holds and it is under QUERY_MAX_AGE_MS old. A failure is never kept. */
async function reusableQuery(repo, args, dir, n, stamps) {
  if (!stamps) return query(repo, args, dir, n);
  const stamp = stamps.of(repo), now = stamps.now();
  const file = join(stamps.dir, `${sha([repo, backlogCli(), ...args].join('\0')).slice(0, 32)}.json`);
  const kept = stamp ? readKept(file) : null;
  if (kept && kept.stamp === stamp && kept.at <= now && now - kept.at < QUERY_MAX_AGE_MS && Array.isArray(kept.parsed?.data)) {
    stamps.reused.push(kept.at);
    return kept.parsed;
  }
  const parsed = await query(repo, args, dir, n);
  if (stamp) {
    try {
      mkdirSync(stamps.dir, { recursive: true, mode: 0o700 }); writeAtomic(file, JSON.stringify({ stamp, at: now, parsed }));
      // Answers for worktrees and projects long gone: none is reusable after QUERY_MAX_AGE_MS, so a day is generous.
      if (!stamps.pruned) {
        stamps.pruned = true;
        for (const name of readdirSync(stamps.dir)) {
          const old = join(stamps.dir, name);
          try { if (name.endsWith('.json') && Date.now() - statSync(old).mtimeMs > 86_400_000) rmSync(old, { force: true }); } catch { /* another menu removed it */ }
        }
      }
    } catch { /* an answer that cannot be kept is asked for again next time */ }
  }
  return parsed;
}
const readKept = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };

/** The indexed scan and subscriber share association, freshness, landed fallback and source ordering. */
export function progressFromSnapshot(state, worktrees = state.worktrees) {
  const marks = {}, errors = {}, observations = {};
  for (const w of worktrees.filter(w => w.tasks.length || w.branch)) {
    const source = state.sources.find(s => s.worktree === w.path);
    if (!source || source.state !== 'fresh') {
      errors[w.path] = source?.errors?.join('; ') || 'source unavailable';
      continue;
    }
    const local = new Map(state.observations.filter(o => o.worktree === w.path).map(o => [o.task, o]));
    const rows = new Map(state.landed.map(r => [r.id, r]));
    for (const [id, observation] of local) rows.set(id, observation.row);
    for (const r of rows.values()) {
      if (!r?.id || !(w.tasks.includes(r.id) || carriesToken(w.branch, taskToken(r.id)))) continue;
      if (!Array.isArray(r.acceptance_criteria)) continue;
      (observations[r.id] ??= []).push({ worktree: w.path,
        criteria: r.acceptance_criteria.map(a => ({ id: a?.id ?? null, done: a?.done === true })),
        verifiedAt: source.verifiedAt, delivery: local.get(r.id)?.delivery });
    }
  }
  for (const [id, sources] of Object.entries(observations)) {
    sources.sort((a, b) => a.worktree.localeCompare(b.worktree));
    if (sources.length === 1) marks[id] = sources[0];
  }
  return { marks, errors, observations };
}

/**
 * The in-flight marks: for each worktree that holds a task, the backlog CLI's list --json run with that worktree
 * as its working directory, so a held task's criteria read as its branch's task file marks them (backlog_cli.mjs
 * ac, committed there, pushed or not). {marks: {<task id>: {worktree, criteria: [{id, done}]}}, errors: {<worktree>:
 * why}}: a worktree whose CLI fails, or lists none of its tasks, leaves them on main's marks and stops nothing.
 */
export async function gatherMarks(worktrees, dir, repo = null, { stamps = null } = {}) {
  const marks = {}, errors = {}, observations = {};
  const { boundedMap } = await import('../lib/backlog-index.mjs');
  if (repo && builtinBacklog(repo, { cli: backlogCli(), dir: backlogDir() })) {
    const state = await (await import('../lib/backlog-state.mjs')).snapshot(repo);
    return progressFromSnapshot(state, worktrees);
  }
  await boundedMap(worktrees.filter(w => w.tasks.length || w.branch), 2, async (w, n) => {
    try {
      const rows = data(await reusableQuery(w.path, ['list', '--json'], dir, `m${n}`, stamps));
      for (const r of rows) {
        if (!r?.id || !(w.tasks.includes(r.id) || carriesToken(w.branch, taskToken(r.id)))) continue;
        if (!Array.isArray(r.acceptance_criteria)) continue;
        (observations[r.id] ??= []).push({ worktree: w.path, criteria: r.acceptance_criteria.map(a => ({ id: a?.id ?? null, done: a?.done === true })) });
      }
    } catch (e) { errors[w.path] = e.message; }
  });
  // Preserve every source. A single source can supply the compact progress count; divergent marks cannot.
  for (const [id, sources] of Object.entries(observations)) {
    sources.sort((a, b) => a.worktree.localeCompare(b.worktree));
    if (sources.length === 1) marks[id] = sources[0];
  }
  return { marks, errors, observations };
}

/** Operator orientation uses committed base state. Action-time queries explicitly bypass the index. */
export async function loadLedger(repo, dir, { authoritative = false, stamps = null } = {}) {
  if (!authoritative && builtinBacklog(repo, { cli: backlogCli(), dir: backlogDir() })) {
    const state = await (await import('../lib/backlog-state.mjs')).snapshot(repo);
    return { ...state.ledger, state: state.state, generation: state.generation, observedBaseSha: state.observedBaseSha,
      sourceFreshness: state.sources, observations: state.observations };
  }
  const { boundedMap } = await import('../lib/backlog-index.mjs');
  // An authoritative read (the dispatch guard's) runs every query, whatever was kept.
  const kept = authoritative ? null : stamps;
  const [list, actionable, blockers, unblockers] = await boundedMap(QUERIES, 2, (a, n) => reusableQuery(repo, a, dir, n, kept));
  if (!list) throw new Error(`${backlogCli() || 'the backlog CLI'} list --json gave no answer in ${repo}`);
  return { typedWaits: builtinBacklog(repo, { cli: backlogCli(), dir: backlogDir() }), rows: data(list), actionable: data(actionable).map(r => r?.id).filter(Boolean), blockers: data(blockers), unblockers: data(unblockers),
    ...(kept?.reused.length ? { readAt: Math.min(...kept.reused) } : {}) };
}

/** Indexes over a ledger: statusOf (DONE for a dependency the CLI reports neither open nor unsatisfied), unblocks. */
export function indexLedger(ledger) {
  const open = new Map(ledger.rows.map((r) => [r.id, r.status]));
  const unsat = new Map();   // dependency id -> 'unsatisfied' | 'unknown', from the CLI's own depState
  const waits = new Map();   // row id -> its unmet prerequisites
  const reasonOf = new Map();
  for (const b of ledger.blockers) {
    for (const r of b?.reasons ?? []) {
      if (r?.kind === 'status') reasonOf.set(b.id, r.detail ?? null);
      for (const e of r?.edges ?? []) {
        unsat.set(e.id, e.state);
        waits.set(b.id, [...(waits.get(b.id) ?? []), e.id]);
      }
    }
  }
  const statusOf = (id) => open.get(id) ?? (unsat.get(id) === 'unknown' ? null : unsat.get(id) === 'unsatisfied' ? 'WONTFIX' : 'DONE');
  const unblocks = new Map(ledger.unblockers.map((u) => [u?.id, (u?.direct?.length ?? 0) + (u?.transitive?.length ?? 0)]));
  return { statusOf, unblocks, waits, reasonOf, actionable: new Set(ledger.actionable), blocked: new Set(ledger.blockers.map((b) => b?.id)) };
}

// ── The live facts ──

/** The branch token a task id goes by (BF-ABC… -> bf-abc…, D.264 -> d264), as agents.zsh's _task_token. */
export const taskToken = (id) => (TASK_ID.test(String(id).toUpperCase()) ? id.toLowerCase() : id.toLowerCase().replace(/\./g, ''));
export const carriesToken = (branch, token) => new RegExp(`(^|/)${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(-|$)`).test(String(branch ?? '').toLowerCase());

/** The gather's records as {worktrees: [{path, branch, tasks}], branches, agents, holds}. */
export function parseLive(text) {
  const live = { worktrees: [], branches: [], agents: [], holds: [], processes: [] };
  for (const line of String(text).split('\n')) {
    const f = line.split('\t');
    if (f[0] === 'WT' && f[1]) live.worktrees.push({ path: f[1], branch: f[2] ?? '', tasks: (f[3] ?? '').split(/\s+/).filter(Boolean) });
    else if (f[0] === 'BR' && f[1]) live.branches.push(f[1]);
    else if (f[0] === 'AGENT' && f[1]) {
      let sessions = [];
      try { sessions = JSON.parse(f[13] || '[]'); } catch { /* old or malformed optional metadata */ }
      live.agents.push({ key: f[1], tool: f[2], pid: f[3], parent: f[4], kind: f[5], status: f[6] ?? '',
        started: Number(f[7]) || 0, cwd: f[8] ?? '', name: f[9] ?? '', session: f[11] || '', processStarted: Number(f[12]) || 0,
        sessions: Array.isArray(sessions) ? sessions : [] });
    }
    else if (f[0] === 'HOLD' && f[1]) live.holds.push({ wt: f[1], key: f[2], how: f[3] });
    else if (f[0] === 'PROCESS' && f[1]) live.processes.push({ pid: f[1], ppid: f[2], started: Number(f[3]) || 0 });
  }
  return live;
}

const STATE = { working: 'working', waiting: 'waiting', done: 'done', idle: 'done' };
// wt clean's rule (agent_holds.mjs header): an agent that works in a worktree only by path (an edit, a workdir, a
// cd or git -C, its transcript's cwd) holds it while its turn runs. Once that agent is done or idle the hold
// stops nothing. Its own folder, or a process it started that still runs there, always holds.
const BY_PATH = new Set(['edit', 'workdir', 'cd', 'cwd']);
export const holdBinds = (how, status) => !(BY_PATH.has(how) && (status === 'done' || status === 'idle'));
const STATE_RANK = ['waiting', 'working', 'live', 'done'];   // the agent a tag names: the one that needs you first

/**
 * The one tag of an in-flight row: {kind: 'agent', state, agent, worktree} | {kind: 'worktree', worktree} |
 * {kind: 'batch', batch, run, unit} | {kind: 'branch', branch} | {kind: 'none'}. A worktree carries the task when
 * its task ids name it (_wt_tasks, or BacklogIndex.associate on the built-in backlog: its branch and folder names
 * and the ids its unmerged commits claim, which leave out a task a backlog-only commit merely mentions) or its
 * branch carries the task's token; a live agent holding such a worktree
 * (agent_holds.mjs) makes it 'agent'. A task a live batch run will take (live.batch, batch_claims.mjs) is 'batch'
 * unless an agent or worktree already has it (the run's unit agent at work); that tag then names the run's claim
 * in its batch field, so every task a run holds still reads 🧩.
 */
export function inFlightTag(id, live) {
  const token = taskToken(id);
  const wts = live.worktrees.filter((w) => w.tasks.includes(id) || carriesToken(w.branch, token));
  const agents = new Map(live.agents.map((a) => [a.key, a]));
  const program = live.program?.[id]?.length ? { program: live.program[id] } : {};
  const claim = live.batch?.[id];
  const batch = claim ? { batch: claim.batch, run: claim.run, unit: claim.unit } : null;
  const held = [];
  for (const h of live.holds) {
    const w = wts.find((x) => x.path === h.wt);
    const a = w && agents.get(h.key);
    if (a && holdBinds(h.how, a.status)) held.push({ kind: 'agent', state: STATE[a.status] ?? 'live', agent: a, worktree: w.path, ...program, ...(batch && { batch }) });
  }
  if (held.length) return held.sort((x, y) => STATE_RANK.indexOf(x.state) - STATE_RANK.indexOf(y.state))[0];
  const lane = failedLanes(live.lanes).find(v => v.task === id && !v.orphaned);
  if (lane) return { kind: 'lane', lane, worktree: lane.worktree, ...program, ...(batch && { batch }) };
  if (wts.length) return { kind: 'worktree', worktree: wts[0].path, ...program, ...(batch && { batch }) };
  if (batch) return { kind: 'batch', ...batch, ...program };
  if (live.program?.[id]?.length) return { kind: 'program', claims: live.program[id] };
  const branch = live.branches.find((b) => carriesToken(b, token));
  return branch ? { kind: 'branch', branch } : { kind: 'none' };
}

const home = (p) => String(p ?? '').replace(process.env.HOME || '\0', '~');

/**
 * A row with its in-flight marks: a task its worktree holds takes each criterion's done from that worktree's task
 * file (by criterion id, else by position), over main's; `progress` says where they came from. Any other row, or
 * before the scan lands, is the row as the ledger gave it.
 */
export function withMarks(row, live) {
  const m = live?.marks?.[row?.id];
  if (!m) return row;
  const byId = new Map(m.criteria.filter((c) => c.id != null).map((c) => [String(c.id), c.done]));
  const acs = (Array.isArray(row.acceptance_criteria) ? row.acceptance_criteria : []).map((a, i) => {
    const done = a?.id != null && byId.has(String(a.id)) ? byId.get(String(a.id)) : m.criteria[i]?.done;
    return done == null || !a || typeof a !== 'object' ? a : { ...a, done };
  });
  return { ...row, acceptance_criteria: acs, progress: { worktree: m.worktree } };
}

/**
 * Where an in-flight row's marks come from, for the preview, within width columns: its worktree, main (the
 * worktree's CLI failed, or lists it no longer), not on this machine (nothing here carries it), or scanning; null
 * for a row not in flight. A worktree path too long for the line keeps its tail, the worktree's own name.
 */
export function progressNote(row, live, width = Infinity) {
  const tag = live ? inFlightTag(row.id, live) : null;
  if (!(['IN_PROGRESS', 'IN_REVIEW'].includes(row.status) || ['agent', 'lane', 'worktree'].includes(tag?.kind))) return null;
  if (!live) return 'progress: scanning…';
  const at = (lead, path) => {
    const p = home(path);
    const room = width - textCols(lead);
    // A path that fits is a link to its folder (ops/style.mjs pathLink); a cut one stays plain.
    return `${lead}${textCols(p) <= room ? pathLink(path, { text: p }) : `…${[...p].slice(-(Math.max(room, 2) - 1)).join('')}`}`;
  };
  if (live.progressSources?.[row.id]?.length > 1) return `progress: separate observations in ${live.progressSources[row.id].length} worktrees`;
  const m = live.marks?.[row.id];
  if (m) return at(m.delivery === 'completed-unlanded' ? 'completed, not landed: from ' : 'progress: from ', m.worktree);
  const wt = ['agent', 'lane', 'worktree'].includes(tag?.kind) ? tag.worktree : null;
  if (wt && live.markErrors?.[wt]) return at("progress: main's marks; the backlog CLI failed in ", wt);
  if (wt) return at("progress: main's marks; not listed open in ", wt);
  return 'progress: not on this machine';
}

/** The batch run that will take it, in a phrase (the guard's message and hand-out's hold). */
export const batchPhrase = (tag) => `batch ${tag.batch}, run ${tag.run}, unit ${tag.unit}`;

/** Who holds it, in a phrase (the guard's message and hand-out's hold). */
export function agentPhrase(tag) {
  const a = tag.agent;
  const who = a.kind === 'bg' ? `${backgroundLabel(a.tool)}${a.name ? ` (${a.name})` : ''}`
    : `${HARNESSES[a.tool]?.title ?? a.tool} (pid ${a.pid})${a.name ? ` ${a.name}` : ''}`;
  return `${who}, ${tag.state === 'waiting' ? 'waiting on you' : tag.state === 'done' ? 'idle' : tag.state}, in ${home(tag.worktree)}`;
}

// ── The lenses ──

/** Every lens's entries: {ready, me, flight, blocked, map, all}. live is null until the scan lands (tags pending). */
export function lensMembers(ledger, live = null) {
  const ix = indexLedger(ledger);
  const tagOf = (id) => (live ? inFlightTag(id, live) : null);
  const agentHolds = (id) => {
    if (live?.program?.[id]?.length) return live.program[id].map(programPhrase);
    const t = tagOf(id);
    if (t?.kind === 'agent') return [agentPhrase(t)];
    if (t?.kind === 'lane') return [`lane: ${t.lane.verdict}`];
    if (t?.kind === 'worktree') return [`worktree ${home(t.worktree)} carries it`];
    if (t?.kind === 'batch') return [`${batchPhrase(t)} will take it`];
    return [];
  };
  const ready = (holdsUnavailable(live) ? [] : ledger.rows)
    .filter((r) => r.status === 'TODO' && ix.actionable.has(r.id) && ['agent', 'either'].includes(r.owner) && READY_STREAMS.includes(r.stream))
    .filter((r) => handOut(r, { typedWaits: ledger.typedWaits, statusOf: ix.statusOf, holds: agentHolds(r.id) }).free)
    // free to hand out stays in the lens; criteria readiness(row) refuses tag it draft, to finish before dispatch
    .map((r) => { const draft = draftOf?.(r); return draft ? { ...r, draft } : { ...r }; })
    .sort((a, b) => READY_STREAMS.indexOf(a.stream) - READY_STREAMS.indexOf(b.stream));
  // a route's class first (one with no class reads as product: it reaches the operator), then the stream
  const group = (r) => (r.route ? (['irreversible', 'ops'].includes(r.route.class) ? r.route.class : 'product')
    : r.stream === 'resolve_intent' || /^decide\b/i.test(r.title ?? '') ? 'decide'
    : r.stream === 'needs_operator' ? 'operator' : ['plan', 'implement'].includes(r.stream) ? 'build' : 'other');
  const me = ledger.rows
    .filter((r) => r.owner === operatorOwner() && ix.actionable.has(r.id))
    .map((r) => ({ ...r, group: group(r), unblocks: ix.unblocks.get(r.id) ?? 0 }))
    .sort((a, b) => ME_GROUPS.indexOf(a.group) - ME_GROUPS.indexOf(b.group) || b.unblocks - a.unblocks);
  // In flight: the started rows, then the TODO rows a live agent or worktree already carries (dispatched, the
  // ledger on <base> not yet saying so) or a live batch run will take, which would otherwise sit in no lens but All
  // open (or in Ready, for a second agent on the run's work)
  const started = ledger.rows.filter((r) => r.status === 'IN_PROGRESS' || r.status === 'IN_REVIEW');
  const dispatched = ledger.rows.filter((r) => r.status === 'TODO' && ['agent', 'lane', 'worktree', 'batch', 'program'].includes(tagOf(r.id)?.kind));
  const flight = [...started, ...dispatched].map((r) => ({ ...withMarks(r, live), tag: tagOf(r.id) }));
  const flying = new Set(flight.map((r) => r.id));
  const blocked = ledger.rows.filter((r) => ix.blocked.has(r.id)).map((r) => {
    const waits = ix.waits.get(r.id) ?? [];
    return { ...r, why: { reason: r.status === 'BLOCKED' ? (ix.reasonOf.get(r.id) ?? r.blocked_reason ?? '(no reason recorded)') : null, waits, flying: waits.filter((id) => flying.has(id)) } };
  });
  const known = new Set(ledger.rows.map((r) => r.id));
  const stranded = (live?.stranded ?? []).filter((t) => !known.has(t.id))
    .map((t) => ({ id: t.id, title: t.title ?? '(no title)', status: t.status ?? '?', tag: { kind: 'stranded', branches: t.branches ?? [] } }));
  const all = [...ledger.rows.map((r) => ({ ...r })), ...stranded];
  const tagged = rows => rows.map(r => { const tag = tagOf(r.id); return tag?.kind === 'lane' ? { ...r, tag } : r; });
  return { ready, me: tagged(me), flight, blocked: tagged(blocked), map: tagged(mapFacts(ledger, live, flight).blockers), all: tagged(all) };
}

/** Where an in-flight row is, in a few words: its batch and unit, its agent's state, a worktree, or its status. */
export function flightPhrase(entry) {
  const t = entry.tag;
  if (t?.kind === 'program') return t.claims.map(programPhrase).join('; ');
  const batch = t?.kind === 'batch' ? t : t?.batch;
  if (batch) return `batch ${batch.batch} unit ${batch.unit}`;
  if (t?.kind === 'agent') return `an agent ${t.state === 'waiting' ? 'waiting on you' : t.state === 'done' ? 'idle' : t.state}`;
  if (t?.kind === 'lane') return `lane: ${t.lane.verdict}`;
  if (t?.kind === 'worktree') return 'a worktree, no agent';
  return String(entry.status ?? 'started').toLowerCase().replace(/_/g, ' ');
}

/**
 * The blocker map's facts with the live view over them: a blocker in flight (flight, as lensMembers gives it) is
 * state 'flight', its flight phrase saying where, never ready (a second agent on it is what the guard refuses), and
 * ranks after the free blockers of its quadrant, as the module ranks. A cycle stays a cycle. Before the scan: the
 * graph alone, the started rows in flight. The CLI's blockers query says what a dependency off the list is.
 */
export function mapFacts(ledger, live, flight = null) {
  const facts = blockerMap(ledger.rows, { typedWaits: ledger.typedWaits, statusOf: indexLedger(ledger).statusOf });
  const flying = new Map((flight ?? lensMembers(ledger, live).flight).map((e) => [e.id, e]));
  const blockers = facts.blockers.map((b) => (b.state !== 'cycle' && flying.has(b.id) ? { ...b, state: 'flight', flight: flightPhrase(flying.get(b.id)) } : b));
  return { ...facts, blockers: rankBlockers(blockers) };
}

/** The counts the menu row and the view header show; types counts the open rows by type code, when the CLI gives one. */
export function counts(members, live) {
  const waiting = members.flight.filter((r) => r.tag?.kind === 'agent' && r.tag.state === 'waiting').length;
  const types = {};
  for (const r of members.all) if (r.type) types[r.type] = (types[r.type] ?? 0) + 1;
  return { ready: members.ready.length, me: members.me.length, flight: members.flight.length, waiting: live ? waiting : null, blocked: members.blocked.length, map: members.map.length, all: members.all.length, types };
}

/** "12 ready · 99 for you · 25 in flight, 3 waiting on you · 21 blocked" (waiting only once the scan has run). */
export function countsLine(c) {
  return `${c.ready} ready · ${c.me} for you · ${c.flight} in flight${c.waiting == null ? '' : `, ${c.waiting} waiting on you`} · ${c.blocked} blocked`;
}

// ── Drawing ──

const B = (s) => paint('1', s), D = (s) => paint('dim', s), CY = (s) => paint('36', s);
const Y = (s) => paint('33', s), M = (s) => paint('35', s), R = (s) => paint('fail', s), G = (s) => paint('32', s);

/** "2/5": the criteria met over the criteria there are, as the row's marks say; nothing for a row with none. */
const metText = (acs) => (Array.isArray(acs) && acs.length ? `${acs.filter((a) => a?.done === true).length}/${acs.length}` : '');

/** The tag's words, glyph first (every glyph two columns wide, so the titles line up; a batch tag is as wide as it needs). */
export function tagText(tag) {
  if (tag?.program) return M(`🧩 ${tag.program.map(programPhrase).join('; ')} · `) + tagText({ ...tag, program: null });
  if (!tag) return D('…  scanning           ');
  switch (tag.kind) {
    case 'agent': return (tag.batch ? M(`🧩 batch ${tag.batch.batch} unit ${tag.batch.unit} · `) : '') + ({ working: Y('⏳ working            '), waiting: M('✋ waiting on you     '), done: D('○ agent idle         ') }[tag.state] ?? Y('🤖 agent live         '));
    case 'lane': return R(`lane: ${tag.lane.verdict}`);
    case 'worktree': return tag.batch ? M(`🧩 batch ${tag.batch.batch} unit ${tag.batch.unit} · `) + CY('📁 no agent          ') : CY('📁 worktree, no agent ');
    case 'program': return M(`🧩 ${tag.claims.map(programPhrase).join('; ')}`);
    case 'batch': return M(`🧩 batch ${tag.batch} unit ${tag.unit}`.padEnd(22));
    case 'branch': return CY('🌿 branch only        ');
    case 'stranded': return R('📤 stranded           ');
    default: return D('·  none (stale status)');
  }
}

const GROUP_TEXT = { decide: M('decide  '), operator: Y('operator'), build: CY('build   '), other: D('other   '), irreversible: R('operator'), product: Y('operator'), ops: D('operator') };
/** A routed row's class, before its title: who can answer it (backlog_cli.mjs ROUTE_CLASSES). */
const ROUTE_TEXT = { irreversible: R('irreversible?'), product: Y('product?'), ops: D('ops?') };
const QUADRANT_TEXT = { 'major-easy': R('🔥 major·easy'), 'major-hard': Y('🧗 major·hard'), 'minor-easy': G('🌱 minor·easy'), 'minor-hard': D('🧱 minor·hard'), cycle: R('⟳  cycle     ') };
/** The module's states (backlog_map.mjs STATES), in the lenses' words. */
const START_TEXT = { ready: G('ready    '), blocked: Y('blocked  '), flight: M('in flight'), cycle: R('cycle    ') };

/** One view row: "<id><TAB><title><TAB><shown line>". */
export function viewRow(entry, lens) {
  const pts = entry.points ? `${entry.points}pt` : '';
  const cols = [B(entry.id.padEnd(16)), ...(entry.type ? [M(String(entry.type).padEnd(2))] : []), CY(pts.padStart(4))];
  if (lens === 'me') cols.push(GROUP_TEXT[entry.group]);
  if (lens === 'flight') cols.push(G(metText(entry.acceptance_criteria).padStart(5)), tagText(entry.tag), D({ IN_REVIEW: 'review    ', TODO: ['batch', 'program'].includes(entry.tag?.kind) ? 'queued    ' : 'dispatched' }[entry.status] ?? 'started   '));
  if (lens !== 'flight' && entry.tag?.kind === 'lane') cols.push(tagText(entry.tag));
  if (lens === 'all') cols.push(D((entry.status ?? '').padEnd(11)));
  if (lens === 'map') cols.push(QUADRANT_TEXT[entry.quadrant], START_TEXT[entry.state], M(entry.kind.padEnd(11)), `impact ${String(entry.impact).padStart(3)}`);
  if (entry.route) cols.push(ROUTE_TEXT[entry.route.class] ?? ROUTE_TEXT.product);
  if (lens === 'ready' && entry.draft) cols.push(Y(entry.draft));
  cols.push(flat(entry.title));
  if (lens === 'flight' && entry.tag?.kind === 'agent') cols.push(D(home(entry.tag.worktree)));
  if (lens === 'all' && entry.tag?.kind === 'stranded') cols.push(R(`📤 stranded: ${entry.tag.branches.map((b) => b.branch).join(', ')}`));
  if (lens === 'blocked') {
    if (entry.why.reason) cols.push(R(`✗ ${flat(entry.why.reason)}`));
    if (entry.why.waits.length) cols.push(Y(`⏸ waits on ${entry.why.waits.map((id) => (entry.why.flying?.includes(id) ? `${id} (in flight)` : id)).join(', ')}`));
  }
  // who minted it (the CLI's origin), last: fzf matches this line, so typing by:agent or by:operator filters on it
  if (entry.origin?.by) cols.push(D(`by:${flat(entry.origin.by)}`));
  return [entry.id, flat(entry.title), cols.join('  ')].join('\t');
}

/**
 * The header: the lens bar with every lens's count (the current one lit), then what the lens holds, wrapped to
 * width (the list pane's columns, listWidth) so fzf never cuts it off.
 */
export function header(lens, c, liveAt, width = 0) {
  const label = { ready: `ready ${c.ready}`, me: `for me ${c.me}`, flight: `in flight ${c.flight}${c.waiting ? ` (${c.waiting} waiting on you)` : ''}`, blocked: `blocked ${c.blocked}`, map: `map ${c.map}`, all: `all ${c.all}` };
  const bar = LENSES.map((l) => (l === lens ? paint('1;7', ` ${label[l].toUpperCase()} `) : D(label[l]))).join('  ');
  const scan = liveAt ? `agents scanned ${new Date(liveAt).toTimeString().slice(0, 8)}` : 'in-flight tags filling in…';
  // the shape of the open work: its rows by type code, most first (none when the backlog CLI gives no type)
  const types = Object.entries(c.types ?? {}).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const fit = (s) => (width >= 20 ? wrap(s, width) : [s]).map(D).join('\n');
  return `${bar}\n${types.length ? `${fit(`types: ${types.map(([t, n]) => `${t} ${n}`).join(' · ')}`)}\n` : ''}${fit(`${LENS_ABOUT[lens]} · ${scan}`)}`;
}

/**
 * The columns the list pane's header has in a terminal cols wide: ops_fzf's wide preview takes 62% on the right
 * (under 40 columns it drops below, leaving the list the whole width); the border, pointer and gutter take the rest.
 */
export function listWidth(cols) {
  const inner = Number(cols) - 2;
  if (!(inner > 0)) return 0;
  const preview = Math.floor(inner * 0.62);
  return preview < 40 ? inner - 3 : inner - preview - 4;
}

/**
 * The preview pane's columns in a terminal cols wide, as fzf gives them to the preview command (FZF_PREVIEW_COLUMNS)
 * in ops_fzf's wide layout: 62% of the inside of the frame less the pane's left border and gap, or the whole inside
 * once the pane drops under the list (under 40 columns). The same rule as _ops_pane_width (ops_menu.zsh, measured
 * with fzf 0.74.4); no columns (no terminal) means a 120-column one, as there.
 */
export function paneWidth(cols) {
  const c = Number(cols) > 0 ? Number(cols) : 120;
  const side = Math.floor((c - 4) * 62 / 100);
  return side < 40 ? c - 4 : side - 3;
}

// The text layout (every line fits the width it is given, so fzf never wraps one again) and the summary's Markdown
// live in markdown_view.mjs, which every Ops text view shares; they stay exported here for this view's callers.
export { cut, layout, paragraphs, textCols, wrap };

/** A criterion's text on one line, its YAML folding undone. */
const acText = (a) => flat(a?.text ?? '').replace(/\s+/g, ' ').trim();
/** Whether a list row carries what the preview draws from (a CLI that gives neither falls back to show <id>). */
export const hasDetail = (r) => !!r && (typeof r.summary === 'string' && r.summary.trim() !== '' || Array.isArray(r.acceptance_criteria) && r.acceptance_criteria.length > 0);

/** What a task waits on (its unmet dependencies) and what waits on it (the unblockers' direct waiters), with status and title. */
function relations(row, ledger) {
  const ix = indexLedger(ledger);
  const byId = new Map(ledger.rows.map((r) => [r.id, r]));
  const about = (id) => ({ id, status: byId.get(id)?.status ?? ix.statusOf(id) ?? 'unknown', title: byId.get(id)?.title ?? '' });
  const waits = (row.depends_on ?? []).map(about).filter((d) => !dependencySatisfied(row, d.status));
  const u = ledger.unblockers.find((x) => x?.id === row.id);
  const blocks = (u?.direct ?? []).map((d) => about(d.id));
  return { waits, blocks, more: u?.transitive?.length ?? 0 };
}

/** Who minted a task, from its origin: "minted by the operator", "minted by run <run> unit <n>" (and its program); null without one. */
function originText(o) {
  if (o?.by === 'operator') return 'minted by the operator';
  if (o?.by !== 'agent') return null;
  return `minted by run ${o.run ?? '?'} unit ${o.unit ?? '?'}${o.program ? ` (program ${o.program})` : ''}`;
}

/** The lines every view of a task opens with: what it is, its state, what it waits on and what it blocks. */
function taskHead(row, ledger, width, links = {}) {
  const { waits, blocks, more } = relations(row, ledger);
  const lead = `${row.id}${row.type ? `  ${row.type}` : ''}`;
  const lines = wrap(row.title ?? '', width, '  ', `${lead}  `);
  // The id links to its task file (ops/style.mjs taskLink); the title, worker-written, is never a link.
  lines[0] = `${B(taskLink(row.id, links))}${row.type ? `  ${M(row.type)}` : ''}${lines[0].slice(lead.length)}`;
  const state = [row.status ?? '?', `owner ${row.owner ?? '?'}`, row.points != null ? `${row.points} pt` : null, row.stream, originText(row.origin)].filter(Boolean).join(' · ');
  lines.push(...wrap(state, width).map(D));
  if (row.status === 'BLOCKED' && row.blocked_reason) lines.push(...wrap(row.blocked_reason, width, '  ', '✗ ').map(R));
  const rel = (label, list, none) => {
    if (!list.length) return [`${B(label)} ${D(none)}`];
    return [B(label), ...list.map((d) => `  ${cut(`${d.id}  ${d.status}  ${d.title}`, width - 2)}`)];
  };
  lines.push('', ...rel('Waits on', waits, 'nothing'), ...rel('Blocks', blocks, 'nothing'));
  if (more) lines.push(D(`  and ${more} more after those`));
  return lines;
}

/** The criteria under their heading: "Acceptance 2/5", then each one's mark (✓ met, · not yet). */
function acHeading(acs) {
  return B(`Acceptance ${acs.filter((a) => a?.done === true).length}/${acs.length}`);
}
const mark = (a) => (a?.done === true ? G('✓') : D('·'));

/** The criteria heading, then for an in-flight row where its marks come from (progressNote). */
function acLines(row, live, w) {
  const acs = Array.isArray(row.acceptance_criteria) ? row.acceptance_criteria : [];
  const note = progressNote(row, live, w - 2);
  const sources = live?.progressSources?.[row.id] ?? [];
  const details = sources.length > 1 ? sources.flatMap(s => [D(`  ${home(s.worktree)} · ${s.delivery ?? 'local progress'}`),
    ...s.criteria.map(a => `    ${a.done ? '✓' : '·'} ${a.id ?? '(unnamed criterion)'}`)]) : [];
  return ['', acHeading(acs), ...details, ...(note ? [D(cut(`  ${note}`, w))] : []), ...(acs.length ? [] : [D('  (none yet)')])];
}

/**
 * The BACKLOG preview of one list row, at width columns: id, type and title; status, owner, points and stream;
 * Waits on and Blocks; the criteria one line each with their met count (an in-flight row's marks from its worktree,
 * live, over main's, and where they came from); the summary's first paragraph.
 */
export function previewText(row0, ledger, width, live = null, links = { main: process.env.ORBIT_MAIN ?? null }) {
  const w = Math.max(20, width);
  const row = withMarks(row0, live);
  const lines = taskHead(row, ledger, w, links);
  const lane = laneDetail(row.id, live);
  if (lane) lines.push(...wrap(lane, w).map(R));
  const acs = Array.isArray(row.acceptance_criteria) ? row.acceptance_criteria : [];
  lines.push(...acLines(row, live, w));
  for (const a of acs) {
    const id = a?.id ? `${a.id} ` : '';
    lines.push(`${mark(a)} ${id}${cut(acText(a), w - 2 - textCols(id))}`);
  }
  const blocks = paragraphs(row.summary);
  const firstPara = blocks.findIndex((b) => b.kind === 'blank');
  if (blocks.length) lines.push('', ...layout(firstPara < 0 ? blocks : blocks.slice(0, firstPara), w));
  lines.push('', D(cut('enter for the full task', w)));
  return `${lines.join('\n')}\n`;
}

export function laneResumeTarget(id, live) {
  const lane = failedLanes(live?.lanes).find(v => v.task === id && !v.orphaned);
  return lane?.worktree ? Buffer.from(JSON.stringify({ path: lane.worktree })).toString('base64url') : '';
}

export function laneDetail(id, live) {
  const v = failedLanes(live?.lanes).find(v => v.task === id && !v.orphaned);
  return v ? `lane: ${v.verdict} · run ${flat(v.run)} · ${v.signal ? `signal ${flat(v.signal)}` : `exit ${v.exit_code ?? '?'}`} · ended ${flat(v.ended ?? 'unknown')} · ${home(v.worktree)} · dirty ${v.dirty ?? '?'} · unpushed ${v.unpushed ?? '?'} · ctrl-o resumes (from list)` : null;
}

/** The task's full view, at width columns: the same head, every criterion's whole text with its check, the whole summary. */
export function fullText(row0, ledger, width, live = null, links = { main: process.env.ORBIT_MAIN ?? null }) {
  const w = Math.max(20, width);
  const row = withMarks(row0, live);
  const lines = taskHead(row, ledger, w, links);
  const lane = laneDetail(row.id, live);
  if (lane) lines.push(...wrap(lane, w).map(R));
  const acs = Array.isArray(row.acceptance_criteria) ? row.acceptance_criteria : [];
  lines.push(...acLines(row, live, w));
  for (const a of acs) {
    const id = a?.id ? `${a.id} ` : '';
    const body = wrap(acText(a), w, '    ', `  ${id}`);
    body[0] = `${mark(a)}${body[0].slice(1)}`;
    lines.push(...body);
    const check = a?.check?.command ?? (typeof a?.check === 'string' ? a.check : null);
    if (check) lines.push(...wrap(`${check}${a.check?.expected_exit != null ? `  (expect exit ${a.check.expected_exit})` : ''}`, w, '      ', '    check: ').map(CY));
  }
  const summary = renderMarkdown(row.summary, { width: w });
  if (summary) lines.push('', B('Summary'), ...summary.replace(/\n$/, '').split('\n'));
  if (row.file) lines.push('', D(cut(`file ${row.file}`, w)));
  return `${lines.join('\n')}\n`;
}

/**
 * The map lens's preview of one blocker, at width columns: the cycle banners, the quadrant table, then the top-down
 * flow of that blocker's group, it marked ▶ in both; null for a row that is no blocker. Drawn by
 * backlog_map_render.mjs from the cached list rows alone.
 */
export function mapPreviewText(ledger, id, width, live = null) {
  const facts = mapFacts(ledger, live);
  if (!facts.blockers.some((b) => b.id === id)) return null;
  return `${mapPreview(facts, ledger.rows, id, width)}\n`;
}

/** A backlog CLI's own show <id> text, for a row that carries no summary or criteria, wrapped to width all the same. */
function showFallback(repo, id, width) {
  const r = spawnSync(join(repo, backlogCli()), ['show', id], { cwd: repo, encoding: 'utf8' });
  const text = r.status === 0 ? r.stdout : `${backlogCli()} show ${id} failed${r.stderr ? `: ${r.stderr.trim()}` : ''}`;
  const lines = text.replace(/\n$/, '').split('\n').flatMap((l) => {
    if (textCols(l) <= width) return [l];
    const lead = l.match(/^\s*/)[0];
    return wrap(l, width, `${lead}  `, lead);
  });
  return `${lines.join('\n')}\n`;
}

export function nextLens(current, how) {
  const i = Math.max(0, LENSES.indexOf(current));
  if (how === 'next') return LENSES[(i + 1) % LENSES.length];
  if (how === 'prev') return LENSES[(i + LENSES.length - 1) % LENSES.length];
  return LENSES.includes(how) ? how : LENSES[i];
}

// ── The guard ──

/**
 * The dispatch key on one row: dispatch (free, or owned by the operator: the agent takes it), continue
 * (in flight with no live agent: _task_pick continues the worktree or branch it finds), goto (a live agent
 * holds it: say where, never a second dispatch) or refuse (closed, BLOCKED, DEFERRED, unmet prerequisites,
 * stranded on a branch, a live batch run will take it). Judged by the one hand-out rule.
 */
export function guard(id, ledger, live, { outsideProgram = false, scanError = '' } = {}) {
  if (!live) return { action: 'refuse', why: `the live agent scan is unavailable${scanError ? `: ${scanError}` : '; try again'}`, where: '' };
  const errors = holdsUnavailable(live);
  if (errors) return { action: 'refuse', why: errors, where: '' };
  const ix = indexLedger(ledger);
  const row = ledger.rows.find((r) => r.id === id) ?? null;
  const strand = !row && live?.stranded?.find((t) => t.id === id);
  if (strand) return { action: 'refuse', why: `${id} is not on ${trunkRef()} yet (stranded on ${strand.branches.map((b) => b.branch).join(', ')}): land it first`, where: '' };
  const tag = row && live ? inFlightTag(id, live) : null;
  // where the existing work is, so _task_pick continues or goes to exactly that, never a fresh worktree
  const where = ['agent', 'lane', 'worktree'].includes(tag?.kind) ? tag.worktree : tag?.kind === 'branch' ? tag.branch : '';
  // the run's unit agent starts it in the run's own workspace: a second agent here would double it; the same once
  // that workspace carries it and its agent is between turns, ended or relaunching
  if (tag?.kind === 'batch') return { action: 'refuse', why: `${id} is in ${batchPhrase(tag)}: the run will take it`, where: '' };
  if (['lane', 'worktree'].includes(tag?.kind) && tag.batch) return { action: 'refuse', why: `${id} is in ${batchPhrase(tag.batch)}: the run will take it (its worktree ${home(tag.worktree)} has no live agent)`, where: '' };
  const verdict = handOut(row, { typedWaits: ledger.typedWaits, statusOf: ix.statusOf, holds: tag?.kind === 'agent' ? [agentPhrase(tag)] : [] });
  const program = live.program?.[id];
  if (program?.length && !outsideProgram && (verdict.free || verdict.reasons.every(r => ['owned_by_operator', 'in_progress', 'in_review'].includes(r.code)))) {
    return { action: 'refuse', why: `${id} is ${program.map(programPhrase).join('; ')}; dispatch requires --outside-program (BACKLOG: typed confirmation)`, where };
  }
  if (verdict.free) return tag?.kind === 'lane' ? { action: 'continue', why: `lane: ${tag.lane.verdict}`, where } : { action: 'dispatch', why: '', where };
  const by = new Map(verdict.reasons.map((r) => [r.code, r.detail]));
  if (by.has('held')) return { action: 'goto', why: by.get('held'), where };
  for (const code of ['not_found', 'closed', 'blocked', 'deferred', 'unmet_dependencies', 'dependency_review_incomplete']) {
    if (by.has(code)) return { action: 'refuse', why: `${code.replace(/_/g, ' ')}: ${flat(by.get(code))}`, where };
  }
  if (by.has('in_progress') || by.has('in_review')) {
    // without the live facts no one can tell whether an agent holds it: refuse rather than guess
    if (!live) return { action: 'refuse', why: `${row.status}, and the agent scan did not run, so a live agent may hold it: try again`, where };
    const at = tag.kind === 'worktree' ? `its worktree ${home(tag.worktree)}` : tag.kind === 'branch' ? `its branch ${tag.branch}` : 'no worktree or branch carries it (a stale status)';
    return { action: 'continue', why: `${row.status}, ${at}`, where };
  }
  if ([...by.keys()].every(code => code === 'owned_by_operator')) return { action: 'dispatch', why: `owner is ${operatorOwner()}`, where };
  return { action: 'refuse', why: verdict.reasons.map(r => `${r.code}: ${r.detail}`).join('; '), where };
}

// ── The cache folder ──

const readJson = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
export function dispatchRouteLabel(label) {
  if (!label || /^(?:recommendation )?unavailable\b/.test(label)) return 'Codex, the standard headless route';
  return `Orbit decides: ${label}`;
}
// why the last live scan failed: the last line it wrote to stderr (_backlog_live), '' when it wrote none
/**
 * The one review before a multi-dispatch (BACKLOG's Ready lens, marks and `d`): { start, wait, refused, text }. Each
 * marked id is refused, with its reason, when it is not in the Ready lens, fails readiness (`ready(row)`) or the
 * double-dispatch guard; the rest are taken in mark order, as many as start now under the admission `ceiling` (the
 * drain grant's workers; null for none) less the `live` headless runs, and the others wait for a slot: they are not
 * launched now. `route(id)` labels each with what the Router would choose. Pure: every input is passed in. This is the
 * operator's own dispatch (AGENTS.md), not a drain; confirming launches only `start`, through the shared admission.
 */
export function dispatchReview(ids, { ledger, live = null, ready = () => ({ ready: true, reasons: [] }), route = () => 'Orbit decides', ceiling = null, liveRuns = 0, width = 80 } = {}) {
  const inReady = new Set((lensMembers(ledger, live).ready ?? []).map((e) => e.id));
  const byId = new Map((ledger?.rows ?? []).map((r) => [r.id, r]));
  const accepted = [], refused = [];
  for (const id of [...new Set(ids)]) {
    const row = byId.get(id);
    if (!row) { refused.push({ id, why: 'not in the backlog' }); continue; }
    if (!inReady.has(id)) { refused.push({ id, why: 'not in Ready to dispatch' }); continue; }
    const r = ready(row);
    if (!r.ready) { refused.push({ id, why: `not ready: ${(r.reasons ?? []).map((x) => (typeof x === 'string' ? x : x?.detail ?? x?.code ?? '')).filter(Boolean).join('; ') || 'readiness refused it'}` }); continue; }
    const g = guard(id, ledger, live);
    if (g.action !== 'dispatch') { refused.push({ id, why: `${g.action === 'goto' ? 'already in flight' : 'refused'}: ${g.why}` }); continue; }
    accepted.push({ id, title: row.title ?? '', route: route(id) });
  }
  const slots = ceiling === null ? accepted.length : Math.max(0, ceiling - liveRuns);
  const start = accepted.slice(0, slots), wait = accepted.slice(slots);
  const n = (k, one, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
  const line = (glyph, e) => cut(`  ${glyph} ${e.id}  ${e.title}${e.route ? `  · ${e.route}` : ''}`, width);
  const text = [
    B(`DISPATCH ${n(start.length, 'TASK', 'TASKS')} · headless`),
    `  ● ${start.length} start now${ceiling === null ? ' · no ceiling set' : ` · ceiling ${n(ceiling, 'worker')}, ${liveRuns} live`}`,
    ...start.map((e) => line('●', e)),
    ...(wait.length ? [`  ⏸ ${wait.length} wait for a slot: not launched now; they stay marked`, ...wait.map((e) => line('⏸', e))] : []),
    ...(refused.length ? [`  ✗ ${n(refused.length, 'refused task')}, never launched`, ...refused.map((e) => cut(`  ✗ ${e.id}  ${e.why}`, width))] : []),
    '',
    D('  ready checked · admission shared · your own dispatch, not a drain'),
  ].join('\n');
  return { start, wait, refused, text };
}

const scanError = (dir) => { try { return readFileSync(join(dir, 'live.error'), 'utf8').trim().split('\n').at(-1); } catch { return ''; } };
const publish = (file, text) => {
  try { if (readFileSync(file, 'utf8') === text) return; } catch { /* first projection */ }
  writeAtomic(file, text);
};

async function ledgerFor(repo, dir, refresh, stamps = null) {
  const f = join(dir, 'ledger.json');
  if (refresh) { rmSync(f, { force: true }); rmSync(join(dir, 'live.json'), { force: true }); }
  const cached = readJson(f);
  if (cached) return cached;
  const l = await loadLedger(repo, dir, { stamps });
  publish(f, JSON.stringify(l));
  return l;
}

const lensNow = (dir) => (existsSync(join(dir, 'lens')) ? readFileSync(join(dir, 'lens'), 'utf8').trim() : 'ready');
/** The terminal's columns, for the header's wrap: <dir>/cols, which the zsh's first draw and every fzf key keep current. */
const colsNow = (dir) => Number(existsSync(join(dir, 'cols')) ? readFileSync(join(dir, 'cols'), 'utf8') : 0) || 0;
/** The header's last line when _task_select could not sync the main checkout (<dir>/stale holds why). */
const staleLine = (dir) => {
  const why = existsSync(join(dir, 'stale')) ? readFileSync(join(dir, 'stale'), 'utf8').trim() : '';
  return why ? `\n${paint('33', `⚠ not synced with ${trunkRef()}: ${why}. Inspection only: nothing is dispatched until Ops PULL brings it level.`)}` : '';
};

/** Subscriber startup errors are separate from sync and live-scan failures: dispatch still rescans. */
const subscriberLine = (dir) => {
  let why;
  try { why = readFileSync(join(dir, 'subscriber.error'), 'utf8').trim(); } catch { return ''; }
  // Keep one useful cause rather than a Node stack or a multi-line startup diagnostic.
  why = why.split('\n').find(line => /^Error:/.test(line)) ?? why.split('\n').filter(Boolean).at(-1);
  return `\n${paint('33', `⚠ backlog subscriber unavailable: ${flat(why) || 'subscriber exited'}. Automatic refresh stopped.`)}`;
};

/** An id the view can keep a file under (<dir>/preview.<id>): no slash, no leading dot, nothing else odd. */
const fileId = (id) => /^[^/.\0][^/\0]*$/.test(String(id ?? ''));

/**
 * Draw a lens into <dir>/rows and <dir>/header; returns the rows text. A lens key (lensHow set) moves the lens
 * and owns it; the live scan (lensHow null) only redraws the lens on screen and never writes it, re-reading it
 * before it publishes, so a key pressed while it drew wins.
 * Every draw also writes every lens (rows.<lens>, header.<lens>), every row's preview at the pane's width
 * (preview.<id>; map.<id> for the blocker map's rows) and that width (pwidth, written last, so a reader never
 * matches the new width to a preview drawn for the old one): the files the view's lens keys and preview serve
 * with sh alone (ops_view.sh lens and task). Drawing them all costs a few milliseconds in this process; a node
 * start per key cost over 130 (docs/research/ops-latency.md). A row with no detail has no preview file: its
 * preview is the backlog CLI's show, which the view's fallback (this command) runs.
 */
function draw(ledger, dir, lensHow) {
  const live = readJson(join(dir, 'live.json'));
  const members = lensMembers(ledger, live);
  const c = counts(members, live), width = listWidth(colsNow(dir)), pane = paneWidth(colsNow(dir)), stale = staleLine(dir);
  const errors = [holdsUnavailable(live), lanesUnavailable(live?.lanes) && `lanes: unavailable · ${lanesUnavailable(live.lanes)}`].filter(Boolean).join('; ');
  const warning = subscriberLine(dir) + (errors ? `\n⚠ ${errors}` : '') + (ledger.state && ledger.state !== 'fresh' ? `\n⚠ backlog ${ledger.state}; inspect source freshness with orbit backlog-state status` : '');
  for (const l of LENSES) {
    const t = members[l].map((e) => viewRow(e, l)).join('\n');
    publish(join(dir, `rows.${l}`), t ? `${t}\n` : '');
    publish(join(dir, `header.${l}`), `${header(l, c, live?.at, width)}${stale}${warning}\n`);
  }
  for (const r of ledger.rows) if (hasDetail(r) && fileId(r.id)) publish(join(dir, `preview.${r.id}`), previewText(r, ledger, pane, live));
  for (const e of members.map) {
    const m = fileId(e.id) ? mapPreviewText(ledger, e.id, pane, live) : null;
    if (m) publish(join(dir, `map.${e.id}`), m);
  }
  publish(join(dir, 'pwidth'), `${pane}\n`);
  for (let tries = 0; ; tries++) {
    const lens = nextLens(lensNow(dir), lensHow);
    if (lensHow) writeFileSync(join(dir, 'lens'), `${lens}\n`);
    const text = members[lens].map((e) => viewRow(e, lens)).join('\n');
    if (!lensHow && lensNow(dir) !== lens && tries < 3) continue;
    publish(join(dir, 'rows'), text ? `${text}\n` : '');
    publish(join(dir, 'header'), `${header(lens, c, live?.at, width)}${stale}${warning}\n`);
    return text;
  }
}

export async function main(argv, { stdin = () => readFileSync(0, 'utf8') } = {}) {
  const { values: v, positionals } = parseArgs({ args: argv, allowPositionals: true, options: {
    repo: { type: 'string' }, cache: { type: 'string' }, lens: { type: 'string' }, refresh: { type: 'boolean' }, 'count-file': { type: 'string' }, 'pane-file': { type: 'string' },
    'outside-program': { type: 'boolean' }, actions: { type: 'boolean' }, 'no-stranded': { type: 'boolean' }, cols: { type: 'string' }, width: { type: 'string' },
    reuse: { type: 'boolean' },
  } });
  const [cmd, id] = positionals;
  const repo = v.repo ?? process.env.ORBIT_MAIN ?? process.cwd();
  ensureProjectEnv(repo);
  const dir = v.cache;
  if (!dir || !['rows', 'live', 'guard', 'resume-target', 'dispatch-review', 'pane', 'preview', 'full', 'subscribe'].includes(cmd)) {
    throw new Error('usage: backlog_view.mjs rows|live|guard|resume-target|dispatch-review <id>...|pane|preview|full --repo <main> --cache <dir> ...');
  }
  if (cmd === 'resume-target') return laneResumeTarget(id, readJson(join(dir, 'live.json')));
  if (cmd === 'preview' || cmd === 'full') {
    // the row as the list query gave it, from the cached ledger; a row with no summary or criteria (a CLI that
    // gives neither) is the backlog CLI's own show text
    if (!id) throw new Error(`usage: backlog_view.mjs ${cmd} <id> --cache <dir> --width <n>`);
    const width = Math.max(20, Number(v.width) || 80);
    const ledger = await ledgerFor(repo, dir, false);
    const live = readJson(join(dir, 'live.json'));   // the in-flight marks and tags, once the scan has landed
    const map = cmd === 'preview' && lensNow(dir) === 'map' ? mapPreviewText(ledger, id, width, live) : null;
    if (map) return map;
    const row = ledger.rows.find((r) => r.id === id);
    if (!hasDetail(row)) return showFallback(repo, id, width);
    return cmd === 'preview' ? previewText(row, ledger, width, live) : fullText(row, ledger, width, live);
  }
  useHandOut((await loadAdapter({ handOut: defaultHandOut })).handOut);
  // loaded only where rows are drawn: the kind templates it parses cost ~20 ms of a node start
  if (cmd !== 'guard' && builtinBacklog(repo, { cli: backlogCli(), dir: backlogDir() })) {
    const { draftTag } = await import('./readiness.mjs');
    const requireSpec = loadProject(repo).backlog?.requireSpec === true;
    useReadiness(row => draftTag(row, { requireSpec }));
  }
  const cols = v.cols ?? process.env.FZF_COLUMNS;   // fzf gives every key's command its columns
  if (Number(cols) > 0) writeFileSync(join(dir, 'cols'), `${Number(cols)}\n`);
  if (cmd === 'subscribe') {
    const { snapshot } = await import('../lib/backlog-state.mjs');
    await snapshot(repo, { command: 'watch', reply: 'backlog', onSnapshot: state => {
      const ledger = { ...state.ledger, state: state.state, generation: state.generation, observedBaseSha: state.observedBaseSha, observations: state.observations };
      publish(join(dir, 'ledger.json'), JSON.stringify(ledger));
      const live = readJson(join(dir, 'live.json'));
      if (live) {
        ({ marks: live.marks, errors: live.markErrors, observations: live.progressSources } = progressFromSnapshot(state));
        publish(join(dir, 'live.json'), JSON.stringify(live));
      }
      draw(ledger, dir, null);
      publish(join(dir, 'gen'), `${state.generation}\n`);
      const members = lensMembers(ledger, live);
      const line = countsLine(counts(members, live));
      if (v['count-file']) publish(v['count-file'], `${line}\n`);
      if (v['pane-file']) publish(v['pane-file'], `${line}\n${state.state} · base ${state.observedBaseSha}\n` +
        members.ready.slice(0, 6).map(e => viewRow(e, 'ready').split('\t')[2]).join('\n') + '\n');
    } });
    return '';
  }
  if (cmd === 'live') {
    const live = parseLive(stdin());
    // the guard's own rescan skips it: a task stranded on a branch is not in the ledger, so it is refused anyway
    try { live.stranded = v['no-stranded'] ? [] : scanStranded(repo).tasks; } catch { live.stranded = []; }
    // --reuse: the menu's background collection. Dispatch's own scan never passes it.
    const stamps = v.reuse ? await reuseStamps(repo) : null;
    ({ marks: live.marks, errors: live.markErrors, observations: live.progressSources } = await gatherMarks(live.worktrees, dir, repo, { stamps }));
    if (stamps?.reused.length) live.marksReadAt = Math.min(...stamps.reused);
    // the tasks the live batch runs will take; loaded here only, so the other commands skip chain/'s imports
    const { scanBatchClaims, batchRunsDir } = await import('./batch_claims.mjs');
    ({ claims: live.batch, errors: live.batchErrors } = scanBatchClaims(batchRunsDir(repo), { root: repo }));
    const ledger = readJson(join(dir, 'ledger.json'));
    live.lanes = await readLanes(repo);
    live.program = {};
    live.programErrors = {};
    live.at = Date.now();
    publish(join(dir, 'live.json'), JSON.stringify(live));
    if (ledger) draw(ledger, dir, null);
    const gen = Number(existsSync(join(dir, 'gen')) ? readFileSync(join(dir, 'gen'), 'utf8') : 0) || 0;
    publish(join(dir, 'gen'), `${gen + 1}\n`);
    return '';
  }
  const ledger = cmd === 'guard' || cmd === 'dispatch-review' ? await loadLedger(repo, dir, { authoritative: true }) : await ledgerFor(repo, dir, v.refresh, v.reuse && cmd === 'rows' ? await reuseStamps(repo) : null);
  if (cmd === 'rows') {
    const t = draw(ledger, dir, v.lens ?? null);
    // refresh-preview: the row under the cursor may stay the same, and the map lens draws its preview differently
    if (v.actions) return `transform-header(cat ${shq(join(dir, 'header'))})+reload-sync(cat ${shq(join(dir, 'rows'))})+refresh-preview\n`;
    return t ? `${t}\n` : '';
  }
  const live = readJson(join(dir, 'live.json'));
  if (cmd === 'guard') { const g = guard(id, ledger, live, { outsideProgram: v['outside-program'], scanError: scanError(dir) }); return `${g.action}\t${flat(g.why)}\t${flat(g.where)}\n`; }
  if (cmd === 'dispatch-review') {
    // The marked ids, the project's readiness rule, the drain grant's worker ceiling, the live headless runs and each
    // task's routed model (the dispatch chooser's own bounded preview): the review, and the ids to start beside it.
    const { readiness } = await import('./readiness.mjs');
    const { readGrant } = await import('./drain.mjs');
    const { liveRuns } = await import('../lib/admission.mjs');
    const { loadProject } = await import('../plugin/lib/config.mjs');
    const requireSpec = loadProject(repo).backlog?.requireSpec === true;
    const grant = readGrant(repo);
    const root = process.env.ORBIT_STATE_DIR ? join(process.env.ORBIT_STATE_DIR, 'dispatch') : join(repo, '.orbit', 'dispatch');
    const chooser = fileURLToPath(new URL('./router_dispatch_choice.mjs', import.meta.url));
    const route = (task) => {
      const r = spawnSync(process.execPath, [chooser, repo, task], { encoding: 'utf8', timeout: 6000 });
      const label = r.status === 0 ? r.stdout.trim() : '';
      return dispatchRouteLabel(label);
    };
    const review = dispatchReview(positionals.slice(1), { ledger, live, ready: (row) => readiness(row, { requireSpec }), route,
      ceiling: grant.problem ? null : grant.workers ?? null, liveRuns: liveRuns(root).length, width: Number(v.width) || 80 });
    writeFileSync(join(dir, 'dispatch.start'), review.start.map((e) => e.id).join('\n') + (review.start.length ? '\n' : ''));
    writeFileSync(join(dir, 'dispatch.ceiling'), grant.problem || !grant.workers ? '' : String(grant.workers));
    return `${review.text}\n`;
  }
  // pane: the counts, then the first few rows of the lenses that ask something of you
  const members = lensMembers(ledger, live);
  const c = counts(members, live);
  if (v['count-file']) writeFileSync(v['count-file'], `${countsLine(c)}\n`);
  const plain = (e, lens) => viewRow(e, lens).split('\t')[2];
  const out = [B(countsLine(c)), ''];
  const lanesError = lanesUnavailable(live?.lanes);
  if (lanesError) out.push(R(`lanes: unavailable · ${lanesError}`));
  // A kept answer says how old it is: this pane is a display, and dispatch reads the backlog again.
  const readAt = Math.min(ledger.readAt ?? Infinity, live?.marksReadAt ?? Infinity), age = Math.floor((Date.now() - readAt) / 1000);
  if (Number.isFinite(readAt) && age >= 15) out.splice(1, 0, D(`backlog read ${age} s ago, unchanged since`));
  const section = (title, rows, lens, n) => {
    if (!rows.length) return;
    out.push(B(title));
    for (const e of rows.slice(0, n)) out.push(`  ${plain(e, lens)}`);
    if (rows.length > n) out.push(D(`  … ${rows.length - n} more`));
    out.push('');
  };
  const unlanded = (ledger.observations ?? []).filter(o => o.delivery === 'unlanded-new');
  if (unlanded.length) out.push(B('New tasks not landed (not dispatchable)'), ...unlanded.map(o => `  ${o.task} · ${home(o.worktree)}`), '');
  section('Waiting on you', members.flight.filter((r) => r.tag?.kind === 'agent' && r.tag.state === 'waiting'), 'flight', 5);
  section('Ready to dispatch', members.ready, 'ready', 6);
  section('For me', members.me, 'me', 6);
  return `${out.join('\n')}\n`;
}

// Stdin and embedded callers need not have a resolvable entry file; keep symlink CLI invocation.
const isMain = (() => {
  try { return Boolean(process.argv[1]) && fileURLToPath(import.meta.url) === realpathSync(process.argv[1]); }
  catch { return false; }
})();
if (isMain) {
  main(process.argv.slice(2)).then((out) => process.stdout.write(out), (e) => {
    process.stderr.write(`backlog_view: ${e.message}\n`);
    process.exit(e.code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION' || /^usage/.test(e.message) ? 2 : 1);
  });
}
