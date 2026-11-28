#!/usr/bin/env node
// Probe for docs/research/harness-memory.md (Q1): what each structure the design-map server builds retains, by
// process.memoryUsage() after a forced collection. Run with --expose-gc; read-only on the maps.
//   node --expose-gc docs/research/harness-memory/design-map-heap.mjs
import { readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadProject } from '../../../plugin/lib/config.mjs';
import { buildTermIndex, mapHash, readMap } from '../../../ops/design_map.mjs';
import { createCosineSearcher } from '../../../ops/design_map_embeddings.mjs';
import { safePath, sourceLines } from '../../../ops/design_map_segment.mjs';
import { readEmbeddings } from '../../../ops/design_map_vectors.mjs';

if (!globalThis.gc) { console.error('run with node --expose-gc'); process.exit(2); }
const project = loadProject(resolve(import.meta.dirname, '../../..'));
const MB = n => Math.round(n / 1048576), keep = [];
let previous = null;
function mark(label) {
  gc(); gc();
  const m = process.memoryUsage(), row = { label, heapUsed: MB(m.heapUsed), external: MB(m.external), arrayBuffers: MB(m.arrayBuffers) };
  if (previous) row.delta = { heapUsed: row.heapUsed - previous.heapUsed, arrayBuffers: row.arrayBuffers - previous.arrayBuffers };
  previous = row; console.log(JSON.stringify(row));
}
mark('baseline');
for (const [label, dir] of [['design', project.designMap.dir], ['project', project.projectMap?.dir]]) {
  if (!dir) continue;
  console.log(JSON.stringify({ map: label, 'index-vectors.f32': `${MB(statSync(join(dir, 'index-vectors.f32')).size)} MB`, 'index.json': `${MB(statSync(join(dir, 'index.json')).size)} MB` }));
  const map = readMap(dir); keep.push(map);
  mark(`${label}: readMap: ${map.entries.length} entries on the heap, ${MB(map.files.reduce((n, f) => n + f.bytes.length, 0))} MB of entry-file bytes in files[]`);
  const saved = JSON.parse(readFileSync(join(dir, 'index-embeddings.json'), 'utf8'));
  keep.push(createCosineSearcher(map.entries, readEmbeddings(dir, saved, map.entries, mapHash(map.files), { queryPrefix: saved.query_prefix, passagePrefix: saved.passage_prefix }).vectors, saved.dimension));
  mark(`${label}: cosine searcher: unit vectors`);
  keep.push(JSON.parse(readFileSync(join(dir, 'index-terms.json'), 'utf8')));
  mark(`${label}: index-terms.json`);
  // The section searcher's snapshot, as ops/design_map_sections.mjs loadSections builds it, in two steps.
  const manifest = JSON.parse(readFileSync(safePath(dir, 'segments.json'), 'utf8')), sources = safePath(dir, 'sources'), files = new Map(), entries = [];
  for (const book of manifest.books) for (const segment of book.segments) {
    const sourceClass = segment.class ?? book.class ?? manifest.class, key = JSON.stringify([sourceClass, segment.book, segment.file]);
    if (!files.has(key)) files.set(key, sourceLines(sources, segment.book, segment.file, sourceClass));
    entries.push({ code: JSON.stringify([key, segment.start, segment.end]), title: [segment.chapter, segment.section].filter(Boolean).join(' '),
      directive: files.get(key).slice(segment.start - 1, segment.end).join('\n'), tags: [], domain: '', segment, sourceClass });
  }
  files.clear(); keep.push(entries);
  mark(`${label}: sections: ${entries.length} whole-segment texts`);
  keep.push(buildTermIndex(entries));
  mark(`${label}: sections: BM25 term index over them`);
}
