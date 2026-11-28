// RS-MUY1K1B03Y5Y: the committed result bundle (experiments/jev/results/retrieval.json) reproduces every reported
// metric offline, with no provider credential and the network forbidden; a bundle with a missing expected case,
// another source or model version, another prompt or an edited metric is refused. The report's numbers are
// checked against the bundle so the two cannot drift apart.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { applyPolicy, buildInput } from '../experiments/jev/listwise.mjs';
import { familyBootstrap, wilson } from '../experiments/jev/results.mjs';
import { loadCorpus, loadGold } from '../experiments/jev/corpus.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = join(import.meta.dirname, '..');
const CLI = join(ROOT, 'experiments', 'jev', 'cli.mjs');
const BUNDLE = join(ROOT, 'experiments', 'jev', 'results', 'retrieval.json');
const REPORT = join(ROOT, 'docs', 'research', 'jev-results.md');
const bundle = () => JSON.parse(readFileSync(BUNDLE, 'utf8'));

function offline(t) {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-jev-results-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const preload = join(dir, 'forbid.mjs');
  writeFileSync(preload, "globalThis.fetch = () => { throw new Error('network forbidden'); };\n");
  const env = { ...withoutOrbitEnv(), HOME: dir };
  delete env.TYPESAFE_API_KEY;
  const evaluate = (replay, extra = []) => spawnExited(process.execPath, ['--import', preload, CLI, 'evaluate', '--config', 'experiments/jev/evaluation.json', '--replay', replay, '--json', ...extra], { cwd: ROOT, env, encoding: 'utf8' });
  // A mutated bundle sits beside a copy of the recorded Jev replays it names.
  cpSync(join(ROOT, 'experiments', 'jev', 'results', 'jev'), join(dir, 'jev'), { recursive: true });
  const write = (name, data) => { const f = join(dir, name); writeFileSync(f, JSON.stringify(data)); return f; };
  return { dir, evaluate, write };
}

test('the committed result bundle reproduces its reported metrics offline, without credentials', (t) => {
  const o = offline(t);
  const r = o.evaluate('experiments/jev/results/retrieval.json');
  assert.equal(r.status, 0, r.stderr);
  const rep = JSON.parse(r.stdout);
  assert.equal(rep.reproduced, true);
  assert.deepEqual(rep.differences, []);
  for (const p of ['development', 'held-out']) {
    assert.ok(rep.partitions[p], p);
    // Recorded live responses replay offline: every case reranked, nothing sent, no replay miss.
    assert.equal(rep.partitions[p].arms.jev.cases_reranked, rep.partitions[p].cases.total, p);
    assert.equal(rep.partitions[p].jev_usage.mode, 'replay');
    assert.equal(rep.partitions[p].jev_usage.replay_misses, 0);
    assert.equal(rep.partitions[p].jev_usage.requests_attempted, 0, 'replay sends nothing');
  }
  assert.equal(rep.models.jev.status, 'measured');
  assert.equal(rep.partitions['held-out'].cases.total, 40);
  assert.equal(rep.partitions.development.cases.total, 20);
  assert.equal(rep.budget.other_paid_providers_usd, 0);
  const req = rep.budget.requests;
  assert.ok(req.jev.total + Object.values(req.subagents).reduce((a, b) => a + b, 0) <= 2000, 'request ceiling');
  // The downstream comparison: 20 predeclared held-out cases, three arms, briefs and shortlists as recorded.
  const ds = rep.partitions.downstream;
  assert.equal(ds.cases, 20); assert.equal(ds.enough_cases, true);
  assert.deepEqual(ds.integrity, { brief_mismatches: [], shortlist_mismatches: [] });
  assert.deepEqual(Object.keys(ds.arms).sort(), ['agent', 'jev', 'lexical']);
  assert.ok(['reject', 'continue-observation', 'propose-opt-in-integration'].includes(rep.decision.choice));
  // Every failing fault replay keeps the full lexical shortlist and never claims absence; valid but uninformative
  // scores are not a failure to the client, so they rerank every list and lose recall.
  const faults = rep.partitions['held-out'].fault_replays;
  const lexicalRecall = rep.partitions['held-out'].arms.lexical.evidence_recall_at_5.value;
  assert.equal(faults['uninformative-scores'].cases_reranked, 40);
  assert.ok(faults['uninformative-scores'].evidence_recall_at_5 < lexicalRecall);
  assert.equal(faults['missing-credentials'].requests_attempted, 0);
  for (const [name, f] of Object.entries(faults)) {
    assert.equal(f.absence_claims, 0, name);
    if (name === 'uninformative-scores') continue;
    assert.equal(f.cases_reranked, 0, name);
    assert.deepEqual(f.shortlist_sources, ['lexical'], name);
    assert.equal(f.evidence_recall_at_5, lexicalRecall, name);
  }
});

test('a bundle with a missing case, another source or model, another prompt or an edited metric is refused', (t) => {
  const o = offline(t);
  const cases = [
    ['missing partition case', (b) => { b.partitions['held-out'] = b.partitions['held-out'].filter((id) => id !== 'menu-3'); }, 2, /missing expected case menu-3/],
    ['missing model output', (b) => { delete b.runs.listwise.lexical.outputs['quota-2']; }, 2, /missing expected case quota-2 in listwise run lexical/],
    ['other manifest', (b) => { b.sources.manifest_sha256 = '0'.repeat(64); }, 2, /source manifest_sha256/],
    ['other revision', (b) => { b.sources.repository_revision = 'f'.repeat(40); }, 2, /source repository_revision/],
    ['other rubric', (b) => { b.sources.rubric_sha256 = '1'.repeat(64); }, 2, /source rubric_sha256/],
    ['other Jev model', (b) => { b.models.jev.pinned = 'jev-latest'; }, 2, /Jev model/],
    ['other listwise prompt', (b) => { b.models.listwise.prompt_sha256 = '2'.repeat(64); }, 2, /listwise prompt differs/],
    ['other listwise model in a run', (b) => { b.runs.listwise.reversed.model = 'another-model'; }, 2, /names another prompt or model/],
    ['undated price', (b) => { delete b.prices[0].as_of; }, 2, /needs as_of/],
    ['other resolved Jev model', (b) => { b.models.jev.resolved = 'jev-1.14.0'; }, 2, /resolved model/],
    ['changed Jev replay', (b) => { b.runs.jev.replays[1].sha256 = '3'.repeat(64); }, 2, /changed \(SHA-256 differs\)/],
    ['missing downstream output', (b) => { delete b.downstream.outputs['quota-5/jev']; }, 2, /missing expected case quota-5\/jev in downstream outputs/],
    ['other downstream brief version', (b) => { b.downstream.version = 'prior-work-downstream/2'; }, 2, /downstream brief version/],
    ['edited downstream output', (b) => { b.downstream.outputs['menu-4/jev'].conflicting_prior_decisions = []; }, 1, /differ/],
    ['edited metric', (b) => { b.reported['held-out'].arms.lexical.evidence_recall_at_5.hits += 1; }, 1, /differ/],
    // Zeroing the score of usage-2's required unit pushes it out of the top 5: the recomputed recall differs.
    ['edited model output', (b) => { const s = b.runs.listwise.lexical.outputs['usage-2']; s['usage.evidence'] = [0, s['usage.evidence'][1]]; }, 1, /differ/],
  ];
  for (const [name, mutate, status, pattern] of cases) {
    const b = bundle();
    mutate(b);
    const r = o.evaluate(o.write(`${name.replace(/\W+/g, '-')}.json`, b));
    assert.equal(r.status, status, `${name}: ${r.stderr}`);
    assert.match(r.stderr, pattern, name);
  }
});

test('the listwise policy keeps lexical order for an incomplete output and breaks ties by section ID', () => {
  const dir = join(ROOT, 'tests', 'fixtures', 'jev');
  const corpus = loadCorpus(dir);
  const { gold } = loadGold(dir, corpus.manifest);
  const qs = gold.queries.filter((q) => q.family === 'usage');
  const { input, keys } = buildInput(corpus, qs);
  const full = Object.fromEntries(input.queries.map((q) => [q.key, Object.fromEntries(q.candidates.map((id) => [id, [50, 0]]))]));
  const missing = structuredClone(full); delete missing.q1[input.queries[0].candidates[3]];
  const extra = structuredClone(full); extra.q2['not-a-candidate'] = [99, 0];
  const r = applyPolicy(input, keys, { ...full, q1: missing.q1, q2: extra.q2 }, corpus, qs);
  assert.equal(r[keys.q1].status, 'invalid'); assert.equal(r[keys.q1].reason, 'missing-or-invalid-score');
  assert.deepEqual(r[keys.q1].order, input.queries[0].candidates, 'lexical order kept');
  assert.equal(r[keys.q2].reason, 'out-of-set-candidate');
  assert.equal(r[keys.q3].status, 'available');
  assert.deepEqual(r[keys.q3].order, [...input.queries[2].candidates].sort(), 'all ties: section ID order');
  // Reversed input order changes nothing the policy sees.
  const rev = buildInput(corpus, qs, { order: 'reversed' });
  assert.deepEqual(rev.input.queries[0].candidates, [...input.queries[0].candidates].reverse());
});

test('Wilson intervals and the seeded family bootstrap are deterministic', () => {
  assert.equal(wilson(0, 0), null);
  assert.deepEqual(wilson(34, 40), [0.709277, 0.929388]);
  const [lo, hi] = wilson(40, 40); assert.equal(hi, 1); assert.ok(lo > 0.9 && lo < 0.92);
  const mk = (fam, id, hitA, hitB) => ({ gold: { id, family: fam, labels: [{ section_id: 's', relevance: 'required' }] }, result: { a: hitA ? ['s'] : ['x'], b: hitB ? ['s'] : ['x'] } });
  const cases = [mk('f1', 'a', 1, 1), mk('f2', 'b', 0, 1), mk('f3', 'c', 1, 0), mk('f4', 'd', 0, 1)];
  const one = familyBootstrap(cases, (_id, r) => r.a, (_id, r) => r.b);
  assert.deepEqual(one, familyBootstrap(cases, (_id, r) => r.a, (_id, r) => r.b));
  assert.equal(one.point, 0.25); assert.equal(one.families, 4);
  assert.ok(one.interval_95[0] <= 0.25 && one.interval_95[1] >= 0.25);
});

test('the report states the bundle\'s numbers, sections and decision', () => {
  const doc = readFileSync(REPORT, 'utf8');
  const b = bundle();
  for (const h of ['## Decision', '## Budget', '## Coverage', '## Limitations', '## Sources']) assert.ok(doc.includes(h), h);
  assert.match(doc, new RegExp(`\\*\\*Decision: ${b.decision.choice.replace('-', '[ -]')}`, 'i'));
  for (const p of ['development', 'held-out']) {
    const arms = b.reported[p].arms;
    for (const arm of ['lexical', 'listwise_lexical']) {
      const r = arms[arm].evidence_recall_at_5;
      assert.ok(doc.includes(`${r.hits}/${r.total}`), `${p} ${arm} recall ${r.hits}/${r.total}`);
    }
  }
  const h = b.reported['held-out'];
  assert.ok(doc.includes(`${h.arms.listwise_reversed.evidence_recall_at_5.hits}/${h.arms.listwise_reversed.evidence_recall_at_5.total}`), 'reversed-order recall');
  assert.ok(doc.includes(b.sources.manifest_sha256) && doc.includes(b.sources.rubric_sha256) && doc.includes(b.models.listwise.prompt_sha256), 'hashes');
  assert.ok(doc.includes(b.models.listwise.model) && doc.includes(b.models.jev.pinned), 'model versions');
  assert.ok(doc.includes('node experiments/jev/cli.mjs evaluate --config experiments/jev/evaluation.json --replay experiments/jev/results/retrieval.json --json'), 'reproduction command');
  const tokens = b.usage.runs.reduce((s, r) => s + r.subagent_tokens, 0);
  assert.ok(doc.includes(tokens.toLocaleString('en-US')), `subscription tokens ${tokens}`);
  // Jev retrieval and the downstream comparison, as reported.
  const jr = h.arms.jev.evidence_recall_at_5;
  assert.ok(doc.includes(`${jr.hits}/${jr.total}`) && doc.includes(`${h.arms.jev.evidence_recall_at_1.hits}/40`), 'Jev held-out recall');
  const ds = b.reported.downstream;
  assert.ok(doc.includes(b.downstream.reader_model), 'reader model');
  for (const [arm, a] of Object.entries(ds.arms)) {
    assert.ok(doc.includes(`${a.accepted.hits}/${a.accepted.total}`), `${arm} accepted`);
    assert.ok(doc.includes(a.reading_input_bytes.toLocaleString('en-US')), `${arm} reading bytes`);
    assert.ok(doc.includes(a.subagent_tokens.toLocaleString('en-US')), `${arm} tokens`);
  }
  const pct = (x) => `${Math.abs(Math.round(x * 100))}%`;
  for (const c of Object.values(ds.comparisons)) assert.ok(doc.includes(pct(c.reading_input.reduction)) && doc.includes(pct(c.complete_api_cost.reduction)), 'paired reductions');
  assert.equal(ds.gates.jev.economics.status, 'fail');
  assert.match(doc, /economics[^\n]*\*\*fail\*\*/i);
});
