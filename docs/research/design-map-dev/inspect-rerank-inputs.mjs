#!/usr/bin/env node
// Offline prerequisite inventory only. Does not run queries, load models or write inputs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream, readFileSync, readdirSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readMap, mapHash } from '../../../ops/design_map.mjs';
import { sha, validate } from './evaluate.mjs';

export const BGE_MODEL = 'BAAI/bge-reranker-v2-m3';
export const BGE_REVISION = '953dc6f6f85a1b2dbfca4c34a2796e7dde08d41e';
export const BGE_FILES = ['config.json', 'model.safetensors', 'sentencepiece.bpe.model',
  'special_tokens_map.json', 'tokenizer.json', 'tokenizer_config.json'];
const json = path => JSON.parse(readFileSync(path));
const source = name => new URL(name, import.meta.url);

// Stream the 2.27 GB weight file instead of allocating one giant Buffer.
async function inventory(file) {
  const hash = createHash('sha256'); let bytes = 0;
  for await (const chunk of createReadStream(file)) { hash.update(chunk); bytes += chunk.length; }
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

export function candidateGaps(availableCodes, originalCodes, rows) {
  const available = new Set(availableCodes);
  const missing = originalCodes.filter(code => !available.has(code)).sort();
  return { missing_original_codes: missing, affected_queries: rows.flatMap(q => {
    const absent = q.candidates.filter(code => !available.has(code));
    return absent.length ? [{ id: q.id, missing_candidates: absent }] : [];
  }) };
}

export async function inspectInputs(mapDir, manifest, snapshot) {
  assert.equal(basename(snapshot), BGE_REVISION, 'use the pinned Hub snapshot directory');
  const set = json(source('queries.json')), prior = json(source('results-rerank-inputs.json'));
  const original = json(source('results-fusion.json'));
  const policy = json(manifest);
  const runtime = async () => ({ manifest_sha256: sha(readFileSync(manifest)),
    prepared_models: Object.fromEntries(await Promise.all([
      ...Object.entries(policy.models).map(async ([model, value]) => [model, await tree(value.path)]),
      tree(policy.rerank.path).then(files => [policy.rerank.model, files]),
    ])) });
  const registered_before = await runtime();
  const map = readMap(mapDir), metadata = json(join(mapDir, 'map.json'));
  let validation_error = null;
  try { validate(map, metadata, set); } catch (error) { validation_error = error.message; }
  const files = Object.fromEntries(await Promise.all(BGE_FILES.map(async name => [name, await inventory(join(snapshot, name))])));
  assert.deepEqual(files['model.safetensors'], {
    bytes: 2271071852, sha256: 'd9e3e081faff1eefb84019509b2f5558fd74c1a05a2c7db22f74174fcedb5286',
  }, 'weights must match the pinned Hub revision');
  const registered_after = await runtime();
  assert.deepEqual(registered_after, registered_before, 'registered runtime changed');
  const vectors = await inventory(join(mapDir, 'index-vectors.f32'));
  const frozen_inputs_match = validation_error === null && vectors.sha256 === prior.inputs_before['index-vectors.f32'];
  return { task: 'RS-MVIX286BB6JA', inspected_at: new Date().toISOString(),
    measurement_run: false, frozen_inputs_match,
    expected: { map_hash: set.map_hash, candidate_count: set.candidate_count,
      vectors_sha256: prior.inputs_before['index-vectors.f32'] },
    available: { map_hash: mapHash(map.files), candidate_count: map.entries.length,
      validation_error, vectors,
      ...candidateGaps(map.entries.map(e => e.code), Object.keys(original.entry_domains), prior.arms[0].per_query) },
    downloaded_model: { model: BGE_MODEL, revision: BGE_REVISION,
      source: `https://huggingface.co/${BGE_MODEL}/tree/${BGE_REVISION}`, files },
    registered_before, registered_after,
    inspector_sha256: sha(readFileSync(fileURLToPath(import.meta.url))) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [mapDir, manifest, snapshot, ...extra] = process.argv.slice(2);
    if (!mapDir || !manifest || !snapshot || extra.length) throw new Error('usage: node inspect-rerank-inputs.mjs MAP_DIR RUNTIME_MANIFEST BGE_SNAPSHOT_DIR');
    const result = await inspectInputs(resolve(mapDir), resolve(manifest), resolve(snapshot));
    console.log(JSON.stringify(result, null, 2));
    if (!result.frozen_inputs_match) { console.error('Frozen inputs unavailable; no measurement was run.'); process.exitCode = 1; }
  } catch (error) { console.error(error); process.exitCode = 1; }
}
