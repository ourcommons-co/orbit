#!/usr/bin/env node
// RS-MVROX0P4GQBJ. Ranks the frozen query set under the production baseline and RS-MVNG4HEFDNUH's combined arm
// over frozen copies of the design and project maps. Maps, runtime and model assets are read-only.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cpus, platform, release } from 'node:os';
import { performance } from 'node:perf_hooks';
import { readMap, mapHash, buildTermIndex, searchEntries, entryStatus, createMapSearcher } from '../../../ops/design_map.mjs';
import { createCosineSearcher } from '../../../ops/design_map_embeddings.mjs';
import { readEmbeddings } from '../../../ops/design_map_vectors.mjs';
import { createResidentEmbedder } from '../../../ops/design_map_resident.mjs';
import { validateScores, rerankCandidates } from '../../../ops/design_map_rerank.mjs';
import { readRuntimePolicy, selectConfinedModel, selectConfinedReranker, prepareConfinedLaunch } from '../../../ops/design_map_confined.mjs';
import { fuseMapHits } from '../../../ops/design_map_maps.mjs';
import { buildLexicalIndex, lexicalSearch } from '../design-map-dev/compare-lexical.mjs';
import { inputRequest } from '../design-map-dev/compare-rerank-inputs.mjs';
import { fuse } from '../design-map-combined/measure.mjs';
import { sha, POOL_DEPTH } from './metrics.mjs';

// Exactly the two registered arms; the combined row is design-map-combined/measure.mjs's `combined`.
export const ARMS = [
  { id: 'baseline', lexical: 'baseline', weight: .5, k: 60, input: 'stub' },
  { id: 'combined', lexical: 'long-0.75', weight: .3, k: 10, input: 'full' },
];
const source = name => new URL(name, import.meta.url);
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const write = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
// Production's search filter (ops/design_map.mjs): deprecated entries leave search; a domain list narrows it.
export const keep = (e, domain) => entryStatus(e) !== 'deprecated' && (!domain?.length || domain.includes(e.domain));
const snapshot = dir => ({ entries: mapHash(readMap(dir).files), ...Object.fromEntries(
  ['map.json', 'index-terms.json', 'index-embeddings.json', 'index-vectors.f32']
    .filter(n => existsSync(join(dir, n))).map(n => [n, sha(readFileSync(join(dir, n)))])) });
function assetHashes(dir) {
  return Object.fromEntries(readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory()
    ? Object.entries(assetHashes(join(dir, e.name))).map(([k, v]) => [e.name + '/' + k, v]) : [[e.name, sha(readFileSync(join(dir, e.name)))]]));
}
export const SCRIPTS = ['docs/research/design-map-retrieval-fresh/rank.mjs', 'docs/research/design-map-retrieval-fresh/metrics.mjs',
  'docs/research/design-map-combined/measure.mjs', 'docs/research/design-map-dev/compare-lexical.mjs',
  'docs/research/design-map-dev/compare-rerank-inputs.mjs', 'ops/design_map.mjs', 'ops/design_map_embeddings.mjs',
  'ops/design_map_vectors.mjs', 'ops/design_map_resident.mjs', 'ops/design_map_rerank.mjs', 'ops/design_map_confined.mjs',
  'ops/design_map_maps.mjs', 'ops/design_map_project.mjs', 'ops/design_map_embed.py', 'ops/design_map_rerank.py'];

export async function rank(setFile, designDir, projectDir, manifest, scratch) {
  const started_at = new Date().toISOString();
  mkdirSync(scratch); // A fresh attempt; never overwrite rankings.
  const set = read(setFile), set_sha256 = sha(readFileSync(setFile));
  assert.ok(set.enough && set.queries.length >= 60, 'the frozen set is below the registered 60 queries');
  const dirs = { design: designDir, project: projectDir }, maps = {}, before = {};
  const policy = readRuntimePolicy({ ORBIT_DESIGN_MAP_RUNTIME: manifest }, designDir);
  const reranking = selectConfinedReranker(policy);
  assert.equal(policy.rerank.model, 'cross-encoder/ms-marco-MiniLM-L-6-v2'); assert.equal(reranking.k, 50);
  for (const [label, dir] of Object.entries(dirs)) {
    const map = readMap(dir); assert.equal(map.faults.length, 0, `${label} map faults`);
    const metadata = read(join(dir, 'index-embeddings.json'));
    assert.equal(metadata.model, 'intfloat/e5-base-v2');
    const embedding = selectConfinedModel(metadata, policy);
    const vectors = readEmbeddings(dir, metadata, map.entries, mapHash(map.files), embedding);
    maps[label] = { map, embedding, indexes: { baseline: buildTermIndex(map.entries), 'long-0.75': buildLexicalIndex(map.entries, 'long-0.75') },
      semantic: createCosineSearcher(map.entries, vectors.vectors, vectors.dimension) };
    before[label] = snapshot(dir);
  }
  assert.equal(maps.design.embedding.queryPrefix, maps.project.embedding.queryPrefix);
  const embedding = maps.design.embedding, runtime_sha256 = sha(readFileSync(manifest));
  const models_before = { embed: assetHashes(embedding.model), rerank: assetHashes(reranking.model) };
  const previousTmp = process.env.TMPDIR, previousRuntime = process.env.ORBIT_DESIGN_MAP_RUNTIME;
  process.env.TMPDIR = scratch; process.env.ORBIT_DESIGN_MAP_RUNTIME = manifest;
  const worker = createResidentEmbedder({ model: embedding.model, launch: () => prepareConfinedLaunch({ policy, model: embedding.model }, designDir) });
  const scorer = createResidentEmbedder({ model: reranking.model, launch: () => prepareConfinedLaunch({ policy, model: reranking.model }, designDir, { kind: 'rerank' }),
    encodeRequest: r => r, decodeResponse: (r, request) => validateScores(r.scores, request.texts.length) });
  // The shipped resident searcher, for the baseline parity check only.
  const production = Object.fromEntries(Object.entries(dirs).map(([label, dir]) => [label,
    createMapSearcher(dir, { providerPolicy: 'confined', rerank: true, warn: message => { throw new Error(`production searcher: ${message}`); } })]));
  try {
    const queries = [];
    for (const q of set.queries) {
      const labels = q.scope === 'all' ? ['design', 'project'] : [q.scope];
      const start = performance.now(), vector = await worker.embed(embedding.queryPrefix + q.query), embed_ms = performance.now() - start;
      const arms = {}, ms = {};
      for (const arm of ARMS) {
        const armStart = performance.now(), lists = [];
        for (const label of labels) {
          const { map, indexes, semantic } = maps[label];
          const lexical = arm.lexical === 'baseline' ? searchEntries(map.entries, q.query, { index: indexes.baseline, max: Infinity })
            : lexicalSearch(map.entries, q.query, indexes['long-0.75']);
          const fused = fuse(lexical, semantic(vector), arm).filter(e => keep(e, q.domain));
          const ranked = rerankCandidates(fused, await scorer.embed(inputRequest(q.query, fused, arm.input, reranking.model)));
          lists.push({ label, hits: ranked.slice(0, POOL_DEPTH) });
        }
        arms[arm.id] = fuseMapHits(lists, POOL_DEPTH).map(e => e.code);
        ms[arm.id] = embed_ms + performance.now() - armStart;
      }
      const shipped = fuseMapHits(await Promise.all(labels.map(async label => ({ label,
        hits: await production[label].search(q.query, { max: POOL_DEPTH, domain: q.domain }) }))), POOL_DEPTH).map(e => e.code);
      assert.deepEqual(arms.baseline, shipped, `baseline parity with the production searcher: ${q.id}`);
      queries.push({ id: q.id, query: q.query, scope: q.scope, arms, ms });
      if (queries.length % 10 === 0) console.error(`ranked ${queries.length}/${set.queries.length}`);
    }
    const after = Object.fromEntries(Object.entries(dirs).map(([label, dir]) => [label, snapshot(dir)]));
    assert.deepEqual(after, before, 'map inputs changed');
    assert.deepEqual({ embed: assetHashes(embedding.model), rerank: assetHashes(reranking.model) }, models_before, 'model assets changed');
    assert.equal(sha(readFileSync(manifest)), runtime_sha256, 'runtime changed');
    const result = { version: 1, task: 'RS-MVROX0P4GQBJ', started_at, ranked_at: new Date().toISOString(), set_sha256,
      maps: Object.fromEntries(Object.entries(before).map(([label, s]) => [label, { hash: s.entries, entries: maps[label].map.entries.length }])),
      runtime_sha256, models: models_before, arms: ARMS, parity: { checked: queries.length, equal: queries.length },
      digests: Object.fromEntries(SCRIPTS.map(p => [p, sha(readFileSync(source('../../../' + p)))])),
      environment: { cpu: cpus()[0].model, platform: platform(), release: release(), node: process.version, providerPolicy: 'confined' }, queries };
    write(join(scratch, 'rankings.json'), result); return result;
  } catch (error) {
    write(join(scratch, 'failure.json'), { at: new Date().toISOString(), message: error.message }); throw error;
  } finally {
    worker.close(); scorer.close(); for (const s of Object.values(production)) s.close();
    if (previousTmp === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = previousTmp;
    if (previousRuntime === undefined) delete process.env.ORBIT_DESIGN_MAP_RUNTIME; else process.env.ORBIT_DESIGN_MAP_RUNTIME = previousRuntime;
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length !== 5) throw new Error('usage: rank.mjs QUERIES_JSON FROZEN_DESIGN_MAP FROZEN_PROJECT_MAP RUNTIME_MANIFEST FRESH_SCRATCH');
  rank(...args.map(p => resolve(p))).then(() => console.error('done')).catch(e => { console.error(e); process.exitCode = 1; });
}
