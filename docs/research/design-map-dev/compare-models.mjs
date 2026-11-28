#!/usr/bin/env node
// Development-only model comparison. Each model gets a disposable map and project.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir, cpus, platform, release } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';
import { readMap, buildTermIndex, searchEntries } from '../../../ops/design_map.mjs';
import { embedTexts, cosineSearch, reciprocalRankFusion } from '../../../ops/design_map_embeddings.mjs';
import { readEmbeddings } from '../../../ops/design_map_vectors.mjs';
import { evaluate, validate, sha } from './evaluate.mjs';

export const candidates = [
  {model:'sentence-transformers/all-MiniLM-L6-v2',queryPrefix:'',passagePrefix:''},
  {model:'BAAI/bge-small-en-v1.5',queryPrefix:'Represent this sentence for searching relevant passages: ',passagePrefix:''},
  {model:'BAAI/bge-base-en-v1.5',queryPrefix:'Represent this sentence for searching relevant passages: ',passagePrefix:''},
  {model:'intfloat/e5-base-v2',queryPrefix:'query: ',passagePrefix:'passage: '},
];
export const percentile = (values,p) => [...values].sort((a,b)=>a-b)[Math.ceil(values.length*p)-1];
export function choose(rows) {
  const best=Math.max(...rows.map(r=>r.overall.mrr));
  return rows.filter(r=>r.overall.mrr>=best-0.01).sort((a,b)=>a.latency_ms.p95-b.latency_ms.p95||
    a.embed_seconds-b.embed_seconds||a.index_bytes-b.index_bytes||a.model.localeCompare(b.model))[0];
}
const cli=fileURLToPath(new URL('../../../ops/design_map.mjs',import.meta.url));
const checked = result => {
  if(result.error||result.status!==0)throw new Error(result.error?.message??result.stderr);
  return result;
};
export function compare(source,command,candidate,{queriesFile=new URL('queries.json',import.meta.url),environment=process.env}={}) {
  const root=mkdtempSync(join(tmpdir(),'orbit-model-comparison-')),dir=join(root,'map');
  // Don't inherit an active Orbit session's project selection. HOME remains available
  // to the explicitly requested offline provider so it can read the local model cache.
  const env=Object.fromEntries(Object.entries(environment).filter(([k])=>!k.startsWith('ORBIT_')));
  const options={...candidate,command,cwd:root,env};
  const invoke=(...args)=>checked(spawnSync(process.execPath,[cli,...args,'--dir',dir],
    {cwd:root,env,encoding:'utf8',maxBuffer:64*1024*1024}));
  try {
    mkdirSync(dir);cpSync(join(source,'entries'),join(dir,'entries'),{recursive:true});
    cpSync(join(source,'map.json'),join(dir,'map.json'));
    checked(spawnSync('git',['init','-q',root],{env,encoding:'utf8'}));
    mkdirSync(join(root,'.orbit'));
    writeFileSync(join(root,'.orbit/config.json'),JSON.stringify({orbit:1,name:'model-comparison',branches:{base:'main',protected:['main']},designMap:{dir,embed:{...candidate,command}}}));
    const bytes=readFileSync(queriesFile),set=JSON.parse(bytes),map=readMap(dir);
    validate(map,JSON.parse(readFileSync(join(dir,'map.json'))),set);
    console.error(`${candidate.model}: embedding ${map.entries.length} entries`);
    const start=performance.now();invoke('embed','--model',candidate.model);
    const embed_seconds=(performance.now()-start)/1000;
    const indexBytes=readFileSync(join(dir,'index-embeddings.json')),metadata=JSON.parse(indexBytes);
    const saved=readEmbeddings(dir,metadata,map.entries,set.map_hash,options);
    const binary=metadata.version===2?readFileSync(join(dir,'index-vectors.f32')):null;
    // Same provider, texts and production rankings; batching only avoids 300 model loads.
    const vectors=embedTexts(set.queries.map(q=>candidate.queryPrefix+q.question),options);
    const index=buildTermIndex(map.entries),rankings=new Map();
    set.queries.forEach((q,i)=>rankings.set(q.question,reciprocalRankFusion([
      searchEntries(map.entries,q.question,{index,max:Infinity}),cosineSearch(map.entries,saved.vectors,vectors[i]),
    ],map.entries.length).map(e=>e.code)));
    const quality=evaluate(map.entries,set.queries,q=>rankings.get(q));
    console.error(`${candidate.model}: quality ${JSON.stringify(quality.overall)}; timing CLI queries`);
    // First three manifest queries in each domain; fixed before observing results.
    const counts=new Map(),latency=[];
    for(const q of set.queries) {
      const n=counts.get(q.domain)??0;counts.set(q.domain,n+1);if(n>=3)continue;
      const begin=performance.now(),result=invoke('search',q.question,'--hybrid','--max','10','--json');
      const milliseconds=performance.now()-begin;
      if(result.stderr.trim())throw new Error(`unverified hybrid: ${result.stderr}`);
      assert.deepEqual(JSON.parse(result.stdout).map(e=>e.code),rankings.get(q.question).slice(0,10),'batched ranking differs from CLI');
      latency.push({id:q.id,milliseconds});
    }
    const digests=Object.fromEntries(['ops/design_map.mjs','ops/design_map_embeddings.mjs','ops/design_map_embed.py','ops/design_map_vectors.mjs',
      'docs/research/design-map-dev/evaluate.mjs','docs/research/design-map-dev/compare-models.mjs'].map(path=>
      [path,sha(readFileSync(new URL('../../../'+path,import.meta.url)))]));
    return {retriever:'bm25+cosine-rrf-k60',...candidate,map_hash:set.map_hash,queries_sha256:sha(bytes),
      candidate_scope:'all_entries',...quality,embed_seconds,index_bytes:indexBytes.length+(binary?.length??0),index_version:metadata.version,
      ...(binary?{vectors_sha256:sha(binary),vectors_bytes:binary.length}:{}),
      index_sha256:sha(indexBytes),dimension:saved.dimension,digests,
      latency_ms:{p50:percentile(latency.map(q=>q.milliseconds),0.5),p95:percentile(latency.map(q=>q.milliseconds),0.95),samples:latency},
      environment:{cpu:cpus()[0].model,logical_cpus:cpus().length,platform:platform(),release:release(),node:process.version},
      measured_at:new Date().toISOString()};
  } finally {rmSync(root,{recursive:true,force:true});}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const [source,command,out]=process.argv.slice(2);
    if(!source||!command||!out)throw new Error('usage: node compare-models.mjs MAP_DIR EMBED_COMMAND OUTPUT_DIR');
    mkdirSync(out,{recursive:true});const rows=[];
    for(const candidate of candidates) {
      const row=compare(resolve(source),command,candidate);rows.push(row);
      writeFileSync(join(out,`results-${candidate.model.split('/')[1]}.json`),JSON.stringify(row,null,2)+'\n');
    }
    console.error(`Chosen default: ${choose(rows).model}`);
  } catch(error) {console.error(error);process.exitCode=1;}
}
