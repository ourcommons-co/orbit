// Proposed contract reference model, deliberately offline and test-local. This exercises policy examples,
// not production qualification, semantic truth, actor authentication, persistence or model effectiveness.
import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readiness } from '../ops/readiness.mjs';
import { originErrors, originOf } from '../ops/backlog_cli.mjs';
import { TEMPLATES } from '../ops/templates.mjs';
import { specErrors } from '../ops/task-spec.mjs';
import { validateEvent } from '../chain/run.mjs';
import { globsOverlap } from '../lib/task-readiness.mjs';
import { staticImportCoverage, selectAffected } from '../ops/test_affected.mjs';
import contract from './fixtures/mint-quality-policy/contract.json' with { type: 'json' };
import cases from './fixtures/mint-quality-policy/cases.json' with { type: 'json' };
import evaluation from './fixtures/mint-quality-policy/evaluation.json' with { type: 'json' };

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const report = read('docs/research/mint-quality-policy.md');
const sorted = value => Array.isArray(value) ? value.map(sorted)
  : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k, sorted(value[k])])) : value;
const digest = value => createHash('sha256').update(JSON.stringify(sorted(value))).digest('hex');

function proposalDigest(task) {
  const { status, actuals, quality, acceptance_criteria, ...rest } = task;
  return digest({ ...rest, acceptance_criteria: acceptance_criteria.map(({ done, ...ac }) => ac) });
}

function select(task, nature) {
  const gates = new Set(contract.base);
  for (const value of nature.length ? nature : ['unknown']) {
    for (const gate of contract.nature[value] ?? contract.nature.unknown) gates.add(gate);
  }
  for (const path of task.spec.effects.writes) {
    for (const rule of contract.paths) if (globsOverlap(rule.glob, path)) for (const gate of rule.gates) gates.add(gate);
  }
  for (const effect of task.spec.effects.changes ?? []) for (const gate of contract.effects[effect] ?? []) gates.add(gate);
  if (task.spec.consequence === 'high') gates.add('authority');
  return [...gates].sort();
}

function fixture(c = {}) {
  const task = {
    id: 'T-AAAAAAAAAAAA', title: 'Correct documented capture behavior', body: 'Bounded fixture proposal.',
    status: 'TODO', kind: 'docs', points: c.points ?? 1, depends_on: [],
    origin: c.origin ?? { by: 'operator' },
    acceptance_criteria: TEMPLATES.docs.required.map((r, i) => ({ id: `AC${i + 1}`, covers: r.tag,
      text: `Review item: ${r.text}`, check: { command: i ? 'npm test' : 'node --test tests/mint-quality-policy.test.mjs', expected_exit: 0 } })),
    spec: { inputs: [], outputs: [{ kind: 'doc', ref: 'docs/CONFIG.md', ac: ['AC1'] }], effects: { writes: c.writes ?? ['docs/CONFIG.md'], changes: c.changes ?? [] },
      consequence: c.consequence ?? 'low', complexity: 'small' },
  };
  const context = { sources: [{ id: 'source', span: '1-4', sha256: digest('observed behavior') }],
    dependencies: {}, duplicateSnapshot: 'backlog-fixture-v1', guidanceSnapshot: 'guidance-fixture-v1',
    policy: digest(contract) };
  if (c.dependency) {
    task.depends_on = ['T-BBBBBBBBBBBB'];
    if (c.dependency !== 'missing') context.dependencies['T-BBBBBBBBBBBB'] = {
      status: c.dependency === 'pending' ? 'TODO' : 'DONE',
      reason: 'Supplies the input consumed by this proposal.',
      source: 'source:1-4', supportsConsumer: c.dependency !== 'unsupported',
      depends_on: c.dependency === 'cycle' ? [task.id] : [],
    };
  }
  const nature = c.nature ?? ['ordinary'];
  const required = select(task, nature);
  // Pass values below are explicitly synthetic drafter judgments, not independently established truth.
  const assessments = required.filter(g => g !== c.omit).map(gate => ({ gate,
    verdict: c.fail === gate ? 'fail' : c.unknown?.includes(gate) ? 'unknown' : 'pass',
    rationale: gate === 'guidance' && c.guidance === 'none-found'
      ? 'No applicable entry found in the frozen guidance search; ordinary wording correction.'
      : 'Synthetic drafter assessment with source and bounded rationale.',
    evidence_refs: ['source:1-4'], actor: 'fixture-drafter', trust: 'asserted' }));
  if (c.dependency === 'unsupported') assessments.find(a => a.gate === 'dependencies').verdict = 'fail';
  const receipt = { contract: contract.version, proposal: proposalDigest(task), context: digest(context), assessments };
  if (c.mutation === 'source') context.sources[0].sha256 = digest('changed behavior');
  if (c.mutation === 'proposal') task.body = 'Revised scope after receipt.';
  return { task, nature, context, receipt };
}

function verify({ task, nature, context, receipt }) {
  const required = select(task, nature), reasons = [];
  const add = (code, disposition = 'rejected') => reasons.push({ code, disposition });
  if (!receipt || receipt.contract !== contract.version || !Array.isArray(receipt.assessments)) {
    return { outcome: 'rejected', required, reasons: [{ code: 'receipt_invalid' }] };
  }
  if (receipt.proposal !== proposalDigest(task)) add('stale_proposal', 'draft');
  if (receipt.context !== digest(context)) add('stale_context', 'draft');
  for (const gate of required) {
    const records = receipt.assessments.filter(a => a.gate === gate);
    if (!records.length) { add(`${gate}_missing`); continue; }
    const a = records[0];
    if (records.length !== 1 || !['pass', 'fail', 'unknown'].includes(a.verdict)
      || !a.rationale?.trim() || !a.actor?.trim() || a.trust !== 'asserted'
      || !Array.isArray(a.evidence_refs) || !a.evidence_refs.length) add(`${gate}_malformed`);
    else if (a.evidence_refs.some(ref => !context.sources.some(s => ref === `${s.id}:${s.span}`))) add(`${gate}_source_missing`, 'draft');
    else if (a.verdict === 'fail') add(`${gate}_failed`);
    else if (a.verdict === 'unknown') add(`${gate}_unknown`, 'draft');
  }
  for (const id of task.depends_on) {
    const edge = context.dependencies[id];
    if (!edge) add('dependency_missing');
    else {
      if (!edge.reason?.trim() || !edge.source) add('dependency_reason_missing');
      if (edge.depends_on.includes(task.id)) add('dependency_cycle'); // bounded two-node fixture graph
    }
  }
  const structural = readiness(task, { requireSpec: true });
  for (const reason of structural.reasons) add(reason.code, 'draft');
  for (const error of specErrors(task, { open: true })) add(`spec_invalid: ${error}`, 'draft');
  return { required, reasons, outcome: reasons.some(r => r.disposition === 'rejected') ? 'rejected' : reasons.length ? 'draft' : 'qualified' };
}

for (const c of cases) test(`synthetic policy: ${c.id}`, () => {
  assert.equal(c.synthetic, true);
  const verdict = verify(fixture(c));
  assert.deepEqual(verdict.required, [...contract.base, ...c.extra].sort());
  assert.equal(verdict.outcome, c.outcome, JSON.stringify(verdict.reasons));
  if (c.reason) assert.ok(verdict.reasons.some(r => r.code === c.reason), JSON.stringify(verdict));
  else assert.deepEqual(verdict.reasons, []);
  assert.ok(report.includes(`| ${c.id} |`), 'each fixture has an explained decision-table row');
});

test('a mandatory gate cannot be waived by a score', () => {
  const value = fixture({ nature: ['authority'], fail: 'authority' });
  for (const score of [0, 0.99, 1]) {
    value.receipt.score = score;
    assert.equal(verify(value).outcome, 'rejected');
  }
});

test('a proposal missing a required gate is rejected', () => {
  const value = fixture({ writes: ['batches/STANDING-GRANT.md'], omit: 'authority' });
  assert.ok(verify(value).reasons.some(r => r.code === 'authority_missing'));
  assert.equal(verify(value).outcome, 'rejected');
});

test('points alone do not select a profile', () => {
  const doc = fixture(), authority = fixture({ writes: ['plugin/lib/rule-guard.mjs'] });
  for (const points of [1, 3, 8, 13]) {
    doc.task.points = authority.task.points = points;
    assert.deepEqual(select(doc.task, doc.nature), [...contract.base].sort());
    assert.ok(select(authority.task, authority.nature).includes('authority'));
  }
});

test('equivalent operator and agent tasks get the same union, with conservative path overlap', () => {
  const operator = fixture({ changes: ['backlog-schema'], writes: ['plugin/**'] });
  const agent = fixture({ changes: ['backlog-schema'], writes: ['plugin/**'], origin: { by: 'agent', via: 'drain', drain: 'en-fixture' } });
  assert.deepEqual(verify(agent).required, verify(operator).required);
  for (const gate of ['authority', 'behavior', 'data', 'policy']) assert.ok(verify(agent).required.includes(gate));
  assert.ok(select(operator.task, ['unrecognised']).includes('clarification'));
  assert.ok(select(operator.task, []).includes('clarification'));
});

test('canonical readiness is necessary and a receipt does not replace template coverage', () => {
  const value = fixture();
  value.task.acceptance_criteria = [];
  value.receipt.proposal = proposalDigest(value.task);
  assert.ok(verify(value).reasons.some(r => r.code === 'no_criteria'));
  assert.equal(verify(value).outcome, 'draft');
});

test('malformed, missing, unknown-version and forged-execution receipts cannot qualify', () => {
  for (const edit of [
    v => v.receipt = null,
    v => v.receipt.contract = 2,
    v => v.receipt.assessments = 'pass',
    v => v.receipt.assessments.push(v.receipt.assessments[0]),
    v => v.receipt.assessments[0].trust = 'executed',
    v => v.receipt.assessments[0].evidence_refs = [],
    v => v.receipt.assessments[0].verdict = 'probably',
  ]) {
    const value = fixture(); edit(value);
    assert.equal(verify(value).outcome, 'rejected');
  }
});

test('source identity and dependency status changes invalidate receipts; lifecycle marks do not', () => {
  const value = fixture({ dependency: 'pending' });
  value.task.status = 'IN_PROGRESS'; value.task.acceptance_criteria[0].done = true;
  assert.equal(verify(value).outcome, 'qualified');
  value.context.dependencies['T-BBBBBBBBBBBB'].status = 'DONE';
  assert.ok(verify(value).reasons.some(r => r.code === 'stale_context'));
  const missing = fixture(); missing.receipt.assessments.find(a => a.gate === 'evidence').evidence_refs = ['invented:1-4'];
  assert.equal(verify(missing).outcome, 'draft');
  assert.ok(verify(missing).reasons.some(r => r.code === 'evidence_source_missing'));
});

test('well-formed dependency IDs are insufficient without a reason and supporting assessment', () => {
  const value = fixture({ dependency: 'pending' });
  value.context.dependencies['T-BBBBBBBBBBBB'].reason = '';
  value.receipt.context = digest(value.context);
  assert.ok(verify(value).reasons.some(r => r.code === 'dependency_reason_missing'));
  assert.equal(verify(fixture({ dependency: 'unsupported' })).outcome, 'rejected');
});

test('quality selection is invariant to mint caps, slots and optional classifier response', () => {
  const value = fixture(); const baseline = verify(value);
  for (const setting of [{ mint: 'none' }, { slots: 0 }, { jev: 'timeout' }, { jev: { score: 1 } }]) {
    Object.assign(value, setting);
    assert.deepEqual(verify(value), baseline);
  }
  // No production execution-admission or authority mutation is implemented by this reference model.
  assert.equal(Object.hasOwn(baseline, 'execution_admitted'), false);
});

test('canonical provenance accepts legacy and current origins without rewriting them', () => {
  for (const c of cases.filter(c => c.origin)) {
    const before = structuredClone(c.origin);
    assert.deepEqual(originErrors(c.origin), []);
    assert.deepEqual(c.origin, before);
  }
  assert.deepEqual(originOf({ ORBIT_DRAIN_ID: 'en-fixture' }), { by: 'agent', via: 'drain', drain: 'en-fixture' });
  assert.deepEqual(originOf({}), { by: 'operator' }, 'current standalone fallback is not yet agent/session provenance');
});

test('old slot events round-trip through surviving validation; no program runtime is restored', () => {
  for (const payload of [
    { event: 'mint-reserved', slot: 1, found: 'legacy discovery', run_id: '2026-11-30-fixture', unit: 1 },
    { event: 'task-minted', slot: 1, task: 'T-AAAAAAAAAAAA', unit: 1, pr: null },
    { event: 'task-minted', task: 'T-AAAAAAAAAAAA', unit: 1, pr: null },
  ]) {
    const entry = { ts: '2026-11-30T00:00:00Z', session_id: 'legacy-fixture', ...payload };
    const serialized = JSON.stringify(entry);
    assert.deepEqual(validateEvent(JSON.parse(serialized)), []);
    assert.equal(JSON.stringify(entry), serialized, 'validation does not reinterpret old records');
  }
  assert.ok(validateEvent({ ts: '2026-11-30T00:00:00Z', session_id: null,
    event: 'task-minted', task: 'T-AAAAAAAAAAAA', unit: 1, pr: null, slot: 0 }).length);
});

test('report claims are paired with the surviving source and clearly proposed configuration', () => {
  const claims = [
    ['ops/readiness.mjs', 'reasons.length === 0', 'does not certify semantic validity'],
    ['plugin/lib/autonomy.mjs', 'With mint: none', 'BATCH still says not to mint'],
    ['ops/mint_land.mjs', "ids.map(id => ['ready', id])", 'runs lint and ready before publication'],
    ['ops/drain.mjs', 'origin.drain === drainId', 'fold in under the existing grant'],
    ['ops/backlog_cli.mjs', "if (!at) return { by: 'operator' }", 'falls back to operator'],
    ['docs/MORSE.md', '# Morse (retired)', 'Morse is retired'],
  ];
  for (const [path, source, claim] of claims) {
    assert.ok(read(path).includes(source), path);
    assert.ok(report.includes(claim), claim);
  }
  assert.match(report, /proposed `backlog\.mintQuality/);
  assert.ok(!read('plugin/lib/config.mjs').includes('mintQuality'), 'proposed setting must not be claimed as shipped');
  assert.ok(!existsSync(new URL('../chain/program-runtime.mjs', import.meta.url)));
  assert.match(report, /Contract version: 1/);
});

test('proposed experiment pins exact rubrics and keeps both arms and repeats inside one total ceiling', () => {
  assert.equal(evaluation.status, 'proposed-not-authorized');
  const hash = digest(evaluation);
  assert.equal(hash, 'af8ca74cee3297e9d57d594abb2523f4feeb92ce8a6ac21264c183dee525d8d6');
  assert.ok(report.includes(hash));
  const f = evaluation.families;
  const observations = (f.development + f.held_out) * f.proposals_per_family + evaluation.repeat_subset;
  const drafterCalls = observations * 2; // B and C, A makes no model request
  const jevCalls = observations * evaluation.jev.max_pairs_per_observation;
  assert.equal(observations, 60);
  assert.equal(drafterCalls + jevCalls, 240);
  assert.equal(evaluation.ceilings.requests - drafterCalls - jevCalls, 60);
  assert.equal(evaluation.ceilings.cash_usd, 10);
  assert.equal(evaluation.ceilings.api_equivalent_usd, 25);
  assert.ok(!evaluation.jev.model.includes('latest'));
  assert.ok(evaluation.drafter.prompt.includes('Preserve unknowns'));
  assert.ok(!Object.hasOwn(evaluation, 'measured_results'), 'pins are not evidence of effectiveness');
});

test('static imports select this test for every policy fixture without a retired manual coverage map', () => {
  const map = staticImportCoverage(fileURLToPath(new URL('../', import.meta.url)));
  for (const name of ['contract', 'cases', 'evaluation']) {
    const file = `tests/fixtures/mint-quality-policy/${name}.json`;
    assert.ok(map[file].includes('tests/mint-quality-policy.test.mjs'));
    assert.ok(selectAffected([file], {}, null, [], { staticCoverage: map }).tests.includes('tests/mint-quality-policy.test.mjs'));
  }
});
