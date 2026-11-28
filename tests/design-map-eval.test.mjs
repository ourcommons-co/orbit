import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, rmSync, existsSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { makeProject } from './helpers/project.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { readMap } from '../ops/design_map.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const repo=join(import.meta.dirname,'..'), sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function fixture(t) {
  const root=makeProject({prefix:'orbit-eval-'}),dir=join(root,'map'),home=join(root,'home');
  mkdirSync(home);t.after(()=>rmSync(root,{recursive:true,force:true}));
  const entries=Array.from({length:7},(_,i)=>({code:`BK-${i+1}-RULE`,title:`Ownership ${i+1}`,kind:'rule',domain:'concurrency',source_form:'prose',
    directive:'Check ownership before publication.',rationale:'Checks catch obsolete owners.',problem:'',applies_when:'',does_not_apply_when:'',trade_off:'',
    check:'Obsolete owners cannot publish.',anti_pattern:'',tags:['ownership'],confidence:'stated',citations:[{book:'Fixture',file:'fixture.md',chapter:'1',lines:[1,2]}]}));
  const path=e=>join(dir,'entries',e.domain,`${e.code}.md`);
  const put=e=>{mkdirSync(join(path(e),'..'),{recursive:true});writeFileSync(path(e),'---\n'+stringify(e)+'---\n');};entries.forEach(put);
  const hash=e=>sha(readFileSync(path(e))),label=(i,extra={})=>({query:'ownership',code:entries[i].code,grade:1,content_sha256:hash(entries[i]),...extra});
  const queries=join(root,'judgments.json'),write=(rows,file=queries)=>writeFileSync(file,JSON.stringify({version:1,judgments:rows},null,2)+'\n');
  write([label(0)]);
  const run=(...args)=>spawnExited(join(repo,'bin/orbit'),['design-map','eval','--dir',dir,...args],{cwd:root,env:{...withoutOrbitEnv(),HOME:home},encoding:'utf8',timeout:15000});
  return {root,dir,entries,path,put,hash,label,queries,write,run};
}
const ok=r=>{assert.equal(r.status,0,r.stderr||r.stdout);return r.stdout;};
const report=f=>JSON.parse(ok(f.run('--queries',f.queries,'--json')));

test('eval CLI scores same bytes across corpus growth and prints metrics and drift counts',t=>{
  const f=fixture(t);f.put({...f.entries[6],title:'Different unrelated entry'});
  const r=report(f);assert.equal(r.query_count,1);assert.deepEqual(r.original,{hit10:1,mrr:1});assert.equal(r.changed.length,0);assert.equal(r.missing.length,0);
  assert.match(ok(f.run('--queries',f.queries)),/original.*hit@10.*1\.0000.*MRR.*1\.0000/i);
  assert.match(ok(f.run('--queries',f.queries)),/changed: 0.*missing: 0/i);
});
test('eval CLI scores a changed target and lists judged and current content hashes',t=>{
  const f=fixture(t),old=f.hash(f.entries[0]);f.put({...f.entries[0],check:'Reject owners that no longer hold the lease.'});
  const r=report(f);assert.deepEqual(r.original,{hit10:1,mrr:1});assert.equal(r.changed.length,1);assert.equal(r.changed[0].code,'BK-1-RULE');
  assert.equal(r.changed[0].content_sha256,old);assert.equal(r.changed[0].current_sha256,f.hash(f.entries[0]));
});
test('eval CLI counts an absent target as a miss without dropping its query',t=>{
  const f=fixture(t);f.write([f.label(0),f.label(1,{query:'obsolete ownership'})]);rmSync(f.path(f.entries[1]));
  const r=report(f);assert.equal(r.query_count,2);assert.deepEqual(r.original,{hit10:0.5,mrr:0.5});assert.equal(r.missing.length,1);assert.equal(r.missing[0].code,'BK-2-RULE');
});
test('eval refuses hashless labels and maps that fail lint before writing a pool',t=>{
  const f=fixture(t),pool=join(f.root,'pool.json');const row=f.label(0);delete row.content_sha256;f.write([row]);
  let r=f.run('--queries',f.queries,'--pool',pool);assert.equal(r.status,1);assert.match(r.stderr,/content_sha256/);assert.equal(existsSync(pool),false);
  f.write([f.label(0)]);f.put({...f.entries[0],kind:'invented'});r=f.run('--queries',f.queries,'--pool',pool);
  assert.equal(r.status,1);assert.match(r.stderr,/unknown kind/);assert.equal(existsSync(pool),false);
});
test('pool contains only unjudged current-hash pairs from the first five, and append preserves original scores',t=>{
  const f=fixture(t),pool=join(f.root,'pool.json'),judged=join(f.root,'judged.json');
  f.write([f.label(6,{code:'BK-99-GONE'}),f.label(1,{grade:0})]);ok(f.run('--queries',f.queries,'--pool',pool));
  const rows=JSON.parse(readFileSync(pool)).judgments;assert.deepEqual(rows.map(r=>r.code),['BK-1-RULE','BK-3-RULE','BK-4-RULE','BK-5-RULE']);
  assert.ok(rows.every(r=>r.grade===null&&r.reason===''&&r.content_sha256===f.hash(f.entries.find(e=>e.code===r.code))));
  f.write([{...rows[0],grade:1,reason:'Addresses the ownership check.'}],judged);
  ok(f.run('--queries',f.queries,'--append',judged));let r=report(f);assert.deepEqual(r.original,{hit10:0,mrr:0});assert.deepEqual(r.pooled,{hit10:1,mrr:1});
  const saved=readFileSync(f.queries,'utf8');ok(f.run('--queries',f.queries,'--append',judged));assert.equal(readFileSync(f.queries,'utf8'),saved);
  assert.match(ok(f.run('--queries',f.queries)),/original.*hit@10.*pooled.*hit@10/s);
  ok(f.run('--queries',f.queries,'--pool',pool));assert.ok(!JSON.parse(readFileSync(pool)).judgments.some(r=>r.code==='BK-1-RULE'));
});
test('changed versions are pooled again and a negative re-judgment affects only the pooled score',t=>{
  const f=fixture(t),pool=join(f.root,'pool.json');f.put({...f.entries[0],rationale:'A revised scope.'});
  ok(f.run('--queries',f.queries,'--pool',pool));const rows=JSON.parse(readFileSync(pool)).judgments;assert.equal(rows[0].code,'BK-1-RULE');
  f.write([{...rows[0],grade:0,reason:'The revised scope no longer answers this question.'}],pool);
  ok(f.run('--queries',f.queries,'--append',pool));const r=report(f);assert.equal(r.original.hit10,1);assert.deepEqual(r.pooled,{hit10:0,mrr:0});
});
test('append rejects stale, missing, unknown-query, nonbinary and unexplained judgments without changing labels',t=>{
  const f=fixture(t),file=join(f.root,'append.json'),before=readFileSync(f.queries,'utf8');
  for(const extra of [{content_sha256:'0'.repeat(64)},{code:'BK-99-GONE'},{query:'not in the set'},{grade:2},{reason:''},{reason:'two\nlines'}]) {
    f.write([f.label(1,{reason:'An explanation.',...extra})],file);const r=f.run('--queries',f.queries,'--append',file);
    assert.equal(r.status,1,JSON.stringify(extra));assert.equal(readFileSync(f.queries,'utf8'),before);
  }
  assert.equal(f.run('--queries',f.queries,'--pool',f.queries).status,1);
  assert.equal(f.run('--queries',f.queries,'--pool',f.path(f.entries[0])).status,1);
});
test('known-item takes only the second query from the requested book codes and reports legacy omissions',t=>{
  const f=fixture(t);f.put({...f.entries[0],eval_queries:['zzdevelopmentonly','ownership']});
  f.put({...f.entries[1],code:'OTHER-2-RULE',eval_queries:['development','absentterm']});
  const r=JSON.parse(ok(f.run('--known-item','--batch','BK','--json')));assert.equal(r.set,'synthetic-known-item');assert.equal(r.query_count,1);
  assert.deepEqual(r.original,{hit10:1,mrr:1});assert.equal(r.per_query[0].query,'ownership');assert.equal(r.skipped.length,6);
  assert.equal(f.run('--known-item','--batch','UNKNOWN').status,1);assert.equal(f.run('--known-item','--queries',f.queries,'--batch','BK').status,1);
  f.put({...f.entries[0],eval_queries:['one']});assert.equal(f.run('--known-item','--batch','BK').status,1);
});
test('hybrid evaluation refuses fallback instead of publishing lexical metrics as hybrid',t=>{
  const f=fixture(t),pool=join(f.root,'pool.json');const r=f.run('--queries',f.queries,'--hybrid','--pool',pool);
  assert.equal(r.status,1);assert.match(r.stderr,/embedding|fallback/i);assert.equal(existsSync(pool),false);
});
test('pure scoring uses full ranks, multiple relevant targets, negatives, and missing-query denominators',async t=>{
  const f=fixture(t),{evaluate}=await import('../ops/design_map_eval.mjs');
  const set={version:1,judgments:[f.label(0),f.label(1),f.label(2,{grade:0}),f.label(3,{query:'missing',code:'BK-99-GONE'})]};
  const r=await evaluate(readMap(f.dir),set,async()=>['BK-3-RULE','BK-2-RULE','BK-1-RULE']);
  assert.equal(r.query_count,2);assert.deepEqual(r.original,{hit10:0.5,mrr:0.25});assert.equal(r.per_query[0].original_rank,2);
});

test('synthetic entries sharing a query remain separate known-item cases',t=>{
  const f=fixture(t);f.entries.slice(0,2).forEach(e=>f.put({...e,eval_queries:['development','ownership']}));
  const r=JSON.parse(ok(f.run('--known-item','--batch','BK','--json')));
  assert.equal(r.query_count,2);assert.equal(r.original.mrr,0.75);assert.deepEqual(r.per_query.map(q=>q.original_rank),[1,2]);
});
test('judgments reject duplicate version keys and contradictory query identities',async t=>{
  const f=fixture(t),{validateJudgments}=await import('../ops/design_map_eval.mjs');
  assert.throws(()=>validateJudgments({version:1,judgments:[f.label(0),f.label(0)]}),/duplicate/);
  assert.throws(()=>validateJudgments({version:1,judgments:[f.label(0,{query_id:'q'}),f.label(1,{query_id:'q',query:'different'})]}),/query_id/);
});
test('MRR includes a rank past ten while hit@10 remains zero',async t=>{
  const f=fixture(t),{evaluate}=await import('../ops/design_map_eval.mjs');
  for(let i=8;i<=12;i++)f.put({...f.entries[0],code:`BK-${i}-RULE`});
  const map=readMap(f.dir),target=map.entries.find(e=>e.code==='BK-12-RULE');
  const r=await evaluate(map,{version:1,judgments:[{query:'ownership',code:target.code,grade:1,content_sha256:f.hash(target)}]},
    async()=>Array.from({length:12},(_,i)=>`BK-${i+1}-RULE`));
  assert.deepEqual(r.original,{hit10:0,mrr:1/12});
});

test('pool refuses aliased label paths and vector metadata without overwriting them',t=>{
  const f=fixture(t),alias=join(f.root,'alias'),before=readFileSync(f.queries,'utf8');symlinkSync(f.root,alias);
  assert.equal(f.run('--queries',f.queries,'--pool',join(alias,'judgments.json')).status,1);
  assert.equal(readFileSync(f.queries,'utf8'),before);
  const vectors=join(f.dir,'index-vectors.f32');writeFileSync(vectors,'fixture vectors');
  assert.equal(f.run('--queries',f.queries,'--pool',vectors).status,1);assert.equal(readFileSync(vectors,'utf8'),'fixture vectors');
});

test('hybrid eval uses resident reranking, keeps eval queries out of provider passages, and refuses scorer failure',t=>{
  const f=fixture(t),stub=join(f.root,'provider.mjs'),inputs=join(f.root,'inputs.jsonl');
  f.put({...f.entries[0],eval_queries:['zzevaluationfirst','zzevaluationheldback']});
  writeFileSync(stub,`import {appendFileSync} from 'node:fs';import {createInterface} from 'node:readline';
for await(const line of createInterface({input:process.stdin})) {
 const row=JSON.parse(line);appendFileSync(${JSON.stringify(inputs)},line+'\\n');
 console.log(JSON.stringify(row.texts?{scores:row.texts.map((_,i)=>i)}:{vector:[1,0]}));
}`);
  const quote=s=>"'"+s.replaceAll("'","'\\''")+"'",command=quote(process.execPath)+' '+quote(stub),config=join(f.root,'.orbit/config.json');
  writeFileSync(config,JSON.stringify({...JSON.parse(readFileSync(config)),designMap:{dir:f.dir,embed:{command},rerank:{command}}}));
  const env={...withoutOrbitEnv(),HOME:join(f.root,'home')};
  ok(spawnExited(join(repo,'bin/orbit'),['design-map','embed','--dir',f.dir],{cwd:f.root,env,encoding:'utf8'}));
  const r=JSON.parse(ok(f.run('--queries',f.queries,'--hybrid','--rerank','--json')));
  assert.equal(r.retriever,'hybrid-rerank');assert.equal(r.per_query[0].original_rank,7);assert.equal(r.original.mrr,1/7);
  assert.doesNotMatch(readFileSync(inputs,'utf8'),/zzevaluation/);
  writeFileSync(stub,readFileSync(stub,'utf8').replace('const row=JSON.parse(line);','const row=JSON.parse(line);if(row.texts)process.exit(1);'));
  assert.equal(f.run('--queries',f.queries,'--hybrid','--rerank').status,1);
});

test('resident evaluation shares the judged snapshot when entry files change before retriever construction',async t=>{
  const f=fixture(t),{createMapSearcher}=await import('../ops/design_map.mjs'),snapshot=readMap(f.dir);
  rmSync(f.path(f.entries[0]));
  const searcher=createMapSearcher(f.dir,{snapshot,warn:()=>{}});t.after(()=>searcher.close());
  assert.equal((await searcher.search('ownership'))[0].code,'BK-1-RULE');
});
