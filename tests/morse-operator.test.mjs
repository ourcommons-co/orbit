// Operator surface contracts: real durable state, fixture model responses, and isolated process ownership.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { emitKeypressEvents } from 'node:readline';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ptyRunFixture } from './helpers/pty-run.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { ask, close, decide, enroll, propose, recordReceipt } from '../lib/morse/broker.mjs';
import { load, readState, transact, JOURNAL, CHECKPOINT } from '../lib/morse/store.mjs';
import { projectLeadGrant, budgetAllows } from '../lib/morse/grant.mjs';
import { reserveTurn, finishTurn } from '../lib/morse/turns.mjs';
import { readEvidence, exportEvidence } from '../lib/morse/evidence.mjs';
import { currentSuggestion, submissionToken, answersFit } from '../lib/morse/answers.mjs';
import { addNote, guidanceFor, withdrawNote, refreshGuidance } from '../lib/morse/guidance.mjs';
import { heartbeat, startHost, tick } from '../lib/morse/host.mjs';
import { hostHealth, processBirth } from '../lib/morse/process.mjs';
import { setupMorse, effectiveSettings } from '../lib/morse/settings.mjs';
import { startBackground, stopBackground } from '../lib/morse/service.mjs';
import { createDiscussion, readDiscussion, discuss } from '../lib/morse/discussion.mjs';
import { contextData, invokeClaude } from '../lib/morse/reasoning.mjs';
import { reviewDocument } from '../lib/morse/review.mjs';
import { operatorView } from '../lib/morse/attention.mjs';
import { respond, discoveredSessions } from '../ops/morse_panel.mjs';
import { MOUSE_OFF, MOUSE_ON, viewText, pick, renderPicker, plain, decodeInput } from '../ops/morse_terminal.mjs';
import { morseRow } from '../ops/morse_row.mjs';
import { morseModel } from '../ops/morse_home.mjs';
import { textCols } from '../ops/markdown_view.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const items = [{ question: 'Which parser?', options: [{ label: 'yaml' }, { label: 'json' }] }];
function fixture(t, config = {}) {
  const main = realpathSync(mkdtempSync(join(tmpdir(), 'morse-operator-')));
  t.after(() => rmSync(main, { recursive: true, force: true }));
  mkdirSync(join(main, '.orbit')); mkdirSync(join(main, 'home'));
  const env = hermeticEnv({ HOME: join(main, 'home') });
  execFileSync('git', ['init', '-q', main], { env }); hermeticGit(main);
  writeFileSync(join(main, '.orbit/config.json'), JSON.stringify(config));
  const dir = join(main, '.orbit/morse');
  return { main, dir, env };
}
const grant = dir => transact(dir, (_s, emit) => emit('grant.set', { grant: projectLeadGrant({ project: '/fixture' }) }));
function question(dir, extra = {}) {
  const worker = enroll(dir, { project: '/fixture', provider: 'claude', native: 'worker', mode: 'headless', task: 'T-A' });
  return ask(dir, { credential: worker.token, items, ...extra }).id;
}
const entry = (dir, id) => load(dir).state.questions[id];
const token = (dir, id) => submissionToken(load(dir).state, entry(dir, id));
const proposal = (dir, id, answer = 'yaml') => ({ v: 1, question: id, question_revision: entry(dir, id).revision, action: 'answer', answers: { 'Which parser?': answer }, rationale: 'fixture evidence', evidence: ['fixture'], alternatives: [], grant_revision: load(dir).state.grant.revision, guidance_revision: guidanceFor(load(dir).state, 'T-A').revision, source: 'model' });
const response = structured_output => ({ code: 0, stdout: JSON.stringify({ total_cost_usd: 0.01, usage: { input_tokens: 10 }, structured_output }) });

test('storage replays v1, emits v2 and retains activity/evidence through compaction and export retries', t => {
  const { dir } = fixture(t); mkdirSync(dir);
  writeFileSync(join(dir, JOURNAL), JSON.stringify({ v: 1, seq: 1, at: new Date().toISOString(), type: 'grant.set', data: { grant: projectLeadGrant({ project: '/fixture' }) } }) + '\n');
  assert.equal(load(dir).state.grant.revision, 1);
  const before = process.env.ORBIT_MORSE_COMPACT_BYTES; process.env.ORBIT_MORSE_COMPACT_BYTES = '1';
  try { addNote(dir, { text: 'Use the documented parser.', until: 'never' }); } finally { if (before === undefined) delete process.env.ORBIT_MORSE_COMPACT_BYTES; else process.env.ORBIT_MORSE_COMPACT_BYTES = before; }
  const cp = JSON.parse(readFileSync(join(dir, CHECKPOINT)));
  assert.equal(cp.v, 2); assert.equal(cp.state.v, 2); // v1 readers refuse both envelope and checkpoint.
  assert.equal(load(dir).state.activity.length, 2);
  assert.equal(Object.keys(load(dir).state.evidence).length, 2);
  const pending = load(dir).state.evidence;
  writeFileSync(join(dir, 'evidence.json'), JSON.stringify({ version: 1, events: pending })); // publication before crash/ack
  assert.equal(exportEvidence(dir), 2); assert.equal(exportEvidence(dir), 0);
  assert.equal(Object.keys(readEvidence(dir).events).length, 2);
  assert.equal(load(dir).state.activity.length, 2);
  transact(dir, (_s, emit) => emit('settings.saved', { enabled: true, stage: 'observe' }));
  assert.equal(JSON.parse(readFileSync(join(dir, JOURNAL), 'utf8').trim().split('\n').at(-1)).v, 2);
});

test('atomic shared reservation admits one concurrent process; unknown cost blocks inference but human answers work', async t => {
  const { dir, env } = fixture(t); grant(dir);
  const code = `import {reserveTurn} from ${JSON.stringify(new URL('../lib/morse/turns.mjs', import.meta.url).href)}; try { reserveTurn(process.argv[1],{purpose:process.argv[2]}); } catch { process.exitCode=2; }`;
  const run = purpose => new Promise(resolve => { const p = spawn(process.execPath, ['--input-type=module', '-e', code, dir, purpose], { env, stdio: 'ignore' }); p.on('close', resolve); });
  assert.deepEqual((await Promise.all([run('question'), run('conversation')])).sort(), [0, 2]);
  const s = load(dir).state, id = Object.keys(s.turns)[0];
  assert.equal(s.usage.length, 1);
  finishTurn(dir, id, { error: 'interrupted' });
  assert.match(budgetAllows(load(dir).state).reason, /unknown/);
  const q = question(dir); decide(dir, { qid: q, by: 'operator', answers: { 'Which parser?': 'yaml' }, token: token(dir, q) });
  assert.equal(entry(dir, q).delivery, 'pending');
  assert.throws(() => reserveTurn(dir, { purpose: 'review' }), /unknown/);
  assert.equal(finishTurn(dir, id, { usd: 0 }), false, 'late duplicate cannot rewrite unknown receipt');
  const tomorrow = new Date(Date.now() + 86_401_000);
  assert.ok(reserveTurn(dir, { purpose: 'conversation', now: tomorrow }));
});

test('observe does not repeat valid suggestions; changed suggestions invalidate a reviewed operator submission', async t => {
  const { dir } = fixture(t); grant(dir); const q = question(dir), { generation } = startHost(dir);
  let turns = 0;
  const opts = { generation, project: '/fixture', stage: 'observe', reasonFn: async () => { turns++; return { usd: 0, proposal: proposal(dir, q) }; } };
  await tick(dir, opts); await tick(dir, opts); assert.equal(turns, 1);
  const reviewed = token(dir, q);
  propose(dir, q, proposal(dir, q, 'json'), { generation });
  assert.throws(() => decide(dir, { qid: q, by: 'operator', answers: { 'Which parser?': 'yaml' }, token: reviewed }), { code: 'stale' });
  decide(dir, { qid: q, by: 'operator', answers: { 'Which parser?': 'json' }, token: token(dir, q) });
  assert.equal(entry(dir, q).decision.answers['Which parser?'], 'json');
});

test('delivery races require explicit correction; close fences late receipts; invalid options never save', t => {
  const { dir } = fixture(t); grant(dir); const q = question(dir);
  assert.throws(() => decide(dir, { qid: q, by: 'operator', answers: { 'Which parser?': 'toml' } }), { code: 'invalid' });
  decide(dir, { qid: q, by: 'operator', answers: { 'Which parser?': 'yaml' } });
  const reviewed = token(dir, q); recordReceipt(dir, q, 0, 'delivered', 'cli');
  assert.throws(() => decide(dir, { qid: q, by: 'operator', answers: { 'Which parser?': 'json' }, token: reviewed }), { code: 'stale' });
  assert.throws(() => close(dir, q, { by: 'operator', token: reviewed }), { code: 'stale' });
  assert.throws(() => close(dir, q, { by: 'operator', token: token(dir, q) }), { code: 'correction' });
  assert.throws(() => decide(dir, { qid: q, by: 'operator', answers: { 'Which parser?': 'json' }, token: token(dir, q) }), { code: 'correction' });
  decide(dir, { qid: q, by: 'operator', answers: { 'Which parser?': 'json' }, token: token(dir, q), correction: true });
  assert.equal(entry(dir, q).revision, 1); assert.equal(entry(dir, q).corrections.length, 1);
  close(dir, q, { by: 'operator', token: token(dir, q) });
  assert.throws(() => recordReceipt(dir, q, 1, 'applied', 'cli'), { code: 'closed' });
  assert.equal(entry(dir, q).state, 'closed');
  assert.equal(answersFit({ question: { items: [items[0], items[0]] } }, { 'Which parser?': 'yaml' }).ok, false);
  assert.equal(answersFit({ question: { items: [{ question: 'Q', multiSelect: true, options: [{ label: 'a, b' }, { label: 'c' }] }] } }, { Q: 'a, b' }).ok, false);
});

test('guidance scope, replacement, expiry and withdrawal invalidate only undelivered model decisions', t => {
  const { dir } = fixture(t); grant(dir); const q = question(dir), { generation } = startHost(dir);
  const note = addNote(dir, { text: 'Use yaml.', task: 'T-A', until: new Date(Date.now() + 60_000).toISOString() });
  assert.equal(guidanceFor(load(dir).state, 'T-B').revision, '0');
  decide(dir, { qid: q, by: 'morse', answers: { 'Which parser?': 'yaml' }, expectedRevision: 0, generation, proposal: proposal(dir, q) });
  refreshGuidance(dir, new Date(Date.now() + 61_000)); assert.equal(entry(dir, q).decision, null);
  const next = addNote(dir, { text: 'Use json.', until: 'never', replaces: [note.id] });
  assert.ok(load(dir).state.guidance[note.id].withdrawn);
  const created = Object.values(load(dir).state.evidence).find(e => e.type === 'guidance.recorded' && e.data.note.id === note.id);
  assert.equal(created.data.note.withdrawn, undefined, 'history remains immutable');
  decide(dir, { qid: q, by: 'morse', answers: { 'Which parser?': 'json' }, expectedRevision: entry(dir, q).revision, generation, proposal: proposal(dir, q, 'json') });
  recordReceipt(dir, q, entry(dir, q).revision, 'delivered', 'cli');
  withdrawNote(dir, next.id, 'Changed direction'); assert.ok(entry(dir, q).decision, 'delivered answer needs a correction');
  const before = load(dir).state.seq;
  assert.throws(() => addNote(dir, { text: 'x'.repeat(4000), until: 'never' }), /4,000/); assert.equal(load(dir).state.seq, before);
});

test('context assembly preserves mandatory guidance/question, omits whole optional sections and stays valid JSON', () => {
  const text = contextData({ question: 'Q', operator_guidance: [{ text: 'Use yaml' }] }, { giant: 'x'.repeat(30_000), small: 'present' });
  const data = JSON.parse(text); assert.equal(data.question, 'Q'); assert.equal(data.small, 'present'); assert.deepEqual(data.omitted, ['giant']); assert.ok(text.length <= 24000);
  assert.throws(() => contextData({ question: 'x'.repeat(24000) }), /Mandatory/);
});

test('named conversation survives restart, uses bounded snapshots and cannot execute a proposed operator action', async t => {
  const { dir, env } = fixture(t); grant(dir); const q = question(dir), id = createDiscussion(dir, 'Parser discussion');
  let prompt;
  const invoke = async args => { prompt = args.prompt; assert.equal(args.schema.properties.reply.maxLength, 12000); return response({ reply: 'I suggest recording guidance to use yaml.', summary: 'Discussed parser choice.' }); };
  await discuss(dir, id, 'Help choose a parser', { env, invoke });
  assert.match(prompt, /no execution authority/); assert.equal(readDiscussion(dir, id).turns.length, 2);
  assert.equal(entry(dir, q).decision, null); assert.deepEqual(load(dir).state.guidance, {});
  await discuss(dir, id, 'Continue', { env, invoke }); assert.match(prompt, /Discussed parser choice/); assert.equal(readDiscussion(dir, id).turns.length, 4);
  assert.equal(load(dir).state.usage.length, 2);
  await assert.rejects(discuss(dir, id, 'Malformed', { env, invoke: async () => response({ reply: 4 }) }), /valid conversation/);
  assert.equal(readDiscussion(dir, id).turns.at(-1).state, 'failed');
});

test('review refuses unsupported isolation and stale evidence; valid receipt records exact artifacts and advisory scope', async t => {
  const { main, dir, env } = fixture(t); grant(dir);
  const file = join(main, 'plan.md'), source = join(main, 'code.txt'), manifest = join(main, 'manifest.json');
  writeFileSync(file, 'Plan with acceptance criteria.'); writeFileSync(source, 'source snapshot');
  const sha256 = createHash('sha256').update('source snapshot').digest('hex');
  writeFileSync(manifest, JSON.stringify({ version: 1, sources: [{ path: source, sha256 }] }));
  await assert.rejects(reviewDocument(main, dir, { file, env }), /unavailable/);
  assert.equal(load(dir).state.usage.length, 0);
  const result = { paraphrase: 'This plan changes a parser.', findings: [{ severity: 'major', location: 'Acceptance', finding: 'Add a failure case.' }] };
  const receipt = await reviewDocument(main, dir, { file, mode: 'linked', manifest, env, invoke: async args => { assert.equal(args.project, main); assert.match(args.prompt, /source snapshot/); return response(result); } });
  assert.equal(receipt.status, 'complete'); assert.equal(receipt.advisory, true); assert.equal(receipt.sources[0].sha256, sha256); assert.equal(receipt.configuration.executed_model, null);
  assert.equal(JSON.parse(readFileSync(receipt.path)).result.findings.length, 1);
  const stale = await reviewDocument(main, dir, { file, mode: 'linked', manifest, env, invoke: async () => { writeFileSync(file, 'changed'); return response(result); } });
  assert.equal(stale.status, 'failed'); assert.match(stale.error, /stale/);
  const doc = await reviewDocument(main, dir, { file, env: { ...env, ANTHROPIC_API_KEY: 'fixture' }, apiIsolation: true, invoke: async args => { assert.equal(args.bare, true); assert.doesNotMatch(args.prompt, /source snapshot/); return response(result); } });
  assert.equal(doc.status, 'complete');
});

test('setup is local, repository policy is a ceiling, and retry never renews a revoked grant', t => {
  const { main, dir, env } = fixture(t, { morse: { stage: 'answer' } });
  const file = join(main, '.orbit/config.json'), original = readFileSync(file, 'utf8');
  setupMorse(main, { dir }); assert.equal(effectiveSettings(main, env).enabled, true); assert.equal(readFileSync(file, 'utf8'), original);
  setupMorse(main, { dir, stage: 'answer' }); assert.equal(effectiveSettings(main, env).stage, 'answer');
  assert.throws(() => setupMorse(main, { dir, stage: 'coordinate' }), /ceiling/);
  transact(dir, (s, emit) => emit('grant.revoked', { id: s.grant.id, reason: 'operator' }));
  assert.throws(() => setupMorse(main, { dir }), /revoked/);
  const disabled = fixture(t, { morse: { enabled: false } }); assert.throws(() => setupMorse(disabled.main, { dir: disabled.dir }), /disables/);
});

test('the saved provider survives a save that names none', t => {
  const { main, dir, env } = fixture(t);
  const provider = () => effectiveSettings(main, env).provider;
  assert.equal(provider(), 'claude');
  setupMorse(main, { dir, stage: 'observe' });
  const config = join(main, '.orbit/config.json');
  writeFileSync(config, JSON.stringify({ morse: { provider: 'codex' } }));
  assert.equal(provider(), 'codex', 'a stage-only save still follows the project default');
  writeFileSync(config, JSON.stringify({ morse: { provider: 'claude' } }));
  setupMorse(main, { dir, provider: 'codex' });
  assert.equal(provider(), 'codex');
  setupMorse(main, { dir, stage: 'observe' });
  assert.equal(provider(), 'codex');
});

test('an invalid launch provider saves no settings or grant', t => {
  const { main, dir } = fixture(t);
  for (const provider of ['mirror', 'gpt', '']) {
    assert.throws(() => setupMorse(main, { dir, provider }), /--provider is one of claude, codex/);
    assert.equal(existsSync(join(dir, JOURNAL)), false);
  }
});

test('health distinguishes running, overdue progress and PID reuse without claiming ownership', t => {
  const { dir } = fixture(t); grant(dir); const started = new Date();
  const { generation } = startHost(dir, { identity: 'birth', interval: 1, now: started }); const state = load(dir).state;
  // Progress is the journal heartbeat: a start beats once, and each tick beats again.
  assert.equal(hostHealth(dir, state, { birth: () => 'birth', now: +started }).label, 'Running');
  assert.equal(hostHealth(dir, state, { birth: () => 'birth', now: +started + 20_000 }).label, 'Unresponsive');
  heartbeat(dir, { generation, now: new Date(+started + 18_000) });
  assert.equal(hostHealth(dir, load(dir).state, { birth: () => 'birth', now: +started + 20_000 }).label, 'Running');
  assert.equal(hostHealth(dir, state, { birth: () => 'other' }).label, 'Stopped');
  assert.equal(hostHealth(dir, state, { birth: () => { throw new Error('ps failed'); } }).label, 'Status unavailable');
  const v = operatorView(dir, { state, discovered: [{ provider: 'codex', native: 'old' }] });
  assert.equal(v.sessions[0].connected, false); assert.match(v.sessions[0].recovery, /new session/);
});

test('host-exit explains a dead generation in the pane, HOME and MORSE row and is folded on takeover', t => {
  const { dir } = fixture(t);
  // The test pid now belongs to a different process than the one named by the journal.
  const pid = process.pid, identity = 'previous process birth';
  const { generation } = startHost(dir, { pid, identity });
  const state = load(dir).state, file = join(dir, 'host-exit.json');
  const reason = 'Journal version 3. Orbit was updated; restart Morse with orbit morse start';
  const note = { generation, pid, identity, code: 'version', at: new Date().toISOString(), reason };
  for (const mismatch of [{ generation: generation + 1 }, { pid: pid + 1 }, { identity: 'another birth' }]) {
    writeFileSync(file, JSON.stringify({ ...note, ...mismatch }));
    assert.equal(readState(dir).state.host.state, 'running');
    assert.equal(hostHealth(dir, state, { birth: () => null }).reason, 'The recorded host process has exited');
  }
  writeFileSync(file, JSON.stringify(note));
  assert.equal(hostHealth(dir, state, { birth: () => identity }).label, 'Running');
  assert.equal(hostHealth(dir, state, { birth: () => { throw new Error('unavailable'); } }).label, 'Status unavailable');
  assert.deepEqual(hostHealth(dir, state, { birth: () => null }), { label: 'Stopped', reason });
  assert.deepEqual(operatorView(dir, { state }).health, { label: 'Stopped', reason });
  const projected = readState(dir).state;
  assert.equal(projected.host.stopped, note.at);
  assert.equal(morseModel(projected).status.reason, reason);
  assert.match(morseRow(projected), /^needs\tMORSE · ○ stopped for an update/);
  assert.equal(load(dir).state.host.state, 'running', 'readers left the journal alone');
  assert.equal(startHost(dir).generation, generation + 1);
  const batch = JSON.parse(readFileSync(join(dir, JOURNAL), 'utf8').trim().split('\n').at(-1));
  assert.deepEqual(batch.records.map(r => [r.type, r.data.generation]), [['host.stopped', generation], ['host.started', generation + 1]]);
  assert.equal(batch.records[0].data.reason, reason);
  assert.equal(existsSync(file), false);
});

test('host-exit for a process still alive leaves it running even with overdue progress', t => {
  const { dir } = fixture(t), now = new Date(Date.now() - 3_600_000);
  const { generation } = startHost(dir, { now });
  const h = load(dir).state.host;
  writeFileSync(join(dir, 'host-exit.json'), JSON.stringify({ generation, pid: h.pid, identity: h.identity, code: 'version', at: now.toISOString(), reason: 'an old note' }));
  assert.equal(readState(dir).state.host.state, 'running');
  assert.equal(hostHealth(dir, load(dir).state).label, 'Unresponsive');
});

test('background host starts empty, acknowledges readiness, duplicate start attaches and stop preserves worker records', async t => {
  const { main, dir, env } = fixture(t); setupMorse(main, { dir });
  t.after(() => { try { stopBackground(dir); } catch {} });
  const first = await startBackground(main, dir, { env }); assert.equal(first.ready, true);
  const second = await startBackground(main, dir, { env }); assert.equal(second.pid, first.pid); assert.equal(second.attached, true);
  const worker = enroll(dir, { project: main, provider: 'claude', native: 'alive', mode: 'headless' });
  stopBackground(dir); assert.equal(load(dir).state.host.state, 'stopped'); assert.ok(Object.values(load(dir).state.sessions).some(s => s.ref.id === worker.ref.id));
  for (let i = 0; i < 100 && processBirth(first.pid); i++) await new Promise(r => setTimeout(r, 30));
  assert.equal(processBirth(first.pid), null);
});

test('answer UI collects positional single, multiple and text choices, then requires explicit review', async t => {
  const { dir } = fixture(t); const q = question(dir, { items: [items[0], { question: 'Formats?', options: [{ label: 'a' }, { label: 'b' }], multiSelect: true }, { question: 'Reason?' }] });
  const calls = [], choices = ['Answer', 1, [0, 1], 'Answer'];
  await respond({ dir }, q, { viewText: async (title, text) => calls.push([title, text]), pick: async () => choices.shift(), textInput: async () => 'Fixture evidence' });
  assert.deepEqual(entry(dir, q).decision.answers, { 'Which parser?': 'json', 'Formats?': 'a, b', 'Reason?': 'Fixture evidence' });
  assert.ok(calls.find(([title]) => title === 'Review your answers'));
  const next = question(dir, { items: [{ question: 'Continue?' }] });
  await respond({ dir }, next, { viewText: async () => {}, pick: async () => 'Leave waiting' }); assert.equal(entry(dir, next).decision, null);
});

// Observe the actual first frame rather than guessing when the terminal's opening drain has finished.
function firstFrame(output) {
  return new Promise(resolve => {
    const write = output.write;
    output.write = function (text) {
      const result = write.call(this, text);
      if (String(text).includes('\x1b[2J\x1b[H')) { output.write = write; resolve(); }
      return result;
    };
  });
}

test('keyboard selection stays put on updates; narrow rendering strips injected controls', async () => {
  const input = new EventEmitter(), output = new EventEmitter(); Object.assign(input, { isTTY: true, isRaw: false, setRawMode(v) { this.isRaw = v; }, resume() {}, pause() {} });
  let screen = ''; Object.assign(output, { isTTY: true, columns: 32, rows: 12, write(s) { screen += s; } });
  const ready = firstFrame(output);
  const pending = pick('Question', [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }], { input, output, multi: true });
  await ready;
  input.emit('keypress', '', { name: 'down' }); input.emit('keypress', '', { name: 'space' }); output.emit('resize'); input.emit('keypress', '', { name: 'return' });
  assert.deepEqual(await pending, ['b']); assert.equal(input.isRaw, false); assert.match(plain(screen), /\[x\] B/);
  for (const width of [20, 40, 80]) {
    const rendered = plain(renderPicker({ title: 'Morse', rows: [{ label: '\x1b[31mBad\x1b[0m '.repeat(40) }], width, height: 12 }));
    assert.ok(rendered.split('\n').every(line => textCols(line) <= width));
  }
});


// EN-MWLIA1WUPNIL: number keys, tab and SGR mouse reports in the shared picker. One key or click only selects; a
// double-click opens as enter does; the answer is saved only on the review screen.
test('number keys and clicks pick an option without saving it', async t => {
  let clock = 1000;
  const terminal = () => {
    const input = new EventEmitter(), output = new EventEmitter();
    Object.assign(input, { isTTY: true, isRaw: false, setRawMode(v) { this.isRaw = v; }, resume() {}, pause() {} });
    Object.assign(output, { isTTY: true, columns: 60, rows: 14, screen: '', write(s) { this.screen += s; } });
    return { input, output };
  };
  const press = (x, y) => `\x1b[<0;${x};${y}M\x1b[<0;${x};${y}m`;
  // The newest drawn screen's selected row (each draw clears the screen first; closing clears it once more).
  const selectedRow = (screen) => screen.split('\x1b[2J\x1b[H').map(plain).filter((s) => /^▶/m.test(s)).at(-1)?.split('\n').find((l) => l.startsWith('▶'));
  const rows = [{ label: 'yaml (Morse suggestion)', value: 0 }, { label: 'json', value: 1 }, { label: 'toml', value: 2 }];

  // Keys: 2 and 3 select their rows, tab moves on, and none of them opens the row.
  let io = terminal();
  let ready = firstFrame(io.output);
  let pending = pick('Which parser?', rows, { input: io.input, output: io.output, selected: 0, now: () => clock });
  await ready;
  assert.ok(io.output.screen.startsWith(MOUSE_ON), 'mouse reporting goes on as the picker draws');
  assert.match(selectedRow(io.output.screen), /▶ 1 {2}yaml \(Morse suggestion\)/, "Morse's suggestion is preselected");
  io.input.emit('data', '2'); assert.match(selectedRow(io.output.screen), /▶ 2 {2}json/);
  io.input.emit('data', '\t'); assert.match(selectedRow(io.output.screen), /▶ 3 {2}toml/);
  io.input.emit('data', '9'); assert.match(selectedRow(io.output.screen), /▶ 3 {2}toml/, 'a number past the rows does nothing');
  io.input.emit('data', '\x1b[A'); assert.match(selectedRow(io.output.screen), /▶ 2 {2}json/);
  io.input.emit('data', '\x1b[B'); assert.match(selectedRow(io.output.screen), /▶ 3 {2}toml/);
  io.input.emit('data', '\x1b[Z'); assert.match(selectedRow(io.output.screen), /▶ 2 {2}json/);
  io.input.emit('data', '1'); assert.match(selectedRow(io.output.screen), /▶ 1 {2}yaml/);
  // A single click selects (row 4 of the screen is the second row); a click on the hint line, the title or a
  // divider does nothing; a mouse report's digits never count as number keys.
  io.input.emit('data', press(5, 4)); assert.match(selectedRow(io.output.screen), /▶ 2 {2}json/);
  for (const y of [1, 2, 13, 14]) { io.input.emit('data', press(5, y)); assert.match(selectedRow(io.output.screen), /▶ 2 {2}json/, `a click on screen row ${y} does nothing`); }
  // Two presses on one row more than 500 ms apart are two single clicks; within 500 ms, a double-click opens it.
  clock += 600; io.input.emit('data', press(5, 5)); clock += 600; io.input.emit('data', press(5, 5));
  assert.match(selectedRow(io.output.screen), /▶ 3 {2}toml/, 'slow clicks only select');
  clock += 100; io.input.emit('data', press(5, 5));
  assert.equal(await pending, 2, 'a double-click opens the row it is on');
  assert.ok(io.output.screen.includes(MOUSE_OFF), 'mouse reporting goes off as the picker closes');
  assert.equal(io.input.isRaw, false);
  assert.match(plain(io.output.screen), /1-9 pick · tab next/);

  // Escape and ctrl-c leave with nothing, and turn mouse reporting off too.
  for (const leave of ['\x1b', '\x03']) {
    io = terminal();
    ready = firstFrame(io.output);
    pending = pick('Which parser?', rows, { input: io.input, output: io.output });
    await ready;
    io.input.emit('data', leave);
    assert.equal(await pending, null);
    assert.ok(io.output.screen.endsWith(`${MOUSE_OFF}\x1b[2J\x1b[H`), 'off before the screen clears');
  }

  // Through the answer flow: a double-click on an option opens the review, and nothing is saved until it confirms.
  const { dir } = fixture(t); grant(dir); const q = question(dir);
  io = terminal();
  const titles = [];
  const ui = {
    viewText: async (title, text) => { titles.push(title); },
    textInput: async () => '',
    pick: async (title, choices, options = {}) => {
      titles.push(title);
      const ready = firstFrame(io.output);
      const p = pick(title, choices, { ...options, input: io.input, output: io.output, now: () => clock });
      await ready;
      if (title === 'Choose an action') io.input.emit('data', '\r');
      else if (title === 'Which parser?') { clock += 1000; io.input.emit('data', press(5, 4)); clock += 100; io.input.emit('data', press(5, 4)); }
      else if (title === 'Save these answers?') io.input.emit('data', '\x1b');
      return p;
    },
  };
  await respond({ dir }, q, ui);
  assert.deepEqual(titles, ['Question', 'Choose an action', 'Which parser?', 'Review your answers', 'Save these answers?']);
  assert.equal(entry(dir, q).decision, null, 'a double-click reached the review, which was left: nothing saved');
});

test('provider runner disables tools, uses an empty directory, removes it and enforces the deadline', async t => {
  const { main, env } = fixture(t), cli = join(main, 'fixture-provider'), receipt = join(main, 'invocation.json');
  writeFileSync(cli, `#!${process.execPath}\nconst fs=require('fs');fs.writeFileSync(${JSON.stringify(receipt)},JSON.stringify({cwd:process.cwd(),args:process.argv.slice(2)}));process.stdin.resume();process.stdin.on('end',()=>console.log(JSON.stringify({structured_output:{reply:'ok',summary:''}})));`); chmodSync(cli, 0o755);
  const r = await invokeClaude({ prompt: 'fixture', model: 'fixture-model', timeout: 5000, claude: cli, env });
  assert.equal(r.code, 0); const call = JSON.parse(readFileSync(receipt));
  assert.equal(call.args[call.args.indexOf('--tools')+1], ''); assert.ok(call.args.includes('--strict-mcp-config')); assert.ok(call.args.includes('--no-session-persistence'));
  assert.notEqual(call.cwd, main); assert.throws(() => readFileSync(join(call.cwd, 'anything')), { code: 'ENOENT' });
  writeFileSync(cli, `#!${process.execPath}\nsetInterval(()=>{},1000);`);
  const timed = await invokeClaude({ prompt: 'fixture', model: 'fixture-model', timeout: 100, claude: cli, env });
  assert.notEqual(timed.code, 0); assert.match(timed.stderr, /deadline/);
});

test('legacy zero cost is ambiguous and cannot certify a finite budget', t => {
  const { dir } = fixture(t); mkdirSync(dir);
  const g = projectLeadGrant({ project: '/fixture' }), at = new Date().toISOString();
  writeFileSync(join(dir, JOURNAL), [{ v: 1, seq: 1, at, type: 'grant.set', data: { grant: g } }, { v: 1, seq: 2, at, type: 'usage.recorded', data: { turns: 1, usd: 0 } }].map(JSON.stringify).join('\n')+'\n');
  assert.equal(load(dir).state.usage[0].usd, null); assert.match(budgetAllows(load(dir).state).reason, /unknown/);
});

test('BF-MWQ2Y1GMR9DA: respond shows a withdrawn, closed or missing question as such and returns, never throwing', async t => {
  const { dir } = fixture(t);
  const options = ['Push both now (Recommended: it is merged, and any next staging push applies it)', 'Wait: the T-XJPV7E50Q4Y2 session applies its own first', 'Defer my staging apply until after my PR merges'];
  const body = `Should I push both worktrees now, or wait for the other session? [${options.join(' | ')}]`;
  const worker = enroll(dir, { project: '/fixture', provider: 'claude', native: 'asker', mode: 'headless', task: 'T-N69RAQ8GG6H5' });
  const asked = () => ask(dir, { credential: worker.token, declared: 'ownership', items: [{ question: body, options: options.map(label => ({ label })) }] }).id;
  const withdrawn = asked(); close(dir, withdrawn, { by: 'session', credential: worker.token, reason: 'withdrawn by its asker' });
  const closed = asked(); close(dir, closed, { by: 'operator', reason: 'closed by the operator' });
  assert.deepEqual([entry(dir, withdrawn).state, entry(dir, closed).state], ['cancelled', 'closed']);
  const cases = [[withdrawn, /withdrawn by its asker/i], [closed, /closed by the operator/i], ['q-00000000-0000-4000-8000-000000000000', /no longer available/i]];
  for (const [qid, expected] of cases) {
    const shown = [], picks = [];
    const ui = { viewText: async (title, text) => shown.push([title, text]), pick: async title => { picks.push(title); return null; }, textInput: async () => '' };
    await respond({ dir }, qid, ui);   // the Ops loop runs `node ops/morse.mjs respond <id>` and reopens FOR YOU: a throw would hide the reason
    assert.equal(shown.length, 1, `${qid}: one screen, which waits for a key`);
    assert.match(shown[0][1], expected, `${qid}: the screen names the question's state`);
    assert.deepEqual(picks, [], `${qid}: nothing to answer, so no action picker`);
  }
  assert.match(await screens(dir, withdrawn), /Should I push both worktrees now/, 'the withdrawn question is still shown as asked');
  function screens(d, qid) { const out = []; return respond({ dir: d }, qid, { viewText: async (_, text) => out.push(text), pick: async () => null, textInput: async () => '' }).then(() => out.join('\n')); }
});

const reportedQuestion = 'BF-MWSO8QNFBKG2 implementation is ready for CI/landing; the task ops route records operator installation before 2026-11-30T20:46Z after a containing version tag. DRAIN-GRANT forbids worker orbit update. Renewal T-MW8JQAKLWJ1P must remain independent.';
function readingTerminal(columns = 183, rows = 42) {
  const input = new EventEmitter(), output = new EventEmitter();
  Object.assign(input, { isTTY: true, isRaw: false, setRawMode(v) { this.isRaw = v; }, resume() {}, pause() {} });
  Object.assign(output, { isTTY: true, columns, rows, screen: '', write(s) { this.screen += s; } });
  const frame = () => plain(output.screen.split('\x1b[2J\x1b[H').at(-1)).replace(/\r/g, '').split('\n');
  return { input, output, frame, ready: firstFrame(output) };
}

test('a question reads whole: wrapped by word to the display width, nothing dropped', async () => {
  for (const columns of [183, 32]) for (const text of [reportedQuestion, '界'.repeat(200), 'x'.repeat(400), 'First\n\n  indented JSON']) {
    const io = readingTerminal(columns, columns === 32 ? 12 : 42);
    const pending = viewText('Question', text, io);
    await io.ready;
    try {
      // Advance one row at a time, collecting just the first visible text row; then append the final viewport.
      const read = [];
      let previous = '';
      for (let i = 0; i < 500; i++) {
        const frame = io.frame();
        assert.ok(frame.every(row => textCols(row) <= columns), frame.join('\n'));
        assert.ok(frame.length <= io.output.rows, 'the trailing newline never scrolls the title off');
        const screen = frame.join('\n');
        assert.doesNotMatch(screen, /…/);
        const hint = frame.findIndex(row => /↑↓/.test(row));
        assert.ok(hint > 2, 'a separate scrolling hint follows the text');
        const body = frame.slice(2, hint - 1);
        io.input.emit('data', '\x1b[B');
        if (io.frame().join('\n') === screen) { read.push(...body); break; }
        assert.notEqual(screen, previous); previous = screen;
        read.push(body[0]);
      }
      const actual = read.join('\n');
      if (text === reportedQuestion) assert.deepEqual(actual.split(/\s+/).filter(Boolean), text.split(' '));
      else assert.equal(actual.replace(/\s/g, ''), text.replace(/\s/g, ''));
      if (text.includes('\n\n')) assert.match(actual, /First\n\n  indented JSON/);
      // Rewrap on the actual output's resize; all rows still fit and the beginning remains reachable.
      io.output.columns = 24; io.output.emit('resize'); io.input.emit('data', '\x1b[H');
      assert.ok(io.frame().every(row => textCols(row) <= 24));
    } finally { io.input.emit('data', '\r'); await pending; }
  }
});

test('a reading view numbers nothing and says what enter and esc do', async () => {
  for (const leave of ['\r', '\x1b']) for (const text of ['First\nSecond', '']) {
    const io = readingTerminal();
    let finished = false;
    const pending = viewText('Details', text, io).then(() => { finished = true; });
    await io.ready;
    try {
      const initial = io.output.screen;
      assert.doesNotMatch(plain(initial), /▶|1-9|tab|click|pick|open/);
      assert.match(plain(initial), /↑↓.*scroll/);
      assert.match(plain(initial), /enter.*esc.*continue/);
      for (const ignored of ['2', '\t', '\x1b[<0;5;3M\x1b[<0;5;3m', '\x1b[<0;5;3M\x1b[<0;5;3m']) {
        io.input.emit('data', ignored); await Promise.resolve();
        assert.equal(finished, false); assert.equal(io.output.screen, initial);
      }
    } finally { io.input.emit('data', leave); await pending; }
    assert.equal(io.input.isRaw, false);
    assert.equal(io.input.listenerCount('data'), 0); assert.equal(io.output.listenerCount('resize'), 0);
  }
  await assert.rejects(viewText('Question', 'text', { input: { isTTY: false }, output: { isTTY: false } }), /interactive terminal/);
});

test('a terminal reply neither closes the picker nor selects in it', async t => {
  for (const chunks of [['\x1b]11;rgb:1/2\x1b\\'], ['\x1b[?2026;2$y'], ['\x1b[6;20;10t'], ['\x1b[6;20', ';10t'], ['\x1b]11;rgb:1/2\x1b', '\\'], ['\x1b[?2026;', '2$y'], ['\x1bP1;2|3', '\x1b\\']]) {
    await t.test(JSON.stringify(chunks), async () => {
      const io = readingTerminal();
      let closed = false;
      emitKeypressEvents(io.input); // A previous text prompt can leave readline's raw-data listener installed.
      const pending = pick('Reply regression', [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }], io).then(value => { closed = true; return value; });
      try {
        await io.ready;
        const before = io.output.screen;
        for (const chunk of chunks) { io.input.emit('data', chunk); await new Promise(resolve => setImmediate(resolve)); }
        assert.equal(closed, false, 'reply must leave the picker open');
        assert.equal(io.output.screen, before, 'reply must leave the same row selected');
      } finally { io.input.emit('data', '\x03'); await pending; }
    });
  }
});

test('input pending at picker open is dropped on a pseudo-terminal', t => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'morse-picker-pty-'))), pty = ptyRunFixture(base);
  t.after(() => pty.cleanup());
  const typed = join(base, 'typed');
  const code = `import {pick} from ${JSON.stringify(new URL('../ops/morse_terminal.mjs', import.meta.url).href)};
    const result = await pick('Queued input', [{label:'A',value:'a'},{label:'B',value:'b'}]);
    console.log('RESULT='+result);`;
  const wrapper = 'stty -echo -icanon min 1 time 0; print GAP; file=$1; shift; gate_deadline=$(( SECONDS + 30 )); while [[ ! -e $file ]] && (( SECONDS < gate_deadline )); do sleep 0.02; done; [[ -e $file ]] || exit 1; exec "$@"';
  for (const pending of ['\\x1b', '\\x1b]11;rgb:1/2\\x1b\\\\', '\\x1b[?2026;2$y', '\\x1b[6;20;10t', '2\\r']) {
    rmSync(typed, { force: true });
    const steps = [{ wait: 'GAP', send: pending, touch: typed }, { wait: '↑↓ move', send: '2' }, { wait: '▶ 2  B', send: '\\r' }];
    const run = spawnExited('python3', [join(ROOT, 'tests/helpers/morse-console-pty.py'), JSON.stringify(steps), 'zsh', '-f', '-c', wrapper, 'wrapper', typed, process.execPath, '--input-type=module', '-e', code], {
      env: pty.env(hermeticEnv({ TERM: 'xterm-256color' })), encoding: 'utf8', timeout: 60_000,
    });
    assert.equal(run.status, 0, run.stderr);
    const result = JSON.parse(run.stdout);
    assert.equal(result.missed, null, `${pending}: ${result.output}`);
    assert.equal(result.status, 0, result.output);
    assert.match(result.output, /RESULT=b/, 'only deliberate input after the first frame selects and opens');
  }
});

test('unfinished terminal replies expire without selecting and ctrl-c interrupts them', async () => {
  for (const ending of ['deadline', 'ctrl-c']) {
    const io = readingTerminal();
    let closed = false;
    const pending = pick('Malformed reply', [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }], io).then(value => { closed = true; return value; });
    await io.ready;
    const before = io.output.screen;
    io.input.emit('data', '\x1b]11;rgb:2');
    if (ending === 'deadline') {
      await new Promise(resolve => setTimeout(resolve, 550)); // clock-allow: real-time negative must outlast the reader's 500 ms escape deadline
      assert.equal(closed, false); assert.equal(io.output.screen, before);
      io.input.emit('data', '2\r');
      assert.equal(await pending, 'b');
    } else {
      io.input.emit('data', '\x03');
      assert.equal(await pending, null);
    }
    assert.equal(io.input.isRaw, false);
    assert.equal(io.input.listenerCount('data'), 0);
  }
  for (const reply of ['\x1b]11;rgb:1/2\x1b\\', '\x1b[?2026;2$y', '\x1b[6;20;10t', '\x1bP1;2|3\x1b\\']) assert.deepEqual(decodeInput(reply), []);
});

test('the shared reader preserves all numbered rows, navigation and split SGR clicks', async () => {
  const io = readingTerminal(80, 24);
  const rows = Array.from({ length: 9 }, (_, i) => ({ label: `Choice ${i + 1}`, value: i + 1 }));
  const pending = pick('Navigation', rows, io);
  await io.ready;
  const selected = n => assert.ok(io.frame().some(row => row.startsWith(`▶ ${n}  Choice ${n}`)), io.frame().join('\n'));
  try {
    for (let n = 1; n <= 9; n++) { io.input.emit('data', String(n)); selected(n); }
    for (const [key, n] of [['\x1b[A', 8], ['\t', 9], ['\x1b[B', 1], ['\x1b[Z', 9], ['\x1b[H', 1], ['\x1b[F', 9]]) {
      io.input.emit('data', key); selected(n);
    }
    io.input.emit('data', '\x1b[<0;5;');
    await new Promise(resolve => setImmediate(resolve));
    selected(9);
    io.input.emit('data', '4M\x1b[<0;5;4m'); selected(2);
  } finally { io.input.emit('data', '\r'); }
  assert.equal(await pending, 2);
});
