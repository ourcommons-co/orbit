// transfer.mjs: cooperative worktree transfers, the transfer stage (docs/MORSE.md, "Transfers"). Morse coordinates; the
// owning session stays the owner until it releases. The sequence:
//   request   the grant allows transfer; the worktree's lock names an enrolled session (the predecessor) whose harness can
//             pause and prove it (a qualified or probed `pause` capability); the successor is enrolled in this project.
//             The predecessor is asked to pause. A lock that names no enrolled session is uncertain ownership: refused.
//   release   the predecessor, paused, releases: no other process works in the worktree, and the handoff snapshot (HEAD,
//             dirty and untracked state, plan revision) is taken; then, inside the repository's transition lock, the
//             worktree's lock moves from the expected one to orbit:transfer=<ticket>, which nobody's hook can claim.
//   ack       the successor acknowledges the snapshot, which must still match the worktree, and the lock becomes its own.
// A Codex app-server session cannot release itself: its launcher pauses it (turn/interrupt acknowledged, the matching
// turn/completed interrupted, the app-server child stopped and its exit observed) and then releases on its behalf, the
// same writer check following (lib/morse/codex-client.mjs runManagedSession). A Codex session's lock names
// codex:<native id> (plugin/lib/worktree-owner.mjs enrolledLockId).
// A failed read, a live writer, a changed lock or a changed worktree leaves the ticket pending with its reason; a quiet
// terminal or an expired heartbeat never releases anything. Git's lock guards the worktree's lifecycle, not its files
// (https://git-scm.com/docs/git-worktree), so the writer check is part of every release. Spec: tests/morse-transfer.test.mjs.
import { reason } from '../child-reason.mjs';
import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { basename } from 'node:path';
import { alive, claudeComm, compareAndLock, enrolledLockId, listTrees, owner, SESSION_PREFIX, treeAt, real } from '../../plugin/lib/worktree-owner.mjs';
import { planRevision } from '../inbox.mjs';
import { activeSession, authenticate, BrokerRefusal, send } from './broker.mjs';
import { capability, readQualifications } from './capabilities.mjs';
import { CONTRACT_VERSION, validateTicket } from './contracts.mjs';
import { authorize } from './grant.mjs';
import { stageFor } from './settings.mjs';
import { load, transact } from './store.mjs';

export const TRANSFER_PREFIX = 'orbit:transfer=';
const refuse = (code, message) => { throw new BrokerRefusal(code, message); };
const git = (cwd, args) => spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });

/** The handoff snapshot of a worktree: { head, branch, status, untracked, plan_revision }, or a throw when unreadable. */
export function snapshotOf(worktree, { home = homedir() } = {}) {
  const head = git(worktree, ['rev-parse', 'HEAD']), branch = git(worktree, ['branch', '--show-current']), status = git(worktree, ['status', '--porcelain=v1', '-uall']);
  if (head.status !== 0 || status.status !== 0) throw new Error(`cannot read ${worktree}: ${reason(head.status !== 0 ? head : status)}`);
  return { head: head.stdout.trim(), branch: branch.stdout.trim() || null, status: createHash('sha256').update(status.stdout).digest('hex'),
    dirty: status.stdout.split('\n').filter((l) => l && !l.startsWith('??')).length, untracked: status.stdout.split('\n').filter((l) => l.startsWith('??')).length,
    plan_revision: planRevision(worktree, home) };
}

const same = (a, b) => a && b && a.head === b.head && a.status === b.status;

// ps args can include the entire shell script. Only these two words may leave the process reader.
const commandName = (args) => (args ?? '').trim().split(/\s+/, 2).map(word => basename(word)).join(' ').slice(0, 60);
function processRow({ pid, cwd, command }) {
  const name = commandName(command);
  return name ? { pid, cwd, command: name } : { pid, cwd };
}

function lineage(pid, byPid, stopBefore = 0) {
  const seen = new Set();
  while (pid > 0 && pid !== stopBefore && !seen.has(pid)) {
    seen.add(pid);
    pid = byPid.get(pid)?.ppid;
  }
  return seen;
}

const inside = (cwd, root) => cwd === root || cwd?.startsWith(root.endsWith('/') ? root : `${root}/`);

/** Judge cwd holders against the nearest Claude ancestor and the group of its tool call running this check. */
export function judgeWriters(root, rows, checker) {
  const byPid = new Map(rows.map(row => [row.pid, row]));
  const mine = lineage(checker, byPid);
  let client;
  for (const pid of mine) {
    const tool = byPid.get(pid), parent = byPid.get(tool?.ppid);
    if (!parent || !claudeComm((parent.command ?? '').split(/\s+/, 1)[0])) continue;
    if (tool.pgid > 0 && parent.pgid > 0 && tool.pgid !== parent.pgid) client = parent;
    break;
  }
  const writers = [], helpers = [];
  for (const row of rows) {
    if (mine.has(row.pid) || !inside(row.cwd, root)) continue;
    // The checking script's own children still count, even if one joined the client's group.
    const helper = client && row.pgid === client.pgid && lineage(row.ppid, byPid, checker).has(client.pid);
    (helper ? helpers : writers).push(processRow(row));
  }
  return { writers, helpers };
}

function processTable(pids) {
  const fields = 'pid=,ppid=,pgid=,args=';
  const args = pids ? ['-ww', '-o', fields, '-p', pids.join(',')] : ['-ww', '-axo', fields];
  const r = spawnSync('ps', args, { cwd: '/', encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' }, maxBuffer: 64 << 20 });
  // A targeted ps can exit 1 when the requested processes have already gone.
  if (r.error || (r.status !== 0 && !(pids && r.status === 1))) throw new Error('cannot read the process table');
  const rows = [];
  for (const line of r.stdout.split('\n')) {
    const m = /^\s*(\d+)\s+(\d+)\s+(\d+)(?:\s+(.*))?$/.exec(line);
    if (m) rows.push({ pid: Number(m[1]), ppid: Number(m[2]), pgid: Number(m[3]), command: commandName(m[4]) });
  }
  if (!pids && !rows.length) throw new Error('cannot read the process table');
  return rows;
}

/** Read the process table with working directories for holders inside root. */
function readHoldersIn(root) {
  const rows = processTable();
  const r = spawnSync('lsof', ['-a', '-d', 'cwd', '-F', 'pn'], { cwd: '/', encoding: 'utf8', maxBuffer: 64 << 20 });
  if (r.error || (r.status !== 0 && !(r.status === 1 && r.stdout))) throw new Error(`cannot list working directories: ${(r.stderr || 'lsof failed').trim()}`);
  const folders = new Map();
  let pid;
  for (const line of r.stdout.split('\n')) {
    if (line.startsWith('p')) pid = Number(line.slice(1));
    else if (line.startsWith('n') && pid && pid !== r.pid && inside(line.slice(1), root)) folders.set(pid, line.slice(1));
  }
  const known = new Set(rows.map(row => row.pid));
  const missing = [...folders.keys()].filter(pid => !known.has(pid));
  if (missing.length) rows.push(...processTable(missing));
  for (const row of rows) {
    row.cwd = folders.get(row.pid);
    folders.delete(row.pid);
  }
  for (const [pid, cwd] of folders) {
    if (alive(pid)) rows.push({ pid, cwd });
  }
  return rows;
}

const settleWait = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** List worktree writers, giving transient holders one chance to finish. Collect only the final read's helpers. */
export function writersIn(worktree, { helpers = [], readHolders = readHoldersIn, wait = settleWait } = {}) {
  const root = real(worktree);
  let checked = judgeWriters(root, readHolders(root), process.pid);
  if (checked.writers.length) {
    wait(2000);
    // Judge the whole new read: a writer that started during the wait must count too.
    checked = judgeWriters(root, readHolders(root), process.pid);
  }
  helpers.push(...checked.helpers);
  return checked.writers;
}

/** The same bounded evidence for the real reader and an injected list of cwd holders. */
export function checkWriters(worktree, writers) {
  const helpers = [];
  const others = writers(worktree, { helpers });
  return { writers: others.map(processRow), helpers: helpers.map(processRow) };
}

export const processList = (rows) => rows.map(({ pid, command }) => command ? `${pid} ${command}` : String(pid)).join(', ');
export const helperEvidence = (helpers) => helpers?.length ? ` (helpers set aside: ${processList(helpers)})` : '';

/**
 * Record a ticket's next state, compared against the one it was read in (`from`; null for a new ticket) inside the
 * journal's lock: two commands racing on one ticket (a release and an abort) cannot both win; the loser is refused.
 */
const record = (dir, ticket, now, from) => {
  const checked = validateTicket(ticket);
  if (!checked.ok) refuse('invalid', checked.errors.join('; '));
  transact(dir, (s, emit) => {
    const current = s.transfers[ticket.id]?.state ?? null;
    if (current !== from) refuse('moved', `${ticket.id} is ${current ?? 'unknown'} now, not ${from ?? 'new'}: read it again`);
    emit('transfer.recorded', { ticket });
  }, { now });
  return ticket;
};
const lockOf = (main, worktree) => treeAt(listTrees(main), worktree);

const ticketOf = (dir, id) => load(dir).state.transfers[id] ?? refuse('unknown', `no transfer ${id}`);
const notify = (dir, to, body, now) => { try { send(dir, { from: 'morse', to, kind: 'notice', body, now }); } catch { /* an ended session reads it on resume, or never */ } };

/** Open a transfer: the ticket, pausing, or a refusal naming why it cannot be made. */
export function requestTransfer(dir, { main, worktree, successor, trees = null, home = homedir(), now = new Date() }) {
  const { state } = load(dir);
  const allowed = authorize(state, { action: 'transfer', now: +now });
  if (!allowed.ok) refuse('authority', allowed.reason);
  const tree = treeAt(trees ?? listTrees(main), worktree);
  if (!tree || tree.main || tree.path !== real(worktree)) refuse('invalid', `${worktree} is not a linked worktree root`);
  const o = owner(tree, +now);
  if (o.kind !== 'session') refuse('uncertain', `${tree.path} is ${o.kind === 'launch' ? 'reserved for a launch' : o.kind}: no session owns it to hand it over`);
  const predecessor = Object.values(state.sessions).find((s) => s.status === 'active' && enrolledLockId(s.ref.provider, s.ref.native) === o.id)?.ref;
  if (!predecessor) refuse('uncertain', `${tree.path} is locked by ${o.id}, which is not an enrolled session: ownership is uncertain, so it is not transferred`);
  const next = activeSession(state, successor);
  if (!next) refuse('unknown', `${successor} is not an active enrolled session`);
  if (next.project !== predecessor.project) refuse('wrong-project', `${successor} is in another project`);
  if (next.id === predecessor.id) refuse('invalid', 'the successor already owns it');
  const pause = capability(predecessor.provider, predecessor.mode, 'pause', { version: predecessor.version, probes: readQualifications(home) });
  if (!pause.supported) refuse('capability', `${predecessor.provider} ${predecessor.mode} cannot pause and prove its writers stopped (${pause.status}): ${pause.fallback}`);
  if (Object.values(state.transfers).some((t) => t.worktree === tree.path && !['acknowledged', 'aborted'].includes(t.state))) refuse('busy', `${tree.path} already has a transfer pending`);
  const ticket = record(dir, { v: CONTRACT_VERSION, id: `tr-${randomUUID()}`, worktree: tree.path, predecessor: predecessor.id, successor: next.id, expected: tree.locked, state: 'pausing',
    writer_stop: null, snapshot: null, acknowledged: null, reason: 'waiting for the owner to pause and release', requested: now.toISOString() }, now, null);
  // An app-server session's launcher sees the ticket itself and pauses it: a message would only reach it as a later turn.
  if (!launcherPaused(predecessor)) notify(dir, predecessor.id, `Morse asks you to hand ${tree.path} to ${next.id} (${ticket.id}). Finish the step you are on, stop editing there and start nothing else in it, then run \`orbit morse transfer release ${ticket.id}\`. To keep it, tell the operator; \`orbit morse transfer abort ${ticket.id}\` cancels.`, now);
  return ticket;
}

/** A session whose launcher proves its pause: a Codex app-server session, whose app-server child the launcher owns. */
const launcherPaused = (ref) => ref.provider === 'codex' && ref.mode === 'app-server';

/**
 * The predecessor releases: it must be the ticket's predecessor; no other process may work in the worktree; then the
 * snapshot is taken and the lock moves, compared against the expected one. Returns the ticket. `pause` is a launcher's
 * proof that it paused the session ({ by: 'launcher', boundary, turn, interrupt, turn_status, child_exit }); an app-server
 * session is released only with one whose child exit was observed, and it is kept in the ticket's writer-stop evidence.
 */
export function releaseTransfer(dir, { credential, ticket: id, main, writers = writersIn, snapshot = snapshotOf, pause = null, now = new Date() }) {
  const { state } = load(dir);
  const me = authenticate(state, credential);
  let t = ticketOf(dir, id);
  if (t.predecessor !== me.id) refuse('not-yours', `${id} is ${t.predecessor}'s to release`);
  if (t.state !== 'pausing') refuse('state', `${id} is ${t.state}`);
  if (launcherPaused(me) && !(pause?.by === 'launcher' && pause.child_exit)) refuse('capability', `${me.id} runs under codex app-server: its launcher releases it, once it has interrupted the turn and the app-server child exited`);
  const held = `${TRANSFER_PREFIX}${t.id}`;
  let checked, snap;
  const pending = (reason) => record(dir, { ...t, reason: reason + helperEvidence(checked?.helpers) }, now, 'pausing');
  try { checked = checkWriters(t.worktree, writers); } catch (e) { return pending(`the writer check failed: ${e.message}`); }
  const { writers: others, helpers } = checked;
  if (others.length) return pending(`${others.length} other process(es) still work in the worktree (${processList(others)}): stop them, then release again`);
  try { snap = snapshot(t.worktree); } catch (e) { return pending(`the snapshot failed: ${e.message}`); }
  const tree = lockOf(main, t.worktree);
  // A release that moved the lock and then failed left it at this ticket's: carry on from there.
  if (tree?.locked !== held) {
    if (tree?.locked !== t.expected) {
      const current = owner(tree), expected = owner({ locked: t.expected });
      if (current.kind === 'session' && expected.kind === 'session' && current.id === expected.id) {
        // A resume reclaims the same session's lock at a new pid. Persist the exact restoration target before moving it.
        t = record(dir, { ...t, expected: tree.locked }, now, 'pausing');
      }
    }
    let moved;
    try { moved = compareAndLock(tree, t.expected, held); } catch (e) { return pending(`the lock could not move: ${e.message}`); }
    if (!moved) return record(dir, { ...t, state: 'aborted', reason: `the worktree's lock changed (${tree.locked}) since the transfer was requested${helperEvidence(helpers)}` }, now, 'pausing');
  }
  // From here the lock is the ticket's: any failure puts it back, or says plainly that it could not.
  const restore = (reason) => {
    let back = false;
    try { back = compareAndLock(lockOf(main, t.worktree), held, t.expected) || lockOf(main, t.worktree)?.locked === t.expected; } catch { /* reported below */ }
    return back ? reason : `${reason}; the lock could not be put back and is still ${held}: abort the transfer to restore it`;
  };
  try {
    const after = snapshot(t.worktree);
    if (!same(snap, after)) return pending(restore('the worktree changed while it was being released: a writer is still active'));
    const writer_stop = { attested_by: me.id, at: now.toISOString(), others: 0, helpers, check: 'lsof cwd', ...(pause ? { pause } : {}) };
    const done = record(dir, { ...t, state: 'assigned', writer_stop, snapshot: snap, reason: `waiting for ${t.successor} to acknowledge the snapshot` }, now, 'pausing');
    notify(dir, t.successor, `Morse hands you ${t.worktree} (${t.id}): HEAD ${snap.head}${snap.branch ? ` on ${snap.branch}` : ''}, ${snap.dirty} changed and ${snap.untracked} untracked file(s), plan revision ${snap.plan_revision ?? 'none'}. Check it, then run \`orbit morse transfer ack ${t.id}\` before you write there.`, now);
    notify(dir, t.predecessor, `You released ${t.worktree} (${t.id}): it is no longer yours. Do not write there.`, now);
    return done;
  } catch (e) {
    const why = restore(`the release failed after the lock moved: ${e.message}`);
    if (e instanceof BrokerRefusal && e.code === 'moved') throw new BrokerRefusal('moved', why);
    try { return pending(why); } catch { throw new BrokerRefusal('moved', why); }
  }
}

/** A launcher that could not prove its session paused records why on the pending ticket; the lock stays the owner's. */
export function pauseFailed(dir, { credential, ticket: id, reason, now = new Date() }) {
  const me = authenticate(load(dir).state, credential);
  const t = ticketOf(dir, id);
  if (t.predecessor !== me.id) refuse('not-yours', `${id} is ${t.predecessor}'s to release`);
  if (t.state !== 'pausing') refuse('state', `${id} is ${t.state}`);
  return record(dir, { ...t, reason: `the pause was not proved: ${reason}` }, now, 'pausing');
}

/** The successor acknowledges: the worktree must still match the snapshot, and the lock becomes the successor's. */
export function acknowledgeTransfer(dir, { credential, ticket: id, main, snapshot = snapshotOf, now = new Date() }) {
  const { state } = load(dir);
  const me = authenticate(state, credential);
  const t = ticketOf(dir, id);
  if (t.successor !== me.id) refuse('not-yours', `${id} is for ${t.successor}`);
  if (t.state !== 'assigned') refuse('state', `${id} is ${t.state}`);
  let now_;
  try { now_ = snapshot(t.worktree); } catch (e) { return record(dir, { ...t, reason: `the snapshot failed: ${e.message}` }, now, 'assigned'); }
  if (!same(now_, t.snapshot)) return record(dir, { ...t, reason: `the worktree no longer matches the handoff snapshot (HEAD ${now_.head}): the operator decides` }, now, 'assigned');
  const tree = lockOf(main, t.worktree);
  const mine = `${SESSION_PREFIX}${enrolledLockId(me.provider, me.native)}`;
  if (!compareAndLock(tree, `${TRANSFER_PREFIX}${t.id}`, mine)) return record(dir, { ...t, reason: `the worktree's lock changed (${tree.locked})` }, now, 'assigned');
  try { return record(dir, { ...t, state: 'acknowledged', acknowledged: now.toISOString(), reason: null }, now, 'assigned'); }
  catch (e) {
    // The ticket moved meanwhile (aborted): the lock goes back to the transfer's, for the abort's restore.
    compareAndLock(lockOf(main, t.worktree), mine, `${TRANSFER_PREFIX}${t.id}`);
    throw e;
  }
}

/** Cancel a transfer: by the operator or the predecessor. An assigned worktree's lock goes back to the predecessor's. */
export function abortTransfer(dir, { ticket: id, main, by, credential = null, reason = 'cancelled', now = new Date() }) {
  const t = ticketOf(dir, id);
  if (by === 'session') { const me = authenticate(load(dir).state, credential); if (me.id !== t.predecessor) refuse('not-yours', `${id} is cancelled by its predecessor or the operator`); }
  if (['acknowledged', 'aborted'].includes(t.state)) refuse('state', `${id} is ${t.state}`);
  // Whatever the ticket says, a lock at this ticket's goes back to the predecessor's: a release may be mid-flight.
  const tree = lockOf(main, t.worktree);
  if (tree?.locked === `${TRANSFER_PREFIX}${t.id}` && !compareAndLock(tree, `${TRANSFER_PREFIX}${t.id}`, t.expected)) refuse('changed', `${t.worktree}'s lock is ${tree.locked}: restore it by hand`);
  if (t.state === 'assigned' && tree?.locked !== t.expected) refuse('changed', `${t.worktree}'s lock is ${tree?.locked}: restore it by hand`);
  const out = record(dir, { ...t, state: 'aborted', reason }, now, t.state);
  notify(dir, t.predecessor, `Transfer ${id} of ${t.worktree} was cancelled: it is still yours.`, now);
  return out;
}

/** `orbit morse transfer request <worktree> --successor <session> | release <id> | ack <id> | abort <id> | status`. */
export async function transferCommand(at, o, args, env, cred) {
  const say = (s) => process.stdout.write(`${s}\n`);
  const [verb, arg] = args;
  const { stageAllows } = await import('./host.mjs');
  const show = (t) => say(`${t.id}  ${t.state}  ${t.worktree}  ${t.predecessor} → ${t.successor}${t.reason ? `  (${t.reason})` : ''}`);
  try {
    if (verb === 'status' || !verb) {
      const all = Object.values(load(at.dir).state.transfers).filter((t) => !arg || t.id === arg);
      if (o.json) say(JSON.stringify({ transfers: all })); else if (!all.length) say('No transfers.'); else all.forEach(show);
      return 0;
    }
    if (!stageAllows(stageFor(at.main, o.stage, env), 'transfer')) { process.stderr.write('orbit morse: transfers need morse.stage: transfer\n'); return 2; }
    if (verb === 'request') {
      if (!arg || !o.successor) { process.stderr.write('usage: orbit morse transfer request <worktree> --successor <session>\n'); return 2; }
      show(requestTransfer(at.dir, { main: at.main, worktree: arg, successor: o.successor, home: env.HOME ?? homedir() }));
      return 0;
    }
    if (verb === 'abort') { show(abortTransfer(at.dir, { ticket: arg, main: at.main, by: cred ? 'session' : 'operator', credential: cred?.token ?? null, reason: o.reason ?? 'cancelled' })); return 0; }
    if (!cred) { process.stderr.write('orbit morse: this session is not enrolled with Morse\n'); return 2; }
    if (verb === 'release') { const t = releaseTransfer(at.dir, { credential: cred.token, ticket: arg, main: at.main }); show(t); return t.state === 'assigned' ? 0 : 3; }
    if (verb === 'ack') { const t = acknowledgeTransfer(at.dir, { credential: cred.token, ticket: arg, main: at.main }); show(t); return t.state === 'acknowledged' ? 0 : 3; }
    process.stderr.write('usage: orbit morse transfer request|release|ack|abort|status\n');
    return 2;
  } catch (e) {
    process.stderr.write(`orbit morse: ${e.message}\n`);
    return e instanceof BrokerRefusal ? 2 : 1;
  }
}
