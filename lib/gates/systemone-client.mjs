// The one System One client (docs/GATES.md): the door, the transport, the retry, the stop and the cooldown a Jev caller
// shares. Lifted from ops/design_map_jev.mjs, whose reranker now runs on it unchanged; a caller brings its own request
// bodies and its own validator. State and questions travel only as JSON data; nothing in a response becomes a command,
// path or permission. The key goes only in the bearer header: no reason, detail or outcome carries it. The transport
// is lib/proxy-fetch.mjs, which asks through HTTPS_PROXY where that is the only way out (BF-MVXIJKLGUCDF).
import { proxyFetch } from '../proxy-fetch.mjs';

/** Each door's endpoint, the model it is asked for, the snapshot it must answer with (null: any) and its key variable. */
export const DOORS = Object.freeze({
  typesafe: Object.freeze({ endpoint: 'https://api.typesafe.ai/v1/systemone', model: 'jev-1.14.0', snapshot: 'jev-1.14.0', keyEnv: 'TYPESAFE_API_KEY' }),
  openrouter: Object.freeze({ endpoint: 'https://openrouter.ai/api/alpha/decisions', model: 'typesafe/jev-1.14', snapshot: 'typesafe/jev-1.14-20261014', keyEnv: 'OPENROUTER_API_KEY' }),
  llamacpp: Object.freeze({ endpoint: 'http://127.0.0.1:8080/v1/systemone', model: 'kev-4b', snapshot: null, keyEnv: null }),
});

/** The door a project reaches with no `gates` config: TypeSafe direct; OpenRouter adds a hop and no second provider. */
export const DEFAULT_DOOR = 'typesafe';
export const STATES = Object.freeze(['ok', 'auth', 'model-missing', 'model-mismatch', 'schema', 'cooldown', 'timeout']);
export const MAX_ATTEMPTS = 2;
export const TIMEOUT_MS = 30000;
/** Recipe prior-work-rerank/2's failure stop: four consecutive failed attempts end a fan-out's remaining requests. */
export const CONSECUTIVE_FAILURE_LIMIT = 4;
/** A 429 waits at most this long for its retry; a longer Retry-After falls back instead of stalling the caller. */
export const MAX_RETRY_AFTER_MS = 5000;
/** After a fan-out in which nothing scored, the client rests this long before the next one tries again. */
export const COOLDOWN_MS = 300000;

export class SystemOneError extends Error {
  constructor(code, detail = '') { super(detail ? `${code}: ${detail}` : code); this.code = code; }
}
const plainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isProbability = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
/** A response names its own model: printable and short before it reaches a terminal or a state file. */
/** A response's billed input tokens (TypeSafe's `usage.input_tokens`), or null when it reports none. */
export const inputTokensOf = (body) => (plainObject(body) && Number.isInteger(body.usage?.input_tokens) && body.usage.input_tokens >= 0 ? body.usage.input_tokens : null);
const snapshotOf = (body) => (plainObject(body) && typeof body.model === 'string' ? body.model.replace(/[^\x20-\x7e]/g, '').slice(0, 120) : null);

/** One backend from its name and its `gates.backends` entry: a door's defaults under what the entry sets. */
export function resolveBackend(name, spec = {}) {
  const door = spec.door ?? name, base = DOORS[door];
  return {
    name, door, endpoint: spec.endpoint ?? base.endpoint, model: spec.model ?? base.model,
    // A model of the entry's own has no pinned snapshot of the door's: only the entry can name one.
    snapshot: spec.snapshot !== undefined ? spec.snapshot : spec.model ? null : base.snapshot,
    keyEnv: spec.keyEnv !== undefined ? spec.keyEnv : base.keyEnv, enabled: spec.enabled !== false,
  };
}
/** The backend the design-map rerank goes through: `gates.rerank`, else `gates.backends.typesafe`, else the door's defaults. */
export function rerankBackend(project) {
  const name = project?.gates?.rerank ?? DEFAULT_DOOR;
  return resolveBackend(name, project?.gates?.backends?.[name]);
}
/** What `orbit gates check` asks: `gates.backends`, and the backend the design map's Jev leg goes through when it is on. */
export function gatesBackends(project) {
  const named = Object.entries(project?.gates?.backends ?? {}).map(([name, spec]) => resolveBackend(name, spec));
  const rerank = project?.designMap?.rerank?.jev === true ? rerankBackend(project) : null;
  return rerank && !named.some((backend) => backend.name === rerank.name) ? [...named, rerank] : named;
}
export const keyOf = (backend, env = process.env) => (backend.keyEnv ? env[backend.keyEnv] ?? null : null);

/** The state a failure reason reads as. A 400 that blames the model is a missing model; an answer from another model than the pin is a mismatch. */
export function stateOf(reason, responseText = '') {
  if (reason === 'unauthorized' || reason === 'missing-credentials' || reason === 'rejected-402') return 'auth';
  if (reason === 'unexpected-model') return 'model-mismatch';
  if (reason === 'rejected-404' || (reason === 'rejected-400' && /\bmodel\b/i.test(responseText))) return 'model-missing';
  if (reason === 'timeout' || reason === 'network-error') return 'timeout';
  if (reason === 'rate-limited' || reason === 'overloaded' || /^http-5/.test(reason)) return 'cooldown';
  return 'schema';
}

/** The Noul for one asked question, from a response naming the pinned snapshot; SystemOneError otherwise. */
export function validateNoul(body, { questions, id, snapshot }) {
  if (!plainObject(body)) throw new SystemOneError('malformed-response', 'not an object');
  if (snapshot != null && body.model !== snapshot) throw new SystemOneError('unexpected-model', `expected ${snapshot}`);
  if (!plainObject(body.answers)) throw new SystemOneError('malformed-response', 'no answers');
  for (const asked of Object.keys(body.answers)) if (!Object.hasOwn(questions, asked)) throw new SystemOneError('out-of-set-answer', 'answer to a question not asked');
  const answer = body.answers[id];
  if (!plainObject(answer)) throw new SystemOneError('missing-answer', id);
  if (answer.type !== 'noul') throw new SystemOneError('malformed-response', `${id} has the wrong answer type`);
  if (!isProbability(answer.noul)) throw new SystemOneError('invalid-probability', id);
  return answer.noul;
}

function retryAfterMs(value, nowMs) {
  if (value == null || value === '') return null;
  if (/^\d+(\.\d+)?$/.test(String(value).trim())) return Math.ceil(Number(value) * 1000);
  const at = Date.parse(value);
  return Number.isNaN(at) ? null : Math.max(0, at - nowMs);
}

/**
 * One client per session on one backend. blocked() says why nothing may be sent now (no key, a session stop, a rest).
 * fanOut(bodies, validate) sends every body at once under the retry and the stop, resting when nothing scored. probe
 * sends one body once and reads the outcome as a state; it neither retries nor rests. onOutcome({ kind, state, cause,
 * snapshot, restMs }) hears each stop and rest, and the first success after one: a fault in it costs the caller nothing.
 */
export function createSystemOneClient({
  backend = resolveBackend(DEFAULT_DOOR), apiKey = null, transport = proxyFetch, timeoutMs = TIMEOUT_MS, maxAttempts = MAX_ATTEMPTS,
  maxRetryAfterMs = MAX_RETRY_AFTER_MS, cooldownMs = COOLDOWN_MS,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), now = () => performance.now(), onOutcome = null, onUsage = null,
} = {}) {
  const attemptsCap = Math.max(1, Math.min(MAX_ATTEMPTS, maxAttempts));
  const redact = (text) => (apiKey ? String(text).split(apiKey).join('[redacted]') : String(text));
  const keyMissing = () => Boolean(backend.keyEnv) && !apiKey;
  let stopped = null, stopText = '', restingUntil = 0, restingReason = null, snapshot = null, heard = null;

  // Every rest is told. A stop or a success is told once until a different outcome follows it: the session's later
  // searches would only repeat it.
  function tell(kind, state, cause, extra = {}) {
    if (kind !== 'cooldown' && heard === kind) return;
    heard = kind;
    try { onOutcome?.({ kind, state, cause, snapshot, ...extra }); } catch { /* the record is never the caller's failure */ }
  }
  // A parsed 200 was billed whether or not its answers validate.
  const billed = (parsed) => {
    const tokens = inputTokensOf(parsed);
    if (tokens !== null) try { onUsage?.(tokens); } catch { /* the meter is never the caller's failure */ }
    return tokens;
  };

  async function send(body) {
    const ac = new AbortController();
    let timer;
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => { ac.abort(); reject(new SystemOneError('timeout')); }, timeoutMs); });
    const headers = { ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}), 'content-type': 'application/json' };
    try {
      const res = await Promise.race([transport(backend.endpoint, { method: 'POST', headers, body, signal: ac.signal }), timeout]);
      const text = await Promise.race([res.text(), timeout]);
      return { status: res.status, text, retryAfter: res.headers?.get?.('retry-after') ?? null };
    } catch (error) {
      if (error instanceof SystemOneError) throw error;
      if (ac.signal.aborted) throw new SystemOneError('timeout');
      throw new SystemOneError('network-error', redact(error?.message ?? error));
    } finally { clearTimeout(timer); }
  }

  // One fan-out shares its stop, its consecutive-failure count and its rate-limit pause. Its summary reason is the
  // failure seen most, not the stop it led to: "timeout", not "consecutive-failures".
  async function score(bodies, validate) {
    const run = { stop: null, consecutive: 0, pausedUntil: 0, seen: new Map() };
    const failed = (reason) => {
      run.consecutive++; run.seen.set(reason, (run.seen.get(reason) ?? 0) + 1);
      if (!run.stop && run.consecutive >= CONSECUTIVE_FAILURE_LIMIT) run.stop = 'consecutive-failures';
      return reason;
    };
    async function one(body) {
      let attempts = 0;
      while (attempts < attemptsCap) {
        if (stopped) return { value: null, reason: stopped };
        if (run.stop) return { value: null, reason: run.stop };
        const wait = run.pausedUntil - now();
        if (wait > 0) await sleep(wait);
        if (stopped || run.stop) return { value: null, reason: stopped ?? run.stop };
        attempts++;
        let out;
        try { out = await send(body); } catch (error) { out = { error: error.code }; }
        if (out.status === 200) {
          let parsed;
          try {
            parsed = JSON.parse(out.text);
            billed(parsed);
            snapshot = snapshotOf(parsed) ?? snapshot;
            const value = validate(parsed);
            run.consecutive = 0;
            return { value, reason: null };
          } catch (error) {
            const code = error instanceof SystemOneError ? error.code : 'malformed-response';
            if (code === 'unexpected-model') stopped ??= code;
            return { value: null, reason: failed(stopped ?? code) };
          }
        }
        if (out.status === 401 || out.status === 403) stopped ??= 'unauthorized';
        else if (out.status >= 400 && out.status < 500 && out.status !== 429) { stopped ??= `rejected-${out.status}`; stopText = out.text; }
        const reason = failed(stopped ?? out.error ?? (out.status === 429 ? 'rate-limited' : out.status === 529 ? 'overloaded' : `http-${out.status}`));
        if (stopped) return { value: null, reason: stopped };
        if (out.status === 429 || out.status === 529) {
          const after = retryAfterMs(out.retryAfter, Date.now()) ?? 1000 * 2 ** (attempts - 1);
          if (attempts >= attemptsCap || after > maxRetryAfterMs) return { value: null, reason };
          run.pausedUntil = Math.max(run.pausedUntil, now() + after);
          continue;
        }
        if (run.stop || attempts >= attemptsCap) return { value: null, reason: run.stop ?? reason };
        await sleep(1000 * 2 ** (attempts - 1));
      }
      return { value: null, reason: run.stop ?? 'attempts-exhausted' };
    }
    const results = await Promise.all(bodies.map(one));
    const reason = [...run.seen.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? run.stop;
    return { results, reason };
  }

  return {
    blocked() {
      if (keyMissing()) { tell('stop', 'auth', 'missing-credentials'); return 'missing-credentials'; }
      if (stopped) return stopped;
      return restingUntil > now() ? `${restingReason}; resting` : null;
    },
    /** { results: [{ value, reason }], scored, reason }: nothing scored is a rest, unless the session has stopped. */
    async fanOut(bodies, validate) {
      const { results, reason } = await score(bodies, validate);
      const scored = results.filter((r) => r.value !== null).length;
      if (!scored && !stopped) { restingUntil = now() + cooldownMs; restingReason = reason; }
      if (stopped) tell('stop', stateOf(stopped, stopText), stopped);
      else if (!scored) tell('cooldown', 'cooldown', reason ?? 'unscored', { restMs: cooldownMs });
      else tell('ok', 'ok', null);
      return { results, scored, reason: stopped ?? reason ?? 'unscored' };
    },
    /** One request, one attempt: { state, cause, snapshot, detail, input_tokens } (input_tokens null when unreported). */
    async probe(body, validate) {
      if (keyMissing()) return { state: 'auth', cause: 'missing-credentials', snapshot: null };
      let out;
      try { out = await send(body); } catch (error) { return { state: stateOf(error.code), cause: error.code, snapshot: null, detail: error.message }; }
      if (out.status !== 200) {
        const cause = out.status === 401 || out.status === 403 ? 'unauthorized' : out.status === 429 ? 'rate-limited' : out.status === 529 ? 'overloaded'
          : out.status >= 400 && out.status < 500 ? `rejected-${out.status}` : `http-${out.status}`;
        return { state: stateOf(cause, out.text), cause, snapshot: null };
      }
      let parsed = null, input_tokens = null;
      try {
        parsed = JSON.parse(out.text);
        input_tokens = billed(parsed);
        validate(parsed);
        return { state: 'ok', cause: null, snapshot: snapshotOf(parsed), input_tokens };
      } catch (error) {
        const code = error instanceof SystemOneError ? error.code : 'malformed-response';
        return { state: stateOf(code), cause: code, snapshot: snapshotOf(parsed), input_tokens };
      }
    },
    redact,
  };
}
