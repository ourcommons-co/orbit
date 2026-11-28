// Atomic admission shared by question, discussion and review inference. No model is called under the lock.
import { randomUUID } from 'node:crypto';
import { transact } from './store.mjs';
import { budgetAllows, grantProblem } from './grant.mjs';

/** Why the project's reasoning slot is taken now, or null. A turn past its deadline no longer holds it. */
export const busyReason = (state, now = Date.now()) =>
  Object.values(state.turns).some(t => t.state === 'running' && Date.parse(t.deadline) > +now) ? 'Morse is considering another request' : null;

/**
 * Inside a transaction: check that a turn may start and record it, returning its id. Throws with the reason a turn may
 * not start: a grant problem, a changed generation, a running turn or the rolling budget.
 */
export function startTurn(state, emit, { purpose, question = null, artifact = null, generation = null, configuration = null, timeout = 300_000, now = new Date() }) {
  const problem = grantProblem(state, { now: +now });
  if (problem) throw new Error(problem);
  if (generation !== null && (state.host.state !== 'running' || state.host.generation !== generation)) throw new Error('Morse stopped or its generation changed');
  const busy = busyReason(state, now);
  if (busy) throw new Error(`${busy}; try again when it finishes`);
  const budget = budgetAllows(state, { now: +now });
  if (!budget.ok) throw new Error(budget.reason);
  const id = `turn-${randomUUID()}`;
  emit('turn.started', { id, purpose, question, artifact, generation, configuration, grant_revision: state.grant.revision, deadline: new Date(+now + timeout).toISOString() });
  return id;
}

export function reserveTurn(dir, { now = new Date(), ...options }) {
  return transact(dir, (state, emit) => startTurn(state, emit, { ...options, now }), { now });
}

export function finishTurn(dir, id, { usd = null, usage = null, error = null, result = null, configuration = null, now = new Date() } = {}) {
  return transact(dir, (state, emit) => {
    const turn = state.turns[id];
    if (!turn) throw new Error('Unknown reasoning turn');
    if (turn.state === 'finished') return false;
    emit('turn.finished', { id, usd: Number.isFinite(usd) && usd >= 0 ? usd : null, usage, error, result, configuration: configuration ?? turn.configuration, elapsed_ms: +now - Date.parse(turn.at) });
    return true;
  }, { now });
}
