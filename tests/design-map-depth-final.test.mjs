import test from 'node:test';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {writeJSON} from '../docs/research/design-map-depth/library.mjs';
import {privacyCheck} from '../docs/research/design-map-depth/privacy.mjs';
import assert from 'node:assert/strict';
import { sha256 } from '../docs/research/design-map-depth/extract.mjs';
import { replaceOne,assertReplacement,assertLocatedHeadings,vectorSubset,FINAL_RULE } from '../docs/research/design-map-depth/final-substitution.mjs';
import { completionGate,verifyFinalPublic,verifySnapshotValidation } from '../docs/research/design-map-depth/final-substitution-verify.mjs';
import {validationRecord} from '../ops/design_map.mjs';
import { verifyPublic } from '../docs/research/design-map-depth/verify.mjs';
const roster=Array.from({length:10},(_,i)=>({source_id:'source'+i,cohort:i<7?'recent':'classic'}));
test('single replacement preserves all nine slots and inherits the original era',()=>{
  const s={source_id:'next',replaces:'source0',era:'recent'},next=replaceOne(roster,s);
  assert.deepEqual(next[0],{source_id:'next',cohort:'recent'});
  for(let i=1;i<10;i++)assert.equal(next[i],roster[i]);
  for(const override of [{era:'classic'},{source_id:'source1'},{replaces:'absent'}])assert.throws(()=>replaceOne(roster,{...s,...override}));
});
test('last replacement cannot use clean quota to waive remaining source flags or fidelity',()=>{
  const source={source_id:'next'},e1={passed:true,books:[{source_id:'next',passed:true}]};
  const result={passed:true,block:{failures:[]},character:{coverage:1}};
  assert.doesNotThrow(()=>assertReplacement(result,e1,source));
  assert.throws(()=>assertReplacement({...result,block:{failures:[{}]}},e1,source));
  assert.throws(()=>assertReplacement({...result,character:{coverage:0.999}},e1,source));
  assert.throws(()=>assertReplacement({...result,passed:false},e1,source));
  assert.throws(()=>assertReplacement(result,{...e1,passed:false},source));
  assert.equal(FINAL_RULE.repair_proposals,0);assert.equal(FINAL_RULE.prior_proposals,600);
});
function vectors() {
  const bytes=Buffer.from(new Float32Array([1,2,3,4,5,6]).buffer);
  return {bytes,meta:{version:2,dimension:2,codes:['A','B','C'],byte_length:bytes.length,checksum:sha256(bytes)}};
}
test('snapshot keeps exact vector rows in selected-card order without an anchor filter',()=>{
  const {bytes,meta}=vectors();
  const subset=vectorSubset([{code:'C',anchor:false},{code:'A',anchor:false}],meta,bytes);
  assert.ok(subset.equals(Buffer.concat([bytes.subarray(16,24),bytes.subarray(0,8)])));
  assert.ok(bytes.equals(Buffer.from(new Float32Array([1,2,3,4,5,6]).buffer)));
});
test('snapshot rejects absent vectors, duplicate cards, duplicate vector IDs and corrupt or truncated bytes',()=>{
  const {bytes,meta}=vectors();
  assert.throws(()=>vectorSubset([{code:'missing'}],meta,bytes));
  assert.throws(()=>vectorSubset([{code:'A'},{code:'A'}],meta,bytes));
  assert.throws(()=>vectorSubset([{code:'A'}],{...meta,codes:['A','A','C']},bytes));
  assert.throws(()=>vectorSubset([{code:'A'}],meta,bytes.subarray(4)));
  const corrupt=Buffer.from(bytes);corrupt[0]^=1;assert.throws(()=>vectorSubset([{code:'A'}],meta,corrupt));
  assert.throws(()=>vectorSubset([{code:'A'}],{...meta,dimension:3},bytes));
});
test('explicit baseline exception never bypasses E1 or the snapshot and never claims suite-green',()=>{
  const state={feasible:true,snapshot:true,baselinePending:true};
  assert.throws(()=>completionGate(state),/baseline/);
  assert.deepEqual(completionGate({...state,allowPendingBaseline:true}),{verdict:'local-complete-baseline-pending',baseline_pending:true,suite_green:'pending'});
  for(const missing of [{feasible:false},{snapshot:false}])assert.throws(()=>completionGate({...state,...missing,allowPendingBaseline:true}),/incomplete/);
});
function publicFixture() {
  const quotas=[6,6,6,6,6,5,5,7,7,6];
  return {schema_version:2,artifact:'canonical-final-substitution',version:FINAL_RULE.version,freeze_sha256:sha256('freeze'),verdict:'experiment-feasible',baseline_pending:true,
    card_snapshot_pending:false,suite_green:'pending',retained_books:9,retained_probes:2,new_proposals:0,total_proposals:600,
    rates:Array.from({length:12},(_,i)=>({source_id_hash:sha256(String(i)),role:i<10?'study':'probe',quota:quotas[i]??null,need:i<10?quotas[i]*2:4,clean:20,sections:30,heading:[25,30],character:[200,200],block_flags:2,size_exceptions:2})),
    cards:100,probe_citation_hits:0,study_index_sha256:sha256('study'),probe_index_sha256:sha256('probe'),snapshot_sha256:sha256('snapshot'),handoff_sha256:sha256('handoff'),spotcheck_added:10};
}
test('public final export validates quotas and hashes without claiming private or CI verification',()=>{
  assert.equal(verifyPublic(publicFixture()).verdict,'public-verified');
  assert.equal(verifyFinalPublic(publicFixture()).private_evidence,'not checked');
  for(const patch of [{secret:'payload'},{suite_green:'passed'},{baseline_pending:false},{card_snapshot_pending:true},{new_proposals:1},{probe_citation_hits:1},{snapshot_sha256:'bad'},{spotcheck_added:9}])assert.throws(()=>verifyFinalPublic({...publicFixture(),...patch}));
  for(const patch of [{clean:0},{character:[199,200]},{quota:4},{heading:[31,30]},{source_id_hash:'bad'},{private_title:'payload'}]) {
    const p=publicFixture();Object.assign(p.rates[0],patch);assert.throws(()=>verifyFinalPublic(p));
  }
});

test('native navigation earns coverage only from headings carried into canonical units',()=>{
  const input={units:[{type:'heading',heading_id:'carried'},{type:'paragraph',heading_id:'not-heading'}]};
  assert.doesNotThrow(()=>assertLocatedHeadings(input,{heading:{mappings:[{heading_id:'carried'}]}}));
  for(const heading_id of ['absent','not-heading'])assert.throws(()=>assertLocatedHeadings(input,{heading:{mappings:[{heading_id}]}}),/absent/);
});

test('staged privacy selection includes the final replacement and every retained source',()=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'final-source-privacy-')));
  try {
    writeJSON(root,'final-sub/input-freeze.json',{});
    writeJSON(root,'final-sub/manifest.json',{sources:[{source_id:'new',final_replacement:true},{source_id:'old',frozen:true},{source_id:'probe'}]});
    writeJSON(root,'final-sub/identifiers.json',['private edition marker']);
    const texts=['alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu',
      'one two three four five six seven eight nine ten eleven twelve',
      'red blue green yellow orange purple black white gray brown cyan magenta'];
    for(const [i,path] of ['final-sub/input.json','g2/inputs/old/input.json','s2sub/inputs/probe/input.json'].entries())writeJSON(root,path,{extracted:texts[i]});
    for(const text of [...texts,'private edition marker'])assert.equal(privacyCheck(root,[text]).passed,false);
    assert.equal(privacyCheck(root,['counts: 12, verdict: passed']).passed,true);
  } finally {rmSync(root,{recursive:true,force:true});}
});

test('snapshot validation preserves recorded time while rejecting changed content hashes',()=>{
  const entries=[{code:'synthetic',path:'entries/synthetic.md'}],hash=sha256('card bytes');
  const record={...validationRecord(hash,entries),validated_at:'2000-01-01T00:00:00.000Z'};
  assert.doesNotThrow(()=>verifySnapshotValidation(record,hash,entries));
  for(const patch of [{hash:sha256('other')},{entries_hash:sha256('other')},{scanner:sha256('other')},{validated_at:'invalid'}])assert.throws(()=>verifySnapshotValidation({...record,...patch},hash,entries));
});
