import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, verifyIndex, disjointIndexes, retrieveSections } from '../docs/research/design-map-depth/section-index.mjs';
import { JEV_SNAPSHOT } from '../ops/design_map_jev.mjs';
import { canonical, sha256 } from '../docs/research/design-map-depth/extract.mjs';
const vector=Array.from({length:768},(_,i)=>i===0?1:0);
const fixture=(role='study')=>{
  const sections=['queue retry budget durable','transaction isolation journal rollback'].map((payload,i)=>({
    section_id:`${role}/ch01/s0${i}`,source_id:role,role,kind:'canonical-section',payload,original_sha256:sha256(role)}));
  const embeddings=sections.map(()=>({vector,tokens:4,covered_tokens:4,windows:1}));
  return {sections,embeddings,index:buildIndex(sections,embeddings,{role,pin:{synthetic:true}})};
};
test('complete payloads and vector linkage verify; roles and original hashes are disjoint',()=>{
  const a=fixture(),b=fixture('probe');assert.equal(verifyIndex(a.index,a.sections),true);assert.equal(disjointIndexes(a.index,b.index),true);
  const bad=structuredClone(a.index);bad.rows[0].payload+=' changed';assert.throws(()=>verifyIndex(bad,a.sections),/drift/);
  b.index.rows[0].source_sha256=a.index.rows[0].source_sha256;assert.throws(()=>disjointIndexes(a.index,b.index),/contamination/);
});
test('questions, wrong roles, duplicated IDs and truncated embedding coverage cannot be indexed',()=>{
  const {sections,embeddings}=fixture();
  for(const s of [[{...sections[0],question:'secret'},sections[1]],[sections[0],sections[0]],[{...sections[0],role:'probe'},sections[1]]])
    assert.throws(()=>buildIndex(s,embeddings,{role:'study'}));
  assert.throws(()=>buildIndex(sections,[{...embeddings[0],covered_tokens:3},embeddings[1]],{role:'study'}),/vector/);
});
test('adapter sends only opaque keywords, preserves query and returns two whole payloads',async()=>{
  const {index}=fixture();const sent=[];
  const out=await retrieveSections(index,{query:'queue retry?',vector,privacy:()=>true,transport:async request=>{
    sent.push(request);assert.deepEqual(Object.keys(request.state.candidate).sort(),['id','keywords']);
    return {model:JEV_SNAPSHOT,answers:{relevant:{type:'noul',noul:0.8}}};}});
  assert.equal(out.length,2);assert.equal(sent.length,2);assert.ok(sent.every(x=>x.state.query==='queue retry?'));
  assert.deepEqual(new Set(out.map(r=>r.payload)),new Set(index.rows.map(r=>r.payload)));
});
test('entry point refuses raw section descriptors, privacy failures and fallback/unscored results',async()=>{
  const {index}=fixture();const opts={query:'retry',vector,privacy:()=>true,transport:async()=>({model:'fallback'})};
  await assert.rejects(retrieveSections(index,opts));
  await assert.rejects(retrieveSections(index,{...opts,privacy:()=>false}),/unsafe/);
  const bad=structuredClone(index);bad.rows[0].descriptor.body='raw source';
  bad.rows[0].descriptor_sha256=sha256(canonical(bad.rows[0].descriptor));
  const {sha256:_,...value}=bad;bad.sha256=sha256(canonical(value));
  await assert.rejects(retrieveSections(bad,opts),/unsafe/);
});

import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
test('offline encoder windows cover a long section exactly once with prefix/special-token budget',()=>{
  const script=fileURLToPath(new URL('../docs/research/design-map-depth/section-encode.py',import.meta.url));
  const code=`import runpy,sys,json
m=runpy.run_path(sys.argv[1]);tokens=list(range(1200));rows=m['token_windows'](tokens,[3,4],1,2)
assert [x for r in rows for x in r['ids'][3:-1]]==tokens
assert all(len(r['ids'])<=512 for r in rows)
assert [(r['start'],r['end']) for r in rows]==[(0,508),(508,1016),(1016,1200)]
print(len(rows))`;
  assert.equal(execFileSync('python3',['-I','-B','-c',code,script],{encoding:'utf8'}).trim(),'3');
});

test('inherited nullable identifiers and object-property words cannot corrupt postings',()=>{
  const {sections,embeddings}=fixture();sections[0].payload='constructor constructor durable';
  embeddings[0]={...embeddings[0],tokens:3,covered_tokens:3};
  const index=buildIndex(sections,embeddings,{role:'study',identifiers:[null,'Synthetic identity'],pin:{synthetic:true}});
  assert.equal(index.rows[0].terms.constructor,2);assert.equal(index.df.constructor,1);
  assert.equal(verifyIndex(index,sections),true);
});
