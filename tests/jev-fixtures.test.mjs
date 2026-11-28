import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, cpSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { sha256, labelDigest, validateBundle, validateStudy, loadBundle, candidateSections } from './helpers/jev-fixtures.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const DIR = join(import.meta.dirname, 'fixtures', 'jev');
const CLI = join(import.meta.dirname, 'helpers', 'jev-fixtures.mjs');
const bundle = () => loadBundle(DIR);
const reject = (change, expected) => {
  const b = bundle(); change(b);
  assert.throws(() => validateBundle(b), expected);
};

// A hand-built bundle in the loader's shape: no Git, provider, current checkout or home-directory reads.
function smallBundle() {
  const text = 'id: TASK-1\nKeep the review gate.\n';
  const qs = ['development', 'held-out'].map((split, i) => {
    const q = { id: `q${i}`, family: `f${i}`, split, kind: 'synthetic', query: `Review gate example ${i}`, origin_task_id: null, query_source_section: null, tags: ['prior-work'], labels: [{ section_id: 's1', relevance: 'required', overlap: 'adjacent', stance: 'supports', critical: false, rationale: 'Line 2 retains the review gate.' }], unresolved_questions: [], disagreements: [], review_id: 'r1' };
    q.labels_sha256 = labelDigest(q); return q;
  });
  return {
    manifest: {
      version: 1, repository_revision: 'a'.repeat(40), interpretation: 'frozen snapshot', excluded_task_ids: [],
      documents: [{ id: 'd1', kind: 'task', task_id: 'TASK-1', source: { path: 'backlog/task.md', revision: 'a'.repeat(40), sha256: sha256(text), start_line: 1, end_line: 2 }, snapshot: 'corpus/d1.txt', sha256: sha256(text) }],
      sections: [{ id: 's1', document_id: 'd1', start_line: 2, end_line: 2, sha256: sha256('Keep the review gate.\n') }],
      families: qs.map((q) => ({ id: q.family, split: q.split, query_ids: [q.id] })),
      review: { id: 'r1', reviewer: 'source reviewer', date: '2026-10-08', independent_of: ['Jev'], method: 'Read line 2', limitation: 'Single reviewer', reviewed_query_ids: qs.map((q) => q.id) },
      limits: { max_corpus_bytes: 1000, max_section_bytes: 1000 },
    }, retrieval: { version: 1, queries: qs }, sources: { 'corpus/d1.txt': text },
  };
}

test('pure validator accepts hand-built source spans and both split assignments', () => {
  assert.deepEqual(validateBundle(smallBundle()), { documents: 1, sections: 1, queries: 2, corpus_bytes: 33 });
});

test('frozen study has 60 cases, family-level 20/40 splits, sources and required coverage', () => {
  assert.deepEqual(validateStudy(bundle()), { documents: 26, sections: 33, queries: 60, corpus_bytes: 123183 });
  // Changing the freeze requires an explicit new version/review, not silently rewriting hashes after a run.
  assert.equal(sha256(readFileSync(join(DIR, 'manifest.json'))), '853fc64e8cccc9aafa17cbf08453ba4c2a9df52cd95c5710e2d03a5b92bca0b7');
});

test('missing source text, missing section documents and missing query/label sources are rejected', () => {
  reject((b) => { delete b.sources[b.manifest.documents[0].snapshot]; }, /missing source/);
  reject((b) => { b.manifest.sections[0].document_id = 'absent'; }, /missing section source/);
  reject((b) => { b.retrieval.queries[0].query_source_section = 'absent'; }, /missing query source/);
  reject((b) => { b.retrieval.queries[0].labels[0].section_id = 'absent'; }, /missing label source/);
});

test('source and section hashes and reviewed label digests cannot drift', () => {
  reject((b) => { b.sources[b.manifest.documents[0].snapshot] += 'changed\n'; }, /changed source hash/);
  reject((b) => { b.manifest.sections[0].sha256 = '0'.repeat(64); }, /changed section hash/);
  reject((b) => { b.retrieval.queries[0].labels[0].rationale += ' changed'; }, /changed reviewed labels/);
});

test('duplicate document, section, task, query and label ids are rejected', () => {
  reject((b) => { b.manifest.documents.push(b.manifest.documents[0]); }, /duplicate document ids/);
  reject((b) => { b.manifest.sections.push(b.manifest.sections[0]); }, /duplicate section ids/);
  reject((b) => { b.manifest.documents[1].task_id = b.manifest.documents[0].task_id; }, /duplicate task ids/);
  reject((b) => { b.retrieval.queries.push(b.retrieval.queries[0]); }, /duplicate query ids/);
  reject((b) => { b.retrieval.queries[0].labels.push(b.retrieval.queries[0].labels[0]); }, /duplicate labels/);
});

test('split leakage through family assignment, copied wording or reused origin is rejected', () => {
  reject((b) => { b.retrieval.queries[0].split = 'held-out'; }, /split leakage/);
  reject((b) => { b.manifest.families[4].query_ids.push(b.retrieval.queries[0].id); }, /split leakage/);
  reject((b) => { b.retrieval.queries[20].query = b.retrieval.queries[0].query.toUpperCase() + '!!!'; }, /duplicate normalized queries/);
  reject((b) => {
    b.retrieval.queries[20].origin_task_id = b.retrieval.queries[0].origin_task_id;
    b.retrieval.queries[20].query_source_section = b.retrieval.queries[0].query_source_section;
  }, /origin family leakage/);
});

test('inconsistent critical, irrelevant, duplicate and no-match labels are rejected', () => {
  reject((b) => { b.retrieval.queries[0].labels[0].critical = true; }, /inconsistent critical label/);
  reject((b) => { b.retrieval.queries[0].labels[0].relevance = 'irrelevant'; }, /inconsistent irrelevant label/);
  reject((b) => { b.retrieval.queries[0].labels[0].overlap = 'duplicate'; }, /inconsistent duplicate label/);
  reject((b) => { b.retrieval.queries[0].tags.push('no-match'); }, /inconsistent no-match/);
});

test('label rationales, review coverage, independent provenance and unresolved facts are mandatory', () => {
  reject((b) => { b.retrieval.queries[0].labels[0].rationale = ''; }, /missing label rationale/);
  reject((b) => { b.manifest.review.reviewed_query_ids.pop(); }, /unreviewed queries/);
  reject((b) => { b.manifest.review.independent_of = []; }, /independent of Jev/);
  reject((b) => { b.retrieval.queries[4].unresolved_questions = []; }, /missing unresolved fact/);
});

test('ambiguous overlap retains explicit competing interpretations', () => {
  reject((b) => { b.retrieval.queries.at(-1).disagreements = []; }, /hidden disagreement/);
  reject((b) => { b.retrieval.queries.at(-1).disagreements[0].interpretations = ['one']; }, /inconsistent disagreement/);
});

test('synthetic provenance and originating-task exclusion cannot be lost', () => {
  reject((b) => { b.retrieval.queries[0].kind = 'synthetic'; }, /synthetic provenance mismatch/);
  reject((b) => { b.retrieval.queries[0].labels[0].section_id = 'task-cache.body'; }, /trivial self-match/);
  reject((b) => { b.manifest.excluded_task_ids.push(b.manifest.documents[0].task_id); }, /excluded task in corpus/);
  const b = bundle();
  for (const q of b.retrieval.queries) {
    const candidates = candidateSections(b, q.origin_task_id);
    const origin = b.manifest.documents.find((d) => q.origin_task_id && d.task_id === q.origin_task_id);
    if (origin) assert.ok(candidates.every((c) => !b.manifest.sections.some((s) => s.id === c.id && s.document_id === origin.id)));
    assert.ok(candidates.every((c) => Object.keys(c).join(',') === 'id,text'), 'no gold labels in candidate payload');
  }
});

test('unsafe paths, invalid source ranges and oversized spans are rejected', () => {
  reject((b) => { b.manifest.documents[0].snapshot = '../escape.txt'; }, /unsafe snapshot path/);
  reject((b) => { b.manifest.documents[0].source.path = '/escape.txt'; }, /missing source provenance/);
  reject((b) => { b.manifest.documents[0].source.end_line++; }, /source span length mismatch/);
  reject((b) => { b.manifest.sections[0].start_line = 0; }, /invalid section span/);
  reject((b) => { b.manifest.limits.max_section_bytes = 1; }, /section exceeds/);
});

test('study enforces query counts, candidate limits, decision targets and both spend/request ceilings', () => {
  assert.throws(() => validateStudy(smallBundle()), /20 development and 40 held-out/);
  for (const change of [
    (m) => { m.limits.candidate_limit++; },
    (m) => { m.decision_rule.min_gold_recall = 0.9; },
    (m) => { m.budgets.retrieval.usd++; },
    (m) => { m.budgets.retrieval.requests++; },
    (m) => { m.budgets.citation_probe.usd++; },
    (m) => { m.budgets.citation_probe.requests++; },
  ]) {
    const b = bundle(); change(b.manifest);
    assert.throws(() => validateStudy(b), /changed (candidate limits|decision rule|budget contract)/);
  }
});

test('validator command succeeds and fails in a scratch git project with a temporary HOME', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-jev-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const home = join(dir, 'home'); mkdirSync(home);
  const project = join(dir, 'project'); mkdirSync(project);
  const env = { ...withoutOrbitEnv(), HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  assert.equal(spawnExited('git', ['init', '-q', project], { env }).status, 0); hermeticGit(project);
  adoptFixture(project);
  const fixture = join(project, 'jev'); cpSync(DIR, fixture, { recursive: true });
  const run = () => spawnExited(process.execPath, [CLI, fixture], { cwd: project, env, encoding: 'utf8' });
  let result = run(); assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).queries, 60);
  const file = join(fixture, 'corpus', 'attack.txt');
  writeFileSync(file, readFileSync(file, 'utf8') + 'corruption\n');
  result = run(); assert.equal(result.status, 1); assert.match(result.stderr, /changed source hash/);
  cpSync(DIR, fixture, { recursive: true });
  rmSync(file); result = run(); assert.equal(result.status, 1); assert.match(result.stderr, /ENOENT/);
  cpSync(DIR, fixture, { recursive: true });
  writeFileSync(join(fixture, 'retrieval.json'), '{}\n');
  result = run(); assert.equal(result.status, 1); assert.match(result.stderr, /changed retrieval hash/);
});

// ---------------------------------------------------------------------------------------------------------------
// citations.json: the citation-support probe's claim/section pairs (RS-MUY1K1GV4H14), checked against this corpus.

const citationRegister = async (fixtures) => {
  const { loadCorpus } = await import('../experiments/jev/corpus.mjs');
  const { buildRegister } = await import('../experiments/jev/citations.mjs');
  return buildRegister(loadCorpus(DIR), fixtures.unavailable_sources);
};
const citations = () => JSON.parse(readFileSync(join(DIR, 'citations.json'), 'utf8'));

test('citation fixtures: 80 reviewed claims, family splits of 29/51, genuine claims and every required mutation class', async () => {
  const { validateFixtures, REQUIRED_MUTATIONS } = await import('../experiments/jev/citations.mjs');
  const f = citations();
  const counts = validateFixtures(f, await citationRegister(f));
  assert.deepEqual({ claims: counts.claims, development: counts.development, held_out: counts.held_out }, { claims: 80, development: 29, held_out: 51 });
  assert.ok(counts.genuine >= 20);
  for (const m of REQUIRED_MUTATIONS) assert.ok(counts.mutations.includes(m), m);
  for (const c of f.claims) assert.ok(c.origin !== 'synthetic' || c.family === 'attack' || c.mutation === 'invented-source', `${c.id}: synthetic text is confined and marked`);
  assert.ok(f.review.independent_of.includes('Jev') && f.review.labels_frozen_before_responses);
  assert.match(f.interpretation, /no label asserts that the code was checked/);
});

test('citation fixtures: the frozen contract names these fixtures, labels and corpus', async () => {
  const { labelsDigest } = await import('../experiments/jev/citations.mjs');
  const contract = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'experiments', 'jev', 'citations-evaluation.json'), 'utf8'));
  assert.equal(contract.fixtures_sha256, sha256(readFileSync(join(DIR, 'citations.json'))));
  assert.equal(contract.labels_sha256, labelsDigest(citations()));
  assert.equal(contract.manifest_sha256, sha256(readFileSync(join(DIR, 'manifest.json'))));
  const { budgets } = JSON.parse(readFileSync(join(DIR, 'manifest.json'), 'utf8'));
  assert.deepEqual({ usd: contract.budget.usd, requests: contract.budget.requests }, { usd: budgets.citation_probe.usd, requests: budgets.citation_probe.requests });
});

test('citation fixtures: changed labels, leakage, bad expectations and missing provenance are rejected', async () => {
  const { validateFixtures, labelsDigest } = await import('../experiments/jev/citations.mjs');
  const base = citations();
  const register = await citationRegister(base);
  const reject = (change, expected, { rehash = true } = {}) => {
    const f = structuredClone(base); change(f);
    if (rehash) f.labels_sha256 = labelsDigest(f);
    assert.throws(() => validateFixtures(f, register), expected);
  };
  reject((f) => { f.claims[0].expected.support = 'contradicted'; }, /changed reviewed labels/, { rehash: false });
  reject((f) => { f.claims[0].split = 'held-out'; }, /split leakage/);
  reject((f) => { const c = f.claims.find((x) => x.family === 'usage'); c.family = 'cache'; c.split = 'development'; }, /split leakage: .* both splits/);
  reject((f) => { f.claims[0].expected.quote = 'not-found'; }, /quote expectation mismatch/);
  reject((f) => { f.claims[0].expected.source = 'unknown'; f.claims[0].expected.support = null; }, /source expectation mismatch/);
  reject((f) => { f.claims.find((c) => c.expected.source === 'unknown').expected.support = 'contradicted'; }, /support is judged exactly when the source is available/);
  reject((f) => { f.claims[1].rationale = ' '; }, /missing rationale/);
  reject((f) => { f.claims[1].alternatives = ['contradicted']; }, /ambiguity note/);
  reject((f) => { f.claims[2].derived_from = 'cache-03'; }, /derived_from/);
  reject((f) => { f.review.independent_of = []; }, /independent of Jev/);
  reject((f) => { f.review.labels_frozen_before_responses = false; }, /frozen before any Jev response/);
  reject((f) => { f.claims = f.claims.filter((c) => c.mutation !== 'changed-version'); }, /missing mutation class: changed-version/);
  reject((f) => { f.claims = f.claims.filter((c) => c.split === 'held-out' || c.id === 'cache-01'); }, /at least 20 development/);
  reject((f) => { f.claims[5].claim = f.claims[4].claim.toUpperCase(); }, /duplicate claim text/);
});
