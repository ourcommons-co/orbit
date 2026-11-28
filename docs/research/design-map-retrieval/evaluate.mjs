#!/usr/bin/env node
// Offline measurement only: never rewrites the external map or changes retrieval behavior.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, appendFileSync, mkdirSync, mkdtempSync, rmSync, readdirSync, statSync, realpathSync } from 'node:fs';
import { resolve, join, dirname, basename, sep } from 'node:path';
import { tmpdir, homedir, cpus, platform, release } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readMap, mapHash, buildTermIndex, searchEntries, analyze, createMapSearcher } from '../../../ops/design_map.mjs';
import { buildEmbeddings } from '../../../ops/design_map_embeddings.mjs';
import { writeEmbeddings } from '../../../ops/design_map_vectors.mjs';
import { createResidentReranker } from '../../../ops/design_map_rerank.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
function unique(values, name) {
  if (!Array.isArray(values) || values.some(v=>typeof v!=='string'||!v.trim())) throw new Error(`${name}: nonempty strings required`);
  if (new Set(values).size!==values.length) throw new Error(`${name}: duplicate values`);
}
export function metrics(ranking, relevant) {
  unique(ranking,'ranking'); unique(relevant,'relevance');
  const gold = new Set(relevant), result = {};
  for (const k of [5,10]) {
    const hits=ranking.slice(0,k).filter(code=>gold.has(code)).length;
    result[`p${k}`]=hits/k; result[`r${k}`]=gold.size?hits/gold.size:null;
  }
  const rank=ranking.findIndex(code=>gold.has(code));
  result.rr=gold.size?(rank<0?0:1/(rank+1)):null;
  return result;
}
export function validateFrozen(map, meta, labels, queries) {
  if (map.faults.length) throw new Error(map.faults.join('\n'));
  const actual=mapHash(map.files);
  if (actual!==labels.map_hash || meta.hash!==actual || meta.split_hash!==actual) throw new Error('frozen map hash mismatch');
  if (labels.candidate_scope!=='held_out_only') throw new Error('expected held-out candidate scope');
  unique(labels.held_out,'held-out split'); unique(meta.held_out,'map split');
  if (meta.seed!==labels.split_seed || meta.held_out_pct!==labels.held_out_pct ||
      !same([...meta.held_out].sort(),[...labels.held_out].sort())) throw new Error('frozen split mismatch');
  const codes=new Set(map.entries.map(e=>e.code)), held=new Set(labels.held_out);
  if (!held.size || [...held].some(code=>!codes.has(code))) throw new Error('invalid held-out membership');
  unique(queries.map(q=>q.id),'query ids'); unique(labels.labels.map(q=>q.query_id),'label query ids');
  if (!queries.length || !same(queries.map(q=>q.id).sort(),labels.labels.map(q=>q.query_id).sort())) throw new Error('query/label coverage mismatch');
  if (queries.some(q=>typeof q.question!=='string'||!q.question.trim())) throw new Error('empty query');
  for (const q of labels.labels) {
    unique(q.relevant,'relevance');
    if (q.relevant.some(code=>!held.has(code))) throw new Error(`${q.query_id}: relevance outside held-out split`);
  }
}
export function evaluate(entries, queries, labels, ranker) {
  const index=buildTermIndex(entries), gold=new Map(labels.map(q=>[q.query_id,q.relevant]));
  const candidates=new Set(entries.map(e=>e.code));
  const per_query=queries.map(q=>{
    const ranking=ranker?ranker(q):searchEntries(entries,q.question,{index,max:Infinity}).map(e=>e.code);
    unique(ranking,'ranking');
    if(ranking.some(code=>!candidates.has(code)))throw new Error('ranking outside candidate universe');
    const relevant=gold.get(q.id), top=new Set(ranking.slice(0,10));
    const terms=new Set(analyze(q.question,index.phrases));
    const misses=relevant.filter(code=>!top.has(code)).map(code=>{
      const id=entries.findIndex(e=>e.code===code), at=ranking.indexOf(code);
      const shared_terms=[...terms].filter(term=>(index.postings[term]??[]).some(([entry])=>entry===id)).sort();
      return {code,rank:at<0?null:at+1,shared_terms};
    });
    return {id:q.id,relevant,ranking,...metrics(ranking,relevant),misses};
  });
  const answerable=per_query.filter(q=>q.relevant.length);
  const mean=(rows,key)=>rows.length?rows.reduce((n,q)=>n+q[key],0)/rows.length:null;
  return {candidate_count:entries.length,query_count:queries.length,answerable_queries:answerable.length,
    overall:{p5:mean(answerable,'p5'),r5:mean(answerable,'r5'),p10:mean(answerable,'p10'),r10:mean(answerable,'r10'),mrr:mean(answerable,'rr')},
    all_query_precision:{p5:mean(per_query,'p5'),p10:mean(per_query,'p10')},per_query};
}
export function decision(result, classifications) {
  const misses=result.per_query.flatMap(q=>q.misses.map(m=>({...m,query_id:q.id})));
  unique(classifications.map(m=>`${m.query_id}/${m.code}`),'miss classifications');
  if (!same(misses.map(m=>`${m.query_id}/${m.code}`).sort(),classifications.map(m=>`${m.query_id}/${m.code}`).sort()))
    throw new Error('miss classification coverage mismatch');
  for (const c of classifications) {
    if (!['vocabulary','paraphrase','label error'].includes(c.class) || typeof c.reason!=='string' || !c.reason.trim()) throw new Error('invalid miss classification');
    const m=misses.find(m=>m.query_id===c.query_id&&m.code===c.code);
    if (c.class==='paraphrase' && m.shared_terms.length) throw new Error('paraphrase must be unreachable by term index');
  }
  const paraphrases=classifications.filter(m=>m.class==='paraphrase').length;
  const fraction=misses.length?paraphrases/misses.length:0;
  return {misses:misses.length,paraphrases,paraphrase_fraction:fraction,
    build_hybrid:result.overall.r10!==null&&(result.overall.r10<0.8||fraction>=0.2)};
}
export function renderResults(result, classifications) {
  const d=decision(result,classifications), f=n=>n===null?'—':n.toFixed(4);
  const lines=['## Results','',`Answerable: ${result.answerable_queries}/${result.query_count}; candidates: ${result.candidate_count}.`,
    '', '| Population | P@5 | R@5 | P@10 | R@10 | MRR |','|---|---:|---:|---:|---:|---:|',
    `| Answerable macro | ${['p5','r5','p10','r10','mrr'].map(k=>f(result.overall[k])).join(' | ')} |`,
    `| All queries | ${f(result.all_query_precision.p5)} | — | ${f(result.all_query_precision.p10)} | — | — |`,
    '', '| Query | Relevant | P@5 | R@5 | P@10 | R@10 | RR |','|---|---:|---:|---:|---:|---:|---:|'];
  for(const q of result.per_query) lines.push(`| ${q.id} | ${q.relevant.length} | ${['p5','r5','p10','r10','rr'].map(k=>f(q[k])).join(' | ')} |`);
  lines.push('',`Missed relevant pairs at 10: ${d.misses}; unreachable paraphrases: ${d.paraphrases} (${f(d.paraphrase_fraction)}).`,
    `Pre-registered hybrid decision: **${d.build_hybrid?'build':'do not build'}**.`,
    '', '### Every miss at 10', '', '| Query | Relevant entry | Rank | Class | Reason |','|---|---|---:|---|---|');
  for(const c of classifications) {
    const m=result.per_query.find(q=>q.id===c.query_id).misses.find(m=>m.code===c.code);
    lines.push(`| ${c.query_id} | ${c.code} | ${m.rank??'unreachable'} | ${c.class} | ${c.reason.replaceAll('|','/').replace(/[\r\n]/g,' ')} |`);
  }
  return lines.join('\n')+'\n';
}
export function run(dir) {
  const base=new URL('./',import.meta.url), bytes=readFileSync(new URL('queries.json',base));
  const labels=JSON.parse(readFileSync(new URL('labels.json',base))),queries=JSON.parse(bytes).queries;
  if (sha(bytes)!==labels.queries_sha256) throw new Error('frozen query hash mismatch');
  if (sha(readFileSync(new URL('../../../ops/design_map.mjs',base)))!==labels.ranker_sha256) throw new Error('frozen ranker hash mismatch');
  const map=readMap(dir),meta=JSON.parse(readFileSync(join(dir,'map.json')));
  validateFrozen(map,meta,labels,queries);
  const held=new Set(labels.held_out),result=evaluate(map.entries.filter(e=>held.has(e.code)),queries,labels.labels);
  return {map_hash:labels.map_hash,split_seed:labels.split_seed,tooling_commit:labels.tooling_commit,
    ranker_sha256:labels.ranker_sha256,queries_sha256:labels.queries_sha256,
    labels_sha256:sha(readFileSync(new URL('labels.json',base))),...result};
}

// A separate freeze extends the original registration; labels/results above stay untouched.
export const comparisonConfiguration={
  candidate_scope:'held_out_only',fusion:'reciprocal-rank-k60',
  embed:{model:'intfloat/e5-base-v2',revision:'f52bf8ec8c7124536f0efb74aca902b2995e5bcd',queryPrefix:'query: ',passagePrefix:'passage: '},
  rerank:{model:'cross-encoder/ms-marco-MiniLM-L-6-v2',revision:'233902d25c440f23af6f7d6e94d2946bac0bee0a',k:50},
  device:'cpu',threads:1,warmup_query:'Offline retrieval warmup.',baseline:'recorded results.json',
};
export const comparisonFiles=[
  'docs/research/design-map-retrieval/queries.json','docs/research/design-map-retrieval/labels.json',
  'docs/research/design-map-retrieval/results.json','docs/research/design-map-retrieval/evaluate.mjs',
  'ops/design_map.mjs','ops/design_map_embeddings.mjs','ops/design_map_vectors.mjs',
  'ops/design_map_embed.py','ops/design_map_rerank.mjs','ops/design_map_rerank.py','ops/design_map_resident.mjs',
  'ops/design_map_confined.mjs','ops/design_map_sources.mjs','ops/design_map_segment.mjs','ops/design_map_rfc.mjs',
  'plugin/lib/config.mjs','plugin/lib/state.mjs','plugin/lib/paths.mjs','package-lock.json',
];
const repositoryBytes=path=>readFileSync(new URL('../../../'+path,import.meta.url));
export function validateComparison(manifest,readBytes=repositoryBytes) {
  if(!same(manifest.configuration,comparisonConfiguration))throw new Error('frozen comparison configuration mismatch');
  if(!same(Object.keys(manifest.digests??{}).sort(),[...comparisonFiles].sort()))throw new Error('comparison freeze digest coverage mismatch');
  for(const path of comparisonFiles)if(sha(readBytes(path))!==manifest.digests[path])throw new Error(`frozen comparison bytes mismatch: ${path}`);
}
export function heldOutCopy(dir,map,heldOut) {
  const held=new Set(heldOut),files=new Map(map.files.map(f=>[f.path,f.bytes]));
  mkdirSync(dir);
  for(const entry of map.entries.filter(e=>held.has(e.code))) {
    const target=join(dir,entry.path);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,files.get(entry.path),{flag:'wx'});
  }
  const copy=readMap(dir);
  if(copy.faults.length||copy.entries.length!==held.size)throw new Error('held-out scratch copy mismatch');
  return copy;
}
const percentile=(values,p)=>[...values].sort((a,b)=>a-b)[Math.ceil(values.length*p)-1];
const latency=samples=>({p50:percentile(samples.map(s=>s.milliseconds),0.5),p95:percentile(samples.map(s=>s.milliseconds),0.95),
  total:samples.reduce((sum,s)=>sum+s.milliseconds,0),samples});
export async function measureComparison(entries,queries,labels,search,scorer,record=()=>{}) {
  const fused=new Map(),reranked=new Map(),hybridTimes=[],rerankTimes=[];
  for(const q of queries) {
    const start=performance.now(),hits=await search.search(q.question,{max:entries.length}),hybrid_ms=performance.now()-start;
    const begin=performance.now(),ranked=await scorer.rank(q.question,hits),rerank_ms=performance.now()-begin;
    const ranking=hits.map(e=>e.code),rerank_ranking=ranked.map(e=>e.code);
    fused.set(q.id,ranking);reranked.set(q.id,rerank_ranking);
    hybridTimes.push({id:q.id,milliseconds:hybrid_ms});
    rerankTimes.push({id:q.id,milliseconds:hybrid_ms+rerank_ms,rerank_ms});
    // Preserve partial evidence on failure; never silently restart a frozen run.
    record({id:q.id,ranking,rerank_ranking,hybrid_ms,rerank_ms});
  }
  return {hybrid:{...evaluate(entries,queries,labels,q=>fused.get(q.id)),latency_ms:latency(hybridTimes)},
    hybrid_rerank:{...evaluate(entries,queries,labels,q=>reranked.get(q.id)),latency_ms:latency(rerankTimes)}};
}
const quote=value=>`'${value.replaceAll("'","'\\''")}'`;
export function runtimeIdentity(python,cache) {
  const child=spawnSync(python,['-c','import json, platform, importlib.metadata as m; print(json.dumps({"python":platform.python_version(),"packages":{n:m.version(n) for n in ["torch","transformers","sentence-transformers"]}}))'],{encoding:'utf8',env:comparisonEnvironment(cache)});
  if(child.error||child.status!==0)throw new Error('cannot identify Python runtime');
  const models={};
  for(const {model,revision} of [comparisonConfiguration.embed,comparisonConfiguration.rerank]) {
    const dir=join(cache,'models--'+model.replaceAll('/','--'));
    if(readFileSync(join(dir,'refs/main'),'utf8').trim()!==revision)throw new Error(`frozen model revision mismatch: ${model}`);
    const root=join(dir,'snapshots',revision),digests={};
    const walk=relative=>{
      for(const name of readdirSync(join(root,relative)).sort()) {
        const path=join(relative,name),file=join(root,path);
        if(statSync(file).isDirectory())walk(path);else digests[path]=sha(readFileSync(file));
      }
    };walk('');models[model]={revision,digests};
  }
  return {...JSON.parse(child.stdout),models};
}
export function comparisonEnvironment(cache) {
  // A project/session cache override must not select assets other than the checked snapshot.
  return {PATH:process.env.PATH,HOME:homedir(),TMPDIR:tmpdir(),
    PYTHONDONTWRITEBYTECODE:'1',
    HF_HUB_CACHE:cache,HF_HUB_OFFLINE:'1',TRANSFORMERS_OFFLINE:'1',HF_HUB_DISABLE_TELEMETRY:'1',
    OMP_NUM_THREADS:'1',MKL_NUM_THREADS:'1',OPENBLAS_NUM_THREADS:'1',TOKENIZERS_PARALLELISM:'false'};
}
export function validateBaseline(labelBytes,queryBytes,baselineBytes) {
  const labels=JSON.parse(labelBytes),baseline=JSON.parse(baselineBytes);
  if(sha(queryBytes)!==labels.queries_sha256)throw new Error('frozen query hash mismatch');
  if(sha(labelBytes)!==baseline.labels_sha256)throw new Error('baseline label hash mismatch');
  for(const key of ['map_hash','split_seed','tooling_commit','ranker_sha256','queries_sha256'])
    if(baseline[key]!==labels[key])throw new Error(`baseline ${key} mismatch`);
}
export function reserveComparison(out,source,attempt) {
  const target=join(realpathSync(dirname(out)),basename(out)),mapDir=realpathSync(source);
  if(target===mapDir||target.startsWith(mapDir+sep))throw new Error('comparison output must be outside the source map');
  mkdirSync(target);
  writeFileSync(join(target,'attempt.json'),JSON.stringify(attempt,null,2)+'\n',{flag:'wx'});
}
export function singleLaunch(executable,args,cwd,env) {
  let started=false;
  return ()=>{
    if(started)throw new Error('frozen comparison provider restart forbidden');
    started=true;
    return {executable,args,cwd,env:{...env,ORBIT_EMBED_STREAM:'1'},stdio:['pipe','pipe','pipe'],afterSpawn(){},cleanup(){}};
  };
}
export async function runComparison(dir,python,out) {
  const freezeBytes=readFileSync(new URL('comparison-freeze.json',import.meta.url)),freeze=JSON.parse(freezeBytes);
  validateComparison(freeze);
  const cache=process.env.HF_HUB_CACHE??join(homedir(),'.cache/huggingface/hub');
  if(!same(runtimeIdentity(python,cache),freeze.runtime))throw new Error('frozen runtime/model bytes mismatch');
  const base=new URL('./',import.meta.url),labelBytes=readFileSync(new URL('labels.json',base)),queryBytes=readFileSync(new URL('queries.json',base));
  validateBaseline(labelBytes,queryBytes,readFileSync(new URL('results.json',base)));
  const labels=JSON.parse(labelBytes),queries=JSON.parse(queryBytes).queries;
  const map=readMap(dir),metaBytes=readFileSync(join(dir,'map.json')),meta=JSON.parse(metaBytes);
  validateFrozen(map,meta,labels,queries);
  // Exclusive output directory is also the attempt ledger. An interrupted run needs review, not an automatic retry.
  const started_at=new Date().toISOString();
  reserveComparison(out,dir,{started_at,freeze_sha256:sha(freezeBytes)});
  const scratch=mkdtempSync(join(tmpdir(),'orbit-held-out-'));let search,scorer;
  const env=comparisonEnvironment(cache);
  const command=kind=>`${quote(resolve(python))} ${quote(fileURLToPath(new URL(`../../../ops/design_map_${kind}.py`,import.meta.url)))}`;
  const launch=kind=>singleLaunch(resolve(python),[fileURLToPath(new URL(`../../../ops/design_map_${kind}.py`,import.meta.url))],scratch,env);
  try {
    const copyDir=join(scratch,'map'),copy=heldOutCopy(copyDir,map,labels.held_out),candidate_hash=mapHash(copy.files);
    const embedOptions={...freeze.configuration.embed,command:command('embed'),cwd:scratch,env};
    console.error(`Embedding ${copy.entries.length} held-out candidates in scratch storage`);
    const start=performance.now(),saved=buildEmbeddings(copy.entries,candidate_hash,embedOptions);
    writeEmbeddings(copyDir,saved);
    const embed_seconds=(performance.now()-start)/1000;
    const index=readFileSync(join(copyDir,'index-embeddings.json')),vectors=readFileSync(join(copyDir,'index-vectors.f32'));
    search=createMapSearcher(copyDir,{...embedOptions,launch:launch('embed'),warn:message=>{throw new Error(message);}});
    scorer=createResidentReranker({...freeze.configuration.rerank,launch:launch('rerank')});
    const warm=performance.now(),warmHits=await search.search(freeze.configuration.warmup_query,{max:copy.entries.length});
    const hybrid_warmup_ms=performance.now()-warm,rerankWarm=performance.now();
    await scorer.rank(freeze.configuration.warmup_query,warmHits);
    const rerank_warmup_ms=performance.now()-rerankWarm;
    const results=await measureComparison(copy.entries,queries,labels.labels,search,scorer,row=>{
      appendFileSync(join(out,'rankings.jsonl'),JSON.stringify(row)+'\n');console.error(`Frozen comparison: ${row.id}`);
    });
    // Detect concurrent changes as well as stale inputs before starting.
    validateComparison(freeze);
    if(!same(runtimeIdentity(python,cache),freeze.runtime))throw new Error('runtime/model bytes changed during comparison');
    validateFrozen(readMap(dir),JSON.parse(readFileSync(join(dir,'map.json'))),labels,queries);
    if(!metaBytes.equals(readFileSync(join(dir,'map.json'))))throw new Error('source map metadata changed during comparison');
    const result={started_at,completed_at:new Date().toISOString(),freeze_sha256:sha(freezeBytes),configuration:freeze.configuration,
      map_hash:labels.map_hash,queries_sha256:labels.queries_sha256,labels_sha256:sha(readFileSync(new URL('labels.json',base))),
      candidate_hash,baseline_sha256:sha(readFileSync(new URL('results.json',base))),
      cost:{embed_seconds,index_bytes:index.length+vectors.length,dimension:saved.dimension,
        index_sha256:sha(index),vectors_sha256:sha(vectors),hybrid_warmup_ms,rerank_warmup_ms,
        provider_usd:0,billing:'local offline inference; electricity and hardware not priced'},
      environment:{cpu:cpus()[0].model,logical_cpus:cpus().length,platform:platform(),release:release(),node:process.version,threads:1},...results};
    writeFileSync(join(out,'comparison.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
    return result;
  }finally {search?.close();scorer?.close();rmSync(scratch,{recursive:true,force:true});}
}

export function renderComparison(result,baseline) {
  const f=n=>n===null?'—':n.toFixed(4),lines=['### Frozen comparison metrics','',
    '| Ranker / population | P@5 | R@5 | P@10 | R@10 | MRR |','|---|---:|---:|---:|---:|---:|'];
  for(const [name,row] of [['BM25 (recorded)',baseline],['hybrid',result.hybrid],['hybrid + rerank (chosen)',result.hybrid_rerank]]) {
    lines.push(`| ${name}, answerable | ${['p5','r5','p10','r10','mrr'].map(k=>f(row.overall[k])).join(' | ')} |`,
      `| ${name}, all forty | ${f(row.all_query_precision.p5)} | — | ${f(row.all_query_precision.p10)} | — | — |`);
  }
  lines.push('','| Query | hybrid P@5 | R@5 | P@10 | R@10 | RR | rerank P@5 | R@5 | P@10 | R@10 | RR |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  result.hybrid.per_query.forEach((q,i)=>lines.push(`| ${q.id} | ${[q,result.hybrid_rerank.per_query[i]].flatMap(row=>['p5','r5','p10','r10','rr'].map(k=>f(row[k]))).join(' | ')} |`));
  lines.push('','### Measured cost','',
    `Candidate embedding and float32 index write: **${result.cost.embed_seconds.toFixed(3)} s**; ${result.cost.index_bytes} bytes; ${result.cost.dimension} dimensions.`,
    `Cold warmup (separate synthetic query): hybrid ${result.cost.hybrid_warmup_ms.toFixed(1)} ms; reranker ${result.cost.rerank_warmup_ms.toFixed(1)} ms.`,
    '', '| Query path | Total, forty (ms) | p50 (ms) | p95 (ms) |','|---|---:|---:|---:|');
  for(const [name,row] of [['hybrid',result.hybrid],['hybrid + rerank',result.hybrid_rerank]])
    lines.push(`| ${name} | ${['total','p50','p95'].map(k=>row.latency_ms[k].toFixed(1)).join(' | ')} |`);
  return lines.join('\n')+'\n';
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    if(process.argv[2]==='--compare') {
      const [,dir,python,out,...extra]=process.argv.slice(2);
      if(!dir||!python||!out||extra.length)throw new Error('usage: node evaluate.mjs --compare MAP_DIR PYTHON NEW_OUTPUT_DIR');
      await runComparison(resolve(dir),resolve(python),resolve(out));
    }else {
    const [dir,mode,...extra]=process.argv.slice(2);
    if(!dir || (mode!==undefined&&mode!=='--markdown') || extra.length) throw new Error('usage: node evaluate.mjs MAP_DIR [--markdown]');
    const result=run(resolve(dir));
    process.stdout.write(mode==='--markdown'?renderResults(result,JSON.parse(readFileSync(new URL('misses.json',import.meta.url)))):JSON.stringify(result,null,2)+'\n');
    }
  }catch(error) { console.error(`retrieval-eval: ${error.message}`);process.exitCode=1; }
}
