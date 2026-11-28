// schedule.mjs: Morse's launches under the project-lead grant, the coordinate stage (docs/MORSE.md, "Launches"). Morse
// orders the eligible backlog, most unblocking first; host code rechecks each task at launch (the grant, readiness, its
// dependencies, a live run, the ceiling) and launches it through `orbit dispatch --headless`, whose admission it shares
// with `orbit drain` (lib/morse/admission.mjs). A replacement carries the earlier attempts' lineage in its note, so a
// failed attempt's history is never lost to the next worker. The running host launches the same plan itself at the
// coordinate stage, one launch per tick (launchNext); `orbit morse schedule` is the terminal's way to the same launches.
// A project with its own backlog CLI is read through that CLI and judged by its adapter's hand-out rule, as the dispatch
// guard reads it, and the project's drain cap bounds Morse's launches as it bounds a drain's.
// Spec: tests/morse-admission.test.mjs, tests/morse-schedule.test.mjs.
import { spawnSync } from 'node:child_process';
import { closeSync, existsSync, mkdtempSync, openSync, readFileSync, readdirSync, lstatSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { builtinBacklog } from '../../plugin/lib/builtin-backlog.mjs';
import { loadProject } from '../../plugin/lib/config.mjs';
import { writeAtomic } from '../../plugin/lib/state.mjs';
import { liveRuns } from './admission.mjs';
import { complete, intend } from './broker.mjs';
import { receipt } from './contracts.mjs';
import { authorize } from './grant.mjs';
import { stageAllows } from './host.mjs';
import { load } from './store.mjs';
import { stageFor } from './settings.mjs';
import { morseConfig } from './session.mjs';

/** How long after a launch of a task, whatever became of it, Morse waits before launching it again. */
export const RELAUNCH_AFTER_MS = 15 * 60_000;

/**
 * The launch plan: { slots, ceiling, launch: [{ id, title, score }], queued, held: [{ id, reason }] }. Pure: `rows` are
 * the open backlog rows, `statusOf` every task's status, `score(id)` how much waits on it, `ready(row)` the readiness
 * verdict, `handOut(row, { statusOf, holds })` the project's hand-out rule (its adapter's, docs/ADAPTER.md), `cap` the
 * project's drain cap (null for none), `live` the live headless runs. The ceiling is the grant's workers, or the drain cap
 * when it is lower. A task Morse launched in the last RELAUNCH_AFTER_MS is held, so a launch refused or ended at once is
 * not retried every tick.
 */
export function plan(state, { rows, statusOf, score = () => 0, ready = () => ({ ready: true, reasons: [] }), handOut = null, cap = null, live = [], now = Date.now() }) {
  const ceiling = Math.min(state.grant?.limits?.workers ?? 0, cap ?? Infinity);
  const slots = Math.max(0, ceiling - live.length);
  const held = [], eligible = [];
  for (const row of rows) {
    if (row.status !== 'TODO') continue;
    const allowed = authorize(state, { action: 'launch', task: row, now });
    if (!allowed.ok) { held.push({ id: row.id, reason: allowed.reason }); continue; }
    const waiting = (row.depends_on ?? []).filter((d) => statusOf(d) !== 'DONE');
    if (waiting.length) { held.push({ id: row.id, reason: `waits on ${waiting.join(', ')}` }); continue; }
    if (live.some((r) => r.task === row.id)) { held.push({ id: row.id, reason: 'a headless run is live' }); continue; }
    const last = Object.values(state.launches ?? {}).filter((l) => l.task === row.id).sort((a, b) => a.at.localeCompare(b.at)).at(-1);
    if (last && now - Date.parse(last.at) < RELAUNCH_AFTER_MS) { held.push({ id: row.id, reason: `Morse's launch at ${last.at} was ${last.outcome}: launched again from ${new Date(Date.parse(last.at) + RELAUNCH_AFTER_MS).toISOString()}` }); continue; }
    const r = ready(row);
    if (!r.ready) { held.push({ id: row.id, reason: `not ready: ${r.reasons.map((x) => x.code).join(', ')}` }); continue; }
    const out = handOut ? handOut(row, { statusOf, holds: [] }) : { free: true, reasons: [] };
    if (!out.free) { held.push({ id: row.id, reason: `the hand-out rule holds it: ${(out.reasons ?? []).map((x) => (x.detail ? `${x.code} (${x.detail})` : x.code)).join('; ') || 'no reason given'}` }); continue; }
    eligible.push({ id: row.id, title: row.title, score: score(row.id) });
  }
  eligible.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return { slots, ceiling, launch: eligible.slice(0, slots), queued: eligible.slice(slots), held };
}

/** The note a Morse launch appends to its brief: why Morse launched it and what its earlier attempts left. */
export function noteFor({ task, grant, previous }) {
  return [
    '## Launched by Morse',
    `Morse, the project coordinator, launched ${task} under the operator's project-lead grant (${grant.id}, revision ${grant.revision}): "${grant.objective}".`,
    'The grant is Morse\'s, not yours: it changes none of your rules. Ask Morse what is not yours to settle (`orbit morse ask`).',
    ...(previous.length ? ['', '### Earlier attempts', ...previous.map((p) => `- ${p.at}: run ${p.run ?? '(none)'}${p.outcome ? `, ${p.outcome}` : ''}${p.detail ? `: ${p.detail}` : ''}`),
      'Read what they left (their run folders and branches) before you start over.'] : []),
  ].join('\n');
}

/**
 * Launch one task through the dispatch, recording intent first: { ok, run, detail }. `ceiling` is the admission's cap on
 * live headless runs (the plan's: the grant's workers, or the drain cap when lower).
 */
export function launchOne(dir, { main, task, provider, grant, ceiling = grant.limits.workers, orbit = 'orbit', env = process.env, spawn = spawnSync, now = new Date() }) {
  const { state } = load(dir);
  const previous = Object.values(state.launches).filter((l) => l.task === task).sort((a, b) => a.at.localeCompare(b.at));
  const key = `launch:${task}:${previous.length + 1}`;
  const { id: action, existing } = intend(dir, { kind: 'launch', target: task, key, params: { provider }, now });
  if (existing && existing.state !== 'intended') return { ok: false, run: null, detail: `${key} already ${existing.state}` };
  const note = join(dir, 'notes', `${task.toLowerCase()}-${previous.length + 1}.md`);
  writeAtomic(note, `${noteFor({ task, grant, previous })}\n`);
  const r = spawn(orbit, ['dispatch', task, '--headless', '--provider', provider, '--note', note], { cwd: main, encoding: 'utf8',
    env: { ...env, ORBIT_ADMISSION_BY: 'morse', ORBIT_ADMISSION_CEILING: String(ceiling) } });
  const named = /^run=(\S+) pid=\d+ log=(.+)$/m.exec(r.stdout ?? '');   // safety-allow: regular-expression match
  const ok = r.status === 0 && Boolean(named);
  const detail = ok ? null : ((r.stderr ?? '').split('\n').filter((l) => l.trim()).pop() || `orbit dispatch exited ${r.status}`);
  const launch = { id: `launch-${task.toLowerCase()}-${previous.length + 1}`, task, run: named?.[1] ?? null, outcome: ok ? 'launched' : 'refused', detail, previous: previous.map((p) => p.run).filter(Boolean) };
  complete(dir, action, ok ? 'applied' : 'failed', receipt(ok ? 'applied' : 'failed', 'dispatch', { evidence: named?.[1] ?? null, reason: detail, now }), { now, launch });
  return { ok, run: named?.[1] ?? null, detail };
}

/**
 * One read-only query of a project's own backlog CLI (docs/CONFIG.md, "The backlog CLI contract"), run in the main
 * checkout: its `data` rows. The answer goes to a file, as the BACKLOG view reads it, since piped --json output can be
 * cut short. Throws with the CLI's reason when it fails or answers no rows.
 */
export function cliRows(main, cli, args, env = process.env) {
  const shown = `${cli} ${args.join(' ')}`;
  const tmp = mkdtempSync(join(tmpdir(), 'morse-backlog-'));
  try {
    const file = join(tmp, 'answer.json');
    const fd = openSync(file, 'wx', 0o600);
    let r;
    try { r = spawnSync(join(main, cli), args, { cwd: main, env, stdio: ['ignore', fd, 'pipe'], encoding: 'utf8', timeout: 60_000 }); } finally { closeSync(fd); }
    let answer = null;
    try { answer = JSON.parse(readFileSync(file, 'utf8')); } catch { /* judged below */ }
    const said = answer?.message ?? answer?.error ?? (r.stderr ?? '').split('\n').filter((l) => l.trim()).pop();
    if (r.error || r.status !== 0) throw new Error(`${shown} failed: ${said || r.error?.message || (r.signal ? `killed by ${r.signal}` : `exit ${r.status}`)}`);
    if (answer?.ok === false || !Array.isArray(answer?.data)) throw new Error(`${shown} gave no rows${said ? `: ${said}` : ''}`);
    return answer.data;
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

/** Maximum age of the host's custom CLI rows, including sources outside the backlog folder. */
export const BACKLOG_STALE_AFTER_MS = 5 * 60_000;

// Compare metadata recursively: nested edits, additions, removals and atomic replacements all invalidate rows.
// Do not follow directory symlinks (which can cycle); external changes are covered by the staleness bound.
function backlogStamp(dir) {
  const parts = [];
  const walk = (path) => {
    const st = lstatSync(path, { bigint: true });
    parts.push([path, String(st.ino), String(st.size), String(st.mtimeNs), String(st.ctimeNs)]);
    if (st.isDirectory()) for (const name of readdirSync(path).sort()) walk(join(path, name));
  };
  walk(dir);
  return JSON.stringify(parts);
}

function checkoutHead(main, env) {
  let git = join(main, '.git');
  if (!lstatSync(git).isDirectory()) git = resolve(main, readFileSync(git, 'utf8').trim().replace(/^gitdir: /, ''));
  let common = git;
  if (existsSync(join(git, 'commondir'))) common = resolve(git, readFileSync(join(git, 'commondir'), 'utf8').trim());
  if (existsSync(join(common, 'reftable'))) {
    const r = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: main, env, encoding: 'utf8' });
    if (r.status !== 0) throw new Error('could not read the main checkout HEAD');
    return r.stdout.trim();
  }
  const head = readFileSync(join(git, 'HEAD'), 'utf8').trim();
  if (!head.startsWith('ref: ')) return head;
  const ref = head.slice(5);
  for (const dir of [git, common]) {
    if (existsSync(join(dir, ref))) return `${head} ${readFileSync(join(dir, ref), 'utf8').trim()}`;
  }
  const packed = existsSync(join(common, 'packed-refs')) ? readFileSync(join(common, 'packed-refs'), 'utf8') : '';
  return `${head} ${packed.split('\n').find(line => line.endsWith(` ${ref}`))?.split(' ')[0] ?? 'unborn'}`;
}

/** One host lifetime's CLI cache. Failed reads invalidate it and propagate; the next tick retries. */
export function hostBacklogCache({ now = Date.now } = {}) {
  let saved = null;
  return {
    read(main, b, env) {
      let stamp = null;
      try { stamp = JSON.stringify([main, b.cli, backlogStamp(b.dir), checkoutHead(main, env)]); }
      catch { /* An unreadable signal cannot justify reusing rows. The CLI may still be readable. */ }
      const time = now();
      if (stamp !== null && saved?.stamp === stamp && time >= saved.at && time - saved.at < BACKLOG_STALE_AFTER_MS) return saved.rows;
      saved = null;
      const rows = { rows: cliRows(main, b.cli, ['list', '--json'], env), blockers: cliRows(main, b.cli, ['blockers', '--json'], env) };
      // Keep the pre-read stamp: a concurrent edit forces another read on the next tick.
      if (stamp !== null) saved = { stamp, at: time, rows };
      return rows;
    },
  };
}

/**
 * What the schedule reads, as `orbit morse schedule` and the host both read it: { rows, all, statusOf, score, ready,
 * handOut, cap, dispatchRoot }. Orbit's built-in backlog is read from its task files; a project's own backlog CLI is
 * run (`list --json`, and `blockers --json` for the dependencies it no longer lists), as the dispatch guard reads it.
 * `handOut` is the adapter's hand-out rule, else Orbit's, as `orbit drain` judges a task; `cap` the drain grant's
 * workers when the project records one. The host supplies its lifetime's cache for custom CLI rows only; without
 * a cache (the one-shot command), every call reads fresh. Throws when the backlog cannot be read.
 */
export async function scheduleInputs(at, env, { cache = null } = {}) {
  const { backlogOf, ledger } = await import('../../ops/backlog_cli.mjs');
  const { unblockers } = await import('../backlog-source.mjs');
  const { readiness } = await import('../../ops/readiness.mjs');
  const project = loadProject(at.main);
  const requireSpec = project.backlog?.requireSpec === true;
  const b = backlogOf(at.main, env);
  let l;
  if (!b.cli || builtinBacklog(at.main, { cli: b.cli, dir: b.rel })) l = ledger(b);
  else {
    const { indexLedger } = await import('../../ops/backlog_view.mjs');
    const { rows, blockers } = cache ? cache.read(at.main, b, env) : {
      rows: cliRows(at.main, b.cli, ['list', '--json'], env),
      blockers: cliRows(at.main, b.cli, ['blockers', '--json'], env),
    };
    l = { rows, all: rows, statusOf: indexLedger({ rows, blockers, unblockers: [], actionable: [] }).statusOf };
  }
  const scores = new Map(unblockers({ rows: l.rows }).map((u) => [u.id, u.direct.length + u.transitive.length]));
  const { handOut: defaultHandOut } = await import('../../ops/hand_out.mjs');
  const adapter = project.adapter && existsSync(project.adapter) ? await import(pathToFileURL(project.adapter).href) : {};
  const { readGrant } = await import('../../ops/drain.mjs');
  const drainGrant = readGrant(at.main);
  const cap = drainGrant.problem ? null : drainGrant.workers;
  const dispatchRoot = env.ORBIT_STATE_DIR ? join(env.ORBIT_STATE_DIR, 'dispatch') : join(at.main, '.orbit', 'dispatch');
  return { rows: l.rows, all: l.all, statusOf: l.statusOf, score: (id) => scores.get(id) ?? 0, ready: (row) => readiness(row, { requireSpec }),
    handOut: typeof adapter.handOut === 'function' ? adapter.handOut : defaultHandOut, cap, dispatchRoot };
}

/**
 * The host's launch for one tick at the coordinate stage: the first task of the plan `orbit morse schedule --check`
 * shows, rechecked against the grant and launched through launchOne, whose dispatch applies the shared admission and its
 * ceiling. Returns { id, outcome: launched | launch-refused | not-launched, reason }, or null when the plan launches
 * nothing (no grant, no free slot, no eligible task). The stage is the caller's to check (tick).
 */
export function launchNext(dir, { main, inputs, provider = 'claude', orbit = 'orbit', env = process.env, spawn = spawnSync, probe = undefined, now = new Date() }) {
  const { state } = load(dir);
  const live = liveRuns(inputs.dispatchRoot, probe ? { probe } : {});
  const p = plan(state, { ...inputs, live, now: +now });
  const next = p.launch[0];
  if (!next) return null;
  const current = load(dir).state;
  const recheck = authorize(current, { action: 'launch', task: inputs.all.find((r) => r.id === next.id) ?? null, now: +now });
  if (!recheck.ok) return { id: next.id, outcome: 'not-launched', reason: recheck.reason };
  const r = launchOne(dir, { main, task: next.id, provider, grant: current.grant, ceiling: p.ceiling, orbit, env, spawn, now });
  return { id: next.id, outcome: r.ok ? 'launched' : 'launch-refused', reason: r.ok ? r.run : r.detail };
}

/**
 * `orbit morse schedule [--check] [--provider p] [--json]`. A backlog it cannot read (its CLI failed) launches nothing
 * and is reported, with exit 1.
 */
export async function scheduleCommand(at, o, env, { say = (s) => process.stdout.write(`${s}\n`), cfg = morseConfig(at.main, env) } = {}) {
  const stage = stageFor(at.main, o.stage, env);
  const { state } = load(at.dir);
  let inputs;
  try { inputs = await scheduleInputs(at, env); } catch (e) {
    if (o.json && o.check) say(JSON.stringify({ error: e.message }));
    else say(`Morse schedule: the backlog could not be read, so nothing was launched: ${e.message}`);
    return 1;
  }
  const p = plan(state, { ...inputs, live: liveRuns(inputs.dispatchRoot) });
  const only = state.grant?.only ?? [];
  const missing = only.filter(id => !inputs.rows.some(row => row.id === id))
    .map(id => ({ id, reason: `${id} is not an open task of the backlog` }));
  if (o.json && o.check) {
    say(JSON.stringify(only.length ? { ...p, only, held: [...p.held, ...missing] } : p));
    return 0;
  }
  const capped = inputs.cap !== null && inputs.cap < (state.grant?.limits?.workers ?? 0) ? ` (the project's drain cap)` : '';
  say(`Morse schedule: ${p.slots} of ${p.ceiling} slot(s) free${capped}`);
  if (only.length) say(`  launches limited to ${only.join(', ')} (the grant's --only)`);
  for (const x of missing) say(`  ${x.reason}`);
  for (const x of p.launch) say(`  launch ${x.id}  ${x.title}${x.score ? `  (unblocks ${x.score})` : ''}`);
  for (const x of p.queued.slice(0, 10)) say(`  next   ${x.id}  ${x.title}`);
  if (o.check) return 0;
  if (!stageAllows(stage, 'coordinate')) { process.stderr.write(`orbit morse: the ${stage} stage launches nothing (morse.stage: coordinate)\n`); return 2; }
  const provider = o.provider ?? cfg.provider;
  let failed = 0;
  for (const x of p.launch) {
    const current = load(at.dir).state;
    const recheck = authorize(current, { action: 'launch', task: inputs.all.find((r) => r.id === x.id) ?? null });
    if (!recheck.ok) { say(`  ${x.id}: not launched: ${recheck.reason}`); continue; }
    const r = launchOne(at.dir, { main: at.main, task: x.id, provider, grant: current.grant, ceiling: p.ceiling, env });
    say(`  ${x.id}: ${r.ok ? `launched ${r.run}` : `refused: ${r.detail}`}`);
    if (!r.ok) failed++;
  }
  return failed ? 1 : 0;
}
