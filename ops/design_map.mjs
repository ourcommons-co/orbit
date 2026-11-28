#!/usr/bin/env node
// Local, deterministic design-map tools. Entry files remain the source of truth.
import { validEvalQueries } from './design_map_eval_queries.mjs';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { PROJECT_KINDS, projectDetailTexts, projectUnitFaults, projectCitationFaults } from './design_map_project.mjs';
import { createTextScanner, scannerDigest } from '../plugin/lib/generality.mjs';
import { rfcCitationFaults, rfcUnitFaults } from './design_map_rfc.mjs';
import { sourceChecker, sourceFaults } from './design_map_sources.mjs';
import { expandHome, loadProject, optionalProject, DEFAULT_DESIGN_MAP_EMBED, DEFAULT_DESIGN_MAP_RERANK } from '../plugin/lib/config.mjs';
import { writeAtomic, withLock } from '../plugin/lib/state.mjs';
import { buildEmbeddings, createCosineSearcher, embedTexts, commandHash, cosineSearch, reciprocalRankFusion } from './design_map_embeddings.mjs';
import { readEmbeddings, writeEmbeddings } from './design_map_vectors.mjs';
import { confinedSettings, prepareConfinedLaunch, selectConfinedReranker } from './design_map_confined.mjs';
import { createResidentEmbedder } from './design_map_resident.mjs';
import { createReranker, createResidentReranker } from './design_map_rerank.mjs';
import { createJevReranker, jevSettings, JEV_KEY_ENV } from './design_map_jev.mjs';
import { preparedProvider } from './design_map_provider.mjs';
import { cliQueryLog, cliSearchProject } from './design_map_log.mjs';
import { DOMAINS } from '../plugin/lib/design-map-domains.mjs';
import { cliSearchRow, searchRowText } from '../lib/design-map-search-row.mjs';
export { DOMAINS } from '../plugin/lib/design-map-domains.mjs';
export { cosineSearch, reciprocalRankFusion } from './design_map_embeddings.mjs';

const KINDS = ['rule','pattern','trade-off','anti-pattern','mechanism','smell','definition','heuristic'];
/** An entry code: <BOOK>-<CHAPTER>-<SLUG>, where an RFC chapter may be a dotted or appendix section (RFC8446-4.6.1, RFC8446-A.1). */
export const CODE_PATTERN = /^(?:[A-Z0-9]+-(?:[0-9]+[A-Z]?|S[0-9]+)|RFC[0-9]+-(?:[0-9]+|[A-Z])(?:\.[0-9]+)*|LINT-[A-Z0-9]+)-[A-Z0-9_]+$/;
const FORMS = ['prose','pattern-section','summary-list','red-flag','tip','checklist','table','worked-example','figure'];
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = v => typeof v === 'string' && v.trim().length > 0;
const order = (a,b) => a < b ? -1 : a > b ? 1 : 0;
const digest = value => createHash('sha256').update(value).digest('hex');
const clean = value => String(value).replace(/[\r\n\t]+/g,' ');
const STOP_WORDS = new Set('a an and are as at be been being but by for from had has have how i if in into is it its of on or our that the their them then there these they this those to was we were what when where which who why will with you your'.split(' '));
const TERM_VERSION = 1, K1 = 1.2, B = 0.75;
// OKF trust and lifecycle fields (docs/DESIGN-MAP.md, Unit format): all optional, the tier derived at read time.
const STATUSES = ['draft','stable','deprecated'];
/** An actor: human:<id>, process:<id> or <producer>/<version>. */
export const ACTOR_PATTERN = /^(?:(?:human|process):\S+|[a-z][a-z0-9_-]*\/\S+)$/;
const instant = v => typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v));
const event = v => object(v)&&typeof v.by==='string'&&ACTOR_PATTERN.test(v.by)&&instant(v.at);
/** unverified, machine-confirmed (any verified event) or human-reviewed (a human:<id> verified it). */
export function trustTier(e) {
  const events=Array.isArray(e.verified)?e.verified:object(e.verified)?[e.verified]:[];
  return events.some(v=>String(v?.by).startsWith('human:'))?'human-reviewed':events.length?'machine-confirmed':'unverified';
}
export const entryStatus = e => e.status??'stable';
// A deprecated entry stays readable by code (get, links) but leaves search and directives.
const live = e => entryStatus(e)!=='deprecated';
const matchesDomain = (e, domain) => domain === undefined || (Array.isArray(domain) ? !domain.length || domain.includes(e.domain) : e.domain === domain);

// Each field is analyzed separately: neither field boundaries nor field weights create phrases.
const fields = e => [[e.title,2],[e.directive,2],...e.tags.map(tag=>[tag,1]),[e.domain,1],...projectDetailTexts(e).map(text=>[text,1])];
const words = value => (value.toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]).filter(t=>!STOP_WORDS.has(t));
export function analyze(value, phrases = []) {
  const tokens=words(value), table=phrases instanceof Set?phrases:new Set(phrases), terms=[];
  for(let i=0;i<tokens.length;i++) {
    const pair=`${tokens[i]} ${tokens[i+1]}`;
    if(i+1<tokens.length&&table.has(pair))terms.push(pair);
    else if(i===0||!table.has(`${tokens[i-1]} ${tokens[i]}`))terms.push(tokens[i]);
  }
  return terms;
}
export function buildTermIndex(entries, hash = null) {
  const counts=new Map();
  for(const e of entries) {
    const seen=new Set();
    for(const [value] of fields(e)) {
      const tokens=words(value);
      for(let i=0;i+1<tokens.length;i++)seen.add(`${tokens[i]} ${tokens[i+1]}`);
    }
    for(const pair of seen)counts.set(pair,(counts.get(pair)??0)+1);
  }
  const phrases=[...counts].filter(([,n])=>n>=3).map(([pair])=>pair).sort(order), table=new Set(phrases);
  const postings=new Map(),lengths=[];
  entries.forEach((e,id)=>{
    const frequencies=new Map();let length=0;
    for(const [value,weight] of fields(e))for(const term of analyze(value,table)) {
      frequencies.set(term,(frequencies.get(term)??0)+weight);length+=weight;
    }
    lengths.push(length);
    for(const [term,frequency] of frequencies) {
      if(!postings.has(term))postings.set(term,[]);
      postings.get(term).push([id,frequency]);
    }
  });
  return {version:TERM_VERSION,hash,entries_hash:digest(JSON.stringify(entries)),phrases,lengths,
    average_length:entries.length?lengths.reduce((a,b)=>a+b,0)/entries.length:0,
    postings:Object.fromEntries([...postings].sort(([a],[b])=>order(a,b)))};
}
export function searchEntries(entries, query, {index=buildTermIndex(entries),max=20} = {}) {
  const scores=new Map(), n=entries.length;
  for(const term of new Set(analyze(query,index.phrases))) {
    const posting=Object.hasOwn(index.postings,term)?index.postings[term]:[];
    const idf=Math.log(1+(n-posting.length+0.5)/(posting.length+0.5));
    for(const [id,tf] of posting) {
      const norm=K1*(1-B+B*index.lengths[id]/index.average_length);
      scores.set(id,(scores.get(id)??0)+idf*tf*(K1+1)/(tf+norm));
    }
  }
  return [...scores].map(([id,score])=>({...entries[id],score}))
    .sort((a,b)=>b.score-a.score||order(a.code,b.code)).slice(0,max);
}
function rankDirectives(entries) {
  const books=e=>new Set(e.citations.map(c=>c.book)).size;
  return [...entries].sort((a,b)=>Number(b.confidence==='stated')-Number(a.confidence==='stated')||books(b)-books(a)||order(a.code,b.code));
}
export function renderDirectives(entries, {domain,max,budget=Infinity,query,index} = {}) {
  const ranked=query!==undefined?searchEntries(entries,query,{index,max:Infinity}):rankDirectives(entries);
  const lines=[];let used=0;
  for(const e of ranked.filter(e=>live(e)&&(domain===undefined||e.domain===domain)).slice(0,max)) {
    const line=`${e.code}: ${clean(e.directive)}`;
    // Unicode code points, including the newline that the command actually writes.
    const cost=Array.from(line).length+1;
    if(used+cost>budget)break;
    lines.push(line);used+=cost;
  }
  if(lines.length>2)lines.push(lines.splice(1,1)[0]);
  return lines.length?lines.join('\n')+'\n':'';
}

// Entries that carry project history are scanned for generality (docs/DESIGN-MAP.md, Validation record).
const scanned=e=>PROJECT_KINDS.includes(e.kind)||(Array.isArray(e.citations)&&e.citations.some(c=>c?.class==='project'));
const noScan=()=>[];
/**
 * The generality faults of one entry's decoded unit and raw Markdown, as a full read finds them. `get` runs this over
 * the one entry it returns when the read trusted the validation record instead of scanning; an entry outside the
 * scan's scope has none.
 */
export function entryScanFaults(e,bytes,scan=createTextScanner()) {
  if(!scanned(e))return [];
  const faults=projectUnitFaults(e,{scan}).filter(m=>m.startsWith('project generality: '));
  for(const hit of scan(bytes.toString('utf8')))faults.push(`project generality: ${hit.kind}`);
  return faults;
}
// A current validation record: a regular unlinked index-validation.json whose hash is the map's and whose
// scanner digest is today's. Anything else, including an unreadable file, means the full scan; reads never write.
// Version 2 also names the parsed entries the build wrote to index.json (`entries_hash`, index-terms.json's
// fingerprint rule); a version 1 record, written before it, still stands in for the scan alone.
const VALIDATION_VERSION=2;
export const validationRecord=(hash,entries)=>({version:VALIDATION_VERSION,hash,entries_hash:digest(JSON.stringify(entries)),
  scanner:scannerDigest(),validated_at:new Date().toISOString()});
function currentRecord(dir,files) {
  try {
    const file=join(dir,'index-validation.json'),stat=lstatSync(file);
    if(!stat.isFile()||stat.isSymbolicLink())return null;
    const saved=JSON.parse(readFileSync(file,'utf8'));
    return object(saved)&&[1,VALIDATION_VERSION].includes(saved.version)&&saved.scanner===scannerDigest()&&saved.hash===mapHash(files)?saved:null;
  }catch { return null; }
}
// The entries a build command parsed from these bytes: a regular unlinked index.json, one entry per Markdown file,
// whose fingerprint is the current record's. Anything else means parsing the entry files, which stay authoritative.
function recordedEntries(dir,saved,files) {
  if(saved.version!==VALIDATION_VERSION)return null;
  try {
    const file=join(dir,'index.json'),stat=lstatSync(file);
    if(!stat.isFile()||stat.isSymbolicLink())return null;
    const entries=JSON.parse(readFileSync(file,'utf8'));
    return Array.isArray(entries)&&entries.length===files.length&&digest(JSON.stringify(entries))===saved.entries_hash?entries:null;
  }catch { return null; }
}

/**
 * Every current entry, opened and hashed, then parsed and structurally checked. `record: false` (the build commands
 * and `lint`) always parses and runs the generality scan; otherwise a current validation record stands in for the
 * scan, and a version 2 record with its matching index.json for the parse and structural checks too.
 */
export function readMap(dir,{record=true}={}) {
  const faults=[], files=[], entries=[], seen=new Set(), pending=[], walked=[];
  const fault=(path,message)=>faults.push(`${path}: ${clean(message)}`);
  // The walk opens and reads every entry byte; its refusals and the files to parse keep walk order.
  function walk(path,rel) {
    const stat=lstatSync(path);
    if(stat.isSymbolicLink()) { walked.push({rel,refused:'symlink is not allowed'});return; }
    if(stat.isDirectory()) { for(const n of readdirSync(path).sort(order))walk(join(path,n),`${rel}/${n}`);return; }
    if(!stat.isFile()) { walked.push({rel,refused:'regular file required'});return; }
    if(!rel.endsWith('.md'))return;
    const file={path:rel,bytes:readFileSync(path)};files.push(file);walked.push({rel,file});
  }
  try {
    if(lstatSync(dir).isSymbolicLink())walked.push({rel:'.',refused:'map symlink is not allowed'});
    else walk(join(dir,'entries'),'entries');
  }catch(err) { walked.push({rel:'entries',refused:err.message}); }
  files.sort((a,b)=>order(a.path,b.path));
  // Every byte just read is hashed; a record for that hash under today's scanner proves a build command read these
  // bytes in full and found no fault. With the entries it parsed from them, nothing is left to parse or check here
  // but the walk's own refusals (links and special files, which the hash does not cover).
  const saved=record&&files.length?currentRecord(dir,files):null,recorded=saved&&recordedEntries(dir,saved,files);
  if(recorded) {
    for(const {rel,refused} of walked)if(refused)fault(rel,refused);
    return {entries:recorded,files,faults,validation:'record'};
  }
  for(const {rel,refused,file} of walked) {
    if(refused) { fault(rel,refused);continue; }
    const {bytes}=file;
    const front=bytes.toString('utf8').match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
    if(!front) { fault(rel,'YAML front matter required');continue; }
    let e;try { e=parse(front[1],{maxAliasCount:100}); }catch(err) { fault(rel,`YAML: ${err.message}`);continue; }
    if(!object(e)) { fault(rel,'front matter must be an object');continue; }
    if(!text(e.code)||!CODE_PATTERN.test(e.code)||basename(rel)!==`${e.code}.md`)fault(rel,'code must match <BOOK>-<CHAPTER>-<SLUG> and file name');
    if(seen.has(e.code))fault(rel,`duplicate code ${e.code}`);seen.add(e.code);
    if(!text(e.title))fault(rel,'title is required');
    if(![...KINDS,...PROJECT_KINDS].includes(e.kind))fault(rel,'unknown kind');
    if(!DOMAINS.includes(e.domain))fault(rel,'unknown domain');
    if(rel!==`entries/${e.domain}/${e.code}.md`)fault(rel,'domain and code must match entries/<domain>/<CODE>.md');
    if(!FORMS.includes(e.source_form))fault(rel,'unknown source_form');
    if(!text(e.directive)||e.directive.trim().split(/\s+/).length>40)fault(rel,'directive must contain 1–40 words');
    if(!text(e.check))fault(rel,'check is required');
    for(const field of ['rationale','problem','applies_when','does_not_apply_when','trade_off','anti_pattern'])if(typeof e[field]!=='string')fault(rel,`${field} must be a string (empty is allowed)`);
    if(!Array.isArray(e.tags)||!e.tags.every(text))fault(rel,'tags must be an array of nonempty strings');
    if(!['stated','inferred'].includes(e.confidence))fault(rel,'confidence must be stated or inferred');
    if(!Array.isArray(e.citations)||!e.citations.length)fault(rel,'at least one citation is required');
    else e.citations.forEach((c,i)=>{
      if(!object(c)||!text(c.book)||!text(c.file)||!(text(c.chapter)||Number.isSafeInteger(c.chapter))||!Array.isArray(c.lines)||c.lines.length!==2||!c.lines.every(n=>Number.isSafeInteger(n)&&n>0)||c.lines[0]>c.lines[1])fault(rel,`citation ${i+1} needs book, file, chapter and an ordered two-integer lines range`);
    });
    if(Array.isArray(e.citations))for(const c of e.citations)if(c?.class==='rfc') {
      for(const message of [...rfcCitationFaults(c,String(e.code)),...rfcUnitFaults(e)])fault(rel,message);
    }
    if(scanned(e)) {
      // The unit's structural checks always run; its generality scan waits for the record check below.
      pending.push({rel,e,bytes});
      for(const c of e.citations??[])for(const message of projectCitationFaults(c))fault(rel,message);
    }
    const actors='an actor (human:<id>, process:<id> or <producer>/<version>) and an ISO 8601 instant';
    if(e.generated!==undefined&&!event(e.generated))fault(rel,`generated must be {by, at} with ${actors}`);
    if(e.verified!==undefined&&!(Array.isArray(e.verified)?e.verified.every(event):event(e.verified)))fault(rel,`verified must be a list of {by, at} with ${actors}`);
    if(e.eval_queries!==undefined&&!validEvalQueries(e.eval_queries))fault(rel,'eval_queries must contain two distinct nonempty single-line queries');
    if(e.status!==undefined&&!STATUSES.includes(e.status))fault(rel,'status must be draft, stable or deprecated');
    if(e.stale_after!==undefined&&!instant(e.stale_after))fault(rel,'stale_after must be an ISO 8601 instant');
    if(e.duplicate_of!==undefined&&(!text(e.duplicate_of)||!CODE_PATTERN.test(e.duplicate_of)||e.duplicate_of===e.code))fault(rel,'duplicate_of must be another entry code');
    // A bare verified mapping is one event.
    entries.push({...e,...(object(e.verified)?{verified:[e.verified]}:{}),path:rel});
  }
  if(!files.length)fault('entries','no Markdown entries found');
  for(const e of entries)if(typeof e.duplicate_of==='string'&&e.duplicate_of!==e.code&&CODE_PATTERN.test(e.duplicate_of)&&!seen.has(e.duplicate_of))fault(e.path,`duplicate_of names no entry: ${e.duplicate_of}`);
  entries.sort((a,b)=>order(a.code??'',b.code??''));
  // A current record without its entries (a version 1 record, or an index.json that is missing, linked, malformed or
  // another read's) stands in for the scan only (`validation: 'record'`). Otherwise one scanner shares pure hashing
  // work across the read and is released with it (`validation: 'scan'`, also for a map with nothing to scan).
  const trusted=!!saved&&pending.length>0,scan=trusted?noScan:createTextScanner();
  for(const {rel,e,bytes} of pending) {
    for(const message of projectUnitFaults(e,{scan}))fault(rel,message);
    if(!trusted)for(const hit of scan(bytes.toString('utf8')))fault(rel,`project generality: ${hit.kind}`);
  }
  return {entries,files,faults,validation:trusted?'record':'scan'};
}
export function mapHash(files) {
  const hash=createHash('sha256');
  for(const {path,bytes} of files) { const name=Buffer.from(path);hash.update(`${name.length}:`).update(name).update(`${bytes.length}:`).update(bytes); }
  return hash.digest('hex');
}
function metadataExists(file) {
  let stat;
  try { stat=lstatSync(file); } catch(error) { if(error.code==='ENOENT')return false;throw error; }
  if(!stat.isFile()||stat.isSymbolicLink())throw new Error(`${file}: regular metadata file required (symlinks are not allowed)`);
  return true;
}
function regularMetadata(file) {
  if(!metadataExists(file))return {};
  const value=JSON.parse(readFileSync(file,'utf8'));if(!object(value))throw new Error('map.json must be an object');return value;
}
function saveIndex(dir,map,split,embeddings) {
  // The record below says these bytes passed a full read, so only a fault-free read may reach here.
  if(map.faults.length)throw new Error(map.faults[0]);
  const hash=mapHash(map.files);
  withLock(join(dir,'.design-map.lock'),()=>{
    const file=join(dir,'map.json'),meta=regularMetadata(file);
    for(const name of ['index.json','index-terms.json','index-validation.json'])metadataExists(join(dir,name));
    if(embeddings)metadataExists(join(dir,'index-embeddings.json'));
    writeAtomic(join(dir,'index.json'),JSON.stringify(map.entries,null,2)+'\n');
    writeAtomic(join(dir,'index-terms.json'),JSON.stringify(buildTermIndex(map.entries,hash))+'\n');
    writeAtomic(file,JSON.stringify({...meta,hash,...split},null,2)+'\n');
    writeAtomic(join(dir,'index-validation.json'),JSON.stringify(validationRecord(hash,map.entries),null,2)+'\n');
    if(embeddings)writeEmbeddings(dir,embeddings);
  });
  return hash;
}
function generatedJSON(file) {
  if(!metadataExists(file))return null;
  try { return JSON.parse(readFileSync(file,'utf8')); }
  catch(error) { if(error instanceof SyntaxError)return null;throw error; }
}
function termIndex(dir,map) {
  const hash=mapHash(map.files), fingerprint=digest(JSON.stringify(map.entries));
  const saved=generatedJSON(join(dir,'index.json'));
  // Entry files remain authoritative, including between hash invocations or interrupted writes.
  const entries=Array.isArray(saved)&&digest(JSON.stringify(saved))===fingerprint?saved:map.entries;
  const cached=generatedJSON(join(dir,'index-terms.json'));
  if(cached?.version===TERM_VERSION&&cached.hash===hash&&cached.entries_hash===fingerprint&&
      Array.isArray(cached.phrases)&&Array.isArray(cached.lengths)&&cached.lengths.length===entries.length&&
      object(cached.postings)&&Number.isFinite(cached.average_length))return cached;
  return buildTermIndex(entries,hash);
}
export const embeddingPrefixes=model=>model==='intfloat/e5-base-v2'?{queryPrefix:'query: ',passagePrefix:'passage: '}:{queryPrefix:'',passagePrefix:''};
function embeddingOptions(flags,indexedModel) {
  const project=optionalProject(), defaults=project?.designMap.embed??DEFAULT_DESIGN_MAP_EMBED;
  const model=indexedModel??flags['--model']??defaults.model,prefixes=embeddingPrefixes(model);
  // Prefix defaults follow the selected model, including --model; explicit config wins.
  return {queryPrefix:defaults.queryPrefix??prefixes.queryPrefix,passagePrefix:defaults.passagePrefix??prefixes.passagePrefix,
    model,command:flags['--command']??defaults.command,cwd:project?.main??process.cwd(),mapDir:project?.designMap.dir};
}
function rerankOptions(flags) {
  const project=optionalProject(),defaults=project?.designMap.rerank??DEFAULT_DESIGN_MAP_RERANK;
  const k=Number(flags['--rerank-k']??defaults.k);
  if(!Number.isSafeInteger(k)||k<1)throw new Error('rerank k must be a positive integer');
  return {...defaults,k,model:flags['--rerank-model']??defaults.model,
    command:flags['--rerank-command']??defaults.command,cwd:project?.main??process.cwd(),mapDir:project?.designMap.dir};
}
function hybridSearch(dir,map,query,index,max,flags,onLegs) {
  // Inspect metadata before loading a provider. Missing/stale caches need no model installation.
  let saved=generatedJSON(join(dir,'index-embeddings.json'));
  const lexical=searchEntries(map.entries,query,{index,max:Infinity});
  onLegs?.(lexical,[]);
  const options=embeddingOptions(flags,saved?.model);
  try { saved=readEmbeddings(dir,saved,map.entries,mapHash(map.files),options); }
  catch(error) {
    console.error(`design-map: ${clean(error.message)}; using BM25 alone (run embed to refresh)`);
    return lexical.slice(0,max);
  }
  if(saved.command_hash!==commandHash(options.command))throw new Error('embedding command changed; use the same command as indexing or run embed again');
  if(max===0)return [];
  const [vector]=embedTexts([(options.queryPrefix??'')+query],{...options,model:saved.model,mapDir:dir});
  const vectorHits=cosineSearch(map.entries,saved.vectors,vector);
  onLegs?.(lexical,vectorHits);
  return reciprocalRankFusion([lexical,vectorHits],max);
}
// The Jev fallback notice: the same words on the CLI's stderr and in a resident searcher's notices().
const jevFallback=(reason,reranker)=>`jev reranker: ${reason}; using the ${reranker==='cross-encoder'?'cross-encoder':'fused'} order`;
// Shared retrieval seam: one-shot CLI or a caller-owned resident search session. onTrace receives the top ten
// and the ranking that ordered them: { reranker: 'jev' | 'cross-encoder' | null, jev_fallback?: reason }.
// With `jev` (a design_map_jev.mjs reranker) the one-shot search resolves asynchronously.
export function searchMap(dir,map,query,{max=20,domain,hybrid=false,flags={},searcher,onTrace,jev=null}={}) {
  if(searcher)return searcher.search(query,{max,domain,...(onTrace?{onTrace}:{})});
  const rerank=hybrid&&flags['--rerank']?createReranker({...rerankOptions(flags),mapDir:dir}):null;
  const index=termIndex(dir,map),limit=max===0?0:domain===undefined&&!rerank&&map.entries.every(live)?Math.max(max,onTrace?10:0):Infinity;
  let lexicalRanks,vectorRanks;
  const legs=onTrace?(lexical,vector)=>{
    lexicalRanks=new Map(lexical.map((e,i)=>[e.code,i+1]));
    vectorRanks=new Map(vector.map((e,i)=>[e.code,i+1]));
  }:undefined;
  let hits=hybrid?hybridSearch(dir,map,query,index,limit,flags,legs):searchEntries(map.entries,query,{index,max:limit});
  if(!hybrid)legs?.(hits,[]);
  hits=hits.filter(e=>live(e)&&matchesDomain(e,domain));
  const fused=hits;
  if(rerank&&max>0)hits=rerank.rank(query,hits);
  // A failed one-shot scorer returns the fused order unscored, so the score says which order this is.
  const ranking=()=>({reranker:hits.length&&hits[0].rerank_score!==undefined?'cross-encoder':null});
  const finish=rank=>{
    onTrace?.(hits.slice(0,max===0?0:10).map(e=>({code:e.code,bm25_rank:lexicalRanks.get(e.code)??null,
      vector_rank:vectorRanks.get(e.code)??null,rerank_score:e.rerank_score??null})),rank);
    return hits.slice(0,max);
  };
  if(!jev||max===0||!fused.length)return finish(ranking());
  // Jev scores the fused window; the cross-encoder order it was handed is the fallback.
  return jev.rank(query,fused).then(result=>{
    if(result.hits) { hits=result.hits;return finish({reranker:'jev'}); }
    const rank={...ranking(),jev_fallback:result.reason};
    console.error(`design-map: ${jevFallback(result.reason,rank.reranker)}`);
    return finish(rank);
  });
}
// A caller owns this immutable snapshot and closes it at the end of its lifetime.
export function createMapSearcher(dir,options={}) {
  const map=options.snapshot??readMap(dir);
  if(map.faults.length)throw new Error(map.faults.join('\n'));
  const index=termIndex(dir,map);
  let runtimePolicy;
  let worker=null,semantic=null,closed=false,warned=false,queryPrefix='',reranker=null,rerankWarned=false;
  // The operator reads the once-only warning on stderr; a caller reads the same state from notices(), per search.
  let lexicalOnly=null,fusedOnly=null,jev=null,jevNotice=null,jevWarned=false;
  const fallback=error=>{
    lexicalOnly??=`${clean(error.message)}; using BM25 alone (run embed to refresh)`;
    if(!warned)(options.warn??console.error)(`design-map: ${lexicalOnly}`);
    warned=true;semantic=null;worker?.close();worker=null;reranker?.close();reranker=null;
  };
  const unranked=error=>{
    fusedOnly??=`${clean(error.message)}; using fused order`;
    if(!rerankWarned)(options.warn??console.error)(`design-map: ${fusedOnly}`);
    rerankWarned=true;
  };
  try {
    const metadata=generatedJSON(join(dir,'index-embeddings.json')),hash=mapHash(map.files);
    if(!metadata||metadata.hash!==hash)throw new Error('missing or stale embeddings');
    const settings=options.providerPolicy==='confined'
      ?confinedSettings(metadata,process.env,dir)
      :{...embeddingPrefixes(metadata.model),...(options.command?options:{...embeddingOptions({},metadata.model),...options})};
    runtimePolicy=settings.policy;
    const saved=readEmbeddings(dir,metadata,map.entries,hash,settings);
    queryPrefix=saved.query_prefix??'';
    if(options.requireConfiguredModel&&saved.model!==(options.model??embeddingOptions({}).model))throw new Error('embedding model differs from configured model');
    if(options.providerPolicy!=='confined'&&saved.command_hash!==commandHash(settings.command))throw new Error('embedding command changed; run embed again');
    semantic=createCosineSearcher(map.entries,saved.vectors,saved.dimension);
    const provider=options.providerPolicy==='confined'?settings:preparedProvider({...settings,model:saved.model},{mapDir:dir});
    worker=createResidentEmbedder({...provider,model:provider.model,
      ...(options.providerPolicy==='confined'?{launch:()=>prepareConfinedLaunch(settings,dir)}:{})});
  }catch(error) {fallback(error);}
  if(semantic&&options.rerank) {
    try {
      const settings=options.providerPolicy==='confined'
        ?selectConfinedReranker(runtimePolicy)
        :{...rerankOptions({}),...(object(options.rerank)?options.rerank:{})};
      reranker=createResidentReranker({...settings,mapDir:dir,...(options.providerPolicy==='confined'
        ?{launch:()=>prepareConfinedLaunch(settings,dir,{kind:'rerank'})}:{})});
    }catch(error) {unranked(error);}
  }
  // The design map's Jev leg (docs/DESIGN-MAP.md, Jev reranking) needs a fused list to rank; it never runs on
  // BM25 alone. `jev: true` reads the key from the process environment; an object brings its settings (a project's
  // jevSettings) or injects env and transport.
  if(semantic&&options.jev) {
    const settings=object(options.jev)?options.jev:{};
    jev=createJevReranker({apiKey:(settings.env??process.env)[JEV_KEY_ENV]??null,...settings});
  }
  return {
    async search(query,{max=20,domain,onTrace}={}) {
      if(closed)throw new Error('search session closed');
      if(!Number.isSafeInteger(max)||max<0)throw new Error('max must be a nonnegative integer');
      if(max===0)return [];
      jevNotice=null;
      const lexical=searchEntries(map.entries,query,{index,max:Infinity});
      const lexicalRanks=onTrace?new Map(lexical.map((e,i)=>[e.code,i+1])):null;
      const finish=(hits,vector=[],ranking={reranker:null})=>{
        const ranked=hits.filter(e=>live(e)&&matchesDomain(e,domain));
        if(onTrace) {
          const vectorRanks=new Map(vector.map((e,i)=>[e.code,i+1]));
          onTrace(ranked.slice(0,10).map(e=>({code:e.code,bm25_rank:lexicalRanks.get(e.code)??null,
            vector_rank:vectorRanks.get(e.code)??null,rerank_score:e.rerank_score??null})),ranking);
        }
        return ranked.slice(0,max);
      };
      if(!semantic)return finish(lexical);
      let fused,vectorHits;
      try {
        const vector=await worker.embed(queryPrefix+query);
        if(closed)throw new Error('search session closed');
        vectorHits=semantic(vector);
        fused=reciprocalRankFusion([lexical,vectorHits],map.entries.length)
          .filter(e=>live(e)&&matchesDomain(e,domain));
      }catch(error) {if(closed)throw error;fallback(error);return finish(lexical);}
      // Jev scores the fused window while the cross-encoder ranks it: the fallback order costs no extra wait.
      const pending=jev?jev.rank(query,fused):null;
      let ranking={reranker:reranker?'cross-encoder':null};
      if(reranker) {
        try {fused=await reranker.rank(query,fused);}
        catch(error) {
          if(closed)throw error;
          unranked(error);
          reranker?.close();reranker=null;ranking={reranker:null};
        }
      }
      if(pending) {
        const result=await pending;
        if(closed)throw new Error('search session closed');
        if(result.hits) { fused=result.hits;ranking={reranker:'jev'}; }
        else {
          ranking={...ranking,jev_fallback:result.reason};
          jevNotice=jevFallback(result.reason,ranking.reranker);
          if(!jevWarned)(options.warn??console.error)(`design-map: ${jevNotice}`);
          jevWarned=true;
        }
      }
      return finish(fused,vectorHits,ranking);
    },
    // Degraded ranking in effect for this session's searches: semantic retrieval lost wins over a lost reranker;
    // a Jev fallback is per search, and says so beside whichever of those holds.
    notices() {
      const degraded=lexicalOnly?[lexicalOnly]:fusedOnly?[fusedOnly]:[];
      return jevNotice?[...degraded,jevNotice]:degraded;
    },
    close() {closed=true;worker?.close();worker=null;reranker?.close();reranker=null;},
  };
}
function renderProfile(out,entries,corpusDir) {
  if(existsSync(out))throw new Error('profile output already exists; choose a new output directory');
  mkdirSync(dirname(out),{recursive:true});const tmp=mkdtempSync(join(dirname(out),'.design-profile-'));
  try {
    mkdirSync(join(tmp,'examples'));
    writeFileSync(join(tmp,'practices.md'),'# Design review questions\n\n'+entries.map((e,i)=>`${i+1}. How does the proposal satisfy this directive: ${clean(e.directive)} (${e.code})?\n   Check: ${clean(e.check)}`).join('\n\n')+'\n');
    for(const e of entries)if(e.anti_pattern.trim())writeFileSync(join(tmp,'examples',e.code+'.md'),`# ${e.title}\n\n${e.anti_pattern}\n\nCheck: ${e.check}\n\nSource code: ${e.code}\n`);
    writeFileSync(join(tmp,'profile.json'),JSON.stringify({maxExampleChars:12000,corpusDir},null,2)+'\n');
    // Recheck rather than silently replacing a profile created while rendering.
    if(existsSync(out))throw new Error('profile output already exists');renameSync(tmp,out);
  }finally { rmSync(tmp,{recursive:true,force:true}); }
}
/** Seeded held-out split over a valid map, saved with its indexes: the same split for the same seed and entry set. */
export function splitMap(dir,map,{seed,held_out_pct}) {
  const ranked=map.entries.map(e=>({code:e.code,rank:digest(JSON.stringify([seed,e.code]))})).sort((a,b)=>order(a.rank,b.rank)||order(a.code,b.code));
  const split={seed,held_out_pct,held_out:ranked.slice(0,Math.floor(ranked.length*held_out_pct/100)).map(e=>e.code).sort(order),split_hash:mapHash(map.files)};
  saveIndex(dir,map,split);return split;
}
/** Vectors for a valid map with the configured provider (flags: --model, --command), saved with its indexes. */
export function embedMap(dir,map,flags={}) {
  metadataExists(join(dir,'index-embeddings.json'));
  const hash=mapHash(map.files), embeddings=buildEmbeddings(map.entries,hash,{...embeddingOptions(flags),mapDir:dir});
  const current=readMap(dir,{record:false});
  if(current.faults.length||mapHash(current.files)!==hash)throw new Error('map changed during embedding; run embed again');
  saveIndex(dir,map,undefined,embeddings);return embeddings;
}
/** A study snapshot's own indexes, rebuilt from its entry files (ops/design_map_study.mjs). */
export function writeIndexes(dir) {
  const map=readMap(dir,{record:false});if(map.faults.length)throw new Error(map.faults[0]);return saveIndex(dir,map);
}
/** The profile `render profile` writes, over a caller's entry set and corpus folder. */
export function renderMapProfile(out,entries,corpusDir,max=40) { renderProfile(out,rankDirectives(entries).slice(0,max),corpusDir); }
const SEARCH_FLAGS=['--json','--max','--domain','--hybrid','--command','--rerank','--rerank-k','--rerank-model','--rerank-command'];
function parseArguments(argv) {
  const flags={},pos=[];
  for(let i=0;i<argv.length;i++) {
    const arg=argv[i];if(!arg.startsWith('--')) { pos.push(arg);continue; }
    if(arg in flags&&arg!=='--domain')throw new Error(`duplicate option ${arg}`);
    if(arg==='--domain'&&argv[i+1]!==undefined&&!argv[i+1].startsWith('--')) { (flags[arg]??=[]).push(argv[++i]);continue; }
    if(['--json','--hybrid','--rerank'].includes(arg))flags[arg]=true;
    else if(['--dir','--seed','--held-out','--out','--domain','--max','--budget','--query','--sources','--segments','--model','--command','--rerank-k','--rerank-model','--rerank-command'].includes(arg)&&argv[i+1]!==undefined&&!argv[i+1].startsWith('--'))flags[arg]=argv[++i];
    else throw new Error(`unknown option or missing value: ${arg}`);
  }
  return {flags,pos};
}
function searchParameters({flags,pos}) {
  for(const flag of Object.keys(flags))if(flag!=='--dir'&&!SEARCH_FLAGS.includes(flag))throw new Error(`${flag} is not valid for search`);
  if(pos[0]!=='search'||pos.length<2)throw new Error('search needs terms');
  if(flags['--rerank']&&!flags['--hybrid'])throw new Error('--rerank requires --hybrid');
  if(['--rerank-k','--rerank-model','--rerank-command'].some(k=>flags[k]!==undefined)&&!flags['--rerank'])throw new Error('rerank options require --rerank');
  if(flags['--command']!==undefined&&!flags['--hybrid'])throw new Error('search --command requires --hybrid');
  const max=Number(flags['--max']??20);
  if(!Number.isSafeInteger(max)||max<0)throw new Error('search needs a nonnegative integer --max');
  if(flags['--domain']?.some(d=>!DOMAINS.includes(d)))throw new Error('unknown domain');
  const parameters={query:pos.slice(1).join(' '),max,hybrid:!!flags['--hybrid'],rerank:!!flags['--rerank']};
  if(flags['--domain'])parameters.domain=flags['--domain'];
  for(const key of ['dir','command','rerank-k','rerank-model','rerank-command'])if(flags['--'+key]!==undefined)
    parameters[key.replaceAll('-','_')]=key==='rerank-k'?Number(flags['--'+key]):flags['--'+key];
  if(parameters.rerank_k!==undefined&&(!Number.isSafeInteger(parameters.rerank_k)||parameters.rerank_k<1))throw new Error('rerank k must be a positive integer');
  return parameters;
}
/** Validated CLI search parameters, shared with the multi-map observation before map selection can fail. */
export function parseSearchArgs(argv) { return searchParameters(parseArguments(argv)); }

const sameFolder=(a,b)=>{try {return realpathSync(a)===realpathSync(b);}catch {return false;}};
// onSearch lets the multi-map CLI collect results and own the single command's output and log.
export async function main(argv,{onSearch}={}) {
  if(argv[0]==='dedup')return import('./design_map_dedup.mjs').then(m=>m.dedupMain(argv.slice(1))).catch(err=>{console.error(`design-map: ${clean(err.message)}`);return 1;});
  if(argv[0]==='setup')return import('./design_map_setup.mjs').then(m=>m.setupMain(argv.slice(1)));
  if(argv[0]==='eval')return import('./design_map_eval.mjs').then(m=>m.evalMain(argv.slice(1))).catch(err=>{console.error(`design-map: ${clean(err.message)}`);return 1;});
  if(argv[0]==='study')return import('./design_map_study.mjs').then(m=>m.studyMain(argv.slice(1)));
  if(argv[0]==='mcp')return import('./design_map_mcp.mjs').then(m=>m.mcpMain(argv.slice(1)));
  if(['segment','distill','merge','shorten','pipeline'].includes(argv[0]))return import('./design_map_build.mjs').then(m=>m.buildMain(argv)).catch(err=>{console.error(`design-map: ${err.message}`);return 1;});
  if(argv[0]==='repair')return import('./design_map_repair.mjs').then(m=>m.repairMain(argv.slice(1))).catch(err=>{console.error(`design-map: ${clean(err.message)}`);return 1;});
  if(['assemble','swap'].includes(argv[0]))return import('./design_map_assemble.mjs').then(m=>m.assembleMain(argv)).catch(err=>{console.error(`design-map: ${clean(err.message)}`);return 1;});
  const started=performance.now();let record,parameters,top10=[],rankings=null;
  try {
    const {flags,pos}=parseArguments(argv);
    const [cmd,sub]=pos,allowed={lint:['--sources','--segments'],list:['--json'],hash:[],split:['--seed','--held-out'],embed:['--model','--command'],search:SEARCH_FLAGS,render:sub==='profile'?['--out','--domain','--max']:['--domain','--max','--budget','--query']}[cmd];
    if(!allowed||cmd==='render'&&!['profile','directives'].includes(sub))throw new Error('usage: design-map lint|list|hash|split|embed|search|eval|render profile|render directives [--dir <folder>] | assemble|swap|repair');
    for(const flag of Object.keys(flags))if(flag!=='--dir'&&!allowed.includes(flag))throw new Error(`${flag} is not valid for ${cmd}`);
    if(cmd==='search')parameters=searchParameters({flags,pos});
    if(flags['--rerank'])rerankOptions(flags);
    if(cmd!=='search'&&pos.length!==(cmd==='render'?2:1))throw new Error('unexpected arguments');
    const domains=flags['--domain']??[],domain=domains[0];
    if(cmd!=='search'&&domains.length>1)throw new Error('duplicate option --domain');
    if(domains.some(d=>!DOMAINS.includes(d)))throw new Error('unknown domain');
    let split,limit,budget;
    if(cmd==='split') {
      const seed=Number(flags['--seed']),pct=Number(flags['--held-out']);
      if(!Number.isSafeInteger(seed)||flags['--seed']===undefined||!Number.isFinite(pct)||pct<0||pct>100)throw new Error('split needs an integer --seed and --held-out percentage from 0 to 100');
      split={seed,held_out_pct:pct};
    }
    if(cmd==='render'&&sub==='directives') { limit=Number(flags['--max']);if(!flags['--domain']||!Number.isSafeInteger(limit)||limit<0)throw new Error('directives needs --domain and a nonnegative integer --max'); }
    if(flags['--budget']!==undefined) { budget=Number(flags['--budget']);if(!Number.isSafeInteger(budget)||budget<0)throw new Error('directives needs a nonnegative integer --budget'); }
    if(cmd==='render'&&sub==='profile') {
      if(!flags['--out'])throw new Error('profile needs --out');
      limit=Number(flags['--max']??40);
      if(!Number.isSafeInteger(limit)||limit<0)throw new Error('profile needs a nonnegative integer --max');
    }
    if(cmd==='search')limit=parameters.max;
    const project=cmd==='search'?cliSearchProject(!!flags['--dir']):flags['--dir']?null:loadProject();
    const dir=flags['--dir']?resolve(expandHome(flags['--dir'])):project.designMap.dir;
    if(cmd==='search'&&!onSearch)record=cliQueryLog(project?.designMap.log,[dir,project?.designMap.dir,project?.projectMap?.dir].filter(Boolean),parameters,{started,ideas:project?.ideas});
    // A command that writes the validation record, or lint, scans whatever the current record says.
    const map=readMap(dir,{record:!['hash','split','embed','lint'].includes(cmd)});
    if(map.faults.length) {
      const error=new Error(map.faults.join('\n'));
      record?.(top10,error);onSearch?.({hits:[],top10,parameters,error});
      console.error(error.message);return 1;
    }
    const selected=map.entries.filter(e=>domain===undefined||e.domain===domain);
    if(cmd==='render'&&map.validation==='record') {
      // Rendered entry text is scanned when the read trusted the validation record, as `get` scans what it returns.
      const scan=createTextScanner();
      for(const e of selected)for(const message of entryScanFaults(e,map.files.find(f=>f.path===e.path).bytes,scan))throw new Error(`${e.path}: ${message}`);
    }
    if(cmd==='lint') {
      if(flags['--sources']||map.entries.some(e=>PROJECT_KINDS.includes(e.kind))) {
        const segfile=flags['--segments']?resolve(flags['--segments']):join(dir,'segments.json');
        const segments=existsSync(segfile)?JSON.parse(readFileSync(segfile,'utf8')):null;
        const faults=sourceFaults(sourceChecker(flags['--sources']?resolve(flags['--sources']):segments?.sources?resolve(dirname(segfile),segments.sources):join(dir,'sources'),segments)(map.entries));
        if(faults.length){console.error(faults.join('\n'));return 1;}
      }
      console.log(`Valid: ${map.entries.length} entries`);
    }
    if(cmd==='list')console.log(flags['--json']?JSON.stringify(map.entries,null,2):map.entries.map(e=>[e.code,e.domain,e.title,e.path].map(clean).join('\t')).join('\n'));
    if(cmd==='hash')console.log(saveIndex(dir,map));
    if(cmd==='embed') {
      const embeddings=embedMap(dir,map,flags);
      console.log(`Embedded ${map.entries.length} entries (${embeddings.model}, ${embeddings.dimension} dimensions)`);
    }
    if(cmd==='split')console.log(JSON.stringify(splitMap(dir,map,split),null,2));
    if(cmd==='search') {
      // The Jev leg is the design map's alone: the folder the project names, under the flags that rerank.
      const jev=flags['--hybrid']&&flags['--rerank']&&project?.designMap.rerank.jev===true&&sameFolder(dir,project.designMap.dir);
      const hits=await searchMap(dir,map,parameters.query,{max:limit,domain:parameters.domain,hybrid:flags['--hybrid'],flags,
        ...((record||onSearch)?{onTrace:(rows,ranking)=>{top10=rows;rankings={design:ranking};}}:{}),
        ...(jev?{jev:createJevReranker(jevSettings(project))}:{})});
      record?.(top10,undefined,rankings);
      if(onSearch)onSearch({hits,top10,parameters,rankings});
      else {
        const rows=hits.map(cliSearchRow);
        console.log(flags['--json']?JSON.stringify(rows,null,2):rows.map(searchRowText).join('\n'));
      }
    }
    if(cmd==='render'&&sub==='profile') { const out=resolve(expandHome(flags['--out']));renderProfile(out,rankDirectives(selected).slice(0,limit),dir);console.log(out); }
    if(cmd==='render'&&sub==='directives')process.stdout.write(renderDirectives(map.entries,{domain,max:limit,budget,
      query:flags['--query'],index:flags['--query']!==undefined?termIndex(dir,map):undefined}));
    return 0;
  }catch(err) {
    record?.(top10,err);onSearch?.({hits:[],top10,parameters,error:err});
    console.error(`design-map: ${clean(err.message)}`);return 1;
  }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))Promise.resolve(main(process.argv.slice(2))).then(code=>{process.exitCode=code;});
