// seedling_split_launch.mjs: admission, launch and recovery of the children of an approved Seedling split
// (docs/research/seedling-splits.md; docs/OPS-MENU.md, "Launch an approved split"). Ops → SEEDLING's ctrl-l runs
// _wt_seedling_split_launch (ops/agents.zsh), which calls this file once to admit the split, then once per child to
// claim it, opens its tab through _agent_tab and records the outcome.
//
//   node seedling_split_launch.mjs admit <main> <note> [receipt]   reserve every approved child, or hold (exit 3)
//   node seedling_split_launch.mjs waiting <main> <note>           the reserved children with no attempt yet
//   node seedling_split_launch.mjs claim <main> <note> <child>     write-ahead claim, then: provider, dir, title,
//                                                                  term file, launch id, the tab command
//   node seedling_split_launch.mjs opened|open-failed <main> <note> <child> <launch>
//   node seedling_split_launch.mjs exited <main> <note> <child> <launch> <status>   the tab's host tail
//   node seedling_split_launch.mjs status <main> <note>             recover by launch identity, then report
//   node seedling_split_launch.mjs release <main> <note> <child>    confirm a dead unknown attempt, freeing its slot
//   node seedling_split_launch.mjs rename <main> <note> <child> <alias>
//   node seedling_split_launch.mjs resume <main> <note> <child>     refused: a child never reopens in the background
//
// Authority. Only the current approved receipt in the host review ledger (ops/seedling_split_review.mjs) admits a
// split; a note, header, transcript or child output supplies none. The project's brainstorm.splitMaxChildren (default 0,
// disabled) caps the outstanding children of every parent together. Admission holds the project lock, then the parent's
// review lock: it counts reserved, starting, opened and unknown children in every parent's launch ledger, rechecks
// the pinned commit, each provider's executable, the private result root and fresh machine and provider headroom
// (chain/headroom.mjs), and reserves the whole roster at once or none of it.
//
// Isolation. Each child runs on the existing provider command builder (brainstorm.mjs launch) with no backlog worktree,
// landing tail, saved-note recovery, Socrates server or adapter brief: its cwd is a detached checkout pinned at the
// approved SHA (locked "ops seedling split snapshot", so a shared-space refresh or wt clean cannot move it) and its one
// writable folder is a private result directory outside the ideas folder, every worktree and the main checkout. Every
// component of that directory is created by the host and refused when it is a link.
//
// At most once. A claim persists `starting` with a fresh launch id before the tab opens. A crash on either side of the
// tab leaves `starting`: recovery reattaches only to a live process whose argv carries that exact launch marker, and
// shows anything else as unknown, keeping its slot until `release` confirms it dead. Nothing is ever claimed twice.
import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { accessSync, constants, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join, sep } from 'node:path';
import { isMain } from '../lib/is-main.mjs';
import { CHAIN } from '../chain/plan-check.mjs';
import { judgeHeadroom, judgeMachine, machineReaders, thresholdsFrom } from '../chain/headroom.mjs';
import { autonomy } from '../plugin/lib/autonomy.mjs';
import { loadProject } from '../plugin/lib/config.mjs';
import { acquireHeldLock, withLock, writeAtomic } from '../plugin/lib/state.mjs';
import { listTrees } from '../plugin/lib/worktree-owner.mjs';
import { brainstormProject, checkCodexSeedling, codexArgs, codexEffectiveServers, givenSeedlingTmp, launch, removeSeedlingTmp, seedlingServers, seedlingTmp, sq } from './brainstorm.mjs';
import { childBrief } from './brainstorm_brief.mjs';
import { readSeedling, writeSeedlingHeader } from './seedling.mjs';
import { approvedSplit, readLaunch, readSplitLedger, splitLocation } from './seedling_split_review.mjs';

export const SNAPSHOT_LOCK = 'ops seedling split snapshot';
export const PROVIDERS = ['claude', 'codex'];
/** States that hold a project slot. */
export const HOLDING = ['reserved', 'starting', 'opened', 'unknown'];
const RESULT_STATUS = /^Status: (complete|partial|declined)\b/m;
const hash = (value) => createHash('sha256').update(value).digest('hex');
const controls = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu;
const control = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u;
const shown = (text) => String(text ?? '').replace(controls, ' ');
export const childMarker = (launchId) => `[orbit-seedling-child:${launchId}]`;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** A refusal that starts nothing: shown to the operator with its reason (CLI exit 3). */
export class Hold extends Error {}

const launchFile = (ctx) => ctx.file.replace(/\.json$/, '.launch.json');
const projectLock = (ctx) => join(dirname(ctx.file), '.launch.lock');
const attemptsDir = (ctx) => join(dirname(ctx.file), 'attempts');

const saveLaunch = (ctx, ledger) => writeAtomic(launchFile(ctx), `${JSON.stringify(ledger, null, 2)}\n`);

/** Every parent's launch ledger in the project, for the shared cap. One that cannot be read holds admission. */
function projectLedgers(ctx) {
  const dir = dirname(ctx.file);
  let names = [];
  try { names = readdirSync(dir); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  return names.filter((n) => n.endsWith('.launch.json')).map((n) => {
    try { return { file: join(dir, n), ledger: JSON.parse(readFileSync(join(dir, n), 'utf8')) }; }
    catch { throw new Hold(`Cannot count outstanding children: ${n} is unreadable. Inspect it before launching.`); }
  });
}

/** Rows of every wave in the given ledgers that hold a slot, by state. */
export function slotCounts(ledgers) {
  const counts = { reserved: 0, starting: 0, opened: 0, unknown: 0 };
  for (const ledger of ledgers) for (const wave of ledger.waves ?? []) for (const row of wave.rows ?? []) {
    if (HOLDING.includes(row.state)) counts[row.state]++;
  }
  return { ...counts, total: counts.reserved + counts.starting + counts.opened + counts.unknown };
}

const isNone = (r) => r === null || r === undefined || (typeof r === 'object' && 'value' in r && r.value === null);

/**
 * Why fresh headroom holds this roster, as reasons (empty: it fits). Memory, processes and each selected provider's
 * account windows must be read: an indeterminate reading holds, as does any machine or provider block.
 * occupied: the project's live split sessions plus the parent.
 */
export function headroomHolds({ readings, providers, occupied, thresholds = thresholdsFrom(CHAIN.headroom) }) {
  const reasons = [];
  for (const key of ['memory', 'processes', ...providers]) {
    if (isNone(readings[key])) reasons.push(`${key} headroom is indeterminate (${readings[key]?.reason ?? 'not read'})`);
  }
  reasons.push(...judgeMachine(readings, thresholds).block.map((b) => b.detail));
  for (const provider of providers) {
    if (isNone(readings[provider])) continue;
    const verdict = judgeHeadroom(readings, thresholds, { provider, occupied });
    reasons.push(...verdict.block.filter((b) => b.provider === provider).map((b) => b.detail));
  }
  return [...new Set(reasons)];
}

/** This machine's fresh readings for the keys admission judges. Never runs gh. */
function freshReadings({ main, env }) {
  const readers = machineReaders({ main, env, cachedOnly: true });
  const read = (key) => { try { return readers[key](); } catch (e) { return { value: null, reason: `${key}: ${e.message}` }; } };
  return { at: Date.now(), memory: read('memory'), processes: read('processes'), claude: read('claude'), codex: read('codex') };
}

/** The provider's executable on PATH, or null. */
export function providerPath(provider, env = process.env) {
  for (const dir of String(env.PATH ?? '').split(delimiter).filter(Boolean)) {
    const file = join(dir, provider);
    try { accessSync(file, constants.X_OK); if (lstatSync(file).isDirectory()) continue; return file; } catch { /* next */ }
  }
  return null;
}

const inside = (path, root) => path === root || path.startsWith(root + sep);
const realish = (path) => { try { return realpathSync(path); } catch { return path; } };

/** The host-owned root of every child result directory in this project, outside all session write roots. */
function resultRoot(ctx, project, env) {
  const state = env.XDG_STATE_HOME || join(env.HOME || homedir(), '.local', 'state');
  mkdirSync(join(state, 'orbit', 'seedling-children'), { recursive: true, mode: 0o700 });
  const root = realpathSync(join(state, 'orbit', 'seedling-children'));
  const roots = [ctx.ideas, project.main, project.worktrees, project.brainstorm].map(realish);
  for (const tree of listTrees(ctx.project)) if (tree.branch?.startsWith('chore/mint-brainstorm-')) roots.push(realish(tree.path));
  if (roots.some((r) => inside(root, r) || inside(r, root))) {
    throw new Hold(`Child results need a host folder outside every session write root; ${root} overlaps one.`);
  }
  return root;
}

/** root/parts..., each component created here as a private folder, never a link or a file someone planted. */
function privateDir(root, parts) {
  let dir = root;
  for (const part of parts) {
    if (!/^[A-Za-z0-9_-]+$/.test(part)) throw new Hold(`Unsafe child path component ${JSON.stringify(shown(part))}.`);
    dir = join(dir, part);
    try { mkdirSync(dir, { mode: 0o700 }); } catch (e) { if (e.code !== 'EEXIST') throw e; }
    const st = lstatSync(dir);
    if (st.isSymbolicLink() || !st.isDirectory()) throw new Hold(`Isolation unavailable: ${dir} is a link or a file, not a private folder; remove it before launching.`);
  }
  if (realpathSync(dir) !== dir) throw new Hold(`Isolation unavailable: ${dir} resolves elsewhere.`);
  return dir;
}

const git = (args, opts = {}) => spawnSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { encoding: 'utf8', ...opts });

/**
 * The detached checkout pinned at sha that the split's children read, made once per parent and SHA and locked with
 * SNAPSHOT_LOCK. A path held by anything else (the shared space, a moved checkout) holds the split.
 */
function ensureSnapshot(ctx, project, parent, sha) {
  const path = join(project.worktrees, `seedling-split-${parent.slice(0, 8)}-${sha.slice(0, 12)}`);
  if (inside(realish(path), realish(project.brainstorm)) || inside(realish(project.brainstorm), realish(path))) {
    throw new Hold('Isolation unavailable: the pinned checkout would share the brainstorm space, which a refresh moves.');
  }
  if (!existsSync(path)) {
    mkdirSync(project.worktrees, { recursive: true });
    const add = git(['-C', ctx.project, 'worktree', 'add', '-q', '--detach', '--lock', '--reason', SNAPSHOT_LOCK, path, sha]);
    if (add.status !== 0) throw new Hold(`Isolation unavailable: could not pin a checkout at ${sha}: ${shown(add.stderr).trim().slice(0, 300)}`);
  }
  const real = realpathSync(path);
  const tree = listTrees(ctx.project).find((t) => realish(t.path) === real);
  const head = git(['-C', real, 'rev-parse', 'HEAD']).stdout?.trim();
  if (tree?.locked !== SNAPSHOT_LOCK || head !== sha) {
    throw new Hold(`Isolation unavailable: ${real} is not the split's checkout pinned at ${sha}; move it aside and retry.`);
  }
  return real;
}

function retireSnapshot(ctx, ledger, path) {
  if (!path || ledger.waves.some((w) => w.snapshot === path && w.rows.some((r) => HOLDING.includes(r.state)))) return;
  git(['-C', ctx.project, 'worktree', 'unlock', path]);
  const removed = git(['-C', ctx.project, 'worktree', 'remove', '--force', path]);
  for (const wave of ledger.waves) if (wave.snapshot === path && removed.status === 0) wave.snapshotRetired = true;
}

/** Withdraw unissued starts whose receipt is no longer the current approval. Claimed attempts keep their record. */
function withdrawStale(ctx, ledger) {
  let changed = false;
  for (const wave of ledger.waves) {
    if (approvedSplit(ctx.project, ctx.note, wave.receipt)) continue;
    for (const row of wave.rows) {
      if (row.state !== 'reserved') continue;
      Object.assign(row, { state: 'withdrawn', reason: 'its approval was superseded or revoked before it started' });
      changed = true;
    }
  }
  return changed;
}

/** Under the project lock, then the parent's review lock (the order every caller takes). */
function locked(main, note, fn) {
  const ctx = splitLocation(main, note);
  const release = acquireHeldLock(projectLock(ctx), { waitMs: 15_000 });
  try { return withLock(`${ctx.file}.lock`, () => fn(ctx)); } finally { release(); }
}

/**
 * Admit the approved roster: reserve every child at once, replay an earlier reservation of the same receipt, or throw
 * Hold with the reason and reserve nothing. readings: injected headroom (tests of the pure rule only).
 */
export function admitSplit({ main, note, receipt = null, env = process.env, readings = null }) {
  return locked(main, note, (ctx) => {
    const project = loadProject(ctx.project);
    const cap = brainstormProject(project).splitMaxChildren;
    const review = readSplitLedger(ctx);
    const current = review?.versions.at(-1);
    const wanted = receipt ?? (current?.state === 'approved' ? current.receipt : null);
    const split = wanted ? approvedSplit(ctx.project, ctx.note, wanted) : null;
    let ledger = readLaunch(ctx);
    if (ledger && withdrawStale(ctx, ledger)) saveLaunch(ctx, ledger);
    const replay = ledger?.waves.find((w) => w.receipt === wanted);
    if (split && replay) return { replay: true, ctx, ledger, wave: replay, cap };
    if (!(cap > 0)) throw new Hold('Seedling split launches are disabled: brainstorm.splitMaxChildren is 0 in this project\'s Orbit config. Zero children started.');
    if (!split) throw new Hold(`No current approved split receipt for this parent${receipt ? ` (${shown(receipt)} is stale, revoked or never issued)` : ''}. Review it again with ctrl-r. Zero children started.`);
    const providers = [...new Set(split.children.map((c) => c.provider))];
    const missing = providers.filter((p) => !PROVIDERS.includes(p) || !providerPath(p, env));
    if (missing.length) throw new Hold(`Provider unavailable: ${missing.join(', ')} is not on PATH. Zero children started.`);
    const commit = git(['-C', ctx.project, 'rev-parse', '--verify', `${split.checkout}^{commit}`]);
    if (commit.status !== 0 || commit.stdout.trim() !== split.checkout) throw new Hold(`The pinned commit ${split.checkout} is unavailable. Zero children started.`);
    const root = resultRoot(ctx, project, env);
    privateDir(root, [hash(ctx.project).slice(0, 16), split.parent]);
    const ledgers = projectLedgers(ctx).map((l) => l.ledger);
    const slots = slotCounts(ledgers);
    const free = cap - slots.total;
    if (split.children.length > free) {
      throw new Hold(`Insufficient capacity: ${split.children.length} children need slots and ${Math.max(free, 0)} of brainstorm.splitMaxChildren ${cap} remain (${slots.opened} live, ${slots.starting + slots.unknown} uncertain, ${slots.reserved} reserved). Zero children started.`);
    }
    const holds = headroomHolds({ readings: readings ?? freshReadings({ main: ctx.project, env }), providers, occupied: slots.opened + slots.starting + slots.unknown + 1 });
    if (holds.length) throw new Hold(`Headroom holds this split: ${holds.join('; ')}. Zero children started.`);
    const snapshot = ensureSnapshot(ctx, project, split.parent, split.checkout);
    ledger ??= { schema: 1, binding: ctx.binding, note: ctx.note, parent: split.parent, waves: [] };
    const wave = {
      receipt: wanted, digest: current.digest, proposal: split.proposal, revision: split.revision, checkout: split.checkout,
      concurrency: split.concurrency, snapshot, admittedAt: new Date().toISOString(),
      rows: split.children.map((c) => ({ id: c.id, name: c.name, alias: null, renames: [], provider: c.provider, state: 'reserved', reason: null, attempt: null })),
    };
    ledger.waves.push(wave);
    saveLaunch(ctx, ledger);
    return { replay: false, ctx, ledger, wave, cap };
  });
}

const currentWave = (ledger) => ledger?.waves.at(-1) ?? null;

/** Reserved children of the current wave with no attempt, in roster order. */
export function waitingChildren({ main, note }) {
  return locked(main, note, (ctx) => {
    const ledger = readLaunch(ctx);
    if (ledger && withdrawStale(ctx, ledger)) saveLaunch(ctx, ledger);
    return (currentWave(ledger)?.rows ?? []).filter((r) => r.state === 'reserved').map((r) => r.id);
  });
}

function findRow(ledger, child, launchId = null) {
  for (const wave of [...(ledger?.waves ?? [])].reverse()) {
    const row = wave.rows.find((r) => r.id === child && (!launchId || r.attempt?.launch === launchId));
    if (row) return { wave, row };
  }
  return {};
}

/**
 * Claim one reserved child and build its tab command. The claim (state starting, a fresh launch id, its private
 * result folder and, for Codex, its temporary folder) is saved before anything can open a tab; a build that fails
 * afterwards (provider gone, policy refused) marks the attempt failed with its reason, removes the temporary folder and
 * frees the slot, since no tab was issued.
 */
export function claimChild({ main, note, child, env = process.env, ops = import.meta.dirname }) {
  const claim = locked(main, note, (ctx) => {
    const ledger = readLaunch(ctx);
    if (!ledger) throw new Hold('This parent has no admitted split.');
    if (withdrawStale(ctx, ledger)) saveLaunch(ctx, ledger);
    const wave = currentWave(ledger), row = wave.rows.find((r) => r.id === child);
    if (!row) throw new Hold(`${shown(child)} is not in the admitted roster.`);
    if (row.state !== 'reserved') throw new Hold(`${child} is already ${row.state}: an attempt is never started twice.`);
    const split = approvedSplit(ctx.project, ctx.note, wave.receipt);
    const project = loadProject(ctx.project);
    const launchId = randomUUID();
    const result = privateDir(resultRoot(ctx, project, env), [hash(ctx.project).slice(0, 16), ledger.parent, child, launchId]);
    mkdirSync(attemptsDir(ctx), { recursive: true, mode: 0o700 });
    row.state = 'starting';
    row.attempt = { launch: launchId, session: row.provider === 'claude' ? launchId : null, result, note: join(result, 'result.md'),
      term: join(attemptsDir(ctx), `${launchId}.term`), tab: null, claimedAt: new Date().toISOString(), exit: null,
      // Recorded, so that open-failed can remove it too (T-MXA6QETF1E7Z).
      tmp: row.provider === 'codex' ? seedlingTmp() : null };
    try { saveLaunch(ctx, ledger); } catch (e) { removeSeedlingTmp(row.attempt.tmp); throw e; }
    return { ctx, project, split, wave, row: structuredClone(row) };
  });
  const { ctx, project, split, wave, row } = claim;
  try {
    if (!providerPath(row.provider, env)) throw new Error(`provider unavailable: ${row.provider} is not on PATH`);
    const built = childCommand({ ctx, project, split, wave, row, env, ops });
    return { provider: row.provider, dir: wave.snapshot, title: built.title, term: row.attempt.term, launch: row.attempt.launch, command: built.command };
  } catch (e) {
    removeSeedlingTmp(row.attempt.tmp);   // no tab, no folder
    const reason = shown(e.message).slice(0, 400);
    locked(main, note, (ctx2) => {
      const ledger = readLaunch(ctx2);
      const found = findRow(ledger, child, row.attempt.launch).row;
      if (found?.state === 'starting') Object.assign(found, { state: 'failed', reason: `not opened: ${reason}` });
      saveLaunch(ctx2, ledger);
    });
    throw new Hold(`${child} failed before its tab opened: ${reason}`);
  }
}

/** The provider command for a claimed child, through the ordinary builder with every grant beyond its result removed. */
function childCommand({ ctx, project, split, wave, row, env, ops }) {
  const bs = brainstormProject(project);
  const servers = seedlingServers(bs);
  const yolo = autonomy(ctx.project).yolo;
  const { result, note, launch: launchId } = row.attempt;
  const topic = `split ${row.id}: ${row.name}`;
  writeSeedlingHeader({ note, ideas: result, main: ctx.project, topic, provider: row.provider, session: row.attempt.session, launch: launchId });
  const serverList = row.provider === 'codex' ? codexEffectiveServers({
    config: codexArgs({ main: ctx.project, ideas: result, brief: '', servers, yolo, env }).slice(0, -1), dir: wave.snapshot, env,
  }) : null;
  const { tmp } = row.attempt;
  const brief = childBrief({ agent: row.provider, split, child: split.children.find((c) => c.id === row.id), note, dir: wave.snapshot });
  const built = launch({
    agent: row.provider, topic, dir: wave.snapshot, main: ctx.project, wt: project.worktrees, sha: wave.checkout, ideas: result, env,
    project: bs, briefFor: () => brief, backlog: null, serverList, yolo, session: launchId, note, context: { source: 'fresh' },
    // No direct operator prompt: a child records its questions in its result for the parent.
    socrates: false, marker: childMarker(launchId), tmp, deny: ['AskUserQuestion'],
  });
  if (built.config) checkCodexSeedling({ config: built.config, dir: wave.snapshot, main: ctx.project, servers, ui: built.ui, uiDesign: bs.uiDesign, env });
  const host = ['node', join(ops, 'seedling_split_launch.mjs'), 'exited', ctx.project, ctx.note, row.id, launchId];
  // The temporary folder goes as soon as the agent exits, before the host step, so a Ctrl-C there cannot keep it;
  // `command`, since the tab's shell is the operator's interactive zsh, where rm may be an alias or a function.
  let command = `${built.command}; _seedling_agent_status=$?`;
  if (tmp) command += `; command rm -rf -- ${sq(tmp)}`;
  command += `; ${host.map(sq).join(' ')} "$_seedling_agent_status"; (exit "$_seedling_agent_status")`;
  return { title: built.title, command };
}

const readTerm = (file) => { for (const f of [file, `${file}.tmp`]) { try { const id = readFileSync(f, 'utf8').trim(); if (id) return id; } catch { /* none */ } } return null; };

/**
 * The tab opened: record its terminal id. The tab opener failed: the tab may exist, so the attempt is unknown, and its
 * temporary folder goes (a tab that did open only loses its scratch space). Only a private orbit-seedling-* folder of
 * this user's is removed, whatever path the ledger names.
 */
export function recordOpen({ main, note, child, launch: launchId, ok }) {
  return locked(main, note, (ctx) => {
    const ledger = readLaunch(ctx);
    const { row } = findRow(ledger, child, launchId);
    if (!row || !['starting', 'unknown'].includes(row.state)) return row?.state ?? 'unknown';
    row.attempt.tab = readTerm(row.attempt.term);
    if (ok) Object.assign(row, { state: 'opened', reason: null });
    else {
      Object.assign(row, { state: 'unknown', reason: 'the tab opener failed after the claim; a tab may exist' });
      if (row.attempt.tmp) { try { removeSeedlingTmp(givenSeedlingTmp(row.attempt.tmp)); } catch { /* gone already, or not ours to remove */ } }
    }
    saveLaunch(ctx, ledger);
    return row.state;
  });
}

/** The tab's host tail, after the child's agent exits: bind its result to this exact attempt. */
export function recordExit({ main, note, child, launch: launchId, status }) {
  return locked(main, note, (ctx) => {
    const ledger = readLaunch(ctx);
    const { wave, row } = findRow(ledger, child, launchId);
    if (!row || !['starting', 'opened', 'unknown'].includes(row.state)) return row?.state ?? 'unknown';
    const exit = Number.parseInt(status, 10);
    let body = '', session = row.attempt.session;
    try {
      const saved = readSeedling({ note: row.attempt.note, ideas: row.attempt.result, main: ctx.project });
      body = saved?.text ?? '';
      if (row.provider === 'codex' && uuid.test(saved?.session ?? '')) session = saved.session;
    } catch { /* an unreadable or foreign result is no result */ }
    // The host header never writes a Status line: only the child's own result does.
    const found = body.match(RESULT_STATUS);
    const state = found?.[1] === 'declined' ? 'declined' : found ? 'returned' : Number.isInteger(exit) && exit !== 0 ? 'failed' : 'missing';
    const reason = state === 'failed' ? `exited ${exit} without a result` : state === 'missing' ? 'exited without a Status line in its result' : null;
    Object.assign(row, { state, reason });
    Object.assign(row.attempt, { exit: Number.isInteger(exit) ? exit : null, exitedAt: new Date().toISOString(), session, tab: row.attempt.tab ?? readTerm(row.attempt.term) });
    retireSnapshot(ctx, ledger, wave.snapshot);
    saveLaunch(ctx, ledger);
    return state;
  });
}

/** Command lines of this user's processes, or null when ps cannot say. */
export function processLines(env = process.env) {
  const r = spawnSync('ps', ['-ww', '-e', '-o', 'args='], { encoding: 'utf8', env, maxBuffer: 64 * 1024 * 1024 });
  return r.status === 0 ? r.stdout.split('\n') : null;
}

/**
 * Recover by launch identity, then report. A process carrying an attempt's exact marker reattaches it (opened); a
 * starting or opened attempt with none is unknown and keeps its slot. Topic, thread and pid confer nothing.
 */
export function splitStatus({ main, note, env = process.env, lines = processLines(env) }) {
  return locked(main, note, (ctx) => {
    const ledger = readLaunch(ctx);
    if (!ledger) return { ctx, ledger: null, text: 'No split launched for this parent.' };
    let changed = withdrawStale(ctx, ledger);
    const seen = new Map();
    for (const wave of ledger.waves) for (const row of wave.rows) {
      if (!['starting', 'opened', 'unknown'].includes(row.state) || !lines) continue;
      const live = lines.some((l) => l.includes(childMarker(row.attempt.launch)));
      seen.set(row.attempt.launch, live);
      const tab = readTerm(row.attempt.term);
      if (tab && !row.attempt.tab) { row.attempt.tab = tab; changed = true; }   // evidence of a created tab, recorded or not
      if (live && row.state !== 'opened') { Object.assign(row, { state: 'opened', reason: 'reattached to its live session' }); changed = true; }
      else if (!live && row.state === 'starting') {
        Object.assign(row, { state: 'unknown', reason: tab ? `tab ${tab} was created but its launch was not recorded; no live session carries its launch id` : 'claimed, but no tab was recorded and no live session carries its launch id' });
        changed = true;
      }
      // A recorded tab is not ambiguous: it stays opened, its liveness shown, until its exit or a release.
    }
    if (changed) saveLaunch(ctx, ledger);
    const all = projectLedgers(ctx).map((l) => l.ledger);
    const cap = brainstormProject(loadProject(ctx.project)).splitMaxChildren;
    return { ctx, ledger, text: statusText(ledger, { cap, project: slotCounts(all), seen }) };
  });
}

/** The visible report: approved against actual counts, then one line per child. seen: launch id → live. */
export function statusText(ledger, { cap, project, seen = new Map() }) {
  const wave = currentWave(ledger);
  const n = (state) => wave.rows.filter((r) => r.state === state).length;
  const started = wave.rows.filter((r) => r.attempt?.tab || ['opened', 'returned', 'missing', 'declined'].includes(r.state)).length;
  const lines = [
    `Split ${wave.proposal} revision ${wave.revision} · parent ${ledger.parent} · receipt ${wave.receipt}`,
    `requested ${wave.concurrency} · approved ${wave.rows.length} · reserved ${wave.rows.filter((r) => HOLDING.includes(r.state)).length} · started ${started} · waiting ${n('reserved')} · unknown ${n('starting') + n('unknown')} · returned ${n('returned')} · missing ${n('missing')} · declined ${n('declined')} · failed ${n('failed')} · withdrawn ${n('withdrawn')} · released ${n('released')}`,
    `Project slots: ${project.total} of brainstorm.splitMaxChildren ${cap} held (${project.opened} live, ${project.starting + project.unknown} uncertain, ${project.reserved} reserved)`,
    `Pinned checkout: ${wave.snapshot} at ${wave.checkout}${wave.snapshotRetired ? ' (retired)' : ''}`,
  ];
  for (const row of wave.rows) {
    const a = row.attempt;
    const session = !a ? '' : row.provider === 'claude' ? ` · session ${a.session} (host-bound)`
      : a.session ? ` · session ${a.session} (reported by its notifier)` : ' · session unverified (no Codex notification)';
    const label = row.alias ? `${shown(row.alias)} (approved as ${shown(row.name)})` : shown(row.name);
    const live = row.state === 'opened' && seen.has(a.launch) ? (seen.get(a.launch) ? ' · live' : ' · no live session seen') : '';
    lines.push(`Child ${row.id} · ${label} · ${row.provider} · ${row.state}${row.reason ? ` (${shown(row.reason)})` : ''}${live}${a?.tab ? ` · tab ${shown(a.tab)}` : ''}${session}${a ? ` · launch ${a.launch} · result ${a.note}` : ''}`);
  }
  return lines.join('\n');
}

/** Free an unknown or abandoned attempt's slot once no live session carries its launch id. */
export function releaseChild({ main, note, child, env = process.env, lines = processLines(env) }) {
  return locked(main, note, (ctx) => {
    const ledger = readLaunch(ctx);
    const { wave, row } = findRow(ledger, child);
    if (!row || !['starting', 'opened', 'unknown'].includes(row.state)) throw new Hold(`${shown(child)} holds no uncertain slot to release.`);
    if (!lines) throw new Hold('Cannot list processes, so cannot confirm the attempt ended; its slot stays held.');
    if (lines.some((l) => l.includes(childMarker(row.attempt.launch)))) throw new Hold(`${child} is live (launch ${row.attempt.launch}); close its tab first.`);
    Object.assign(row, { state: 'released', reason: 'released by the operator after confirming no live session' });
    retireSnapshot(ctx, ledger, wave.snapshot);
    saveLaunch(ctx, ledger);
    return row.state;
  });
}

/** A new display alias. The approved name, child id, attempt and result binding never change. */
export function renameChild({ main, note, child, alias }) {
  if (typeof alias !== 'string' || !alias.trim() || control.test(alias) || alias.length > 120) throw new Hold('An alias is one line of plain text.');
  return locked(main, note, (ctx) => {
    const ledger = readLaunch(ctx);
    const { row } = findRow(ledger, child);
    if (!row) throw new Hold(`${shown(child)} is not in an admitted roster.`);
    row.renames.push({ from: row.alias ?? row.name, to: alias, at: new Date().toISOString() });
    row.alias = alias;
    saveLaunch(ctx, ledger);
    return row;
  });
}

/** A child never reopens from here: an ambiguous attempt stays unknown, and a new attempt needs a fresh parent review. */
export function resumeChild({ main, note, child }) {
  return locked(main, note, (ctx) => {
    const { row } = findRow(readLaunch(ctx), child);
    if (!row) throw new Hold(`${shown(child)} is not in an admitted roster.`);
    if (!row.attempt) throw new Hold(`${child} has no attempt to resume.`);
    if (['starting', 'unknown'].includes(row.state)) throw new Hold(`${child} is ${row.state}: an ambiguous attempt is never reopened. Release it once confirmed dead.`);
    if (row.provider === 'codex') throw new Hold(`${child} cannot resume: the policy of a Codex resume cannot be checked, and its session is ${row.attempt.session ? 'only reported by its notifier' : 'unverified (no Codex notification)'}. Ask the parent for a fresh attempt.`);
    throw new Hold(`${child} cannot resume from here: a new attempt needs a fresh review by its parent and a new launch id.`);
  });
}

if (isMain(import.meta.url)) {
  const [cmd, main, note, ...rest] = process.argv.slice(2);
  try {
    if (!main || !note) throw new Error('usage: seedling_split_launch.mjs admit|waiting|claim|opened|open-failed|exited|status|release|rename|resume <main> <note> ...');
    if (cmd === 'admit') {
      const admitted = admitSplit({ main, note, receipt: rest[0] ?? null });
      if (admitted.replay) process.stdout.write('This receipt was already admitted: replay starts nothing twice.\n');
      process.stdout.write(`${splitStatus({ main, note }).text}\n`);
    } else if (cmd === 'waiting') {
      const ids = waitingChildren({ main, note });
      if (ids.length) process.stdout.write(`${ids.join('\n')}\n`);
    } else if (cmd === 'claim') {
      const c = claimChild({ main, note, child: rest[0] });
      process.stdout.write(`${c.provider}\n${c.dir}\n${c.title}\n${c.term}\n${c.launch}\n${c.command}\n`);
    } else if (cmd === 'opened' || cmd === 'open-failed') {
      process.stdout.write(`${rest[0]}: ${recordOpen({ main, note, child: rest[0], launch: rest[1], ok: cmd === 'opened' })}\n`);
    } else if (cmd === 'exited') {
      process.stdout.write(`Seedling split child ${rest[0]}: ${recordExit({ main, note, child: rest[0], launch: rest[1], status: rest[2] })}\n`);
    } else if (cmd === 'status') {
      process.stdout.write(`${splitStatus({ main, note }).text}\n`);
    } else if (cmd === 'release') {
      process.stdout.write(`${rest[0]}: ${releaseChild({ main, note, child: rest[0] })}\n`);
    } else if (cmd === 'rename') {
      const row = renameChild({ main, note, child: rest[0], alias: rest[1] });
      process.stdout.write(`${row.id}: shown as ${row.alias}; approved as ${row.name}\n`);
    } else if (cmd === 'resume') {
      resumeChild({ main, note, child: rest[0] });
    } else throw new Error(`unknown command ${cmd}`);
  } catch (e) {
    console.error(`Seedling split: ${shown(e.message)}`);
    process.exitCode = e instanceof Hold ? 3 : 1;
  }
}
