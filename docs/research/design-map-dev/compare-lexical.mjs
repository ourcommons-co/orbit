#!/usr/bin/env node
// Research-only lexical ablations; source entries and runtime indexes stay read-only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze, readMap, mapHash } from '../../../ops/design_map.mjs';
import { projectDetailTexts } from '../../../ops/design_map_project.mjs';
import { commandHash, embedTexts, createCosineSearcher, reciprocalRankFusion } from '../../../ops/design_map_embeddings.mjs';
import { readEmbeddings } from '../../../ops/design_map_vectors.mjs';
import { sha, validate, summarize } from './evaluate.mjs';

export const ARMS = ['baseline', 'long-0.5', 'long-0.75', 'long-1', 'identifiers', 'shingles', 'unigrams'];
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const longFields = ['rationale', 'problem', 'applies_when', 'does_not_apply_when', 'trade_off', 'check', 'anti_pattern'];
function fields(entry, arm) {
  const base = [[entry.title, 2], [entry.directive, 2], ...entry.tags.map(tag => [tag, 1]),
    [entry.domain, 1], ...projectDetailTexts(entry).map(text => [text, 1])];
  if (arm.startsWith('long-')) base.push(...longFields.map(key => [entry[key] ?? '', 1]),
    ...(entry.citations ?? []).map(c => [c.section ?? '', 1]));
  if (arm === 'identifiers') base.push([entry.code, 1], [entry.kind ?? '', 1],
    ...(entry.citations ?? []).flatMap(c => [[c.book, 1], [String(c.chapter), 1]]));
  return base;
}
function terms(value, phrases, arm) {
  if (arm === 'unigrams') return analyze(value);
  if (arm !== 'shingles') return analyze(value, phrases);
  const words = analyze(value), result = [...words];
  for (let i = 0; i + 1 < words.length; i++) {
    const pair = `${words[i]} ${words[i + 1]}`;
    if (phrases.has(pair)) result.push(pair);
  }
  return result;
}
export function buildLexicalIndex(entries, arm) {
  if (!ARMS.includes(arm)) throw new Error(`unknown lexical arm: ${arm}`);
  const counts = new Map();
  for (const entry of entries) {
    const seen = new Set();
    for (const [value] of fields(entry, arm)) {
      const tokens = analyze(value);
      for (let i = 0; i + 1 < tokens.length; i++) seen.add(`${tokens[i]} ${tokens[i + 1]}`);
    }
    for (const pair of seen) counts.set(pair, (counts.get(pair) ?? 0) + 1);
  }
  const phrases = new Set([...counts].filter(([, n]) => n >= 3).map(([pair]) => pair));
  const postings = new Map(), lengths = [];
  entries.forEach((entry, id) => {
    const frequencies = new Map(); let length = 0;
    for (const [value, weight] of fields(entry, arm)) for (const term of terms(value, phrases, arm)) {
      frequencies.set(term, (frequencies.get(term) ?? 0) + weight); length += weight;
    }
    lengths.push(length);
    for (const [term, frequency] of frequencies) {
      if (!postings.has(term)) postings.set(term, []);
      postings.get(term).push([id, frequency]);
    }
  });
  return { arm, b: arm.startsWith('long-') ? Number(arm.slice(5)) : .75, phrases, postings, lengths,
    average_length: entries.length ? lengths.reduce((a, b) => a + b, 0) / entries.length : 0 };
}
function exactFirst(hits, entries, query, arm) {
  if (arm !== 'identifiers') return hits;
  const exact = entries.find(e => e.code.toLowerCase() === query.trim().toLowerCase());
  return exact ? [exact, ...hits.filter(e => e.code !== exact.code)] : hits;
}
export function lexicalSearch(entries, query, index) {
  const scores = new Map(), n = entries.length;
  for (const term of new Set(terms(query, index.phrases, index.arm))) {
    const posting = index.postings.get(term) ?? [];
    const idf = Math.log(1 + (n - posting.length + .5) / (posting.length + .5));
    for (const [id, tf] of posting) {
      const norm = 1.2 * (1 - index.b + index.b * index.lengths[id] / index.average_length);
      scores.set(id, (scores.get(id) ?? 0) + idf * tf * (1.2 + 1) / (tf + norm));
    }
  }
  const hits = [...scores].map(([id, score]) => ({ ...entries[id], score }))
    .sort((a, b) => b.score - a.score || order(a.code, b.code));
  return exactFirst(hits, entries, query, index.arm);
}
export function fuseLexical(lexical, dense, entries, query, arm) {
  return exactFirst(reciprocalRankFusion([lexical, dense], entries.length), entries, query, arm);
}
export function chooseLexical(rows) {
  const baseline = rows.find(row => row.arm === 'baseline');
  if (!baseline) throw new Error('baseline required');
  return rows.filter(row => row.bm25.hit10 >= baseline.bm25.hit10)
    .sort((a, b) => b.fused.hit10 - a.fused.hit10 || ARMS.indexOf(a.arm) - ARMS.indexOf(b.arm))[0].arm;
}
function evidence(hits, target) {
  const codes = hits.map(e => e.code), at = codes.indexOf(target);
  return { rank: at < 0 ? null : at + 1, returned_count: codes.length, top10: codes.slice(0, 10) };
}
export function runLexical(dir, embedCommand) {
  const queriesFile = new URL('queries.json', import.meta.url), knownFile = new URL('lexical-known-items.json', import.meta.url);
  const bytes = readFileSync(queriesFile), set = JSON.parse(bytes), knownBytes = readFileSync(knownFile);
  const known = JSON.parse(knownBytes).items, map = readMap(dir), metaBytes = readFileSync(join(dir, 'map.json'));
  validate(map, JSON.parse(metaBytes), set);
  const indexBytes = readFileSync(join(dir, 'index-embeddings.json')), metadata = JSON.parse(indexBytes);
  const prefixes = { queryPrefix: metadata.query_prefix ?? '', passagePrefix: metadata.passage_prefix ?? '' };
  const saved = readEmbeddings(dir, metadata, map.entries, set.map_hash, prefixes);
  if (saved.model !== 'intfloat/e5-base-v2' || saved.command_hash !== commandHash(embedCommand))
    throw new Error('embedding model/command identity differs from the frozen E5 index');
  const snapshot = () => ({ map_hash: mapHash(readMap(dir).files), map_metadata: sha(readFileSync(join(dir, 'map.json'))),
    index: sha(readFileSync(join(dir, 'index-embeddings.json'))),
    ...(metadata.version === 2 ? { vectors: sha(readFileSync(join(dir, 'index-vectors.f32'))) } : {}) });
  const inputs_before = snapshot(), byCode = new Map(map.entries.map(e => [e.code, e]));
  for (const q of known) {
    const entry = byCode.get(q.target);
    if (!entry || !entry.citations.some(c => c.book === q.book && c.chapter === q.chapter))
      throw new Error(`known-item metadata mismatch: ${q.id}`);
  }
  const all = [...set.queries, ...known];
  console.error(`Encoding ${all.length} fixed queries with the configured offline runtime`);
  const env = { ...process.env, PYTHONDONTWRITEBYTECODE: '1', HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1' };
  const queryVectors = embedTexts(all.map(q => prefixes.queryPrefix + q.question),
    { command: embedCommand, model: saved.model, ...prefixes, env });
  const semantic = createCosineSearcher(map.entries, saved.vectors, saved.dimension);
  const dense = queryVectors.map(vector => semantic(vector).map(({ code }) => ({ code })));
  const arms = ARMS.map(arm => {
    console.error(`Measuring ${arm}`);
    const index = buildLexicalIndex(map.entries, arm);
    const results = all.map((q, i) => {
      const bm25 = lexicalSearch(map.entries, q.question, index);
      const fused = fuseLexical(bm25, dense[i], map.entries, q.question, arm);
      return { id: q.id, target: q.target, domain: q.domain,
        bm25: evidence(bm25, q.target), fused: evidence(fused, q.target) };
    });
    const per_query = results.slice(0, set.queries.length);
    const known_items = results.slice(set.queries.length).map((q, i) => ({ ...q, kind: known[i].kind,
      citation_family_hit10: Object.fromEntries(['bm25', 'fused'].map(leg => [leg,
        q[leg].top10.some(code => byCode.get(code).citations.some(c => c.book === known[i].book &&
          (known[i].kind !== 'chapter' || c.chapter === known[i].chapter)))])) }));
    return { arm, b: index.b, bm25: summarize(per_query.map(q => q.bm25)),
      fused: summarize(per_query.map(q => q.fused)), per_query, known_items };
  });
  const inputs_after = snapshot();
  assert.deepEqual(inputs_after, inputs_before, 'read-only input changed during measurement');
  const prior = JSON.parse(readFileSync(new URL('results-legs.json', import.meta.url)));
  for (const leg of ['bm25', 'fused']) assert.deepEqual(arms[0].per_query.map(q => q[leg]),
    prior.per_query.map(q => q.legs[leg]), `baseline ${leg} differs from prior per-leg report`);
  return { map_hash: set.map_hash, queries_sha256: sha(bytes), known_items_sha256: sha(knownBytes),
    query_count: set.queries.length, candidate_count: map.entries.length, candidate_scope: 'all_entries',
    model: saved.model, command_hash: saved.command_hash, ...prefixes, inputs_before, inputs_after,
    digests: Object.fromEntries(['docs/research/design-map-dev/compare-lexical.mjs', 'docs/research/design-map-dev/evaluate.mjs',
      'ops/design_map.mjs', 'ops/design_map_embeddings.mjs', 'ops/design_map_embed.py', 'ops/design_map_vectors.mjs']
      .map(path => [path, sha(readFileSync(new URL('../../../' + path, import.meta.url)))])),
    selected: chooseLexical(arms), arms, measured_at: new Date().toISOString() };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [dir, command, ...extra] = process.argv.slice(2);
    if (!dir || !command || extra.length) throw new Error('usage: node compare-lexical.mjs FROZEN_MAP_DIR EMBED_COMMAND');
    console.log(JSON.stringify(runLexical(resolve(dir), command), null, 2));
  } catch (error) { console.error(error); process.exitCode = 1; }
}
