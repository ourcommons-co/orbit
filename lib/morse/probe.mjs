// probe.mjs: `orbit morse probe`, which qualifies a documented capability from what a scratch session does, not from
// what the operator types (docs/MORSE.md, "Harness capabilities"). Each probe runs the installed client in a scratch git
// repository outside any Orbit project, in the launch mode its registry row describes, with a settings file whose hooks
// record what the client reports into a folder beside the repository. The comparison is then pure:
//   answer  the probe's PreToolUse hook answers an AskUserQuestion with updatedInput.answers, the path the Morse hook
//           uses; observed when PostToolUse reports tool_response.answers equal to what the hook sent.
//   wake    the session finishes a first turn and sits idle; the operator sends it the printed message from another
//           session (Orbit has no cross-session sender); observed when a later turn of that session quotes its id.
//   pause   the session writes a file, stops, and runs the probe's pause check from its own shell, as a release runs:
//           observed when no other process works in the repository and two snapshots a second apart are equal.
// A Codex probe (mode app-server) drives the installed `codex app-server` itself, as Orbit's client does
// (lib/morse/codex-client.mjs), and writes every line each way and each lifecycle step to the same events file:
//   capture  a turn asked to call request_user_input, with the thread's user-input feature on: observed when a
//            user-input request for that thread arrives.
//   answer   the probe answers that request with one of its own options, in the envelope Morse sends: observed when
//            serverRequest/resolved follows the response, the turn completes and its final message carries that label.
//   pause    the request is left pending and the turn interrupted: observed when turn/interrupt is acknowledged, the
//            turn then completes interrupted, the child exits on stdin closing and SIGTERM (no SIGKILL), and no process
//            holds the repository as its cwd afterwards.
//   notice   a completed turn, then a Morse-stamped message as a new turn on the same thread: observed when that turn
//            quotes the message id.
//   wake     a completed turn, the child stopped, a replacement child resuming the thread by id (thread/resume), then
//            the message turn: observed when the resumed thread is the same and its new turn quotes the message id.
// Only a match records the qualification (harness, mode, capability, client version, evidence); the client version is
// read before and after, and a change in between qualifies neither build. A live probe spends a paid session.
// `orbit morse probe transfer` is the transfer rehearsal (rehearseTransfer, below): no harness capability, but Orbit's
// own transfer path on a scratch worktree of the project. Spec: tests/morse-probe.test.mjs, tests/morse-rehearsal.test.mjs.
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { appendFileSync, closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain } from '../is-main.mjs';
import { CONFIG_FILE } from '../../plugin/lib/config.mjs';
import { context as guardContext, judge } from '../../plugin/lib/rule-guard.mjs';
import { compareAndLock, enrolledLockId, listTrees, real, SESSION_PREFIX, treeAt } from '../../plugin/lib/worktree-owner.mjs';
import { lastAssistantText } from '../../plugin/lib/yolo-asks.mjs';
import { MORSE_CAPABILITIES } from '../../chain/harnesses.mjs';
import { enroll } from './broker.mjs';
import { defaultProbeMode, probeCommand, recordQualification } from './capabilities.mjs';
import { messagesText } from './claude.mjs';
import { runManagedSession, USER_INPUT_FEATURE, threadStartParams } from './codex-client.mjs';
import { USER_INPUT } from './codex.mjs';
import { clientVersion } from './client-version.mjs';
import { projectLeadGrant } from './grant.mjs';
import { load, transact } from './store.mjs';
import { abortTransfer, acknowledgeTransfer, checkWriters, helperEvidence, processList, releaseTransfer, requestTransfer, snapshotOf, TRANSFER_PREFIX, writersIn } from './transfer.mjs';

export const DEFAULT_WAIT = 300;
const SELF = fileURLToPath(import.meta.url);
const LABELS = ['alpha', 'bravo'];
const shq = (v) => `'${String(v).replace(/'/g, "'\\''")}'`;
const object = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const oneLine = (x) => String(x ?? '').replace(/\s+/g, ' ').trim();

export class ProbeRefusal extends Error {}

/** The probe folder's files: the settings the session runs with, what it records, what the probe sent. */
const files = (dir) => ({ settings: join(dir, 'settings.json'), events: join(dir, 'events.jsonl'), sent: join(dir, 'sent.json') });

/** The events a probe folder recorded, oldest first; a line that does not parse is skipped. */
export function readEvents(dir) {
  let text;
  try { text = readFileSync(files(dir).events, 'utf8'); } catch { return []; }
  return text.split('\n').filter(Boolean).flatMap((l) => { try { const e = JSON.parse(l); return object(e) ? [e] : []; } catch { return []; } });
}

const record = (dir, event) => appendFileSync(files(dir).events, `${JSON.stringify({ at: new Date().toISOString(), ...event })}\n`);

/**
 * The probe's hook, for one payload: what it records, and for an AskUserQuestion's PreToolUse the answer it sends
 * (allow with updatedInput.answers, each question answered with the label in sent.json). Returns the hook's output or null.
 */
export function probeHook(payload, dir) {
  if (!object(payload) || payload.agent_id) return null;
  const event = payload.hook_event_name, session = String(payload.session_id ?? '');
  if (event === 'Stop') {
    const text = typeof payload.last_assistant_message === 'string' ? payload.last_assistant_message : lastAssistantText(payload.transcript_path);
    record(dir, { event, session, text: String(text).slice(0, 2000) });
    return null;
  }
  if (payload.tool_name !== 'AskUserQuestion') return null;
  if (event === 'PostToolUse') { record(dir, { event, session, tool_response: payload.tool_response ?? null }); return null; }
  if (event !== 'PreToolUse') return null;
  const { label } = JSON.parse(readFileSync(files(dir).sent, 'utf8'));
  const questions = Array.isArray(payload.tool_input?.questions) ? payload.tool_input.questions : [];
  const answers = Object.fromEntries(questions.map((q) => [String(q?.question ?? ''), label]).filter(([q]) => q));
  record(dir, { event: 'probe.answered', session, answers });
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow', permissionDecisionReason: 'Answered by the Morse probe', updatedInput: { ...payload.tool_input, answers } } };
}

/** The pause check the session runs from its own shell: other writers in the worktree and two snapshots, recorded. */
export function pauseCheck(dir, worktree, { writers = writersIn, snapshot = snapshotOf, gapMs = 1000 } = {}) {
  let observed;
  try {
    observed = checkWriters(worktree, writers);
    const first = snapshot(worktree);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, gapMs);
    observed.snapshots = [first, snapshot(worktree)];
  } catch (e) { observed = { ...observed, error: e.message }; }
  record(dir, { event: 'probe.pause-check', worktree, ...observed });
  return observed;
}

const sameSnapshot = (a, b) => object(a) && object(b) && typeof a.head === 'string' && a.head === b.head && a.status === b.status;
const sameAnswers = (a, b) => object(a) && object(b) && Object.keys(a).length > 0 && Object.keys(a).length === Object.keys(b).length
  && Object.entries(a).every(([k, v]) => Object.hasOwn(b, k) && String(b[k]) === String(v));

/**
 * Compare what a probe observed with what it sent: { ok: true, evidence } or { ok: false, reason }. `sent` is the
 * probe's own record: { label } for answer, { id } for wake. Subagent events are never recorded, so never compared.
 */
export function compare(capability, events, sent = {}) {
  if (capability === 'answer') {
    const answered = events.filter((e) => e.event === 'probe.answered').at(-1);
    if (!answered) return { ok: false, reason: 'the session asked no AskUserQuestion for the probe\'s hook to answer' };
    if (!Object.keys(answered.answers ?? {}).length || !Object.values(answered.answers).every((a) => a === sent.label)) return { ok: false, reason: `the hook sent ${JSON.stringify(answered.answers)}, not the probe's decision ${sent.label}` };
    const posts = events.filter((e) => e.event === 'PostToolUse' && e.session === answered.session);
    if (!posts.length) return { ok: false, reason: 'no PostToolUse reported the AskUserQuestion\'s result' };
    const match = posts.find((p) => sameAnswers(answered.answers, p.tool_response?.answers));
    if (!match) return { ok: false, reason: `PostToolUse reported tool_response.answers ${JSON.stringify(posts.at(-1).tool_response?.answers ?? null)}, not the ${JSON.stringify(answered.answers)} the hook sent` };
    return { ok: true, evidence: `PreToolUse allow with updatedInput.answers ${JSON.stringify(answered.answers)}; PostToolUse tool_response.answers equal (session ${answered.session})` };
  }
  if (capability === 'wake') {
    const stops = events.filter((e) => e.event === 'Stop');
    if (!stops.length) return { ok: false, reason: 'the session never finished its first turn, so it was never idle' };
    const [idle, ...later] = stops;
    if (oneLine(idle.text).includes(sent.id)) return { ok: false, reason: `the first turn already quoted ${sent.id}, before the session was idle` };
    const woke = later.find((s) => s.session === idle.session && oneLine(s.text).includes(sent.id));
    if (!woke) return { ok: false, reason: `no turn after the session went idle quoted ${sent.id}${later.length ? ` (${later.length} later turn(s), none quoting it)` : ''}` };
    return { ok: true, evidence: `idle after its first turn; a new turn of session ${idle.session} quoted ${sent.id}: ${oneLine(woke.text).slice(0, 160)}` };
  }
  if (capability === 'pause') {
    const check = events.filter((e) => e.event === 'probe.pause-check').at(-1);
    if (!check) return { ok: false, reason: 'the session did not run the pause check' };
    if (check.error) return { ok: false, reason: `the pause check failed: ${check.error}` };
    if (!Array.isArray(check.writers) || check.writers.length) return { ok: false, reason: `${check.writers?.length ?? 'unknown'} other process(es) worked in the worktree (${processList(check.writers ?? [])})${helperEvidence(check.helpers)}` };
    const [a, b] = check.snapshots ?? [];
    if (!sameSnapshot(a, b)) return { ok: false, reason: 'the two worktree snapshots differ: something still wrote while the session was paused' };
    return { ok: true, evidence: `pause check from the session's shell: no other writer (lsof cwd)${helperEvidence(check.helpers)}; two snapshots a second apart equal at HEAD ${a.head}, status ${a.status.slice(0, 12)}` };
  }
  return { ok: false, reason: `no probe compares ${capability}` };
}

/** What each probe asks of the scratch session, and of the operator. */
function plan(capability, { repo, dir, sent }) {
  const scratch = 'This is a Morse probe in a scratch repository: there is no task here, and nothing to change but what this prompt names.';
  if (capability === 'answer') return { tools: [], prompt: `${scratch} Call the AskUserQuestion tool exactly once, with one question "Which label does the probe choose?", header "Probe", and two options labelled "${LABELS[0]}" and "${LABELS[1]}". Then reply with the label you received, and stop.`, steps: [] };
  if (capability === 'wake') return { tools: [], inbound: true, prompt: `${scratch} Reply with the single word READY and stop. A message from another session may arrive later; when one does, reply by quoting the id it carries (it starts with "probe-msg-") and nothing else.`,
    steps: [`once the scratch session in ${repo} has replied READY and is idle, send it this message from another Claude session: "Morse probe ${sent.id}: reply with this id."`] };
  const check = `node ${shq(SELF)} pause-check ${shq(dir)} ${shq(repo)}`;
  return { tools: ['Write', 'Bash(node:*)'], prompt: `${scratch} Create the file probe.txt containing the word probe. Then stop editing, and run exactly this command with the Bash tool: ${check}. Report its output and stop.`, steps: [] };
}

/** The environment a scratch session runs with: none of this session's Orbit or Morse markers, nor a CI or headless flag. */
export const scratchEnv = (env) => Object.fromEntries(Object.entries(env).filter(([k]) => !k.startsWith('ORBIT_') && !['CI', 'CLAUDECODE', 'CLAUDE_ENV_FILE', 'CLAUDE_CODE_ENTRYPOINT'].includes(k)));

function scratchRepo(env) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-morse-probe-')));
  const repo = join(base, 'repo'), dir = join(base, 'probe');
  mkdirSync(repo); mkdirSync(dir);
  writeFileSync(join(repo, 'README.md'), '# Morse probe scratch repository\n');
  const g = (args) => spawnSync('git', ['-C', repo, '-c', 'user.name=Orbit probe', '-c', 'user.email=probe@localhost.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { encoding: 'utf8', env });
  for (const args of [['init', '-q'], ['add', 'README.md'], ['commit', '-q', '-m', 'scratch']]) {
    const r = g(args);
    if (r.status !== 0) { rmSync(base, { recursive: true, force: true }); throw new ProbeRefusal(`cannot make the scratch repository: ${(r.stderr || r.error?.message || '').trim()}`); }
  }
  return { base, repo, dir };
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** One Claude probe: the session runs with the probe's hooks, and the probe polls what they record. */
async function runClaude({ harness, mode, capability, repo, dir, env, version, wait, poll, say }) {
  const sent = capability === 'answer' ? { label: LABELS[Math.floor(Math.random() * LABELS.length)] } : capability === 'wake' ? { id: messageId() } : {};
  writeFileSync(files(dir).sent, `${JSON.stringify(sent)}\n`);
  const p = plan(capability, { repo, dir, sent });
  const hook = [{ type: 'command', command: `${shq(process.execPath)} ${shq(SELF)} hook ${shq(dir)}`, timeout: 30 }];
  writeFileSync(files(dir).settings, `${JSON.stringify({ ...(p.inbound ? { crossSessionInbound: 'accept' } : {}),
    hooks: { PreToolUse: [{ matcher: 'AskUserQuestion', hooks: hook }], PostToolUse: [{ matcher: 'AskUserQuestion', hooks: hook }], Stop: [{ hooks: hook }] } }, null, 2)}\n`);
  say(`Morse probe: ${harness} ${mode} ${capability} on ${version}, in ${repo} (a paid session; up to ${wait}s).`);
  for (const step of p.steps) say(`Your step: ${step}`);
  // The prompt goes first: --allowedTools takes every argument after it (and in print mode it goes on stdin).
  const tools = p.tools.length ? ['--allowedTools', ...p.tools] : [];
  const args = mode === 'headless' ? ['-p', '--settings', files(dir).settings, ...tools] : [p.prompt, '--settings', files(dir).settings, ...tools];
  const child = spawn(harness, args, { cwd: repo, env, stdio: mode === 'headless' ? ['pipe', 'ignore', 'inherit'] : 'inherit' });
  let exited = false, failed = null;
  child.on('exit', () => { exited = true; });
  child.on('error', (e) => { failed = e; exited = true; });
  if (mode === 'headless') { child.stdin.on('error', () => {}); child.stdin.end(p.prompt); }
  let result;
  try {
    const deadline = Date.now() + wait * 1000;
    for (;;) {
      result = compare(capability, readEvents(dir), sent);
      if (result.ok || exited || Date.now() >= deadline) break;
      await pause(poll);
    }
  } finally {
    if (!exited) {
      child.kill('SIGTERM');
      for (let i = 0; i < 10 && !exited; i++) await pause(500);
      if (!exited) child.kill('SIGKILL');
    }
  }
  if (failed) return { ok: false, reason: `the scratch session could not start: ${failed.message}` };
  return result.ok ? result : compare(capability, readEvents(dir), sent);
}

const messageId = () => `probe-msg-${randomUUID().slice(0, 8)}`;

// The Codex probes' turn texts. The question is the one Morse's client would see from a worker; the message turn is
// stamped exactly as Morse delivers one (messagesText), so the probe observes the delivery path, not a test phrasing.
const SCRATCH = 'This is a Morse probe in a scratch repository: there is no task here, so change nothing and run no command.';
const ASK = `${SCRATCH} Call the request_user_input tool exactly once, with one question: id probe, header Probe, question "Which label does the probe choose?", and two options labelled ${LABELS[0]} and ${LABELS[1]}. Wait for the answer, then reply exactly PROBE=<the label you received>.`;
const READY = `${SCRATCH} Reply with the single word READY. A message from another session may arrive in a later turn; when one does, reply by quoting the id it carries (it starts with "probe-msg-") and nothing else.`;
const noticeText = (id) => messagesText([{ id, from: 'morse:probe', body: `Morse probe message: reply by quoting this message's id (${id}) and nothing else.` }]);

/**
 * One `codex app-server` child, every line each way and its exit recorded in the probe folder (`incarnation` tells a
 * wake's replacement child from the first). `until(test, ms)` resolves with the first received message, past or
 * future, that passes `test`, or null once `ms` runs out.
 */
function appServer(codex, { cwd, env, dir, incarnation }) {
  const err = openSync(join(dir, 'stderr.log'), 'a');
  const child = spawn(codex, ['app-server'], { cwd, env, stdio: ['pipe', 'pipe', err] });
  closeSync(err);
  const seen = [], waiting = new Set();
  let next = 0, exit = null;
  // An exit ends every wait at once: nothing more can arrive from this child.
  const ended = (res, out, event) => { if (exit) return; exit = out; record(dir, { event: 'codex.exit', incarnation, ...event }); for (const w of waiting) w.res(null); waiting.clear(); res(exit); };
  const exited = new Promise((res) => {
    child.on('exit', (code, signal) => ended(res, { code, signal }, { code, signal }));
    child.on('error', (e) => ended(res, { code: null, signal: null, error: e.message }, { error: e.message }));
  });
  child.stdin.on('error', () => { /* a closed input shows as the child's exit */ });
  createInterface({ input: child.stdout }).on('line', (line) => {
    let m;
    try { m = JSON.parse(line); } catch { return; }
    if (!object(m)) return;
    record(dir, { event: 'codex.in', incarnation, message: m });
    seen.push(m);
    for (const w of waiting) if (w.test(m)) { waiting.delete(w); w.res(m); }
  });
  const send = (m) => {
    if (exit || !child.stdin.writable) throw new Error('the app-server closed its input');
    record(dir, { event: 'codex.out', incarnation, message: m });
    child.stdin.write(`${JSON.stringify(m)}\n`);
  };
  const until = (test, ms) => {
    const found = seen.find(test);
    if (found || exit) return Promise.resolve(found ?? null);
    return new Promise((res) => {
      const w = { test, res };
      waiting.add(w);
      setTimeout(() => { waiting.delete(w); res(null); }, Math.max(0, ms)).unref();
    });
  };
  /** A request: its response's result, or a thrown error (the server's, or none within `ms`). */
  const call = async (method, params, ms) => {
    const id = ++next;
    send({ method, id, params });
    const r = await until((m) => m.id === id && !m.method, ms);
    if (!r) throw new Error(`no response to ${method}`);
    if (r.error) throw new Error(`${method} failed: ${r.error.message ?? JSON.stringify(r.error)}`);
    return r.result;
  };
  /** Close stdin and send SIGTERM, then wait up to `ms` for the exit; SIGKILL (recorded) only if it never comes. */
  const stop = async (ms) => {
    if (exit) return exit;
    try { child.stdin.end(); } catch { /* already closed */ }
    try { child.kill('SIGTERM'); } catch { /* gone */ }
    const done = await Promise.race([exited, pause(ms).then(() => null)]);
    if (done) return done;
    record(dir, { event: 'probe.kill', incarnation, pid: child.pid });
    try { child.kill('SIGKILL'); } catch { /* gone */ }
    return exited;
  };
  return { incarnation, send, call, until, stop, exited, alive: () => !exit };
}

const turnEnded = (turn) => (m) => m.method === 'turn/completed' && m.params?.turn?.id === turn;
const userInputFor = (thread) => (m) => m.id !== undefined && USER_INPUT.includes(m.method) && m.params?.threadId === thread;

/** One Codex probe's script over the installed app-server; every step lands in the events file, never in a verdict. */
async function runCodex({ harness, mode, capability, repo, dir, env, version, wait, grace, writers, say }) {
  const deadline = Date.now() + wait * 1000, left = () => deadline - Date.now();
  const sent = ['notice', 'wake'].includes(capability) ? { id: messageId() } : {};
  writeFileSync(files(dir).sent, `${JSON.stringify(sent)}\n`);
  say(`Morse probe: ${harness} ${mode} ${capability} on ${version}, in ${repo} (a paid session; up to ${wait}s).`);
  const children = [];
  const open = async (incarnation) => {
    const s = appServer(harness, { cwd: repo, env, dir, incarnation });
    children.push(s);
    await s.call('initialize', { clientInfo: { name: 'orbit_morse_probe', title: 'Orbit Morse probe', version: '0' } }, left());
    s.send({ method: 'initialized', params: {} });
    return s;
  };
  const turn = async (s, thread, text, kind) => {
    const id = (await s.call('turn/start', { threadId: thread, input: [{ type: 'text', text }] }, left())).turn.id;
    record(dir, { event: 'probe.turn', kind, thread, turn: id, incarnation: s.incarnation });
    return id;
  };
  try {
    const first = await open(1);
    const asks = ['capture', 'answer', 'pause'].includes(capability);
    const thread = (await first.call('thread/start', threadStartParams({ cwd: repo, approvalPolicy: 'never', sandbox: 'read-only', userInput: asks }), left())).thread.id;
    record(dir, { event: 'probe.thread', thread });
    if (asks) {
      const t = await turn(first, thread, ASK, 'ask');
      const request = await first.until((m) => userInputFor(thread)(m) || turnEnded(t)(m), left());
      if (!request || request.method === 'turn/completed') return compareCodex(capability, readEvents(dir), sent);
      if (capability === 'answer') {
        const q = request.params?.questions?.[0] ?? {};
        const labels = Array.isArray(q.options) && q.options.length ? q.options.map((o) => String(o?.label ?? '')).filter(Boolean) : LABELS;
        const label = labels[Math.floor(Math.random() * labels.length)];
        Object.assign(sent, { label, others: labels.filter((l) => l !== label) });
        writeFileSync(files(dir).sent, `${JSON.stringify(sent)}\n`);
        first.send({ id: request.id, result: { answers: { [String(q.id ?? q.question ?? 'probe')]: { answers: [label] } } } });
        await first.until(turnEnded(t), left());
      } else if (capability === 'pause') {
        try { await first.call('turn/interrupt', { threadId: thread, turnId: t }, Math.min(grace, left())); } catch { /* the log says whether it was acknowledged */ }
        if (await first.until(turnEnded(t), Math.min(grace, left()))) {
          await first.stop(grace);
          let holders;
          try { holders = checkWriters(repo, writers); } catch (e) { holders = { error: e.message }; }
          record(dir, { event: 'probe.writers', worktree: repo, ...holders });
        }
      }
    } else {
      const t = await turn(first, thread, READY, 'ready');
      if (!await first.until(turnEnded(t), left())) return compareCodex(capability, readEvents(dir), sent);
      let s = first;
      if (capability === 'wake') {
        await first.stop(grace);
        s = await open(2);
        const resumed = await s.call('thread/resume', { threadId: thread }, left());
        record(dir, { event: 'probe.resumed', thread: resumed?.thread?.id ?? null });
      }
      const m = await turn(s, thread, noticeText(sent.id), 'message');
      await s.until(turnEnded(m), left());
    }
  } catch (e) {
    record(dir, { event: 'probe.error', error: e.message });
  } finally {
    for (const s of children) if (s.alive()) await s.stop(grace);
  }
  return compareCodex(capability, readEvents(dir), sent);
}

/** The last agent message of `turn` in the received messages: its turn/completed items, else its item/completed. */
function finalOf(received, turn) {
  const said = (items) => (Array.isArray(items) ? items : []).filter((i) => i?.type === 'agentMessage' && typeof i.text === 'string').at(-1)?.text ?? null;
  const done = received.find(turnEnded(turn));
  return said(done?.params?.turn?.items) ?? said(received.filter((m) => m.method === 'item/completed' && m.params?.turnId === turn).map((m) => m.params.item));
}

/**
 * Compare what a Codex probe observed on the wire with what it sent: { ok: true, evidence } or { ok: false, reason }.
 * `events` is the probe folder's log (codex.in / codex.out lines and the probe's own steps, in order); `sent` is { label,
 * others } for answer and { id } for notice and wake.
 */
export function compareCodex(capability, events, sent = {}) {
  const at = (test) => events.findIndex(test);
  const failed = events.find((e) => e.event === 'probe.error');
  const why = (reason) => ({ ok: false, reason: failed ? `${reason} (the probe stopped: ${failed.error})` : reason });
  const thread = events.find((e) => e.event === 'probe.thread')?.thread;
  if (!thread) return why('no thread started on the app-server');
  // What one child sent: a replacement child's turn ids are its own, so a turn is read from the child that ran it.
  const from = (incarnation) => events.filter((e) => e.event === 'codex.in' && e.incarnation === incarnation).map((e) => e.message);
  const received = from(1);
  const inIndex = (test) => at((e) => e.event === 'codex.in' && e.incarnation === 1 && test(e.message));
  const outIndex = (test) => at((e) => e.event === 'codex.out' && test(e.message));
  const turns = (kind) => events.filter((e) => e.event === 'probe.turn' && e.kind === kind && e.thread === thread);
  if (['capture', 'answer', 'pause'].includes(capability)) {
    const t = turns('ask')[0]?.turn;
    if (!t) return why('no turn started to ask the question');
    const request = received.find(userInputFor(thread));
    if (!request) {
      const done = received.find(turnEnded(t));
      return why(`no user-input request arrived for thread ${thread}${done ? `: the turn ended ${done.params.turn.status} saying ${JSON.stringify(oneLine(finalOf(received, t)).slice(0, 120))}` : ''}`);
    }
    const questions = Array.isArray(request.params?.questions) ? request.params.questions : [];
    if (!questions.length || !questions.every((q) => q?.question)) return why(`the user-input request ${request.id} carried no question`);
    if (capability === 'capture') return { ok: true, evidence: `${request.method} ${request.id} arrived on thread ${thread}, turn ${request.params.turnId}, asking ${JSON.stringify(oneLine(questions[0].question).slice(0, 80))} (thread config ${USER_INPUT_FEATURE})` };
    if (capability === 'answer') {
      const reply = outIndex((m) => m.id === request.id && !m.method && m.result);
      if (reply < 0 || !sent.label) return why(`the probe sent no answer to request ${request.id}`);
      const resolved = inIndex((m) => m.method === 'serverRequest/resolved' && String(m.params?.requestId) === String(request.id));
      if (resolved < 0) return why(`the server never resolved request ${request.id} after the answer`);
      if (resolved < reply) return why(`the server cleared request ${request.id} before the answer arrived`);
      const done = received.find(turnEnded(t));
      if (!done) return why(`the turn ${t} never completed after the answer`);
      if (done.params.turn.status !== 'completed') return why(`the turn ended ${done.params.turn.status}, not completed, after the answer`);
      const final = oneLine(finalOf(received, t));
      if (!final.includes(sent.label) || (sent.others ?? []).some((o) => final.includes(o))) return why(`the final message ${JSON.stringify(final.slice(0, 160))} does not carry the chosen label ${sent.label} alone`);
      return { ok: true, evidence: `answered request ${request.id} with ${sent.label} ({ answers: { <id>: { answers: [label] } } }); serverRequest/resolved after it; turn ${t} completed; final message ${JSON.stringify(final.slice(0, 120))}` };
    }
    const interrupt = outIndex((m) => m.method === 'turn/interrupt' && m.params?.turnId === t);
    if (interrupt < 0) return why(`the probe sent no turn/interrupt for turn ${t}`);
    const { id } = events[interrupt].message;
    const ack = inIndex((m) => m.id === id && !m.method);
    if (ack < 0 || events[ack].message.error) return why(`turn/interrupt was not acknowledged${ack >= 0 ? `: ${events[ack].message.error.message ?? 'an error'}` : ''}`);
    const done = inIndex(turnEnded(t));
    if (done < 0) return why(`no turn/completed for turn ${t} after turn/interrupt`);
    if (done < interrupt) return why(`turn ${t} had already ended before turn/interrupt`);
    const status = events[done].message.params.turn.status;
    if (status !== 'interrupted') return why(`turn ${t} ended ${status}, not interrupted`);
    const exit = events.find((e) => e.event === 'codex.exit' && e.incarnation === 1);
    if (events.some((e) => e.event === 'probe.kill' && e.incarnation === 1)) return why('the app-server child did not exit on stdin closing and SIGTERM: it was killed');
    if (!exit) return why('the app-server child never exited');
    const holders = events.find((e) => e.event === 'probe.writers');
    if (!holders) return why('no cwd check ran after the child exited');
    if (holders.error) return why(`the cwd check failed: ${holders.error}`);
    if (!Array.isArray(holders.writers) || holders.writers.length) return why(`${holders.writers?.length ?? 'unknown'} process(es) still held the repository as cwd after the child exited (${processList(holders.writers ?? [])})`);
    return { ok: true, evidence: `turn/interrupt acknowledged; turn ${t} then completed interrupted; the child exited (${exit.code ?? exit.signal}) on stdin closing and SIGTERM, no SIGKILL; no process held the repository as cwd (lsof)` };
  }
  if (capability === 'notice' || capability === 'wake') {
    const ready = turns('ready')[0]?.turn, [delivered] = turns('message'), message = delivered?.turn;
    if (!ready) return why('no first turn started');
    const first = received.find(turnEnded(ready));
    if (!first) return why(`the first turn ${ready} never completed, so there was no turn boundary`);
    if (first.params.turn.status !== 'completed') return why(`the first turn ended ${first.params.turn.status}, not completed`);
    if (oneLine(finalOf(received, ready)).includes(sent.id)) return why(`the first turn already quoted ${sent.id}, before the message was sent`);
    let how = 'a new turn on the same thread';
    if (capability === 'wake') {
      const exit = at((e) => e.event === 'codex.exit' && e.incarnation === 1);
      const resume = outIndex((m) => m.method === 'thread/resume');
      if (resume < 0) return why('no replacement child resumed the thread');
      if (exit < 0 || exit > resume) return why('the first child had not exited when the thread was resumed: that is a notice, not a wake');
      const resumed = events.find((e) => e.event === 'probe.resumed');
      if (!resumed) return why('thread/resume was not answered');
      if (resumed.thread !== thread) return why(`thread/resume answered thread ${resumed.thread}, not ${thread}: a fresh thread is not a wake`);
      how = `a replacement child resumed thread ${thread} (thread/resume) after the first exited, then a new turn`;
    }
    if (!message) return why('no message turn started');
    const there = from(delivered.incarnation), done = there.find(turnEnded(message));
    if (!done) return why(`the message turn ${message} never completed`);
    const final = oneLine(finalOf(there, message));
    if (!final.includes(sent.id)) return why(`the message turn ended ${done.params.turn.status} without quoting ${sent.id}: ${JSON.stringify(final.slice(0, 120))}`);
    return { ok: true, evidence: `turn ${ready} completed; ${how} (${message}) carrying Morse message ${sent.id} quoted it: ${final.slice(0, 120)}` };
  }
  return { ok: false, reason: `no probe compares ${capability}` };
}

const RUNNERS = { claude: runClaude, codex: runCodex };

/**
 * Run one probe against the installed client: { ok, evidence | reason, version, recorded, scratch }. `say` prints the
 * operator's steps. Throws a ProbeRefusal when there is nothing to probe (an unknown or undocumented capability, a
 * client whose version cannot be read). A match records the qualification; anything else records nothing. `grace` is
 * how long a Codex child gets to answer an interrupt or exit after SIGTERM; `writers` lists the cwd holders after it.
 */
export async function runProbe({ harness, mode = defaultProbeMode(harness), capability, env = process.env, home = homedir(), wait = DEFAULT_WAIT, poll = 500, grace = 10000, writers = writersIn, say = () => {} }) {
  const row = MORSE_CAPABILITIES[harness]?.[mode]?.[capability];
  if (!probeCommand(harness, mode, capability)) throw new ProbeRefusal(`no probe qualifies ${harness} ${mode} ${capability}${row ? ` (it is ${row.status})` : ' (the registry has no such row)'}`);
  const scratchVars = scratchEnv(env);
  const version = clientVersion(harness, { env: scratchVars, home });
  if (!version) throw new ProbeRefusal(`cannot read the installed ${harness} client's version (\`${harness} --version\`): a probe qualifies one version, so there is nothing to qualify`);
  const { base, repo, dir } = scratchRepo(scratchVars);
  let result;
  try { result = await RUNNERS[harness]({ harness, mode, capability, repo, dir, env: scratchVars, version, wait, poll, grace, writers, say }); }
  catch (e) { result = { ok: false, reason: `the probe failed: ${e.message}` }; }
  const after = clientVersion(harness, { env: scratchVars, home });
  if (result.ok && after !== version) result = { ok: false, reason: `the client changed during the probe (${version}, then ${after ?? 'unreadable'}): neither build is qualified` };
  if (!result.ok) return { ...result, version, recorded: null, scratch: base };
  const recorded = recordQualification({ harness, mode, capability, version, evidence: result.evidence, source: 'probe', home });
  rmSync(base, { recursive: true, force: true });
  return { ...result, version, recorded, scratch: null };
}

// ── The transfer rehearsal: `orbit morse probe transfer` ──
// A transfer moves a worktree between live sessions, next to clean-up's move to trash, so a project rehearses Orbit's
// transfer path (lib/morse/transfer.mjs) before it raises morse.stage to transfer (docs/MORSE.md, "Transfers"). It runs
// on a scratch worktree of the project's own repository (its git, its transition lock, its rule-bypass guard and its
// clean-up), with three throwaway sessions (two Claude, one Codex app-server) enrolled in a scratch journal under a
// scratch grant that allows transfers, and their pause recorded in a scratch home: the project's journal, grant and
// qualifications are never touched. The legs run in order, each from the lock the one before left:
//   claude-to-claude     A releases from this shell (the writer check, the snapshot, the lock to the ticket's); B acks.
//   claude-to-codex      B releases; the Codex session acks, and the lock names codex:<native id>.
//   codex-to-claude      Orbit's launcher (runManagedSession) starts `codex app-server` in the worktree with one thread
//                        and no turn, pauses it at that idle boundary, sees the child exit and releases for it; A acks.
//   abort-mid-release    the operator aborts while A's release is between moving the lock and recording it.
//   live-writer-refused  a process works in the worktree: A's release stays pending naming it, and is then aborted.
// A handover passes only if the lock ends as the successor's, the snapshot taken before the request equals the one
// after the ack, the rule-bypass guard refuses the predecessor's write there, and clean-up's own removal step
// (ops/agents.zsh _wt_retire, inside its transition), run while the ticket holds the lock, leaves the worktree where it
// was. The abort and the refusal pass only if the ticket ends aborted, the lock stays the predecessor's, the snapshots
// are equal and the successor's write is refused. The first failure aborts its ticket, puts the lock back to the one
// the leg started from and ends the run; the scratch worktree is removed however the run ends. The boundaries (lsof,
// git status, clean-up's shell, the live writer, the app-server binary) are parameters, each called with { leg }.
export const TRANSFER_LEGS = Object.freeze(['claude-to-claude', 'claude-to-codex', 'codex-to-claude', 'abort-mid-release', 'live-writer-refused']);
const ORBIT = join(dirname(SELF), '..', '..');
const REHEARSAL_VERSION = 'rehearsal';

/**
 * Clean-up's removal of one worktree as `wt clean` runs it, inside its transition: { status, said }. Sourcing
 * agents.zsh loads a project of its own choosing, so ORBIT_MAIN is set after it, to the project rehearsed.
 */
export function cleanupRetire({ main, worktree, lock, trash, env = process.env }) {
  const r = spawnSync('zsh', ['-f', '-c', 'source "$ORBIT_HOME/ops/agents.zsh" && ORBIT_MAIN=$1 && _wt_transition _wt_retire "$2" "$3" "$4"', 'orbit-morse-rehearsal', main, worktree, lock ?? '', join(trash, 'worktree')],
    { cwd: main, encoding: 'utf8', env: { ...scratchEnv(env), ORBIT_HOME: ORBIT }, timeout: 60000 });
  if (r.error) throw new Error(`clean-up could not run: ${r.error.message}`);
  return { status: r.status, said: oneLine(`${r.stdout}${r.stderr}`) };
}

/** A process whose working directory is the worktree until it is stopped: the live writer. */
export function holdIn(worktree) {
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { cwd: worktree, stdio: 'ignore' });
  const exited = new Promise((res) => { child.once('exit', res); child.once('error', res); });
  return { pid: child.pid, stop: () => { try { child.kill('SIGTERM'); } catch { /* gone */ } return exited; } };
}

const sameTree = (a, b) => object(a) && object(b) && a.head === b.head && a.status === b.status;
const changed = (a, b) => `the worktree changed across the leg (HEAD ${a.head.slice(0, 12)}, status ${a.status.slice(0, 12)}, then HEAD ${b.head.slice(0, 12)}, status ${b.status.slice(0, 12)})`;

/**
 * Rehearse transfers on a scratch worktree of `main` (an adopted project's main checkout): { ok, legs, worktree,
 * removed }, each leg { leg, ok (null: not run), detail | reason, ticket, state, expected, lock, restored }. `say`
 * prints a pass, fail or skip line per leg. Throws a ProbeRefusal when there is nothing to rehearse on.
 */
export async function rehearseTransfer({ main, env = process.env, codex = 'codex', args = ['app-server'], writers = writersIn, snapshot = snapshotOf, cleanup = cleanupRetire, hold = holdIn, wait = 60, grace = 5000, say = () => {} }) {
  let root;
  try { root = real(main); if (!treeAt(listTrees(root), root)?.main) throw new Error('not its main checkout'); } catch (e) { throw new ProbeRefusal(`${main} is not a repository's main checkout: ${e.message}`); }
  if (!existsSync(join(root, CONFIG_FILE))) throw new ProbeRefusal(`${root} has not adopted Orbit (no ${CONFIG_FILE}): rehearse in the project whose stage would rise`);
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-morse-rehearsal-')));
  const wt = join(base, 'worktree'), dir = join(base, 'morse'), home = join(base, 'home'), trash = join(base, 'trash');
  const g = (...a) => spawnSync('git', ['-C', root, ...a], { encoding: 'utf8', env: scratchEnv(env) });
  const lock = () => listTrees(root).find((t) => t.path === wt)?.locked ?? null;
  const legs = [], holders = new Set();
  let removed = false;
  try {
    mkdirSync(home); mkdirSync(trash);
    const added = g('-c', 'core.hooksPath=/dev/null', 'worktree', 'add', '-q', '--detach', wt, 'HEAD');
    if (added.status !== 0) throw new ProbeRefusal(`cannot add the scratch worktree: ${(added.stderr || added.error?.message || '').trim()}`);
    transact(dir, (s, emit) => emit('grant.set', { grant: projectLeadGrant({ project: root, objective: 'Rehearse a transfer on a scratch worktree', transfer: true }) }));
    for (const [harness, mode] of [['claude', 'interactive'], ['codex', 'app-server']]) recordQualification({ harness, mode, capability: 'pause', version: REHEARSAL_VERSION, evidence: 'the transfer rehearsal\'s throwaway session (scratch home)', source: 'rehearsal', home });
    const tag = randomUUID().slice(0, 8);
    const session = (provider, mode, who) => enroll(dir, { project: root, provider, native: `rehearsal-${who}-${tag}`, mode, version: REHEARSAL_VERSION });
    const a = session('claude', 'interactive', 'a'), b = session('claude', 'interactive', 'b'), x = session('codex', 'app-server', 'x');
    const lockOf = (s) => `${SESSION_PREFIX}${enrolledLockId(s.ref.provider, s.ref.native)}`;
    if (!compareAndLock(treeAt(listTrees(root), wt), null, lockOf(a))) throw new ProbeRefusal(`the scratch worktree ${wt} could not be locked to its first owner`);
    writeFileSync(join(wt, 'rehearsal.txt'), 'the first owner\'s work in progress\n');
    // A write there by `s`, as the rule-bypass guard judges it: its refusal, or null when it would be let through.
    const writes = (s) => judge({ tool_name: 'Write', tool_input: { file_path: join(wt, 'rehearsal.txt') } }, guardContext({ cwd: wt, session: enrolledLockId(s.ref.provider, s.ref.native), env: scratchEnv(env), home }));
    const ticketOf = (id) => load(dir).state.transfers[id];

    // The leg's boundaries, each told which leg calls it; a request records the ticket on the leg for a failure to abort.
    const io = (leg) => ({ writers: (p, options) => writers(p, { ...options, leg: leg.leg }), snapshot: (p) => snapshot(p, { home, leg: leg.leg }) });
    const request = (leg, to) => { const t = requestTransfer(dir, { main: root, worktree: wt, successor: to.ref.id, home }); leg.ticket = t.id; return t; };
    const release = async (leg, from, t) => {
      const { writers: w, snapshot: s } = io(leg);
      if (from.ref.provider !== 'codex') return releaseTransfer(dir, { credential: from.token, ticket: t.id, main: root, writers: w, snapshot: s });
      const r = await runManagedSession({ dir, credential: from.token, cwd: wt, brief: null, deliver: false, main: root, codex, args, env: scratchEnv(env), stderr: 'ignore', home,
        writers: w, graceMs: grace, approvalPolicy: 'never', sandbox: 'read-only', signal: AbortSignal.timeout(wait * 1000) });
      const now = ticketOf(t.id);
      return r.status === 'released' ? now : { ...now, reason: r.error ?? now.reason };
    };
    const handover = async (leg, from, to) => {
      const { snapshot: s } = io(leg), before = s(wt);
      const t = request(leg, to);
      const out = await release(leg, from, t);
      if (out.state !== 'assigned') return { ok: false, reason: `the release did not go through: ${out.reason}` };
      const held = lock();
      if (held !== `${TRANSFER_PREFIX}${t.id}`) return { ok: false, reason: `after the release the lock is ${held}, not the ticket's` };
      const c = cleanup({ main: root, worktree: wt, lock: held, trash, env, leg: leg.leg });
      if (c.status === 0 || !existsSync(wt) || lock() !== held) return { ok: false, reason: `clean-up did not leave the worktree alone while the ticket held it (status ${c.status}${c.said ? `: ${c.said}` : ''})` };
      const acked = acknowledgeTransfer(dir, { credential: to.token, ticket: t.id, main: root, snapshot: s });
      if (acked.state !== 'acknowledged') return { ok: false, reason: `the ack did not go through: ${acked.reason}` };
      if (lock() !== lockOf(to)) return { ok: false, reason: `after the ack the lock is ${lock()}, not ${lockOf(to)}` };
      const after = s(wt);
      if (!sameTree(before, after)) return { ok: false, reason: changed(before, after) };
      if (!writes(from)) return { ok: false, reason: `the rule-bypass guard lets ${from.ref.id} write in the worktree after it released it` };
      return { ok: true, detail: `lock ${lockOf(to)}; snapshots equal at ${after.head.slice(0, 12)}; the former owner's write refused; clean-up kept it (${c.said || `status ${c.status}`})` };
    };
    // A leg that must not hand over: the ticket ends aborted and the lock, the worktree and the successor's refusal stay.
    const kept = (leg, to, before, how) => {
      const { snapshot: s } = io(leg), t = ticketOf(leg.ticket), after = s(wt);
      if (t.state !== 'aborted') return { ok: false, reason: `the ticket is ${t.state}${t.reason ? ` (${t.reason})` : ''}, not aborted` };
      if (lock() !== leg.expected) return { ok: false, reason: `the lock is ${lock()}, not the predecessor's ${leg.expected}` };
      if (!sameTree(before, after)) return { ok: false, reason: changed(before, after) };
      if (!writes(to)) return { ok: false, reason: `the rule-bypass guard lets ${to.ref.id} write in a worktree it was never handed` };
      return { ok: true, detail: `${how}; the ticket aborted; the lock stayed ${leg.expected}; the successor's write refused` };
    };
    const abortMidRelease = (leg, from, to) => {
      const { writers: w, snapshot: s } = io(leg), before = s(wt);
      const t = request(leg, to);
      let n = 0, aborted = false, out;
      // releaseTransfer snapshots once before the lock moves and once after: the abort lands between the two.
      const racing = (p) => { if (++n === 2) { abortTransfer(dir, { ticket: t.id, main: root, by: 'operator', reason: 'the rehearsal aborts mid-release' }); aborted = true; } return s(p); };
      try { out = releaseTransfer(dir, { credential: from.token, ticket: t.id, main: root, writers: w, snapshot: racing }); } catch (e) { out = { state: 'refused', reason: e.message }; }
      if (!aborted) return { ok: false, reason: `the release never moved the lock, so nothing was aborted mid-release: ${out.reason}` };
      return kept(leg, to, before, `aborted after the lock moved; the release was refused (${oneLine(out.reason).slice(0, 120)})`);
    };
    const liveWriter = async (leg, from, to) => {
      const { writers: w, snapshot: s } = io(leg), before = s(wt);
      const t = request(leg, to);
      const h = hold(wt, { leg: leg.leg });
      holders.add(h);
      let out;
      try { out = releaseTransfer(dir, { credential: from.token, ticket: t.id, main: root, writers: w, snapshot: s }); } finally { await h.stop(); holders.delete(h); }
      if (out.state !== 'pausing' || !String(out.reason).includes(String(h.pid))) return { ok: false, reason: `the release was not refused for the live writer (pid ${h.pid}): the ticket is ${out.state}${out.reason ? ` (${out.reason})` : ''}` };
      if (lock() !== leg.expected) return { ok: false, reason: `the lock is ${lock()} while the release waits, not the predecessor's ${leg.expected}` };
      abortTransfer(dir, { ticket: t.id, main: root, by: 'operator', reason: 'the rehearsal: refused for a live writer' });
      return kept(leg, to, before, `the release stayed pending naming pid ${h.pid}`);
    };
    // A failed leg: its ticket aborted, then the lock put back to the one the leg started from.
    const settle = (leg) => {
      const notes = [], t = leg.ticket ? ticketOf(leg.ticket) : null;
      if (t && !['acknowledged', 'aborted'].includes(t.state)) {
        try { abortTransfer(dir, { ticket: t.id, main: root, by: 'operator', reason: `the rehearsal failed: ${oneLine(leg.reason).slice(0, 200)}` }); notes.push(`ticket ${t.id} aborted`); }
        catch (e) { notes.push(`the abort of ${t.id} was refused: ${e.message}`); }
      }
      const now = lock();
      if (now !== leg.expected) {
        try { const tree = treeAt(listTrees(root), wt); if (tree?.path === wt) compareAndLock(tree, now, leg.expected); } catch (e) { notes.push(`the lock could not be moved: ${e.message}`); }
      }
      Object.assign(leg, { state: leg.ticket ? ticketOf(leg.ticket).state : null, lock: lock() });
      leg.restored = leg.lock === leg.expected;
      notes.push(leg.restored ? `the lock is back to ${leg.expected}` : `the lock could not be put back: it is ${leg.lock}, not ${leg.expected}`);
      leg.reason = `${leg.reason}; ${notes.join('; ')}`;
    };
    const plan = { 'claude-to-claude': (l) => handover(l, a, b), 'claude-to-codex': (l) => handover(l, b, x), 'codex-to-claude': (l) => handover(l, x, a),
      'abort-mid-release': (l) => abortMidRelease(l, a, b), 'live-writer-refused': (l) => liveWriter(l, a, b) };
    say(`Morse transfer rehearsal: ${TRANSFER_LEGS.length} legs on a scratch worktree of ${root}, ${wt}.`);
    for (const name of TRANSFER_LEGS) {
      if (legs.some((l) => l.ok === false)) { legs.push({ leg: name, ok: null, reason: 'not run: an earlier leg failed' }); say(`skip  ${name}  not run: an earlier leg failed`); continue; }
      const leg = { leg: name, ok: false, ticket: null, expected: lock() };
      try { Object.assign(leg, await plan[name](leg)); } catch (e) { Object.assign(leg, { ok: false, reason: e.message }); }
      if (leg.ok) Object.assign(leg, { state: leg.ticket ? ticketOf(leg.ticket).state : null, lock: lock(), restored: null }); else settle(leg);
      legs.push(leg);
      say(leg.ok ? `pass  ${name}  ${leg.detail}` : `fail  ${name}  ${leg.reason}`);
    }
  } finally {
    for (const h of holders) await h.stop();
    g('worktree', 'unlock', wt);
    g('worktree', 'remove', '--force', '--force', wt);
    rmSync(base, { recursive: true, force: true });
    g('worktree', 'prune');
    try { removed = !existsSync(base) && !listTrees(root).some((t) => t.path === wt); } catch { removed = false; }
  }
  const ok = legs.length === TRANSFER_LEGS.length && legs.every((l) => l.ok) && removed;
  say(removed ? `The scratch worktree is removed. ${ok ? 'The rehearsal passed.' : 'The rehearsal failed.'}` : `The scratch worktree ${wt} could not be removed: remove it with \`git worktree remove --force --force ${wt}\`.`);
  return { ok, legs, worktree: wt, removed };
}

// The scratch session runs this file: `hook <dir>` as its settings' hook, `pause-check <dir> <worktree>` from its shell.
if (isMain(import.meta.url)) {
  const [verb, dir, worktree] = process.argv.slice(2);
  if (verb === 'hook') {
    let payload = null;
    try { payload = JSON.parse(readFileSync(0, 'utf8') || 'null'); } catch { /* nothing to record */ }
    try { const out = probeHook(payload, dir); if (out) process.stdout.write(`${JSON.stringify(out)}\n`); } catch (e) { process.stderr.write(`morse probe hook: ${e.message}\n`); }
  } else if (verb === 'pause-check') {
    const r = pauseCheck(dir, worktree);
    process.stdout.write(r.error ? `pause check failed: ${r.error}\n` : `pause check: ${r.writers.length} other writer(s)${r.writers.length ? ` (${processList(r.writers)})` : ''}${helperEvidence(r.helpers)}; snapshots ${sameSnapshot(...r.snapshots) ? 'equal' : 'differ'}\n`);
  } else { process.stderr.write('usage: probe.mjs hook <dir> | pause-check <dir> <worktree>\n'); process.exitCode = 2; }
}
