#!/usr/bin/env node
// Research-only: original map and registered runtime assets remain read-only.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cpus, platform, release } from 'node:os';
import { performance } from 'node:perf_hooks';
import { readMap, mapHash, buildTermIndex, searchEntries } from '../../../ops/design_map.mjs';
import { commandHash, createCosineSearcher, reciprocalRankFusion } from '../../../ops/design_map_embeddings.mjs';
import { readEmbeddings } from '../../../ops/design_map_vectors.mjs';
import { createResidentEmbedder } from '../../../ops/design_map_resident.mjs';
import { rerankRequest, rerankCandidates, validateScores } from '../../../ops/design_map_rerank.mjs';
import { readRuntimePolicy, selectConfinedModel, selectConfinedReranker, prepareConfinedLaunch } from '../../../ops/design_map_confined.mjs';
import { sha, validate } from './evaluate.mjs';
import { percentile } from './compare-models.mjs';

const model='cross-encoder/ms-marco-MiniLM-L-6-v2';
export function inputRequest(query,hits,representation,selectedModel) {
  if(representation==='stub')return rerankRequest(query,hits,{model:selectedModel,k:50});
  if(representation!=='full')throw new Error('unknown reranker representation');
  return {model:selectedModel,query,texts:hits.slice(0,50).map(e=>
    [e.title,e.directive,e.problem,e.applies_when,e.does_not_apply_when].join('\n'))};
}
export const rankScored=rerankCandidates;
export function chooseInput(arms) {
  const best=Math.max(...arms.map(a=>a.overall.mrr));
  return arms.filter(a=>a.overall.mrr>=best-.02-Number.EPSILON&&a.latency_ms.p95<2000)
    .sort((a,b)=>a.latency_ms.p95-b.latency_ms.p95||arms.indexOf(a)-arms.indexOf(b))[0]?.id??null;
}
const source=name=>new URL(name,import.meta.url);
const evidence=(hits,target)=>({rank:(hits.findIndex(e=>e.code===target)+1)||null,
  returned_count:hits.length,top10:hits.slice(0,10).map(e=>e.code)});
const summarize=rows=>({hit10:rows.filter(q=>q.rank!==null&&q.rank<=10).length/rows.length,
  mrr:rows.reduce((sum,q)=>sum+(q.rank===null?0:1/q.rank),0)/rows.length});
const assetHashes=dir=>Object.fromEntries(readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
  const path=join(dir,entry.name);
  return entry.isDirectory()?Object.entries(assetHashes(path)).map(([name,digest])=>[entry.name+'/'+name,digest])
    :[[entry.name,sha(readFileSync(path))]];
}));
export async function runInputs(dir,embedCommand,rerankCommand,manifest,scratch) {
  const started_at=new Date().toISOString();
  const bytes=readFileSync(source('queries.json')),set=JSON.parse(bytes),map=readMap(dir);
  validate(map,JSON.parse(readFileSync(join(dir,'map.json'))),set);
  const metadata=JSON.parse(readFileSync(join(dir,'index-embeddings.json')));
  const prefixes={queryPrefix:metadata.query_prefix??'',passagePrefix:metadata.passage_prefix??''};
  const saved=readEmbeddings(dir,metadata,map.entries,set.map_hash,prefixes);
  if(saved.model!=='intfloat/e5-base-v2'||saved.command_hash!==commandHash(embedCommand))throw new Error('frozen E5 model/command mismatch');
  const policy=readRuntimePolicy({ORBIT_DESIGN_MAP_RUNTIME:manifest},dir);
  const embedding=selectConfinedModel(metadata,policy),reranking=selectConfinedReranker(policy);
  assert.equal(policy.rerank.model,model,'registered current MiniLM model required');
  assert.equal(reranking.k,50,'registered top-50 window required');
  const snapshot=()=>({entries:mapHash(readMap(dir).files),...Object.fromEntries(
    ['map.json','index.json','index-terms.json','index-embeddings.json','index-vectors.f32']
      .filter(name=>existsSync(join(dir,name))).map(name=>[name,sha(readFileSync(join(dir,name)))]))});
  const inputs_before=snapshot();
  mkdirSync(scratch);
  writeFileSync(join(scratch,'attempt.json'),JSON.stringify({started_at,
    protocol_sha256:sha(readFileSync(source('../design-map-rerank-inputs.md')))}));
  // Confinement's private writable homes must also remain in this unit's scratch.
  const previousTmp=process.env.TMPDIR;process.env.TMPDIR=scratch;
  const worker=createResidentEmbedder({model:embedding.model,
    launch:()=>prepareConfinedLaunch({policy,model:embedding.model},dir)});
  const scorer=createResidentEmbedder({model:reranking.model,
    launch:()=>prepareConfinedLaunch({policy,model:reranking.model},dir,{kind:'rerank'}),
    encodeRequest:request=>request,decodeResponse:(row,request)=>validateScores(row.scores,request.texts.length)});
  try {
    const index=buildTermIndex(map.entries),semantic=createCosineSearcher(map.entries,saved.vectors,saved.dimension);
    const prior=JSON.parse(readFileSync(source('results-legs.json'))),arms=[];
    const run=async(q,i,representation)=>{
      const begin=performance.now();
      const vector=await worker.embed(embedding.queryPrefix+q.question);
      const fused=reciprocalRankFusion([searchEntries(map.entries,q.question,{index,max:Infinity}),semantic(vector)],map.entries.length);
      const first_stage_ms=performance.now()-begin,fusedEvidence=evidence(fused,q.target);
      assert.deepEqual(fusedEvidence,prior.per_query[i].legs.fused,'original fused parity');
      assert.deepEqual(fused.slice(0,50).map(e=>e.code),prior.per_query[i].fused_top200.slice(0,50),'identical rerank candidates');
      let ranked=fused,rerank_ms=0;
      if(representation!==null) {
        const rerankBegin=performance.now();
        const scores=await scorer.embed(inputRequest(q.question,fused,representation,reranking.model));
        ranked=rankScored(fused,scores);rerank_ms=performance.now()-rerankBegin;
      }
      const milliseconds=performance.now()-begin;
      if(representation==='stub')assert.deepEqual(ranked.slice(0,10).map(e=>e.code),prior.per_query[i].legs.reranked.top10,'original MiniLM parity');
      return {id:q.id,target:q.target,fused:fusedEvidence,candidates:fused.slice(0,50).map(e=>e.code),
        ...evidence(ranked,q.target),window:representation===null?[]:ranked.slice(0,50).map(e=>({code:e.code,score:e.rerank_score})),
        first_stage_ms,rerank_ms,milliseconds};
    };
    for(const [id,representation] of [['none',null],['current-stub','stub'],['current-full','full']]) {
      console.error(`${id}: warming confined providers`);
      const warm=performance.now();await run(set.queries[0],0,representation);const warmup_ms=performance.now()-warm;
      const per_query=[];
      for(const [i,q] of set.queries.entries()) {
        per_query.push(await run(q,i,representation));
        if(i%25===24)console.error(`${id}: ${i+1}/${set.queries.length}`);
      }
      const arm={id,model:representation===null?null:model,representation,k:50,overall:summarize(per_query),
        latency_ms:{p50:percentile(per_query.map(q=>q.milliseconds),.5),p95:percentile(per_query.map(q=>q.milliseconds),.95)},
        warmup_ms,per_query};
      arms.push(arm);writeFileSync(join(scratch,id+'.json'),JSON.stringify(arm));
      console.error(JSON.stringify({id,overall:arm.overall,latency_ms:arm.latency_ms}));
    }
    const inputs_after=snapshot();assert.deepEqual(inputs_after,inputs_before,'read-only inputs changed');
    const paths=['docs/research/design-map-dev/compare-rerank-inputs.mjs','docs/research/design-map-dev/evaluate.mjs',
      'docs/research/design-map-dev/compare-models.mjs','ops/design_map.mjs','ops/design_map_embeddings.mjs',
      'ops/design_map_vectors.mjs','ops/design_map_resident.mjs','ops/design_map_rerank.mjs',
      'ops/design_map_embed.py','ops/design_map_rerank.py','ops/design_map_confined.mjs'];
    return {map_hash:set.map_hash,queries_sha256:sha(bytes),candidate_count:map.entries.length,query_count:set.queries.length,
      embedding_model:saved.model,command_hash:saved.command_hash,rerank_command_hash:commandHash(rerankCommand),
      runtime_sha256:sha(readFileSync(manifest)),models:{embed:{model:saved.model,files:assetHashes(embedding.model)},
        rerank:{model,files:assetHashes(reranking.model)}},inputs_before,inputs_after,
      fused_recall:Object.fromEntries([50,100,200].map(k=>[`recall@${k}`,
        arms[0].per_query.filter(q=>q.rank!==null&&q.rank<=k).length/set.queries.length])),
      arms,complete:false,selected:null,provisional_choice:chooseInput(arms),
      unavailable:[{model:'BAAI/bge-reranker-v2-m3',reason:'No self-contained v2-m3 folder is named and no download is approved in RS-MVIX286BB6JA; the registered runtime contains only E5 and MiniLM-L-6-v2.'}],
      digests:Object.fromEntries(paths.map(path=>[path,sha(readFileSync(new URL('../../../'+path,import.meta.url)))])),
      environment:{cpu:cpus()[0].model,logical_cpus:cpus().length,platform:platform(),release:release(),node:process.version,
        providerPolicy:'confined',threads:1,OMP_NUM_THREADS:'1',OPENBLAS_NUM_THREADS:'1'},started_at,measured_at:new Date().toISOString()};
  }finally {
    worker.close();scorer.close();
    if(previousTmp===undefined)delete process.env.TMPDIR;else process.env.TMPDIR=previousTmp;
  }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const [dir,embed,rerank,manifest,scratch,...extra]=process.argv.slice(2);
    if(!dir||!embed||!rerank||!manifest||!scratch||extra.length)throw new Error('usage: node compare-rerank-inputs.mjs FROZEN_MAP_DIR EMBED_COMMAND RERANK_COMMAND RUNTIME_MANIFEST SCRATCH_DIR');
    console.log(JSON.stringify(await runInputs(resolve(dir),embed,rerank,resolve(manifest),resolve(scratch)),null,2));
  }catch(error){console.error(error);process.exitCode=1;}
}
