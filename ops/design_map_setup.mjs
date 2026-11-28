// Operator-only provisioning. Retrieval never calls this module or installs anything.
import { reason } from '../lib/child-reason.mjs';
import { accessSync, constants, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { loadProject, expandHome, DEFAULT_DESIGN_MAP_EMBED } from '../plugin/lib/config.mjs';
import { rerankBackend } from '../lib/gates/systemone-client.mjs';
import { installedCopies, resolvePath } from '../plugin/lib/installed.mjs';
import { withLock, writeAtomic } from '../plugin/lib/state.mjs';
import { embeddingPrefixes, mapHash, readMap, writeIndexes } from './design_map.mjs';
import { buildEmbeddings, commandHash } from './design_map_embeddings.mjs';
import { readEmbeddings, writeEmbeddings } from './design_map_vectors.mjs';
import { codexConfigPath } from '../lib/codex-trust.mjs';
import { prepareConfinedLaunch, runtimeManifestPath } from './design_map_confined.mjs';

const helper=fileURLToPath(new URL('./design_map_setup.py',import.meta.url));
const adapter=fileURLToPath(new URL('./design_map_embed.py',import.meta.url));
const clean=value=>String(value??'').replace(/[\r\n\t]+/g,' ').slice(0,1000);
const contains=(parent,path)=>path===parent||path.startsWith(parent.endsWith('/')?parent:parent+'/');
const quote=s=>`'${s.replaceAll("'","'\\''")}'`;
const ok={status:'ok'};
const missing=detail=>({status:'missing',detail});
const stale=detail=>({status:'stale',detail});
function executable(name) {
  const candidates=name.includes('/')?[resolve(expandHome(name))]:(process.env.PATH??'').split(':').map(p=>resolve(p,name));
  return candidates.find(p=>{try{accessSync(p,constants.X_OK);return lstatSync(p).isFile()||lstatSync(p).isSymbolicLink();}catch{return false;}});
}
function json(file) {
  try {
    if(!lstatSync(file).isFile())throw new Error(`${file}: regular JSON file required`);
    return JSON.parse(readFileSync(file,'utf8'));
  }catch(error){if(error.code==='ENOENT')return null;throw error;}
}
function run(command,args,{input,online=false,cwd}={}) {
  const env={...process.env,PYTHONDONTWRITEBYTECODE:'1',HF_HUB_OFFLINE:online?'0':'1',TRANSFORMERS_OFFLINE:online?'0':'1',HF_HUB_DISABLE_TELEMETRY:'1'};
  const r=spawnSync(command,args,{env,cwd,input,encoding:'utf8',timeout:online?600_000:120_000,maxBuffer:4*1024*1024});
  if(r.error||r.status!==0)throw new Error(`${command}: ${clean(reason(r))}`);
  return r.stdout;
}
function outside(path,map,label) {
  if(!isAbsolute(path)||/[\0\r\n]/.test(path))throw new Error(`${label} requires an absolute path`);
  const canonical=resolvePath(path);
  if(contains(map,canonical))throw new Error(`${label} must be outside generated map data`);
  return canonical;
}
function asset(path,map,label) {
  if(typeof path!=='string'||resolve(path)!==path)throw new Error(`${label} requires a normalized absolute path`);
  const canonical=outside(path,map,label);
  if(contains(canonical,map))throw new Error(`${label} grant must not contain the map or filesystem root`);
}
function inspectPython(python,models,install=false) {
  try{return JSON.parse(run(python,['-I','-B',helper],{input:JSON.stringify({models,install}),online:install}));}
  catch(error){return {environment:missing(clean(error.message))};}
}
function checkMetadata(dir) {
  for(const name of ['map.json','index.json','index-terms.json','index-embeddings.json','index-vectors.f32']) {
    try {if(!lstatSync(join(dir,name)).isFile())throw new Error(`${name}: regular metadata file required (no symlinks)`);}
    catch(error){if(error.code!=='ENOENT')throw error;}
  }
}
function prepareModel(python,kind,spec) {
  mkdirSync(dirname(spec.path),{recursive:true});
  const scratch=mkdtempSync(join(dirname(spec.path),'.design-map-model-')),prepared=join(scratch,'prepared'),backup=join(scratch,'previous');
  let moved=false;
  try {
    const result=inspectPython(python,{[kind]:{...spec,path:prepared}},true);
    if(result.models?.[kind]?.status!=='ok')throw new Error(result.environment.detail??`failed to prepare ${kind} model`);
    // Save into a new private tree so stale asset symlinks cannot redirect writes.
    try {lstatSync(spec.path);renameSync(spec.path,backup);moved=true;}catch(error){if(error.code!=='ENOENT')throw error;}
    renameSync(prepared,spec.path);
    if(moved)console.log(`Kept previous ${kind} model assets: ${backup}`);
    else rmSync(scratch,{recursive:true,force:true});
  }catch(error) {
    if(moved&&!existsSync(spec.path))renameSync(backup,spec.path);
    rmSync(scratch,{recursive:true,force:true});throw error;
  }
}
function expectedPolicy(info,python,models,embed,rerank,previous,map) {
  if(info.environment.status!=='ok')return null;
  // A grant whose path is gone (a library from an upgraded package's versioned tree) drops out rather than block setup.
  const roots=[...(info.prefix===info.base?[]:[info.prefix]),info.base==='/usr'?'/usr/lib':info.base,...(previous?.readOnly??[]).filter(p=>existsSync(p))];
  if(process.platform==='linux')for(const p of ['/usr/lib','/lib','/lib64'])if(existsSync(p))roots.push(p);
  // Native libraries the runtime loaded from outside its roots, under the paths the loader opens: the install name
  // dyld checks on macOS, the search-path name (a soname symlink) on Linux. The confined launch binds a grant at its
  // path and its realpath, so a library is granted when either lies outside the roots (the confined profile already
  // reads /usr/lib and /System/Library). Each is granted as one file, never its directory.
  const granted=[...roots,...roots.map(resolvePath),'/usr/lib','/System/Library'],covered=path=>granted.some(root=>contains(root,path));
  for(const library of info.libraries??[]) {
    if(covered(library)&&covered(resolvePath(library)))continue;
    try{asset(library,map,'runtime asset');}catch(error){throw new Error(`native library ${library} cannot be granted: ${error.message}`);}
    roots.push(library);
  }
  for(const root of roots){asset(root,map,'runtime asset');if(!existsSync(root))throw new Error(`missing runtime asset: ${root}`);}
  return {version:1,python,readOnly:[...new Set(roots)],models:{...previous?.models,[embed.model]:{
    path:models.embed.path,commandHash:commandHash(embed.command),queryPrefix:embed.queryPrefix,passagePrefix:embed.passagePrefix}},
    rerank:{model:rerank.model,path:models.rerank.path,k:rerank.k}};
}
// Prove the manifest end to end: one confined embed and one confined rerank, as the MCP server launches them.
function probeConfined(policy,map,models) {
  for(const [kind,model,request,valid] of [
    ['embed',models.embed.path,{model:models.embed.path,text:'probe'},row=>Array.isArray(row.vector)&&row.vector.length>0],
    ['rerank',models.rerank.path,{model:models.rerank.path,query:'probe',texts:['probe']},row=>Array.isArray(row.scores)&&row.scores.length===1]]) {
    let launch,r;
    try {
      launch=prepareConfinedLaunch({policy,model},map,{kind});
      r=spawnSync(launch.executable,launch.args,{cwd:launch.cwd,env:launch.env,stdio:launch.stdio,
        input:JSON.stringify(request)+'\n',encoding:'utf8',timeout:120_000,maxBuffer:4*1024*1024});
    }catch(error){return stale(`${kind}: ${clean(error.message)}`);}
    finally{launch?.afterSpawn();launch?.cleanup();}
    let row=null;try{row=JSON.parse(r.stdout.trim().split('\n')[0]);}catch{/* reported below */}
    if(r.error||r.status!==0||!row||!valid(row)) {
      // Name what the sandbox refused: dyld's "(blocked by sandbox)" install names, or the tail of the error.
      const blocked=[...new Set([...(r.stderr??'').matchAll(/'([^']+)' \(blocked by sandbox\)/g)].map(m=>m[1]))];
      return stale(`${kind} cannot run confined: `+(blocked.length?`blocked by sandbox: ${blocked.join(', ')}`
        :clean(reason({ ...r, stdout: '' }).split('\n').slice(-1)[0])));
    }
  }
  return ok;
}
function clients(expected) {
  const rows={};
  for(const [key,command] of [['Claude Code','claude'],['Codex','codex']]) {
    if(!executable(command)){rows[key]={...missing(`${command} CLI not installed`),blocked:true};continue;}
    try {
      let saved;
      if(command==='claude') {
        // `claude mcp get` also performs a health check. Read the structured user
        // record instead so --check never starts a server or creates client logs.
        const file=process.env.CLAUDE_CONFIG_DIR?join(process.env.CLAUDE_CONFIG_DIR,'.claude.json'):join(homedir(),'.claude.json');
        saved=json(file)?.mcpServers?.['design-map'];
      }else {
        // list also discovers authentication for unrelated HTTP servers. get is
        // a configuration-only read, so checking one stdio registration stays offline.
        let row;
        try {row=JSON.parse(run(command,['mcp','get','design-map','--json']));}
        catch(error){if(!/No MCP server named 'design-map' found\./.test(error.message))throw error;}
        if(row!==undefined&&(!row||row.name!=='design-map'||!row.transport))throw new Error('invalid Codex MCP configuration');
        saved=row?{...row.transport,enabled:row.enabled}:null;
      }
      rows[key]=!saved?missing('design-map is not registered'):saved.enabled===false||saved.type&&saved.type!=='stdio'||
        saved.command!==expected.command||!isDeepStrictEqual(saved.args,expected.args)||
        !isDeepStrictEqual(saved.env??{},expected.env)||
        command==='codex'&&!isDeepStrictEqual(saved.env_vars??[],expected.env_vars)?stale('design-map launch configuration differs'):ok;
    }catch(error){rows[key]={...stale(clean(error.message)),blocked:true};}
  }
  return rows;
}
function inspect(state) {
  const {python,models,embed,rerank,previous,map,manifest,dir,expected}=state;
  const info=inspectPython(python,models),rows={environment:info.environment,
    'embedding model':info.models?.embed??stale('embedding environment unavailable'),
    'rerank model':info.models?.rerank??stale('embedding environment unavailable')};
  const policy=expectedPolicy(info,python,models,embed,rerank,previous,map);
  rows['runtime manifest']=!previous?missing(manifest):policy&&isDeepStrictEqual(previous,policy)?ok:stale('runtime configuration differs');
  rows['confined launch']=rows['runtime manifest'].status!=='ok'?missing('runtime manifest not current'):
    ['embedding model','rerank model'].some(key=>rows[key].status!=='ok')?missing('local models not ready'):probeConfined(previous,map,models);
  try {
    checkMetadata(dir);
    const entries=readMap(dir);if(entries.faults.length)throw new Error(entries.faults[0]);
    const metadata=json(join(dir,'index-embeddings.json'));
    if(!metadata)rows.embeddings=missing('run setup to embed the map');
    else {
      if(metadata.model!==embed.model||metadata.command_hash!==commandHash(embed.command))throw new Error('configured model or command changed');
      readEmbeddings(dir,metadata,entries.entries,mapHash(entries.files),embed);rows.embeddings=ok;
    }
  }catch(error){rows.embeddings=stale(clean(error.message));}
  Object.assign(rows,clients(expected));
  return {rows,policy};
}
function report(rows) {
  for(const [name,{status,detail}] of Object.entries(rows))console.log(`${name}: ${status}${detail?' — '+clean(detail):''}`);
  return Object.values(rows).every(r=>r.status==='ok');
}
function register(client,state,remove) {
  const {expected}=state,claude=client==='Claude Code',command=claude?'claude':'codex';
  if(remove)run(command,['mcp','remove','design-map',...(claude?['--scope','user']:[])]);
  run(command,['mcp','add',...(claude?['--transport','stdio','--scope','user']:[]),'design-map',
    claude?'-e':'--env',`ORBIT_DESIGN_MAP_RUNTIME=${state.manifest}`,'--',expected.command,...expected.args]);
  if(!claude&&expected.env_vars.length) {
    // `codex mcp add` has no env_vars flag. Extend only the canonical table it just wrote;
    // fail closed if a future CLI changes that format. Persist names, never key values.
    const file=codexConfigPath(),text=readFileSync(file,'utf8'),header='[mcp_servers.design-map]';
    const lines=text.split('\n'),at=lines.indexOf(header);
    if(at<0||lines.lastIndexOf(header)!==at)throw new Error('Codex did not write the expected design-map table');
    lines.splice(at+1,0,`env_vars = ${JSON.stringify(expected.env_vars)}`);
    writeAtomic(file,lines.join('\n'));
  }
  console.log(`Registered design-map in ${client}`);
}
export function setupMain(argv) {
  try {
    const flags={};
    for(let i=0;i<argv.length;i++) {
      const arg=argv[i];if(Object.hasOwn(flags,arg))throw new Error(`duplicate option ${arg}`);
      if(['--check','--install'].includes(arg))flags[arg]=true;
      else if(['--python','--runtime'].includes(arg)&&argv[i+1]&&!argv[i+1].startsWith('--'))flags[arg]=argv[++i];
      else throw new Error(`unknown option or missing value: ${arg}`);
    }
    const project=loadProject(),dir=project.designMap.dir,map=resolvePath(dir);
    const manifest=resolve(expandHome(flags['--runtime']??runtimeManifestPath()));
    outside(manifest,map,'runtime manifest');
    const previous=json(manifest);
    if(previous?.readOnly!==undefined&&!Array.isArray(previous.readOnly))throw new Error('invalid runtime readOnly grants');
    for(const root of previous?.readOnly??[])asset(root,map,'runtime asset');
    const embed={...embeddingPrefixes(project.designMap.embed.model),...project.designMap.embed},rerank=project.designMap.rerank;
    // MCP identities are organization/name strings; generated paths cannot select executable assets.
    for(const model of [embed.model,rerank.model])if(!/^[\w-]+\/[\w.-]+$/.test(model)||model.split('/').some(p=>p==='.'||p==='..'))throw new Error('setup requires organization/name model identities for confined MCP');
    const root=dirname(manifest),managedPython=join(root,'venv','bin','python');
    const python=flags['--python']?(executable(flags['--python'])??resolve(expandHome(flags['--python']))):previous?.python??managedPython;
    asset(python,map,'Python interpreter');
    const models={embed:{model:embed.model,path:previous?.models?.[embed.model]?.path??join(root,'models',embed.model.replace('/','--'))},
      rerank:{model:rerank.model,path:previous?.rerank?.model===rerank.model?previous.rerank.path:join(root,'models',rerank.model.replace('/','--'))}};
    for(const spec of Object.values(models))asset(spec.path,map,'model asset');
    const copies=installedCopies(),installed=copies.find(copy=>{
      const bin=join(copy,'bin','orbit');return executable(bin)&&contains(copy,realpathSync(bin));
    });
    const {keyEnv}=rerankBackend(project);
    // One user-scope registration serves every repository: it names only the shared design map. The server reads
    // the project map and query log from the project its session runs in, never the project setup ran in.
    const expected={command:installed?join(installed,'bin','orbit'):'',args:['design-map','mcp','--dir',dir],
      env:{ORBIT_DESIGN_MAP_RUNTIME:manifest},env_vars:rerank.jev&&keyEnv?[keyEnv]:[]};
    const state={python,models,embed,rerank,previous,map,manifest,dir,expected};
    let inspection=inspect(state);
    if(!installed)inspection.rows['installed Orbit']=missing('install Orbit, then rerun setup');
    if(flags['--check'])return report(inspection.rows)?0:1;
    if(!installed||Object.values(inspection.rows).some(r=>r.blocked)){report(inspection.rows);return 1;}
    // Like embedMap, refuse generated metadata links before any repair. Atomic
    // publication must never follow a map-supplied link into an entry or other data.
    checkMetadata(dir);
    if(Object.values(inspection.rows).every(r=>r.status==='ok')) {
      report(inspection.rows);console.log('Design-map runtime ready; nothing to do.');return 0;
    }
    if(inspection.rows.environment.status!=='ok'&&flags['--install']) {
      if(!executable(python)) {
        if(python!==managedPython)throw new Error('configured Python is missing; select an existing --python interpreter');
        const base=['python3.13','python3.12','python3'].map(executable).find(Boolean);
        if(!base)throw new Error('install Python first, then rerun setup --install');
        mkdirSync(root,{recursive:true});run(base,['-m','venv',join(root,'venv')]);console.log('Created embedding environment');
      }
      run(python,['-I','-B','-m','pip','install','sentence-transformers'],{online:true});
      console.log('Installed sentence-transformers');inspection=inspect(state);
    }
    if(inspection.rows.environment.status!=='ok'){report(inspection.rows);console.error('design-map setup: use --install to provision the environment, or --python <prepared interpreter>');return 1;}
    for(const [kind,label] of [['embed','embedding model'],['rerank','rerank model']])if(inspection.rows[label].status!=='ok') {
      if(!flags['--install']){report(inspection.rows);console.error('design-map setup: prepare local model assets or rerun with --install');return 1;}
      prepareModel(python,kind,models[kind]);
      console.log(`Prepared ${label}: ${models[kind].path}`);
    }
    inspection=inspect(state);
    if(['environment','embedding model','rerank model'].some(key=>inspection.rows[key].status!=='ok')){report(inspection.rows);return 1;}
    let changed=false;
    if(inspection.rows['runtime manifest'].status!=='ok') {
      mkdirSync(root,{recursive:true});writeAtomic(manifest,JSON.stringify(inspection.policy,null,2)+'\n');state.previous=inspection.policy;
      console.log(`Wrote runtime manifest: ${manifest}`);changed=true;
    }
    // Refuse before embedding or registering clients: a server on this runtime would serve BM25 alone.
    if(inspection.rows['confined launch'].status!=='ok') {
      const launch=probeConfined(state.previous,map,models);
      if(launch.status!=='ok') {
        report({...inspection.rows,'runtime manifest':ok,'confined launch':launch});
        console.error(`design-map setup: the confined runtime cannot start; add the path it names to readOnly in ${manifest} (setup keeps it), then rerun setup`);
        return 1;
      }
    }
    if(inspection.rows.embeddings.status!=='ok') {
      const mapData=readMap(dir);if(mapData.faults.length)throw new Error(mapData.faults[0]);
      if(!mapData.entries.length)throw new Error('cannot embed an empty map');
      const hash=mapHash(mapData.files),builtin=embed.command===DEFAULT_DESIGN_MAP_EMBED.command;
      const saved=buildEmbeddings(mapData.entries,hash,{...embed,cwd:project.main,
        ...(builtin?{model:models.embed.path,command:`${quote(python)} -I -B ${quote(adapter)}`}:{})});
      saved.model=embed.model;saved.command_hash=commandHash(embed.command);
      const current=readMap(dir);if(current.faults.length||mapHash(current.files)!==hash)throw new Error('map changed during embedding; run setup again');
      checkMetadata(dir);writeIndexes(dir);withLock(join(dir,'.design-map.lock'),()=>{checkMetadata(dir);writeEmbeddings(dir,saved);});
      console.log(`Rebuilt embeddings: ${mapData.entries.length} entries`);changed=true;
    }
    for(const client of ['Claude Code','Codex'])if(inspection.rows[client].status!=='ok'){register(client,state,inspection.rows[client].status==='stale');changed=true;}
    if(!report(inspect(state).rows))return 1;
    console.log(changed?'Design-map runtime ready.':'Design-map runtime ready; nothing to do.');return 0;
  }catch(error){console.error(`design-map setup: ${clean(error.message)}`);return 1;}
}
