import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync, symlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnExited } from './helpers/child-status.mjs';
import { stringify } from 'yaml';
import { withoutOrbitEnv, adoptFixture } from './helpers/ops-fixture.mjs';
import { readMap, mapHash } from '../ops/design_map.mjs';
import { prepare, inventory, dryCandidates, rank, canonical, sha, aggregate, validateLabel, exportPublic, verifyPrivate, save, reviewPairs, collect, reserveAttempt } from '../docs/research/design-map-depth/audit.mjs';

const repo=resolve(import.meta.dirname,'..'),cli=join(repo,'docs/research/design-map-depth/audit.mjs');
function fixture(t,{queries=[]}={}) {
  const root=mkdtempSync(join(tmpdir(),'orbit-depth-audit-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  const dir=join(root,'map'),study=join(root,'study'),pub=join(root,'public.json'),home=join(root,'home');
  mkdirSync(dir);mkdirSync(home);adoptFixture(root,{backlog:false,chain:false,adapter:false});
  const source=JSON.parse(readFileSync(join(repo,'tests/fixtures/design-map-depth/audit.json')));
  for(const e of [source.base,...source.variants.map(v=>({...source.base,...v}))]){
    const file=join(dir,'entries',e.domain,e.code+'.md');mkdirSync(join(file,'..'),{recursive:true});writeFileSync(file,'---\n'+stringify(e)+'---\n\nSynthetic body.\n');
  }
  const m=readMap(dir);assert.deepEqual(m.faults,[]);
  writeFileSync(join(dir,'index-embeddings.json'),JSON.stringify({version:1,hash:mapHash(m.files),model:'fixture/model',command_hash:'a'.repeat(64),dimension:2,codes:m.entries.map(e=>e.code),vectors:m.entries.map(()=>[1,0])}));
  const q=join(root,'queries.json');writeFileSync(q,JSON.stringify({version:1,queries}));
  const before=inventory(dir),freeze=prepare(study,dir,{queries:q});assert.deepEqual(inventory(dir),before);
  const audit=join(study,'audit'),selection=readLines(join(audit,'selection.jsonl')),pairs=reviewPairs(study);
  const env={...withoutOrbitEnv(),HOME:home,CODEX_HOME:join(home,'.codex')};delete env.NODE_OPTIONS;
  const run=(...args)=>spawnExited(process.execPath,[cli,...args],{cwd:root,env,encoding:'utf8'});
  return {root,dir,study,pub,audit,selection,pairs,freeze,run};
}
const readLines=p=>readFileSync(p,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
function label(p,value='unresolved',changes={}) {
  return {schema_version:1,pair_id:p.id,label:value,procedure:value==='duplicate'?true:null,applicability:value==='duplicate'?true:null,
    exceptions:value==='duplicate'?true:null,conflict:value==='conflicting'?true:value==='duplicate'?false:null,
    reviewer:'fixture-reviewer',session:'fixture-session',reviewed_at:'2026-10-31T00:00:00Z',rationale:'Synthetic fixture reviewed.',reviewed:true,...changes};
}

test('real dedup dry run writes only scratch review and preserves original and snapshot bytes',t=>{
  const f=fixture(t),original=inventory(f.dir),snapshot=inventory(join(f.audit,'snapshot'));
  const r=dryCandidates(f.audit);assert.equal(r.applied,0);assert.ok(r.pairs.some(p=>p.token_overlap<0.8));assert.ok(r.pairs.some(p=>p.action==='merge'));
  assert.deepEqual(inventory(f.dir),original);assert.deepEqual(inventory(join(f.audit,'snapshot')),snapshot);
  assert.equal(existsSync(join(f.dir,'dedup-review.json')),false);assert.equal(existsSync(join(f.audit,'snapshot/dedup-review.json')),false);
  assert.equal(existsSync(join(f.audit,'scratch-map/dedup-review.json')),true);
  assert.throws(()=>prepare(f.study,f.dir),/already exists/);
});

test('seeded frames, saved orders and all four labels reproduce public totals; missing labels stay unresolved',t=>{
  const f=fixture(t),[p1,p2,p3]=f.pairs,labels=[label(p1,'duplicate'),label(p2,'related',{procedure:true,applicability:false,exceptions:true,conflict:false}),label(p3,'conflicting')];
  save(join(f.audit,'labels.jsonl'),labels,{jsonl:true});
  const out=exportPublic(f.study,{publicFile:f.pub});assert.equal(out.status,'incomplete');
  assert.equal(out.totals.candidates.duplicate,1);assert.equal(out.totals.candidates.related,1);assert.equal(out.totals.candidates.conflicting,1);
  assert.equal(out.totals.candidates.unresolved,f.selection[0].selected.length-3);assert.equal(out.totals.links.unresolved,1);
  assert.deepEqual(verifyPrivate(f.study,{publicFile:f.pub,checkpoint:true}),out);
  assert.throws(()=>verifyPrivate(f.study,{publicFile:f.pub}));
  for(const s of f.selection){assert.deepEqual(s.selected,rank(s.frame).slice(0,s.limit));assert.deepEqual(s.order,rank(s.selected,'order'));}
  labels.push(...f.pairs.slice(3).map(p=>label(p)));save(join(f.audit,'labels.jsonl'),labels,{jsonl:true});
  exportPublic(f.study,{publicFile:f.pub});assert.equal(verifyPrivate(f.study,{publicFile:f.pub}).status,'complete');
  labels[0].rationale+=' Changed after seal.';save(join(f.audit,'labels.jsonl'),labels,{jsonl:true});assert.throws(()=>exportPublic(f.study,{publicFile:f.pub}));
});

test('extra conditions cannot receive duplicate labels; conflicting and unknown labels fail closed',t=>{
  const f=fixture(t),p=f.pairs[0];
  assert.throws(()=>validateLabel(label(p,'duplicate',{applicability:false})),/all three/);
  assert.throws(()=>validateLabel(label(p,'conflicting',{conflict:null})),/affirmative/);
  assert.throws(()=>validateLabel(label(p,'unknown')));
  assert.throws(()=>validateLabel({...label(p),payload:'private'}));
  assert.throws(()=>aggregate(f.selection,f.pairs,[label(p),label(p)],[]),/duplicate label/);
});

test('missing lists keep selected denominator and strict verification refuses them',t=>{
  const f=fixture(t,{queries:[{id:'q1',question:'When is publication safe?'}]});
  save(join(f.audit,'labels.jsonl'),f.pairs.map(p=>label(p)),{jsonl:true});
  const p=exportPublic(f.study,{publicFile:f.pub});assert.equal(p.totals.top5.selected_lists,1);assert.equal(p.totals.top5.missing_lists,1);assert.equal(p.totals.top5.denominator,0);
  assert.equal(verifyPrivate(f.study,{publicFile:f.pub,checkpoint:true}).status,'incomplete');assert.throws(()=>verifyPrivate(f.study,{publicFile:f.pub}));
});

test('top-five pair labels preserve conflict and duplicate slot occupancy with explicit denominators',()=>{
  const selection=[{},{},{selected:['q'],order:['q']}],pairs=[
    {id:'a'.repeat(64),group:'top5',context:'q',left:'A',right:'B'},
    {id:'b'.repeat(64),group:'top5',context:'q',left:'A',right:'C'},
    {id:'c'.repeat(64),group:'top5',context:'q',left:'B',right:'C'}];
  const p=aggregate(selection,pairs,[label(pairs[0],'duplicate'),label(pairs[1],'conflicting')],[{qid:'q',hits:[1,2,3]}]);
  assert.equal(p.top5.denominator,3);assert.equal(p.top5.unresolved,1);assert.equal(p.top5.missing_labels,1);
  assert.equal(p.top5.occupancy[0].duplicate_slots,2);assert.equal(p.top5.occupancy[0].conflicting_slots,2);assert.equal(p.top5.lists_with_conflicts,1);
});

for(const kind of ['snapshot','selection','pairs','labels','public'])test(`verification rejects ${kind} tampering`,t=>{
  const f=fixture(t);exportPublic(f.study,{publicFile:f.pub});
  if(kind==='snapshot')writeFileSync(join(f.audit,'snapshot/index-embeddings.json'),'{}');
  if(kind==='selection'){const s=f.selection;s[0].order.reverse();save(join(f.audit,'selection.jsonl'),s,{jsonl:true});}
  if(kind==='pairs')save(join(f.audit,'pairs.jsonl'),f.pairs.slice(1),{jsonl:true});
  if(kind==='labels')save(join(f.audit,'labels.jsonl'),[label(f.pairs[0],'unknown')],{jsonl:true});
  if(kind==='public'){const p=JSON.parse(readFileSync(f.pub));p.private_text='sensitive';save(f.pub,p);}
  assert.throws(()=>verifyPrivate(f.study,{publicFile:f.pub,checkpoint:true}));
});

test('CLI refuses unknown arguments, missing private evidence and apply; no private content in errors',t=>{
  const f=fixture(t);
  for(const args of [['--apply'],['--verify-private',join(f.root,'missing')],['--verify-public','extra']]) {
    const r=f.run(...args);assert.equal(r.status,1);assert.doesNotMatch(r.stderr,/TEST-1|When is|orbit-depth-audit-/);
  }
});

test('scratch symlinks refuse before writes and network requires grant and frozen runtime',async t=>{
  const f=fixture(t),outside=join(f.root,'outside');writeFileSync(outside,'untouched');
  const review=join(f.audit,'scratch-map/dedup-review.json');rmSync(review);symlinkSync(outside,review);
  assert.throws(()=>dryCandidates(f.audit));assert.equal(readFileSync(outside,'utf8'),'untouched');
  await assert.rejects(collect(f.study),/grant/);assert.equal(existsSync(join(f.audit,'network.json')),false);
});

test('frozen replay verifies transport scores and private labels reproduce complete top-five totals',async t=>{
  const { buildRequest, JEV_SNAPSHOT, passage }=await import('../ops/design_map_jev.mjs');
  const f=fixture(t,{queries:[{id:'q1',question:'When is publication safe?'}]}),map=readMap(join(f.audit,'snapshot'));
  const active=map.entries.filter(e=>e.status!=='deprecated');
  const hits=active.map(e=>({code:e.code,card_sha256:sha(map.files.find(x=>x.path===e.path).bytes),score:0.9,bm25_rank:1,vector_rank:1}));
  const replay={schema_version:1,qid:'q1',query:'When is publication safe?',ranking:{reranker:'jev'},notices:[],hits,
    attempts:active.map(e=>({request:buildRequest('When is publication safe?',passage(e)),status:200,response:{model:JEV_SNAPSHOT,answers:{relevant:{type:'noul',noul:0.9}},usage:{cost:0.00001}}}))};
  save(join(f.audit,'replays',sha('q1')+'.json'),replay);
  save(join(f.audit,'top5.jsonl'),[{schema_version:1,qid:'q1',query_sha256:sha(replay.query),map_sha256:f.freeze.map_sha256,config_sha256:f.freeze.config_sha256,
    reranker:'jev',fallback:null,unscored:0,hits,replay_sha256:sha(canonical(replay))}],{jsonl:true});
  const pairs=reviewPairs(f.study);save(join(f.audit,'labels.jsonl'),pairs.map(p=>label(p)),{jsonl:true});
  const pub=exportPublic(f.study,{publicFile:f.pub});assert.equal(pub.status,'complete');assert.equal(pub.totals.top5.denominator,6);assert.equal(pub.totals.top5.unresolved,6);
  assert.equal(verifyPrivate(f.study,{publicFile:f.pub}).status,'complete');
  replay.attempts[0].response.answers.relevant.noul=0.1;save(join(f.audit,'replays',sha('q1')+'.json'),replay);
  assert.throws(()=>verifyPrivate(f.study,{publicFile:f.pub}));
  const top=readLines(join(f.audit,'top5.jsonl'));top[0].replay_sha256=sha(canonical(replay));save(join(f.audit,'top5.jsonl'),top,{jsonl:true});
  assert.throws(()=>reviewPairs(f.study),'even rehashed transport must agree with top-five scores');
});

test('privacy rejects raw identifiers, private filenames and normalized twelve-word source shingles',async t=>{
  const { privacy,verifyPublic }=await import('../docs/research/design-map-depth/audit.mjs');const f=fixture(t),map=readMap(f.dir);
  assert.throws(()=>privacy({map},map.entries[0].code),/identifier/);
  assert.throws(()=>privacy({map},map.entries[0].path),/filename/);
  const words=map.files[0].bytes.toString('utf8').toLowerCase().match(/[\p{L}\p{N}]+/gu).slice(0,12).join(' ');
  assert.throws(()=>privacy({map},words),/shingle/);
  const p=exportPublic(f.study,{publicFile:f.pub});assert.equal(verifyPublic(f.pub).status,'incomplete');
  p.totals.candidates.denominator++;save(f.pub,p);assert.throws(()=>verifyPublic(f.pub));
});


test('transport reservation refuses attempt 3001, unknown cost and a dollar-cap crossing before mutation',()=>{
  const n={attempts:2999,cost_usd:0,upper_bound_usd:0};assert.ok(reserveAttempt(n,'{}')>0);assert.equal(n.attempts,3000);
  const saved={...n};assert.throws(()=>reserveAttempt(n,'{}'),/budget/);assert.deepEqual(n,saved);
  for(const bad of [{attempts:0,cost_usd:null,upper_bound_usd:0},{attempts:0,cost_usd:1.99,upper_bound_usd:2}]) {
    const before={...bad};assert.throws(()=>reserveAttempt(bad,'{}'),/budget/);assert.deepEqual(bad,before);
  }
});


test('preparation rejects source/study overlap before creating anything in the source map',t=>{
  const f=fixture(t),before=inventory(f.dir);
  assert.throws(()=>prepare(join(f.dir,'private-study'),f.dir),/disjoint/);
  assert.equal(existsSync(join(f.dir,'private-study')),false);assert.deepEqual(inventory(f.dir),before);
});
