// codex-client.mjs: an Orbit-owned `codex app-server` client for one managed turn (docs/MORSE.md, "Codex"): initialize,
// start a thread in the worktree, start a turn with the brief, and pass every server message through Morse's bridge
// (lib/morse/codex.mjs), sending decided answers back while their requests are pending. Built to the protocol recorded
// on codex-cli 0.169.0 (docs/research/morse-codex-app-server.md): newline-delimited JSON over stdio, the model as
// thread/start.model, the effort as thread/start.config.model_reasoning_effort, and the Default-mode user-input tool only
// with the per-thread feature that build was observed honouring. The turn ending and the process ending are two events:
// the turn's status is the run's outcome, and the result is returned only once the child has exited, so a caller never
// releases a worktree a live app-server still holds. A managed session (runManagedSession) keeps the thread past its
// first turn: at each turn boundary the session's unread Morse messages become a new turn on the same thread, a
// replacement child resumes the thread by id (thread/resume) for a session whose child has exited, and a transfer naming
// the session as owner is paused by this launcher and released on its behalf (docs/MORSE.md, "Transfers").
// Spec: tests/morse-codex.test.mjs, tests/morse-transfer.test.mjs, tests/dispatch-headless.test.mjs.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { adoptReservation, enrolledLockId } from '../../plugin/lib/worktree-owner.mjs';
import { authenticate, markMessagesDelivered, unreadFor } from './broker.mjs';
import { capability } from './capabilities.mjs';
import { messagesText } from './claude.mjs';
import { codexBridge } from './codex.mjs';
import { load } from './store.mjs';
import { pauseFailed, releaseTransfer, writersIn } from './transfer.mjs';

/** The per-thread feature that lets Default mode call request_user_input (under development in 0.169.0's feature list). */
export const USER_INPUT_FEATURE = 'features.default_mode_request_user_input';
/** The client builds whose Default mode the research note observed asking with that feature per thread. */
export const USER_INPUT_BUILDS = Object.freeze(['0.169.0']);

/** Whether `version` (`codex --version`'s output, e.g. "codex-cli 0.169.0") is a build on that list. */
export const userInputBuild = (version) => typeof version === 'string'
  && USER_INPUT_BUILDS.some((b) => new RegExp(`(?:^|\\s)${b.replaceAll('.', '\\.')}$`).test(version.trim()));

/**
 * Whether a thread for client `version` may opt into the feature: { supported, reason }. A listed build may, and so
 * may one a capture probe (`orbit morse probe codex capture`, lib/morse/capabilities.mjs) recorded in `probes` for
 * exactly that version; any other build asks with `orbit morse ask`, and `reason` says why.
 */
export function userInputGate(version, probes = []) {
  const shown = typeof version === 'string' && version.trim() ? version.trim() : '(version unknown)';
  if (userInputBuild(version)) return { supported: true, reason: `codex ${shown} is a build Default-mode questions were observed on (${USER_INPUT_BUILDS.join(', ')})` };
  const capture = capability('codex', 'app-server', 'capture', { version: typeof version === 'string' ? version : null, probes });
  if (capture.supported) return { supported: true, reason: `a capture probe recorded Default-mode questions on codex ${shown}` };
  return { supported: false, reason: `codex ${shown} is not a build Default-mode questions were observed on (${USER_INPUT_BUILDS.join(', ')}) and no capture probe is recorded for it (orbit morse probe codex capture): the session asks with orbit morse ask` };
}

// A `-c key=value` value, as the TOML Codex reads it: a boolean, an integer, a quoted string or an inline table of those.
const SCALAR = /^(?:true|false|-?\d+|"(?:[^"\\]|\\.)*")$/;
const scalar = (s) => (s === 'true' || s === 'false' ? s === 'true' : s.startsWith('"') ? JSON.parse(s) : Number(s));
function tomlValue(text) {
  const s = String(text).trim();
  if (SCALAR.test(s)) return scalar(s);
  const table = s.match(/^\{(.*)\}$/)?.[1];
  if (table !== undefined) {
    const out = {};
    const rest = table.replace(/\s*([\w-]+)\s*=\s*("(?:[^"\\]|\\.)*"|true|false|-?\d+)\s*(?:,|$)/g, (_, k, v) => { out[k] = scalar(v); return ''; });
    if (!rest.trim()) return out;
  }
  throw new Error(`cannot carry the config value ${s} to app-server`);
}

/**
 * The model mapping (kept here, outside lib/router/): an exec launch's words (the operator's flags, then the Router
 * adapter's arguments, as `codex exec` would read them) as app-server thread settings: { model, effort, approvalPolicy,
 * sandbox, config }. `-m` is the model, `-c model_reasoning_effort=...` the effort, every other `-c` a per-thread config
 * entry, and yolo's bypass is approval `never` with a full-access sandbox. A word with no app-server form throws, so the
 * launch refuses before it starts rather than dropping it.
 */
export function appServerSettings(words = []) {
  const out = { model: null, effort: null, approvalPolicy: 'on-request', sandbox: 'workspace-write', config: {} };
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w === '--dangerously-bypass-approvals-and-sandbox') { out.approvalPolicy = 'never'; out.sandbox = 'danger-full-access'; }
    else if (w === '-m' || w === '--model') out.model = words[++i] ?? null;
    else if (w.startsWith('--model=')) out.model = w.slice(8);
    else if (w === '-c' || w === '--config') {
      const pair = String(words[++i] ?? ''), at = pair.indexOf('=');
      if (at < 1) throw new Error(`-c ${pair}: not key=value`);
      const key = pair.slice(0, at), value = tomlValue(pair.slice(at + 1));
      if (key === 'model_reasoning_effort') out.effort = value; else out.config[key] = value;
    } else throw new Error(`${w} has no app-server form: under morse.codex app-server a headless Codex launch takes -m, -c and yolo's bypass only`);
  }
  return out;
}

/** thread/start's params: the model at the top, the effort and the user-input feature in the thread's own config. */
export function threadStartParams({ cwd, model = null, effort = null, approvalPolicy = 'on-request', sandbox = 'workspace-write', config = {}, userInput = false }) {
  const all = { ...config, ...(effort ? { model_reasoning_effort: effort } : {}), ...(userInput ? { [USER_INPUT_FEATURE]: true } : {}) };
  return { cwd, approvalPolicy, sandbox, serviceName: 'orbit_morse', ...(model ? { model } : {}), ...(Object.keys(all).length ? { config: all } : {}) };
}

/**
 * Run one turn: resolves { status, error, thread, turn, final, observed, exit } once the app-server has exited. `status`
 * is the turn's own (completed, interrupted, failed), 'failed' when the process or a call failed first, 'unstarted' when
 * it ended before a turn began. `final` is the last agent message, `observed` what thread/start reported applying
 * ({ model, effort, provider }), `exit` the child's { code, signal }. `codex` is the binary (a test passes a fixture
 * server), `stderr` where its stderr goes (a file descriptor), `cwd` the worktree, `brief` the turn's input, `pumpMs` how often decided answers are sent, `onMessage` sees
 * every server line, `onThread` gets the thread id as soon as it is known (a caller keeps it for messaging and resume),
 * `note` each thing the bridge declines. An aborted `signal` interrupts the turn (turn/interrupt), and
 * stops the process if no completion comes within `graceMs`; after the turn ends stdin closes and SIGTERM follows, then
 * SIGKILL after `graceMs`.
 */
export const runManagedTurn = (options) => runManagedSession({ ...options, deliver: false, main: null, adopt: false, idleMs: 0 });

const within = (promise, ms, why) => Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error(why)), ms).unref())]);

/**
 * Run a managed session: the brief's turn (none for a wake), then, at each turn boundary, the session's unread Morse
 * messages as one new turn on the same thread, and a transfer that names it as owner paused and released on its behalf.
 * Resolves once the app-server has exited, with runManagedTurn's result for the last turn plus `turns` ([{ id, kind:
 * brief | messages, messages, status, final }]) and `transfer` (the ticket the launcher released or tried to, or null).
 * `status` is also 'released' when a transfer took the worktree, and 'idle' for a wake with nothing to deliver.
 *
 * - `thread`: resume this thread (thread/resume, same Codex state and cwd) instead of starting one: a replacement child
 *   for a session whose earlier child has exited. A fresh thread/start would lose the conversation.
 * - `deliver`: messages wait for a turn boundary (a turn completed, none running), go in one turn whose text stamps each
 *   message's sender and id (messagesText), and are marked delivered only once turn/start succeeded; a failed turn/start
 *   leaves them pending. Turns are serialized: the next starts only after the matching turn/completed.
 * - `idleMs`: how long an idle boundary keeps the connection for a message before the session ends (0: it ends at once).
 * - `main`: the project's main checkout; with it, a pausing transfer whose predecessor is this session is paused: a
 *   running turn gets turn/interrupt, whose acknowledgement and matching turn/completed (status interrupted, in either
 *   order) are both required; then stdin closes and SIGTERM follows, with no SIGKILL, and the child's exit is awaited.
 *   Only then is the transfer released (lib/morse/transfer.mjs releaseTransfer), with the same writer check as any
 *   release (`writers`) and this proof as its evidence. A step that fails within `graceMs` is recorded on the ticket
 *   (pauseFailed), the lock stays the session's, and the session ends interrupted.
 * - `adopt`: move the worktree's Codex launch reservation to the session's enrolled lock (adoptReservation) first.
 */
export function runManagedSession({ dir, credential, cwd, brief = null, thread: resume = null, model = null, effort = null, approvalPolicy = 'on-request', sandbox = 'workspace-write', config = {}, userInput = false,
  codex = 'codex', args = ['app-server'], env = process.env, stderr = 'inherit', home = env.HOME, pumpMs = 1000, graceMs = 2000, version = '0', signal = null, onMessage = () => {}, onThread = () => {}, note = () => {},
  deliver = true, idleMs = 0, main = null, adopt = false, writers = writersIn }) {
  return new Promise((resolveRun) => {
    let me = null;
    try { me = authenticate(load(dir).state, credential); } catch { /* an unenrolled connection delivers nothing and hands nothing over */ }
    if (adopt && me) {
      const held = adoptReservation(cwd, enrolledLockId(me.provider, me.native));
      if (!held.ok) note(`the worktree stays as it was locked: ${held.message}`);
    }
    const child = spawn(codex, args, { cwd, env, stdio: ['pipe', 'pipe', stderr] });
    // A child that exits at once leaves a write in flight to fail with EPIPE: its exit, not that error, ends the run.
    child.stdin.on('error', () => {});
    const write = (m) => { if (child.stdin.writable) child.stdin.write(`${JSON.stringify(m)}\n`); else throw new Error('the app-server closed its input'); };
    const bridge = codexBridge({ dir, credential, reply: write, home, note });
    const waiting = new Map(), turns = [], offered = new Set(), tried = new Set();
    let next = 0, thread = null, turn = null, outcome = null, last = null, final = null, observed = null, stopping = false, killer = null, exited = null, finished = false;
    let starting = false, pausing = false, idleSince = null, turnEnded = null, exitSeen = null, transfer = null;
    // A completion that arrives before turn/start's response is handled (both in one read) waits here for its turn id.
    const early = new Map();
    const call = (method, params) => new Promise((res, rej) => { const id = ++next; waiting.set(id, { res, rej }); write({ method, id, params }); });
    // The process ends only through here: stdin closes, SIGTERM, then SIGKILL if it outlives the grace (never while a
    // pause waits to see it exit by itself).
    const stop = ({ kill = true } = {}) => {
      if (exited) return;
      if (stopping) { if (kill && !killer) killer = setTimeout(() => { try { child.kill('SIGKILL'); } catch { /* gone */ } }, 0); return; }
      stopping = true;
      clearInterval(timer);
      try { child.stdin.end(); } catch { /* already closed */ }
      try { child.kill('SIGTERM'); } catch { /* gone */ }
      if (kill) killer = setTimeout(() => { try { child.kill('SIGKILL'); } catch { /* gone */ } }, graceMs);
    };
    const end = (out) => { outcome ??= out; stop(); };
    const finish = () => {
      if (finished || !exited) return;
      finished = true;
      const status = outcome?.status ?? (turns.length ? 'failed' : 'unstarted');
      resolveRun({ status, error: outcome ? outcome.error ?? null : `app-server exited ${exited.code ?? exited.signal}`, thread, turn: turns.at(-1)?.id ?? null, final, observed, exit: exited, turns, transfer });
    };
    const timer = setInterval(tick, pumpMs);
    function tick() {
      try { bridge.pump(); } catch (e) { end({ status: 'failed', error: e.message }); return; }
      if (pausing || outcome || stopping) return;
      try {
        if (turn === null) boundary();
        else { const t = pendingTransfer(); if (t) pause(t); }
      } catch (e) { end({ status: 'failed', error: e.message }); }
    }
    const done = (exit) => {
      if (exited) return;
      exited = exit;
      clearInterval(timer); clearTimeout(killer);
      signal?.removeEventListener?.('abort', abort);
      bridge.close(outcome ? 'the turn ended before an answer' : 'the app-server exited before an answer');
      exitSeen?.(exit);
      if (!pausing) finish();
    };
    child.on('error', (e) => { outcome ??= { status: 'failed', error: e.message }; if (!child.pid) done({ code: null, signal: null }); else stop(); });
    child.on('exit', (code, sig) => done({ code, signal: sig }));

    function pendingTransfer() {
      if (!main || !me) return null;
      return Object.values(load(dir).state.transfers).find((t) => t.state === 'pausing' && t.predecessor === me.id && !tried.has(t.id)) ?? null;
    }
    function completed(t) {
      const said = (t.items ?? []).filter((i) => i?.type === 'agentMessage' && typeof i.text === 'string').at(-1);
      if (said) final = said.text;
      const rec = turns.find((r) => r.id === t.id);
      if (rec) { rec.status = t.status ?? 'completed'; if (said) rec.final = said.text; }
      turn = null;
      last = { status: t.status ?? 'completed', error: t.error?.message ?? null };
      if (turnEnded) { const seen = turnEnded; turnEnded = null; seen(last.status); return; }
      if (last.status !== 'completed') { end(last); return; }
      boundary();
    }
    // A turn boundary: none running or starting. A transfer comes first, then the unread messages; else the session idles.
    function boundary() {
      if (outcome || stopping || pausing || starting || turn !== null || thread === null) return;
      if (signal?.aborted) { end(last ?? { status: 'interrupted', error: 'stopped before the turn started' }); return; }
      const t = pendingTransfer();
      if (t) { pause(t); return; }
      const unread = deliver && me ? unreadFor(load(dir).state, me.id).filter((m) => !offered.has(m.id)) : [];
      if (unread.length) { startTurn('messages', messagesText(unread), unread.map((m) => m.id)); return; }
      idleSince ??= Date.now();
      if (Date.now() - idleSince >= idleMs) end(last ?? { status: 'idle', error: null });
    }
    async function startTurn(kind, text, messages = []) {
      starting = true; idleSince = null;
      for (const m of messages) offered.add(m);
      try {
        const id = (await call('turn/start', { threadId: thread, input: [{ type: 'text', text }] })).turn.id;
        starting = false;
        turn = id;
        turns.push({ id, kind, messages, status: 'inProgress', final: null });
        // Delivered once turn/start accepted them, and not before: RPC acceptance is delivery, not proof they were applied.
        if (messages.length) { try { markMessagesDelivered(dir, messages, 'codex-app-server'); } catch (e) { note(`messages sent in ${id} but not marked delivered: ${e.message}`); } }
        if (early.has(id)) { completed(early.get(id)); return; }
        if (signal?.aborted || outcome || stopping) abort();
      } catch (e) {
        starting = false;
        for (const m of messages) offered.delete(m);   // not delivered: pending for the next boundary or connection
        end({ status: 'failed', error: e.message });
      }
    }
    function abort() {
      if (outcome || stopping || pausing) return;
      if (turn === null) { end(last ?? { status: 'interrupted', error: 'stopped before the turn started' }); return; }
      try { write({ method: 'turn/interrupt', id: ++next, params: { threadId: thread, turnId: turn } }); } catch { stop(); return; }
      setTimeout(() => end({ status: 'interrupted', error: 'no completion after turn/interrupt' }), graceMs).unref();
    }
    async function pause(t) {
      pausing = true; tried.add(t.id);
      const proof = { by: 'launcher', boundary: turn === null ? 'idle' : 'interrupted', turn, interrupt: null, turn_status: null, child_exit: null };
      const fail = (reason) => {
        try { transfer = pauseFailed(dir, { credential, ticket: t.id, reason }); } catch (e) { note(`transfer ${t.id}: ${e.message}`); }
        note(`transfer ${t.id} not released: ${reason}`);
        pausing = false;
        outcome ??= { status: 'interrupted', error: `paused for transfer ${t.id}, not released: ${reason}` };
        if (exited) finish(); else stop();
      };
      if (turn !== null) {
        const ended = new Promise((res) => { turnEnded = res; });
        try { await within(call('turn/interrupt', { threadId: thread, turnId: turn }), graceMs, 'no response to turn/interrupt'); }
        catch (e) { return fail(`turn/interrupt was not acknowledged: ${e.message}`); }
        proof.interrupt = 'acknowledged';
        try { proof.turn_status = await within(ended, graceMs, 'no turn/completed after turn/interrupt'); } catch (e) { return fail(e.message); }
        if (proof.turn_status !== 'interrupted') return fail(`the turn ended ${proof.turn_status}, not interrupted`);
      }
      const exit = exited ?? await new Promise((res) => {
        exitSeen = res;
        stop({ kill: false });
        setTimeout(() => res(null), graceMs).unref();
      });
      if (!exit) return fail(`the app-server child (pid ${child.pid}) did not exit after SIGTERM`);
      proof.child_exit = exit;
      try {
        transfer = releaseTransfer(dir, { credential, ticket: t.id, main, writers, pause: proof });
        outcome ??= transfer.state === 'assigned' ? { status: 'released', error: null } : { status: 'interrupted', error: `paused for transfer ${t.id}, not released: ${transfer.reason}` };
      } catch (e) { outcome ??= { status: 'interrupted', error: `paused for transfer ${t.id}, not released: ${e.message}` }; }
      pausing = false;
      finish();
    }
    if (signal?.aborted) queueMicrotask(abort); else signal?.addEventListener?.('abort', abort, { once: true });
    createInterface({ input: child.stdout }).on('line', (line) => {
      let m;
      try { m = JSON.parse(line); } catch { return; }
      try { onMessage(m); } catch { /* a log that fails to write does not end the turn */ }
      if (m.id !== undefined && !m.method && waiting.has(m.id)) {
        const w = waiting.get(m.id); waiting.delete(m.id);
        if (m.error) w.rej(new Error(m.error.message ?? JSON.stringify(m.error))); else w.res(m.result);
        return;
      }
      const item = m.method === 'item/completed' ? m.params?.item : null;
      if (item?.type === 'agentMessage' && typeof item.text === 'string') {
        final = item.text;
        const rec = turns.find((r) => r.id === m.params?.turnId);
        if (rec) rec.final = item.text;
      }
      try { bridge.onMessage(m); bridge.pump(); } catch (e) { end({ status: 'failed', error: e.message }); return; }
      if (m.method === 'turn/completed' && m.params?.turn?.id !== undefined) {
        if (turn === null) early.set(m.params.turn.id, m.params.turn); else if (m.params.turn.id === turn) completed(m.params.turn);
      }
    });
    (async () => {
      try {
        await call('initialize', { clientInfo: { name: 'orbit_morse', title: 'Orbit Morse', version } });
        write({ method: 'initialized', params: {} });
        const started = resume ? await call('thread/resume', { threadId: resume }) : await call('thread/start', threadStartParams({ cwd, model, effort, approvalPolicy, sandbox, config, userInput }));
        if (resume && started.thread?.id !== resume) throw new Error(`thread/resume answered thread ${started.thread?.id}, not ${resume}`);
        thread = started.thread.id;
        observed = { model: started.model ?? started.thread.model ?? null, effort: started.reasoningEffort ?? started.thread.reasoningEffort ?? null, provider: started.modelProvider ?? started.thread.modelProvider ?? null };
        try { onThread(thread, observed); } catch { /* a record that fails to write does not end the turn */ }
        if (outcome || stopping) return;
        if (brief !== null) await startTurn('brief', brief); else boundary();
      } catch (e) { end({ status: 'failed', error: e.message }); }
    })();
  });
}
