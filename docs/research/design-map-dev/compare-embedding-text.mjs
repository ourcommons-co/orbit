#!/usr/bin/env node
// Research-only passage ablation. Original entries, indexes and runtime stay read-only.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cpus, platform, release } from 'node:os';
import { performance } from 'node:perf_hooks';
import { readMap, mapHash, buildTermIndex, searchEntries } from '../../../ops/design_map.mjs';
import { commandHash, embeddingText, embedTexts, validateVectors, reciprocalRankFusion } from '../../../ops/design_map_embeddings.mjs';
import { readEmbeddings } from '../../../ops/design_map_vectors.mjs';
import { createResidentEmbedder } from '../../../ops/design_map_resident.mjs';
import { sha, validate, summarize } from './evaluate.mjs';

const ARMS = ['baseline', 'richer', 'fields'];
const FIELDS = ['problem', 'applies_when', 'does_not_apply_when', 'anti_pattern', 'rationale', 'check', 'title+directive'];
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const percentile = (values, p) => [...values].sort((a, b) => a - b)[Math.ceil(values.length * p) - 1];
export function representationTexts(entry, arm) {
  if (arm === 'baseline') return [{ field: arm, text: embeddingText(entry) }];
  if (arm === 'richer') return [{ field: arm, text: [embeddingText(entry), entry.rationale ?? '', entry.check ?? ''].join('\n') }];
  if (arm !== 'fields') throw new Error(`unknown embedding-text arm: ${arm}`);
  return FIELDS.map(field => ({ field, text: field === 'title+directive'
    ? [entry.title, entry.directive].join('\n') : entry[field] ?? '' })).filter(row => row.text.trim());
}
export function createMaxSearcher(entries, representations, vectors, dimension) {
  validateVectors(vectors, representations.length, dimension);
  const counts = new Array(entries.length).fill(0);
  for (const rep of representations) {
    if (!Number.isSafeInteger(rep.entry) || rep.entry < 0 || rep.entry >= entries.length) throw new Error('invalid representation entry');
    counts[rep.entry]++;
  }
  if (counts.some(count => !count)) throw new Error('every entry requires a representation');
  const units = vectors.map(row => { const norm = Math.hypot(...row); return Float32Array.from(row, value => value / norm); });
  return query => {
    validateVectors([query], 1, dimension);
    const norm = Math.hypot(...query), unit = query.map(value => value / norm);
    const scores = new Float64Array(entries.length).fill(-Infinity);
    for (let i = 0; i < units.length; i++) {
      const row = units[i]; let score = 0;
      for (let j = 0; j < dimension; j++) score += row[j] * unit[j];
      const id = representations[i].entry;
      if (score > scores[id]) scores[id] = score;
    }
    return entries.map((entry, i) => ({ code: entry.code, score: scores[i] }))
      .sort((a, b) => b.score - a.score || order(a.code, b.code));
  };
}
export function chooseEmbeddingText(rows) {
  const baseline = rows.find(row => row.arm === 'baseline');
  if (!baseline) throw new Error('baseline required');
  return rows.filter(row => row.arm !== 'baseline' && row.fused.hit10 >= baseline.fused.hit10 + .03 && row.latency_ms.p95 < 200)
    .sort((a, b) => b.fused.hit10 - a.fused.hit10 || ARMS.indexOf(a.arm) - ARMS.indexOf(b.arm))[0]?.arm ?? 'baseline';
}
function evidence(hits, target) {
  const codes = hits.map(row => row.code), at = codes.indexOf(target);
  return { rank: at < 0 ? null : at + 1, returned_count: codes.length, top10: codes.slice(0, 10) };
}
function scratchIndex(scratch, arm, entries, representations, vectors, identity) {
  const dimension = vectors[0].length, binary = Buffer.alloc(vectors.length * dimension * 4);
  let offset = 0;
  for (const row of vectors) for (const value of row) { binary.writeFloatLE(value, offset); offset += 4; }
  const metadata = { version: 1, ...identity, dimension, vector_bytes: binary.length, vectors_sha256: sha(binary),
    representations: representations.map(rep => ({ code: entries[rep.entry].code, field: rep.field })) };
  const manifest = Buffer.from(JSON.stringify(metadata) + '\n');
  writeFileSync(join(scratch, `${arm}.f32`), binary);
  writeFileSync(join(scratch, `${arm}.json`), manifest);
  return { vector_count: vectors.length, vector_bytes: binary.length, manifest_bytes: manifest.length,
    bytes: binary.length + manifest.length, vectors_sha256: metadata.vectors_sha256, manifest_sha256: sha(manifest) };
}
export async function runEmbeddingText(dir, command, scratch) {
  // A scratch index must neither replace nor be nested in the source map.
  const nested = (a, b) => { const path = relative(a, b); return !path || !path.startsWith('..') && !path.startsWith('/'); };
  if (nested(dir, scratch) || nested(scratch, dir)) throw new Error('scratch and frozen map must be separate directories');
  const bytes = readFileSync(new URL('queries.json', import.meta.url)), set = JSON.parse(bytes), map = readMap(dir);
  validate(map, JSON.parse(readFileSync(join(dir, 'map.json'))), set);
  const metadata = JSON.parse(readFileSync(join(dir, 'index-embeddings.json')));
  const prefixes = { queryPrefix: metadata.query_prefix ?? '', passagePrefix: metadata.passage_prefix ?? '' };
  const saved = readEmbeddings(dir, metadata, map.entries, set.map_hash, prefixes);
  if (saved.model !== 'intfloat/e5-base-v2' || saved.command_hash !== commandHash(command))
    throw new Error('embedding model/command differs from frozen E5 index');
  const snapshot = () => ({ map_hash: mapHash(readMap(dir).files), map_metadata: sha(readFileSync(join(dir, 'map.json'))),
    index: sha(readFileSync(join(dir, 'index-embeddings.json'))),
    ...(metadata.version === 2 ? { vectors: sha(readFileSync(join(dir, 'index-vectors.f32'))) } : {}) });
  const inputs_before = snapshot(), lexicalIndex = buildTermIndex(map.entries), arms = [];
  const prior = JSON.parse(readFileSync(new URL('results-legs.json', import.meta.url)));
  const env = { ...process.env, PYTHONDONTWRITEBYTECODE: '1', HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1',
    OMP_NUM_THREADS: '1', OPENBLAS_NUM_THREADS: '1' };
  const options = { model: saved.model, command, ...prefixes, env };
  mkdirSync(scratch, { recursive: true });
  for (const arm of ARMS) {
    const representations = map.entries.flatMap((entry, i) => representationTexts(entry, arm).map(row => ({ entry: i, ...row })));
    let vectors;
    const begin = performance.now();
    if (arm === 'baseline') vectors = saved.vectors;
    else {
      vectors = [];
      for (let i = 0; i < representations.length; i += 2048) {
        console.error(`${arm}: encoding ${i + 1}–${Math.min(i + 2048, representations.length)}/${representations.length}`);
        vectors.push(...embedTexts(representations.slice(i, i + 2048).map(row => prefixes.passagePrefix + row.text), options)
          .map(row => Float32Array.from(row)));
      }
    }
    const embed_seconds = (performance.now() - begin) / 1000;
    const index = scratchIndex(scratch, arm, map.entries, representations, vectors,
      { map_hash: set.map_hash, model: saved.model, command_hash: saved.command_hash, ...prefixes });
    const semantic = createMaxSearcher(map.entries, representations, vectors, saved.dimension);
    const worker = createResidentEmbedder(options), per_query = [];
    try {
      await worker.embed(prefixes.queryPrefix + set.queries[0].question);
      for (const q of set.queries) {
        const start = performance.now(), vector = await worker.embed(prefixes.queryPrefix + q.question);
        const bm25 = searchEntries(map.entries, q.question, { index: lexicalIndex, max: Infinity });
        const denseStart = performance.now(), dense = semantic(vector), dense_latency_ms = performance.now() - denseStart;
        const fused = reciprocalRankFusion([bm25, dense], map.entries.length), latency_ms = performance.now() - start;
        per_query.push({ id: q.id, target: q.target, domain: q.domain,
          dense: evidence(dense, q.target), fused: evidence(fused, q.target), latency_ms, dense_latency_ms });
      }
    } finally { worker.close(); }
    if (arm === 'baseline') for (const leg of ['dense', 'fused']) assert.deepEqual(per_query.map(q => q[leg]),
      prior.per_query.map(q => q.legs[leg]), `baseline ${leg} differs from prior per-leg report`);
    const baseline = arms[0]?.per_query ?? per_query;
    const transitions = predicate => Object.fromEntries(['dense', 'fused'].map(leg => [leg,
      per_query.filter((q, i) => predicate(baseline[i][leg].rank, q[leg].rank)).map(q => q.id)]));
    const row = { arm, index, embed_seconds,
      omitted_fields: arm === 'fields' ? Object.fromEntries(FIELDS.map(field => [field,
        map.entries.length - representations.filter(rep => rep.field === field).length])) : {},
      dense: summarize(per_query.map(q => q.dense)), fused: summarize(per_query.map(q => q.fused)),
      recovered: transitions((b, a) => b > 10 && a <= 10), lost: transitions((b, a) => b <= 10 && a > 10),
      ...Object.fromEntries(['latency_ms', 'dense_latency_ms'].map(key => [key,
        { p50: percentile(per_query.map(q => q[key]), .5), p95: percentile(per_query.map(q => q[key]), .95) }])), per_query };
    arms.push(row);
    // Keep completed evidence in ignored scratch if a later arm cannot finish.
    writeFileSync(join(scratch, `${arm}-results.json`), JSON.stringify(row, null, 2) + '\n');
    console.error(`${arm}: ${JSON.stringify({ dense: row.dense, fused: row.fused, p95: row.latency_ms.p95 })}`);
  }
  const inputs_after = snapshot();
  assert.deepEqual(inputs_after, inputs_before, 'read-only input changed during measurement');
  const paths = ['docs/research/design-map-dev/compare-embedding-text.mjs', 'docs/research/design-map-dev/evaluate.mjs',
    'ops/design_map.mjs', 'ops/design_map_embeddings.mjs', 'ops/design_map_vectors.mjs', 'ops/design_map_resident.mjs',
    'ops/design_map_embed.py', 'ops/design_map_provider.mjs'];
  return { map_hash: set.map_hash, queries_sha256: sha(bytes), query_count: set.queries.length,
    candidate_count: map.entries.length, candidate_scope: 'all_entries', model: saved.model, command_hash: saved.command_hash,
    ...prefixes, dimension: saved.dimension, inputs_before, inputs_after, selected: chooseEmbeddingText(arms), arms,
    digests: Object.fromEntries(paths.map(path => [path, sha(readFileSync(new URL('../../../' + path, import.meta.url)))])),
    environment: { cpu: cpus()[0].model, logical_cpus: cpus().length, platform: platform(), release: release(),
      node: process.version, OMP_NUM_THREADS: env.OMP_NUM_THREADS, OPENBLAS_NUM_THREADS: env.OPENBLAS_NUM_THREADS },
    measured_at: new Date().toISOString() };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [dir, command, scratch, ...extra] = process.argv.slice(2);
    if (!dir || !command || !scratch || extra.length) throw new Error('usage: node compare-embedding-text.mjs FROZEN_MAP_DIR EMBED_COMMAND SCRATCH_DIR');
    console.log(JSON.stringify(await runEmbeddingText(resolve(dir), command, resolve(scratch)), null, 2));
  } catch (error) { console.error(error); process.exitCode = 1; }
}
