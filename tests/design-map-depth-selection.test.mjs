import test from 'node:test';
import assert from 'node:assert/strict';
import { canonical,sha256 } from '../docs/research/design-map-depth/extract.mjs';
import { buildIndex,retrieveSections } from '../docs/research/design-map-depth/section-index.mjs';
import { eligibleSectionIndex,exclusionReason,selectUsefulSections,augmentContext } from '../docs/research/design-map-depth/section-selection.mjs';
import { JEV_SNAPSHOT } from '../ops/design_map_jev.mjs';

const vector=Array.from({length:768},(_,i)=>i===0?1:0);
const fixture=()=>{
  const payloads=['src › Index › D\n### D\nDatabase pointers and locators',
    'src › Database indexing\n## Database indexing\nChoose indexes for query workloads',
    'src › Testing asynchronous work\n## Testing asynchronous work\nObserve causal events instead of elapsed clock time'];
  const sections=payloads.map((payload,i)=>({section_id:`source/section-${i}`,source_id:'source',role:'study',kind:'canonical-section',payload,original_sha256:sha256('source')}));
  return buildIndex(sections,sections.map(()=>({vector,tokens:4,covered_tokens:4,windows:1})),{role:'study',pin:{synthetic:true}});
};
const scored=(id,score)=>({section_id:id,score,payload:'src › Guidance\n## Guidance\nA useful procedure.',payload_sha256:sha256('src › Guidance\n## Guidance\nA useful procedure.')});

test('book-index descendants and recognized front/back matter are excluded, substantive headings survive',()=>{
  for(const payload of ['src › Index › D\n### D\nlinks','src › Subject Index\nterms','# Table of Contents\nchapters','src › Acknowledgements\nthanks','src › Praise for A Book\nquotes'])assert.ok(exclusionReason({payload}));
  for(const payload of ['src › Database indexing\n## Database indexing\nDesign advice','src › Index design\n## Index design\nGuidance','src › Appendices\n## Root Cause Review\nUseful checklist','src › Guidance\n## Guidance\nConsult the index for details.','src › Useful chapter\nAdvice before a later heading.\n## References\nCitations'])assert.equal(exclusionReason({payload}),null);
});
test('a derived index excludes candidates before ranking, recomputes population statistics and preserves frozen bytes',async()=>{
  const original=fixture(),before=canonical(original),derived=eligibleSectionIndex(original);
  assert.equal(canonical(original),before);assert.equal(derived.rows.length,2);assert.equal(derived.df.pointers,undefined);
  assert.equal(derived.average_length,derived.rows.reduce((n,r)=>n+r.length,0)/2);
  assert.equal(derived.selection.parent_sha256,original.sha256);
  assert.deepEqual(derived.rows[0],original.rows[1]);
  const sent=[];
  const results=await retrieveSections(derived,{query:'asynchronous testing',vector,privacy:()=>true,transport:async request=>{
    sent.push(request.state.candidate.id);return {model:JEV_SNAPSHOT,answers:{relevant:{type:'noul',noul:0.8}}};}});
  assert.equal(sent.length,2);assert.ok(!sent.includes(original.rows[0].descriptor.id));
  assert.equal(selectUsefulSections(results).status,'matched');
  assert.ok(augmentContext('cards',selectUsefulSections(results)).includes('Testing asynchronous work'));
});
test('no useful match preserves exactly the original card context; one useful match is not padded',()=>{
  const none=selectUsefulSections([scored('a',0.07),scored('b',0.21)]);
  assert.equal(none.status,'no-useful-source');assert.equal(augmentContext('cards\n',none),'cards\n');
  assert.equal(selectUsefulSections([]).reason,'no-candidates');
  const one=selectUsefulSections([scored('a',0.5),scored('b',0.499)]);
  assert.deepEqual(one.sections.map(r=>r.section_id),['a']);
  assert.ok(!augmentContext('cards',one).includes('Reference section 2'));
});
test('strong matches survive; ties are deterministic and the selection is capped',()=>{
  const input=[scored('z',0.9),scored('b',0.9),scored('a',0.9)],before=canonical(input);
  assert.deepEqual(selectUsefulSections(input).sections.map(r=>r.section_id),['a','b']);
  assert.equal(canonical(input),before);
});
test('invalid evidence and policies fail rather than being mislabeled as no useful match',()=>{
  for(const score of [null,NaN,-0.1,1.1])assert.throws(()=>selectUsefulSections([scored('a',score)]));
  assert.throws(()=>selectUsefulSections([scored('a',0.9),scored('a',0.8)]));
  assert.throws(()=>selectUsefulSections([{...scored('a',0.9),payload:'changed'}]));
  const payload='src › Index\nTerms';assert.throws(()=>selectUsefulSections([{section_id:'a',score:0.9,payload,payload_sha256:sha256(payload)}]),/ineligible/);
  for(const minimumScore of [-1,2,NaN])assert.throws(()=>selectUsefulSections([],{minimumScore}));
  const bad=fixture();bad.rows[0].payload='changed';assert.throws(()=>eligibleSectionIndex(bad),/drift/);
});
