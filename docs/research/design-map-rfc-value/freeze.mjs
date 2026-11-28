// Writes only the explicitly requested research artifact; all corpus/source inputs are read-only.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readMap, mapHash } from '../../../ops/design_map.mjs';
import { questions, seed, sha } from './evaluate.mjs';

export function snapshot(mapDirs, sourceDir) {
  const maps = Object.fromEntries(Object.entries(mapDirs).map(([name, dir]) => [name, {
    entries: mapHash(readMap(dir).files), ...Object.fromEntries(
      ['map.json', 'index.json', 'index-terms.json', 'index-embeddings.json', 'index-vectors.f32']
        .filter(file => existsSync(join(dir, file))).map(file => [file, sha(readFileSync(join(dir, file)))])),
  }]));
  const sources = Object.fromEntries(readdirSync(sourceDir).filter(f => /^rfc\d+\.txt$/.test(f)).sort()
    .map(file => [file, sha(readFileSync(join(sourceDir, file)))]));
  return { maps, sources };
}

export function freeze(liveDir, sourceDir, originalDir) {
  const inputs_before = snapshot({ live: liveDir, original: originalDir }, sourceDir);
  const map = readMap(liveDir), files = new Map(map.files.map(f => [f.path, sha(f.bytes)]));
  const sources = new Map();
  const readSource = file => {
    assert.match(file, /^rfc\d+\.txt$/, 'safe RFC basename required');
    if (!sources.has(file)) sources.set(file, readFileSync(join(sourceDir, file), 'utf8'));
    return sources.get(file);
  };
  const all = questions(map.entries.map(e => ({ ...e, source_sha256: files.get(e.path) })), readSource, seed, null);
  assert.ok(all.length >= 40, 'too few exact-source RFC entries');
  const selected = all.slice(0, 40);
  const eligible = all.map(q => ({ code: q.code, path: q.entry_path, sha256: q.entry_sha256,
    selection_hash: q.selection_hash }));
  const inputs_after = snapshot({ live: liveDir, original: originalDir }, sourceDir);
  assert.deepEqual(inputs_after, inputs_before, 'inputs changed during freeze');
  return { seed, frozen_at: new Date().toISOString(), corpus_count: map.entries.length,
    rfc_count: map.entries.filter(e => e.citations?.some(c => c.class === 'rfc')).length,
    eligible_count: eligible.length, eligible, map_faults: map.faults,
    inputs_before, questions: selected };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [liveDir, sourceDir, originalDir, output] = process.argv.slice(2);
  assert.ok(output, 'usage: freeze.mjs LIVE_MAP RFC_SOURCES ORIGINAL_MAP OUTPUT');
  assert.ok(!existsSync(output), 'refusing to overwrite a frozen manifest');
  writeFileSync(output, JSON.stringify(freeze(liveDir, sourceDir, originalDir), null, 2) + '\n');
}
