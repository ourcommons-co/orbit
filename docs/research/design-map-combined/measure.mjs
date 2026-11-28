#!/usr/bin/env node
// Registered experiment only. Source maps, indexes and prepared model assets are read-only.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cpus, platform, release } from 'node:os';
import { performance } from 'node:perf_hooks';
import { readMap, mapHash, buildTermIndex, searchEntries } from '../../../ops/design_map.mjs';
import { embeddingText, createCosineSearcher } from '../../../ops/design_map_embeddings.mjs';
import { readEmbeddings, writeEmbeddings } from '../../../ops/design_map_vectors.mjs';
import { createResidentEmbedder } from '../../../ops/design_map_resident.mjs';
import { validateScores, rerankCandidates } from '../../../ops/design_map_rerank.mjs';
import { readRuntimePolicy, selectConfinedModel, selectConfinedReranker, prepareConfinedLaunch } from '../../../ops/design_map_confined.mjs';
import { buildLexicalIndex, lexicalSearch } from '../design-map-dev/compare-lexical.mjs';
import { inputRequest } from '../design-map-dev/compare-rerank-inputs.mjs';
import { sha, validate } from '../design-map-dev/evaluate.mjs';
import { percentile } from '../design-map-dev/compare-models.mjs';

export const ARMS = [
  {id:'baseline',lexical:'baseline',weight:.5,k:60,input:'stub'},
  {id:'long-0.75',lexical:'long-0.75',weight:.5,k:60,input:'stub'},
  {id:'weighted',lexical:'baseline',weight:.3,k:10,input:'stub'},
  {id:'five-field',lexical:'baseline',weight:.5,k:60,input:'full'},
  {id:'combined',lexical:'long-0.75',weight:.3,k:10,input:'full'},
];
export const PROJECT_HASH='f542afb86bcbd4b288a34395f170b8bb9c52e21e9828308530bd747d2ac56f6b';
const source=name=>new URL(name,import.meta.url);
const read=file=>JSON.parse(readFileSync(file));
const write=(file,value)=>writeFileSync(file,JSON.stringify(value,null,2)+'\n');
export function validateProject(map,set) {
  assert.equal(map.faults.length,0,'project parse faults');
  assert.equal(mapHash(map.files),PROJECT_HASH,'training hash mismatch');
  assert.equal(map.entries.length,5448,'training count mismatch');
  const keys=new Set(set.questions.map(q=>q.code));
  assert.ok(!map.entries.some(e=>keys.has(e.code)),'answer-key leak');
}
export function sourceCodes(q,entries) {
  if(entries.some(e=>e.code===q.code))throw new Error('answer-key leak');
  const prefix=q.code.split('-').slice(0,2).join('-');
  return entries.filter(e=>e.citations.some(c=>c.source_id===q.source.source_id&&
    c.commit===q.source.commit&&c.prefix===prefix)).map(e=>e.code);
}
export function summarizeRows(rows) {
  if(!rows.length)throw new Error('empty query set');
  return {n:rows.length,hit5:rows.filter(r=>r.rank!==null&&r.rank<=5).length/rows.length,
    hit10:rows.filter(r=>r.rank!==null&&r.rank<=10).length/rows.length,
    mrr:rows.reduce((s,r)=>s+(r.rank===null?0:1/r.rank),0)/rows.length,
    p50_ms:percentile(rows.map(r=>r.milliseconds),.5),p95_ms:percentile(rows.map(r=>r.milliseconds),.95)};
}
export function chooseArm(arms) {
  const b=arms.find(a=>a.id==='baseline');
  if(!b?.answers||b.answers.n!==40)return null;
  return arms.filter(a=>a.id!=='baseline'&&a.answers?.n===40&&
    a.dev.hit10-b.dev.hit10>=.03-Number.EPSILON&&a.dev.mrr>=b.dev.mrr&&
    a.project.hit5>b.project.hit5&&a.project.hit10>=b.project.hit10&&a.project.mrr>=b.project.mrr&&
    a.answers.correct>b.answers.correct&&a.answers.wrong<=b.answers.wrong+2&&
    a.dev.p95_ms<2000&&a.project.p95_ms<2000)
    .sort((a,c)=>c.answers.correct-a.answers.correct||c.dev.hit10-a.dev.hit10||
      (a.dev.p95_ms+a.project.p95_ms)-(c.dev.p95_ms+c.project.p95_ms)||
      ARMS.findIndex(x=>x.id===a.id)-ARMS.findIndex(x=>x.id===c.id))[0]?.id??null;
}
export function fuse(bm25,dense,{weight,k}) {
  const scores=new Map();
  for(const [rows,w] of [[bm25,weight],[dense,1-weight]])rows.forEach((e,i)=>{
    scores.set(e.code,{...e,score:(scores.get(e.code)?.score??0)+w/(k+i+1)});
  });
  return [...scores.values()].sort((a,b)=>b.score-a.score||(a.code<b.code?-1:a.code>b.code?1:0));
}
const evidence=(hits,relevant)=>({rank:(hits.findIndex(e=>relevant.has(e.code))+1)||null,
  returned_count:hits.length,top10:hits.slice(0,10).map(e=>e.code)});
const snapshot=dir=>({entries:mapHash(readMap(dir).files),...Object.fromEntries(
  ['map.json','index.json','index-terms.json','index-embeddings.json','index-vectors.f32']
    .filter(n=>existsSync(join(dir,n))).map(n=>[n,sha(readFileSync(join(dir,n)))]))});
function assetHashes(dir) {
  return Object.fromEntries(readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()
    ?Object.entries(assetHashes(join(dir,e.name))).map(([k,v])=>[e.name+'/'+k,v]):[[e.name,sha(readFileSync(join(dir,e.name)))]]));
}
export async function measure(devDir,projectDir,manifest,scratch) {
  const started_at=new Date().toISOString();
  mkdirSync(scratch); // A fresh attempt; never overwrite measurements.
  const protocol_sha256=sha(readFileSync(source('../design-map-combined-retrieval.md')));
  write(join(scratch,'attempt.json'),{started_at,protocol_sha256});
  const devSet=read(source('../design-map-dev/queries.json')),projectSet=read(source('../project-knowledge-value/questions.json'));
  const dev=readMap(devDir),project=readMap(projectDir);
  validate(dev,read(join(devDir,'map.json')),devSet);validateProject(project,projectSet);
  assert.equal(projectSet.questions.length,40);
  const metadata=read(join(devDir,'index-embeddings.json'));
  const policy=readRuntimePolicy({ORBIT_DESIGN_MAP_RUNTIME:manifest},devDir);
  const embedding=selectConfinedModel(metadata,policy),reranking=selectConfinedReranker(policy);
  assert.equal(metadata.model,'intfloat/e5-base-v2');
  assert.equal(policy.rerank.model,'cross-encoder/ms-marco-MiniLM-L-6-v2');assert.equal(reranking.k,50);
  const saved=readEmbeddings(devDir,metadata,dev.entries,devSet.map_hash,embedding);
  const runtime_sha256=sha(readFileSync(manifest));
  const modelHashes=()=>({embed:assetHashes(embedding.model),rerank:assetHashes(reranking.model)});
  const models_before=modelHashes(),inputs_before={dev:snapshot(devDir),project:snapshot(projectDir)};
  const previousTmp=process.env.TMPDIR;process.env.TMPDIR=scratch;
  const worker=createResidentEmbedder({model:embedding.model,launch:()=>prepareConfinedLaunch({policy,model:embedding.model},devDir)});
  const scorer=createResidentEmbedder({model:reranking.model,launch:()=>prepareConfinedLaunch({policy,model:reranking.model},devDir,{kind:'rerank'}),
    encodeRequest:r=>r,decodeResponse:(r,request)=>validateScores(r.scores,request.texts.length)});
  try {
    const vectors=[],begin=performance.now();
    for(const [i,e] of project.entries.entries()) {
      vectors.push(await worker.embed(embedding.passagePrefix+embeddingText(e)));
      if(i%250===249)console.error(`Project vectors: ${i+1}/${project.entries.length}`);
    }
    const project_embedding_ms=performance.now()-begin;
    const vectorDir=join(scratch,'project-vectors');mkdirSync(vectorDir);
    writeEmbeddings(vectorDir,{version:1,hash:PROJECT_HASH,model:metadata.model,command_hash:metadata.command_hash,
      query_prefix:embedding.queryPrefix,passage_prefix:embedding.passagePrefix,dimension:vectors[0].length,
      codes:project.entries.map(e=>e.code),vectors});
    const projectVectors=readEmbeddings(vectorDir,read(join(vectorDir,'index-embeddings.json')),project.entries,PROJECT_HASH,embedding);
    const corpora={},prior=read(source('../design-map-dev/results-legs.json'));
    for(const [name,map,questions,vectorSet] of [['dev',dev,devSet.queries,saved],['project',project,projectSet.questions,projectVectors]]) {
      const indexBegin=performance.now();
      const indexes={baseline:buildTermIndex(map.entries),'long-0.75':buildLexicalIndex(map.entries,'long-0.75')};
      const semantic=createCosineSearcher(map.entries,vectorSet.vectors,vectorSet.dimension);
      const relevant=questions.map(q=>name==='dev'?[q.target]:sourceCodes(q,map.entries));
      const index_startup_ms=performance.now()-indexBegin,arms=[];
      const run=async(q,i,arm)=>{
        const start=performance.now(),vector=await worker.embed(embedding.queryPrefix+q.question);
        const lexical=arm.lexical==='baseline'?searchEntries(map.entries,q.question,{index:indexes.baseline,max:Infinity})
          :lexicalSearch(map.entries,q.question,indexes['long-0.75']);
        const fused=fuse(lexical,semantic(vector),arm),first_stage_ms=performance.now()-start;
        const scoreBegin=performance.now();
        const scores=await scorer.embed(inputRequest(q.question,fused,arm.input,reranking.model));
        const ranked=rerankCandidates(fused,scores),milliseconds=performance.now()-start;
        const relevantSet=new Set(relevant[i]),fusedEvidence=evidence(fused,relevantSet),rankedEvidence=evidence(ranked,relevantSet);
        if(name==='dev'&&arm.id==='baseline') {
          assert.deepEqual(fusedEvidence,prior.per_query[i].legs.fused,'baseline fused parity');
          assert.deepEqual(rankedEvidence,prior.per_query[i].legs.reranked,'baseline reranked parity');
        }
        return {id:q.id,...rankedEvidence,fused:fusedEvidence,candidates:fused.slice(0,50).map(e=>e.code),
          window:ranked.slice(0,50).map(e=>({code:e.code,score:e.rerank_score})),
          first_stage_ms,rerank_ms:milliseconds-first_stage_ms,milliseconds};
      };
      for(const arm of ARMS) {
        const warm=performance.now();await run(questions[0],0,arm);const warmup_ms=performance.now()-warm;
        const per_query=[];
        for(const [i,q] of questions.entries()) {
          const row=await run(q,i,arm);per_query.push(row);
          appendFileSync(join(scratch,`${name}-${arm.id}.jsonl`),JSON.stringify(row)+'\n');
          if(i%25===24)console.error(`${name} ${arm.id}: ${i+1}/${questions.length}`);
        }
        const result={...arm,overall:summarizeRows(per_query),warmup_ms,per_query};arms.push(result);
        write(join(scratch,`${name}-${arm.id}.json`),result);console.error(JSON.stringify({corpus:name,id:arm.id,...result.overall}));
      }
      corpora[name]={candidate_count:map.entries.length,index_startup_ms,queries:questions.map((q,i)=>({id:q.id,relevant:relevant[i]})),arms};
      if(name==='project')corpora[name].lexical_diagnostic=questions.map((q,i)=>({id:q.id,
        ...evidence(searchEntries(map.entries,q.question,{index:indexes.baseline,max:Infinity}),new Set(relevant[i]))}));
    }
    const inputs_after={dev:snapshot(devDir),project:snapshot(projectDir)},models_after=modelHashes();
    assert.deepEqual(inputs_after,inputs_before,'source inputs changed');assert.deepEqual(models_after,models_before,'model assets changed');
    assert.equal(sha(readFileSync(manifest)),runtime_sha256,'runtime changed');
    const paths=['docs/research/design-map-combined/measure.mjs','docs/research/design-map-dev/compare-lexical.mjs',
      'docs/research/design-map-dev/compare-rerank-inputs.mjs','docs/research/design-map-dev/evaluate.mjs',
      'docs/research/design-map-dev/compare-models.mjs','ops/design_map.mjs','ops/design_map_embeddings.mjs','ops/design_map_vectors.mjs',
      'ops/design_map_resident.mjs','ops/design_map_rerank.mjs','ops/design_map_confined.mjs','ops/design_map_project.mjs',
      'ops/design_map_embed.py','ops/design_map_rerank.py'];
    const result={started_at,measured_at:new Date().toISOString(),protocol_sha256,runtime_sha256,
      query_hashes:{dev:sha(readFileSync(source('../design-map-dev/queries.json'))),project:sha(readFileSync(source('../project-knowledge-value/questions.json')))},
      inputs_before,inputs_after,models_before,models_after,project_embedding_ms,
      project_vectors:{metadata:sha(readFileSync(join(vectorDir,'index-embeddings.json'))),vectors:sha(readFileSync(join(vectorDir,'index-vectors.f32')))},
      digests:Object.fromEntries(paths.map(p=>[p,sha(readFileSync(source('../../../'+p)))])),
      environment:{cpu:cpus()[0].model,platform:platform(),release:release(),node:process.version,threads:1,providerPolicy:'confined'},corpora};
    write(join(scratch,'retrieval.json'),result);return result;
  }catch(error) {
    write(join(scratch,'failure.json'),{at:new Date().toISOString(),message:error.message});throw error;
  }finally {
    worker.close();scorer.close();if(previousTmp===undefined)delete process.env.TMPDIR;else process.env.TMPDIR=previousTmp;
  }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const args=process.argv.slice(2);
  if(args.length!==4)throw new Error('usage: measure.mjs FROZEN_DESIGN_MAP PROJECT_TRAINING RUNTIME_MANIFEST FRESH_SCRATCH');
  measure(...args.map(p=>resolve(p))).catch(e=>{console.error(e);process.exitCode=1;});
}
