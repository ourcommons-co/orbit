// Codex exec JSONL and persisted rollout telemetry. Never price subscription tokens as dollars.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { homedir } from 'node:os';
import { harness } from './harnesses.mjs';

export function* jsonLines(text) {
  for (const line of text.split('\n')) {
    try { const e = JSON.parse(line); if (e && typeof e === 'object') yield e; } catch { /* partial tail or CLI stderr */ }
  }
}

/** A terminal vendor refusal, never quoted tool text or a reconnect followed by progress. */
export function codexCapacityIn(text) {
  let last = null;
  for (const e of jsonLines(String(text))) last = e;
  if (!['error', 'turn.failed'].includes(last?.type)) return null;
  const message = last.message ?? last.error?.message;
  if (typeof message !== 'string') return null;
  if (/\bSelected model is at capacity\b/i.test(message)) return message;
  if (/\b503\s+Service Unavailable\b/i.test(message)
    && (last.type === 'turn.failed' || /exceeded retry limit|retries exhausted|reconnect(?:ion)? attempts exhausted/i.test(message))) return message;
  return null;
}

export function codexTokens(u) {
  if (!u || !['input_tokens', 'output_tokens'].every(k => Number.isInteger(u[k]) && u[k] >= 0)) return null;
  const cached = u.cached_input_tokens ?? u.cache_read_input_tokens ?? 0;
  if (!Number.isInteger(cached) || cached < 0 || cached > u.input_tokens) return null;
  // Codex includes cached input in input_tokens; Orbit's four buckets are disjoint.
  return { input: u.input_tokens - cached, cache_creation: 0, cache_read: cached, output: u.output_tokens };
}

export function readCodexUsage(text) {
  let tokens = null, model = null, messages = 0, rollout = null;
  for (const e of jsonLines(text)) {
    if (e.type === 'turn_context') model = e.payload?.model ?? model;
    if (e.type === 'event_msg' && e.payload?.type === 'token_count') {
      const counts = codexTokens(e.payload.info?.total_token_usage);
      if (counts) rollout = counts; // cumulative, never sum rollout snapshots
    }
    if (e.type !== 'turn.completed') continue;
    const counts = codexTokens(e.usage);
    if (!counts) continue;
    tokens ??= { input: 0, cache_creation: 0, cache_read: 0, output: 0 };
    for (const k of Object.keys(tokens)) tokens[k] += counts[k];
    messages++;
  }
  return tokens || rollout ? { tokens: rollout ?? tokens, model, messages, cost_usd: null } : null;
}

export function measureCodex(text, window = null) {
  let result = null;
  for (const e of jsonLines(text)) {
    if (e.type !== 'event_msg' || e.payload?.type !== 'token_count') continue;
    const info = e.payload.info, u = codexTokens(info?.last_token_usage), size = window ?? info?.model_context_window;
    if (!u || !Number.isFinite(size) || size <= 0) continue;
    const tokens = u.input + u.cache_read + u.output;
    result = { tokens, window: size, pct: Math.round(tokens / size * 1000) / 10 };
  }
  return result;
}

/** Exact thread ID only: never pick another worker's newest rollout in a shared checkout. Scans primary and worker homes. */
export function codexTranscript(session, env = process.env) {
  if (!/^[0-9a-f-]{36}$/i.test(session)) return null;
  const home = env.HOME || homedir();
  const roots = [env.OPS_CODEX_SESSIONS || path.join(env.CODEX_HOME || path.join(home, '.codex'), 'sessions')];
  const workersDir = path.join(home, '.orbit', 'router', 'workers');
  try {
    for (const entry of readdirSync(workersDir, { withFileTypes: true })) {
      if (entry.isDirectory()) roots.push(path.join(workersDir, entry.name, 'sessions'));
    }
  } catch { /* no worker homes */ }
  for (const root of roots) {
    try {
      for (const name of readdirSync(root, { recursive: true })) {
        if (name.endsWith(`-${session}.jsonl`)) return path.join(root, name);
      }
    } catch { /* no rollout yet in this root */ }
  }
  return null;
}

export function codexSessionUsage(session, { log = null, env = process.env } = {}) {
  // A rollout is available during a turn, before exec emits turn.completed.
  let best = null;
  for (const file of [codexTranscript(session, env), log]) {
    if (!file || !existsSync(file)) continue;
    let result;
    try { result = readCodexUsage(readFileSync(file, 'utf8')); } catch { continue; }
    const total = r => Object.values(r.tokens).reduce((a, b) => a + b, 0);
    if (result && (!best || total(result) > total(best))) best = { ...result, transcript: file };
  }
  return best;
}

// The harnesses that assign their own session id and publish it through CHAIN_SESSION_FILE once agent-launched has
// committed (chain/codex-agent.mjs, chain/mirror-agent.mjs), with the shape each id takes (chain/harnesses.mjs).
/** The session this command runs under: CHAIN_SESSION_ID, or the id a native-identity launcher published to CHAIN_SESSION_FILE. */
export function chainSession(env = process.env) {
  const shape = harness(env.CHAIN_PROVIDER).session_id;
  if (!shape || !env.CHAIN_SESSION_FILE) return env.CHAIN_SESSION_ID;
  const deadline = Date.now() + 30_000;
  while (!existsSync(env.CHAIN_SESSION_FILE) && Date.now() < deadline) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
  const id = readFileSync(env.CHAIN_SESSION_FILE, 'utf8').trim();
  if (!shape.test(id)) throw new Error(`${env.CHAIN_PROVIDER === 'codex' ? 'Codex' : 'Mirror'} launch did not publish a ${env.CHAIN_PROVIDER === 'codex' ? 'thread' : 'session'} id`);
  return id;
}
