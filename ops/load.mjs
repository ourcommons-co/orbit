#!/usr/bin/env node
import { STRAY_AGE_S, readStrays, straysText } from './load_strays.mjs';
// LOAD reads local machine/run state and records history in the user cache, without account readers.
// `run` executes caller argv while holding the user-wide heavy slot; the command may write its project.
// --row-file is only the Ops menu's temporary presentation cache, supplied by its background watch.
// `salvage` also changes machine state: it lists, and on --kill or --ask ends, the user's processes that burn
// CPU in a folder that no longer exists (a removed worktree, a deleted temp folder). Nothing else is offered.
import { reason as childReason } from '../lib/child-reason.mjs';
import { paint as stylePaint } from './style.mjs';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { constants, cpus, homedir, loadavg } from 'node:os';
import { createInterface } from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_THRESHOLDS, judgeMachine, readMemory, readCpu, readGpu, readProcesses, spawnRunner, thresholdsFrom } from '../chain/headroom.mjs';
import { CHAIN } from '../chain/plan-check.mjs';
import { readLoadState } from './load_state.mjs';
import { appendSample, attributeSample, readProcessLoads, readHistory, forecastLoad, forecastLine, forecastText, readForecast, writeForecast } from './load_forecast.mjs';

import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { writeAtomic } from '../plugin/lib/state.mjs';

// ── one user-wide heavy slot ──
// The project ORBIT_STATE_DIR is deliberately ignored: every checkout shares this cache.
export const loadSlotDir = (home = process.env.HOME || homedir()) => join(home, '.cache/orbit/load-slot');
const slotSignals = ['SIGINT', 'SIGTERM', 'SIGHUP'];
const signalCode = signal => 128 + (constants.signals[signal] ?? 1);
const jsonFile = file => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
const removeFile = file => rmSync(file, { force: true });

// One snapshot gives PID identity and group membership on both macOS and Linux. A
// missing/failed snapshot never means dead. Start time prevents stale PID reuse.
function processTable() {
  const r = spawnSync('ps', ['-axo', 'pid=,pgid=,stat=,lstart='], { encoding: 'utf8', timeout: 5000, env: { ...process.env, TZ: 'UTC', LC_ALL: 'C' } });
  if (r.status !== 0) throw new Error(`cannot inspect slot processes: ${childReason(r)}`);
  const rows = r.stdout.split('\n').filter(s => s.trim()).map(line => {
    const m = line.match(/^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.+?)\s*$/);
    if (!m) throw new Error('cannot parse slot process table');
    return { pid: +m[1], group: +m[2], state: m[3], identity: m[4] };
  });
  if (!rows.length) throw new Error('empty slot process table');
  return rows.filter(p => p.pid !== r.pid);
}
const liveProcess = (record, table) => table.some(p => p.pid === record.pid && !p.state.startsWith('Z') && (!record.identity || p.identity === record.identity));
const groupLive = (group, table, except = null) => table.some(p => p.group === group && p.pid !== except && !p.state.startsWith('Z'));
const holderLive = (holder, table) => {
  const leader = table.find(p => p.pid === (holder.group ?? holder.pid));
  // A demonstrably new group leader cannot own the old group's descendants.
  if (leader && holder.identity && leader.identity !== holder.identity) return false;
  return liveProcess(holder, table) || groupLive(holder.group ?? holder.pid, table);
};
const records = dir => readdirSync(dir).filter(n => n.endsWith('.json')).map(name => ({ file: join(dir, name), value: jsonFile(join(dir, name)) })).filter(r => r.value);

// Lamport's bakery algorithm protects ONLY synchronous metadata updates. Unique
// records are never reused: reclaim cannot unlink a newly acquired shared lock.
// Atomic publication gives readers either the old complete record or the new one.
async function slotGate(dir, owner, deadline, cancelled, fn, onWait = () => {}) {
  const contender = { ...owner, id: `${owner.id}-${randomUUID()}` };
  const file = join(dir, `${contender.id}.json`);
  writeAtomic(file, JSON.stringify({ ...contender, choosing: true, ticket: 0 }));
  try {
    const initial = records(dir), table = processTable();
    const ticket = Math.max(0, ...initial.filter(r => liveProcess(r.value, table)).map(r => r.value.ticket)) + 1;
    writeAtomic(file, JSON.stringify({ ...contender, choosing: false, ticket }));
    for (;;) {
      // Read records BEFORE liveness: a newly published PID must not be
      // mistaken for dead merely because it was born after an older snapshot.
      const contenders = records(dir), table = processTable();
      let blocked = false;
      for (const r of contenders) {
        if (r.file === file) continue;
        if (!liveProcess(r.value, table)) { removeFile(r.file); continue; }
        if (r.value.choosing || r.value.ticket < ticket || (r.value.ticket === ticket && r.value.id < contender.id)) blocked = true;
      }
      if (cancelled()) return { cancelled: true };
      if (!blocked) return { value: fn(table) };
      onWait();
      if (performance.now() >= deadline) return { expired: true };
      await sleep(Math.min(50, Math.max(1, deadline - performance.now())));
    }
  } finally { removeFile(file); }
}

const holderText = holder => holder
  ? `pid ${holder.pid}, ${holder.priority}, ${Math.max(0, Math.floor((Date.now() - holder.started) / 1000))}s, ${holder.command.join(' ')}`
  : 'queue arbitration (no current holder)';

export function loadWaitNotice(holder, { at = performance.now(), nextReport = 0 } = {}) {
  return at < nextReport ? null : { text: `Waiting for heavy slot: held by ${holderText(holder)}`, nextReport: at + 60000 };
}

export function parseLoadRun(args, env = process.env) {
  const separator = args.indexOf('--');
  if (separator < 0 || separator === args.length - 1) return null;
  let priority = env.CHAIN_RUN_ID ? 'program' : 'side', wait = 30;
  const seen = new Set();
  for (let i = 0; i < separator; i += 2) {
    const flag = args[i], value = args[i + 1];
    if (seen.has(flag) || i + 1 >= separator) return null;
    seen.add(flag);
    if (flag === '--priority' && ['program', 'side'].includes(value)) priority = value;
    else if (flag === '--wait' && /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value) && Number.isFinite(Number(value) * 60000)) wait = Number(value);
    else return null;
  }
  return { priority, wait, command: args.slice(separator + 1) };
}

// The supervisor is its own group leader BEFORE acquiring the slot. There is no
// spawn/record gap in which a killed launcher leaves unrecorded running work.
async function superviseSlot({ priority, wait, command }) {
  const dir = loadSlotDir(), gate = join(dir, 'gate'), queue = join(dir, 'queue'), holderFile = join(dir, 'holder.json');
  mkdirSync(gate, { recursive: true, mode: 0o700 }); mkdirSync(queue, { recursive: true, mode: 0o700 });
  const identity = processTable().find(p => p.pid === process.pid)?.identity;
  if (!identity) throw new Error('cannot identify slot supervisor');
  const owner = { pid: process.pid, identity, id: `${process.pid}-${randomUUID()}` };
  const waitingFile = join(queue, `${owner.id}.json`), deadline = performance.now() + wait * 60000;
  let cancelled = null, acquired = false, escalation = null, executing = false;
  const cancel = signal => {
    if (cancelled) return;
    cancelled = signal;
    if (executing) {
      // Our handler sees the same group signal and ignores it on the second pass.
      process.kill(-process.pid, signal);
      escalation = setTimeout(() => process.kill(-process.pid, 'SIGKILL'), 3000);
      escalation.unref();
    }
  };
  const handlers = Object.fromEntries(slotSignals.map(s => [s, () => cancel(s)]));
  for (const [s, handler] of Object.entries(handlers)) process.on(s, handler);
  const disconnected = () => cancel('SIGTERM');
  process.on('disconnect', disconnected);
  if (!process.connected) cancel('SIGTERM');
  const event = (kind, record) => appendFileSync(join(dir, 'events.jsonl'), `${JSON.stringify({ at: Date.now(), event: kind, ...record })}\n`, { mode: 0o600 });
  try {
    writeAtomic(waitingFile, JSON.stringify({ ...owner, priority, enqueued: Date.now(), command }));
    let nextReport = 0, holder = null, attempted = false;
    const reportWait = () => {
      holder = jsonFile(holderFile);
      const notice = loadWaitNotice(holder, { nextReport });
      if (notice) { console.error(notice.text); nextReport = notice.nextReport; }
    };
    for (;;) {
      if (cancelled) return signalCode(cancelled);
      if (attempted && performance.now() >= deadline) {
        console.error(`load run: wait expired; held by ${holderText(holder)}`); return 3;
      }
      attempted = true;
      const result = await slotGate(gate, owner, deadline, () => cancelled, table => {
        holder = jsonFile(holderFile);
        if (holder && !holderLive(holder, table)) {
          event('reclaimed', holder); removeFile(holderFile); holder = null;
        }
        const queued = records(queue), queueTable = processTable();
        const waiters = queued.filter(r => {
          if (liveProcess(r.value, queueTable)) return true;
          removeFile(r.file); return false;
        }).map(r => r.value).sort((a, b) => (a.priority === 'program' ? 0 : 1) - (b.priority === 'program' ? 0 : 1) || a.enqueued - b.enqueued || a.id.localeCompare(b.id));
        if (holder || waiters[0]?.id !== owner.id) return false;
        holder = { ...owner, group: process.pid, started: Date.now(), priority, command };
        writeAtomic(holderFile, JSON.stringify(holder));
        acquired = true; // Preserve ownership even if logging fails.
        event('acquired', holder);
        removeFile(waitingFile);
        return true;
      }, reportWait);
      if (result.cancelled) return signalCode(cancelled);
      if (result.value) break;
      reportWait();
      if (result.expired || performance.now() >= deadline) {
        console.error(`load run: wait expired; held by ${holderText(holder)}`); return 3;
      }
      await sleep(Math.min(100, Math.max(1, deadline - performance.now())));
    }
    if (cancelled) return signalCode(cancelled);
    executing = true;
    const [bin, ...args] = priority === 'side' ? ['nice', '-n', '10', ...command] : command;
    const code = await new Promise(resolve => {
      const child = spawn(bin, args, { stdio: 'inherit' });
      child.once('error', e => { console.error(`load run: ${e.message}`); resolve(e.code === 'ENOENT' ? 127 : 126); });
      child.once('exit', (code, signal) => resolve(signal ? signalCode(signal) : code));
    });
    return code;
  } finally {
    removeFile(waitingFile);
    if (acquired) {
      // On a failed process-table read, retain the record for a later safe reclaim.
      // Never release merely because the immediate child or launcher died.
      for (;;) {
        // Keep supervising through descendant cleanup, including cancellation.
        while (groupLive(process.pid, processTable(), process.pid)) await sleep(100);
        const release = await slotGate(gate, owner, performance.now() + 5000, () => false, table => {
          // A later snapshot can see a member absent from the drain snapshot.
          // Continue supervision rather than returning success with a holder.
          if (groupLive(process.pid, table, process.pid)) return false;
          const holder = jsonFile(holderFile);
          if (holder?.id === owner.id) { event('released', holder); removeFile(holderFile); }
          return true;
        });
        if (release.expired) throw new Error('timed out releasing heavy slot; ownership retained');
        if (release.value) break;
      }
    }
    executing = false;
    if (escalation) clearTimeout(escalation);
    for (const [s, handler] of Object.entries(handlers)) process.off(s, handler);
    process.off('disconnect', disconnected);
  }
}

export async function runLoadCommand(options) {
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--slot-supervisor'], { detached: true, stdio: ['inherit', 'inherit', 'inherit', 'ipc'] });
  const handlers = Object.fromEntries(slotSignals.map(signal => [signal, () => { try { child.kill(signal); } catch {} }]));
  for (const [s, handler] of Object.entries(handlers)) process.on(s, handler);
  try {
    return await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('exit', (code, signal) => resolve(signal ? signalCode(signal) : code));
      child.send(options, e => { if (e) reject(e); });
    });
  } finally { for (const [s, handler] of Object.entries(handlers)) process.off(s, handler); }
}

export function gitMaintenanceWarning({ cwd = process.cwd(), env = process.env } = {}) {
  const git = args => spawnSync('git', ['-C', cwd, ...args], { env, encoding: 'utf8', timeout: 5000 });
  const common = git(['rev-parse', '--path-format=absolute', '--git-common-dir']);
  if (common.status !== 0) return null; // Not a checkout; load works outside projects too.
  const gitDir = common.stdout.trim();
  const config = (key, type) => {
    const r = git(['--git-dir', gitDir, 'config', `--${type}`, '--get', key]);
    return r.status === 0 ? r.stdout.trim() : null;
  };
  if (config('maintenance.auto', 'bool') === 'false' && config('gc.auto', 'int') === '0') return null;
  const quote = s => `'${s.replaceAll("'", "'\\''")}'`;
  return { code: 'git-maintenance', detail: `Automatic git maintenance is enabled or unset in the main checkout (${gitDir}). Disable it with: git --git-dir ${quote(gitDir)} config maintenance.auto false; git --git-dir ${quote(gitDir)} config gc.auto 0` };
}

// A wedged fseventsd: one ps sample at or above either threshold. A healthy one idles near 0% CPU and tens of MB;
// the wedge this names sat at 100 to 166% CPU and 2.9 to 3.2 GB resident for 19 days (docs/OPS-MENU.md, LOAD).
export const FSEVENTSD_CPU_PCT = 50;
export const FSEVENTSD_RSS_KIB = 1024 ** 2;   // 1 GiB, as ps reports rss in KiB

/**
 * The fseventsd-wedged warning (macOS), or null: advisory, like git-maintenance, never a refusal. Orbit's worktree
 * installs and clean-ups feed fseventsd file events in bulk; once wedged, only a reboot clears it.
 */
export function fseventsdWarning({ sh = spawnRunner, platform = process.platform } = {}) {
  if (platform !== 'darwin') return null;
  const ps = sh('ps', ['-axo', 'pid=,pcpu=,rss=,comm=']);
  if (ps.code !== 0) return null;   // advisory: an unreadable sample warns of nothing
  for (const line of ps.stdout.split('\n')) {
    const m = line.trim().match(/^(\d+)\s+([\d.]+)\s+(\d+)\s+(.+)$/);
    if (!m || basename(m[4]) !== 'fseventsd') continue;
    const cpu = Number(m[2]), rss = Number(m[3]);
    if (cpu < FSEVENTSD_CPU_PCT && rss < FSEVENTSD_RSS_KIB) return null;
    return { code: 'fseventsd-wedged', detail: `fseventsd (pid ${m[1]}) is at ${fmt(cpu)}% CPU and ${fmt(rss / FSEVENTSD_RSS_KIB)} GiB resident, at or above the wedge thresholds (${FSEVENTSD_CPU_PCT}% CPU or 1 GiB resident): every file event costs more until it is cleared, and worktree installs and clean-ups make hundreds of thousands. sudo killall fseventsd and sudo launchctl kickstart -k system/com.apple.fseventsd fail under System Integrity Protection; reboot to clear it (docs/OPS-MENU.md, LOAD).` };
  }
  return null;
}

const GB = 1024 ** 3;
const unknown = r => r == null || r.value === null;
const reason = (r, fallback) => r?.reason ?? fallback;
const fmt = n => Number(n.toFixed(2)).toString();
const colour = { normal: '36', warn: 'boldWarn', critical: 'boldFail', unknown: '35' };
const paint = (s, level) => stylePaint(colour[level], s);
const resources = { memory: 'memory', cpu_idle_pct: 'cpu', gpu: 'gpu', processes: 'processes' };

// ── HOME's headroom: the last hour in a few numbers ──
const SPARK_BUCKETS = 15, SPARK_SPAN = 3600000;
// Two menus poll every ten seconds; a sample under this old is the same interval's, so the pane does not add another.
const PANE_GAP_MS = 9000;
const busy = s => Number.isFinite(s?.cpu_idle_pct) ? 100 - s.cpu_idle_pct : null;
const memLevel = s => Number.isFinite(s?.memory?.level) ? s.memory.level : null;

/** The heavy slot's holder, only while its process is in this build's process table (never a stale file). */
export function slotHolder(procs, { file = join(loadSlotDir(), 'holder.json') } = {}) {
  if (!procs) return null;
  let h;
  try { h = JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
  if (!Number.isInteger(h?.pid) || !procs.some(p => p.pid === h.pid)) return null;
  const command = Array.isArray(h.command) ? h.command.map(String).join(' ').slice(0, 80) : '';
  return { command, priority: typeof h.priority === 'string' ? h.priority : '', started: Number.isFinite(h.started) ? h.started : null };
}

/** CPU busy and memory pressure over the last hour in SPARK_BUCKETS buckets (null where no sample fell),
 * this reading's figures, the verdict, the slot holder and how CPU splits between programs and the rest. */
export function loadHeadroom(reading, samples, sample, { at = Date.now(), thresholds = DEFAULT_THRESHOLDS, holder = null } = {}) {
  const width = SPARK_SPAN / SPARK_BUCKETS, start = at - SPARK_SPAN;
  const buckets = Array.from({ length: SPARK_BUCKETS }, () => ({ cpu: [], mem: [] }));
  for (const s of Array.isArray(samples) ? samples : []) {
    if (!Number.isFinite(s?.at) || s.at < start || s.at > at) continue;
    const b = buckets[Math.min(SPARK_BUCKETS - 1, Math.floor((s.at - start) / width))];
    if (busy(s) !== null) b.cpu.push(busy(s));
    if (memLevel(s) !== null) b.mem.push(memLevel(s));
  }
  const mean = a => a.length ? Math.round(a.reduce((n, v) => n + v, 0) / a.length) : null;
  const tracked = (sample?.units ?? []).map(u => u.load?.cpu_cores).filter(Number.isFinite);
  const other = sample?.untracked?.cpu_cores;
  const m = reading.memory;
  const v = loadVerdict(reading, thresholds);
  return { version: 1, at, verdict: { level: v.level, resource: v.resource },
    cpu: { busy_pct: busy(reading), load1: Number.isFinite(reading.cpu_load1) ? reading.cpu_load1 : null,
      cores: Number.isFinite(reading.cpu_cores) ? reading.cpu_cores : null, spark: buckets.map(b => mean(b.cpu)) },
    memory: { name: typeof m?.name === 'string' ? m.name : null, level: memLevel(reading),
      available_pct: Number.isFinite(m?.available_pct) ? m.available_pct : null, spark: buckets.map(b => b.mem.length ? Math.max(...b.mem) : null) },
    owners: Number.isFinite(other) ? { programs_cores: Number(tracked.reduce((n, c) => n + c, 0).toFixed(1)), other_cores: Number(other.toFixed(1)) } : null,
    slot: holder };
}

// CPU idle is judged on the 1-minute load average over the core count, not the instant sample: a 250 ms sample of a
// bursty machine reads 70% idle one moment and 0% the next, so the preview, the row and the full view disagreed.
// The sample stays in the reading (cpu_sample_pct) and the pane, and stands in when the load average is unreadable.
// In checkOnly mode, unused GPU/processes readers are skipped, and the 250 ms CPU sample runs only when loadavg is
// unavailable or indicates saturation/insufficient idle cores (to distinguish brief spikes from sustained saturation).
export async function readLoad({ at = Date.now(), readers = { memory: readMemory, cpu: readCpu, gpu: readGpu, processes: readProcesses }, cpuCount = () => cpus().length, loadAvg = () => loadavg(), checkOnly = false, cpu = null } = {}) {
  const reading = { at };
  const readOne = async (name) => {
    try { return await readers[name](); }
    catch (e) { return { value: null, reason: `${name}: ${e.message}` }; }
  };
  reading.memory = await readOne('memory');
  try {
    const n = cpuCount();
    reading.cpu_cores = Number.isInteger(n) && n > 0 ? n : { value: null, reason: 'CPU core count unavailable' };
  } catch (e) { reading.cpu_cores = { value: null, reason: `CPU core count: ${e.message}` }; }
  let load1;
  try {
    const [one] = loadAvg() ?? [];
    // Windows reports [0, 0, 0]: a load average of exactly zero on a running machine is not a reading.
    load1 = Number.isFinite(one) && one > 0 ? one : { value: null, reason: 'load average unavailable' };
  } catch (e) { load1 = { value: null, reason: `load average: ${e.message}` }; }
  const hasLoad = Number.isFinite(load1) && Number.isFinite(reading.cpu_cores);
  const loadIdlePct = hasLoad ? Math.max(0, Math.round(100 * (1 - load1 / reading.cpu_cores))) : null;
  if (checkOnly) {
    const cpuExceeds = hasLoad && (cpu === null ? loadIdlePct <= 0 : cpu > loadIdlePct * reading.cpu_cores / 100);
    if (!hasLoad) {
      reading.cpu_idle_pct = await readOne('cpu');
    } else {
      reading.cpu_load1 = Number(load1.toFixed(2));
      reading.cpu_idle_pct = loadIdlePct;
      if (cpuExceeds) reading.cpu_sample_pct = await readOne('cpu');
    }
    reading.gpu = { value: null, reason: 'not read in check mode', skipped: true };
    reading.processes = { value: null, reason: 'not read in check mode', skipped: true };
  } else {
    reading.cpu_idle_pct = await readOne('cpu');
    reading.gpu = await readOne('gpu');
    reading.processes = await readOne('processes');
    if (hasLoad) {
      reading.cpu_sample_pct = reading.cpu_idle_pct;
      reading.cpu_load1 = Number(load1.toFixed(2));
      reading.cpu_idle_pct = loadIdlePct;
    }
  }
  return reading;
}

function capacity(m) {
  if (unknown(m)) return { value: null, reason: reason(m, 'memory not read') };
  if (Number.isFinite(m.available_bytes)) return { value: m.available_bytes / GB, kind: 'available' };
  if (Number.isFinite(m.reclaimable_pages) && m.page_size > 0) return { value: m.reclaimable_pages * m.page_size / GB, kind: 'reclaimable' };
  return { value: null, reason: m.reclaimable_reason ?? 'memory capacity not read' };
}

export function loadVerdict(r, t = DEFAULT_THRESHOLDS) {
  const { block, warn } = judgeMachine(r, t);
  const issue = block[0] ?? warn.find(w => w.code !== 'headroom-unknown');
  const missing = Object.keys(resources).find(k => unknown(r[k]) && !r[k]?.skipped);
  return { level: block.length ? 'critical' : issue ? 'warn' : missing ? 'unknown' : 'normal',
    resource: issue ? issue.code.replace('headroom-', '') : missing ? resources[missing] : 'memory', block, warn };
}

export function loadRow(reading, thresholds = DEFAULT_THRESHOLDS) {
  const v = loadVerdict(reading, thresholds);
  return paint(`LOAD · ${v.level} ${v.resource}`, v.level);
}

const cpuText = (r, n) => !Number.isFinite(r.cpu_load1) ? `${n}% idle`
  : `${n}% idle · load ${fmt(r.cpu_load1)} on ${r.cpu_cores} cores (1-min avg)${Number.isFinite(r.cpu_sample_pct) ? ` · ${r.cpu_sample_pct}% idle this instant` : ''}`;
const HINT = { preview: 'Salvage CPU: Enter, then s, lists processes you can end', view: 'Salvage CPU: s lists processes you can end' };

export function loadPane(r, t = DEFAULT_THRESHOLDS, { width = 80, hint = null, forecast = null } = {}) {
  const cap = capacity(r.memory), v = loadVerdict(r, t);
  const show = (key, fn) => unknown(r[key]) ? `unknown: ${reason(r[key], `${key} not read`)}` : fn(r[key]);
  const lines = [
    `Memory: ${show('memory', m => `${m.name} pressure · ${Number.isFinite(m.available_pct) ? `${m.available_pct}% available` : cap.value === null ? `reclaimable unknown: ${cap.reason}` : `${fmt(cap.value)} GB reclaimable`}`)}`,
    `CPU: ${show('cpu_idle_pct', n => cpuText(r, n))}`,
    `GPU: ${show('gpu', g => `${g.utilization_pct}% utilisation`)}`,
    `Processes: ${show('processes', p => `${p.count} / ${p.limit ?? 'unlimited'} per-user limit`)}`,
    `Verdict: ${v.level} ${v.resource}`,
    ...(forecast ? [forecastLine(forecast)] : []),
    ...(HINT[hint] ? [HINT[hint]] : []),
  ];
  // Wrap rather than discard an unreadable resource's reason in a narrow preview.
  const size = Number.isFinite(width) ? Math.max(1, Math.floor(width)) : 80;
  return lines.flatMap((line, i) => {
    const chars = Array.from(line), rows = [];
    while (chars.length) rows.push(chars.splice(0, size).join(''));
    return rows.map(row => i === 4 ? paint(row, v.level) : HINT[hint] && i === lines.length - 1 ? stylePaint('dim', row) : row);
  }).join('\n') + '\n';
}

/** A per-task capacity question. Processes and GPU remain advisory. Unknown resources never refuse. */
export function checkLoad(r, { memGb = null, cpu = null } = {}, t = DEFAULT_THRESHOLDS) {
  const refusals = [], unreadable = [];
  for (const [key, name] of Object.entries(resources)) if (unknown(r[key]) && !r[key]?.skipped) unreadable.push({ resource: name, reason: reason(r[key], `${name} not read`) });
  const cap = capacity(r.memory);
  if (!unknown(r.memory) && r.memory.level >= 4) refusals.push({ resource: 'memory', reason: `memory pressure is ${r.memory.name}` });
  if (memGb !== null) {
    if (cap.value === null && !unknown(r.memory)) unreadable.push({ resource: 'memory', reason: cap.reason });
    else if (cap.value !== null && memGb > cap.value) refusals.push({ resource: 'memory', reason: `${fmt(memGb)} GB requested exceeds ${fmt(cap.value)} GB ${cap.kind}` });
  }
  const load = loadVerdict(r, t);
  const sustainedCpu = !Number.isFinite(r.cpu_sample_pct) || r.cpu_sample_pct < 15;
  if (cpu === null && !unknown(r.cpu_idle_pct) && r.cpu_idle_pct <= 0 && sustainedCpu) {
    refusals.push({ resource: 'cpu', reason: `CPU saturation (${r.cpu_idle_pct}% idle)` });
  }
  if (cpu !== null && !unknown(r.cpu_idle_pct)) {
    if (!Number.isFinite(r.cpu_cores) || r.cpu_cores <= 0) unreadable.push({ resource: 'cpu', reason: reason(r.cpu_cores, 'CPU core count unavailable') });
    else {
      const idle = r.cpu_idle_pct * r.cpu_cores / 100;
      if (cpu > idle && sustainedCpu) refusals.push({ resource: 'cpu', reason: `${fmt(cpu)} cores requested exceeds ${fmt(idle)} idle cores` });
    }
  }
  return { verdict: refusals.length ? 'refuse' : 'fit', refusals, unreadable, load };
}

/** Fast in-process capacity check: skips GPU, processes, load state, and idle CPU sampling unless needed. */
export async function checkCapacity({ cpu = null, memGb = null, thresholds = thresholdsFrom(CHAIN.headroom), read = readLoad } = {}) {
  const reading = await read({ checkOnly: true, cpu });
  const result = checkLoad(reading, { memGb, cpu }, thresholds);
  return { reading, ...result };
}

// ── salvage: CPU held by processes nothing needs any more ──
// A candidate is the user's own process, using at least minCpu % CPU (ps's recent average), whose working folder no
// longer exists: its worktree or temp folder was removed under it, so no session can be waiting on its work. Agents,
// test runs and servers in live folders are never offered, however busy; the busiest of them are named instead, so an
// empty list says why. macOS lsof keeps a deleted folder's old path; Linux marks it " (deleted)".
const SALVAGE_MIN_CPU = 1;
const etimeSec = s => {
  const m = s.match(/^(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)$/);
  return m ? ((+(m[1] ?? 0) * 24 + +(m[2] ?? 0)) * 60 + +m[3]) * 60 + +m[4] : null;
};

// macOS lsof escapes non-ASCII path bytes under a C locale as \\xHH; decode them so a cwd reads the same
// in every caller locale. Paths already emitted as UTF-8 are left untouched.
function decodeLsofPath(s) {
  if (!/\\x[0-9a-fA-F]{2}/.test(s)) return s;
  const bytes = [];
  let i = 0;
  while (i < s.length) {
    const m = s.slice(i).match(/^\\x([0-9a-fA-F]{2})/);
    if (m) { bytes.push(parseInt(m[1], 16)); i += 4; }
    else { for (const b of Buffer.from(s[i], 'utf8')) bytes.push(b); i++; }
  }
  return Buffer.from(bytes).toString('utf8');
}

/** The user's processes with their CPU share and working folder, or { value: null, reason }. */
export function readProcs({ sh = spawnRunner, uid = process.getuid?.(), platform = process.platform, minCpu = SALVAGE_MIN_CPU, minAge = 0, partial = false } = {}) {
  const ps = sh('ps', ['-U', String(uid), '-o', 'pid=,ppid=,pcpu=,etime=,command=']);
  if (ps.code !== 0) return { value: null, reason: `ps: ${ps.stderr.trim().split('\n').pop() || `exit ${ps.code}`}` };
  const procs = ps.stdout.split('\n').map(l => l.trim().match(/^(\d+)\s+(\d+)\s+([\d.]+)\s+(\S+)\s+(.*)$/)).filter(Boolean)
    .map(m => ({ pid: +m[1], ppid: +m[2], cpu: +m[3], elapsed_s: etimeSec(m[4]), command: m[5], cwd: null }));
  // Folders only for the processes that matter, so lsof does not walk the whole table.
  const busy = procs.filter(p => p.cpu >= minCpu && p.elapsed_s >= minAge);
  if (!busy.length) return procs;
  const byPid = new Map(procs.map(p => [p.pid, p]));
  if (platform === 'linux') {
    for (const p of busy) { const r = sh('readlink', [`/proc/${p.pid}/cwd`]); if (r.code === 0) p.cwd = r.stdout.trim(); }
  } else {
    const lsofLocale = platform === 'darwin' ? 'en_US.UTF-8' : 'C.UTF-8';
    const r = sh('lsof', ['-a', '-p', busy.map(p => p.pid).join(','), '-d', 'cwd', '-Fpn'], { env: { LC_ALL: lsofLocale } });
    if (!partial && r.code !== 0 && r.stderr.trim()) {
      return { value: null, reason: `lsof: ${r.stderr.trim().split('\n').filter(Boolean).pop()}` };
    }
    let pid = null;
    for (const line of r.stdout.split('\n')) {
      if (line[0] === 'p') pid = +line.slice(1);
      else if (line[0] === 'n' && byPid.has(pid)) byPid.get(pid).cwd = decodeLsofPath(line.slice(1));
    }
    const missing = busy.filter(p => !p.cwd).map(p => p.pid);
    if (!partial && missing.length) return { value: null, reason: `lsof: no cwd for ${missing.join(',')}` };
  }
  return procs;
}

/** Split processes into salvage candidates and the busiest live ones. Never this process or its ancestors. */
export function salvagePlan(procs, { exists = existsSync, self = process.pid, minCpu = SALVAGE_MIN_CPU, top = 3 } = {}) {
  const byPid = new Map(procs.map(p => [p.pid, p])), mine = new Set([1]);
  for (let p = self; p && !mine.has(p); p = byPid.get(p)?.ppid) mine.add(p);
  const gone = cwd => !!cwd && cwd !== '/' && (cwd.endsWith(' (deleted)') || !exists(cwd));
  const busy = procs.filter(p => p.cpu >= minCpu && !mine.has(p.pid)).sort((a, b) => b.cpu - a.cpu);
  const candidates = busy.filter(p => gone(p.cwd));
  return { candidates, busiest: busy.filter(p => !gone(p.cwd)).slice(0, top),
    cpu: Number(candidates.reduce((a, p) => a + p.cpu, 0).toFixed(1)) };
}

const short = (s, n = 90) => s.length > n ? `${s.slice(0, n - 1)}…` : s;
export function salvageText({ candidates, busiest, cpu }) {
  const out = [];
  if (candidates.length) {
    out.push(`Salvage CPU: ${candidates.length} process${candidates.length === 1 ? '' : 'es'} running in deleted folders, ${cpu}% CPU in all:`);
    for (const p of candidates) out.push(`  ${p.pid}  ${p.cpu}%  ${short(p.command)}`, `         in ${p.cwd} (gone)`);
  } else {
    out.push('Nothing to salvage: no process of yours is using CPU in a deleted folder.');
    if (busiest.length) {
      out.push('The busiest are live work, so they are left alone:');
      for (const p of busiest) out.push(`  ${p.pid}  ${p.cpu}%  ${short(p.command)}`);
    }
  }
  return out.join('\n') + '\n';
}

/** End each pid that is still a candidate when re-read: SIGTERM, then SIGKILL after graceMs. */
export async function salvageKill(pids, { read = readProcs, plan = salvagePlan, signal = (pid, sig) => process.kill(pid, sig),
  alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } }, graceMs = 3000 } = {}) {
  const procs = read();
  if (!Array.isArray(procs)) return pids.map(pid => ({ pid, outcome: 'skipped', reason: procs.reason }));
  const now = new Map(plan(procs).candidates.map(p => [p.pid, p]));
  const results = [];
  for (const pid of pids) {
    const p = now.get(pid);
    if (!p) { results.push({ pid, outcome: 'skipped', reason: 'not a salvage candidate (re-read just now)' }); continue; }
    try { signal(pid, 'SIGTERM'); } catch (e) { if (e.code !== 'ESRCH') { results.push({ pid, outcome: 'failed', reason: e.message }); continue; } }
    for (let waited = 0; alive(pid) && waited < graceMs; waited += 100) await sleep(100);
    if (alive(pid)) { try { signal(pid, 'SIGKILL'); } catch {} }
    results.push(alive(pid) ? { pid, outcome: 'failed', reason: 'still running after SIGKILL' } : { pid, outcome: 'ended', command: p.command });
  }
  return results;
}

async function askLine(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try { return await new Promise(res => rl.question(question, res)); } finally { rl.close(); }
}

const USAGE = 'usage: orbit load check [--mem-gb <n>] [--cpu <cores>] [--json] | orbit load forecast [--horizon <minutes>] [--json] | orbit load strays [--json] | orbit load salvage [--json | --ask | --kill <pid>...] | orbit load run [--priority program|side] [--wait <minutes>] -- <command>';
async function salvage(args, { procs, kill, ask, out, usage }) {
  const [flag, ...rest] = args;
  if (flag === '--kill') {
    if (!rest.length || rest.some(a => !/^[1-9]\d*$/.test(a))) return usage();
    const results = await kill(rest.map(Number));
    for (const r of results) out(r.outcome === 'ended' ? `ended ${r.pid}  ${short(r.command)}\n` : `${r.outcome} ${r.pid}: ${r.reason}\n`);
    return results.every(r => r.outcome === 'ended') ? 0 : 1;
  }
  if (rest.length || ![undefined, '--json', '--ask'].includes(flag)) return usage();
  const list = procs();
  if (!Array.isArray(list)) { out(`Salvage unknown: ${list.reason}\n`); return flag === '--ask' ? (await ask('Press enter to return. '), 0) : 1; }
  const plan = salvagePlan(list);
  if (flag === '--json') { out(`${JSON.stringify(plan, null, 2)}\n`); return 0; }
  out(salvageText(plan));
  if (flag !== '--ask') return 0;
  if (!plan.candidates.length) { await ask('\nPress enter to return. '); return 0; }
  const answer = await ask(`\nEnd ${plan.candidates.length === 1 ? 'it' : `all ${plan.candidates.length}`}? Type yes to end, anything else keeps them: `);
  if (answer.trim().toLowerCase() !== 'yes') { out('Kept; nothing was ended.\n'); await ask('Press enter to return. '); return 0; }
  const code = await salvage(['--kill', ...plan.candidates.map(p => String(p.pid))], { procs, kill, ask, out, usage });
  await ask('Press enter to return. ');
  return code;
}

// A pane render (fzf ends a stale preview) or a check exits on SIGINT, SIGTERM or SIGHUP with the signal's code.
// With a listener installed, the signal waits for the synchronous locked append to return, so withLock's finally
// releases the history lock first; without one, the default action ended the process inside it and the lock stayed.
let releasing = false;
function releaseOnSignal() {
  if (releasing) return;
  releasing = true;
  for (const signal of slotSignals) process.on(signal, () => process.exit(signalCode(signal)));
}

export async function main(argv, { read = readLoad, thresholds = thresholdsFrom(CHAIN.headroom), out = s => process.stdout.write(s), err = s => process.stderr.write(s),
  strays = () => readStrays({ procs: () => readProcs({ minCpu: 0, minAge: STRAY_AGE_S, partial: true }) }), procs = readProcs, kill = salvageKill, ask = askLine, state = readLoadState, history = readHistory,
  record = appendSample, forecasts = record === appendSample ? { read: readForecast, write: writeForecast } : null, processLoads = readProcessLoads, now = Date.now, maintenance = gitMaintenanceWarning, fseventsd = fseventsdWarning } = {}) {
  const args = [...argv], mode = args.shift();
  let memGb = null, cpu = null, json = false, width = 80, rowFile = null, hint = 'preview', horizonMin = 60;
  const seen = new Set();
  const usage = () => { err(`${USAGE}\n`); return 2; };
  if (mode === '--help' && !args.length) { out(`${USAGE}\n`); return 0; }
  if (mode === 'strays') {
    if (args.length && !(args.length === 1 && args[0] === '--json')) return usage();
    const report = await strays();
    out(args.length ? `${JSON.stringify(report, null, 2)}\n` : straysText(report));
    return 0;
  }
  if (mode === 'run') { const options = parseLoadRun(args); return options ? runLoadCommand(options) : usage(); }
  if (mode === 'salvage') return salvage(args, { procs, kill, ask, out, usage });
  if (!['check', '--pane', 'forecast'].includes(mode)) return usage();
  while (args.length) {
    const flag = args.shift();
    if (seen.has(flag)) return usage();
    seen.add(flag);
    if (['check', 'forecast'].includes(mode) && flag === '--json') json = true;
    else if (mode === 'forecast' && flag === '--horizon') {
      const value = args.shift();
      if (!/^[1-9]\d*$/.test(value ?? '')) return usage();
      horizonMin = Number(value);
      if (!Number.isInteger(horizonMin) || horizonMin > 10080) return usage();
    }
    else if (mode === 'check' && ['--mem-gb', '--cpu'].includes(flag)) {
      const text = args.shift();
      if (!text || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return usage();
      const n = Number(text);
      if (!Number.isFinite(n) || n < 0) return usage();
      if (flag === '--mem-gb') memGb = n; else cpu = n;
    } else if (mode === '--pane' && flag.startsWith('--width=')) {
      width = Number(flag.slice(8));
      if (!Number.isInteger(width) || width < 1) return usage();
    } else if (mode === '--pane' && flag === '--view') hint = 'view';
    else if (mode === '--pane' && flag === '--row-file') {
      rowFile = args.shift();
      if (!rowFile || rowFile.startsWith('--')) return usage();
    } else return usage();
  }
  releaseOnSignal();
  let at = now();
  let local = { programs: [], units: [], errors: [] };
  if (mode !== 'check') {
    try { local = state({ at }); } catch (e) { local = { programs: [], units: [], errors: [e.message] }; }
  }
  const predict = samples => ({ ...forecastLoad(samples, local.programs, { at, horizonMin, thresholds }), state_errors: local.errors });
  // The pane's forecast line: slots are 15 minutes wide, so one whole-history forecast serves every open menu for
  // FORECAST_MAX_AGE_MS and says its age. Only with the real history (`forecasts` names its cache); an injected
  // `record` without one forecasts from the samples it returned, as before.
  const paneForecast = samples => {
    if (!forecasts) return predict(samples);
    const kept = forecasts.read({ at, horizonMin });
    if (kept) return { ...kept.forecast, state_errors: local.errors, age_ms: at - kept.at };
    let all = samples;
    try { all = history({ at }); } catch (e) { local.errors.push(`history: ${e.message}`); }
    const made = predict(all);
    try { forecasts.write(made, { at, horizonMin }); } catch (e) { err(`load forecast cache: ${e.message}\n`); }
    return made;
  };
  if (mode === 'forecast') {
    let samples = [];
    try { samples = history({ at }); } catch (e) { local.errors.push(`history: ${e.message}`); }
    const forecast = predict(samples);
    out(json ? `${JSON.stringify(forecast, null, 2)}\n` : forecastText(forecast));
    return 0;
  }
  const reading = mode === 'check' && read === readLoad ? await readLoad({ checkOnly: true, cpu }) : await read();
  at = Math.max(at, reading.at);
  let samples = [], trees, recorded = { status: 'recorded' };
  try { trees = processLoads(); } catch (e) { trees = { value: null, reason: `process trees: ${e.message}` }; }
  const sample = attributeSample(reading, local.units, trees, local.errors);
  // A pane draws the last hour and polls beside other menus' panes; a check records its own sample without a full-history re-parse.
  try { samples = record(sample, mode === '--pane' ? { recentMs: SPARK_SPAN, minGapMs: PANE_GAP_MS } : { recentMs: SPARK_SPAN, readBack: false }); }
  catch (e) {
    err(`load history: ${e.message}\n`); local.errors.push(`history: ${e.message}`);
    // The capacity verdict stands either way; a reader of the JSON learns whether its sample is in history.
    recorded = { status: e.recorded ? 'recorded' : 'failed', error: e.message };
  }
  await new Promise(resolve => setImmediate(resolve)); // a signal that arrived during the append exits here
  if (mode === '--pane') {
    if (rowFile) {
      writeFileSync(rowFile, `${loadRow(reading, thresholds)}\n`);
      // HOME's compact last hour, from the samples this build already holds: no second read of the history.
      try {
        const head = loadHeadroom(reading, samples, sample, { at, thresholds, holder: slotHolder(Array.isArray(trees) ? trees : null) });
        const file = join(dirname(resolve(rowFile)), 'load.headroom.json');
        writeFileSync(`${file}.${process.pid}`, `${JSON.stringify(head)}\n`); renameSync(`${file}.${process.pid}`, file);
      } catch (e) { err(`load headroom: ${e.message}\n`); }
    }
    out(loadPane(reading, thresholds, { width, hint, forecast: paneForecast(samples) }));
    return 0;
  }
  const result = checkLoad(reading, { memGb, cpu }, thresholds);
  if (result.refusals.some(r => r.resource === 'memory')) {
    try {
      const report = await strays();
      if (report.count) result.strays = report;
    } catch { /* Diagnostics never change the capacity verdict. */ }
  }
  // Advisory warnings: each raises a normal or unknown level to warn, naming itself, and never refuses.
  for (const warning of [maintenance(), fseventsd()]) {
    if (!warning) continue;
    result.load.warn.push(warning);
    if (['normal', 'unknown'].includes(result.load.level)) { result.load.level = 'warn'; result.load.resource = warning.code; }
  }
  if (json) out(`${JSON.stringify({ reading, ...result, history: recorded }, null, 2)}\n`);
  else {
    out(`LOAD check: ${result.verdict}\n`);
    for (const r of result.refusals) out(`  refuse ${r.resource}: ${r.reason}\n`);
    for (const r of result.unreadable) out(`  unknown ${r.resource}: ${r.reason}\n`);
    for (const w of result.load.warn.filter(w => w.code !== 'headroom-unknown')) out(`  warn ${w.detail}\n`);
    if (result.strays) out(`  ${result.strays.count} strays hold ${(result.strays.memory_bytes / 1024 ** 3).toFixed(2)} GB measured${result.strays.memory_unknown ? ` (${result.strays.memory_unknown} footprints unknown)` : ''}; orbit load strays lists them.\n`);
    if (result.refusals.length) out('Wait and re-check, or reduce the work and run serially.\n');
  }
  return result.refusals.length ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const run = process.argv[2] === '--slot-supervisor' && process.send
    ? new Promise((resolve, reject) => {
      if (!process.connected) { resolve(143); return; }
      const abandoned = () => resolve(143);
      process.once('disconnect', abandoned);
      process.once('message', options => { process.off('disconnect', abandoned); superviseSlot(options).then(resolve, reject); });
    }) : main(process.argv.slice(2));
  run.then(code => { if (process.argv[2] === '--slot-supervisor') { if (process.connected) process.disconnect(); process.exit(code); } process.exitCode = code; }).catch(e => { console.error(`load: ${e.message}`); if (process.argv[2] === '--slot-supervisor') process.exit(2); process.exitCode = 2; });
}
