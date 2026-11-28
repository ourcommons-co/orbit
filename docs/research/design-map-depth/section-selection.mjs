// Optional product-trial policy. Registered study retrieval remains unchanged.
import { canonical, sha256 } from './extract.mjs';

export const SELECTION_RULE=Object.freeze({
  version:'section-selection/1',
  minimum_score:0.5,
  maximum_sections:2,
  score_interpretation:'provisional operating cutoff, not a calibrated relevance probability',
  eligibility:'exclude recognized non-guidance headings and their breadcrumb descendants',
});

const heading=s=>s.replace(/<[^>]*>/g,' ').replace(/^\s*#+\s*/,'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ').replace(/[.:]+$/,'');
const nonGuidance=new Map([
  ...['index','indexes','subject index','author index','name index','general index'].map(s=>[s,'book-index']),
  ...['contents','table of contents','bibliography','references','acknowledgments','acknowledgements',
    'copyright','copyright page','title page','colophon','about the author','about the authors'].map(s=>[s,'non-guidance-matter']),
]);

export function exclusionReason(row){
  if(typeof row?.payload!=='string')throw new Error('section payload required');
  const lines=row.payload.split('\n'),first=lines.find(s=>s.trim())??'';
  // Canonical payloads begin with source ID and breadcrumb headings. A fallback
  // heading supports fixture/imported payloads without scanning ordinary prose.
  const trail=first.includes('›')?first.split('›').slice(1):[];
  const firstHeading=lines.find(s=>/^\s*#{1,6}\s+/.test(s));
  for(const raw of (trail.length?trail:firstHeading?[firstHeading]:[])){
    const text=heading(raw),reason=nonGuidance.get(text);
    if(reason)return reason;
    if(/^praise for\s+/.test(text))return 'non-guidance-matter';
  }
  return null;
}

export function eligibleSectionIndex(index){
  const {sha256:original,...value}=index;
  if(original!==sha256(canonical(value)))throw new Error('index drift');
  const rows=[],excluded=[],df=Object.create(null);
  for(const row of index.rows){
    const reason=exclusionReason(row);
    if(reason){excluded.push({section_id:row.section_id,reason});continue;}
    rows.push(row);
    for(const term of Object.keys(row.terms))df[term]=(df[term]??0)+1;
  }
  // Preserve each full payload, descriptor and vector. Only eligibility and the
  // lexical population statistics change; no source edit or re-embedding occurs.
  const derived={...value,rows,df,average_length:rows.length?rows.reduce((n,r)=>n+r.length,0)/rows.length:0,
    selection:{...SELECTION_RULE,parent_sha256:original,excluded}};
  return {...derived,sha256:sha256(canonical(derived))};
}

export function selectUsefulSections(candidates,{minimumScore=SELECTION_RULE.minimum_score,maximumSections=SELECTION_RULE.maximum_sections}={}){
  if(!Array.isArray(candidates)||!Number.isFinite(minimumScore)||minimumScore<0||minimumScore>1||
    !Number.isSafeInteger(maximumSections)||maximumSections<1||maximumSections>2)throw new Error('invalid selection policy');
  const seen=new Set();
  for(const c of candidates){
    if(!c?.section_id||seen.has(c.section_id)||!Number.isFinite(c.score)||c.score<0||c.score>1||
      typeof c.payload!=='string'||sha256(c.payload)!==c.payload_sha256)throw new Error('invalid scored section');
    seen.add(c.section_id);
    if(exclusionReason(c))throw new Error('ineligible section reached selection');
  }
  const sections=candidates.filter(c=>c.score>=minimumScore)
    .sort((a,b)=>b.score-a.score||a.section_id.localeCompare(b.section_id,'en')).slice(0,maximumSections);
  return {status:sections.length?'matched':'no-useful-source',
    reason:sections.length?null:candidates.length?'no-candidate-clears-cutoff':'no-candidates',
    minimum_score:minimumScore,maximum_sections:maximumSections,sections,
    scored_candidates:candidates.map(c=>({section_id:c.section_id,score:c.score}))};
}

export function augmentContext(cards,selection){
  if(typeof cards!=='string'||!['matched','no-useful-source'].includes(selection?.status)||
    !Array.isArray(selection.sections)||(selection.status==='matched')!==(selection.sections.length>0))throw new Error('invalid selected context');
  if(!selection.sections.length)return cards;
  return cards+'\n\n'+selection.sections.map((s,i)=>`Reference section ${i+1} (${s.section_id}):\n${s.payload}`).join('\n\n');
}
