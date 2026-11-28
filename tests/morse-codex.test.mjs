// Morse's Codex app-server bridge (lib/morse/codex.mjs, docs/MORSE.md "Codex") against a fixture server: a user-input
// request becomes a question and its answer goes back while the request is pending, an approval is the operator's alone,
// and a request the server clears is never answered late. Morse's own answer goes back only where answering is qualified
// for the session's enrolled client version; elsewhere the question is the operator's.
import { test } from 'node:test';
import { morseDecide } from './helpers/morse.mjs';
import assert from 'node:assert/strict';
import { spawnExited } from './helpers/child-status.mjs';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { codexBridge } from '../lib/morse/codex.mjs';
import { USER_INPUT_FEATURE, appServerSettings, runManagedSession, runManagedTurn, threadStartParams, userInputBuild, userInputGate } from '../lib/morse/codex-client.mjs';
import { recordQualification } from '../lib/morse/capabilities.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';

const FIXTURE = fileURLToPath(new URL('./fixtures/morse-codex-server.mjs', import.meta.url));
const CONFIG = fileURLToPath(new URL('../plugin/lib/config.mjs', import.meta.url));
const MORSE = fileURLToPath(new URL('../ops/morse.mjs', import.meta.url));
import { decide, enroll } from '../lib/morse/broker.mjs';
import { load } from '../lib/morse/store.mjs';

const BUILD = 'codex-cli 0.169.0';
// A session enrolled at `version`, on a machine whose qualifications (in its own HOME) record answering for `qualified`.
function bridge(t, { failReply = false, version = BUILD, qualified = BUILD } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'morse-codex-')), home = join(dir, 'home');
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  if (qualified) recordQualification({ harness: 'codex', mode: 'app-server', capability: 'answer', version: qualified, evidence: 'fixture: the answers envelope resolved the request', home });
  const w = enroll(dir, { project: '/work/p', provider: 'codex', native: '0000-thread', mode: 'app-server', task: 'T-AAAA', version });
  const wire = [], notes = [];
  const b = codexBridge({ dir, credential: w.token, home, note: (n) => notes.push(n), reply: (m) => { if (failReply) throw new Error('pipe closed'); wire.push(m); } });
  return { dir, home, b, wire, notes };
}
const input = (id = 7, turn = 'turn_1') => ({ id, method: 'item/tool/requestUserInput', params: { threadId: 'thr_1', turnId: turn, itemId: 'item_1', questions: [{ id: 'parser', header: 'Parser', question: 'Which parser?', options: [{ label: 'yaml' }, { label: 'json' }] }] } });

test('a user-input request becomes one question; its answer is sent once, and resolution applies it', (t) => {
  const { dir, b, wire } = bridge(t);
  const opened = b.onMessage(input());
  assert.equal(b.onMessage(input()).id, opened.id, 'the same request opens the same question');
  const q = load(dir).state.questions[opened.id];
  assert.deepEqual(q.question.provider_request, { thread: 'thr_1', turn: 'turn_1', item: 'item_1', request: '7' });
  assert.deepEqual(b.pump(), [], 'nothing to send before a decision');
  morseDecide(dir, { qid: opened.id, answers: { 'Which parser?': 'yaml' }, expectedRevision: 0 });
  assert.deepEqual(b.pump(), [opened.id]);
  assert.deepEqual(b.pump(), [], 'sent once');
  assert.deepEqual(wire, [{ id: 7, result: { answers: { parser: { answers: ['yaml'] } } } }]);
  assert.equal(load(dir).state.questions[opened.id].delivery, 'delivered');
  b.onMessage({ method: 'serverRequest/resolved', params: { threadId: 'thr_1', requestId: 7 } });
  assert.equal(load(dir).state.questions[opened.id].state, 'resolved');
  assert.equal(Object.values(load(dir).state.actions)[0].state, 'applied');
});

test('an approval request is the operator\'s: Morse cannot decide it, the operator\'s decision is the response', (t) => {
  const { dir, b, wire } = bridge(t);
  const opened = b.onMessage({ id: 9, method: 'item/commandExecution/requestApproval', params: { threadId: 'thr_1', turnId: 'turn_1', itemId: 'i', command: 'rm -rf build', cwd: '/w' } });
  assert.deepEqual([opened.class, opened.authority], ['permission', 'operator']);
  const text = load(dir).state.questions[opened.id].question.items[0].question;
  assert.throws(() => morseDecide(dir, { qid: opened.id, answers: { [text]: 'accept' }, expectedRevision: 0 }), { code: 'authority' });
  decide(dir, { qid: opened.id, by: 'operator', answers: { [text]: 'decline' } });
  b.pump();
  assert.deepEqual(wire, [{ id: 9, result: { decision: 'decline' } }]);
});

test('the codex bridge answers only where qualified', (t) => {
  // Qualified for the enrolled build: Morse decides, and its answer goes back while the request is pending.
  const ok = bridge(t);
  const asked = ok.b.onMessage(input());
  assert.equal(load(ok.dir).state.questions[asked.id].state, 'open');
  morseDecide(ok.dir, { qid: asked.id, answers: { 'Which parser?': 'yaml' }, expectedRevision: 0 });
  ok.b.pump();
  assert.deepEqual(ok.wire, [{ id: 7, result: { answers: { parser: { answers: ['yaml'] } } } }]);
  // Unqualified (no probe at all, or one for another build): the question is handed to the operator, Morse cannot
  // decide it, and only the operator's answer is sent.
  for (const qualified of [null, 'codex-cli 0.168.0']) {
    const { dir, b, wire } = bridge(t, { qualified });
    const opened = b.onMessage(input());
    const q = load(dir).state.questions[opened.id];
    assert.equal(q.state, 'escalated', `${qualified}: the question goes to the operator`);
    assert.match(q.escalation.reason, /qualify it for codex codex-cli 0\.169\.0/);
    assert.throws(() => morseDecide(dir, { qid: opened.id, answers: { 'Which parser?': 'yaml' }, expectedRevision: 0 }), { code: 'authority' });
    assert.deepEqual(b.pump(), []);
    decide(dir, { qid: opened.id, by: 'operator', answers: { 'Which parser?': 'json' } });
    b.pump();
    assert.deepEqual(wire, [{ id: 7, result: { answers: { parser: { answers: ['json'] } } } }], `${qualified}: the operator's answer`);
  }
});

test('a secret question never enters the journal, and a connection that ends leaves no question waiting on it', (t) => {
  const { dir, b, wire, notes } = bridge(t);
  const secret = input(3);
  secret.params.questions[0].isSecret = true;
  assert.equal(b.onMessage(secret), null);
  assert.deepEqual(Object.keys(load(dir).state.questions), [], 'no question holds a secret');
  assert.match(notes[0], /secret question \(request 3\)/);
  const open = b.onMessage(input(4));
  b.close('the app-server exited before an answer');
  assert.equal(load(dir).state.questions[open.id].state, 'stale');
  assert.throws(() => morseDecide(dir, { qid: open.id, answers: { 'Which parser?': 'yaml' }, expectedRevision: 0 }), { code: 'closed' });
  assert.deepEqual([b.pump(), wire], [[], []]);
});

test('the launch words map to thread settings: model, effort in the thread config, yolo, and a refusal for the rest', () => {
  const words = ['--dangerously-bypass-approvals-and-sandbox', '-m', 'gpt-6.1-sol', '-c', 'model_reasoning_effort="high"', '-c', 'agents.enabled=false', '-c', 'agents.max_threads=1',
    '-c', 'model_providers.deepseek={name="deepseek",base_url="https://api.deepseek.com/",requires_openai_auth=false}'];
  const settings = appServerSettings(words);
  assert.deepEqual(settings, { model: 'gpt-6.1-sol', effort: 'high', approvalPolicy: 'never', sandbox: 'danger-full-access',
    config: { 'agents.enabled': false, 'agents.max_threads': 1, 'model_providers.deepseek': { name: 'deepseek', base_url: 'https://api.deepseek.com/', requires_openai_auth: false } } });
  assert.deepEqual(threadStartParams({ cwd: '/w', ...settings, config: {}, userInput: true }),
    { cwd: '/w', approvalPolicy: 'never', sandbox: 'danger-full-access', serviceName: 'orbit_morse', model: 'gpt-6.1-sol', config: { model_reasoning_effort: 'high', [USER_INPUT_FEATURE]: true } });
  assert.deepEqual(threadStartParams({ cwd: '/w' }), { cwd: '/w', approvalPolicy: 'on-request', sandbox: 'workspace-write', serviceName: 'orbit_morse' }, 'no model, effort or feature: none sent');
  assert.throws(() => appServerSettings(['--full-auto']), /--full-auto has no app-server form/);
  assert.throws(() => appServerSettings(['-c', 'web_search=[1, 2]']), /cannot carry the config value/);
  assert.deepEqual([userInputBuild('codex-cli 0.169.0'), userInputBuild('codex-cli 0.169.01'), userInputBuild('codex-cli 0.170.0'), userInputBuild(null)], [true, false, false, false]);
});

// T-MWLME9Q0TN9F: the gate reads the recorded capture probe for the enrolled version alongside the list.
test('the user-input gate opens for a listed build or a capture probe recorded for exactly that version', () => {
  const probe = (capability, version) => ({ harness: 'codex', mode: 'app-server', capability, version, at: '2026-11-18T00:00:00.000Z', evidence: 'fixture', source: 'probe' });
  assert.equal(userInputGate('codex-cli 0.169.0').supported, true, 'a listed build needs no probe');
  const probed = userInputGate('codex-cli 0.171.0', [probe('capture', 'codex-cli 0.171.0')]);
  assert.deepEqual(probed, { supported: true, reason: 'a capture probe recorded Default-mode questions on codex codex-cli 0.171.0' });
  const unprobed = userInputGate('codex-cli 0.171.0', [probe('capture', 'codex-cli 0.170.0'), probe('answer', 'codex-cli 0.171.0'), { ...probe('capture', 'codex-cli 0.171.0'), mode: 'exec' }]);
  assert.equal(unprobed.supported, false, 'a probe for another version, another capability or another mode does not count');
  assert.match(unprobed.reason, /codex codex-cli 0\.171\.0 is not a build Default-mode questions were observed on \(0\.169\.0\) and no capture probe is recorded for it \(orbit morse probe codex capture\): the session asks with orbit morse ask/);
  assert.equal(userInputGate(null, [probe('capture', 'codex-cli 0.171.0')]).supported, false, 'an unknown version matches no probe');
  assert.match(userInputGate(undefined).reason, /^codex \(version unknown\) is not a build/);
});

test('a request cleared by the server or by the turn ending closes its question as stale, with no late reply', (t) => {
  const { dir, b, wire } = bridge(t);
  const cleared = b.onMessage(input(1));
  b.onMessage({ method: 'serverRequest/resolved', params: { requestId: 1 } });
  const ended = b.onMessage(input(2, 'turn_2'));
  b.onMessage({ method: 'turn/completed', params: { turn: { id: 'turn_2', status: 'interrupted' } } });
  const { state } = load(dir);
  assert.deepEqual([state.questions[cleared.id].state, state.questions[ended.id].state], ['stale', 'stale']);
  assert.throws(() => morseDecide(dir, { qid: cleared.id, answers: { 'Which parser?': 'yaml' }, expectedRevision: 0 }), { code: 'closed' });
  b.pump();
  assert.deepEqual(wire, []);
});

const THREAD = '01a1e7f0-4eed-73b1-a0d8-95f2058b1876';
const sent = (file) => readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
async function questionOf(dir, session, text = 'Which parser?') {
  for (let i = 0; i < 400; i++) {
    const q = Object.values(load(dir).state.questions).find((e) => e.question.session === session && e.question.items[0].question === text);
    if (q) return q.question.id;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error(`no question ${text}`);
}

test('a managed turn: the client runs the handshake, the question is answered through Morse, and the turn continues', async (t) => {
  const { dir, home } = bridge(t);
  const w = enroll(dir, { project: '/work/p', provider: 'codex', native: '1111-thread', mode: 'app-server', version: BUILD });
  const outFile = join(dir, 'server-got.jsonl');
  const threads = [];
  const running = runManagedTurn({ dir, credential: w.token, cwd: dir, brief: 'import the fixtures', model: 'gpt-6.1-sol', effort: 'low', userInput: true, home,
    codex: process.execPath, args: [FIXTURE, 'app-server'], env: hermeticEnv({ FIXTURE_OUT: outFile }), pumpMs: 20, onThread: (id) => threads.push(id) });
  const qid = await questionOf(dir, w.ref.id);
  morseDecide(dir, { qid, answers: { 'Which parser?': 'json' }, expectedRevision: 0 });
  const r = await running;
  assert.deepEqual([r.status, r.thread, r.turn, r.final, r.error], ['completed', THREAD, 'turn_1', 'PARSER=json', null]);
  assert.deepEqual(r.observed, { model: 'gpt-6.1-sol', effort: 'low', provider: 'openai' });
  assert.deepEqual(r.exit, { code: 0, signal: null }, 'the process ended after the turn, when the client closed it');
  assert.deepEqual(threads, [THREAD]);
  const got = sent(outFile);
  assert.deepEqual(got.find((m) => m.method === 'thread/start').params.config, { model_reasoning_effort: 'low', [USER_INPUT_FEATURE]: true });
  assert.deepEqual(got.find((m) => m.id === 0 && !m.method), { id: 0, result: { answers: { parser: { answers: ['json'] } } } });
  assert.equal(load(dir).state.questions[qid].state, 'resolved');
});

test('a managed turn without the user-input feature asks nothing, and a completion read with turn/start\'s response still ends it', async (t) => {
  const { dir, home } = bridge(t);
  const w = enroll(dir, { project: '/work/p', provider: 'codex', native: '4444-thread', mode: 'app-server', version: BUILD });
  const outFile = join(dir, 'server-got.jsonl');
  const r = await runManagedTurn({ dir, credential: w.token, cwd: dir, brief: 'b', home, codex: process.execPath, args: [FIXTURE, 'app-server'], env: hermeticEnv({ FIXTURE_OUT: outFile }), pumpMs: 20 });
  assert.deepEqual([r.status, r.final, r.exit], ['completed', 'PARSER=unavailable', { code: 0, signal: null }]);
  assert.equal(sent(outFile).find((m) => m.method === 'thread/start').params.config, undefined, 'no feature, no effort: no thread config');
  assert.deepEqual(Object.keys(load(dir).state.questions), []);
});

test('a managed turn stopped while a question is pending ends interrupted, unanswered and unsuccessful', async (t) => {
  const { dir, home } = bridge(t);
  const w = enroll(dir, { project: '/work/p', provider: 'codex', native: '2222-thread', mode: 'app-server', version: BUILD });
  const outFile = join(dir, 'server-got.jsonl'), stop = new AbortController();
  const running = runManagedTurn({ dir, credential: w.token, cwd: dir, brief: 'b', userInput: true, home, signal: stop.signal,
    codex: process.execPath, args: [FIXTURE, 'app-server'], env: hermeticEnv({ FIXTURE_OUT: outFile, FIXTURE_SCENARIO: 'interrupt' }), pumpMs: 20 });
  morseDecide(dir, { qid: await questionOf(dir, w.ref.id), answers: { 'Which parser?': 'yaml' }, expectedRevision: 0 });
  const pendingQ = await questionOf(dir, w.ref.id, 'Which colour?');
  stop.abort();
  const r = await running;
  assert.deepEqual([r.status, r.final], ['interrupted', 'PARSER=yaml']);
  assert.equal(load(dir).state.questions[pendingQ].state, 'stale');
  assert.deepEqual(sent(outFile).filter((m) => m.id === 1 && !m.method), [], 'no late answer to the cleared request');
  assert.ok(sent(outFile).some((m) => m.method === 'turn/interrupt' && m.params.turnId === 'turn_1'));
});

test('a message reaches a codex session at a turn boundary', async (t) => {
  const { dir, home } = bridge(t);
  const repo = join(dir, 'repo');
  assert.equal(spawnExited('git', ['init', '-q', repo], { env: hermeticEnv() }).status, 0); hermeticGit(repo);
  const at = { project: repo, version: BUILD };
  const codexS = enroll(dir, { ...at, provider: 'codex', native: '5555-thread', mode: 'app-server' });
  const claude = enroll(dir, { ...at, provider: 'claude', native: 'claude-sender', mode: 'interactive' });
  const exec = enroll(dir, { ...at, provider: 'codex', native: 'exec-run', mode: 'exec' });
  // `orbit morse send` and `orbit morse inbox` as the session's own shell runs them: its launcher's credential in its environment.
  const morse = (who, ...words) => spawnExited(process.execPath, [MORSE, ...words], { cwd: repo, encoding: 'utf8',
    env: hermeticEnv({ HOME: home, ORBIT_MORSE_DIR: dir, ORBIT_MORSE_TOKEN: who.token, ORBIT_MORSE_SESSION: who.ref.id }) });
  const sendAs = (who, text) => { const r = morse(who, 'send', codexS.ref.id, text, '--json'); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout).id; };
  const delivery = (id) => { const m = load(dir).state.messages[id]; return [m.delivery, m.via]; };
  const session = (outFile, extra = {}) => runManagedSession({ dir, credential: extra.token ?? codexS.token, cwd: repo, home, codex: process.execPath, args: [FIXTURE, 'app-server'], pumpMs: 20, ...extra,
    env: hermeticEnv({ FIXTURE_OUT: outFile, ...(extra.scenario ? { FIXTURE_SCENARIO: extra.scenario } : {}) }) });

  // While the brief's turn runs (it waits on a question), a Claude session and a Codex session send: nothing is
  // injected mid-turn. At the boundary both go in one new turn on the same thread, stamped with sender and id.
  const first = join(dir, 'first.jsonl');
  const running = session(first, { brief: 'import the fixtures', userInput: true });
  const qid = await questionOf(dir, codexS.ref.id);
  const fromClaude = sendAs(claude, 'the parser is settled: use json');
  const fromCodex = sendAs(exec, 'I own the importer tests');
  assert.deepEqual(delivery(fromClaude), ['pending', null], 'not delivered while the turn runs');
  morseDecide(dir, { qid, answers: { 'Which parser?': 'json' }, expectedRevision: 0 });
  const r = await running;
  assert.deepEqual([r.status, r.thread, r.exit], ['completed', THREAD, { code: 0, signal: null }]);
  assert.deepEqual(r.turns.map((x) => [x.kind, x.status]), [['brief', 'completed'], ['messages', 'completed']]);
  assert.deepEqual(r.turns[1].messages, [fromClaude, fromCodex]);
  assert.equal(r.turns[1].final, `NOTICE=${fromClaude},${fromCodex}`, 'the model\'s completed output quotes both ids');
  const starts = sent(first).filter((m) => m.method === 'turn/start');
  assert.deepEqual(starts.map((m) => m.params.threadId), [THREAD, THREAD], 'the same thread');
  assert.match(starts[1].params.input[0].text, new RegExp(`from ${claude.ref.id}: the parser is settled: use json \\(${fromClaude}\\)`));
  assert.match(starts[1].params.input[0].text, new RegExp(`from ${exec.ref.id}: I own the importer tests \\(${fromCodex}\\)`));
  assert.deepEqual([delivery(fromClaude), delivery(fromCodex)], [['delivered', 'codex-app-server'], ['delivered', 'codex-app-server']]);

  // The child has exited: a replacement, under a new incarnation of the session, resumes the recorded thread by id and
  // delivers the next message there.
  const later = sendAs(claude, 'rebase before you push');
  const replacement = enroll(dir, { ...at, provider: 'codex', native: '5555-thread', mode: 'app-server' }).token;
  const woken = join(dir, 'woken.jsonl');
  const w = await session(woken, { thread: THREAD, token: replacement });
  assert.deepEqual([w.status, w.thread, w.turns.map((x) => x.messages)], ['completed', THREAD, [[later]]]);
  assert.equal(w.final, `NOTICE=${later}`);
  assert.deepEqual(sent(woken).filter((m) => /^thread\//.test(m.method)).map((m) => [m.method, m.params.threadId]), [['thread/resume', THREAD]], 'resumed, not a fresh thread');
  assert.deepEqual(delivery(later), ['delivered', 'codex-app-server']);

  // A replacement whose turn/start fails delivers nothing: the message stays pending for the next boundary.
  const refused = sendAs(exec, 'still there?');
  const f = await session(join(dir, 'refused.jsonl'), { thread: THREAD, scenario: 'refuse-turn', token: replacement });
  assert.deepEqual([f.status, f.error], ['failed', 'turn refused']);
  assert.deepEqual(delivery(refused), ['pending', null]);
  const stale = await session(join(dir, 'stale.jsonl'), { thread: THREAD });
  assert.deepEqual([stale.status, delivery(refused)], ['idle', ['pending', null]], 'the retired incarnation delivers nothing');
  const idle = await session(join(dir, 'idle.jsonl'), { thread: THREAD, deliver: false, token: replacement });
  assert.deepEqual([idle.status, idle.turns], ['idle', []], 'a wake with nothing to deliver starts no turn');

  // An exec session gets no turn from Orbit: its messages wait in `orbit morse inbox`, which delivers them.
  const forExec = morse(claude, 'send', exec.ref.id, 'your run is next', '--json');
  const execMsg = JSON.parse(forExec.stdout).id;
  const inbox = morse(exec, 'inbox');
  assert.equal(inbox.status, 0, inbox.stderr);
  assert.match(inbox.stdout, new RegExp(`from ${claude.ref.id}: your run is next \\(${execMsg}\\)`));
  assert.deepEqual([load(dir).state.messages[execMsg].delivery, load(dir).state.messages[execMsg].via], ['delivered', 'prose']);
});

test('a managed turn on an app-server that cannot start, or exits mid-turn, fails and says why', async (t) => {
  const { dir, home } = bridge(t);
  const w = enroll(dir, { project: '/work/p', provider: 'codex', native: '3333-thread', mode: 'app-server', version: BUILD });
  const missing = await runManagedTurn({ dir, credential: w.token, cwd: dir, brief: 'b', home, codex: join(dir, 'no-such-codex'), env: hermeticEnv(), pumpMs: 20 });
  assert.equal(missing.status, 'failed');
  assert.match(missing.error, /ENOENT/);
  const crash = await runManagedTurn({ dir, credential: w.token, cwd: dir, brief: 'b', home, codex: process.execPath,
    args: ['-e', 'process.stdin.once("data", () => process.exit(3))'], env: hermeticEnv(), pumpMs: 20 });
  assert.deepEqual([crash.status, crash.error, crash.exit], ['unstarted', 'app-server exited 3', { code: 3, signal: null }]);
});

test('a reply that fails to write is uncertain, kept for reconciliation, not silently lost', (t) => {
  const { dir, b } = bridge(t, { failReply: true });
  const opened = b.onMessage(input());
  morseDecide(dir, { qid: opened.id, answers: { 'Which parser?': 'json' }, expectedRevision: 0 });
  b.pump();
  const { state } = load(dir);
  assert.equal(state.questions[opened.id].delivery, 'uncertain');
  assert.equal(Object.values(state.actions)[0].state, 'uncertain');
});

const observed = () => readFileSync('docs/research/morse-codex-app-server.jsonl', 'utf8').trim().split('\n').map(JSON.parse);

test('the bridge answers real 0.169.0 Plan and Default requests with the observed accepted envelope', (t) => {
  const messages = observed();
  for (const [connection, answer, blocking] of [[3, 'json', true], [5, 'yaml', false]]) {
    const { dir, b, wire } = bridge(t);
    const request = messages.find(r => r.connection === connection && r.message.method === 'item/tool/requestUserInput').message;
    assert.equal(request.id, 0, 'the real server starts its own request ids at zero');
    assert.equal(request.params.isBlocking, blocking);
    const opened = b.onMessage(request);
    assert.deepEqual(load(dir).state.questions[opened.id].question.provider_request, {
      thread: request.params.threadId, turn: request.params.turnId, item: request.params.itemId, request: '0',
    });
    morseDecide(dir, { qid: opened.id, answers: { 'Which parser?': answer }, expectedRevision: 0 });
    b.pump();
    const accepted = messages.find(r => r.connection === connection && r.direction === 'client' && r.message.id === request.id).message;
    assert.deepEqual(wire, [accepted]);
    const resolved = messages.find(r => r.connection === connection && r.message.method === 'serverRequest/resolved').message;
    b.onMessage(resolved);
    assert.equal(load(dir).state.questions[opened.id].state, 'resolved');
    const final = messages.find(r => r.connection === connection && r.message.method === 'turn/completed').message;
    assert.equal(final.params.turn.status, 'completed');
    assert.ok(final.params.turn.items.some(item => item.text === (blocking ? 'PARSER=json' : 'DEFAULT_PARSER=yaml')));
  }
});

test('real interrupt completion before request resolution makes the unanswered question stale', (t) => {
  const { dir, b, wire } = bridge(t);
  const messages = observed().filter(r => r.connection === 3);
  const request = messages.find(r => r.message.method === 'item/tool/requestUserInput' && r.message.id === 1).message;
  const opened = b.onMessage(request);
  const ended = messages.findIndex(r => r.message.method === 'turn/completed' && r.message.params.turn.status === 'interrupted');
  const resolved = messages.findIndex(r => r.message.method === 'serverRequest/resolved' && r.message.params.requestId === 1);
  assert.ok(ended >= 0 && resolved > ended, 'observed wire order differs from the old fixture order');
  b.onMessage(messages[ended].message);
  b.onMessage(messages[resolved].message);
  assert.equal(load(dir).state.questions[opened.id].state, 'stale');
  assert.throws(() => morseDecide(dir, { qid: opened.id, answers: { 'Which colour?': 'blue' }, expectedRevision: 0 }), { code: 'closed' });
  assert.deepEqual(b.pump(), []);
  assert.deepEqual(wire, []);
});

test('orbit config check takes morse.codex as exec or app-server and refuses any other value', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'morse-codex-config-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, '.orbit'));
  assert.equal(spawnExited('git', ['init', '-q', dir], { env: hermeticEnv() }).status, 0); hermeticGit(dir);
  const check = (codex) => {
    writeFileSync(join(dir, '.orbit', 'config.json'), JSON.stringify({ orbit: 1, name: 'x', branches: { base: 'main', protected: ['main'] }, morse: { enabled: true, ...(codex === undefined ? {} : { codex }) } }));
    return spawnExited(process.execPath, [CONFIG, 'check', dir], { env: hermeticEnv(), encoding: 'utf8' });
  };
  for (const codex of [undefined, 'exec', 'app-server']) assert.equal(check(codex).status, 0, `${codex}: ${check(codex).stderr}`);
  for (const codex of ['appserver', 'acp', true]) {
    const bad = check(codex);
    assert.notEqual(bad.status, 0, String(codex));
    assert.match(bad.stderr, /morse\.codex: exec or app-server/);
  }
});
