// Read-only Einstein projection; rendering is pure and qualification state belongs to the host.
// The page: a live band while a run holds the lock (its host-written live.json), the status of the last run, the
// schedule and the pool's backpressure, the open proposals in detail, and the graduation rate per lens.
//
//   node einstein_view.mjs preview --main <checkout> [--width N]   the page, drawn now (the EINSTEIN picker)
//   node einstein_view.mjs pane --main <checkout> [--width N] --row <file>
//        the menu pane: live text carries {{spin}} and {{elapsed}}, which ops_view.sh pane redraws on each tick;
//        <file> gets "<live|idle><TAB><row text><TAB><start epoch while live>" for the row and the animation
//   node einstein_view.mjs rows --main <checkout>                  runs with open proposals, for Qualify
//   node einstein_view.mjs live --main <checkout>                  exit 0 and the run id while a run is live
//   node einstein_view.mjs stop --main <checkout>                  SIGTERM to the live runner, after checking it is one
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadProject } from '../plugin/lib/config.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { readRuns } from './einstein.mjs';
import { readProposalPool, proposalKey, readQualifications } from './einstein_pool.mjs';
import { scheduleState } from './einstein_schedule.mjs';
import { paint, spinner } from './style.mjs';

const clean = value => String(value ?? '').replace(/[\x00-\x1f\x7f-\x9f]/g, ' ');
const HOST_NOTES = new Set(['BRIEF.md', 'AGENT.md']);
const pad2 = n => String(n).padStart(2, '0');
const when = iso => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? clean(iso) : `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
export const duration = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`; };

/** True only for a live process whose command line is `einstein.mjs run`: a reused or foreign pid is never one. */
export function isRunner(pid, probe = spawnSync) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); } catch (e) { if (e.code !== 'EPERM') return false; }
  const ps = probe('ps', ['-o', 'args=', '-p', String(pid)], { encoding: 'utf8' });
  return ps.status === 0 && /einstein\.mjs run(\s|$)/.test(ps.stdout);
}

/** The live record, with the run folder's notes so far, or null. A record whose runner is gone is stale. */
export function readLive(state, { pool = null, isAlive = isRunner } = {}) {
  const file = join(state, 'live.json');
  if (!existsSync(file)) return null;
  let record;
  try { record = JSON.parse(readFileSync(file, 'utf8')); } catch { return { stale: true, id: '', pid: null, notes: [], lenses: [], caps: {} }; }
  const runDir = typeof record.runDir === 'string' && isAbsolute(record.runDir) ? record.runDir : '';
  const inside = runDir && (!pool || (r => r && !r.startsWith('..') && !isAbsolute(r))(relative(resolve(pool), resolve(runDir))));
  let notes = [];
  if (inside) { try { notes = readdirSync(runDir).filter(n => n.endsWith('.md') && !HOST_NOTES.has(n)).sort(); } catch { notes = []; } }
  return { ...record, lenses: Array.isArray(record.lenses) ? record.lenses : [], caps: record.caps ?? {}, notes, stale: !isAlive(record.pid) };
}

export function readEinsteinSnapshot({ main, env = process.env }) {
  const project = loadProject(main), ideas = env.ORBIT_IDEAS || project.ideas;
  const state = join(env.ORBIT_STATE_DIR || join(main, '.orbit'), 'einstein'), poolRoot = containedPath(ideas, 'einstein');
  const { pool, invalidRuns } = readProposalPool(poolRoot);
  let schedule = null;
  try { schedule = scheduleState(state); } catch (e) { schedule = { invalid: e.message }; }
  return { runs: readRuns(join(state, 'runs.jsonl')), pool, invalidRuns, ...readQualifications(state), state,
    live: readLive(state, { pool: poolRoot }), schedule, maxOpenProposals: project.einstein?.maxOpenProposals ?? 10 };
}

export function buildEinsteinView({ runs, pool, qualified, verdicts, invalidRuns = [], live = null, schedule = null, maxOpenProposals = 10, state = '' }) {
  const graduates = new Map(qualified.map(q => [proposalKey(q.run, q.proposal), q]));
  const decisions = new Map(verdicts.map(q => [proposalKey(q.run, q.proposal), q]));
  const open = [], rates = new Map();
  for (const run of pool) for (const problem of run.problems) {
    const key = proposalKey(run.run, problem.id), graduate = graduates.get(key), decision = decisions.get(key);
    if (!rates.has(problem.lens)) rates.set(problem.lens, { lens: problem.lens, graduated: 0, parked: 0, rejected: 0, rate: null });
    const lens = rates.get(problem.lens);
    if (graduate) lens.graduated++;
    else if (decision) lens[decision.verdict]++;
    else open.push({ ...problem, run: run.run, note: run.note });
  }
  for (const lens of rates.values()) {
    const denominator = lens.graduated + lens.parked + lens.rejected;
    lens.rate = denominator ? lens.graduated / denominator : null;
  }
  return { last: runs.filter(r => r.outcome !== 'skipped').at(-1) ?? runs.at(-1) ?? null, open, invalidRuns, live, schedule, state,
    backpressure: { open: open.length, invalid: invalidRuns.length, items: open.length + invalidRuns.length, limit: maxOpenProposals },
    rates: [...rates.values()].sort((a, b) => a.lens.localeCompare(b.lens)) };
}

// Wrap plain text to the width under a hanging indent; styling is applied to whole wrapped lines afterwards.
function wrap(text, width, indent = '', first = indent) {
  const words = clean(text).split(/\s+/).filter(Boolean), lines = [];
  let line = first, fresh = true;   // fresh: nothing after the prefix yet, so no joining space
  for (const word of words) {
    const room = Math.max(8, width - [...(lines.length ? indent : first)].length);
    for (let w = word; w;) {
      const piece = [...w].slice(0, room).join(''); w = [...w].slice(room).join('');
      if (!fresh && [...line].length + 1 + [...piece].length > width) { lines.push(line); line = indent; fresh = true; }
      line += (fresh ? '' : ' ') + piece; fresh = false;
    }
  }
  lines.push(line);
  return lines;
}
const lensName = lenses => clean(lenses?.length ? lenses.join(', ') : 'signal scan');
const capText = caps => caps?.budgetUsd ? `cap $${caps.budgetUsd}` : caps?.agentMinutes ? `cap ${caps.agentMinutes} min` : 'no cap recorded';
const lastText = last => {
  const what = last.outcome === 'proposals' ? `${last.proposals} proposal${last.proposals === 1 ? '' : 's'}`
    : last.outcome === 'none' ? 'no recommendations' : `${clean(last.outcome)}${last.reason ? `: ${clean(last.reason)}` : ''}`;
  const cost = Number.isFinite(last.cost_usd) ? ` · $${last.cost_usd.toFixed(2)}` : '';
  return `${when(last.started)} · ${lensName(last.lenses)} · ${what}${cost}`;
};
const rankOf = p => (typeof p.rank === 'number' ? p.rank : Number.POSITIVE_INFINITY);

export function previewText(view, { now = Date.now(), width = 80, animate = false } = {}) {
  width = Math.max(40, width);
  const out = [], live = view.live && !view.live.stale ? view.live : null;
  const add = (lines, role = null) => out.push(...lines.map(l => role ? paint(role, l) : l));
  if (live) {
    const spin = animate ? '{{spin}}' : spinner[Math.floor(now / 150) % spinner.length];
    const since = animate ? '{{elapsed}}' : duration(now - Date.parse(live.started));
    out.push(`${paint('1', 'EINSTEIN')}  ${paint('35', `${spin} LIVE · ${since}`)}`);
    add(wrap(`${clean(live.phase)} · ${clean(live.provider)} · ${lensName(live.lenses)} · ${capText(live.caps)}${live.scheduled ? ' · scheduled' : ''}`, width, '  ', '  '));
    add(wrap(`run ${clean(live.id)}`, width, '  ', '  '), 'dim');
    add(wrap(live.notes.length ? `notes  ${live.notes.map(n => `✓ ${clean(n)}`).join('  ')}` : 'notes  none yet', width, '         ', '  '));
  } else if (view.live?.stale) {
    out.push(`${paint('1', 'EINSTEIN')}  ${paint('33', '⚠ stale live record')}`);
    add(wrap(`Run ${clean(view.live.id) || '(unreadable)'}${view.live.pid ? ` (pid ${view.live.pid})` : ''} left live.json but its runner is gone. Inspect ${view.state ? `${clean(view.state)}/` : ''}live.lock and live.json before removing them; a new run is refused while the lock stays.`, width, '  ', '  '));
  } else out.push(`${paint('1', 'EINSTEIN')}  ${paint('dim', '○ Not running')}`);
  out.push('');
  const field = (label, text) => wrap(text, width, ' '.repeat(11), `${label.padEnd(10)} `);
  add(field('Last run', view.last ? lastText(view.last) : 'No runs yet.'));
  add(field('Schedule', view.schedule?.invalid ? `invalid: ${clean(view.schedule.invalid)}` : view.schedule?.cadence ?? 'off'));
  const { open, invalid = 0, items = open + invalid, limit } = view.backpressure ?? { open: view.open.length, limit: 10 };
  const poolText = invalid ? `${open} open proposals + ${invalid} invalid run${invalid === 1 ? '' : 's'} · ${items} items of ${limit}` : `${open} open of ${limit}`;
  const pause = invalid ? ' · scheduled runs pause until backpressure falls below the limit' : ' · scheduled runs pause until some are qualified';
  add(field('Pool', `${poolText}${items >= limit ? pause : ''}`), items >= limit ? '33' : null);
  if (view.invalidRuns?.length) {
    out.push('', paint('33', `INVALID runs (${view.invalidRuns.length})`));
    for (const run of view.invalidRuns) {
      add(wrap(`INVALID ${clean(run.run)}: ${clean(run.reason)}`, width, '    ', '  '), '33');
      add(wrap(`Evidence: ${clean(run.note)}`, width, '    ', '    '), 'dim');
    }
  }
  out.push('', paint('1', `Open proposals (${view.open.length})`));
  if (!view.open.length) add(['  none waiting for qualification'], 'dim');
  const byRun = new Map();
  for (const p of view.open) { if (!byRun.has(p.run)) byRun.set(p.run, []); byRun.get(p.run).push(p); }
  for (const [run, problems] of byRun) {
    add(wrap(`${clean(run)} · ${problems.length} open`, width, '  ', '  '), '36');
    for (const p of [...problems].sort((a, b) => rankOf(a) - rankOf(b) || String(a.id).localeCompare(String(b.id)))) {
      const numbered = typeof p.rank === 'number';
      add(wrap(`${numbered ? `#${p.rank}` : '#·'} ${clean(p.id)}  ${clean(p.title)}`, width, '       ', '    '));
      add(wrap(`${clean(p.lens)}${numbered ? '' : ` · rank: ${clean(p.rank)}`} · impact: ${clean(p.impact)} · confidence: ${clean(p.confidence)}`, width, '       ', '       '), 'dim');
    }
  }
  out.push('', paint('1', 'Graduation by lens') + paint('dim', '  graduated / (graduated + parked + rejected)'));
  if (!view.rates.length) add(['  no proposals yet'], 'dim');
  const lensWidth = Math.min(28, Math.max(0, ...view.rates.map(r => [...clean(r.lens)].length)));
  for (const r of view.rates) out.push(`  ${clean(r.lens).padEnd(lensWidth)}  ${r.graduated}/${r.graduated + r.parked + r.rejected} · ${r.rate === null ? 'unknown' : `${Math.round(r.rate * 100)}%`}`);
  out.push('');
  add(wrap(live ? 'Enter: Stop the live run (recorded as capped), or Qualify a run\'s proposals in a seedling. Run now returns once this run ends.'
    : 'Enter: Run now (optional lens), or Qualify a run\'s proposals in a seedling. Verdicts stay in the run\'s PROPOSALS.md; minted tasks keep their Einstein origin.', width), 'dim');
  return out.join('\n');
}

/** The menu row: "<live|idle><TAB><text>". */
export function rowText(view, { now = Date.now() } = {}) {
  const live = view.live;
  if (live && !live.stale) {
    const ms = now - Date.parse(live.started), age = ms >= 60000 ? `${Math.floor(ms / 60000)}m` : duration(ms);
    return `live\tEINSTEIN · live ${age} · ${clean(live.phase)}`;
  }
  if (live?.stale) return 'idle\tEINSTEIN · stale live run: inspect';
  const n = view.open.length, invalid = view.invalidRuns?.length ?? 0;
  if (invalid) return `idle\tEINSTEIN · ${n} open proposal${n === 1 ? '' : 's'} · ${invalid} INVALID run${invalid === 1 ? '' : 's'}`;
  return n ? `idle\tEINSTEIN · ${n} open proposal${n === 1 ? '' : 's'}` : 'idle\tEINSTEIN: run now and qualify proposals';
}

export function runRows(view) {
  const grouped = new Map();
  for (const p of view.open) grouped.set(p.run, (grouped.get(p.run) || 0) + 1);
  return [...grouped].map(([run, count]) => `${clean(run)}\t${clean(run)} · ${count} open proposals`).join('\n');
}

function stop(snapshot) {
  const live = snapshot.live;
  if (!live) { console.error('EINSTEIN: no live Einstein run'); return 1; }
  if (live.stale || !isRunner(live.pid)) {
    console.error(`EINSTEIN: pid ${live.pid ?? '?'} is not an Einstein run; the live record is stale. Inspect ${snapshot.state}/live.lock and live.json before removing them.`);
    return 1;
  }
  process.kill(live.pid, 'SIGTERM');
  console.log(`Stopping Einstein run ${clean(live.id)} (pid ${live.pid}); it records the run as capped and releases its lock.`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2), opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
    const main = opt('--main') || process.env.ORBIT_MAIN || process.cwd(), width = Number(opt('--width')) || 80;
    const snapshot = readEinsteinSnapshot({ main }), view = buildEinsteinView(snapshot);
    if (args[0] === 'rows') console.log(runRows(view));
    else if (args[0] === 'preview') console.log(previewText(view, { width }));
    else if (args[0] === 'pane') {
      const live = view.live && !view.live.stale;
      if (opt('--row')) writeFileSync(opt('--row'), `${rowText(view)}\t${live ? Math.floor(Date.parse(view.live.started) / 1000) : ''}\n`);
      console.log(previewText(view, { width, animate: live }));
    } else if (args[0] === 'live') {
      if (view.live && !view.live.stale) console.log(view.live.id); else process.exitCode = 1;
    } else if (args[0] === 'stop') process.exitCode = stop(snapshot);
    else throw new Error('usage: einstein_view.mjs preview|pane|rows|live|stop --main <checkout> [--width N] [--row <file>]');
  } catch (e) { console.error(`EINSTEIN: ${e.message}`); process.exitCode = 1; }
}
