// Socket clients never write index tables. Direct fallback is bounded and explicitly unindexed.
import { connect } from 'node:net';
import { spawn as spawnChild } from 'node:child_process';
import { once } from 'node:events';
import { accessSync, chmodSync, constants, lstatSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { loadProject, optionalProject, readConfig, resolveConfig, validate } from '../plugin/lib/config.mjs';
import { actionable, blockers } from './backlog-source.mjs';
import { githubWaitFacts } from './backlog-wait-facts.mjs';
import { projectWait } from '../ops/hand_out.mjs';
import { builtinBacklog } from './builtin-backlog.mjs';
import { processHolder } from './freeze.mjs';
import { BacklogIndex, repositoryIdentity, hash, git, worktreeRecords, staleReason } from './backlog-index.mjs';
export const supported = () => { const [major, minor] = process.versions.node.split('.').map(Number); return major > 22 || major === 22 && minor >= 13; };
function checkSocketDir(socketDir) {
  const socketStat = lstatSync(socketDir);
  if (!socketStat.isDirectory() || socketStat.isSymbolicLink() || socketStat.uid !== process.getuid() || (socketStat.mode & 0o077)) throw new Error('backlog socket directory is not private');
}
export function prepareSocketDir(socketDir) {
  mkdirSync(socketDir, { mode: 0o700, recursive: true });
  checkSocketDir(socketDir);
}
export function statePaths({ prepareSocket = true } = {}) {
  const dir = join(homedir(), '.cache', 'orbit', 'backlog-state');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const st = lstatSync(dir);
  if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== process.getuid()) throw new Error('backlog state directory must be owned by this user');
  chmodSync(dir, 0o700);
  // Unix sockets have a short pathname limit; hash the private state directory into a private /tmp folder.
  const socketDir = `/tmp/orbit-state-${process.getuid()}-${hash(dir).slice(0, 16)}`;
  if (prepareSocket) prepareSocketDir(socketDir);
  return { dir, socket: join(socketDir, 'observer.sock'), lock: join(dir, 'owner'), database: join(dir, 'index.sqlite') };
}
export function projectForState(repo, optional = false) {
  try {
    const root = realpathSync(repo);
    if (lstatSync(join(root, '.git')).isDirectory()) {
      const config = readConfig(root);
      if (config && !validate(config, { root }).length) return resolveConfig(config, root);
    }
  } catch { /* retain the established discovery/validation errors below */ }
  return optional ? optionalProject(repo) : loadProject(repo);
}
export async function descriptor(repo) {
  const p = projectForState(repo);
  if (!builtinBacklog(p.main, p.backlog)) throw new Error('shared indexing unavailable for custom backlog adapters; use checkout-scoped commands');
  return { common: await repositoryIdentity(repo), main: p.main, base: `refs/remotes/origin/${p.base}`, config: p.backlog, enabled: p.backlog.liveIndex?.enabled !== false };
}
// A reply is one line, tens of megabytes across thousands of chunks: search only the newest chunk for its end, since
// rescanning what has arrived takes longer than a fresh request's deadline. onLine returns false to take no more.
export function lineReader(onLine) {
  let parts = [];
  return chunk => {
    for (let start = 0; ;) {
      const end = chunk.indexOf('\n', start);
      if (end < 0) { parts.push(chunk.slice(start)); return; }
      parts.push(chunk.slice(start, end));
      const line = parts.join(''); parts = []; start = end + 1;
      if (onLine(line) === false) return;
    }
  };
}
export function request(message, { timeout = 25000, onSnapshot, signal } = {}) {
  return new Promise((resolve, reject) => {
    const address = statePaths({ prepareSocket: false }).socket;
    checkSocketDir(dirname(address));
    const socket = connect(address); let settled = false;
    const timer = setTimeout(() => fail(Object.assign(new Error(`backlog-state unavailable: request deadline exceeded: the backlog observer gave no reply within ${timeout / 1000} s, so it is busy or stuck; run it again`), { code: 'ETIMEDOUT' })), timeout);
    const fail = error => { clearTimeout(timer); socket.destroy(); if (!settled) { settled = true; reject(error); } };
    const abort = () => socket.destroy();
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) abort();
    socket.setEncoding('utf8');
    socket.on('error', fail);
    socket.on('connect', () => socket.write(JSON.stringify(message) + '\n'));
    socket.on('data', lineReader(line => {
      try {
        const response = JSON.parse(line);
        if (response.error) { fail(new Error(response.error)); return false; }
        if (onSnapshot) { clearTimeout(timer); onSnapshot(response); }
        else { settled = true; clearTimeout(timer); socket.end(); resolve(response); }
      } catch (e) { fail(e); }
    }));
    socket.on('close', () => {
      signal?.removeEventListener('abort', abort); clearTimeout(timer);
      if (settled) return;
      settled = true;
      if (onSnapshot) resolve();
      else reject(Object.assign(new Error('backlog observer disconnected'), { code: 'ECONNRESET' }));
    });
  });
}
const OBSERVER_STARTUP_MS = 5000;

function startingOwner(lock) {
  let owner;
  try { owner = JSON.parse(readFileSync(join(lock, 'owner.json'), 'utf8')); }
  catch (e) { if (e.code === 'ENOENT' || e instanceof SyntaxError) return null; throw e; }
  const start = Date.parse(owner?.start);
  if (!Number.isSafeInteger(owner?.pid) || owner.pid <= 0 || !Number.isFinite(start)) return null;
  const holder = processHolder(owner.pid);
  // An inconclusive process probe cannot rule out the recorded owner. The startup deadline still applies.
  if (holder.state === 'unknown' || (holder.state === 'alive' && Date.parse(holder.started_at) === start)) return owner.pid;
  return null;
}

export async function ensureObserver({ spawn = spawnChild, now = () => performance.now(), pause = sleep } = {}) {
  // An observer started before pings left its queue answers one behind a reconcile of two seconds or more. One that
  // connects and times out has found a busy observer, not an absent one: the request's own deadline decides whether it answers in time.
  try { await request({ command: 'ping' }, { timeout: 1000 }); return; }
  catch (e) { if (e.code === 'ETIMEDOUT') return; if (!['ENOENT', 'ECONNREFUSED'].includes(e.code)) throw e; }
  const { lock } = statePaths({ prepareSocket: false });
  const deadline = now() + OBSERVER_STARTUP_MS;
  const child = spawn(process.execPath, [fileURLToPath(new URL('../ops/backlog_observer.mjs', import.meta.url))], {
    cwd: '/', detached: true, stdio: 'ignore', env: { ...process.env, ORBIT_STATE_OBSERVER: '1' },
  });
  // The exit event can be the only thing left to wake the client during startup.
  try { await waitForObserver(child, lock, deadline, now, pause); }
  finally { child.unref(); }
}

async function waitForObserver(child, lock, deadline, now, pause) {
  let exitReason;
  const stopped = once(child, 'exit').then(
    ([code, signal]) => { exitReason = `exited with ${signal ? `signal ${signal}` : `code ${code}`}`; },
    error => { exitReason = `could not start: ${error.message}`; },
  );
  for (;;) {
    const remaining = deadline - now();
    if (exitReason || remaining <= 0) {
      const pid = startingOwner(lock);
      if (exitReason && !pid) throw new Error(`backlog observer ${exitReason} before answering`);
      if (remaining <= 0) {
        const who = pid ? `owner pid ${pid}` : `pid ${child.pid} (no recorded owner)`;
        throw new Error(`backlog observer ${who} did not answer within ${OBSERVER_STARTUP_MS / 1000} s`);
      }
    }
    const delay = pause(Math.min(50, remaining));
    // A contender can exit because another observer won the lock. Keep probing that owner's socket.
    if (exitReason) await delay;
    else {
      await Promise.race([delay, stopped]);
      if (exitReason) continue;
    }
    const timeout = Math.min(500, deadline - now());
    if (timeout <= 0) continue;
    try { await request({ command: 'ping' }, { timeout }); return; }
    catch (e) { if (!['ENOENT', 'ECONNREFUSED', 'ECONNRESET', 'EPIPE', 'ETIMEDOUT'].includes(e.code)) throw e; }
  }
}
// A sandboxed caller (a seedling's shell) reads the backlog but cannot prepare the private state directory. Only a
// refused write means that: a state directory that is not this user's still fails.
function stateRefused() {
  try {
    const folder = dirname(statePaths({ prepareSocket: false }).socket);
    try { checkSocketDir(folder); }
    catch (e) {
      if (e.code !== 'ENOENT') throw e;
      accessSync(dirname(folder), constants.W_OK | constants.X_OK);
    }
    return false;
  }
  catch (e) { if (['EACCES', 'EPERM', 'EROFS'].includes(e.code)) return true; throw e; }
}
// Git observations can outlive a date or a GitHub wait. Resolve those at the client read boundary.
function liveWaits(value, repo) {
  const ledger = value.ledger;
  if (!ledger?.waitStatuses) return value;
  const context = { statusOf: id => ledger.waitStatuses[id] ?? null, waitFacts: githubWaitFacts(ledger.rows, repo) };
  const rows = ledger.rows.map(row => projectWait(row, context));
  const read = { rows, statusOf: context.statusOf };
  const fresh = value.sources?.find(s => !s.worktree)?.state === 'fresh';
  return { ...value, ledger: { ...ledger, rows, actionable: fresh ? actionable(read).map(r => r.id) : [], blockers: blockers(read) } };
}

export async function snapshot(repo, { fresh = false, task, command = 'snapshot', onSnapshot, reply } = {}) {
  const desc = await descriptor(resolve(repo));
  if (!supported() || !desc.enabled || stateRefused()) {
    // Notify an existing owner to stop watching this repository, without starting one.
    if (!desc.enabled) await request({ command: 'disable', common: desc.common }, { timeout: 1000 }).catch(() => {});
    if (onSnapshot) throw new Error('indexed monitoring unavailable (disabled, Node older than 22.13 or an unwritable state directory)');
    const index = new BacklogIndex(null);
    const value = fresh && reply === 'associations' && command === 'snapshot'
      ? await index.freshAssociations(desc)
      : await index.reconcile(desc, { timeout: fresh ? 5000 : 25000, verify: fresh });
    if (fresh && value.state !== 'fresh') throw new Error(staleReason(value));
    const result = { ...value, indexed: false, monitoring: 'unavailable: bounded on-demand reads' };
    if (reply === 'associations') return associationsOf(result);
    const current = liveWaits(select(result, task), repo);
    return reply === 'backlog' ? backlogOf(current) : current;
  }
  await ensureObserver();
  // A fresh reply waits in the observer's queue, then for Git collection or task reconciliation, bounded at five seconds.
  // An observer from before `reply` ignores it and sends the whole snapshot, which holds the same fields.
  const value = await request({ command, descriptor: desc, fresh, task, reply }, {
    timeout: fresh ? 10000 : 25000, onSnapshot: onSnapshot && (v => onSnapshot(liveWaits(v, repo))),
  });
  return onSnapshot ? value : liveWaits(value, repo);
}
export function select(value, task) {
  if (!task) return value;
  return { ...value, landed: value.landed.filter(r => r.id === task), observations: value.observations.filter(r => r.task === task), ledger: { ...value.ledger, rows: value.ledger.rows.filter(r => r.id === task), actionable: value.ledger.actionable.filter(id => id === task), blockers: value.ledger.blockers.filter(r => r.id === task), unblockers: value.ledger.unblockers.filter(r => r.id === task) } };
}
// The live scan needs Git associations only; fresh task snapshots separately verify task files.
export const associationsOf = ({ schemaVersion, state, generation, observedBaseSha, owner, indexed, worktrees, branches }) => ({ schemaVersion, state, generation, observedBaseSha, owner, indexed, worktrees, branches });
// BACKLOG draws the open ledger and local observations. Landed rows supply only criterion marks for held tasks;
// completed task bodies, duplicated in the full snapshot, are never read by this subscriber.
const criterionMarks = ({ id, acceptance_criteria }) => ({ id, acceptance_criteria: acceptance_criteria.map(a => ({ id: a?.id ?? null, done: a?.done === true })) });
export const backlogOf = ({ schemaVersion, state, generation, observedBaseSha, owner, indexed, ledger, observations, sources, worktrees, landed }) => ({
  schemaVersion, state, generation, observedBaseSha, owner, indexed, ledger, sources, worktrees,
  observations: observations.map(({ row, ...o }) => ({ ...o, row: criterionMarks(row) })),
  landed: landed.map(criterionMarks),
});
// Best effort invalidation: mutation success never depends on optional infrastructure.
export async function notifyMutation(repo) {
  try { await request({ command: 'invalidate', repo }, { timeout: 300 }); } catch { /* watchers/reconciliation cover older and offline clients */ }
}

/**
 * The shared durable-plan projection for a repository's worktrees (ops/backlog_observer.mjs `plan`), one snapshot
 * or a subscription (`onSnapshot`). Evidence for a view: the plan record stays the authority (orbit plan show).
 */
export async function planSnapshot(repo, { onSnapshot, signal } = {}) {
  let p;
  try { p = projectForState(repo, true); } catch (error) { throw new Error(`shared plan monitoring unavailable: ${error.message}`); }
  if (!p) throw new Error('shared plan monitoring unavailable: project not adopted');
  if (!supported() || p.backlog?.liveIndex?.enabled === false) throw new Error('shared plan monitoring unavailable');
  const common = await repositoryIdentity(repo);
  if (stateRefused()) {
    if (onSnapshot) throw new Error('shared plan monitoring unavailable (unwritable state directory)');
    const worktrees = worktreeRecords(await git(common, ['worktree', 'list', '--porcelain', '-z']));
    const { PlanObservations } = await import('./durable-plan-observations.mjs');
    const value = new PlanObservations().collect(common, worktrees);
    return { ...value, indexed: false, monitoring: 'unavailable: bounded on-demand reads' };
  }
  await ensureObserver();
  return request({ command: onSnapshot ? 'plan-watch' : 'plan', descriptor: { common, main: p.main } }, { onSnapshot, signal });
}

/** Monitoring evidence only. Consequential ownership checks call agent_holds.collect directly. */
export async function harnessSnapshot(repo, { onSnapshot, signal } = {}) {
  let p;
  try { p = projectForState(repo, true); } catch (error) { throw new Error(`shared harness monitoring unavailable: ${error.message}`); }
  if (!p) throw new Error('shared harness monitoring unavailable: project not adopted');
  if (!supported() || p.backlog?.liveIndex?.enabled === false) throw new Error('shared harness monitoring unavailable');
  const common = await repositoryIdentity(repo);
  if (stateRefused()) {
    if (onSnapshot) throw new Error('shared harness monitoring unavailable (unwritable state directory)');
    const worktrees = worktreeRecords(await git(common, ['worktree', 'list', '--porcelain', '-z']));
    const { HarnessObservations } = await import('./harness-observations.mjs');
    const value = new HarnessObservations().collect(p.main, worktrees.map(w => w.path));
    return { ...value, indexed: false, monitoring: 'unavailable: bounded on-demand reads' };
  }
  await ensureObserver();
  return request({ command: onSnapshot ? 'harness-watch' : 'harness', descriptor: { common, main: p.main } }, { onSnapshot, signal });
}
