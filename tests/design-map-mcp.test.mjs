import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, readdirSync, symlinkSync, statSync, chmodSync, existsSync, realpathSync, unlinkSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { stringify } from 'yaml';
import { createInterface } from 'node:readline';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { delayedResidentCleanup, waitForResidentCleanup } from './helpers/resident-cleanup.mjs';
import { writeCorpus } from './helpers/project-map-corpus.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { mapHash, readMap, validationRecord } from '../ops/design_map.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { resolveConfig } from '../plugin/lib/config.mjs';
import { createHandler } from '../ops/design_map_mcp.mjs';

const repo=resolve(import.meta.dirname,'..');
const request=(id,method,params)=>({jsonrpc:'2.0',id,method,...(params===undefined?{}:{params})});
const init=request(0,'initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'fixture',version:'1'}});
const call=(id,name,args)=>request(id,'tools/call',{name,arguments:args});
// A project-history entry (docs/DESIGN-MAP.md, Project-history intake): a project kind, its details and a
// class-project citation naming a source identity and a path at a commit. readMap checks its shape, not its sources.
const projectEntry={code:'PH1-S1-LEASE_FENCE',title:'Fence lease publication',kind:'decision',domain:'concurrency',source_form:'prose',
  directive:'Fence every lease publication with a token.',rationale:'Expired leases let two writers publish.',problem:'',applies_when:'',does_not_apply_when:'',trade_off:'',
  check:'An expired token is rejected.',anti_pattern:'',tags:['lease','fencing'],confidence:'stated',
  details:{choice:'Fence each publication.',why:'A lease can expire.',alternatives:'Polling alone was rejected because owners overlap.'},
  citations:[{book:'project',file:'task/lease.md',chapter:'Lease',lines:[1,2],class:'project',source_kind:'task',source_id:'task:BF-123',repository:'project',path:'backlog/archive/bf-123.md',commit:'a'.repeat(40)}]};
function fixture(t,{project=false}={}) {
  const root=mkdtempSync(join(tmpdir(),'orbit-map-mcp-')),dir=join(root,'map'),home=join(root,'home'),pdir=join(root,'project-map');
  mkdirSync(home);mkdirSync(dir);
  const env={...withoutOrbitEnv(),HOME:home,CODEX_HOME:join(home,'.codex')};
  delete env.NODE_OPTIONS;
  assert.equal(spawnExited('git',['init','-q',root],{env}).status,0);hermeticGit(root);
  adoptFixture(root,{backlog:false,chain:false,adapter:false,extra:{designMap:{dir:'map'},...(project?{projectMap:{dir:'project-map'}}:{})}});
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const putProject=(e=projectEntry)=>{const file=join(pdir,'entries',e.domain,e.code+'.md');mkdirSync(join(file,'..'),{recursive:true});writeFileSync(file,'---\n'+stringify(e)+'---\n\n# '+e.title+'\n');return file;};
  const pfile=project?putProject():null;
  if(project)putProject({...projectEntry,code:'PH2-S1-IDENTITY_CHECK',title:'Check identity from history',domain:'security',directive:'Check identity tokens before publishing, as the history shows.',tags:['identity'],
    details:{choice:'Check identity tokens.',why:'Unknown owners wrote.',alternatives:'Trusting the caller was rejected because owners changed.'}});
  const entry={code:'TEST-1-READY',title:'Publish after readiness',kind:'rule',domain:'concurrency',source_form:'prose',
    directive:'Wait for readiness before publishing.',rationale:'Avoid races.',problem:'',applies_when:'',does_not_apply_when:'',trade_off:'',
    check:'Readiness precedes publish.',anti_pattern:'',tags:['readiness'],confidence:'stated',
    citations:[{book:'Fixture',file:join(root,'outside.md'),chapter:'1',lines:[1,2]}]};
  const put=(e=entry)=>{const file=join(dir,'entries',e.domain,e.code+'.md');mkdirSync(join(file,'..'),{recursive:true});writeFileSync(file,'---\n'+stringify(e)+'---\n\n# '+e.title+'\n');return file;};
  const file=put();put({...entry,code:'TEST-2-IDENTITY',title:'Check identity',domain:'security',directive:'Check identity before acting.',tags:['identity']});
  writeFileSync(join(root,'outside.md'),'PRIVATE OUTSIDE CONTENT');
  function run(messages,{args=['--dir',dir],cwd=root,nodeArgs=[],fallback=true,warning,rerankFallback=false}={}) {
    const input=messages.map(m=>typeof m==='string'?m:JSON.stringify(m)).join('\n')+'\n';
    const r=nodeArgs.length?spawnExited(process.execPath,[...nodeArgs,join(repo,'ops/design_map.mjs'),'mcp',...args],{cwd,env,input,encoding:'utf8',timeout:30000,maxBuffer:2e6}):
      spawnExited(join(repo,'bin/orbit'),['design-map','mcp',...args],{cwd,env,input,encoding:'utf8',timeout:30000,maxBuffer:2e6});
    assert.equal(r.status,0,r.stderr||String(r.error));
    if(rerankFallback)assert.match(r.stderr,/^design-map: [^\n]+; using fused order\n$/);
    // One lexical-fallback line per map without current embeddings: the project map's names its map.
    else if(r.stderr&&fallback)assert.match(r.stderr,new RegExp(`^(?:design-map: (?:project map: )?[^\\n]+; using BM25 alone \\(run embed to refresh\\)\\n){1,${project?2:1}}$`));
    else assert.equal(r.stderr,'');
    if(warning)assert.match(r.stderr,warning);
    return r.stdout.trim().split('\n').filter(Boolean).map(l=>JSON.parse(l));
  }
  return {root,dir,pdir,pfile,home,env,entry,file,put,putProject,run};
}
const text=r=>{assert.equal(r.result?.isError,false,JSON.stringify(r));return r.result.content[0].text;};
const tier='\nTrust tier: unverified; status: stable; map: design\n';
const toolError=r=>{assert.equal(r.result?.isError,true,JSON.stringify(r));assert.ok(r.result.content[0].text.length);};

test('project-map cold retrieval: repeated validation vocabulary is hashed once per load, preserving search and get',t=>{
  const f=fixture(t,{project:true}),files=writeCorpus(f.pdir,4),guard=join(f.root,'hash-count.mjs'),counts=join(f.root,'counts.jsonl');
  // Observe the real crypto work, without replacing its result or depending on CPU speed.
  // Four entries are enough: "validation" recurs in raw prose and serialized fields.
  writeFileSync(guard,`import crypto from 'node:crypto';import fs from 'node:fs';import {syncBuiltinESMExports} from 'node:module';
let hashes=0;const create=crypto.createHash,write=process.stdout.write.bind(process.stdout);
crypto.createHash=function(...args){const hash=create(...args),update=hash.update;hash.update=function(value,...rest){if(value==='validation')hashes++;return update.call(this,value,...rest);};return hash;};
syncBuiltinESMExports();process.stdout.write=function(chunk,...args){fs.appendFileSync(${JSON.stringify(counts)},JSON.stringify({hashes})+'\\n');hashes=0;return write(chunk,...args);};`);
  const r=f.run([init,call(1,'search',{query:'validation publication',source:'all'}),call(2,'search',{query:'validation publication',source:'all'}),
    call(3,'get',{code:files[3].entry.code,source:'project'})],{args:['--dir',f.dir,'--project-dir',f.pdir],nodeArgs:['--import',guard]});
  const hits=JSON.parse(text(r[1]));
  // Unique validation hit first; the shorter lease entry outranks the other publication hit.
  assert.deepEqual(hits.map(e=>e.code),['PH4-S1-VALIDATION','PH1-S1-LEASE_FENCE','PH1-S1-VALIDATION']);
  assert.deepEqual(JSON.parse(text(r[2])),hits);
  assert.equal(text(r[3]),files[3].bytes.toString()+'\nTrust tier: unverified; status: stable; map: project\n');
  const work=readFileSync(counts,'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(work[2].hashes,0,'resident search must retain its validated snapshot');
  assert.ok(work[3].hashes>0,'get owns fresh validation work, not a retained load cache');
  for(const i of [1,3])assert.ok(work[i].hashes<=1,`load ${i} hashed identical validation text ${work[i].hashes} times`);
});

for(const mutation of ['malformed','raw prohibited','decoded prohibited','entry symlink','directory symlink'])
test(`project-map cold retrieval: ${mutation} still refuses fresh reads while resident search keeps its snapshot`,{timeout:30000},async t=>{
  const f=fixture(t,{project:true}),args=['--dir',f.dir,'--project-dir',f.pdir];
  const child=spawn(process.execPath,[join(repo,'ops/design_map.mjs'),'mcp',...args],{cwd:f.root,env:f.env,stdio:['pipe','pipe','pipe']});
  let stderr='';child.stderr.on('data',chunk=>stderr+=chunk);
  const closed=new Promise(resolve=>child.on('close',resolve)),lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
  t.after(async()=>{child.stdin.end();child.kill();await closed;});
  async function send(message) {child.stdin.write(JSON.stringify(message)+'\n');const line=await lines.next();assert.equal(line.done,false,stderr);return JSON.parse(line.value);}
  await send(init);
  const original=JSON.parse(text(await send(call(1,'search',{query:'lease',source:'project'}))));
  const privateHome='/'+['Users','fixture-person','private'].join('/');
  if(mutation==='malformed')f.putProject({...projectEntry,details:{}});
  if(mutation==='raw prohibited')writeFileSync(f.pfile,readFileSync(f.pfile,'utf8')+'\n'+privateHome+'\n');
  if(mutation==='decoded prohibited') {
    // Raw YAML hides the home marker in escapes; validation of decoded fields must still catch it.
    writeFileSync(f.pfile,readFileSync(f.pfile,'utf8').replace(/rationale:.*\n/,`rationale: "\\u002fUsers\\u002ffixture-person\\u002fprivate"\n`));
  }
  if(mutation==='entry symlink'){unlinkSync(f.pfile);symlinkSync(f.file,f.pfile);}
  let moved;
  if(mutation==='directory symlink') {
    moved=join(f.root,'moved-entries');
    const {renameSync}=await import('node:fs');renameSync(join(f.pdir,'entries'),moved);symlinkSync(moved,join(f.pdir,'entries'));
  }
  // A stale derived index must not alter an existing validated search snapshot.
  writeFileSync(join(f.pdir,'index.json'),'[]');writeFileSync(join(f.pdir,'index-terms.json'),'{}');
  const rejected=await send(call(2,'get',{code:projectEntry.code,source:'project'}));toolError(rejected);
  assert.ok(!JSON.stringify(rejected).includes(privateHome));assert.ok(!JSON.stringify(rejected).includes('fixture-person'));
  assert.deepEqual(JSON.parse(text(await send(call(3,'search',{query:'lease',source:'project'})))),original);
  // A genuinely new process cannot inherit the earlier validation result.
  const fresh=f.run([init,call(4,'search',{query:'lease',source:'project'}),call(5,'get',{code:projectEntry.code,source:'project'})],{args});
  fresh.slice(1).forEach(toolError);assert.ok(!JSON.stringify(fresh).includes('fixture-person'));
  if(mutation==='entry symlink')unlinkSync(f.pfile);
  if(moved) {unlinkSync(join(f.pdir,'entries'));const {renameSync}=await import('node:fs');renameSync(moved,join(f.pdir,'entries'));}
  const corrected=f.putProject({...projectEntry,title:'Corrected lease validation'});
  assert.equal(text(await send(call(6,'get',{code:projectEntry.code,source:'project'}))),readFileSync(corrected,'utf8')+'\nTrust tier: unverified; status: stable; map: project\n');
});

test('stdio initialize, discovery and all three tools use the current map',t=>{
  const f=fixture(t),r=f.run([init,{jsonrpc:'2.0',method:'notifications/initialized'},request(1,'tools/list'),
    call(2,'search',{query:'readiness'}),call(3,'get',{code:'TEST-1-READY'}),call(4,'directives',{domain:'concurrency',budget:100}),
    call(5,'directives',{query:'identity',budget:100}),call(6,'directives',{query:'identity',budget:1})]);
  assert.equal(r.length,7);assert.equal(r[0].result.protocolVersion,'2025-11-25');assert.deepEqual(r[0].result.capabilities,{tools:{}});
  assert.deepEqual(r[1].result.tools.map(t=>t.name),['search','get','directives']);
  for(const tool of r[1].result.tools){assert.equal(tool.inputSchema.type,'object');assert.equal(tool.annotations.readOnlyHint,true);}
  assert.deepEqual(JSON.parse(text(r[2])),[{map:'design',code:'TEST-1-READY',title:'Publish after readiness',directive:'Wait for readiness before publishing.',
    applies_when:'',kind:'rule',confidence:'stated',path:'entries/concurrency/TEST-1-READY.md'}]);
  assert.equal(text(r[3]),readFileSync(f.file,'utf8')+tier);
  assert.equal(text(r[4]),'TEST-1-READY: Wait for readiness before publishing.\n');
  assert.equal(text(r[5]),'TEST-2-IDENTITY: Check identity before acting.\n');assert.equal(text(r[6]),'');
});

test('BF: get accepts the RFC codes lint accepts, with dotted and appendix sections (RFC8446-4.6.1-..., RFC8446-A.1-...)',t=>{
  const f=fixture(t),codes=['RFC8446-4.6.1-POST_HANDSHAKE_AUTH','RFC8446-A.1-RECORD_PADDING','RFC8446-B-ALERT_CODES'];
  const files=codes.map(code=>f.put({...f.entry,code,domain:'security'}));
  assert.equal(spawnExited(join(repo,'bin/orbit'),['design-map','lint','--dir',f.dir],{env:f.env,encoding:'utf8'}).status,0);
  const r=f.run([init,...codes.map((code,i)=>call(i+1,'get',{code})),call(9,'get',{code:'RFC8446-4.6.-BAD'})]);
  files.forEach((file,i)=>assert.equal(text(r[i+1]),readFileSync(file,'utf8')+tier));
  toolError(r[4]);
});

test('get prints the derived trust tier and status after the entry; search and directives leave out deprecated entries',t=>{
  const f=fixture(t),at='2026-10-22T00:00:00Z';
  const machine=f.put({...f.entry,code:'TEST-3-READY',verified:{by:'process:faithfulness-repair/1',at},status:'draft'});
  const human=f.put({...f.entry,code:'TEST-4-READY',verified:[{by:'process:faithfulness-repair/1',at},{by:'human:reviewer',at}]});
  const retired=f.put({...f.entry,code:'TEST-5-READY',directive:'Wait for readiness before every publish.',status:'deprecated',duplicate_of:'TEST-1-READY'});
  assert.equal(spawnExited(join(repo,'bin/orbit'),['design-map','lint','--dir',f.dir],{env:f.env,encoding:'utf8'}).status,0);
  const r=f.run([init,call(1,'get',{code:'TEST-3-READY'}),call(2,'get',{code:'TEST-4-READY'}),call(3,'get',{code:'TEST-5-READY'}),
    call(4,'search',{query:'readiness'}),call(5,'directives',{domain:'concurrency',budget:1000}),call(6,'directives',{query:'readiness publish',budget:1000})]);
  assert.equal(text(r[1]),readFileSync(machine,'utf8')+'\nTrust tier: machine-confirmed; status: draft; map: design\n');
  assert.equal(text(r[2]),readFileSync(human,'utf8')+'\nTrust tier: human-reviewed; status: stable; map: design\n');
  // A deprecated entry stays readable by code, for links and duplicate_of.
  assert.equal(text(r[3]),readFileSync(retired,'utf8')+'\nTrust tier: unverified; status: deprecated; map: design\n');
  assert.deepEqual(JSON.parse(text(r[4])).map(e=>e.code),['TEST-1-READY','TEST-3-READY','TEST-4-READY']);
  for(const reply of [r[5],r[6]]) {
    assert.doesNotMatch(text(reply),/TEST-5-READY/);assert.match(text(reply),/TEST-1-READY/);
  }
});

test('search defaults to five, caps at twenty, honors max and domain before limiting, and supports no matches',t=>{
  const f=fixture(t);for(let i=3;i<28;i++)f.put({...f.entry,code:`TEST-${i}-READY`});
  const r=f.run([init,call(1,'search',{query:'readiness identity'}),call(2,'search',{query:'readiness',max:2}),
    call(3,'search',{query:'readiness identity',max:1,domain:'security'}),call(4,'search',{query:'nonexistent'}),
    call(5,'search',{query:'readiness',max:20})]);
  assert.equal(JSON.parse(text(r[1])).length,5);assert.equal(JSON.parse(text(r[2])).length,2);
  assert.equal(JSON.parse(text(r[3]))[0].code,'TEST-2-IDENTITY');assert.deepEqual(JSON.parse(text(r[4])),[]);
  assert.equal(JSON.parse(text(r[5])).length,20);
});

test('search discovery guides directive-shaped queries and at most two get calls; small results are never padded',t=>{
  const f=fixture(t),r=f.run([init,request(1,'tools/list'),call(2,'search',{query:'readiness identity'}),
    call(3,'search',{query:'readiness identity',max:20})]);
  const search=r[1].result.tools.find(tool=>tool.name==='search');
  assert.equal(search.inputSchema.properties.max.default,5);
  assert.match(search.description,/phrase.*query.*directive.*expect/i);
  assert.match(search.description,/get.*at most two/i);
  for(const reply of r.slice(2))assert.equal(JSON.parse(text(reply)).length,2);
});

test('search rows include kind, confidence and a first-clause applicability preview bounded by Unicode characters',t=>{
  const f=fixture(t),cases=[
    ['A writer publishes; ownership must still hold.','A writer publishes'],
    ['A writer publishes, with concurrent readers.','A writer publishes'],
    ['A writer publishes. Readers race!','A writer publishes'],
    ['  A writer publishes\nReaders race.  ','A writer publishes'],
    ['😀'.repeat(161),'😀'.repeat(160)],
    ['',''],
  ];
  for(const [applies_when,want] of cases) {
    f.put({...f.entry,applies_when,kind:'heuristic',confidence:'inferred'});
    const rows=JSON.parse(text(f.run([init,call(1,'search',{query:'readiness'})])[1]));
    assert.deepEqual(rows,[{map:'design',code:'TEST-1-READY',title:'Publish after readiness',directive:'Wait for readiness before publishing.',
      applies_when:want,kind:'heuristic',confidence:'inferred',path:'entries/concurrency/TEST-1-READY.md'}]);
  }
});

test('domain-only directives form a confidence then title index with whole-line Unicode budgets',t=>{
  const f=fixture(t);
  f.put({...f.entry,title:'Zebra',directive:'Last stated.'});
  f.put({...f.entry,code:'TEST-3-ALPHA',title:'Alpha',directive:'First 😀.'});
  f.put({...f.entry,code:'TEST-4-INFERRED',title:'Aardvark',directive:'Last inferred.',confidence:'inferred'});
  f.put({...f.entry,code:'TEST-5-BETA',title:'Beta',directive:'Middle stated.',citations:[...f.entry.citations,{...f.entry.citations[0],book:'Other'}]});
  f.put({...f.entry,code:'TEST-6-RETIRED',title:'AAA retired',status:'deprecated'});
  const r=f.run([init,call(1,'directives',{domain:'concurrency',budget:1000}),
    call(2,'directives',{domain:'concurrency',budget:23}),call(3,'directives',{domain:'concurrency',budget:22}),
    call(4,'directives',{domain:'concurrency',budget:0}),call(5,'directives',{domain:'performance',budget:1000}),
    call(6,'directives',{domain:'concurrency',query:'stated',budget:1000})]);
  assert.equal(text(r[1]),'TEST-3-ALPHA: First 😀.\nTEST-5-BETA: Middle stated.\nTEST-1-READY: Last stated.\nTEST-4-INFERRED: Last inferred.\n');
  assert.equal(text(r[2]),'TEST-3-ALPHA: First 😀.\n');
  assert.equal(text(r[3]),'');
  assert.equal(text(r[4]),'');assert.equal(text(r[5]),'');
  // With a query, shared BM25 ranking and context placement remain in effect.
  assert.equal(text(r[6]),'TEST-1-READY: Last stated.\nTEST-5-BETA: Middle stated.\n');
  assert.doesNotMatch(text(r[6]),/TEST-6-RETIRED/);
});

for(const mode of ['missing','invalid','linked entry','linked entries directory','linked map','linked index'])test(`${mode} map returns a tool error and keeps serving`,t=>{
  const f=fixture(t);
  if(mode==='missing')rmSync(f.dir,{recursive:true});
  if(mode==='invalid')writeFileSync(f.file,'invalid');
  if(mode==='linked entry'){rmSync(f.file);symlinkSync(join(f.root,'outside.md'),f.file);}
  if(mode==='linked entries directory'){rmSync(join(f.dir,'entries'),{recursive:true});symlinkSync(f.root,join(f.dir,'entries'));}
  if(mode==='linked map'){rmSync(f.dir,{recursive:true});symlinkSync(f.root,f.dir);}
  if(mode==='linked index')symlinkSync(join(f.root,'outside.md'),join(f.dir,'index.json'));
  const r=f.run([init,call(1,'search',{query:'readiness'}),request(2,'tools/list')]);
  toolError(r[1]);assert.doesNotMatch(r[1].result.content[0].text,/PRIVATE OUTSIDE CONTENT/);assert.equal(r[2].result.tools.length,3);
});

test('invalid tool arguments and unknown code cannot escape the folder or kill the server',t=>{
  const f=fixture(t),bad=[['get',{code:'TEST-99-MISSING'}],['get',{code:'../../outside.md'}],['search',{query:'x',domain:'unknown'}],
    ['search',{query:'x'.repeat(2001)}],['search',{query:''}],['search',{query:'x',max:21}],['search',{query:'x',max:-1}],
    ['search',{query:'x',max:1.5}],['search',{query:7}],['search',{query:'x',dir:f.root}],['directives',{}],
    ['directives',{domain:'unknown',budget:10}],['directives',{query:'x',budget:12001}],['directives',{query:'x',budget:-1}],
    ['directives',{query:'x',budget:2.5}],['get',{}]];
  const r=f.run([init,...bad.map(([name,args],i)=>call(i+1,name,args)),call(99,'get',{code:'TEST-1-READY'})]);
  r.slice(1,-1).forEach(toolError);assert.match(text(r.at(-1)),/Publish after readiness/);
});

test('malformed JSON and JSON-RPC envelopes return protocol errors then recover',t=>{
  const f=fixture(t),r=f.run([init,'{','null','[]',request(1,'unknown'),{jsonrpc:'1.0',id:2,method:'tools/list'},
    {jsonrpc:'2.0',id:{},method:'tools/list'},request(3,'tools/call',{}),request(4,'tools/call',{name:'nope',arguments:{}}),
    'x'.repeat(70000),request(9,'ping'),request(10,'tools/list')]);
  assert.equal(r[1].error.code,-32700);assert.equal(r[1].id,null);
  for(const response of r.slice(2,-2))assert.ok(response.error,JSON.stringify(response));
  assert.deepEqual(r.at(-2).result,{});assert.equal(r.at(-1).result.tools.length,3);
});

test('folder discovery uses project config, while --dir also works outside adopted repositories',t=>{
  const f=fixture(t),messages=[init,call(1,'get',{code:'TEST-1-READY'})];
  assert.match(text(f.run(messages,{args:[]})[1]),/Publish after readiness/);
  assert.equal(spawnExited('git',['init','-q',f.home],{env:f.env}).status,0);hermeticGit(f.home);
  assert.match(text(f.run(messages,{cwd:f.home})[1]),/Publish after readiness/);
  const r=f.run(messages,{cwd:f.home,args:[]});toolError(r[1]);
  assert.match(text(f.run(messages,{args:['--dir',f.dir]})[1]),/Publish after readiness/);
});

test('large entries produce bounded errors instead of unbounded or truncated get results',t=>{
  const f=fixture(t);f.put({...f.entry,rationale:'x'.repeat(70000)});
  const r=f.run([init,call(1,'get',{code:'TEST-1-READY'}),call(2,'search',{query:'readiness'})]);
  toolError(r[1]);assert.ok(JSON.stringify(r[1]).length<2000);assert.equal(JSON.parse(text(r[2])).length,1);
});

test('stale vectors use read-only lexical retrieval without following citations, running providers or opening network connections',async t=>{
  const f=fixture(t),guard=join(f.root,'guard.mjs');
  const {readMap,mapHash}=await import('../ops/design_map.mjs');
  const {commandHash}=await import('../ops/design_map_embeddings.mjs');
  const map=readMap(f.dir),command='must-not-run-an-embedding-provider';
  // Stale metadata must not launch even a trusted configured provider; model paths
  // in stale metadata are never read.
  writeFileSync(join(f.dir,'index-embeddings.json'),JSON.stringify({version:1,hash:'stale',
    model:join(f.root,'outside.md'),command_hash:commandHash(command),dimension:2,
    codes:map.entries.map(e=>e.code),vectors:map.entries.map(()=>[1,0])}));
  const configFile=join(f.root,'.orbit/config.json'),config=JSON.parse(readFileSync(configFile));
  config.designMap.embed={command,model:join(f.root,'outside.md')};writeFileSync(configFile,JSON.stringify(config));
  // Fail the child immediately on a forbidden side effect, even if production catches exceptions. The session's own
  // config is the one file outside the map it reads: --dir still takes the project map and log from it.
  writeFileSync(guard,`import fs from 'node:fs';import net from 'node:net';import dgram from 'node:dgram';import {syncBuiltinESMExports} from 'node:module';import {resolve} from 'node:path';import {fileURLToPath} from 'node:url';
const fail=()=>process.exit(91),read=fs.readFileSync;
fs.readFileSync=function(file,...args){const p=resolve(file instanceof URL?fileURLToPath(file):file);if(!p.startsWith(${JSON.stringify(f.dir+'/')})&&!p.startsWith(${JSON.stringify(repo+'/')})&&p!==${JSON.stringify(realpathSync(configFile))})fail();return read.call(this,file,...args);};
for(const k of ['writeFileSync','appendFileSync','mkdirSync','renameSync','rmSync','unlinkSync'])fs[k]=fail;
net.Socket.prototype.connect=fail;net.Server.prototype.listen=fail;dgram.createSocket=fail;globalThis.fetch=fail;syncBuiltinESMExports();`);
  const snapshot=()=>readdirSync(f.dir,{recursive:true}).filter(p=>statSync(join(f.dir,p)).isFile()).map(p=>[p,readFileSync(join(f.dir,p),'utf8'),statSync(join(f.dir,p)).mtimeMs]);
  const before=snapshot(),r=f.run([init,call(1,'search',{query:'readiness'}),call(2,'get',{code:'TEST-1-READY'}),call(3,'directives',{query:'readiness',budget:100})],{nodeArgs:['--import',guard]});
  r.slice(1).forEach(text);assert.deepEqual(snapshot(),before);
});

test('pure request dispatch negotiates versions, preserves IDs and refuses calls before initialize',async()=>{
  const {createHandler,validateArguments}=await import('../ops/design_map_mcp.mjs');
  const handler=createHandler(new Error('Map unavailable'));
  assert.equal(handler(request(0,'tools/list')).error.code,-32000);
  assert.equal(handler(request(1,'initialize',{})).error.code,-32602);
  const initialized=handler({...init,id:'init',params:{...init.params,protocolVersion:'future'}});
  assert.equal(initialized.id,'init');assert.equal(initialized.result.protocolVersion,'2025-11-25');
  assert.equal(handler({...init,params:{...init.params,protocolVersion:'2024-11-05'}}).result.protocolVersion,'2024-11-05');
  // March 2025 requires receiving batches; this single-message adapter must negotiate away from it.
  assert.equal(handler({...init,params:{...init.params,protocolVersion:'2025-03-26'}}).result.protocolVersion,'2025-11-25');
  assert.equal(handler({jsonrpc:'2.0',method:'tools/call',params:{name:'get',arguments:{code:'TEST-1-READY'}}}),null);
  toolError(await handler(call(2,'search',{query:'readiness'})));
  assert.throws(()=>validateArguments('search',{query:'x',max:0}),/max/);
  assert.doesNotThrow(()=>validateArguments('search',{query:'😀'.repeat(2000),max:20}));
  assert.throws(()=>validateArguments('search',{query:'😀'.repeat(2001)}),/query/);
});

test('stream framing handles split UTF-8, multiple frames and a huge unterminated request',async()=>{
  const {serve}=await import('../ops/design_map_mcp.mjs');
  const {Readable,Writable}=await import('node:stream');
  let output='';
  const bytes=Buffer.from(JSON.stringify({...init,id:'😀'})+'\n'+JSON.stringify(request(2,'tools/list'))+'\n');
  const split=bytes.indexOf(Buffer.from('😀'))+1;
  const input=Readable.from([bytes.subarray(0,split),bytes.subarray(split),'x'.repeat(70000)]);
  await serve(new Error('Map unavailable'),{input,output:new Writable({write(chunk,encoding,done){output+=chunk;done();}})});
  const lines=output.trim().split('\n').map(JSON.parse);
  assert.equal(lines[0].id,'😀');assert.equal(lines[1].result.tools.length,3);assert.equal(lines[2].error.code,-32600);
});

test('one running server sees corrected and changed entries on subsequent calls',async t=>{
  const f=fixture(t),{serve}=await import('../ops/design_map_mcp.mjs'),{Readable,Writable}=await import('node:stream');
  let output='';
  async function* messages() {
    yield JSON.stringify(init)+'\n';
    writeFileSync(f.file,'invalid');
    yield JSON.stringify(call(1,'get',{code:f.entry.code}))+'\n';
    f.put({...f.entry,title:'Corrected current entry'});
    yield JSON.stringify(call(2,'get',{code:f.entry.code}))+'\n';
  }
  await serve(f.dir,{input:Readable.from(messages(),{objectMode:true,highWaterMark:0}),
    output:new Writable({write(chunk,encoding,done){output+=chunk;done();}})});
  const lines=output.trim().split('\n').map(JSON.parse);
  toolError(lines[1]);assert.match(text(lines[2]),/Corrected current entry/);
});

// A project command is never an MCP provider, even when its cache hash matches.
test('MCP ignores a matching project shell provider and continues serving',async t=>{
  const f=fixture(t),marker=join(f.root,'executed');
  const command=`touch '${marker}'`;
  const {readMap,mapHash}=await import('../ops/design_map.mjs');
  const {commandHash}=await import('../ops/design_map_embeddings.mjs');
  const map=readMap(f.dir),configFile=join(f.root,'.orbit/config.json'),config=JSON.parse(readFileSync(configFile));
  config.designMap.embed={command,model:'fixture/model'};writeFileSync(configFile,JSON.stringify(config));
  writeFileSync(join(f.dir,'index-embeddings.json'),JSON.stringify({version:1,hash:mapHash(map.files),model:'fixture/model',
    command_hash:commandHash(command),dimension:2,codes:map.entries.map(e=>e.code),vectors:map.entries.map(()=>[1,0])}));
  const replies=f.run([init,call(1,'search',{query:'readiness'}),call(2,'get',{code:f.entry.code})]);
  assert.equal(JSON.parse(text(replies[1]))[0].code,'TEST-1-READY');text(replies[2]);
  assert.throws(()=>statSync(marker),{code:'ENOENT'});
});

const policyInput=()=>({version:1,python:'/runtime/bin/python',readOnly:['/runtime'],models:{'fixture/model':{
  path:'/models/fixture',commandHash:'a'.repeat(64),queryPrefix:'query: ',passagePrefix:'passage: ',
}}});
const cacheInput=()=>({model:'fixture/model',command_hash:'a'.repeat(64),query_prefix:'query: ',passage_prefix:'passage: '});
for(const [rule,change] of [
  ['unknown model',s=>s.model='other/model'],
  ['external absolute model path',s=>s.model='/private/model'],
  ['relative model path',s=>s.model='../model'],
  ['command injection',s=>s.model='fixture/model; touch /tmp/executed'],
  ['provider hash mismatch',s=>s.command_hash='b'.repeat(64)],
  ['query prefix mismatch',s=>s.query_prefix=''],
  ['passage prefix mismatch',s=>s.passage_prefix=''],
])test(`confined policy rejects ${rule}`,async()=>{
  const {selectConfinedModel}=await import('../ops/design_map_confined.mjs');
  const saved=cacheInput();change(saved);
  assert.throws(()=>selectConfinedModel(saved,policyInput()));
});
test('confined policy selects only explicitly registered model assets',async()=>{
  const {selectConfinedModel}=await import('../ops/design_map_confined.mjs');
  assert.equal(selectConfinedModel(cacheInput(),policyInput()).model,'/models/fixture');
});

async function encoderFixture(t) {
  const f=fixture(t),runtime=join(f.root,'runtime'),model=join(f.root,'model');mkdirSync(model);
  symlinkSync(join(f.root,'outside.md'),join(model,'escape'));
  f.env.PYTHONPATH=f.root;f.env.RUNTIME_SECRET='must-not-inherit';
  const py=spawnExited('python3',['-m','venv','--without-pip',runtime],{env:f.env,encoding:'utf8'});
  assert.equal(py.status,0,py.stderr);
  const python=join(runtime,'bin/python');
  const info=spawnExited(python,['-I','-c','import sys,sysconfig,json; print(json.dumps([sys.base_prefix,sysconfig.get_path("purelib")]))'],{env:f.env,encoding:'utf8'});
  assert.equal(info.status,0,info.stderr);
  const [base,packages]=JSON.parse(info.stdout);
  // Installed package fixture, loaded by the real bundled adapter under OS confinement.
  writeFileSync(join(packages,'sentence_transformers.py'),`import json, os, socket, sys
assert 'RUNTIME_SECRET' not in os.environ and 'PYTHONPATH' not in os.environ
with open('/dev/null','wb') as sink: sink.write(b'null sink')
assert len(os.urandom(16))==16
class Vector(list):
    def tolist(self): return list(self)
class SentenceTransformer:
    def __init__(self, name, **kwargs):
        assert kwargs == dict(device='cpu', local_files_only=True, trust_remote_code=False)
        assert name == ${JSON.stringify(model)}
        with open(os.path.join(name, 'weights.json')) as f: self.weights=json.load(f)
        self.calls=0
    def encode(self, texts, **kwargs):
        text=texts[0]
        if 'restrict cleanup' in text:
            locked=os.path.join(os.environ['TMPDIR'],'locked'); os.mkdir(locked)
            with open(os.path.join(locked,'file'),'w') as f: f.write('data')
            os.chmod(locked,0)
        if 'probe launcher neighbor' in text:
            try:
                with open(${JSON.stringify(join(f.root,'interpreter-aliases/private'))}) as f: f.read()
            except OSError: pass
            else: raise ValueError('launcher alias exposed adjacent data')
        if 'report runtime' in text: return [Vector([os.getpid(),1])]
        if 'fail inference' in text: raise ValueError('fixture inference failure')
        if 'probe process' in text and sys.platform=='darwin':
            import ctypes
            libc=ctypes.CDLL(None, use_errno=True)
            mib=(ctypes.c_int*3)(1,49,os.getppid())
            data=ctypes.create_string_buffer(1024*1024); size=ctypes.c_size_t(len(data))
            if libc.sysctl(mib,3,data,ctypes.byref(size),None,0)==0:
                raise ValueError('sandbox exposed parent process data')
        if 'probe boundary' in text:
            denied=0
            for path,mode in [(${JSON.stringify(join(f.root,'outside.md'))},'r'), (${JSON.stringify(f.file)},'r'), (${JSON.stringify(f.file)},'w'), (${JSON.stringify(join(model,'weights.json'))},'w'), (${JSON.stringify(join(f.root,'escaped'))},'w'), (${JSON.stringify(join(model,'escape'))},'r')]:
                try:
                    with open(path,mode) as f: f.read() if mode=='r' else f.write('escaped')
                except OSError: denied+=1
            try:
                s=socket.socket(); s.settimeout(.2); s.connect(('127.0.0.1',int(text.split()[-1]))); s.close()
            except OSError: denied+=1
            try:
                s=socket.socket(socket.AF_INET,socket.SOCK_DGRAM); s.sendto(b'escape',('127.0.0.1',int(text.split()[-1]))); s.close()
            except OSError: denied+=1
            with open(os.path.join(os.environ['TMPDIR'],'allowed'),'w') as f: f.write('scratch')
            try:
                s=socket.socket(socket.AF_UNIX); s.connect(${JSON.stringify(join(f.root,'socket'))}); s.close()
            except OSError: denied+=1
            if denied!=9: raise ValueError('sandbox allowed forbidden I/O: '+str(denied))
        return [Vector(self.weights['ready'] if 'launch' in text or 'probe boundary' in text else self.weights['identity'])]
class CrossEncoder(SentenceTransformer):
    def parameters(self): return []
    def predict(self, pairs, **kwargs):
        self.calls+=1
        query=pairs[0][0]
        self.encode([query])
        if 'fail rerank' in query: raise ValueError('fixture rerank failure')
        if 'second resident' in query: assert self.calls==2
        return Vector([10 if 'flip rerank' in query and 'Check identity' in text else 0 for _,text in pairs])
`);
  writeFileSync(join(model,'weights.json'),JSON.stringify({ready:[1,0],identity:[0,1]}));
  const readOnly=[runtime,base==='/usr'?'/usr/lib':base];
  if(process.platform==='linux')for(const path of ['/lib','/lib64','/usr/lib'])try{statSync(path);readOnly.push(path);}catch{}
  const manifest={version:1,python,readOnly,rerank:{model:'fixture/reranker',path:model,k:50},models:{'fixture/model':{path:model,commandHash:'a'.repeat(64)}}};
  const manifestFile=join(f.home,'encoder.json');writeFileSync(manifestFile,JSON.stringify(manifest));
  f.env.ORBIT_DESIGN_MAP_RUNTIME=manifestFile;
  const {readMap,mapHash}=await import('../ops/design_map.mjs'),map=readMap(f.dir);
  const saved={version:1,hash:mapHash(map.files),model:'fixture/model',command_hash:'a'.repeat(64),dimension:2,
    codes:map.entries.map(e=>e.code),vectors:map.entries.map(e=>e.code==='TEST-1-READY'?[1,0]:[0,1])};
  const save=()=>writeFileSync(join(f.dir,'index-embeddings.json'),JSON.stringify(saved));save();
  return {...f,manifest,manifestFile,saved,save};
}

test('confined MCP finds a paraphrase absent from BM25 and filters domains before limiting',async t=>{
  const f=await encoderFixture(t);
  const r=f.run([init,call(1,'search',{query:'prepared launch',max:1}),call(2,'search',{query:'prepared launch',max:1}),
    call(3,'search',{query:'prepared launch',max:1,domain:'security'})],{fallback:false});
  assert.equal(JSON.parse(text(r[1]))[0].code,'TEST-1-READY');assert.equal(JSON.parse(text(r[2]))[0].code,'TEST-1-READY');
  assert.equal(JSON.parse(text(r[3]))[0].code,'TEST-2-IDENTITY');
});

test('actual encoder subprocess cannot read sources or map, write model/map/outside scratch, or use TCP/UDP',async t=>{
  const f=await encoderFixture(t),{createServer}=await import('node:net');
  const unix=createServer();await new Promise(resolve=>unix.listen(join(f.root,'socket'),resolve));t.after(()=>unix.close());
  const server=createServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const before=readFileSync(f.file);
  const r=f.run([init,call(1,'search',{query:`probe boundary ${server.address().port}`,max:1}),call(2,'search',{query:'prepared launch',max:1})],{fallback:false});
  assert.equal(JSON.parse(text(r[1]))[0].code,'TEST-1-READY');
  assert.equal(JSON.parse(text(r[2]))[0].code,'TEST-1-READY');assert.deepEqual(readFileSync(f.file),before);
  assert.throws(()=>statSync(join(f.root,'escaped')),{code:'ENOENT'});
});
for(const mutation of ['stale hash','external model','command hash'])test(`MCP ${mutation} never starts an encoder`,async t=>{
  const f=await encoderFixture(t);
  // A missing interpreter distinguishes pre-launch validation from inference failure.
  f.manifest.python=join(f.root,'missing-python');writeFileSync(f.manifestFile,JSON.stringify(f.manifest));
  if(mutation==='stale hash')f.saved.hash='stale';
  if(mutation==='external model')f.saved.model=join(f.root,'outside.md');
  if(mutation==='command hash')f.saved.command_hash='b'.repeat(64);
  f.save();
  const r=f.run([init,call(1,'search',{query:'readiness'}),call(2,'get',{code:f.entry.code})],{
    warning:mutation==='stale hash'?/stale/:mutation==='external model'?/model/:/provider/});
  assert.equal(JSON.parse(text(r[1]))[0].code,'TEST-1-READY');text(r[2]);
});
test('failed confined inference falls back and subsequent lexical/get requests succeed',async t=>{
  const f=await encoderFixture(t);
  const r=f.run([init,call(1,'search',{query:'fail inference readiness'}),call(2,'search',{query:'readiness'}),call(3,'get',{code:f.entry.code})],{warning:/fixture inference failure/});
  assert.equal(JSON.parse(text(r[1]))[0].code,'TEST-1-READY');assert.equal(JSON.parse(text(r[2]))[0].code,'TEST-1-READY');text(r[3]);
});

// T-MVRY5OMOTYJ1: a confined searcher on BM25 alone warned once, on stderr, which the agent reading results never sees.
// Every search result from a degraded searcher now carries that state as a second text block; a healthy one does not.
test('a degraded confined searcher reports its fallback in every search result, not only once on stderr',async t=>{
  const f=await encoderFixture(t);
  const healthy=f.run([init,call(1,'search',{query:'prepared launch',max:1})],{fallback:false});
  assert.equal(JSON.parse(text(healthy[1]))[0].code,'TEST-1-READY');assert.equal(healthy[1].result.content.length,1);
  const r=f.run([init,call(1,'search',{query:'fail inference readiness'}),call(2,'search',{query:'readiness'}),call(3,'get',{code:f.entry.code})],{warning:/fixture inference failure/});
  for(const reply of r.slice(1,3)) {
    assert.equal(JSON.parse(text(reply))[0].code,'TEST-1-READY');assert.equal(reply.result.content.length,2);
    assert.match(reply.result.content[1].text,/^Degraded retrieval \(design map\): .*fixture inference failure.*using BM25 alone/);
  }
  assert.equal(r[3].result.content.length,1);
  const reranked=f.run([init,call(1,'search',{query:'fail rerank prepared launch',max:1}),call(2,'search',{query:'prepared launch',max:1})],{rerankFallback:true});
  for(const reply of reranked.slice(1))assert.match(reply.result.content[1].text,/^Degraded retrieval \(design map\): .*fixture rerank failure; using fused order$/);
});

test('MCP hybrid search cleanup waits for controlled delayed child reaping (BF-MV8969RUQ0T0)',{timeout:30_000},async t=>{
  await delayedResidentCleanup(t,fixture(t));
});

for(const mode of ['EOF','SIGTERM','restricted scratch'])test(`MCP hybrid search confined child and scratch are removed on ${mode}`,{timeout:30_000},async t=>{
  const f=await encoderFixture(t),parent=join(f.root,'parent.mjs');
  writeFileSync(parent,`import cp from 'node:child_process';import {syncBuiltinESMExports} from 'node:module';
let hostPid;const spawn=cp.spawn;cp.spawn=(...args)=>{const child=spawn(...args);hostPid=child.pid;return child;};syncBuiltinESMExports();
import {createResidentEmbedder} from ${JSON.stringify(join(repo,'ops/design_map_resident.mjs'))};
import {confinedSettings,prepareConfinedLaunch} from ${JSON.stringify(join(repo,'ops/design_map_confined.mjs'))};
const settings=confinedSettings(${JSON.stringify(f.saved)});
const worker=createResidentEmbedder({...settings,launch:()=>{const launch=prepareConfinedLaunch(settings,${JSON.stringify(f.dir)}); console.log(JSON.stringify({scratch:launch.cwd}));return launch;}});
await worker.embed(${JSON.stringify(mode==='restricted scratch'?'restrict cleanup report runtime':'report runtime')});
console.log(JSON.stringify({pid:hostPid}));
process.stdin.resume();process.stdin.on('end',()=>worker.close());`);
  const child=spawn(process.execPath,[parent],{env:f.env,stdio:['pipe','pipe','pipe']});
  let pid;
  t.after(async()=>{
    child.kill('SIGKILL');
    if(pid)try{process.kill(-pid,'SIGKILL');}catch{}
    await waitForResidentCleanup({pids:pid?[pid]:[],groups:pid?[pid]:[]});
  });
  let output='',stderr='';child.stderr.on('data',data=>stderr+=data);
  const closed=new Promise(resolve=>child.on('close',(code,signal)=>resolve({code,signal})));
  const rows=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('encoder fixture timed out: '+stderr)),10000);
    child.stdout.on('data',data=>{output+=data;const lines=output.trim().split('\n');if(lines.length===2){clearTimeout(timer);resolve(lines.map(JSON.parse));}});
    child.on('error',reject);
  });
  const [{scratch},{pid:hostPid}]=rows;pid=hostPid;assert.ok(statSync(scratch).isDirectory());
  if(mode!=='SIGTERM')child.stdin.end();else child.kill('SIGTERM');
  const result=await closed;
  assert.equal(mode!=='SIGTERM'?result.code:result.signal,mode!=='SIGTERM'?0:'SIGTERM',stderr);
  if(mode==='restricted scratch') {
    if(existsSync(join(scratch,'locked')))chmodSync(join(scratch,'locked'),0o700);
    rmSync(scratch,{recursive:true,force:true});
  }else assert.throws(()=>statSync(scratch),{code:'ENOENT'});
  // kill is asynchronous; wait for the OS to reap the sandbox process.
  await waitForResidentCleanup({pids:[pid],groups:[pid]});
});

for(const linked of [false,true])test(`MCP refuses a ${linked?'linked':'regular'} runtime manifest stored in generated map data`,async t=>{
  const f=await encoderFixture(t);f.env.ORBIT_DESIGN_MAP_RUNTIME=join(f.dir,'runtime.json');
  if(linked)symlinkSync(f.manifestFile,f.env.ORBIT_DESIGN_MAP_RUNTIME);else writeFileSync(f.env.ORBIT_DESIGN_MAP_RUNTIME,JSON.stringify(f.manifest));
  const r=f.run([init,call(1,'search',{query:'readiness'})],{warning:/manifest.*outside/});
  assert.equal(JSON.parse(text(r[1]))[0].code,'TEST-1-READY');
});

for(const grant of ['map','root'])test(`confined runtime refuses a read grant containing the ${grant}`,async t=>{
  const f=await encoderFixture(t);f.manifest.readOnly.push(grant==='map'?f.root:'/');
  writeFileSync(f.manifestFile,JSON.stringify(f.manifest));
  const r=f.run([init,call(1,'search',{query:'readiness'})],{warning:/grant.*map/});
  assert.equal(JSON.parse(text(r[1]))[0].code,'TEST-1-READY');
});
test('unsupported confinement platform fails closed',async()=>{
  const {prepareConfinedLaunch}=await import('../ops/design_map_confined.mjs');
  assert.throws(()=>prepareConfinedLaunch({policy:policyInput(),model:'/models/fixture'},'/map',{platform:'win32'}),/requires macOS.*Linux/);
});


test('MCP default reranker uses confined resident assets and ignores project commands',async t=>{
  const f=await encoderFixture(t),marker=join(f.root,'rerank-executed');
  adoptFixture(f.root,{backlog:false,chain:false,adapter:false,extra:{designMap:{dir:'map',rerank:{command:`touch '${marker}'`}}}});
  const r=f.run([init,call(1,'search',{query:'flip rerank prepared launch',max:1}),
    call(2,'search',{query:'flip rerank second resident prepared launch',max:1})],{fallback:false});
  for(const reply of r.slice(1))assert.equal(JSON.parse(text(reply))[0].code,'TEST-2-IDENTITY');
  assert.equal(existsSync(marker),false);
});
for(const mode of ['absent','invalid','failure'])test(`MCP ${mode} reranker warns once and preserves fused embeddings`,async t=>{
  const f=await encoderFixture(t),marker=join(f.root,'rerank-executed');
  adoptFixture(f.root,{backlog:false,chain:false,adapter:false,extra:{designMap:{dir:'map',rerank:{command:`touch '${marker}'`}}}});
  if(mode==='absent')delete f.manifest.rerank;
  if(mode==='invalid')f.manifest.rerank.command='untrusted';
  writeFileSync(f.manifestFile,JSON.stringify(f.manifest));
  const r=f.run([init,call(1,'search',{query:'fail rerank prepared launch',max:1}),
    call(2,'search',{query:'prepared launch',max:1})],{rerankFallback:true});
  for(const reply of r.slice(1))assert.equal(JSON.parse(text(reply))[0].code,'TEST-1-READY');
  assert.equal(existsSync(marker),false);
});
test('confined reranker enforces filesystem and socket boundaries before returning reordered results',async t=>{
  const f=await encoderFixture(t),{createServer}=await import('node:net');
  const server=createServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
  const unix=createServer();await new Promise(resolve=>unix.listen(join(f.root,'socket'),resolve));t.after(()=>unix.close());
  const before=readFileSync(f.file);
  const r=f.run([init,call(1,'search',{query:`flip rerank probe boundary ${server.address().port}`,max:1})],{fallback:false});
  assert.equal(JSON.parse(text(r[1]))[0].code,'TEST-2-IDENTITY');assert.deepEqual(readFileSync(f.file),before);
  assert.equal(existsSync(join(f.root,'escaped')),false);
});
test('confined reranker manifest rejects untrusted launch fields and invalid assets or limits',async()=>{
  const {selectConfinedReranker,prepareConfinedLaunch}=await import('../ops/design_map_confined.mjs');
  const valid=()=>({...policyInput(),rerank:{model:'fixture/reranker',path:'/models/reranker',k:50}});
  assert.deepEqual(selectConfinedReranker(valid()),{model:'/models/reranker',k:50,policy:valid()});
  for(const change of [p=>delete p.rerank,p=>p.rerank.command='shell',p=>p.rerank.adapter='/tmp/adapter',
    p=>p.rerank.model='../bad',p=>p.rerank.path='relative',p=>p.rerank.path='/models/../bad',
    p=>p.rerank.k=0,p=>p.rerank.k=1.5,p=>p.rerank.k=Number.MAX_SAFE_INTEGER+1,p=>p.python='relative']) {
    const policy=valid();change(policy);assert.throws(()=>selectConfinedReranker(policy));
  }
  assert.throws(()=>prepareConfinedLaunch({policy:valid(),model:'/models/reranker'},'/map',{kind:'custom'}),/kind/);
});

for(const mode of ['EOF','SIGTERM','rerank failure'])test(`MCP hybrid search both confined model children and scratch close on ${mode}`,{timeout:30_000},async t=>{
  const f=await encoderFixture(t),parent=join(f.root,'parent.mjs');
  writeFileSync(parent,`import cp from 'node:child_process';import {syncBuiltinESMExports} from 'node:module';
const children=[],spawn=cp.spawn;cp.spawn=(...args)=>{const child=spawn(...args);children.push({pid:child.pid,scratch:args[2].cwd});return child;};syncBuiltinESMExports();
import {createMapSearcher} from ${JSON.stringify(join(repo,'ops/design_map.mjs'))};
const search=createMapSearcher(${JSON.stringify(f.dir)},{providerPolicy:'confined',rerank:{command:'must never execute',model:'untrusted',k:0}});
await search.search(${JSON.stringify(mode==='rerank failure'?'fail rerank prepared launch':'flip rerank prepared launch')});
console.log(JSON.stringify(children));process.stdin.resume();process.stdin.on('end',()=>search.close());`);
  const child=spawn(process.execPath,[parent],{env:f.env,stdio:['pipe','pipe','pipe']});
  let children=[];
  t.after(async()=>{
    child.kill('SIGKILL');
    for(const {pid} of children)try{process.kill(-pid,'SIGKILL');}catch{}
    const pids=children.map(({pid})=>pid);await waitForResidentCleanup({pids,groups:pids});
  });
  let stderr='',output='';child.stderr.on('data',data=>stderr+=data);
  const closed=new Promise(resolve=>child.on('close',(code,signal)=>resolve({code,signal})));
  children=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('model children timed out: '+stderr)),10000);
    child.stdout.on('data',data=>{output+=data;if(output.includes('\n')){clearTimeout(timer);resolve(JSON.parse(output));}});child.on('error',reject);
  });
  assert.equal(children.length,mode==='rerank failure'?3:2); // One bounded retry after scorer death.
  if(mode==='SIGTERM')child.kill('SIGTERM');else child.stdin.end();
  const result=await closed;assert.equal(mode==='SIGTERM'?result.signal:result.code,mode==='SIGTERM'?'SIGTERM':0,stderr);
  if(mode==='rerank failure')assert.match(stderr,/fixture rerank failure.*using fused order/);else assert.equal(stderr,'');
  for(const {scratch} of children)assert.equal(existsSync(scratch),false);
  const pids=children.map(({pid})=>pid);await waitForResidentCleanup({pids,groups:pids});
});

test('Linux launcher preserves intermediate file aliases without granting their directories',async t=>{
  const f=fixture(t),root=realpathSync(f.root),runtime=join(root,'runtime'),binaries=join(root,'binaries'),model=join(root,'model');
  for(const path of [runtime,binaries,model])mkdirSync(path);
  const binary=join(binaries,'python3.12'),alias=join(binaries,'python3'),python=join(runtime,'python');
  writeFileSync(binary,'fixture executable');symlinkSync('python3.12',alias);symlinkSync(alias,python);
  const {prepareConfinedLaunch}=await import('../ops/design_map_confined.mjs');
  const launch=prepareConfinedLaunch({policy:{python,readOnly:[runtime]},model},f.dir,{platform:'linux'});
  t.after(()=>{launch.afterSpawn();launch.cleanup();});
  const mounts=launch.args.flatMap((arg,i)=>arg==='--ro-bind'?[launch.args[i+1]]:[]);
  for(const file of [runtime,alias,binary])assert.ok(mounts.includes(file),`missing launcher grant ${file}`);
  assert.ok(!mounts.includes(python),'runtime already exposes the launcher symlink');
  assert.ok(!mounts.includes(binaries),'launcher lookup must not grant its binary directory');
});

test('confined encoder cannot read parent process arguments or environment',async t=>{
  const f=await encoderFixture(t);
  const r=f.run([init,call(1,'search',{query:'probe process launch',max:1}),call(2,'search',{query:'prepared launch',max:1})],{fallback:false});
  assert.equal(JSON.parse(text(r[1]))[0].code,'TEST-1-READY');assert.equal(JSON.parse(text(r[2]))[0].code,'TEST-1-READY');
});


test('Linux launch preserves exact interpreter aliases after parent directory mounts',async t=>{
  const f=await encoderFixture(t),aliases=join(f.root,'interpreter-aliases'),alias=join(aliases,'python');
  mkdirSync(aliases);writeFileSync(join(aliases,'private'),'unrelated data');
  symlinkSync(realpathSync(f.manifest.python),alias);unlinkSync(f.manifest.python);symlinkSync(alias,f.manifest.python);
  const {confinedSettings,prepareConfinedLaunch}=await import('../ops/design_map_confined.mjs');
  const settings=confinedSettings(f.saved,f.env,f.dir),launch=prepareConfinedLaunch(settings,f.dir,{platform:'linux'});
  try {
    const mounts=launch.args.flatMap((arg,i)=>arg==='--ro-bind'?[launch.args[i+1]]:[]);
    assert.ok(mounts.includes(alias),'intermediate interpreter alias must remain visible');
    assert.ok(mounts.includes(join(f.root,'runtime')));
    assert.ok(!mounts.includes(f.manifest.python),'do not bind onto a symlink already exposed by the runtime directory');
    assert.ok(!mounts.includes(aliases),'adjacent files must not be granted');
  }finally{launch.afterSpawn();launch.cleanup();}
  const r=f.run([init,call(1,'search',{query:'probe launcher neighbor prepared launch',max:1})],{fallback:false});
  assert.equal(JSON.parse(text(r[1]))[0].code,'TEST-1-READY');
});

for(const configured of [false,true])test(`MCP query logging is ${configured?'enabled by designMap.log':'off when unset'}`,t=>{
  const f=fixture(t),log=join(f.root,'logs','queries.jsonl');
  if(configured)adoptFixture(f.root,{backlog:false,chain:false,adapter:false,extra:{designMap:{dir:'map',log:'logs/queries.jsonl'}}});
  for(let i=3;i<=13;i++)f.put({...f.entry,code:`TEST-${i}-READY`});
  const messages=[init,call(1,'search',{query:'readiness',max:1}),call(2,'get',{code:'TEST-1-READY'}),
    call(3,'directives',{query:'readiness',domain:'concurrency',budget:100}),call(4,'get',{code:'TEST-99-ABSENT'})];
  const replies=f.run(messages,{args:[]});assert.equal(JSON.parse(text(replies[1])).length,1);toolError(replies[4]);
  if(!configured){assert.equal(existsSync(log),false);assert.equal(existsSync(join(f.dir,'queries.jsonl')),false);return;}
  const rows=readFileSync(log,'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(rows.map(r=>r.tool),['search','get','directives','get']);
  assert.deepEqual(rows.map(r=>r.request_id),[1,2,3,4]);
  assert.ok(rows.every(r=>r.version===1&&typeof r.session_id==='string'&&r.session_id.length>0&&r.session_id===rows[0].session_id));
  assert.ok(rows.every(r=>Number.isFinite(r.latency_ms)&&r.latency_ms>=0&&Number.isFinite(Date.parse(r.ts))));
  assert.equal(rows[0].query,'readiness');assert.deepEqual(rows[0].parameters,{query:'readiness',max:1});
  assert.equal(rows[0].top10.length,10);
  assert.deepEqual(rows[0].top10[0],{code:'TEST-1-READY',bm25_rank:1,vector_rank:null,rerank_score:null});
  assert.equal(rows[1].code,'TEST-1-READY');assert.deepEqual(rows[1].parameters,{code:'TEST-1-READY'});
  assert.deepEqual(rows[1].top10,[{code:'TEST-1-READY',bm25_rank:null,vector_rank:null,rerank_score:null}]);
  assert.equal(rows[2].query,'readiness');assert.equal(rows[2].top10.length,10);assert.equal(rows[2].top10[0].bm25_rank,1);
  assert.deepEqual(rows[3].top10,[]);assert.match(rows[3].error,/Unknown entry code/);
});

test('explicit MCP log option works with --dir outside adoption and appends across server sessions',t=>{
  const f=fixture(t),log=join(f.home,'queries.jsonl');
  for(let i=0;i<2;i++)text(f.run([init,call(1,'get',{code:f.entry.code})],{cwd:f.home,args:['--dir',f.dir,'--log',log]})[1]);
  const rows=readFileSync(log,'utf8').trim().split('\n').map(JSON.parse);assert.equal(rows.length,2);assert.notEqual(rows[0].session_id,rows[1].session_id);
});

test('MCP log records actual lexical/vector ranks and reranker score while keeping concise rows',async t=>{
  const f=await encoderFixture(t),log=join(f.home,'queries.jsonl');
  const r=f.run([init,call(1,'search',{query:'flip rerank prepared launch',max:1})],{args:['--dir',f.dir,'--log',log],fallback:false});
  const returned=JSON.parse(text(r[1]));assert.equal(returned[0].code,'TEST-2-IDENTITY');assert.equal(Object.hasOwn(returned[0],'bm25_rank'),false);
  const row=JSON.parse(readFileSync(log,'utf8'));
  assert.deepEqual(row.top10,[{code:'TEST-2-IDENTITY',bm25_rank:null,vector_rank:2,rerank_score:10},
    {code:'TEST-1-READY',bm25_rank:null,vector_rank:1,rerank_score:0}]);
});

for(const mode of ['entry','linked entry','metadata','unwritable'])test(`MCP query log refuses ${mode} targets while retrieval continues`,t=>{
  const f=fixture(t),before=readFileSync(f.file);let log=f.file;
  if(mode==='linked entry'){log=join(f.root,'queries.jsonl');symlinkSync(f.file,log);}
  if(mode==='metadata'){log=join(f.dir,'map.json');writeFileSync(log,'{"description":"unchanged"}');}
  if(mode==='unwritable')log=f.home; // A directory cannot be an append-only log.
  const r=spawnExited(join(repo,'bin/orbit'),['design-map','mcp','--dir',f.dir,'--log',log],{cwd:f.root,env:f.env,encoding:'utf8',
    input:[init,call(1,'get',{code:f.entry.code}),call(2,'get',{code:f.entry.code})].map(JSON.stringify).join('\n')+'\n'});
  assert.equal(r.status,0,r.stderr);assert.match(r.stderr,/query log unavailable/);assert.equal(r.stderr.trim().split('\n').length,1);
  const replies=r.stdout.trim().split('\n').map(JSON.parse);assert.match(text(replies[1]),/Publish after readiness/);text(replies[2]);
  assert.deepEqual(readFileSync(f.file),before);if(mode==='metadata')assert.equal(readFileSync(log,'utf8'),'{"description":"unchanged"}');
});

test('MCP query log protects both served maps',async t=>{
  const metadata=['map.json','index.json','index-terms.json','index-embeddings.json','index-vectors.f32','dedup-review.json','.design-map.lock'];
  for(const source of ['project','design'])for(const target of [...metadata,'entry'])for(const alias of [false,true]) {
    await t.test(`${source} ${target}${alias?' through a parent symlink':''}`,t=>{
      const f=fixture(t,{project:true}),dir=source==='project'?f.pdir:f.dir,entry=source==='project'?f.pfile:f.file;
      const file=target==='entry'?entry:join(dir,target);
      if(target!=='entry')writeFileSync(file,'{"description":"unchanged"}\n');
      const before=readFileSync(file),designBefore=readFileSync(f.file),projectBefore=readFileSync(f.pfile);
      const link=join(f.root,'map-alias');
      if(alias)symlinkSync(dir,link,'dir');
      const log=alias?join(link,file.slice(dir.length+1)):file;
      // Exercise configured discovery for direct targets and explicit folders for aliases.
      adoptFixture(f.root,{backlog:false,chain:false,adapter:false,extra:{designMap:{dir:'map',log},projectMap:{dir:'project-map'}}});
      const args=alias?['--dir',f.dir,'--project-dir',f.pdir,'--log',log]:[];
      const code=source==='project'?projectEntry.code:f.entry.code;
      const r=spawnExited(join(repo,'bin/orbit'),['design-map','mcp',...args],{cwd:f.root,env:f.env,encoding:'utf8',timeout:30000,
        input:[init,call(1,'get',{code}),call(2,'get',{code})].map(JSON.stringify).join('\n')+'\n'});
      assert.equal(r.status,0,r.stderr);
      assert.deepEqual(readFileSync(file),before,'protected target bytes must not change');
      assert.deepEqual(readFileSync(f.file),designBefore);assert.deepEqual(readFileSync(f.pfile),projectBefore);
      const replies=r.stdout.trim().split('\n').map(JSON.parse);assert.equal(replies.length,3);
      const expected=(source==='project'?projectBefore:designBefore).toString() + `\nTrust tier: unverified; status: stable; map: ${source}\n`;
      for(const reply of replies.slice(1))assert.equal(text(reply),expected);
      assert.match(r.stderr,/^design-map: query log unavailable: query log must not overwrite map entries or metadata\n$/);
    });
  }
  for(const configured of [false,true])await t.test(configured?'outside-map log appends two rows':'unset log stays off',t=>{
    const f=fixture(t,{project:true}),log=join(f.root,'logs','queries.jsonl');
    adoptFixture(f.root,{backlog:false,chain:false,adapter:false,extra:{designMap:{dir:'map',...(configured?{log}:{})},projectMap:{dir:'project-map'}}});
    const before=readFileSync(f.pfile),replies=f.run([init,call(1,'get',{code:projectEntry.code}),call(2,'get',{code:projectEntry.code})],{args:[]});
    for(const reply of replies.slice(1))assert.equal(text(reply),before.toString()+'\nTrust tier: unverified; status: stable; map: project\n');
    assert.deepEqual(readFileSync(f.pfile),before);
    if(!configured){assert.equal(existsSync(log),false);return;}
    const rows=readFileSync(log,'utf8').trim().split('\n').map(JSON.parse);
    assert.deepEqual(rows.map(row=>[row.version,row.request_id,row.tool,row.code]),[[1,1,'get',projectEntry.code],[1,2,'get',projectEntry.code]]);
  });
});

test('query log protects generated build artifacts',async t=>{
  for(const source of ['design','project'])for(const target of ['report','absent lock','existing lock'])for(const alias of [false,true]) {
    await t.test(`${source} ${target}${alias?' through a parent symlink':''}`,t=>{
      const f=fixture(t,{project:true}),dir=source==='design'?f.dir:f.pdir;
      const name=target==='report'?'merge-refused.json':'.design-map-build.lock',file=join(dir,name);
      const report=Buffer.from('{"refused":[]}\n'),owner=Buffer.from('active build\n');
      if(target==='report')writeFileSync(file,report);
      if(target==='existing lock'){mkdirSync(file);writeFileSync(join(file,'owner'),owner);}
      const link=join(f.root,'map-alias');
      if(alias)symlinkSync(dir,link,'dir');
      const log=alias?join(link,name):file;
      adoptFixture(f.root,{backlog:false,chain:false,adapter:false,extra:{designMap:{dir:'map',log},projectMap:{dir:'project-map'}}});
      const args=alias?['--dir',f.dir,'--project-dir',f.pdir,'--log',log]:[];
      const code=source==='design'?f.entry.code:projectEntry.code;
      const before=readFileSync(source==='design'?f.file:f.pfile);
      const r=spawnExited(join(repo,'bin/orbit'),['design-map','mcp',...args],{cwd:f.root,env:f.env,encoding:'utf8',timeout:30000,
        input:[init,call(1,'get',{code}),call(2,'get',{code})].map(JSON.stringify).join('\n')+'\n'});
      assert.equal(r.status,0,r.stderr||String(r.error));
      const replies=r.stdout.trim().split('\n').map(JSON.parse);assert.equal(replies.length,3);
      for(const reply of replies.slice(1))assert.equal(text(reply),before.toString()+`\nTrust tier: unverified; status: stable; map: ${source}\n`);
      if(target==='report')assert.deepEqual(readFileSync(file),report,'refusal report bytes must not change');
      if(target==='absent lock')assert.equal(existsSync(file),false,'logging must not create the build lock');
      if(target==='existing lock') {
        assert.ok(statSync(file).isDirectory());assert.deepEqual(readdirSync(file),['owner']);
        assert.deepEqual(readFileSync(join(file,'owner')),owner);
      }
      assert.match(r.stderr,/^design-map: query log unavailable: [^\n]+\n$/,'warn once across both retrievals');
    });
  }
  for(const configured of [false,true])await t.test(configured?'safe outside-map log appends two rows':'unset log stays off',t=>{
    const f=fixture(t,{project:true}),log=join(f.root,'logs','queries.jsonl');
    adoptFixture(f.root,{backlog:false,chain:false,adapter:false,extra:{designMap:{dir:'map',...(configured?{log}:{})},projectMap:{dir:'project-map'}}});
    const replies=f.run([init,call(1,'get',{code:f.entry.code}),call(2,'get',{code:projectEntry.code})],{args:[]});
    assert.equal(text(replies[1]),readFileSync(f.file,'utf8')+tier);
    assert.equal(text(replies[2]),readFileSync(f.pfile,'utf8')+'\nTrust tier: unverified; status: stable; map: project\n');
    if(!configured){assert.equal(existsSync(log),false);return;}
    const rows=readFileSync(log,'utf8').trim().split('\n').map(JSON.parse);
    assert.deepEqual(rows.map(row=>[row.version,row.request_id,row.tool,row.code]),[[1,1,'get',f.entry.code],[1,2,'get',projectEntry.code]]);
  });
});

test('query log protects remaining generated outputs',async t=>{
  // Omitting a generated name or limiting a subtree to its current filenames must fail here.
  const targets=['trade-offs/concurrency.md','merged/cluster.json','merged/log.jsonl',
    'trade-offs/nested/report.txt','merged/nested/state.txt','dropped-by-repair.json',
    'lint-intake.json','lint-costs.jsonl','project-sources.json','refresh-log.jsonl',
    '.project-refresh.lock','trade-offs','merged'];
  const cases=[...targets.flatMap(name=>['existing file','absent'].map(state=>({name,state}))),
    ...['.project-refresh.lock','trade-offs','merged'].map(name=>({name,state:'existing directory'}))];
  for(const source of ['design','project'])for(const {name,state} of cases)for(const alias of [false,true]) {
    await t.test(`${source} ${name}: ${state}${alias?' through a parent symlink':''}`,t=>{
      const f=fixture(t,{project:true}),dir=source==='design'?f.dir:f.pdir,file=join(dir,name);
      const original=Buffer.from('original bytes\n'),owner=Buffer.from('active owner\n');
      if(state==='existing file'){mkdirSync(join(file,'..'),{recursive:true});writeFileSync(file,original);}
      if(state==='existing directory'){mkdirSync(join(file,'nested'),{recursive:true});writeFileSync(join(file,'nested','owner'),owner);}
      const link=join(f.root,'map-alias');
      if(alias)symlinkSync(dir,link,'dir');
      const log=alias?join(link,name):file;
      adoptFixture(f.root,{backlog:false,chain:false,adapter:false,extra:{designMap:{dir:'map',log},projectMap:{dir:'project-map'}}});
      const args=alias?['--dir',f.dir,'--project-dir',f.pdir,'--log',log]:[];
      const code=source==='design'?f.entry.code:projectEntry.code;
      const designBefore=readFileSync(f.file),projectBefore=readFileSync(f.pfile);
      const r=spawnExited(join(repo,'bin/orbit'),['design-map','mcp',...args],{cwd:f.root,env:f.env,encoding:'utf8',timeout:30000,
        input:[init,call(1,'get',{code}),call(2,'get',{code})].map(JSON.stringify).join('\n')+'\n'});
      assert.equal(r.status,0,r.stderr||String(r.error));
      const replies=r.stdout.trim().split('\n').map(JSON.parse);assert.equal(replies.length,3);
      const expected=(source==='design'?designBefore:projectBefore).toString()+`\nTrust tier: unverified; status: stable; map: ${source}\n`;
      for(const reply of replies.slice(1))assert.equal(text(reply),expected);
      assert.deepEqual(readFileSync(f.file),designBefore);assert.deepEqual(readFileSync(f.pfile),projectBefore);
      if(state==='existing file')assert.deepEqual(readFileSync(file),original,'generated output bytes must not change');
      if(state==='absent')assert.equal(existsSync(file),false,'logging must not create a reserved path');
      if(state==='existing directory') {
        assert.ok(statSync(file).isDirectory());assert.deepEqual(readdirSync(file),['nested']);
        assert.deepEqual(readdirSync(join(file,'nested')),['owner']);
        assert.deepEqual(readFileSync(join(file,'nested','owner')),owner);
      }
      assert.match(r.stderr,/^design-map: query log unavailable: [^\n]+\n$/,'warn once across both retrievals');
    });
  }
  for(const location of ['outside map','unreserved map path','unset'])await t.test(`safe logging control: ${location}`,t=>{
    const f=fixture(t,{project:true}),log=location==='unreserved map path'?join(f.dir,'trade-offs-queries','merged.jsonl'):join(f.root,'logs','queries.jsonl');
    adoptFixture(f.root,{backlog:false,chain:false,adapter:false,extra:{designMap:{dir:'map',...(location==='unset'?{}:{log})},projectMap:{dir:'project-map'}}});
    const designBefore=readFileSync(f.file),projectBefore=readFileSync(f.pfile);
    const replies=f.run([init,call(1,'get',{code:f.entry.code}),call(2,'get',{code:projectEntry.code})],{args:[]});
    assert.equal(text(replies[1]),designBefore.toString()+tier);
    assert.equal(text(replies[2]),projectBefore.toString()+'\nTrust tier: unverified; status: stable; map: project\n');
    assert.deepEqual(readFileSync(f.file),designBefore);assert.deepEqual(readFileSync(f.pfile),projectBefore);
    if(location==='unset'){assert.equal(existsSync(log),false);assert.equal(existsSync(join(f.dir,'queries.jsonl')),false);return;}
    const rows=readFileSync(log,'utf8').trim().split('\n').map(JSON.parse);
    assert.deepEqual(rows.map(row=>[row.version,row.request_id,row.tool,row.code]),[[1,1,'get',f.entry.code],[1,2,'get',projectEntry.code]]);
  });
});

async function protectedQueryTargets(t,{files,directories,safe}) {
  const cases=[...[...files,...directories].flatMap(name=>['existing file','absent'].map(state=>({name,state}))),
    ...directories.map(name=>({name,state:'existing directory'}))];
  for(const source of ['design','project'])for(const {name,state} of cases)for(const alias of [false,true]) {
    await t.test(`${source} ${name}: ${state}${alias?' through a parent symlink':''}`,t=>{
      const f=fixture(t,{project:true}),dir=source==='design'?f.dir:f.pdir,file=join(dir,name);
      const original=Buffer.from('original bytes\n'),owner=Buffer.from('active owner\n');
      if(state==='existing file'){mkdirSync(join(file,'..'),{recursive:true});writeFileSync(file,original);}
      if(state==='existing directory'){mkdirSync(join(file,'nested'),{recursive:true});writeFileSync(join(file,'nested','owner'),owner);}
      const link=join(f.root,'map-alias');
      if(alias)symlinkSync(dir,link,'dir');
      const log=alias?join(link,name):file;
      adoptFixture(f.root,{backlog:false,chain:false,adapter:false,extra:{designMap:{dir:'map',log},projectMap:{dir:'project-map'}}});
      const args=alias?['--dir',f.dir,'--project-dir',f.pdir,'--log',log]:[];
      const code=source==='design'?f.entry.code:projectEntry.code;
      const designBefore=readFileSync(f.file),projectBefore=readFileSync(f.pfile);
      // Enter the same MCP CLI directly; shell command dispatch is covered above.
      const r=spawnExited(process.execPath,[join(repo,'ops/design_map_maps.mjs'),'mcp',...args],{cwd:f.root,env:f.env,encoding:'utf8',timeout:30000,
        input:[init,call(1,'get',{code}),call(2,'get',{code})].map(JSON.stringify).join('\n')+'\n'});
      assert.equal(r.status,0,r.stderr||String(r.error));
      const replies=r.stdout.trim().split('\n').map(JSON.parse);assert.equal(replies.length,3);
      const expected=(source==='design'?designBefore:projectBefore).toString()+`\nTrust tier: unverified; status: stable; map: ${source}\n`;
      for(const reply of replies.slice(1))assert.equal(text(reply),expected);
      assert.deepEqual(readFileSync(f.file),designBefore);assert.deepEqual(readFileSync(f.pfile),projectBefore);
      if(state==='existing file')assert.deepEqual(readFileSync(file),original,'reserved target bytes must not change');
      if(state==='absent')assert.equal(existsSync(file),false,'logging must not create a reserved path');
      if(state==='existing directory') {
        assert.ok(statSync(file).isDirectory());assert.deepEqual(readdirSync(file),['nested']);
        assert.deepEqual(readdirSync(join(file,'nested')),['owner']);
        assert.deepEqual(readFileSync(join(file,'nested','owner')),owner);
      }
      assert.match(r.stderr,/^design-map: query log unavailable: [^\n]+\n$/,'warn once across both retrievals');
    });
  }
  for(const name of [null,'../outside/queries.jsonl',...safe])await t.test(`safe logging control: ${name??'unset'}`,t=>{
    const f=fixture(t,{project:true}),log=join(f.dir,name??'queries.jsonl');
    adoptFixture(f.root,{backlog:false,chain:false,adapter:false,extra:{designMap:{dir:'map',...(name?{log}:{})},projectMap:{dir:'project-map'}}});
    const before=[f.file,f.pfile].map(file=>readFileSync(file));
    const replies=f.run([init,call(1,'get',{code:f.entry.code}),call(2,'get',{code:projectEntry.code})],{args:[]});
    assert.equal(text(replies[1]),before[0].toString()+tier);
    assert.equal(text(replies[2]),before[1].toString()+'\nTrust tier: unverified; status: stable; map: project\n');
    assert.deepEqual([f.file,f.pfile].map(file=>readFileSync(file)),before);
    if(!name){assert.equal(existsSync(log),false);return;}
    const rows=readFileSync(log,'utf8').trim().split('\n').map(JSON.parse);
    assert.deepEqual(rows.map(row=>[row.version,row.request_id,row.tool,row.code]),[[1,1,'get',f.entry.code],[1,2,'get',projectEntry.code]]);
  });
}

test('query log protects map build and refresh state',t=>protectedQueryTargets(t,{
  files:['distill-missing.json','segments.json','sources/project-sources.json','sources/pull-requests.json',
    'raw/log.jsonl','raw/book/segment.json','refresh/publication.json','refresh/publication-prev/map.json','refresh/publish-next/index.json'],
  directories:['sources','raw','refresh'],
  safe:['sources-queries/log.jsonl','raw-queries/log.jsonl','refresh-queries/log.jsonl'],
}));

// ops/design_map_repair.mjs owns repair/ in a copy: its records drive resume and stats, and the lock pid reclamation.
test('query log protects generated repair records',t=>protectedQueryTargets(t,{
  files:['repair/log.jsonl','repair/schema.json','repair/no-source.json','repair/batch-0001.json','repair/.repair.lock/pid'],
  directories:['repair','repair/.repair.lock'],
  safe:['repair-queries/log.jsonl'],
}));

test('query log protects map publication staging',t=>protectedQueryTargets(t,{
  files:['.map-stage-fixture/map.json','.map-stage-fixture/old-entries/domain/ENTRY.md',
    '.lint-stage-fixture/entries/domain/ENTRY.md','.orbit-write-fixture/map.json'],
  directories:['.map-stage-fixture','.lint-stage-fixture','.orbit-write-fixture'],
  safe:['.query-cache/log.jsonl','.map-stage/log.jsonl','.lint-staged/log.jsonl','.orbit-writer/log.jsonl',
    '../outside/.map-stage-fixture/map.json','../outside/.lint-stage-fixture/entries/domain/ENTRY.md','../outside/.orbit-write-fixture/map.json'],
}));

for(const mode of ['missing','unreadable'])test(`MCP logging failure preserves ${mode} project-map diagnostics`,t=>{
  const f=fixture(t,{project:true});
  rmSync(f.pdir,{recursive:true});
  if(mode==='unreadable')writeFileSync(f.pdir,'not a directory');
  const input=[init,call(1,'get',{code:projectEntry.code}),call(2,'get',{code:projectEntry.code}),
    call(3,'get',{code:projectEntry.code,source:'project'}),call(4,'get',{code:f.entry.code})].map(JSON.stringify).join('\n')+'\n';
  const run=log=>spawnExited(join(repo,'bin/orbit'),['design-map','mcp',...(log?['--log',f.home]:[])],{cwd:f.root,env:f.env,input,encoding:'utf8',timeout:30000});
  const plain=run(false),logged=run(true);
  for(const r of [plain,logged]) {
    assert.equal(r.status,0,r.stderr);
    const replies=r.stdout.trim().split('\n').map(JSON.parse);assert.equal(replies.length,5);
    for(const reply of replies.slice(1,4))toolError(reply);
    assert.match(replies[3].result.content[0].text,mode==='missing'?/entries: ENOENT/:/entries: ENOTDIR/);
    assert.equal(text(replies[4]),readFileSync(f.file,'utf8')+tier);
    assert.equal(r.stderr.split('\n').filter(line=>/project map unavailable/.test(line)).length,1);
  }
  assert.equal(logged.stdout,plain.stdout,'logging must preserve retrieval diagnostics');
  assert.equal(logged.stderr.split('\n').filter(line=>/query log unavailable/.test(line)).length,1);
  assert.equal(logged.stderr.split('\n').filter(line=>line&&!/query log unavailable/.test(line)).join('\n'),plain.stderr.trim());
});

test('MCP domain directives log unscored candidates in confidence/title order and log no-match searches',t=>{
  const f=fixture(t),log=join(f.home,'queries.jsonl');
  f.put({...f.entry,code:'TEST-3-FIRST',title:'AAA first'});
  f.put({...f.entry,code:'TEST-4-INFERRED',title:'AAA inferred',confidence:'inferred'});
  const replies=f.run([init,call(1,'directives',{domain:'concurrency',budget:0}),call(2,'search',{query:'no-such-term'})],{args:['--dir',f.dir,'--log',log]});
  assert.equal(text(replies[1]),'');assert.deepEqual(JSON.parse(text(replies[2])),[]);
  const rows=readFileSync(log,'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(rows[0].top10,[{code:'TEST-3-FIRST',bm25_rank:null,vector_rank:null,rerank_score:null},
    {code:'TEST-1-READY',bm25_rank:null,vector_rank:null,rerank_score:null},
    {code:'TEST-4-INFERRED',bm25_rank:null,vector_rank:null,rerank_score:null}]);
  assert.deepEqual(rows[1].top10,[]);
});

// NF-MV8S9JGBZ5OK: the project map served beside the design map, through the same search and MCP tools.
const label=rows=>rows.map(x=>`${x.map}:${x.code}`).sort();
const cliSearch=(f,args,cwd=f.root)=>spawnExited(join(repo,'bin/orbit'),['design-map','search',...args],{cwd,env:f.env,encoding:'utf8'});
const okCli=r=>{assert.equal(r.status,0,r.stderr||r.stdout);return r.stdout;};

test('CLI search --map selects the design map, the project map or both, labelling each row with its map',t=>{
  const f=fixture(t,{project:true});
  assert.deepEqual(label(JSON.parse(okCli(cliSearch(f,['identity','--map','project','--json'])))),['project:PH2-S1-IDENTITY_CHECK']);
  assert.deepEqual(label(JSON.parse(okCli(cliSearch(f,['identity','--map','design','--json'])))),['design:TEST-2-IDENTITY']);
  const all=cliSearch(f,['identity','--map','all','--json']);
  assert.deepEqual(label(JSON.parse(okCli(all))),['design:TEST-2-IDENTITY','project:PH2-S1-IDENTITY_CHECK']);assert.equal(all.stderr,'');
  assert.deepEqual(label(JSON.parse(okCli(cliSearch(f,['lease','--map','all','--json'])))),['project:PH1-S1-LEASE_FENCE']);
  const rows=okCli(cliSearch(f,['identity','--map','all'])).trim().split('\n').map(line=>line.split('\t'));
  assert.deepEqual(rows.map(r=>r[0]).sort(),['design','project']);assert.ok(rows.every(r=>r.length===9),'map, code, domain, title, path, directive, applies_when, kind, confidence');
  // Without --map the output keeps its shape: no label column or field.
  assert.match(okCli(cliSearch(f,['identity'])),/^TEST-2-IDENTITY\t/);
  assert.equal(Object.hasOwn(JSON.parse(okCli(cliSearch(f,['identity','--json'])))[0],'map'),false);
  for(const bad of [['identity','--map','bogus'],['identity','--map','project','--dir',f.dir],['identity','--map','all','--dir',f.dir]]) {
    const r=cliSearch(f,bad);assert.equal(r.status,1,bad.join(' '));assert.match(r.stderr,/--map/);
  }
  assert.deepEqual(label(JSON.parse(okCli(cliSearch(f,['identity','--map','design','--dir',f.dir,'--json'])))),['design:TEST-2-IDENTITY']);
});

test('CLI search --map all searches the design map alone when no project map is configured or it is unreadable; --map project refuses',t=>{
  const f=fixture(t);
  const r=cliSearch(f,['identity','--map','all','--json']);
  assert.deepEqual(label(JSON.parse(okCli(r))),['design:TEST-2-IDENTITY']);
  assert.match(r.stderr,/no project map configured/);assert.equal(r.stderr.trim().split('\n').length,1);
  const refused=cliSearch(f,['identity','--map','project']);assert.equal(refused.status,1);assert.match(refused.stderr,/no project map configured/);
  const g=fixture(t,{project:true});writeFileSync(g.pfile,'broken');
  const b=cliSearch(g,['identity','--map','all','--json']);
  assert.deepEqual(label(JSON.parse(okCli(b))),['design:TEST-2-IDENTITY']);assert.match(b.stderr,/project map/);assert.equal(b.stderr.trim().split('\n').length,1);
  assert.equal(cliSearch(g,['identity','--map','project']).status,1);
});

test('CLI search --map all preserves applicability fields and applies repeated domains before max',t=>{
  const f=fixture(t,{project:true}),args=['identity lease','--map','all','--json'];
  const all=JSON.parse(okCli(cliSearch(f,args)));
  const expected=all.find(row=>row.code==='PH1-S1-LEASE_FENCE');
  assert.equal(expected.domain,'concurrency');
  assert.equal(expected.directive,'Fence every lease publication with a token.');
  assert.equal(expected.kind,'decision'); assert.equal(expected.confidence,'stated');
  assert.equal(typeof expected.applies_when,'string');
  assert.deepEqual(JSON.parse(okCli(cliSearch(f,[...args,'--domain','concurrency','--domain','performance','--max','1']))),[expected]);
  const bad=cliSearch(f,[...args,'--domain','unknown']);
  assert.equal(bad.status,1);assert.equal(bad.stdout,'');assert.match(bad.stderr,/domain/);
});

test('rows from two maps interleave by rank, or sort by cross-encoder score when every row has one',async()=>{
  const {fuseMapHits}=await import('../ops/design_map_maps.mjs');
  const row=(code,extra={})=>({code,...extra});
  const fused=fuseMapHits([{label:'design',hits:[row('D1'),row('D2'),row('D3')]},{label:'project',hits:[row('P1'),row('P2')]}]);
  assert.deepEqual(fused.map(e=>`${e.map}:${e.code}`),['design:D1','project:P1','design:D2','project:P2','design:D3']);
  assert.deepEqual(fuseMapHits([{label:'design',hits:[row('D1'),row('D2')]},{label:'project',hits:[row('P1')]}],2).map(e=>e.code),['D1','P1']);
  const scored=fuseMapHits([{label:'design',hits:[row('D1',{rerank_score:1}),row('D2',{rerank_score:0.5})]},{label:'project',hits:[row('P1',{rerank_score:0.8})]}]);
  assert.deepEqual(scored.map(e=>`${e.map}:${e.code}`),['design:D1','project:P1','design:D2']);
  // One map without scores keeps rank order: scores from one reranker cannot place the unscored rows.
  assert.deepEqual(fuseMapHits([{label:'design',hits:[row('D1',{rerank_score:1})]},{label:'project',hits:[row('P1')]}]).map(e=>e.code),['D1','P1']);
  assert.deepEqual(fuseMapHits([{label:'project',hits:[row('P1')]}]).map(e=>[e.map,e.code]),[['project','P1']]);
  assert.deepEqual(fuseMapHits([]),[]);
});

test('MCP search and get accept a source of project, design or all (default all) and label each result with its map',t=>{
  const f=fixture(t,{project:true});
  const r=f.run([init,request(1,'tools/list'),call(2,'search',{query:'identity'}),call(3,'search',{query:'identity',source:'project'}),
    call(4,'search',{query:'identity',source:'design'}),call(5,'search',{query:'lease'}),call(6,'search',{query:'identity',source:'all',max:1}),
    call(7,'get',{code:'PH1-S1-LEASE_FENCE'}),call(8,'get',{code:'PH1-S1-LEASE_FENCE',source:'project'}),call(9,'get',{code:'PH1-S1-LEASE_FENCE',source:'design'}),
    call(10,'get',{code:'TEST-1-READY',source:'project'}),call(11,'get',{code:'TEST-1-READY'}),call(12,'search',{query:'identity',source:'bogus'}),
    call(13,'directives',{query:'identity',budget:200})],{args:[]});
  const tools=Object.fromEntries(r[1].result.tools.map(tool=>[tool.name,tool]));
  for(const name of ['search','get'])assert.deepEqual(tools[name].inputSchema.properties.source,{type:'string',enum:['project','design','all'],default:'all'},name);
  assert.equal(tools.directives.inputSchema.properties.source,undefined,'directives stay on the design map');
  assert.deepEqual(label(JSON.parse(text(r[2]))),['design:TEST-2-IDENTITY','project:PH2-S1-IDENTITY_CHECK']);
  assert.deepEqual(label(JSON.parse(text(r[3]))),['project:PH2-S1-IDENTITY_CHECK']);
  assert.deepEqual(label(JSON.parse(text(r[4]))),['design:TEST-2-IDENTITY']);
  assert.deepEqual(label(JSON.parse(text(r[5]))),['project:PH1-S1-LEASE_FENCE']);
  assert.equal(JSON.parse(text(r[6])).length,1,'max applies after fusion');
  assert.deepEqual(Object.keys(JSON.parse(text(r[2]))[0]),['map','code','title','directive','applies_when','kind','confidence','path']);
  const projectTier='\nTrust tier: unverified; status: stable; map: project\n';
  assert.equal(text(r[7]),readFileSync(f.pfile,'utf8')+projectTier);assert.equal(text(r[8]),readFileSync(f.pfile,'utf8')+projectTier);
  toolError(r[9]);toolError(r[10]);
  assert.equal(text(r[11]),readFileSync(f.file,'utf8')+tier);
  toolError(r[12]);assert.match(r[12].result.content[0].text,/source/);
  assert.equal(text(r[13]),'TEST-2-IDENTITY: Check identity before acting.\n');
});

test('a missing project map leaves MCP search and get on the design map alone; a project-only request says so',t=>{
  const f=fixture(t);
  const r=f.run([init,call(1,'search',{query:'identity'}),call(2,'get',{code:'TEST-2-IDENTITY'}),call(3,'search',{query:'identity',source:'project'}),call(4,'get',{code:'TEST-2-IDENTITY',source:'project'})],{args:[]});
  assert.deepEqual(label(JSON.parse(text(r[1]))),['design:TEST-2-IDENTITY']);
  assert.match(text(r[2]),/; map: design\n$/);
  toolError(r[3]);assert.match(r[3].result.content[0].text,/no project map configured/);toolError(r[4]);
  // An unreadable configured project map warns once on stderr; the design map keeps serving.
  const g=fixture(t,{project:true});writeFileSync(g.pfile,'broken');
  const input=[init,call(1,'search',{query:'identity'}),call(2,'get',{code:'TEST-2-IDENTITY'}),call(3,'search',{query:'identity',source:'project'})].map(JSON.stringify).join('\n')+'\n';
  const broken=spawnExited(join(repo,'bin/orbit'),['design-map','mcp'],{cwd:g.root,env:g.env,input,encoding:'utf8',timeout:30000});
  // Two diagnostics at most: the design map's own lexical fallback and one project-map line, never repeated.
  assert.equal(broken.status,0,broken.stderr);assert.equal(broken.stderr.split('\n').filter(line=>/project map unavailable/.test(line)).length,1);assert.ok(broken.stderr.trim().split('\n').length<=2,broken.stderr);
  const replies=broken.stdout.trim().split('\n').map(JSON.parse);
  assert.deepEqual(label(JSON.parse(text(replies[1]))),['design:TEST-2-IDENTITY']);assert.match(text(replies[2]),/; map: design\n$/);toolError(replies[3]);
});

// T-MVQLW4I7WRSL: setup registers one user-scope server, naming only the shared design map, so an explicit --dir takes
// the project map from the session's own project; --project-dir still names one beside it.
test('an explicit --dir serves the session project\'s own project map, or none; --project-dir names one beside it',t=>{
  // `other` is a project whose config names no project map.
  const f=fixture(t,{project:true}),other=fixture(t,{project:true});
  adoptFixture(other.root,{backlog:false,chain:false,adapter:false,extra:{designMap:{dir:'map'}}});
  assert.deepEqual(label(JSON.parse(text(f.run([init,call(1,'search',{query:'lease'})],{args:['--dir',f.dir]})[1]))),['project:PH1-S1-LEASE_FENCE']);
  const none=other.run([init,call(1,'search',{query:'lease'}),call(2,'search',{query:'lease',source:'project'})],{args:['--dir',f.dir]});
  assert.deepEqual(JSON.parse(text(none[1])),[]);toolError(none[2]);assert.match(none[2].result.content[0].text,/no project map configured/);
  const r=other.run([init,call(1,'search',{query:'lease'}),call(2,'get',{code:'PH1-S1-LEASE_FENCE'})],{args:['--dir',f.dir,'--project-dir',f.pdir]});
  assert.deepEqual(label(JSON.parse(text(r[1]))),['project:PH1-S1-LEASE_FENCE']);assert.match(text(r[2]),/; map: project\n$/);
  const usage=spawnExited(join(repo,'bin/orbit'),['design-map','mcp','--project-dir'],{cwd:f.root,env:f.env,input:JSON.stringify(init)+'\n'+JSON.stringify(call(1,'search',{query:'lease'}))+'\n',encoding:'utf8',timeout:30000});
  assert.equal(usage.status,0);toolError(JSON.parse(usage.stdout.trim().split('\n')[1]));
});

test('a malformed session config leaves an explicit --dir on the design map alone, reported once on stderr',t=>{
  const f=fixture(t,{project:true});writeFileSync(join(f.root,'.orbit','config.json'),'{"projectMap":');
  const input=[init,call(1,'search',{query:'lease'}),call(2,'search',{query:'lease',source:'project'}),call(3,'get',{code:'TEST-1-READY'})].map(JSON.stringify).join('\n')+'\n';
  const r=spawnExited(join(repo,'bin/orbit'),['design-map','mcp','--dir',f.dir],{cwd:f.root,env:f.env,input,encoding:'utf8',timeout:30000});
  assert.equal(r.status,0,r.stderr);
  assert.equal(r.stderr.split('\n').filter(line=>/^design-map: project configuration unavailable: .+; serving the design map alone$/.test(line)).length,1,r.stderr);
  const replies=r.stdout.trim().split('\n').map(JSON.parse);
  assert.deepEqual(JSON.parse(text(replies[1])),[]);toolError(replies[2]);assert.match(replies[2].result.content[0].text,/no project map configured/);
  assert.equal(text(replies[3]),readFileSync(f.file,'utf8')+tier);
});

test('MCP query log rows carry the map label when the project map is searched',t=>{
  const f=fixture(t,{project:true}),log=join(f.home,'queries.jsonl');
  f.run([init,call(1,'search',{query:'identity'}),call(2,'search',{query:'identity',source:'design'})],{args:['--dir',f.dir,'--project-dir',f.pdir,'--log',log]});
  const rows=readFileSync(log,'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(rows[0].top10.map(x=>[x.map,x.code,x.bm25_rank]).sort(),[['design','TEST-2-IDENTITY',1],['project','PH2-S1-IDENTITY_CHECK',1]]);
  assert.deepEqual(rows[1].top10,[{code:'TEST-2-IDENTITY',bm25_rank:1,vector_rank:null,rerank_score:null}]);
  assert.equal(rows[1].parameters.source,'design');
});

test('validation record: get scans the entry it returns whatever the record says, and a stale record fails the whole map closed',t=>{
  const f=fixture(t,{project:true}),args=['--dir',f.dir,'--project-dir',f.pdir],privateHome='/'+['Users','fixture-person','private'].join('/');
  const hash=spawnExited(process.execPath,[join(repo,'ops/design_map.mjs'),'hash','--dir',f.pdir],{env:f.env,cwd:f.root,encoding:'utf8'});
  assert.equal(hash.status,0,hash.stderr);
  const record=join(f.pdir,'index-validation.json'),written=readFileSync(record,'utf8');
  const original=readFileSync(f.pfile,'utf8'),other='PH2-S1-IDENTITY_CHECK';
  let r=f.run([init,call(1,'search',{query:'lease',source:'project'}),call(2,'get',{code:projectEntry.code,source:'project'})],{args});
  assert.deepEqual(JSON.parse(text(r[1])).map(e=>e.code),[projectEntry.code]);assert.equal(text(r[2]),original+'\nTrust tier: unverified; status: stable; map: project\n');
  // A prohibited name inserted after hash, the record untouched: its hash no longer matches, so a fresh read scans and refuses.
  writeFileSync(f.pfile,original+'\n'+privateHome+'\n');
  r=f.run([init,call(3,'search',{query:'lease',source:'project'}),call(4,'get',{code:projectEntry.code,source:'project'}),call(5,'get',{code:other,source:'project'})],{args});
  r.slice(1).forEach(toolError);assert.ok(!JSON.stringify(r).includes('fixture-person'));
  assert.equal(readFileSync(record,'utf8'),written,'a refused read leaves the record alone');
  // A record that does name the tampered bytes (forged, or raced) lets the whole-map read skip the scan, so search
  // serves rows; get still scans the one entry it returns and refuses it, while an untouched entry is served.
  const tampered=readMap(f.pdir,{record:false});
  writeFileSync(record,JSON.stringify(validationRecord(mapHash(tampered.files),tampered.entries)));
  r=f.run([init,call(6,'search',{query:'lease',source:'project'}),call(7,'get',{code:projectEntry.code,source:'project'}),call(8,'get',{code:other,source:'project'})],{args});
  assert.deepEqual(JSON.parse(text(r[1])).map(e=>e.code),[projectEntry.code]);
  toolError(r[2]);assert.match(r[2].result.content[0].text,/project generality: a home folder that names someone/);assert.ok(!JSON.stringify(r[2]).includes('fixture-person'));
  assert.match(text(r[3]),/^---\ncode: PH2-S1-IDENTITY_CHECK\n/);
});

// docs/DESIGN-MAP.md, Validation record: over a read served from index.json, get still scans the one entry it
// returns, from the bytes just read; search rows and directives come from the served entries; CLI render scans what
// it renders. The YAML parses of each readMap pass are counted by tests/helpers/count-readmap-hook.mjs.
test('entries file: get over an index-served read returns the current bytes and scans them, and a fresh read after an edit parses and refuses',t=>{
  const f=fixture(t,{project:true}),args=['--dir',f.dir,'--project-dir',f.pdir],privateHome='/'+['Users','fixture-person','private'].join('/');
  const cli=(...argv)=>spawnExited(process.execPath,['--import',hook,join(repo,'ops/design_map.mjs'),...argv],{env:f.env,cwd:f.root,encoding:'utf8'});
  const hook=pathToFileURL(join(repo,'tests/helpers/count-readmap-hook.mjs')).href,passes=join(f.root,'passes.jsonl');
  f.env.DISPATCH_BENCH_PASSES=passes;
  const parses=()=>{const counts=readFileSync(passes,'utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line).parses);writeFileSync(passes,'');return counts;};
  const served=message=>{const counts=parses();assert.ok(counts.length&&counts.every(n=>n===0),`${message}: ${counts}`);};
  for(const dir of [f.dir,f.pdir]) {const r=cli('hash','--dir',dir);assert.equal(r.status,0,r.stderr);}
  parses();
  const record=join(f.pdir,'index-validation.json'),written=readFileSync(record,'utf8');
  const other=join(f.pdir,'entries','security','PH2-S1-IDENTITY_CHECK.md'),original=readFileSync(f.pfile,'utf8');
  const session=(source='all')=>f.run([init,call(1,'search',{query:'lease',source}),call(2,'get',{code:projectEntry.code,source:'project'}),
    call(3,'get',{code:'PH2-S1-IDENTITY_CHECK',source:'project'}),call(4,'get',{code:'TEST-1-READY',source:'design'}),
    call(5,'directives',{domain:'concurrency',budget:200})],{args,nodeArgs:['--import',hook]});
  let r=session();
  assert.deepEqual(JSON.parse(text(r[1])).map(e=>`${e.map}:${e.code}`),[`project:${projectEntry.code}`]);
  assert.equal(text(r[2]),original+'\nTrust tier: unverified; status: stable; map: project\n');
  assert.equal(text(r[4]),readFileSync(f.file,'utf8')+tier);assert.match(text(r[5]),/^TEST-1-READY: /);
  served('every pass is served from index.json');
  // Body edits leave every entry's front matter, and so index.json, as built. A record that names the edited bytes
  // (forged, or raced) serves the read from index.json; get returns the bytes just read and scans them, so the
  // entry carrying a prohibited name is refused and the other is served with its new prose.
  writeFileSync(f.pfile,original+'\n'+privateHome+'\n');writeFileSync(other,readFileSync(other,'utf8')+'\nProse added after hash.\n');
  const edited=readMap(f.pdir,{record:false});
  writeFileSync(record,JSON.stringify(validationRecord(mapHash(edited.files),edited.entries)));
  r=session();
  assert.deepEqual(JSON.parse(text(r[1])).map(e=>`${e.map}:${e.code}`),[`project:${projectEntry.code}`],'search rows come from the served entries');
  toolError(r[2]);assert.match(r[2].result.content[0].text,/project generality: a home folder that names someone/);
  assert.match(text(r[3]),/\nProse added after hash\.\n\nTrust tier: unverified; status: stable; map: project\n$/);
  assert.ok(!JSON.stringify(r).includes('fixture-person'));
  served('the forged record and its index.json serve every pass');
  const rendered=cli('render','directives','--domain','concurrency','--max','2','--dir',f.pdir);
  assert.equal(rendered.status,1);assert.match(rendered.stderr,/project generality: a home folder that names someone/);assert.deepEqual(parses(),[0]);
  // The record hash wrote no longer names these bytes: a fresh read parses every entry, scans, and refuses.
  writeFileSync(record,written);
  r=session('project');r.slice(1,4).forEach(toolError);assert.ok(!JSON.stringify(r).includes('fixture-person'));
  const counts=parses();assert.ok(counts.includes(2),`a project pass parses both entries: ${counts}`);
  assert.equal(readFileSync(record,'utf8'),written,'a refused read leaves the record alone');
});

// T-MW8FZ44KMNUQ: designMap.sections uses the source segment index, independently of card citations.
function sectionFixture(t,{project=false}={}) {
  const f=fixture(t,{project}),book='fixture-book',file='book.md';
  const payloads=['# Readiness\nWait until ready.\nWhole first segment ends here.',
    '# Identity\nCheck identity.\nWhole second segment ends here.',
    '# Readiness identity\nBoth checks matter.\nWhole third segment ends here.',
    '# Index\nreadiness identity readiness identity\nIndex ends here.'];
  mkdirSync(join(f.dir,'sources',book),{recursive:true});
  const source=join(f.dir,'sources',book,file);writeFileSync(source,payloads.join('\n'));
  const segments=payloads.map((payload,i)=>({book,file,prefix:`FIX-S${i+1}`,chapter:payload.split('\n')[0],
    start:i*3+1,end:i*3+3}));
  writeFileSync(join(f.dir,'segments.json'),JSON.stringify({books:[{book,segments}]}));
  const configure=(sections,extra={})=>{
    const config=JSON.parse(readFileSync(join(f.root,'.orbit/config.json'),'utf8'));
    config.designMap={dir:'map',...(sections===undefined?{}:{sections}),...extra};
    writeFileSync(join(f.root,'.orbit/config.json'),JSON.stringify(config));
    return resolveConfig(config,f.root,f.home);
  };
  const handler=sections=>{
    const config=configure(sections),h=createHandler(config.designMap.dir,{sections:config.designMap.sections,projectDir:config.projectMap?.dir});
    h(init);t.after(()=>h.close());return h;
  };
  return {...f,book,source,payloads,segments,configure,handler};
}

test('designMap.sections opt-in preserves card bytes and adds two complete independently retrieved source sections',async t=>{
  const f=sectionFixture(t),args={query:'readiness identity',max:1,source:'design'},message=call(1,'search',args);
  const unset=await f.handler(undefined)(message),off=await f.handler(false)(message);
  assert.equal(JSON.stringify(off),JSON.stringify(unset),'off and unset preserve the complete response');
  const cards=JSON.parse(text(off));assert.equal(cards.length,1);
  assert.deepEqual(Object.keys(cards[0]),['map','code','title','directive','applies_when','kind','confidence','path']);
  assert.equal(off.result.content.length,2,'legacy cards and lexical fallback notice only');
  const on=await f.handler(true)(message);assert.equal(text(on),text(off));
  const added=on.result.content.slice(off.result.content.length);
  assert.equal(added.length,2,'at most two sections even when more match, regardless of card max');
  for(const block of added) {
    const i=f.payloads.findIndex(payload=>block.text.endsWith(payload));assert.ok(i>=0&&i<3,'whole guidance segment');
    assert.equal(block.text,`Source section (design map; book: ${f.book}; file: book.md; lines: ${i*3+1}–${i*3+3})\n${f.payloads[i]}`);
  }
  // The cards cite an unrelated outside file; a query only in source text still retrieves sections with no cards.
  const independent=await f.handler(true)(call(2,'search',{query:'segment ends',source:'design'}));
  assert.deepEqual(JSON.parse(text(independent)),[]);
  assert.equal(independent.result.content.filter(c=>c.text.startsWith('Source section (')).length,2);
  const identity=await f.handler(true)(call(3,'search',{query:'identity',source:'design'}));
  assert.ok(identity.result.content.some(c=>c.text.endsWith(f.payloads[1])));
  assert.ok(!identity.result.content.some(c=>c.text.endsWith(f.payloads[0])),'query changes section selection');
  // The command resolves the project's opt-in, including when user-scope registration supplies --dir.
  f.configure(true);
  assert.equal(JSON.stringify(f.run([init,message])[1]),JSON.stringify(on));
});

test('an unreadable section falls back to the cards alone',async t=>{
  const f=sectionFixture(t),message=call(1,'search',{query:'readiness',source:'design'});
  const before=await f.handler(false)(message);unlinkSync(f.source);
  const after=await f.handler(true)(message);assert.equal(text(after),text(before));
  assert.deepEqual(after.result.content.slice(before.result.content.length),[{type:'text',text:'Source sections unavailable (design map): missing or unreadable source; returning cards alone.'}]);
});

test('sections with no match or a project map without sources return cards and one reason line',async t=>{
  const f=sectionFixture(t,{project:true}),h=f.handler(true);
  const none=await h(call(1,'search',{query:'unfindableword',source:'design'}));
  assert.deepEqual(JSON.parse(text(none)),[]);
  assert.equal(none.result.content.at(-1).text,'Source sections unavailable (design map): no matching guidance sections; returning cards alone.');
  const project=await h(call(2,'search',{query:'lease',source:'project'}));
  assert.deepEqual(JSON.parse(text(project)).map(e=>e.code),['PH1-S1-LEASE_FENCE']);
  assert.equal(project.result.content.at(-1).text,'Source sections unavailable (project map): missing or unreadable segment manifest; returning cards alone.');
});

test('the query log records the tokens the sections added',t=>{
  const f=sectionFixture(t),log=join(f.home,'queries.jsonl');
  f.configure(true,{log});
  const replies=f.run([init,call(1,'search',{query:'identity'}),call(2,'search',{query:'unfindableword'})]);
  const added=replies[1].result.content.filter(c=>c.text.startsWith('Source section (')).map(c=>c.text).join('');
  const rows=readFileSync(log,'utf8').trim().split('\n').map(JSON.parse);
  assert.ok(added.length>0);
  assert.equal(rows[0].sections_chars,Array.from(added).length);
  assert.equal(rows[0].sections_estimated_tokens,Math.ceil(Array.from(added).length/4));
  assert.equal(rows[1].sections_chars,0);assert.equal(rows[1].sections_estimated_tokens,0);
  f.configure(false,{log});f.run([init,call(3,'search',{query:'identity'})]);
  const off=JSON.parse(readFileSync(log,'utf8').trim().split('\n').at(-1));
  assert.equal(off.sections_chars,0);assert.equal(off.sections_estimated_tokens,0);
});

for(const boundary of ['source traversal','source symlink','sources symlink','manifest symlink','invalid bounds','malformed manifest'])
test(`source sections refuse ${boundary} without exposing outside text`,async t=>{
  const f=sectionFixture(t),manifest=join(f.dir,'segments.json');
  if(boundary==='source traversal')f.segments[0].file='../../outside.md';
  if(boundary==='source symlink'){unlinkSync(f.source);symlinkSync(join(f.root,'outside.md'),f.source);}
  if(boundary==='sources symlink'){rmSync(join(f.dir,'sources'),{recursive:true});symlinkSync(f.root,join(f.dir,'sources'));}
  if(boundary==='invalid bounds')f.segments[0].end=999;
  writeFileSync(manifest,JSON.stringify({sources:f.root,books:[{segments:f.segments}]}));
  if(boundary==='manifest symlink'){unlinkSync(manifest);symlinkSync(join(f.root,'outside.md'),manifest);}
  if(boundary==='malformed manifest')writeFileSync(manifest,'{');
  const response=await f.handler(true)(call(1,'search',{query:'readiness'}));
  assert.deepEqual(JSON.parse(text(response)).map(e=>e.code),['TEST-1-READY']);
  assert.match(response.result.content.at(-1).text,/^Source sections unavailable .*; returning cards alone\.$/);
  assert.ok(!JSON.stringify(response).includes('PRIVATE OUTSIDE CONTENT'));
  assert.equal(response.result.content.filter(c=>c.text.startsWith('Source section (')).length,0);
});

test('source sections recheck selected sources after indexing and never return a partial oversized segment',async t=>{
  const f=sectionFixture(t),h=f.handler(true);
  const first=await h(call(1,'search',{query:'identity'}));
  assert.equal(first.result.content.filter(c=>c.text.startsWith('Source section (')).length,2);
  unlinkSync(f.source);
  const missing=await h(call(2,'search',{query:'identity'}));
  assert.equal(text(missing),text(first));
  assert.match(missing.result.content.at(-1).text,/missing or unreadable source/);
  const large='# Identity\n'+('identity '.repeat(9000))+'\nEnd of oversized segment.';
  writeFileSync(f.source,[f.payloads[0],large,...f.payloads.slice(2)].join('\n'));
  const oversized=await f.handler(true)(call(3,'search',{query:'identity'}));
  assert.equal(text(oversized),text(first));
  assert.ok(oversized.result.content.some(c=>/complete segment exceeds the response byte budget/.test(c.text)));
  assert.ok(!JSON.stringify(oversized).includes('End of oversized segment'));
  assert.ok(oversized.result.content.some(c=>c.text.endsWith(f.payloads[2])),'another whole section still fits');
  assert.ok(oversized.result.content.reduce((n,c)=>n+Buffer.byteLength(c.text),0)<=65536);
});

test('source all adds at most two sections across design and project source layouts and ignores external manifest roots',async t=>{
  const f=sectionFixture(t,{project:true}),source='Lease identity publication.\nWhole project source ends here.';
  mkdirSync(join(f.pdir,'sources','task'),{recursive:true});writeFileSync(join(f.pdir,'sources','task','lease.md'),source);
  writeFileSync(join(f.pdir,'segments.json'),JSON.stringify({class:'project',sources:f.root,books:[{segments:[
    {book:'project-task',file:'task/lease.md',prefix:'PH1-S1',chapter:'Lease',start:1,end:2}]}]}));
  const response=await f.handler(true)(call(1,'search',{query:'identity',source:'all'}));
  assert.equal(JSON.parse(text(response)).length,2);
  const sections=response.result.content.filter(c=>c.text.startsWith('Source section ('));
  assert.equal(sections.length,2);
  assert.ok(sections[0].text.startsWith('Source section (design map;'));
  assert.equal(sections[1].text,`Source section (project map; book: project-task; file: task/lease.md; lines: 1–2)\n${source}`);
  rmSync(join(f.pdir,'sources'),{recursive:true});
  const missing=await f.handler(true)(call(2,'search',{query:'lease',source:'project'}));
  assert.equal(JSON.parse(text(missing))[0].code,'PH1-S1-LEASE_FENCE');
  assert.match(missing.result.content.at(-1).text,/missing or unreadable sources folder/);
});


test('source sections refuse a map replaced by a symlink after indexing',async t=>{
  const f=sectionFixture(t),h=f.handler(true),message=call(1,'search',{query:'identity'});
  const first=await h(message);assert.ok(first.result.content.some(c=>c.text.startsWith('Source section (')));
  const moved=join(f.root,'moved-map');renameSync(f.dir,moved);symlinkSync(moved,f.dir);
  const after=await h(message);assert.equal(text(after),text(first));
  assert.ok(!after.result.content.some(c=>c.text.startsWith('Source section (')));
  assert.match(after.result.content.at(-1).text,/missing or unreadable source/);
});
