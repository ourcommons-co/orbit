// launch.mjs: what a launch in a project whose config enables Morse adds (docs/MORSE.md, "Sessions"): the session is
// enrolled before it starts, its credential goes in its environment, and a participating Claude launch accepts
// cross-session delivery without a prompt (crossSessionInbound: accept, merged into the launch's own --settings). That
// setting is the recipient's for every sender, not a project allowlist, and a peer's message still cannot approve a
// permission prompt (https://code.claude.com/docs/en/cross-session-messaging): Morse's broker keeps its own checks.
// A wake re-enrolls an exited session as a new incarnation (reenroll). Spec: tests/morse-launch.test.mjs.
import { homedir } from 'node:os';
import { enroll, retire } from './broker.mjs';
import { clientVersion } from './client-version.mjs';
import { readQualifications, supported } from './capabilities.mjs';
import { morseBrief, morseConfig, projectOf } from './session.mjs';

/**
 * Merge crossSessionInbound: accept into a Claude argv: into its --settings JSON when it has one, else as a new
 * --settings. A --settings that names a file is left alone ({ args, merged: false }): its contents are not this launch's
 * to rewrite. Managed settings still win over a launch's (https://code.claude.com/docs/en/settings-reference).
 */
export function withInbound(args) {
  const i = args.indexOf('--settings');
  if (i === -1) {
    const at = args.length && !args.at(-1).startsWith('-') ? args.length - 1 : args.length;   // before the trailing prompt
    return { args: [...args.slice(0, at), '--settings', JSON.stringify({ crossSessionInbound: 'accept' }), ...args.slice(at)], merged: true };
  }
  let settings;
  try { settings = JSON.parse(args[i + 1]); } catch { return { args, merged: false }; }
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return { args, merged: false };
  const out = [...args];
  out[i + 1] = JSON.stringify({ ...settings, crossSessionInbound: 'accept' });
  return { args: out, merged: true };
}

const MODE = { claude: 'headless', codex: 'exec', mirror: 'exec' };

/** The launch mode a headless run of `provider` enrolls in: Codex's is the project's `morse.codex` (exec unless app-server). */
export const launchMode = (provider, cfg) => (provider === 'codex' && cfg?.codex === 'app-server' ? 'app-server' : MODE[provider] ?? 'exec');

/** Replace the stock enrollment instructions in the provider's copy of the brief. */
export function unenrolledBrief(brief, error) {
  const reason = error?.replace(/\s+/g, ' ').trim();
  return brief.replace(morseBrief(), () => [
    `## Morse\nMorse could not enroll this run${reason ? ` (${reason})` : ''}.`,
    'The session commands `orbit morse ask`, `orbit morse await`, `orbit morse inbox`, `orbit morse send` and `orbit morse propose-mint` refuse requests from this run.',
    'For a decision only the operator can make, route the task as the opening of this brief directs.',
  ].join(' '));
}

/**
 * Enroll a headless run's session when its project enables Morse: { env, args(argv), session, mode, version, token } or
 * null. `mode` is the launch mode it enrolled in (launchMode), `version` the client's. Never throws: a launch Morse
 * cannot enroll starts as it would have without Morse, and `error` says why.
 */
export function morseLaunch(run, { env = process.env, home = homedir(), now = new Date() } = {}) {
  try {
    const at = projectOf(run.worktree, env);
    if (!at) return null;
    const cfg = morseConfig(at.main, env);
    if (!cfg.enabled) return null;
    const mode = launchMode(run.provider, cfg);
    const version = clientVersion(run.provider, { env, home, cwd: run.worktree });
    const native = String(run.session ?? run.id).replace(/[^\w.:@+-]/g, '-');
    const { ref, token } = enroll(at.dir, { project: at.main, provider: run.provider, native, mode, task: run.task ?? null, run: run.id ?? null, worktree: run.worktree ?? null, version,
      capabilities: supported(run.provider, mode, { version, probes: readQualifications(home) }), now });
    const addition = { ORBIT_MORSE_DIR: at.dir, ORBIT_MORSE_TOKEN: token, ORBIT_MORSE_SESSION: ref.id };
    const args = (argv) => (run.provider === 'claude' && cfg.inbound === 'accept' ? withInbound(argv).args : argv);
    return { env: addition, args, session: ref.id, incarnation: ref.incarnation, mode, version, dir: at.dir, token, error: null };
  } catch (e) { return { env: {}, args: (argv) => argv, session: null, mode: null, error: e.message }; }
}

/** Retire the monitor's own enrollment, even on a failed spawn. Journal trouble must not hide the run's exit. */
export function finishMorseLaunch(morse, reason, { resumable = false, warn }) {
  if (!morse?.incarnation) return;
  try { retire(morse.dir, morse.incarnation, reason, { resumable }); }
  catch (e) { warn(`could not retire ${morse.session}: ${e.message}`); }
}

/**
 * Enroll a replacement incarnation of an enrolled session, for a new process that continues it (the host's wake of an
 * exited Codex run, lib/morse/wake.mjs): { ref, token }. Same address, run, worktree and capabilities; the earlier
 * incarnation is retired by the enrollment, so its token, wherever it still is, holds no authority.
 */
export function reenroll(dir, ref, { now = new Date() } = {}) {
  const { project, provider, native, mode, task, run, parent, worktree, terminal, version, capabilities } = ref;
  return enroll(dir, { project, provider, native, mode, task, run, parent, worktree, terminal, version, capabilities, now });
}
