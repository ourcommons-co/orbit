import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ChildProcess } from 'node:child_process';
import { chmodSync, mkdirSync, readFileSync, writeFileSync, rmSync, readdirSync, lstatSync, symlinkSync, linkSync, existsSync, cpSync, statSync, unlinkSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { stringify } from 'yaml';
import { makeProject } from './helpers/project.mjs';
import { loadProfile } from '../ops/socrates_profile.mjs';
import { validate, resolveConfig } from '../plugin/lib/config.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { delayedResidentCleanup, heldResidentChild, waitForResidentCleanup } from './helpers/resident-cleanup.mjs';
import { readPs } from './helpers/probe.mjs';
import * as designMap from '../ops/design_map.mjs';
import { DENYLIST, scannerDigest } from '../plugin/lib/generality.mjs';
import { writeCorpus } from './helpers/project-map-corpus.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { querySpoolPath } from '../ops/design_map_log.mjs';

const repo = join(import.meta.dirname, '..'), cli = join(repo, 'ops/design_map.mjs');
const domains = ['concurrency','distributed-coordination','reliability-and-operations','testing-and-verification','architecture-and-boundaries','process-and-delivery'];
function fixture(t) {
  const root = makeProject({prefix:'orbit-design-map-'}), dir = join(root,'map'), home = join(root,'home');
  mkdirSync(home); mkdirSync(dir); t.after(()=>rmSync(root,{recursive:true,force:true}));
  const env = {...withoutOrbitEnv(), HOME:home};
  const entries = domains.map((domain,i)=>({code:`TEST-${i+1}-RULE`,title:`Rule ${i+1}`,kind:'rule',domain,source_form:'prose',
    directive: i===0 ? 'Wait for readiness before publishing.' : 'Check identity before acting.',rationale:'Silent assumptions cause errors.',problem:'',applies_when:'A boundary is crossed.',
    does_not_apply_when:'No shared state exists.',trade_off:'Validation costs time.',check:'A mismatch fails before an effect.',anti_pattern:'Trust inherited state.',
    tags:i===0 ? ['readiness','publishing'] : ['identity'],confidence:'stated',citations:[{book:'Fixture rules',file:'rules.md',chapter:String(i+1),section:'Rule',lines:[1,4]}]}));
  function put(entry, path=join(dir,'entries',entry.domain,entry.code+'.md')) { mkdirSync(join(path,'..'),{recursive:true});writeFileSync(path,'---\n'+stringify(entry)+'---\n\n# '+entry.title+'\n'); return path; }
  entries.forEach(e=>put(e));
  const run = (...args)=>spawnExited(process.execPath,[cli,...args,'--dir',dir],{env,cwd:root,encoding:'utf8'});
  return {root,dir,home,env,entries,put,run};
}
function ok(r) { assert.equal(r.status,0,r.stderr||r.stdout); return r.stdout.trim(); }

function queryLogFixture(t,{log='.orbit/queries/search.jsonl',...designMap}={}) {
  const f=fixture(t);
  adoptFixture(f.root,{backlog:false,chain:false,adapter:false,extra:{designMap:{dir:'map',...designMap,...(log===null?{}:{log})}}});
  f.log=log===null?join(f.root,'.orbit/queries/search.jsonl'):join(f.root,log);
  f.search=(...args)=>spawnExited(join(repo,'bin/orbit'),['design-map','search',...args],{env:f.env,cwd:f.root,encoding:'utf8'});
  f.rows=()=>readFileSync(f.log,'utf8').trim().split('\n').map(JSON.parse);
  return f;
}

test('CLI observation parameters normalize the actual search arguments without changing query text',()=>{
  assert.deepEqual(designMap.parseSearchArgs(['search','readiness; $(false)','boundary','--max','1','--json','--hybrid','--rerank',
    '--rerank-k','2','--rerank-command','local scorer','--command','local encoder','--dir','fixture-map']),
  {query:'readiness; $(false) boundary',max:1,hybrid:true,rerank:true,dir:'fixture-map',command:'local encoder',rerank_k:2,rerank_command:'local scorer'});
});

test('CLI observation parameters retain repeated search domains and reject unknown domains',()=>{
  assert.deepEqual(designMap.parseSearchArgs(['search','identity','--domain','testing-and-verification','--domain','architecture-and-boundaries']),
    {query:'identity',max:20,hybrid:false,rerank:false,domain:['testing-and-verification','architecture-and-boundaries']});
  assert.throws(()=>designMap.parseSearchArgs(['search','identity','--domain','unknown']),/unknown domain/);
});

for(const args of [['search'],['search','query','--max','-1'],['search','query','--rerank'],['search','query','--out','file']])
test(`CLI observation rejects invalid search arguments before logging: ${args.join(' ')}`,()=>{
  assert.throws(()=>designMap.parseSearchArgs(args),/needs|requires|not valid/);
});

test('CLI query log appends version-1 observations and shares the supplied agent session across processes',t=>{
  const f=queryLogFixture(t);f.env.ORBIT_DESIGN_MAP_SESSION='fixture-agent-session';
  assert.equal(JSON.parse(ok(f.search('readiness','--json','--max','1')))[0].code,'TEST-1-RULE');
  assert.deepEqual(JSON.parse(ok(f.search('no-matching-phrase','--json'))),[]);
  const rows=f.rows();assert.equal(rows.length,2);
  for(const row of rows) {
    assert.equal(row.version,1);assert.equal(row.tool,'cli-search');assert.equal(row.session_id,'fixture-agent-session');
    assert.equal(new Date(row.ts).toISOString(),row.ts);
    assert.ok(Number.isFinite(row.latency_ms)&&row.latency_ms>=0);
    assert.match(row.request_id,/^[a-f0-9-]{36}$/);
  }
  assert.notEqual(rows[0].request_id,rows[1].request_id);
  assert.equal(rows[0].query,'readiness');
  assert.deepEqual(rows[0].parameters,{query:'readiness',max:1,hybrid:false,rerank:false});
  assert.deepEqual(rows[0].top10,[{code:'TEST-1-RULE',bm25_rank:1,vector_rank:null,rerank_score:null}]);
  assert.equal(rows[1].query,'no-matching-phrase');assert.deepEqual(rows[1].top10,[]);
  assert.equal(readFileSync(f.log,'utf8').includes('Silent assumptions'),false);
});

// BF-MW2WV7YH4M1J: a seedling's sandbox denies the main checkout. A read-only .orbit stands in for it.
const AS_ROOT=process.getuid?.()===0;
function sandboxedSearchFixture(t) {
  const f=queryLogFixture(t,{log:'.orbit/design-map-queries.jsonl'}),orbit=join(f.root,'.orbit');
  f.ideas=join(f.root,'ideas');mkdirSync(f.ideas);f.env.ORBIT_IDEAS=f.ideas;
  f.readOnly=run=>{chmodSync(orbit,0o555);try {return run();}finally {chmodSync(orbit,0o755);}};
  f.spool=querySpoolPath(f.log,f.ideas);
  f.collect=(...args)=>spawnExited(join(repo,'bin/orbit'),['design-map','collect-log',...args],{env:f.env,cwd:f.root,encoding:'utf8',timeout:30000});
  return f;
}

for(const args of [[],['--map','design']])test(`R: a search over a read-only .orbit keeps its row, and the host collects it into the project's log ${args.join(' ')}`,{skip:AS_ROOT},t=>{
  const f=sandboxedSearchFixture(t);f.env.ORBIT_DESIGN_MAP_SESSION='seedling-session';
  const r=f.readOnly(()=>f.search('readiness','--json',...args));
  assert.equal(JSON.parse(ok(r))[0].code,'TEST-1-RULE');assert.doesNotMatch(r.stderr,/query log unavailable/);
  assert.equal(existsSync(f.log),false);assert.equal(existsSync(f.spool),true);
  assert.equal(ok(f.collect()),'design-map: collected 1 query row');
  const rows=f.rows();assert.equal(rows.length,1);
  assert.equal(rows[0].query,'readiness');assert.equal(rows[0].tool,'cli-search');assert.equal(rows[0].session_id,'seedling-session');
  assert.equal(existsSync(f.spool),false);assert.deepEqual(readdirSync(f.ideas),[],'no working file left beside the notes');
  assert.equal(ok(f.collect()),'','nothing waiting: a quiet step in the tab');assert.equal(f.rows().length,1);
});

test('a host search that can write the log also collects what a sandboxed search left, whichever closes first',{skip:AS_ROOT},t=>{
  const f=sandboxedSearchFixture(t);f.readOnly(()=>{ok(f.search('readiness'));ok(f.search('identity'));});
  ok(f.search('publishing'));
  assert.deepEqual(f.rows().map(row=>row.query),['publishing','readiness','identity']);assert.equal(existsSync(f.spool),false);
});

test('a read-only log with no ideas folder to spool to still warns once and still answers',{skip:AS_ROOT},t=>{
  const f=sandboxedSearchFixture(t);rmSync(f.ideas,{recursive:true});
  const r=f.readOnly(()=>f.search('readiness','--json'));
  assert.equal(JSON.parse(ok(r))[0].code,'TEST-1-RULE');assert.match(r.stderr,/query log unavailable: EACCES/);
  assert.equal(r.stderr.trim().split('\n').length,1);
});

test('a refused log target is not a permission failure: it warns and spools nothing',t=>{
  const f=sandboxedSearchFixture(t);writeFileSync(f.log,'');linkSync(f.log,join(f.root,'alias'));
  const r=f.search('readiness','--json');
  assert.match(r.stderr,/query log unavailable: query log requires an unlinked regular file/);assert.equal(existsSync(f.spool),false);
});

test('collection refuses a planted link, hard link or fifo: what a sandboxed session wrote is never followed or waited on',t=>{
  const f=sandboxedSearchFixture(t),secret=join(f.root,'secret');
  const row=JSON.stringify({version:1,ts:new Date().toISOString(),request_id:'planted',tool:'cli-search'});
  writeFileSync(secret,row+'\n');
  const plants={symlink:()=>symlinkSync(secret,f.spool),hardlink:()=>linkSync(secret,f.spool),fifo:()=>spawnExited('mkfifo',[f.spool],{encoding:'utf8'})};
  for(const [name,plant] of Object.entries(plants)) {
    plant();
    const r=f.collect();
    assert.equal(r.status,1,`${name}: ${r.stderr}`);assert.match(r.stderr,/query spool refused/);
    assert.equal(existsSync(f.log),false,name);assert.deepEqual(readdirSync(f.ideas),[],name);
    assert.equal(readFileSync(secret,'utf8'),row+'\n',name);
  }
});

test('collection keeps well-formed rows, drops and counts the rest, and refuses an oversized spool',t=>{
  const f=sandboxedSearchFixture(t),row=id=>JSON.stringify({version:1,ts:new Date().toISOString(),request_id:id,tool:'cli-search',query:id});
  writeFileSync(f.spool,[row('first'),'not json','{"version":2}','null',row('second'),'{"version":1,"ts":"x","request_id":"cut'].join('\n')+'\n');
  const r=f.collect();
  assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/collected 2 query rows/);assert.match(r.stderr,/dropped 4 malformed query rows/);
  assert.deepEqual(f.rows().map(one=>one.request_id),['first','second']);
  writeFileSync(f.spool,'x'.repeat(16*1024*1024+1));
  const big=f.collect();
  assert.equal(big.status,1);assert.match(big.stderr,/query spool refused/);assert.equal(f.rows().length,2);assert.equal(existsSync(f.spool),false);
});

test('a collection that cannot write the log puts the rows back for the next one',{skip:AS_ROOT},t=>{
  const f=sandboxedSearchFixture(t);
  const r=f.readOnly(()=>{ok(f.search('readiness'));return f.collect();});
  assert.equal(r.status,1);assert.match(r.stderr,/design-map: EACCES/);
  assert.deepEqual(readdirSync(f.ideas),[basename(f.spool)]);
  ok(f.collect());assert.deepEqual(f.rows().map(row=>row.query),['readiness']);
});

test('collect-log is a quiet no-op for a project with no query log',t=>{
  const f=queryLogFixture(t,{log:null});
  const r=spawnExited(join(repo,'bin/orbit'),['design-map','collect-log'],{env:f.env,cwd:f.root,encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);assert.equal(r.stdout,'');assert.equal(r.stderr,'');
});

test('CLI query log fallback session lasts one process and differs between processes',t=>{
  const f=queryLogFixture(t),runner=join(f.root,'searches.mjs');
  writeFileSync(runner,`import {main} from ${JSON.stringify(cli)};for(let i=0;i<2;i++)process.exitCode=await main(['search','readiness']);`);
  for(let i=0;i<2;i++)ok(spawnExited(process.execPath,[runner],{env:f.env,cwd:f.root,encoding:'utf8'}));
  const rows=f.rows();assert.equal(rows.length,4);
  assert.match(rows[0].session_id,/^[a-f0-9-]{36}$/);
  assert.equal(rows[0].session_id,rows[1].session_id);assert.equal(rows[2].session_id,rows[3].session_id);
  assert.notEqual(rows[0].session_id,rows[2].session_id);
});

test('a logging-enabled brief supplies one session value that joins its separate CLI searches',async t=>{
  const f=queryLogFixture(t);ok(f.run('hash'));
  const {designMapBrief}=await import('../lib/design-map-brief.mjs');
  const project={designMap:{dir:f.dir,log:f.log}};
  const brief=designMapBrief(project),session=brief.match(/ORBIT_DESIGN_MAP_SESSION=([a-f0-9-]{36})/);
  assert.ok(session,brief);f.env.ORBIT_DESIGN_MAP_SESSION=session[1];
  ok(f.search('readiness'));ok(f.search('identity'));
  assert.deepEqual(f.rows().map(row=>row.session_id),[session[1],session[1]]);
  assert.notEqual(designMapBrief(project).match(/ORBIT_DESIGN_MAP_SESSION=([a-f0-9-]{36})/)[1],session[1]);
});

test('CLI query logging writes nothing when designMap.log is unset, including with explicit dir',t=>{
  const f=queryLogFixture(t,{log:null}),before=readdirSync(join(f.root,'.orbit'));
  for(const args of [[],['--dir',f.dir]]) {
    const r=f.search('readiness','--json',...args);assert.equal(JSON.parse(ok(r))[0].code,'TEST-1-RULE');assert.equal(r.stderr,'');
  }
  assert.deepEqual(readdirSync(join(f.root,'.orbit')),before);assert.equal(existsSync(f.log),false);
});

for(const args of [[],['--map','design']])test(`explicit-directory CLI search survives unavailable logging configuration ${args.join(' ')}`,t=>{
  const f=queryLogFixture(t),file=join(f.root,'.orbit/config.json'),config=JSON.parse(readFileSync(file));
  config.backlog={dir:'missing-backlog',cli:'missing-cli',operator:'operator'};writeFileSync(file,JSON.stringify(config));
  const r=f.search('readiness','--dir',f.dir,'--json',...args);
  assert.equal(JSON.parse(ok(r))[0].code,'TEST-1-RULE');assert.match(r.stderr,/query log unavailable/);
  assert.equal(r.stderr.trim().split('\n').length,1);assert.equal(existsSync(f.log),false);
  assert.equal(f.search('readiness','--json',...args).status,1,'without a directory, project discovery is still required');
});

test('CLI query log records ten lexical ranks independently of the printed row limit',t=>{
  const f=queryLogFixture(t);
  rmSync(join(f.dir,'entries'),{recursive:true});
  for(let i=1;i<=12;i++)f.put({...f.entries[1],code:`TEST-${i}-RULE`});
  assert.equal(JSON.parse(ok(f.search('identity','--max','1','--json','--dir',f.dir))).length,1);
  const [row]=f.rows();
  assert.deepEqual(row.top10,['TEST-1-RULE','TEST-10-RULE','TEST-11-RULE','TEST-12-RULE','TEST-2-RULE','TEST-3-RULE','TEST-4-RULE','TEST-5-RULE','TEST-6-RULE','TEST-7-RULE']
    .map((code,i)=>({code,bm25_rank:i+1,vector_rank:null,rerank_score:null})));
});

test('CLI query log records actual hybrid ranks and rerank scores without repeating provider work',t=>{
  const f=queryLogFixture(t),embed=embeddingStub(f),rerank=rerankStub(f);
  const cfg=JSON.parse(readFileSync(join(f.root,'.orbit/config.json')));
  cfg.designMap.embed={command:embed.command,model:'fixture-model'};
  writeFileSync(join(f.root,'.orbit/config.json'),JSON.stringify(cfg));ok(f.run('embed'));
  const r=f.search('identity','--hybrid','--rerank','--rerank-command',rerank.command,'--rerank-k','2','--max','1','--json');
  assert.equal(JSON.parse(ok(r))[0].code,'TEST-3-RULE');
  const [row]=f.rows();assert.equal(row.parameters.rerank_k,2);assert.equal(row.parameters.rerank_command,rerank.command);
  assert.deepEqual(row.top10,[
    {code:'TEST-3-RULE',bm25_rank:2,vector_rank:2,rerank_score:1},
    {code:'TEST-2-RULE',bm25_rank:1,vector_rank:1,rerank_score:0},
    {code:'TEST-4-RULE',bm25_rank:3,vector_rank:3,rerank_score:null},
    {code:'TEST-5-RULE',bm25_rank:4,vector_rank:4,rerank_score:null},
    {code:'TEST-6-RULE',bm25_rank:5,vector_rank:5,rerank_score:null},
    {code:'TEST-1-RULE',bm25_rank:null,vector_rank:6,rerank_score:null},
  ]);
  // Each provider's protocol transcript contains just one query, beside the six indexed entries.
  assert.equal(readFileSync(embed.log,'utf8').trim().split('\n').length,7);
  assert.equal(readFileSync(rerank.log,'utf8').trim().split('\n').length,1);
});

test('CLI query log records BM25 fallback and zero-limit calls without inventing vector ranks',t=>{
  const f=queryLogFixture(t);
  const r=f.search('readiness','--hybrid','--json');assert.equal(JSON.parse(ok(r))[0].code,'TEST-1-RULE');assert.match(r.stderr,/BM25 alone/);
  assert.deepEqual(JSON.parse(ok(f.search('readiness','--hybrid','--max','0','--json'))),[]);
  const rows=f.rows();assert.equal(rows.length,2);
  assert.deepEqual(rows[0].top10,[{code:'TEST-1-RULE',bm25_rank:1,vector_rank:null,rerank_score:null}]);
  assert.deepEqual(rows[1].top10,[]);
});

test('CLI multi-map search writes one fused observation with map labels and the caller parameters',t=>{
  const f=queryLogFixture(t),project=join(f.root,'project-map');cpSync(f.dir,project,{recursive:true});
  const cfg=JSON.parse(readFileSync(join(f.root,'.orbit/config.json')));cfg.projectMap={dir:'project-map'};
  writeFileSync(join(f.root,'.orbit/config.json'),JSON.stringify(cfg));
  const hits=JSON.parse(ok(f.search('readiness','--map','all','--max','1','--json')));
  assert.equal(hits.length,1);assert.equal(hits[0].map,'design');
  const rows=f.rows();assert.equal(rows.length,1);assert.equal(rows[0].parameters.map,'all');assert.equal(rows[0].parameters.max,1);
  assert.deepEqual(rows[0].top10,[
    {code:'TEST-1-RULE',bm25_rank:1,vector_rank:null,rerank_score:null,map:'design'},
    {code:'TEST-1-RULE',bm25_rank:1,vector_rank:null,rerank_score:null,map:'project'},
  ]);
});

for(const mapped of [false,true])test(`CLI ${mapped?'multi-map':'plain'} query log retains filtered leg ranks and rich search rows`,t=>{
  const f=queryLogFixture(t),selected=['testing-and-verification','architecture-and-boundaries'];
  if(mapped) {
    cpSync(f.dir,join(f.root,'project-map'),{recursive:true});
    const file=join(f.root,'.orbit/config.json'),cfg=JSON.parse(readFileSync(file));
    cfg.projectMap={dir:'project-map'};writeFileSync(file,JSON.stringify(cfg));
  }
  const hits=JSON.parse(ok(f.search('identity','--domain',selected[0],'--domain',selected[1],
    '--max','1','--json',...(mapped?['--map','all']:[]))));
  assert.equal(hits.length,1);assert.equal(hits[0].code,'TEST-4-RULE');
  assert.equal(hits[0].directive,'Check identity before acting.');assert.equal(hits[0].applies_when,'A boundary is crossed');
  const rows=f.rows();assert.equal(rows.length,1);assert.deepEqual(rows[0].parameters.domain,selected);
  const expected=[4,5].flatMap(n=>(mapped?['design','project']:[null]).map(map=>({
    code:`TEST-${n}-RULE`,bm25_rank:n-1,vector_rank:null,rerank_score:null,...(map?{map}:{})
  })));
  assert.deepEqual(rows[0].top10,expected);
});

test('CLI query log records a malformed map failure without a successful search result',t=>{
  const f=queryLogFixture(t);
  writeFileSync(join(f.dir,'entries/concurrency/TEST-1-RULE.md'),'---\ntitle: [\n---\n');
  const r=f.search('readiness','--json');assert.equal(r.status,1);assert.equal(r.stdout,'');assert.match(r.stderr,/YAML/);
  const rows=f.rows();assert.equal(rows.length,1);assert.equal(rows[0].query,'readiness');
  assert.deepEqual(rows[0].top10,[]);assert.match(rows[0].error,/YAML/);
});

test('CLI multi-map query log protects the project map metadata as well as design data',t=>{
  const f=queryLogFixture(t,{log:'project-map/map.json'}),project=join(f.root,'project-map');cpSync(f.dir,project,{recursive:true});
  const cfg=JSON.parse(readFileSync(join(f.root,'.orbit/config.json')));cfg.projectMap={dir:'project-map'};
  writeFileSync(join(f.root,'.orbit/config.json'),JSON.stringify(cfg));
  writeFileSync(f.log,'{"description":"preserve project metadata"}');
  const r=f.search('readiness','--map','all','--json');assert.equal(JSON.parse(ok(r)).length,2);
  assert.match(r.stderr,/query log unavailable/);assert.equal(r.stderr.trim().split('\n').length,1);
  assert.equal(readFileSync(f.log,'utf8'),'{"description":"preserve project metadata"}');
});

test('CLI mapped explicit directory still protects the configured design map from logging',t=>{
  const f=queryLogFixture(t,{log:'map/map.json'}),other=join(f.root,'other-map');cpSync(f.dir,other,{recursive:true});
  writeFileSync(f.log,'{"description":"preserve configured map"}');
  const r=f.search('readiness','--map','design','--dir',other,'--json');
  assert.equal(JSON.parse(ok(r))[0].code,'TEST-1-RULE');assert.match(r.stderr,/query log unavailable/);
  assert.equal(readFileSync(f.log,'utf8'),'{"description":"preserve configured map"}');
});

for(const state of ['unconfigured','unreadable'])test(`CLI query log records ${state} project-map search failure`,t=>{
  const f=queryLogFixture(t);
  if(state==='unreadable') {
    const cfg=JSON.parse(readFileSync(join(f.root,'.orbit/config.json')));cfg.projectMap={dir:'missing-map'};
    writeFileSync(join(f.root,'.orbit/config.json'),JSON.stringify(cfg));
  }
  const r=f.search('readiness','--map','project','--max','1','--json');
  assert.equal(r.status,1);assert.equal(r.stdout,'');assert.match(r.stderr,/project map/);
  const rows=f.rows();assert.equal(rows.length,1);assert.match(rows[0].error,/project map/);
  assert.deepEqual(rows[0].parameters,{query:'readiness',max:1,hybrid:false,rerank:false,map:'project'});
  assert.deepEqual(rows[0].top10,[]);
});

for(const target of ['entries/concurrency/TEST-1-RULE.md','map.json','index.json','index-terms.json','index-validation.json','index-embeddings.json','index-vectors.f32','dedup-review.json','.design-map.lock'])
test(`CLI query log refuses map data target ${target} while search succeeds`,t=>{
  const f=queryLogFixture(t,{log:`map/${target}`}),before=existsSync(f.log)?readFileSync(f.log):null;
  const r=f.search('readiness','--json');assert.equal(JSON.parse(ok(r))[0].code,'TEST-1-RULE');assert.match(r.stderr,/query log unavailable/);
  if(before)assert.deepEqual(readFileSync(f.log),before);else assert.equal(existsSync(f.log),false);
});

for(const mode of ['symlink','hardlink','parent alias','directory','unavailable'])
test(`CLI query log refuses ${mode} and warns once per process without changing search exit status`,t=>{
  const f=queryLogFixture(t,{log:'unsafe'}),entry=join(f.dir,'entries/concurrency/TEST-1-RULE.md'),before=readFileSync(entry);
  if(mode==='symlink')symlinkSync(entry,f.log);
  if(mode==='hardlink')linkSync(entry,f.log);
  if(mode==='parent alias') {
    symlinkSync(join(f.dir,'entries'),f.log);
    const cfg=JSON.parse(readFileSync(join(f.root,'.orbit/config.json')));cfg.designMap.log='unsafe/concurrency/new.jsonl';
    writeFileSync(join(f.root,'.orbit/config.json'),JSON.stringify(cfg));
  }
  if(mode==='directory')mkdirSync(f.log);
  if(mode==='unavailable') {
    writeFileSync(f.log,'block parent');
    const cfg=JSON.parse(readFileSync(join(f.root,'.orbit/config.json')));cfg.designMap.log='unsafe/search.jsonl';
    writeFileSync(join(f.root,'.orbit/config.json'),JSON.stringify(cfg));
  }
  const runner=join(f.root,'searches.mjs');
  writeFileSync(runner,`import {main} from ${JSON.stringify(cli)};for(let i=0;i<2;i++)process.exitCode=await main(['search','readiness']);`);
  const r=spawnExited(process.execPath,[runner],{env:f.env,cwd:f.root,encoding:'utf8'});
  assert.equal(ok(r).split('\n').length,2);assert.match(r.stdout,/TEST-1-RULE/);
  assert.equal(r.stderr.trim().split('\n').length,1);assert.match(r.stderr,/query log unavailable/);
  assert.deepEqual(readFileSync(entry),before);
  if(mode==='parent alias')assert.equal(existsSync(join(f.dir,'entries/concurrency/new.jsonl')),false);
  if(mode==='unavailable')assert.equal(readFileSync(f.log,'utf8'),'block parent');
});

test('lint and list read every front matter field and relative path; CLI routing works', t=>{
  const f=fixture(t);ok(f.run('lint'));const rows=JSON.parse(ok(f.run('list','--json')));
  assert.equal(rows.length,6);assert.deepEqual(rows[0],{...f.entries[0],path:'entries/concurrency/TEST-1-RULE.md'});
  assert.match(ok(f.run('list')),/TEST-1-RULE.*concurrency.*Rule 1/);
  ok(spawnExited(join(repo,'bin/orbit'),['design-map','lint','--dir',f.dir],{env:f.env,encoding:'utf8'}));
});

test('BF: a split chapter carries a part letter in the code (TEST-2A-SLUG), and a windowed book an S index; two letters are refused',t=>{
  // The distill stage windows a long chapter into parts A, B, C (NF-MV7HZXFISUYO) and keys them <CODE>-<NN><part>; the first build wrote 4,346 such entries.
  const f=fixture(t);f.put({...f.entries[0],code:'TEST-2A-SPLIT'});f.put({...f.entries[0],code:'TEST-S003-WINDOW'});ok(f.run('lint'));
  f.put({...f.entries[0],code:'TEST-2AB-SPLIT'});const r=f.run('lint');assert.equal(r.status,1);assert.match(r.stdout+r.stderr,/TEST-2AB-SPLIT.*code must match/);
});

test('lint reports one line per fault and rejects bad schema, duplicates, paths and malformed YAML before writes',t=>{
  const f=fixture(t),e={...f.entries[0],kind:'unknown',domain:'invalid',directive:'',check:'',citations:[{book:'x',file:'x',chapter:'1',lines:[4,1]}]};
  f.put(e,join(f.dir,'entries/concurrency/WRONG.md'));f.put(f.entries[0],join(f.dir,'entries/security/TEST-1-RULE.md'));
  writeFileSync(join(f.dir,'entries/concurrency/bad.md'),'---\ntitle: [\n---\n');
  const r=f.run('lint');assert.equal(r.status,1);const faults=r.stdout+r.stderr;
  for(const term of ['code','kind','domain','directive','check','citation','duplicate','YAML'])assert.match(faults,new RegExp(term,'i'));
  assert.ok(faults.trim().split('\n').length>=8);
  assert.equal(f.run('hash').status,1);assert.ok(!readdirSync(f.dir).includes('map.json'));
});

test('lint accepts the OKF trust and lifecycle fields, reads a bare verified mapping as a list, and refuses bad shapes',t=>{
  const f=fixture(t),[first,second]=f.entries,at='2026-10-22T09:30:00Z';
  // No entry in the fixture carries any of the fields, and the map is valid.
  ok(f.run('lint'));
  f.put({...first,generated:{by:'distill/sonnet',at},verified:[{by:'process:faithfulness-repair/1',at},{by:'human:reviewer',at:'2026-10-23T10:00:00.000+02:00'}],
    status:'stable',stale_after:'2027-10-22T00:00:00Z'});
  f.put({...second,generated:{by:'merge/haiku',at},verified:{by:'process:faithfulness-repair/1',at},status:'deprecated',duplicate_of:first.code});
  assert.equal(ok(f.run('lint')),'Valid: 6 entries');
  const rows=JSON.parse(ok(f.run('list','--json')));
  assert.deepEqual(rows.find(e=>e.code===second.code).verified,[{by:'process:faithfulness-repair/1',at}]);
  assert.equal(rows.find(e=>e.code===first.code).verified.length,2);
  for(const [patch,fault] of [
    [{generated:{by:'sonnet',at}},/generated must be \{by, at\}/],
    [{generated:{by:'distill/sonnet',at:'yesterday'}},/generated must be \{by, at\}/],
    [{verified:[{by:'alice',at}]},/verified must be a list/],
    [{verified:[{by:'human:',at}]},/verified must be a list/],
    [{verified:'human:reviewer'},/verified must be a list/],
    [{status:'retired'},/status must be draft, stable or deprecated/],
    [{stale_after:'2027-10-22'},/stale_after must be an ISO 8601 instant/],
    [{duplicate_of:'TEST-99-ABSENT'},/duplicate_of names no entry: TEST-99-ABSENT/],
    [{duplicate_of:second.code},/duplicate_of must be another entry code/],
  ]) {
    f.put({...second,...patch});const r=f.run('lint');
    assert.equal(r.status,1,JSON.stringify(patch));assert.match(r.stderr,new RegExp(`TEST-2-RULE\\.md: ${fault.source}`),JSON.stringify(patch));
  }
  f.put(second);ok(f.run('lint'));
});

test('trust tier derives from verified events: none, machine actors, then any human actor',()=>{
  const at='2026-10-22T00:00:00Z';
  assert.equal(designMap.trustTier({}),'unverified');assert.equal(designMap.trustTier({verified:[]}),'unverified');
  assert.equal(designMap.trustTier({verified:{by:'process:faithfulness-repair/1',at}}),'machine-confirmed');
  assert.equal(designMap.trustTier({verified:[{by:'repair/opus',at},{by:'human:reviewer',at}]}),'human-reviewed');
  assert.equal(designMap.entryStatus({}),'stable');assert.equal(designMap.entryStatus({status:'draft'}),'draft');
});

test('linked entry trees and oversized directives are refused',t=>{
  const f=fixture(t);f.put({...f.entries[0],directive:Array(41).fill('word').join(' ')});assert.equal(f.run('lint').status,1);
  f.put(f.entries[0]);symlinkSync(join(f.dir,'entries/concurrency'),join(f.dir,'entries/linked'));
  const r=f.run('lint');assert.equal(r.status,1);assert.match(r.stdout+r.stderr,/symlink/i);
});

test('hash and seeded split are stable, index all entries, retain metadata and detect changed bytes',t=>{
  const f=fixture(t);writeFileSync(join(f.dir,'map.json'),JSON.stringify({description:'Keep me'}));
  const hash=ok(f.run('hash'));assert.match(hash,/^[a-f0-9]{64}$/);assert.equal(ok(f.run('hash')),hash);
  let meta=JSON.parse(readFileSync(join(f.dir,'map.json')));assert.equal(meta.hash,hash);assert.equal(meta.description,'Keep me');
  const index=JSON.parse(readFileSync(join(f.dir,'index.json')));assert.equal(index.length,6);
  ok(f.run('split','--seed','42','--held-out','50'));meta=JSON.parse(readFileSync(join(f.dir,'map.json')));assert.equal(meta.held_out.length,3);assert.equal(meta.hash,hash);
  const held=meta.held_out;ok(f.run('split','--seed','42','--held-out','50'));assert.deepEqual(JSON.parse(readFileSync(join(f.dir,'map.json'))).held_out,held);
  const copy=join(f.root,'copy');cpSync(f.dir,copy,{recursive:true});
  assert.equal(ok(spawnExited(process.execPath,[cli,'hash','--dir',copy],{env:f.env,encoding:'utf8'})),hash);
  f.put({...f.entries[0],rationale:'Changed bytes.'});assert.notEqual(ok(f.run('hash')),hash);
  for(const args of [['split','--seed','x','--held-out','50'],['split','--seed','1','--held-out','101'],['split','--seed','1','--held-out','-1']])assert.notEqual(f.run(...args).status,0);
});

test('search ranks relevant entries and render directives bounds domain output',t=>{
  const f=fixture(t);const lines=ok(f.run('search','readiness identity publishing')).split('\n');
  assert.match(lines[0],/^TEST-1-RULE\tconcurrency\tRule 1\tentries\//);assert.equal(lines.length,6);
  assert.equal(ok(f.run('search','nomatch')),'');
  const snippet=ok(f.run('render','directives','--domain','concurrency','--max','1'));
  assert.match(snippet,/TEST-1-RULE.*Wait for readiness/);assert.doesNotMatch(snippet,/TEST-2-RULE/);
  assert.notEqual(f.run('render','directives','--domain','unknown','--max','1').status,0);
  assert.notEqual(f.run('render','directives','--domain','concurrency','--max','-2').status,0);
});

test('render profile makes a loadable provider-neutral profile and refuses existing output to avoid stale examples',t=>{
  const f=fixture(t),out=join(f.root,'profiles','generated');ok(f.run('render','profile','--out',out));
  const p=loadProfile({main:f.root,config:{profilesDir:join(f.root,'profiles')},name:'generated'});
  assert.equal(p.provider,null);assert.equal(p.model,null);assert.match(p.practices,/1\. .*\?/);assert.match(p.practices,/A mismatch fails before an effect/);
  assert.equal(readdirSync(join(out,'examples')).length,6);assert.match(p.examples,/Trust inherited state/);
  assert.deepEqual(JSON.parse(readFileSync(join(out,'profile.json'))),{maxExampleChars:12000,corpusDir:f.dir});
  assert.equal(p.corpusDir,f.dir);
  assert.notEqual(f.run('render','profile','--out',out,'--domain','concurrency').status,0);
  const filtered=join(f.root,'profiles','filtered');ok(f.run('render','profile','--out',filtered,'--domain','concurrency'));
  assert.equal(readdirSync(join(filtered,'examples')).length,1);
});

test('render profile bounds ranked questions by default and after domain filtering',t=>{
  const f=fixture(t);
  rmSync(join(f.dir,'entries'),{recursive:true});
  for(let i=0;i<45;i++)f.put({...f.entries[0],code:`TEST-1-R${String(i).padStart(2,'0')}`,
    confidence:i===0?'inferred':'stated',
    citations:i===44?[...f.entries[0].citations,{...f.entries[0].citations[0],book:'Second book'}]:f.entries[0].citations});
  f.put({...f.entries[1],code:'TEST-0-OTHER'});
  const render=(name,...args)=>{
    const out=join(f.root,'profiles',name);ok(f.run('render','profile','--out',out,...args));
    return readFileSync(join(out,'practices.md'),'utf8');
  };
  const questions=render('bounded','--domain','concurrency');
  assert.equal((questions.match(/^\d+\./gm)??[]).length,40);
  assert.match(questions,/^1\. .*TEST-1-R44/m);
  assert.doesNotMatch(questions,/TEST-1-R00|TEST-1-R40|TEST-0-OTHER/);
  const limited=render('limited','--domain','concurrency','--max','2');
  assert.deepEqual([...limited.matchAll(/\((TEST-[^)]+)\)\?/g)].map(m=>m[1]),['TEST-1-R44','TEST-1-R01']);
  assert.equal((render('empty','--max','0').match(/^\d+\./gm)??[]).length,0);
  for(const value of ['-1','1.5','NaN'])assert.notEqual(f.run('render','profile','--out',join(f.root,'bad'),'--max',value).status,0);
});

test('config resolves default, relative, absolute and home paths, rejects malformed settings and drives CLI discovery',t=>{
  const f=fixture(t),main=makeProject();t.after(()=>rmSync(main,{recursive:true,force:true}));
  const cfgFile=join(main,'.orbit/config.json'),cfg=JSON.parse(readFileSync(cfgFile));
  assert.equal(resolveConfig(cfg,main,f.home).designMap.dir,join(main,'.orbit/design-map'));
  for(const [dir,expected] of [['custom',join(main,'custom')],['~/map',join(f.home,'map')],[f.dir,f.dir]]) {
    const config={...cfg,designMap:{dir}};assert.deepEqual(validate(config),[]);assert.equal(resolveConfig(config,main,f.home).designMap.dir,expected);
  }
  for(const value of [null,[],{dir:4},{dir:''},{other:true}])assert.ok(validate({...cfg,designMap:value}).length);
  writeFileSync(cfgFile,JSON.stringify({...cfg,designMap:{dir:f.dir}}));
  ok(spawnExited(process.execPath,[cli,'lint'],{cwd:main,env:f.env,encoding:'utf8'}));
});

test('shipped starter has six or more valid entries across distinct domains',t=>{
  const f=fixture(t),dir=join(repo,'templates/design-map');
  const run=(...args)=>spawnExited(process.execPath,[cli,...args,'--dir',dir],{env:f.env,encoding:'utf8'});
  ok(run('lint'));const rows=JSON.parse(ok(run('list','--json')));assert.ok(rows.length>=6);assert.ok(new Set(rows.map(e=>e.domain)).size>=6);
});

for (const name of ['map.json','index.json','index-terms.json']) test(`hash rejects dangling ${name} links before any metadata write`,t=>{
  const f=fixture(t),other=name==='map.json'?'index.json':'map.json';
  writeFileSync(join(f.dir,other),'{}\n');symlinkSync(join(f.root,'missing'),join(f.dir,name));
  const r=f.run('hash');assert.equal(r.status,1);assert.match(r.stderr,/symlink|regular metadata/i);
  assert.ok(lstatSync(join(f.dir,name)).isSymbolicLink());assert.equal(readFileSync(join(f.dir,other),'utf8'),'{}\n');
});

test('BM25 rewards rarity, uses field weights, and applies k1=1.2 and b=0.75',t=>{
  const f=fixture(t);
  const entries=f.entries.map((e,i)=>({...e,title:i===0?'quorum':'cache',directive:'Wait.',tags:[],domain:'concurrency'}));
  const hits=designMap.searchEntries(entries,'quorum cache');
  assert.equal(hits[0].code,entries[0].code);
  assert.ok(hits[0].score>hits[1].score);
  const one=designMap.searchEntries([entries[0]],'quorum')[0];
  assert.ok(Math.abs(one.score-0.39556284962119864)<1e-12);
  const weighted=designMap.buildTermIndex([{...entries[0],title:'signal',directive:'signal',tags:['signal'],domain:'concurrency'}]);
  assert.deepEqual(weighted.postings.signal,[[0,5]]);
  assert.deepEqual(weighted.postings.concurrency,[[0,1]]);
  const lengths=[{...entries[0],title:'signal',directive:'Wait.'},{...entries[1],code:'TEST-0-RULE',title:'signal',directive:'Wait for readiness before publishing safely.'}];
  assert.equal(designMap.searchEntries(lengths,'signal')[0].code,entries[0].code);
});

test('one analyzer normalizes punctuation and stop words, and never matches substrings or other fields',t=>{
  const f=fixture(t),entries=[{...f.entries[0],title:'Restart',directive:'Use the CACHE.',tags:['write-ahead'],rationale:'secret'}];
  assert.deepEqual(designMap.analyze('The CACHE, and write-ahead!'),['cache','write','ahead']);
  assert.equal(designMap.searchEntries(entries,'cache')[0].code,entries[0].code);
  for(const query of ['rest','the and','secret','constructor','!!!'])assert.deepEqual(designMap.searchEntries(entries,query),[]);
});

test('phrases count distinct entries, stay within fields, and become single terms in documents and queries',t=>{
  const f=fixture(t),entries=f.entries.slice(0,3).map(e=>({...e,title:'Circuit breaker',directive:'Circuit breaker.',tags:['other'],domain:'concurrency'}));
  const index=designMap.buildTermIndex(entries);
  assert.ok(index.phrases.includes('circuit breaker'));
  assert.deepEqual(designMap.analyze('THE Circuit-breaker!',index.phrases),['circuit breaker']);
  assert.deepEqual(index.postings['circuit breaker'],[[0,4],[1,4],[2,4]]);
  assert.deepEqual(designMap.searchEntries(entries,'circuit'),[]);
  assert.equal(designMap.searchEntries(entries,'circuit breaker').length,3);
  assert.ok(!designMap.buildTermIndex(entries.slice(0,2)).phrases.includes('circuit breaker'));
  assert.ok(!index.phrases.includes('breaker circuit'));
});

test('overlapping learned phrases remain reachable from a shorter phrase query',t=>{
  const f=fixture(t),entries=f.entries.slice(0,3).map(e=>({...e,title:'Reliability',directive:'Use a circuit breaker for retries.',tags:[]}));
  const index=designMap.buildTermIndex(entries);
  assert.deepEqual(designMap.analyze('Use a circuit breaker for retries.',index.phrases),['use circuit','circuit breaker','breaker retries']);
  assert.equal(designMap.searchEntries(entries,'circuit breaker').length,3);
  assert.deepEqual(designMap.searchEntries(entries,'circuit'),[]);
});

test('search CLI caps results, returns scored JSON, and rejects invalid limits',t=>{
  const f=fixture(t);
  for(let i=7;i<=25;i++)f.put({...f.entries[1],code:`TEST-${i}-RULE`});
  assert.equal(ok(f.run('search','identity')).split('\n').length,20);
  const rows=JSON.parse(ok(f.run('search','identity','--max','2','--json')));
  assert.equal(rows.length,2);assert.ok(rows[0].score>0);
  assert.deepEqual(Object.keys(rows[0]).sort(),['applies_when','code','confidence','directive','domain','kind','path','score','title']);
  assert.deepEqual(JSON.parse(ok(f.run('search','nomatch','--json'))),[]);
  assert.equal(ok(f.run('search','identity','--max','0')),'');
  for(const max of ['-1','1.5','no'])assert.equal(f.run('search','identity','--max',max).status,1);
});

test('search CLI repeats domain filters after full ranking and before the result limit',t=>{
  const f=fixture(t),all=JSON.parse(ok(f.run('search','identity','--json')));
  const wanted=all.slice(-2),args=wanted.flatMap(e=>['--domain',e.domain]);
  const rows=JSON.parse(ok(f.run('search',...args,'identity','--max','1','--json')));
  assert.deepEqual(rows,[wanted[0]],'retain full-corpus scores and the best match among either domain');
  assert.deepEqual(JSON.parse(ok(f.run('search','identity','--domain',wanted[0].domain,'--domain',wanted[0].domain,'--json'))),[wanted[0]]);
  assert.deepEqual(JSON.parse(ok(f.run('search','identity','--domain','security','--json'))),[]);
  assert.deepEqual(JSON.parse(ok(f.run('search','identity',...args,'--max','0','--json'))),[]);
});

test('search CLI refuses unknown or missing domain values rather than silently searching everything',t=>{
  const f=fixture(t);
  for(const args of [['--domain','unknown'],['--domain'],['--domain','--json'],['--domain','']]) {
    const r=f.run('search','identity',...args);
    assert.equal(r.status,1); assert.equal(r.stdout,''); assert.match(r.stderr,/domain/);
  }
});

test('single and labelled CLI search rows carry MCP directive, applicability preview, kind and confidence',t=>{
  const f=fixture(t),entry={...f.entries[0],applies_when:'😀'.repeat(159)+' more detail. Later explanation.'}; f.put(entry);
  const expected={code:entry.code,domain:entry.domain,title:entry.title,path:`entries/${entry.domain}/${entry.code}.md`,
    directive:entry.directive,applies_when:'😀'.repeat(159)+' ',kind:entry.kind,confidence:entry.confidence};
  const run=(...args)=>spawnExited(join(repo,'bin/orbit'),['design-map','search','readiness','--dir',f.dir,...args],{cwd:f.root,env:f.env,encoding:'utf8'});
  for(const extra of [[],['--map','design']]) {
    const [row]=JSON.parse(ok(run(...extra,'--json'))),{score,...fields}=row;
    assert.ok(score>0); assert.deepEqual(fields,{...expected,...(extra.length?{map:'design'}:{})});
    const columns=[entry.code,entry.domain,entry.title,expected.path,entry.directive,expected.applies_when,entry.kind,entry.confidence];
    assert.equal(ok(run(...extra)),[...(extra.length?['design']:[]),...columns].join('\t'));
  }
});

test('hybrid CLI domain filtering preserves full-fusion scores and filters before reranking',t=>{
  const f=fixture(t),embed=embeddingStub(f),rerank=rerankStub(f);
  embedConfig(f,{command:embed.command});ok(f.run('embed'));
  const base=['search','identity','--hybrid','--json'],all=JSON.parse(ok(f.run(...base))),wanted=all.slice(-2);
  const args=wanted.flatMap(e=>['--domain',e.domain]);
  assert.deepEqual(JSON.parse(ok(f.run(...base,...args,'--max','1'))),[wanted[0]]);
  const rows=JSON.parse(ok(f.run(...base,...args,'--max','1','--rerank','--rerank-command',rerank.command)));
  assert.equal(rows[0].code,wanted[1].code);
  assert.equal(rows[0].score,wanted[1].score);
  assert.equal(JSON.parse(readFileSync(rerank.log,'utf8').trim()).texts.length,2,'only in-domain candidates reach reranking');
});

test('hash persists the term index and search rebuilds stale or missing generated indexes without writes',t=>{
  const f=fixture(t),file=join(f.dir,'index-terms.json');
  const uncached=ok(f.run('search','readiness','--json'));
  const hash=ok(f.run('hash')),terms=JSON.parse(readFileSync(file));
  assert.equal(terms.hash,hash);assert.ok(terms.postings.readiness);
  assert.equal(ok(f.run('search','readiness','--json')),uncached);
  f.put({...f.entries[0],title:'Quorum',directive:'Require quorum.',tags:['quorum']});
  assert.equal(ok(f.run('search','readiness')),'');
  assert.match(ok(f.run('search','quorum')),/^TEST-1-RULE/);
  assert.equal(JSON.parse(readFileSync(file)).hash,hash,'read-only search rebuilds in memory');
  ok(f.run('hash'));assert.notEqual(JSON.parse(readFileSync(file)).hash,hash);
  rmSync(file);assert.match(ok(f.run('search','quorum')),/^TEST-1-RULE/);
  writeFileSync(file,'{broken');assert.match(ok(f.run('search','quorum')),/^TEST-1-RULE/);
});

function directiveEntries(f) {
  const cite=book=>({...f.entries[0].citations[0],book});
  return f.entries.slice(0,4).map((e,i)=>({...e,domain:'concurrency',title:'Rule',
    directive:i===0?'Prefer quorum.':'Prefer cache.',tags:[i===0?'quorum':'cache'],
    confidence:i===0?'inferred':'stated',
    citations:(i===0?['A','B','C']:i===1?['A','A','A']:['A','B']).map(cite)}));
}

test('directives rank stated confidence, distinct books, then code, placing the strongest two at the ends',t=>{
  const f=fixture(t),entries=directiveEntries(f);
  const render=max=>designMap.renderDirectives(entries,{domain:'concurrency',max});
  assert.equal(render(4),'TEST-3-RULE: Prefer cache.\nTEST-2-RULE: Prefer cache.\nTEST-1-RULE: Prefer quorum.\nTEST-4-RULE: Prefer cache.\n');
  assert.equal(render(3),'TEST-3-RULE: Prefer cache.\nTEST-2-RULE: Prefer cache.\nTEST-4-RULE: Prefer cache.\n');
  assert.equal(render(2),'TEST-3-RULE: Prefer cache.\nTEST-4-RULE: Prefer cache.\n');
  assert.equal(render(1),'TEST-3-RULE: Prefer cache.\n');
  assert.equal(render(0),'');
  assert.equal(designMap.renderDirectives(entries,{domain:'security',max:4}),'');
});

test('directive budget retains a ranked prefix of whole lines including newlines, after applying max',t=>{
  const f=fixture(t),entries=directiveEntries(f);
  const render=(budget,max=4)=>designMap.renderDirectives(entries,{domain:'concurrency',max,budget});
  assert.equal(render(54),'TEST-3-RULE: Prefer cache.\nTEST-4-RULE: Prefer cache.\n');
  assert.equal(render(53),'TEST-3-RULE: Prefer cache.\n');
  assert.equal(render(26),'');
  assert.equal(render(0),'');
  assert.equal(render(1000,1),'TEST-3-RULE: Prefer cache.\n');
  const long=[{...entries[2],directive:'A very long directive that does not fit.'},{...entries[1],directive:'Fit.'}];
  assert.equal(designMap.renderDirectives(long,{domain:'concurrency',max:2,budget:25}),'','do not skip the strongest for a weaker shorter directive');
});

test('directive budgets count Unicode characters and keep multiline directives on one output line',t=>{
  const f=fixture(t),entries=[{...f.entries[0],directive:'😀\nGo.'}];
  assert.equal(designMap.renderDirectives(entries,{domain:'concurrency',max:1,budget:19}),'TEST-1-RULE: 😀 Go.\n');
  assert.equal(designMap.renderDirectives(entries,{domain:'concurrency',max:1,budget:18}),'');
});

test('a directive query uses BM25 ranking before placement and emits only matching domain entries',t=>{
  const f=fixture(t),entries=directiveEntries(f);
  assert.equal(designMap.renderDirectives(entries,{domain:'concurrency',max:4,query:'quorum cache'}),
    'TEST-1-RULE: Prefer quorum.\nTEST-3-RULE: Prefer cache.\nTEST-4-RULE: Prefer cache.\nTEST-2-RULE: Prefer cache.\n');
  assert.equal(designMap.renderDirectives(entries,{domain:'concurrency',max:4,query:'unknown'}),'');
  assert.equal(designMap.renderDirectives(entries,{domain:'concurrency',max:4,query:''}),'');
});

test('render CLI applies query, domain, max and budget before writing the snippet',t=>{
  const f=fixture(t);
  rmSync(join(f.dir,'entries'),{recursive:true});directiveEntries(f).forEach(e=>f.put(e));
  const args=['render','directives','--domain','concurrency','--max','4'];
  const raw=(...options)=>{const r=f.run(...args,...options);ok(r);return r.stdout;};
  assert.equal(raw('--budget','54'),'TEST-3-RULE: Prefer cache.\nTEST-4-RULE: Prefer cache.\n');
  assert.equal(raw('--query','quorum cache','--budget','28'),'TEST-1-RULE: Prefer quorum.\n');
  assert.equal(raw('--budget','0'),'');
  for(const budget of ['-1','1.5','no'])assert.equal(f.run(...args,'--budget',budget).status,1);
  assert.equal(f.run('render','profile','--out',join(f.root,'profile'),'--budget','10').status,1);
  for(let i=5;i<=30;i++)f.put({...f.entries[0],code:`TEST-${i}-RULE`,domain:'security',title:'Quorum',directive:'Quorum.',tags:['quorum']});
  assert.match(ok(f.run(...args,'--query','quorum')),/^TEST-1-RULE:/,'domain filtering precedes the result cap');
});

// Pipeline tests never contact a provider or read an operator's library.
function pipelineFixture(t) {
  const f=fixture(t),sources=join(f.root,'sources'),raw=join(f.root,'raw'),bin=join(f.root,'provider-bin');
  mkdirSync(sources);mkdirSync(bin);
  const book=(slug,content,ext='md')=>{const d=join(sources,slug);mkdirSync(d,{recursive:true});writeFileSync(join(d,`${slug}.${ext}`),content);};
  const unit={slug:'check-boundaries',title:'Check boundaries',kind:'rule',domain:'concurrency',source_form:'prose',
    directive:'Validate ownership before publishing.',rationale:'Independent validation catches stale owners.',problem:'',applies_when:'Shared state changes.',
    does_not_apply_when:'State has one owner.',trade_off:'Validation adds latency.',check:'Reject stale owner identifiers.',anti_pattern:'Trust cached ownership.',
    lines:[2,3],section:'Boundaries',tags:['ownership','validation'],confidence:'stated',
    eval_queries:['An old worker still publishes updates','How do I validate ownership before publishing?']};
  const prompts=join(f.root,'prompts.jsonl'),calls=join(f.root,'calls.jsonl');
  writeFileSync(join(bin,'claude'),`#!${process.execPath}\nimport fs from 'node:fs';let prompt='';for await(const c of process.stdin)prompt+=c;
fs.appendFileSync(${JSON.stringify(prompts)},JSON.stringify({prompt,args:process.argv.slice(2)})+'\\n');
console.log(JSON.stringify({structured_output:{units:[${JSON.stringify(unit)}],skipped:'Narrative omitted.'},total_cost_usd:0.2,usage:{input_tokens:100,output_tokens:50}}));\n`,{mode:0o755});
  writeFileSync(join(bin,'orbit'),`#!${process.execPath}\nimport fs from 'node:fs';fs.appendFileSync(${JSON.stringify(calls)},JSON.stringify(process.argv.slice(2))+'\\n');console.log(JSON.stringify({blocks:[],readings:{claude:{windows:[{label:'7d',pct:20},{label:'5h',pct:10}]}}}));\n`,{mode:0o755});
  const env={...f.env,PATH:bin+':'+process.env.PATH}; // path-allow: node runs the scratch design-map worker through its command wrapper
  const run=(...args)=>spawnExited(process.execPath,[cli,...args],{env,cwd:f.root,encoding:'utf8',timeout:15000});
  return {...f,sources,raw,bin,book,unit,prompts,calls,env,run};
}
const prose=Array(100).fill('A synthetic paragraph explains a general engineering principle using original fixture wording.\n').join('\n');

test('segment detects chapters, running headers and windows, ignores fenced headings and back matter at 63 percent',t=>{
  const f=pipelineFixture(t),chapters=Array.from({length:4},(_,i)=>`# Chapter ${i+1}. Subject ${i+1}\n${prose}`).join('\n');
  f.book('alpha-book',chapters+'\nINDEX\n'+Array(470).fill('term, 42\n').join(''));
  f.book('beta-book',Array.from({length:4},(_,i)=>`Chapter ${i+1}: Subject ${i+1}\n${prose}\nChapter ${i+1}: Subject ${i+1}\n${prose}`).join('\n'),'txt');
  f.book('gamma-book','Contents\nOverview .... 1\n\n## Useful ideas\n'+prose.repeat(10)+'\n```\n# Chapter 1. False\n# Chapter 2. False\n```\n');
  const out=join(f.root,'segments.json');ok(f.run('segment',f.sources,'--out',out,'--report'));
  const data=JSON.parse(readFileSync(out)),[a,b,c]=data.books;
  assert.equal(a.chapters,4);assert.equal(a.segments[0].prefix,'AB-01');assert.equal(a.segments[0].chapter,'Chapter 1: Subject 1');
  const src=readFileSync(join(f.sources,'alpha-book/alpha-book.md'),'utf8').split('\n');
  assert.ok(a.segments.at(-1).end<src.indexOf('INDEX')+1);
  assert.equal(b.chapters,4);assert.equal(b.segments.length,4);assert.equal(c.detector,'windows');assert.equal(c.segments[0].prefix,'GB-S001');
  assert.equal(c.segments[0].chapter,'Useful ideas');assert.ok(c.segments.length>=2);
  for(const s of data.books.flatMap(x=>x.segments))assert.ok(s.chars>=8000&&s.chars<=60000,`${s.prefix}: ${s.chars}`);
  const first=readFileSync(out,'utf8');ok(f.run('segment',f.sources,'--out',out));assert.equal(readFileSync(out,'utf8'),first);
});

test('segment handles bare chapter titles and Topic, selects exact source filenames, refuses duplicate book codes',t=>{
  const f=pipelineFixture(t);f.book('bare-book',Array.from({length:4},(_,i)=>`CHAPTER ${i+1}\nBare title ${i+1}\n${prose}`).join('\n'),'txt');
  f.book('topic-book',Array.from({length:4},(_,i)=>`Topic ${i+1}. Topic title ${i+1}\n${prose}`).join('\n'));
  writeFileSync(join(f.sources,'bare-book/CONVERSION.md'),'# Chapter 1. Wrong');
  const out=join(f.root,'segments.json');ok(f.run('segment',f.sources,'--out',out));
  const data=JSON.parse(readFileSync(out));assert.equal(data.books[0].segments[0].chapter,'Chapter 1: Bare title 1');assert.match(data.books[1].segments[0].chapter,/Topic 1: Topic title 1/);
  f.book('better-book',prose);const r=f.run('segment',f.sources,'--out',out);assert.equal(r.status,1);assert.match(r.stderr,/duplicate.*code/i);
});

test('segment keeps a mid-book glossary, an "Index files" sentence and a glossary URL as body, cutting at the real index',t=>{
  const f=pipelineFixture(t);
  const body=prose+'\n## Glossary of evolutionary terms\n'+prose+'\nIndex files contain no front matter, with one exception described in the next section.\n'
    +prose+'\nSee [https://example.org/machine-learning/\\\nglossary/#r](https://example.org/glossary) for terms.\n'+prose+prose;
  f.book('delta-book',body+'\n# Index\n'+Array(300).fill('term, 42\n').join(''));
  const out=join(f.root,'segments.json');ok(f.run('segment',f.sources,'--out',out));
  const [d]=JSON.parse(readFileSync(out)).books,src=readFileSync(join(f.sources,'delta-book/delta-book.md'),'utf8').split('\n');
  assert.equal(d.detector,'windows');assert.equal(d.segments.at(-1).end,src.indexOf('# Index'));
  assert.ok(d.segments.at(-1).end>src.findIndex(l=>l.startsWith('Index files')));
});

test('segment gives a listed book its fixed code, not its initials, and no two listed codes collide',async t=>{
  const {CODES}=await import('../ops/design_map_segment.mjs');
  assert.equal(new Set(Object.values(CODES)).size,Object.keys(CODES).length);
  for(const code of Object.values(CODES))assert.match(code,/^[A-Z0-9]{2,5}$/);
  const f=pipelineFixture(t);f.book('ux-for-ai',prose.repeat(2));f.book('beyond-naive-rag',prose.repeat(2));
  const out=join(f.root,'segments.json');ok(f.run('segment',f.sources,'--out',out));
  const codes=Object.fromEntries(JSON.parse(readFileSync(out)).books.map(b=>[b.book,b.code]));
  assert.equal(codes['ux-for-ai'],'UXAI');assert.equal(codes['beyond-naive-rag'],'BNR');
});

function smallSegments(f,count=3) {
  f.book('fixture-book','# Chapter 1. Boundaries\nA boundary separates owners.\nA check catches old owners.\n![image](x.png)\n```js\n'+Array.from({length:12},(_,i)=>`code${i+1}`).join('\n')+'\n```\n'+Array(10).fill('A prose explanation follows.\n').join(''));
  const segments={sources:f.sources,books:[{book:'fixture-book',code:'FB',file:'fixture-book.md',segments:Array.from({length:count},(_,i)=>({book:'fixture-book',code:'FB',file:'fixture-book.md',prefix:`FB-${String(i+1).padStart(2,'0')}`,chapter:`Chapter ${i+1}: Boundaries`,section:'',start:1,end:28}))}]};
  const path=join(f.root,'segments.json');writeFileSync(path,JSON.stringify(segments));return {segments,path};
}

test('distill CLI numbers original lines, confines provider, records citations/costs, resumes and caps further scheduling',t=>{
  const f=pipelineFixture(t),{path}=smallSegments(f);
  ok(f.run('distill',path,'--raw',f.raw,'--parallel','1','--cap-usd','0.2'));
  const result=JSON.parse(readFileSync(join(f.raw,'fixture-book/FB-01.json')));
  assert.equal(result.units[0].code,'FB-01-CHECK_BOUNDARIES');assert.deepEqual(result.units[0].citation.lines,[2,3]);assert.deepEqual(result.range,[1,28]);
  assert.equal(result.cost_usd,0.2);assert.deepEqual(result.usage,{input_tokens:100,output_tokens:50});assert.equal(result.error,null);assert.match(result.skipped,/Narrative/);
  const prompts=readFileSync(f.prompts,'utf8').trim().split('\n').map(JSON.parse);assert.equal(prompts.length,1);
  assert.match(prompts[0].prompt,/2\| A boundary/);assert.doesNotMatch(prompts[0].prompt,/!\[image\]|code9|code12/);assert.match(prompts[0].prompt,/14\| \(code continues\)/);
  for(const flag of ['--json-schema','--no-session-persistence','--strict-mcp-config','--setting-sources','--tools'])assert.ok(prompts[0].args.includes(flag));
  assert.equal(prompts[0].args[prompts[0].args.indexOf('--tools')+1],'');
  assert.deepEqual(JSON.parse(readFileSync(f.calls,'utf8').trim()),['chain','headroom','--json','--provider','claude']);
  ok(f.run('distill',path,'--raw',f.raw,'--parallel','1','--cap-usd','0.2'));assert.equal(readFileSync(f.prompts,'utf8').trim().split('\n').length,1);
  writeFileSync(join(f.raw,'fixture-book/FB-02.json'),JSON.stringify({skip:'Reviewed index',units:[]}));
  ok(f.run('distill',path,'--raw',f.raw,'--parallel','1','--cap-usd','2'));
  assert.equal(readFileSync(f.prompts,'utf8').trim().split('\n').length,2);assert.equal(readFileSync(join(f.raw,'log.jsonl'),'utf8').trim().split('\n').length,2);
});

test('headroom pauses on either usage window and refuses blocked, missing or unreadable readings',async()=>{
  const {waitHeadroom}=await import('../ops/design_map_distill.mjs');let calls=0;const waits=[];
  const h=(seven,five)=>({blocks:[],readings:{claude:{windows:[{label:'7d',pct:seven},{label:'5h',pct:five}]}}});
  const readings=[h(81,20),h(20,91),h(20,40)];
  const got=await waitHeadroom({max7d:80},{headroom:async()=>readings[calls++],sleep:async ms=>waits.push(ms),report:()=>{}});
  assert.equal(calls,3);assert.deepEqual(waits,[600000,600000]);assert.equal(got.windows['7d'],20);assert.equal(got.windows['5h'],40);
  for(const reading of [{blocks:['blocked']},{readings:{}},h(null,20)])await assert.rejects(waitHeadroom({}, {headroom:async()=>reading}),/blocks|unreadable/);
});

test('provider retries empty structured output once and a missing binary four times, preserving all costs',async()=>{
  const {runTurn}=await import('../ops/design_map_distill.mjs');let attempts=0;const waits=[];
  const success={structured_output:{units:[{title:'result'}]},total_cost_usd:0.2,usage:{output_tokens:2}};
  const result=await runTurn({prompt:'test',schema:{},model:'sonnet',field:'units'},{invoke:async()=>{attempts++;return {stdout:JSON.stringify(attempts===1?{stop_reason:'tool_use',total_cost_usd:0.1}:success),stderr:'',code:0};},sleep:async ms=>waits.push(ms)});
  assert.equal(attempts,2);assert.ok(Math.abs(result.cost_usd-0.3)<1e-9);assert.equal(result.output.units[0].title,'result');
  attempts=0;await runTurn({prompt:'test',schema:{},model:'sonnet',field:'units'},{invoke:async()=>{attempts++;if(attempts<=4)throw Object.assign(new Error('missing'),{code:'ENOENT'});return {stdout:JSON.stringify(success),code:0};},sleep:async ms=>waits.push(ms)});
  assert.equal(attempts,5);assert.deepEqual(waits,[30000,30000,30000,30000]);
  attempts=0;const bad=await runTurn({prompt:'test',schema:{},model:'sonnet',field:'units'},{invoke:async()=>{attempts++;return {stdout:JSON.stringify({stop_reason:'tool_use',total_cost_usd:0.1}),code:0};}});
  assert.equal(attempts,2);assert.match(bad.error,/structured output/);
});

test('distill rule-skips index, numbered references, contents and code-only windows without provider turns',async t=>{
  const f=pipelineFixture(t),{path,segments}=smallSegments(f,1);
  for(const [label,source] of [['index',Array(15).fill('widget, 42').join('\n')],['references',Array.from({length:15},(_,i)=>`[${i+1}] Author. Reference title. 2020.`).join('\n')],['contents',Array(15).fill('Chapter name .... 3').join('\n')],['code','```\n'+Array(15).fill('const item = 1;').join('\n')+'\n```']]) {
    const raw=join(f.root,label);f.book('fixture-book',source);segments.books[0].segments[0].end=source.split('\n').length;writeFileSync(path,JSON.stringify(segments));
    ok(f.run('distill',path,'--raw',raw));assert.ok(JSON.parse(readFileSync(join(raw,'fixture-book/FB-01.json'))).skip);
  }
  assert.ok(!readdirSync(f.root).includes('prompts.jsonl'));
});

test('distill driver retries outstanding prefixes for at most three passes and records holes before merge',async t=>{
  const f=pipelineFixture(t),{segments}=smallSegments(f,1),{runDistillPasses}=await import('../ops/design_map_distill.mjs');
  let calls=0;const deps={headroom:async()=>({readings:{claude:{windows:[{label:'7d',pct:10},{label:'5h',pct:10}]}}}),report:()=>{},
    invoke:async()=>{calls++;return {code:0,stdout:JSON.stringify({structured_output:{units:[]},total_cost_usd:0.01})};}};
  const result=await runDistillPasses(segments,{raw:f.raw,out:f.dir,cap:3,parallel:1},deps);
  assert.equal(result.passes,3);assert.equal(calls,6);assert.deepEqual(JSON.parse(readFileSync(join(f.dir,'distill-missing.json'))),['FB-01']);
  assert.ok(Math.abs(result.spent-0.06)<1e-9);
});

test('distill worker pool never launches queued turns after cap, permits only already-active overshoot',async t=>{
  const f=pipelineFixture(t),{segments}=smallSegments(f,5),{runDistill}=await import('../ops/design_map_distill.mjs');let calls=0,active=0,peak=0;
  const result=await runDistill(segments,{raw:f.raw,cap:0.2,parallel:2},{report:()=>{},headroom:async()=>({readings:{claude:{windows:[{label:'7d',pct:10},{label:'5h',pct:10}]}}}),invoke:async()=>{
    calls++;active++;peak=Math.max(peak,active);await new Promise(r=>setTimeout(r,10));active--;return {code:0,stdout:JSON.stringify({structured_output:{units:[f.unit],skipped:''},total_cost_usd:0.2})};
  }});
  assert.equal(calls,2);assert.equal(peak,2);assert.equal(result.spent,0.4);assert.equal(result.stop,'cap reached');
});

function mergeFixture(t) {
  const f=pipelineFixture(t),{segments,path}=smallSegments(f,1),out=join(f.root,'built-map');mkdirSync(join(f.raw,'fixture-book'),{recursive:true});
  const units=[{...f.unit,code:'FB-01-OWNERSHIP',slug:'validate-ownership'},
    {...f.unit,code:'FB-01-VALIDATION',slug:'validate-ownership',directive:'Verify the owner on writes.'},
    {...f.unit,code:'FB-01-ISOLATE',slug:'isolate-secrets',title:'Isolate credentials',domain:'security',tags:['credential','secret'],directive:'Store credentials separately.'}]
    .map(u=>({...u,citation:{book:'fixture-book',file:'fixture-book.md',chapter:'Chapter 1: Boundaries',section:'Boundaries',lines:[2,3],segment:[1,28],prefix:'FB-01'}}));
  writeFileSync(join(f.raw,'fixture-book/FB-01.json'),JSON.stringify({book:'fixture-book',prefix:'FB-01',range:[1,28],model:'sonnet',units,cost_usd:0.6}));
  const entry=u=>{const {slug,lines,section,citation,eval_queries,...rest}=u;return {...rest,merged_from:[u.code]};};
  const reply={entries:units.slice(0,2).map(entry),disagreements:[{topic:'Where to validate ownership',positions:[{code:units[0].code,position:'Validate before publishing.'},{code:units[1].code,position:'Validate each write.'}]}]};
  const setReply=value=>writeFileSync(join(f.bin,'claude'),`#!${process.execPath}\nimport fs from 'node:fs';let prompt='';for await(const c of process.stdin)prompt+=c;fs.appendFileSync(${JSON.stringify(f.prompts)},JSON.stringify({prompt,args:process.argv.slice(2)})+'\\n');console.log(JSON.stringify({structured_output:${JSON.stringify(value)},total_cost_usd:0.1,usage:{output_tokens:20}}));\n`,{mode:0o755});
  setReply(reply);
  const merge=(...args)=>f.run('merge','--raw',f.raw,'--out',out,'--sources',f.sources,...args);
  return {...f,segments,segmentsPath:path,out,units,reply,setReply,merge};
}

test('merge dry-run is read-only; write preserves complete fields, disagreements, seeded split and canonical map hash',t=>{
  const f=mergeFixture(t);const dry=ok(f.merge('--mixed-models','--dry'));assert.match(dry,/concurrency.*FB-01-OWNERSHIP/s);assert.equal(JSON.parse(dry).turns,1);assert.ok(!readdirSync(f.root).includes('built-map'));
  ok(f.merge('--mixed-models',));const index=JSON.parse(readFileSync(join(f.out,'index.json'))),meta=JSON.parse(readFileSync(join(f.out,'map.json')));
  assert.equal(index.length,3);for(const e of index)for(const key of ['rationale','problem','applies_when','does_not_apply_when','trade_off','check','anti_pattern','citations','merged_from'])assert.ok(Object.hasOwn(e,key),key);
  assert.match(readFileSync(join(f.out,'trade-offs/concurrency.md'),'utf8'),/Where to validate ownership[\s\S]*FB-01-OWNERSHIP[\s\S]*FB-01-VALIDATION/);
  assert.equal(meta.merge_cost_usd,0.1);assert.deepEqual(meta.clusters_missing,[]);assert.equal(meta.per_book['fixture-book'],3);assert.equal(meta.per_domain.security,1);assert.ok(Array.isArray(meta.held_out));assert.equal(meta.seed,20261014);
  assert.equal(ok(f.run('hash','--dir',f.out)),meta.hash);ok(f.run('lint','--dir',f.out,'--sources',f.sources));
  const turns=readFileSync(f.prompts,'utf8').trim().split('\n');assert.equal(turns.length,1);
  ok(f.merge('--mixed-models',));assert.equal(readFileSync(f.prompts,'utf8').trim().split('\n').length,1);
});

test('merge identical ideas retains every citation and refuses malformed input coverage with reported fallback',t=>{
  const f=mergeFixture(t);f.setReply({entries:[{...f.reply.entries[0],merged_from:f.units.slice(0,2).map(u=>u.code)}],disagreements:[]});
  ok(f.merge('--mixed-models',));let index=JSON.parse(readFileSync(join(f.out,'index.json')));assert.equal(index.length,2);assert.equal(index.find(e=>e.domain==='concurrency').citations.length,2);
  for(const covered of [[f.units[0].code],[f.units[0].code,'INVENTED-01-UNIT'],[f.units[0].code,f.units[0].code,f.units[1].code]]) {
    rmSync(f.out,{recursive:true,force:true});f.setReply({entries:[{...f.reply.entries[0],merged_from:covered}],disagreements:[]});ok(f.merge('--mixed-models',));
    index=JSON.parse(readFileSync(join(f.out,'index.json')));assert.equal(index.length,3);assert.equal(JSON.parse(readFileSync(join(f.out,'map.json'))).clusters_missing.length,1);
  }
});

test('source lint refuses twelve-word quotations, missing files, and citations outside their originating segment',t=>{
  const f=mergeFixture(t);ok(f.merge('--mixed-models',));const index=JSON.parse(readFileSync(join(f.out,'index.json'))),entry=index[0];
  const quote='one two three four five six seven eight nine ten eleven twelve thirteen';f.book('fixture-book','# Heading\n'+quote+'\nA check.\n'+prose);
  const put=e=>writeFileSync(join(f.out,e.path),'---\n'+stringify(e)+'---\n');
  put({...entry,rationale:'ONE, two three four five six seven eight nine ten eleven twelve!'});
  let r=f.run('lint','--dir',f.out,'--sources',f.sources);assert.equal(r.status,1);assert.match(r.stderr,/one two three four five six seven eight nine ten eleven twelve/);
  put({...entry,rationale:'Use a different formulation with independent wording.'});ok(f.run('lint','--dir',f.out,'--sources',f.sources));
  put({...entry,citations:entry.citations.map(c=>({...c,lines:[1,2],segment:[2,28]}))});r=f.run('lint','--dir',f.out,'--sources',f.sources);assert.equal(r.status,1);assert.match(r.stderr,/outside segment/);
  put({...entry,citations:entry.citations.map(c=>({...c,file:'absent.md'}))});r=f.run('lint','--dir',f.out,'--sources',f.sources);assert.equal(r.status,1);assert.match(r.stderr,/missing|ENOENT/);
});

test('merge requests paraphrase of flagged fields, and rejected merge fallback cannot publish raw quotations',t=>{
  const f=mergeFixture(t),quote='one two three four five six seven eight nine ten eleven twelve thirteen';f.book('fixture-book','# Heading\n'+quote+'\nA check.\n'+prose);
  const raw=join(f.raw,'fixture-book/FB-01.json'),data=JSON.parse(readFileSync(raw));data.units[0].rationale=quote;writeFileSync(raw,JSON.stringify(data));
  f.setReply({entries:[{...f.reply.entries[0],merged_from:[f.units[0].code]}],disagreements:[]});
  ok(f.merge('--mixed-models'));
  assert.deepEqual(JSON.parse(readFileSync(join(f.out,'merge-refused.json'))).refused.map(r=>r.code),['FB-01-OWNERSHIP']);
  assert.equal(JSON.parse(readFileSync(join(f.out,'index.json'))).length,2);
  assert.match(JSON.parse(readFileSync(f.prompts,'utf8').trim()).prompt,/paraphrase.*rationale/is);
  f.setReply(f.reply);ok(f.merge('--mixed-models',));ok(f.run('lint','--dir',f.out,'--sources',f.sources));
});

test('clustering is deterministic, weighted against the smaller token set, domain-separated and capped at twelve',async()=>{
  const {clusterUnits}=await import('../ops/design_map_merge.mjs');
  const units=Array.from({length:15},(_,i)=>({code:`T-01-U${String(i).padStart(2,'0')}`,domain:'concurrency',title:'Validate durable leases',slug:'validate-leases',tags:['lease','ownership']}));
  units.push({...units[0],code:'T-01-OTHER',domain:'security'});
  const a=clusterUnits(units),b=clusterUnits([...units].reverse());assert.deepEqual(a,b);assert.deepEqual(a.map(c=>c.size),[12,3,1]);
  const pair=clusterUnits([{code:'T-01-A',domain:'security',title:'credential',tags:[]},{code:'T-01-B',domain:'security',title:'credential rotation isolation',tags:[]}]);assert.equal(pair.length,1);
});

test('merge reads headroom between batches of 24 and falls back after a blocking next gate',async t=>{
  const f=mergeFixture(t),{runMerge}=await import('../ops/design_map_merge.mjs'),raw=join(f.raw,'fixture-book/FB-01.json');
  const units=Array.from({length:50},(_,i)=>({...f.units[0],code:`FB-01-U${String(i).padStart(3,'0')}`,title:`topic${Math.floor(i/2)}`,slug:`topic${Math.floor(i/2)}`,tags:[]}));
  writeFileSync(raw,JSON.stringify({book:'fixture-book',prefix:'FB-01',range:[1,28],model:'sonnet',units}));let gates=0,calls=0;
  const result=await runMerge({raw:f.raw,out:f.out,sources:f.sources,cap:10,parallel:3,mixedModels:true},{report:()=>{},headroom:async()=>{gates++;return gates===1?{readings:{claude:{windows:[{label:'7d',pct:1},{label:'5h',pct:1}]}}}:{blocks:['stop']};},invoke:async o=>{
    calls++;const inputs=JSON.parse(o.prompt.match(/<units>\n([\s\S]*?)\n<\/units>/)[1]);
    return {code:0,stdout:JSON.stringify({structured_output:{entries:inputs.map(u=>{const {slug,lines,section,citation,citations,...e}=u;return {...e,merged_from:[u.code]};}),disagreements:[]},total_cost_usd:0.01})};
  }});
  assert.equal(calls,24);assert.equal(gates,2);assert.match(result.stop,/blocks/);assert.equal(JSON.parse(readFileSync(join(f.out,'map.json'))).clusters_missing.length,1);
});

test('pipeline CLI distills, records no holes and publishes singleton entries without a merge turn',t=>{
  const f=pipelineFixture(t),{path}=smallSegments(f,1),out=join(f.root,'pipeline-map');
  ok(f.run('pipeline',path,'--out',out,'--raw',f.raw,'--parallel','1','--mixed-models'));
  assert.deepEqual(JSON.parse(readFileSync(join(out,'distill-missing.json'))),[]);assert.equal(JSON.parse(readFileSync(join(out,'index.json'))).length,1);
  assert.equal(readFileSync(f.prompts,'utf8').trim().split('\n').length,1);
});

test('merge validates source ranges before provider spend, rejects duplicate codes, and refreshes changed raw cache',t=>{
  const f=mergeFixture(t),raw=join(f.raw,'fixture-book/FB-01.json'),data=JSON.parse(readFileSync(raw));
  data.units[0].citation.lines=[1,40];writeFileSync(raw,JSON.stringify(data));let r=f.merge('--mixed-models','--strict');assert.equal(r.status,1);assert.match(r.stderr,/outside segment/);assert.ok(!readdirSync(f.root).includes('prompts.jsonl'));
  data.units[0].citation.lines=[2,3];data.units.push(data.units[0]);writeFileSync(raw,JSON.stringify(data));r=f.merge('--mixed-models',);assert.equal(r.status,1);assert.match(r.stderr,/duplicate code/);
  data.units.pop();writeFileSync(raw,JSON.stringify(data));ok(f.merge('--mixed-models',));data.units[0].check='Detect stale tokens in a fixture.';writeFileSync(raw,JSON.stringify(data));ok(f.merge('--mixed-models',));
  assert.equal(readFileSync(f.prompts,'utf8').trim().split('\n').length,2);
});

test('stage model defaults and overrides are recorded in raw/merge files and logs; differing raw models require explicit override',t=>{
  const f=mergeFixture(t),{path}=smallSegments(f,1),newRaw=join(f.root,'extraction');
  ok(f.run('distill',path,'--raw',newRaw)); // the merge stub cannot satisfy extraction, but provenance still records the failed turn
  let result=JSON.parse(readFileSync(join(newRaw,'fixture-book/FB-01.json')));assert.equal(result.model,'sonnet');
  assert.equal(JSON.parse(readFileSync(join(newRaw,'log.jsonl'),'utf8').trim()).model,'sonnet');
  ok(f.run('distill',path,'--raw',newRaw,'--model','custom-extractor'));
  result=JSON.parse(readFileSync(join(newRaw,'fixture-book/FB-01.json')));assert.equal(result.model,'custom-extractor');
  rmSync(f.prompts,{force:true});let r=f.merge();assert.equal(r.status,1);assert.match(r.stderr,/raw.*sonnet.*haiku.*mixed-models/i);assert.equal(r.stderr.trim().split('\n').length,1);assert.ok(!readdirSync(f.root).includes('built-map'));
  ok(f.merge('--mixed-models'));
  for(const name of readdirSync(join(f.out,'merged')).filter(n=>n.endsWith('.json')))assert.equal(JSON.parse(readFileSync(join(f.out,'merged',name))).model,'haiku');
  for(const row of readFileSync(join(f.out,'merged/log.jsonl'),'utf8').trim().split('\n').map(JSON.parse))assert.equal(row.model,'haiku');
  const prompts=readFileSync(f.prompts,'utf8').trim().split('\n').map(JSON.parse);assert.equal(prompts[0].args[prompts[0].args.indexOf('--model')+1],'haiku');
  ok(f.merge('--model','sonnet'));const logs=readFileSync(join(f.out,'merged/log.jsonl'),'utf8').trim().split('\n').map(JSON.parse);assert.equal(logs.at(-1).model,'sonnet');
});

test('distill stamps generated {by: distill/<model>, at} on every unit it produces',async t=>{
  const f=pipelineFixture(t),{segments}=smallSegments(f,2),{runDistill}=await import('../ops/design_map_distill.mjs');
  const at=new Date('2026-10-22T08:00:00Z');
  await runDistill(segments,{raw:f.raw,cap:10,parallel:1,model:'custom-extractor'},{report:()=>{},now:()=>at,
    headroom:async()=>({readings:{claude:{windows:[{label:'7d',pct:1},{label:'5h',pct:1}]}}}),
    invoke:async()=>({code:0,stdout:JSON.stringify({structured_output:{units:[f.unit,{...f.unit,slug:'second-unit'}],skipped:''},total_cost_usd:0.01})})});
  for(const prefix of ['FB-01','FB-02']) {
    const raw=JSON.parse(readFileSync(join(f.raw,`fixture-book/${prefix}.json`)));assert.equal(raw.units.length,2);
    for(const u of raw.units)assert.deepEqual(u.generated,{by:'distill/custom-extractor',at:'2026-10-22T08:00:00.000Z'});
  }
});

test('merge carries generated into the entry: the canonical unit\'s value, credited to merge/<model> when a turn merged several',t=>{
  const f=mergeFixture(t),raw=join(f.raw,'fixture-book/FB-01.json'),data=JSON.parse(readFileSync(raw));
  data.units=data.units.map((u,i)=>({...u,generated:{by:'distill/sonnet',at:`2026-10-2${i}T00:00:00.000Z`}}));writeFileSync(raw,JSON.stringify(data));
  f.setReply({entries:[{...f.reply.entries[0],merged_from:f.units.slice(0,2).map(u=>u.code)}],disagreements:[]});
  ok(f.merge('--mixed-models'));ok(f.run('lint','--dir',f.out,'--sources',f.sources));
  const index=JSON.parse(readFileSync(join(f.out,'index.json'))),byCode=new Map(index.map(e=>[e.code,e]));
  assert.deepEqual(byCode.get('FB-01-OWNERSHIP').generated,{by:'merge/haiku',at:'2026-10-20T00:00:00.000Z'});
  assert.deepEqual(byCode.get('FB-01-ISOLATE').generated,{by:'distill/sonnet',at:'2026-10-22T00:00:00.000Z'});
  assert.match(readFileSync(join(f.out,'entries/concurrency/FB-01-OWNERSHIP.md'),'utf8'),/^generated:\n {2}by: merge\/haiku\n/m);
  // A turn that keeps units apart leaves each its distill provenance; the cached result rebuilds the same way.
  rmSync(f.out,{recursive:true,force:true});f.setReply(f.reply);ok(f.merge('--mixed-models'));ok(f.merge('--mixed-models'));
  for(const e of JSON.parse(readFileSync(join(f.out,'index.json'))))assert.equal(e.generated.by,'distill/sonnet',e.code);
});

test('pipeline CLI round-trips generated from distill into the published entry',t=>{
  const f=pipelineFixture(t),{path}=smallSegments(f,1),out=join(f.root,'provenance-map');
  ok(f.run('pipeline',path,'--out',out,'--raw',f.raw,'--parallel','1','--mixed-models'));ok(f.run('lint','--dir',out));
  const [entry]=JSON.parse(readFileSync(join(out,'index.json')));
  assert.equal(entry.generated.by,'distill/sonnet');assert.ok(Number.isFinite(Date.parse(entry.generated.at)));
});

test('pipeline rejects differing stage models before spending unless mixed-models is explicit',t=>{
  const f=pipelineFixture(t),{path}=smallSegments(f,1),out=join(f.root,'model-map');
  const r=f.run('pipeline',path,'--out',out);assert.equal(r.status,1);assert.match(r.stderr,/mixed-models/);assert.ok(!readdirSync(f.root).includes('prompts.jsonl'));
  ok(f.run('pipeline',path,'--out',out,'--mixed-models'));assert.equal(JSON.parse(readFileSync(join(out,'merged/concurrency-0001.json'))).model,'haiku');
  const other=join(f.root,'same-model-map');ok(f.run('pipeline',path,'--out',other,'--distill-model','sonnet','--merge-model','sonnet'));
});

test('cross-chapter merged citations resolve their own prefixes within the same source file',async t=>{
  const f=pipelineFixture(t);f.book('fixture-book','# First chapter\nFirst original passage.\n\n# Second chapter\nSecond original passage.\n');
  const {sourceChecker}=await import('../ops/design_map_sources.mjs');
  const segments={books:[{segments:[{book:'fixture-book',file:'fixture-book.md',prefix:'FB-01',start:1,end:3},{book:'fixture-book',file:'fixture-book.md',prefix:'FB-02',start:4,end:6}]}]};
  const entry={...f.unit,code:'FB-01-A',merged_from:['FB-01-A','FB-02-B'],citations:[
    {book:'fixture-book',file:'fixture-book.md',prefix:'FB-01',lines:[2,2],segment:[1,3]},
    {book:'fixture-book',file:'fixture-book.md',prefix:'FB-02',lines:[5,5],segment:[4,6]}]};
  assert.deepEqual(sourceChecker(f.sources,segments)([entry]),{faults:[],quotations:[]});
});

test('malformed structured units still persist the paid attempt and cumulative cost before retry passes',async t=>{
  const f=pipelineFixture(t),{segments}=smallSegments(f,1),{runDistill}=await import('../ops/design_map_distill.mjs');
  const result=await runDistill(segments,{raw:f.raw,cap:0.1,parallel:1},{report:()=>{},headroom:async()=>({readings:{claude:{windows:[{label:'7d',pct:1},{label:'5h',pct:1}]}}}),
    invoke:async()=>({code:0,stdout:JSON.stringify({structured_output:{units:[null],skipped:''},total_cost_usd:0.1,usage:{output_tokens:5}})})});
  assert.equal(result.spent,0.1);assert.equal(result.stop,'cap reached');
  const raw=JSON.parse(readFileSync(join(f.raw,'fixture-book/FB-01.json')));assert.deepEqual(raw.units,[]);assert.match(raw.error,/object required/);
  const log=JSON.parse(readFileSync(join(f.raw,'log.jsonl'),'utf8').trim());assert.equal(log.cost_usd,0.1);assert.match(log.error,/object required/);
});

test('invalid merge entry fields fall back visibly and remain retryable instead of poisoning the resume cache',t=>{
  const f=mergeFixture(t);
  for(const invalid of [{source_form:'not-a-source-form'},{directive:''},{directive:Array(41).fill('word').join(' ')}]) {
    rmSync(f.out,{recursive:true,force:true});rmSync(f.prompts,{force:true});
    f.setReply({...f.reply,entries:[{...f.reply.entries[0],...invalid},f.reply.entries[1]]});ok(f.merge('--mixed-models'));
    assert.equal(JSON.parse(readFileSync(join(f.out,'map.json'))).clusters_missing.length,1);
    const saved=JSON.parse(readFileSync(join(f.out,'merged/concurrency-0001.json')));assert.ok(saved.error);assert.deepEqual(saved.entries,[]);
    f.setReply(f.reply);ok(f.merge('--mixed-models'));assert.equal(readFileSync(f.prompts,'utf8').trim().split('\n').length,2);
    assert.deepEqual(JSON.parse(readFileSync(join(f.out,'map.json'))).clusters_missing,[]);
  }
});

test('explicit relative distill sources resolve from caller cwd even when the manifest is nested',t=>{
  const f=pipelineFixture(t),{path,segments}=smallSegments(f,1),nested=join(f.root,'knowledge');mkdirSync(nested);const manifest=join(nested,'segments.json');
  writeFileSync(manifest,JSON.stringify({...segments,sources:'absent'}));
  ok(f.run('distill',manifest,'--sources','sources','--raw',f.raw));assert.equal(JSON.parse(readFileSync(join(f.raw,'fixture-book/FB-01.json'))).units.length,1);
});

test('explicit relative merge sources resolve from caller cwd even when raw files are nested',t=>{
  const f=mergeFixture(t),raw=join(f.root,'knowledge/raw');cpSync(f.raw,raw,{recursive:true});
  ok(f.run('merge','--raw',raw,'--out',f.out,'--sources','sources','--mixed-models'));
  assert.equal(JSON.parse(readFileSync(join(f.out,'index.json'))).length,3);
});

test('decimal cost accumulation cannot launch an extra turn at the cumulative cap, including resume',async t=>{
  const f=pipelineFixture(t),{segments}=smallSegments(f,11),{runDistill}=await import('../ops/design_map_distill.mjs');let calls=0;
  const deps={report:()=>{},headroom:async()=>({readings:{claude:{windows:[{label:'7d',pct:1},{label:'5h',pct:1}]}}}),invoke:async()=>{calls++;return {code:0,stdout:JSON.stringify({structured_output:{units:[f.unit],skipped:''},total_cost_usd:0.1})};}};
  await runDistill(segments,{raw:f.raw,cap:1,parallel:1},deps);assert.equal(calls,10);
  await runDistill(segments,{raw:f.raw,cap:1,parallel:1},deps);assert.equal(calls,10);
});

// The embedding provider is the only double: the CLI, files and ranking are real.
const shQuote = value => "'" + value.replaceAll("'", "'\\''") + "'";
function embeddingStub(f, body) {
  const file=join(f.root,'embed stub.mjs'), log=join(f.root,'embed-input.jsonl');
  writeFileSync(file,`import {readFileSync,appendFileSync} from 'node:fs';
const rows=readFileSync(0,'utf8').trim().split('\\n').map(JSON.parse);
appendFileSync(${JSON.stringify(log)},rows.map(r=>JSON.stringify(r)).join('\\n')+'\\n');
${body??`for(const row of rows)console.log(JSON.stringify({vector:/readiness|prepared|launch/i.test(row.text)?[3,0]:[0,2]}));`}
`);
  return {command:`${shQuote(process.execPath)} ${shQuote(file)}`,log};
}
function embedConfig(f, embed) {
  const file=join(f.root,'.orbit/config.json'), cfg=JSON.parse(readFileSync(file));
  writeFileSync(file,JSON.stringify({...cfg,designMap:{dir:f.dir,embed}}));
}

test('cosine scan normalizes vectors and breaks ties by code',t=>{
  const {entries}=fixture(t), vectors=[[3,4],[1,0],[9,0],[-1,0],[0,1],[0,-1]];
  const hits=designMap.cosineSearch(entries,vectors,[2,0]);
  assert.deepEqual(hits.map(e=>e.code),['TEST-2-RULE','TEST-3-RULE','TEST-1-RULE','TEST-5-RULE','TEST-6-RULE','TEST-4-RULE']);
  assert.ok(Math.abs(hits[2].score-0.6)<1e-12);
});

test('RRF uses one-based ranks and k 60, combines overlap, then applies max',()=>{
  const a={code:'A',score:1000},b={code:'B',score:0.001},c={code:'C',score:1};
  const hits=designMap.reciprocalRankFusion([[a,b],[c,b]],2);
  assert.deepEqual(hits.map(e=>e.code),['B','A']);
  assert.equal(hits[0].score,2/62);assert.equal(hits[1].score,1/61);
});

test('embed writes aligned vectors, model, dimension and current hash from exactly the semantic fields',t=>{
  const f=fixture(t),stub=embeddingStub(f);
  const hash=ok(f.run('hash'));
  ok(f.run('embed','--model','fixture-model','--command',stub.command));
  const saved=JSON.parse(readFileSync(join(f.dir,'index-embeddings.json')));
  assert.equal(saved.version,2);assert.equal(saved.hash,hash);assert.equal(saved.model,'fixture-model');assert.equal(saved.dimension,2);
  assert.deepEqual(saved.codes,f.entries.map(e=>e.code));assert.equal(saved.vectors,undefined);
  const bytes=readFileSync(join(f.dir,'index-vectors.f32'));
  assert.equal(bytes.length,6*2*4);assert.equal(saved.byte_length,bytes.length);
  assert.deepEqual(Array.from({length:12},(_,i)=>bytes.readFloatLE(i*4)),[3,0,0,2,0,2,0,2,0,2,0,2]);
  const requests=readFileSync(stub.log,'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(requests[0],{model:'fixture-model',text:'Rule 1\nWait for readiness before publishing.\nA boundary is crossed.\nreadiness\npublishing'});
});

test('hybrid finds a paraphrase BM25 misses and embeds queries with the indexed model',t=>{
  const f=fixture(t),stub=embeddingStub(f);embedConfig(f,{command:stub.command,model:'indexed-model'});
  ok(f.run('embed'));
  assert.deepEqual(JSON.parse(ok(f.run('search','prepared launch','--json'))),[]);
  // A later config default must not silently embed a query with a different model.
  embedConfig(f,{command:stub.command,model:'changed-default'});
  const result=f.run('search','--hybrid','prepared launch','--json','--max','1');
  const hits=JSON.parse(ok(result));assert.equal(result.stderr,'');assert.equal(hits.length,1);assert.equal(hits[0].code,'TEST-1-RULE');
  const last=readFileSync(stub.log,'utf8').trim().split('\n').map(JSON.parse).at(-1);
  assert.deepEqual(last,{model:'indexed-model',text:'prepared launch'});
  assert.deepEqual(JSON.parse(ok(f.run('search','--hybrid','prepared launch','--json','--max','0'))),[]);
});

test('default e5 model supplies query and passage prefixes without applying them to a model override',t=>{
  const f=fixture(t),stub=embeddingStub(f);embedConfig(f,{command:stub.command});
  ok(f.run('embed'));ok(f.run('search','--hybrid','prepared launch','--json'));
  const rows=readFileSync(stub.log,'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(rows[0].model,'intfloat/e5-base-v2');assert.ok(rows[0].text.startsWith('passage: Rule 1'));
  assert.equal(rows.at(-1).text,'query: prepared launch');
  ok(f.run('embed','--model','custom-unprefixed'));
  const saved=JSON.parse(readFileSync(join(f.dir,'index-embeddings.json')));
  assert.equal(saved.query_prefix,'');assert.equal(saved.passage_prefix,'');
  const result=f.run('search','--hybrid','prepared launch','--json');ok(result);assert.equal(result.stderr,'');
  assert.equal(JSON.parse(readFileSync(stub.log,'utf8').trim().split('\n').at(-1)).text,'prepared launch');
  // Legacy unprefixed indexes remain usable after a change of global default model.
  delete saved.query_prefix;delete saved.passage_prefix;
  writeFileSync(join(f.dir,'index-embeddings.json'),JSON.stringify(saved));
  const legacy=f.run('search','--hybrid','prepared launch','--json');ok(legacy);assert.equal(legacy.stderr,'');
});

test('configured passage prefix reaches every entry command and is saved with query prefix',t=>{
  const f=fixture(t),stub=embeddingStub(f);
  embedConfig(f,{command:stub.command,queryPrefix:'query: ',passagePrefix:'passage: '});
  ok(f.run('embed'));
  const saved=JSON.parse(readFileSync(join(f.dir,'index-embeddings.json')));
  assert.equal(saved.query_prefix,'query: ');assert.equal(saved.passage_prefix,'passage: ');
  const rows=readFileSync(stub.log,'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(rows.map(r=>r.text),f.entries.map(e=>'passage: '+[e.title,e.directive,e.applies_when,...e.tags].join('\n')));
});

test('configured query prefix reaches the hybrid command exactly once',t=>{
  const f=fixture(t),stub=embeddingStub(f);
  embedConfig(f,{command:stub.command,queryPrefix:'query: ',passagePrefix:'passage: '});
  ok(f.run('embed'));const result=f.run('search','--hybrid','prepared launch','--json');
  ok(result);assert.equal(result.stderr,'');
  assert.equal(JSON.parse(readFileSync(stub.log,'utf8').trim().split('\n').at(-1)).text,'query: prepared launch');
});

for(const key of ['query_prefix','passage_prefix'])test(`hybrid mismatched saved ${key} warns and falls back without invoking the provider`,t=>{
  const f=fixture(t),stub=embeddingStub(f);
  embedConfig(f,{command:stub.command,queryPrefix:'query: ',passagePrefix:'passage: '});ok(f.run('embed'));
  const file=join(f.dir,'index-embeddings.json'),saved=JSON.parse(readFileSync(file));
  saved[key]='wrong: ';writeFileSync(file,JSON.stringify(saved));rmSync(stub.log);
  const result=f.run('search','--hybrid','readiness','--json');
  assert.equal(ok(result),ok(f.run('search','readiness','--json')));
  assert.match(result.stderr,/prefix.*BM25/);assert.equal(result.stderr.trim().split('\n').length,1);
  assert.ok(!readdirSync(f.root).includes('embed-input.jsonl'));
});

test('legacy indexes without prefix metadata mean empty prefixes',t=>{
  const f=fixture(t),stub=embeddingStub(f);embedConfig(f,{command:stub.command,queryPrefix:'',passagePrefix:''});ok(f.run('embed'));
  const file=join(f.dir,'index-embeddings.json'),saved=JSON.parse(readFileSync(file));
  delete saved.query_prefix;delete saved.passage_prefix;writeFileSync(file,JSON.stringify(saved));
  const result=f.run('search','--hybrid','prepared launch','--json');ok(result);assert.equal(result.stderr,'');
  embedConfig(f,{command:stub.command,queryPrefix:'query: ',passagePrefix:''});
  assert.match(f.run('search','--hybrid','readiness','--json').stderr,/prefix.*BM25/);
});

for(const state of ['missing','stale','malformed'])test(`hybrid ${state} embeddings warn once and return BM25 without running a command`,t=>{
  const f=fixture(t),stub=embeddingStub(f);embedConfig(f,{command:stub.command});
  if(state!=='missing')ok(f.run('embed'));
  if(state==='stale')f.put({...f.entries[0],applies_when:'Changed applicability.'});
  if(state==='malformed')writeFileSync(join(f.dir,'index-embeddings.json'),'{bad');
  rmSync(stub.log,{force:true});
  const result=f.run('search','--hybrid','readiness','--json');
  assert.equal(ok(result),ok(f.run('search','readiness','--json')));
  assert.equal(result.stderr.trim().split('\n').length,1);assert.match(result.stderr,/BM25/);
  assert.ok(!readdirSync(f.root).includes('embed-input.jsonl'));
});

for(const [name,body] of [
  ['failure',`console.error('provider failed');process.exit(2);`],
  ['count',`console.log(JSON.stringify({vector:[1,0]}));`],
  ['dimension',`rows.forEach((r,i)=>console.log(JSON.stringify({vector:i?[1]:[1,0]})));`],
  ['zero',`rows.forEach(()=>console.log(JSON.stringify({vector:[0,0]})));`],
  ['nonfinite',`rows.forEach(()=>console.log('{"vector":[1e999,0]}'));`],
  ['bad JSON',`console.log('not JSON');`],
])test(`embed refuses ${name} output without replacing a good embeddings file`,t=>{
  const f=fixture(t),stub=embeddingStub(f);ok(f.run('embed','--command',stub.command));
  const file=join(f.dir,'index-embeddings.json'),before=readFileSync(file,'utf8');
  embeddingStub(f,body);const result=f.run('embed','--command',stub.command);
  assert.equal(result.status,1);assert.match(result.stderr,/embed/i);assert.equal(readFileSync(file,'utf8'),before);
});

test('embedding metadata cannot supply executable commands; a changed provider is refused',t=>{
  const f=fixture(t),stub=embeddingStub(f);embedConfig(f,{command:stub.command});ok(f.run('embed'));
  embedConfig(f,{command:'must-not-run-embedding-command'});
  const result=f.run('search','--hybrid','prepared launch');
  assert.equal(result.status,1);assert.match(result.stderr,/command.*changed|same.*command/i);
});

test('embed and hybrid refuse linked embedding metadata',t=>{
  const f=fixture(t),stub=embeddingStub(f);symlinkSync(join(f.root,'missing'),join(f.dir,'index-embeddings.json'));
  for(const args of [['embed','--command',stub.command],['search','--hybrid','readiness']]) {
    const result=f.run(...args);assert.equal(result.status,1);assert.match(result.stderr,/symlink|regular metadata/i);
  }
});

test('embedding config validates commands and models and resolves usable defaults',t=>{
  const f=fixture(t),cfg=JSON.parse(readFileSync(join(f.root,'.orbit/config.json')));
  const defaults=resolveConfig(cfg,f.root,f.home).designMap.embed;
  assert.equal(defaults.model,'intfloat/e5-base-v2');assert.match(defaults.command,/python3.*design_map_embed\.py/);
  for(const embed of [null,[],{model:''},{command:4},{command:'bad\0cmd'},{unknown:true},{queryPrefix:4},{passagePrefix:null},{queryPrefix:'bad\0prefix'}])assert.ok(validate({...cfg,designMap:{embed}}).length);
  assert.deepEqual(validate({...cfg,designMap:{embed:{model:'custom',command:'local-embed',queryPrefix:'',passagePrefix:'passage: '}}}),[]);
});

test('default adapter runs CPU inference offline in batches and emits only vector JSON lines',t=>{
  const f=fixture(t),pkg=join(f.root,'python-modules');mkdirSync(pkg);
  // Replace the heavyweight dependency, preserving the real adapter process and protocol.
  writeFileSync(join(pkg,'sentence_transformers.py'),`
import os
class Vector:
    def tolist(self): return [0.5, 0.5]
class SentenceTransformer:
    def __init__(self, name, **kwargs):
        assert name == 'local-fixture'
        assert kwargs == dict(device='cpu', local_files_only=True, trust_remote_code=False)
        assert os.environ['HF_HUB_OFFLINE'] == '1'
        assert os.environ['HF_HUB_DISABLE_TELEMETRY'] == '1'
        assert os.environ['TRANSFORMERS_OFFLINE'] == '1'
    def encode(self, texts, **kwargs):
        assert texts == ['first', 'second']
        assert kwargs['normalize_embeddings'] is True
        assert kwargs['show_progress_bar'] is False
        return [Vector() for text in texts]
`);
  const result=spawnExited('python3',[join(repo,'ops/design_map_embed.py')],{cwd:f.root,env:{...f.env,PYTHONPATH:pkg},encoding:'utf8',
    input:'{"model":"local-fixture","text":"first"}\n{"model":"local-fixture","text":"second"}\n'});
  assert.equal(ok(result),'{"vector": [0.5, 0.5]}\n{"vector": [0.5, 0.5]}');
});

test('embedding output budget accommodates fifty thousand ordinary 384-dimensional vectors',async()=>{
  const embeddings=await import('../ops/design_map_embeddings.mjs');
  const bytesPerVector=Buffer.byteLength(JSON.stringify({vector:Array(384).fill(-0.012345678901234567)})+'\n');
  assert.ok(embeddings.embeddingOutputLimit(50_000)>50_000*bytesPerVector);
});

// T-MVRLPWJVHSDS: a 16,253-entry map was sent in one call and timed out at the call's ten-minute limit.
test('embedding splits a large input into batches, each its own call, and keeps vectors in input order',async t=>{
  const embeddings=await import('../ops/design_map_embeddings.mjs'),root=makeProject({prefix:'orbit-embed-batch-'});
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const log=join(root,'calls.log'),stub=join(root,'stub.mjs');
  writeFileSync(stub,`import {readFileSync,appendFileSync} from 'node:fs';
const rows=readFileSync(0,'utf8').trim().split('\\n').map(JSON.parse);
appendFileSync(${JSON.stringify(log)},rows.length+'\\n');
for(const row of rows)console.log(JSON.stringify({vector:[Number(row.text.slice(1))+1,1]}));
`);
  const command=`'${process.execPath}' '${stub}'`,texts=['t0','t1','t2','t3','t4'];
  const vectors=embeddings.embedTexts(texts,{model:'fixture-model',command,cwd:root,batchSize:2});
  assert.deepEqual(readFileSync(log,'utf8').trim().split('\n').map(Number),[2,2,1],'three calls of at most two texts');
  assert.deepEqual(vectors.map(v=>v[0]),[1,2,3,4,5],'vectors stay in input order across batches');
  assert.ok(embeddings.EMBED_BATCH>=256&&embeddings.EMBED_BATCH<=4096,'the default batch keeps each call well inside its timeout');
});

// Synthetic RFCs exercise the wire format without ingesting an operator corpus.
const rfcText = `Network Working Group                                      A. Example
Request for Comments: 9991                                  October 2026
Updates: 9990, 9988
         9987
Obsoletes: 9989
Category: Standards Track

                    Fixture Transport

Table of Contents
   1. Overview ............................................. 2
   2. Requirements ......................................... 2
   2.1. Delivery ........................................... 3

1. Overview

   This fixture defines transport behavior.

2. Requirements

   Peers MUST validate tokens.
   Peers MUST NOT reuse expired tokens.
   Peers SHOULD cache acknowledgements.
   Peers SHOULD NOT retry forever.
   Peers MAY send probes.

Example                       Standards Track                   [Page 1]
\f
RFC 9991                     Fixture Transport               October 2026

2.1. Delivery

   The sender queues a frame, sends it, and awaits acknowledgement.

3. References

   [1] A fictional reference.
`;
function rfcFixture(t) {
  const f=pipelineFixture(t);writeFileSync(join(f.sources,'rfc9991.txt'),rfcText);
  const units=[['MUST','rule',21,'validate-tokens','Peers MUST validate tokens.'],
    ['MUST NOT','rule',22,'expired-tokens','Peers MUST NOT reuse expired tokens.'],
    ['SHOULD','heuristic',23,'cache-acks','Peers SHOULD cache acknowledgements.'],
    ['SHOULD NOT','heuristic',24,'bound-retries','Peers SHOULD NOT retry forever.'],
    ['MAY','heuristic',25,'send-probes','Peers MAY send probes.']].map(([requirement,kind,line,slug,directive])=>
      ({...f.unit,requirement,kind,lines:[line,line],slug,directive,section:'Requirements'}));
  const reply=join(f.root,'rfc-reply.json');writeFileSync(reply,JSON.stringify({units,skipped:''}));
  writeFileSync(join(f.bin,'claude'),`#!${process.execPath}\nimport fs from 'node:fs';let prompt='';for await(const c of process.stdin)prompt+=c;
fs.appendFileSync(${JSON.stringify(f.prompts)},JSON.stringify({prompt,args:process.argv.slice(2)})+'\\n');
console.log(JSON.stringify({structured_output:JSON.parse(fs.readFileSync(${JSON.stringify(reply)},'utf8')),total_cost_usd:0.01}));\n`,{mode:0o755});
  return {...f,units,reply};
}

test('RFC segmentation uses numbered body sections, ignores contents and page headers, and retains header relationships',async t=>{
  const f=rfcFixture(t),{segmentRfcLibrary}=await import('../ops/design_map_rfc.mjs');
  const data=segmentRfcLibrary(f.sources),b=data.books[0];
  assert.equal(data.class,'rfc');assert.equal(b.rfc,9991);
  assert.deepEqual(b.updates,[9990,9988,9987]);assert.deepEqual(b.obsoletes,[9989]);
  assert.deepEqual(b.segments.map(s=>[s.prefix,s.section,s.section_title,s.start,s.end]),[
    ['RFC9991-1','1','Overview',15,18],['RFC9991-2','2','Requirements',19,30],
    ['RFC9991-2.1','2.1','Delivery',31,34],['RFC9991-3','3','References',35,38]]);
  writeFileSync(join(f.sources,'duplicate.txt'),rfcText);assert.throws(()=>segmentRfcLibrary(f.sources),/duplicate RFC/);
});

test('RFC CLI selects its schema and prompt, preserves strengths, generates stable codes and source citations',t=>{
  const f=rfcFixture(t);
  ok(f.run('distill','--class','rfc',f.sources,'--raw',f.raw,'--only','RFC9991-2'));
  const raw=JSON.parse(readFileSync(join(f.raw,'RFC9991/RFC9991-2.json')));
  assert.equal(raw.error,null);assert.equal(raw.units.length,5);
  assert.deepEqual(raw.units.map(u=>u.kind),['rule','rule','heuristic','heuristic','heuristic']);
  assert.deepEqual(raw.units.map(u=>u.directive),f.units.map(u=>u.directive));
  assert.equal(raw.units[0].code,'RFC9991-2-VALIDATE_TOKENS');
  assert.deepEqual(raw.units[0].citation,{class:'rfc',rfc:9991,book:'RFC9991',file:'rfc9991.txt',chapter:'2 Requirements',section:'2',section_title:'Requirements',lines:[21,21],segment:[19,30],prefix:'RFC9991-2',updates:[9990,9988,9987],obsoletes:[9989]});
  const sent=JSON.parse(readFileSync(f.prompts,'utf8').trim()),schema=JSON.parse(sent.args[sent.args.indexOf('--json-schema')+1]);
  assert.ok(schema.properties.units.items.required.includes('requirement'));
  assert.match(sent.prompt,/one unit per normative clause/i);assert.match(sent.prompt,/MUST NOT/);
  assert.match(sent.prompt,/21\|    Peers MUST validate tokens/);assert.doesNotMatch(sent.prompt,/\[Page 1\]|RFC 9991 {2,}/);
  ok(f.run('distill','--class','rfc',f.sources,'--raw',f.raw,'--only','RFC9991-2'));
  assert.equal(readFileSync(f.prompts,'utf8').trim().split('\n').length,1);
  assert.equal(f.run('distill','--class','unknown',f.sources,'--raw',f.raw).status,1);
});

test('RFC validation rejects downgraded strength, wrong kinds, negation changes and invented requirements',async t=>{
  const f=rfcFixture(t),{rfcUnitFaults}=await import('../ops/design_map_rfc.mjs');
  for(const patch of [{directive:'Validate tokens.'},{kind:'heuristic'},{requirement:'MUST NOT',directive:'Peers MUST NOT validate tokens.'},{requirement:'MAY',kind:'heuristic',directive:'Peers MAY validate tokens.'}]) {
    assert.ok(rfcUnitFaults({...f.units[0],...patch},rfcText.split('\n')).length,JSON.stringify(patch));
  }
  for(const unit of f.units)assert.deepEqual(rfcUnitFaults(unit,rfcText.split('\n')),[]);
});

test('RFC procedures retain nested section codes and empty sections resume without repeated model turns',t=>{
  const f=rfcFixture(t);
  writeFileSync(f.reply,JSON.stringify({units:[{...f.unit,kind:'mechanism',requirement:'PROCEDURE',slug:'send-frame',directive:'Queue a frame, send it, and await acknowledgement.',lines:[33,33],section:'Delivery'}],skipped:''}));
  ok(f.run('distill','--class','rfc',f.sources,'--raw',f.raw,'--only','RFC9991-2.1'));
  const u=JSON.parse(readFileSync(join(f.raw,'RFC9991/RFC9991-2.1.json'))).units[0];assert.equal(u.code,'RFC9991-2.1-SEND_FRAME');
  const out=join(f.root,'rfc-map');ok(f.run('merge','--raw',f.raw,'--out',out,'--sources',f.sources,'--mixed-models'));
  ok(f.run('lint','--dir',out,'--sources',f.sources));
  writeFileSync(f.reply,JSON.stringify({units:[],skipped:'Informative introduction only.'}));
  ok(f.run('distill','--class','rfc',f.sources,'--raw',f.raw,'--only','RFC9991-1'));
  ok(f.run('distill','--class','rfc',f.sources,'--raw',f.raw,'--only','RFC9991-1'));
  assert.equal(readFileSync(f.prompts,'utf8').trim().split('\n').length,2);
});

for(const relation of ['updates','obsoletes'])test(`RFC merge retains ${relation} as temporal positions, including dissimilar topics and missing older sources`,t=>{
  const f=rfcFixture(t);ok(f.run('distill','--class','rfc',f.sources,'--raw',f.raw,'--only','RFC9991-2'));
  const path=join(f.raw,'RFC9991/RFC9991-2.json'),data=JSON.parse(readFileSync(path));
  data.units=[data.units[0]];data.units[0].citation.updates=relation==='updates'?[9990]:[];data.units[0].citation.obsoletes=relation==='obsoletes'?[9990]:[];
  writeFileSync(path,JSON.stringify(data));
  // Blank header fields retain source line numbering.
  const noRelations=rfcText.replace('Updates: 9990, 9988\n         9987\nObsoletes: 9989','\n\n');
  writeFileSync(join(f.sources,'rfc9990.txt'),noRelations.replaceAll('9991','9990'));
  writeFileSync(join(f.sources,'rfc9991.txt'),noRelations.replace('\n\n\n\nCategory:',`\n${relation==='updates'?'Updates':'Obsoletes'}: 9990\n\n\nCategory:`));
  mkdirSync(join(f.raw,'RFC9990'));
  const old={...data.units[0],code:'RFC9990-2-LEGACY_TOKEN',title:relation==='updates'?data.units[0].title:'Legacy authentication',slug:relation==='updates'?data.units[0].slug:'legacy-authentication',tags:relation==='updates'?data.units[0].tags:['legacy'],citation:{...data.units[0].citation,rfc:9990,book:'RFC9990',file:'rfc9990.txt',prefix:'RFC9990-2',updates:[],obsoletes:[]}};
  writeFileSync(join(f.raw,'RFC9990/RFC9990-2.json'),JSON.stringify({...data,book:'RFC9990',prefix:'RFC9990-2',units:[old]}));
  const out=join(f.root,'temporal-map');ok(f.run('merge','--raw',f.raw,'--out',out,'--sources',f.sources,'--mixed-models'));
  const entries=JSON.parse(readFileSync(join(out,'index.json')));assert.equal(entries.length,2);
  const matrix=readFileSync(join(out,'trade-offs/concurrency.md'),'utf8');
  assert.match(matrix,new RegExp(`RFC 9991 ${relation} RFC 9990`));assert.match(matrix,/Earlier position.*MUST/);assert.match(matrix,/Newer position.*MUST/);
  assert.match(matrix,/RFC9990-2-LEGACY_TOKEN/);assert.match(matrix,/RFC9991-2-VALIDATE_TOKENS/);
  assert.equal(readFileSync(f.prompts,'utf8').trim().split('\n').length,1);
  rmSync(join(f.raw,'RFC9990'),{recursive:true});ok(f.run('merge','--raw',f.raw,'--out',out,'--sources',f.sources,'--mixed-models'));
  assert.match(readFileSync(join(out,'trade-offs/concurrency.md'),'utf8'),/RFC 9990.*not ingested/);
});

test('RFC publication refuses fabricated section titles, RFC identities and header relationships before spending',t=>{
  const f=rfcFixture(t);ok(f.run('distill','--class','rfc',f.sources,'--raw',f.raw,'--only','RFC9991-2'));
  const path=join(f.raw,'RFC9991/RFC9991-2.json'),data=JSON.parse(readFileSync(path)),original=structuredClone(data);
  for(const patch of [{rfc:9992},{section:'3'},{section_title:'Fabricated title'},{updates:[9999]},{obsoletes:[]}]) {
    const changed=structuredClone(original);Object.assign(changed.units[0].citation,patch);writeFileSync(path,JSON.stringify(changed));
    const r=f.run('merge','--raw',f.raw,'--out',join(f.root,'invalid-map'),'--sources',f.sources,'--mixed-models','--strict');
    assert.equal(r.status,1,JSON.stringify(patch));assert.match(r.stderr,/RFC citation/);
  }
});

test('RFC source validation permits a literal normative directive but still rejects copied rationale',t=>{
  const f=rfcFixture(t),phrase='Peers MUST validate every token before accepting any frame that could change shared state.';
  writeFileSync(join(f.sources,'rfc9991.txt'),rfcText.replace('Peers MUST validate tokens.',phrase));
  writeFileSync(f.reply,JSON.stringify({units:[{...f.units[0],directive:phrase}],skipped:''}));
  ok(f.run('distill','--class','rfc',f.sources,'--raw',f.raw,'--only','RFC9991-2'));
  const out=join(f.root,'quote-map');ok(f.run('merge','--raw',f.raw,'--out',out,'--sources',f.sources,'--mixed-models'));
  const path=join(f.raw,'RFC9991/RFC9991-2.json'),raw=JSON.parse(readFileSync(path));raw.units[0].rationale=phrase;writeFileSync(path,JSON.stringify(raw));
  const r=f.run('merge','--raw',f.raw,'--out',out,'--sources',f.sources,'--mixed-models');assert.equal(r.status,1);assert.match(r.stderr,/quotation in rationale/);
});

test('RFC wrapped header lists ignore right-column authors without losing continued RFC numbers',async()=>{
  const {segmentRfcText}=await import('../ops/design_map_rfc.mjs');
  const text=`Internet Engineering Task Force (IETF)                       A. Example
Request for Comments: 9991
Updates: 9990, 9988,                                           B. Editor
         9987, 9986                                          Example Org
Obsoletes: 9985,                                               C. Writer
           9984, 9983                                         March 2026
Category: Standards Track

1. Requirements

   Peers MUST validate tokens.
`;
  const b=segmentRfcText(text,'fixture.txt');
  assert.deepEqual(b.updates,[9990,9988,9987,9986]);assert.deepEqual(b.obsoletes,[9985,9984,9983]);
});

test('RFC appendix starts retain their own identities instead of borrowing numbered citations',async()=>{
  const {segmentRfcText}=await import('../ops/design_map_rfc.mjs');
  for(const heading of ['Appendix A. Additional Requirements','A. Additional Requirements','Appendix A: Additional Requirements','Appendix A Additional Requirements']) {
    const b=segmentRfcText(`Request for Comments: 9991\n\n1. Requirements\n\n   Peers MUST validate tokens.\n\n${heading}\n\n   Peers MUST send probes.\n`,'fixture.txt');
    assert.deepEqual(b.segments.map(s=>[s.section,s.section_title,s.prefix,s.start,s.end]),[
      ['1','Requirements','RFC9991-1',3,6],['A','Additional Requirements','RFC9991-A',7,10]]);
    assert.deepEqual(b.excluded,[]);
  }
});

test('RFC strength validation preserves NOT across page furniture exactly as extraction does',async t=>{
  const f=rfcFixture(t),{rfcUnitFaults}=await import('../ops/design_map_rfc.mjs');
  const lines=['Peers MUST','Example   Standards Track   [Page 1]','\f','RFC 9991      Fixture Transport      October 2026','NOT reuse expired tokens.'];
  const u={...f.units[1],lines:[1,5]};assert.deepEqual(rfcUnitFaults(u,lines),[]);
  assert.ok(rfcUnitFaults({...u,requirement:'MUST',directive:'Peers MUST reuse expired tokens.'},lines).length);
});

const appendixText = `Request for Comments: 9991

1. Requirements

   Peers MUST validate tokens.

Appendix A. Extra requirements

   Peers MUST NOT reuse expired tokens.
   Peers SHOULD cache acknowledgements.
   Peers MAY send probes.

A. Example                    Standards Track                   [Page 1]
\f
RFC 9991                     Fixture Transport               October 2026

A.1. Delivery

   The sender queues a frame, sends it, and awaits acknowledgement.

A.1.1 Retransmission

   Peers MUST bound retransmissions.

B. Optional probes

   Peers MAY send probes.
`;

test('RFC nested appendix headings retain titles and original ranges across page furniture',async()=>{
  const {segmentRfcText}=await import('../ops/design_map_rfc.mjs');
  const b=segmentRfcText(appendixText.replaceAll('\n','\r\n'),'fixture.txt');
  assert.deepEqual(b.segments.map(s=>[s.section,s.section_title,s.chapter,s.start,s.end]),[
    ['1','Requirements','1 Requirements',3,6],['A','Extra requirements','A Extra requirements',7,16],
    ['A.1','Delivery','A.1 Delivery',17,20],['A.1.1','Retransmission','A.1.1 Retransmission',21,24],
    ['B','Optional probes','B Optional probes',25,28]]);
});

test('RFC appendix contents entries never start or end body sections',async()=>{
  const {segmentRfcText}=await import('../ops/design_map_rfc.mjs');
  const text=`Request for Comments: 9991

Table of Contents
1. Requirements ............................................. 2
Appendix A. Extra requirements ............................... 3
A.1. Delivery ............................................... 3
   B. Optional probes

1. Requirements

   Peers MUST validate tokens.

Appendix A. Extra requirements

   Peers SHOULD cache acknowledgements.

A.1 Delivery

   Peers MAY send probes.
`;
  const b=segmentRfcText(text,'fixture.txt');
  assert.deepEqual(b.segments.map(s=>[s.section,s.start,s.end]),[['1',9,12],['A',13,16],['A.1',17,20]]);
});

test('RFC duplicate appendix identities are refused across heading spellings',async()=>{
  const {segmentRfcText}=await import('../ops/design_map_rfc.mjs');
  for(const heading of ['A. Repeated appendix','A.1 Repeated subsection']) {
    assert.throws(()=>segmentRfcText(appendixText+'\n'+heading+'\n','fixture.txt'),/repeated section A/);
  }
});

test('RFC appendix distill, merge and lint preserve strengths, codes and exact source citations',t=>{
  const f=rfcFixture(t);writeFileSync(join(f.sources,'rfc9991.txt'),appendixText);
  const manifest=join(f.root,'segments.json');
  ok(f.run('segment','--class','rfc',f.sources,'--out',manifest));
  const cases=[
    ['1','Requirements',[3,6],[['MUST','rule',5,'validate-tokens','Peers MUST validate tokens.']]],
    ['A','Extra requirements',[7,16],[
      ['MUST NOT','rule',9,'expired-tokens','Peers MUST NOT reuse expired tokens.'],
      ['SHOULD','heuristic',10,'cache-acks','Peers SHOULD cache acknowledgements.'],
      ['MAY','heuristic',11,'send-probes','Peers MAY send probes.']]],
    ['A.1','Delivery',[17,20],[['PROCEDURE','mechanism',19,'send-frame','Queue a frame, send it, and await acknowledgement.']]],
    ['A.1.1','Retransmission',[21,24],[['MUST','rule',23,'bound-retries','Peers MUST bound retransmissions.']]],
    ['B','Optional probes',[25,28],[['MAY','heuristic',27,'send-probes','Peers MAY send probes.']]],
  ];
  const expected=[];
  for(const [section,title,range,clauses] of cases) {
    const units=clauses.map(([requirement,kind,line,slug,directive])=>({...f.unit,requirement,kind,lines:[line,line],slug,directive,section:title}));
    writeFileSync(f.reply,JSON.stringify({units,skipped:''}));
    // Exercise both direct RFC intake and the persisted-manifest prefix validator.
    const input=section==='A.1'? [manifest]:['--class','rfc',f.sources];
    const result=f.run('distill',...input,'--raw',f.raw,'--only',`RFC9991-${section}`);ok(result);
    assert.doesNotMatch(result.stderr,/excluded/);
    const raw=JSON.parse(readFileSync(join(f.raw,`RFC9991/RFC9991-${section}.json`)));
    assert.equal(raw.error,null);assert.deepEqual(raw.range,range);assert.equal(raw.units.length,units.length);
    for(const [i,u] of raw.units.entries()) {
      assert.equal(u.requirement,units[i].requirement);assert.equal(u.kind,units[i].kind);assert.equal(u.directive,units[i].directive);
      assert.deepEqual(u.citation,{class:'rfc',rfc:9991,book:'RFC9991',file:'rfc9991.txt',chapter:`${section} ${title}`,
        section,section_title:title,lines:units[i].lines,segment:range,prefix:`RFC9991-${section}`,updates:[],obsoletes:[]});
      expected.push(u);
    }
  }
  assert.deepEqual(expected.map(u=>u.code),['RFC9991-1-VALIDATE_TOKENS','RFC9991-A-EXPIRED_TOKENS','RFC9991-A-CACHE_ACKS',
    'RFC9991-A-SEND_PROBES','RFC9991-A.1-SEND_FRAME','RFC9991-A.1.1-BOUND_RETRIES','RFC9991-B-SEND_PROBES']);
  const prompts=readFileSync(f.prompts,'utf8').trim().split('\n').map(line=>JSON.parse(line).prompt);
  assert.match(prompts[1],/9\|    Peers MUST NOT/);assert.doesNotMatch(prompts[1],/\[Page 1\]|RFC 9991 {2,}/);
  const out=join(f.root,'appendix-map');ok(f.run('merge','--raw',f.raw,'--out',out,'--sources',f.sources,'--mixed-models'));
  ok(f.run('lint','--dir',out,'--sources',f.sources));
  const published=JSON.parse(ok(f.run('list','--dir',out,'--json')));
  assert.equal(published.length,expected.length);
  for(const u of expected) {
    const e=published.find(e=>e.code===u.code);assert.ok(e,u.code);
    assert.equal(e.requirement,u.requirement);assert.equal(e.kind,u.kind);assert.equal(e.directive,u.directive);
    assert.deepEqual(e.citations,[u.citation]);
  }

  // Publication and source lint must still reject weakened or forged appendix units.
  const path=join(f.raw,'RFC9991/RFC9991-A.json'),original=JSON.parse(readFileSync(path));
  const entry=published.find(e=>e.code==='RFC9991-A-EXPIRED_TOKENS');
  for(const patch of [
    {directive:'Peers MUST reuse expired tokens.'},
    {requirement:'MAY',kind:'heuristic',directive:'Peers MAY reuse expired tokens.',lines:[9,9]},
    {kind:'heuristic'},
    {citation:{...original.units[0].citation,section_title:'Invented title',chapter:'A Invented title'}},
    {citation:{...original.units[0].citation,lines:[5,5]}},
    {citation:{...original.units[0].citation,segment:[7,28]}},
  ]) {
    const changed=structuredClone(original);Object.assign(changed.units[0],patch);writeFileSync(path,JSON.stringify(changed));
    // The raw envelope is authoritative for the segment range during merge.
    if(patch.citation?.segment) {changed.range=patch.citation.segment;writeFileSync(path,JSON.stringify(changed));}
    const merged=f.run('merge','--raw',f.raw,'--out',out,'--sources',f.sources,'--mixed-models','--strict');
    assert.equal(merged.status,1,JSON.stringify(patch));assert.match(merged.stderr,/RFC|citation/);
    const altered={...entry,...patch,citations:[patch.citation??entry.citations[0]]};delete altered.citation;
    writeFileSync(join(out,entry.path),'---\n'+stringify(altered)+'---\n');
    const lint=f.run('lint','--dir',out,'--sources',f.sources);assert.equal(lint.status,1,JSON.stringify(patch));
    assert.match(lint.stderr,/RFC|citation/);
    writeFileSync(join(out,entry.path),'---\n'+stringify(entry)+'---\n');
  }
});

async function rfcDistillFixture(t,replies) {
  const f=rfcFixture(t),{runDistill}=await import('../ops/design_map_distill.mjs'),{segmentRfcLibrary}=await import('../ops/design_map_rfc.mjs');
  const data=segmentRfcLibrary(f.sources),calls=[];
  const deps={report:()=>{},headroom:async()=>({readings:{claude:{windows:[{label:'7d',pct:10},{label:'5h',pct:10}]}}}),
    invoke:async options=>{
      calls.push(options);assert.ok(replies.length,'unexpected extra provider turn');
      const reply=replies.shift();return reply===null?{code:0,stdout:'null'}:{code:0,stdout:JSON.stringify({structured_output:reply,total_cost_usd:0.1,usage:{input_tokens:10,output_tokens:5}})};
    }};
  return {...f,calls,replies,distill:(options={})=>runDistill(data,{raw:f.raw,only:['RFC9991-2'],parallel:1,cap:10,...options},deps),
    read:()=>JSON.parse(readFileSync(join(f.raw,'RFC9991/RFC9991-2.json')))};
}

for(const [patch,message] of [
  [{directive:'Validate tokens.'},'RFC directive must preserve requirement strength and negation'],
  [{kind:'heuristic'},'RFC kind does not match requirement'],
  [{lines:[25,25]},'RFC requirement missing from cited lines'],
])test(`RFC repair sends the unit and ${message}, then accepts the checked correction`,async t=>{
  const f=await rfcDistillFixture(t,[]),bad={...f.units[0],...patch};
  f.replies.push({units:[bad],skipped:''},{units:[f.units[0]],skipped:''});
  await f.distill();const raw=f.read();
  assert.equal(f.calls.length,2);assert.equal(raw.error,null);assert.equal(raw.units.length,1);
  assert.equal(raw.units[0].directive,'Peers MUST validate tokens.');assert.deepEqual(raw.dropped,[]);
  const repair=f.calls[1];assert.equal(repair.model,f.calls[0].model);assert.deepEqual(repair.schema,f.calls[0].schema);
  assert.match(repair.prompt,/repair turn/i);assert.ok(repair.prompt.includes(message));assert.ok(repair.prompt.includes(JSON.stringify(bad)));
  assert.match(repair.prompt,/21\|    Peers MUST validate tokens/);assert.match(repair.prompt,/RFC9991-2-VALIDATE_TOKENS/);
  assert.equal(raw.cost_usd,0.2);assert.deepEqual(raw.usage,{input_tokens:20,output_tokens:10});assert.equal(raw.attempts.length,2);
});

test('RFC repair can split a mixed-strength clause while retaining initially valid units',async t=>{
  const f=await rfcDistillFixture(t,[]),combined={...f.units[0],lines:[21,22],directive:'Peers MUST validate tokens and MUST NOT reuse expired tokens.'};
  f.replies.push({units:[combined,f.units[4]],skipped:''},{units:f.units.slice(0,2),skipped:''});
  await f.distill();const raw=f.read();
  assert.equal(raw.error,null);assert.deepEqual(raw.units.map(u=>u.requirement),['MAY','MUST','MUST NOT']);
  assert.deepEqual(raw.dropped,[]);assert.equal(new Set(raw.units.map(u=>u.code)).size,3);
});

test('RFC second validation failure drops only bad units and never retries a partially kept section',async t=>{
  const f=await rfcDistillFixture(t,[]),bad={...f.units[1],directive:'Peers MUST reuse expired tokens.'};
  f.replies.push({units:[f.units[0],bad],skipped:''},{units:[bad],skipped:''});
  await f.distill();const raw=f.read();
  assert.equal(f.calls.length,2);assert.equal(raw.error,null);assert.equal(raw.units.length,1);
  assert.deepEqual(raw.dropped,[{code:'RFC9991-2-EXPIRED_TOKENS',messages:['RFC directive must preserve requirement strength and negation']}]);
  await f.distill();assert.equal(f.calls.length,2);
});

test('RFC all-failed repair is refused and a rerun retries it',async t=>{
  const f=await rfcDistillFixture(t,[]),bad={...f.units[0],kind:'heuristic'};
  f.replies.push({units:[bad],skipped:''},{units:[bad],skipped:''});
  await f.distill();assert.equal(f.calls.length,2);assert.match(f.read().error,/RFC kind/);assert.equal(f.read().skip,undefined);
  assert.equal(f.read().units.length,0);assert.equal(f.read().dropped.length,1);
  f.replies.push({units:[f.units[0]],skipped:''});await f.distill();
  assert.equal(f.read().error,null);assert.equal(f.read().units.length,1);assert.equal(f.calls.length,3);
});

for(const reply of [{units:[],skipped:'No correction'}, {units:[{slug:'broken'}],skipped:''}, {wrong:'shape'}])
  test(`RFC unusable repair preserves valid originals and records omitted failures: ${JSON.stringify(reply)}`,async t=>{
    const f=await rfcDistillFixture(t,[]),bad={...f.units[1],kind:'heuristic'};
    f.replies.push({units:[f.units[0],bad],skipped:''},reply);
    await f.distill();assert.equal(f.calls.length,2);assert.equal(f.read().units.length,1);assert.equal(f.read().error,null);
    assert.ok(f.read().dropped.some(d=>d.code==='RFC9991-2-EXPIRED_TOKENS'&&d.messages.includes('RFC kind does not match requirement')));
  });

test('RFC repair cost stops queued sections and cumulative reruns at the cap',async t=>{
  const f=await rfcDistillFixture(t,[]),bad={...f.units[0],kind:'heuristic'};
  f.replies.push({units:[bad],skipped:''},{units:[f.units[0]],skipped:''});
  const options={only:['RFC9991-2','RFC9991-2.1'],cap:0.2};
  const result=await f.distill(options);assert.equal(result.spent,0.2);assert.equal(result.stop,'cap reached');assert.equal(f.calls.length,2);
  const log=readFileSync(join(f.raw,'log.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(log.reduce((sum,row)=>sum+row.cost_usd,0),0.2);
  await f.distill(options);assert.equal(f.calls.length,2);
});

test('RFC initial cost reaching the cap suppresses repair but keeps passing units',async t=>{
  const f=await rfcDistillFixture(t,[]),bad={...f.units[1],kind:'heuristic'};
  f.replies.push({units:[f.units[0],bad],skipped:''});
  const result=await f.distill({cap:0.1});assert.equal(result.stop,'cap reached');assert.equal(f.calls.length,1);
  assert.equal(f.read().units.length,1);assert.equal(f.read().error,null);assert.equal(f.read().dropped[0].code,'RFC9991-2-EXPIRED_TOKENS');
});

test('RFC CLI partial keep records drops and resumes without provider spending',t=>{
  const f=rfcFixture(t);writeFileSync(f.reply,JSON.stringify({units:[f.units[0],{...f.units[1],kind:'heuristic'}],skipped:''}));
  const args=['distill','--class','rfc',f.sources,'--raw',f.raw,'--only','RFC9991-2'];
  assert.match(ok(f.run(...args)),/1 units/);
  const raw=JSON.parse(readFileSync(join(f.raw,'RFC9991/RFC9991-2.json')));
  assert.equal(raw.error,null);assert.equal(raw.units.length,1);assert.equal(raw.dropped[0].code,'RFC9991-2-EXPIRED_TOKENS');
  ok(f.run(...args));assert.equal(readFileSync(f.prompts,'utf8').trim().split('\n').length,2);
});

test('RFC reply validation keeps valid siblings and reports every per-unit fault without weakening citation checks',async t=>{
  const f=rfcFixture(t),{validateRfcReply}=await import('../ops/design_map_distill.mjs');
  const segment={class:'rfc',book:'RFC9991',rfc:9991,prefix:'RFC9991-2',file:'rfc9991.txt',chapter:'2 Requirements',section:'2',section_title:'Requirements',start:19,end:30,updates:[],obsoletes:[]};
  const checked=validateRfcReply({units:[f.units[0],{...f.units[1],kind:'heuristic',directive:'Peers MUST reuse expired tokens.',lines:[25,25]},
    {...f.units[2],lines:[1,99]},{...f.units[3],lines:null}],skipped:''},segment,rfcText.split('\n'));
  assert.equal(checked.error,null);assert.deepEqual(checked.units.map(u=>u.code),['RFC9991-2-VALIDATE_TOKENS']);
  assert.deepEqual(checked.failed[0].messages,['RFC kind does not match requirement','RFC directive must preserve requirement strength and negation','RFC requirement missing from cited lines']);
  assert.ok(checked.failed[1].messages.includes('citation outside segment'));
  assert.ok(checked.failed[2].messages.some(message=>message.includes('array required')));
});

for(const patch of [{kind:'heuristic'},{lines:[25,25]}])test(`RFC repair rechecks ${JSON.stringify(patch)} before keeping a correction`,async t=>{
  const f=await rfcDistillFixture(t,[]);
  f.replies.push({units:[{...f.units[0],directive:'Validate tokens.'}],skipped:''},{units:[{...f.units[0],...patch}],skipped:''});
  await f.distill();assert.equal(f.calls.length,2);assert.equal(f.read().units.length,0);assert.ok(f.read().error);
  assert.equal(f.read().dropped[0].code,'RFC9991-2-VALIDATE_TOKENS');
});

test('RFC empty repair cannot turn a refused section into a completed skip',async t=>{
  const f=await rfcDistillFixture(t,[]);
  f.replies.push({units:[{...f.units[0],directive:'Validate tokens.'}],skipped:''},{units:[],skipped:'Nothing found'});
  await f.distill();assert.ok(f.read().error);assert.equal(f.read().skip,undefined);
  f.replies.push({units:[f.units[0]],skipped:''});await f.distill();assert.equal(f.read().units.length,1);
});

test('RFC repair retains the code assigned to a failed unit whose slug collides with a passing sibling',async t=>{
  const f=await rfcDistillFixture(t,[]),correction={...f.units[1],slug:f.units[0].slug};
  f.replies.push({units:[f.units[0],{...correction,kind:'heuristic'}],skipped:''},{units:[correction],skipped:''});
  await f.distill();const raw=f.read();
  assert.deepEqual(raw.units.map(u=>u.code),['RFC9991-2-VALIDATE_TOKENS','RFC9991-2-VALIDATE_TOKENS_2']);
  assert.deepEqual(raw.units.map(u=>u.requirement),['MUST','MUST NOT']);assert.deepEqual(raw.dropped,[]);
});

test('RFC repair assigns a fresh code to an additional split clause whose slug collides with a kept unit',async t=>{
  const f=await rfcDistillFixture(t,[]);
  f.replies.push({units:[f.units[0],{...f.units[1],directive:'Peers MUST NOT reuse expired tokens and MAY send probes.'}],skipped:''},
    {units:[f.units[1],{...f.units[4],slug:f.units[0].slug}],skipped:''});
  await f.distill();const raw=f.read();
  assert.equal(raw.units.length,3);assert.equal(new Set(raw.units.map(u=>u.code)).size,3);
  assert.equal(raw.units[2].code,'RFC9991-2-VALIDATE_TOKENS_2');assert.equal(raw.units[2].requirement,'MAY');
});

test('RFC null provider envelope during repair preserves valid originals and keeps total spend unknown',async t=>{
  const f=await rfcDistillFixture(t,[]);
  f.replies.push({units:[f.units[0],{...f.units[1],kind:'heuristic'}],skipped:''},null);
  const result=await f.distill();assert.equal(result.spent,null);assert.equal(result.stop,'cap reached');assert.equal(f.calls.length,2);
  assert.equal(f.read().units.length,1);assert.equal(f.read().error,null);assert.ok(f.read().repair.error);
  assert.equal(JSON.parse(readFileSync(join(f.raw,'log.jsonl'),'utf8')).cost_usd,null);
});

test('RFC repair ignores repeated accepted units before matching colliding failed identities',async t=>{
  const f=await rfcDistillFixture(t,[]),correction={...f.units[1],slug:f.units[0].slug};
  f.replies.push({units:[f.units[0],{...correction,kind:'heuristic'}],skipped:''},{units:[f.units[0],correction],skipped:''});
  await f.distill();const raw=f.read();
  assert.deepEqual(raw.units.map(u=>u.code),['RFC9991-2-VALIDATE_TOKENS','RFC9991-2-VALIDATE_TOKENS_2']);
  assert.deepEqual(raw.dropped,[]);
});

for(const corruption of ['truncated','length','checksum','dimension','codes','linked'])test(`binary embeddings refuse ${corruption} and fall back once`,t=>{
  const f=fixture(t),stub=embeddingStub(f);embedConfig(f,{command:stub.command});ok(f.run('embed'));
  const metaFile=join(f.dir,'index-embeddings.json'),meta=JSON.parse(readFileSync(metaFile));
  assert.equal(meta.version,2);
  const file=join(f.dir,'index-vectors.f32'),bytes=readFileSync(file);
  if(corruption==='truncated')writeFileSync(file,bytes.subarray(0,bytes.length-4));
  if(corruption==='checksum'){bytes[0]^=1;writeFileSync(file,bytes);}
  if(corruption==='length')meta.byte_length+=4;
  if(corruption==='dimension')meta.dimension++;
  if(corruption==='codes')meta.codes.reverse();
  if(corruption==='linked'){rmSync(file);symlinkSync(stub.log,file);}
  writeFileSync(metaFile,JSON.stringify(meta));rmSync(stub.log,{force:true});
  const result=f.run('search','--hybrid','readiness','--json');
  assert.equal(ok(result),ok(f.run('search','readiness','--json')));
  assert.equal(result.stderr.trim().split('\n').length,1);assert.match(result.stderr,/BM25/);
});

function streamingStub(f) {
  const file=join(f.root,'stream.mjs'),log=join(f.root,'starts');
  writeFileSync(file,`import {appendFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
appendFileSync(${JSON.stringify(log)},process.pid+'\\n');
for await(const line of createInterface({input:process.stdin})) {
 const row=JSON.parse(line);
 console.log(JSON.stringify({vector:/prepared|launch|readiness/i.test(row.text)?[3,0]:[0,2]}));
}`);
  return {command:`${shQuote(process.execPath)} ${shQuote(file)}`,log};
}

test('resident search reuses loaded vectors and one child, restarts a killed child, and closes',async t=>{
  const f=fixture(t),stub=streamingStub(f);embedConfig(f,{command:stub.command});ok(f.run('embed'));
  rmSync(stub.log);
  const search=designMap.createMapSearcher(f.dir,{command:stub.command,cwd:f.root,env:f.env});
  t.after(()=>search.close());
  for(let i=0;i<3;i++)assert.equal((await search.search('prepared launch',{max:1}))[0].code,'TEST-1-RULE');
  const starts=()=>readFileSync(stub.log,'utf8').trim().split('\n').map(Number);
  assert.equal(starts().length,1);
  // Removing storage proves subsequent queries reuse the validated in-memory snapshot.
  rmSync(join(f.dir,'index-vectors.f32'));rmSync(join(f.dir,'index-embeddings.json'));
  process.kill(starts()[0],'SIGKILL');
  assert.equal((await search.search('prepared launch',{max:1}))[0].code,'TEST-1-RULE');
  assert.equal(starts().length,2);
  await Promise.all(['prepared launch','identity','prepared launch'].map(q=>search.search(q)));
  assert.equal(starts().length,2);
  search.close();await assert.rejects(search.search('prepared launch'),/closed/);
});

test('resident missing embeddings warn only once over several queries',async t=>{
  const f=fixture(t),warnings=[];
  const search=designMap.createMapSearcher(f.dir,{command:'must-not-run',warn:message=>warnings.push(message)});
  t.after(()=>search.close());
  for(let i=0;i<3;i++)assert.equal((await search.search('readiness'))[0].code,'TEST-1-RULE');
  assert.equal(warnings.length,1);assert.match(warnings[0],/BM25/);
});

test('legacy JSON embeddings remain searchable without re-embedding',t=>{
  const f=fixture(t),stub=embeddingStub(f);embedConfig(f,{command:stub.command});
  const hash=ok(f.run('hash'));
  // Existing v1 files use plain arrays and the historical command fingerprint.
  const result=f.run('embed');ok(result);
  const file=join(f.dir,'index-embeddings.json'),saved=JSON.parse(readFileSync(file));
  writeFileSync(file,JSON.stringify({...saved,version:1,hash,vectors:f.entries.map((_,i)=>i?[0,2]:[3,0])}));
  assert.equal(JSON.parse(ok(f.run('search','--hybrid','prepared launch','--json','--max','1')))[0].code,'TEST-1-RULE');
});

test('default Python adapter serves flushed queries before EOF with one model load',async t=>{
  const {createResidentEmbedder}=await import('../ops/design_map_resident.mjs');
  const f=fixture(t),pkg=join(f.root,'modules'),log=join(f.root,'loads');mkdirSync(pkg);
  writeFileSync(join(pkg,'sentence_transformers.py'),`
class Vector:
    def tolist(self): return [1, 0]
class SentenceTransformer:
    def __init__(self, *args, **kwargs):
        with open(${JSON.stringify(log)}, 'a') as out: out.write('load\\n')
    def encode(self, texts, **kwargs): return [Vector() for text in texts]
`);
  const worker=createResidentEmbedder({command:`python3 ${shQuote(join(repo,'ops/design_map_embed.py'))}`,
    model:'fixture',cwd:f.root,env:{...f.env,PYTHONPATH:pkg},timeout:3000});
  t.after(()=>worker.close());
  assert.deepEqual(await worker.embed('first'),[1,0]);
  assert.deepEqual(await worker.embed('second'),[1,0]);
  assert.equal(readFileSync(log,'utf8'),'load\n');
});

// Keep real watchdogs separate from the request clock controlled by these tests.
const residentRealTimeout=setTimeout;
const residentSleep=ms=>new Promise(resolve=>residentRealTimeout(resolve,ms));
async function residentWaitFor(predicate,label) {
  const deadline=Date.now()+10_000;
  while(!predicate()) {
    assert.ok(Date.now()<deadline,`timed out waiting for ${label}`);
    await residentSleep(10);
  }
}

async function residentFailureFixture(t,failure,delayAt,{acknowledge=true,pidFile}={}) {
  const f=fixture(t),stub=streamingStub(f);stub.command=`exec ${stub.command}`;
  embedConfig(f,{command:stub.command});ok(f.run('embed'));rmSync(stub.log);
  const behavior={death:'process.exit(2)',malformed:"console.log('garbage')",timeout:'setInterval(()=>{},1000)'}[failure];
  writeFileSync(join(f.root,'stream.mjs'),`import {appendFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
for await(const line of createInterface({input:process.stdin})) {
 ${pidFile?`appendFileSync(${JSON.stringify(pidFile)},process.pid+'\\n');`:''}
 ${acknowledge?`appendFileSync(${JSON.stringify(stub.log)},process.pid+'\\n');`:''}
 ${delayAt==='startup'?'await new Promise(resolve=>setTimeout(resolve,350));':''}
 ${behavior};
}`);
  const starts=()=>{try{return readFileSync(stub.log,'utf8').trim().split('\n').map(Number);}catch(error){if(error.code==='ENOENT')return [];throw error;}};
  let heldExits=0;
  if(delayAt==='exit observation') {
    const emit=ChildProcess.prototype.emit;
    t.mock.method(ChildProcess.prototype,'emit',function(event,...args) {
      if(event==='exit'&&this.spawnargs?.includes(stub.command)) {
        heldExits++;
        residentRealTimeout(()=>emit.call(this,event,...args),350);
        return true;
      }
      return emit.call(this,event,...args);
    });
  }
  const queries=['readiness','identity','prepared launch'];
  const lexical=queries.map(query=>designMap.searchMap(f.dir,designMap.readMap(f.dir),query));
  // Startup and exit observation are real I/O, not part of the simulated request
  // deadline. Only the timeout case advances it, after the child receives stdin.
  t.mock.timers.enable({apis:['setTimeout']});
  const warnings=[],search=designMap.createMapSearcher(f.dir,{command:stub.command,cwd:f.root,env:f.env,timeout:300,warn:m=>warnings.push(m)});
  let settled=false;
  const first=search.search('readiness').finally(()=>{settled=true;});
  // The startup watchdog can throw before first is awaited below.
  t.after(async()=>{search.close();await first.catch(()=>{});});
  if(failure==='timeout') {
    await residentWaitFor(()=>starts().length===1,'resident request receipt');
    t.mock.timers.tick(299);
    await residentSleep(0);
    assert.equal(settled,false);assert.deepEqual(warnings,[]);
    t.mock.timers.tick(1);
  }
  await residentWaitFor(()=>settled,'resident fallback');
  assert.deepEqual(await first,lexical[0]);
  for(let i=0;i<queries.length;i++)assert.deepEqual(await search.search(queries[i]),lexical[i]);
  assert.equal(warnings.length,1);
  assert.equal(starts().length,failure==='death'?2:1, warnings[0]);
  assert.match(warnings[0],{death:/child exited/,malformed:/invalid embedding response/,timeout:/response timed out/}[failure]);
  assert.match(warnings[0],/BM25 alone/);
  if(delayAt==='exit observation')assert.equal(heldExits,2);
  search.close();
  await residentWaitFor(()=>starts().every(pid=>{
    try{process.kill(pid,0);return false;}catch(error){if(error.code==='ESRCH')return true;throw error;}
  }),'resident child cleanup');
}

for(const failure of ['death','malformed','timeout'])test(`resident ${failure} is bounded and falls back once`,{timeout:30_000},async t=>{
  await residentFailureFixture(t,failure);
});

for(const delayAt of ['startup','exit observation'])test(`resident death remains bounded with controlled ${delayAt} delay (BF-MV87RQJCY3XP)`,{timeout:30_000},async t=>{
  await residentFailureFixture(t,'death',delayAt);
});

test('resident missing startup acknowledgement reports only the watchdog failure',{timeout:40_000},async t=>{
  const pidFile=process.env.ORBIT_TEST_RESIDENT_MISSING_ACK;
  if(pidFile) {
    // Run the failing fixture in its own node:test process so late rejections
    // remain observable without turning this regression itself into a failure.
    await residentFailureFixture(t,'timeout',undefined,{acknowledge:false,pidFile});
    return;
  }
  const f=fixture(t),pidsFile=join(f.root,'resident-pids');
  const env={...f.env,ORBIT_TEST_RESIDENT_MISSING_ACK:pidsFile};
  delete env.NODE_TEST_CONTEXT; // Start a fresh runner, as in chain-isolation.test.mjs.
  const pids=()=>{try{return readFileSync(pidsFile,'utf8').trim().split('\n').map(Number);}catch(error){if(error.code==='ENOENT')return [];throw error;}};
  let childPids=[];
  t.after(async()=>{
    for(const pid of childPids)try{process.kill(pid,'SIGKILL');}catch(error){if(error.code!=='ESRCH')throw error;}
    await waitForResidentCleanup({pids:childPids,groups:childPids});
  });
  const result=spawnExited(process.execPath,['--test','--test-reporter=tap',
    '--test-name-pattern=^resident missing startup acknowledgement reports only the watchdog failure$',import.meta.filename],{
    cwd:repo,env,encoding:'utf8',timeout:30_000,
  });
  childPids=pids(); // fixture(t) removes the PID file before our after hook.
  const output=result.stdout+result.stderr;
  assert.equal(result.error,undefined,output);
  assert.equal(result.signal,null,output);
  assert.equal(result.status,1,output);
  assert.match(output,/timed out waiting for resident request receipt/);
  assert.doesNotMatch(output,/unhandledRejection|asynchronous activity|embedding session closed/i);
  assert.match(output,/# fail 1\b/);
  assert.equal(childPids.length,1,output);
  assert.ok(Number.isSafeInteger(childPids[0])&&childPids[0]>0,output);
  await waitForResidentCleanup({pids:childPids,groups:childPids});
});

test('binary writer refuses values that overflow or collapse to zero in float32',async t=>{
  const {writeEmbeddings}=await import('../ops/design_map_vectors.mjs');
  const f=fixture(t),stub=embeddingStub(f);ok(f.run('embed','--command',stub.command));
  const file=join(f.dir,'index-embeddings.json'),before=readFileSync(file,'utf8');
  for(const value of [1e100,1e-100])assert.throws(()=>writeEmbeddings(f.dir,{version:1,codes:['A'],dimension:1,vectors:[[value]]}),/float32|finite|nonzero/);
  assert.equal(readFileSync(file,'utf8'),before);
});

test('terminating a resident caller waits for controlled delayed child reaping (BF-MV8969RUQ0T0)',{timeout:30_000},async t=>{
  await delayedResidentCleanup(t,fixture(t));
});

test('delayed resident cleanup releases stdin once across its timer and teardown (T-MVEQ1M3RUVO2)',{timeout:30_000},async t=>{
  const {once}=await import('node:events');
  const f=fixture(t);
  let stdin, destroy, closed, timedRelease, scheduled;
  const timerScheduled=new Promise(resolve=>{scheduled=resolve;});
  const emit=ChildProcess.prototype.emit;
  t.mock.method(ChildProcess.prototype,'emit',function(event,...args) {
    if(event==='spawn') {
      stdin=this.stdin;destroy=stdin.destroy;
      // Hold only successful pipe destruction until teardown. Real writes,
      // errors, child termination and reaping still run, independent of OS timing.
      t.mock.method(stdin,'destroy',function(error) {
        return error ? destroy.call(this,error) : this;
      });
      closed=once(this,'close');
    }
    return emit.call(this,event,...args);
  });
  const realTimeout=globalThis.setTimeout;
  t.mock.method(globalThis,'setTimeout',function(callback,ms,...args) {
    if(ms===1200) { timedRelease=()=>callback(...args);scheduled();return; }
    return realTimeout(callback,ms,...args);
  });
  try {
    const cleanup=delayedResidentCleanup(t,f);
    await Promise.race([timerScheduled,cleanup]);
    assert.equal(stdin.writableEnded,false);
    timedRelease();
    await cleanup;
    await closed;
    assert.equal(stdin.writableEnded,true);
    assert.equal(stdin.destroyed,false,'keep the ended pipe alive for the teardown release');
    // The real after hook now calls release again. node:test must reject any
    // ERR_STREAM_WRITE_AFTER_END emitted after that hook has finished.
  } finally {
    t.after(()=>{if(stdin)destroy.call(stdin);});
  }
});

for(const target of ['PID','process group'])test(`terminating a resident caller cleanup rejects a surviving ${target} at its deadline`,{timeout:30_000},async t=>{
  const f=fixture(t),{pid}=await heldResidentChild(t,{cwd:f.root,env:f.env});
  const started=performance.now();
  await assert.rejects(waitForResidentCleanup({
    pids:target==='PID'?[pid]:[],groups:target==='process group'?[pid]:[],timeoutMs:100,
  }),new RegExp(`resident cleanup timed out after 100 ms: ${target} ${pid} still exists`));
  assert.ok(performance.now()-started>=100,'cleanup must wait until its deadline');
  assert.equal(process.kill(pid,0),true,'the check must reject without killing the survivor');
  // heldResidentChild teardown kills, reaps, and asserts PID and group absence.
});

test('terminating a resident caller also terminates its private embedding child',{timeout:30_000},async t=>{
  const {spawn}=await import('node:child_process'),{once}=await import('node:events');
  const f=fixture(t),stub=streamingStub(f),caller=join(f.root,'caller.mjs');
  const provider=join(f.root,'stream.mjs');writeFileSync(provider,readFileSync(provider,'utf8')+'\nsetInterval(()=>{},1000);\n');
  writeFileSync(caller,`import cp from 'node:child_process';import {syncBuiltinESMExports} from 'node:module';
let group;const spawn=cp.spawn;cp.spawn=(...args)=>{const child=spawn(...args);group=child.pid;return child;};syncBuiltinESMExports();
import {createResidentEmbedder} from ${JSON.stringify(join(repo,'ops/design_map_resident.mjs'))};
const worker=createResidentEmbedder(${JSON.stringify({command:stub.command,cwd:f.root,model:'fixture'})});
await worker.embed('ready');console.log(JSON.stringify({group}));setInterval(()=>{},1000);`);
  const parent=spawn(process.execPath,[caller],{cwd:f.root,env:f.env,stdio:['ignore','pipe','pipe']});
  let pid,group;
  t.after(async()=>{
    parent.kill('SIGKILL');
    if(group)try{process.kill(-group,'SIGKILL');}catch{}
    if(pid)try{process.kill(pid,'SIGKILL');}catch{}
    await waitForResidentCleanup({pids:pid?[pid]:[],groups:group?[group]:[]});
  });
  const [data]=await once(parent.stdout,'data');({group}=JSON.parse(data));pid=Number(readFileSync(stub.log,'utf8').trim());
  assert.ok(Number.isSafeInteger(pid)&&pid>0);assert.ok(Number.isSafeInteger(group)&&group>0);
  const exited=once(parent,'exit');parent.kill('SIGTERM');await exited;
  await waitForResidentCleanup({pids:[pid],groups:[group]});
});

test('resident signal cleanup preserves an earlier caller-owned once handler',async t=>{
  const {spawn}=await import('node:child_process'),{once}=await import('node:events');
  const f=fixture(t),stub=streamingStub(f),caller=join(f.root,'graceful.mjs');
  writeFileSync(caller,`import {createResidentEmbedder} from ${JSON.stringify(join(repo,'ops/design_map_resident.mjs'))};
process.once('SIGTERM',()=>setTimeout(()=>{console.log('cleanup finished');process.exit(0);},80));
const worker=createResidentEmbedder(${JSON.stringify({command:stub.command,cwd:f.root,model:'fixture'})});
await worker.embed('ready');console.log('ready');setInterval(()=>{},1000);`);
  const parent=spawn(process.execPath,[caller],{cwd:f.root,env:f.env,stdio:['ignore','pipe','pipe']});
  t.after(()=>parent.kill('SIGKILL'));
  let output='';parent.stdout.on('data',data=>{output+=data;});
  await once(parent.stdout,'data');const exited=once(parent,'exit');parent.kill('SIGTERM');
  assert.deepEqual(await exited,[0,null]);assert.match(output,/cleanup finished/);
});

// BF-MVPRL0IMCCQM: a reaped direct child's numeric PID is group authority only while
// its group still has members and no process holds that PID. The driver withholds every
// destructive signal, so even a recycled group address is only recorded; probe() lets a
// test report the leader's PID reused without creating a real victim. The independent Python supervisor owns the sentinel and the
// final kill/wait of the recorded fixture processes on red and green runs.
const ownershipHelper=join(repo,'tests/helpers/acceptance-processes.py');
function supervisedOwnership(t,name,body) {
  const f=fixture(t),registry=join(f.root,`${name}.json`),driver=join(f.root,`${name}.mjs`);
  writeFileSync(driver,`import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {setTimeout as sleep} from 'node:timers/promises';
import {readPs} from ${JSON.stringify(pathToFileURL(join(repo,'tests/helpers/probe.mjs')).href)};
const kill=process.kill,signals=[];let probe=pid=>kill(pid,0);
process.kill=(pid,signal)=>{if(signal===0)return probe(pid);signals.push([pid,signal]);return true;};
const registry=${JSON.stringify(registry)},release=()=>writeFileSync(registry+'.complete','complete');
async function ready() {
  const deadline=performance.now()+10_000;
  for(;;) {
    try { return JSON.parse(readFileSync(registry,'utf8')); }catch {}
    assert.ok(performance.now()<deadline,'worker reported readiness before the leader exited');
    await sleep(10);
  }
}
const reaped=pid=>readPs(pid).state==='dead';
const alive=pid=>kill(pid,0);
try {
${body(f,registry)}
}finally { release();process.kill=kill; }
`);
  const r=spawnExited('python3',[ownershipHelper,'supervise',registry,process.execPath,driver],{cwd:f.root,env:f.env,encoding:'utf8',timeout:40_000});
  // Check independent cleanup before surfacing a red regression assertion.
  assert.ok(existsSync(registry+'.reaped'),r.stdout+r.stderr);
  const owned=JSON.parse(readFileSync(registry+'.reaped','utf8'));
  assert.ok(owned.length>0,'supervisor recorded the owned fixture processes');
  for(const pid of owned)assert.equal(readPs(pid).state,'dead',`fixture PID ${pid} must be reaped: ${readPs(pid).detail}`);
  assert.equal(r.status,0,r.stdout+r.stderr);
}

test('BF-MVPRL0IMCCQM: grouped execute completion sends no signal through a reused provider PID',{timeout:60_000},t=>{
  supervisedOwnership(t,'distill',(f,registry)=>`
const {execute}=await import(${JSON.stringify(join(repo,'ops/design_map_distill.mjs'))});
const result=execute('python3',[${JSON.stringify(ownershipHelper)},'complete',registry],{cwd:${JSON.stringify(f.root)},processGroup:true,timeout:30_000});
const worker=await ready();
assert.equal(worker.group,worker.root,'the worker stays in the provider leader group');
// From here the leader's PID answers as another live process: it was reused.
probe=pid=>pid===worker.root?true:kill(pid,0);
release();
assert.deepEqual(await result,{stdout:'',stderr:'',code:0});
assert.ok(reaped(worker.root),'the provider leader was reaped before completion resolved');
assert.equal(alive(Number(process.env.ACCEPTANCE_SENTINEL_PID)),true,'independent sentinel survives');
assert.deepEqual(signals,[],'a reused provider PID authorizes no completion signal');`);
});

test('BF-MVPRL0IMCCQM: resident child exit signals only the reaped leader group it still owns',{timeout:60_000},t=>{
  supervisedOwnership(t,'resident',(f,registry)=>`
const {createResidentEmbedder}=await import(${JSON.stringify(join(repo,'ops/design_map_resident.mjs'))});
// The first leader leaves a worker holding its stdout pipe, then exits 4. The restart
// reads its request (so the write cannot meet EPIPE) and exits 3 before creating a
// worker, so the registry names only the first child and its group empties.
const command=${JSON.stringify(`if [ -e ${shQuote(registry+'.started')} ]; then read -r request; exit 3; fi; : > ${shQuote(registry+'.started')}
python3 ${shQuote(ownershipHelper)} worker ${shQuote(registry)} $$ &
file=${shQuote(registry+'.complete')}; folder=${shQuote(dirname(registry))}; deadline=$(( $(date +%s) + 70 ))
while [ ! -e "$file" ] && [ -d "$folder" ] && [ "$(date +%s)" -lt "$deadline" ]; do sleep 0.01; done
[ -e "$file" ] || exit 1
exit 4`)};
const embedder=createResidentEmbedder({command,cwd:${JSON.stringify(f.root)},model:'fixture',timeout:30_000});
const pending=embedder.embed('ready');pending.catch(()=>{});
try {
  const worker=await ready();
  assert.equal(worker.group,worker.root,'the pipe-holding worker stays in the resident leader group');
  release();
  await assert.rejects(pending,/embedding child exited/);
  assert.ok(reaped(worker.root),'the resident leader was reaped');
  assert.equal(alive(Number(process.env.ACCEPTANCE_SENTINEL_PID)),true,'independent sentinel survives');
  // The first group still holds the worker; the restart's group emptied when it exited 3.
  assert.deepEqual(signals,[[-worker.root,'SIGKILL']],'only the still-populated first group is signalled');
}finally { embedder.close(); }
// Nothing else runs: a pipe end held for the surviving worker would keep this caller alive.`);
});

test('BF-MVPRL0IMCCQM: grouped execute keeps nonzero and launch-failure evidence without signals',async t=>{
  const f=fixture(t),signals=[],kill=process.kill;
  t.mock.method(process,'kill',(pid,signal)=>{if(signal===0)return kill(pid,0);signals.push([pid,signal]);return true;});
  const {execute}=await import('../ops/design_map_distill.mjs');
  assert.deepEqual(await execute(process.execPath,['-e','process.stdout.write("out");process.stderr.write("err");process.exit(7)'],{cwd:f.root,processGroup:true}),{stdout:'out',stderr:'err',code:7});
  await assert.rejects(execute(join(f.root,'missing-provider'),[],{cwd:f.root,processGroup:true}),{code:'ENOENT'});
  assert.deepEqual(signals,[]);
});

const deniedGroupProbe=(t,kill,signals)=>t.mock.method(process,'kill',(pid,signal)=>{
  if(signal!==0) {signals.push([pid,signal]);return true;}
  if(pid<0)throw Object.assign(new Error('kill EPERM'),{code:'EPERM'});
  return kill(pid,0);
});

test('BF-MVPRL0IMCCQM: a denied group probe at execute completion surfaces instead of proving the group gone',async t=>{
  const f=fixture(t),signals=[],kill=process.kill;deniedGroupProbe(t,kill,signals);
  const {execute}=await import('../ops/design_map_distill.mjs');
  await assert.rejects(execute(process.execPath,['-e','process.stdout.write("out")'],{cwd:f.root,processGroup:true}),{code:'EPERM'});
  assert.deepEqual(signals,[],'an unproved group is not signalled');
});

test('BF-MVPRL0IMCCQM: a denied group probe after resident exit sends no signal and still releases the request',{timeout:30_000},async t=>{
  const f=fixture(t),signals=[],kill=process.kill;deniedGroupProbe(t,kill,signals);
  const {createResidentEmbedder}=await import('../ops/design_map_resident.mjs');
  const embedder=createResidentEmbedder({command:'read -r request; exit 5',cwd:f.root,model:'fixture',timeout:30_000});
  t.after(()=>embedder.close());
  // Each child reads its request first, so the write cannot meet EPIPE before the exit.
  await assert.rejects(embedder.embed('ready'),/embedding child exited/);
  assert.deepEqual(signals,[],'neither the exited child nor its restart is signalled unproved');
});

for(const [limit,args,stderr] of [['timeout',['-e','setInterval(()=>{},1000)'],'provider timeout'],
  ['overflow',['-e','process.stdout.write("x".repeat(17*1024*1024));setInterval(()=>{},1000)'],'provider output too large']])
test(`BF-MVPRL0IMCCQM: grouped execute ${limit} signals its unreaped group once`,{timeout:30_000},async t=>{
  const f=fixture(t),signals=[],kill=process.kill;
  t.mock.method(process,'kill',(pid,signal)=>{if(signal!==0)signals.push([pid,signal]);return kill(pid,signal);});
  const {execute}=await import('../ops/design_map_distill.mjs');
  assert.deepEqual(await execute(process.execPath,args,{cwd:f.root,processGroup:true,timeout:limit==='timeout'?200:30_000}).then(r=>({stderr:r.stderr,code:r.code})),{stderr,code:1});
  assert.equal(signals.length,1);assert.ok(signals[0][0]<0);assert.equal(signals[0][1],'SIGKILL');
});

test('BF-MVPRL0IMCCQM: a denied timeout group signal surfaces instead of proving the group ended',{timeout:30_000},async t=>{
  const f=fixture(t),signals=[],kill=process.kill;
  t.mock.method(process,'kill',(pid,signal)=>{
    if(signal===0)return kill(pid,0);
    signals.push([pid,signal]);throw Object.assign(new Error('kill EPERM'),{code:'EPERM'});
  });
  t.mock.timers.enable({apis:['setTimeout']});
  const {execute}=await import('../ops/design_map_distill.mjs');
  const result=execute(process.execPath,['-e','setInterval(()=>{},1000)'],{cwd:f.root,processGroup:true,timeout:200});
  assert.throws(()=>t.mock.timers.tick(200),{code:'EPERM'});
  const [[group]]=signals;assert.ok(group<0);
  t.mock.restoreAll();
  // Only the denied signal was controlled: release the still-running leader for real.
  kill(-group,'SIGKILL');
  assert.deepEqual(await result.then(r=>({stderr:r.stderr,code:r.code})),{stderr:'provider timeout',code:1});
  assert.deepEqual(signals,[[group,'SIGKILL']],'completion does not retry the denied signal');
});

test('BF-MVPRL0IMCCQM: resident close of a live child falls back to its owned leader when the group signal is denied',{timeout:30_000},async t=>{
  const f=fixture(t),pidFile=join(f.root,'resident.pid'),signals=[],kill=process.kill;
  const {createResidentEmbedder}=await import('../ops/design_map_resident.mjs');
  const embedder=createResidentEmbedder({command:`exec ${shQuote(process.execPath)} -e ${shQuote(`require('fs').writeFileSync(${JSON.stringify(pidFile)},String(process.pid));process.stdin.resume()`)}`,cwd:f.root,model:'fixture',timeout:30_000});
  t.after(()=>embedder.close());
  const pending=embedder.embed('ready');
  await residentWaitFor(()=>existsSync(pidFile)&&readFileSync(pidFile,'utf8'),'resident child readiness');
  const pid=Number(readFileSync(pidFile,'utf8'));
  t.mock.method(process,'kill',(target,signal)=>{
    if(signal===0)return kill(target,0);
    signals.push([target,signal]);throw Object.assign(new Error('kill EPERM'),{code:'EPERM'});
  });
  embedder.close();
  await assert.rejects(pending,/embedding session closed/);
  assert.deepEqual(signals,[[-pid,'SIGKILL']],'close of an unreaped leader addresses its owned group');
  t.mock.restoreAll();
  await waitForResidentCleanup({pids:[pid],groups:[pid]});
});

test('resident queries preserve saved prefixes and refuse incompatible prefix settings',async t=>{
  const f=fixture(t),stub=streamingStub(f);embedConfig(f,{command:stub.command});ok(f.run('embed'));
  const file=join(f.dir,'index-embeddings.json'),saved=JSON.parse(readFileSync(file));
  writeFileSync(file,JSON.stringify({...saved,query_prefix:'query: ',passage_prefix:'passage: '}));
  const provider=join(f.root,'stream.mjs');
  writeFileSync(provider,readFileSync(provider,'utf8').replace('/prepared|launch|readiness/i','/^query: prepared launch$/'));
  const search=designMap.createMapSearcher(f.dir,{command:stub.command,cwd:f.root,env:f.env,queryPrefix:'query: ',passagePrefix:'passage: '});
  t.after(()=>search.close());
  assert.equal((await search.search('prepared launch',{max:1}))[0].code,'TEST-1-RULE');
  const warnings=[],incompatible=designMap.createMapSearcher(f.dir,{command:stub.command,cwd:f.root,env:f.env,queryPrefix:'',passagePrefix:'',warn:m=>warnings.push(m)});
  t.after(()=>incompatible.close());
  assert.deepEqual(await incompatible.search('prepared launch'),[]);
  assert.equal(warnings.length,1);assert.match(warnings[0],/prefix/);
});

for(const model of ['intfloat/e5-base-v2','custom-unprefixed'])test(`resident implicit prefixes follow the saved model: ${model}`,async t=>{
  const f=fixture(t),stub=streamingStub(f);embedConfig(f,{command:stub.command,model});ok(f.run('embed'));
  const provider=join(f.root,'stream.mjs'),prefix=model==='intfloat/e5-base-v2'?'query: ':'';
  writeFileSync(provider,readFileSync(provider,'utf8').replace('/prepared|launch|readiness/i',`/^${prefix}prepared launch$/`));
  const warnings=[],search=designMap.createMapSearcher(f.dir,{command:stub.command,cwd:f.root,env:f.env,warn:m=>warnings.push(m)});
  t.after(()=>search.close());
  assert.equal((await search.search('prepared launch',{max:1}))[0].code,'TEST-1-RULE');
  assert.deepEqual(warnings,[]);
  const mismatched=designMap.createMapSearcher(f.dir,{command:stub.command,model:'another-model',requireConfiguredModel:true,warn:m=>warnings.push(m)});
  t.after(()=>mismatched.close());
  assert.deepEqual(await mismatched.search('prepared launch'),[]);
  assert.match(warnings[0],/model differs/);
});

function rerankStub(f, body='console.log(JSON.stringify({scores:row.texts.map((_,i)=>i)}));') {
  const file=join(f.root,'rerank stub.mjs'),log=join(f.root,'rerank-input.jsonl');
  writeFileSync(file,`import {appendFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
for await(const line of createInterface({input:process.stdin})) {
 const row=JSON.parse(line);appendFileSync(${JSON.stringify(log)},line+'\\n');
 ${body}
}`);
  return {command:`${shQuote(process.execPath)} ${shQuote(file)}`,log};
}

test('rerank sorts only the candidate prefix, preserves fused ties and tail, and rejects malformed scores',async t=>{
  const {rerankCandidates}=await import('../ops/design_map_rerank.mjs');
  const hits=fixture(t).entries.map((e,i)=>({...e,score:6-i}));
  const result=rerankCandidates(hits,[0,2,2]);
  assert.deepEqual(result.map(e=>e.code),[hits[1],hits[2],hits[0],...hits.slice(3)].map(e=>e.code));
  assert.equal(result[0].rerank_score,2);assert.equal(result[0].score,5);assert.equal(hits[1].rerank_score,undefined);
  for(const scores of [[NaN],[Infinity],['1'],[null],Array(7).fill(0)])assert.throws(()=>rerankCandidates(hits,scores),/scores/);
});

test('rerank research text arms send the exact stub or five fields for the same top fifty',async()=>{
  const {inputRequest}=await import('../docs/research/design-map-dev/compare-rerank-inputs.mjs');
  const {rerankRequest}=await import('../ops/design_map_rerank.mjs');
  const entry={title:'Title',directive:'Directive',problem:'Problem',applies_when:'Applies',
    does_not_apply_when:'Excludes',tags:['tag'],rationale:'Omit rationale',citations:['Omit citations']};
  const hits=Array.from({length:51},()=>entry);
  const stub=inputRequest('query',hits,'stub','model'),full=inputRequest('query',hits,'full','model');
  assert.deepEqual(stub,rerankRequest('query',hits,{model:'model',k:50}));
  assert.deepEqual(stub.texts,Array(50).fill('Title\nDirective\nApplies\ntag'));
  assert.deepEqual(full,{model:'model',query:'query',texts:Array(50).fill('Title\nDirective\nProblem\nApplies\nExcludes')});
});

test('rerank CLI scores the fused candidate pool before max, respects k and transports query as data',t=>{
  const f=fixture(t),embed=embeddingStub(f),rerank=rerankStub(f);
  embedConfig(f,{command:embed.command});ok(f.run('embed'));
  const query='prepared launch; $(false)',base=['search',query,'--hybrid','--json'];
  const fused=JSON.parse(ok(f.run(...base)));
  const args=[...base,'--rerank','--rerank-command',rerank.command];
  const result=f.run(...args,'--max','1');assert.equal(result.stderr,'');
  assert.equal(JSON.parse(ok(result))[0].code,fused.at(-1).code);
  const request=JSON.parse(readFileSync(rerank.log,'utf8').trim());
  assert.equal(request.query,query);assert.equal(request.texts.length,6);
  assert.deepEqual(request.texts,fused.map(hit=> {
    const entry=f.entries.find(e=>e.code===hit.code);
    return [entry.title,entry.directive,entry.applies_when,...entry.tags].join('\n');
  }));
  assert.deepEqual(JSON.parse(ok(f.run(...args,'--rerank-k','2'))).map(e=>e.code),[fused[1],fused[0],...fused.slice(2)].map(e=>e.code));
  for(const extra of [['--rerank-k','0'],['--rerank-k','1.5']])assert.equal(f.run(...args,...extra).status,1);
  assert.equal(f.run('search','identity','--rerank').status,1);
});

for(const body of ['process.exit(1);','console.log(JSON.stringify({scores:[]}));','console.log("bad JSON");'])
test(`rerank CLI falls back to the complete fused order: ${body}`,t=>{
  const f=fixture(t),embed=embeddingStub(f),rerank=rerankStub(f,body);embedConfig(f,{command:embed.command});ok(f.run('embed'));
  const args=['search','identity','--hybrid','--json'];
  const expected=JSON.parse(ok(f.run(...args))),result=f.run(...args,'--rerank','--rerank-command',rerank.command);
  assert.deepEqual(JSON.parse(ok(result)),expected);assert.equal(result.stderr.trim().split('\n').length,1);assert.match(result.stderr,/using fused order/);
});

test('rerank failure warns once across calls and missing command preserves fused order',async t=>{
  const {createReranker}=await import('../ops/design_map_rerank.mjs'),f=fixture(t),warnings=[];
  const rerank=createReranker({model:'missing',command:'command-that-does-not-exist',cwd:f.root,env:f.env,warn:m=>warnings.push(m)});
  for(let i=0;i<2;i++)assert.deepEqual(rerank.rank('query',f.entries),f.entries);
  assert.equal(warnings.length,1);assert.match(warnings[0],/using fused order/);
});

test('rerank config validates model, command and positive integer k',t=>{
  const f=fixture(t),cfg=JSON.parse(readFileSync(join(f.root,'.orbit/config.json')));
  const withRerank=rerank=>({...cfg,designMap:{rerank}});
  assert.deepEqual(validate(withRerank({model:'local/model',command:'python3 scorer.py',k:50})),[]);
  for(const rerank of [{k:0},{k:1.5},{model:''},{command:'bad\0command'},{unknown:1}])assert.ok(validate(withRerank(rerank)).length);
});

test('rerank default k is 50 and a configured k overrides it',async t=>{
  const {rerankRequest}=await import('../ops/design_map_rerank.mjs'),f=fixture(t);
  const hits=Array.from({length:60},(_,i)=>({...f.entries[i%6],code:`TEST-${i+1}-RULE`}));
  assert.equal(rerankRequest('query',hits,{model:'fixture'}).texts.length,50);
  const embed=embeddingStub(f),rerank=rerankStub(f);embedConfig(f,{command:embed.command});ok(f.run('embed'));
  const path=join(f.root,'.orbit/config.json'),cfg=JSON.parse(readFileSync(path));
  cfg.designMap.rerank={command:rerank.command,model:'local-fixture',k:3};writeFileSync(path,JSON.stringify(cfg));
  ok(f.run('search','identity','--hybrid','--rerank','--json'));
  const request=JSON.parse(readFileSync(rerank.log,'utf8').trim());assert.equal(request.model,'local-fixture');assert.equal(request.texts.length,3);
});

test('resident rerank handles queued queries with one child and validates score counts',async t=>{
  const {createResidentReranker}=await import('../ops/design_map_rerank.mjs'),f=fixture(t);
  const stub=rerankStub(f),scorer=createResidentReranker({model:'fixture',command:stub.command,cwd:f.root,env:f.env,k:2});
  t.after(()=>scorer.close());
  const rows=await Promise.all(['first','second'].map(q=>scorer.rank(q,f.entries)));
  for(const row of rows)assert.deepEqual(row.map(e=>e.code),[f.entries[1],f.entries[0],...f.entries.slice(2)].map(e=>e.code));
  assert.deepEqual(readFileSync(stub.log,'utf8').trim().split('\n').map(s=>JSON.parse(s).query),['first','second']);
  scorer.close();await assert.rejects(scorer.rank('closed',f.entries),/closed/);
  const bad=rerankStub(f,'console.log(JSON.stringify({scores:[1]}));');
  const invalid=createResidentReranker({model:'fixture',command:bad.command,cwd:f.root,env:f.env,k:2});
  t.after(()=>invalid.close());await assert.rejects(invalid.rank('query',f.entries),/scores/);
});

test('rerank adapter loads CPU local-only once, scores query-entry pairs, and refuses model changes',t=>{
  const f=fixture(t),pkg=join(f.root,'python-modules');mkdirSync(pkg);
  writeFileSync(join(pkg,'sentence_transformers.py'),`
import os
class Scores:
    def tolist(self): return [0.25, -0.5]
class Parameter:
    def __init__(self): self.data = self
    def clone(self): return 'owned-aligned-storage'
class CrossEncoder:
    loaded = False
    parameter = Parameter()
    def parameters(self): return [self.parameter]
    def __init__(self, name, **kwargs):
        assert not CrossEncoder.loaded
        CrossEncoder.loaded = True
        assert name == 'local-fixture'
        assert kwargs == dict(device='cpu', local_files_only=True, trust_remote_code=False)
        for key in ['HF_HUB_OFFLINE', 'TRANSFORMERS_OFFLINE', 'HF_HUB_DISABLE_TELEMETRY']:
            assert os.environ[key] == '1'
    def predict(self, pairs, **kwargs):
        assert self.parameter.data == 'owned-aligned-storage'
        assert pairs == [('question', 'first'), ('question', 'second')]
        assert kwargs == dict(batch_size=32, show_progress_bar=False)
        return Scores()
`);
  const row={model:'local-fixture',query:'question',texts:['first','second']};
  const run=rows=>spawnExited('python3',[join(repo,'ops/design_map_rerank.py')],{cwd:f.root,env:{...f.env,PYTHONPATH:pkg},encoding:'utf8',
    input:rows.map(r=>JSON.stringify(r)).join('\n')+'\n'});
  const result=run([row,row]);assert.equal(result.stderr,'');assert.deepEqual(ok(result).split('\n').map(JSON.parse),[{scores:[0.25,-0.5]},{scores:[0.25,-0.5]}]);
  assert.match(run([row,{...row,model:'changed'}]).stderr,/one model/);
});


test('rerank max zero does not invoke either provider',t=>{
  const f=fixture(t),embed=embeddingStub(f),rerank=rerankStub(f);embedConfig(f,{command:embed.command});ok(f.run('embed'));
  rmSync(embed.log);
  assert.deepEqual(JSON.parse(ok(f.run('search','identity','--hybrid','--rerank','--rerank-command',rerank.command,'--max','0','--json'))),[]);
  assert.throws(()=>readFileSync(embed.log),/ENOENT/);assert.throws(()=>readFileSync(rerank.log),/ENOENT/);
});

test('resident hybrid reranks before max, reuses the scorer, filters domains and falls back once',async t=>{
  const f=fixture(t),embed=streamingStub(f),stub=rerankStub(f);embedConfig(f,{command:embed.command});ok(f.run('embed'));
  const options={command:embed.command,cwd:f.root,env:f.env},plain=designMap.createMapSearcher(f.dir,options);
  const scorerOptions={model:'fixture',command:stub.command,cwd:f.root,env:f.env,k:2};
  const ranked=designMap.createMapSearcher(f.dir,{...options,rerank:scorerOptions});
  t.after(()=>{plain.close();ranked.close();});
  const fused=await plain.search('identity');
  for(let i=0;i<2;i++)assert.equal((await ranked.search('identity',{max:1}))[0].code,fused[1].code);
  const domain=f.entries[0].domain;
  assert.deepEqual((await ranked.search('identity',{domain})).map(e=>e.code),f.entries.filter(e=>e.domain===domain).map(e=>e.code));
  const bad=rerankStub(f,'console.log(JSON.stringify({scores:[]}));'),warnings=[];
  const fallback=designMap.createMapSearcher(f.dir,{...options,rerank:{...scorerOptions,command:bad.command},warn:m=>warnings.push(m)});
  t.after(()=>fallback.close());
  const recovered=await Promise.all(Array.from({length:3},()=>fallback.search('identity')));
  for(const hits of recovered)assert.deepEqual(hits,fused);
  assert.deepEqual(await fallback.search('identity'),fused);
  assert.equal(warnings.length,1);assert.match(warnings[0],/using fused order/);
});


test('distill requests two situation queries in its provider turn and publishes them for known-item evaluation',t=>{
  const f=pipelineFixture(t),{path}=smallSegments(f,1),out=join(f.root,'evaluated-map');
  ok(f.run('pipeline',path,'--out',out,'--raw',f.raw,'--mixed-models'));
  const raw=JSON.parse(readFileSync(join(f.raw,'fixture-book/FB-01.json'))),map=designMap.readMap(out);
  assert.deepEqual(raw.units[0].eval_queries,f.unit.eval_queries);assert.deepEqual(map.entries[0].eval_queries,f.unit.eval_queries);
  const prompts=readFileSync(f.prompts,'utf8').trim().split('\n').map(JSON.parse);assert.equal(prompts.length,1);
  const schema=JSON.parse(prompts[0].args[prompts[0].args.indexOf('--json-schema')+1]);
  assert.ok(schema.properties.units.items.required.includes('eval_queries'));assert.match(prompts[0].prompt,/eval_queries/);
  const r=JSON.parse(ok(f.run('eval','--dir',out,'--known-item','--batch','FB','--json')));
  assert.equal(r.query_count,1);assert.equal(r.original.hit10,1);assert.equal(r.original.mrr,1);
});
test('merge preserves canonical evaluation queries without sending held-back queries to its provider; old raw remains readable',t=>{
  const f=mergeFixture(t);f.setReply({entries:[{...f.reply.entries[0],merged_from:f.units.slice(0,2).map(u=>u.code)}],disagreements:[]});
  ok(f.merge('--mixed-models'));
  assert.deepEqual(designMap.readMap(f.out).entries.find(e=>e.code==='FB-01-OWNERSHIP').eval_queries,f.unit.eval_queries);
  assert.doesNotMatch(readFileSync(f.prompts,'utf8'),/How do I validate ownership before publishing/);
  const file=join(f.raw,'fixture-book/FB-01.json'),raw=JSON.parse(readFileSync(file));
  raw.units.forEach(u=>delete u.eval_queries);writeFileSync(file,JSON.stringify(raw));rmSync(f.out,{recursive:true,force:true});
  ok(f.merge('--mixed-models'));assert.ok(designMap.readMap(f.out).entries.every(e=>e.eval_queries===undefined));
});
test('distill rejects missing, duplicate, blank and malformed evaluation queries',async t=>{
  const f=pipelineFixture(t),{segments}=smallSegments(f,1),{runDistill}=await import('../ops/design_map_distill.mjs');
  for(const [i,queries] of [undefined,['one'],['same','same'],['','valid'],['two\nlines','valid']].entries()) {
    const unit={...f.unit,eval_queries:queries};if(queries===undefined)delete unit.eval_queries;
    const raw=join(f.root,'bad-queries-'+i);
    await runDistill(segments,{raw,parallel:1,cap:2},{headroom:async()=>({blocks:[],readings:{claude:{windows:[{label:'7d',pct:0},{label:'5h',pct:0}]}}}),
      invoke:async()=>({code:0,stdout:JSON.stringify({structured_output:{units:[unit],skipped:''},total_cost_usd:0.1})}),report:()=>{}});
    const result=JSON.parse(readFileSync(join(raw,'fixture-book/FB-01.json')));assert.match(result.error,/eval_queries/);assert.equal(result.units.length,0);
  }
});
test('lint rejects malformed optional eval_queries and retrieval never indexes either query',t=>{
  const f=fixture(t);
  for(const queries of [['one'],['same','same'],['','valid'],['two\nlines','valid']]) {
    f.put({...f.entries[0],eval_queries:queries});assert.equal(f.run('lint').status,1);
  }
  f.put({...f.entries[0],eval_queries:['zzevaluationfirst','zzevaluationheldback']});ok(f.run('lint'));
  assert.deepEqual(JSON.parse(ok(f.run('search','zzevaluationheldback','--json'))),[]);
});

for(const [patch,field,message] of [
  [{directive:Array(41).fill('word').join(' ')},'directive',/40/],
  [{check:''},'check',/check/],
  [{check:undefined},'check',/check/],
])test(`publication partitions a refused ${field}: ${JSON.stringify(patch)}`,async t=>{
  const f=mergeFixture(t),{publicationReport}=await import('../ops/design_map_sources.mjs');
  const good=f.units[0],bad={...f.units[1],...patch};
  const report=publicationReport([good,bad],()=>({faults:[],quotations:[]}));
  assert.deepEqual(report.entries,[good]);assert.equal(report.refused[0].code,bad.code);
  assert.match(report.refused[0].messages.join('; '),message);assert.deepEqual(report.refused[0].fields,[field]);
});

test('merge publishes valid peers and reports quotation, length, missing check and ambiguous citation separately',t=>{
  const f=mergeFixture(t),path=join(f.raw,'fixture-book/FB-01.json'),data=JSON.parse(readFileSync(path));
  const quote='one two three four five six seven eight nine ten eleven twelve';
  f.book('fixture-book','# Heading\n'+quote+'\nA check.\n'+prose);
  data.units[0].rationale=quote;data.units[1].directive=Array(41).fill('word').join(' ');delete data.units[2].check;
  data.units.push({...f.units[2],code:'FB-01-GOOD',domain:'testing-and-verification'});writeFileSync(path,JSON.stringify(data));
  writeFileSync(join(f.raw,'fixture-book/FB-02.json'),JSON.stringify({...data,prefix:'FB-02',units:[{...f.units[2],code:'FB-02-AMBIGUOUS'}]}));
  const manifest=JSON.parse(readFileSync(f.segmentsPath)),sg={...manifest.books[0].segments[0],prefix:'FB-02'};
  manifest.books[0].segments.push(sg,sg);writeFileSync(f.segmentsPath,JSON.stringify(manifest));
  ok(f.merge('--mixed-models','--cap-usd','0'));
  assert.deepEqual(JSON.parse(readFileSync(join(f.out,'index.json'))).map(e=>e.code),['FB-01-GOOD']);
  const report=JSON.parse(readFileSync(join(f.out,'merge-refused.json'))),byCode=new Map(report.refused.map(r=>[r.code,r]));
  assert.equal(byCode.size,4);assert.equal(report.published,1);
  for(const [code,message,fields] of [['FB-01-OWNERSHIP',/quotation/,['rationale']],['FB-01-VALIDATION',/40/,['directive']],['FB-01-ISOLATE',/check/,['check']],['FB-02-AMBIGUOUS',/unambiguous/,[]]]) {
    assert.match(byCode.get(code).messages.join('; '),message);assert.deepEqual(byCode.get(code).fields,fields);
  }
  assert.ok(!readdirSync(f.root).includes('prompts.jsonl'));ok(f.run('lint','--dir',f.out,'--sources',f.sources,'--segments',f.segmentsPath));
});

test('strict and all-refused merges report refusals without replacing a previously published map',t=>{
  const f=mergeFixture(t);ok(f.merge('--mixed-models'));const index=readFileSync(join(f.out,'index.json'),'utf8');
  const path=join(f.raw,'fixture-book/FB-01.json'),data=JSON.parse(readFileSync(path));
  data.units[2].check='';writeFileSync(path,JSON.stringify(data));
  let r=f.merge('--mixed-models','--strict');assert.equal(r.status,1);assert.match(r.stderr,/check/);
  assert.equal(readFileSync(join(f.out,'index.json'),'utf8'),index);
  assert.equal(JSON.parse(readFileSync(join(f.out,'merge-refused.json'))).refused.length,1);
  data.units=[data.units[2]];writeFileSync(path,JSON.stringify(data));
  r=f.merge('--mixed-models');assert.equal(r.status,1);assert.match(r.stderr,/nothing.*publish/i);
  assert.equal(readFileSync(join(f.out,'index.json'),'utf8'),index);
  data.units[0].check='Reject stale owner identifiers.';writeFileSync(path,JSON.stringify(data));ok(f.merge('--mixed-models'));
  assert.deepEqual(JSON.parse(readFileSync(join(f.out,'merge-refused.json'))).refused,[]);
});


function shorteningFixture(t) {
  const f=rfcFixture(t);
  ok(f.run('distill','--class','rfc',f.sources,'--raw',f.raw,'--only','RFC9991-2'));
  const path=join(f.raw,'RFC9991/RFC9991-2.json'),raw=JSON.parse(readFileSync(path));
  raw.units[0].directive='Peers MUST '+Array(40).fill('validate').join(' ');delete raw.units[0].check;
  raw.units[1].directive='Peers MUST NOT '+Array(40).fill('reuse').join(' ');
  raw.units[2]={...raw.units[2],requirement:'PROCEDURE',kind:'mechanism',directive:Array(41).fill('queue').join(' ')};
  const quote='one two three four five six seven eight nine ten eleven twelve thirteen';
  writeFileSync(join(f.sources,'rfc9991.txt'),rfcText.replace('Peers SHOULD cache acknowledgements.','Peers SHOULD cache acknowledgements. '+quote));
  raw.units[2].rationale=quote;writeFileSync(path,JSON.stringify(raw));
  const out=join(f.root,'initial-map'),copy=join(f.root,'shortened-raw');
  ok(f.run('merge','--raw',f.raw,'--out',out,'--sources',f.sources,'--mixed-models'));
  rmSync(f.prompts,{force:true});
  const updates=[{code:raw.units[0].code,fields:{directive:'Peers MUST validate tokens.',check:'Reject frames with invalid tokens.'}},
    {code:raw.units[1].code,fields:{directive:'Peers MUST NOT reuse expired tokens.'}},
    {code:raw.units[2].code,fields:{directive:'Queue frames before transmission.',rationale:'Buffering coordinates delivery.'}}];
  writeFileSync(f.reply,JSON.stringify({updates}));
  const refused=join(out,'merge-refused.json');
  const shorten=(...args)=>f.run('shorten','--refused',refused,'--raw',f.raw,'--out',copy,...args);
  return {...f,path,rawData:raw,copy,refused,updates,shorten};
}

test('shorten CLI repairs only refused fields in one turn and its raw copy passes merge gates',t=>{
  const f=shorteningFixture(t),before=readFileSync(f.path,'utf8');ok(f.shorten());
  assert.equal(readFileSync(f.path,'utf8'),before);
  const after=JSON.parse(readFileSync(join(f.copy,'RFC9991/RFC9991-2.json')));
  const expected=structuredClone(f.rawData);for(const update of f.updates)Object.assign(expected.units.find(u=>u.code===update.code),update.fields);
  assert.deepEqual(after,expected);
  const calls=readFileSync(f.prompts,'utf8').trim().split('\n').map(JSON.parse);assert.equal(calls.length,1);
  assert.match(calls[0].prompt,/PROCEDURE/);assert.match(calls[0].prompt,/MUST NOT/);
  assert.doesNotMatch(calls[0].prompt,/eval_queries|How do I validate ownership before publishing/);
  const out=join(f.root,'recovered-map');ok(f.run('merge','--raw',f.copy,'--out',out,'--sources',f.sources,'--mixed-models'));
  assert.equal(JSON.parse(readFileSync(join(out,'index.json'))).length,5);
  assert.deepEqual(JSON.parse(readFileSync(join(out,'merge-refused.json'))).refused,[]);
  ok(f.run('lint','--dir',out,'--sources',f.sources));
});

for(const [label,patch] of [
  ['PROCEDURE label',{directive:'PROCEDURE: Queue frames before transmission.'}],
  ['normative keyword in a procedure',{directive:'Peers MUST queue frames.'}],
  ['non-refused field',{title:'An invented title'}],
  ['quotation',{rationale:'one two three four five six seven eight nine ten eleven twelve'}],
  ['long directive',{directive:Array(41).fill('queue').join(' ')}],
])test(`shorten refuses ${label} and retains the original unit`,t=>{
  const f=shorteningFixture(t);Object.assign(f.updates[2].fields,patch);writeFileSync(f.reply,JSON.stringify({updates:f.updates}));
  const r=f.shorten();assert.equal(r.status,1,r.stdout);
  const after=JSON.parse(readFileSync(join(f.copy,'RFC9991/RFC9991-2.json')));
  assert.deepEqual(after.units[2],f.rawData.units[2]);assert.equal(after.units[0].directive,'Peers MUST validate tokens.');
  const refused=JSON.parse(readFileSync(join(f.copy,'shorten-refused.json'))).refused;
  assert.deepEqual(refused.map(r=>r.code),[f.rawData.units[2].code]);assert.ok(refused[0].messages.length);
  assert.equal(readFileSync(f.prompts,'utf8').trim().split('\n').length,1);
});

test('shorten rejects changed negation and duplicate, missing or invented corrections',t=>{
  for(const mode of ['negation','duplicate','missing','invented','empty']) {
    const f=shorteningFixture(t),updates=structuredClone(f.updates);
    if(mode==='negation')updates[1].fields.directive='Peers MUST reuse expired tokens.';
    if(mode==='duplicate')updates.push(updates[1]);
    if(mode==='missing')updates.splice(1,1);
    if(mode==='invented')updates[1].code='RFC9991-2-INVENTED';
    writeFileSync(f.reply,JSON.stringify(mode==='empty'?{}:{updates}));
    assert.equal(f.shorten().status,1,mode);
    assert.deepEqual(JSON.parse(readFileSync(join(f.copy,'RFC9991/RFC9991-2.json'))).units[1],f.rawData.units[1],mode);
    assert.equal(readFileSync(f.prompts,'utf8').trim().split('\n').length,1,mode);
  }
});

test('shorten preserves citation-only refusals without spending and refuses existing or nested outputs',t=>{
  const f=shorteningFixture(t),raw=JSON.parse(readFileSync(f.path));raw.units=[{...f.rawData.units[4],citation:{...f.rawData.units[4].citation,lines:[1,200]}}];writeFileSync(f.path,JSON.stringify(raw));
  const out=join(f.root,'citation-map');assert.equal(f.run('merge','--raw',f.raw,'--out',out,'--sources',f.sources,'--mixed-models').status,1);
  const report=join(out,'merge-refused.json');
  const run=copy=>f.run('shorten','--refused',report,'--raw',f.raw,'--out',copy);
  for(const copy of [f.raw,join(f.raw,'nested')])assert.equal(run(copy).status,1);
  assert.equal(run(f.copy).status,1);assert.ok(!readdirSync(f.root).includes('prompts.jsonl'));
  assert.deepEqual(JSON.parse(readFileSync(join(f.copy,'RFC9991/RFC9991-2.json'))),raw);
  assert.match(JSON.parse(readFileSync(join(f.copy,'shorten-refused.json'))).refused[0].messages.join('; '),/citation/);
});

test('PROCEDURE labels are refused by the shared RFC gate',async t=>{
  const {rfcUnitFaults}=await import('../ops/design_map_rfc.mjs'),f=rfcFixture(t);
  const unit={...f.units[0],kind:'mechanism',requirement:'PROCEDURE',directive:'PROCEDURE: Queue frames.'};
  assert.match(rfcUnitFaults(unit).join('; '),/label/);
});

for(const requirement of ['MUST','MUST NOT','SHOULD','SHOULD NOT','MAY','REQUIRED','SHALL','SHALL NOT','RECOMMENDED','NOT RECOMMENDED','OPTIONAL'])test(`shortening keeps the exact RFC keyword ${requirement}`,async()=>{
  const {applyShortening}=await import('../ops/design_map_shorten.mjs'),{rfcUnitFaults}=await import('../ops/design_map_rfc.mjs');
  const unit={code:'RFC9991-2-TOKENS',title:'Tokens',directive:`Peers ${requirement} validate tokens.`,check:'Observe validation.',tags:[],requirement,
    kind:['MUST','MUST NOT','REQUIRED','SHALL','SHALL NOT'].includes(requirement)?'rule':'heuristic',confidence:'stated'};
  const check=entries=>({faults:entries.flatMap(e=>rfcUnitFaults(e)),quotations:[]});
  assert.deepEqual(applyShortening(unit,{directive:`Clients ${requirement} inspect tokens.`},['directive'],check).messages,[]);
  const wrong=requirement==='MAY'?'MUST':'MAY';
  const result=applyShortening(unit,{directive:`Clients ${wrong} inspect tokens.`},['directive'],check);
  assert.match(result.messages.join('; '),/strength/);assert.deepEqual(result.unit,unit);
});

test('shorten batches once per provider turn and stops at the cumulative cap with outstanding units recorded',async t=>{
  const f=shorteningFixture(t),{runShorten}=await import('../ops/design_map_shorten.mjs');let calls=0;
  const result=await runShorten({raw:f.raw,out:f.copy,refused:f.refused,batch:1,cap:0.2},{report:()=>{},
    headroom:async()=>({readings:{claude:{windows:[{label:'7d',pct:1},{label:'5h',pct:1}]}}}),
    invoke:async options=>{
      calls++;const input=JSON.parse(options.prompt.match(/<units>\n([\s\S]*?)\n<\/units>/)[1]);assert.equal(input.length,1);
      return {code:0,stdout:JSON.stringify({structured_output:{updates:[f.updates.find(u=>u.code===input[0].code)]},total_cost_usd:0.1})};
    }});
  assert.equal(calls,2);assert.equal(result.rewritten,2);assert.equal(result.spent,0.2);assert.equal(result.stop,'cap reached');
  assert.equal(result.refused.length,1);assert.equal(JSON.parse(readFileSync(join(f.copy,'shorten-refused.json'))).refused.length,1);
  assert.equal(readFileSync(join(f.copy,'shorten-log.jsonl'),'utf8').trim().split('\n').length,2);
});

test('shorten refuses symlinked raw content and output aliases into the input before spending',t=>{
  const f=shorteningFixture(t),alias=join(f.root,'raw-alias');symlinkSync(f.raw,alias);
  let r=f.run('shorten','--raw',f.raw,'--out',join(alias,'nested'),'--refused',f.refused);
  assert.equal(r.status,1);assert.match(r.stderr,/outside|symlink|subdirectory/);
  assert.ok(!readdirSync(f.raw).includes('nested'));
  symlinkSync(f.path,join(f.raw,'linked.json'));r=f.shorten();assert.equal(r.status,1);assert.match(r.stderr,/symlink/);
  assert.ok(!readdirSync(f.root).includes('prompts.jsonl'));assert.ok(!readdirSync(f.root).includes('shortened-raw'));
});

test('shorten edits the same direct raw files merge reads, leaving nested backups unchanged',t=>{
  const f=shorteningFixture(t),backup=join(f.raw,'RFC9991/zbackup/copy.json'),before=readFileSync(f.path,'utf8');
  mkdirSync(join(backup,'..'),{recursive:true});writeFileSync(backup,before);
  ok(f.shorten());
  assert.equal(readFileSync(join(f.copy,'RFC9991/zbackup/copy.json'),'utf8'),before);
  const primary=JSON.parse(readFileSync(join(f.copy,'RFC9991/RFC9991-2.json')));
  assert.equal(primary.units[0].directive,'Peers MUST validate tokens.');
  const out=join(f.root,'recovered-backup-map');ok(f.run('merge','--raw',f.copy,'--out',out,'--sources',f.sources,'--mixed-models'));
  assert.deepEqual(JSON.parse(readFileSync(join(out,'merge-refused.json'))).refused,[]);
});

test('shorten spends nothing on citation faults even when text fields also need repair',t=>{
  const f=shorteningFixture(t),data=JSON.parse(readFileSync(f.path));
  data.units=[{...data.units[0],citation:{...data.units[0].citation,lines:[1,200]}}];writeFileSync(f.path,JSON.stringify(data));
  const out=join(f.root,'unrepairable-map');assert.equal(f.run('merge','--raw',f.raw,'--out',out,'--sources',f.sources,'--mixed-models').status,1);
  const result=f.run('shorten','--raw',f.raw,'--out',f.copy,'--refused',join(out,'merge-refused.json'));
  assert.equal(result.status,1);assert.ok(!readdirSync(f.root).includes('prompts.jsonl'));
  assert.deepEqual(JSON.parse(readFileSync(join(f.copy,'RFC9991/RFC9991-2.json'))),data);
  const report=JSON.parse(readFileSync(join(f.copy,'shorten-refused.json')));assert.equal(report.refused.length,1);
  assert.match(report.refused[0].messages.join('; '),/citation/);assert.match(report.refused[0].messages.join('; '),/40/);
});

// Lint intake uses real adopted repositories and isolated external-provider stubs.
function lintFixture(t) {
  const f=pipelineFixture(t),map=join(f.root,'lint-map'),cfgFile=join(f.root,'.orbit/config.json');
  const cfg=JSON.parse(readFileSync(cfgFile));writeFileSync(cfgFile,JSON.stringify({...cfg,designMap:{dir:'lint-map'}}));
  const reply={units:[{title:'Track effects',directive:'Reject untracked effects.',domain:'code-design-and-refactoring'}]};
  writeFileSync(join(f.bin,'claude'),`#!${process.execPath}\nimport fs from 'node:fs';let prompt='';for await(const c of process.stdin)prompt+=c;
fs.appendFileSync(${JSON.stringify(f.prompts)},JSON.stringify({prompt,args:process.argv.slice(2),cwd:process.cwd(),chain:process.env.CHAIN_SESSION_ID??null})+'\\n');
console.log(JSON.stringify({structured_output:JSON.parse(process.env.LINT_REPLY??${JSON.stringify(JSON.stringify(reply))}),total_cost_usd:0.01}));\n`,{mode:0o755});
  return {...f,map,cfgFile,distill:(...args)=>f.run('distill','--class','lint',f.root,...args),
    rows:()=>designMap.readMap(map),promptsRead:()=>{try{return readFileSync(f.prompts,'utf8').trim().split('\n').map(JSON.parse);}catch{return [];}}};
}

test('lint intake discovers two configs, cites enabled rules and only asks a model for unknown meanings',t=>{
  const f=lintFixture(t);
  writeFileSync(join(f.root,'.eslintrc.json'),'{\n  "rules": {\n    "no-console": "warn",\n    "eqeqeq": ["error", "always"],\n    "custom/track-effects": "error",\n    "no-alert": "off",\n    "no-debugger": [0]\n  }\n}\n');
  writeFileSync(join(f.root,'biome.jsonc'),'{\n // explicit project boundaries\n "linter": {"rules": {"suspicious": {\n   "noDebugger": "error",\n   "noConsole": "off",\n }}},\n}\n');
  ok(f.distill());const {entries,faults}=f.rows();assert.deepEqual(faults,[]);
  assert.deepEqual(entries.map(e=>e.code),['LINT-BIOME-NODEBUGGER','LINT-ESLINT-CUSTOM_TRACK_EFFECTS','LINT-ESLINT-EQEQEQ','LINT-ESLINT-NO_CONSOLE']);
  const consoleRule=entries.find(e=>e.code==='LINT-ESLINT-NO_CONSOLE');
  assert.equal(consoleRule.directive,'Avoid console logging.');assert.equal(consoleRule.check,'eslint .');
  assert.equal(consoleRule.kind,'rule');assert.equal(consoleRule.confidence,'stated');assert.equal(consoleRule.domain,'code-design-and-refactoring');
  assert.equal(consoleRule.citations[0].file,'.eslintrc.json');assert.deepEqual(consoleRule.citations[0].lines,[3,3]);
  const biome=entries.find(e=>e.code==='LINT-BIOME-NODEBUGGER');assert.deepEqual(biome.citations[0].lines,[4,4]);
  assert.match(entries.find(e=>e.code==='LINT-ESLINT-EQEQEQ').applies_when,/always/);
  const prompts=f.promptsRead();assert.equal(prompts.length,1);assert.match(prompts[0].prompt,/custom\/track-effects/);
  assert.doesNotMatch(prompts[0].prompt,/no-console/);assert.notEqual(prompts[0].cwd,f.root);assert.equal(prompts[0].chain,null);
  assert.ok(prompts[0].args.includes('--tools'));assert.match(entries.find(e=>e.code.includes('CUSTOM')).directive,/Reject untracked effects/);
  ok(f.run('lint','--dir',f.map,'--sources',f.root));assert.match(ok(f.run('search','console','--dir',f.map)),/LINT-ESLINT-NO_CONSOLE/);
});

test('lint intake reads Ruff, golangci, Cargo Clippy, Sonar profile and EditorConfig rules without provider turns',t=>{
  const f=lintFixture(t);
  writeFileSync(join(f.root,'ruff.toml'),'[lint]\nselect = [\n "F401",\n "E501",\n "F841",\n]\nignore = ["E501"]\n');
  writeFileSync(join(f.root,'.golangci.yml'),'version: "2"\nlinters:\n  default: none\n  enable:\n    - errcheck\n    - govet\n  disable: [govet]\n');
  writeFileSync(join(f.root,'Cargo.toml'),'[package]\nname = "fixture"\n[lints.clippy]\nunwrap_used = "deny"\nexpect_used = { level = "allow" }\n');
  writeFileSync(join(f.root,'clippy.toml'),'cognitive-complexity-threshold = 20\n');
  writeFileSync(join(f.root,'sonar-rules.json'),'{"rules":[\n {"key":"javascript:S3776","active":true},\n {"key":"javascript:S9999","active":false}\n]}\n');
  writeFileSync(join(f.root,'.editorconfig'),'root = true\n\n[*.py]\nindent_style = space\ntrim_trailing_whitespace = true\ninsert_final_newline = unset\n');
  ok(f.distill());const {entries,faults}=f.rows();assert.deepEqual(faults,[]);
  assert.deepEqual(entries.map(e=>e.code),['LINT-CLIPPY-UNWRAP_USED','LINT-EDITORCONFIG-INDENT_STYLE','LINT-EDITORCONFIG-TRIM_TRAILING_WHITESPACE','LINT-GOLANGCI-ERRCHECK','LINT-RUFF-F401','LINT-RUFF-F841','LINT-SONAR-JAVASCRIPT_S3776']);
  assert.equal(f.promptsRead().length,0);
  for(const [code,line,command] of [['LINT-RUFF-F401',3,'ruff check .'],['LINT-CLIPPY-UNWRAP_USED',4,'cargo clippy'],['LINT-GOLANGCI-ERRCHECK',5,'golangci-lint run'],['LINT-SONAR-JAVASCRIPT_S3776',2,'sonar-scanner'],['LINT-EDITORCONFIG-INDENT_STYLE',4,'editorconfig-checker']]) {
    const e=entries.find(e=>e.code===code);assert.deepEqual(e.citations[0].lines,[line,line]);assert.equal(e.check,command);
  }
  assert.match(entries.find(e=>e.code==='LINT-EDITORCONFIG-INDENT_STYLE').applies_when,/\*\.py/);
  assert.match(entries.find(e=>e.code==='LINT-EDITORCONFIG-INDENT_STYLE').directive,/spaces/i);
  ok(f.run('lint','--dir',f.map,'--sources',f.root));
});

test('lint intake parses literal flat ESLint, handles overrides and combines scoped duplicate citations',t=>{
  const f=lintFixture(t);
  writeFileSync(join(f.root,'eslint.config.mjs'),`export default [\n {rules: {'no-console': 'error', 'no-debugger': 'error'}},\n {rules: {'no-debugger': 'off'}},\n {files: ['tests/**'], rules: {'no-console': 'warn'}},\n];\n`);
  ok(f.distill());const {entries,faults}=f.rows();assert.deepEqual(faults,[]);assert.equal(entries.length,1);
  assert.equal(entries[0].code,'LINT-ESLINT-NO_CONSOLE');assert.equal(entries[0].citations.length,2);
  assert.deepEqual(entries[0].citations.map(c=>c.lines),[[2,2],[4,4]]);assert.match(entries[0].applies_when,/tests\/\*\*/);
  ok(f.distill());assert.equal(f.rows().entries.length,1);
});

test('lint intake refuses external or symlinked project maps before model calls or writes',t=>{
  const f=lintFixture(t),shared=fixture(t).dir;writeFileSync(join(f.root,'.eslintrc.json'),'{"rules":{"custom/rule":"error"}}');
  const cfg=JSON.parse(readFileSync(f.cfgFile));writeFileSync(f.cfgFile,JSON.stringify({...cfg,designMap:{dir:shared}}));
  const before=ok(f.run('hash','--dir',shared));let result=f.distill();assert.equal(result.status,1);assert.match(result.stderr,/project.*map|shared|repository/i);
  assert.equal(ok(f.run('hash','--dir',shared)),before);assert.equal(f.promptsRead().length,0);
  writeFileSync(f.cfgFile,JSON.stringify({...cfg,designMap:{dir:'linked-map'}}));symlinkSync(shared,join(f.root,'linked-map'));
  result=f.distill();assert.equal(result.status,1);assert.match(result.stderr,/symlink/i);assert.equal(f.promptsRead().length,0);
});

test('lint intake treats configs as data, refuses unsupported input and invalid model output without publishing',t=>{
  const f=lintFixture(t),file=join(f.root,'eslint.config.js');
  writeFileSync(file,`require('node:fs').writeFileSync('executed', 'bad'); module.exports = {rules: {'no-console':'error'}};`);
  let result=f.distill();assert.equal(result.status,1);assert.match(result.stderr,/literal|unsupported/i);
  assert.ok(!readdirSync(f.root).includes('executed'));assert.ok(!readdirSync(f.root).includes('lint-map'));
  rmSync(file);writeFileSync(join(f.root,'ruff.toml'),'[lint]\nselect = ["F"]\n');
  result=f.distill();assert.equal(result.status,1);assert.match(result.stderr,/selector|explicit|expand/i);assert.ok(!readdirSync(f.root).includes('lint-map'));
  rmSync(join(f.root,'ruff.toml'));writeFileSync(join(f.root,'.eslintrc.json'),'{"rules":{"custom/rule":"error"}}');
  f.env.LINT_REPLY=JSON.stringify({units:[{title:'Bad',directive:'',domain:'invented'}]});
  result=f.distill();assert.equal(result.status,1);assert.match(result.stderr,/directive|domain|invalid/i);
  assert.ok(!readdirSync(f.map).includes('entries'));
});

test('lint intake removes disabled rules on refresh and preserves unrelated project entries',t=>{
  const f=lintFixture(t),file=join(f.root,'.eslintrc.yaml');writeFileSync(file,'rules:\n  no-console: warn\n');ok(f.distill());
  f.put(f.entries[0],join(f.map,'entries',f.entries[0].domain,f.entries[0].code+'.md'));
  writeFileSync(file,'rules:\n  no-console: off\n');ok(f.distill());
  assert.deepEqual(f.rows().faults,[]);assert.deepEqual(f.rows().entries.map(e=>e.code),['TEST-1-RULE']);
  assert.equal(f.promptsRead().length,0);
});

test('lint intake reads pyproject and Sonar XML with exact citation lines and retains false EditorConfig settings',t=>{
  const f=lintFixture(t);
  writeFileSync(join(f.root,'pyproject.toml'),'[project]\nname = "fixture"\n[tool.ruff.lint]\nselect = ["F401"]\n');
  writeFileSync(join(f.root,'sonar-profile.xml'),'<profile>\n<rules>\n<rule>\n<repositoryKey>javascript</repositoryKey>\n<key>S3776</key>\n<priority>MAJOR</priority>\n</rule>\n</rules>\n</profile>\n');
  writeFileSync(join(f.root,'.editorconfig'),'[*]\ntrim_trailing_whitespace = false\n');
  ok(f.distill());const rows=f.rows();assert.deepEqual(rows.faults,[]);assert.equal(rows.entries.length,3);
  assert.deepEqual(rows.entries.find(e=>e.code==='LINT-RUFF-F401').citations[0].lines,[4,4]);
  assert.deepEqual(rows.entries.find(e=>e.code==='LINT-SONAR-JAVASCRIPT_S3776').citations[0].lines,[5,5]);
  assert.match(rows.entries.find(e=>e.code==='LINT-EDITORCONFIG-TRIM_TRAILING_WHITESPACE').directive,/preserve|retain/i);
  assert.equal(f.promptsRead().length,0);
});

test('lint intake refuses model metadata injection and ambiguous sanitized rule codes',t=>{
  const f=lintFixture(t),file=join(f.root,'.eslintrc.json');
  writeFileSync(file,'{"rules":{"custom/rule":"error"}}');
  f.env.LINT_REPLY=JSON.stringify({units:[{title:'A rule',directive:'Check effects.',domain:'code-design-and-refactoring',code:'LINT-ESLINT-NO_CONSOLE'}]});
  let result=f.distill();assert.equal(result.status,1);assert.match(result.stderr,/invalid|unexpected|metadata/i);
  assert.ok(!readdirSync(f.map).includes('entries'));
  writeFileSync(file,'{"rules":{"custom/rule":"error","custom-rule":"error"}}');
  result=f.distill();assert.equal(result.status,1);assert.match(result.stderr,/collision/);assert.equal(f.promptsRead().length,1);
});

test('lint intake can re-enable a sole rule after an empty refresh',t=>{
  const f=lintFixture(t),file=join(f.root,'.eslintrc.json');
  writeFileSync(file,'{"rules":{"no-console":"warn"}}');ok(f.distill());
  writeFileSync(file,'{"rules":{"no-console":"off"}}');ok(f.distill());
  writeFileSync(file,'{"rules":{"no-console":"error"}}');ok(f.distill());
  assert.deepEqual(f.rows().faults,[]);assert.equal(f.rows().entries.length,1);
});

test('lint intake resolves relative project-map paths in its input worktree without writing the main checkout',t=>{
  const f=lintFixture(t),worktree=join(f.root,'child-worktree');
  ok(spawnExited('git',['add','.orbit/config.json'],{cwd:f.root,env:f.env,encoding:'utf8'}));
  ok(spawnExited('git',['-c','user.name=t','-c','user.email=t@t','-c','commit.gpgsign=false','commit','-m','local map'],{cwd:f.root,env:f.env,encoding:'utf8'}));
  ok(spawnExited('git',['worktree','add','-b','lint-fixture',worktree],{cwd:f.root,env:f.env,encoding:'utf8'}));
  writeFileSync(join(worktree,'.eslintrc.json'),'{"rules":{"no-console":"warn"}}');
  ok(f.run('distill','--class','lint',worktree));
  assert.equal(designMap.readMap(join(worktree,'lint-map')).entries.length,1);assert.ok(!readdirSync(f.root).includes('lint-map'));
});

test('lint intake keeps EditorConfig meanings conditional across differing scopes and honors same-scope unset',t=>{
  const f=lintFixture(t);writeFileSync(join(f.root,'.editorconfig'),'[*]\nindent_style = space\n[Makefile]\nindent_style = tab\n[*.py]\ntrim_trailing_whitespace = true\n[*.py]\ntrim_trailing_whitespace = unset\n');
  ok(f.distill());const rows=f.rows().entries;assert.equal(rows.length,1);
  assert.match(rows[0].directive,/configured.*scope|scope.*configured/i);assert.match(rows[0].applies_when,/space/);assert.match(rows[0].applies_when,/tab/);
  assert.deepEqual(rows[0].citations.map(c=>c.lines),[[2,2],[4,4]]);
});

test('lint intake asks the unknown-rule provider for prototype-named rule ids',t=>{
  const f=lintFixture(t);writeFileSync(join(f.root,'.eslintrc.json'),'{"rules":{"constructor":"error"}}');
  ok(f.distill());assert.equal(f.promptsRead().length,1);assert.equal(f.rows().entries[0].directive,'Reject untracked effects.');
});

for(const domain of ['security','code-design-and-refactoring'])test(`lint intake refuses an unowned existing rule code in ${domain} without replacing it`,t=>{
  const f=lintFixture(t),entry={...f.entries[0],code:'LINT-ESLINT-NO_CONSOLE',domain};
  f.put(entry,join(f.map,'entries',domain,entry.code+'.md'));const before=ok(f.run('hash','--dir',f.map));
  writeFileSync(join(f.root,'.eslintrc.json'),'{"rules":{"no-console":"warn"}}');
  const result=f.distill();assert.equal(result.status,1);assert.match(result.stderr,/unowned|already exists|collision/i);
  assert.equal(ok(f.run('hash','--dir',f.map)),before);assert.deepEqual(f.rows().faults,[]);
});

test('lint intake preserves structured configuration options without prose-quotation faults and still checks source bounds',t=>{
  const f=lintFixture(t);writeFileSync(join(f.root,'.eslintrc.json'),JSON.stringify({rules:{'no-console':['warn',{allow:['debug','info','log','warn','error','trace','time','timeEnd','group','groupEnd','assert','table','count','clear']} ]}}));
  ok(f.distill());ok(f.run('lint','--dir',f.map,'--sources',f.root));
  const e=f.rows().entries[0];f.put({...e,citations:e.citations.map(c=>({...c,lines:[999,999]}))},join(f.map,e.path));
  const result=f.run('lint','--dir',f.map,'--sources',f.root);assert.equal(result.status,1);assert.match(result.stderr,/outside|source/);
});

test('lint intake ignores commented XML rules and reads dotted Ruff TOML declarations',t=>{
  const f=lintFixture(t);writeFileSync(join(f.root,'ruff.toml'),'lint.select = ["F401"]\n');
  writeFileSync(join(f.root,'sonar-profile.xml'),'<profile><rules>\n<!-- <rule><repositoryKey>javascript</repositoryKey><key>S9999</key></rule> -->\n<rule><repositoryKey>javascript</repositoryKey><key>S3776</key></rule>\n</rules></profile>\n');
  ok(f.distill());assert.equal(f.promptsRead().length,0);
  assert.deepEqual(f.rows().entries.map(e=>e.code),['LINT-RUFF-F401','LINT-SONAR-JAVASCRIPT_S3776']);
  assert.deepEqual(f.rows().entries.find(e=>e.code==='LINT-SONAR-JAVASCRIPT_S3776').citations[0].lines,[3,3]);
});

// The validation record (docs/DESIGN-MAP.md, Validation record): build commands write it beside the map, a read
// trusts it for the generality scan only while it names the bytes just read under today's scanner, and no read
// writes it. A project map of four corpus entries carries the scan; the hash counter observes real SHA-256 work
// as the `project-map cold retrieval:` tests do: `validation` (a repeated corpus word, hashed once per scanner)
// and every bare candidate word or window (only the scanner hashes those), without replacing any result.
function recordFixture(t) {
  const f=fixture(t),pdir=join(f.root,'project-map'),files=writeCorpus(pdir,4),guard=join(f.root,'hash-count.mjs'),counts=join(f.root,'counts.jsonl');
  writeFileSync(guard,`import crypto from 'node:crypto';import fs from 'node:fs';import {syncBuiltinESMExports} from 'node:module';
let validation=0,words=0;const create=crypto.createHash;
crypto.createHash=function(...args){const hash=create(...args),update=hash.update;hash.update=function(value,...rest){
  if(value==='validation')validation++;if(typeof value==='string'&&/^[a-z0-9]+$/.test(value))words++;return update.call(this,value,...rest);};return hash;};
syncBuiltinESMExports();process.on('exit',()=>fs.appendFileSync(${JSON.stringify(counts)},JSON.stringify({validation,words})+'\\n'));`);
  const node=(...args)=>spawnExited(process.execPath,args,{env:f.env,cwd:f.root,encoding:'utf8'});
  const run=(...args)=>node(cli,...args,'--dir',pdir);
  // A counted read of the project map through the CLI, with the scanner's hash work of that one process.
  const read=(...args)=>{const r=node('--import',guard,cli,...args,'--dir',pdir);
    return {...r,...JSON.parse(readFileSync(counts,'utf8').trim().split('\n').at(-1))};};
  const record=join(pdir,'index-validation.json'),entry=join(pdir,files[0].path);
  return {...f,pdir,files,node,run,read,record,entry,hash:()=>ok(run('hash')),saved:()=>JSON.parse(readFileSync(record,'utf8'))};
}
// Built from parts so the repository scan (tests/scan.test.mjs) does not read the fixture path as a real one.
const privateHome='/'+['Users','fixture-person','private'].join('/');
const scanned=r=>{assert.equal(r.status,0,r.stderr||r.stdout);assert.ok(r.validation>=1&&r.words>0,`expected the full scan, hashed validation ${r.validation} times and ${r.words} candidates`);};
const trusted=r=>{assert.equal(r.status,0,r.stderr||r.stdout);assert.equal(r.validation,0,'a current record skips the generality scan');assert.equal(r.words,0,'a current record hashes no candidate');};

test('validation record: hash writes the record with the map hash and the scanner digest, and split and embed keep it current',t=>{
  const f=recordFixture(t),hash=f.hash();
  assert.ok(lstatSync(f.record).isFile());
  let saved=f.saved();
  assert.deepEqual(Object.keys(saved).sort(),['entries_hash','hash','scanner','validated_at','version']);
  assert.equal(saved.version,2);assert.equal(saved.hash,hash);assert.equal(saved.scanner,scannerDigest());
  // The record names the parsed entries hash wrote to index.json, by index-terms.json's fingerprint rule.
  assert.equal(saved.entries_hash,JSON.parse(readFileSync(join(f.pdir,'index-terms.json'))).entries_hash);
  assert.equal(new Date(saved.validated_at).toISOString(),saved.validated_at);
  assert.match(saved.scanner,/^[a-f0-9]{64}$/);assert.notEqual(scannerDigest([...DENYLIST,[4,'0'.repeat(64)]]),saved.scanner,'a denylist addition changes the digest');
  // Each build command records the hash of the bytes it indexed.
  writeFileSync(f.entry,readFileSync(f.entry,'utf8')+'\nSplit prose.\n');
  ok(f.run('split','--seed','7','--held-out','25'));saved=f.saved();
  assert.notEqual(saved.hash,hash);assert.equal(saved.hash,JSON.parse(readFileSync(join(f.pdir,'map.json'))).hash);
  writeFileSync(f.entry,readFileSync(f.entry,'utf8')+'\nEmbed prose.\n');
  const stub=embeddingStub(f);ok(f.run('embed','--model','fixture-model','--command',stub.command));
  const embedded=f.saved();assert.notEqual(embedded.hash,saved.hash);
  assert.equal(embedded.hash,JSON.parse(readFileSync(join(f.pdir,'index-embeddings.json'))).hash);assert.equal(embedded.scanner,scannerDigest());
  // A faulting map gets no record: the record says a full read passed.
  writeFileSync(f.entry,readFileSync(f.entry,'utf8')+'\n'+privateHome+'\n');
  let refused=f.run('hash');assert.equal(refused.status,1);assert.match(refused.stderr,/project generality/);assert.ok(!refused.stderr.includes('fixture-person'));
  assert.deepEqual(f.saved(),embedded);
  // The build commands and lint scan whatever the record says, so a forged record is never laundered into a fresh one.
  const tampered=designMap.readMap(f.pdir,{record:false});
  const forged=JSON.stringify(designMap.validationRecord(designMap.mapHash(tampered.files),tampered.entries));
  writeFileSync(f.record,forged);
  assert.equal(f.run('list').status,0,'a read trusts the forged record');
  for(const args of [['hash'],['split','--seed','7','--held-out','25'],['embed','--model','fixture-model','--command',stub.command],['lint']]) {
    refused=f.run(...args);assert.equal(refused.status,1,args.join(' '));assert.match(refused.stderr,/project generality/);assert.ok(!refused.stderr.includes('fixture-person'));
    assert.equal(readFileSync(f.record,'utf8'),forged,`${args[0]} leaves the forged record alone`);
  }
});

test('validation record: a current record skips the generality scan; stale, malformed, mismatched, symlinked or missing records restore it',t=>{
  const f=recordFixture(t);
  scanned(f.read('list'));
  f.hash();const current=readFileSync(f.record,'utf8'),original=readFileSync(f.entry);
  trusted(f.read('list'));
  const r=f.read('search','validation','--json');trusted(r);assert.ok(JSON.parse(r.stdout).length>=1);
  // Stale: the bytes changed after the record. The read still succeeds, with the full scan, and says nothing of the record.
  writeFileSync(f.entry,original+'\nChanged after hash.\n');
  let read=f.read('list');scanned(read);assert.equal(read.stderr,'');
  writeFileSync(f.entry,original);trusted(f.read('list'));
  const saved=JSON.parse(current);
  for(const [name,content] of [['malformed','{broken'],['other version',JSON.stringify({...saved,version:3})],['another hash',JSON.stringify({...saved,hash:'0'.repeat(64)})],
      ['another scanner (a changed denylist)',JSON.stringify({...saved,scanner:scannerDigest([...DENYLIST,[4,'0'.repeat(64)]])})],['an array',JSON.stringify([saved])]]) {
    writeFileSync(f.record,content);read=f.read('list');scanned(read);assert.equal(read.stderr,'',name);
  }
  rmSync(f.record);symlinkSync(join(f.pdir,'map.json'),f.record);read=f.read('list');scanned(read);assert.equal(read.stderr,'');
  unlinkSync(f.record);read=f.read('list');scanned(read);assert.equal(read.stderr,'');assert.equal(existsSync(f.record),false,'a read never creates the record');
  writeFileSync(f.record,current);trusted(f.read('list'));
  // A prohibited name added after hash: the hash no longer matches, so the full scan runs and refuses it without echoing it.
  writeFileSync(f.entry,original+'\n'+privateHome+'\n');
  read=f.read('list');assert.equal(read.status,1);assert.match(read.stderr,/project generality: a home folder that names someone/);
  assert.ok(!read.stderr.includes('fixture-person')&&!read.stderr.includes('index-validation'));assert.ok(read.words>0);
  assert.equal(readFileSync(f.record,'utf8'),current,'a refused read leaves the record alone');
});

test('validation record: no read writes or repairs it',t=>{
  const f=recordFixture(t);
  adoptFixture(f.root,{backlog:false,chain:false,adapter:false,extra:{designMap:{dir:'map'},projectMap:{dir:'project-map'}}});
  ok(f.node(cli,'hash','--dir',f.dir));f.hash();
  const files=[join(f.dir,'index-validation.json'),f.record];
  const snapshot=()=>files.map(file=>{const stat=statSync(file);return [readFileSync(file,'utf8'),stat.mtimeMs,stat.ino];});
  const before=snapshot();
  const mcp=[{jsonrpc:'2.0',id:0,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'fixture',version:'1'}}},
    {jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'search',arguments:{query:'validation',source:'all'}}},
    {jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'get',arguments:{code:f.files[0].entry.code,source:'project'}}},
    {jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'directives',arguments:{domain:'concurrency',budget:200}}}];
  const task={id:'EN-ABCDEFGHIJKL',title:'Fixture',kind:'feature'};
  const reads=()=>{
    ok(f.run('search','validation','--json'));ok(f.run('list'));ok(f.run('render','directives','--domain','reliability-and-operations','--max','2'));
    ok(f.node(cli,'lint','--dir',f.dir));
    ok(spawnExited(join(repo,'bin/orbit'),['design-map','search','--map','all','validation','--json'],{env:f.env,cwd:f.root,encoding:'utf8'}));
    const brief=spawnExited(process.execPath,[join(repo,'ops/task_brief.mjs'),task.id,'--design-map',f.root],{env:f.env,cwd:f.root,input:JSON.stringify({data:[task]}),encoding:'utf8'});
    assert.equal(brief.status,0,brief.stderr);assert.match(brief.stdout,/--map project/);
    const session=spawnExited(process.execPath,[cli,'mcp','--dir',f.dir,'--project-dir',f.pdir],{env:f.env,cwd:f.root,input:mcp.map(m=>JSON.stringify(m)).join('\n')+'\n',encoding:'utf8'});
    assert.equal(session.status,0,session.stderr);
    for(const line of session.stdout.trim().split('\n').slice(1))assert.equal(JSON.parse(line).result.isError,false,line);
  };
  reads();assert.deepEqual(snapshot(),before);
  for(const file of files)unlinkSync(file);
  reads();assert.deepEqual(files.map(existsSync),[false,false],'reads never repair a missing record');
});

// The entries file (docs/DESIGN-MAP.md, Validation record): a version 2 record also names the entries its build parsed
// into index.json, so a read that trusts it takes them from there instead of parsing each entry's YAML. Each counted
// read runs the CLI with tests/helpers/count-readmap-hook.mjs, which reports the YAML `parse` calls of every readMap
// pass in that process, and with the record fixture's hash counter, which shows whether the scan ran.
const readmapHook=pathToFileURL(join(repo,'tests/helpers/count-readmap-hook.mjs')).href;
function entriesFixture(t) {
  const f=recordFixture(t),passes=join(f.root,'passes.jsonl'),guard=join(f.root,'hash-count.mjs'),counts=join(f.root,'counts.jsonl');
  const counted=(...args)=>{
    writeFileSync(passes,'');writeFileSync(counts,'');
    const r=spawnExited(process.execPath,['--import',readmapHook,'--import',guard,cli,...args,'--dir',f.pdir],{env:{...f.env,DISPATCH_BENCH_PASSES:passes},cwd:f.root,encoding:'utf8'});
    return {...r,parses:readFileSync(passes,'utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line).parses),
      ...JSON.parse(readFileSync(counts,'utf8').trim())};
  };
  return {...f,counted,index:join(f.pdir,'index.json')};
}
// A served read: the entries file stood in for every YAML parse and the record for the scan.
const served=r=>{trusted(r);assert.deepEqual(r.parses,[0],'a current record with its index.json parses no entry');return r.stdout;};
const parsedAll=r=>{assert.equal(r.status,0,r.stderr||r.stdout);assert.equal(r.stderr,'');assert.deepEqual(r.parses,[4],'every entry is parsed');return r.stdout;};

test('entries file: a current record with its index.json serves the parsed entries, and lint and the build commands still parse',t=>{
  const f=entriesFixture(t);
  const list=parsedAll(f.counted('list','--json'));
  f.hash();const index=()=>[readFileSync(f.index,'utf8'),statSync(f.index).mtimeMs],before=index();
  assert.equal(served(f.counted('list','--json')),list,'the same entries as a parse of the entry files');
  assert.ok(JSON.parse(served(f.counted('search','validation','--json'))).length>=1);
  // render scans the entries it renders on a record-trusted read, as `get` scans what it returns; it parses none.
  const rendered=f.counted('render','directives','--domain','reliability-and-operations','--max','2');
  assert.equal(rendered.status,0,rendered.stderr);assert.deepEqual(rendered.parses,[0]);assert.ok(rendered.validation>0);
  assert.match(rendered.stdout,/^PH\d-S1-VALIDATION: /);
  assert.deepEqual(index(),before,'a read never writes index.json');
  // The walk still refuses links and special files, which the map hash does not cover, on a served read.
  const link=join(f.pdir,'entries','reliability-and-operations','notes.txt');symlinkSync(join(f.pdir,'map.json'),link);
  const refused=f.counted('list');assert.equal(refused.status,1);assert.match(refused.stderr,/notes\.txt: symlink is not allowed/);assert.deepEqual(refused.parses,[0]);
  unlinkSync(link);
  // lint and the commands that write the record parse and scan whatever the record says. (lint then refuses the
  // synthetic corpus for its missing sources folder, after the read.)
  const linted=f.counted('lint');assert.deepEqual(linted.parses,[4]);assert.ok(linted.validation>=1&&linted.words>0);
  assert.match(linted.stderr,/missing or invalid source/);
  for(const args of [['hash'],['split','--seed','7','--held-out','25']]) {
    const r=f.counted(...args);scanned(r);assert.deepEqual(r.parses,[4],args[0]);
  }
  served(f.counted('list'));
});

test('entries file: a stale, linked, malformed or missing index.json beside a current record means the YAML parse',t=>{
  const f=entriesFixture(t);f.hash();
  const stale=readFileSync(f.index,'utf8'),original=readFileSync(f.entry,'utf8');
  // Stale: index.json from the build before an edit, beside the record of a build after it. The read parses and
  // serves the edit, never the index's older entries, and still trusts the record for the scan.
  writeFileSync(f.entry,original.replace('title: Preserve','title: Retitled'));f.hash();
  const current=readFileSync(f.index,'utf8'),list=served(f.counted('list','--json'));
  assert.match(list,/"title": "Retitled publication at boundary 1"/);
  const fallback=(name,r)=>{assert.equal(parsedAll(r),list,name);assert.equal(r.validation,0,`${name}: the record still stands in for the scan`);};
  writeFileSync(f.index,stale);fallback('stale',f.counted('list','--json'));
  const entries=JSON.parse(current);
  for(const [name,content] of [['malformed','{broken'],['an object',JSON.stringify({entries})],['one entry short',JSON.stringify(entries.slice(1))],
      ['a changed entry',JSON.stringify([{...entries[0],directive:'Served from a forged index.'},...entries.slice(1)])]]) {
    writeFileSync(f.index,content);fallback(name,f.counted('list','--json'));
  }
  const copy=join(f.root,'index-copy.json');writeFileSync(copy,current);rmSync(f.index);symlinkSync(copy,f.index);
  fallback('linked',f.counted('list','--json'));
  unlinkSync(f.index);mkdirSync(f.index);fallback('a directory',f.counted('list','--json'));
  rmSync(f.index,{recursive:true});fallback('missing',f.counted('list','--json'));
  assert.equal(existsSync(f.index),false,'a read never repairs index.json');
  // A version 1 record, written before the entries file, names no entries: it stands in for the scan alone.
  writeFileSync(f.index,current);const {entries_hash:_,...older}={...f.saved(),version:1};
  writeFileSync(f.record,JSON.stringify(older));fallback('a version 1 record',f.counted('list','--json'));
  f.hash();served(f.counted('list','--json'));
});

test('entries file: an entry changed after hash is parsed, and a prohibited name in its front matter is refused',t=>{
  const f=entriesFixture(t);f.hash();
  const original=readFileSync(f.entry,'utf8'),index=readFileSync(f.index,'utf8');
  served(f.counted('list'));
  // The hash no longer matches, so the record and its entries file are both set aside: a full parse and scan.
  writeFileSync(f.entry,original.replace('title: Preserve','title: Retitled'));
  let r=f.counted('list','--json');scanned(r);assert.deepEqual(r.parses,[4]);assert.match(r.stdout,/"title": "Retitled publication at boundary 1"/);
  writeFileSync(f.entry,original.replace('rationale: A reader',`rationale: ${privateHome} A reader`));
  for(const args of [['list'],['search','validation'],['render','directives','--domain','reliability-and-operations','--max','2']]) {
    r=f.counted(...args);assert.equal(r.status,1,args[0]);assert.deepEqual(r.parses,[4],args[0]);
    assert.match(r.stderr,/project generality: a home folder that names someone/);assert.ok(!r.stderr.includes('fixture-person'));
  }
  assert.equal(readFileSync(f.index,'utf8'),index,'a refused read leaves index.json alone');
});

// The MCP provider and CLI must resolve the same operator-owned default manifest.
test('design map server uses the default runtime manifest', t => {
  const f = fixture(t), manifest = join(f.home, '.orbit/design-map/runtime.json');
  mkdirSync(join(manifest, '..'), { recursive: true });
  writeFileSync(manifest, JSON.stringify({ version: 1, marker: 'default runtime' }));
  const script = `import { readRuntimePolicy } from ${JSON.stringify(pathToFileURL(join(repo, 'ops/design_map_confined.mjs')).href)};
console.log(JSON.stringify(readRuntimePolicy(process.env, process.argv[1])));`;
  const run = () => spawnExited(process.execPath, ['--input-type=module', '-e', script, f.dir], { cwd: f.root, env: f.env, encoding: 'utf8' });
  delete f.env.ORBIT_DESIGN_MAP_RUNTIME;
  let r = run(); assert.equal(r.status, 0, r.stderr); assert.equal(JSON.parse(r.stdout).marker, 'default runtime');
  f.env.ORBIT_DESIGN_MAP_RUNTIME = join(f.home, 'missing.json');
  r = run(); assert.equal(r.status, 1); assert.match(r.stderr, /ENOENT/);
  delete f.env.ORBIT_DESIGN_MAP_RUNTIME; writeFileSync(manifest, '{');
  r = run(); assert.equal(r.status, 1); assert.match(r.stderr, /SyntaxError/);
});
