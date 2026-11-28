// Removing a test's temp dir while something may still be writing into it.
// rmSync empties a directory and then rmdirs it; a process that adds a file in between (a detached
// `git maintenance run --auto` after a commit, a background scan) makes the rmdir fail with ENOTEMPTY
// or EBUSY, and rmSync's own maxRetries retries without waiting. So retry, sleeping between tries,
// until the deadline, then throw what the last try threw. Any other error throws at once.
import { rmSync } from 'node:fs';

const RACES = new Set(['ENOTEMPTY', 'EBUSY']);
const nap = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

export function removeTree(path, { deadlineMs = 10_000, napMs = 100, rm = rmSync } = {}) {
  const until = Date.now() + deadlineMs;
  for (;;) {
    try { rm(path, { recursive: true, force: true }); return; }
    catch (e) { if (!RACES.has(e.code) || Date.now() >= until) throw e; nap(napMs); }
  }
}
