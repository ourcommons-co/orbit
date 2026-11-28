#!/usr/bin/env node
// T-MVSRHPC595QM. Freezes each query's candidate window and the baseline arm: the production hybrid's fused,
// filtered list cut at 50, and the confined MiniLM stub's rerank of it. Local only: nothing leaves the machine. The
// first stage is timed after waiting for an idle machine, with the load recorded per query; then the shipped
// resident searcher must return the same 50 positions with reranking off and the same top ten with it on.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cpus, loadavg, platform, release } from 'node:os';
import { performance } from 'node:perf_hooks';
import { setTimeout as sleep } from 'node:timers/promises';
import { readMap, mapHash, buildTermIndex, searchEntries, createMapSearcher } from '../../../ops/design_map.mjs';
import { createCosineSearcher } from '../../../ops/design_map_embeddings.mjs';
import { readEmbeddings } from '../../../ops/design_map_vectors.mjs';
import { createResidentEmbedder } from '../../../ops/design_map_resident.mjs';
import { validateScores, rerankCandidates } from '../../../ops/design_map_rerank.mjs';
import { readRuntimePolicy, selectConfinedModel, selectConfinedReranker, prepareConfinedLaunch } from '../../../ops/design_map_confined.mjs';
import { inputRequest } from '../design-map-dev/compare-rerank-inputs.mjs';
import { fuse } from '../design-map-combined/measure.mjs';
import { ARMS, keep } from '../design-map-retrieval-fresh/rank.mjs';
import { sha, POOL_DEPTH } from '../design-map-retrieval-fresh/metrics.mjs';

export const DESIGN_MAP_HASH = '92c315dd16f53fb485dfdeae19ff1377e6ab9a3f5cee6d0a7f68bd85b55cba12';
export const WINDOW = 50;
export const WARM_UP = 'warm-up query, not in the set';
/** Idle: a one-minute load average under half the cores, waited for at most IDLE_WAIT_HOURS. */
export const IDLE_LOAD = cpus().length / 2;
export const IDLE_WAIT_HOURS = 12;
const BASELINE = ARMS.find(a => a.id === 'baseline');
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const load = () => loadavg().map(x => Number(x.toFixed(2)));

async function waitIdle(log) {
  const started = Date.now(), first = load();
  while (loadavg()[0] >= IDLE_LOAD && Date.now() - started < IDLE_WAIT_HOURS * 3600e3) {
    log(`load ${loadavg()[0].toFixed(1)} >= ${IDLE_LOAD}: waiting`);
    await sleep(60e3);
  }
  return { before: first, at_start: load(), waited_minutes: Math.round((Date.now() - started) / 60e3), idle: loadavg()[0] < IDLE_LOAD };
}

export async function candidates(setFile, designDir, manifest, scratch, { idle = true, log = s => console.error(s) } = {}) {
  mkdirSync(scratch);
  const set = read(setFile), set_sha256 = sha(readFileSync(setFile));
  assert.ok(set.runs, `the frozen set does not run (${set.state})`);
  const map = readMap(designDir), map_hash = mapHash(map.files);
  assert.equal(map_hash, DESIGN_MAP_HASH, 'not the frozen design map');
  const policy = readRuntimePolicy({ ORBIT_DESIGN_MAP_RUNTIME: manifest }, designDir);
  const reranking = selectConfinedReranker(policy);
  assert.equal(policy.rerank.model, 'cross-encoder/ms-marco-MiniLM-L-6-v2'); assert.equal(reranking.k, WINDOW);
  const metadata = read(join(designDir, 'index-embeddings.json'));
  assert.equal(metadata.model, 'intfloat/e5-base-v2');
  const embedding = selectConfinedModel(metadata, policy);
  const vectors = readEmbeddings(designDir, metadata, map.entries, map_hash, embedding);
  const index = buildTermIndex(map.entries), semantic = createCosineSearcher(map.entries, vectors.vectors, vectors.dimension);
  const previous = { TMPDIR: process.env.TMPDIR, ORBIT_DESIGN_MAP_RUNTIME: process.env.ORBIT_DESIGN_MAP_RUNTIME };
  process.env.TMPDIR = scratch; process.env.ORBIT_DESIGN_MAP_RUNTIME = manifest;
  const worker = createResidentEmbedder({ model: embedding.model, launch: () => prepareConfinedLaunch({ policy, model: embedding.model }, designDir) });
  const scorer = createResidentEmbedder({ model: reranking.model, launch: () => prepareConfinedLaunch({ policy, model: reranking.model }, designDir, { kind: 'rerank' }),
    encodeRequest: r => r, decodeResponse: (r, request) => validateScores(r.scores, request.texts.length) });
  const searchers = [];
  try {
    await worker.embed(embedding.queryPrefix + WARM_UP);
    await scorer.embed(inputRequest(WARM_UP, map.entries.slice(0, WINDOW), BASELINE.input, reranking.model));
    const machine = idle ? await waitIdle(log) : { before: load(), at_start: load(), waited_minutes: 0, idle: loadavg()[0] < IDLE_LOAD };
    const queries = [];
    for (const q of set.queries) {
      const load1 = Number(loadavg()[0].toFixed(2)), start = performance.now();
      const vector = await worker.embed(embedding.queryPrefix + q.query);
      const lexical = searchEntries(map.entries, q.query, { index, max: Infinity });
      const fused = fuse(lexical, semantic(vector), BASELINE).filter(e => keep(e, q.domain));
      const first_stage_ms = performance.now() - start;
      const rerankStart = performance.now();
      const ranked = rerankCandidates(fused, await scorer.embed(inputRequest(q.query, fused, BASELINE.input, reranking.model)));
      const minilm_ms = performance.now() - rerankStart;
      assert.ok(fused.length >= WINDOW, `window not full: ${q.id}`);
      queries.push({ id: q.id, query_sha256: sha(q.query), domain: q.domain ?? [], filtered: fused.length, window: fused.slice(0, WINDOW).map(e => e.code),
        baseline: ranked.slice(0, POOL_DEPTH).map(e => e.code), first_stage_ms, minilm_ms, load1 });
      if (queries.length % 20 === 0) log(`windows ${queries.length}`);
    }
    const at_end = load();
    // Parity, after the timed pass: the shipped searcher, fused order (reranking off) and MiniLM order (on).
    const off = createMapSearcher(designDir, { providerPolicy: 'confined', rerank: false, warn: m => { throw new Error(`production searcher: ${m}`); } });
    searchers.push(off);
    const on = createMapSearcher(designDir, { providerPolicy: 'confined', rerank: true, warn: m => { throw new Error(`production searcher: ${m}`); } });
    searchers.push(on);
    const differ = { window: [], baseline: [] };
    for (const [i, q] of set.queries.entries()) {
      const fusedOrder = (await off.search(q.query, { max: WINDOW, domain: q.domain })).map(e => e.code);
      const minilm = (await on.search(q.query, { max: POOL_DEPTH, domain: q.domain })).map(e => e.code);
      if (JSON.stringify(fusedOrder) !== JSON.stringify(queries[i].window)) differ.window.push(q.id);
      if (JSON.stringify(minilm) !== JSON.stringify(queries[i].baseline)) differ.baseline.push(q.id);
    }
    assert.deepEqual(differ, { window: [], baseline: [] }, 'parity with the shipped resident searcher');
    assert.equal(mapHash(readMap(designDir).files), map_hash, 'map changed during the run');
    const result = { version: 1, task: 'T-MVSRHPC595QM', at: new Date().toISOString(), set_sha256, map_hash, runtime_sha256: sha(readFileSync(manifest)),
      window: WINDOW, parity: { checked: queries.length, window_equal: queries.length, baseline_equal: queries.length },
      machine: { ...machine, at_end, idle_load: IDLE_LOAD, cores: cpus().length },
      environment: { cpu: cpus()[0].model, platform: platform(), release: release(), node: process.version, providerPolicy: 'confined' }, queries };
    writeFileSync(join(scratch, 'candidates.json'), JSON.stringify(result) + '\n');
    return result;
  } finally {
    worker.close(); scorer.close(); for (const s of searchers) s.close();
    for (const [k, v] of Object.entries(previous)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2).filter(a => a !== '--no-idle');
  if (args.length !== 4) throw new Error('usage: candidates.mjs [--no-idle] QUERIES_JSON FROZEN_DESIGN_MAP RUNTIME_MANIFEST SCRATCH');
  candidates(...args.map(p => resolve(p)), { idle: !process.argv.includes('--no-idle') })
    .then(r => console.error(`done: ${r.queries.length} windows, parity ${r.parity.window_equal}/${r.parity.checked}, load ${r.machine.at_start[0]} to ${r.machine.at_end[0]}`))
    .catch(e => { console.error(e); process.exitCode = 1; });
}
