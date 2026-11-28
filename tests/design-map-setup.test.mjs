// Like design-map-mcp.test.mjs: real CLI, adopted fixture repositories and isolated homes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, lstatSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { stringify } from 'yaml';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { DEFAULT_DESIGN_MAP_EMBED, resolveConfig } from '../plugin/lib/config.mjs';
import { commandHash } from '../ops/design_map_embeddings.mjs';
import { preparedProvider } from '../ops/design_map_provider.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const repo=join(import.meta.dirname,'..');
const packageSource=`import json, os
class Vector(list):
    def tolist(self): return list(self)
class SentenceTransformer:
    def __init__(self, name, **kwargs):
        assert kwargs['device']=='cpu' and kwargs['trust_remote_code'] is False
        if kwargs['local_files_only']:
            assert os.environ['HF_HUB_OFFLINE']=='1' and os.environ['TRANSFORMERS_OFFLINE']=='1'
            with open(os.path.join(name,'config.json')) as f: assert json.load(f)['ready']
        else:
            assert os.environ.get('HF_HUB_OFFLINE')!='1'
    def save_pretrained(self, path):
        os.makedirs(path,exist_ok=True)
        with open(os.path.join(path,'config.json'),'w') as f: json.dump({'ready':True},f)
    def encode(self, texts, **kwargs): return [Vector([1,2]) for text in texts]
class CrossEncoder(SentenceTransformer):
    def parameters(self): return []
    def predict(self, pairs, **kwargs): return Vector([1.0 for _ in pairs])
`;
function fixture(t) {
  const root=realpathSync(mkdtempSync(join(tmpdir(),'orbit-setup-'))),home=join(root,'home'),bin=join(home,'bin');
  const runtime=join(home,'runtime'),manifest=join(runtime,'runtime.json'),installed=join(home,'installed');
  for(const p of [home,bin,installed,join(installed,'bin'),join(home,'.claude','plugins'),runtime])mkdirSync(p,{recursive:true});
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const env={...withoutOrbitEnv(),HOME:home,CODEX_HOME:join(home,'.codex'),PATH:bin+':'+process.env.PATH}; // path-allow: git, node and python3 run setup against a scratch installation and venv
  for(const k of ['NODE_OPTIONS','PYTHONPATH','PYTHONHOME','CLAUDE_CONFIG_DIR','CLAUDE_CONFIG_PATH','HF_HUB_OFFLINE','TRANSFORMERS_OFFLINE'])delete env[k];
  env.ORBIT_DESIGN_MAP_RUNTIME=manifest;
  assert.equal(spawnExited('git',['init','-q',root],{env}).status,0);hermeticGit(root);
  const config=adoptFixture(root,{backlog:false,chain:false,adapter:false,extra:{designMap:{dir:'map',embed:{model:'fixture/embed'},rerank:{model:'fixture/rerank',k:7}}}});
  writeFileSync(join(home,'.claude','plugins','known_marketplaces.json'),JSON.stringify({orbit:{source:{source:'directory',path:installed}}}));
  writeFileSync(join(installed,'bin','orbit'),'#!/bin/sh\nexit 0\n',{mode:0o755});
  const venv=join(runtime,'venv');
  const py=spawnExited('python3',['-m','venv','--without-pip',venv],{env,encoding:'utf8'});
  assert.equal(py.status,0,py.stderr);
  const python=join(venv,'bin','python');
  const info=spawnExited(python,['-I','-c','import sysconfig; print(sysconfig.get_path("purelib"))'],{env,encoding:'utf8'});
  assert.equal(info.status,0,info.stderr);
  const packages=info.stdout.trim();writeFileSync(join(packages,'sentence_transformers.py'),packageSource);
  const models={embed:join(runtime,'models','fixture--embed'),rerank:join(runtime,'models','fixture--rerank')};
  for(const p of Object.values(models)){mkdirSync(p,{recursive:true});writeFileSync(join(p,'config.json'),'{"ready":true}');}
  const dir=join(root,'map'),entry=join(dir,'entries','concurrency','TEST-1-READY.md');
  mkdirSync(join(entry,'..'),{recursive:true});
  writeFileSync(entry,'---\n'+stringify({code:'TEST-1-READY',title:'Publish after readiness',kind:'rule',domain:'concurrency',source_form:'prose',
    directive:'Wait for readiness before publishing.',rationale:'Avoid races.',problem:'',applies_when:'',does_not_apply_when:'',trade_off:'',
    check:'Readiness precedes publish.',anti_pattern:'',tags:['readiness'],confidence:'stated',citations:[{book:'Fixture',file:'source.md',chapter:'1',lines:[1,2]}]})+'---\n');
  // Only the external client CLI boundary is stubbed. It persists complete user records,
  // validates variadic env ordering, and retains unrelated registrations.
  for(const client of ['claude','codex'])writeFileSync(join(bin,client),`#!${process.execPath}
const fs=require('fs'),path=require('path'),a=process.argv.slice(2),client=${JSON.stringify(client)};
const home=process.env.HOME,file=path.join(home,client==='claude'?'.claude.json':'codex-servers.json');
let data=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{mcpServers:{unrelated:{command:'keep'}}}; // safety-allow: the stub reads its own state, written by its earlier run, which exited
function save(){fs.writeFileSync(file,JSON.stringify(data));}
if(a[0]!=='mcp')process.exit(9);
if(a[1]==='list')process.exit(12); // list can perform network OAuth discovery for unrelated servers.
if(a[1]==='get'&&client==='codex'&&a[2]==='design-map'&&a[3]==='--json'){
 const c=data.mcpServers['design-map'];
 if(!c){console.error("Error: No MCP server named 'design-map' found.");process.exit(1);}
 const config=path.join(process.env.CODEX_HOME,'config.toml');
 const text=fs.existsSync(config)?fs.readFileSync(config,'utf8'):'';
 const vars=text.match(/^env_vars = (.+)$/m);
 console.log(JSON.stringify({name:'design-map',enabled:true,transport:{type:'stdio',...c,...(vars?{env_vars:JSON.parse(vars[1])}:{})}}));process.exit(0);
}
fs.appendFileSync(path.join(home,'client-actions.jsonl'),JSON.stringify({client,args:a})+'\\n');
if(a[1]==='remove'){
 if(client==='claude'&&!a.includes('--scope'))process.exit(8);
 if(!data.mcpServers['design-map'])process.exit(1);
 delete data.mcpServers['design-map'];save();process.exit(0);
}
if(a[1]!=='add')process.exit(7);
const split=a.indexOf('--'),name=a.indexOf('design-map'),flag=a.indexOf(client==='claude'?'-e':'--env');
if(name<0||flag<name||split<flag||client==='claude'&&(!a.includes('user')||!a.includes('stdio')))process.exit(6);
const [key,...value]=a[flag+1].split('=');
data.mcpServers['design-map']={command:a[split+1],args:a.slice(split+2),env:{[key]:value.join('=')}};save();
if(client==='codex'){
 fs.mkdirSync(process.env.CODEX_HOME,{recursive:true});
 fs.writeFileSync(path.join(process.env.CODEX_HOME,'config.toml'),'[mcp_servers.design-map]\\ncommand = "fixture"\\n');
}
`,{mode:0o755});
  function run(args=[],opts={}) {
    return spawnExited(join(repo,'bin','orbit'),['design-map','setup','--python',python,...args],{cwd:root,env,...opts,encoding:'utf8',timeout:30000});
  }
  const saveConfig=()=>writeFileSync(join(root,'.orbit','config.json'),JSON.stringify(config));
  const json=file=>JSON.parse(readFileSync(file,'utf8'));
  function ready(){const r=run();assert.equal(r.status,0,r.stdout+r.stderr);return r;}
  return {root,home,bin,env,dir,entry,runtime,manifest,installed,python,packages,models,config,saveConfig,json,run,ready};
}
function snapshot(dir) {
  const out={};
  function walk(p){for(const name of readdirSync(p)){const file=join(p,name),s=lstatSync(file);if(s.isSymbolicLink())continue;
    if(s.isDirectory())walk(file);else out[file]={hash:createHash('sha256').update(readFileSync(file)).digest('hex'),mtime:s.mtimeMs};}}
  walk(dir);return out;
}
function status(r,key,state){assert.match(r.stdout,new RegExp(`${key}: ${state}\\b`),r.stderr);}

test('check reports every missing component without creating files or registering clients',t=>{
  const f=fixture(t),before=snapshot(f.root),r=f.run(['--check']);
  assert.equal(r.status,1,r.stdout+r.stderr);
  for(const key of ['environment','embedding model','rerank model'])status(r,key,'ok');
  for(const key of ['runtime manifest','embeddings','Claude Code','Codex'])status(r,key,'missing');
  assert.deepEqual(snapshot(f.root),before);
});

test('setup repairs manifest, embeddings and both registrations; a second run and check write nothing',t=>{
  const f=fixture(t),entry=readFileSync(f.entry,'utf8'),r=f.ready();
  for(const action of ['Wrote runtime manifest','Rebuilt embeddings','Registered design-map in Claude Code','Registered design-map in Codex'])assert.ok(r.stdout.includes(action),r.stdout);
  assert.equal(readFileSync(f.entry,'utf8'),entry);
  const m=f.json(f.manifest),cache=f.json(join(f.dir,'index-embeddings.json'));
  assert.equal(m.python,f.python);assert.equal(m.models['fixture/embed'].path,f.models.embed);
  assert.equal(m.models['fixture/embed'].commandHash,commandHash(DEFAULT_DESIGN_MAP_EMBED.command));
  assert.deepEqual(m.rerank,{model:'fixture/rerank',path:f.models.rerank,k:7});
  assert.equal(cache.model,'fixture/embed');assert.equal(cache.command_hash,m.models['fixture/embed'].commandHash);
  for(const client of ['.claude.json','codex-servers.json']){
    const servers=f.json(join(f.home,client)).mcpServers;
    assert.equal(servers.unrelated.command,'keep');
    assert.deepEqual(servers['design-map'],{command:join(f.installed,'bin','orbit'),args:['design-map','mcp','--dir',f.dir],env:{ORBIT_DESIGN_MAP_RUNTIME:f.manifest}});
  }
  const before=snapshot(f.root),again=f.run();assert.equal(again.status,0,again.stdout+again.stderr);assert.match(again.stdout,/nothing to do/i);
  const checked=f.run(['--check']);assert.equal(checked.status,0,checked.stdout+checked.stderr);
  assert.deepEqual(snapshot(f.root),before);
});

for(const change of ['entry','model','prefix','command','binary'])test(`check detects stale ${change} embeddings and setup refreshes them`,t=>{
  const f=fixture(t);f.ready();
  if(change==='entry')writeFileSync(f.entry,readFileSync(f.entry,'utf8')+'\nUpdated rationale.\n');
  if(change==='model'){
    f.config.designMap.embed.model='fixture/other';const model=join(f.runtime,'models','fixture--other');mkdirSync(model);writeFileSync(join(model,'config.json'),'{"ready":true}');
  }
  if(change==='prefix')f.config.designMap.embed.queryPrefix='query: ';
  if(change==='command'){
    const wrapper=join(f.home,'encoder');
    writeFileSync(wrapper,`#!/bin/sh\nexec '${f.python}' '${join(repo,'ops/design_map_embed.py')}'\n`,{mode:0o755});
    // This custom command uses the configured ID; the fixture library has a local prepared ID directory.
    mkdirSync(join(f.root,'fixture'),{recursive:true});symlinkSync(f.models.embed,join(f.root,'fixture','embed'));
    f.config.designMap.embed.command=wrapper;
  }
  if(change==='binary')writeFileSync(join(f.dir,'index-vectors.f32'),'broken');
  f.saveConfig();const before=snapshot(f.root),r=f.run(['--check']);
  assert.equal(r.status,1,r.stdout+r.stderr);status(r,'embeddings','stale');assert.deepEqual(snapshot(f.root),before);
  f.ready();assert.equal(f.run(['--check']).status,0);
});

test('check verifies model loading and importability offline; no install occurs without --install',t=>{
  const f=fixture(t);rmSync(join(f.models.embed,'config.json'));
  const before=snapshot(f.root),r=f.run(['--check']);assert.equal(r.status,1);status(r,'embedding model','stale');
  const repair=f.run();assert.equal(repair.status,1);assert.match(repair.stdout+/ /+repair.stderr,/--install/);assert.deepEqual(snapshot(f.root),before);
  rmSync(join(f.packages,'sentence_transformers.py'));
  const missing=f.run(['--check']);assert.equal(missing.status,1);status(missing,'environment','missing');
  assert.equal(f.run().status,1);assert.equal(f.json(join(f.root,'.orbit/config.json')).designMap.embed.model,'fixture/embed');
});

test('--install explicitly prepares missing local models; later checks load them offline',t=>{
  const f=fixture(t);rmSync(f.models.embed,{recursive:true});rmSync(f.models.rerank,{recursive:true});
  assert.equal(f.run().status,1);assert.equal(f.run(['--check','--install']).status,1);
  const r=f.run(['--install']);assert.equal(r.status,0,r.stdout+r.stderr);assert.match(r.stdout,/Prepared embedding model/);assert.match(r.stdout,/Prepared rerank model/);
  assert.equal(f.json(join(f.models.embed,'config.json')).ready,true);assert.equal(f.run(['--check']).status,0);
});

test('stale client registrations are removed by name and replaced with installed copy and runtime environment',t=>{
  const f=fixture(t);f.ready();
  for(const client of ['.claude.json','codex-servers.json']){
    const file=join(f.home,client),data=f.json(file);data.mcpServers['design-map'].command=join(repo,'bin','orbit');
    data.mcpServers['design-map'].env={};writeFileSync(file,JSON.stringify(data));
  }
  const before=snapshot(f.root),r=f.run(['--check']);assert.equal(r.status,1);status(r,'Claude Code','stale');status(r,'Codex','stale');assert.deepEqual(snapshot(f.root),before);
  f.ready();const actions=readFileSync(join(f.home,'client-actions.jsonl'),'utf8').trim().split('\n').map(JSON.parse).slice(-4);
  assert.deepEqual(actions.map(x=>[x.client,x.args[1]]),[['claude','remove'],['claude','add'],['codex','remove'],['codex','add']]);
  assert.equal(f.run(['--check']).status,0);
});

for(const mode of ['inside map','symlink into map','broad runtime grant'])test(`setup refuses ${mode} before writes or registration`,t=>{
  const f=fixture(t);
  if(mode==='inside map')f.env.ORBIT_DESIGN_MAP_RUNTIME=join(f.dir,'runtime.json');
  if(mode==='symlink into map')symlinkSync(f.dir,join(f.home,'linked-map')),f.env.ORBIT_DESIGN_MAP_RUNTIME=join(f.home,'linked-map','runtime.json');
  if(mode==='broad runtime grant'){
    f.ready();const m=f.json(f.manifest);m.readOnly.push(f.root);writeFileSync(f.manifest,JSON.stringify(m));
  }
  const before=snapshot(f.root),r=f.run();assert.equal(r.status,1,r.stdout+r.stderr);assert.match(r.stdout+r.stderr,/outside|contain.*map|grant/i);assert.deepEqual(snapshot(f.root),before);
});

test('missing installed copy and client CLI failures remain nonzero without claiming success',t=>{
  const f=fixture(t);rmSync(join(f.home,'.claude/plugins/known_marketplaces.json'));
  const before=snapshot(f.root),r=f.run();assert.equal(r.status,1);assert.match(r.stdout+r.stderr,/installed/i);assert.deepEqual(snapshot(f.root),before);
});

test('an unavailable client inventory aborts repair before any runtime or client writes',t=>{
  const f=fixture(t);writeFileSync(join(f.bin,'codex'),'#!/bin/sh\nprintf "inventory unavailable" >&2\nexit 2\n',{mode:0o755});
  const before=snapshot(f.root),r=f.run();assert.equal(r.status,1);assert.match(r.stdout+r.stderr,/inventory unavailable/);assert.deepEqual(snapshot(f.root),before);
});

for(const field of ['commandHash','queryPrefix','rerank'])test(`check refuses stale manifest ${field} and repair derives it from configuration`,t=>{
  const f=fixture(t);f.ready();const m=f.json(f.manifest);
  if(field==='rerank')m.rerank.model='fixture/wrong';else m.models['fixture/embed'][field]='incorrect';
  writeFileSync(f.manifest,JSON.stringify(m));const before=snapshot(f.root),r=f.run(['--check']);
  assert.equal(r.status,1);status(r,'runtime manifest','stale');assert.deepEqual(snapshot(f.root),before);
  f.ready();assert.equal(f.run(['--check']).status,0);
});

test('--install provisions a missing venv and packages, while ordinary setup never installs them',t=>{
  const f=fixture(t),base=spawnSync('python3',['-c','import sys; print(sys.executable)'],{env:f.env,encoding:'utf8'}).stdout.trim();
  const source=join(f.home,'package-source.py');writeFileSync(source,packageSource);
  rmSync(join(f.runtime,'venv'),{recursive:true});
  // Replace only network/package installation. Venv construction and imports use real Python.
  const pipSource=`import pathlib\npathlib.Path(${JSON.stringify(join(f.home,'pip-installed'))}).write_text('sentence-transformers')\npathlib.Path(__file__).parent.parent.joinpath('sentence_transformers.py').write_text(pathlib.Path(${JSON.stringify(source)}).read_text())\n`;
  writeFileSync(join(f.bin,'python3.13'),`#!${process.execPath}
const fs=require('fs'),cp=require('child_process'),path=require('path'),args=process.argv.slice(2);
if(args[0]!=='-m'||args[1]!=='venv'||args.length!==3)process.exit(9);
const target=args[2],base=${JSON.stringify(base)};
let r=cp.spawnSync(base,['-m','venv','--without-pip',target]);if(r.status!==0)process.exit(8);
const python=path.join(target,'bin/python');
r=cp.spawnSync(python,['-I','-c','import sysconfig; print(sysconfig.get_path("purelib"))'],{encoding:'utf8'});
const packages=r.stdout.trim();fs.mkdirSync(path.join(packages,'pip'));fs.writeFileSync(path.join(packages,'pip','__init__.py'),'');
fs.writeFileSync(path.join(packages,'pip','__main__.py'),${JSON.stringify(pipSource)});
`,{mode:0o755});
  const before=snapshot(f.root),r=f.run();assert.equal(r.status,1);status(r,'environment','missing');assert.deepEqual(snapshot(f.root),before);
  const installed=f.run(['--install']);assert.equal(installed.status,0,installed.stdout+installed.stderr);
  assert.match(installed.stdout,/Created embedding environment/);assert.match(installed.stdout,/Installed sentence-transformers/);
  assert.equal(readFileSync(join(f.home,'pip-installed'),'utf8'),'sentence-transformers');assert.equal(f.run(['--check']).status,0);
});

test('a provisioned manifest and vector cache work with the actual confined MCP adapter',t=>{
  if(!['darwin','linux'].includes(process.platform)||process.platform==='linux'&&!lstatSafe('/usr/bin/bwrap'))return t.skip('host confinement unavailable');
  const f=fixture(t);f.ready();
  const requests=[{jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'fixture',version:'1'}}},
    {jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'search',arguments:{query:'readiness'}}}];
  const r=spawnExited(join(repo,'bin/orbit'),['design-map','mcp','--dir',f.dir],{cwd:f.root,env:f.env,encoding:'utf8',input:requests.map(JSON.stringify).join('\n')+'\n',timeout:30000});
  assert.equal(r.status,0,r.stderr);assert.equal(r.stderr,'');
  const result=JSON.parse(r.stdout.trim().split('\n')[1]);assert.equal(result.result.isError,false);
  assert.equal(JSON.parse(result.result.content[0].text)[0].code,'TEST-1-READY');
});
function lstatSafe(path){try{return lstatSync(path);}catch{return null;}}

for(const target of ['entry','external'])test(`repair refuses embedding metadata symlinks into ${target} data before any writes`,t=>{
  const f=fixture(t),file=target==='entry'?f.entry:join(f.home,'unrelated.json');
  if(target==='external')writeFileSync(file,'{"private":"keep"}');
  symlinkSync(file,join(f.dir,'index-embeddings.json'));
  const before=snapshot(f.root),r=f.run();assert.equal(r.status,1,r.stdout+r.stderr);
  assert.match(r.stdout+r.stderr,/regular.*file|symlink/i);assert.deepEqual(snapshot(f.root),before);
});

test('check and repair refuse a filesystem-root runtime grant',t=>{
  const f=fixture(t);f.ready();const m=f.json(f.manifest);m.readOnly.push('/');writeFileSync(f.manifest,JSON.stringify(m));
  const before=snapshot(f.root);
  for(const args of [['--check'],[]]){const r=f.run(args);assert.equal(r.status,1,r.stdout+r.stderr);assert.match(r.stdout+r.stderr,/root|contain.*map/);}
  assert.deepEqual(snapshot(f.root),before);
});

for(const field of ['grant','model','python'])test(`check refuses a non-normalized ${field} path that confinement would reject`,t=>{
  const f=fixture(t);f.ready();const m=f.json(f.manifest);
  if(field==='grant')m.readOnly.push(f.runtime+'/');
  if(field==='model')m.models['fixture/embed'].path=f.models.embed+'/./';
  if(field==='python')m.python=f.python.replace('/bin/','/bin/./');
  writeFileSync(f.manifest,JSON.stringify(m));const before=snapshot(f.root),r=f.run(['--check']);
  // Select the manifest interpreter for the python case, instead of overriding it.
  const checked=field==='python'?spawnExited(join(repo,'bin/orbit'),['design-map','setup','--check'],{cwd:f.root,env:f.env,encoding:'utf8',timeout:30000}):r;
  assert.equal(checked.status,1,checked.stdout+checked.stderr);assert.match(checked.stdout+checked.stderr,/normalized/);assert.deepEqual(snapshot(f.root),before);
});

for(const location of ['explicit','default'])test(`built-in CLI embedding, hybrid/rerank and resident retrieval use the ${location} prepared runtime`,t=>{
  const f=fixture(t);f.ready();
  if(location==='default'){
    const file=join(f.home,'.orbit/design-map/runtime.json');mkdirSync(join(file,'..'),{recursive:true});writeFileSync(file,readFileSync(f.manifest));
    delete f.env.ORBIT_DESIGN_MAP_RUNTIME;rmSync(f.manifest);
  }
  writeFileSync(join(f.bin,'python3'),'#!/bin/sh\necho "global Python has no Sentence Transformers" >&2\nexit 90\n',{mode:0o755});
  for(const args of [['embed'],['search','--hybrid','--rerank','--json','readiness']]){
    const r=spawnExited(join(repo,'bin/orbit'),['design-map',...args],{cwd:f.root,env:f.env,encoding:'utf8',timeout:30000});
    assert.equal(r.status,0,r.stdout+r.stderr);assert.equal(r.stderr,'');
  }
  const input=[
    {jsonrpc:'2.0',id:0,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'fixture',version:'1'}}},
    {jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'search',arguments:{query:'readiness'}}},
  ].map(row=>JSON.stringify(row)).join('\n')+'\n';
  const mcp=spawnExited(join(repo,'bin/orbit'),['design-map','mcp'],{cwd:f.root,env:f.env,input,encoding:'utf8',timeout:30000});
  assert.equal(mcp.status,0,mcp.stdout+mcp.stderr); assert.equal(mcp.stderr,'');
  const reply=JSON.parse(mcp.stdout.trim().split('\n').at(-1)).result;
  assert.equal(reply.isError,false); assert.match(reply.content[0].text,/TEST-1-READY/);
  assert.ok(!JSON.stringify(reply).includes('BM25 alone'));
  const metadata=f.json(join(f.dir,'index-embeddings.json'));assert.equal(metadata.model,'fixture/embed');assert.equal(metadata.command_hash,commandHash(DEFAULT_DESIGN_MAP_EMBED.command));
  const script=`import {createMapSearcher} from ${JSON.stringify(pathToFileURL(join(repo,'ops/design_map.mjs')).href)};
const searcher=createMapSearcher(${JSON.stringify(f.dir)},{rerank:true});
try {console.log(JSON.stringify(await searcher.search('readiness')));} finally {searcher.close();}`;
  const r=spawnExited(process.execPath,['--input-type=module','-e',script],{cwd:f.root,env:f.env,encoding:'utf8',timeout:30000});
  assert.equal(r.status,0,r.stderr);assert.equal(r.stderr,'');assert.equal(JSON.parse(r.stdout)[0].code,'TEST-1-READY');
});

// T-MVQAUW6U1FIL: a custom command in Orbit's own config ran as written, so a machine without
// that interpreter path never used the runtime setup prepared. Only the models are configured.
test("Orbit's own config resolves embed and rerank to the prepared runtime, configuring models only",t=>{
  const f=fixture(t);f.ready();
  const own=JSON.parse(readFileSync(join(repo,'.orbit/config.json'),'utf8')),resolved=resolveConfig(own,f.root).designMap;
  for(const [kind,model] of [['embed','fixture/embed'],['rerank','fixture/rerank']]){
    const provider=preparedProvider({...resolved[kind],model,env:f.env},{kind,mapDir:f.dir});
    assert.ok(provider.command.startsWith(`'${f.python}' -I -B `),`${kind} runs ${provider.command}, not the prepared runtime`);
    assert.equal(typeof own.designMap[kind].model,'string',`designMap.${kind}.model stays configured`);
    assert.equal(Object.hasOwn(own.designMap[kind],'command'),false,`designMap.${kind}.command is machine-bound`);
  }
});

test('CLI provider behavior for other model identities remains available beside a prepared runtime',t=>{
  const f=fixture(t);f.ready();f.config.designMap.embed.model='fixture/legacy';f.config.designMap.rerank.model='fixture/legacy-rerank';f.saveConfig();
  writeFileSync(join(f.bin,'python3'),`#!${process.execPath}
const readline=require('readline'),rerank=process.argv[2].endsWith('design_map_rerank.py');
readline.createInterface({input:process.stdin}).on('line',line=>{
 const row=JSON.parse(line);console.log(JSON.stringify(rerank?{scores:row.texts.map(()=>1)}:{vector:[2,1]}));
});
`,{mode:0o755});
  for(const args of [['embed'],['search','--hybrid','--rerank','--json','readiness']]){
    const r=spawnExited(join(repo,'bin/orbit'),['design-map',...args],{cwd:f.root,env:f.env,encoding:'utf8',timeout:30000});
    assert.equal(r.status,0,r.stdout+r.stderr);assert.equal(r.stderr,'');
  }
  assert.equal(f.json(join(f.dir,'index-embeddings.json')).model,'fixture/legacy');
});

test('--install replaces stale model assets without following their links into map entries',t=>{
  const f=fixture(t),entry=readFileSync(f.entry,'utf8');rmSync(join(f.models.embed,'config.json'));symlinkSync(f.entry,join(f.models.embed,'config.json'));
  const r=f.run(['--install']);assert.equal(readFileSync(f.entry,'utf8'),entry);
  assert.equal(r.status,0,r.stdout+r.stderr);assert.equal(f.json(join(f.models.embed,'config.json')).ready,true);
});

// T-MVQLW4I7WRSL: every repository shares the one registration, so it never carries the project map or query log of
// the project setup ran in. One that does, written before this fix, is stale, and setup replaces it.
test('setup registers only the shared design map, never its project map or log, and replaces a registration that pins them',t=>{
  const f=fixture(t);f.config.designMap.log='logs/queries.jsonl';f.config.projectMap={dir:'project-map'};f.saveConfig();f.ready();
  const shared=['design-map','mcp','--dir',f.dir],clients=['.claude.json','codex-servers.json'];
  for(const client of clients){
    const file=join(f.home,client),data=f.json(file);assert.deepEqual(data.mcpServers['design-map'].args,shared);
    data.mcpServers['design-map'].args=[...shared,'--project-dir',join(f.root,'project-map'),'--log',join(f.root,'logs','queries.jsonl')];
    writeFileSync(file,JSON.stringify(data));
  }
  const r=f.run(['--check']);assert.equal(r.status,1);status(r,'Claude Code','stale');status(r,'Codex','stale');
  f.ready();for(const client of clients)assert.deepEqual(f.json(join(f.home,client)).mcpServers['design-map'].args,shared);
  assert.equal(f.run(['--check']).status,0);assert.equal(readdirSync(f.root).includes('logs'),false);
});

// T-MVQLW4I7WRSL: setup pinned the project it ran in (--project-dir, --log) into the one user-scope registration,
// so a session in any other repository searched that project's history and logged into its log.
const historyEntry=(code,title)=>({code,title,kind:'decision',domain:'concurrency',source_form:'prose',
  directive:`${title}: fence every lease publication.`,rationale:'Expired leases let two writers publish.',problem:'',applies_when:'',does_not_apply_when:'',trade_off:'',
  check:'An expired token is rejected.',anti_pattern:'',tags:['lease'],confidence:'stated',
  details:{choice:'Fence each publication.',why:'A lease can expire.',alternatives:'Polling alone was rejected because owners overlap.'},
  citations:[{book:'project',file:'task/lease.md',chapter:'Lease',lines:[1,2],class:'project',source_kind:'task',source_id:'task:BF-1',repository:'project',path:'backlog/bf-1.md',commit:'a'.repeat(40)}]});
function putHistory(dir,entry) {
  const file=join(dir,'entries',entry.domain,entry.code+'.md');mkdirSync(join(file,'..'),{recursive:true});
  writeFileSync(file,'---\n'+stringify(entry)+'---\n\n# '+entry.title+'\n');
}
test('R1: the user-scope server registered from one project serves each session its own project map, or none',t=>{
  const f=fixture(t),first=historyEntry('PH1-S1-FIRST_LEASE','First project lease'),second=historyEntry('PH2-S1-SECOND_LEASE','Second project lease');
  f.config.projectMap={dir:'project-map'};f.config.designMap.log='logs/queries.jsonl';f.saveConfig();putHistory(join(f.root,'project-map'),first);
  // The registered command runs this checkout, so the test starts exactly what each client would.
  writeFileSync(join(f.installed,'bin','orbit'),`#!/bin/sh\nexec '${join(repo,'bin','orbit')}' "$@"\n`,{mode:0o755});
  const setup=f.run(['--install']);assert.equal(setup.status,0,setup.stdout+setup.stderr);
  const others=realpathSync(mkdtempSync(join(tmpdir(),'orbit-setup-other-')));t.after(()=>rmSync(others,{recursive:true,force:true}));
  const own=join(others,'own'),bare=join(others,'bare'),outside=join(others,'outside');
  for(const p of [own,bare,outside])mkdirSync(p);
  for(const p of [own,bare]){assert.equal(spawnExited('git',['init','-q',p],{env:f.env}).status,0);hermeticGit(p);}
  adoptFixture(own,{backlog:false,chain:false,adapter:false,extra:{designMap:{log:'logs/own.jsonl'},projectMap:{dir:'history'}}});putHistory(join(own,'history'),second);
  adoptFixture(bare,{backlog:false,chain:false,adapter:false});
  const requests=[{jsonrpc:'2.0',id:0,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'fixture',version:'1'}}},
    ...[['search',{query:'lease',source:'project'}],['get',{code:first.code,source:'project'}],['get',{code:'TEST-1-READY',source:'design'}]]
      .map(([name,args],i)=>({jsonrpc:'2.0',id:i+1,method:'tools/call',params:{name,arguments:args}}))];
  for(const client of ['.claude.json','codex-servers.json'])for(const cwd of [own,bare,outside]) {
    const server=f.json(join(f.home,client)).mcpServers['design-map'],label=`${client} from ${cwd.slice(others.length+1)}`;
    const r=spawnExited(server.command,server.args,{cwd,env:{...f.env,...server.env},encoding:'utf8',timeout:30000,
      input:requests.map(m=>JSON.stringify(m)).join('\n')+'\n'});
    assert.equal(r.status,0,`${label}: ${r.stderr}`);
    const [,search,get,design]=r.stdout.trim().split('\n').map(line=>JSON.parse(line).result);
    assert.ok(!r.stdout.includes(first.code+'.md')&&!/First project lease/.test(r.stdout),`${label} served the first project's history: ${r.stdout}`);
    if(cwd===own){assert.equal(search.isError,false,`${label}: ${search.content[0].text}`);assert.deepEqual(JSON.parse(search.content[0].text).map(row=>[row.map,row.code]),[['project',second.code]],label);}
    else {assert.equal(search.isError,true,label);assert.match(search.content[0].text,/no project map configured/,label);}
    assert.equal(get.isError,true,label);
    assert.equal(design.isError,false,label);assert.match(design.content[0].text,/; map: design\n$/,label);
  }
  // Each session's queries land in its own project's log, never in the log of the project setup ran in.
  assert.equal(readdirSync(f.root).includes('logs'),false);
  assert.equal(readFileSync(join(own,'logs','own.jsonl'),'utf8').trim().split('\n').length,6);
});

// T-MVRY5OMOTYJ1: setup granted only the interpreter's prefix and base and never launched the confined runtime, so a
// library the runtime loads from outside those roots passed setup and --check while every confined embed and rerank
// failed, and the MCP server fell back to BM25 alone. A confined search through the registered server proves the runtime.
const confinement=()=>process.platform==='darwin'||process.platform==='linux'&&!!lstatSafe('/usr/bin/bwrap');
function confinedSearch(f) {
  const requests=[{jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'fixture',version:'1'}}},
    {jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'search',arguments:{query:'readiness'}}}];
  const r=spawnExited(join(repo,'bin/orbit'),['design-map','mcp','--dir',f.dir],{cwd:f.root,env:f.env,encoding:'utf8',input:requests.map(m=>JSON.stringify(m)).join('\n')+'\n',timeout:60000});
  assert.equal(r.status,0,r.stderr);
  return {stderr:r.stderr,result:JSON.parse(r.stdout.trim().split('\n')[1]).result};
}
test('R1: a library the runtime loads from outside the granted roots fails setup and --check, naming its path',t=>{
  if(!confinement())return t.skip('host confinement unavailable');
  const f=fixture(t);f.ready();
  // The reported input: the venv's packages load a native library from outside the interpreter prefix and base.
  const library=join(f.home,'vendor','lib','libfixture.3.dylib');mkdirSync(join(library,'..'),{recursive:true});writeFileSync(library,'native');
  writeFileSync(join(f.packages,'sentence_transformers.py'),`open(${JSON.stringify(library)},'rb').close()\n`+packageSource);
  const before=snapshot(f.root),checked=f.run(['--check']);
  assert.equal(checked.status,1,checked.stdout+checked.stderr);status(checked,'confined launch','stale');
  assert.ok(checked.stdout.includes(library),checked.stdout);assert.deepEqual(snapshot(f.root),before);
  const repair=f.run();assert.equal(repair.status,1,repair.stdout+repair.stderr);assert.ok((repair.stdout+repair.stderr).includes(library));
  // An operator grant for the named path persists across setup, and the confined server then embeds and reranks.
  const m=f.json(f.manifest);m.readOnly.push(library);writeFileSync(f.manifest,JSON.stringify(m));
  f.ready();assert.equal(f.run(['--check']).status,0);
  const {stderr,result}=confinedSearch(f);assert.equal(stderr,'');assert.equal(result.isError,false);assert.equal(result.content.length,1);
});

test('R2: setup grants the libraries stdlib extension modules link from outside the interpreter prefix and base',t=>{
  if(!confinement())return t.skip('host confinement unavailable');
  // Homebrew Python's _ssl links /opt/homebrew/opt/openssl@N and _decimal links mpdecimal, both outside its roots.
  const f=fixture(t);writeFileSync(join(f.packages,'sentence_transformers.py'),'import ssl, decimal, hashlib\n'+packageSource);
  const r=f.ready();status(r,'confined launch','ok');assert.equal(f.run(['--check']).status,0);
  const {stderr,result}=confinedSearch(f);assert.equal(stderr,'');assert.equal(result.isError,false);
  assert.equal(JSON.parse(result.content[0].text)[0].code,'TEST-1-READY');
});

test('a manifest grant whose path no longer exists drops out instead of blocking setup',t=>{
  const f=fixture(t);f.ready();const m=f.json(f.manifest),gone=join(f.home,'Cellar','libgone','1.0','lib','libgone.dylib');
  m.readOnly.push(gone);writeFileSync(f.manifest,JSON.stringify(m));
  const r=f.run(['--check']);assert.equal(r.status,1,r.stdout+r.stderr);status(r,'runtime manifest','stale');
  f.ready();assert.equal(f.json(f.manifest).readOnly.includes(gone),false);assert.equal(f.run(['--check']).status,0);
});

// T-MVS12VPX6VIZ: on Linux the helper reported no native libraries, so a runtime whose extension modules map a library
// from outside the system trees (a Linuxbrew or conda libssl.so.3) failed setup until the operator granted it by hand.
// The fixture library is a real shared object: a stdlib extension module, loaded but never initialised.
function nativeLibrary(f) {
  const r=spawnExited(f.python,['-I','-c','import os, sys, sysconfig\nd=sysconfig.get_config_var("DESTSHARED") or ""\n'+
    'if not os.path.isdir(d): d=os.path.join(sysconfig.get_path("platstdlib",vars={"platbase":sys.base_exec_prefix}),"lib-dynload")\n'+
    'print(os.path.join(d,sorted(n for n in os.listdir(d) if n.endswith(".so"))[0]) if os.path.isdir(d) else "")'],{env:f.env,encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);return r.stdout.trim()||null;
}
const loading=(library,source=packageSource)=>`import ctypes\nctypes.CDLL(${JSON.stringify(library)})\n`+source;
test('R1 (Linux): setup grants a library loaded through a symlinked soname outside the granted roots under the name the loader opens',t=>{
  if(process.platform!=='linux')return t.skip('Linux loader names');
  if(!confinement())return t.skip('host confinement unavailable');
  const f=fixture(t),source=nativeLibrary(f);if(!source)return t.skip('no stdlib extension module on disk');
  // A package tree like Linuxbrew's: lib/ holds the soname symlink, the versioned file lives elsewhere.
  const real=join(f.home,'vendor','Cellar','fixture','1.0','lib','libfixture.so.1.0'),soname=join(f.home,'vendor','lib','libfixture.so.1');
  for(const p of [real,soname])mkdirSync(join(p,'..'),{recursive:true});
  writeFileSync(real,readFileSync(source));symlinkSync('../Cellar/fixture/1.0/lib/libfixture.so.1.0',soname);
  writeFileSync(join(f.packages,'sentence_transformers.py'),loading(soname));
  const r=f.ready();status(r,'confined launch','ok');assert.equal(f.run(['--check']).status,0);
  assert.ok(f.json(f.manifest).readOnly.includes(soname),'the grant names the path the loader opens, not only the realpath');
  const {stderr,result}=confinedSearch(f);assert.equal(stderr,'');assert.equal(result.isError,false);
  assert.equal(result.content.length,1,'confined embed and rerank ran, without the BM25 fallback notice');
  assert.equal(JSON.parse(result.content[0].text)[0].code,'TEST-1-READY');
});

test('R2: a loaded library that cannot be granted, inside the map, makes setup and --check refuse with its path named',t=>{
  if(!['darwin','linux'].includes(process.platform))return t.skip('native library derivation is macOS and Linux only');
  const f=fixture(t),source=nativeLibrary(f);if(!source)return t.skip('no stdlib extension module on disk');
  const library=join(f.dir,'vendor','libfixture.so');mkdirSync(join(library,'..'),{recursive:true});writeFileSync(library,readFileSync(source));
  writeFileSync(join(f.packages,'sentence_transformers.py'),loading(library));
  const before=snapshot(f.root);
  for(const args of [['--check'],[]]) {
    const r=f.run(args),out=r.stdout+r.stderr;assert.equal(r.status,1,out);
    assert.ok(out.includes(`native library ${library} cannot be granted`),out);assert.match(out,/outside generated map data/);
  }
  assert.deepEqual(snapshot(f.root),before);assert.equal(lstatSafe(f.manifest),null);
});

test('setup registers the reranker key in Codex env_vars only with Jev on', t => {
  const f = fixture(t);
  f.ready(); f.config.designMap.rerank.jev = true; f.saveConfig();
  const stale = f.run(['--check']); assert.equal(stale.status, 1); status(stale, 'Codex', 'stale');
  f.ready();
  const registration = () => {
    const r = spawnExited(join(f.bin, 'codex'), ['mcp', 'get', 'design-map', '--json'], { env: f.env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout).transport;
  };
  const saved = registration();
  assert.deepEqual(saved.env_vars, ['TYPESAFE_API_KEY']);
  assert.equal(Object.hasOwn(saved.env, 'TYPESAFE_API_KEY'), false);
  const checked = f.run(['--check']); assert.equal(checked.status, 0, checked.stdout + checked.stderr);
  f.config.designMap.rerank.jev = false; f.saveConfig(); f.ready();
  assert.deepEqual(registration().env_vars ?? [], []);
});
