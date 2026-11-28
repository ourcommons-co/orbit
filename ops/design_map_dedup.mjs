// Conservative hygiene over an existing embedding snapshot; never deletes an entry.
import { lstatSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseDocument } from 'yaml';
import { expandHome, loadProject } from '../plugin/lib/config.mjs';
import { withLock, writeAtomic } from '../plugin/lib/state.mjs';
import { readMap, mapHash, entryStatus } from './design_map.mjs';
import { readEmbeddings } from './design_map_vectors.mjs';
import { safePath } from './design_map_segment.mjs';
import { parseBuildArgs } from './design_map_build.mjs';

const order=(a,b)=>a<b?-1:a>b?1:0;
const priority=(a,b)=>Number(b.confidence==='stated')-Number(a.confidence==='stated')||order(a.code,b.code);
const tokens=text=>new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]);
function overlap(a,b) {
  const intersection=[...a].filter(token=>b.has(token)).length;
  return a.size+b.size?intersection/(a.size+b.size-intersection):0;
}
function regular(file) {
  const stat=lstatSync(file);
  if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1)throw new Error(`${file}: unlinked regular file required`);
}
function reviewPath(dir) {
  const file=safePath(dir,'dedup-review.json');
  try {regular(file);}catch(error) {if(error.code!=='ENOENT')throw error;}
  return file;
}

export function dedupMap(dir,{threshold=0.92,apply=false}={}) {
  if(!Number.isFinite(threshold)||threshold<0||threshold>1)throw new Error('threshold must be a number from 0 to 1');
  const map=readMap(dir);
  if(map.faults.length)throw new Error(map.faults.join('\n'));
  const hash=mapHash(map.files),metadata=safePath(dir,'index-embeddings.json');regular(metadata);
  const saved=JSON.parse(readFileSync(metadata,'utf8'));
  const embeddings=readEmbeddings(dir,saved,map.entries,hash,{queryPrefix:saved.query_prefix??'',passagePrefix:saved.passage_prefix??''});
  const groups=new Map();
  map.entries.forEach((entry,i)=>{
    if(entryStatus(entry)==='deprecated')return;
    const norm=Math.hypot(...embeddings.vectors[i]);
    const row={...entry,vector:Float64Array.from(embeddings.vectors[i],v=>v/norm),tokens:tokens(entry.directive)};
    if(!groups.has(entry.domain))groups.set(entry.domain,[]);
    groups.get(entry.domain).push(row);
  });
  const pairs=[],retired=new Set(),changes=[];
  for(const rows of groups.values()) {
    rows.sort(priority);
    for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++) {
      const winner=rows[i],loser=rows[j];let cosine=0;
      for(let k=0;k<winner.vector.length;k++)cosine+=winner.vector[k]*loser.vector[k];
      cosine=Math.max(-1,Math.min(1,cosine));
      if(cosine<threshold)continue;
      const token_overlap=overlap(winner.tokens,loser.tokens);
      // A surviving winner must itself meet both thresholds; never collapse a transitive chain.
      const action=token_overlap>=0.8&&!retired.has(winner.code)&&!retired.has(loser.code)?'merge':'review';
      pairs.push({winner:winner.code,loser:loser.code,domain:winner.domain,cosine,token_overlap,action});
      if(action==='merge') {retired.add(loser.code);changes.push({entry:loser,winner:winner.code});}
    }
  }
  const review=reviewPath(dir);
  withLock(join(dir,'.design-map.lock'),()=>{
    const current=readMap(dir);
    if(current.faults.length||mapHash(current.files)!==hash)throw new Error('map changed during dedup; retry with current embeddings');
    reviewPath(dir);
    const edits=apply?changes.map(({entry,winner})=>{
      const file=safePath(dir,entry.path);regular(file);
      const bytes=map.files.find(f=>f.path===entry.path).bytes.toString('utf8');
      const front=bytes.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
      const doc=parseDocument(front[1]);doc.set('status','deprecated');doc.set('duplicate_of',winner);
      return {file,text:'---\n'+String(doc)+'---\n'+bytes.slice(front[0].length)};
    }):[];
    writeAtomic(review,JSON.stringify({version:1,map_hash:hash,threshold,token_threshold:0.8,pairs:pairs.filter(p=>p.action==='review')},null,2)+'\n');
    for(const {file,text} of edits)writeAtomic(file,text);
  });
  return {version:1,map_hash:hash,threshold,token_threshold:0.8,pairs,applied:apply?changes.length:0,review_file:review};
}

export function dedupMain(argv) {
  const {flags,pos}=parseBuildArgs(argv,{'--dir':'value','--threshold':'value','--apply':'boolean'});
  if(pos.length||flags['--threshold']?.trim()==='')throw new Error('usage: orbit design-map dedup [--dir <map>] [--threshold 0.92] [--apply]');
  const dir=flags['--dir']?resolve(expandHome(flags['--dir'])):loadProject().designMap.dir;
  console.log(JSON.stringify(dedupMap(dir,{threshold:Number(flags['--threshold']??0.92),apply:flags['--apply']??false}),null,2));
  return 0;
}
