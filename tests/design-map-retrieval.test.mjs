import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { mapHash, readMap, createMapSearcher } from '../ops/design_map.mjs';
import { buildEmbeddings } from '../ops/design_map_embeddings.mjs';
import { writeEmbeddings } from '../ops/design_map_vectors.mjs';
import { createResidentReranker } from '../ops/design_map_rerank.mjs';
import { metrics, evaluate, validateFrozen, renderResults, decision } from '../docs/research/design-map-retrieval/evaluate.mjs';
import * as evaluator from '../docs/research/design-map-retrieval/evaluate.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const data = new URL('../docs/research/design-map-retrieval/', import.meta.url);
const read = name => JSON.parse(readFileSync(new URL(name,data)));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

test('retrieval metrics use fixed precision denominators, all relevant labels and untruncated reciprocal rank',()=>{
  assert.deepEqual(metrics(['x','b'],['a','b']),{p5:0.2,r5:0.5,p10:0.1,r10:0.5,rr:0.5});
  assert.deepEqual(metrics([],['a']),{p5:0,r5:0,p10:0,r10:0,rr:0});
  assert.deepEqual(metrics(['x'],[]),{p5:0,r5:null,p10:0,r10:null,rr:null});
  assert.equal(metrics([...Array.from({length:10},(_,i)=>`x${i}`),'a'],['a']).rr,1/11);
  assert.throws(()=>metrics(['a','a'],['a']),/duplicate/);
  assert.throws(()=>metrics(['a'],['a','a']),/duplicate/);
});

function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),'orbit-retrieval-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const entries=['leases','locks','unrelated'].map((term,i)=>({code:`TEST-${i+1}-RULE`,title:term,
    domain:'concurrency',kind:'rule',source_form:'prose',directive:`Use ${term}.`,check:'Check it.',
    rationale:'',problem:'',applies_when:'',does_not_apply_when:'',trade_off:'',anti_pattern:'',
    tags:[term],confidence:'stated',citations:[{book:'Fixture',file:'fixture.md',chapter:'1',lines:[1,2]}]}));
  mkdirSync(join(dir,'entries/concurrency'),{recursive:true});
  for(const e of entries)writeFileSync(join(dir,'entries/concurrency',`${e.code}.md`),'---\n'+stringify(e)+'---\n');
  const map=readMap(dir),h=mapHash(map.files);
  const meta={hash:h,split_hash:h,seed:42,held_out_pct:67,held_out:entries.slice(0,2).map(e=>e.code)};
  const labels={map_hash:h,split_seed:42,held_out_pct:67,held_out:meta.held_out,candidate_scope:'held_out_only',labels:[
    {query_id:'a',relevant:[entries[0].code]},{query_id:'b',relevant:[]} ]};
  const queries=[{id:'a',question:'leases'},{id:'b',question:'unrelated'}];
  return {dir,map,meta,labels,queries};
}

test('freeze rejects changed bytes, split membership/seed and invalid labels before ranking',t=>{
  const f=fixture(t);assert.doesNotThrow(()=>validateFrozen(f.map,f.meta,f.labels,f.queries));
  for(const meta of [{...f.meta,seed:9},{...f.meta,held_out:[f.meta.held_out[0]]},{...f.meta,split_hash:'bad'}])
    assert.throws(()=>validateFrozen(f.map,meta,f.labels,f.queries),/split|hash/);
  const changed=structuredClone(f.labels);changed.labels[0].relevant=['TEST-3-RULE'];
  assert.throws(()=>validateFrozen(f.map,f.meta,changed,f.queries),/held-out/);
  changed.labels[0].relevant=['TEST-1-RULE','TEST-1-RULE'];
  assert.throws(()=>validateFrozen(f.map,f.meta,changed,f.queries),/duplicate/);
  assert.throws(()=>validateFrozen(f.map,f.meta,f.labels,[f.queries[0]]),/query/);
  f.map.files[0].bytes=Buffer.from('changed');
  assert.throws(()=>validateFrozen(f.map,f.meta,f.labels,f.queries),/hash/);
});

test('held-out evaluator agrees with design_map.mjs search on the identical candidate corpus',t=>{
  const f=fixture(t),selected=f.map.entries.slice(0,2);
  const result=evaluate(selected,f.queries,f.labels.labels);
  rmSync(join(f.dir,'entries/concurrency/TEST-3-RULE.md'));
  const cli=spawnExited(process.execPath,['ops/design_map.mjs','search','leases','--dir',f.dir,'--max','100','--json'],{encoding:'utf8'});
  assert.equal(cli.status,0,cli.stderr);
  const ranking=JSON.parse(cli.stdout).map(e=>e.code);
  assert.deepEqual(ranking,['TEST-1-RULE']);
  assert.deepEqual(result.per_query[0].ranking,ranking);
  assert.equal(result.answerable_queries,1);assert.equal(result.overall.r10,1);
  assert.equal(result.overall.mrr,1);assert.equal(result.all_query_precision.p10,0.05);
  assert.equal(result.per_query[1].r10,null);
});

test('miss diagnostics distinguish zero overlap from rank competition without relabelling relevance',()=>{
  const entries=[{code:'a',title:'lock',directive:'lock',tags:[],domain:'concurrency'},
    {code:'b',title:'lease',directive:'lease',tags:[],domain:'concurrency'}];
  const r=evaluate(entries,[{id:'q',question:'lock'}],[{query_id:'q',relevant:['b']}]);
  assert.deepEqual(r.per_query[0].misses,[{code:'b',rank:null,shared_terms:[]}]);
  assert.equal(r.overall.r10,0);assert.equal(r.overall.mrr,0);
});

test('alternative rankings use the same metrics and refuse candidates outside the judged universe',t=>{
  const f=fixture(t),entries=f.map.entries.slice(0,2);
  const result=evaluate(entries,f.queries,f.labels.labels,()=>['TEST-2-RULE','TEST-1-RULE']);
  assert.equal(result.overall.mrr,0.5);
  assert.equal(result.overall.r10,1);
  assert.throws(()=>evaluate(entries,f.queries,f.labels.labels,()=>['TEST-3-RULE']),/candidate/);
  assert.throws(()=>evaluate(entries,f.queries,f.labels.labels,()=>['TEST-1-RULE','TEST-1-RULE']),/duplicate/);
});

test('comparison freeze refuses changed labels, queries, evaluator and every ranker dependency',()=>{
  const paths=evaluator.comparisonFiles;
  assert.ok(Array.isArray(paths));
  const bytes=Object.fromEntries(paths.map(path=>[path,Buffer.from(path)]));
  const manifest={configuration:evaluator.comparisonConfiguration,digests:Object.fromEntries(paths.map(path=>[path,hash(bytes[path])]))};
  assert.doesNotThrow(()=>evaluator.validateComparison(manifest,path=>bytes[path]));
  for(const path of paths) {
    assert.throws(()=>evaluator.validateComparison(manifest,p=>p===path?Buffer.from('changed'):bytes[p]),/frozen comparison.*mismatch/);
    const missing=structuredClone(manifest);delete missing.digests[path];
    assert.throws(()=>evaluator.validateComparison(missing,p=>bytes[p]),/freeze.*coverage/);
  }
  const changed=structuredClone(manifest);changed.configuration.rerank.k=10;
  assert.throws(()=>evaluator.validateComparison(changed,p=>bytes[p]),/configuration/);
});

test('scratch map contains only held-out original bytes and leaves source untouched',t=>{
  const f=fixture(t),before=f.map.files.map(row=>[row.path,hash(row.bytes)]);
  const dir=join(f.dir,'scratch');
  const copied=evaluator.heldOutCopy(dir,f.map,f.labels.held_out);
  assert.deepEqual(copied.entries.map(e=>e.code),['TEST-1-RULE','TEST-2-RULE']);
  assert.deepEqual(copied.files.map(row=>[row.path,hash(row.bytes)]),before.slice(0,2));
  assert.deepEqual(readMap(f.dir).files.map(row=>[row.path,hash(row.bytes)]),before);
});

test('comparison measures each query once and reranks the same fused list, retaining its tail',async t=>{
  const f=fixture(t),entries=f.map.entries.slice(0,2),calls=[],scored=[];
  const search={async search(question,{max}) {calls.push(question);assert.equal(max,2);return [...entries];}};
  const scorer={async rank(question,hits) {scored.push(question);return [...hits].reverse();}};
  const result=await evaluator.measureComparison(entries,f.queries,f.labels.labels,search,scorer);
  assert.deepEqual(calls,f.queries.map(q=>q.question));assert.deepEqual(scored,calls);
  assert.equal(result.hybrid.overall.mrr,1);
  assert.equal(result.hybrid_rerank.overall.mrr,0.5);
  assert.equal(result.hybrid_rerank.per_query[1].rr,null);
  assert.equal(result.hybrid.latency_ms.samples.length,2);
  for(const sample of result.hybrid_rerank.latency_ms.samples) assert.ok(sample.milliseconds>=0);
  await assert.rejects(()=>evaluator.measureComparison(entries,f.queries,f.labels.labels,
    {search:async()=>{throw new Error('provider failed');}},scorer),/provider failed/);
});

test('held-out comparison uses production float32 hybrid retrieval and top-prefix reranking',async t=>{
  const f=fixture(t),dir=join(f.dir,'scratch'),copy=evaluator.heldOutCopy(dir,f.map,f.labels.held_out);
  // Deterministic providers replace only external model inference; all retrieval is real.
  const provider=join(f.dir,'provider.cjs');
  writeFileSync(provider,`const rl=require('node:readline').createInterface({input:process.stdin});
rl.on('line',line=>{const row=JSON.parse(line);console.log(JSON.stringify(row.texts
  ?{scores:row.texts.map(text=>text.includes('locks')?2:1)}
  :{vector:row.text.includes('locks')?[0,1]:[1,0]}));});`);
  const command=`"${process.execPath}" "${provider}"`,options={model:'fixture',command};
  writeEmbeddings(dir,buildEmbeddings(copy.entries,mapHash(copy.files),options));
  const search=createMapSearcher(dir,{...options,warn:message=>{throw new Error(message);}});
  const scorer=createResidentReranker({...options,k:2});
  t.after(()=>{search.close();scorer.close();});
  const result=await evaluator.measureComparison(copy.entries,f.queries,f.labels.labels,search,scorer);
  assert.deepEqual(result.hybrid.per_query[0].ranking,['TEST-1-RULE','TEST-2-RULE']);
  assert.deepEqual(result.hybrid_rerank.per_query[0].ranking,['TEST-2-RULE','TEST-1-RULE']);
  assert.equal(result.hybrid.overall.mrr,1);assert.equal(result.hybrid_rerank.overall.mrr,0.5);
  // A vector-only provider must never silently count fused results as reranked.
  const bad=join(f.dir,'bad.cjs');
  writeFileSync(bad,`require('node:readline').createInterface({input:process.stdin}).on('line',()=>console.log('{"vector":[1,0]}'));`);
  const badScorer=createResidentReranker({...options,command:`"${process.execPath}" "${bad}"`,k:2});
  t.after(()=>badScorer.close());
  await assert.rejects(()=>evaluator.measureComparison(copy.entries,f.queries,f.labels.labels,search,badScorer),/finite number/);
  const metadata=JSON.parse(readFileSync(join(dir,'index-embeddings.json')));metadata.hash='stale';
  writeFileSync(join(dir,'index-embeddings.json'),JSON.stringify(metadata));
  assert.throws(()=>createMapSearcher(dir,{...options,warn:message=>{throw new Error(message);}}),/stale/);
});

test('comparison providers cannot inherit alternate caches or Python module injection',t=>{
  for(const key of ['SENTENCE_TRANSFORMERS_HOME','TRANSFORMERS_CACHE','PYTHONPATH','PYTHONHOME','HF_HOME','ORBIT_PROJECT_ROOT']) {
    const before=process.env[key];process.env[key]='/alternate';
    t.after(()=>{if(before===undefined)delete process.env[key];else process.env[key]=before;});
  }
  const env=evaluator.comparisonEnvironment('/verified-cache');
  assert.equal(env.HF_HUB_CACHE,'/verified-cache');
  assert.equal(env.HF_HUB_OFFLINE,'1');assert.equal(env.OMP_NUM_THREADS,'1');
  for(const key of ['SENTENCE_TRANSFORMERS_HOME','TRANSFORMERS_CACHE','PYTHONPATH','PYTHONHOME','HF_HOME','ORBIT_PROJECT_ROOT'])assert.equal(env[key],undefined);
});

test('new comparison freeze cannot bless changed questions or an unrelated BM25 baseline',()=>{
  const queries=readFileSync(new URL('queries.json',data)),labels=readFileSync(new URL('labels.json',data)),baseline=readFileSync(new URL('results.json',data));
  assert.doesNotThrow(()=>evaluator.validateBaseline(labels,queries,baseline));
  assert.throws(()=>evaluator.validateBaseline(labels,Buffer.concat([queries,Buffer.from(' ')]),baseline),/query hash/);
  assert.throws(()=>evaluator.validateBaseline(Buffer.concat([labels,Buffer.from(' ')]),queries,baseline),/label hash/);
  for(const key of ['map_hash','split_seed','tooling_commit','ranker_sha256','queries_sha256']) {
    const changed=JSON.parse(baseline);changed[key]='changed';
    assert.throws(()=>evaluator.validateBaseline(labels,queries,Buffer.from(JSON.stringify(changed))),/baseline.*mismatch/);
  }
});

test('comparison attempt refuses source-map output and existing ledgers',t=>{
  const f=fixture(t),before=readFileSync(join(f.dir,'entries/concurrency/TEST-1-RULE.md'));
  assert.throws(()=>evaluator.reserveComparison(join(f.dir,'results'),f.dir,{started_at:'fixture'}),/outside.*source map/);
  const root=mkdtempSync(join(tmpdir(),'orbit-comparison-ledger-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  const out=join(root,'run');evaluator.reserveComparison(out,f.dir,{started_at:'fixture'});
  assert.deepEqual(JSON.parse(readFileSync(join(out,'attempt.json'))),{started_at:'fixture'});
  assert.throws(()=>evaluator.reserveComparison(out,f.dir,{started_at:'overwrite'}),/EEXIST/);
  assert.ok(before.equals(readFileSync(join(f.dir,'entries/concurrency/TEST-1-RULE.md'))));
});

test('frozen provider death cannot transparently repeat a query',async t=>{
  const f=fixture(t),scorer=createResidentReranker({model:'fixture',k:2,
    launch:evaluator.singleLaunch(process.execPath,['-e','process.exit(1)'],f.dir,process.env)});
  t.after(()=>scorer.close());
  await assert.rejects(()=>scorer.rank('fixture',f.map.entries),/restart forbidden/);
});



test('hybrid gate uses strict recall threshold, inclusive one-fifth misses and complete classifications',()=>{
  const result={overall:{r10:0.8},per_query:[{id:'q',misses:[]}]};
  assert.equal(decision(result,[]).build_hybrid,false);
  result.overall.r10=0.799999;assert.equal(decision(result,[]).build_hybrid,true);
  result.overall.r10=0.8;
  result.per_query[0].misses=Array.from({length:5},(_,i)=>({code:`c${i}`,rank:null,shared_terms:[]}));
  const classes=result.per_query[0].misses.map((m,i)=>({query_id:'q',code:m.code,class:i===0?'paraphrase':'vocabulary',reason:'Reviewed.'}));
  assert.equal(decision(result,classes).paraphrase_fraction,0.2);
  assert.equal(decision(result,classes).build_hybrid,true);
  assert.throws(()=>decision(result,classes.slice(1)),/coverage/);
  result.per_query[0].misses[0].shared_terms=['shared'];
  assert.throws(()=>decision(result,classes),/unreachable/);
});

test('frozen artifacts reproduce every metric and report claim without access to the private corpus',()=>{
  const queries=read('queries.json'),labels=read('labels.json'),results=read('results.json'),misses=read('misses.json');
  assert.equal(queries.queries.length,40);
  assert.deepEqual(Object.fromEntries(['brainstorm','mint','plan','review'].map(kind=>[kind,queries.queries.filter(q=>q.source.kind===kind).length])),{brainstorm:10,mint:10,plan:10,review:10});
  assert.equal(hash(readFileSync(new URL('queries.json',data))),labels.queries_sha256);
  assert.equal(hash(readFileSync(new URL('labels.json',data))),results.labels_sha256);
  for(const key of ['map_hash','split_seed','tooling_commit','ranker_sha256','queries_sha256'])assert.equal(results[key],labels[key]);
  const ids=new Set(labels.held_out);assert.equal(ids.size,1099);
  // The fixture CLI/evaluator test above verifies the current retrieval path by
  // behavior, including when the CLI reaches BM25 through the shared MCP seam.
  const report=readFileSync(new URL('../docs/research/design-map-retrieval.md',import.meta.url),'utf8');
  assert.ok(report.indexOf('## Decision rule')<report.indexOf('## Results'));
  assert.match(report,/recall at 10.*below 0\.8/);
  assert.match(report,/Preregistration commit `77c0fa3`/);
  assert.ok(report.includes(renderResults(results,misses).trim()));
  assert.equal(results.per_query.length,queries.queries.length);
  results.per_query.forEach((q,i)=>{
    const label=labels.labels[i],query=queries.queries[i];
    assert.equal(q.id,query.id);assert.equal(q.id,label.query_id);
    assert.deepEqual(q.relevant,label.relevant);
    assert.ok(q.ranking.every(code=>ids.has(code)));
    assert.ok(label.relevant.every(code=>ids.has(code)));
    const expected=metrics(q.ranking,label.relevant);
    for(const [key,value] of Object.entries(expected))assert.equal(q[key],value,`${q.id} ${key}`);
    assert.deepEqual(q.misses.map(m=>m.code),q.relevant.filter(code=>!q.ranking.slice(0,10).includes(code)));
    for(const m of q.misses)assert.equal(m.rank,q.ranking.includes(m.code)?q.ranking.indexOf(m.code)+1:null);
    assert.ok(report.includes(query.question));
    assert.match(query.source.commit,/^[a-f0-9]{40}$/);
    assert.ok(readFileSync(new URL(`../${query.source.path}`,import.meta.url),'utf8').length);
  });
  const answerable=results.per_query.filter(q=>q.relevant.length);
  assert.equal(answerable.length,results.answerable_queries);
  for(const key of ['p5','r5','p10','r10','mrr'])assert.equal(results.overall[key],answerable.reduce((n,q)=>n+q[key==='mrr'?'rr':key],0)/answerable.length);
  for(const key of ['p5','p10'])assert.equal(results.all_query_precision[key],results.per_query.reduce((n,q)=>n+q[key],0)/results.per_query.length);
  assert.equal(decision(results,misses).build_hybrid,true);
});

test('frozen comparison artifacts reproduce metrics, rerank scope, costs and the appended report',()=>{
  const result=read('comparison.json'),freeze=read('comparison-freeze.json'),baseline=read('results.json');
  const labels=read('labels.json'),queries=read('queries.json').queries,held=new Set(labels.held_out);
  const integrity=read('source-integrity.json'),attempt=read('comparison-attempt.json');
  assert.equal(result.freeze_sha256,hash(readFileSync(new URL('comparison-freeze.json',data))));
  assert.deepEqual(result.configuration,freeze.configuration);
  assert.equal(result.map_hash,baseline.map_hash);
  assert.equal(result.labels_sha256,baseline.labels_sha256);
  assert.equal(result.queries_sha256,baseline.queries_sha256);
  assert.equal(result.baseline_sha256,hash(readFileSync(new URL('results.json',data))));
  assert.equal(attempt.started_at,result.started_at);assert.equal(attempt.freeze_sha256,result.freeze_sha256);
  assert.ok(Date.parse(freeze.registered_at)<Date.parse(result.started_at));
  assert.ok(Date.parse(result.started_at)<Date.parse(result.completed_at));
  assert.notEqual(integrity.before_sha256,integrity.after_sha256);
  assert.deepEqual(integrity.changed_files.map(f=>f.path),['codex-runs/RS-MV82KBJH6R1B/exec.jsonl']);
  assert.equal(integrity.unchanged_before_sha256,integrity.unchanged_after_sha256);
  assert.equal(integrity.unchanged_file_count,integrity.file_count-1);assert.ok(integrity.file_count>10991);
  assert.ok(Date.parse(integrity.checked_at)>=Date.parse(result.completed_at));
  for(const row of [result.hybrid,result.hybrid_rerank]) {
    assert.equal(row.candidate_count,1099);assert.equal(row.query_count,40);assert.equal(row.answerable_queries,35);
    assert.deepEqual(row.per_query.map(q=>q.id),queries.map(q=>q.id));
    row.per_query.forEach((q,i)=>{
      assert.deepEqual(q.relevant,labels.labels[i].relevant);
      assert.equal(q.ranking.length,held.size);assert.equal(new Set(q.ranking).size,held.size);
      assert.ok(q.ranking.every(code=>held.has(code)));
      for(const [key,value] of Object.entries(metrics(q.ranking,q.relevant)))assert.equal(q[key],value,`${q.id}/${key}`);
      assert.deepEqual(q.misses.map(m=>m.code),q.relevant.filter(code=>!q.ranking.slice(0,10).includes(code)));
      for(const m of q.misses)assert.equal(m.rank,q.ranking.indexOf(m.code)+1);
    });
    const answerable=row.per_query.filter(q=>q.relevant.length);
    for(const key of ['p5','r5','p10','r10','mrr'])assert.equal(row.overall[key],answerable.reduce((sum,q)=>sum+q[key==='mrr'?'rr':key],0)/answerable.length);
    for(const key of ['p5','p10'])assert.equal(row.all_query_precision[key],row.per_query.reduce((sum,q)=>sum+q[key],0)/40);
    const times=row.latency_ms.samples;
    assert.deepEqual(times.map(q=>q.id),queries.map(q=>q.id));
    assert.ok(times.every(q=>Number.isFinite(q.milliseconds)&&q.milliseconds>0));
    const sorted=times.map(q=>q.milliseconds).sort((a,b)=>a-b);
    assert.equal(row.latency_ms.p50,sorted[19]);assert.equal(row.latency_ms.p95,sorted[37]);
    assert.equal(row.latency_ms.total,times.reduce((sum,q)=>sum+q.milliseconds,0));
  }
  result.hybrid.per_query.forEach((q,i)=>{
    const reranked=result.hybrid_rerank.per_query[i];
    assert.deepEqual(reranked.ranking.slice(50),q.ranking.slice(50));
    assert.deepEqual([...reranked.ranking.slice(0,50)].sort(),[...q.ranking.slice(0,50)].sort());
    const timing=result.hybrid_rerank.latency_ms.samples[i];
    assert.ok(timing.rerank_ms>0);
    assert.equal(timing.milliseconds,result.hybrid.latency_ms.samples[i].milliseconds+timing.rerank_ms);
  });
  assert.ok(result.cost.embed_seconds>0);assert.equal(result.cost.provider_usd,0);
  assert.equal(result.cost.dimension,768);assert.ok(result.cost.index_bytes>1099*768*4);
  assert.ok(result.cost.hybrid_warmup_ms>0);assert.ok(result.cost.rerank_warmup_ms>0);
  const report=readFileSync(new URL('../docs/research/design-map-retrieval.md',import.meta.url),'utf8');
  assert.ok(report.includes(evaluator.renderComparison(result,baseline).trim()));
  assert.ok(report.indexOf('## Frozen hybrid comparison registration')>report.indexOf('## Results'));
  assert.match(report,/configuration is fixed before the frozen run/);
  assert.match(report,/No labels or settings changed after this run/);
  assert.ok(report.includes(result.environment.cpu));
});
