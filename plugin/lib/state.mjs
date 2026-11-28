// Shared state primitives. A private sibling directory prevents temp-file symlink attacks.
// Locks never steal a possibly live writer's lock: an abandoned lock is reported for inspection.
import { chmodSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

export function writeAtomic(file, text, { exclusive = false, mode = 0o600, tempPrefix = '.orbit-write-' } = {}) {
  const target = existsSync(file) ? realpathSync(file) : file;
  if (existsSync(target)) mode = statSync(target).mode & 0o777;
  mkdirSync(dirname(target), { recursive: true });
  const dir = mkdtempSync(join(dirname(target), tempPrefix));
  try {
    const tmp = join(dir, basename(target));
    writeFileSync(tmp, text, { flag: 'wx', mode });
    chmodSync(tmp, mode);
    if (exclusive) linkSync(tmp, target);
    else renameSync(tmp, target);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

export function acquireStateLock(file, { retries = 40, delayMs = 25 } = {}) {
  mkdirSync(dirname(file), { recursive: true });
  let acquired = false;
  for (let n = 0; n <= retries; n++) {
    try { mkdirSync(file, { mode: 0o700 }); acquired = true; break; }
    catch (e) {
      if (e.code !== 'EEXIST') throw e;
      if (n < retries) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, delayMs);
    }
  }
  if (!acquired) throw new Error(`state lock busy: ${file}; inspect the writer before removing an abandoned lock`);
  return () => rmSync(file, { recursive: true });
}

export function withLock(file, fn, options) {
  const release = acquireStateLock(file, options);
  try { return fn(); } finally { release(); }
}

/**
 * A short-held lock that recovers from its holder dying: a folder holding holder.json ({ pid, token, at }). A holder
 * whose pid has ended, or that has held it past maxHoldMs (every hold is milliseconds; this also covers a reused pid
 * after a reboot), is stale. A stale lock is taken over by renaming it to a tombstone and checking the tombstone is the
 * one judged stale, so two waiters that judged the same holder cannot both win; release removes only its own lock. A live
 * holder is waited on for waitMs, then refused by name. Returns the release function, with the hold's token on it.
 * holderPid names another process as the holder (a shell that took the lock through a helper and releases it itself).
 */
export function acquireHeldLock(dir, { waitMs = 10_000, maxHoldMs = 60_000, sleepMs = 15, holderPid = process.pid } = {}) {
  mkdirSync(dirname(dir), { recursive: true });
  const token = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const until = Date.now() + waitMs;
  const holderOf = (d) => { try { return JSON.parse(readFileSync(join(d, 'holder.json'), 'utf8')); } catch { return null; } };
  const living = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
  for (;;) {
    try {
      mkdirSync(dir, { mode: 0o700 });
      writeFileSync(join(dir, 'holder.json'), JSON.stringify({ pid: holderPid, token, at: Date.now() }));
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
    const h = holderOf(dir);
    let age = 0;
    try { age = Date.now() - (h?.at ?? statSync(dir).mtimeMs); } catch { continue; }   // released meanwhile
    const stale = h ? (!living(h.pid) || age > maxHoldMs) : age > 2000;   // no holder.json: one being written, or abandoned
    if (stale) {
      const tomb = `${dir}.stale-${token}`;
      try { renameSync(dir, tomb); } catch { continue; }   // another waiter took it over first
      const taken = holderOf(tomb);
      if (h && taken?.token !== h.token) { try { renameSync(tomb, dir); } catch { /* a third holds it now */ } continue; }
      rmSync(tomb, { recursive: true, force: true });
      continue;
    }
    if (Date.now() >= until) throw new Error(`lock busy: ${dir} is held by pid ${h?.pid ?? 'unknown'} for ${Math.round(age / 1000)}s; retry`);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, sleepMs);
  }
  return Object.assign(() => { if (holderOf(dir)?.token === token) rmSync(dir, { recursive: true, force: true }); }, { token });
}

export function withHeldLock(dir, fn, options) {
  const release = acquireHeldLock(dir, options);
  try { return fn(); } finally { release(); }
}
