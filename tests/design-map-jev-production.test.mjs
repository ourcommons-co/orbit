// The design map's Jev reranking leg in production (ops/design_map_jev.mjs, T-MVTDP8C3CBRK): a fixture design map
// and project map adopted with tests/helpers/ops-fixture.mjs, deterministic embedding and cross-encoder providers,
// and a stubbed transport standing in for OpenRouter. The resident searcher, the CLI (a child process on a
// scratch project with a temporary HOME and a preloaded fetch stub) and the MCP handler; every fallback case.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { stringify } from 'yaml';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { DOMAINS } from '../plugin/lib/design-map-domains.mjs';
import { validate } from '../plugin/lib/config.mjs';
import { createMapSearcher, mapHash, readMap } from '../ops/design_map.mjs';
import { buildEmbeddings } from '../ops/design_map_embeddings.mjs';
import { writeEmbeddings } from '../ops/design_map_vectors.mjs';
import { createHandler } from '../ops/design_map_mcp.mjs';
import { JEV_ENDPOINT, JEV_MODEL, JEV_SNAPSHOT, QUESTIONS, QUESTION_SHA256, passage } from '../ops/design_map_jev.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const repo=resolve(import.meta.dirname,'..');
const KEY='or-fixture-key-0123456789abcdef';
/** The question registered in docs/research/design-map-jev-rerank.md, asked unchanged by every study and by production. */
const REGISTERED='5d6998af0ce0d9b39c81af6a1ef10ad0a0934954afe19d296c1fb70d983a2a2b';
const QUERY='check identity before acting on a request';
const ENTRIES=60;
// A fixture Noul from the passage's title "Rule N": five distinct values, so the window has ties.
const noulOf=candidate=>((Number(/^Rule (\d+)/.exec(candidate)[1])*7)%5)/4;
const answer=(noul,model=JEV_SNAPSHOT)=>({model,answers:{relevant:{type:'noul',noul}},usage:{input_tokens:120,output_tokens:4,cost:0.00002}});
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status});
const codes=hits=>hits.map(e=>e.code);

// Both providers, deterministic from the text: 4-dimensional vectors and cross-encoder scores from a hash.
const PROVIDER=`const rl=require('node:readline').createInterface({input:process.stdin});
const h=s=>{let x=2166136261;for(const c of s){x^=c.charCodeAt(0);x=Math.imul(x,16777619)>>>0;}return x;};
rl.on('line',line=>{const row=JSON.parse(line);
  if(row.texts)console.log(JSON.stringify({scores:row.texts.map(t=>(h(t)%997)/100)}));
  else{const x=h(row.text),v=[x%7,(x>>3)%11,(x>>6)%13,(x>>9)%17].map(n=>n+1),n=Math.hypot(...v);console.log(JSON.stringify({vector:v.map(c=>c/n)}));}});`;
// The CLI child's fetch: records every request to a file, answers like the in-process stub, in the mode asked.
const FETCH_STUB=`import { appendFileSync } from 'node:fs';
const log=process.env.FIXTURE_FETCH_LOG,mode=process.env.FIXTURE_FETCH_MODE??'ok';
const noulOf=${noulOf.toString()};
globalThis.fetch=async(url,init)=>{
  appendFileSync(log,JSON.stringify({url,method:init.method,headers:init.headers,body:init.body})+'\\n');
  if(mode==='401')return new Response('{}',{status:401});
  const body=JSON.parse(init.body);
  return new Response(JSON.stringify({model:'${JEV_SNAPSHOT}',answers:{relevant:{type:'noul',noul:noulOf(body.state.candidate)}}}),{status:200});
};`;

function entry(i,prefix='TEST') {
  return {code:`${prefix}-${i+1}-RULE`,title:`Rule ${i+1}`,kind:'rule',domain:DOMAINS[i%DOMAINS.length],source_form:'prose',
    directive:i%3?`Check identity before acting on request ${i+1}.`:`Wait for readiness ${i+1} before publishing.`,rationale:'Silent assumptions cause errors.',
    problem:`Problem ${i+1}.`,applies_when:`A boundary ${i+1} is crossed.`,does_not_apply_when:'No shared state exists.',trade_off:'Validation costs time.',
    check:'A mismatch fails before an effect.',anti_pattern:'',tags:['identity'],confidence:'stated',
    citations:[{book:'Fixture rules',file:'rules.md',chapter:String(i+1),section:'Rule',lines:[1,4]}]};
}

/** A scratch project adopting both maps, each embedded with the fixture provider; `jev` sets designMap.rerank.jev. */
function fixture(t,{jev=true}={}) {
  const root=mkdtempSync(join(tmpdir(),'orbit-jev-production-')),home=join(root,'home'),design=join(root,'design-map'),project=join(root,'project-map');
  mkdirSync(home);
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const env={...withoutOrbitEnv(),HOME:home};
  delete env.NODE_OPTIONS;delete env.OPENROUTER_API_KEY;
  assert.equal(spawnExited('git',['init','-q',root],{env}).status,0); hermeticGit(root);
  writeFileSync(join(root,'provider.cjs'),PROVIDER);
  writeFileSync(join(root,'fetch-stub.mjs'),FETCH_STUB);
  const command=`"${process.execPath}" "${join(root,'provider.cjs')}"`;
  const put=(dir,e)=>{const file=join(dir,'entries',e.domain,e.code+'.md');mkdirSync(join(file,'..'),{recursive:true});writeFileSync(file,'---\n'+stringify(e)+'---\n\n# '+e.title+'\n');};
  for(let i=0;i<ENTRIES;i++)put(design,entry(i));
  for(let i=0;i<6;i++)put(project,entry(i,'PROJ'));
  const log='.orbit/queries.jsonl';
  // The door these assertions measure is now a choice: no gates key reaches TypeSafe direct (tests/gates-check.test.mjs).
  adoptFixture(root,{backlog:false,chain:false,adapter:false,extra:{projectMap:{dir:'project-map'},gates:{rerank:'openrouter',backends:{openrouter:{}}},
    designMap:{dir:'design-map',log,embed:{model:'fixture',command},rerank:{model:'fixture',command,k:50,...(jev?{jev:true}:{})}}}});
  const options={model:'fixture',command,cwd:root,env};
  for(const dir of [design,project]) {
    const map=readMap(dir);assert.deepEqual(map.faults,[]);
    writeEmbeddings(dir,buildEmbeddings(map.entries,mapHash(map.files),{...options,mapDir:dir}));
  }
  const rerank={model:'fixture',command,cwd:root,env,k:50};
  const searcher=(dir,extra={})=>{const s=createMapSearcher(dir,{...options,...extra});t.after(()=>s.close());return s;};
  const search=(args,extra={})=>{
    const fetchLog=join(root,`fetch-${Math.random().toString(16).slice(2)}.log`);writeFileSync(fetchLog,'');
    const r=spawnExited(join(repo,'bin/orbit'),['design-map','search',...args],{cwd:root,encoding:'utf8',timeout:120000,
      env:{...env,NODE_OPTIONS:`--import=${pathToFileURL(join(root,'fetch-stub.mjs')).href}`,OPENROUTER_API_KEY:KEY,FIXTURE_FETCH_LOG:fetchLog,...extra}});
    const calls=readFileSync(fetchLog,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
    return {...r,calls};
  };
  const rows=()=>readFileSync(join(root,log),'utf8').trim().split('\n').map(JSON.parse);
  return {root,home,env,design,project,options,rerank,searcher,search,rows,log:join(root,log)};
}

/** A transport standing in for OpenRouter: counts what is in flight, holds the first `hold` requests until all are in. */
function transportStub(respond,{hold=0}={}) {
  const calls=[];let inFlight=0,peak=0;const waiting=[];
  const transport=async(url,init)=>{
    const call={url,init,body:JSON.parse(init.body)};calls.push(call);
    inFlight++;peak=Math.max(peak,inFlight);
    try {
      if(hold&&calls.length<=hold)await new Promise(release=>{waiting.push(release);if(waiting.length===hold)for(const w of waiting.splice(0))w();});
      return await respond(call,calls.length);
    }finally { inFlight--; }
  };
  return {transport,calls,peak:()=>peak};
}
const jevOptions=(stub,extra={})=>({env:{OPENROUTER_API_KEY:KEY},transport:stub.transport,timeoutMs:500,sleep:async()=>{},...extra});
const noKey=(stub,text)=>{
  assert.equal(text.includes(KEY),false,'the key appears only in the bearer header');
  for(const call of stub.calls)assert.equal(JSON.stringify({url:call.url,body:call.body,method:call.init.method}).includes(KEY),false);
};

test('production asks the registered question unchanged',()=>{
  assert.equal(QUESTION_SHA256,REGISTERED);
});

test('a design-map search reranks the fused window by Jev Nouls with 50 pairs in flight, ties in fused order and an unscored pair last',async t=>{
  const f=fixture(t),plain=f.searcher(f.design),mini=f.searcher(f.design,{rerank:f.rerank});
  const fused=await plain.search(QUERY,{max:ENTRIES}),window=fused.slice(0,50),failing=passage(window[7]);
  const stub=transportStub(call=>reply(call.body.state.candidate===failing?{error:'down'}:answer(noulOf(call.body.state.candidate)),call.body.state.candidate===failing?503:200),{hold:50});
  const warnings=[],ranked=f.searcher(f.design,{rerank:f.rerank,jev:jevOptions(stub),warn:m=>warnings.push(m)});
  let ranking;
  const hits=await ranked.search(QUERY,{max:ENTRIES,onTrace:(rows,r)=>{ranking=r;}});
  const expected=[...window.filter(e=>e!==window[7])].sort((a,b)=>noulOf(passage(b))-noulOf(passage(a))).concat([window[7]],fused.slice(50));
  assert.deepEqual(codes(hits),codes(expected));
  assert.notDeepEqual(codes(hits),codes(await mini.search(QUERY,{max:ENTRIES})),'the fixture orders differ, so the assertion proves Jev ranked');
  assert.equal(hits[49].code,window[7].code);assert.equal(hits[49].rerank_score,null);
  assert.equal(hits[0].rerank_score,1);
  assert.deepEqual(ranking,{reranker:'jev'});assert.deepEqual(ranked.notices(),[]);assert.deepEqual(warnings,[]);
  assert.equal(stub.peak(),50,'every pair of the window is in flight together');
  assert.equal(stub.calls.length,51,'50 pairs and the failing pair\'s one retry');
  for(const call of stub.calls) {
    assert.equal(call.url,JEV_ENDPOINT);assert.equal(call.init.method,'POST');
    assert.equal(call.init.headers.authorization,`Bearer ${KEY}`);
    assert.deepEqual(call.body,{model:JEV_MODEL,state:{query:QUERY,candidate:call.body.state.candidate},questions:QUESTIONS});
  }
  assert.deepEqual(new Set(stub.calls.map(c=>c.body.state.candidate)),new Set(window.map(passage)));
  noKey(stub,JSON.stringify([ranked.notices(),warnings]));
});

// A session stop (401, 403, a wrong snapshot) ends the fan-out at its 50 first attempts; a retryable failure (a
// timeout, 429 after its retry, 5xx) retries only until the recipe's fourth consecutive failure stops the rest, so
// a dead provider costs one round, not two.
for(const [name,respond,reason,calls] of [
  ['a request times out',()=>new Promise(()=>{}),'timeout',[50,54]],
  ['the provider answers 401',()=>reply({},401),'unauthorized',[50,50]],
  ['the provider answers 403',()=>reply({},403),'unauthorized',[50,50]],
  ['the provider answers 429 after its retry',()=>new Response('{}',{status:429,headers:{'retry-after':'0'}}),'rate-limited',[51,54]],
  ['the provider answers 5xx',()=>reply({},503),'http-503',[50,54]],
  ['a response names another snapshot',call=>reply(answer(noulOf(call.body.state.candidate),'typesafe/jev-1.14-20260101')),'unexpected-model',[50,50]],
])test(`${name}: the search returns the cross-encoder order with a notice and no error`,async t=>{
  const f=fixture(t),mini=f.searcher(f.design,{rerank:f.rerank}),expected=codes(await mini.search(QUERY,{max:ENTRIES}));
  const stub=transportStub(respond),warnings=[];
  const ranked=f.searcher(f.design,{rerank:f.rerank,jev:jevOptions(stub),warn:m=>warnings.push(m)});
  let ranking;
  assert.deepEqual(codes(await ranked.search(QUERY,{max:ENTRIES,onTrace:(rows,r)=>{ranking=r;}})),expected);
  assert.deepEqual(ranking,{reranker:'cross-encoder',jev_fallback:reason});
  assert.deepEqual(ranked.notices(),[`jev reranker: ${reason}; using the cross-encoder order`]);
  assert.deepEqual(warnings,[`design-map: jev reranker: ${reason}; using the cross-encoder order`]);
  assert.ok(stub.calls.length>=calls[0]&&stub.calls.length<=calls[1],`${stub.calls.length} requests`);
  noKey(stub,JSON.stringify([ranked.notices(),warnings,ranking]));
});

test('a missing key sends nothing and keeps the cross-encoder order with a notice',async t=>{
  const f=fixture(t),mini=f.searcher(f.design,{rerank:f.rerank}),stub=transportStub(()=>reply(answer(1)));
  const ranked=f.searcher(f.design,{rerank:f.rerank,jev:jevOptions(stub,{env:{}}),warn:()=>{}});
  assert.deepEqual(codes(await ranked.search(QUERY,{max:ENTRIES})),codes(await mini.search(QUERY,{max:ENTRIES})));
  assert.match(ranked.notices()[0],/missing-credentials/);assert.equal(stub.calls.length,0);
});

test('an unauthorized or mis-snapshotted session stops sending; a transient failure rests, then tries again',async t=>{
  const f=fixture(t);
  let mode='401';
  const stub=transportStub(call=>mode==='401'?reply({},401):mode==='503'?reply({},503):reply(answer(noulOf(call.body.state.candidate))));
  let clock=0;
  const ranked=f.searcher(f.design,{rerank:f.rerank,jev:jevOptions(stub,{now:()=>clock,cooldownMs:1000}),warn:()=>{}});
  await ranked.search(QUERY,{max:5});assert.equal(stub.calls.length,50);
  mode='ok';
  await ranked.search(QUERY,{max:5});assert.equal(stub.calls.length,50,'a session stop sends nothing more');
  assert.match(ranked.notices()[0],/unauthorized/);
  mode='503';
  const resting=transportStub(call=>mode==='503'?reply({},503):reply(answer(noulOf(call.body.state.candidate))));
  const rests=f.searcher(f.design,{rerank:f.rerank,jev:jevOptions(resting,{now:()=>clock,cooldownMs:1000}),warn:()=>{}});
  await rests.search(QUERY,{max:5});const sent=resting.calls.length;
  mode='ok';
  await rests.search(QUERY,{max:5});assert.equal(resting.calls.length,sent,'rests after a search with no scored pair');
  assert.match(rests.notices()[0],/resting/);
  clock=1001;
  let ranking;
  await rests.search(QUERY,{max:5,onTrace:(rows,r)=>{ranking=r;}});
  assert.equal(resting.calls.length,sent+50);assert.deepEqual(ranking,{reranker:'jev'});assert.deepEqual(rests.notices(),[]);
});

test('a project-map searcher without the leg, and a design map without embeddings, send nothing',async t=>{
  const f=fixture(t),stub=transportStub(()=>reply(answer(1)));
  const project=f.searcher(f.project,{rerank:f.rerank});
  assert.equal((await project.search(QUERY,{max:3})).length,3);assert.equal(stub.calls.length,0);
  rmSync(join(f.design,'index-embeddings.json'));
  const lexical=f.searcher(f.design,{rerank:f.rerank,jev:jevOptions(stub),warn:()=>{}});
  let ranking;
  assert.ok((await lexical.search(QUERY,{max:3,onTrace:(rows,r)=>{ranking=r;}})).length);
  assert.equal(stub.calls.length,0);assert.deepEqual(ranking,{reranker:null});assert.equal(lexical.notices().length,1);
});

test('CLI: the design map reranks by Jev under --hybrid --rerank and the query log names the reranker; the project map sends nothing',async t=>{
  const f=fixture(t),plain=f.searcher(f.design);
  const fused=await plain.search(QUERY,{max:ENTRIES}),window=fused.slice(0,50);
  const expected=codes([...window].sort((a,b)=>noulOf(passage(b))-noulOf(passage(a))).concat(fused.slice(50)));
  const design=f.search([QUERY,'--hybrid','--rerank','--json','--max',String(ENTRIES)]);
  assert.equal(design.status,0,design.stderr);assert.equal(design.stderr,'');
  assert.deepEqual(JSON.parse(design.stdout).map(r=>r.code),expected);
  assert.equal(design.calls.length,50);
  for(const call of design.calls) { assert.equal(call.headers.authorization,`Bearer ${KEY}`);assert.equal(JSON.parse(call.body).model,JEV_MODEL); }
  const project=f.search([QUERY,'--map','project','--hybrid','--rerank','--json']);
  assert.equal(project.status,0,project.stderr);assert.deepEqual(project.calls,[]);
  const both=f.search([QUERY,'--map','all','--hybrid','--rerank','--json','--max','6']);
  assert.equal(both.status,0,both.stderr);assert.equal(both.calls.length,50);
  const rows=JSON.parse(both.stdout);
  assert.deepEqual(rows.map(r=>r.map),['design','project','design','project','design','project'],'two rerankers interleave by rank, never by score');
  const plainSearch=f.search([QUERY,'--hybrid','--json','--max','1']);
  assert.equal(plainSearch.status,0,plainSearch.stderr);assert.deepEqual(plainSearch.calls,[],'without --rerank the leg stays off');
  const log=f.rows();
  assert.deepEqual(log.map(r=>r.reranker),[{design:'jev'},{project:'cross-encoder'},{design:'jev',project:'cross-encoder'},{design:null}]);
  assert.ok(log.every(r=>!('jev_fallback' in r)));
  assert.equal(readFileSync(f.log,'utf8').includes(KEY),false);
});

test('CLI: a provider refusal falls back to the cross-encoder order, says so once and logs the reason without the key',async t=>{
  const f=fixture(t),mini=f.searcher(f.design,{rerank:f.rerank}),expected=codes(await mini.search(QUERY,{max:ENTRIES}));
  const r=f.search([QUERY,'--hybrid','--rerank','--json','--max',String(ENTRIES)],{FIXTURE_FETCH_MODE:'401'});
  assert.equal(r.status,0,r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).map(e=>e.code),expected);
  assert.equal(r.stderr,'design-map: jev reranker: unauthorized; using the cross-encoder order\n');
  const [row]=f.rows();
  assert.deepEqual(row.reranker,{design:'cross-encoder'});assert.deepEqual(row.jev_fallback,{design:'unauthorized'});
  assert.equal((r.stdout+r.stderr+readFileSync(f.log,'utf8')).includes(KEY),false);
});

test('CLI: a project whose config leaves the leg off sends nothing; a non-boolean switch is refused by name',async t=>{
  const f=fixture(t,{jev:false});
  const r=f.search([QUERY,'--hybrid','--rerank','--json','--max','3']);
  assert.equal(r.status,0,r.stderr);assert.deepEqual(r.calls,[]);
  assert.deepEqual([...f.rows().at(-1).top10].length,10);
  assert.deepEqual(validate({orbit:1,name:'demo',branches:{base:'main',protected:['main']},designMap:{rerank:{jev:'yes'}}}),['designMap.rerank.jev: true or false']);
  assert.deepEqual(validate({orbit:1,name:'demo',branches:{base:'main',protected:['main']},designMap:{rerank:{jev:true}}}),[]);
});

test('MCP: the handler turns the leg on for the design map alone; without a fused list it sends nothing and the row names no reranker',async t=>{
  const f=fixture(t);
  const previousFetch=globalThis.fetch,previousKey=process.env.OPENROUTER_API_KEY;
  const calls=[];globalThis.fetch=async(...args)=>{calls.push(args);throw new Error('unexpected request');};
  process.env.OPENROUTER_API_KEY=KEY;
  t.after(()=>{globalThis.fetch=previousFetch;if(previousKey===undefined)delete process.env.OPENROUTER_API_KEY;else process.env.OPENROUTER_API_KEY=previousKey;});
  const errors=[],error=console.error;console.error=m=>errors.push(String(m));t.after(()=>{console.error=error;});
  const handle=createHandler(f.design,{log:f.log,projectDir:f.project,jev:true});t.after(()=>handle.close());
  await handle({jsonrpc:'2.0',id:0,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'fixture',version:'1'}}});
  for(const source of ['design','project','all']) {
    const r=await handle({jsonrpc:'2.0',id:source,method:'tools/call',params:{name:'search',arguments:{query:QUERY,source,max:3}}});
    assert.equal(r.result.isError,false,JSON.stringify(r));
  }
  assert.deepEqual(calls,[]);
  assert.deepEqual(f.rows().map(r=>r.reranker),[{design:null},{project:null},{design:null,project:null}]);
  assert.equal(readFileSync(f.log,'utf8').includes(KEY),false);assert.equal(errors.join('\n').includes(KEY),false);
});
