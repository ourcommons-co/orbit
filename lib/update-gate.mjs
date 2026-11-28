// Machine-wide activation boundary. Builtins only: usable before loading the mutable runtime.
// Lock order: activation, project launch, project/run state. Never steal an abandoned lock:
// a killed updater can leave npm/git/plugin children alive even after its own PID disappears.
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync, openSync, fsyncSync, closeSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { randomUUID } from 'node:crypto';

export const updateState = (home = homedir()) => join(home, '.local', 'state', 'orbit', 'update');
export function readUpdateState(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return null; throw new Error(`unreadable update state ${file}: ${e.message}`); }
}
export function writeUpdateState(file, value) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${randomUUID()}.tmp`;
  try {
    writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    const fd = openSync(tmp, 'r');
    try { fsyncSync(fd); } finally { closeSync(fd); }
    renameSync(tmp, file);
    const dir = openSync(dirname(file), 'r');
    try { fsyncSync(dir); } finally { closeSync(dir); }
  } finally { rmSync(tmp, { force: true }); }
}
const localLeases = new Map();
const alive = pid => {
  if (!Number.isSafeInteger(pid) || pid < 1) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code !== 'ESRCH'; }
};
export const unfinishedUpdate = journal => journal && !['complete', 'rolled-back'].includes(journal.phase);

/** Hold through publication (including freeze registration), then release. Children may nest while
 * the parent's exact token still owns the lock; inherited tokens cease to work on release. */
export function acquireActivation({ home = homedir(), env = process.env, mode = 'start', timeoutMs = 120_000 } = {}) {
  const root = updateState(home), lock = join(root, 'activation.lock'), ownerFile = join(lock, 'owner.json');
  const journalFile = join(root, 'journal.json');
  const owner = readUpdateState(ownerFile);
  if (owner && typeof owner.token === 'string' && owner.token && alive(owner.pid) && owner.token === env.ORBIT_ACTIVATION_TOKEN) {
    if (!['start', 'update'].includes(owner.mode)) throw new Error('invalid activation owner mode; inspect the lock');
    if (mode === 'start' && owner.mode === 'update') throw new Error('cannot start work inside update activation');
    if (mode === 'update' && owner.mode !== 'update') throw new Error('cannot update inside a run start');
    const lease = localLeases.get(owner.token);
    if (!lease) return () => {}; // a child whose parent holds through its publication
    lease.count++;
    return lease.release();
  }
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const deadline = Date.now() + timeoutMs;
  let announced = false;
  while (true) {
    try { mkdirSync(lock, { mode: 0o700 }); break; }
    catch (e) { if (e.code !== 'EEXIST') throw e; }
    if (!announced) { process.stderr.write(`waiting for activation gate: ${lock}\n`); announced = true; }
    const held = readUpdateState(ownerFile), journal = readUpdateState(journalFile);
    if ((held && !alive(held.pid)) || Date.now() >= deadline) {
      const recovery = unfinishedUpdate(journal) ? ', then run orbit update --rollback' : '';
      throw new Error(`activation lock ${held && !alive(held.pid) ? 'abandoned' : 'busy'}: ${lock}; ${journal ? `update phase ${journal.phase}; ` : ''}inspect the owner and its children before removing the lock${recovery}`);
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
  }
  const token = randomUUID(), prior = env.ORBIT_ACTIVATION_TOKEN;
  try {
    writeUpdateState(ownerFile, { pid: process.pid, token, mode });
    const journal = readUpdateState(journalFile);
    if (mode !== 'update' && unfinishedUpdate(journal)) throw new Error(`interrupted update at ${journal.phase}; run orbit update --rollback before starting work`);
    env.ORBIT_ACTIVATION_TOKEN = token;
  } catch (e) { rmSync(lock, { recursive: true, force: true }); throw e; }
  const lease = { count: 1, release: () => {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      if (--lease.count) return;
      localLeases.delete(token);
      if (prior === undefined) delete env.ORBIT_ACTIVATION_TOKEN; else env.ORBIT_ACTIVATION_TOKEN = prior;
      rmSync(lock, { recursive: true });
    };
  } };
  localLeases.set(token, lease);
  return lease.release();
}

/** Read-only preview; never acquire the gate for --check. */
export function updateRecoveryNotice(home = homedir()) {
  const root = updateState(home), journal = readUpdateState(join(root, 'journal.json'));
  return unfinishedUpdate(journal) || existsSync(join(root, 'activation.lock'))
    ? `activation lock or interrupted update present (${journal?.phase ?? 'start'}); inspect ${root}` : null;
}
