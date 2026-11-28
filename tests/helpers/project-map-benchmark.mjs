// Manual latency experiment, not a CI wall-clock assertion. No downloads or provider quota.
// node tests/helpers/project-map-benchmark.mjs [project-count] [design-count] [--diverse] [--revision <commit>] [--no-record] [--no-entries-file]
// The helper builds the maps, so it writes each map's indexes and index-validation.json the way `hash` does;
// --no-record leaves the record out, for the full-scan comparison (a --revision runtime older than the record, or
// than its version, ignores it), and --no-entries-file leaves an index.json that names no entries, so reads parse.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, symlinkSync, realpathSync, unlinkSync } from 'node:fs';
import { tmpdir, cpus, release } from 'node:os';
import { join, resolve } from 'node:path';
import { writeIndexes } from '../../ops/design_map.mjs';
import { writeEmbeddings } from '../../ops/design_map_vectors.mjs';
import { withoutOrbitEnv } from './ops-fixture.mjs';
import { writeCorpus } from './project-map-corpus.mjs';
import { spawnExited } from './child-status.mjs';

const repo=resolve(import.meta.dirname,'../..'),root=realpathSync(mkdtempSync(join(tmpdir(),'orbit-cold-map-')));
const args=process.argv.slice(2),diverse=args.includes('--diverse'),record=!args.includes('--no-record'),entriesFile=!args.includes('--no-entries-file');
for(const flag of ['--diverse','--no-record','--no-entries-file'])if(args.includes(flag))args.splice(args.indexOf(flag),1);
let revision;const revisionAt=args.indexOf('--revision');
if(revisionAt!==-1)[,revision]=args.splice(revisionAt,2);
const projectCount=Number(args[0]??6053),designCount=Number(args[1]??17072);
const env={...withoutOrbitEnv(),HOME:join(root,'home'),CODEX_HOME:join(root,'home/.codex')};
delete env.NODE_OPTIONS;
function run(command,args) {
  const result=spawnExited(command,args,{env,encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);return result.stdout;
}
try {
  assert.ok([projectCount,designCount].every(n=>Number.isSafeInteger(n)&&n>=4),'counts must be integers >= 4');
  let entryPoint=join(repo,'ops/design_map.mjs');
  if(revision) {
    // Materialize only this repository's runtime at the requested revision. No
    // branch switch, another session's worktree, install or source edits involved.
    const parent=join(root,'revision');mkdirSync(parent);
    const archive=spawnExited('git',['archive','--format=tar',revision,'ops','plugin','lib','chain','package.json'],{cwd:repo,maxBuffer:64*1024*1024});
    assert.equal(archive.status,0,archive.stderr?.toString());
    const unpack=spawnExited('tar',['-x','-C',parent],{input:archive.stdout});assert.equal(unpack.status,0,unpack.stderr?.toString());
    symlinkSync(join(repo,'node_modules'),join(parent,'node_modules'),'dir');entryPoint=join(parent,'ops/design_map.mjs');
  }
  mkdirSync(env.HOME);
  const runtime=join(root,'runtime'),model=join(root,'model');mkdirSync(model);
  run('python3',['-m','venv','--without-pip',runtime]);
  const python=join(runtime,'bin/python');
  const [base,packages]=JSON.parse(run(python,['-I','-c','import sys,sysconfig,json; print(json.dumps([sys.base_prefix,sysconfig.get_path("purelib")]))']));
  // Deterministic model doubles run through the actual bundled adapters and confinement.
  writeFileSync(join(packages,'sentence_transformers.py'),`class Vector(list):
    def tolist(self): return list(self)
class SentenceTransformer:
    def __init__(self, *args, **kwargs): pass
    def encode(self, texts, **kwargs): return [Vector([1,0]) for text in texts]
class CrossEncoder(SentenceTransformer):
    def parameters(self): return []
    def predict(self, pairs, **kwargs): return Vector([0 for pair in pairs])
`);
  const readOnly=[runtime,base==='/usr'?'/usr/lib':base];
  if(process.platform==='linux')for(const path of ['/lib','/lib64','/usr/lib'])if(existsSync(path))readOnly.push(path);
  env.ORBIT_DESIGN_MAP_RUNTIME=join(env.HOME,'runtime.json');
  writeFileSync(env.ORBIT_DESIGN_MAP_RUNTIME,JSON.stringify({version:1,python,readOnly,
    rerank:{model:'fixture/reranker',path:model,k:50},models:{'fixture/model':{path:model,commandHash:'a'.repeat(64)}}}));
  const workload={};
  for(const [label,count] of [['project',projectCount],['design',designCount]]) {
    const dir=join(root,label),files=writeCorpus(dir,count,{project:label==='project',diverse});
    // map.json, index.json, index-terms.json and index-validation.json as `hash` writes them, from a full read.
    const hash=writeIndexes(dir),codes=JSON.parse(readFileSync(join(dir,'index.json'),'utf8')).map(e=>e.code);
    writeEmbeddings(dir,{version:1,hash,model:'fixture/model',command_hash:'a'.repeat(64),dimension:2,
      codes,vectors:codes.map(()=>[1,0])});
    if(!record)unlinkSync(join(dir,'index-validation.json'));
    if(!entriesFile)writeFileSync(join(dir,'index.json'),'[]\n');
    workload[label]={entries:count,markdown_bytes:files.reduce((n,f)=>n+f.bytes.length,0),hash,validation_record:existsSync(join(dir,'index-validation.json'))};
  }
  const log=join(env.HOME,'queries.jsonl');
  const messages=[{jsonrpc:'2.0',id:0,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'benchmark',version:'1'}}},
    ...[['search',{query:'validation',source:'all'}],['search',{query:'validation',source:'project'}],
      ['search',{query:'validation',source:'design'}],['get',{code:'PH4-S1-VALIDATION',source:'project'}],
      ['get',{code:'BOOK4-S1-VALIDATION',source:'design'}]].map(([name,args],i)=>({jsonrpc:'2.0',id:i+1,method:'tools/call',params:{name,arguments:args}}))];
  const start=performance.now();
  const child=spawnExited(process.execPath,[entryPoint,'mcp','--dir',join(root,'design'),'--project-dir',join(root,'project'),'--log',log],
    {cwd:root,env,input:messages.map(JSON.stringify).join('\n')+'\n',encoding:'utf8',maxBuffer:2e6});
  assert.equal(child.status,0,child.stderr);assert.equal(child.stderr,'','benchmark must not use lexical/rerank fallback');
  const replies=child.stdout.trim().split('\n').map(JSON.parse);
  assert.equal(replies.length,messages.length);for(const reply of replies.slice(1))assert.equal(reply.result.isError,false,JSON.stringify(reply));
  console.log(JSON.stringify({environment:{node:process.version,platform:process.platform,arch:process.arch,os:release(),cpu:cpus()[0].model},
    workload,diverse,validation_record:record,entries_file:entriesFile,revision:revision??'working tree',model:'confined deterministic two-dimensional encoder and constant-score reranker; no inference/download cost',
    process_ms:performance.now()-start,requests:readFileSync(log,'utf8').trim().split('\n').map(JSON.parse).map(({tool,parameters,latency_ms})=>({tool,parameters,latency_ms}))},null,2));
}finally {rmSync(root,{recursive:true,force:true});}
