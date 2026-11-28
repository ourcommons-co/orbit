#!/usr/bin/env node
// T-MVRUOQDU6TZU. Freezes each design-scoped fresh query's candidate window for the Jev arms: the production
// hybrid's fused, filtered list, cut at 100. Local only: the confined E5 encoder and MiniLM run on this machine and
// nothing leaves it. The MiniLM stub rerank of the first 50 must reproduce RS-MVROX0P4GQBJ's committed baseline top
// ten for every query, so the Jev arms rerank exactly the window production reranks.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cpus, platform, release } from 'node:os';
import { performance } from 'node:perf_hooks';
import { readMap, mapHash, buildTermIndex, searchEntries } from '../../../ops/design_map.mjs';
import { createCosineSearcher } from '../../../ops/design_map_embeddings.mjs';
import { readEmbeddings } from '../../../ops/design_map_vectors.mjs';
import { createResidentEmbedder } from '../../../ops/design_map_resident.mjs';
import { validateScores, rerankCandidates } from '../../../ops/design_map_rerank.mjs';
import { readRuntimePolicy, selectConfinedModel, selectConfinedReranker, prepareConfinedLaunch } from '../../../ops/design_map_confined.mjs';
import { fuseMapHits } from '../../../ops/design_map_maps.mjs';
import { inputRequest } from '../design-map-dev/compare-rerank-inputs.mjs';
import { fuse } from '../design-map-combined/measure.mjs';
import { ARMS, keep } from '../design-map-retrieval-fresh/rank.mjs';
import { sha, POOL_DEPTH } from '../design-map-retrieval-fresh/metrics.mjs';

export const FRESH = 'docs/research/design-map-retrieval-fresh';
export const DESIGN_MAP_HASH = '92c315dd16f53fb485dfdeae19ff1377e6ab9a3f5cee6d0a7f68bd85b55cba12';
export const WINDOWS = [50, 100];
export const DEPTH = Math.max(...WINDOWS);
export const WARM_UP = 'warm-up query, not in the set';
const BASELINE = ARMS.find(a => a.id === 'baseline');
const read = file => JSON.parse(readFileSync(file, 'utf8'));

/** The design-scoped rows of the frozen set, in set order: the only queries any Jev arm sends. */
export const designQueries = set => set.queries.filter(q => q.scope === 'design');

export async function candidates(setFile, rankingsFile, designDir, manifest, scratch) {
  mkdirSync(scratch);
  const set = read(setFile), rankings = read(rankingsFile), set_sha256 = sha(readFileSync(setFile));
  assert.equal(rankings.set_sha256, set_sha256, 'rankings belong to another set');
  const map = readMap(designDir), map_hash = mapHash(map.files);
  assert.equal(map_hash, DESIGN_MAP_HASH, 'not the frozen design map');
  assert.equal(map_hash, rankings.maps.design.hash);
  const policy = readRuntimePolicy({ ORBIT_DESIGN_MAP_RUNTIME: manifest }, designDir);
  const reranking = selectConfinedReranker(policy);
  assert.equal(policy.rerank.model, 'cross-encoder/ms-marco-MiniLM-L-6-v2'); assert.equal(reranking.k, 50);
  const metadata = read(join(designDir, 'index-embeddings.json'));
  assert.equal(metadata.model, 'intfloat/e5-base-v2');
  const embedding = selectConfinedModel(metadata, policy);
  const vectors = readEmbeddings(designDir, metadata, map.entries, map_hash, embedding);
  const index = buildTermIndex(map.entries), semantic = createCosineSearcher(map.entries, vectors.vectors, vectors.dimension);
  const previousTmp = process.env.TMPDIR; process.env.TMPDIR = scratch;
  const worker = createResidentEmbedder({ model: embedding.model, launch: () => prepareConfinedLaunch({ policy, model: embedding.model }, designDir) });
  const scorer = createResidentEmbedder({ model: reranking.model, launch: () => prepareConfinedLaunch({ policy, model: reranking.model }, designDir, { kind: 'rerank' }),
    encodeRequest: r => r, decodeResponse: (r, request) => validateScores(r.scores, request.texts.length) });
  const committed = new Map(rankings.queries.map(q => [q.id, q]));
  try {
    await worker.embed(embedding.queryPrefix + WARM_UP);
    const queries = [];
    for (const q of designQueries(set)) {
      const start = performance.now();
      const vector = await worker.embed(embedding.queryPrefix + q.query);
      const lexical = searchEntries(map.entries, q.query, { index, max: Infinity });
      const fused = fuse(lexical, semantic(vector), BASELINE).filter(e => keep(e, q.domain));
      const first_stage_ms = performance.now() - start;
      const rerankStart = performance.now();
      const ranked = rerankCandidates(fused, await scorer.embed(inputRequest(q.query, fused, BASELINE.input, reranking.model)));
      const minilm_ms = performance.now() - rerankStart;
      const baseline = fuseMapHits([{ label: 'design', hits: ranked.slice(0, POOL_DEPTH) }], POOL_DEPTH).map(e => e.code);
      assert.deepEqual(baseline, committed.get(q.id).arms.baseline, `baseline parity with RS-MVROX0P4GQBJ: ${q.id}`);
      queries.push({ id: q.id, query_sha256: sha(q.query), domain: q.domain ?? [], filtered: fused.length,
        window: fused.slice(0, DEPTH).map(e => e.code), baseline, first_stage_ms, minilm_ms });
      if (queries.length % 10 === 0) console.error(`windows ${queries.length}`);
    }
    assert.equal(mapHash(readMap(designDir).files), map_hash, 'map changed during the run');
    const result = { version: 1, task: 'T-MVRUOQDU6TZU', at: new Date().toISOString(), set_sha256, rankings_sha256: sha(readFileSync(rankingsFile)),
      map_hash, runtime_sha256: sha(readFileSync(manifest)), depth: DEPTH, parity: { checked: queries.length, equal: queries.length },
      environment: { cpu: cpus()[0].model, platform: platform(), release: release(), node: process.version, providerPolicy: 'confined' }, queries };
    writeFileSync(join(scratch, 'candidates.json'), JSON.stringify(result) + '\n');
    return result;
  } finally {
    worker.close(); scorer.close();
    if (previousTmp === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = previousTmp;
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length !== 5) throw new Error('usage: candidates.mjs QUERIES_JSON RANKINGS_JSON FROZEN_DESIGN_MAP RUNTIME_MANIFEST SCRATCH');
  candidates(...args.map(p => resolve(p))).then(r => console.error(`done: ${r.queries.length} windows, parity ${r.parity.equal}/${r.parity.checked}`))
    .catch(e => { console.error(e); process.exitCode = 1; });
}
