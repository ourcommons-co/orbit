// Exact local vector retrieval. Provider commands are trusted project configuration,
// never executable content taken from a generated index.
import { reason } from '../lib/child-reason.mjs';
import { spawnSync } from 'node:child_process';
import { projectDetailTexts } from './design_map_project.mjs';
import { commandHash, preparedProvider } from './design_map_provider.mjs';
export { commandHash } from './design_map_provider.mjs';

const order = (a,b) => a < b ? -1 : a > b ? 1 : 0;
export const embeddingText = entry => [entry.title,entry.directive,entry.applies_when,...entry.tags,...projectDetailTexts(entry)].join('\n');
// JSON floats take much more room than binary vectors. Scale with the corpus;
// a fixed subprocess limit can silently cap valid maps at ~33k 384-D entries.
export const embeddingOutputLimit = count => Math.max(16*1024*1024,count*64*1024);

function magnitude(vector) {
  if(!(Array.isArray(vector)||vector instanceof Float32Array)||!vector.length||!vector.every(Number.isFinite))throw new Error('embedding vector must contain finite numbers');
  const norm=Math.hypot(...vector);
  if(!Number.isFinite(norm)||norm===0)throw new Error('embedding vector must have a finite nonzero norm');
  return norm;
}
export function validateVectors(vectors,count,dimension=vectors?.[0]?.length) {
  if(!Number.isSafeInteger(dimension)||dimension<1||!Array.isArray(vectors)||vectors.length!==count)throw new Error('embedding vector count or dimension mismatch');
  for(const vector of vectors) {
    magnitude(vector);
    if(vector.length!==dimension)throw new Error('embedding vector dimension mismatch');
  }
  return dimension;
}
// Texts per embedding call. Each call has its own ten-minute limit, so a map's size never decides whether embed
// finishes: one call for a whole 16,253-entry map took 9:45 on a laptop CPU and timed out on a slower one.
export const EMBED_BATCH=2048;
export function embedTexts(texts,options) {
  const {model,command,cwd,env}=preparedProvider(options,{mapDir:options.mapDir});
  for(const [name,value] of Object.entries({model,command}))if(typeof value!=='string'||!value.trim()||value.includes('\0'))throw new Error(`embedding ${name} must be a nonempty string without NUL`);
  const size=options.batchSize??EMBED_BATCH;
  if(!Number.isSafeInteger(size)||size<1)throw new Error('embedding batch size must be a positive integer');
  const vectors=[];
  for(let start=0;start===0||start<texts.length;start+=size) {
    const batch=texts.slice(start,start+size),input=batch.map(text=>JSON.stringify({model,text})).join('\n')+'\n';
    const result=spawnSync(command,{shell:true,cwd,env,input,encoding:'utf8',timeout:600_000,maxBuffer:embeddingOutputLimit(batch.length)}); // safety-allow: operator-configured embedding command; model and text travel only through stdin.
    if(result.error||result.status!==0)throw new Error(`embedding command failed: ${reason({ ...result, stdout: '' })}`);
    try { vectors.push(...result.stdout.trim().split('\n').map(line=>JSON.parse(line).vector)); }
    catch { throw new Error('embedding command must emit one JSON object with a vector per input line'); }
  }
  validateVectors(vectors,texts.length);
  return vectors;
}
export function buildEmbeddings(entries,hash,options) {
  const vectors=embedTexts(entries.map(entry=>(options.passagePrefix??'')+embeddingText(entry)),options);
  return {version:1,hash,model:options.model,command_hash:commandHash(options.command),
    query_prefix:options.queryPrefix??'',passage_prefix:options.passagePrefix??'',
    dimension:vectors[0].length,codes:entries.map(e=>e.code),vectors};
}
export function validateEmbeddings(saved,entries,hash,options={}) {
  if(!saved||saved.version!==1||saved.hash!==hash)throw new Error('missing or stale embeddings');
  if(typeof saved.model!=='string'||!saved.model.trim()||typeof saved.command_hash!=='string'||
    !Array.isArray(saved.codes)||saved.codes.length!==entries.length||saved.codes.some((code,i)=>code!==entries[i].code))throw new Error('invalid embeddings metadata');
  for(const [savedKey,optionKey] of [['query_prefix','queryPrefix'],['passage_prefix','passagePrefix']]) {
    const prefix=saved[savedKey]===undefined?'':saved[savedKey];
    if(typeof prefix!=='string'||prefix.includes('\0')||prefix!==(options[optionKey]??''))throw new Error('embedding prefix changed; run embed again');
  }
  validateVectors(saved.vectors,entries.length,saved.dimension);
}
export function cosineSearch(entries,vectors,query) {
  validateVectors(vectors,entries.length,query.length);
  const norm=magnitude(query),unit=query.map(v=>v/norm);
  return entries.map((entry,i)=>{
    const length=magnitude(vectors[i]);
    const score=vectors[i].reduce((sum,v,j)=>sum+(v/length)*unit[j],0);
    return {...entry,score};
  }).sort((a,b)=>b.score-a.score||order(a.code,b.code));
}
export function reciprocalRankFusion(rankings,max=20) {
  const scores=new Map();
  for(const ranking of rankings)ranking.forEach((entry,i)=>{
    const previous=scores.get(entry.code);
    scores.set(entry.code,{...entry,score:(previous?.score??0)+1/(60+i+1)});
  });
  return [...scores.values()].sort((a,b)=>b.score-a.score||order(a.code,b.code)).slice(0,max);
}

// Validate and normalize once when a long-lived caller opens its snapshot.
export function createCosineSearcher(entries,vectors,dimension) {
  validateVectors(vectors,entries.length,dimension);
  const units=vectors.map(row=>{const norm=magnitude(row);return Float32Array.from(row,v=>v/norm);});
  return query=>{
    if(query.length!==dimension)throw new Error('embedding query dimension mismatch');
    const norm=magnitude(query),unit=query.map(v=>v/norm);
    return entries.map((entry,i)=>{
      let score=0;const row=units[i];
      for(let j=0;j<dimension;j++)score+=row[j]*unit[j];
      return {...entry,score};
    }).sort((a,b)=>b.score-a.score||order(a.code,b.code));
  };
}
