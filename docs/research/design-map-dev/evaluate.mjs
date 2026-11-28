#!/usr/bin/env node
// Offline known-item development evaluation; entry files are never modified.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { readMap, mapHash, buildTermIndex, searchEntries, analyze } from '../../../ops/design_map.mjs';
import { commandHash, createCosineSearcher, reciprocalRankFusion } from '../../../ops/design_map_embeddings.mjs';
import { readEmbeddings } from '../../../ops/design_map_vectors.mjs';
import { createResidentEmbedder } from '../../../ops/design_map_resident.mjs';
import { createResidentReranker } from '../../../ops/design_map_rerank.mjs';

export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;
function unique(values, name) {
  if (!Array.isArray(values) || values.some(v => typeof v !== 'string' || !v.trim())) throw new Error(`${name}: nonempty strings required`);
  if (new Set(values).size !== values.length) throw new Error(`${name}: duplicate values`);
}
export function sample(entries, heldOut, seed, perDomain) {
  unique(heldOut, 'held-out');
  unique(entries.map(e => e.code), 'entry codes');
  if (typeof seed !== 'string' || !seed.trim() || !Number.isSafeInteger(perDomain) || perDomain < 1) throw new Error('seed and positive per_domain required');
  const held = new Set(heldOut), domains = [...new Set(entries.map(e => e.domain))].sort(order);
  return domains.flatMap(domain => {
    const eligible = entries.filter(e => e.domain === domain && !held.has(e.code));
    if (eligible.length < perDomain) throw new Error(`${domain}: too few non-held-out entries`);
    return eligible.map(e => ({ e, key: sha(`${seed}\n${domain}\n${e.code}`) }))
      .sort((a, b) => order(a.key, b.key) || order(a.e.code, b.e.code)).slice(0, perDomain).map(row => row.e);
  });
}
export function validate(map, meta, set) {
  if (map.faults.length) throw new Error(map.faults.join('\n'));
  const actual = mapHash(map.files);
  if (actual !== set.map_hash || meta.hash !== actual) throw new Error('map hash mismatch');
  unique(meta.held_out, 'held-out');
  if (sha(JSON.stringify([...meta.held_out].sort(order))) !== set.held_out_sha256) throw new Error('held-out split mismatch');
  const entries = new Map(map.entries.map(e => [e.code, e])), held = new Set(meta.held_out);
  if ([...held].some(code => !entries.has(code))) throw new Error('held-out code missing from map');
  if (set.candidate_count !== map.entries.length) throw new Error('candidate count mismatch');
  if (!Array.isArray(set.queries) || !set.queries.length) throw new Error('queries required');
  unique(set.queries.map(q => q.id), 'query ids'); unique(set.queries.map(q => q.target), 'targets');
  const files = new Map(map.files.map(f => [f.path, f.bytes]));
  for (const q of set.queries) {
    if (held.has(q.target)) throw new Error(`${q.id}: held-out target`);
    const e = entries.get(q.target);
    if (!e || q.domain !== e.domain || q.source !== e.path) throw new Error(`${q.id}: target/source mismatch`);
    if (sha(files.get(e.path)) !== q.source_sha256) throw new Error(`${q.id}: source hash mismatch`);
    if (typeof q.question !== 'string' || !q.question.trim()) throw new Error(`${q.id}: empty question`);
  }
  const expected = sample(map.entries, meta.held_out, set.seed, set.per_domain).map(e => e.code);
  if (JSON.stringify(expected) !== JSON.stringify(set.queries.map(q => q.target))) throw new Error('seeded sample mismatch');
}
export function metrics(rank) {
  if (rank !== null && (!Number.isSafeInteger(rank) || rank < 1)) throw new Error('rank must be a positive integer or null');
  return { hit1: Number(rank !== null && rank <= 1), hit5: Number(rank !== null && rank <= 5),
    hit10: Number(rank !== null && rank <= 10), rr: rank === null ? 0 : 1 / rank };
}
export function summarize(rows) {
  if (!rows.length) throw new Error('cannot summarize empty query set');
  const scores = rows.map(q => metrics(q.rank));
  return Object.fromEntries(['hit1', 'hit5', 'hit10', 'mrr'].map(key =>
    [key, scores.reduce((sum, s) => sum + s[key === 'mrr' ? 'rr' : key], 0) / rows.length]));
}
// Oracle chooses the better standalone leg for each query, including ranks beyond ten.
// It is not an ideal reordering of the union of candidates.
export function summarizeLegs(rows) {
  if (!rows.length) throw new Error('cannot summarize empty query set');
  const legs = Object.fromEntries(['bm25', 'dense', 'fused', 'reranked'].map(leg => [leg,
    summarize(rows.map(row => {
      if (!row.legs?.[leg]) throw new Error(`missing leg: ${leg}`);
      return row.legs[leg];
    }))]));
  legs.oracle = summarize(rows.map(row => {
    const ranks = [row.legs.bm25.rank, row.legs.dense.rank].filter(rank => rank !== null);
    return { rank: ranks.length ? Math.min(...ranks) : null };
  }));
  const fused_recall = Object.fromEntries([50, 100, 200].map(k => [`recall@${k}`,
    rows.filter(row => row.legs.fused.rank !== null && row.legs.fused.rank <= k).length / rows.length]));
  return { legs, fused_recall };
}
export function overlap(question, entry, phrases) {
  const query_terms = [...new Set(analyze(question, phrases))].sort(order);
  const shared = field => { const terms = new Set(analyze(field, phrases)); return query_terms.filter(term => terms.has(term)); };
  const title_terms = shared(entry.title), directive_terms = shared(entry.directive);
  const shared_terms = [...new Set([...title_terms, ...directive_terms])].sort(order);
  return { query_terms, title_terms, directive_terms, shared_terms, fraction: query_terms.length ? shared_terms.length / query_terms.length : 0 };
}
export function evaluate(entries, queries, ranker) {
  const index = buildTermIndex(entries), byCode = new Map(entries.map(e => [e.code, e]));
  const per_query = queries.map(q => {
    const ranking = ranker ? ranker(q.question) : searchEntries(entries, q.question, { index, max: Infinity }).map(e => e.code);
    unique(ranking, 'ranking');
    if (ranking.some(code => !byCode.has(code))) throw new Error('ranking contains unknown entry');
    const at = ranking.indexOf(q.target), rank = at < 0 ? null : at + 1;
    return { id: q.id, target: q.target, domain: q.domain, rank, returned_count: ranking.length, top10: ranking.slice(0, 10),
      ...metrics(rank), overlap: overlap(q.question, byCode.get(q.target), index.phrases) };
  });
  const fraction = predicate => per_query.filter(predicate).length / per_query.length;
  return { candidate_count: entries.length, query_count: queries.length, overall: summarize(per_query),
    by_domain: Object.fromEntries([...new Set(queries.map(q => q.domain))].sort(order).map(domain => {
      const rows = per_query.filter(q => q.domain === domain);
      return [domain, { queries: rows.length, ...summarize(rows) }];
    })),
    overlap: { any_title: fraction(q => q.overlap.title_terms.length), any_directive: fraction(q => q.overlap.directive_terms.length),
      any_title_or_directive: fraction(q => q.overlap.shared_terms.length),
      mean_query_term_fraction: per_query.reduce((n, q) => n + q.overlap.fraction, 0) / per_query.length }, per_query };
}
export function run(dir, { queriesFile = new URL('queries.json', import.meta.url), hybrid = false, searchProcess = spawnSync } = {}) {
  const bytes = readFileSync(queriesFile), set = JSON.parse(bytes), map = readMap(dir);
  const meta = JSON.parse(readFileSync(join(dir, 'map.json')));
  validate(map, meta, set);
  const rankerFile = new URL('../../../ops/design_map.mjs', import.meta.url);
  const ranker = hybrid ? question => {
    const child = searchProcess(process.execPath, [fileURLToPath(rankerFile), 'search', question, '--dir', dir,
      '--hybrid', '--max', String(map.entries.length), '--json'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (child.error || child.status !== 0) throw new Error(`hybrid search failed: ${child.error?.message ?? child.stderr.trim()}`);
    // Production warns on a successful BM25 fallback: never label that as hybrid.
    if (child.stderr?.trim()) throw new Error(`unverified hybrid search: ${child.stderr.trim()}`);
    return JSON.parse(child.stdout).map(e => e.code);
  } : undefined;
  return { retriever: hybrid ? 'hybrid' : 'bm25', map_hash: set.map_hash, queries_sha256: sha(bytes),
    ranker_sha256: sha(readFileSync(rankerFile)), evaluator_sha256: sha(readFileSync(fileURLToPath(import.meta.url))),
    candidate_scope: 'all_entries', ...evaluate(map.entries, set.queries, ranker) };
}
export async function runLegs(dir, { queriesFile = new URL('queries.json', import.meta.url), embedCommand, rerankCommand,
  rerankModel = 'cross-encoder/ms-marco-MiniLM-L-6-v2', rerankK = 50, environment = process.env } = {}) {
  if (![embedCommand, rerankCommand, rerankModel].every(value => typeof value === 'string' && value.trim() && !value.includes('\0')))
    throw new Error('leg report requires embedding/rerank commands and a rerank model');
  if (!Number.isSafeInteger(rerankK) || rerankK < 1) throw new Error('rerank k must be a positive integer');
  const bytes = readFileSync(queriesFile), set = JSON.parse(bytes), map = readMap(dir);
  validate(map, JSON.parse(readFileSync(join(dir, 'map.json'))), set);
  const indexBytes = readFileSync(join(dir, 'index-embeddings.json')), metadata = JSON.parse(indexBytes);
  const prefixes = { queryPrefix: metadata.query_prefix ?? '', passagePrefix: metadata.passage_prefix ?? '' };
  const saved = readEmbeddings(dir, metadata, map.entries, set.map_hash, prefixes);
  if (saved.command_hash !== commandHash(embedCommand)) throw new Error('embedding command changed; use the indexing command');
  const index = buildTermIndex(map.entries), semantic = createCosineSearcher(map.entries, saved.vectors, saved.dimension);
  const env = Object.fromEntries(Object.entries(environment).filter(([key]) => !key.startsWith('ORBIT_')));
  const worker = createResidentEmbedder({ command: embedCommand, model: saved.model, env });
  const reranker = createResidentReranker({ command: rerankCommand, model: rerankModel, k: rerankK, env });
  const live = hits => hits.filter(entry => entry.status !== 'deprecated');
  const evidence = (hits, target) => {
    const codes = hits.map(entry => entry.code), at = codes.indexOf(target);
    return { rank: at < 0 ? null : at + 1, returned_count: codes.length, top10: codes.slice(0, 10) };
  };
  try {
    const per_query = [];
    for (const q of set.queries) {
      const bm25 = searchEntries(map.entries, q.question, { index, max: Infinity });
      const dense = semantic(await worker.embed(prefixes.queryPrefix + q.question));
      // Match production: fuse full rankings, filter retired entries, rerank only the prefix.
      const fused = live(reciprocalRankFusion([bm25, dense], map.entries.length));
      const reranked = await reranker.rank(q.question, fused);
      per_query.push({ id: q.id, target: q.target, domain: q.domain,
        legs: Object.fromEntries(Object.entries({ bm25: live(bm25), dense: live(dense), fused, reranked })
          .map(([leg, hits]) => [leg, evidence(hits, q.target)])),
        fused_top200: fused.slice(0, 200).map(entry => entry.code) });
    }
    const paths = ['ops/design_map.mjs', 'ops/design_map_embeddings.mjs', 'ops/design_map_vectors.mjs',
      'ops/design_map_resident.mjs', 'ops/design_map_rerank.mjs', 'ops/design_map_embed.py', 'ops/design_map_rerank.py',
      'docs/research/design-map-dev/evaluate.mjs'];
    return { retriever: 'per-leg', model: saved.model, ...prefixes, reranker: { model: rerankModel, k: rerankK },
      map_hash: set.map_hash, queries_sha256: sha(bytes), index_sha256: sha(indexBytes),
      ...(metadata.version === 2 ? { vectors_sha256: sha(readFileSync(join(dir, 'index-vectors.f32'))) } : {}),
      candidate_scope: 'all_entries', candidate_count: map.entries.length, query_count: per_query.length,
      oracle_rule: 'minimum non-null BM25/dense target rank per query; null when both miss',
      ...summarizeLegs(per_query), per_query,
      digests: Object.fromEntries(paths.map(path => [path, sha(readFileSync(new URL('../../../' + path, import.meta.url)))])),
      measured_at: new Date().toISOString() };
  } finally { worker.close(); reranker.close(); }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [dir, ...args] = process.argv.slice(2), options = {};
    if (!dir || dir.startsWith('--')) throw new Error('usage: node evaluate.mjs MAP_DIR [--queries FILE] [--hybrid | --legs --embed-command COMMAND --rerank-command COMMAND [--rerank-model MODEL] [--rerank-k K]]');
    const valueOptions = { '--queries': 'queriesFile', '--embed-command': 'embedCommand', '--rerank-command': 'rerankCommand',
      '--rerank-model': 'rerankModel', '--rerank-k': 'rerankK' };
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '--hybrid' && !options.hybrid) options.hybrid = true;
      else if (args[i] === '--legs' && !options.legs) options.legs = true;
      else if (valueOptions[args[i]] && args[i + 1] && !args[i + 1].startsWith('--') && options[valueOptions[args[i]]] === undefined) {
        const key = valueOptions[args[i]]; options[key] = key === 'rerankK' ? Number(args[++i]) : args[++i];
      }
      else throw new Error(`unknown or incomplete option: ${args[i]}`);
    }
    if (options.legs && options.hybrid) throw new Error('--legs and --hybrid are separate modes');
    if (!options.legs && ['embedCommand', 'rerankCommand', 'rerankModel', 'rerankK'].some(key => options[key] !== undefined))
      throw new Error('provider options require --legs');
    process.stdout.write(JSON.stringify(options.legs ? await runLegs(resolve(dir), options) : run(resolve(dir), options), null, 2) + '\n');
  } catch (error) { console.error(`design-map-dev: ${error.message}`); process.exitCode = 1; }
}
