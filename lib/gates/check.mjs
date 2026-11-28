// `orbit gates check` (docs/GATES.md): one known-answer request per configured backend, read as a state, and the
// machine's record of the last state each backend reached, which TOKENS shows as its `jev:` line. The design-map rerank
// writes the same record, and every cooldown or stop it meets joins the cooldown log with its cause, so a Jev that has
// gone quiet shows from outside. A fault in the record never reaches a search or a check.
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { writeAtomic } from '../../plugin/lib/state.mjs';
import { jevMeter } from '../router/jev-meter.mjs';
import { SystemOneError, createSystemOneClient, gatesBackends, keyOf, validateNoul } from './systemone-client.mjs';

/** A question any working Jev answers yes to: the design map's question shape over synthetic text. */
const QUESTIONS = Object.freeze({
  relevant: {
    type: 'noul',
    instructions: 'The state holds a developer\'s question and one candidate entry from a catalog of software design guidance. Does this entry give the guidance that answers the question?',
    criteria: {
      true: 'The entry\'s advice directly answers what the question asks, even when it uses different words.',
      false: 'The entry is only on a related topic, answers a different question, or does not bear on the question.',
    },
  },
});
export const KNOWN_ANSWER = Object.freeze({
  query: 'Should an API key be written to the application log?',
  candidate: 'Keep secrets out of logs\nNever write API keys, passwords or tokens to application logs; redact them before logging.\nA key in a log is readable by everyone who can read the log.\nWriting log statements near credentials\nNo credential is in scope',
  atLeast: 0.5,
});
/** A drain's start is held no longer than this for its warning. */
export const DRAIN_TIMEOUT_MS = 15000;

const gatesDir = (env) => join(env.HOME || homedir(), '.cache', 'orbit');
export const stateFile = (env = process.env) => join(gatesDir(env), 'gates-state.json');
export const cooldownLog = (env = process.env) => join(gatesDir(env), 'gates-cooldowns.jsonl');

/** The last state of each backend: { <name>: { state, cause, snapshot, at, until, source } }; empty when unread. */
export function readGateStates(env = process.env) {
  try {
    const states = JSON.parse(readFileSync(stateFile(env), 'utf8')).backends;
    return states !== null && typeof states === 'object' && !Array.isArray(states) ? states : {};
  } catch { return {}; }
}

function record(env, rows) {
  try {
    const file = stateFile(env);
    mkdirSync(dirname(file), { recursive: true });
    writeAtomic(file, `${JSON.stringify({ version: 1, backends: { ...readGateStates(env), ...Object.fromEntries(rows.map(({ name, ...row }) => [name, row])) } }, null, 2)}\n`);
    const failures = rows.filter((row) => row.kind !== 'ok');
    if (failures.length) appendFileSync(cooldownLog(env), failures.map(({ kind, ...row }) => `${JSON.stringify({ at: row.at, backend: row.name, kind, state: row.state, cause: row.cause, until: row.until, snapshot: row.snapshot, source: row.source })}\n`).join(''));
  } catch { /* the record is a window on Jev: a full disk or a read-only HOME must not become Jev's failure */ }
}

/** The design-map rerank's onOutcome: its last state and, for a cooldown or a stop, a line in the cooldown log. */
export const recordOutcome = (backend, env = process.env) => ({ kind, state, cause, snapshot, restMs }) => {
  const at = Date.now();
  record(env, [{ name: backend.name, kind, state, cause, snapshot: snapshot ?? null, at: new Date(at).toISOString(), until: restMs ? new Date(at + restMs).toISOString() : null, source: 'rerank' }]);
};

function probeOne(backend, { env, transport, timeoutMs }) {
  const client = createSystemOneClient({ backend, apiKey: keyOf(backend, env), onUsage: jevMeter(backend, env), ...(transport ? { transport } : {}), ...(timeoutMs ? { timeoutMs } : {}) });
  const validate = (body) => {
    const noul = validateNoul(body, { questions: QUESTIONS, id: 'relevant', snapshot: backend.snapshot });
    if (noul < KNOWN_ANSWER.atLeast) throw new SystemOneError('wrong-answer', `noul ${noul}`);
    return noul;
  };
  const { query, candidate } = KNOWN_ANSWER;
  return client.probe(JSON.stringify({ model: backend.model, state: { query, candidate }, questions: QUESTIONS }), validate);
}

/**
 * Ask every enabled backend at once. A row per backend: its door, endpoint and key variable, the state, its cause, the
 * snapshot that answered and the one expected. A disabled backend is listed with state `disabled` and sent nothing.
 */
export async function runGatesCheck(backends, { env = process.env, transport = null, timeoutMs = null } = {}) {
  const at = new Date().toISOString();
  const rows = await Promise.all(backends.map(async (backend) => {
    const { name, door, endpoint, keyEnv, snapshot: expected, enabled } = backend;
    const base = { name, door, endpoint, key_env: keyEnv, expected_snapshot: expected, at };
    if (!enabled) return { ...base, state: 'disabled', cause: null, snapshot: null };
    return { ...base, ...await probeOne(backend, { env, transport, timeoutMs }) };
  }));
  record(env, rows.filter((row) => row.state !== 'disabled').map(({ name, state, cause, snapshot, at: when }) => ({
    name, kind: state === 'ok' ? 'ok' : state === 'cooldown' ? 'cooldown' : 'stop', state, cause, snapshot, at: when, until: null, source: 'check',
  })));
  return rows;
}
export const allOk = (rows) => rows.every((row) => row.state === 'ok' || row.state === 'disabled');

const CAUSES = {
  'missing-credentials': (r) => `${r.key_env} is not set`,
  unauthorized: (r) => `the key in ${r.key_env} was refused`,
  'unexpected-model': (r) => `expected snapshot ${r.expected_snapshot}`,
  'rejected-404': () => 'the door or the model is gone (HTTP 404)',
  'wrong-answer': () => 'the known answer came back wrong',
};
/** One line of `orbit gates check`: name, state, snapshot, door and endpoint, and what to look at. */
export function rowLine(row) {
  const why = row.detail ?? (row.cause ? CAUSES[row.cause]?.(row) ?? row.cause : '');
  return [row.name, row.state, `snapshot ${row.snapshot ?? '-'}`, `${row.door} ${row.endpoint}`, why].filter(Boolean).join('  ');
}

/** `orbit drain`'s start: warn about every backend that is not ok, log the check, and never hold the drain back. */
export async function drainStartCheck(project, { env = process.env, say, log, timeoutMs = DRAIN_TIMEOUT_MS }) {
  const backends = gatesBackends(project);
  if (!backends.length) return;
  const rows = await runGatesCheck(backends, { env, timeoutMs });
  log('gates-check', { backends: rows.map(({ name, state, cause, snapshot }) => ({ name, state, cause, snapshot })) });
  for (const row of rows) if (row.state !== 'ok' && row.state !== 'disabled') say(`warning: gates check: ${rowLine(row)}`);
}
