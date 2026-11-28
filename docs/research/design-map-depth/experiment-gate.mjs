import { canonical, sha256 } from './extract.mjs';
import { normalizedTitle } from './heading-coverage.mjs';
import { flagsFor } from './structure-repairs.mjs';
export const E1_RULE=Object.freeze({version:'experiment-feasibility/E1',recent:[6,6,6,6,6,5,5],classic:[7,7,6],
  multiplier:2,probe_sources:2,probe_sections:4,minimum_tokens:300,maximum_tokens:3000,
  clean:'zero block flags; matched reference heading; size in bounds; eligible visual evidence; no localized heading miss',
  missing_heading_reference:'unresolved; typography alone is not a matched reference',
  retrieval:'all active canonical sections; clean lists restrict authoring only'});
export function cleanSections(input,result) {
  return result.sections.map(s=>{
    const flags=flagsFor(s,result,input),reasons=[];
    if(flags.some(f=>f.type==='block'))reasons.push('block-flags');
    if(flags.some(f=>f.type==='heading'))reasons.push('heading-miss');
    const matched=result.heading.mappings.some(m=>m.chapter_id===s.chapter&&
      s.heading_path.some(h=>normalizedTitle(h)===normalizedTitle(m.heading_title)));
    if(!matched)reasons.push('heading-unmatched');
    if(s.token_count<E1_RULE.minimum_tokens||s.token_count>E1_RULE.maximum_tokens)reasons.push('size-outside-bounds');
    if(!s.eligible)reasons.push(s.exclusion_reason??'ineligible');
    if(!result.character.passed||result.character.coverage!==1)reasons.push('character-coverage');
    return {section_id:s.section_id,source_id:result.source_id,payload_sha256:sha256(s.payload),clean:reasons.length===0,reasons,
      block_flags:flags.filter(f=>f.type==='block').length,heading_matched:matched,token_count:s.token_count};
  });
}
export function evaluateE1(roster,clean) {
  if(roster.length!==10||new Set(roster.map(r=>r.source_id)).size!==10||
     roster.filter(r=>r.cohort==='recent').length!==7||roster.filter(r=>r.cohort==='classic').length!==3)throw new Error('E1 ten-book roster');
  const ids=new Set();for(const s of clean) {
    if(ids.has(s.section_id))throw new Error('duplicate E1 section');ids.add(s.section_id);
    if(s.clean!==(s.reasons.length===0)||s.clean&&(!s.heading_matched||s.block_flags!==0||s.token_count<300||s.token_count>3000))throw new Error('invalid clean section');
  }
  const positions={recent:0,classic:0};
  const books=roster.map(r=>{
    const quota=E1_RULE[r.cohort][positions[r.cohort]++],need=quota*E1_RULE.multiplier;
    const section_ids=clean.filter(s=>s.source_id===r.source_id&&s.clean).map(s=>s.section_id);
    return {...r,quota,need,clean:section_ids.length,section_ids,passed:section_ids.length>=need};
  });
  const probes=[...new Set(clean.filter(s=>s.role==='probe').map(s=>s.source_id))].map(source_id=>{
    const section_ids=clean.filter(s=>s.source_id===source_id&&s.role==='probe'&&s.clean).map(s=>s.section_id);
    return {source_id,need:E1_RULE.probe_sections,clean:section_ids.length,section_ids,passed:section_ids.length>=E1_RULE.probe_sections};
  });
  return {version:E1_RULE.version,rule_sha256:sha256(canonical(E1_RULE)),books,probes,
    passed:books.every(b=>b.passed)&&probes.filter(p=>p.passed).length>=E1_RULE.probe_sources};
}
