#!/usr/bin/env node
// Continue only BGE from the approved self-contained scratch copy. Preserve every prior artifact.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream, readFileSync, realpathSync, readdirSync, lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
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
import { currentQueries } from './compare-rerank-inputs-current.mjs';
import { inspectInputs, BGE_MODEL, BGE_REVISION, BGE_FILES } from './inspect-rerank-inputs.mjs';

const source = name => new URL(name, import.meta.url);
const json = path => JSON.parse(readFileSync(path));
const write = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
const section = report => report.split('## Pre-registered (2026-10-30, current map)\n')[1]?.split('\n## ')[0];
const quantiles = values => ({ p50: percentile(values, .5), p95: percentile(values, .95) });
const evidence = (hits, target) => ({ rank: (hits.findIndex(e => e.code === target) + 1) || null,
  returned_count: hits.length, top10: hits.slice(0, 10).map(e => e.code) });

async function fileHash(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

export function verifyScratchModel(registeredPolicy, scratchManifest, bge, files) {
  assert.equal(basename(bge), BGE_REVISION);
  assert.equal(realpathSync(bge), bge, 'scratch model path must be canonical');
  const bytes = readFileSync(scratchManifest), policy = JSON.parse(bytes);
  assert.deepEqual(policy, { ...registeredPolicy, rerank: { ...registeredPolicy.rerank, path: bge } },
    'scratch manifest may change only rerank.path');
  assert.deepEqual(readdirSync(bge).sort(), [...BGE_FILES].sort(), 'scratch must contain exactly the inventoried files');
  for (const name of BGE_FILES) {
    const stat = lstatSync(join(bge, name));
    assert.ok(stat.isFile() && !stat.isSymbolicLink(), `scratch file must be self-contained: ${name}`);
    assert.equal(stat.size, files[name].bytes);
  }
  return { manifest_sha256: sha(bytes), changed_fields: ['rerank.path'], regular_files: true, files };
}

export async function resumeScratch(dir, embedCommand, rerankCommand, manifest, bge, scratch, preregCommit, scratchManifest) {
  assert.match(preregCommit, /^[a-f0-9]{40}$/);
  assert.equal(basename(bge), BGE_REVISION);
  const protocol = section(readFileSync(source('../design-map-rerank-inputs.md'), 'utf8'));
  assert.ok(protocol);
  assert.equal(protocol, section(execFileSync('git', ['show', `${preregCommit}:docs/research/design-map-rerank-inputs.md`], { encoding: 'utf8' })));
  for (const name of ['rerank-inputs-current-registration.json', 'rerank-inputs-current-queries.json']) {
    assert.deepEqual(readFileSync(source(name)), execFileSync('git', ['show', `${preregCommit}:docs/research/design-map-dev/${name}`]));
  }
  const registrationBytes = readFileSync(source('rerank-inputs-current-registration.json')), reg = JSON.parse(registrationBytes);
  const queryBytes = readFileSync(source('rerank-inputs-current-queries.json')), set = JSON.parse(queryBytes);
  const previousBytes = readFileSync(source('results-rerank-inputs-current.json')), previous = JSON.parse(previousBytes);
  assert.equal(previous.complete, false);
  assert.deepEqual(previous.arms.map(a => a.id), ['none', 'current-stub', 'current-full']);
  assert.equal(previous.protocol_sha256, sha(protocol));
  assert.equal(previous.registration_sha256, sha(registrationBytes));
  assert.equal(previous.queries_sha256, sha(queryBytes));
  assert.equal(previous.preregistration_commit, preregCommit);
  assert.equal(sha(queryBytes), reg.queries_sha256);
  assert.equal(sha(readFileSync(source('queries.json'))), set.original_queries_sha256);
  assert.equal(sha(readFileSync(source('results-rerank-inputs.json'))), reg.historical_rankings_sha256);
  const map = readMap(dir), meta = json(join(dir, 'map.json'));
  assert.equal(mapHash(map.files), reg.map_hash); assert.equal(map.entries.length, reg.candidate_count);
  assert.equal(sha(JSON.stringify([...meta.held_out].sort())), reg.held_out_sha256);
  assert.deepEqual(currentQueries(map, meta, json(source('queries.json'))), { queries: set.queries, excluded: set.excluded });
  assert.equal(set.queries.length, reg.query_count);
  const policy = readRuntimePolicy({ ORBIT_DESIGN_MAP_RUNTIME: manifest }, dir);
  const metadata = json(join(dir, 'index-embeddings.json'));
  const embedding = selectConfinedModel(metadata, policy), reranking = selectConfinedReranker(policy);
  assert.equal(policy.rerank.model, 'cross-encoder/ms-marco-MiniLM-L-6-v2'); assert.equal(reranking.k, 50);
  const saved = readEmbeddings(dir, metadata, map.entries, reg.map_hash, embedding);
  assert.equal(saved.model, 'intfloat/e5-base-v2'); assert.equal(saved.command_hash, commandHash(embedCommand));
  assert.equal(previous.rerank_command_hash, commandHash(rerankCommand));
  const snapshot = async () => {
    const inspected = await inspectInputs(dir, manifest, bge);
    const inputs = { entries: inspected.available.map_hash };
    for (const name of Object.keys(reg.inputs).filter(name => name !== 'entries')) inputs[name] = await fileHash(join(dir, name));
    return { inputs, models: { ...inspected.registered_after.prepared_models, [BGE_MODEL]: inspected.downloaded_model.files },
      manifest_sha256: inspected.registered_after.manifest_sha256 };
  };
  const before = await snapshot();
  assert.deepEqual(before, { inputs: reg.inputs, models: reg.models, manifest_sha256: reg.manifest_sha256 });
  assert.deepEqual(before, previous.after);
  const byCode = new Map(map.entries.map(e => [e.code, e]));
  for (const [code, hashes] of Object.entries(previous.candidate_passage_sha256)) {
    assert.deepEqual(Object.fromEntries(['stub', 'full'].map(representation =>
      [representation, sha(inputRequest('', [byCode.get(code)], representation, bge).texts[0])])), hashes);
  }
  const scratchBefore = verifyScratchModel(policy, scratchManifest, bge, before.models[BGE_MODEL]);
  const bgePolicy = readRuntimePolicy({ ORBIT_DESIGN_MAP_RUNTIME: scratchManifest }, dir);
  const inside = (parent, path) => path === parent || path.startsWith(parent + '/');
  for (const path of [realpathSync(bge), realpathSync(scratchManifest)]) {
    assert.ok(!inside(realpathSync(dirname(manifest)), path), 'scratch must be outside registered runtime');
    assert.ok(!inside(fileURLToPath(new URL('../../../', import.meta.url)).replace(/\/$/, ''), path), 'scratch model/manifest must be outside repository');
  }
  mkdirSync(scratch);
  const started_at = new Date().toISOString();
  write(join(scratch, 'preflight.json'), { started_at, before, scratchBefore, previous_sha256: sha(previousBytes) });
  console.error('preflight passed: registered inputs, models, protocol and prior passages unchanged');
  const previousTmp = process.env.TMPDIR; process.env.TMPDIR = scratch;
  const worker = createResidentEmbedder({ model: embedding.model, timeout: 300_000,
    launch: () => prepareConfinedLaunch({ policy, model: embedding.model }, dir) });
  const scorer = createResidentEmbedder({ model: bge, timeout: 300_000,
    launch: () => prepareConfinedLaunch({ policy: bgePolicy, model: bge }, dir, { kind: 'rerank' }),
    encodeRequest: request => request, decodeResponse: (row, request) => validateScores(row.scores, request.texts.length) });
  const per_query = []; let warmup_ms = null, failure = null, phase = 'first warmup request';
  try {
    const index = buildTermIndex(map.entries), semantic = createCosineSearcher(map.entries, saved.vectors, saved.dimension);
    const run = async (q, i) => {
      const begin = performance.now();
      const vector = await worker.embed(embedding.queryPrefix + q.question);
      const fused = reciprocalRankFusion([searchEntries(map.entries, q.question, { index, max: Infinity }), semantic(vector)], map.entries.length)
        .filter(e => e.status !== 'deprecated');
      const first_stage_ms = performance.now() - begin, start = performance.now();
      const ranked = rankScored(fused, await scorer.embed(inputRequest(q.question, fused, 'full', bge)));
      const rerank_ms = performance.now() - start, milliseconds = performance.now() - begin;
      const fusedEvidence = { ...evidence(fused, q.target), top200: fused.slice(0, 200).map(e => e.code) };
      assert.deepEqual(fusedEvidence, previous.arms[0].per_query[i].fused, 'first-stage rankings changed');
      return { id: q.id, target: q.target, fused: fusedEvidence, candidates: fused.slice(0, 50).map(e => e.code),
        ...evidence(ranked, q.target), window: ranked.slice(0, 50).map(e => ({ code: e.code, score: e.rerank_score })),
        first_stage_ms, rerank_ms, milliseconds };
    };
    console.error('bge-full: warming confined providers');
    const warm = performance.now(); await run(set.queries[0], 0); warmup_ms = performance.now() - warm;
    phase = 'measured requests';
    for (const [i, q] of set.queries.entries()) {
      per_query.push(await run(q, i));
      write(join(scratch, 'bge-rows.json'), per_query);
      if (i % 10 === 9) console.error(`bge-full: ${i + 1}/${set.queries.length}`);
    }
  } catch (error) {
    writeFileSync(join(scratch, 'diagnostic.txt'), error.message + '\n');
    failure = { phase, measured_queries: per_query.length, diagnostic: error.message.replaceAll(bge, '<approved BGE snapshot>'),
      raw_diagnostic_sha256: sha(error.message + '\n'), confinement_bypass: false, runtime_changed: false };
    console.error('BGE failed; stopping without a manual retry.');
  } finally {
    worker.close(); scorer.close();
    if (previousTmp === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = previousTmp;
  }
  const after = await snapshot(); assert.deepEqual(after, before, 'read-only inputs changed');
  const scratchAfter = verifyScratchModel(policy, scratchManifest, bge, after.models[BGE_MODEL]);
  assert.deepEqual(scratchAfter, scratchBefore, 'scratch assets or manifest changed');
  assert.deepEqual(readFileSync(source('results-rerank-inputs-current.json')), previousBytes, 'completed controls changed');
  const arm = failure ? null : { id: 'bge-full', model: BGE_MODEL, representation: 'full', k: 50, warmup_ms, per_query,
    overall: { hit10: per_query.filter(q => q.rank !== null && q.rank <= 10).length / per_query.length,
      mrr: per_query.reduce((sum, q) => sum + (q.rank === null ? 0 : 1 / q.rank), 0) / per_query.length },
    latency_ms: quantiles(per_query.map(q => q.milliseconds)), first_stage_ms: quantiles(per_query.map(q => q.first_stage_ms)),
    rerank_ms: quantiles(per_query.map(q => q.rerank_ms)) };
  const paths = ['docs/research/design-map-dev/resume-rerank-inputs-scratch.mjs', ...Object.keys(previous.digests)];
  return { preregistration_commit: preregCommit, protocol_sha256: sha(protocol), registration_sha256: sha(registrationBytes),
    queries_sha256: sha(queryBytes), previous_results_sha256: sha(previousBytes), map_hash: reg.map_hash,
    candidate_count: reg.candidate_count, query_count: reg.query_count, before, after,
    scratch_before: scratchBefore, scratch_after: scratchAfter, bge_revision: BGE_REVISION, arm, failure,
    partial_rows: failure ? per_query : [], complete: !failure, selected: arm ? chooseInput([...previous.arms, arm]) : null,
    fused_recall: previous.fused_recall, started_at, measured_at: new Date().toISOString(),
    environment: { cpu: cpus()[0].model, logical_cpus: cpus().length, platform: platform(), release: release(), node: process.version,
      providerPolicy: 'confined', threads: 1, OMP_NUM_THREADS: '1', OPENBLAS_NUM_THREADS: '1', timeout_ms: 300_000 },
    digests: Object.fromEntries(paths.map(path => [path, sha(readFileSync(new URL('../../../' + path, import.meta.url)))])) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [dir, embed, rerank, manifest, bge, scratch, prereg, scratchManifest, ...extra] = process.argv.slice(2);
    if (!dir || !embed || !rerank || !manifest || !bge || !scratch || !prereg || !scratchManifest || extra.length) throw new Error('usage: node resume-rerank-inputs-scratch.mjs MAP_DIR EMBED_COMMAND RERANK_COMMAND REGISTERED_MANIFEST BGE_SCRATCH_MODEL_DIR RUN_SCRATCH_DIR PREREG_COMMIT SCRATCH_MANIFEST');
    const result = await resumeScratch(resolve(dir), embed, rerank, resolve(manifest), resolve(bge), resolve(scratch), prereg, resolve(scratchManifest));
    console.log(JSON.stringify(result, null, 2));
    if (!result.complete) process.exitCode = 1;
  } catch (error) { console.error(error); process.exitCode = 1; }
}
