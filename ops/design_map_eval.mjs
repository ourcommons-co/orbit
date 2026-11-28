// Growth-tolerant retrieval evaluation. Judgments belong to entry versions, never corpus versions.
import { createHash } from 'node:crypto';
import { existsSync, realpathSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { writeAtomic, withLock } from '../plugin/lib/state.mjs';
import { expandHome, loadProject } from '../plugin/lib/config.mjs';
import { safePath } from './design_map_segment.mjs';
import { parseBuildArgs, numeric } from './design_map_build.mjs';
import { readMap, mapHash, buildTermIndex, searchEntries, createMapSearcher, CODE_PATTERN, entryStatus } from './design_map.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const line=v=>typeof v==='string'&&v.trim().length>0&&!/[\r\n]/.test(v);
const id=row=>row.query_id??row.query;
const key=row=>JSON.stringify([id(row),row.code,row.content_sha256]);
const origin=row=>row.origin??'original';
function entryHashes(map) {
  if(map.faults.length)throw new Error(map.faults.join('\n'));
  const files=new Map(map.files.map(f=>[f.path,sha(f.bytes)]));
  return new Map(map.entries.map(e=>[e.code,files.get(e.path)]));
}
export function validateJudgments(set) {
  if(set?.version!==1||!Array.isArray(set.judgments)||!set.judgments.length)throw new Error('version 1 and nonempty judgments required');
  const seen=new Set(),queries=new Map();
  for(const row of set.judgments) {
    if(!line(row?.query)||(row.query_id!==undefined&&!line(row.query_id)))throw new Error('judgment query and optional query_id must be nonempty single lines');
    if(queries.has(id(row))&&queries.get(id(row))!==row.query)throw new Error('query_id must identify one query text');
    queries.set(id(row),row.query);
    if(typeof row.code!=='string'||!CODE_PATTERN.test(row.code))throw new Error('judgment code must be an entry code');
    if(![0,1].includes(row.grade))throw new Error('judgment grade must be binary (0 or 1)');
    if(typeof row.content_sha256!=='string'||!/^[a-f0-9]{64}$/.test(row.content_sha256))throw new Error('judgment content_sha256 must be a lowercase SHA-256 hash');
    if(!['original','pooled'].includes(origin(row)))throw new Error('judgment origin must be original or pooled');
    if((origin(row)==='pooled'||row.reason!==undefined)&&!line(row.reason))throw new Error('judgment reason must be a nonempty single line');
    if(seen.has(key(row)))throw new Error('duplicate query/code/content_sha256 judgment');seen.add(key(row));
  }
  for(const query of queries.keys())if(!set.judgments.some(r=>id(r)===query&&origin(r)==='original'))throw new Error('each query needs an original judgment');
  return set;
}
// Prefer a judgment of the current bytes; otherwise retain the latest available label and flag drift.
function labels(rows,hashes) {
  const result=new Map();
  for(const row of rows) {
    const prev=result.get(row.code),current=hashes.get(row.code);
    if(!prev||row.content_sha256===current||prev.content_sha256!==current)result.set(row.code,row);
  }
  return result;
}
const rank=(ranking,rows,hashes)=>{
  const relevant=new Set([...labels(rows,hashes).values()].filter(r=>r.grade===1&&hashes.has(r.code)).map(r=>r.code));
  const at=ranking.findIndex(code=>relevant.has(code));return at<0?null:at+1;
};
const metrics=ranks=>({hit10:ranks.filter(r=>r!==null&&r<=10).length/ranks.length,mrr:ranks.reduce((n,r)=>n+(r===null?0:1/r),0)/ranks.length});
export async function evaluate(map,set,ranker) {
  const hashes=entryHashes(map);validateJudgments(set);
  const changed=[],missing=[],groups=new Map();
  for(const row of set.judgments) {
    if(!hashes.has(row.code))missing.push(row);
    else if(hashes.get(row.code)!==row.content_sha256)changed.push({...row,current_sha256:hashes.get(row.code)});
    if(!groups.has(id(row)))groups.set(id(row),[]);groups.get(id(row)).push(row);
  }
  const per_query=[];
  for(const rows of groups.values()) {
    const first=rows[0],ranking=await ranker(first.query);
    if(!Array.isArray(ranking)||new Set(ranking).size!==ranking.length||ranking.some(code=>!hashes.has(code)))throw new Error('ranking must contain unique codes from the evaluated map');
    per_query.push({query:first.query,...(first.query_id===undefined?{}:{query_id:first.query_id}),
      original_rank:rank(ranking,rows.filter(r=>origin(r)==='original'),hashes),pooled_rank:rank(ranking,rows,hashes),
      returned_count:ranking.length,top10:ranking.slice(0,10)});
  }
  return {query_count:groups.size,candidate_count:map.entries.length,changed,missing,
    original:metrics(per_query.map(q=>q.original_rank)),pooled:metrics(per_query.map(q=>q.pooled_rank)),per_query};
}
export function poolJudgments(map,set,report) {
  const hashes=entryHashes(map),judged=new Set(set.judgments.map(key));
  return {version:1,judgments:report.per_query.flatMap(q=>q.top10.slice(0,5).map(code=>({query:q.query,
    ...(q.query_id===undefined?{}:{query_id:q.query_id}),code,grade:null,content_sha256:hashes.get(code),reason:''})).filter(row=>!judged.has(key(row))))};
}
export function appendJudgments(map,set,addition) {
  const hashes=entryHashes(map);validateJudgments(set);
  if(addition?.version!==1||!Array.isArray(addition.judgments)||!addition.judgments.length)throw new Error('append needs version 1 and nonempty judgments');
  const queries=new Map(set.judgments.map(r=>[id(r),r.query])),existing=new Map(set.judgments.map(r=>[key(r),r])),added=[];
  for(const input of addition.judgments) {
    const row={...input,origin:'pooled'};
    if(queries.get(id(row))!==row.query)throw new Error('append query is not in the original set');
    if(!hashes.has(row.code)||hashes.get(row.code)!==row.content_sha256)throw new Error('append code/content_sha256 must match the current map');
    if(!line(row.reason)||![0,1].includes(row.grade))throw new Error('append needs binary grade and a one-line reason');
    const prev=existing.get(key(row));
    if(prev) {
      if(prev.grade!==row.grade||origin(prev)==='pooled'&&prev.reason!==row.reason)throw new Error('conflicting judgment for the same entry version');
      continue;
    }
    existing.set(key(row),row);added.push(row);
  }
  return validateJudgments({...set,judgments:[...set.judgments,...added]});
}
export function knownItemJudgments(map,batch) {
  const hashes=entryHashes(map),books=new Set(batch),skipped=[],judgments=[];
  if(!books.size||[...books].some(b=>!/^[A-Z0-9]+$/.test(b)))throw new Error('--batch needs comma-separated book codes');
  for(const e of map.entries) {
    if(![e.code,...(e.merged_from??[])].some(code=>books.has(code.split('-')[0])))continue;
    if(entryStatus(e)==='deprecated'||!e.eval_queries) {skipped.push(e.code);continue;}
    judgments.push({query_id:`known-item:${e.code}`,query:e.eval_queries[1],code:e.code,grade:1,content_sha256:hashes.get(e.code)});
  }
  if(!judgments.length)throw new Error('batch has no active entries with eval_queries');
  return {set:{version:1,judgments},skipped};
}
const json=file=>JSON.parse(readFileSync(file,'utf8'));
function canonicalPath(file) {
  let parent=resolve(file);const tail=[];
  while(!existsSync(parent)) {tail.unshift(basename(parent));parent=dirname(parent);}
  return join(realpathSync(parent),...tail);
}
function outputPath(file,dir,inputs) {
  const requested=resolve(expandHome(file));safePath(requested);
  const out=canonicalPath(requested);dir=canonicalPath(dir);inputs=inputs.filter(Boolean).map(canonicalPath);
  if(inputs.includes(out)||out===dir||out.startsWith(join(dir,'entries')+'/'))throw new Error('output must not overwrite map or judgment inputs');
  if(['map.json','index.json','index-terms.json','index-validation.json','index-embeddings.json','index-vectors.f32'].some(name=>out===join(dir,name)))throw new Error('output must not overwrite map metadata');
  return out;
}
export async function evalMain(argv) {
  const {flags,pos}=parseBuildArgs(argv,{'--dir':'value','--queries':'value','--known-item':'boolean','--batch':'value','--pool':'value','--append':'value','--json':'boolean',
    '--hybrid':'boolean','--rerank':'boolean','--command':'value','--rerank-command':'value','--rerank-model':'value','--rerank-k':'value'});
  if(pos.length||Boolean(flags['--queries'])===Boolean(flags['--known-item']))throw new Error('eval needs --queries <file> or --known-item --batch <book codes>');
  if(flags['--known-item']&&(!flags['--batch']||flags['--append']||flags['--pool'])||flags['--batch']&&!flags['--known-item'])throw new Error('--batch requires --known-item; synthetic sets cannot pool or append');
  if((flags['--rerank']||flags['--command'])&&!flags['--hybrid'])throw new Error('--rerank and --command require --hybrid');
  if(['--rerank-k','--rerank-command','--rerank-model'].some(k=>flags[k]!==undefined)&&!flags['--rerank'])throw new Error('rerank options require --rerank');
  const dir=flags['--dir']?resolve(expandHome(flags['--dir'])):loadProject().designMap.dir,map=readMap(dir);entryHashes(map);
  const queriesFile=flags['--queries']?resolve(expandHome(flags['--queries'])):null,appendFile=flags['--append']?resolve(expandHome(flags['--append'])):null;
  const poolFile=flags['--pool']?outputPath(flags['--pool'],dir,[queriesFile,appendFile]):null;
  if(appendFile) {safePath(queriesFile);outputPath(queriesFile,dir,[appendFile]);}
  const before=queriesFile?readFileSync(queriesFile,'utf8'):null;
  const known=flags['--known-item']?knownItemJudgments(map,flags['--batch'].split(',')):null;
  let set=known?.set??JSON.parse(before);validateJudgments(set);
  if(appendFile)set=appendJudgments(map,set,json(appendFile));
  const warnings=[],index=flags['--hybrid']?null:buildTermIndex(map.entries);
  const rerank=flags['--rerank']?{
    ...(flags['--rerank-command']?{command:flags['--rerank-command']}:{}),...(flags['--rerank-model']?{model:flags['--rerank-model']}:{}),
    ...(flags['--rerank-k']?{k:numeric(flags,'--rerank-k',50,{integer:true,min:1})}:{})}:false;
  const searcher=flags['--hybrid']?createMapSearcher(dir,{snapshot:map,...(flags['--command']?{command:flags['--command']}:{}),rerank,warn:message=>warnings.push(message)}):null;
  let result;
  try {
    result=await evaluate(map,set,async query=>{
      if(warnings.length)throw new Error(`evaluation refuses retrieval fallback: ${warnings.join('; ')}`);
      const hits=searcher?await searcher.search(query,{max:map.entries.length}):searchEntries(map.entries,query,{index,max:Infinity}).filter(e=>entryStatus(e)!=='deprecated');
      if(warnings.length)throw new Error(`evaluation refuses retrieval fallback: ${warnings.join('; ')}`);
      return hits.map(e=>e.code);
    });
  }finally {searcher?.close();}
  const report={version:1,set:known?'synthetic-known-item':'judged',retriever:flags['--rerank']?'hybrid-rerank':flags['--hybrid']?'hybrid':'bm25',
    map_hash:mapHash(map.files),judgments_sha256:sha(JSON.stringify(set)),...(known?{batch:flags['--batch'].split(','),skipped:known.skipped}:{}),...result};
  if(appendFile)withLock(queriesFile+'.lock',()=>{
    if(readFileSync(queriesFile,'utf8')!==before)throw new Error('judgment file changed during evaluation; retry append');
    if(JSON.stringify(JSON.parse(before))!==JSON.stringify(set))writeAtomic(queriesFile,JSON.stringify(set,null,2)+'\n');
  });
  if(poolFile)writeAtomic(poolFile,JSON.stringify(poolJudgments(map,set,report),null,2)+'\n');
  if(flags['--json'])console.log(JSON.stringify(report,null,2));
  else {
    console.log(`${report.set}: ${report.query_count} queries; ${report.retriever}; changed: ${report.changed.length}; missing: ${report.missing.length}`);
    console.log(['original','pooled'].map(name=>`${name}: hit@10 ${report[name].hit10.toFixed(4)}, MRR ${report[name].mrr.toFixed(4)}`).join(' | '));
    for(const name of ['changed','missing'])for(const r of report[name])console.log(`${name}: ${r.code}\t${r.query}`);
    if(known)console.log(`Skipped without eval_queries or deprecated: ${known.skipped.length}`);
  }
  return 0;
}
