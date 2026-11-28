#!/usr/bin/env node
// New-map research only. Historical artifacts and registered assets stay read-only.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream, readFileSync, readdirSync, realpathSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { cpus, platform, release } from 'node:os';
import { performance } from 'node:perf_hooks';
import { readMap, mapHash, buildTermIndex, searchEntries } from '../../../ops/design_map.mjs';
import { commandHash, createCosineSearcher, reciprocalRankFusion } from '../../../ops/design_map_embeddings.mjs';
import { readEmbeddings } from '../../../ops/design_map_vectors.mjs';
import { createResidentEmbedder } from '../../../ops/design_map_resident.mjs';
import { validateScores } from '../../../ops/design_map_rerank.mjs';
import { readRuntimePolicy, selectConfinedModel, selectConfinedReranker, prepareConfinedLaunch } from '../../../ops/design_map_confined.mjs';
import { sha } from './evaluate.mjs';
import { percentile } from './compare-models.mjs';
import { inputRequest, rankScored, chooseInput } from './compare-rerank-inputs.mjs';
import { BGE_MODEL, BGE_REVISION, BGE_FILES } from './inspect-rerank-inputs.mjs';

const MINI = 'cross-encoder/ms-marco-MiniLM-L-6-v2';
const source = name => new URL(name, import.meta.url);
const json = path => JSON.parse(readFileSync(path));
const write = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
const section = report => report.split('## Pre-registered (2026-10-30, current map)\n')[1]?.split('\n## ')[0];
const evidence = (hits, target) => ({ rank: (hits.findIndex(e => e.code === target) + 1) || null,
  returned_count: hits.length, top10: hits.slice(0, 10).map(e => e.code) });
const quantiles = values => ({ p50: percentile(values, .5), p95: percentile(values, .95) });

async function inventory(path) {
  const hash = createHash('sha256'); let bytes = 0;
  for await (const chunk of createReadStream(path)) { hash.update(chunk); bytes += chunk.length; }
  return { bytes, sha256: hash.digest('hex') };
}
async function tree(dir) {
  const files = {};
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) for (const [name, value] of Object.entries(await tree(path))) files[entry.name + '/' + name] = value;
    else files[entry.name] = await inventory(path);
  }
  return files;
}

// This is a fixed cohort carried forward, not the old seeded sample on a new map.
export function currentQueries(map, meta, original) {
  assert.deepEqual(map.faults, [], 'map faults');
  assert.equal(mapHash(map.files), meta.hash, 'map metadata mismatch');
  const held = new Set(meta.held_out), entries = new Map(map.entries.map(e => [e.code, e]));
  assert.equal(held.size, meta.held_out.length, 'duplicate held-out codes');
  assert.ok([...held].every(code => entries.has(code)), 'held-out code absent');
  const files = new Map(map.files.map(f => [f.path, f.bytes]));
  const excluded = original.queries.flatMap(q => !entries.has(q.target)
    ? [{ id: q.id, target: q.target, reason: 'absent from current map' }]
    : held.has(q.target) ? [{ id: q.id, target: q.target, reason: 'current held-out split' }] : []);
  const queries = original.queries.filter(q => entries.has(q.target) && !held.has(q.target)).map(q => {
    const e = entries.get(q.target);
    return { ...q, domain: e.domain, source: e.path, source_sha256: sha(files.get(e.path)) };
  });
  return { excluded, queries };
}

export async function runCurrent(dir, embedCommand, rerankCommand, manifest, bge, scratch, preregCommit) {
  assert.match(preregCommit, /^[a-f0-9]{40}$/, 'full pre-registration commit SHA required');
  assert.equal(basename(bge), BGE_REVISION, 'pinned BGE snapshot required');
  const reportPath = 'docs/research/design-map-rerank-inputs.md';
  const committed = execFileSync('git', ['show', `${preregCommit}:${reportPath}`], { encoding: 'utf8' });
  const protocol = section(readFileSync(source('../design-map-rerank-inputs.md'), 'utf8'));
  assert.ok(protocol, 'pre-registration missing');
  assert.equal(protocol, section(committed), 'pre-registration must be committed before inference');
  const registrationBytes = readFileSync(source('rerank-inputs-current-registration.json'));
  const queryBytes = readFileSync(source('rerank-inputs-current-queries.json'));
  for (const [name, bytes] of [['rerank-inputs-current-registration.json', registrationBytes], ['rerank-inputs-current-queries.json', queryBytes]]) {
    assert.deepEqual(bytes, execFileSync('git', ['show', `${preregCommit}:docs/research/design-map-dev/${name}`]), 'committed inputs required');
  }
  const registered = JSON.parse(registrationBytes), set = JSON.parse(queryBytes), original = json(source('queries.json'));
  assert.equal(sha(queryBytes), registered.queries_sha256);
  assert.equal(sha(readFileSync(source('queries.json'))), set.original_queries_sha256);
  assert.equal(sha(readFileSync(source('results-rerank-inputs.json'))), registered.historical_rankings_sha256);
  const map = readMap(dir), meta = json(join(dir, 'map.json'));
  assert.equal(mapHash(map.files), registered.map_hash);
  assert.equal(map.entries.length, registered.candidate_count);
  assert.equal(sha(JSON.stringify([...meta.held_out].sort())), registered.held_out_sha256);
  assert.deepEqual(currentQueries(map, meta, original), { queries: set.queries, excluded: set.excluded });
  assert.equal(set.queries.length, registered.query_count);
  const policy = readRuntimePolicy({ ORBIT_DESIGN_MAP_RUNTIME: manifest }, dir);
  const metadata = json(join(dir, 'index-embeddings.json'));
  const embedding = selectConfinedModel(metadata, policy), reranking = selectConfinedReranker(policy);
  assert.equal(policy.rerank.model, MINI); assert.equal(reranking.k, 50);
  const saved = readEmbeddings(dir, metadata, map.entries, registered.map_hash, embedding);
  assert.equal(saved.model, 'intfloat/e5-base-v2'); assert.equal(saved.command_hash, commandHash(embedCommand));
  const snapshot = async () => {
    const inputs = { entries: mapHash(readMap(dir).files) };
    for (const name of ['map.json', 'index.json', 'index-terms.json', 'index-embeddings.json', 'index-vectors.f32']) inputs[name] = (await inventory(join(dir, name))).sha256;
    const models = Object.fromEntries(await Promise.all([
      tree(embedding.model).then(files => [saved.model, files]), tree(reranking.model).then(files => [MINI, files]),
      tree(bge).then(files => [BGE_MODEL, files]),
    ]));
    return { inputs, models, manifest_sha256: sha(readFileSync(manifest)) };
  };
  const before = await snapshot();
  assert.deepEqual(before, { inputs: registered.inputs, models: registered.models, manifest_sha256: registered.manifest_sha256 });
  // Only the six approved blob targets are added to the in-memory research policy.
  const bgePolicy = { ...policy, readOnly: [...policy.readOnly, ...BGE_FILES.map(name => realpathSync(join(bge, name)))] };
  mkdirSync(scratch);
  const started_at = new Date().toISOString();
  write(join(scratch, 'attempt.json'), { started_at, preregCommit, protocol_sha256: sha(protocol), before });
  const previousTmp = process.env.TMPDIR; process.env.TMPDIR = scratch;
  const worker = createResidentEmbedder({ model: embedding.model, timeout: 300_000,
    launch: () => prepareConfinedLaunch({ policy, model: embedding.model }, dir) });
  let scorer;
  try {
    const index = buildTermIndex(map.entries), semantic = createCosineSearcher(map.entries, saved.vectors, saved.dimension);
    const arms = [], candidatePassages = {}, firstStage = [];
    for (const [id, representation, model] of [['none', null, null], ['current-stub', 'stub', MINI], ['current-full', 'full', MINI], ['bge-full', 'full', BGE_MODEL]]) {
      const modelPath = model === BGE_MODEL ? bge : reranking.model;
      if (model) scorer = createResidentEmbedder({ model: modelPath, timeout: 300_000,
        launch: () => prepareConfinedLaunch({ policy: model === BGE_MODEL ? bgePolicy : policy, model: modelPath }, dir, { kind: 'rerank' }),
        encodeRequest: request => request, decodeResponse: (row, request) => validateScores(row.scores, request.texts.length) });
      const run = async (q, i, measured) => {
        const begin = performance.now();
        const vector = await worker.embed(embedding.queryPrefix + q.question);
        const fused = reciprocalRankFusion([searchEntries(map.entries, q.question, { index, max: Infinity }), semantic(vector)], map.entries.length)
          .filter(e => e.status !== 'deprecated');
        const first_stage_ms = performance.now() - begin;
        let ranked = fused, rerank_ms = 0;
        if (model) {
          const start = performance.now();
          ranked = rankScored(fused, await scorer.embed(inputRequest(q.question, fused, representation, modelPath)));
          rerank_ms = performance.now() - start;
        }
        const milliseconds = performance.now() - begin;
        // Evidence hashing/validation is outside the measured request.
        const fusedEvidence = { ...evidence(fused, q.target), top200: fused.slice(0, 200).map(e => e.code) };
        if (measured) {
          if (id === 'none') {
            firstStage.push(fusedEvidence);
            for (const e of fused.slice(0, 50)) candidatePassages[e.code] = {
              stub: sha(inputRequest(q.question, [e], 'stub', MINI).texts[0]),
              full: sha(inputRequest(q.question, [e], 'full', MINI).texts[0]),
            };
          } else assert.deepEqual(fusedEvidence, firstStage[i], 'all arms must have identical first-stage rankings');
        }
        return { id: q.id, target: q.target, fused: fusedEvidence, candidates: fused.slice(0, 50).map(e => e.code),
          ...evidence(ranked, q.target), window: model ? ranked.slice(0, 50).map(e => ({ code: e.code, score: e.rerank_score })) : [],
          first_stage_ms, rerank_ms, milliseconds };
      };
      console.error(`${id}: warming confined providers`);
      const warm = performance.now(); await run(set.queries[0], 0, false); const warmup_ms = performance.now() - warm;
      const per_query = [];
      for (const [i, q] of set.queries.entries()) {
        per_query.push(await run(q, i, true));
        if (i % 10 === 9) console.error(`${id}: ${i + 1}/${set.queries.length}`);
      }
      const arm = { id, model, representation, k: 50, warmup_ms, per_query,
        overall: { hit10: per_query.filter(q => q.rank !== null && q.rank <= 10).length / per_query.length,
          mrr: per_query.reduce((s, q) => s + (q.rank === null ? 0 : 1 / q.rank), 0) / per_query.length },
        latency_ms: quantiles(per_query.map(q => q.milliseconds)),
        first_stage_ms: quantiles(per_query.map(q => q.first_stage_ms)), rerank_ms: quantiles(per_query.map(q => q.rerank_ms)) };
      arms.push(arm); write(join(scratch, id + '.json'), arm);
      console.error(JSON.stringify({ id, overall: arm.overall, latency_ms: arm.latency_ms }));
      scorer?.close(); scorer = undefined;
    }
    worker.close();
    const after = await snapshot(); assert.deepEqual(after, before, 'read-only inputs changed');
    const paths = ['docs/research/design-map-dev/compare-rerank-inputs-current.mjs', 'docs/research/design-map-dev/compare-rerank-inputs.mjs',
      'docs/research/design-map-dev/inspect-rerank-inputs.mjs', 'docs/research/design-map-dev/evaluate.mjs', 'docs/research/design-map-dev/compare-models.mjs',
      'ops/design_map.mjs', 'ops/design_map_embeddings.mjs', 'ops/design_map_vectors.mjs', 'ops/design_map_resident.mjs',
      'ops/design_map_rerank.mjs', 'ops/design_map_embed.py', 'ops/design_map_rerank.py', 'ops/design_map_confined.mjs'];
    return { map_hash: registered.map_hash, candidate_count: map.entries.length, query_count: set.queries.length,
      queries_sha256: sha(queryBytes), registration_sha256: sha(registrationBytes), preregistration_commit: preregCommit,
      protocol_sha256: sha(protocol), command_hash: commandHash(embedCommand), rerank_command_hash: commandHash(rerankCommand),
      before, after, candidate_passage_sha256: candidatePassages,
      fused_recall: Object.fromEntries([50, 100, 200].map(k => [`recall@${k}`, firstStage.filter(q => q.rank !== null && q.rank <= k).length / set.queries.length])),
      arms, complete: true, selected: chooseInput(arms),
      digests: Object.fromEntries(paths.map(path => [path, sha(readFileSync(new URL('../../../' + path, import.meta.url)))])),
      environment: { cpu: cpus()[0].model, logical_cpus: cpus().length, platform: platform(), release: release(), node: process.version,
        providerPolicy: 'confined', threads: 1, OMP_NUM_THREADS: '1', OPENBLAS_NUM_THREADS: '1', timeout_ms: 300_000 },
      started_at, measured_at: new Date().toISOString() };
  } finally {
    worker.close(); scorer?.close();
    if (previousTmp === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = previousTmp;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [dir, embed, rerank, manifest, bge, scratch, prereg, ...extra] = process.argv.slice(2);
    if (!dir || !embed || !rerank || !manifest || !bge || !scratch || !prereg || extra.length) throw new Error('usage: node compare-rerank-inputs-current.mjs MAP_DIR EMBED_COMMAND RERANK_COMMAND RUNTIME_MANIFEST BGE_SNAPSHOT_DIR SCRATCH_DIR PREREG_COMMIT');
    console.log(JSON.stringify(await runCurrent(resolve(dir), embed, rerank, resolve(manifest), resolve(bge), resolve(scratch), prereg), null, 2));
  } catch (error) { console.error(error); process.exitCode = 1; }
}
