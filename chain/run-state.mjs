// Read-only run state shared by the driver and update advisories. Keep dependencies builtin-only:
// update's emergency rollback must load even when npm has removed runtime packages.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import path from 'node:path';
import { programDir, programsDir } from './program-paths.mjs';

export function readLog(dir) {
  const file = path.join(dir, "log.jsonl");
  if (!existsSync(file)) return [];
  const entries = [];
  const lines = readFileSync(file, "utf8").split("\n");
  for (const [i, line] of lines.entries()) {
    if (!line.trim()) continue;
    let entry;
    try { entry = JSON.parse(line); }
    catch {
      if (i === lines.length - 1) continue; // an incomplete append only at the tail
      throw new Error(`invalid run log JSON at line ${i + 1}`);
    }
    if (!entry || typeof entry !== 'object' || Array.isArray(entry) || typeof entry.event !== 'string') {
      throw new Error(`invalid run log event at line ${i + 1}`);
    }
    entries.push(entry);
  }
  return entries;
}

/** Read only the member's program log; no program reconciliation or state writes. */
export function readRunProgramLog(run, { root = process.cwd() } = {}) {
  if (!run?.program) return [];
  const dir = programDir(run.program, programsDir(root));
  if (!existsSync(path.join(dir, 'log.jsonl'))) throw new Error(`program ${run.program}: missing log.jsonl`);
  return readLog(dir);
}

/** A standalone supervisor predating PID fields can still be identified by its session registry record. */
function supervisorPid(session, sessions) {
  if (!session) return null;
  let files;
  try { files = readdirSync(sessions); } catch { return null; }
  for (const file of files.filter(f => f.endsWith('.json'))) {
    try {
      const record = JSON.parse(readFileSync(path.join(sessions, file), 'utf8'));
      if (record.sessionId === session) return record.pid;
    } catch { /* a removed or incomplete registry record supplies no identity */ }
  }
  return null;
}

/** A start alone is not live: the same supervisor must still exist and the program must not have ended it. */
export function runIsLive(entries, { run = {}, runId = run?.run_id, isAlive = pidAlive,
  programEntries, root = process.cwd(), sessions = process.env.OPS_CLAUDE_SESSIONS || path.join(homedir(), '.claude', 'sessions') } = {}) {
  const last = entries.findLast(e => e.event === 'supervisor-start' || e.event === 'supervisor-stop');
  if (last?.event !== 'supervisor-start') return false;
  if (programEntries === null) return false; // caller could not read the member's program log
  runId ??= last.run_id;
  programEntries ??= readRunProgramLog(run, { root });
  if (programEntries.some(e => e.event === 'run-ended' && e.run_id === runId)) return false;
  const started = programEntries.findLast(e => e.event === 'run-started' && e.run_id === runId && e.supervisor_session_id === last.session_id);
  const metadata = run?.supervisor_pid !== undefined && (!run.supervisor_session_id || run.supervisor_session_id === last.session_id);
  const pid = last.pid ?? (metadata ? run.supervisor_pid : started?.supervisor_pid ?? supervisorPid(last.session_id, sessions));
  const launchedAt = last.pid != null ? last.ts : metadata ? run.supervisor_started_at ?? last.ts : started?.ts ?? last.ts;
  return Number.isInteger(pid) && pid > 0 && Number.isFinite(Date.parse(launchedAt)) && isAlive(pid, launchedAt);
}

/**
 * Whether an agent's process is still running. With `launchedAt` (the agent-launched
 * line's ts), a process that started after the launch is not the agent: the OS has
 * handed its pid to something else. `start` bounds the process's start around
 * `launchedAt`: an agent's line follows its spawn, so any time before it and at most
 * 2 s after; a record written before its process starts passes its own (program-model.mjs's
 * BOUNDARY_START). An unreadable start time counts as alive, because waiting on a dead
 * agent is recoverable and launching a second one beside a live one is not.
 */
const AGENT_START = Object.freeze({ before: Infinity, after: 2000 });
export function pidAlive(pid, launchedAt = null, probe = spawnSync, start = AGENT_START) {
  try {
    process.kill(pid, 0);
  } catch (e) {
    if (e.code !== "EPERM") return false;
  }
  const ps = probe("ps", ["-o", "stat=,lstart=", "-p", String(pid)], { encoding: "utf8", env: { ...process.env, LC_ALL: "C" } });
  if (ps.status !== 0) {
    // The process (including a zombie) can be reaped between kill(0) and ps.
    // Confirm disappearance; a failed ps alone must never hide a live agent.
    try { process.kill(pid, 0); } catch (e) { if (e.code === "ESRCH") return false; }
    return true;
  }
  const [stat, ...started] = ps.stdout.trim().split(/\s+/);
  if (stat.startsWith("Z")) return false; // a zombie still answers signal 0
  // Dry timestamps use the injected logical clock, which cannot identify OS pid reuse.
  if (!launchedAt || process.env.CHAIN_DRY_PROGRAM_CLOCK) return true;
  const startedAt = Date.parse(started.join(" ")), from = Date.parse(launchedAt);
  return Number.isNaN(startedAt) || (startedAt >= from - start.before && startedAt <= from + start.after);
}

