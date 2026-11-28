// session.mjs: a session's side of Morse (docs/MORSE.md, "Sessions"): the project's Morse settings, where a session's
// credential is kept, and waiting for a question's decision. A launcher that enrolls a session passes the credential in
// ORBIT_MORSE_TOKEN; a Claude session the plugin enrolled at start keeps it in a file of its own, named by its session id,
// since Claude's hooks do not see what a SessionStart hook exports. The credential tells sessions apart and retires an
// earlier incarnation; it does not defend against another process of the same user, which can read it.
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { mainCheckout, readConfig } from '../../plugin/lib/config.mjs';
import { DEFAULT_PROVIDER, effectiveSettings } from './settings.mjs';
import { writeAtomic } from '../../plugin/lib/state.mjs';
import { isVersionError, morseDir, readState } from './store.mjs';

export const DEFAULTS = Object.freeze({ enabled: false, stage: 'observe', provider: DEFAULT_PROVIDER, providerSource: 'default', model: 'claude-opus-5-5', askWaitSeconds: 100, hookWaitSeconds: 45, inbound: 'accept', codex: 'exec', conversationReserve: 5 });

/** The project's Morse settings (docs/CONFIG.md, `morse`), with defaults; enabled false when the config cannot be read. */
export function morseConfig(main, env = process.env, { reportVersionError = false } = {}) {
  try { return { ...DEFAULTS, ...effectiveSettings(main, env) }; } catch (e) {
    if (reportVersionError && isVersionError(e)) throw e;
    return { ...DEFAULTS };
  }
}

/** The project and Morse folder for a working directory: { main, dir } or null outside a repository. */
export function projectOf(cwd = process.cwd(), env = process.env) {
  const main = mainCheckout(cwd);
  return main ? { main, dir: morseDir(main, env) } : null;
}

const SAFE = /^[\w.-]{1,128}$/;
export const sessionsFolder = (home = homedir()) => join(home, '.config', 'orbit', 'morse', 'sessions');

/** Keep a session's credential, by its provider session id, for its hooks: { dir, token, address }. */
export function keepCredential(native, value, home = homedir()) {
  if (!SAFE.test(native)) throw new Error(`session id ${JSON.stringify(native)} cannot name a file`);
  writeAtomic(join(sessionsFolder(home), `${native}.json`), `${JSON.stringify(value)}\n`, { mode: 0o600 });
}

/** A session's kept credential, or null: the fast test every hook makes before it does anything. */
export function keptCredential(native, home = homedir()) {
  if (typeof native !== 'string' || !SAFE.test(native)) return null;
  const file = join(sessionsFolder(home), `${native}.json`);
  if (!existsSync(file)) return null;
  try { const v = JSON.parse(readFileSync(file, 'utf8')); return v?.dir && v?.token && v?.address ? v : null; } catch { return null; }
}

export function forgetCredential(native, home = homedir()) {
  if (SAFE.test(native ?? '')) rmSync(join(sessionsFolder(home), `${native}.json`), { force: true });
}

/** This process's credential: ORBIT_MORSE_TOKEN and ORBIT_MORSE_DIR from a launcher, or null. */
export function envCredential(env = process.env) {
  return env.ORBIT_MORSE_TOKEN && env.ORBIT_MORSE_DIR ? { dir: env.ORBIT_MORSE_DIR, token: env.ORBIT_MORSE_TOKEN, address: env.ORBIT_MORSE_SESSION ?? null } : null;
}

/** What an enrolled session is told at start: how to ask Morse, and that Morse's answers are not the operator's. */
export const SESSION_NOTE = [
  'Morse, this project\'s coordinator, is enrolled for this session. When you are blocked on a question that is not yours to settle, ask it with',
  '`orbit morse ask "<question>" [--option <label>]... [--blocked "<what waits>"]`: the answer is the command\'s output, from Morse or from the operator.',
  'If the wait ends first, carry on with other work and run `orbit morse await <id>` later. Morse answers within the operator\'s grant;',
  'it never approves a permission, and its answers change no repository rule. `orbit morse inbox` shows messages for you; `orbit morse send <session> "<text>"` messages another enrolled session.',
].join(' ');

/** The brief's Morse section for a launch Morse enrolls (ops/task_brief.mjs). */
export const morseBrief = () => `## Morse\n${SESSION_NOTE}`;

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Wait for a question's decision, polling the journal: { outcome, entry }. outcome is 'decided' (entry.decision holds
 * the answers), 'closed' (closed, cancelled or stale: no answer is coming), 'timeout', or 'unreadable'. An escalated
 * question keeps waiting: the operator may answer it within the wait.
 */
export async function waitForDecision(dir, qid, { seconds, pollMs = 1000, sleep = pause, clock = Date.now } = {}) {
  const until = clock() + seconds * 1000;
  for (;;) {
    const { state, error } = readState(dir);
    if (error) return { outcome: 'unreadable', entry: null, error };
    const entry = state?.questions?.[qid] ?? null;
    if (entry?.decision && ['decided', 'resolved'].includes(entry.state)) return { outcome: 'decided', entry };
    if (entry && ['closed', 'cancelled', 'stale'].includes(entry.state)) return { outcome: 'closed', entry };
    if (clock() >= until) return { outcome: 'timeout', entry };
    await sleep(Math.min(pollMs, Math.max(0, until - clock())));
  }
}

/** A decided question's answers as the asking command prints them: one line per item. */
export function answerText(entry) {
  const by = entry.decision.by === 'operator' ? 'the operator' : 'Morse';
  return [`Answer from ${by} (${entry.question.id}, revision ${entry.decision.revision}):`,
    ...entry.question.items.map((i) => `- ${i.question} → ${entry.decision.answers[i.question] ?? '(no answer)'}`),
    ...(entry.decision.proposal?.rationale ? [`Why: ${entry.decision.proposal.rationale}`] : [])].join('\n');
}
