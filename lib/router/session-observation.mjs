import { readActivation } from './activation.mjs';
// Read only the session identified by the launching harness. Resumes can contain turns from older launches.
import { closeSync, fstatSync, openSync, readFileSync, readSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { codexTranscript, jsonLines } from '../../chain/codex.mjs';
import { transcriptCandidates } from '../../chain/context-pct.mjs';
import { observedClaude, observedCodex } from './launch.mjs';

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function sessionObservation(harness, session, { main, cwd, env = process.env, since = null, turns = [] } = {}) {
  if (!uuid.test(session ?? '')) return null;
  const codex = harness === 'codex';
  const files = codex ? [codexTranscript(session, env)] : transcriptCandidates(session, { main, cwd, env });
  for (const file of files) {
    if (!file) continue;
    try {
      let rows = [...jsonLines(readFileSync(file, 'utf8'))];
      if (since !== null) {
        rows = rows.filter(row => {
          if (row.type === 'session_meta') return true;
          if (codex && turns.length && row.type === 'turn_context' && row.payload?.turn_id) return turns.includes(row.payload.turn_id);
          return Date.parse(row.timestamp) >= since;
        });
      }
      const observed = codex ? observedCodex(rows) : observedClaude(rows.filter(row => !row.agentId && !row.isSidechain && (!row.sessionId || row.sessionId === session)), main && readActivation(main, { env })?.builds.claude);
      if (observed) return observed;
    } catch { /* absent, unreadable or interrupted transcript */ }
  }
  return null;
}

// The Stop hook and Codex notifier tag their normal per-turn records with this wrapper's UUID.
// Read the new portion only. A shared cwd, a resumed session's earlier turns and a different wrapper's
// notifications cannot establish this launch's identity.
const sessionLog = env => join(env.HOME || homedir(), '.claude', 'logs', 'orbit-sessions.jsonl');
export function sessionLogOffset(env) {
  try { return statSync(sessionLog(env)).size; } catch { return 0; }
}

export function interactiveObservation({ id, main, cwd, requested, started, offset }, session, env) {
  if (uuid.test(session ?? '')) return sessionObservation(requested.harness, session, { cwd, main, env, since: session === id ? null : started });
  let fd;
  try {
    fd = openSync(sessionLog(env), 'r');
    const size = fstatSync(fd).size, start = size >= offset ? offset : 0;
    const buffer = Buffer.alloc(size - start);
    const bytes = readSync(fd, buffer, 0, buffer.length, start);
    const engine = requested.harness === 'codex' ? 'codex' : 'claude-code';
    const records = [...jsonLines(buffer.toString('utf8', 0, bytes))].filter(r => r.router_launch === id && r.engine === engine);
    const sessions = new Set(records.map(r => r.session_id));
    if (sessions.size === 1) return sessionObservation(requested.harness, records[0].session_id,
      { main, cwd, env, since: started, turns: records.map(r => r.turn_id).filter(Boolean) });
  } catch { /* missing or ambiguous native identity remains unknown */ }
  finally { if (fd !== undefined) closeSync(fd); }
  return null;
}
