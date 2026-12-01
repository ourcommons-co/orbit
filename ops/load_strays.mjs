// Read-only stray diagnostics. Unknown ownership and memory stay unknown, never RSS-as-footprint.
import { statSync } from 'node:fs';
import { spawnRunner } from '../chain/headroom.mjs';

export const STRAY_AGE_S = 86400;
const unavailable = reason => ({ value: null, reason });
const probe = (reader, label) => { try { return reader(); } catch (e) { return unavailable(`${label}: ${e.message}`); } };
const session = command => /(?:^|[\s/])(claude|codex|orbit)(?:\s|$)|(?:leader|agent-stub)\.mjs/.test(command);
const vm = command => /com\.docker\.virtualization|Docker\.app\/.*(?:Virtualization|qemu|hyperkit)|com\.docker\.hyperkit/i.test(command);
const profile = command => command.match(/--user-data-dir(?:=|\s+)(?:"([^"]+)"|'([^']+)'|(\S+))/)?.slice(1).find(Boolean);
const agentFolder = path => /\/(?:agent[-_]?jobs?|jobs|\.orbit|\.claude|\.codex)\//.test(path);
const folderState = path => {
  try { statSync(path); return 'live'; } catch (e) { if (e.code === 'ENOENT') return 'gone'; throw e; }
};

/** Pure planner: readers supply process-boundary observations; no signals, prompts or writes. */
export function straysPlan(processes, { containers = unavailable('container reader unavailable'), memory = unavailable('compressed-page footprint reader unavailable'),
  folder = folderState, self = process.pid, minAge = STRAY_AGE_S } = {}) {
  const rows = [], omitted = [];
  if (!Array.isArray(processes)) {
    return { rows, count: 0, memory_bytes: 0, memory_unknown: 0, omitted: [{ class: 'processes', reason: processes?.reason || 'process read failed' },
      { class: 'containers', reason: 'process ownership could not be read' }, { class: 'runtime-vm', reason: 'process ownership could not be read' }] };
  }
  const byPid = new Map(processes.map(p => [p.pid, p])), protectedPids = new Set([1, self]);
  for (let p = byPid.get(self); p && !protectedPids.has(p.ppid); p = byPid.get(p.ppid)) protectedPids.add(p.ppid);
  for (const p of processes) if (session(p.command) && (p.ppid !== 1 || (!p.cwd || probe(() => folder(p.cwd), 'folder') !== 'gone'))) protectedPids.add(p.pid);
  let changed = true;
  while (changed) {
    changed = false;
    for (const p of processes) if (p.ppid !== 1 && protectedPids.has(p.ppid) && !protectedPids.has(p.pid)) { protectedPids.add(p.pid); changed = true; }
  }
  const gone = (path, kind) => {
    if (!path) { omitted.push({ class: kind, reason: 'working folder unavailable' }); return false; }
    if (path === '/') return false;
    const result = probe(() => folder(path.replace(/ \(deleted\)$/, '')), 'folder');
    if (result?.value === null) omitted.push({ class: kind, reason: result.reason });
    return result === 'gone';
  };
  const add = (kind, item, key) => {
    const m = memory instanceof Map ? memory.get(key) : null;
    const known = Number.isFinite(m?.bytes) && m.bytes >= 0 && m.includes_compressed === true;
    rows.push({ class: kind, ...item, memory_bytes: known ? m.bytes : null,
      memory_source: known ? m.source : null, memory_reason: known ? null : (m?.reason || memory?.reason || 'compressed-page footprint unavailable') });
  };
  if (!Array.isArray(containers)) for (const kind of ['containers', 'runtime-vm']) omitted.push({ class: kind, reason: containers?.reason || 'container read failed' });
  for (const p of processes) {
    if (protectedPids.has(p.pid) || !Number.isFinite(p.elapsed_s) || p.elapsed_s < minAge) continue;
    let kind;
    if (vm(p.command)) {
      if (Array.isArray(containers) && !containers.some(c => c.running)) kind = 'runtime-vm';
    } else if (/--remote-debugging-port(?:=|\s)/.test(p.command) && agentFolder(profile(p.command) || '')) {
      if (gone(profile(p.command), 'debug-browser')) kind = 'debug-browser';
    } else if (gone(p.cwd, 'deleted-folder')) kind = 'deleted-folder';
    if (kind) add(kind, { pid: p.pid, name: p.command, age_s: p.elapsed_s }, p.pid);
  }
  if (Array.isArray(containers)) for (const c of containers) {
    if (!Number.isFinite(c.age_s) || c.age_s < minAge || c.owner_unknown || byPid.has(c.owner_pid)) continue;
    if ((c.folders || []).some(path => !gone(path, 'containers'))) continue;
    add('container', { name: c.name, id: c.id, age_s: c.age_s }, `container:${c.id}`);
  }
  return { rows, count: rows.length, memory_bytes: rows.reduce((sum, r) => sum + (r.memory_bytes ?? 0), 0),
    memory_unknown: rows.filter(r => r.memory_bytes === null).length, omitted };
}

/** top MEM is the physical footprint, including compressed pages; CMPRS is already included. */
export function readFootprints({ sh = spawnRunner, platform = process.platform } = {}) {
  if (platform !== 'darwin') return unavailable(`compressed-page footprint reader unavailable on ${platform}`);
  const r = sh('top', ['-l', '1', '-stats', 'pid,mem,cmprs']);
  if (r.code !== 0) return unavailable(`top: ${r.stderr.trim() || `exit ${r.code}`}`);
  const result = new Map();
  for (const line of r.stdout.split('\n')) {
    const m = line.trim().match(/^(\d+)\s+(\d+(?:\.\d+)?)([KMGT]?)[B+\-]?\s+/i);
    if (m) result.set(+m[1], { bytes: Number(m[2]) * 1024 ** ('KMGT'.indexOf(m[3].toUpperCase()) + 1), includes_compressed: true, source: 'top MEM (includes compressed pages)' });
  }
  return result.size ? result : unavailable('top: no footprint rows');
}

/** Only query a local Docker socket. Remote contexts cannot establish local ownership. */
export function readStrayContainers({ sh = spawnRunner, at = Date.now() } = {}) {
  const run = args => {
    const r = sh('docker', args);
    if (r.code !== 0) throw new Error(`docker: ${r.stderr.trim() || `exit ${r.code}`}`);
    return r.stdout;
  };
  return probe(() => {
    const contexts = JSON.parse(run(['context', 'inspect']));
    const host = process.env.DOCKER_HOST || contexts[0]?.Endpoints?.docker?.Host;
    if (!host?.startsWith('unix://')) throw new Error('container context is not a local Unix socket');
    const ids = run(['--host', host, 'ps', '-aq', '--no-trunc']).trim().split(/\s+/).filter(Boolean);
    if (!ids.length) return [];
    const inspected = JSON.parse(run(['--host', host, 'inspect', ...ids]));
    if (!Array.isArray(inspected) || inspected.length !== ids.length) throw new Error('incomplete container inspection');
    return inspected.map(c => {
      if (!c.Id || !Number.isFinite(Date.parse(c.Created)) || typeof c.State?.Running !== 'boolean') throw new Error('malformed container inspection');
      const labels = c.Config?.Labels || {};
      const owner = labels['orbit.session.pid'];
      return { id: c.Id, name: c.Name?.replace(/^\//, '') || c.Id, age_s: (at - Math.max(Date.parse(c.Created), Date.parse(c.State?.StartedAt) || 0)) / 1000,
        running: c.State?.Running === true, owner_pid: owner ? Number(owner) : null,
        owner_unknown: owner !== undefined && !/^[1-9]\d*$/.test(owner),
        folders: [...(c.Mounts || []).filter(m => m.Type === 'bind').map(m => m.Source),
          ...[labels['com.docker.compose.project.working_dir']].filter(Boolean)] };
    });
  }, 'containers');
}

export function readStrays({ procs, containers = readStrayContainers, memory = readFootprints, ...options } = {}) {
  return straysPlan(probe(procs, 'processes'), { containers: probe(containers, 'containers'), memory: probe(memory, 'memory'), ...options });
}

export function straysText(report) {
  const gb = bytes => (bytes / 1024 ** 3).toFixed(2);
  return [`Strays: ${report.count}, ${gb(report.memory_bytes)} GB measured${report.memory_unknown ? `; ${report.memory_unknown} footprint(s) unknown` : ''} (read-only; age floor 1 day).`,
    ...report.rows.map(r => `  ${r.class} ${r.pid ?? r.name} · ${(r.age_s / 86400).toFixed(1)} days · ${r.memory_bytes === null ? `memory unknown: ${r.memory_reason}` : `${gb(r.memory_bytes)} GB (${r.memory_source})`} · ${r.name}`),
    ...report.omitted.map(r => `  unavailable ${r.class}: ${r.reason}`)].join('\n') + '\n';
}
