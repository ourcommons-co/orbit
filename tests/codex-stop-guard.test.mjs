import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { yoloWorld } from './helpers/yolo.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { readLog } from '../plugin/lib/yolo-log.mjs';
import { appendEnvelope, orbitNotice, READ_FILE } from '../lib/inbox.mjs';
import { appendPmNotice, mintsRoot } from '../lib/pm-notices.mjs';

const hook = join(import.meta.dirname, '../codex/hooks/stop-guard.mjs');
const inbox = join(import.meta.dirname, '../codex/hooks/inbox.mjs');
function fixture(t) {
  const w = yoloWorld(t);
  const transcript = join(w.home, 'session.jsonl');
  writeFileSync(transcript, JSON.stringify({ type: 'session_meta', payload: { id: 'S1', source: 'exec' } }) + '\n');
  const payload = { transcript_path: transcript, cwd: w.main, session_id: 'S1', hook_event_name: 'Stop', last_assistant_message: 'Shall I continue?' };
  const run = (extra = {}, env = {}, file = hook) => {
    const r = spawnExited(process.execPath, [file], { input: typeof extra === 'string' ? extra : JSON.stringify({ ...payload, ...extra }),
      encoding: 'utf8', env: hermeticEnv({ ...w.env, CI: '', ...env }) });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    return r.stdout;
  };
  return { w, run };
}

test('Stop stdin: actual autonomy, tags, scoping, headless, statements and once-only escape', (t) => {
  const { w, run } = fixture(t);
  assert.equal(run({ permission_mode: 'bypassPermissions' }), '', 'permission label does not enable YOLO');
  w.on();
  const out = JSON.parse(run({ permission_mode: 'default' }));
  assert.equal(out.decision, 'block');
  assert.match(out.reason, /Yolo: do not ask/);
  assert.equal(run({ stop_hook_active: true }), '');
  assert.equal(run({ last_assistant_message: 'Done.' }), '');
  assert.equal(run({ last_assistant_message: '' }), '');
  assert.equal(run({ agent_id: 'child' }), '');
  assert.equal(run({}, { ORBIT_SESSION_ROLE: 'scoping' }), '');
  for (const tag of ['access', 'premise', 'rule-clash', 'irreversible']) {
    assert.equal(run({ last_assistant_message: `[${tag}] Can you help?` }), '');
    assert.match(JSON.parse(run({ last_assistant_message: `[${tag}] Can you help?` }, { ORBIT_HEADLESS: '1' })).reason, /no one answers/);
  }
  assert.match(JSON.parse(run({}, { ORBIT_SESSION_ROLE: 'scoping', ORBIT_HEADLESS: '1' })).reason, /no one answers/);
  assert.match(JSON.parse(run({}, { CI: 'true' })).reason, /no one answers/);
  for (const invalid of ['{bad', 'null', '[]', '42', '{}']) assert.equal(run(invalid), '');
  const events = readLog(w.name(), { env: w.env, home: w.home });
  assert.equal(events.filter((e) => e.event === 'stop-blocked').length, 7);
  assert.ok(events.filter((e) => e.event === 'stop-blocked').every((e) => e.session === 'S1' && ['execute', 'scoping'].includes(e.role)));
});

test('Stop fallback reads Codex response_item output_text; direct message wins', (t) => {
  const { w, run } = fixture(t); w.on();
  const transcript = join(w.home, 'rollout.jsonl');
  writeFileSync(transcript, [
    JSON.stringify({ type: 'session_meta', payload: { id: 'S1', source: 'exec' } }),
    JSON.stringify({ type: 'response_item', payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Shall I continue?' }] } }),
    JSON.stringify({ type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'User text.' }] } }),
    JSON.stringify({ type: 'event_msg', payload: { type: 'task_complete' } }), '{broken',
  ].join('\n'));
  assert.equal(JSON.parse(run({ transcript_path: transcript, last_assistant_message: null })).decision, 'block');
  assert.equal(run({ transcript_path: transcript, last_assistant_message: 'Done.' }), '');
  assert.equal(run({ transcript_path: '/missing', last_assistant_message: null }), '');
  writeFileSync(transcript, JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'Should I continue?' }] } }));
  assert.equal(run({ transcript_path: transcript, last_assistant_message: null }), '', 'Claude records are not Codex messages');
});

test('composed Stop delivers question and dispatch notice once; active Stop retains new notice', (t) => {
  const { w, run } = fixture(t); w.on();
  const state = join(w.home, 'dispatch-state'), id = 'stop-fixture', runInfo = { id, task: 'T-AAAA', session: 'S1', provider: 'codex' };
  const dir = join(state, 'dispatch', id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'run.json'), JSON.stringify(runInfo));
  const env = { ORBIT_STATE_DIR: state, ORBIT_DISPATCH_RUN: id };
  const add = (messageId) => appendEnvelope(dir, runInfo, orbitNotice({ run: runInfo, messageId, say: messageId, provenance: 'fixture', planRevision: 1 }));
  add('first-notice');
  const out = run({}, env);
  assert.equal(out.trim().split('\n').length, 1);
  assert.match(JSON.parse(out).reason, /Yolo:[^]*first-notice/);
  const receipts = () => JSON.parse(readFileSync(join(dir, READ_FILE), 'utf8')).read;
  assert.equal(receipts().length, 1);
  add('second-notice');
  assert.equal(run({ stop_hook_active: true }, env), '');
  assert.equal(run({ stop_hook_active: true }, env, inbox), '');
  assert.equal(receipts().length, 1, 'active Stop does not acknowledge unseen notices');
  assert.match(JSON.parse(run({ hook_event_name: 'PostToolUse' }, env, inbox)).hookSpecificOutput.additionalContext, /second-notice/);
  assert.equal(receipts().length, 2);
  assert.equal(run({ last_assistant_message: 'Done.' }, env), '');
});

test('PM Stop composition and both entrypoints retain notices during active Stop', (t) => {
  const { w, run } = fixture(t); w.on();
  const env = { ...w.env, ORBIT_MAIN: w.main, ORBIT_SESSION_ROLE: 'pm' };
  const add = (id) => appendPmNotice(w.main, { id, jobId: id, title: id, status: 'landed', taskId: 'T-AAAA' }, { env });
  add('first-pm');
  assert.match(JSON.parse(run({}, env)).reason, /Yolo:[^]*first-pm/);
  const receipts = () => JSON.parse(readFileSync(join(mintsRoot(w.main, env), 'notices-read.json'), 'utf8')).S1;
  assert.deepEqual(receipts(), ['first-pm']);
  add('second-pm');
  for (const file of [hook, inbox]) assert.equal(run({ stop_hook_active: true }, env, file), '');
  assert.deepEqual(receipts(), ['first-pm']);
  assert.match(JSON.parse(run({ hook_event_name: 'PostToolUse' }, env, inbox)).hookSpecificOutput.additionalContext, /second-pm/);
  assert.deepEqual(receipts(), ['first-pm', 'second-pm']);
  assert.equal(run({ last_assistant_message: 'Done.' }, env), '');
});

test('unqualified or unknown client surfaces skip correction; CLI metadata matches the session', (t) => {
  const { w, run } = fixture(t); w.on();
  const transcript = join(w.home, 'surface.jsonl');
  for (const [source, id, blocks] of [['exec', 'S1', true], ['cli', 'S1', true], ['vscode', 'S1', false], ['unknown', 'S1', false], ['exec', 'other', false]]) {
    writeFileSync(transcript, JSON.stringify({ type: 'session_meta', payload: { id, source } }) + '\n');
    const out = run({ transcript_path: transcript });
    assert.equal(Boolean(out), blocks, `${source}/${id}`);
  }
  assert.equal(run({ transcript_path: '/missing' }), '');
});
