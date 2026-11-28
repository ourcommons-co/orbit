// The operator's sweep of missed session ends. Snapshot the journal before looking for processes, so a
// concurrent enrollment can never be retired on an older observation. All writes go through the broker.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { collect } from './agent_holds.mjs';
import { LOCK, liveRuns } from '../lib/morse/admission.mjs';
import { retire } from '../lib/morse/broker.mjs';
import { refreshGuidance } from '../lib/morse/guidance.mjs';
import { load } from '../lib/morse/store.mjs';
import { keptCredential } from '../lib/morse/session.mjs';

const terminal = tty => tty && !/^\?+$/.test(tty) ? tty.replace(/^\/dev\//, '') : null;

function providerPresence(ref, agents, byPid, runDir) {
  const tty = terminal(ref.terminal);
  let presence = 'gone';
  for (const agent of agents.values()) {
    if (agent.tool !== ref.provider) continue;
    const proc = byPid.get(agent.pid);
    // A Codex exec enrollment uses the run id until the client starts its own thread.
    if (runDir && proc?.args?.includes(join(runDir, 'last-message.txt'))) return 'live';
    const ids = [agent.session, ...(agent.sessions ?? []).map(s => s.session)].filter(Boolean);
    if (ids.includes(ref.native)) return 'live';
    if (ids.length) continue;
    // A provider with no session record can still be identified by its terminal. A later process may reuse it.
    if (ref.mode === 'interactive' && proc?.started > Date.parse(ref.enrolled) / 1000) continue;
    const processTty = terminal(proc?.tty);
    if (tty && processTty) {
      if (tty === processTty) return 'live';
    } else presence = 'unknown';
  }
  return presence;
}

// Older monitors left an active app-server enrollment behind. Keep its mailbox when the wake can resume it.
function canResume(runDir, ref) {
  try {
    const run = JSON.parse(readFileSync(join(runDir, 'run.json'), 'utf8'));
    return run.id === ref.run && run.codex_mode === 'app-server' && run.provider === 'codex' && Boolean(run.session);
  } catch (e) { if (e.code === 'ENOENT') return false; throw e; }
}

export function pruneSessions(at, env) {
  const active = Object.values(load(at.dir).state.sessions).filter(s => s.status === 'active');
  const missing = [];
  const present = [];
  for (const { ref } of active) {
    if (ref.worktree && !statSync(ref.worktree, { throwIfNoEntry: false })?.isDirectory()) {
      missing.push({ ref, reason: `worktree is gone: ${ref.worktree}` });
    } else present.push(ref);
  }

  const verified = new Set();
  const uncertain = [];
  if (present.length) {
    const root = join(env.ORBIT_STATE_DIR || join(at.main, '.orbit'), 'dispatch');
    // A wake enrolls before publishing its pid under this lock.
    const starting = existsSync(join(root, LOCK));
    const { agents, processes } = collect({ worktrees: [], main: '', env });
    const byPid = new Map(processes.map(p => [p.pid, p]));
    const running = new Set(liveRuns(root, { probe: pid => byPid.get(pid)?.args ?? null }).map(r => r.id));
    for (const ref of present) {
      const runDir = ref.run && join(root, ref.run);
      if (ref.run && (running.has(ref.run) || processes.some(p => p.args?.endsWith(`dispatch_headless.mjs monitor ${runDir}`)))) {
        verified.add(ref.incarnation);
        continue;
      }
      if (ref.run && starting) { uncertain.push({ id: ref.id, reason: 'dispatch or wake admission is in progress' }); continue; }

      if (ref.provider === 'claude' && ref.mode === 'interactive') {
        const kept = keptCredential(ref.native, env.HOME);
        const owner = byPid.get(kept?.pid);
        if (owner && kept.token.split('.')[0] === ref.incarnation && !(owner.started > Date.parse(ref.enrolled) / 1000)) {
          verified.add(ref.incarnation);
          continue;
        }
      }
      const presence = providerPresence(ref, agents, byPid, runDir);
      if (presence === 'live') {
        verified.add(ref.incarnation);
        continue;
      }
      // A durable exit settles a headless run even if another provider has no native identity.
      const exited = runDir && existsSync(join(runDir, 'exit.json'));
      if (presence === 'unknown' && !exited) uncertain.push({ id: ref.id, reason: 'a running provider could not be identified' });
      else {
        const reason = exited ? `run ${ref.run} recorded its exit` : `${ref.provider} process is not running for this session`;
        const resumable = ref.mode === 'app-server' && runDir && canResume(runDir, ref);
        missing.push({ ref, reason, resumable });
      }
    }
  }
  const retired = [];
  for (const { ref, reason, resumable } of missing) {
    if (retire(at.dir, ref.incarnation, reason, { resumable })) retired.push({ id: ref.id, incarnation: ref.incarnation, reason });
  }
  return { retired, uncertain, verified };
}

/** Refresh the operator views before drawing. An incomplete check leaves the journal available for inspection. */
export function refreshMorseView(at, env) {
  const errors = [];
  let verified = null;
  try { verified = pruneSessions(at, env).verified; }
  catch (e) { errors.push(`Session check unavailable: ${e.message}`); }
  if (existsSync(at.dir)) {
    try { refreshGuidance(at.dir); }
    catch (e) { errors.push(`Guidance refresh unavailable: ${e.message}`); }
  }
  return { verified, notice: errors.join(' · ') };
}
