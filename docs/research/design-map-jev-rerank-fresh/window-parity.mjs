#!/usr/bin/env node
// T-MVRUOQDU6TZU, after review. candidates.mjs proved parity only on the MiniLM top ten. This checks every one of the
// 100 window positions against the shipped resident searcher with reranking off, which returns production's fused,
// filtered order. Local only; needs the frozen design map and ORBIT_DESIGN_MAP_RUNTIME.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMapSearcher, readMap, mapHash } from '../../../ops/design_map.mjs';
import { DESIGN_MAP_HASH, DEPTH, designQueries } from './candidates.mjs';

const root = new URL('../../../', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));

export async function windowParity(designDir) {
  if (mapHash(readMap(designDir).files) !== DESIGN_MAP_HASH) throw new Error('not the frozen design map');
  const cand = read('docs/research/design-map-jev-rerank-fresh/candidates.json');
  const queries = designQueries(read('docs/research/design-map-retrieval-fresh/queries.json'));
  const searcher = createMapSearcher(designDir, { providerPolicy: 'confined', rerank: false, warn: message => { throw new Error(`production searcher: ${message}`); } });
  const differ = [];
  try {
    for (const [i, q] of queries.entries()) {
      const shipped = (await searcher.search(q.query, { max: DEPTH, domain: q.domain })).map(e => e.code);
      if (JSON.stringify(shipped) !== JSON.stringify(cand.queries[i].window)) differ.push(q.id);
    }
  } finally { searcher.close(); }
  return { checked: queries.length, positions: DEPTH, equal: queries.length - differ.length, differ };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) throw new Error('usage: window-parity.mjs FROZEN_DESIGN_MAP');
  windowParity(resolve(process.argv[2])).then(r => { console.log(JSON.stringify(r)); if (r.differ.length) process.exitCode = 1; })
    .catch(e => { console.error(e); process.exitCode = 1; });
}
