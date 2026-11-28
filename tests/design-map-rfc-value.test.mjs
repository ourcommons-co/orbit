import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const evaluator = new URL('../docs/research/design-map-rfc-value/evaluate.mjs', import.meta.url);
const api = async () => {
  assert.ok(existsSync(evaluator), 'RFC evaluator must exist');
  return import(evaluator);
};
const entry = (code, directive, requirement, lines = [1, 1]) => ({
  code, directive, requirement, applies_when: 'A sender constructs a message.',
  citations: [{ class: 'rfc', rfc: 9991, file: 'rfc9991.txt', section: '2',
    section_title: 'Sending', lines }],
});

test('RFC questions preserve negation and exceptions and require exact cited source support', async () => {
  const { questions } = await api();
  const entries = [entry('A', 'A sender MUST NOT emit X unless Y.', 'MUST NOT'),
    entry('B', 'A sender MUST emit Z.', 'MUST'),
    entry('C', 'A sender MAY emit X.', 'MAY'),
    entry('D', 'A sender MUST NOT emit X unless Y.', 'MUST'),
    { ...entry('E', 'A sender MUST NOT emit X unless Y.', 'MUST NOT'), status: 'deprecated' }];
  const source = 'A sender MUST NOT emit X\n unless Y.';
  entries[0].citations[0].lines = [1, 2];
  const got = questions(entries, () => source, 'fixture-seed', 1);
  assert.equal(got.length, 1);
  assert.equal(got[0].expected, 'MUST NOT');
  assert.match(got[0].question, /A sender \[BLANK\] emit X unless Y\./);
  assert.ok(!got[0].question.includes('MUST NOT'));
  assert.equal(got[0].source_excerpt, source);
  assert.throws(() => questions(entries, () => source, 'fixture-seed', 2), /too few/);
});

test('seeded RFC selection is independent of traversal and source order', async () => {
  const { questions } = await api();
  const entries = ['A', 'B', 'C', 'D'].map(code => entry(code, `Sender ${code} MUST emit X.`, 'MUST'));
  const source = entries.map(e => e.directive).join(' ');
  const a = questions(entries, () => source, 'fixture-seed', 3);
  const b = questions([...entries].reverse(), () => source, 'fixture-seed', 3);
  assert.deepEqual(a, b);
  assert.equal(new Set(a.map(q => q.code)).size, 3);
});

test('blind exact judge rejects changed case, punctuation and lost negation', async () => {
  const { judge } = await api();
  assert.deepEqual(judge({ id: 'opaque', expected: 'MUST NOT', answer: ' MUST NOT\n' }),
    { id: 'opaque', correct: true });
  for (const answer of ['MUST', 'must not', 'MUST NOT.', '', null])
    assert.deepEqual(judge({ id: 'opaque', expected: 'MUST NOT', answer }), { id: 'opaque', correct: false });
});

test('headroom stops at exactly eighty percent and refuses an incomplete or duplicated pilot', async () => {
  const { pilotGate } = await api();
  const rows = n => Array.from({ length: 10 }, (_, i) => ({ id: `q${i}`, correct: i < n }));
  assert.deepEqual(pilotGate(rows(7)), { correct: 7, total: 10, accuracy: 0.7, proceed: true });
  assert.deepEqual(pilotGate(rows(8)), { correct: 8, total: 10, accuracy: 0.8, proceed: false });
  assert.equal(pilotGate(rows(10)).proceed, false);
  assert.throws(() => pilotGate(rows(7).slice(1)), /ten/);
  const duplicate = rows(7); duplicate[9].id = duplicate[0].id;
  assert.throws(() => pilotGate(duplicate), /unique/);
});

test('pilot transport refuses tools and failed or malformed turns instead of scoring them', async () => {
  const { parseAnswer } = await import('../docs/research/design-map-rfc-value/pilot.mjs');
  const events = [
    { type: 'thread.started', thread_id: 'fresh-1' },
    { type: 'item.completed', item: { type: 'agent_message', text: '{"answer":"MUST"}' } },
    { type: 'turn.completed', usage: { input_tokens: 10, output_tokens: 3 } },
  ];
  const render = rows => rows.map(r => JSON.stringify(r)).join('\n');
  assert.equal(parseAnswer(render(events)).answer, 'MUST');
  const startup = [...events];
  startup.splice(1, 0, { type: 'item.completed', item: { type: 'error', message: 'Startup diagnostic' } },
    { type: 'turn.started' });
  assert.equal(parseAnswer(render(startup)).answer, 'MUST');
  assert.throws(() => parseAnswer(render([...events,
    { type: 'item.completed', item: { type: 'command_execution', command: 'cat answer-key' } }])), /attempted a tool/);
  assert.throws(() => parseAnswer(render([...events, { type: 'turn.failed' }])), /turn failed/);
  assert.throws(() => parseAnswer(render(events.slice(1))), /thread ID/);
  assert.throws(() => parseAnswer('not-json'), /JSON/);
});

test('committed pilot evidence binds frozen questions, fresh sessions and the stopping decision', async () => {
  const { sha, pilotGate, judge } = await api();
  const root = new URL('../docs/research/design-map-rfc-value/', import.meta.url);
  const setBytes = readFileSync(new URL('questions.json', root));
  const set = JSON.parse(setBytes), result = JSON.parse(readFileSync(new URL('results.json', root)));
  assert.equal(set.questions.length, 40);
  assert.equal(new Set(set.questions.map(q => q.code)).size, 40);
  assert.equal(result.questions_sha256, sha(setBytes));
  assert.equal(set.eligible.length, set.eligible_count);
  const ranked = [...set.eligible].sort((a, b) => a.selection_hash < b.selection_hash ? -1 :
    a.selection_hash > b.selection_hash ? 1 : a.code < b.code ? -1 : 1);
  assert.deepEqual(set.questions.map(q => q.code), ranked.slice(0, 40).map(q => q.code));
  for (const q of set.questions) {
    assert.equal(q.selection_hash, sha(JSON.stringify([set.seed, q.code])));
    assert.ok(q.source_excerpt.replace(/\s+/g, ' ').includes(
      q.question.split('Clause: ')[1].split('\nReturn only')[0].replace('[BLANK]', q.expected)));
  }
  assert.equal(result.pilot.length, 10);
  assert.equal(new Set(result.pilot.map(r => r.thread_id)).size, 10);
  const { parseAnswer } = await import('../docs/research/design-map-rfc-value/pilot.mjs');
  const scores = result.pilot.map((row, i) => {
    const q = set.questions[i];
    assert.equal(row.id, q.id);
    assert.equal(row.prompt_sha256, sha(row.prompt));
    assert.ok(row.prompt.includes(q.question));
    assert.equal(row.tool_calls, 0);
    assert.equal(row.model, 'gpt-6.1-sol');
    if (row.recovered) {
      assert.equal(row.started_at, null);
      assert.ok(row.attempts[0].recorded_at >= result.registered_at);
    } else assert.ok(row.started_at >= result.registered_at);
    const parsed = parseAnswer(row.events.map(e => JSON.stringify(e)).join('\n'));
    assert.equal(parsed.answer, row.answer);
    assert.equal(parsed.thread_id, row.thread_id);
    assert.deepEqual(parsed.usage, row.usage);
    return judge({ id: q.id, expected: q.expected, answer: row.answer });
  });
  assert.deepEqual(result.gate, pilotGate(scores));
  assert.equal(result.cost_usd, null);
  assert.deepEqual(result.inputs_before, result.inputs_after);
  if (!result.gate.proceed) {
    assert.equal(result.decision, 'no-headroom');
    assert.deepEqual(result.paired, []);
  }
});
