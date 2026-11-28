#!/usr/bin/env node
// Research-only experiment: original entries, indexes and runtime remain read-only.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cpus, platform } from 'node:os';
import { readMap, mapHash, buildTermIndex, searchEntries } from '../../../ops/design_map.mjs';
import { commandHash, createCosineSearcher } from '../../../ops/design_map_embeddings.mjs';
import { readEmbeddings } from '../../../ops/design_map_vectors.mjs';
import { createResidentEmbedder } from '../../../ops/design_map_resident.mjs';
import { createResidentReranker } from '../../../ops/design_map_rerank.mjs';
import { sha, validate } from './evaluate.mjs';
import { validateFrozen } from '../design-map-retrieval/evaluate.mjs';

const order = (a,b) => a < b ? -1 : a > b ? 1 : 0;
export function weightedFusion(bm25, dense, { weight = .5, k = 60, domain, filterBefore = false } = {}) {
  const scores = new Map();
  for (const [leg, hits, w] of [['bm25', bm25, weight], ['dense', dense, 1-weight]]) {
    const rows = filterBefore && domain !== undefined ? hits.filter(e => e.domain === domain) : hits;
    rows.forEach((e,i) => {
      const row = scores.get(e.code) ?? { code:e.code, domain:e.domain, score:0, bm25_rank:null, dense_rank:null };
      row[leg+'_rank'] = i+1; row.score += w/(k+i+1); scores.set(e.code,row);
    });
  }
  return [...scores.values()].filter(e => domain === undefined || e.domain === domain)
    .sort((a,b) => b.score-a.score || order(a.code,b.code));
}
const rank = (hits,target) => { const i=hits.findIndex(e=>e.code===target);return i<0?null:i+1; };
const evidence = (hits,target) => ({ rank:rank(hits,target), returned_count:hits.length, top10:hits.slice(0,10).map(e=>e.code) });
const summary = rows => ({ hit10:rows.filter(q=>q.rank!==null&&q.rank<=10).length/rows.length,
  mrr:rows.reduce((s,q)=>s+(q.rank===null?0:1/q.rank),0)/rows.length });
export function chooseWeight(cells) {
  const chosen=[...cells].sort((a,b)=>b.hit10-a.hit10 || b.mrr-a.mrr || Math.abs(a.weight-.5)-Math.abs(b.weight-.5)
    || Math.abs(a.k-60)-Math.abs(b.k-60) || a.weight-b.weight)[0];
  return {weight:chosen.weight,k:chosen.k};
}
export function cutoffSummary(rows,threshold) {
  let hit=0,rr=0,p=0,fixed=0,relevant=0,slots=0,count=0,empty=0;
  for(const q of rows) {
    const hits=q.window.filter(e=>threshold===null||e.score>=threshold).slice(0,20),r=rank(hits,q.target);
    const n=Math.min(5,hits.length),good=hits.slice(0,5).filter(e=>e.code===q.target).length;
    hit+=r!==null&&r<=10?1:0;rr+=r===null?0:1/r;p+=n?good/n:0;fixed+=good/5;relevant+=good;slots+=n;count+=hits.length;empty+=hits.length===0?1:0;
  }
  return {hit10:hit/rows.length,mrr:rr/rows.length,p5:p/rows.length,p5_fixed:fixed/rows.length,
    p5_micro:slots?relevant/slots:0,mean_returned:count/rows.length,empty};
}
export function chooseCutoff(cells) {
  const baseline=cells.find(c=>c.threshold===null);
  return cells.filter(c=>c.threshold!==null&&c.hit10>=baseline.hit10&&c.p5>baseline.p5)
    .sort((a,b)=>b.p5-a.p5||a.mean_returned-b.mean_returned||a.threshold-b.threshold)[0]?.threshold??null;
}
const source = name => new URL(name,import.meta.url);
export async function runFusion(dir,embedCommand,rerankCommand,scratch) {
  const started_at=new Date().toISOString();
  const bytes=readFileSync(source('queries.json')),set=JSON.parse(bytes),map=readMap(dir);
  validate(map,JSON.parse(readFileSync(join(dir,'map.json'))),set);
  const metadata=JSON.parse(readFileSync(join(dir,'index-embeddings.json')));
  const prefixes={queryPrefix:metadata.query_prefix??'',passagePrefix:metadata.passage_prefix??''};
  const saved=readEmbeddings(dir,metadata,map.entries,set.map_hash,prefixes);
  if(saved.model!=='intfloat/e5-base-v2'||saved.command_hash!==commandHash(embedCommand))throw new Error('frozen E5 model/command mismatch');
  const snapshot=()=>({entries:mapHash(readMap(dir).files),...Object.fromEntries(
    ['map.json','index.json','index-terms.json','index-embeddings.json','index-vectors.f32']
      .filter(name=>existsSync(join(dir,name))).map(name=>[name,sha(readFileSync(join(dir,name)))]))});
  const inputs_before=snapshot();
  // Reserve once: partial held-out attempts must not be silently rerun.
  mkdirSync(scratch);
  writeFileSync(join(scratch,'attempt.json'),JSON.stringify({started_at,protocol_sha256:sha(readFileSync(source('../design-map-fusion.md')))}));
  const env={...Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('ORBIT_'))),
    PYTHONDONTWRITEBYTECODE:'1',HF_HUB_OFFLINE:'1',TRANSFORMERS_OFFLINE:'1',HF_HUB_DISABLE_TELEMETRY:'1',
    OMP_NUM_THREADS:'1',MKL_NUM_THREADS:'1',OPENBLAS_NUM_THREADS:'1',TOKENIZERS_PARALLELISM:'false'};
  const worker=createResidentEmbedder({command:embedCommand,model:saved.model,env});
  const reranker=createResidentReranker({command:rerankCommand,model:'cross-encoder/ms-marco-MiniLM-L-6-v2',k:50,env});
  const index=buildTermIndex(map.entries),semantic=createCosineSearcher(map.entries,saved.vectors,saved.dimension);
  const entries=new Map(map.entries.map(e=>[e.code,e]));
  const cells=[.3,.4,.5,.6,.7].flatMap(weight=>[10,30,60].map(k=>({weight,k,per_query:[]})));
  const domains={per_query:[]},cutoff={per_query:[]};
  const prior=JSON.parse(readFileSync(source('results-legs.json')));
  const rerank=async(q,hits)=>reranker.rank(q.question,hits.slice(0,50).map(e=>entries.get(e.code)));
  try {
    for(const [i,q] of set.queries.entries()) {
      const bm25=searchEntries(map.entries,q.question,{index,max:Infinity});
      const dense=semantic(await worker.embed(prefixes.queryPrefix+q.question));
      let baseline;
      for(const cell of cells) {
        const hits=weightedFusion(bm25,dense,cell);
        cell.per_query.push({id:q.id,...evidence(hits,q.target),top10_scores:hits.slice(0,10).map(({domain,...e})=>e)});
        if(cell.weight===.5&&cell.k===60)baseline=hits;
      }
      assert.deepEqual(evidence(baseline,q.target),prior.per_query[i].legs.fused,'baseline fusion parity');
      const ranked=await rerank(q,baseline);
      assert.deepEqual(ranked.slice(0,10).map(e=>e.code),prior.per_query[i].legs.reranked.top10,'baseline rerank parity');
      cutoff.per_query.push({id:q.id,target:q.target,window:ranked.map(e=>({code:e.code,score:e.rerank_score}))});
      const domainRow={id:q.id,target:q.target,domain:q.domain,global_in_domain:baseline.slice(0,50).filter(e=>e.domain===q.domain).length};
      for(const arm of ['after','before']) {
        const hits=weightedFusion(bm25,dense,{domain:q.domain,filterBefore:arm==='before'});
        const rankedDomain=await rerank(q,hits),rankedAll=rankedDomain.concat(hits.slice(50));
        domainRow[arm]={...evidence(hits,q.target),window:hits.slice(0,50).map(e=>e.code),reranked:evidence(rankedAll,q.target)};
      }
      domains.per_query.push(domainRow);
      if(i%25===24)console.error(`dev ${i+1}/${set.queries.length}`);
    }
    for(const cell of cells)Object.assign(cell,summary(cell.per_query));
    for(const arm of ['before','after']) {
      const rows=domains.per_query.map(q=>q[arm]);
      domains[arm]={fused:summary(rows),reranked:summary(rows.map(q=>q.reranked)),mean_candidates:rows.reduce((s,q)=>s+q.window.length,0)/rows.length};
    }
    const pre=domains.before.reranked,post=domains.after.reranked;
    domains.selected=pre.hit10>post.hit10&&pre.mrr>=post.mrr?'before':'after';
    domains.mean_global_in_domain=domains.per_query.reduce((s,q)=>s+q.global_in_domain,0)/set.queries.length;
    cutoff.cells=[null,-10,-7.5,-5,-2.5,0,2.5,5,7.5,10].map(threshold=>({threshold,...cutoffSummary(cutoff.per_query,threshold)}));
    cutoff.selected=chooseCutoff(cutoff.cells);
    const selected_weight=chooseWeight(cells);
    writeFileSync(join(scratch,'dev.json'),JSON.stringify({selected_weight,cells,domains,cutoff}));
    console.error(`selected ${JSON.stringify(selected_weight)}; domain ${domains.selected}; cutoff ${cutoff.selected}`);
    // Only now read held-out labels and run the selected configuration once beside its baseline.
    const heldQueryBytes=readFileSync(source('../design-map-retrieval/queries.json'));
    const labelBytes=readFileSync(source('../design-map-retrieval/labels.json'));
    const heldQueries=JSON.parse(heldQueryBytes).queries,labels=JSON.parse(labelBytes);
    assert.equal(sha(heldQueryBytes),labels.queries_sha256,'held-out query identity');
    validateFrozen(map,JSON.parse(readFileSync(join(dir,'map.json'))),labels,heldQueries);
    const held=new Set(labels.held_out),subset=map.entries.filter(e=>held.has(e.code));
    const subsetIndex=buildTermIndex(subset),subsetSemantic=createCosineSearcher(subset,
      map.entries.flatMap((e,i)=>held.has(e.code)?[saved.vectors[i]]:[]),saved.dimension);
    const confirmation={attempt:1,selected_weight,candidate_scope:'held_out_only',candidate_count:subset.length,
      query_count:heldQueries.length,queries_sha256:sha(heldQueryBytes),labels_sha256:sha(labelBytes),per_query:[]};
    writeFileSync(join(scratch,'held-out-started.json'),JSON.stringify({selected_weight,started_at:new Date().toISOString()}),{flag:'wx'});
    const gold=new Map(labels.labels.map(q=>[q.query_id,q.relevant]));
    for(const q of heldQueries) {
      const bm25=searchEntries(subset,q.question,{index:subsetIndex,max:Infinity});
      const dense=subsetSemantic(await worker.embed(prefixes.queryPrefix+q.question));
      const row={id:q.id,relevant:gold.get(q.id),baseline:weightedFusion(bm25,dense).map(e=>e.code),
        selected:weightedFusion(bm25,dense,selected_weight).map(e=>e.code)};
      confirmation.per_query.push(row);appendFileSync(join(scratch,'held-out.jsonl'),JSON.stringify(row)+'\n');
    }
    for(const arm of ['baseline','selected']) {
      const answerable=confirmation.per_query.filter(q=>q.relevant.length);
      const first=rows=>rows.map(q=>({rank:(q[arm].findIndex(code=>q.relevant.includes(code))+1)||null}));
      confirmation[arm]={...summary(first(answerable)),all_query_hit10:summary(first(confirmation.per_query)).hit10,
        recall10:answerable.reduce((s,q)=>s+q[arm].slice(0,10).filter(c=>q.relevant.includes(c)).length/q.relevant.length,0)/answerable.length};
    }
    const inputs_after=snapshot();assert.deepEqual(inputs_after,inputs_before,'read-only inputs changed');
    const paths=['docs/research/design-map-dev/compare-fusion.mjs','docs/research/design-map-dev/evaluate.mjs',
      'ops/design_map.mjs','ops/design_map_embeddings.mjs','ops/design_map_vectors.mjs','ops/design_map_resident.mjs',
      'ops/design_map_rerank.mjs','ops/design_map_embed.py','ops/design_map_rerank.py','ops/design_map_provider.mjs'];
    return {map_hash:set.map_hash,queries_sha256:sha(bytes),candidate_count:map.entries.length,query_count:set.queries.length,
      model:saved.model,command_hash:saved.command_hash,rerank_command_hash:commandHash(rerankCommand),...prefixes,
      inputs_before,inputs_after,entry_domains:Object.fromEntries(map.entries.map(e=>[e.code,e.domain])),
      cells,selected_weight,domains,cutoff,confirmation,
      digests:Object.fromEntries(paths.map(path=>[path,sha(readFileSync(new URL('../../../'+path,import.meta.url)))])),
      environment:{cpu:cpus()[0].model,platform:platform(),node:process.version,threads:1},started_at,measured_at:new Date().toISOString()};
  }finally{worker.close();reranker.close();}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const [dir,embed,rerank,scratch,...extra]=process.argv.slice(2);
    if(!dir||!embed||!rerank||!scratch||extra.length)throw new Error('usage: node compare-fusion.mjs FROZEN_MAP_DIR EMBED_COMMAND RERANK_COMMAND SCRATCH_DIR');
    console.log(JSON.stringify(await runFusion(resolve(dir),embed,rerank,resolve(scratch)),null,2));
  }catch(error){console.error(error);process.exitCode=1;}
}
