// Private research adapter. Jev sees only frozen, sorted keyword fields.
import { canonical, sha256 } from './extract.mjs';
import { JEV_MODEL, JEV_SNAPSHOT, validateResponse, buildRequest } from '../../../ops/design_map_jev.mjs';
export const INDEX_RULE=Object.freeze({version:'canonical-section-index/1',model:'intfloat/e5-base-v2',
  bm25:{k1:1.2,b:0.75,analyzer:'NFKC-lowercase-unicode-words'},rrf:60,depth:50,descriptor_terms:64,
  jev_model:JEV_MODEL,jev_snapshot:JEV_SNAPSHOT,cross_encoder:'cross-encoder/ms-marco-MiniLM-L-6-v2',
  cross_encoder_stage:'not applied; section leg uses dense/BM25 RRF then descriptor-only Jev',
  tie_break:'section_id',window:'508 tokens; passage prefix; weighted mean; L2'});
const words=s=>String(s??'').normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[];
const STOP=new Set('a an and are as at be been but by can for from had has have how if in into is it its may not of on or our should that the their them then there these they this to was were what when where which who will with you your'.split(' '));
const tf=text=>{const m=Object.create(null);for(const t of words(text))m[t]=(m[t]??0)+1;return m;};
export function buildIndex(sections,embeddings,{role,pin,identifiers=[]}) {
  if(!['study','probe'].includes(role)||sections.length!==embeddings.length)throw new Error('invalid corpus role/embeddings');
  const seen=new Set(),df=Object.create(null),banned=new Set([...identifiers.flatMap(words),...sections.flatMap(s=>words(s.section_id+' '+s.source_id))]);
  const rows=sections.map((s,i)=>{
    if(!s.section_id||seen.has(s.section_id)||s.role!==role||s.kind!=='canonical-section'||!s.source_id||!s.payload||
       Object.keys(s).some(k=>['question','key','answer','facts','tag'].includes(k)))throw new Error('contaminated corpus');
    seen.add(s.section_id);const terms=tf(s.payload);
    for(const t of Object.keys(terms))df[t]=(df[t]??0)+1;
    const e=embeddings[i];
    if(e.tokens!==e.covered_tokens||e.vector.length!==768||e.vector.some(x=>!Number.isFinite(x))||
       Math.abs(Math.hypot(...e.vector)-1)>1e-4)throw new Error('incomplete or invalid vector');
    return {section_id:s.section_id,source_id:s.source_id,payload:s.payload,payload_sha256:sha256(s.payload),
      source_sha256:s.original_sha256,terms,length:Object.values(terms).reduce((a,b)=>a+b,0),vector:e.vector,embedding:e};
  });
  for(const row of rows) {
    const selected=Object.keys(row.terms).filter(t=>t.length>2&&!STOP.has(t)&&!banned.has(t)&&/^\p{L}[\p{L}\p{N}]*$/u.test(t))
      .sort((a,b)=>row.terms[b]*Math.log(1+rows.length/df[b])-row.terms[a]*Math.log(1+rows.length/df[a])||a.localeCompare(b,'en')).slice(0,64).sort();
    row.descriptor={id:sha256(row.section_id),keywords:selected};row.descriptor_sha256=sha256(canonical(row.descriptor));
  }
  const value={schema_version:2,role,rule:INDEX_RULE,pin,identifier_terms:[...banned].sort(),stopwords:[...STOP].sort(),rows,df,
    average_length:rows.length?rows.reduce((n,r)=>n+r.length,0)/rows.length:0};
  return {...value,sha256:sha256(canonical(value))};
}
export function verifyIndex(index,sections) {
  const {sha256:hash,...value}=index;
  if(hash!==sha256(canonical(value))||canonical(index.rule)!==canonical(INDEX_RULE)||
    index.rows.length!==sections.length)throw new Error('index drift');
  const rebuilt=buildIndex(sections,index.rows.map(r=>r.embedding),{role:index.role,pin:index.pin,
    // Descriptor rebuilding uses the original frozen exclusion terms.
    identifiers:index.identifier_terms??[]});
  if(canonical(rebuilt)!==canonical(index))throw new Error('recomputed index drift');
  return true;
}
export function disjointIndexes(a,b) {
  if(a.role!=='study'||b.role!=='probe')throw new Error('role mismatch');
  const ids=new Set(a.rows.flatMap(r=>[r.section_id,r.source_id,r.source_sha256]));
  if(b.rows.some(r=>[r.section_id,r.source_id,r.source_sha256].some(x=>ids.has(x))))throw new Error('probe contamination');
  return true;
}
export async function retrieveSections(index,{query,vector,transport,privacy}) {
  if(typeof query!=='string'||!query||!Array.isArray(vector)||vector.length!==768||vector.some(x=>!Number.isFinite(x))||
    typeof transport!=='function'||typeof privacy!=='function')throw new Error('retrieval contract');
  const {sha256:hash,...value}=index;if(hash!==sha256(canonical(value)))throw new Error('index drift');
  const q=words(query),n=index.rows.length;
  const score=r=>q.reduce((v,t)=>{const f=r.terms[t]??0,d=index.df[t]??0;
    return v+(f?Math.log(1+(n-d+0.5)/(d+0.5))*f*2.2/(f+1.2*(0.25+0.75*r.length/index.average_length)):0);},0);
  const sort=fn=>[...index.rows].sort((a,b)=>fn(b)-fn(a)||a.section_id.localeCompare(b.section_id,'en')).slice(0,50);
  const lexical=sort(score),dense=sort(r=>r.vector.reduce((v,x,i)=>v+x*vector[i],0));
  const fused=new Map();for(const leg of [lexical,dense])leg.forEach((r,i)=>fused.set(r.section_id,(fused.get(r.section_id)??0)+1/(60+i+1)));
  const candidates=[...index.rows].filter(r=>fused.has(r.section_id)).sort((a,b)=>fused.get(b.section_id)-fused.get(a.section_id)||a.section_id.localeCompare(b.section_id,'en')).slice(0,50);
  if(candidates.length<2)throw new Error('fewer than two sections');
  const scored=[];
  for(const r of candidates) {
    const d=r.descriptor;
    if(canonical(Object.keys(d).sort())!==canonical(['id','keywords'])||!Array.isArray(d.keywords)||d.keywords.length>64||
      d.keywords.some(t=>!/^\p{L}[\p{L}\p{N}]*$/u.test(t))||canonical([...new Set(d.keywords)].sort())!==canonical(d.keywords)||
      r.descriptor_sha256!==sha256(canonical(d))||!privacy(canonical(d)))throw new Error('unsafe Jev descriptor');
    const request=buildRequest(query,d);
    const response=await transport(request); // response must name the frozen snapshot; no fallback.
    const score=validateResponse(response);
    scored.push({section_id:r.section_id,payload:r.payload,payload_sha256:r.payload_sha256,score,
      transport:{request_sha256:sha256(canonical(request)),response_sha256:sha256(canonical(response))}});
  }
  return scored.sort((a,b)=>b.score-a.score||a.section_id.localeCompare(b.section_id,'en')).slice(0,2);
}
