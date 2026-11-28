import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { stringify } from 'yaml';
import { gate } from '../docs/research/design-map-ui-spec-coverage/evaluate.mjs';
import { summarize } from '../docs/research/design-map-ui-spec-coverage/inventory.mjs';
import { promptFor } from '../docs/research/design-map-ui-spec-coverage/run-pilot.mjs';
import { parseAnswer } from '../docs/research/design-map-rfc-value/pilot.mjs';
import { DOMAINS, readMap, searchEntries } from '../ops/design_map.mjs';
import { DOMAINS as DISTILL_DOMAINS } from '../ops/design_map_distill.mjs';
import { taskDomains } from '../lib/design-map-routing.mjs';
import { rfcCitationFaults } from '../ops/design_map_rfc.mjs';
import { selectAffected } from '../ops/test_affected.mjs';

const root = new URL('../', import.meta.url);
const prior = 'docs/research/design-map-ui-spec-coverage/';
const artifact = 'docs/research/design-map-ui-spec-intake/decision.json';
const reportPath = 'docs/research/design-map-ui-spec-intake.md';
const read = file => readFileSync(new URL(file, root), 'utf8');
const json = file => JSON.parse(read(file));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const unique = (values, label) => assert.equal(new Set(values).size, values.length, `unique ${label}`);
function evidence() {
  assert.ok(existsSync(new URL(artifact, root)), 'no-intake decision artifact exists');
  return { decision: json(artifact), set: json(prior + 'pilot.json'),
    results: json(prior + 'results.json'), judgments: json(prior + 'judgments.json') };
}

// This is an audit of the frozen stopped branch, not an implementation of a future experiment.
function checkPilot({ decision, set, results, judgments }) {
  assert.equal(set.questions.length, 15, 'complete frozen question set');
  unique(set.questions.map(q => q.id), 'questions');
  unique(set.questions.map(q => q.question.trim().toLowerCase()), 'question texts');
  assert.deepEqual([...new Set(set.questions.map(q => q.stratum))].sort(),
    ['accessibility', 'interaction', 'specification']);
  assert.equal(results.responses.length, 15, 'complete responses');
  unique(results.responses.map(r => r.id), 'response IDs');
  unique(results.responses.map(r => r.thread_id), 'threads');
  assert.equal(results.registered_commit, decision.registered_commit);
  assert.match(results.registered_commit, /^[a-f0-9]{40}$/);
  const registered = Date.parse(results.registered_at);
  assert.ok(registered < Date.parse(results.started_at), 'registration before answers');
  assert.equal(results.questions_sha256, sha(read(prior + 'pilot.json')));
  assert.equal(judgments.questions_sha256, results.questions_sha256);
  assert.equal(judgments.results_sha256, sha(read(prior + 'results.json')));
  for (const q of set.questions) {
    const r = results.responses.find(r => r.id === q.id);
    assert.ok(r?.answer?.trim(), `complete response ${q.id}`);
    assert.ok(registered < Date.parse(r.started_at), 'registration before every answer');
    assert.ok(q.rubric.length && q.rubric.every(s => s.trim()), 'complete rubric');
    assert.match(q.source, /^https:\/\//);
    assert.equal(r.prompt, promptFor(q));
    assert.equal(r.prompt_sha256, sha(r.prompt));
    assert.equal(r.tool_calls, 0);
    assert.equal(r.attempts, 1);
    const parsed = parseAnswer(r.events.map(e => JSON.stringify(e)).join('\n'));
    assert.equal(parsed.answer, r.answer);
    assert.equal(parsed.thread_id, r.thread_id);
    assert.ok(judgments.grades.find(g => g.id === q.id)?.rationale?.trim(), 'judgment rationale');
  }
  const computed = gate(set, judgments.grades);
  assert.deepEqual(computed, judgments.gate);
  assert.deepEqual(decision.gate, computed);
  assert.deepEqual(Object.values(computed).map(g => g.correct), [5, 4, 5]);
  assert.ok(Object.values(computed).every(g => g.decision === 'stop-intake'));
  assert.equal(judgments.grades.find(g => g.id === 'a2').contradiction, true);
}

const wcag = 'https://www.w3.org/TR/2024/REC-WCAG22-20241212/';
const clauseSupport = [
  { id: '2.4.11', level: 'AA', url: wcag + '#focus-not-obscured-minimum',
    condition: 'On keyboard focus; obstruction by author-created content.',
    requirement: 'The component cannot be wholly obscured.',
    exceptions: [], notes: [
      'For user-repositionable content, assess its initial placement.',
      'User-opened content may obscure focus if it can be revealed without moving keyboard focus.'
    ] },
  { id: '2.4.12', level: 'AAA', url: wcag + '#focus-not-obscured-enhanced',
    condition: 'On keyboard focus; obstruction by author-created content.',
    requirement: 'Every part of the component must remain unobscured.', exceptions: [], notes: [] },
  { id: '2.5.7', level: 'AA', url: wcag + '#dragging-movements',
    condition: 'Functionality operated using dragging.',
    requirement: 'Provide a single-pointer method without dragging.',
    exceptions: ['Dragging is essential.', 'The user agent determines the functionality and the author has not modified it.'],
    notes: ['Applies to web content interpreting pointer actions, not operation of the user agent or assistive technology.'] }
];
function checkStandard(decision) {
  assert.equal(decision.standard.class, 'standard');
  assert.equal(decision.standard.version, 'WCAG 2.2 Recommendation 2024-12-12');
  assert.equal(decision.standard.criteria_normative, true);
  assert.equal(decision.standard.notes_normative, false);
  assert.deepEqual(decision.standard.clauses, clauseSupport, 'clause levels, conditions and exceptions preserved');
  assert.equal(decision.standard.understanding_normative, false);
  assert.equal(decision.standard.judgment, 'a2 materially contradicts 2.4.12; keep the original failed judgment');
}
function checkStopped(decision) {
  assert.equal(decision.outcome, 'no-intake');
  assert.deepEqual(decision.fresh_questions, []);
  assert.equal(decision.source_assisted_experiment, null);
  assert.equal(decision.decision_changing_gain, null);
  assert.deepEqual(decision.candidate, { inputs: [], outputs: [], retained_entries: [],
    input_hashes: null, output_hashes: null, duplicate_check: 'none: no candidate intake',
    faithfulness_check: 'none: no candidate intake' });
  assert.deepEqual(decision.actions, { paid_purchase: false, distillation: false,
    live_map_swap: false, retagging: false });
}

test('frozen pilot evidence recomputes all three stop decisions with complete preregistered answers', () => {
  const e = evidence();
  checkPilot(e);
  for (const file of ['pilot.json', 'results.json', 'judgments.json', 'inventory.json'])
    assert.equal(e.decision.inputs[prior + file], sha(read(prior + file)));
  for (const [file, hash] of Object.entries(e.decision.inputs)) assert.equal(hash, sha(read(file)), file);
});

test('incomplete, duplicate, late, unsupported or unjudged evidence cannot support the report', () => {
  for (const mutate of [
    e => e.set.questions.pop(),
    e => e.set.questions[0] = e.set.questions[1],
    e => e.set.questions[0].question = e.set.questions[1].question,
    e => e.results.responses.pop(),
    e => e.results.responses[0] = e.results.responses[1],
    e => e.results.responses[0].answer = '',
    e => e.results.registered_at = e.results.started_at,
    e => e.results.responses[0].started_at = e.results.registered_at,
    e => e.judgments.grades.pop(),
    e => e.judgments.grades[0] = e.judgments.grades[1],
    e => e.judgments.grades[0].items.pop(),
    e => e.judgments.grades[0].rationale = '',
    e => e.judgments.grades.find(g => g.id === 'a2').contradiction = false
  ]) {
    const e = evidence(); mutate(e);
    assert.throws(() => checkPilot(e), assert.AssertionError);
  }
  const e = evidence();
  // A second miss would permit only follow-up; no pooled score can override this boundary.
  e.judgments.grades.find(g => g.id === 'a1').contradiction = true;
  assert.equal(gate(e.set, e.judgments.grades).accessibility.decision, 'source-assisted-follow-up-only');
});

test('standard review separates informative notes from normative exceptions and never invents AAA exceptions or RFC identity', () => {
  const { decision } = evidence();
  checkStandard(decision);
  for (const mutate of [
    d => d.standard.clauses[0].notes.pop(),
    d => d.standard.clauses[2].exceptions.pop(),
    d => d.standard.clauses[1].exceptions.push(d.standard.clauses[0].notes[0]),
    d => d.standard.clauses[1].level = 'AA',
    d => d.standard.clauses[0].condition = '',
    d => d.standard.version = 'latest',
    d => d.standard.understanding_normative = true,
    d => d.standard.notes_normative = true,
    d => d.standard.class = 'rfc'
  ]) {
    const copy = structuredClone(decision); mutate(copy);
    assert.throws(() => checkStandard(copy), assert.AssertionError);
  }
  assert.ok(rfcCitationFaults({ class: 'rfc', book: 'WCAG22', section: '2.4.11' }, 'WCAG22-2-FOCUS')
    .includes('invalid RFC citation metadata'));
});

test('surfaced entries preserve original domains, citation ranges and individually reviewed topic tags', t => {
  const { decision } = evidence(), inventory = json(prior + 'inventory.json');
  assert.deepEqual(DOMAINS, DISTILL_DOMAINS);
  assert.deepEqual(inventory.domains, DOMAINS);
  assert.equal(DOMAINS.length, 12);
  assert.deepEqual(taskDomains({ tags: ['ui', 'spec-driven'] }), []);
  unique(decision.surfaced.map(r => r.code), 'surfaced entries');
  assert.equal(decision.surfaced.length, 5);
  assert.equal(new Set(decision.surfaced.map(r => r.domain)).size, 3);
  const dir = mkdtempSync(join(tmpdir(), 'orbit-intake-evidence-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const row of decision.surfaced) {
    const old = inventory.rows.find(r => r.code === row.code);
    assert.ok(old, row.code);
    for (const key of ['code', 'path', 'domain', 'sha256', 'tags']) assert.deepEqual(row[key], old[key]);
    assert.deepEqual([...new Set(row.citations.map(c => c.book))].sort(), old.sources);
    assert.ok(row.review.trim() && row.source_faithfulness === 'not reassessed against original book');
    assert.ok(row.proposed_tags.length && row.proposed_tags.every(tag => ['ui', 'spec-driven'].includes(tag)));
    assert.ok(row.proposed_tags.every(tag => old.topics.includes(tag)));
    const entry = { ...old, kind: 'heuristic', source_form: 'prose', confidence: row.confidence,
      rationale: '', problem: '', does_not_apply_when: '', trade_off: '', anti_pattern: '',
      check: 'Review the relevant behavior.', tags: [...old.tags, ...row.proposed_tags], citations: row.citations };
    mkdirSync(join(dir, 'entries', row.domain), { recursive: true });
    writeFileSync(join(dir, row.path), '---\n' + stringify(entry) + '---\n');
  }
  const map = readMap(dir);
  assert.deepEqual(map.faults, [], 'actual map taxonomy and citation validation');
  for (const tag of ['ui', 'spec-driven'])
    assert.ok(searchEntries(map.entries, tag).length, 'tags participate in actual lexical search');
});

test('duplicate citations never inflate independent source coverage; distinct passages survive', () => {
  const { decision } = evidence();
  const row = decision.surfaced.find(r => r.code === 'SDAE-05-GIVEN_WHEN_THEN_CRITERIA');
  assert.equal(row.citations.length, 2);
  assert.notDeepEqual(row.citations[0].lines, row.citations[1].lines);
  const sources = [...row.citations, row.citations[0]].map(c => c.book);
  const counts = summarize([{ domain: row.domain, topics: ['spec-driven'], tags: row.tags, sources }]);
  assert.deepEqual(counts['spec-driven'].sources, { 'spec-driven-ai-engineering': 1 });
  assert.equal(counts['spec-driven'].total, 1);
  const mapCode = read('ops/design_map.mjs');
  assert.match(mapCode, /new Set\(e\.citations\.map\(c=>c\.book\)\)\.size/);
  assert.match(mapCode, /citation.*needs book, file, chapter and an ordered two-integer lines range/);
});

test('no-intake report binds the stopped outcome, source relevance and explicit absence of candidate work', () => {
  const { decision } = evidence(), doc = read(reportPath);
  const inventory = json(prior + 'inventory.json');
  assert.deepEqual(summarize(inventory.rows), inventory.summary);
  assert.ok(doc.includes(`${inventory.summary.ui.total} UI and ${inventory.summary['spec-driven'].total} spec-driven`));
  assert.ok(doc.includes(`Only ${inventory.summary.ui.domains['interfaces-and-apis']} UI matches`));
  assert.ok(doc.includes(`only ${inventory.summary['spec-driven'].domains['process-and-delivery']} spec-driven matches`));
  checkStopped(decision);
  for (const mutate of [
    d => d.outcome = 'intake', d => d.fresh_questions.push('a2'),
    d => d.source_assisted_experiment = {}, d => d.decision_changing_gain = 0,
    d => d.candidate.retained_entries.push('new'), d => d.candidate.input_hashes = {},
    d => d.actions.retagging = true
  ]) {
    const copy = structuredClone(decision); mutate(copy);
    assert.throws(() => checkStopped(copy), assert.AssertionError);
  }
  for (const [stratum, g] of Object.entries(decision.gate))
    assert.ok(doc.includes(`| ${stratum} | ${g.correct}/${g.total} | ${g.decision} |`));
  for (const row of decision.surfaced) {
    assert.ok(doc.includes(row.code));
    assert.ok(doc.includes(row.domain));
    for (const c of row.citations) assert.ok(doc.includes(`${c.book}, ${c.lines[0]}–${c.lines[1]}`));
  }
  assert.deepEqual(decision.sources.map(s => s.stratum), ['interaction', 'accessibility', 'specification']);
  for (const source of decision.sources) {
    assert.ok(source.observed_gap.trim() && source.disposition === 'stop-intake');
    assert.ok(doc.includes(source.observed_gap));
    for (const url of source.urls) assert.ok(doc.includes(url));
  }
  for (const clause of decision.standard.clauses) {
    assert.ok(doc.includes(`[${clause.id}, ${clause.level}](${clause.url})`));
    assert.ok(doc.includes(clause.requirement));
    assert.ok(doc.includes(clause.condition));
    for (const exception of clause.exceptions) assert.ok(doc.includes(exception));
    for (const note of clause.notes) assert.ok(doc.includes(note));
  }
  assert.ok(doc.includes('No exceptions stated in this criterion; do not import the AA notes.'));
  assert.ok(doc.includes('Notes are informative, not normative exceptions'));
  assert.ok(doc.includes(wcag + '#interpreting-normative-requirements'));
  for (const claim of ['Decision: no intake', 'Candidate input hashes: none', 'Candidate output hashes: none',
    'Retained candidate entries: none', 'Duplicate checks: none', 'Candidate faithfulness judgments: none',
    'no exact tag filter', 'not an RFC', 'informative', 'No exposed questions were rerun',
    'No decision-changing gain was measured', 'fresh preregistration', 'T-MVOC0YOFATOA'])
    assert.ok(doc.includes(claim), claim);
});

test('affected-test mapping covers every direct artifact and code input', () => {
  const mapPath = 'tests/fixtures/review-coverage-extra/design-map-ui-spec-intake.json';
  const mapping = json(mapPath), { decision } = evidence();
  const inputs = [artifact, reportPath, ...Object.keys(decision.inputs),
    prior + 'evaluate.mjs', prior + 'inventory.mjs', prior + 'run-pilot.mjs',
    'docs/research/design-map-rfc-value/pilot.mjs', 'docs/research/design-map-rfc-value/evaluate.mjs',
    'ops/design_map.mjs', 'ops/design_map_distill.mjs', 'ops/design_map_rfc.mjs',
    'plugin/lib/design-map-domains.mjs', 'lib/design-map-routing.mjs', 'ops/test_affected.mjs', mapPath];
  for (const file of inputs)
    assert.ok(selectAffected([file], {}, null, [mapping]).tests.includes('tests/design-map-ui-spec-intake.test.mjs'), file);
});
