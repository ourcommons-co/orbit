// A test's child that ends without an exit status is reported with how it ended, never as a bare `null !== 0`.
// A spawnSync result has status null in two cases, and 821 status assertions across tests/*.test.mjs read
// `assert.equal(r.status, 0, r.stderr)`, which tells neither apart (BF-MVRNPP1RHPUT, macOS CI run 40634860429):
// a signal ended the child (r.signal set, stderr whatever it had written, often empty), or the child never started
// (r.error set, EAGAIN or ENOENT, and no stderr at all: an undefined message, which newer Node refuses as a
// TypeError that hides the spawn error). Every shell, zsh and node runner under tests/ passes its result through
// exited(r) (or spawns through spawnExited), so a null status fails there, naming the status, signal, spawn error
// and stderr, before any caller's status assertion reports it alone (BF-MVT5ZGWOOY2N).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

/** How a child ended, for a status assertion's message: status, the signal that ended it, any spawn error, stderr. */
export const ended = (r) => `status ${r.status}, signal ${r.signal}${r.error ? `, error ${r.error.code ?? r.error.message}` : ''}\nstderr: ${r.stderr}`;

/** r, once it has an exit status; a child that ended without one fails here, naming how (`what` names the child). */
export function exited(r, what = 'child') {
  assert.notEqual(r.status, null, `${what} ended without an exit status: ${ended(r)}`);
  return r;
}

/** spawnSync whose result always has an exit status: a signal or a spawn error fails here, named. */
export function spawnExited(cmd, args = [], opts = {}) {
  return exited(spawnSync(cmd, args, opts), [cmd, ...args].join(' ').slice(0, 120));
}
