#!/usr/bin/env node
// Per-user infrastructure. No model calls, network sync, native store writes or worktree cwd.
import { createServer } from 'node:net';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmdirSync, rmSync, watch, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { BacklogIndex, repositoryIdentity, staleReason } from '../lib/backlog-index.mjs';
import { statePaths, prepareSocketDir, select, associationsOf, backlogOf } from '../lib/backlog-state.mjs';
import { isMain } from '../lib/is-main.mjs';
const REPLY_ONLY = new Set(['snapshot', 'status', 'watch', 'harness', 'harness-watch', 'plan', 'plan-watch']);
const startIdentity = pid => {
  try { return execFileSync('ps', ['-p', String(pid), '-o', 'lstart='], { cwd: '/', encoding: 'utf8', timeout: 1000, env: { ...process.env, LC_ALL: 'C' } }).trim() || null; }
  catch { return null; }
};
function readOwner(lock) { try { return JSON.parse(readFileSync(join(lock, 'owner.json'), 'utf8')); } catch { return null; } }
function claim(paths) {
  const owner = { pid: process.pid, start: startIdentity(process.pid), token: randomUUID(), startedAt: Date.now() };
  if (!owner.start) throw new Error('cannot establish collector process/start identity');
  const take = () => {
    const candidate = mkdtempSync(`${paths.lock}.candidate-`);
    try {
      writeFileSync(join(candidate, 'owner.json'), JSON.stringify(owner), { mode: 0o600 });
      renameSync(candidate, paths.lock); // Publish a complete identity; startup cannot leave an empty owner directory.
    } finally { rmSync(candidate, { recursive: true, force: true }); }
  };
  try { take(); }
  catch (e) {
    if (!['EEXIST', 'ENOTEMPTY'].includes(e.code)) throw e;
    // Recovery is serialized too: never delete a replacement owner's socket or lock.
    const recovery = `${paths.lock}.recovery`;
    try { mkdirSync(recovery, { mode: 0o700 }); } catch { return null; }
    try {
      const old = readOwner(paths.lock);
      if (!old || startIdentity(old.pid) === old.start) return null;
      rmSync(paths.lock, { recursive: true }); take();
    } finally { rmSync(recovery, { recursive: true, force: true }); }
  }
  return owner;
}
export async function serve() {
  process.chdir('/'); process.umask(0o077);
  const paths = statePaths({ prepareSocket: false }), owner = claim(paths); if (!owner) return;
  let db, server; const entries = new Map(), harnessEntries = new Map(), planEntries = new Map(), nativeWatchers = new Map(), clients = new Set(); let lastRequest = Date.now(), serial = Promise.resolve();
  // FSEvents close can block for hundreds of milliseconds. Detach retired callbacks immediately, then
  // close at most one native handle per turn so pings and signals run between closes, even after a burst.
  const retired = new Set(); let retiring = false;
  const drainRetired = () => {
    const [watcher] = retired;
    if (!watcher) { retiring = false; return; }
    retired.delete(watcher); watcher.close();
    setImmediate(drainRetired);
  };
  const retire = watcher => {
    watcher.removeAllListeners('change'); watcher.removeAllListeners('error');
    watcher.on('error', () => {}); // A late event from an old handle must not remove its replacement.
    retired.add(watcher);
    if (!retiring) { retiring = true; setImmediate(drainRetired); }
  };
  const cleanup = () => {
    // This runs only at process exit: the OS releases watchers, without serial native closes delaying ownership.
    for (const client of clients) client.destroy();
    try { db?.close(); } catch { /* Closing a damaged/already closed index must still release ownership. */ }
    if (readOwner(paths.lock)?.token !== owner.token) return;
    try {
      if (server) {
        server.close(); // Closing a Unix server also unlinks its socket pathname.
        rmSync(paths.socket, { force: true });
        try { rmdirSync(dirname(paths.socket)); }
        catch (e) { if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(e.code)) throw e; }
      }
    } finally { rmSync(paths.lock, { recursive: true, force: true }); }
  };
  process.once('exit', cleanup);
  process.once('SIGTERM', () => process.exit(0)); process.once('SIGINT', () => process.exit(0));
  const { DatabaseSync } = await import('node:sqlite');
  let index;
  try { db = new DatabaseSync(paths.database); index = new BacklogIndex(db); }
  catch {
    try { db?.close(); } catch { /* damaged DB */ }
    // Keep at most one damaged index for inspection; it contains derived records only.
    if (existsSync(paths.database)) renameSync(paths.database, `${paths.database}.damaged`);
    rmSync(`${paths.database}-journal`, { force: true });
    db = new DatabaseSync(paths.database); index = new BacklogIndex(db);
  }
  const enqueue = fn => { const task = serial.then(fn); serial = task.catch(() => {}); return task; };
  const writable = socket => {
    if (socket.destroyed) return false;
    if (socket.writableLength > 8 << 20) { socket.destroy(); return false; }
    return true;
  };
  const send = (socket, value) => { if (writable(socket)) socket.write(JSON.stringify(value) + '\n'); };
  let harnessEngine;
  const cues = new Set();
  function pruneNativeWatchers() {
    const wanted = new Set([...harnessEntries.values()].flatMap(e => [...(e.nativePaths ?? [])]));
    for (const [path, w] of nativeWatchers) if (!wanted.has(path)) { retire(w); nativeWatchers.delete(path); }
    return wanted;
  }
  async function harnessRefresh(entry) {
    try {
      const config = JSON.parse(readFileSync(join(entry.descriptor.main, '.orbit/config.json'), 'utf8'));
      if (config.backlog?.liveIndex?.enabled === false) { disable(entry.descriptor.common); throw new Error('shared harness monitoring disabled'); }
      harnessEngine ??= new (await import('../lib/harness-observations.mjs')).HarnessObservations(db);
      const { worktreeRecords, git } = await import('../lib/backlog-index.mjs');
      // Worktree topology is shared with backlog monitoring when available.
      let worktrees = entries.get(entry.descriptor.common)?.snapshot?.worktrees;
      if (!worktrees || Date.now() - (entry.topologyAt ?? 0) >= 30000) {
        worktrees = worktreeRecords(await git(entry.descriptor.common, ['worktree', 'list', '--porcelain', '-z']));
        entry.topologyAt = Date.now(); entry.worktrees = worktrees;
      }
      const previous = entry.snapshot;
      entry.snapshot = harnessEngine.collect(entry.descriptor.main, (worktrees ?? entry.worktrees).map(w => w.path));
      for (const observation of entry.snapshot.observations) {
        const old = previous?.observations?.find(a => a.harness === observation.harness && a.session === observation.session && a.process?.pid === observation.process?.pid && a.process?.started === observation.process?.started);
        observation.transitionId = old?.activity === observation.activity ? old.transitionId
          : `${owner.token}:${entry.snapshot.generation}:${observation.process?.pid}:${observation.process?.started}:${observation.activity}`;
      }
      const paths = new Set([process.env.OPS_CLAUDE_SESSIONS || join(homedir(), '.claude/sessions'),
        process.env.OPS_CLAUDE_PROJECTS || join(homedir(), '.claude/projects'), join(entry.descriptor.main, '.orbit/mirror'),
        ...[...harnessEngine.transcripts.seen].map(dirname)]);
      entry.nativePaths = paths;
      const wanted = pruneNativeWatchers();
      for (const path of wanted) if (!nativeWatchers.has(path)) {
        try {
          const w = watch(path, () => {
            for (const e of harnessEntries.values()) if (e.subscribers.size && e.nativePaths?.has(path) && !e.pending) {
              e.pending = true;
              setTimeout(() => enqueue(() => harnessRefresh(e)).catch(() => {}).finally(() => { e.pending = false; }), 100);
            }
          });
          w.on('error', () => { retire(w); nativeWatchers.delete(path); }); nativeWatchers.set(path, w);
        } catch { /* two-second/ten-second reconciliation remains available */ }
      }
    } catch (error) {
      entry.snapshot = { ...entry.snapshot, state: 'unavailable', error: error.message, observedAt: entry.snapshot?.observedAt ?? null };
    }
    entry.sampledAt = Date.now();
    for (const socket of entry.subscribers) send(socket, entry.snapshot);
    return entry.snapshot;
  }
  function publish(entry) {
    const key = JSON.stringify([entry.snapshot.generation, entry.snapshot.state, entry.snapshot.error, entry.snapshot.watchErrors]);
    if (key === entry.publishedKey) return;
    entry.publishedKey = key;
    // Serialize once per requested shape, shared by every subscriber of that shape for this publication.
    const lines = new Map();
    for (const [socket, { task, reply }] of entry.subscribers) {
      if (!writable(socket)) continue;
      const shape = JSON.stringify([task, reply]);
      if (!lines.has(shape)) {
        const value = select({ ...entry.snapshot, owner, indexed: true }, task);
        lines.set(shape, JSON.stringify(reply === 'backlog' ? backlogOf(value) : reply === 'associations' ? associationsOf(value) : value) + '\n');
      }
      socket.write(lines.get(shape));
    }
  }
  // Durable plans: one collector over every worktree's canonical record (lib/durable-plan-observations.mjs), fanned
  // out to the tabs that watch it. Records live under the private plans state root; a watcher there, debounced,
  // plus the two-second reconciliation below (cheap: unchanged stamps reuse the projection) keep it current.
  let planEngine;
  const plansRoot = () => join(homedir(), '.local', 'state', 'orbit', 'plans');
  async function planRefresh(entry) {
    try {
      planEngine ??= new (await import('../lib/durable-plan-observations.mjs')).PlanObservations();
      const { worktreeRecords, git, hash } = await import('../lib/backlog-index.mjs');
      let worktrees = entries.get(entry.descriptor.common)?.snapshot?.worktrees ?? harnessEntries.get(entry.descriptor.common)?.worktrees;
      if (!worktrees || Date.now() - (entry.topologyAt ?? 0) >= 30000) {
        worktrees = worktreeRecords(await git(entry.descriptor.common, ['worktree', 'list', '--porcelain', '-z']));
        entry.topologyAt = Date.now();
      }
      entry.worktrees = worktrees;
      entry.snapshot = { ...planEngine.collect(entry.descriptor.common, worktrees), owner };
      const root = join(plansRoot(), hash(entry.descriptor.common));
      if (!entry.watchers.has(root)) {
        try {
          const w = watch(root, { recursive: true }, () => {
            if (entry.debounce) return;
            entry.debounce = setTimeout(() => { entry.debounce = null; enqueue(() => planRefresh(entry)).catch(() => {}); }, 100);
          });
          w.on('error', () => { retire(w); entry.watchers.delete(root); });
          entry.watchers.set(root, w);
        } catch { /* no plan directory yet: reconciliation covers it */ }
      }
    } catch (error) {
      entry.snapshot = { ...(entry.snapshot ?? { schemaVersion: 1, plans: [] }), state: 'unavailable', error: error.message, observedAt: entry.snapshot?.observedAt ?? null, owner };
    }
    entry.sampledAt = Date.now();
    for (const socket of entry.subscribers) send(socket, entry.snapshot);
    return entry.snapshot;
  }
  function invalidate(entry, path = null) {
    if (path) entry.dirty.add(path); else entry.full = true;
    if (entry.debounce) return;
    entry.debounce = setTimeout(() => {
      entry.debounce = null;
      enqueue(() => refresh(entry)).catch(() => {});
    }, 100);
  }
  function watchers(entry) {
    const desired = new Map();
    const add = (path, wt, recursive = false, filter = null) => desired.set(path, { wt, recursive, filter });
    const d = entry.descriptor;
    add(d.common, null, false, name => ['HEAD', 'packed-refs', 'config', 'worktrees', 'refs'].includes(name));
    add(join(d.common, 'refs'), null, true); add(join(d.common, 'worktrees'), null, true);
    for (const w of entry.snapshot.worktrees) {
      add(w.path, w.path, false, name => [d.config.dir.split('/')[0], '.git', '.orbit'].includes(name));
      add(join(w.path, '.orbit'), null, false, name => name === 'config.json');
      add(dirname(join(w.path, d.config.dir)), w.path, false, name => name === d.config.dir.split('/').at(-1));
      add(join(w.path, d.config.dir), w.path); add(join(w.path, d.config.dir, 'archive'), w.path);
    }
    for (const [path, watcher] of entry.watchers) if (!desired.has(path)) { retire(watcher); entry.watchers.delete(path); }
    // A failed watch can have an error without ever having installed a handle.
    for (const path of Object.keys(entry.watchErrors)) if (!desired.has(path)) delete entry.watchErrors[path];
    for (const [path, spec] of desired) if (!entry.watchers.has(path)) {
      try {
        const watcher = watch(path, { recursive: spec.recursive }, (event, name) => {
          if (!name || !spec.filter || spec.filter(String(name))) {
            if (event === 'rename') { retire(watcher); entry.watchers.delete(path); }
            invalidate(entry, spec.wt);
          }
        });
        watcher.on('error', error => { entry.watchErrors[path] = error.message; retire(watcher); entry.watchers.delete(path); invalidate(entry, spec.wt); });
        entry.watchers.set(path, watcher); delete entry.watchErrors[path];
        // The snapshot was read before this handle existed (also after a rename retired its predecessor).
        // Read once after registration so edits in that gap cannot wait for periodic reconciliation.
        invalidate(entry, spec.wt);
      } catch (e) { if (e.code !== 'ENOENT') entry.watchErrors[path] = e.message; }
    }
  }
  async function refresh(entry, timeout = 25000) {
    const dirty = entry.full ? null : new Set(entry.dirty); entry.full = false; entry.dirty.clear();
    try {
      // Config opt-out is effective even while a watch subscription remains open.
      const config = JSON.parse(readFileSync(join(entry.descriptor.main, '.orbit/config.json'), 'utf8'));
      if (config.backlog?.liveIndex?.enabled === false) { disable(entry.descriptor.common); throw new Error('indexed monitoring disabled'); }
      entry.descriptor.config = config.backlog;
      entry.descriptor.base = `refs/remotes/origin/${config.branches?.base ?? 'main'}`;
      entry.snapshot = await index.reconcile(entry.descriptor, { paths: dirty, timeout, verify: timeout === 5000 });
      entry.reconciledAt = Date.now(); watchers(entry);
      entry.snapshot.watchErrors = entry.watchErrors;
      if (Object.keys(entry.watchErrors).length) entry.snapshot.state = 'stale';
      publish(entry);
      return entry.snapshot;
    } catch (e) {
      entry.reconciledAt = Date.now();
      if (entry.snapshot) { entry.snapshot = { ...entry.snapshot, state: 'stale', error: e.message, sources: entry.snapshot.sources.map(source => ({ ...source, state: 'stale' })) }; publish(entry); }
      throw e;
    }
  }
  function disable(common) {
    const harness = harnessEntries.get(common);
    if (harness) { for (const w of harness.watchers.values()) retire(w); for (const socket of harness.subscribers) { send(socket, { error: 'shared monitoring disabled' }); socket.end(); } harnessEntries.delete(common); }
    const plans = planEntries.get(common);
    if (plans) { for (const w of plans.watchers.values()) retire(w); clearTimeout(plans.debounce); for (const socket of plans.subscribers) { send(socket, { error: 'shared monitoring disabled' }); socket.end(); } planEntries.delete(common); }
    pruneNativeWatchers();
    const entry = entries.get(common); if (!entry) return;
    clearTimeout(entry.debounce); for (const w of entry.watchers.values()) retire(w);
    for (const [socket] of entry.subscribers) { send(socket, { error: 'indexed monitoring disabled' }); socket.end(); }
    entries.delete(common);
  }
  prepareSocketDir(dirname(paths.socket));
  rmSync(paths.socket, { force: true });
  server = createServer(socket => {
    clients.add(socket); socket.setEncoding('utf8'); let buffer = '', handled = false;
    socket.on('error', () => {});
    socket.on('close', () => { clients.delete(socket); for (const e of entries.values()) e.subscribers.delete(socket); for (const e of harnessEntries.values()) e.subscribers.delete(socket); for (const e of planEntries.values()) e.subscribers.delete(socket); });
    socket.on('data', chunk => {
      if (handled) return;
      buffer += chunk;
      if (buffer.length > 65536) { socket.destroy(); return; }
      if (!buffer.includes('\n')) return;
      handled = true; lastRequest = Date.now();
      let m;
      try { m = JSON.parse(buffer.slice(0, buffer.indexOf('\n'))); }
      catch (e) { send(socket, { error: e.message }); socket.end(); return; }
      // Outside the queue, which a reconcile holds for seconds: the reply still proves this process accepts, reads and answers.
      if (m?.command === 'ping') { send(socket, { owner }); return; }
      enqueue(async () => {
        // A client that gave up waits for no read. What it asked to change still changes: an invalidate gives up after 300 ms.
        if (socket.destroyed && REPLY_ONLY.has(m.command)) return;
        if (m.command === 'cue') {
          if (typeof m.key !== 'string' || m.key.length > 512) throw new Error('invalid notification key');
          const claimed = !cues.has(m.key); cues.add(m.key);
          if (cues.size > 512) cues.delete(cues.values().next().value);
          send(socket, { claimed }); return;
        }
        if (m.command === 'disable') { disable(m.common); send(socket, { disabled: true }); return; }
        if (m.command === 'invalidate') {
          const repo = resolve(m.repo);
          for (const entry of entries.values()) if (entry.snapshot?.worktrees.some(w => w.path === repo)) invalidate(entry, repo);
          send(socket, { notified: true }); return;
        }
        if (['harness', 'harness-watch'].includes(m.command)) {
          const d = m.descriptor;
          if (!d || await repositoryIdentity(d.main) !== d.common) throw new Error('repository identity mismatch');
          let entry = harnessEntries.get(d.common);
          if (!entry) { entry = { descriptor: d, subscribers: new Set(), watchers: new Map(), sampledAt: 0 }; harnessEntries.set(d.common, entry); }
          entry.requestAt = Date.now();
          if (!entry.snapshot || Date.now() - entry.sampledAt >= 2000) await harnessRefresh(entry);
          if (m.command === 'harness-watch') entry.subscribers.add(socket);
          send(socket, entry.snapshot); return;
        }
        if (['plan', 'plan-watch'].includes(m.command)) {
          const d = m.descriptor;
          if (!d || await repositoryIdentity(d.main) !== d.common) throw new Error('repository identity mismatch');
          let entry = planEntries.get(d.common);
          if (!entry) { entry = { descriptor: d, subscribers: new Set(), watchers: new Map(), sampledAt: 0, debounce: null }; planEntries.set(d.common, entry); }
          entry.requestAt = Date.now();
          if (!entry.snapshot || Date.now() - entry.sampledAt >= 2000) await planRefresh(entry);
          if (m.command === 'plan-watch') entry.subscribers.add(socket);
          send(socket, entry.snapshot); return;
        }
        if (!['snapshot', 'status', 'watch', 'rebuild'].includes(m.command)) throw new Error('unknown backlog-state command');
        const d = m.descriptor;
        if (!d || await repositoryIdentity(d.main) !== d.common) throw new Error('repository identity mismatch');
        if (m.command === 'snapshot' && m.fresh && m.reply === 'associations') {
          // Do not create a task subscription or reconcile its records for a Git-only holds request.
          send(socket, { ...await index.freshAssociations(d), owner, indexed: true }); return;
        }
        let entry = entries.get(d.common);
        if (!entry) {
          entry = { descriptor: d, snapshot: null, watchers: new Map(), watchErrors: {}, subscribers: new Map(), dirty: new Set(), full: true, reconciledAt: 0 };
          entries.set(d.common, entry);
        }
        entry.requestAt = Date.now();
        if (m.command === 'rebuild') { for (const [id, s] of index.sources) if (s.repo === d.common) index.sources.delete(id); entry.full = true; }
        if (!entry.snapshot || m.fresh || m.command === 'rebuild' || Date.now() - entry.reconciledAt >= 30000) { entry.full = true; await refresh(entry, m.fresh ? 5000 : 25000); }
        if (m.fresh && entry.snapshot.state !== 'fresh') throw new Error(staleReason(entry.snapshot));
        if (m.command === 'watch') entry.subscribers.set(socket, { task: m.task, reply: m.reply });
        const value = { ...entry.snapshot, owner, indexed: true, harness: harnessEntries.get(d.common)?.snapshot ?? { state: 'unavailable', reason: 'no harness subscriber' } };
        send(socket, m.command === 'status' ? { ...value, landed: undefined, observations: undefined, ledger: undefined, diagnostics: { ...index.stats, subscribers: entry.subscribers.size, watchers: entry.watchers.size } } : m.reply === 'associations' ? associationsOf(value) : m.reply === 'backlog' ? backlogOf(select(value, m.task)) : select(value, m.task));
      }).catch(e => { send(socket, { error: e.message }); socket.end(); });
    });
  });
  await new Promise((res, rej) => { server.once('error', rej); server.listen(paths.socket, res); });
  let prunedAt = Date.now();
  const timer = setInterval(() => {
    const now = Date.now();
    if (now - prunedAt >= 30000) { harnessEngine?.transcripts.prune(); prunedAt = now; }
    if (![...entries.values(), ...harnessEntries.values(), ...planEntries.values()].some(e => e.subscribers.size) && now - lastRequest >= 60000) { clearInterval(timer); process.exit(0); }
    for (const [common, entry] of harnessEntries) if (!entry.subscribers.size && now - entry.requestAt >= 60000) harnessEntries.delete(common);
    for (const [common, entry] of planEntries) if (!entry.subscribers.size && now - entry.requestAt >= 60000) { for (const w of entry.watchers.values()) retire(w); clearTimeout(entry.debounce); planEntries.delete(common); }
    pruneNativeWatchers();
    // Only for a subscriber: a `harness` request refreshes a sample two seconds old itself, so collecting between
    // requests for an entry nobody watches is read by nobody (docs/research/machine-throttle.md).
    for (const entry of harnessEntries.values()) if (entry.subscribers.size && !entry.pending && now - entry.sampledAt >= 2000) {
      entry.pending = true;
      enqueue(() => harnessRefresh(entry)).catch(() => {}).finally(() => { entry.pending = false; });
    }
    for (const entry of planEntries.values()) if (entry.subscribers.size && !entry.pending && now - entry.sampledAt >= 2000) {
      entry.pending = true;
      enqueue(() => planRefresh(entry)).catch(() => {}).finally(() => { entry.pending = false; });
    }
    // At most one source set starts each tick; repositories reconcile on staggered offsets.
    const entry = [...entries.values()].find(e => !e.queued && (e.subscribers.size || now - e.requestAt < 60000) && now - e.reconciledAt >= 29000);
    if (entry) {
      entry.queued = true; entry.full = true;
      enqueue(() => refresh(entry)).catch(() => {}).finally(() => { entry.queued = false; index.prune(); harnessEngine?.transcripts.prune(); });
    }
  }, 500);
}
if (isMain(import.meta.url)) serve().catch(e => { process.stderr.write(`backlog observer: ${e.message}\n`); process.exit(1); });
