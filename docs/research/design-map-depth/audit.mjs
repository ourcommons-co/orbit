#!/usr/bin/env node
// Standalone S6 evidence: no pilot imports, model judgments, production writes or consolidation.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync, chmodSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { proxyFetch } from '../../../lib/proxy-fetch.mjs';
import { readMap, mapHash, createMapSearcher } from '../../../ops/design_map.mjs';
import { dedupMap } from '../../../ops/design_map_dedup.mjs';
import { readEmbeddings } from '../../../ops/design_map_vectors.mjs';
import { JEV_SNAPSHOT, JEV_KEY_ENV, JEV_ENDPOINT, validateResponse, passage, buildRequest } from '../../../ops/design_map_jev.mjs';

const HERE=dirname(fileURLToPath(import.meta.url)), ROOT=resolve(HERE,'../../..');
const PUBLIC=join(HERE,'public/audit.json');
export const SEED='design-map-depth-20261031';
const GROUPS=['candidates','links','queries'], LIMITS=[50,30,30];
const LABELS=['duplicate','related','conflicting','unresolved'];
const cmp=(a,b)=>a<b?-1:a>b?1:0;
export const canonical=v=>JSON.stringify(normalize(v));
function normalize(v) { return Array.isArray(v)?v.map(normalize):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort(cmp).map(k=>[k,normalize(v[k])])):v; }
export const sha=v=>createHash('sha256').update(v).digest('hex');
const digest=v=>sha(canonical(v));
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const rows=p=>readFileSync(p,'utf8').split('\n').filter(Boolean).map(s=>JSON.parse(s));
const eq=(a,b)=>assert.equal(canonical(a),canonical(b),'evidence mismatch');
const check=(v,m='invalid audit evidence')=>assert.ok(v,m);
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const string=v=>typeof v==='string'&&v.length>0;
const count=v=>Number.isSafeInteger(v)&&v>=0;
function keys(v,names) { check(v&&typeof v==='object'&&!Array.isArray(v));eq(Object.keys(v).sort(),names.split(' ').sort()); }
function version(v,names) { keys(v,`schema_version ${names}`);eq(v.schema_version,1); }
export function save(file,value,{jsonl=false,exclusive=false}={}) {
  mkdirSync(dirname(file),{recursive:true,mode:0o700});
  writeFileSync(file,jsonl?value.map(v=>canonical(v)+'\n').join(''):canonical(value)+'\n',{mode:0o600,flag:exclusive?'wx':'w'});
  chmodSync(file,0o600);
}
function safeFile(p) { const s=lstatSync(p);check(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1,'unlinked regular file required');return readFileSync(p); }
export function inventory(dir) {
  const out=[];
  function walk(base) { for(const name of readdirSync(join(dir,base)).sort(cmp)) {
    const rel=base?`${base}/${name}`:name,p=join(dir,rel),s=lstatSync(p);
    check(!s.isSymbolicLink(),'symlink refused');
    if(s.isDirectory())walk(rel);else {const b=safeFile(p);out.push([rel,b.length,sha(b)]);}
  }}
  walk('');return out.sort(([a],[b])=>cmp(a,b));
}
function copyFiles(source,target,paths) {
  check(!existsSync(target),'destination already exists');mkdirSync(target,{mode:0o700});
  for(const p of paths) {check(!p.startsWith('/')&&!p.split('/').includes('..'));const b=safeFile(join(source,p));mkdirSync(dirname(join(target,p)),{recursive:true,mode:0o700});writeFileSync(join(target,p),b,{mode:0o600,flag:'wx'});}
}
export function rank(ids,purpose='sample') { return [...ids].sort((a,b)=>cmp(digest([SEED,'S6',purpose,a]),digest([SEED,'S6',purpose,b]))||cmp(a,b)); }
const pairId=(group,context,left,right)=>digest([group,context,...[left,right].sort(cmp)]);
function pair(group,context,a,b,files,cosine=null,jaccard=null,action=null) {
  return {schema_version:1,id:pairId(group,context,a.code,b.code),group,context,left:a.code,right:b.code,
    left_sha256:files.get(a.path),right_sha256:files.get(b.path),cosine,jaccard,action};
}
export function dryCandidates(audit) {
  const snapshot=join(audit,'snapshot'),scratch=join(audit,'scratch-map'),before=inventory(snapshot);
  if(!existsSync(scratch))copyFiles(snapshot,scratch,before.map(r=>r[0]));
  // Refuse a reused scratch copy whose inputs changed. Dedup's review/lock are the sole exceptions.
  eq(inventory(scratch).filter(([p])=>!['dedup-review.json','.design-map.lock'].includes(p)),before);
  const result=dedupMap(scratch,{threshold:0.92});eq(result.applied,0);
  eq(inventory(snapshot),before);
  eq(inventory(scratch).filter(([p])=>!['dedup-review.json','.design-map.lock'].includes(p)),before);
  return result;
}
const machinery=()=>digest(['ops/design_map_dedup.mjs','ops/design_map.mjs','ops/design_map_vectors.mjs','ops/design_map_jev.mjs'].map(p=>[p,sha(readFileSync(join(ROOT,p)))]));
function frames(audit,result) {
  const m=readMap(join(audit,'snapshot'));check(!m.faults.length);
  const by=new Map(m.entries.map(e=>[e.code,e])),files=new Map(m.files.map(f=>[f.path,sha(f.bytes)]));
  const candidates=result.pairs.map(p=>pair('candidates',null,by.get(p.winner),by.get(p.loser),files,p.cosine,p.token_overlap,p.action));
  const links=m.entries.filter(e=>e.status==='deprecated'&&e.duplicate_of).map(e=>{
    check(by.has(e.duplicate_of),'dangling duplicate link');return pair('links',null,e,by.get(e.duplicate_of),files);
  });
  const q=read(join(audit,'queries.json')).queries;check(Array.isArray(q));
  check(q.every(q=>string(q.id)&&string(q.question)));check(new Set(q.map(q=>q.id)).size===q.length);
  const selection=[candidates.map(p=>p.id),links.map(p=>p.id),q.map(q=>q.id)].map((frame,i)=>{
    frame.sort(cmp);const selected=rank(frame).slice(0,LIMITS[i]);
    return {schema_version:1,group:GROUPS[i],frame,selected,order:rank(selected,'order'),limit:LIMITS[i]};
  });
  const selected=new Set(selection.flatMap(s=>s.selected));
  return {selection,pairs:[...candidates,...links].filter(p=>selected.has(p.id)),map:m,files};
}
const within=(parent,path)=>path===parent||path.startsWith(parent+'/');
function physical(path) {return existsSync(path)?realpathSync(path):join(physical(dirname(resolve(path))),resolve(path).split('/').at(-1));}
export function prepare(study,mapDir,{queries=join(HERE,'../design-map-dev/queries.json'),runtime=null}={}) {
  const privateRoot=physical(study),source=realpathSync(mapDir);
  check(!within(source,privateRoot)&&!within(privateRoot,source),'study and source map must be disjoint');
  for(let p=privateRoot;;p=dirname(p)){check(!existsSync(join(p,'.git')),'study must be outside every checkout');if(dirname(p)===p)break;}
  check(!within(ROOT,privateRoot),'study must be outside checkout');
  mkdirSync(study,{recursive:true,mode:0o700});
  const audit=join(study,'audit');check(!existsSync(audit),'audit already exists; never silently re-freeze');mkdirSync(audit,{mode:0o700});
  const m=readMap(mapDir);check(!m.faults.length,'invalid source map');
  const paths=[...m.files.map(f=>f.path),'index-embeddings.json'];
  for(const p of ['index-vectors.f32','index.json','index-terms.json','index-validation.json','map.json'])if(existsSync(join(mapDir,p)))paths.push(p);
  copyFiles(mapDir,join(audit,'snapshot'),paths);
  eq(mapHash(readMap(mapDir).files),mapHash(m.files));
  const meta=read(join(audit,'snapshot/index-embeddings.json'));
  readEmbeddings(join(audit,'snapshot'),meta,m.entries,mapHash(m.files),{queryPrefix:meta.query_prefix??'',passagePrefix:meta.passage_prefix??''});
  writeFileSync(join(audit,'queries.json'),safeFile(queries),{mode:0o600,flag:'wx'});
  const config={schema_version:1,hybrid:true,reranker:'jev',embedding_model:meta.model,rerank_model:'cross-encoder/ms-marco-MiniLM-L-6-v2',
    jev_snapshot:JEV_SNAPSHOT,window:50,domain:null,query_prefix:meta.query_prefix??'',runtime_sha256:runtime?sha(safeFile(runtime)):null};
  save(join(audit,'config.json'),config,{exclusive:true});
  const result=dryCandidates(audit),f=frames(audit,result);
  save(join(audit,'candidates.json'),result.pairs,{exclusive:true});
  save(join(audit,'selection.jsonl'),f.selection,{jsonl:true,exclusive:true});
  save(join(audit,'pairs.jsonl'),f.pairs,{jsonl:true,exclusive:true});
  save(join(audit,'labels.jsonl'),[],{jsonl:true,exclusive:true});
  save(join(audit,'top5.jsonl'),[],{jsonl:true,exclusive:true});
  const snapshot=inventory(join(audit,'snapshot'));
  const seal={schema_version:1,seed:SEED,stage:'S6',created_at:new Date().toISOString(),snapshot_sha256:digest(snapshot),map_sha256:result.map_hash,
    embeddings_sha256:digest(snapshot.filter(([p])=>['index-embeddings.json','index-vectors.f32'].includes(p))),queries_sha256:sha(safeFile(join(audit,'queries.json'))),
    config_sha256:sha(safeFile(join(audit,'config.json'))),selection_sha256:sha(safeFile(join(audit,'selection.jsonl'))),pairs_sha256:sha(safeFile(join(audit,'pairs.jsonl'))),
    candidates_sha256:sha(safeFile(join(audit,'candidates.json'))),machinery_sha256:machinery()};
  save(join(audit,'freeze.json'),seal,{exclusive:true});return seal;
}
function validatePair(p) {
  version(p,'id group context left right left_sha256 right_sha256 cosine jaccard action');
  check(['candidates','links','top5'].includes(p.group));check(string(p.left)&&string(p.right)&&p.left!==p.right);
  eq(p.id,pairId(p.group,p.context,p.left,p.right));check(hash(p.left_sha256)&&hash(p.right_sha256));
  check(p.group==='top5'?string(p.context):p.context===null);
  if(p.group==='candidates') {check(Number.isFinite(p.cosine)&&p.cosine>=0.92&&p.cosine<=1);check(Number.isFinite(p.jaccard)&&p.jaccard>=0&&p.jaccard<=1);check(['merge','review'].includes(p.action));}
  else eq([p.cosine,p.jaccard,p.action],[null,null,null]);
}
export function validateLabel(l) {
  version(l,'pair_id label procedure applicability exceptions conflict reviewer session reviewed_at rationale reviewed');
  check(hash(l.pair_id)&&LABELS.includes(l.label));
  for(const k of ['procedure','applicability','exceptions','conflict'])check(l[k]===null||typeof l[k]==='boolean');
  check(['reviewer','session','rationale'].every(k=>string(l[k]))&&Number.isFinite(Date.parse(l.reviewed_at))&&l.reviewed===true);
  const same=[l.procedure,l.applicability,l.exceptions];
  if(l.label==='duplicate')check(same.every(x=>x===true)&&l.conflict===false,'duplicate needs all three matches');
  if(l.label==='conflicting')check(l.conflict===true,'conflict needs affirmative evidence');
  if(l.label==='related')check(same.includes(false)&&l.conflict===false,'related needs a substantive difference');
}
function tally(pairs,labels) {
  const out={denominator:pairs.length,duplicate:0,related:0,conflicting:0,unresolved:0,missing_labels:0};
  for(const p of pairs){const l=labels.get(p.id);out[l?.label??'unresolved']++;if(!l)out.missing_labels++;}return out;
}
export function aggregate(selection,pairs,labels,top5) {
  const by=new Map();for(const l of labels){validateLabel(l);check(!by.has(l.pair_id),'duplicate label');check(pairs.some(p=>p.id===l.pair_id),'unknown label pair');by.set(l.pair_id,l);}
  const candidates=tally(pairs.filter(p=>p.group==='candidates'),by),links=tally(pairs.filter(p=>p.group==='links'),by);
  const occupancy=selection[2].order.map(qid=>{
    const t=top5.find(t=>t.qid===qid),pp=pairs.filter(p=>p.group==='top5'&&p.context===qid),counts=tally(pp,by);
    const slots=kind=>new Set(pp.filter(p=>by.get(p.id)?.label===kind).flatMap(p=>[p.left,p.right])).size;
    return {query_sha256:sha(qid),available:!!t,slots:t?.hits.length??0,...counts,duplicate_slots:slots('duplicate'),conflicting_slots:slots('conflicting')};
  });
  return {candidates,links,missed_duplicates:candidates.duplicate,incorrect_existing_merges:links.related+links.conflicting,
    top5:{selected_lists:selection[2].selected.length,available_lists:top5.length,missing_lists:selection[2].selected.length-top5.length,
      lists_with_duplicates:occupancy.filter(o=>o.duplicate>0).length,lists_with_conflicts:occupancy.filter(o=>o.conflicting>0).length,
      ...tally(pairs.filter(p=>p.group==='top5'),by),occupancy}};
}
function loadEvidence(study,{recompute=false}={}) {
  const audit=join(study,'audit'),freeze=read(join(audit,'freeze.json'));
  version(freeze,'seed stage created_at snapshot_sha256 map_sha256 embeddings_sha256 queries_sha256 config_sha256 selection_sha256 pairs_sha256 candidates_sha256 machinery_sha256');
  eq(freeze.seed,SEED);eq(freeze.stage,'S6');check(Number.isFinite(Date.parse(freeze.created_at)));
  for(const [k,v] of Object.entries(freeze))if(k.endsWith('_sha256'))check(hash(v));
  const snapshot=inventory(join(audit,'snapshot'));eq(digest(snapshot),freeze.snapshot_sha256);
  eq(digest(snapshot.filter(([p])=>['index-embeddings.json','index-vectors.f32'].includes(p))),freeze.embeddings_sha256);
  for(const [key,file] of [['queries','queries.json'],['config','config.json'],['selection','selection.jsonl'],['pairs','pairs.jsonl'],['candidates','candidates.json']])eq(sha(safeFile(join(audit,file))),freeze[`${key}_sha256`]);
  eq(machinery(),freeze.machinery_sha256);
  const result=recompute?dryCandidates(audit):{pairs:read(join(audit,'candidates.json'))};
  eq(result.pairs,read(join(audit,'candidates.json')));
  const f=frames(audit,result);eq(mapHash(f.map.files),freeze.map_sha256);
  eq(rows(join(audit,'selection.jsonl')),f.selection);eq(rows(join(audit,'pairs.jsonl')),f.pairs);
  const config=read(join(audit,'config.json'));
  version(config,'hybrid reranker embedding_model rerank_model jev_snapshot window domain query_prefix runtime_sha256');
  eq([config.hybrid,config.reranker,config.jev_snapshot,config.window,config.domain],[true,'jev',JEV_SNAPSHOT,50,null]);
  check(config.runtime_sha256===null||hash(config.runtime_sha256));
  const metadata=read(join(audit,'snapshot/index-embeddings.json'));eq(config.embedding_model,metadata.model);eq(config.query_prefix,metadata.query_prefix??'');eq(config.rerank_model,'cross-encoder/ms-marco-MiniLM-L-6-v2');
  const top5=rows(join(audit,'top5.jsonl')),by=new Map(f.map.entries.map(e=>[e.code,e])),queries=read(join(audit,'queries.json')).queries;
  check(new Set(top5.map(t=>t.qid)).size===top5.length);
  for(const t of top5) {
    version(t,'qid query_sha256 map_sha256 config_sha256 reranker fallback unscored hits replay_sha256');
    check(f.selection[2].selected.includes(t.qid));const q=queries.find(q=>q.id===t.qid);eq(t.query_sha256,sha(q.question));
    eq([t.map_sha256,t.config_sha256,t.reranker,t.fallback,t.unscored],[freeze.map_sha256,freeze.config_sha256,'jev',null,0]);check(hash(t.replay_sha256));
    check(Array.isArray(t.hits)&&t.hits.length<=5&&t.hits.length>0&&new Set(t.hits.map(h=>h.code)).size===t.hits.length);
    for(const h of t.hits) { keys(h,'code card_sha256 score bm25_rank vector_rank');check(by.has(h.code));eq(h.card_sha256,f.files.get(by.get(h.code).path));check(Number.isFinite(h.score)&&h.score>=0&&h.score<=1);for(const k of ['bm25_rank','vector_rank'])check(h[k]===null||(count(h[k])&&h[k]>0)); }
    const replay=read(join(audit,'replays',`${sha(t.qid)}.json`));eq(digest(replay),t.replay_sha256);
    validateReplay(replay,t,config,by);
    for(let i=0;i<t.hits.length;i++)for(let j=i+1;j<t.hits.length;j++)f.pairs.push(pair('top5',t.qid,by.get(t.hits[i].code),by.get(t.hits[j].code),f.files));
  }
  f.pairs.forEach(validatePair);check(new Set(f.pairs.map(p=>p.id)).size===f.pairs.length);
  const labels=rows(join(audit,'labels.jsonl'));const totals=aggregate(f.selection,f.pairs,labels,top5);
  return {...f,audit,freeze,config,top5,labels,totals};
}
function validateReplay(r,t,config,by) {
  version(r,'qid query ranking notices hits attempts');eq(r.qid,t.qid);eq(sha(r.query),t.query_sha256);eq(r.ranking,{reranker:'jev'});eq(r.notices,[]);eq(r.hits,t.hits);
  const expected=Math.min(50,[...by.values()].filter(e=>e.status!=='deprecated').length);
  check(Array.isArray(r.attempts)&&r.attempts.length>=expected&&r.attempts.length<=expected*2);
  const passages=new Set([...by.values()].filter(e=>e.status!=='deprecated').map(passage)),scored=[];
  for(const a of r.attempts) {
    keys(a,'request response status');eq(a.request,buildRequest(r.query,a.request?.state?.candidate));
    check(passages.has(a.request.state.candidate),'replay candidate does not match frozen cards');
    if(a.status!==200) {check(a.status===null||(count(a.status)&&a.status>=400));continue;}
    const score=validateResponse(a.response);check(Number.isFinite(a.response.usage?.cost)&&a.response.usage.cost>=0);
    scored.push({passage:a.request.state.candidate,score});
  }
  eq(config.jev_snapshot,JEV_SNAPSHOT);eq(scored.length,expected);
  const scores=scored.map(x=>x.score).sort((a,b)=>b-a);
  eq(t.hits.map(h=>h.score),scores.slice(0,5));
  for(const h of t.hits)check(scored.some(x=>x.passage===passage(by.get(h.code))&&x.score===h.score),'top-five score has no matching transport');
}

function publicShape(p) {
  version(p,'status seed stage hashes frames totals retrieval');check(['complete','incomplete'].includes(p.status));eq(p.seed,SEED);eq(p.stage,'S6');
  keys(p.hashes,'snapshot map embeddings queries config selection pairs candidates machinery labels top5 replay network');Object.values(p.hashes).forEach(v=>check(hash(v)));
  check(p.frames.length===3);p.frames.forEach((f,i)=>{keys(f,'group eligible selected limit');eq(f.group,GROUPS[i]);eq(f.limit,LIMITS[i]);check(count(f.eligible)&&f.selected===Math.min(f.eligible,f.limit));});
  const total=v=>{keys(v,'denominator duplicate related conflicting unresolved missing_labels');Object.values(v).forEach(n=>check(count(n)));eq(v.denominator,LABELS.reduce((n,k)=>n+v[k],0));check(v.missing_labels<=v.unresolved);};
  keys(p.totals,'candidates links missed_duplicates incorrect_existing_merges top5');total(p.totals.candidates);total(p.totals.links);
  eq(p.totals.candidates.denominator,p.frames[0].selected);eq(p.totals.links.denominator,p.frames[1].selected);eq(p.totals.missed_duplicates,p.totals.candidates.duplicate);eq(p.totals.incorrect_existing_merges,p.totals.links.related+p.totals.links.conflicting);
  const t=p.totals.top5;keys(t,'selected_lists available_lists missing_lists lists_with_duplicates lists_with_conflicts denominator duplicate related conflicting unresolved missing_labels occupancy');
  total(Object.fromEntries(['denominator',...LABELS,'missing_labels'].map(k=>[k,t[k]])));
  for(const k of ['selected_lists','available_lists','missing_lists','lists_with_duplicates','lists_with_conflicts'])check(count(t[k]));
  eq(t.selected_lists,p.frames[2].selected);eq(t.available_lists+t.missing_lists,t.selected_lists);eq(t.occupancy.length,t.selected_lists);
  check(new Set(t.occupancy.map(o=>o.query_sha256)).size===t.occupancy.length);
  for(const o of t.occupancy) {keys(o,'query_sha256 available slots denominator duplicate related conflicting unresolved missing_labels duplicate_slots conflicting_slots');check(hash(o.query_sha256)&&typeof o.available==='boolean');check(count(o.slots)&&o.slots<=5);eq(o.denominator,o.slots*(o.slots-1)/2);total(Object.fromEntries(['denominator',...LABELS,'missing_labels'].map(k=>[k,o[k]])));for(const [k,label] of [['duplicate_slots','duplicate'],['conflicting_slots','conflicting']]) {check(count(o[k])&&o[k]<=o.slots);if(o[label]===0)eq(o[k],0);else check(o[k]>=2&&o[k]<=2*o[label]);}if(!o.available)eq(o.slots,0);}
  for(const k of ['denominator',...LABELS,'missing_labels'])eq(t[k],t.occupancy.reduce((n,o)=>n+o[k],0));
  eq(t.available_lists,t.occupancy.filter(o=>o.available).length);eq(t.lists_with_duplicates,t.occupancy.filter(o=>o.duplicate>0).length);eq(t.lists_with_conflicts,t.occupancy.filter(o=>o.conflicting>0).length);
  keys(p.retrieval,'searches attempts cost_usd replay_version');eq(p.retrieval.replay_version,1);check(count(p.retrieval.searches)&&p.retrieval.searches<=30&&count(p.retrieval.attempts)&&p.retrieval.attempts<=3000);check(p.retrieval.cost_usd===null||(Number.isFinite(p.retrieval.cost_usd)&&p.retrieval.cost_usd>=0&&p.retrieval.cost_usd<=2));
  if(p.status==='complete')check(p.retrieval.cost_usd!==null&&t.missing_lists===0&&[p.totals.candidates,p.totals.links,t].every(x=>x.missing_labels===0));
}
function networkEvidence(e) {
  const file=join(e.audit,'network.json');
  if(!existsSync(file))return {searches:0,attempts:0,cost_usd:0,stopped:null};
  const n=read(file);keys(n,'searches attempts cost_usd upper_bound_usd stopped qids');
  check(count(n.searches)&&count(n.attempts)&&n.searches<=30&&n.attempts<=3000);
  eq(n.qids,e.selection[2].order.slice(0,n.searches));
  check(n.stopped===null||n.stopped==='retrieval-preflight-or-transport');
  check(Number.isFinite(n.upper_bound_usd)&&n.upper_bound_usd>=0&&n.upper_bound_usd<=2);
  const files=existsSync(join(e.audit,'attempts'))?inventory(join(e.audit,'attempts')):[];eq(files.length,n.attempts);
  let cost=0,unknown=false,upper=0;
  for(const [p] of files) {
    const a=read(join(e.audit,'attempts',p));keys(a,'request response status');
    upper+=(Buffer.byteLength(JSON.stringify(a.request))+512)*0.000000042;
    const c=a.response?.usage?.cost;if(Number.isFinite(c)&&c>=0)cost+=c;else unknown=true;
  }
  check(Math.abs(upper-n.upper_bound_usd)<1e-9);
  if(unknown)eq(n.cost_usd,null);else check(n.cost_usd===null||Math.abs(cost-n.cost_usd)<1e-9);
  check(n.cost_usd===null||n.cost_usd<=n.upper_bound_usd+1e-9);
  // Bind accepted replays to the captured attempts, including retries.
  const captured=files.map(([p])=>canonical(read(join(e.audit,'attempts',p))));
  for(const t of e.top5) {
    check(n.qids.includes(t.qid));const r=read(join(e.audit,'replays',`${sha(t.qid)}.json`));
    for(const a of r.attempts){const i=captured.indexOf(canonical(a));check(i>=0,'replay attempt missing from ledger');captured.splice(i,1);}
  }
  return n;
}

function makePublic(e) {
  const {freeze:f,audit,selection,totals}=e,hashes={};
  for(const k of ['snapshot','map','embeddings','queries','config','selection','pairs','candidates','machinery'])hashes[k]=f[`${k}_sha256`];
  for(const k of ['labels','top5'])hashes[k]=sha(safeFile(join(audit,`${k}.jsonl`)));
  const ledger=networkEvidence(e);
  hashes.replay=digest(existsSync(join(audit,'replays'))?inventory(join(audit,'replays')):[]);
  hashes.network=existsSync(join(audit,'network.json'))?sha(safeFile(join(audit,'network.json'))):digest(null);
  const complete=ledger.cost_usd!==null&&!ledger.stopped&&!totals.top5.missing_lists&&[totals.candidates,totals.links,totals.top5].every(t=>!t.missing_labels);
  const p={schema_version:1,status:complete?'complete':'incomplete',seed:SEED,stage:'S6',hashes,
    frames:selection.map(s=>({group:s.group,eligible:s.frame.length,selected:s.selected.length,limit:s.limit})),totals,
    retrieval:{searches:ledger.searches,attempts:ledger.attempts,cost_usd:ledger.cost_usd,replay_version:1}};
  publicShape(p);return p;
}
// Export only the closed aggregate schema, then scan identifiers and normalized 12-word source shingles.
export function privacy(e,publicText) {
  const tokens=s=>s.toLowerCase().match(/[\p{L}\p{N}]+/gu)??[];
  const words=tokens(publicText),shingles=new Set(words.slice(0,-11).map((_,i)=>words.slice(i,i+12).join(' ')));
  for(const f of e.map.files) {
    const text=f.bytes.toString('utf8'),w=tokens(text);for(let i=0;i+12<=w.length;i++)check(!shingles.has(w.slice(i,i+12).join(' ')),'source shingle in export');
    check(!publicText.includes(f.path),'private filename in export');
  }
  for(const entry of e.map.entries)check(!publicText.includes(entry.code),'private identifier in export');
}
export function verifyPrivate(study,{checkpoint=false,publicFile=PUBLIC,recompute=true}={}) {
  const e=loadEvidence(study,{recompute}),actual=makePublic(e);eq(read(publicFile),actual);privacy(e,readFileSync(publicFile,'utf8'));
  if(existsSync(join(e.audit,'review-freeze.json')))eq(read(join(e.audit,'review-freeze.json')),actual.hashes);
  if(!checkpoint){eq(actual.status,'complete');eq(read(join(e.audit,'review-freeze.json')),actual.hashes);}return actual;
}
export function exportPublic(study,{publicFile=PUBLIC}={}) {
  const e=loadEvidence(study),p=makePublic(e);privacy(e,canonical(p));
  const seal=join(e.audit,'review-freeze.json');
  if(existsSync(seal))eq(read(seal),p.hashes);else if(p.status==='complete')save(seal,p.hashes,{exclusive:true});
  save(publicFile,p);return p;
}
export function verifyPublic(file=PUBLIC) {
  const p=read(file);publicShape(p);
  const doc=readFileSync(join(HERE,'audit.md'),'utf8');for(const text of ['candidate-selection bias','replay version 1','no-mutation','cannot estimate corpus duplicate prevalence'])check(doc.includes(text),'audit documentation incomplete');
  return p;
}

export function reserveAttempt(ledger,body) {
  const upper=(Buffer.byteLength(body)+512)*0.000000042;
  check(ledger.attempts<3000&&ledger.cost_usd!==null&&ledger.upper_bound_usd+upper<=2,'pair budget refused');
  ledger.attempts++;ledger.upper_bound_usd+=upper;return upper;
}

export function registerFallback(study,{networkGrant=false}={}) {
  check(networkGrant,'explicit network grant required');const {audit,config}=loadEvidence(study);
  check(config.runtime_sha256,'a runtime must be frozen');
  check(!existsSync(join(audit,'network.json')),'batch already attempted');
  const registration={schema_version:1,freeze_sha256:sha(safeFile(join(audit,'freeze.json'))),searches:30,attempts:3000,cost_usd:2,price_per_input_token:0.000000042,network_grant:true};
  save(join(audit,'fallback-registration.json'),registration,{exclusive:true});return registration;
}

// The network runner is opt-in and consumes only the sealed selected queries, once, without replacement.
// Transport accounting lives below Jev's retries, so an attempted HTTP call is charged before fetch.
export async function collect(study,{runtime,networkGrant=false,fetcher=proxyFetch}={}) {
  check(networkGrant,'explicit network grant required');const e=loadEvidence(study),{audit,freeze,config}=e;
  check(Date.now()-Date.parse(freeze.created_at)<=24*3600e3,'24-hour execution window expired');
  check(config.runtime_sha256&&sha(safeFile(runtime))===config.runtime_sha256,'runtime must match freeze');
  check(!existsSync(join(audit,'network.json')),'network batch already attempted; no automatic retry');
  check(existsSync(join(audit,'fallback-registration.json')),'fallback must be preregistered');
  const registration=read(join(audit,'fallback-registration.json'));
  eq(registration,{schema_version:1,freeze_sha256:sha(safeFile(join(audit,'freeze.json'))),searches:30,attempts:3000,cost_usd:2,price_per_input_token:0.000000042,network_grant:true});
  const ledger={searches:0,attempts:0,cost_usd:0,upper_bound_usd:0,stopped:null,qids:[]};save(join(audit,'network.json'),ledger,{exclusive:true});
  const qBy=new Map(read(join(audit,'queries.json')).queries.map(q=>[q.id,q]));let searcher,current=[];
  const env={...process.env,ORBIT_DESIGN_MAP_RUNTIME:runtime};
  // Confined production adapters use Python -I; runtime configuration is trusted operator input.
  const previous=process.env.ORBIT_DESIGN_MAP_RUNTIME;process.env.ORBIT_DESIGN_MAP_RUNTIME=runtime;
  try {
    check(string(env[JEV_KEY_ENV]),'missing Jev credential');
    searcher=createMapSearcher(join(audit,'snapshot'),{snapshot:e.map,providerPolicy:'confined',rerank:true,jev:{env,transport},warn:()=>{}});
    check(searcher.notices().length===0,'hybrid runtime unavailable');
    for(const qid of e.selection[2].order) {
      check(Date.now()-Date.parse(freeze.created_at)<=24*3600e3,'24-hour execution window expired');
      check(ledger.searches<30&&ledger.attempts+100<=3000&&ledger.cost_usd!==null&&ledger.upper_bound_usd+0.05<=2,'retrieval cap reached');
      const credit=await fetcher('https://openrouter.ai/api/v1/credits',{headers:{authorization:`Bearer ${env[JEV_KEY_ENV]}`}});
      check(credit.ok,'credit headroom unavailable');const c=await credit.json();
      save(join(audit,'headroom',`${sha(qid)}.json`),c,{exclusive:true});
      check(Number.isFinite(c.data?.total_credits)&&Number.isFinite(c.data?.total_usage)&&c.data.total_credits-c.data.total_usage>=2-ledger.cost_usd,'insufficient dollar headroom');
      ledger.searches++;ledger.qids.push(qid);save(join(audit,'network.json'),ledger);current=[];
      let ranking,trace;const q=qBy.get(qid);
      const hits=await searcher.search(q.question,{max:50,onTrace:(t,r)=>{trace=t;ranking=r;}});
      const raw={schema_version:1,qid,query:q.question,ranking,notices:searcher.notices(),hits:[],attempts:current};
      // Capture failed transport evidence before refusing a degraded ranking.
      save(join(audit,'transports',`${sha(qid)}.json`),raw,{exclusive:true});
      check(raw.notices.length===0&&ranking?.reranker==='jev'&&!ranking.jev_fallback,'Jev fallback refused');
      check(ledger.cost_usd!==null,'unknown transport cost refused');
      check(hits.length===50&&hits.every(h=>Number.isFinite(h.rerank_score)),'unscored candidates refused');
      raw.hits=hits.slice(0,5).map(h=>({code:h.code,card_sha256:e.files.get(h.path),score:h.rerank_score,
        bm25_rank:trace.find(t=>t.code===h.code)?.bm25_rank??null,vector_rank:trace.find(t=>t.code===h.code)?.vector_rank??null}));
      const t={schema_version:1,qid,query_sha256:sha(q.question),map_sha256:freeze.map_sha256,config_sha256:freeze.config_sha256,reranker:'jev',fallback:null,unscored:0,hits:raw.hits,replay_sha256:digest(raw)};
      validateReplay(raw,t,config,new Map(e.map.entries.map(x=>[x.code,x])));save(join(audit,'replays',`${sha(qid)}.json`),raw,{exclusive:true});
      e.top5.push(t);save(join(audit,'top5.jsonl'),e.top5,{jsonl:true});
    }
  }catch(error) {ledger.stopped='retrieval-preflight-or-transport';save(join(audit,'failure.json'),{message:String(error.message),searches:ledger.searches,attempts:ledger.attempts});throw error;}
  finally {searcher?.close();if(previous===undefined)delete process.env.ORBIT_DESIGN_MAP_RUNTIME;else process.env.ORBIT_DESIGN_MAP_RUNTIME=previous;save(join(audit,'network.json'),ledger);}
  async function transport(url,options) {
    check(url===JEV_ENDPOINT,'unexpected retrieval endpoint');
    const upper=reserveAttempt(ledger,options.body);save(join(audit,'network.json'),ledger);
    const file=join(audit,'attempts',String(ledger.attempts).padStart(4,'0')+'.json');
    const attempt={request:JSON.parse(options.body),response:null,status:null};
    current.push(attempt);save(file,attempt,{exclusive:true});
    try {
      const r=await fetcher(url,options),text=await r.text();try{attempt.response=JSON.parse(text);}catch{attempt.response=null;}attempt.status=r.status;
      const cost=attempt.response?.usage?.cost;
      if(Number.isFinite(cost)&&cost>=0&&cost<=upper&&ledger.cost_usd!==null)ledger.cost_usd+=cost;
      else ledger.cost_usd=null;
      return {status:r.status,headers:r.headers,text:async()=>text};
    }catch(error) {ledger.cost_usd=null;throw error;}
    finally {save(file,attempt);save(join(audit,'network.json'),ledger);}
  }

}

export function reviewPairs(study) { return loadEvidence(study).pairs; }
async function main(args) {
  const [cmd,study,...rest]=args;
  if(cmd==='--verify-public'&&!study) {verifyPublic();console.log('audit public verified; private evidence not checked');return;}
  if(cmd==='--verify-private'&&study&&rest.every(x=>x==='--checkpoint')) {const p=verifyPrivate(study,{checkpoint:rest.includes('--checkpoint')});console.log(`audit private verified: ${p.status}`);return;}
  if(cmd==='--export'&&study&&!rest.length) {console.log(exportPublic(study).status);return;}
  if(cmd==='--prepare'&&study&&rest.length===2) {console.log(canonical(prepare(study,rest[0],{runtime:rest[1]})));return;}
  if(cmd==='--register-fallback'&&study&&rest.length===1&&rest[0]==='--network-granted') {registerFallback(study,{networkGrant:true});console.log('fallback registered');return;}
  if(cmd==='--collect'&&study&&rest.length===2&&rest[1]==='--network-granted') {await collect(study,{runtime:rest[0],networkGrant:true});return;}
  throw new Error('usage: audit.mjs --verify-public | --verify-private STUDY [--checkpoint] | --export STUDY | --prepare STUDY MAP RUNTIME | --register-fallback STUDY --network-granted | --collect STUDY RUNTIME --network-granted');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main(process.argv.slice(2)).catch(()=>{console.error('audit refused: invalid, incomplete or unavailable evidence (private details withheld)');process.exitCode=1;});
