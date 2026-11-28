import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { stringify } from 'yaml';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { readMap, mapHash } from '../ops/design_map.mjs';
import { writeEmbeddings } from '../ops/design_map_vectors.mjs';
import { designMapBrief } from '../lib/design-map-brief.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const repo=resolve(import.meta.dirname,'..');
function fixture(t,{binary=false}={}) {
  const root=mkdtempSync(join(tmpdir(),'orbit-map-dedup-')),dir=join(root,'map'),home=join(root,'home');
  mkdirSync(home);mkdirSync(dir);t.after(()=>rmSync(root,{recursive:true,force:true}));
  const env={...withoutOrbitEnv(),HOME:home,CODEX_HOME:join(home,'.codex')};delete env.NODE_OPTIONS;
  assert.equal(spawnExited('git',['init','-q',root],{env}).status,0);hermeticGit(root);
  adoptFixture(root,{backlog:false,chain:false,adapter:false,extra:{designMap:{dir:'map'}}});
  const base={code:'TEST-1-KEEP',title:'Publish safely',kind:'rule',domain:'concurrency',source_form:'prose',
    directive:'Wait for readiness before publishing.',rationale:'Avoid races.',problem:'',applies_when:'',does_not_apply_when:'',trade_off:'',
    check:'Readiness precedes publication.',anti_pattern:'',tags:['readiness'],confidence:'stated',
    citations:[{book:'Fixture',file:'rules.md',chapter:'1',lines:[1,2]}]};
  const entries=[base,{...base,code:'TEST-2-COPY',confidence:'inferred'},
    {...base,code:'TEST-3-NEAR',directive:'Confirm ownership before discarding stale results.'},
    {...base,code:'TEST-4-DOMAIN',domain:'security'},
    {...base,code:'TEST-5-UNRELATED',directive:'Measure latency before tuning allocation.'}];
  const put=e=>{const file=join(dir,'entries',e.domain,e.code+'.md');mkdirSync(join(file,'..'),{recursive:true});writeFileSync(file,'---\n'+stringify(e)+'---\n\n# Original body\n');return file;};
  entries.forEach(put);
  const save=()=>{
    const map=readMap(dir),saved={version:1,hash:mapHash(map.files),model:'fixture/model',command_hash:'a'.repeat(64),dimension:3,
      codes:map.entries.map(e=>e.code),vectors:[[1,0,0],[1,0,0],[0.95,Math.sqrt(1-0.95**2),0],[1,0,0],[0,0,1]]};
    if(binary)writeEmbeddings(dir,saved);else writeFileSync(join(dir,'index-embeddings.json'),JSON.stringify(saved));
  };
  save();
  const run=(...args)=>spawnExited(join(repo,'bin/orbit'),['design-map',...args,'--dir',dir],{env,cwd:root,encoding:'utf8'});
  return {root,dir,env,entries,put,save,run};
}
const ok=r=>{assert.equal(r.status,0,r.stderr||r.stdout);return r.stdout;};

test('dedup reports same-domain cosine candidates, applies only lexical duplicates, and preserves all files',t=>{
  const f=fixture(t),before=readMap(f.dir).files;
  const report=JSON.parse(ok(f.run('dedup')));
  assert.equal(report.threshold,0.92);assert.equal(report.applied,0);
  assert.deepEqual(report.pairs.map(p=>[p.winner,p.loser,p.action]),[
    ['TEST-1-KEEP','TEST-3-NEAR','review'],['TEST-1-KEEP','TEST-2-COPY','merge'],['TEST-3-NEAR','TEST-2-COPY','review']]);
  assert.equal(report.pairs.find(p=>p.action==='merge').token_overlap,1);
  assert.deepEqual(readMap(f.dir).files,before);
  const review=JSON.parse(readFileSync(join(f.dir,'dedup-review.json'),'utf8'));
  assert.equal(review.pairs.length,2);assert.ok(review.pairs.every(p=>p.action==='review'));
  const applied=JSON.parse(ok(f.run('dedup','--apply')));assert.equal(applied.applied,1);
  const map=readMap(f.dir);assert.deepEqual(map.faults,[]);assert.equal(map.entries.length,5);
  const loser=map.entries.find(e=>e.code==='TEST-2-COPY');assert.equal(loser.status,'deprecated');assert.equal(loser.duplicate_of,'TEST-1-KEEP');
  assert.match(readFileSync(join(f.dir,loser.path),'utf8'),/# Original body\n$/);
  for(const file of before)if(!file.path.endsWith('/TEST-2-COPY.md'))assert.deepEqual(readFileSync(join(f.dir,file.path)),file.bytes);
  assert.equal(f.run('dedup').status,1,'changed map must refuse stale embeddings');
});

test('dedup honors the cosine threshold with binary embeddings and rejects invalid thresholds before writing',t=>{
  const f=fixture(t,{binary:true});
  const report=JSON.parse(ok(f.run('dedup','--threshold','0.99')));
  assert.deepEqual(report.pairs.map(p=>[p.winner,p.loser]),[['TEST-1-KEEP','TEST-2-COPY']]);
  rmSync(join(f.dir,'dedup-review.json'));
  for(const value of ['nope','-1','1.01','Infinity',''])assert.equal(f.run('dedup','--threshold',value).status,1,value);
  assert.equal(existsSync(join(f.dir,'dedup-review.json')),false);
});

test('dedup uses confidence before code, accepts exactly 80 percent token overlap and skips deprecated entries',t=>{
  const f=fixture(t);
  f.put({...f.entries[0],confidence:'inferred',directive:'Check ownership before publishing'});
  f.put({...f.entries[1],confidence:'stated',directive:'Check ownership before publishing results'});
  f.put({...f.entries[2],status:'deprecated',duplicate_of:'TEST-2-COPY'});f.save();
  const report=JSON.parse(ok(f.run('dedup','--apply')));
  assert.deepEqual(report.pairs.map(p=>[p.winner,p.loser,p.token_overlap,p.action]),[['TEST-2-COPY','TEST-1-KEEP',0.8,'merge']]);
  assert.equal(readMap(f.dir).entries.find(e=>e.code==='TEST-1-KEEP').duplicate_of,'TEST-2-COPY');
});

test('equal confidence keeps the earlier code and never creates a duplicate chain',t=>{
  const f=fixture(t);f.put({...f.entries[1],confidence:'stated'});f.put({...f.entries[0],code:'TEST-3-NEAR'});f.save();
  const report=JSON.parse(ok(f.run('dedup','--apply')));assert.equal(report.applied,2);
  const retired=readMap(f.dir).entries.filter(e=>e.status==='deprecated');
  assert.deepEqual(retired.map(e=>[e.code,e.duplicate_of]),[['TEST-2-COPY','TEST-1-KEEP'],['TEST-3-NEAR','TEST-1-KEEP']]);
});

test('applied duplicate is absent from search, directives and study snippets while MCP get retains it',t=>{
  const f=fixture(t);ok(f.run('hash'));ok(f.run('dedup','--apply'));
  for(const output of [ok(f.run('search','readiness','--json')),ok(f.run('render','directives','--domain','concurrency','--max','20')),
    designMapBrief({designMap:{dir:f.dir}},{domains:['concurrency'],snippet:true})])assert.doesNotMatch(output,/TEST-2-COPY/);
  const messages=[{jsonrpc:'2.0',id:0,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'fixture',version:'1'}}},
    {jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'get',arguments:{code:'TEST-2-COPY'}}}];
  const r=spawnExited(join(repo,'bin/orbit'),['design-map','mcp','--dir',f.dir],{env:f.env,cwd:f.root,input:messages.map(JSON.stringify).join('\n')+'\n',encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);const reply=JSON.parse(r.stdout.trim().split('\n')[1]);
  assert.equal(reply.result.isError,false);assert.match(reply.result.content[0].text,/duplicate_of: TEST-1-KEEP/);
});

for(const mode of ['stale','linked vectors','linked review'])test(`dedup refuses ${mode} before editing entries`,t=>{
  const f=fixture(t,{binary:true}),before=readMap(f.dir).files,outside=join(f.root,'outside');writeFileSync(outside,'untouched');
  if(mode==='stale')f.put({...f.entries[0],title:'Changed'});
  if(mode==='linked vectors'){rmSync(join(f.dir,'index-vectors.f32'));symlinkSync(outside,join(f.dir,'index-vectors.f32'));}
  if(mode==='linked review')symlinkSync(outside,join(f.dir,'dedup-review.json'));
  const current=readMap(f.dir).files,r=f.run('dedup','--apply');assert.equal(r.status,1,r.stdout);
  assert.deepEqual(readMap(f.dir).files,current);assert.equal(readFileSync(outside,'utf8'),'untouched');assert.equal(before.length,current.length);
});

test('a transitive cosine neighbor is reviewed rather than linked through a retired winner',t=>{
  const f=fixture(t);f.put({...f.entries[1],confidence:'stated'});f.put({...f.entries[0],code:'TEST-3-NEAR'});f.save();
  const file=join(f.dir,'index-embeddings.json'),saved=JSON.parse(readFileSync(file,'utf8'));
  saved.vectors[1]=[0.95,Math.sqrt(1-0.95**2),0];saved.vectors[2]=[0.805,Math.sqrt(1-0.805**2),0];writeFileSync(file,JSON.stringify(saved));
  const report=JSON.parse(ok(f.run('dedup','--apply')));
  assert.deepEqual(report.pairs.map(p=>[p.winner,p.loser,p.action]),[['TEST-1-KEEP','TEST-2-COPY','merge'],['TEST-2-COPY','TEST-3-NEAR','review']]);
  assert.equal(report.applied,1);assert.equal(readMap(f.dir).entries.find(e=>e.code==='TEST-3-NEAR').status,undefined);
});

test('overlapping candidates report only the selected merge target for an already-retired loser',t=>{
  const f=fixture(t);f.put({...f.entries[1],confidence:'stated'});f.put({...f.entries[0],code:'TEST-3-NEAR'});f.save();
  const file=join(f.dir,'index-embeddings.json'),saved=JSON.parse(readFileSync(file,'utf8'));
  saved.vectors[1]=[0.805,Math.sqrt(1-0.805**2),0];saved.vectors[2]=[0.95,Math.sqrt(1-0.95**2),0];writeFileSync(file,JSON.stringify(saved));
  const report=JSON.parse(ok(f.run('dedup','--apply')));
  assert.deepEqual(report.pairs.map(p=>[p.winner,p.loser,p.action]),[['TEST-1-KEEP','TEST-3-NEAR','merge'],['TEST-2-COPY','TEST-3-NEAR','review']]);
  assert.equal(report.applied,1);assert.equal(readMap(f.dir).entries.find(e=>e.code==='TEST-3-NEAR').duplicate_of,'TEST-1-KEEP');
});
