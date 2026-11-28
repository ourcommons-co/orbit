import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { stringify } from 'yaml';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { canonicalSection } from '../ops/design_map_library_sections.mjs';

const repo=resolve(import.meta.dirname,'..'),sha=s=>createHash('sha256').update(s).digest('hex');
const payload='# Publication\nWait for readiness before publication.\n\nKeep the entire final paragraph.';
const section='---\n'+stringify({source_id:'SRC-one',section_id:'SRC-one/ch01/s01',heading_path:['Concurrency','Publication']})+'---\n\n'+payload+'\n';
function fixture(t) {
  const root=mkdtempSync(join(tmpdir(),'orbit-library-sections-')),map=join(root,'map'),library=join(root,'library'),home=join(root,'home');
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  for(const p of [map,library,home])mkdirSync(p);
  const env={...withoutOrbitEnv(),HOME:home,CODEX_HOME:join(home,'.codex')};
  const git=(...args)=>{const r=spawnExited('git',['-C',map,...args],{env,encoding:'utf8'});assert.equal(r.status,0,r.stderr);return r.stdout.trim();};
  git('init','-q');hermeticGit(map,{env});
  const put=(path,text)=>{mkdirSync(join(path,'..'),{recursive:true});writeFileSync(path,text);};
  const entry={code:'TEST-1-READY',title:'Publish after readiness',kind:'rule',domain:'concurrency',source_form:'prose',
    directive:'Wait for readiness before publishing.',rationale:'Avoid races.',problem:'',applies_when:'',does_not_apply_when:'',trade_off:'',
    check:'Readiness precedes publish.',anti_pattern:'',tags:['readiness'],confidence:'stated',
    citations:[{book:'concurrency-book',file:'original.txt',chapter:'1',lines:[1,2]}]};
  put(join(map,'entries/concurrency/TEST-1-READY.md'),'---\n'+stringify(entry)+'---\n\n# Card\n');
  git('add','entries');git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','fixture');
  put(join(library,'map-bindings/index.json'),JSON.stringify([entry]));
  put(join(library,'canonical/SRC-one/ch01/s01.md'),section);
  put(join(library,'canonical/SRC-one/ch01/index.md'),`- [s01](s01.md) — Publication; prose; 20 tokens; ${sha(section)}\n`);
  const index='- [ch01](ch01/index.md)\n';put(join(library,'canonical/SRC-one/index.md'),index);
  const quality=JSON.stringify({canonical:[{path:'canonical/SRC-one/ch01/s01.md',sha256:sha(section)}]});
  put(join(library,'sources/SRC-one/quality.json'),quality);
  const manifest={version:'canonical-corpus/1',sources:[{source_id:'SRC-one',status:'pass-with-flags',format:'epub',map_codes:[entry.code],sections:1,index_sha256:sha(index),quality_sha256:sha(quality)},
    {source_id:'SRC-bad',status:'fail',format:'pdf',map_codes:[],sections:0,index_sha256:null}]};
  const save=()=>put(join(library,'manifest.json'),JSON.stringify(manifest));save();
  const run=()=>spawnExited(join(repo,'bin/orbit'),['design-map','library-sections',library,'--map',map],{cwd:root,env,encoding:'utf8'});
  return {root,map,library,env,git,put,run,manifest,save};
}

test('canonical section adaptation retains the whole payload without provenance metadata',()=>{
  assert.deepEqual(canonicalSection(section,'SRC-one'),{prefix:'SRC-one/ch01/s01',chapter:'Concurrency',section:'Publication',payload});
  assert.throws(()=>canonicalSection(section,'SRC-other'),/identity mismatch/);
});

test('library sections become map segments the sections search can serve',t=>{
  const f=fixture(t),r=f.run();assert.equal(r.status,0,r.stderr);
  const segments=JSON.parse(readFileSync(join(f.map,'segments.json'),'utf8')).books[0].segments;
  assert.deepEqual(segments,[{prefix:'SRC-one/ch01/s01',chapter:'Concurrency',section:'Publication',book:'concurrency-book',file:'original.txt',start:1,end:4}]);
  assert.equal(spawnExited('git',['init','-q',f.root],{env:f.env}).status,0);hermeticGit(f.root,{env:f.env});
  adoptFixture(f.root,{backlog:false,chain:false,adapter:false,extra:{designMap:{dir:f.map,sections:true}}});
  const input=[{jsonrpc:'2.0',id:0,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'fixture',version:'1'}}},
    {jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'search',arguments:{query:'readiness publication',source:'design'}}}].map(JSON.stringify).join('\n')+'\n';
  const search=spawnExited(join(repo,'bin/orbit'),['design-map','mcp','--dir',f.map],{cwd:f.root,env:f.env,input,encoding:'utf8'});
  assert.equal(search.status,0,search.stderr);
  const response=JSON.parse(search.stdout.trim().split('\n').at(-1));
  assert.equal(response.result.isError,false);
  assert.ok(response.result.content.some(c=>c.text===`Source section (design map; book: concurrency-book; file: original.txt; lines: 1–4)\n${payload}`),JSON.stringify(response));
});

test('library sections are never tracked in the map clone',t=>{
  const f=fixture(t);assert.equal(f.run().status,0);assert.equal(f.git('status','--porcelain'),'');
  const before=readFileSync(join(f.map,'segments.json'),'utf8');
  assert.equal(f.run().status,0,'rebuild is supported');
  assert.equal(readFileSync(join(f.map,'segments.json'),'utf8'),before);
  for(const path of ['sources/concurrency-book/original.txt','segments.json']) {
    f.git('add','-f',path);const r=f.run();assert.equal(r.status,1);assert.match(r.stderr,/refusing tracked/);
    assert.equal(readFileSync(join(f.map,'segments.json'),'utf8'),before);f.git('reset','-q','HEAD','--',path);
  }
});

test('failed and unsupported books are skipped and listed without reading their sources',t=>{
  const f=fixture(t);f.manifest.sources.push({source_id:'SRC-unsupported',status:'unsupported-format'});f.save();
  const r=f.run();assert.equal(r.status,0,r.stderr);
  assert.deepEqual(JSON.parse(r.stdout),{books:1,sections:1,skipped:[{source_id:'SRC-bad',status:'fail'},{source_id:'SRC-unsupported',status:'unsupported-format'}]});
});

for(const boundary of ['hash drift','escaping index','symlink output','unknown status','missing section'])test(`library sections refuse ${boundary} before copying private text`,t=>{
  const f=fixture(t);
  if(boundary==='hash drift')f.put(join(f.library,'canonical/SRC-one/ch01/s01.md'),section+'changed');
  if(boundary==='escaping index') {
    const index='- [outside](../../../outside.md)\n';f.put(join(f.library,'canonical/SRC-one/index.md'),index);
    f.manifest.sources[0].index_sha256=sha(index);f.save();
  }
  if(boundary==='symlink output')symlinkSync(f.library,join(f.map,'sources'));
  if(boundary==='unknown status'){f.manifest.sources[0].status='pending';f.save();}
  if(boundary==='missing section')rmSync(join(f.library,'canonical/SRC-one/ch01/s01.md'));
  const r=f.run();assert.equal(r.status,1);assert.match(r.stderr,/hash mismatch|escapes|symlink|unknown source status|ENOENT/);
  assert.equal(existsSync(join(f.map,'segments.json')),false);
});

test('multiple editions retain their book alias without losing either whole section',t=>{
  const f=fixture(t),second=section.replaceAll('SRC-one','SRC-two').replace('final paragraph','second edition');
  f.put(join(f.library,'canonical/SRC-two/ch01/s01.md'),second);
  f.put(join(f.library,'canonical/SRC-two/ch01/index.md'),'- [s01](s01.md) — Publication\n');
  const index='- [ch01](ch01/index.md)\n';f.put(join(f.library,'canonical/SRC-two/index.md'),index);
  const quality=JSON.stringify({canonical:[{path:'canonical/SRC-two/ch01/s01.md',sha256:sha(second)}]});
  f.put(join(f.library,'sources/SRC-two/quality.json'),quality);
  f.manifest.sources.push({...f.manifest.sources[0],source_id:'SRC-two',status:'pass',quality_sha256:sha(quality)});f.save();
  const r=f.run();assert.equal(r.status,0,r.stderr);
  const books=JSON.parse(readFileSync(join(f.map,'segments.json'),'utf8')).books;
  assert.deepEqual(books.map(b=>[b.book,b.file]),[['concurrency-book','original.txt'],['concurrency-book','SRC-two.md']]);
  assert.equal(readFileSync(join(f.map,'sources/concurrency-book/original.txt'),'utf8'),payload+'\n\n');
  assert.equal(readFileSync(join(f.map,'sources/concurrency-book/SRC-two.md'),'utf8'),payload.replace('final paragraph','second edition')+'\n\n');
});

test('map ignore overrides cannot expose the private copy',t=>{
  const f=fixture(t);f.put(join(f.map,'.gitignore'),'!/segments.json\n');
  const r=f.run();assert.equal(r.status,1);assert.match(r.stderr,/override the private source exclusions/);
  assert.equal(existsSync(join(f.map,'sources')),false);assert.equal(existsSync(join(f.map,'segments.json')),false);
});

test('an unrelated map manifest is not replaced',t=>{
  const f=fixture(t),before='{"books":[]}\n';f.put(join(f.map,'segments.json'),before);
  const r=f.run();assert.equal(r.status,1);assert.match(r.stderr,/unrelated segment manifest/);
  assert.equal(readFileSync(join(f.map,'segments.json'),'utf8'),before);
});

test('older library code prefixes resolve only unambiguous citation identities',t=>{
  const f=fixture(t);f.manifest.sources[0].map_codes=['TEST'];f.save();
  const r=f.run();assert.equal(r.status,0,r.stderr);
  assert.equal(JSON.parse(readFileSync(join(f.map,'segments.json'),'utf8')).books[0].book,'concurrency-book');
  const path=join(f.library,'map-bindings/index.json'),entries=JSON.parse(readFileSync(path,'utf8'));
  entries[0].citations.push({book:'ambiguous-book',file:'other.md'});f.put(path,JSON.stringify(entries));
  const ambiguous=f.run();assert.equal(ambiguous.status,0,ambiguous.stderr);
  assert.equal(JSON.parse(readFileSync(join(f.map,'segments.json'),'utf8')).books[0].book,'SRC-one');
});
