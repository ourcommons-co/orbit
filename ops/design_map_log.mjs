// Shared, best-effort query observations for CLI and MCP retrieval.
import { createHash, randomUUID } from 'node:crypto';
import { appendFileSync, closeSync, constants, existsSync, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, renameSync, unlinkSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { expandHome, loadProject, optionalProject } from '../plugin/lib/config.mjs';

let configWarned=false;
// An explicit directory is usable without project configuration. Optional logging must not make
// unrelated adoption errors fatal to a search that already names its map.
export function cliSearchProject(explicitDir=false) {
  if(!explicitDir)return loadProject();
  try { return optionalProject(); }
  catch(error) {
    if(!configWarned)console.error(`design-map: query log unavailable: ${String(error.message).replace(/[\r\n\t]+/g,' ')}`);
    configWarned=true;return null;
  }
}

// Resolve existing parent aliases before checking that a configured log cannot overwrite map data.
function canonical(file) {
  const tail=[];let parent=resolve(file);
  while(!existsSync(parent)) {tail.unshift(basename(parent));parent=dirname(parent);}
  return join(realpathSync(parent),...tail);
}
const APPEND=constants.O_WRONLY|constants.O_CREAT|constants.O_APPEND|constants.O_NOFOLLOW;
function appendLog(file,dirs,text) {
  const path=resolve(expandHome(file)),target=canonical(path);
  for(const dir of Array.isArray(dirs)?dirs:[dirs]) {
    const map=canonical(dir);
    if(target===map||['entries','trade-offs','merged','sources','raw','refresh','repair'].some(name=>target===join(map,name)||target.startsWith(join(map,name)+'/'))||
      ['.map-stage-','.lint-stage-','.orbit-write-'].some(prefix=>target.startsWith(join(map,prefix)))||
      ['map.json','index.json','index-terms.json','index-validation.json','index-embeddings.json','index-vectors.f32',
        'dedup-review.json','merge-refused.json','dropped-by-repair.json','lint-intake.json','lint-costs.jsonl',
        'project-sources.json','refresh-log.jsonl','distill-missing.json','segments.json',
        '.design-map.lock','.design-map-build.lock','.project-refresh.lock']
        .some(name=>target===join(map,name)))throw new Error('query log must not overwrite map entries or metadata');
  }
  try {
    const stat=lstatSync(path);
    if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1)throw new Error('query log requires an unlinked regular file');
  }catch(error) {if(error.code!=='ENOENT')throw error;}
  mkdirSync(dirname(path),{recursive:true,mode:0o700});
  appendFileSync(path,text,{mode:0o600,flag:APPEND});
}

// A seedling's sandbox refuses the project's log. Its rows wait in the ideas folder, which every seedling can already
// write, under a name with no dot, which markdownOnlyDenies (ops/brainstorm.mjs) lets through and no note listing
// reads: the sandbox gains no permission. The name carries the log's hash since projects may share an ideas folder.
export const querySpoolPath=(file,ideas)=>join(ideas,`design-map-query-spool-${createHash('sha256').update(canonical(resolve(expandHome(file)))).digest('hex').slice(0,16)}`);

const MAX_SPOOL=16*1024*1024;
// A sandboxed session wrote this file: never follow a link, wait on a fifo or read without a bound.
function readSpool(path) {
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try {
    const stat=fstatSync(fd);
    if(!stat.isFile()||stat.nlink!==1||stat.size>MAX_SPOOL)throw new Error(`not an unlinked regular file of at most ${MAX_SPOOL} bytes`);
    return readFileSync(fd,'utf8');
  }finally {closeSync(fd);}
}
function spoolRow(line) {
  try {
    const row=JSON.parse(line);
    return row?.version===1&&typeof row.ts==='string'&&typeof row.tool==='string'&&typeof row.request_id==='string'?JSON.stringify(row):null;
  }catch {return null;}
}
/**
 * Host side: move what sandboxed searches spooled into the project's log. Rows arrive after any the host wrote
 * meanwhile, so a reader orders by ts. The rename takes the file from any later search, which starts a new one.
 */
export function collectQuerySpool(file,dirs,ideas) {
  const spool=querySpoolPath(file,ideas),taken=`${spool}.collecting-${process.pid}`;
  try {renameSync(spool,taken);}
  catch(error) {if(error.code==='ENOENT')return 0;throw error;}
  let raw;
  try {raw=readSpool(taken);}
  catch(error) {unlinkSync(taken);throw new Error(`query spool refused: ${error.message}`);}
  const lines=raw.split('\n').filter(Boolean),rows=lines.map(spoolRow).filter(Boolean);
  try {if(rows.length)appendLog(file,dirs,rows.join('\n')+'\n');}
  catch(error) {appendFileSync(spool,raw,{mode:0o600,flag:APPEND});unlinkSync(taken);throw error;}
  unlinkSync(taken);
  if(rows.length<lines.length)console.error(`design-map: dropped ${lines.length-rows.length} malformed query rows from the spool`);
  return rows.length;
}

export function createQueryLogger(file,dirs,{ideas=null}={}) {
  if(!file)return null;
  let warned=false;
  const warn=error=>{
    if(!warned)console.error(`design-map: query log unavailable: ${String(error.message).replace(/[\r\n\t]+/g,' ')}`);
    warned=true;
  };
  return row=>{
    const line=JSON.stringify(row)+'\n';
    try {appendLog(file,dirs,line);}
    catch(error) {
      if(!ideas||!['EACCES','EPERM','EROFS'].includes(error.code))return warn(error);
      try {appendFileSync(querySpoolPath(file,ideas),line,{mode:0o600,flag:APPEND});}
      catch {warn(error);}
      return;
    }
    if(ideas)try {collectQuerySpool(file,dirs,ideas);}catch(error) {warn(error);}
  };
}

/**
 * The row's `reranker` (and `jev_fallback`) fields from one search's rankings, keyed by map label:
 * { design: { reranker: 'jev' | 'cross-encoder' | null, jev_fallback? } , project: ... }. The reranker that
 * ordered each map's rows, so a later study can compare them on real traffic; a Jev fallback names its reason.
 */
export function rankingFields(rankings) {
  if(!rankings)return {};
  const labels=Object.entries(rankings).filter(([,r])=>r);
  const fallback=labels.filter(([,r])=>r.jev_fallback);
  return {reranker:Object.fromEntries(labels.map(([label,r])=>[label,r.reranker??null])),
    ...(fallback.length?{jev_fallback:Object.fromEntries(fallback.map(([label,r])=>[label,r.jev_fallback]))}:{})};
}

const processSession=randomUUID(),writers=new Map();
/** One observation per CLI invocation; repeated in-process calls share the warning and fallback session. */
export function cliQueryLog(file,dirs,parameters,{started=performance.now(),env=process.env,ideas=null}={}) {
  if(!file)return null;
  const spoolDir=env.ORBIT_IDEAS||ideas,key=JSON.stringify([file,dirs,spoolDir]);
  if(!writers.has(key))writers.set(key,createQueryLogger(file,dirs,{ideas:spoolDir}));
  const record=writers.get(key),requestId=randomUUID(),sessionId=env.ORBIT_DESIGN_MAP_SESSION||processSession;
  return (top10=[],error,rankings=null)=>record({version:1,ts:new Date().toISOString(),session_id:sessionId,request_id:requestId,
    tool:'cli-search',query:parameters.query,parameters,top10,latency_ms:performance.now()-started,...rankingFields(rankings),
    ...(error?{error:String(error.message??error).slice(0,1024)}:{})});
}
