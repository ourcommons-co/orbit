import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { DOMAINS } from '../plugin/lib/design-map-domains.mjs';
import { DOMAINS as DISTILL_DOMAINS } from '../ops/design_map_distill.mjs';
import { taskDomains } from '../lib/design-map-routing.mjs';
import { sha } from '../docs/research/design-map-rfc-value/evaluate.mjs';
import { pilotArgs, parseAnswer } from '../docs/research/design-map-rfc-value/pilot.mjs';

const root = new URL('../docs/research/design-map-ui-spec-coverage/', import.meta.url);
const api = async () => {
  assert.ok(existsSync(new URL('inventory.mjs', root)), 'coverage inventory utility exists');
  return import(new URL('inventory.mjs', root));
};
const json = name => JSON.parse(readFileSync(new URL(name, root)));
const report = () => readFileSync(new URL('../design-map-ui-spec-coverage.md', root), 'utf8');

test('coverage distinguishes UI and development specs from protocol specifications and substrings', async () => {
  const { topics } = await api();
  assert.deepEqual(topics({ title: 'UI validation', tags: ['acceptance-criteria'] }), ['ui', 'spec-driven']);
  assert.deepEqual(topics({ title: 'BDD examples', tags: [] }), ['spec-driven']);
  assert.deepEqual(topics({ title: 'HTTP specification', tags: ['linux', 'specificity'] }), []);
  assert.deepEqual(topics({ title: 'deprecated UI', status: 'deprecated' }), []);
});

test('coverage counts overlapping topics and deduplicates citations and tags per entry', async () => {
  const { summarize } = await api();
  const rows = [{ topics: ['ui', 'spec-driven'], domain: 'testing-and-verification',
    tags: ['ui', 'ui'], sources: ['book-a', 'book-a', 'book-b'] }];
  const got = summarize(rows);
  assert.equal(got.ui.total, 1);
  assert.equal(got['spec-driven'].total, 1);
  assert.deepEqual(got.ui.tags, { ui: 1 });
  assert.deepEqual(got.ui.sources, { 'book-a': 1, 'book-b': 1 });
});

test('pilot gate requires all questions and rubric items, and stops at 80 percent per stratum', async () => {
  const url = new URL('evaluate.mjs', root);
  assert.ok(existsSync(url), 'pilot evaluator exists');
  const { gate } = await import(url);
  const questions = Array.from({ length: 5 }, (_, i) => ({ id: `q${i}`, stratum: 'ui', rubric: ['a', 'b'] }));
  const grades = questions.map(q => ({ id: q.id, items: [true, true], contradiction: false }));
  grades[0].items[1] = false;
  assert.deepEqual(gate({ questions }, grades), { ui: { correct: 4, total: 5, accuracy: 0.8, decision: 'stop-intake' } });
  grades[1].contradiction = true;
  assert.equal(gate({ questions }, grades).ui.decision, 'source-assisted-follow-up-only');
  assert.throws(() => gate({ questions }, grades.slice(1)), /complete/);
  assert.throws(() => gate({ questions }, [...grades.slice(1), grades[1]]), /unique/);
  grades[0].items.pop();
  assert.throws(() => gate({ questions }, grades), /rubric/);
});

test('published census membership and report totals agree with the counting rules and current taxonomy', async () => {
  const { topics, summarize, rules } = await api();
  const x = json('inventory.json'), doc = report();
  assert.deepEqual(x.rules, rules);
  assert.deepEqual(x.domains, DOMAINS);
  assert.deepEqual(DOMAINS, DISTILL_DOMAINS);
  assert.equal(DOMAINS.length, 12);
  assert.ok(!DOMAINS.includes('ui') && !DOMAINS.includes('spec-driven'));
  assert.deepEqual(taskDomains({ tags: ['ui', 'spec-driven'] }), []);
  assert.deepEqual(summarize(x.rows), x.summary);
  assert.equal(new Set(x.rows.map(r => r.code)).size, x.rows.length);
  for (const row of x.rows) {
    assert.deepEqual(topics(row), row.topics);
    assert.equal(row.path, `entries/${row.domain}/${row.code}.md`);
    assert.match(row.sha256, /^[a-f0-9]{64}$/);
  }
  assert.equal(x.overlap, x.rows.filter(r => r.topics.length > 1).length);
  assert.ok(doc.includes(x.map_hash));
  assert.ok(doc.includes('**324 UI matches; 88 spec-driven matches;'));
  assert.equal(x.summary.ui.total, 324);
  assert.equal(x.summary['spec-driven'].total, 88);
  for (const domain of x.domains)
    assert.ok(doc.includes(`| ${domain} | ${x.summary.ui.domains[domain] ?? 0} | ${x.summary['spec-driven'].domains[domain] ?? 0} |`));
  for (const source of new Set([...Object.keys(x.summary.ui.sources), ...Object.keys(x.summary['spec-driven'].sources)]))
    assert.ok(doc.includes(`| ${source} | ${x.summary.ui.sources[source] ?? 0} | ${x.summary['spec-driven'].sources[source] ?? 0} |`));
  assert.equal(x.uxai.total, 221);
  assert.equal(x.uxai.code_prefix_total, 219);
  for (const [source, count] of [['spec-driven-ai-engineering', 352], ['designing-ai-interfaces', 152]])
    assert.equal(x.source_totals[source], count);
  for (const [tag, count] of Object.entries(x.exact_tags))
    assert.equal(count, x.rows.filter(r => r.tags.includes(tag)).length);
  const mapCode = readFileSync(new URL('../ops/design_map.mjs', import.meta.url), 'utf8');
  assert.match(doc, /Tags participate in lexical search/);
  assert.match(mapCode, /e\.tags\.map\(tag=>\[tag,1\]\)/);
  assert.match(mapCode, /tags must be an array of nonempty strings/);
  assert.match(doc, /no exact tag\nfilter/);
  assert.match(doc, /explicit topical-mention counts/);
});

test('pilot evidence binds preregistration, tool-free fresh threads, input hashes and gate judgments', async () => {
  const { promptFor } = await import(new URL('run-pilot.mjs', root));
  const { gate } = await import(new URL('evaluate.mjs', root));
  const set = json('pilot.json'), result = json('results.json'), grades = json('judgments.json'), inventory = json('inventory.json');
  const hash = sha(readFileSync(new URL('pilot.json', root)));
  assert.equal(result.questions_sha256, hash);
  assert.equal(grades.questions_sha256, hash);
  assert.equal(grades.results_sha256, sha(readFileSync(new URL('results.json', root))));
  assert.equal(set.questions.length, 15);
  assert.equal(result.responses.length, 15);
  assert.equal(new Set(result.responses.map(r => r.thread_id)).size, 15);
  assert.match(result.registered_commit, /^[a-f0-9]{40}$/);
  assert.ok(Date.parse(result.registered_at) <= Date.parse(result.started_at));
  assert.equal(result.model, 'gpt-6.1-sol');
  assert.equal(result.reasoning_effort, 'low');
  assert.equal(set.model, result.model);
  assert.equal(set.reasoning_effort, result.reasoning_effort);
  // The imported isolation boundary remains the source of the recorded flags.
  const args = pilotArgs('$SCRATCH/empty', '$SCRATCH/schema.json', ['$WORKTREE/', '$LIVE_MAP']);
  assert.deepEqual(result.args, args);
  for (const [i, q] of set.questions.entries()) {
    const row = result.responses[i];
    assert.equal(row.id, q.id);
    assert.equal(row.prompt, promptFor(q));
    assert.equal(row.prompt_sha256, sha(row.prompt));
    assert.ok(!row.prompt.includes(q.source));
    assert.ok(Date.parse(row.started_at) >= Date.parse(result.registered_at));
    const parsed = parseAnswer(row.events.map(e => JSON.stringify(e)).join('\n'));
    assert.equal(parsed.answer, row.answer);
    assert.equal(parsed.thread_id, row.thread_id);
    assert.deepEqual(parsed.usage, row.usage);
    assert.equal(row.tool_calls, 0);
    assert.equal(row.attempts, 1);
  }
  assert.deepEqual(result.inputs_before, result.inputs_after);
  assert.equal(result.inputs_before.entries, inventory.map_hash);
  assert.deepEqual(result.inputs_before.assets, inventory.asset_hashes);
  assert.equal(result.cost_usd, null);
  assert.deepEqual(grades.gate, gate(set, grades.grades));
  assert.equal(grades.grades.find(g => g.id === 'a2').contradiction, true,
    'AA obscuring exceptions must not be extended to AAA in the observed answer');
  for (const [stratum, row] of Object.entries(grades.gate)) {
    assert.equal(row.correct, stratum === 'accessibility' ? 4 : 5);
    assert.equal(row.decision, 'stop-intake');
  }
  assert.match(report(), /14\/15 correct; stop broad intake/);
});

test('tool integration is proposed, names real current seams and retains read-only/auth boundaries', () => {
  const doc = report();
  for (const claim of ['## Proposed Claude Design and Refero integration', 'OAuth', 'read-only brainstorm',
    'auth-required', 'Codex', 'Functional and accessibility', 'T-MVOC0YDLK2TR', 'T-MVOC0YOFATOA'])
    assert.ok(doc.includes(claim), claim);
  const brainstorm = readFileSync(new URL('../ops/brainstorm.mjs', import.meta.url), 'utf8');
  assert.match(brainstorm, /--strict-mcp-config/);
  assert.match(brainstorm, /command: fill\(s.command/);
  assert.match(brainstorm, /each one refuses\s*\n.*writes itself/);
  for (const id of ['t-mvoc0ydlk2tr', 't-mvoc0yofatoa']) {
    const active = new URL(`../backlog/${id}.md`, import.meta.url);
    const archived = new URL(`../backlog/archive/${id}.md`, import.meta.url);
    const task = readFileSync(existsSync(active) ? active : archived, 'utf8');
    assert.match(task, /RS-MVNHYCNWB8M8/);
    assert.match(task, /suite-green/);
  }
});
