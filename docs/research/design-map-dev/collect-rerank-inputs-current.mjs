#!/usr/bin/env node
// Offline postflight for an interrupted run. Never starts a provider or changes inputs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { cpus, platform, release } from 'node:os';
import { fileURLToPath } from 'node:url';
import { readMap, mapHash } from '../../../ops/design_map.mjs';
import { commandHash } from '../../../ops/design_map_embeddings.mjs';
import { sha } from './evaluate.mjs';
import { inputRequest, chooseInput } from './compare-rerank-inputs.mjs';
import { currentQueries } from './compare-rerank-inputs-current.mjs';
import { BGE_MODEL, BGE_REVISION } from './inspect-rerank-inputs.mjs';

const source = name => new URL(name, import.meta.url);
const json = path => JSON.parse(readFileSync(path));
async function inventory(path) {
  const hash = createHash('sha256'); let bytes = 0;
  for await (const chunk of createReadStream(path)) { hash.update(chunk); bytes += chunk.length; }
  return { bytes, sha256: hash.digest('hex') };
}
async function tree(dir) {
  const files = {};
  for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (e.isDirectory()) for (const [name, value] of Object.entries(await tree(join(dir, e.name)))) files[e.name + '/' + name] = value;
    else files[e.name] = await inventory(join(dir, e.name));
  }
  return files;
}

export async function collectCurrent(dir, manifest, bge, scratch, errorFile, rerankCommand) {
  assert.equal(basename(bge), BGE_REVISION);
  const registeredBytes = readFileSync(source('rerank-inputs-current-registration.json')), registered = JSON.parse(registeredBytes);
  const queryBytes = readFileSync(source('rerank-inputs-current-queries.json')), set = JSON.parse(queryBytes);
  const attempt = json(join(scratch, 'attempt.json')), policy = json(manifest);
  const map = readMap(dir), meta = json(join(dir, 'map.json'));
  assert.deepEqual(currentQueries(map, meta, json(source('queries.json'))), { queries: set.queries, excluded: set.excluded });
  const inputs = { entries: mapHash(map.files) };
  for (const name of Object.keys(registered.inputs).filter(name => name !== 'entries')) inputs[name] = (await inventory(join(dir, name))).sha256;
  const models = Object.fromEntries(await Promise.all([
    ...Object.entries(policy.models).map(async ([id, model]) => [id, await tree(model.path)]),
    tree(policy.rerank.path).then(files => [policy.rerank.model, files]), tree(bge).then(files => [BGE_MODEL, files]),
  ]));
  const after = { inputs, models, manifest_sha256: sha(readFileSync(manifest)) };
  assert.deepEqual(attempt.before, { inputs: registered.inputs, models: registered.models, manifest_sha256: registered.manifest_sha256 });
  assert.deepEqual(after, attempt.before, 'read-only inputs changed after interrupted run');
  const armIds = ['none', 'current-stub', 'current-full'];
  const arms = armIds.map(id => json(join(scratch, id + '.json')));
  for (const [i, arm] of arms.entries()) {
    assert.equal(arm.id, armIds[i]);
    assert.deepEqual(arm.per_query.map(q => [q.id, q.target]), set.queries.map(q => [q.id, q.target]));
    arm.per_query.forEach((q, j) => assert.deepEqual(q.fused, arms[0].per_query[j].fused));
  }
  const errorBytes = readFileSync(errorFile), rawError = errorBytes.toString('utf8').trim();
  const diagnostic = rawError.replaceAll(bge, '<approved BGE snapshot>');
  assert.equal(diagnostic, 'Error no file named model.safetensors, or pytorch_model.bin, found in directory <approved BGE snapshot>.');
  const candidatePassages = {}, byCode = new Map(map.entries.map(e => [e.code, e]));
  for (const row of arms[0].per_query) for (const code of row.candidates) {
    const e = byCode.get(code); assert.ok(e);
    candidatePassages[code] = Object.fromEntries(['stub', 'full'].map(representation =>
      [representation, sha(inputRequest('', [e], representation, policy.rerank.model).texts[0])]));
  }
  const paths = ['docs/research/design-map-dev/compare-rerank-inputs-current.mjs', 'docs/research/design-map-dev/collect-rerank-inputs-current.mjs',
    'docs/research/design-map-dev/compare-rerank-inputs.mjs', 'docs/research/design-map-dev/inspect-rerank-inputs.mjs',
    'docs/research/design-map-dev/evaluate.mjs', 'docs/research/design-map-dev/compare-models.mjs',
    'ops/design_map.mjs', 'ops/design_map_embeddings.mjs', 'ops/design_map_vectors.mjs', 'ops/design_map_resident.mjs',
    'ops/design_map_rerank.mjs', 'ops/design_map_embed.py', 'ops/design_map_rerank.py', 'ops/design_map_confined.mjs'];
  return { map_hash: registered.map_hash, candidate_count: map.entries.length, query_count: set.queries.length,
    queries_sha256: sha(queryBytes), registration_sha256: sha(registeredBytes), preregistration_commit: attempt.preregCommit,
    protocol_sha256: attempt.protocol_sha256, command_hash: json(join(dir, 'index-embeddings.json')).command_hash,
    rerank_command_hash: commandHash(rerankCommand), before: attempt.before, after, candidate_passage_sha256: candidatePassages,
    fused_recall: Object.fromEntries([50, 100, 200].map(k => [`recall@${k}`, arms[0].per_query.filter(q => q.rank !== null && q.rank <= k).length / set.queries.length])),
    arms, complete: false, selected: null, provisional_choice: chooseInput(arms),
    unavailable: [{ model: BGE_MODEL, phase: 'first warmup request', measured_queries: 0, diagnostic,
      diagnostic_path_normalization: 'Machine-local snapshot directory replaced by <approved BGE snapshot>; all other diagnostic text retained.',
      raw_diagnostic_sha256: sha(errorBytes), runtime_changed: false, confinement_bypass: false }],
    digests: Object.fromEntries(paths.map(path => [path, sha(readFileSync(new URL('../../../' + path, import.meta.url)))])),
    environment: { cpu: cpus()[0].model, logical_cpus: cpus().length, platform: platform(), release: release(), node: process.version,
      providerPolicy: 'confined', threads: 1, OMP_NUM_THREADS: '1', OPENBLAS_NUM_THREADS: '1', timeout_ms: 300_000 },
    started_at: attempt.started_at, measured_at: statSync(join(scratch, 'current-full.json')).mtime.toISOString(),
    collected_at: new Date().toISOString(), recovery: 'Completed arm files collected after BGE warmup failed; no provider launched by collector.' };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [dir, manifest, bge, scratch, errorFile, rerank, ...extra] = process.argv.slice(2);
    if (!dir || !manifest || !bge || !scratch || !errorFile || !rerank || extra.length) throw new Error('usage: node collect-rerank-inputs-current.mjs MAP_DIR RUNTIME_MANIFEST BGE_SNAPSHOT_DIR SCRATCH_DIR LOADER_DIAGNOSTIC_FILE RERANK_COMMAND');
    console.log(JSON.stringify(await collectCurrent(resolve(dir), resolve(manifest), resolve(bge), resolve(scratch), resolve(errorFile), rerank), null, 2));
  } catch (error) { console.error(error); process.exitCode = 1; }
}
