#!/usr/bin/env node
// A fixture `codex app-server` for tests/morse-codex.test.mjs and tests/dispatch-headless.test.mjs, shaped on what
// codex-cli 0.169.0 was recorded doing (docs/research/morse-codex-app-server.md): `--version` prints the build
// ($FIXTURE_VERSION, else codex-cli 0.169.0). Under app-server it logs every message it receives to $FIXTURE_OUT and
// answers the handshake; thread/start reports the model and effort it was given. A turn whose thread config opts into
// features.default_mode_request_user_input asks one question (request id 0, isBlocking false, as Default mode did);
// without it no question can be asked, and the turn completes saying so, in the same write as turn/start's response
// (one read for the client, as a fast server can send it). Once the answer arrives the request resolves,
// and then $FIXTURE_SCENARIO decides: `complete` (the default) ends the turn with PARSER=<answer>; `interrupt` asks a
// second question (request id 1) and leaves it pending until turn/interrupt, which ends the turn as interrupted before
// the request resolves, in the recorded order. The process outlives its turn: it exits when stdin closes or on SIGTERM.
// Every later turn on the thread (a message turn) completes at once, quoting the Morse message ids its input carries
// (NOTICE=<ids>, as the research note's probes observed); thread/resume continues the thread it names, whose turns are
// resumed_<n>. More $FIXTURE_SCENARIO values: `hold` keeps the first turn running until turn/interrupt; `stubborn` is
// `hold` that outlives stdin closing and SIGTERM; `refuse-turn` answers every turn/start with an error. $FIXTURE_PID
// gets the process's pid.
import { appendFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

if (process.argv.includes('--version')) { process.stdout.write(`${process.env.FIXTURE_VERSION ?? 'codex-cli 0.169.0'}\n`); process.exit(0); }
const scenario = process.env.FIXTURE_SCENARIO ?? 'complete';
if (process.env.FIXTURE_PID) writeFileSync(process.env.FIXTURE_PID, `${process.pid}\n`);
let THREAD = '01a1e7f0-4eed-73b1-a0d8-95f2058b1876', TURN = 'turn_1', turns = 0, prefix = 'turn_';
const line = (m) => `${JSON.stringify(m)}\n`;
const out = (...m) => process.stdout.write(m.map(line).join(''));
const ask = (id, qid, header, question, options) => out({ method: 'item/tool/requestUserInput', id, params: { threadId: THREAD, turnId: TURN, itemId: `call_${id}`,
  questions: [{ id: qid, header, question, isOther: true, isSecret: false, options: options.map((label) => ({ label, description: `Use ${label}` })) }], isBlocking: false, autoResolutionMs: null } });
const message = (text) => ({ type: 'agentMessage', id: `msg_${text}`, text, phase: 'final_answer' });
const completed = (status, items) => ({ method: 'turn/completed', params: { threadId: THREAD, turn: { id: TURN, items, status, error: null } } });
const complete = (status, items) => out(completed(status, items));
let feature = false;
const stubborn = scenario === 'stubborn';
process.on('SIGTERM', () => { if (!stubborn) process.exit(0); });
const rl = createInterface({ input: process.stdin });
rl.on('close', () => { if (stubborn) setInterval(() => {}, 1000); else process.exit(0); });
rl.on('line', (line) => {
  const m = JSON.parse(line);
  if (process.env.FIXTURE_OUT) appendFileSync(process.env.FIXTURE_OUT, `${line}\n`);
  if (m.method === 'initialize') out({ id: m.id, result: { userAgent: 'fixture/0.169.0' } });
  else if (m.method === 'thread/start') {
    feature = m.params?.config?.['features.default_mode_request_user_input'] === true;
    const model = m.params?.model ?? 'gpt-6.1-sol', effort = m.params?.config?.model_reasoning_effort ?? 'medium';
    out({ id: m.id, result: { thread: { id: THREAD, model, reasoningEffort: effort, cliVersion: '0.169.0' }, model, modelProvider: 'openai', reasoningEffort: effort } });
  } else if (m.method === 'thread/resume') {
    THREAD = m.params.threadId; prefix = 'resumed_';
    out({ id: m.id, result: { thread: { id: THREAD, model: 'gpt-6.1-sol', reasoningEffort: 'medium', cliVersion: '0.169.0' }, model: 'gpt-6.1-sol', modelProvider: 'openai', reasoningEffort: 'medium' } });
  } else if (m.method === 'turn/start') {
    if (scenario === 'refuse-turn') { out({ id: m.id, error: { code: -32600, message: 'turn refused' } }); return; }
    TURN = `${prefix}${++turns}`;
    const started = { id: m.id, result: { turn: { id: TURN, status: 'inProgress', items: [], error: null } } };
    const text = m.params?.input?.[0]?.text ?? '';
    if (turns > 1 || prefix === 'resumed_') out(started, completed('completed', [message(`NOTICE=${(text.match(/msg-[\w-]+/g) ?? []).join(',')}`)]));
    else if (scenario === 'hold' || stubborn) out(started);
    else if (feature) { out(started); ask(0, 'parser', 'Parser', 'Which parser?', ['yaml', 'json']); }
    else out(started, completed('completed', [message('PARSER=unavailable')]));
  } else if (m.id === 0 && !m.method) {
    out({ method: 'serverRequest/resolved', params: { threadId: THREAD, requestId: 0 } });
    const said = message(`PARSER=${m.result?.answers?.parser?.answers?.[0]}`);
    out({ method: 'item/completed', params: { threadId: THREAD, turnId: TURN, item: said } });
    if (process.env.FIXTURE_SCENARIO === 'interrupt') ask(1, 'stop_probe', 'Pause', 'Which colour?', ['blue', 'green']);
    else complete('completed', [said]);
  } else if (m.method === 'turn/interrupt') {
    out({ id: m.id, result: {} });
    complete('interrupted', []);
    out({ method: 'serverRequest/resolved', params: { threadId: THREAD, requestId: 1 } });
  }
});
