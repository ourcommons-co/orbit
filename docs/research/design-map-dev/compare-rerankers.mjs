#!/usr/bin/env node
// Development-only, read-only experiment. Production retrieval and scoring, resident CPU providers.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { cpus, platform, release } from 'node:os';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { readMap, createMapSearcher } from '../../../ops/design_map.mjs';
import { createResidentReranker } from '../../../ops/design_map_rerank.mjs';
import { validate, evaluate, sha } from './evaluate.mjs';
import { percentile } from './compare-models.mjs';

export const rerankModels=['cross-encoder/ms-marco-MiniLM-L-6-v2','BAAI/bge-reranker-base'];
export function adoptReranker(baseline,rows) {
  return rows.filter(row=>row.overall.mrr-baseline.overall.mrr>=0.05-Number.EPSILON&&row.latency_ms.p95<2000)
    .sort((a,b)=>b.overall.mrr-a.overall.mrr||a.latency_ms.p95-b.latency_ms.p95)[0]?.model??null;
}
export async function compareRerankers(dir,embedCommand,rerankCommand,out) {
  const bytes=readFileSync(new URL('queries.json',import.meta.url)),set=JSON.parse(bytes),map=readMap(dir);
  validate(map,JSON.parse(readFileSync(join(dir,'map.json'))),set);
  const metadata=JSON.parse(readFileSync(join(dir,'index-embeddings.json')));
  if(metadata.model!=='intfloat/e5-base-v2')throw new Error('e5 index required');
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('ORBIT_')));
  const search=createMapSearcher(dir,{command:embedCommand,model:metadata.model,queryPrefix:'query: ',passagePrefix:'passage: ',env,
    warn:message=>{throw new Error(message);}});
  const digests=Object.fromEntries(['ops/design_map.mjs','ops/design_map_embeddings.mjs','ops/design_map_embed.py','ops/design_map_vectors.mjs',
    'ops/design_map_rerank.mjs','ops/design_map_rerank.py','ops/design_map_resident.mjs',
    'docs/research/design-map-dev/evaluate.mjs','docs/research/design-map-dev/compare-rerankers.mjs'].map(path=>
    [path,sha(readFileSync(new URL('../../../'+path,import.meta.url)))]));
  const rows=[];
  mkdirSync(out,{recursive:true});
  try {
    for(const model of [null,...rerankModels]) {
      const scorer=model?createResidentReranker({command:rerankCommand,model,k:50,env}):null;
      try {
        const rank=async query=>{const fused=await search.search(query,{max:map.entries.length});return scorer?scorer.rank(query,fused):fused;};
        console.error(`${model??'fused'}: warming`);
        const start=performance.now();await rank(set.queries[0].question);const warmup_ms=performance.now()-start;
        const rankings=new Map(),samples=[];
        for(const [i,q] of set.queries.entries()) {
          const begin=performance.now(),hits=await rank(q.question);
          samples.push({id:q.id,milliseconds:performance.now()-begin});rankings.set(q.question,hits.map(e=>e.code));
          if(i%25===24)console.error(`${model??'fused'}: ${i+1}/${set.queries.length}`);
        }
        const row={retriever:model?'e5-hybrid+cross-encoder':'e5-hybrid',model,k:50,map_hash:set.map_hash,queries_sha256:sha(bytes),
          candidate_scope:'all_entries',...evaluate(map.entries,set.queries,q=>rankings.get(q)),
          latency_ms:{p50:percentile(samples.map(s=>s.milliseconds),0.5),p95:percentile(samples.map(s=>s.milliseconds),0.95),samples},
          warmup_ms,index_sha256:sha(readFileSync(join(dir,'index-embeddings.json'))),
          vectors_sha256:sha(readFileSync(join(dir,'index-vectors.f32'))),digests,
          environment:{cpu:cpus()[0].model,logical_cpus:cpus().length,platform:platform(),release:release(),node:process.version},
          measured_at:new Date().toISOString()};
        rows.push(row);writeFileSync(join(out,`rerank-${model?.split('/')[1]??'fused'}.json`),JSON.stringify(row,null,2)+'\n');
        console.error(JSON.stringify({model,overall:row.overall,p50:row.latency_ms.p50,p95:row.latency_ms.p95}));
      }finally {scorer?.close();}
    }
  }finally {search.close();}
  console.error(`Adopt: ${adoptReranker(rows[0],rows.slice(1))??'neither'}`);
  return rows;
}
// Confirm adoption through the production confined MCP path, including its clean
// one-thread environment. The trusted manifest is supplied by the launch environment.
export async function validateConfinedReranker(dir,out) {
  const bytes=readFileSync(new URL('queries.json',import.meta.url)),set=JSON.parse(bytes),map=readMap(dir);
  validate(map,JSON.parse(readFileSync(join(dir,'map.json'))),set);
  const metadata=JSON.parse(readFileSync(join(dir,'index-embeddings.json')));
  if(metadata.model!=='intfloat/e5-base-v2')throw new Error('e5 index required');
  const policy=JSON.parse(readFileSync(process.env.ORBIT_DESIGN_MAP_RUNTIME));
  if(policy.rerank?.model!==rerankModels[0]||(policy.rerank.k??50)!==50)throw new Error('adopted MiniLM with k=50 required');
  const search=createMapSearcher(dir,{providerPolicy:'confined',rerank:true,warn:message=>{throw new Error(message);}});
  try {
    const begin=performance.now();await search.search(set.queries[0].question,{max:map.entries.length});
    const warmup_ms=performance.now()-begin,rankings=new Map(),samples=[];
    for(const [i,q] of set.queries.entries()) {
      const start=performance.now(),hits=await search.search(q.question,{max:map.entries.length});
      samples.push({id:q.id,milliseconds:performance.now()-start});rankings.set(q.question,hits.map(e=>e.code));
      if(i%25===24)console.error(`confined MiniLM: ${i+1}/${set.queries.length}`);
    }
    const row={retriever:'e5-hybrid+confined-cross-encoder',model:rerankModels[0],k:50,
      map_hash:set.map_hash,queries_sha256:sha(bytes),candidate_scope:'all_entries',
      ...evaluate(map.entries,set.queries,q=>rankings.get(q)),
      latency_ms:{p50:percentile(samples.map(s=>s.milliseconds),0.5),p95:percentile(samples.map(s=>s.milliseconds),0.95),samples},
      warmup_ms,index_sha256:sha(readFileSync(join(dir,'index-embeddings.json'))),
      vectors_sha256:sha(readFileSync(join(dir,'index-vectors.f32'))),
      digests:Object.fromEntries(['ops/design_map.mjs','ops/design_map_confined.mjs','ops/design_map_resident.mjs',
        'ops/design_map_embed.py','ops/design_map_rerank.mjs','ops/design_map_rerank.py',
        'docs/research/design-map-dev/compare-rerankers.mjs'].map(path=>[path,sha(readFileSync(new URL('../../../'+path,import.meta.url)))])),
      environment:{cpu:cpus()[0].model,logical_cpus:cpus().length,platform:platform(),release:release(),node:process.version,
        providerPolicy:'confined',OMP_NUM_THREADS:'1',OPENBLAS_NUM_THREADS:'1'},measured_at:new Date().toISOString()};
    mkdirSync(out,{recursive:true});writeFileSync(join(out,'rerank-confined-MiniLM.json'),JSON.stringify(row,null,2)+'\n');
    console.error(JSON.stringify({overall:row.overall,p50:row.latency_ms.p50,p95:row.latency_ms.p95}));return row;
  }finally{search.close();}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const [dir,embedCommand,rerankCommand,out]=process.argv.slice(2);
  if(dir==='--confined') {
    if(!embedCommand||!rerankCommand||out)throw new Error('usage: node compare-rerankers.mjs --confined MAP_DIR OUTPUT_DIR');
    await validateConfinedReranker(resolve(embedCommand),resolve(rerankCommand));
  }else {
  if(!dir||!embedCommand||!rerankCommand||!out)throw new Error('usage: node compare-rerankers.mjs MAP_DIR EMBED_COMMAND RERANK_COMMAND OUTPUT_DIR');
  await compareRerankers(resolve(dir),embedCommand,rerankCommand,resolve(out));
  }
}
