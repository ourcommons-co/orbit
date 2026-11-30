// Local history and advisory load forecasts. See docs/research/program-calibration.md:
// process-tree attribution; one median per distinct unit, then a median per kind (five units by default).
import { appendFileSync, closeSync, fstatSync, openSync, readFileSync, readSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnRunner, DEFAULT_THRESHOLDS } from '../chain/headroom.mjs';
import { withLock, writeAtomic } from '../plugin/lib/state.mjs';

export const RETENTION_MS = 14 * 86400000;
const MINUTE = 60000;
const finite = n => Number.isFinite(n) && n >= 0;
const none = reason => ({ value: null, reason });
export const historyFile = (home = process.env.HOME || homedir()) => join(home, '.cache/orbit/load-history.jsonl');
export function median(values) {
  const a = values.filter(finite).sort((x, y) => x - y), n = a.length;
  return n ? (a[Math.floor((n - 1) / 2)] + a[Math.floor(n / 2)]) / 2 : null;
}

export function readHistory({ file = historyFile(), at = Date.now(), includeFuture = false } = {}) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  return text.split('\n').flatMap(line => {
    try { const s = JSON.parse(line); return finite(s?.at) && s.at >= at - RETENTION_MS && (includeFuture || s.at <= at) ? [s] : []; }
    catch { return []; } // tolerate a partial final line from an interrupted old writer
  });
}

// A prune is due once the oldest line is a day past retention, so the whole-file rewrite runs about once a day.
export const PRUNE_SLACK_MS = 86400000;
const HEAD_BYTES = 65536, TAIL_BYTES = 1 << 20;
const parse = line => { try { const s = JSON.parse(line); return finite(s?.at) ? s : null; } catch { return null; } };

/** Serialise appends across panes and checks: the lock covers one line's append, nothing else, so a writer
 * killed outright (SIGKILL) almost never leaves it behind. Forecast reads never lock, prune or create anything.
 * Throws only when the sample was not appended; a later read or prune failure is `recorded` on the error. */
export function appendSample(sample, { file = historyFile(), at = sample.at, lock = withLock, recentMs = null, minGapMs = 0, readBack = true } = {}) {
  // A pane (recentMs) wants its last hour, and several menus poll one machine: the first read of the tail tells
  // whether another menu's sample already covers this interval, so the history gains one sample per interval.
  if (recentMs !== null && minGapMs > 0) {
    try { const recent = readRecent({ file, at, spanMs: recentMs }); if (recent.some(s => at - s.at < minGapMs)) return recent; }
    catch { /* an unreadable tail is the append's and the prune's to report */ }
  }
  lock(`${file}.lock`, () => appendFileSync(file, `${JSON.stringify(sample)}\n`, { mode: 0o600 }));
  try {
    // The whole file is read only when a prune is due, which its first line says; a check or pane skips full reads otherwise.
    if (!readBack && !pruneDue({ file, at })) return [];
    if (recentMs !== null && !pruneDue({ file, at })) return readRecent({ file, at, spanMs: recentMs });
    const retained = pruneHistory({ file, at, lock });
    return !readBack ? [] : recentMs === null ? retained : retained.filter(s => s.at >= at - recentMs && s.at <= at);
  }
  catch (e) { e.recorded = true; e.message = `prune: ${e.message}`; throw e; }
}

/** Whether the oldest sample is a day past retention, from the first line alone: appends keep the file in time order. */
export function pruneDue({ file = historyFile(), at = Date.now() } = {}) {
  let fd;
  try { fd = openSync(file, 'r'); } catch (e) { if (e.code === 'ENOENT') return false; throw e; }
  try {
    const head = Buffer.alloc(HEAD_BYTES), n = readSync(fd, head, 0, HEAD_BYTES, 0), end = head.subarray(0, n).indexOf(10);
    // A first line longer than the probe, or one that does not parse, is left for the full pass to judge.
    const oldest = end < 0 ? null : parse(head.subarray(0, end).toString('utf8'));
    return n > 0 && (!oldest || oldest.at < at - RETENTION_MS - PRUNE_SLACK_MS);
  } finally { closeSync(fd); }
}

/** The samples of the last `spanMs`, read from the end of the file: a chunk, doubled until it reaches back past the
 * span or covers the file. For a display of recent load; a forecast reads the whole history (readHistory). */
export function readRecent({ file = historyFile(), at = Date.now(), spanMs, chunk = TAIL_BYTES } = {}) {
  let fd;
  try { fd = openSync(file, 'r'); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  try {
    const size = fstatSync(fd).size;
    for (let want = chunk; ; want *= 2) {
      const length = Math.min(size, want), bytes = Buffer.alloc(length);
      readSync(fd, bytes, 0, length, size - length);
      // Short of the whole file, the first line is cut: drop it.
      const text = bytes.toString('utf8'), lines = (length < size ? text.slice(text.indexOf('\n') + 1) : text).split('\n');
      const samples = lines.map(parse).filter(Boolean);
      if (length === size || samples.some(s => s.at < at - spanMs)) return samples.filter(s => s.at >= at - spanMs && s.at <= at);
    }
  } finally { closeSync(fd); }
}

/** Read and filter outside the lock; under it, check the file is the one read, add any lines appended since, and
 * replace it atomically. Returns the retained samples (future-dated ones included, as appends keep them). */
export function pruneHistory({ file = historyFile(), at = Date.now(), lock = withLock } = {}) {
  let ino, data;
  try { ino = statSync(file).ino; data = readFileSync(file); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  // A concurrent append may be mid-line: only complete lines are this pass's; the rest is carried as the tail.
  const end = data.lastIndexOf(10) + 1, lines = data.subarray(0, end).toString('utf8').split('\n').slice(0, -1);
  const samples = lines.map(parse), retained = samples.filter(s => s && s.at >= at - RETENTION_MS);
  const oldest = samples[0];
  if (!samples.length || (oldest && oldest.at >= at - RETENTION_MS - PRUNE_SLACK_MS)) return retained;
  const text = retained.map(s => `${JSON.stringify(s)}\n`).join('');
  lock(`${file}.lock`, () => {
    const now = statSync(file);
    if (now.ino !== ino || now.size < end) return; // another writer pruned first; its file stands
    const fd = openSync(file, 'r'), tail = Buffer.alloc(now.size - end);
    try { readSync(fd, tail, 0, tail.length, end); } finally { closeSync(fd); }
    writeAtomic(file, text + tail.toString('utf8'));
  });
  return retained;
}

/** ps %CPU is in cores (100% = one core), RSS in KiB on both macOS and Linux.
 * Do not store commands, environment or working folders in machine history.
 */
export function readProcessLoads({ sh = spawnRunner, uid = process.getuid?.(), root = ORBIT_ROOT } = {}) {
  const r = sh('ps', ['-U', String(uid), '-o', 'pid=,ppid=,pcpu=,rss=,args=']);
  if (r.code !== 0) return none(`ps load: ${r.stderr.trim() || `exit ${r.code}`}`);
  const lines = r.stdout.trim().split('\n').filter(Boolean), result = [];
  for (const line of lines) {
    const m = line.trim().match(/^(\d+)\s+(\d+)\s+([\d.]+)\s+(\d+)(?:\s+(.*))?$/);
    if (!m || !finite(+m[3])) return none('ps load: unparseable process reading');
    // The command line is read to name a class and dropped here: no command text reaches a sample.
    result.push({ pid: +m[1], ppid: +m[2], cpu_cores: +m[3] / 100, memory_bytes: +m[4] * 1024, class: processClass(m[5], root) });
  }
  return result;
}

/**
 * What kind of work a process is, from its command line: `orbit` (a script of this Orbit checkout: its menus, panes
 * and observer), `tests` (a test runner or type-check), `agents` (a Claude Code or Codex process) or `other`. For
 * saying what an overload was (docs/research/machine-throttle.md): 327 of 352 overload episodes had no BATCH unit
 * running, and the history could not say what they were.
 */
const ORBIT_ROOT = resolve(import.meta.dirname, '..');
export const PROCESS_CLASSES = ['orbit', 'tests', 'agents', 'other'];
export function processClass(args, root = ORBIT_ROOT) {
  const text = String(args ?? '');
  if (root && text.includes(`${root}/`)) return 'orbit';
  if (/(^|[\s/])(jest|vitest|playwright|mocha|pytest|tsc)(\.c?js|\.mjs)?(\s|$)|jest-worker|(^|[\s/])node(\s+\S+)*\s--test(\s|=|$)/.test(text)) return 'tests';
  if (/(^|\/)(claude|codex)(\.exe)?(\s|$)/.test(text)) return 'agents';
  return 'other';
}

/** Attribute each process once, to its nearest tracked ancestor. Missing tree roots never mean zero. */
export function attributeSample(reading, units, procs, errors = []) {
  const byPid = new Map(Array.isArray(procs) ? procs.map(p => [p.pid, p]) : []);
  const roots = new Map(units.map(u => [u.pid, u.id])), sums = new Map(), owned = new Set();
  for (const u of units) if (byPid.has(u.pid)) sums.set(u.id, { memory_bytes: 0, cpu_cores: 0, processes: 0 });
  for (const p of byPid.values()) {
    let parent = p, owner;
    const visited = new Set();
    while (parent && !visited.has(parent.pid)) {
      visited.add(parent.pid);
      if (roots.has(parent.pid)) { owner = roots.get(parent.pid); break; }
      parent = byPid.get(parent.ppid);
    }
    if (owner && sums.has(owner)) {
      const sum = sums.get(owner);
      sum.memory_bytes += p.memory_bytes; sum.cpu_cores += p.cpu_cores; sum.processes++;
      owned.add(p.pid);
    }
  }
  const untracked = Array.isArray(procs) ? [...byPid.values()].filter(p => !owned.has(p.pid)).reduce((sum, p) => ({
    memory_bytes: sum.memory_bytes + p.memory_bytes, cpu_cores: sum.cpu_cores + p.cpu_cores, processes: sum.processes + 1,
  }), { memory_bytes: 0, cpu_cores: 0, processes: 0 }) : procs;
  // The untracked processes again, by class, where the reader named one: what the machine was doing outside any unit.
  const classes = {};
  if (Array.isArray(procs)) for (const p of byPid.values()) {
    if (owned.has(p.pid) || !PROCESS_CLASSES.includes(p.class)) continue;
    const sum = classes[p.class] ??= { memory_bytes: 0, cpu_cores: 0, processes: 0 };
    sum.memory_bytes += p.memory_bytes; sum.cpu_cores += p.cpu_cores; sum.processes++;
  }
  return { ...reading, attribution: 'process-tree', units: units.map(u => ({ ...u,
    load: sums.get(u.id) ?? none(procs?.reason ?? 'agent process tree unavailable') })), untracked,
    ...(Object.keys(classes).length ? { classes } : {}), state_errors: errors };
}

function learn(history, programs, minSamples) {
  const units = new Map(), durations = new Map();
  for (const sample of history) for (const u of sample.units ?? []) {
    if (sample.attribution !== 'process-tree' || !u.id || u.kind === 'unknown' || !u.kind
      || !finite(u.load?.memory_bytes) || !finite(u.load?.cpu_cores)) continue;
    const row = units.get(u.id) ?? { kind: u.kind, memory: [], cpu: [] };
    if (row.kind !== u.kind) continue;
    row.memory.push(u.load.memory_bytes); row.cpu.push(u.load.cpu_cores); units.set(u.id, row);
  }
  for (const p of programs) for (const u of p.completed ?? []) if (finite(u.duration_min) && u.duration_min > 0) durations.set(u.id, u);
  const names = new Set([...units.values()].map(u => u.kind));
  for (const p of programs) for (const s of p.stages) for (const l of s.lanes) for (const u of l.units) names.add(u.kind);
  const kinds = {};
  for (const kind of [...names].sort()) {
    const rows = [...units.values()].filter(u => u.kind === kind), count = rows.length;
    const times = [...durations.values()].filter(u => u.kind === kind).map(u => u.duration_min);
    kinds[kind] = { status: count >= minSamples ? 'ok' : 'insufficient', count,
      memory_bytes: count >= minSamples ? median(rows.map(u => median(u.memory))) : null,
      cpu_cores: count >= minSamples ? median(rows.map(u => median(u.cpu))) : null,
      duration_min: median(times), duration_count: times.length };
  }
  return kinds;
}

function schedule(programs, kinds, at, horizonMin) {
  const intervals = [], timingUnknown = [];
  for (const p of programs) {
    let stageStart = 0;
    for (const s of p.stages) {
      const lanes = [...s.lanes].sort((a, b) => Number(b.units.some(u => u.running)) - Number(a.units.some(u => u.running)));
      const free = Array.from({ length: Math.max(1, p.limit ?? 1) }, () => stageStart);
      for (const lane of lanes) {
        const slot = free.indexOf(Math.min(...free));
        let start = lane.units.some(u => u.running) ? 0 : free[slot];
        for (const u of lane.units) {
          if (lane.blocked && !u.running) continue;
          if (start >= horizonMin) { if (!Number.isFinite(start)) timingUnknown.push({ id: u.id, reason: 'predecessor finish unknown' }); continue; }
          const duration = kinds[u.kind]?.duration_min;
          const remaining = duration === null || duration === undefined ? null
            : duration - (u.running ? Math.max(0, (at - u.started_at) / MINUTE) : 0);
          const end = remaining > 0 ? start + remaining : Infinity;
          if (!Number.isFinite(end)) timingUnknown.push({ id: u.id, reason: remaining === null ? 'no completed duration samples' : 'running beyond typical duration' });
          intervals.push({ ...u, from: start, to: end }); start = end;
        }
        free[slot] = Math.max(free[slot], start);
      }
      stageStart = Math.max(...free);
      if (s.held_after || lanes.some(l => l.blocked && l.units.some(u => !u.running))) break;
    }
  }
  return { intervals, timingUnknown };
}

const available = m => finite(m?.available_bytes) ? m.available_bytes
  : finite(m?.reclaimable_pages) && m?.page_size > 0 ? m.reclaimable_pages * m.page_size : null;

/** Pure over recorded history and readLoadState().programs; slots cover [at, at+horizon).
 * Latest machine load minus its tracked trees is the background; add projected trees once.
 * RSS/shared pages and ps CPU averages are estimates, not a prediction of the macOS pressure level.
 */
export function forecastLoad(history, programs, { horizonMin = 60, minSamples = 5,
  at = history.reduce((n, s) => finite(s.at) ? Math.max(n, s.at) : n, 0), thresholds = DEFAULT_THRESHOLDS } = {}) {
  if (!Number.isInteger(horizonMin) || horizonMin < 1 || horizonMin > 10080 || !Number.isInteger(minSamples) || minSamples < 1) throw new Error('invalid forecast options');
  const recent = history.filter(s => finite(s.at) && s.at >= at - RETENTION_MS && s.at <= at);
  const kinds = learn(recent, programs, minSamples), { intervals, timingUnknown } = schedule(programs, kinds, at, horizonMin);
  const latest = recent.reduce((last, s) => !last || s.at > last.at ? s : last, null);
  const baseline = latest && at - latest.at <= 15 * MINUTE ? latest : null;
  const tracked = (baseline?.units ?? []).filter(u => finite(u.load?.memory_bytes) && finite(u.load?.cpu_cores));
  const trackedMem = tracked.reduce((n, u) => n + u.load.memory_bytes, 0), trackedCpu = tracked.reduce((n, u) => n + u.load.cpu_cores, 0);
  const cap = available(baseline?.memory);
  const cores = baseline?.cpu_cores;
  const busyCores = finite(baseline?.cpu_load1) ? baseline.cpu_load1
    : finite(baseline?.cpu_idle_pct) && cores > 0 ? cores * (1 - baseline.cpu_idle_pct / 100) : null;
  const backgroundCpu = busyCores !== null && cores > 0 ? Math.max(0, busyCores - trackedCpu) : null;
  const slots = [];
  for (let from = 0; from < horizonMin; from += 15) {
    const to = Math.min(horizonMin, from + 15), overlap = intervals.filter(u => u.from < to && u.to > from);
    // Peak in this slot; never sum serial successors that do not overlap one another.
    const points = [...new Set([from, ...overlap.map(u => u.from).filter(n => n >= from)])];
    const peaks = points.map(point => overlap.filter(u => u.from <= point && u.to > point).reduce((sum, u) => ({
      memory: sum.memory + (kinds[u.kind]?.memory_bytes ?? 0), cpu: sum.cpu + (kinds[u.kind]?.cpu_cores ?? 0),
    }), { memory: 0, cpu: 0 }));
    const memory = Math.max(...peaks.map(p => p.memory)), cpu = Math.max(...peaks.map(p => p.cpu));
    const insufficient = [...new Set(overlap.map(u => u.kind).filter(k => kinds[k]?.status !== 'ok'))];
    const memAvailable = cap === null ? null : cap + trackedMem - memory;
    const idle = backgroundCpu === null ? null : Math.max(0, 100 * (1 - (backgroundCpu + cpu) / cores));
    const crosses = [];
    // Linux shares its sensor's 20% / 10% available thresholds. macOS only projects reclaimable exhaustion;
    // its observed kernel pressure, when already raised, remains a warning.
    const total = baseline?.memory?.total_bytes;
    if (baseline?.memory?.level >= 2 || (memAvailable !== null && (total > 0 ? memAvailable / total < 0.2 : memAvailable <= 0))) crosses.push('memory');
    if (idle !== null && idle < thresholds.cpuIdleWarnPct) crosses.push('cpu');
    slots.push({ from_min: from, to_min: to, units: overlap.map(u => u.id),
      memory_bytes: insufficient.length ? null : memory, cpu_cores: insufficient.length ? null : cpu,
      known_memory_bytes: memory, known_cpu_cores: cpu, memory_available_bytes: memAvailable, cpu_idle_pct: idle,
      crosses, insufficient, incomplete: !!insufficient.length || cap === null || backgroundCpu === null });
  }
  return { at, horizon_min: horizonMin, min_samples: minSamples, attribution: 'process-tree', kinds, slots,
    insufficient: Object.entries(kinds).filter(([, k]) => k.status === 'insufficient').map(([kind, k]) => ({ kind, count: k.count })),
    timing_unknown: timingUnknown, baseline_at: baseline?.at ?? null,
    baseline_reason: baseline ? null : latest ? 'last machine sample is older than 15 minutes' : 'no machine samples',
    advisory: true };
}

/** A forecast kept for every open menu: `{ at, horizon_min, forecast }` beside the history, or null when it is
 * missing, unreadable, for another horizon or older than `maxAgeMs`. A display's cache: no check reads it. */
export const FORECAST_MAX_AGE_MS = 300000;
export const forecastFile = (history = historyFile()) => join(dirname(history), 'load-forecast.json');
export function readForecast({ file = forecastFile(), at = Date.now(), horizonMin, maxAgeMs = FORECAST_MAX_AGE_MS } = {}) {
  try {
    const kept = JSON.parse(readFileSync(file, 'utf8'));
    return finite(kept?.at) && kept.at <= at && at - kept.at < maxAgeMs && kept.horizon_min === horizonMin && Array.isArray(kept.forecast?.slots) ? kept : null;
  } catch { return null; }
}
export function writeForecast(forecast, { file = forecastFile(), at = Date.now(), horizonMin } = {}) {
  writeAtomic(file, `${JSON.stringify({ at, horizon_min: horizonMin, forecast })}\n`);
}

export function forecastLine(forecast) {
  const slot = forecast.slots.find(s => s.crosses.length);
  const missing = forecast.insufficient.map(k => `${k.kind} (${k.count}/${forecast.min_samples})`);
  return `Forecast: ${slot ? `+${slot.from_min}–${slot.to_min} min ${slot.crosses.join(' and ')} pressure` : 'no pressure forecast'}`
    + (missing.length ? ` · insufficient: ${missing.join(', ')}` : '')
    + (forecast.baseline_reason ? ` · ${forecast.baseline_reason}` : '')
    + (forecast.timing_unknown.length ? ' · dispatch timing unknown' : '')
    + (forecast.state_errors?.length ? ' · local state incomplete' : '')
    + (!missing.length && !forecast.baseline_reason && forecast.slots.some(s => s.incomplete) ? ' · readings incomplete' : '')
    + (forecast.age_ms >= MINUTE ? ` · as of ${Math.floor(forecast.age_ms / MINUTE)} min ago` : '');
}

export function forecastText(forecast) {
  const number = n => n === null ? '?' : Number(n.toFixed(2));
  return [forecastLine(forecast), ...forecast.slots.map(s =>
    `+${s.from_min}–${s.to_min} min: units ${s.units.length} · memory ${number(s.memory_bytes === null ? null : s.memory_bytes / 1024 ** 3)} GB · CPU ${number(s.cpu_cores)} cores`
      + (s.crosses.length ? ` · PRESSURE ${s.crosses.join(', ')}` : '') + (s.incomplete ? ' · incomplete (known load is a lower bound)' : '')),
  ...(forecast.state_errors ?? []).map(e => `State unknown: ${e}`)].join('\n') + '\n';
}
