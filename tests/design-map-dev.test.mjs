import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, existsSync, cpSync, symlinkSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { readMap, mapHash } from '../ops/design_map.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const evaluator = new URL('../docs/research/design-map-dev/evaluate.mjs', import.meta.url);
const api = async () => { assert.ok(existsSync(evaluator), 'known-item evaluator must exist'); return import(evaluator); };

const runtimeProvenancePaths = new Set([
  'ops/design_map.mjs',
  'ops/design_map_embeddings.mjs',
  'ops/design_map_vectors.mjs',
  'ops/design_map_resident.mjs',
  'ops/design_map_rerank.mjs',
  'ops/design_map_provider.mjs',
  'ops/design_map_confined.mjs',
  'ops/design_map_embed.py',
  'ops/design_map_rerank.py',
]);

async function assertArtifactDigests(t, digests) {
  const { sha } = await api();
  for (const [path, digest] of Object.entries(digests)) {
    assert.match(digest, /^[a-f0-9]{64}$/, `${path}: invalid recorded SHA-256`);
    const current = sha(readFileSync(new URL('../' + path, import.meta.url)));
    // Measured runtime revisions are provenance, not a lock on future runtime edits.
    // Keep the original digest; scripts and frozen inputs still require re-measurement.
    if (runtimeProvenancePaths.has(path)) {
      if (digest !== current) t.diagnostic(`stale provenance: ${path}; measured ${digest}, current ${current}`);
    } else assert.equal(digest, current, `${path}: pinned measurement digest changed; re-measure`);
  }
}

// Run the real artifact checks in a disposable repository, excluding these regression
// tests so the nested runner cannot recurse. All research inputs are real copies.
function artifactFixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-dev-artifacts-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const path of ['ops', 'plugin', 'lib', 'chain/harnesses.mjs', 'docs/research', 'tests/helpers', 'tests/design-map-dev.test.mjs']) {
    cpSync(new URL('../' + path, import.meta.url), join(dir, path), { recursive: true });
  }
  symlinkSync(join(import.meta.dirname, '..', 'node_modules'), join(dir, 'node_modules'), 'dir');
  const home = join(dir, 'home'); mkdirSync(home);
  const env = { ...withoutOrbitEnv(), HOME: home };
  delete env.NODE_TEST_CONTEXT;
  const run = () => spawnExited(process.execPath, ['--test', '--test-reporter=tap',
    '--test-name-pattern=^(lexical rankings|embedding-text rankings|fusion artifact|rerank input artifact)',
    'tests/design-map-dev.test.mjs'], { cwd: dir, env, encoding: 'utf8', timeout: 60_000 });
  return { dir, run };
}

test('a moved module digest is reported, not failed', t => {
  const f = artifactFixture(t), module = join(f.dir, 'ops/design_map.mjs');
  writeFileSync(module, readFileSync(module, 'utf8') + '\n// Unrelated module edit; measurement inputs are unchanged.\n');
  const result = f.run();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /# pass 4\b/);
  assert.equal((result.stdout.match(/stale provenance: ops\/design_map\.mjs/g) ?? []).length, 4);
});

const artifactCases = [
  ['lexical', 'lexical rankings'],
  ['embedding-text', 'embedding-text rankings'],
  ['fusion', 'fusion artifact'],
  ['rerank-inputs', 'rerank input artifact'],
];
const runtimeDependencyCases = [
  ['ops/design_map_embeddings.mjs', ['lexical', 'embedding-text', 'fusion', 'rerank-inputs']],
  ['ops/design_map_vectors.mjs', ['lexical', 'embedding-text', 'fusion', 'rerank-inputs']],
  ['ops/design_map_resident.mjs', ['embedding-text', 'fusion', 'rerank-inputs']],
  ['ops/design_map_rerank.mjs', ['fusion', 'rerank-inputs']],
  ['ops/design_map_provider.mjs', ['embedding-text', 'fusion']],
  ['ops/design_map_confined.mjs', ['rerank-inputs']],
  ['ops/design_map_embed.py', ['lexical', 'embedding-text', 'fusion', 'rerank-inputs']],
  ['ops/design_map_rerank.py', ['fusion', 'rerank-inputs']],
];

test('moved runtime dependency digests are reported, not failed', async t => {
  const f = artifactFixture(t);
  const originals = new Map(artifactCases.map(([name]) => [name,
    readFileSync(join(f.dir, `docs/research/design-map-dev/results-${name}.json`))]));
  for (const [path, affected] of runtimeDependencyCases) await t.test(path, () => {
    const file = join(f.dir, path), before = readFileSync(file);
    const comment = path.endsWith('.py') ? '#' : '//';
    try {
      writeFileSync(file, Buffer.concat([before, Buffer.from(`\n${comment} Unrelated runtime edit; measurement inputs are unchanged.\n`)]));
      const result = f.run();
      assert.equal(result.status, 0, result.stdout + result.stderr);
      assert.match(result.stdout, /# pass 4\b/);
      const blocks = result.stdout.split(/^# Subtest: /m);
      for (const [name, prefix] of artifactCases) {
        const block = blocks.find(block => block.startsWith(prefix));
        assert.ok(block, `${name}: missing artifact verdict`);
        const diagnostics = block.split('\n').filter(line => line.startsWith(`# stale provenance: ${path};`));
        assert.equal(diagnostics.length, affected.includes(name) ? 1 : 0, `${name}: ${path} diagnostic count`);
        if (affected.includes(name)) {
          const measured = JSON.parse(originals.get(name)).digests[path];
          assert.ok(diagnostics[0].includes(`measured ${measured}, current `), `${name}: original measured digest`);
        }
        assert.deepEqual(readFileSync(join(f.dir, `docs/research/design-map-dev/results-${name}.json`)), originals.get(name));
      }
    } finally { writeFileSync(file, before); }
  });
});

test('measurement scripts and frozen query inputs still fail the artifact suite when changed', async t => {
  const f = artifactFixture(t);
  const baseline = f.run();
  assert.equal(baseline.status, 0, baseline.stdout + baseline.stderr);
  for (const path of [
    'design-map-dev/evaluate.mjs',
    'design-map-dev/compare-lexical.mjs',
    'design-map-dev/compare-embedding-text.mjs',
    'design-map-dev/compare-fusion.mjs',
    'design-map-dev/compare-rerank-inputs.mjs',
    'design-map-dev/compare-models.mjs',
    'design-map-dev/queries.json',
    'design-map-dev/lexical-known-items.json',
    'design-map-retrieval/queries.json',
    'design-map-retrieval/labels.json',
  ]) await t.test(path, () => {
    const file = join(f.dir, 'docs/research', path), before = readFileSync(file);
    try {
      // Valid JavaScript/JSON still parses: only the input's bytes have moved.
      writeFileSync(file, Buffer.concat([before, Buffer.from('\n')]));
      const result = f.run();
      assert.equal(result.status, 1, result.stdout + result.stderr);
      assert.match(result.stdout, /ERR_ASSERTION/);
    } finally { writeFileSync(file, before); }
  });
});

test('malformed module provenance is rejected by the artifact suite', t => {
  const f = artifactFixture(t), file = join(f.dir, 'docs/research/design-map-dev/results-lexical.json');
  const result = JSON.parse(readFileSync(file));
  result.digests['ops/design_map.mjs'] = 'not-a-sha256';
  writeFileSync(file, JSON.stringify(result));
  const verdict = f.run();
  assert.equal(verdict.status, 1, verdict.stdout + verdict.stderr);
  assert.match(verdict.stdout, /ERR_ASSERTION/);
  assert.match(verdict.stdout, /ops\/design_map\.mjs/);
});

test('malformed runtime dependency provenance is rejected by every affected artifact', async t => {
  const f = artifactFixture(t);
  for (const [path, affected] of runtimeDependencyCases) for (const name of affected) await t.test(`${name}: ${path}`, () => {
    const file = join(f.dir, `docs/research/design-map-dev/results-${name}.json`), before = readFileSync(file);
    try {
      const result = JSON.parse(before);
      result.digests[path] = 'not-a-sha256';
      writeFileSync(file, JSON.stringify(result));
      const verdict = f.run();
      assert.equal(verdict.status, 1, verdict.stdout + verdict.stderr);
      assert.match(verdict.stdout, /# fail 1\b/);
      assert.ok(verdict.stdout.includes(`${path}: invalid recorded SHA-256`), verdict.stdout);
    } finally { writeFileSync(file, before); }
  });
});

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-dev-eval-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { ...withoutOrbitEnv(), HOME: join(dir, 'home') };
  mkdirSync(env.HOME);
  assert.equal(spawnExited('git', ['init', '-q', dir], { env }).status, 0); hermeticGit(dir);
  adoptFixture(dir, { adapter: false, chain: false, backlog: false });
  const entries = ['lease', 'lease', 'locks', 'locks'].map((term, i) => ({
    code: `TEST-${i + 1}-RULE`, title: term, directive: `Use ${term}.`,
    domain: i < 2 ? 'concurrency' : 'security', kind: 'rule', source_form: 'prose',
    check: 'Check it.', rationale: '', problem: '', applies_when: '', does_not_apply_when: '',
    trade_off: '', anti_pattern: '', tags: [term], confidence: 'stated',
    citations: [{ book: 'Fixture', file: 'fixture.md', chapter: '1', lines: [1, 2] }],
  }));
  for (const e of entries) {
    mkdirSync(join(dir, 'entries', e.domain), { recursive: true });
    writeFileSync(join(dir, 'entries', e.domain, `${e.code}.md`), `---\n${stringify(e)}---\n`);
  }
  const map = readMap(dir), meta = { hash: mapHash(map.files), held_out: ['TEST-1-RULE', 'TEST-3-RULE'] };
  writeFileSync(join(dir, 'map.json'), JSON.stringify(meta));
  return { dir, map, meta, env };
}

test('known-item metrics count rank boundaries, missing targets and reciprocal ranks beyond ten', async () => {
  const { metrics, summarize } = await api();
  assert.deepEqual(metrics(1), { hit1: 1, hit5: 1, hit10: 1, rr: 1 });
  assert.deepEqual(metrics(5), { hit1: 0, hit5: 1, hit10: 1, rr: 0.2 });
  assert.deepEqual(metrics(10), { hit1: 0, hit5: 0, hit10: 1, rr: 0.1 });
  assert.deepEqual(metrics(11), { hit1: 0, hit5: 0, hit10: 0, rr: 1 / 11 });
  assert.deepEqual(metrics(null), { hit1: 0, hit5: 0, hit10: 0, rr: 0 });
  assert.deepEqual(summarize([{ rank: 1 }, { rank: 5 }, { rank: 10 }, { rank: null }]),
    { hit1: 0.25, hit5: 0.5, hit10: 0.75, mrr: 0.325 });
  for (const rank of [0, -1, 1.5, Infinity]) assert.throws(() => metrics(rank), /rank/);
});

test('seeded strata exclude held-out targets, remain deterministic and reject undersized domains', async t => {
  const { sample } = await api(), f = fixture(t);
  const selected = sample(f.map.entries, f.meta.held_out, 'test-seed', 1);
  assert.deepEqual(selected.map(e => e.code), ['TEST-2-RULE', 'TEST-4-RULE']);
  assert.deepEqual(sample([...f.map.entries].reverse(), f.meta.held_out, 'test-seed', 1), selected);
  assert.throws(() => sample(f.map.entries, f.meta.held_out, 'test-seed', 2), /too few/);
});

async function manifest(f) {
  const { sample, sha } = await api();
  return { map_hash: f.meta.hash, held_out_sha256: sha(JSON.stringify([...f.meta.held_out].sort())),
    seed: 'test-seed', per_domain: 1, candidate_count: 4,
    queries: sample(f.map.entries, f.meta.held_out, 'test-seed', 1).map((e, i) => ({
      id: `d${i + 1}`, target: e.code, domain: e.domain, source: e.path,
      source_sha256: sha(f.map.files.find(file => file.path === e.path).bytes), question: e.title,
    })) };
}

test('validation refuses changed map bytes, metadata, held-out targets and duplicate targets', async t => {
  const { validate } = await api(), f = fixture(t), set = await manifest(f);
  assert.doesNotThrow(() => validate(f.map, f.meta, set));
  assert.throws(() => validate(f.map, { ...f.meta, hash: 'wrong' }, set), /hash/);
  assert.throws(() => validate(f.map, f.meta, { ...set, map_hash: 'wrong' }), /hash/);
  assert.throws(() => validate(f.map, { ...f.meta, held_out: [] }, set), /held-out/);
  const bad = structuredClone(set); bad.queries[0].target = 'TEST-1-RULE';
  assert.throws(() => validate(f.map, f.meta, bad), /held-out/);
  bad.queries[0].target = bad.queries[1].target;
  assert.throws(() => validate(f.map, f.meta, bad), /duplicate/);
  f.map.files[0].bytes = Buffer.from('altered');
  assert.throws(() => validate(f.map, f.meta, set), /hash/);
});

test('offline CLI ranks against every entry including held-out distractors, and refuses hash mismatch', async t => {
  const f = fixture(t), set = await manifest(f), file = join(f.dir, 'queries.json');
  writeFileSync(file, JSON.stringify(set));
  const invoke = () => spawnExited(process.execPath, [evaluator.pathname, f.dir, '--queries', file], { encoding: 'utf8', cwd: f.dir, env: f.env });
  const cli = invoke(); assert.equal(cli.status, 0, cli.stderr);
  const result = JSON.parse(cli.stdout);
  assert.equal(result.candidate_count, 4);
  assert.deepEqual(result.per_query.map(q => q.rank), [2, 2]);
  assert.deepEqual(result.overall, { hit1: 0, hit5: 1, hit10: 1, mrr: 0.5 });
  assert.deepEqual(result.per_query[0].top10, ['TEST-1-RULE', 'TEST-2-RULE']);
  set.map_hash = 'wrong'; writeFileSync(file, JSON.stringify(set));
  assert.match(invoke().stderr, /hash/); assert.notEqual(invoke().status, 0);
  const noDir = spawnExited(process.execPath, [evaluator.pathname], { encoding: 'utf8', cwd: f.dir, env: f.env });
  assert.notEqual(noDir.status, 0); assert.match(noDir.stderr, /MAP_DIR/);
});

test('overlap uses the production analyzer separately on title and directive', async () => {
  const { overlap } = await api();
  assert.deepEqual(overlap('How do we use locks?', { title: 'Locks', directive: 'Use fences.' }, []),
    { query_terms: ['do', 'locks', 'use'], title_terms: ['locks'], directive_terms: ['use'], shared_terms: ['locks', 'use'], fraction: 2 / 3 });
});

test('named seed changes selection within a domain, independently of traversal order', async t => {
  const { sample } = await api(), f = fixture(t), entries = f.map.entries.filter(e => e.domain === 'concurrency');
  assert.equal(sample(entries, [], 'alpha', 1)[0].code, 'TEST-1-RULE');
  assert.equal(sample(entries, [], 'beta', 1)[0].code, 'TEST-2-RULE');
});

test('evaluation retains deep ranks and zero-overlap misses instead of dropping hard questions', async () => {
  const { evaluate } = await api();
  const entries = Array.from({ length: 12 }, (_, i) => ({ code: `e${String(i).padStart(2, '0')}`,
    title: 'leases', directive: 'leases', tags: [], domain: 'concurrency' }));
  const result = evaluate(entries, [
    { id: 'deep', target: 'e11', question: 'leases', domain: 'concurrency' },
    { id: 'missing', target: 'e00', question: 'unrelated', domain: 'concurrency' },
  ]);
  assert.deepEqual(result.per_query.map(q => q.rank), [12, null]);
  assert.equal(result.query_count, 2); assert.equal(result.overall.mrr, 1 / 24);
  assert.equal(result.overall.hit10, 0);
  assert.equal(result.overlap.any_title_or_directive, 0.5);
});

test('committed development artifacts bind question text, full corpus, metrics and report claims', async () => {
  const { sha, metrics } = await api(), data = new URL('../docs/research/design-map-dev/', import.meta.url);
  const bytes = readFileSync(new URL('queries.json', data)), set = JSON.parse(bytes);
  const r = JSON.parse(readFileSync(new URL('results-bm25.json', data)));
  const report = readFileSync(new URL('../docs/research/design-map-dev.md', import.meta.url), 'utf8');
  const frozen = JSON.parse(readFileSync(new URL('../docs/research/design-map-retrieval/labels.json', import.meta.url)));
  assert.ok(set.queries.length >= 300); assert.equal(new Set(set.queries.map(q => q.target)).size, set.queries.length);
  assert.equal(new Set(set.queries.map(q => q.question)).size, set.queries.length);
  assert.ok(set.queries.every(q => q.question.trim().endsWith('?') && !frozen.held_out.includes(q.target)));
  assert.equal(set.held_out_count, frozen.held_out.length);
  assert.equal(set.held_out_sha256, sha(JSON.stringify([...frozen.held_out].sort())));
  assert.equal(set.map_hash, frozen.map_hash); assert.equal(r.map_hash, set.map_hash);
  assert.equal(r.queries_sha256, sha(bytes)); assert.equal(r.candidate_scope, 'all_entries');
  assert.equal(r.candidate_count, 10991); assert.equal(r.query_count, set.queries.length);
  for (const key of ['evaluator_sha256', 'ranker_sha256']) assert.match(r[key], /^[a-f0-9]{64}$/);
  assert.match(set.writer, /GPT-6.*Codex/); assert.equal(set.map_distiller, 'Claude/Sonnet');
  for (const [domain, stratum] of Object.entries(set.strata)) {
    assert.equal(set.queries.filter(q => q.domain === domain).length, 25);
    assert.equal(stratum.sampled, 25); assert.ok(stratum.eligible <= stratum.total);
  }
  assert.equal(Object.values(set.strata).reduce((n, s) => n + s.total, 0), r.candidate_count);
  assert.equal(Object.values(set.strata).reduce((n, s) => n + s.eligible, 0), r.candidate_count - set.held_out_count);
  assert.equal(r.per_query.length, set.queries.length);
  r.per_query.forEach((row, i) => {
    const q = set.queries[i]; assert.equal(row.id, q.id); assert.equal(row.target, q.target); assert.equal(row.domain, q.domain);
    for (const [key, value] of Object.entries(metrics(row.rank))) assert.equal(row[key], value);
    assert.ok(row.rank === null || row.rank <= row.returned_count);
    assert.ok(row.returned_count <= r.candidate_count);
    assert.equal(row.top10.length, Math.min(10, row.returned_count));
    assert.equal(new Set(row.top10).size, row.top10.length);
    if (row.rank !== null && row.rank <= 10) assert.equal(row.top10[row.rank - 1], q.target);
    else assert.ok(!row.top10.includes(q.target));
    const o = row.overlap;
    assert.deepEqual(o.shared_terms, [...new Set([...o.title_terms, ...o.directive_terms])].sort());
    assert.ok(o.shared_terms.every(term => o.query_terms.includes(term)));
    assert.equal(o.fraction, o.query_terms.length ? o.shared_terms.length / o.query_terms.length : 0);
  });
  for (const [key, rowKey] of [['hit1', 'hit1'], ['hit5', 'hit5'], ['hit10', 'hit10'], ['mrr', 'rr']]) {
    assert.equal(r.overall[key], r.per_query.reduce((n, q) => n + q[rowKey], 0) / r.query_count);
    for (const [domain, scores] of Object.entries(r.by_domain)) {
      const rows = r.per_query.filter(q => q.domain === domain);
      assert.equal(scores.queries, rows.length);
      assert.equal(scores[key], rows.reduce((n, q) => n + q[rowKey], 0) / rows.length);
    }
  }
  for (const [key, terms] of [['any_title', 'title_terms'], ['any_directive', 'directive_terms'], ['any_title_or_directive', 'shared_terms']])
    assert.equal(r.overlap[key], r.per_query.filter(q => q.overlap[terms].length).length / r.query_count);
  assert.equal(r.overlap.mean_query_term_fraction, r.per_query.reduce((n, q) => n + q.overlap.fraction, 0) / r.query_count);
  assert.match(report, /^## Query set$/m); assert.match(report, /^## Results$/m);
  assert.match(report, /every entry is a candidate/); assert.match(report, /not.*recall/i);
  assert.ok(report.includes(`| BM25 | ${['hit1', 'hit5', 'hit10', 'mrr'].map(k => r.overall[k].toFixed(4)).join(' | ')} |`));
  assert.ok(report.includes(`${(100 * r.overlap.any_title_or_directive).toFixed(2)}%`));
});

test('hybrid adapter refuses successful fallback warnings and preserves full candidate limit', async t => {
  const { run } = await api(), f = fixture(t), set = await manifest(f), file = join(f.dir, 'queries.json');
  writeFileSync(file, JSON.stringify(set));
  const options = { hybrid: true, queriesFile: file };
  const searchProcess = (_program, args) => {
    assert.deepEqual(args.slice(1), ['search', args[2], '--dir', f.dir, '--hybrid', '--max', '4', '--json']);
    assert.ok(['lease', 'locks'].includes(args[2]));
    return { status: 0, stdout: JSON.stringify(f.map.entries.map(e => ({ code: e.code }))), stderr: '' };
  };
  assert.throws(() => run(f.dir, { ...options, searchProcess: (...args) => ({ ...searchProcess(...args),
    stderr: 'warning: embeddings stale; falling back to BM25\n' }) }), /unverified hybrid.*falling back/s);
  const result = run(f.dir, { ...options, searchProcess });
  assert.equal(result.retriever, 'hybrid'); assert.equal(result.candidate_count, 4);
  assert.deepEqual(result.per_query.map(q => q.rank), [2, 4]);
  assert.equal(result.overall.mrr, 0.375);
  assert.throws(() => run(f.dir, { ...options, searchProcess: () => ({ status: 1, stderr: 'failed' }) }), /hybrid search failed/);
});

test('model selection applies the declared MRR tolerance before latency and cost ties',async()=>{
  const { choose, percentile }=await import('../docs/research/design-map-dev/compare-models.mjs');
  const row=(model,mrr,p95,seconds,bytes)=>({model,overall:{mrr},latency_ms:{p95},embed_seconds:seconds,index_bytes:bytes});
  const fast=row('fast',0.291,10,30,100),best=row('best',0.3,20,20,50),weak=row('weak',0.28,1,1,1);
  assert.equal(choose([weak,best,fast]).model,'fast');
  assert.equal(choose([best,row('tie',0.3,20,10,100)]).model,'tie');
  assert.equal(choose([best,row('tie',0.3,20,20,25)]).model,'tie');
  assert.equal(percentile([40,10,30,20],0.5),20);assert.equal(percentile([40,10,30,20],0.95),40);
});

test('comparison embeds only a scratch map and cross-checks batch rankings against real CLI queries',async t=>{
  const { compare }=await import('../docs/research/design-map-dev/compare-models.mjs');
  const { withoutOrbitEnv }=await import('./helpers/ops-fixture.mjs');
  const f=fixture(t),set=await manifest(f),queriesFile=join(f.dir,'queries.json'),stub=join(f.dir,'provider.mjs');
  writeFileSync(queriesFile,JSON.stringify(set));
  writeFileSync(stub,`import {readFileSync} from 'node:fs';
if(process.env.MODEL_BENCH_FIXTURE!=='same')process.exit(2);
for(const line of readFileSync(0,'utf8').trim().split('\\n')) {
  const {text}=JSON.parse(line);if(!/^(query|passage): /.test(text))process.exit(1);
  console.log(JSON.stringify({vector:text.includes('lease')?[1,0]:[0,1]}));
}`);
  const quote=s=>"'"+s.replaceAll("'","'\\''")+"'",before=readFileSync(join(f.dir,'map.json'));
  const result=compare(f.dir,`${quote(process.execPath)} ${quote(stub)}`,
    {model:'fixture',queryPrefix:'query: ',passagePrefix:'passage: '},
    {queriesFile,environment:{...withoutOrbitEnv(),HOME:f.dir,MODEL_BENCH_FIXTURE:'same'}});
  assert.deepEqual(readFileSync(join(f.dir,'map.json')),before);
  assert.equal(existsSync(join(f.dir,'index-embeddings.json')),false);
  assert.deepEqual(result.per_query.map(q=>q.rank),[2,2]);
  assert.equal(result.index_version,2);assert.ok(result.vectors_bytes>0);
  assert.ok(result.index_bytes>result.vectors_bytes);assert.match(result.vectors_sha256,/^[a-f0-9]{64}$/);
  assert.equal(result.latency_ms.samples.length,2);assert.ok(result.embed_seconds>0);assert.ok(result.index_bytes>0);
});

test('four model artifacts preserve development identities, derived scores and measured latency',async()=>{
  const { candidates,choose,percentile }=await import('../docs/research/design-map-dev/compare-models.mjs');
  const { summarize,sha }=await api(),data=new URL('../docs/research/design-map-dev/',import.meta.url);
  const bytes=readFileSync(new URL('queries.json',data)),set=JSON.parse(bytes);
  const rows=candidates.map(candidate=>{
    const r=JSON.parse(readFileSync(new URL(`results-${candidate.model.split('/')[1]}.json`,data)));
    for(const key of ['model','queryPrefix','passagePrefix'])assert.equal(r[key],candidate[key]);
    assert.equal(r.map_hash,set.map_hash);assert.equal(r.queries_sha256,sha(bytes));
    assert.equal(r.candidate_scope,'all_entries');assert.equal(r.candidate_count,set.candidate_count);
    assert.equal(r.query_count,300);assert.deepEqual(r.per_query.map(q=>q.id),set.queries.map(q=>q.id));
    assert.deepEqual(r.per_query.map(q=>q.target),set.queries.map(q=>q.target));
    assert.deepEqual(r.overall,summarize(r.per_query));
    assert.ok(r.per_query.every(q=>q.returned_count===set.candidate_count&&q.rank>=1&&q.rank<=set.candidate_count));
    assert.ok(r.per_query.every(q=>q.top10.length===10&&(q.rank>10||q.top10[q.rank-1]===q.target)));
    const seen=new Map(),expected=set.queries.filter(q=>{const n=seen.get(q.domain)??0;seen.set(q.domain,n+1);return n<3;}).map(q=>q.id);
    assert.deepEqual(r.latency_ms.samples.map(q=>q.id),expected);
    for(const [key,p] of [['p50',0.5],['p95',0.95]])assert.equal(r.latency_ms[key],percentile(r.latency_ms.samples.map(q=>q.milliseconds),p));
    assert.ok(r.embed_seconds>0&&r.index_bytes>0);assert.match(r.index_sha256,/^[a-f0-9]{64}$/);
    return r;
  });
  const { DEFAULT_DESIGN_MAP_EMBED }=await import('../plugin/lib/config.mjs');
  assert.equal(DEFAULT_DESIGN_MAP_EMBED.model,choose(rows).model);
  const report=readFileSync(new URL('../docs/research/design-map-dev.md',import.meta.url),'utf8');
  for(const r of rows)assert.ok(report.includes(`| ${r.model} | ${['hit1','hit5','hit10','mrr'].map(k=>r.overall[k].toFixed(4)).join(' | ')} |`));
});

test('rerank adoption requires both predeclared thresholds and chooses quality before latency',async()=>{
  const {adoptReranker}=await import('../docs/research/design-map-dev/compare-rerankers.mjs');
  const baseline={overall:{mrr:0.3}},row=(model,mrr,p95)=>({model,overall:{mrr},latency_ms:{p95}});
  assert.equal(adoptReranker(baseline,[row('boundary',0.35,1000)]),'boundary');
  assert.equal(adoptReranker(baseline,[row('too-slow',0.6,2000),row('too-small',0.349,100)]),null);
  assert.equal(adoptReranker(baseline,[row('fast',0.4,100),row('better',0.5,1999)]),'better');
  assert.equal(adoptReranker(baseline,[row('slow',0.5,1999),row('fast',0.5,100)]),'fast');
});

test('rerank artifacts use only fixed development queries and report recomputable scores and timings',async()=>{
  const {sha,summarize}=await api(),{percentile}=await import('../docs/research/design-map-dev/compare-models.mjs');
  const {rerankModels,adoptReranker}=await import('../docs/research/design-map-dev/compare-rerankers.mjs');
  const bytes=readFileSync(new URL('../docs/research/design-map-dev/queries.json',import.meta.url)),set=JSON.parse(bytes);
  const report=readFileSync(new URL('../docs/research/design-map-dev.md',import.meta.url),'utf8');
  const rows=[null,...rerankModels].map(model=>JSON.parse(readFileSync(new URL(`../docs/research/design-map-dev/rerank-${model?.split('/')[1]??'fused'}.json`,import.meta.url))));
  for(const row of rows) {
    assert.equal(row.queries_sha256,sha(bytes));assert.equal(row.map_hash,set.map_hash);assert.equal(row.candidate_count,set.candidate_count);
    assert.equal(row.k,50);assert.equal(row.query_count,300);assert.equal(row.candidate_scope,'all_entries');
    assert.equal(row.index_sha256,rows[0].index_sha256);assert.equal(row.vectors_sha256,rows[0].vectors_sha256);
    assert.deepEqual(row.per_query.map(q=>[q.id,q.target]),set.queries.map(q=>[q.id,q.target]));
    assert.deepEqual(row.overall,summarize(row.per_query));
    assert.deepEqual(row.latency_ms.samples.map(q=>q.id),set.queries.map(q=>q.id));
    const times=row.latency_ms.samples.map(q=>q.milliseconds);assert.ok(times.every(t=>t>0&&Number.isFinite(t)));
    assert.equal(row.latency_ms.p50,percentile(times,0.5));assert.equal(row.latency_ms.p95,percentile(times,0.95));
    for(const [domain,summary] of Object.entries(row.by_domain)) {
      const queries=row.per_query.filter(q=>q.domain===domain);assert.deepEqual(summary,{queries:queries.length,...summarize(queries)});
    }
    const cells=[...['hit1','hit5','hit10','mrr'].map(k=>row.overall[k].toFixed(4)),...[row.latency_ms.p50,row.latency_ms.p95].map(n=>(n/1000).toFixed(3))];
    assert.ok(report.includes(`| ${row.model??'Fused e5 baseline'} | ${cells.join(' | ')} |`));
  }
  assert.ok(report.includes(`Adopted reranker: **${adoptReranker(rows[0],rows.slice(1))??'none'}**`));
});


test('confined adoption artifact preserves MiniLM development rankings and the latency gate',async()=>{
  const {sha,summarize}=await api(),{percentile}=await import('../docs/research/design-map-dev/compare-models.mjs');
  const {adoptReranker}=await import('../docs/research/design-map-dev/compare-rerankers.mjs');
  const read=name=>JSON.parse(readFileSync(new URL(`../docs/research/design-map-dev/${name}.json`,import.meta.url)));
  const row=read('rerank-confined-MiniLM'),original=read('rerank-ms-marco-MiniLM-L-6-v2'),baseline=read('rerank-fused');
  const bytes=readFileSync(new URL('../docs/research/design-map-dev/queries.json',import.meta.url));
  assert.equal(row.queries_sha256,sha(bytes));assert.equal(row.map_hash,original.map_hash);
  assert.equal(row.index_sha256,original.index_sha256);assert.equal(row.vectors_sha256,original.vectors_sha256);
  assert.equal(row.model,original.model);assert.equal(row.k,50);assert.equal(row.query_count,300);
  assert.deepEqual(row.per_query,original.per_query);assert.deepEqual(row.overall,summarize(row.per_query));
  assert.deepEqual(row.latency_ms.samples.map(q=>q.id),JSON.parse(bytes).queries.map(q=>q.id));
  const times=row.latency_ms.samples.map(q=>q.milliseconds);assert.ok(times.every(t=>t>0&&Number.isFinite(t)));
  assert.equal(row.latency_ms.p50,percentile(times,.5));assert.equal(row.latency_ms.p95,percentile(times,.95));
  assert.equal(row.environment.providerPolicy,'confined');assert.equal(row.environment.OMP_NUM_THREADS,'1');
  assert.equal(adoptReranker(baseline,[row]),original.model);
  const cells=[...['hit1','hit5','hit10','mrr'].map(k=>row.overall[k].toFixed(4)),...[row.latency_ms.p50,row.latency_ms.p95].map(n=>(n/1000).toFixed(3))];
  const report=readFileSync(new URL('../docs/research/design-map-dev.md',import.meta.url),'utf8');
  assert.ok(report.includes(`| Confined MiniLM | ${cells.join(' | ')} |`));
});

const legRow = (bm25, dense, fused, reranked) => ({ legs: Object.fromEntries(
  Object.entries({ bm25, dense, fused, reranked }).map(([leg, rank]) => [leg, { rank }])) });

test('leg oracle takes the better rank per query, including complementary hits and joint misses', async () => {
  const { summarizeLegs } = await api();
  assert.equal(typeof summarizeLegs, 'function');
  const rows = [legRow(1, null, 2, 1), legRow(null, 5, 11, 5),
    legRow(10, 2, 1, 2), legRow(null, null, null, null)];
  const r = summarizeLegs(rows);
  assert.deepEqual(r.legs.bm25, { hit1: .25, hit5: .25, hit10: .5, mrr: .275 });
  assert.deepEqual(r.legs.dense, { hit1: 0, hit5: .5, hit10: .5, mrr: .175 });
  assert.deepEqual(r.legs.fused, { hit1: .25, hit5: .5, hit10: .5, mrr: (1 / 2 + 1 / 11 + 1) / 4 });
  assert.deepEqual(r.legs.reranked, { hit1: .25, hit5: .75, hit10: .75, mrr: .425 });
  assert.deepEqual(r.legs.oracle, { hit1: .25, hit5: .75, hit10: .75, mrr: .425 });
  // The oracle is a per-query choice, not max(mean(BM25), mean(dense)).
  assert.ok(r.legs.oracle.hit10 > Math.max(r.legs.bm25.hit10, r.legs.dense.hit10));
});

test('leg summary includes deep reciprocal ranks and the inclusive pre-rerank recall ladder', async () => {
  const { summarizeLegs } = await api();
  assert.equal(typeof summarizeLegs, 'function');
  const rows = [50, 51, 100, 101, 200, 201, null].map(rank => legRow(null, rank, rank, 1));
  const r = summarizeLegs(rows);
  assert.deepEqual(r.fused_recall, { 'recall@50': 1 / 7, 'recall@100': 3 / 7, 'recall@200': 5 / 7 });
  assert.equal(r.legs.oracle.mrr, (1 / 50 + 1 / 51 + 1 / 100 + 1 / 101 + 1 / 200 + 1 / 201) / 7);
  assert.equal(r.legs.oracle.hit10, 0);
  assert.equal(r.legs.reranked.hit10, 1);
});

test('leg summary refuses empty queries, missing legs and invalid ranks', async () => {
  const { summarizeLegs } = await api();
  assert.equal(typeof summarizeLegs, 'function');
  assert.throws(() => summarizeLegs([]), /empty/);
  for (const leg of ['bm25', 'dense', 'fused', 'reranked']) {
    const row = legRow(1, 1, 1, 1); delete row.legs[leg];
    assert.throws(() => summarizeLegs([row]), /leg/);
    row.legs[leg] = { rank: 0 };
    assert.throws(() => summarizeLegs([row]), /rank/);
  }
});

test('leg CLI reports all stages from scratch providers and refuses stale indexes or failed scorers', async t => {
  const { buildEmbeddings } = await import('../ops/design_map_embeddings.mjs');
  const { writeEmbeddings } = await import('../ops/design_map_vectors.mjs');
  const f = fixture(t), set = await manifest(f), file = join(f.dir, 'queries.json');
  const provider = join(f.dir, 'provider.mjs');
  writeFileSync(file, JSON.stringify(set));
  writeFileSync(provider, `import {createInterface} from 'node:readline';
for await (const line of createInterface({input:process.stdin})) {
  const r=JSON.parse(line);
  if(r.text) console.log(JSON.stringify({vector:r.text.includes('lease')?[1,0]:[0,1]}));
  else console.log(JSON.stringify({scores:r.texts.map((_,i)=>i)}));
}`);
  const quote = s => "'" + s.replaceAll("'", "'\\''") + "'";
  const command = `${quote(process.execPath)} ${quote(provider)}`;
  const options = { command, model: 'fixture', env: f.env, cwd: f.dir, queryPrefix: '', passagePrefix: '' };
  const saved = buildEmbeddings(f.map.entries, f.meta.hash, options);
  // Distinct document vectors make dense disagree with lexical, and fusion with rerank.
  saved.vectors = [[1, 1], [1, 0], [1, 1], [0, 1]];
  writeEmbeddings(f.dir, saved);
  const indexFile = join(f.dir, 'index-embeddings.json'), before = readFileSync(indexFile);
  const args = [evaluator.pathname, f.dir, '--queries', file, '--legs', '--embed-command', command,
    '--rerank-command', command, '--rerank-model', 'fixture', '--rerank-k', '2'];
  const invoke = () => spawnExited(process.execPath, args, { encoding: 'utf8', cwd: f.dir, env: f.env });
  const child = invoke(); assert.equal(child.status, 0, child.stderr);
  const r = JSON.parse(child.stdout);
  assert.equal(r.query_count, 2); assert.equal(r.candidate_count, 4);
  assert.deepEqual(Object.keys(r.legs), ['bm25', 'dense', 'fused', 'reranked', 'oracle']);
  assert.equal(r.legs.bm25.mrr, .5); assert.equal(r.legs.dense.mrr, 1);
  assert.equal(r.legs.fused.mrr, .75); assert.equal(r.legs.reranked.mrr, .75); assert.equal(r.legs.oracle.mrr, 1);
  assert.deepEqual(r.per_query.map(q => [q.legs.bm25.rank, q.legs.dense.rank, q.legs.fused.rank, q.legs.reranked.rank]),
    [[2, 1, 2, 1], [2, 1, 1, 2]]);
  assert.deepEqual(r.fused_recall, { 'recall@50': 1, 'recall@100': 1, 'recall@200': 1 });
  for (const q of r.per_query) {
    assert.deepEqual(q.legs.reranked.top10.slice(2), q.legs.fused.top10.slice(2));
    assert.deepEqual(q.fused_top200, q.legs.fused.top10);
    assert.equal(q.legs.dense.returned_count, 4);
  }
  assert.deepEqual(readFileSync(indexFile), before);
  const stale = JSON.parse(before); stale.hash = 'stale'; writeFileSync(indexFile, JSON.stringify(stale));
  const bad = invoke(); assert.notEqual(bad.status, 0); assert.match(bad.stderr, /stale/); assert.equal(bad.stdout, '');
  writeFileSync(indexFile, before);
  writeFileSync(provider, `import {createInterface} from 'node:readline';
for await (const line of createInterface({input:process.stdin})) {
 const r=JSON.parse(line);console.log(JSON.stringify(r.text?{vector:[1,0]}:{scores:[]}));
}`);
  const failed = invoke(); assert.notEqual(failed.status, 0); assert.match(failed.stderr, /scores/); assert.equal(failed.stdout, '');
});

test('committed leg rankings independently reproduce every stage, oracle and recall-ladder figure', async () => {
  const data = new URL('../docs/research/design-map-dev/', import.meta.url);
  const bytes = readFileSync(new URL('queries.json', data)), set = JSON.parse(bytes);
  const file = new URL('results-legs.json', data);
  assert.ok(existsSync(file), 'committed per-leg ranking evidence is required');
  const r = JSON.parse(readFileSync(file)), { sha } = await api();
  assert.equal(r.queries_sha256, sha(bytes)); assert.equal(r.map_hash, set.map_hash);
  assert.equal(r.candidate_scope, 'all_entries'); assert.equal(r.candidate_count, set.candidate_count);
  assert.equal(r.query_count, set.queries.length); assert.equal(r.per_query.length, set.queries.length);
  assert.equal(r.model, 'intfloat/e5-base-v2');
  assert.deepEqual(r.reranker, { model: 'cross-encoder/ms-marco-MiniLM-L-6-v2', k: 50 });
  for (const digest of [r.index_sha256, r.vectors_sha256, ...Object.values(r.digests)]) assert.match(digest, /^[a-f0-9]{64}$/);
  assert.deepEqual(r.per_query.map(q => [q.id, q.target, q.domain]), set.queries.map(q => [q.id, q.target, q.domain]));
  for (const row of r.per_query) {
    for (const leg of ['bm25', 'dense', 'fused', 'reranked']) {
      const q = row.legs[leg]; assert.ok(q, `${row.id}: missing ${leg}`);
      assert.ok(q.rank === null || (Number.isSafeInteger(q.rank) && q.rank >= 1 && q.rank <= q.returned_count));
      assert.ok(q.returned_count <= r.candidate_count);
      assert.equal(q.top10.length, Math.min(10, q.returned_count));
      assert.equal(new Set(q.top10).size, q.top10.length);
      assert.equal(q.top10.indexOf(row.target) + 1, q.rank !== null && q.rank <= 10 ? q.rank : 0);
    }
    assert.equal(row.fused_top200.length, Math.min(200, row.legs.fused.returned_count));
    assert.equal(new Set(row.fused_top200).size, row.fused_top200.length);
    assert.deepEqual(row.fused_top200.slice(0, 10), row.legs.fused.top10);
    const rank = row.legs.fused.rank;
    assert.equal(row.fused_top200.indexOf(row.target) + 1, rank !== null && rank <= 200 ? rank : 0);
    if (rank === null || rank > r.reranker.k) assert.equal(row.legs.reranked.rank, rank);
    else assert.ok(row.legs.reranked.rank >= 1 && row.legs.reranked.rank <= r.reranker.k);
    assert.ok(row.legs.reranked.top10.every(code => row.fused_top200.slice(0, r.reranker.k).includes(code)));
  }
  // Derive expectations without evaluator metrics/summarize helpers.
  const ranks = Object.fromEntries(['bm25', 'dense', 'fused', 'reranked'].map(leg =>
    [leg, r.per_query.map(q => q.legs[leg].rank)]));
  ranks.oracle = r.per_query.map(q => {
    const lexical = q.legs.bm25.rank, dense = q.legs.dense.rank;
    return lexical === null ? dense : dense === null ? lexical : lexical < dense ? lexical : dense;
  });
  for (const [leg, values] of Object.entries(ranks)) {
    assert.ok(r.legs[leg], `missing summary: ${leg}`);
    for (const k of [1, 5, 10]) assert.equal(r.legs[leg][`hit${k}`], values.filter(rank => rank !== null && rank <= k).length / r.query_count);
    assert.equal(r.legs[leg].mrr, values.reduce((sum, rank) => sum + (rank === null ? 0 : 1 / rank), 0) / r.query_count);
  }
  for (const k of [50, 100, 200]) assert.equal(r.fused_recall[`recall@${k}`],
    r.per_query.filter(q => q.fused_top200.slice(0, k).includes(q.target)).length / r.query_count);
  // The new instrumentation must reproduce the already-published retrieval behavior.
  for (const [leg, name] of [['bm25', 'results-bm25'], ['fused', 'rerank-fused'], ['reranked', 'rerank-confined-MiniLM']]) {
    const original = JSON.parse(readFileSync(new URL(`${name}.json`, data)));
    assert.deepEqual(r.per_query.map(q => [q.legs[leg].rank, q.legs[leg].top10]), original.per_query.map(q => [q.rank, q.top10]));
    if (leg !== 'bm25') {
      assert.equal(r.index_sha256, original.index_sha256); assert.equal(r.vectors_sha256, original.vectors_sha256);
    }
  }
});

const lexicalFile = new URL('../docs/research/design-map-dev/compare-lexical.mjs', import.meta.url);
async function lexicalAPI() {
  assert.ok(existsSync(lexicalFile), 'research lexical evaluator is required');
  return import(lexicalFile);
}

test('lexical instrument reproduces production BM25 and isolates added narrative and identifier fields', async t => {
  const { buildLexicalIndex, lexicalSearch } = await lexicalAPI();
  const { buildTermIndex, searchEntries } = await import('../ops/design_map.mjs');
  const f = fixture(t), entries = f.map.entries;
  entries[0].rationale = 'quasar';
  const baseline = buildLexicalIndex(entries, 'baseline');
  for (const query of ['lease', 'locks', 'concurrency', 'absent']) {
    const actual = lexicalSearch(entries, query, baseline);
    const expected = searchEntries(entries, query, { index: buildTermIndex(entries), max: Infinity });
    assert.deepEqual(actual.map(e => [e.code, e.score]), expected.map(e => [e.code, e.score]));
  }
  assert.equal(lexicalSearch(entries, 'quasar', baseline).length, 0);
  assert.equal(lexicalSearch(entries, 'quasar', buildLexicalIndex(entries, 'long-0.75'))[0].code, 'TEST-1-RULE');
  const identifiers = buildLexicalIndex(entries, 'identifiers');
  assert.equal(lexicalSearch(entries, ' test-4-rule ', identifiers)[0].code, 'TEST-4-RULE');
  assert.equal(lexicalSearch(entries, 'Fixture', baseline).length, 0);
  assert.equal(lexicalSearch(entries, 'Fixture', identifiers).length, 4);
});

test('shingles preserve unigram matches lost by folding and use document-level pair frequency', async () => {
  const { buildLexicalIndex, lexicalSearch } = await lexicalAPI();
  const entries = Array.from({ length: 3 }, (_, i) => ({ code: `E-${i}`, title: 'neural network',
    directive: '', tags: [], domain: 'concurrency' }));
  assert.equal(lexicalSearch(entries, 'neural', buildLexicalIndex(entries, 'baseline')).length, 0);
  for (const arm of ['shingles', 'unigrams']) {
    assert.equal(lexicalSearch(entries, 'neural', buildLexicalIndex(entries, arm)).length, 3);
  }
  const one = [{ ...entries[0], title: 'neural network neural network neural network' }];
  assert.equal(lexicalSearch(one, 'neural', buildLexicalIndex(one, 'baseline')).length, 1);
  assert.throws(() => buildLexicalIndex(entries, 'unknown'), /arm/);
});

test('length-normalization sweep changes scores and exact-code priority survives dense fusion', async t => {
  const { buildLexicalIndex, lexicalSearch, fuseLexical, chooseLexical } = await lexicalAPI();
  const f = fixture(t), entries = f.map.entries;
  entries[0].rationale = 'additional unique narrative tokens';
  const scores = ['long-0.5', 'long-0.75', 'long-1'].map(arm =>
    lexicalSearch(entries, 'lease', buildLexicalIndex(entries, arm)).find(e => e.code === 'TEST-1-RULE').score);
  assert.ok(scores[0] > scores[1] && scores[1] > scores[2]);
  const lex = lexicalSearch(entries, 'TEST-4-RULE', buildLexicalIndex(entries, 'identifiers'));
  assert.equal(fuseLexical(lex, entries, entries, 'TEST-4-RULE', 'identifiers')[0].code, 'TEST-4-RULE');
  const row = (arm, lexical, fused) => ({ arm, bm25: { hit10: lexical }, fused: { hit10: fused } });
  assert.equal(chooseLexical([row('baseline', .4, .5), row('long-0.5', .3, .9), row('shingles', .4, .6)]), 'shingles');
  assert.equal(chooseLexical([row('baseline', .4, .5), row('long-0.5', .5, .5)]), 'baseline');
});

test('lexical rankings and hand-written identifier probes independently reproduce the report', async t => {
  const { chooseLexical } = await lexicalAPI();
  const data = new URL('../docs/research/design-map-dev/', import.meta.url);
  const file = new URL('results-lexical.json', data);
  assert.ok(existsSync(file), 'committed lexical rankings are required');
  const r = JSON.parse(readFileSync(file));
  const set = JSON.parse(readFileSync(new URL('queries.json', data)));
  const known = JSON.parse(readFileSync(new URL('lexical-known-items.json', data))).items;
  assert.equal(known.length, 30);
  for (const kind of ['code', 'book', 'chapter']) assert.equal(known.filter(q => q.kind === kind).length, 10);
  assert.equal(r.map_hash, set.map_hash); assert.equal(r.query_count, 300); assert.equal(r.candidate_count, 10991);
  assert.deepEqual(r.inputs_before, r.inputs_after, 'source map and vector bytes must stay unchanged');
  assert.equal(r.queries_sha256, (await api()).sha(readFileSync(new URL('queries.json', data))));
  assert.equal(r.known_items_sha256, (await api()).sha(readFileSync(new URL('lexical-known-items.json', data))));
  await assertArtifactDigests(t, r.digests);
  assert.deepEqual(r.arms.map(a => a.arm), ['baseline', 'long-0.5', 'long-0.75', 'long-1', 'identifiers', 'shingles', 'unigrams']);
  const report = readFileSync(new URL('../docs/research/design-map-lexical.md', import.meta.url), 'utf8');
  for (const arm of r.arms) {
    assert.deepEqual(arm.per_query.map(q => [q.id, q.target]), set.queries.map(q => [q.id, q.target]));
    for (const leg of ['bm25', 'fused']) {
      const ranks = arm.per_query.map(q => {
        const row = q[leg];
        assert.ok(row.rank === null || Number.isSafeInteger(row.rank) && row.rank >= 1 && row.rank <= row.returned_count);
        assert.equal(row.top10.length, Math.min(10, row.returned_count));
        assert.equal(new Set(row.top10).size, row.top10.length);
        assert.equal(row.top10.indexOf(q.target) + 1, row.rank !== null && row.rank <= 10 ? row.rank : 0);
        return row.rank;
      });
      assert.equal(arm[leg].hit10, ranks.filter(rank => rank !== null && rank <= 10).length / 300);
      assert.equal(arm[leg].mrr, ranks.reduce((s, rank) => s + (rank === null ? 0 : 1 / rank), 0) / 300);
    }
    assert.ok(report.includes(`| ${arm.arm} | ${[arm.bm25.hit10, arm.bm25.mrr, arm.fused.hit10, arm.fused.mrr].map(n => n.toFixed(4)).join(' | ')} |`));
    assert.deepEqual(arm.known_items.map(q => q.id), known.map(q => q.id));
  }
  const identifiers = r.arms.find(a => a.arm === 'identifiers');
  for (const q of identifiers.known_items.filter(q => q.kind === 'code')) {
    assert.equal(q.bm25.rank, 1); assert.equal(q.fused.rank, 1);
  }
  for (const arm of [r.arms[0], identifiers]) for (const kind of ['code', 'book', 'chapter']) {
    const rows = arm.known_items.filter(q => q.kind === kind);
    const count = (leg, k) => rows.filter(q => q[leg].rank !== null && q[leg].rank <= k).length;
    assert.ok(report.includes(`| ${arm.arm} | ${kind} | ${count('bm25', 1)}/10 | ${count('bm25', 10)}/10 | ${count('fused', 1)}/10 | ${count('fused', 10)}/10 |`));
  }
  assert.equal(r.selected, chooseLexical(r.arms));
  assert.equal(r.selected, 'long-0.75');
  assert.ok(report.includes(`Selected candidate: **${r.selected}**`));
  const prior = JSON.parse(readFileSync(new URL('results-legs.json', data)));
  for (const leg of ['bm25', 'fused']) assert.deepEqual(r.arms[0].per_query.map(q => q[leg]), prior.per_query.map(q => q.legs[leg]));
});

const embeddingTextFile = new URL('../docs/research/design-map-dev/compare-embedding-text.mjs', import.meta.url);
async function embeddingTextAPI() {
  assert.ok(existsSync(embeddingTextFile), 'embedding-text research instrument is required');
  return import(embeddingTextFile);
}

test('embedding-text representations isolate richer prose and omit empty field vectors', async t => {
  const { representationTexts } = await embeddingTextAPI(), f = fixture(t);
  const { embeddingText } = await import('../ops/design_map_embeddings.mjs');
  const entry = { ...f.map.entries[0], problem: 'Rare condition.', rationale: 'Because.', check: 'Inspect.',
    applies_when: 'When needed.', does_not_apply_when: '  ', anti_pattern: '' };
  assert.deepEqual(representationTexts(entry, 'baseline'), [{ field: 'baseline', text: embeddingText(entry) }]);
  assert.deepEqual(representationTexts(entry, 'richer'), [{ field: 'richer', text: embeddingText(entry) + '\nBecause.\nInspect.' }]);
  assert.deepEqual(representationTexts(entry, 'fields'), [
    { field: 'problem', text: 'Rare condition.' }, { field: 'applies_when', text: 'When needed.' },
    { field: 'rationale', text: 'Because.' }, { field: 'check', text: 'Inspect.' },
    { field: 'title+directive', text: entry.title + '\n' + entry.directive },
  ]);
  assert.throws(() => representationTexts(entry, 'unknown'), /unknown/);
});

test('embedding-text max scoring collapses fields before ranking and normalizes vectors', async () => {
  const { createMaxSearcher } = await embeddingTextAPI();
  const entries = [{ code: 'a' }, { code: 'b' }, { code: 'c' }];
  const reps = [{ entry: 0 }, { entry: 0 }, { entry: 1 }, { entry: 2 }];
  const search = createMaxSearcher(entries, reps, [[0, 4], [3, 0], [4, 4], [9, 0]], 2);
  assert.deepEqual(search([2, 0]).map(e => e.code), ['a', 'c', 'b']);
  assert.equal(search([2, 0])[0].score, 1);
  assert.ok(Math.abs(search([2, 0])[2].score - Math.SQRT1_2) < 1e-6);
  assert.throws(() => search([0, 0]), /nonzero/);
  assert.throws(() => createMaxSearcher(entries, reps.slice(1), [[0, 1]], 2), /count/);
});

test('embedding-text adoption enforces inclusive quality and strict warm-latency thresholds', async () => {
  const { chooseEmbeddingText } = await embeddingTextAPI();
  const row = (arm, hit10, p95) => ({ arm, fused: { hit10 }, latency_ms: { p95 } });
  const baseline = row('baseline', .5, 50);
  assert.equal(chooseEmbeddingText([baseline, row('richer', .53, 199)]), 'richer');
  assert.equal(chooseEmbeddingText([baseline, row('richer', .529, 1)]), 'baseline');
  assert.equal(chooseEmbeddingText([baseline, row('fields', .9, 200)]), 'baseline');
  assert.equal(chooseEmbeddingText([baseline, row('richer', .6, 100), row('fields', .6, 50)]), 'richer');
});

test('embedding-text rankings independently reproduce metrics, recovery, size and latency claims', async t => {
  const file = new URL('../docs/research/design-map-dev/results-embedding-text.json', import.meta.url);
  assert.ok(existsSync(file), 'committed embedding-text rankings are required');
  const r = JSON.parse(readFileSync(file)), data = new URL('../docs/research/design-map-dev/', import.meta.url);
  const bytes = readFileSync(new URL('queries.json', data)), set = JSON.parse(bytes);
  const { sha } = await api(), { chooseEmbeddingText } = await embeddingTextAPI();
  const report = readFileSync(new URL('../docs/research/design-map-embedding-text.md', import.meta.url), 'utf8');
  assert.equal(r.map_hash, set.map_hash); assert.equal(r.queries_sha256, sha(bytes));
  assert.equal(r.query_count, 300); assert.equal(r.candidate_count, 10991);
  assert.equal(r.candidate_scope, 'all_entries'); assert.deepEqual(r.inputs_before, r.inputs_after);
  assert.deepEqual(r.arms.map(a => a.arm), ['baseline', 'richer', 'fields']);
  await assertArtifactDigests(t, r.digests);
  for (const arm of r.arms) {
    assert.deepEqual(arm.per_query.map(q => [q.id, q.target, q.domain]), set.queries.map(q => [q.id, q.target, q.domain]));
    for (const leg of ['dense', 'fused']) {
      const ranks = arm.per_query.map(q => {
        const row = q[leg];
        assert.equal(row.returned_count, 10991);
        assert.ok(Number.isSafeInteger(row.rank) && row.rank >= 1 && row.rank <= 10991);
        assert.equal(row.top10.length, 10); assert.equal(new Set(row.top10).size, 10);
        assert.equal(row.top10.indexOf(q.target) + 1, row.rank <= 10 ? row.rank : 0);
        return row.rank;
      });
      assert.equal(arm[leg].hit10, ranks.filter(rank => rank <= 10).length / 300);
      assert.equal(arm[leg].mrr, ranks.reduce((sum, rank) => sum + 1 / rank, 0) / 300);
      for (const [key, predicate] of [['recovered', (b, a) => b > 10 && a <= 10], ['lost', (b, a) => b <= 10 && a > 10]]) {
        assert.deepEqual(arm[key][leg], arm.per_query.filter((q, i) => predicate(r.arms[0].per_query[i][leg].rank, q[leg].rank)).map(q => q.id));
      }
    }
    for (const key of ['latency_ms', 'dense_latency_ms']) {
      const samples = arm.per_query.map(q => q[key]);
      assert.ok(samples.every(n => Number.isFinite(n) && n > 0));
      const sorted = [...samples].sort((a, b) => a - b);
      assert.equal(arm[key].p95, sorted[Math.ceil(300 * .95) - 1]);
      assert.equal(arm[key].p50, sorted[149]);
    }
    assert.equal(arm.index.vector_bytes, arm.index.vector_count * r.dimension * 4);
    assert.equal(arm.index.bytes, arm.index.vector_bytes + arm.index.manifest_bytes);
    assert.match(arm.index.vectors_sha256, /^[a-f0-9]{64}$/);
    assert.ok(report.includes(`| ${arm.arm} | ${[arm.dense.hit10, arm.dense.mrr, arm.fused.hit10, arm.fused.mrr].map(n => n.toFixed(4)).join(' | ')} |`));
    assert.ok(report.includes(`| ${arm.arm} | ${arm.recovered.dense.length} | ${arm.lost.dense.length} | ${arm.recovered.fused.length} | ${arm.lost.fused.length} |`));
    assert.ok(report.includes(`| ${arm.arm} | ${arm.index.vector_count} | ${arm.index.bytes} | ${arm.dense_latency_ms.p95.toFixed(2)} | ${arm.latency_ms.p95.toFixed(2)} |`));
  }
  const prior = JSON.parse(readFileSync(new URL('results-legs.json', data)));
  for (const leg of ['dense', 'fused']) assert.deepEqual(r.arms[0].per_query.map(q => q[leg]), prior.per_query.map(q => q.legs[leg]));
  assert.equal(r.selected, chooseEmbeddingText(r.arms));
  assert.ok(report.includes(`Selected candidate: **${r.selected}**`));
});

const fusionModule = new URL('../docs/research/design-map-dev/compare-fusion.mjs', import.meta.url);
async function fusionAPI() { assert.ok(existsSync(fusionModule), 'fusion measurement module must exist'); return import(fusionModule); }

test('weighted fusion renumbers filtered legs, handles absent lexical matches and breaks ties by code', async () => {
  const { weightedFusion } = await fusionAPI();
  const a = { code: 'a', domain: 'x' }, b = { code: 'b', domain: 'y' }, c = { code: 'c', domain: 'x' };
  const lexical = [b, a], dense = [c, b, a];
  const hits = weightedFusion(lexical, dense, { weight: .3, k: 10 });
  assert.deepEqual(hits.map(e => e.code), ['b', 'a', 'c']);
  assert.equal(hits[1].score, .3 / 12 + .7 / 13);
  assert.equal(hits[2].score, .7 / 11);
  const before = weightedFusion(lexical, dense, { weight: .5, k: 10, domain: 'x', filterBefore: true });
  assert.deepEqual(before.map(e => e.code), ['a', 'c']);
  assert.equal(before[0].score, .5 / 11 + .5 / 12);
  const after = weightedFusion(lexical, dense, { weight: .5, k: 10, domain: 'x' });
  assert.equal(after[0].score, .5 / 12 + .5 / 13);
  assert.deepEqual(weightedFusion([c, a], [a, c], { weight: .5, k: 60 }).map(e => e.code), ['a', 'c']);
});

test('cutoff excludes unscored rows, includes threshold equality and keeps empty queries in denominators', async () => {
  const { cutoffSummary, chooseCutoff, chooseWeight } = await fusionAPI();
  const rows = [{ target: 'a', window: [{ code: 'a', score: 1 }, { code: 'b', score: -2 }] },
    { target: 'z', window: [{ code: 'b', score: -2 }] }];
  assert.deepEqual(cutoffSummary(rows, 1), { hit10: .5, mrr: .5, p5: .5, p5_fixed: .1,
    p5_micro: 1, mean_returned: .5, empty: 1 });
  assert.equal(cutoffSummary(rows, -2).mean_returned, 1.5);
  const baseline = { threshold: null, ...cutoffSummary(rows, null) };
  const better = { threshold: 1, ...cutoffSummary(rows, 1) };
  assert.equal(chooseCutoff([baseline, better]), 1);
  assert.equal(chooseCutoff([baseline, { ...better, hit10: 0 }]), null);
  assert.equal(chooseCutoff([baseline, { ...better, p5: baseline.p5 }]), null);
  const cells = [{ weight: .5, k: 60, hit10: .5, mrr: .3 }, { weight: .3, k: 10, hit10: .6, mrr: .2 },
    { weight: .4, k: 30, hit10: .6, mrr: .3 }];
  assert.deepEqual(chooseWeight(cells), { weight: .4, k: 30 });
});

test('fusion artifact independently recomputes grid, domain, cutoff and once-only held-out confirmation', async t => {
  const { sha } = await api();
  const base = new URL('../docs/research/design-map-dev/', import.meta.url);
  const resultFile = new URL('results-fusion.json', base);
  assert.ok(existsSync(resultFile), 'committed fusion measurement must exist');
  const r = JSON.parse(readFileSync(resultFile));
  const bytes = readFileSync(new URL('queries.json', base)), set = JSON.parse(bytes);
  const prior = JSON.parse(readFileSync(new URL('results-legs.json', base)));
  const report = readFileSync(new URL('../docs/research/design-map-fusion.md', import.meta.url), 'utf8');
  assert.equal(r.map_hash, set.map_hash); assert.equal(r.queries_sha256, sha(bytes));
  assert.equal(r.candidate_count, 10991); assert.equal(r.query_count, 300);
  assert.deepEqual(r.inputs_before, r.inputs_after);
  await assertArtifactDigests(t, r.digests);
  const summary = rows => ({ hit10: rows.filter(q => q.rank !== null && q.rank <= 10).length / rows.length,
    mrr: rows.reduce((sum, q) => sum + (q.rank === null ? 0 : 1 / q.rank), 0) / rows.length });
  const checkEvidence = (row, target) => {
    assert.equal(new Set(row.top10).size, row.top10.length);
    assert.equal(row.top10.indexOf(target) + 1, row.rank !== null && row.rank <= 10 ? row.rank : 0);
    assert.ok(row.rank === null || row.rank >= 1 && row.rank <= row.returned_count);
  };
  assert.equal(r.cells.length, 15);
  assert.deepEqual(new Set(r.cells.map(c => `${c.weight}/${c.k}`)), new Set([.3,.4,.5,.6,.7].flatMap(w => [10,30,60].map(k => `${w}/${k}`))));
  for (const cell of r.cells) {
    assert.deepEqual(cell.per_query.map(q => q.id), set.queries.map(q => q.id));
    cell.per_query.forEach((q, i) => {
      checkEvidence(q, set.queries[i].target); assert.equal(q.returned_count, 10991);
      assert.deepEqual(q.top10, q.top10_scores.map(e => e.code));
      for (const e of q.top10_scores) {
        const score = (e.bm25_rank === null ? 0 : cell.weight / (cell.k + e.bm25_rank)) + (1 - cell.weight) / (cell.k + e.dense_rank);
        assert.equal(e.score, score);
      }
    });
    assert.deepEqual({ hit10: cell.hit10, mrr: cell.mrr }, summary(cell.per_query));
    assert.ok(report.includes(`| ${cell.weight.toFixed(1)} | ${cell.k} | ${cell.hit10.toFixed(4)} | ${cell.mrr.toFixed(4)} |`));
  }
  const baseline = r.cells.find(c => c.weight === .5 && c.k === 60);
  baseline.per_query.forEach((q, i) => assert.deepEqual({ rank: q.rank, returned_count: q.returned_count, top10: q.top10 }, prior.per_query[i].legs.fused));
  const ranked = [...r.cells].sort((a,b) => b.hit10-a.hit10 || b.mrr-a.mrr || Math.abs(a.weight-.5)-Math.abs(b.weight-.5) || Math.abs(a.k-60)-Math.abs(b.k-60) || a.weight-b.weight);
  assert.deepEqual(r.selected_weight, { weight: ranked[0].weight, k: ranked[0].k });
  for (const arm of ['before', 'after']) {
    const rows = r.domains.per_query.map(q => q[arm]);
    assert.deepEqual(r.domains[arm].fused, summary(rows));
    assert.deepEqual(r.domains[arm].reranked, summary(rows.map(q => q.reranked)));
    assert.equal(r.domains[arm].mean_candidates, rows.reduce((s,q) => s+q.window.length, 0)/300);
    r.domains.per_query.forEach((q,i) => {
      assert.equal(q.domain, set.queries[i].domain);
      checkEvidence(q[arm], q.target); checkEvidence(q[arm].reranked, q.target);
      assert.ok(q[arm].window.length <= 50);
      assert.ok(q[arm].window.every(code => r.entry_domains[code] === q.domain));
    });
  }
  const pre = r.domains.before.reranked, post = r.domains.after.reranked;
  assert.equal(r.domains.selected, pre.hit10 > post.hit10 && pre.mrr >= post.mrr ? 'before' : 'after');
  const cutoffStats = threshold => {
    let hit=0, rr=0, p=0, fixed=0, relevant=0, slots=0, count=0, empty=0;
    for (const q of r.cutoff.per_query) {
      const hits=q.window.filter(e=>threshold===null||e.score>=threshold).slice(0,20), rank=hits.findIndex(e=>e.code===q.target)+1;
      const n=Math.min(5,hits.length), good=hits.slice(0,5).filter(e=>e.code===q.target).length;
      hit+=rank>0&&rank<=10?1:0;rr+=rank?1/rank:0;p+=n?good/n:0;fixed+=good/5;relevant+=good;slots+=n;count+=hits.length;empty+=hits.length===0?1:0;
    }
    return {hit10:hit/300,mrr:rr/300,p5:p/300,p5_fixed:fixed/300,p5_micro:slots?relevant/slots:0,mean_returned:count/300,empty};
  };
  assert.deepEqual(r.cutoff.cells.map(c=>c.threshold), [null,-10,-7.5,-5,-2.5,0,2.5,5,7.5,10]);
  for(const cell of r.cutoff.cells) { const {threshold,...actual}=cell;assert.deepEqual(actual,cutoffStats(threshold)); }
  r.cutoff.per_query.forEach((q,i)=> {
    assert.equal(q.id,set.queries[i].id);assert.equal(q.target,set.queries[i].target);assert.equal(q.window.length,50);
    assert.ok(q.window.every((e,j)=>Number.isFinite(e.score)&&(!j||e.score<=q.window[j-1].score)));
    assert.deepEqual(q.window.slice(0,10).map(e=>e.code),prior.per_query[i].legs.reranked.top10);
  });
  const baseCut=r.cutoff.cells[0], eligible=r.cutoff.cells.slice(1).filter(c=>c.hit10>=baseCut.hit10&&c.p5>baseCut.p5)
    .sort((a,b)=>b.p5-a.p5||a.mean_returned-b.mean_returned||a.threshold-b.threshold);
  assert.equal(r.cutoff.selected,eligible[0]?.threshold??null);
  const held=new URL('../docs/research/design-map-retrieval/', import.meta.url);
  const labels=JSON.parse(readFileSync(new URL('labels.json',held))), h=r.confirmation;
  assert.equal(h.queries_sha256,sha(readFileSync(new URL('queries.json',held))));
  assert.equal(h.labels_sha256,sha(readFileSync(new URL('labels.json',held))));
  assert.equal(h.candidate_scope,'held_out_only');assert.equal(h.candidate_count,1099);assert.equal(h.query_count,40);
  assert.deepEqual(h.selected_weight,r.selected_weight);assert.equal(h.attempt,1);
  const heldQueries=JSON.parse(readFileSync(new URL('queries.json',held))).queries;
  assert.deepEqual(h.per_query.map(q=>q.id),heldQueries.map(q=>q.id));
  assert.equal(h.per_query.length,h.query_count);
  for(const arm of ['baseline','selected']) {
    const rows=h.per_query.filter(q=>q.relevant.length), rr=rows.map(q=>({rank:(q[arm].findIndex(code=>q.relevant.includes(code))+1)||null}));
    assert.deepEqual({hit10:h[arm].hit10,mrr:h[arm].mrr},summary(rr));
    assert.equal(h[arm].all_query_hit10,h.per_query.filter(q=>q[arm].slice(0,10).some(code=>q.relevant.includes(code))).length/h.query_count);
    for(const q of h.per_query) {
      assert.equal(q[arm].length,h.candidate_count);
      assert.deepEqual(new Set(q[arm]),new Set(labels.held_out));
    }
    assert.equal(h[arm].recall10,rows.reduce((s,q)=>s+q[arm].slice(0,10).filter(c=>q.relevant.includes(c)).length/q.relevant.length,0)/rows.length);
    h.per_query.forEach((q,i)=> {assert.deepEqual(q.relevant,labels.labels[i].relevant);assert.ok(q[arm].every(c=>labels.held_out.includes(c)));});
  }
});

test('rerank input experiment preserves stub text, five full fields and fused ties/tail', async () => {
  const file = new URL('../docs/research/design-map-dev/compare-rerank-inputs.mjs', import.meta.url);
  assert.ok(existsSync(file), 'rerank input experiment must exist');
  const { inputRequest, rankScored } = await import(file);
  const entry = { code:'A',title:'Title',directive:'Do it',problem:'Problem',applies_when:'When',
    does_not_apply_when:'Unless',tags:['tag'],rationale:'Omit rationale',check:'Omit check' };
  assert.deepEqual(inputRequest('question', [entry], 'stub', 'model'),
    { model:'model',query:'question',texts:['Title\nDo it\nWhen\ntag'] });
  assert.deepEqual(inputRequest('question', [entry], 'full', 'model'),
    { model:'model',query:'question',texts:['Title\nDo it\nProblem\nWhen\nUnless'] });
  assert.equal(inputRequest('q', [{...entry,problem:'',does_not_apply_when:''}], 'full', 'm').texts[0],
    'Title\nDo it\n\nWhen\n');
  assert.throws(() => inputRequest('q',[entry],'unknown','m'), /representation/);
  const hits = ['A','B','C','TAIL'].map(code=>({code}));
  assert.deepEqual(rankScored(hits,[0,2,2]).map(e=>e.code), ['B','C','A','TAIL']);
  assert.throws(()=>rankScored(hits,[NaN]), /scores/);
});

test('rerank input choice includes slow best quality, inclusive MRR margin and strict latency gate', async () => {
  const file = new URL('../docs/research/design-map-dev/compare-rerank-inputs.mjs', import.meta.url);
  assert.ok(existsSync(file), 'rerank input choice must exist');
  const { chooseInput } = await import(file);
  const row=(id,mrr,p95)=>({id,overall:{mrr},latency_ms:{p95}});
  assert.equal(chooseInput([row('none',.48,30),row('current-stub',.5,300)]),'none');
  assert.equal(chooseInput([row('none',.479,30),row('current-stub',.5,300)]),'current-stub');
  assert.equal(chooseInput([row('none',.48,30),row('current-full',.6,2000)]),null);
  assert.equal(chooseInput([row('none',.48,30),row('current-full',.6,1999)]),'current-full');
});

test('rerank prerequisite inventory distinguishes missing corpus entries from affected windows', async () => {
  const { candidateGaps } = await import('../docs/research/design-map-dev/inspect-rerank-inputs.mjs');
  const rows = [{id:'q1',candidates:['A','B']}, {id:'q2',candidates:['B','C']}];
  assert.deepEqual(candidateGaps(['A','B','C'], ['A','B','C'], rows),
    {missing_original_codes:[],affected_queries:[]});
  assert.deepEqual(candidateGaps(['B','D'], ['A','B','C','OUTSIDE'], rows), {
    missing_original_codes:['A','C','OUTSIDE'],
    affected_queries:[{id:'q1',missing_candidates:['A']},{id:'q2',missing_candidates:['C']}],
  });
});

test('rerank source inventory pins the approved BGE revision and keeps the incomplete comparison explicit', async () => {
  const base = new URL('../docs/research/design-map-dev/', import.meta.url);
  const r = JSON.parse(readFileSync(new URL('rerank-inputs-availability.json', base)));
  const old = JSON.parse(readFileSync(new URL('results-rerank-inputs.json', base)));
  const original = JSON.parse(readFileSync(new URL('results-fusion.json', base)));
  const report = readFileSync(new URL('../docs/research/design-map-rerank-inputs.md', import.meta.url),'utf8');
  const {sha} = await api();
  const {BGE_MODEL,BGE_REVISION,BGE_FILES} = await import(new URL('inspect-rerank-inputs.mjs', base));
  assert.equal(r.inspector_sha256,sha(readFileSync(new URL('inspect-rerank-inputs.mjs',base))));
  assert.equal(r.downloaded_model.model,BGE_MODEL);
  assert.equal(r.downloaded_model.revision,BGE_REVISION);
  assert.match(r.downloaded_model.revision,/^[a-f0-9]{40}$/);
  assert.deepEqual(Object.keys(r.downloaded_model.files),BGE_FILES);
  assert.deepEqual(r.downloaded_model.files['model.safetensors'], {
    bytes:2271071852,sha256:'d9e3e081faff1eefb84019509b2f5558fd74c1a05a2c7db22f74174fcedb5286',
  });
  for(const [name,file] of Object.entries(r.downloaded_model.files)) {
    assert.ok(Number.isSafeInteger(file.bytes)&&file.bytes>0);
    assert.match(file.sha256,/^[a-f0-9]{64}$/);
    assert.ok(report.includes(`| ${name} | ${file.bytes} | \`${file.sha256}\` |`));
  }
  assert.ok(report.includes(r.downloaded_model.source));
  assert.deepEqual(r.registered_before,r.registered_after);
  assert.match(r.registered_before.manifest_sha256,/^[a-f0-9]{64}$/);
  assert.deepEqual(Object.keys(r.registered_before.prepared_models).sort(),
    ['cross-encoder/ms-marco-MiniLM-L-6-v2','intfloat/e5-base-v2']);
  assert.equal(r.expected.map_hash,old.map_hash);
  assert.equal(r.expected.candidate_count,old.candidate_count);
  assert.equal(r.expected.vectors_sha256,old.inputs_before['index-vectors.f32']);
  assert.notEqual(r.available.map_hash,r.expected.map_hash);
  assert.notEqual(r.available.vectors.sha256,r.expected.vectors_sha256);
  assert.equal(r.available.validation_error,'map hash mismatch');
  assert.equal(r.measurement_run,false);assert.equal(r.frozen_inputs_match,false);
  const missing = new Set(r.available.missing_original_codes);
  assert.equal(missing.size,20);
  assert.ok([...missing].every(code=>Object.hasOwn(original.entry_domains,code)));
  const affected = old.arms[0].per_query.flatMap(q=>{
    const candidates=q.candidates.filter(code=>missing.has(code));
    return candidates.length?[{id:q.id,missing_candidates:candidates}]:[];
  });
  assert.deepEqual(r.available.affected_queries,affected);assert.equal(affected.length,19);
  assert.ok(report.includes(`| Original codes absent | 0 | ${missing.size} |`));
  assert.ok(report.includes(`| Frozen top-50 windows affected | 0 | ${affected.length}/300 |`));
  assert.ok(report.includes('**local fallback configuration**'));
  assert.ok(report.includes('Final selection: **pending**'));
  assert.ok(report.includes('Source verified; frozen inputs unavailable'));
  assert.equal(old.complete,false);assert.equal(old.selected,null);
});

test('rerank input artifact recomputes fixed candidates, quality, recall and confined timings', async t => {
  const base = new URL('../docs/research/design-map-dev/', import.meta.url);
  const file = new URL('results-rerank-inputs.json',base);
  assert.ok(existsSync(file), 'committed rerank input measurement must exist');
  const {sha}=await api(), r=JSON.parse(readFileSync(file));
  const bytes=readFileSync(new URL('queries.json',base)),set=JSON.parse(bytes);
  const prior=JSON.parse(readFileSync(new URL('results-legs.json',base)));
  const report=readFileSync(new URL('../docs/research/design-map-rerank-inputs.md',import.meta.url),'utf8');
  assert.equal(r.map_hash,set.map_hash);assert.equal(r.queries_sha256,sha(bytes));
  assert.equal(r.candidate_count,10991);assert.equal(r.query_count,300);
  assert.deepEqual(r.inputs_before,r.inputs_after);
  assert.equal(r.environment.providerPolicy,'confined');assert.equal(r.environment.threads,1);
  await assertArtifactDigests(t, r.digests);
  for(const k of [50,100,200])assert.equal(r.fused_recall[`recall@${k}`],
    prior.per_query.filter(q=>q.legs.fused.rank!==null&&q.legs.fused.rank<=k).length/300);
  assert.deepEqual(r.arms.map(a=>a.id),['none','current-stub','current-full']);
  const quantile=(values,p)=>[...values].sort((a,b)=>a-b)[Math.ceil(values.length*p)-1];
  for(const arm of r.arms) {
    assert.deepEqual(arm.per_query.map(q=>q.id),set.queries.map(q=>q.id));
    arm.per_query.forEach((q,i)=>{
      assert.equal(q.target,set.queries[i].target);
      assert.deepEqual(q.fused,prior.per_query[i].legs.fused);
      assert.deepEqual(q.candidates,prior.per_query[i].fused_top200.slice(0,50));
      const ordered=arm.id==='none'?q.candidates:[...q.window].sort((a,b)=>b.score-a.score||q.candidates.indexOf(a.code)-q.candidates.indexOf(b.code)).map(e=>e.code);
      if(arm.id!=='none') {
        assert.equal(q.window.length,50);assert.deepEqual(new Set(q.window.map(e=>e.code)),new Set(q.candidates));
        assert.ok(q.window.every(e=>Number.isFinite(e.score)));
      }
      assert.deepEqual(q.top10,ordered.slice(0,10));
      const at=ordered.indexOf(q.target),expected=at<0?q.fused.rank:at+1;
      assert.equal(q.rank,expected);assert.equal(q.returned_count,10991);
      if(arm.id==='current-stub')assert.deepEqual(q.top10,prior.per_query[i].legs.reranked.top10);
      assert.ok(q.milliseconds>0&&q.first_stage_ms>0&&q.rerank_ms>=0);
      assert.ok(q.milliseconds>=q.first_stage_ms+q.rerank_ms);
    });
    const overall={hit10:arm.per_query.filter(q=>q.rank!==null&&q.rank<=10).length/300,
      mrr:arm.per_query.reduce((s,q)=>s+(q.rank===null?0:1/q.rank),0)/300};
    assert.deepEqual(arm.overall,overall);
    assert.equal(arm.latency_ms.p50,quantile(arm.per_query.map(q=>q.milliseconds),.5));
    assert.equal(arm.latency_ms.p95,quantile(arm.per_query.map(q=>q.milliseconds),.95));
    assert.ok(report.includes(`| ${arm.id} | ${overall.hit10.toFixed(4)} | ${overall.mrr.toFixed(4)} | ${arm.latency_ms.p50.toFixed(2)} | ${arm.latency_ms.p95.toFixed(2)} |`));
  }
  const best=Math.max(...r.arms.map(a=>a.overall.mrr));
  const eligible=r.arms.filter(a=>a.overall.mrr>=best-.02-Number.EPSILON&&a.latency_ms.p95<2000)
    .sort((a,b)=>a.latency_ms.p95-b.latency_ms.p95||r.arms.indexOf(a)-r.arms.indexOf(b));
  assert.equal(r.provisional_choice,eligible[0]?.id??null);
  assert.equal(r.selected,null);assert.equal(r.complete,false);
  assert.deepEqual(r.unavailable.map(a=>a.model),['BAAI/bge-reranker-v2-m3']);
  assert.ok(r.unavailable[0].reason.includes('approved'));
  assert.ok(report.includes('Final selection: **pending**'));
});

test('current-map rerank split excludes only absent and held-out targets before scoring', async () => {
  const { currentQueries } = await import('../docs/research/design-map-dev/compare-rerank-inputs-current.mjs');
  const { sha } = await api();
  const files = ['A', 'B'].map(code => ({ path: code + '.md', bytes: Buffer.from(code) }));
  const map = { faults: [], files, entries: files.map((f, i) => ({ code: ['A', 'B'][i], path: f.path, domain: 'new-domain' })) };
  const original = { queries: ['A', 'MISSING', 'B'].map((target, i) => ({ id: `q${i}`, target, question: `Question ${i}`, domain: 'old-domain', source: 'old.md', source_sha256: 'old' })) };
  const meta = { hash: mapHash(files), held_out: ['B'] };
  assert.deepEqual(currentQueries(map, meta, original), {
    excluded: [{ id: 'q1', target: 'MISSING', reason: 'absent from current map' }, { id: 'q2', target: 'B', reason: 'current held-out split' }],
    queries: [{ ...original.queries[0], domain: 'new-domain', source: 'A.md', source_sha256: sha(Buffer.from('A')) }],
  });
  assert.throws(() => currentQueries(map, { ...meta, hash: 'changed' }, original), /map metadata mismatch/);
  assert.throws(() => currentQueries(map, { ...meta, held_out: ['MISSING'] }, original), /held-out code absent/);
});

test('current-map rerank registration preserves the historical experiment and pins the new cohort', async () => {
  const { sha } = await api(), base = new URL('../docs/research/design-map-dev/', import.meta.url);
  const r = JSON.parse(readFileSync(new URL('rerank-inputs-current-registration.json', base)));
  const bytes = readFileSync(new URL('rerank-inputs-current-queries.json', base)), set = JSON.parse(bytes);
  const oldBytes = readFileSync(new URL('queries.json', base)), old = JSON.parse(oldBytes);
  const report = readFileSync(new URL('../docs/research/design-map-rerank-inputs.md', import.meta.url), 'utf8');
  assert.equal(sha(readFileSync(new URL('results-rerank-inputs.json', base))), r.historical_rankings_sha256);
  assert.equal(sha(report.split('## Pre-registered\n')[1].split('\n## Results\n')[0]), r.historical_preregistration_sha256);
  assert.equal(sha(bytes), r.queries_sha256); assert.equal(sha(oldBytes), set.original_queries_sha256);
  assert.equal(set.map_hash, r.map_hash); assert.equal(set.candidate_count, 17072);
  assert.equal(set.held_out_count, 1707); assert.equal(set.held_out_sha256, r.held_out_sha256);
  assert.equal(set.queries.length, 298); assert.equal(r.query_count, 298);
  assert.deepEqual(set.excluded, r.excluded); assert.deepEqual(set.excluded.map(q => q.id), ['d084', 'd117']);
  const excluded = new Set(set.excluded.map(q => q.id));
  assert.deepEqual(set.queries.map(q => [q.id, q.target, q.question]), old.queries.filter(q => !excluded.has(q.id)).map(q => [q.id, q.target, q.question]));
  const protocol = report.split('## Pre-registered (2026-10-30, current map)\n')[1].split('\n## ')[0];
  for (const value of [r.map_hash, r.queries_sha256, r.held_out_sha256, r.manifest_sha256, r.model_inventory_sha256, r.bge_revision]) assert.ok(protocol.includes(value));
  assert.equal(sha(JSON.stringify(r.models)), r.model_inventory_sha256);
  for (const [model, files] of Object.entries(r.models)) {
    assert.ok(protocol.includes(model));
    assert.ok(protocol.includes(files['model.safetensors'].sha256));
  }
  assert.match(protocol, /within 0\.02 MRR/); assert.match(protocol, /under 2,000 ms/);
  assert.match(protocol, /local fallback configuration/); assert.match(protocol, /no default is changed/);
});

test('current-map rerank results recompute measured arms and keep the failed BGE arm pending', async t => {
  const { sha } = await api(), base = new URL('../docs/research/design-map-dev/', import.meta.url);
  const r = JSON.parse(readFileSync(new URL('results-rerank-inputs-current.json', base)));
  const queryBytes = readFileSync(new URL('rerank-inputs-current-queries.json', base)), set = JSON.parse(queryBytes);
  const registrationBytes = readFileSync(new URL('rerank-inputs-current-registration.json', base)), reg = JSON.parse(registrationBytes);
  const report = readFileSync(new URL('../docs/research/design-map-rerank-inputs.md', import.meta.url), 'utf8');
  const protocol = report.split('## Pre-registered (2026-10-30, current map)\n')[1].split('\n## ')[0];
  const results = report.split('## Results (2026-10-30, current map)\n')[1];
  assert.ok(results, 'current results must be separately labeled');
  assert.equal(r.protocol_sha256, sha(protocol));
  assert.equal(r.registration_sha256, sha(registrationBytes)); assert.equal(r.queries_sha256, sha(queryBytes));
  assert.equal(r.map_hash, reg.map_hash); assert.equal(r.candidate_count, 17072); assert.equal(r.query_count, 298);
  assert.match(r.preregistration_commit, /^[a-f0-9]{40}$/); assert.ok(results.includes(r.preregistration_commit));
  assert.ok(Date.parse(r.started_at) > Date.parse(reg.registered_at));
  assert.ok(Date.parse(r.measured_at) > Date.parse(r.started_at));
  assert.deepEqual(r.before, { inputs: reg.inputs, models: reg.models, manifest_sha256: reg.manifest_sha256 });
  assert.deepEqual(r.after, r.before);
  assert.equal(r.environment.providerPolicy, 'confined'); assert.equal(r.environment.threads, 1);
  await assertArtifactDigests(t, r.digests);
  assert.deepEqual(r.arms.map(a => [a.id, a.model, a.representation]), [
    ['none', null, null], ['current-stub', 'cross-encoder/ms-marco-MiniLM-L-6-v2', 'stub'],
    ['current-full', 'cross-encoder/ms-marco-MiniLM-L-6-v2', 'full'],
  ]);
  const quantile = (values, p) => [...values].sort((a, b) => a - b)[Math.ceil(values.length * p) - 1];
  const baseline = r.arms[0].per_query, passageCodes = new Set();
  for (const [i, q] of baseline.entries()) {
    assert.deepEqual(q.top10, q.fused.top200.slice(0, 10));
    assert.equal(new Set(q.fused.top200).size, 200);
    assert.deepEqual(q.candidates, q.fused.top200.slice(0, 50));
    const at = q.fused.top200.indexOf(set.queries[i].target);
    if (at >= 0) assert.equal(q.fused.rank, at + 1);
    else assert.ok(q.fused.rank === null || q.fused.rank > 200);
    q.candidates.forEach(code => passageCodes.add(code));
  }
  assert.deepEqual(new Set(Object.keys(r.candidate_passage_sha256)), passageCodes);
  for (const digest of Object.values(r.candidate_passage_sha256)) {
    assert.deepEqual(Object.keys(digest), ['stub', 'full']);
    for (const value of Object.values(digest)) assert.match(value, /^[a-f0-9]{64}$/);
  }
  for (const k of [50, 100, 200]) {
    const count = baseline.filter(q => q.rank !== null && q.rank <= k).length;
    assert.equal(r.fused_recall[`recall@${k}`], count / r.query_count);
    assert.ok(results.includes(`| recall@${k} | ${count}/${r.query_count} | ${(count / r.query_count).toFixed(4)} |`));
  }
  assert.ok(results.indexOf('| recall@50') < results.indexOf('| Arm |'), 'recall ladder comes before model comparison');
  for (const arm of r.arms) {
    assert.equal(arm.k, 50); assert.ok(arm.warmup_ms > 0);
    assert.deepEqual(arm.per_query.map(q => q.id), set.queries.map(q => q.id));
    arm.per_query.forEach((q, i) => {
      assert.equal(q.target, set.queries[i].target); assert.deepEqual(q.fused, baseline[i].fused);
      assert.deepEqual(q.candidates, baseline[i].candidates); assert.equal(q.returned_count, 17072);
      let ordered = q.candidates;
      if (arm.model) {
        assert.equal(q.window.length, 50); assert.deepEqual(new Set(q.window.map(e => e.code)), new Set(q.candidates));
        assert.ok(q.window.every(e => Number.isFinite(e.score)));
        ordered = [...q.window].sort((a, b) => b.score - a.score || q.candidates.indexOf(a.code) - q.candidates.indexOf(b.code)).map(e => e.code);
        assert.deepEqual(q.window.map(e => e.code), ordered);
      } else { assert.deepEqual(q.window, []); assert.equal(q.rerank_ms, 0); }
      assert.deepEqual(q.top10, ordered.slice(0, 10));
      const at = ordered.indexOf(q.target); assert.equal(q.rank, at < 0 ? q.fused.rank : at + 1);
      assert.ok(q.first_stage_ms > 0 && q.rerank_ms >= 0 && q.milliseconds >= q.first_stage_ms + q.rerank_ms);
    });
    const overall = { hit10: arm.per_query.filter(q => q.rank !== null && q.rank <= 10).length / r.query_count,
      mrr: arm.per_query.reduce((s, q) => s + (q.rank === null ? 0 : 1 / q.rank), 0) / r.query_count };
    assert.deepEqual(arm.overall, overall);
    for (const [field, column] of [['latency_ms', 'milliseconds'], ['first_stage_ms', 'first_stage_ms'], ['rerank_ms', 'rerank_ms']]) {
      assert.equal(arm[field].p50, quantile(arm.per_query.map(q => q[column]), .5));
      assert.equal(arm[field].p95, quantile(arm.per_query.map(q => q[column]), .95));
    }
    assert.ok(results.includes(`| ${arm.id} | ${overall.hit10.toFixed(4)} | ${overall.mrr.toFixed(4)} | ${arm.latency_ms.p50.toFixed(2)} | ${arm.latency_ms.p95.toFixed(2)} |`));
  }
  const best = Math.max(...r.arms.map(a => a.overall.mrr));
  const eligible = r.arms.filter(a => a.overall.mrr >= best - .02 - Number.EPSILON && a.latency_ms.p95 < 2000)
    .sort((a, b) => a.latency_ms.p95 - b.latency_ms.p95 || r.arms.indexOf(a) - r.arms.indexOf(b));
  assert.equal(r.provisional_choice, eligible[0]?.id ?? null);
  assert.equal(r.selected, null); assert.equal(r.complete, false);
  assert.equal(r.unavailable.length, 1);
  const unavailable = r.unavailable[0];
  assert.equal(unavailable.model, 'BAAI/bge-reranker-v2-m3');
  assert.equal(unavailable.phase, 'first warmup request'); assert.equal(unavailable.measured_queries, 0);
  assert.match(unavailable.raw_diagnostic_sha256, /^[a-f0-9]{64}$/);
  assert.equal(unavailable.runtime_changed, false); assert.equal(unavailable.confinement_bypass, false);
  assert.match(unavailable.diagnostic, /no file named model\.safetensors, or pytorch_model\.bin/);
  assert.ok(results.includes(unavailable.diagnostic));
  assert.ok(results.includes('Current-map selection: **pending**'));
  assert.ok(results.includes(`Provisional measured choice: **${r.provisional_choice}**`));
  assert.match(results, /BGE.*unmeasured/);
});

test('BGE scratch source rejects symlinks and any manifest change beyond the model path', async t => {
  const { verifyScratchModel } = await import('../docs/research/design-map-dev/resume-rerank-inputs-scratch.mjs');
  const { BGE_REVISION, BGE_FILES } = await import('../docs/research/design-map-dev/inspect-rerank-inputs.mjs');
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-bge-source-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const model = join(dir, BGE_REVISION), manifest = join(dir, 'runtime.json');
  mkdirSync(model);
  const files = Object.fromEntries(BGE_FILES.map(name => { writeFileSync(join(model, name), 'x'); return [name, { bytes: 1 }]; }));
  const registered = { version: 1, readOnly: ['/runtime'], rerank: { model: 'current/model', path: '/runtime/current', k: 50 } };
  const scratch = { ...registered, rerank: { ...registered.rerank, path: model } };
  writeFileSync(manifest, JSON.stringify(scratch));
  assert.deepEqual(verifyScratchModel(registered, manifest, model, files).changed_fields, ['rerank.path']);
  writeFileSync(manifest, JSON.stringify({ ...scratch, readOnly: [...scratch.readOnly, '/shared-cache'] }));
  assert.throws(() => verifyScratchModel(registered, manifest, model, files), /only rerank.path/);
  writeFileSync(manifest, JSON.stringify(scratch));
  rmSync(join(model, 'model.safetensors'));
  writeFileSync(join(dir, 'weights'), 'x'); symlinkSync(join(dir, 'weights'), join(model, 'model.safetensors'));
  assert.throws(() => verifyScratchModel(registered, manifest, model, files), /self-contained/);
});

for (const [artifact, heading, selection, selfContained] of [
  ['results-rerank-inputs-bge-current.json', 'Approved weights refetch and BGE continuation', 'Selection after refetch', false],
  ['results-rerank-inputs-bge-scratch.json', 'Self-contained scratch continuation', 'Final current-map selection', true],
]) test(`BGE continuation ${artifact} preserves completed controls and recomputes its registered decision`, async t => {
  const { sha } = await api(), base = new URL('../docs/research/design-map-dev/', import.meta.url);
  const previousBytes = readFileSync(new URL('results-rerank-inputs-current.json', base));
  assert.equal(sha(previousBytes), '2abd66caf4d412c7f9a4b42da424261dfea1d71bf7d4b6aafc3923a3f43f4c5d', '894 completed rows stay byte-identical');
  const previous = JSON.parse(previousBytes);
  const r = JSON.parse(readFileSync(new URL(artifact, base)));
  const availability = JSON.parse(readFileSync(new URL('rerank-inputs-availability.json', base)));
  const registrationBytes = readFileSync(new URL('rerank-inputs-current-registration.json', base));
  const queryBytes = readFileSync(new URL('rerank-inputs-current-queries.json', base)), set = JSON.parse(queryBytes);
  const report = readFileSync(new URL('../docs/research/design-map-rerank-inputs.md', import.meta.url), 'utf8');
  const followup = report.split(`### ${heading}\n`)[1]?.split('\n### ')[0];
  assert.ok(followup);
  assert.equal(r.previous_results_sha256, sha(previousBytes));
  assert.equal(r.registration_sha256, sha(registrationBytes)); assert.equal(r.queries_sha256, sha(queryBytes));
  assert.equal(r.protocol_sha256, previous.protocol_sha256); assert.equal(r.preregistration_commit, previous.preregistration_commit);
  assert.equal(r.map_hash, previous.map_hash); assert.equal(r.candidate_count, previous.candidate_count);
  assert.equal(r.query_count, set.queries.length);
  assert.deepEqual(r.before, previous.after); assert.deepEqual(r.after, r.before);
  assert.deepEqual(r.environment, previous.environment);
  if (selfContained) {
    assert.equal(r.bge_revision, '953dc6f6f85a1b2dbfca4c34a2796e7dde08d41e');
    assert.deepEqual(r.scratch_before, r.scratch_after);
    assert.deepEqual(r.scratch_before.changed_fields, ['rerank.path']);
    assert.equal(r.scratch_before.regular_files, true);
    assert.deepEqual(r.scratch_before.files, r.before.models['BAAI/bge-reranker-v2-m3']);
    assert.match(r.scratch_before.manifest_sha256, /^[a-f0-9]{64}$/);
    assert.notEqual(r.scratch_before.manifest_sha256, r.before.manifest_sha256);
    assert.ok(followup.includes(r.scratch_before.manifest_sha256));
    assert.ok(followup.includes('cp -RL'));
  }
  assert.ok(Date.parse(r.started_at) > Date.parse(previous.measured_at));
  assert.ok(Date.parse(r.measured_at) > Date.parse(r.started_at));
  await assertArtifactDigests(t, r.digests);
  const fetch = availability.weights_refetch;
  assert.equal(fetch.filename, 'model.safetensors'); assert.equal(fetch.force_download, true);
  assert.equal(fetch.revision, availability.downloaded_model.revision);
  assert.deepEqual(fetch.files_before, availability.downloaded_model.files);
  assert.deepEqual(fetch.files_after, fetch.files_before);
  assert.ok(Date.parse(fetch.finished_at) < Date.parse(r.started_at));
  assert.equal(fetch.registered_runtime_changed, false);
  assert.deepEqual(r.before.models['BAAI/bge-reranker-v2-m3'], fetch.files_after);
  const baseline = previous.arms[0].per_query;
  assert.deepEqual(r.fused_recall, Object.fromEntries([50, 100, 200].map(k =>
    [`recall@${k}`, baseline.filter(q => q.rank !== null && q.rank <= k).length / set.queries.length])));
  const rows = r.arm?.per_query ?? r.partial_rows;
  rows.forEach((q, i) => {
    assert.equal(q.id, set.queries[i].id); assert.equal(q.target, set.queries[i].target);
    assert.deepEqual(q.fused, baseline[i].fused); assert.deepEqual(q.candidates, baseline[i].candidates);
    assert.equal(q.returned_count, r.candidate_count); assert.equal(q.window.length, 50);
    assert.deepEqual(new Set(q.window.map(e => e.code)), new Set(q.candidates));
    assert.ok(q.window.every(e => Number.isFinite(e.score)));
    const ordered = [...q.window].sort((a, b) => b.score - a.score || q.candidates.indexOf(a.code) - q.candidates.indexOf(b.code)).map(e => e.code);
    assert.deepEqual(q.window.map(e => e.code), ordered); assert.deepEqual(q.top10, ordered.slice(0, 10));
    const at = ordered.indexOf(q.target); assert.equal(q.rank, at < 0 ? q.fused.rank : at + 1);
    assert.ok(q.first_stage_ms > 0 && q.rerank_ms > 0 && q.milliseconds >= q.first_stage_ms + q.rerank_ms);
  });
  if (!r.complete) {
    assert.equal(r.arm, null); assert.equal(r.selected, null);
    assert.equal(r.failure.measured_queries, rows.length);
    assert.match(r.failure.raw_diagnostic_sha256, /^[a-f0-9]{64}$/);
    assert.equal(r.failure.confinement_bypass, false); assert.equal(r.failure.runtime_changed, false);
    assert.ok(followup.includes(`${selection}: **pending**`));
    assert.ok(followup.includes(r.failure.diagnostic));
    return;
  }
  assert.equal(r.failure, null); assert.deepEqual(r.partial_rows, []);
  const arm = r.arm;
  assert.equal(arm.id, 'bge-full'); assert.equal(arm.model, 'BAAI/bge-reranker-v2-m3');
  assert.equal(arm.representation, 'full'); assert.equal(arm.k, 50); assert.ok(arm.warmup_ms > 0);
  assert.equal(rows.length, set.queries.length);
  assert.deepEqual(arm.overall, {
    hit10: rows.filter(q => q.rank !== null && q.rank <= 10).length / rows.length,
    mrr: rows.reduce((sum, q) => sum + (q.rank === null ? 0 : 1 / q.rank), 0) / rows.length,
  });
  for (const [field, column] of [['latency_ms', 'milliseconds'], ['first_stage_ms', 'first_stage_ms'], ['rerank_ms', 'rerank_ms']]) {
    const sorted = rows.map(q => q[column]).sort((a, b) => a - b);
    assert.deepEqual(arm[field], { p50: sorted[Math.ceil(rows.length * .5) - 1], p95: sorted[Math.ceil(rows.length * .95) - 1] });
  }
  const arms = [...previous.arms, arm], best = Math.max(...arms.map(a => a.overall.mrr));
  const eligible = arms.filter(a => a.overall.mrr >= best - .02 - Number.EPSILON && a.latency_ms.p95 < 2000)
    .sort((a, b) => a.latency_ms.p95 - b.latency_ms.p95 || arms.indexOf(a) - arms.indexOf(b));
  assert.equal(r.selected, eligible[0]?.id ?? null);
  assert.ok(followup.includes(`${selection}: **${r.selected ?? 'none eligible'}**`));
  for (const a of arms) assert.ok(followup.includes(`| ${a.id} | ${a.overall.hit10.toFixed(4)} | ${a.overall.mrr.toFixed(4)} | ${a.latency_ms.p50.toFixed(2)} | ${a.latency_ms.p95.toFixed(2)} |`));
});

test('project refresh metering: Codex JSONL usage has unknown dollars even with a Claude-looking cost field', async () => {
  const { decodeTurn } = await import('../ops/design_map_execution.mjs');
  const result = decodeTurn('codex', {code:0,stderr:'',stdout:JSON.stringify({type:'turn.completed',usage:{input_tokens:40,output_tokens:20},total_cost_usd:0.01}),reply:{units:[],skipped:'No decision'}});
  assert.equal(result.cost_usd,null);assert.deepEqual(result.usage,{input_tokens:40,output_tokens:20});assert.deepEqual(result.output,{units:[],skipped:'No decision'});
});
test('project refresh metering: unknown attempt cost stays unknown when a repair reports dollars', async () => {
  const { sumCosts } = await import('../ops/design_map_execution.mjs');
  assert.equal(sumCosts([{cost_usd:null,usage:{output_tokens:20}},{cost_usd:0.01,usage:{output_tokens:5}}]),null);
  assert.equal(sumCosts([{usage:{output_tokens:20}}]),null);
});
test('project refresh metering: Claude reported dollars accumulate and missing dollars close its cap', async () => {
  const { decodeTurn, sumCosts } = await import('../ops/design_map_execution.mjs');
  const { capReached } = await import('../ops/design_map_distill.mjs');
  const reported=decodeTurn('claude',{code:0,stderr:'',stdout:JSON.stringify({structured_output:{units:[]},total_cost_usd:0.12})});
  assert.equal(sumCosts([reported,{cost_usd:0.08}]),0.2);assert.equal(capReached(0.2,0.2),true);
  const unknown=decodeTurn('claude',{code:0,stderr:'',stdout:JSON.stringify({structured_output:{units:[]}})});
  assert.equal(unknown.cost_usd,null);assert.match(unknown.error,/cost.*unknown|unknown.*cost/);assert.equal(capReached(unknown.cost_usd,1),true);
});

test('project refresh quota: real Codex cache reading retains its age and stale quota fails closed', async t => {
  const { readCodex } = await import('../chain/headroom.mjs');
  const { quotaReason } = await import('../ops/design_map_execution.mjs');
  const root=mkdtempSync(join(tmpdir(),'orbit-map-quota-')),cacheFile=join(root,'quota.json'),now=Date.now();
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  writeFileSync(cacheFile,JSON.stringify({at:now-16*60*1000,windows:[{label:'7d',pct:1,resets_at:now+86400000}]}));
  const reading=readCodex({root:join(root,'sessions'),cacheFile,now});
  assert.equal(reading.as_of,now-16*60*1000);
  assert.throws(()=>quotaReason({readings:{codex:reading}},{provider:'codex'}),/stale|fresh/i);
});
