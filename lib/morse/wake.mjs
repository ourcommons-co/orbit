// wake.mjs: the Morse host's wake of an idle app-server Codex session (docs/MORSE.md, "Codex"). A headless app-server
// run ends at its first idle boundary, so a message sent to its session after that waits in the journal. At the
// coordinate stage the host's tick finds such a session (its run's exit.json written, its thread in run.json's session,
// unread messages for it), admits the wake as a launch is admitted (lib/morse/admission.mjs: the grant's launch, a task
// with a live run refused, the workers ceiling counting every live run and wake), enrolls a new incarnation of the
// session, and starts this file as a detached process in the run folder. The process resumes the recorded thread in a
// replacement app-server child (runManagedSession with `thread` and no brief: the same Codex state and cwd), so the
// messages arrive on the same thread at its first boundary and are marked delivered only once turn/start accepted
// them. Each wake is one paid turn (more if messages arrive while it runs); a failed one leaves the messages pending
// and is not retried for WAKE_RETRY_MS. Spec: tests/morse-host.test.mjs.
import { spawn as spawnProcess } from 'node:child_process';
import { closeSync, existsSync, openSync, readdirSync, readFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mainCheckout } from '../../plugin/lib/config.mjs';
import { writeAtomic } from '../../plugin/lib/state.mjs';
import { enrolledLockId, listTrees, SESSION_PREFIX, treeAt } from '../../plugin/lib/worktree-owner.mjs';
import { isMain } from '../is-main.mjs';
import { codexLaunch } from '../router/launch.mjs';
import { requireProjectGuards } from '../router/project-guards.mjs';
import { admit, commandOf, liveWake, WAKE, WAKE_EXIT } from './admission.mjs';
import { messageRecipient, retire, unreadFor } from './broker.mjs';
import { runManagedSession } from './codex-client.mjs';
import { authorize } from './grant.mjs';
import { reenroll } from './launch.mjs';
import { load } from './store.mjs';

/** How long after a wake that did not complete the host waits before waking the same session again. */
export const WAKE_RETRY_MS = 15 * 60_000;
const HERE = fileURLToPath(import.meta.url);
const ENDED_WELL = ['completed', 'idle', 'released'];

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };

/** The lock on the git worktree holding `path` (its reason, '' when locked without one), or null for none or no worktree. */
function lockOn(path) {
  try { const main = mainCheckout(path); return main ? treeAt(listTrees(main), path)?.locked ?? null : null; } catch { return null; }
}

/**
 * A run folder's last wake: null for none, else { n, started, running, state, error }. A wake whose process is gone
 * without its wake-exit.json ended failed.
 */
export function lastWake(dir, { probe = commandOf } = {}) {
  const wake = readJson(join(dir, WAKE));
  if (!wake || !Number.isInteger(wake.n)) return null;
  const exit = readJson(join(dir, WAKE_EXIT));
  if (exit?.n === wake.n) return { n: wake.n, started: wake.started, running: false, state: exit.state, error: exit.error ?? null };
  if (liveWake(dir, { probe })) return { n: wake.n, started: wake.started, running: true, state: null, error: null };
  return { n: wake.n, started: wake.started, running: false, state: 'failed', error: 'the wake process ended without recording its end' };
}

/**
 * The sessions the host may wake, oldest unread message first, and those it holds: { wake: [{ dir, run, ref, unread,
 * last }], held: [{ id, outcome, reason }] }. A candidate is an active or resumable app-server Codex session of an exited run (exit.json or
 * final.md) with unread messages. Left alone without a word: an exec session (its messages wait for `orbit morse
 * inbox`), a run still live (its own monitor delivers at the next boundary), a wake already running. Held, with the
 * reason (wake-held): no thread recorded in run.json to resume, a worktree gone or under another Orbit lock than the
 * session's own; and (wake-failed) a last wake that did not complete, until WAKE_RETRY_MS after it started.
 */
export function wakeable(state, root, { probe = commandOf, now = Date.now() } = {}) {
  let names;
  try { names = readdirSync(root); } catch { return { wake: [], held: [] }; }
  const wake = [], held = [];
  for (const name of names) {
    const dir = join(root, name), run = readJson(join(dir, 'run.json'));
    if (!run || run.id !== name || run.provider !== 'codex' || run.codex_mode !== 'app-server') continue;
    const ref = Object.values(state.sessions).findLast((s) => s.ref.run === run.id && s.ref.provider === 'codex' && s.ref.mode === 'app-server')?.ref;
    const unread = ref ? unreadFor(state, ref.id) : [];
    if (!unread.length) continue;
    if (!existsSync(join(dir, 'exit.json')) && !existsSync(join(dir, 'final.md'))) continue;
    const last = lastWake(dir, { probe });
    if (last?.running) continue;
    const hold = (reason, outcome = 'wake-held') => held.push({ id: ref.id, outcome, reason: `${unread.length} message(s) wait for ${ref.id} (${run.task}, run ${run.id}): ${reason}` });
    if (messageRecipient(state, ref.id)?.incarnation !== ref.incarnation) { hold('the enrollment has been retired and cannot resume'); continue; }
    if (typeof run.session !== 'string' || !run.session) { hold('run.json records no Codex thread to resume'); continue; }
    if (!run.worktree || !existsSync(run.worktree)) { hold(`its worktree ${run.worktree ?? '(none)'} is gone`); continue; }
    const lock = lockOn(run.worktree), mine = `${SESSION_PREFIX}${enrolledLockId('codex', ref.native)}`;
    if (lock?.startsWith('orbit:') && lock !== mine) { hold(`its worktree is held by another session (${lock})`); continue; }
    const at = Date.parse(last?.started ?? '');
    if (last && !ENDED_WELL.includes(last.state) && now - at < WAKE_RETRY_MS) {
      hold(`the wake at ${last.started} ended ${last.state}${last.error ? `: ${last.error}` : ''}; woken again from ${new Date(at + WAKE_RETRY_MS).toISOString()}`, 'wake-failed');
      continue;
    }
    wake.push({ dir, run, ref, unread, last });
  }
  wake.sort((a, b) => a.unread[0].at.localeCompare(b.unread[0].at));
  return { wake, held };
}

/**
 * The host's wake for one tick at the coordinate stage: [{ id, outcome, reason }], the held sessions first (outcome
 * wake-held, or wake-failed when the last wake did not complete), then the first candidate woken (woken), refused by
 * the grant (not-woken) or by the admission (wake-refused). `ceiling` is the admission's cap, as for a launch: the
 * grant's workers, or the drain cap when lower. `env` is the wake process's environment; `taskOf(id)` the backlog row.
 */
export function wakeNext(dir, { root, ceiling, taskOf = () => null, env = process.env, probe = commandOf, spawn = spawnProcess, now = new Date() }) {
  const { state } = load(dir);
  const { wake, held } = wakeable(state, root, { probe, now: +now });
  const out = [...held];
  const next = wake[0];
  if (!next) return out;
  const { dir: runDir, run, ref, unread, last } = next;
  const allowed = authorize(state, { action: 'launch', task: taskOf(run.task), now: +now });
  if (!allowed.ok) { out.push({ id: ref.id, outcome: 'not-woken', reason: allowed.reason }); return out; }
  if (!(ceiling >= 1)) { out.push({ id: ref.id, outcome: 'wake-refused', reason: `the workers ceiling is ${ceiling}: no wake can start` }); return out; }
  let admission;
  try { admission = admit({ task: run.task, root, env: { ORBIT_ADMISSION_BY: 'morse', ORBIT_ADMISSION_CEILING: String(ceiling) }, probe }); }
  catch (e) { out.push({ id: ref.id, outcome: 'wake-refused', reason: e.message }); return out; }
  try {
    const n = (last?.n ?? 0) + 1, started = now.toISOString();
    const { ref: woken, token } = reenroll(dir, ref, { now });
    const record = { n, pid: null, session: woken.id, incarnation: woken.incarnation, thread: run.session, messages: unread.map((m) => m.id), started };
    writeAtomic(join(runDir, WAKE), `${JSON.stringify(record, null, 2)}\n`);
    let child;
    try {
      child = spawn(process.execPath, [HERE, runDir, String(n)], { cwd: run.worktree, detached: true, stdio: 'ignore',
        env: { ...env, ORBIT_MORSE_DIR: dir, ORBIT_MORSE_TOKEN: token, ORBIT_MORSE_SESSION: woken.id } });
      child.on('error', () => {});
    } catch (e) { child = { pid: undefined, error: e }; }
    if (!child.pid) {
      const error = `the wake process did not start${child.error ? `: ${child.error.message}` : ''}`;
      retire(dir, woken.incarnation, error, { resumable: true });
      writeAtomic(join(runDir, WAKE_EXIT), `${JSON.stringify({ n, state: 'failed', error, ended: started })}\n`);
      out.push({ id: woken.id, outcome: 'wake-refused', reason: error });
      return out;
    }
    child.unref();
    writeAtomic(join(runDir, WAKE), `${JSON.stringify({ ...record, pid: child.pid }, null, 2)}\n`);
    out.push({ id: woken.id, outcome: 'woken', reason: `${run.task} (run ${run.id}): ${unread.length} message(s) on thread ${run.session}, wake ${n}, pid ${child.pid}` });
    return out;
  } finally { admission.release(); }
}

/**
 * The wake process: resume the run's thread in a replacement app-server child under the incarnation its environment
 * names (ORBIT_MORSE_DIR, ORBIT_MORSE_TOKEN), deliver the session's unread messages at the first boundary, and record
 * the end in wake-exit.json once the child has exited. The server's messages go to the run's events.jsonl, notes to
 * its stderr.log. A routed run's Codex worker home is its route's, as the launch had it. SIGTERM interrupts the turn.
 */
export async function runWake(runDir, n, env = process.env) {
  const run = readJson(join(runDir, 'run.json'));
  const err = openSync(join(runDir, 'stderr.log'), 'a'), events = openSync(join(runDir, 'events.jsonl'), 'a');
  const say = (line) => writeSync(err, `morse wake ${n}: ${line}\n`);
  const stop = new AbortController(), end = () => stop.abort();
  process.on('SIGTERM', end); process.on('SIGINT', end);
  let r;
  try {
    const routed = run.route ? codexLaunch(run.route.assignment, { writable: run.route.writable ?? false, workerHome: run.route.workerHome ?? null }) : null;
    if (routed?.refused.length) throw new Error(`route refused: ${routed.refused.map((x) => x.code).join(', ')}`);
    const childEnv = { ...env, ...(routed?.env ?? {}) };
    if (routed) requireProjectGuards({ harness: 'codex', cwd: run.worktree, main: mainCheckout(run.worktree), workerHome: routed.env.CODEX_HOME, flags: run.flags, env });
    r = await runManagedSession({ dir: env.ORBIT_MORSE_DIR, credential: env.ORBIT_MORSE_TOKEN, cwd: run.worktree, thread: run.session, env: childEnv, home: childEnv.HOME, stderr: err,
      signal: stop.signal, main: mainCheckout(run.worktree), onMessage: (m) => writeSync(events, `${JSON.stringify(m)}\n`), note: say });
  } catch (e) { r = { status: 'failed', error: e.message, thread: run?.session ?? null, turns: [], final: null, exit: null }; }
  process.off('SIGTERM', end); process.off('SIGINT', end);
  if (r.error) say(`${r.status}: ${r.error}`);
  try { retire(env.ORBIT_MORSE_DIR, env.ORBIT_MORSE_TOKEN.split('.')[0], `wake exited: ${r.status}`, { resumable: true }); }
  catch (e) { say(`could not retire the wake: ${e.message}`); }
  closeSync(events); closeSync(err);
  writeAtomic(join(runDir, WAKE_EXIT), `${JSON.stringify({ n, state: r.status, error: r.error, thread: r.thread, delivered: r.turns.flatMap((t) => t.messages),
    turns: r.turns.map((t) => ({ id: t.id, kind: t.kind, status: t.status })), final: r.final, process: r.exit, ended: new Date().toISOString() })}\n`);
  return ENDED_WELL.includes(r.status) ? 0 : 1;
}

if (isMain(import.meta.url)) process.exitCode = await runWake(process.argv[2], Number(process.argv[3]));
