import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, realpathSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { LIMITS, digest, stageRank, allocateFresh, allowance, dailyCapacity, decisions, validateIsolation } from '../docs/research/design-map-depth/confirmation.mjs';
import { writeJSON, sealFiles } from '../docs/research/design-map-depth/library.mjs';
import { sha256 } from '../docs/research/design-map-depth/extract.mjs';
import { validateS5Checkpoint, verifyS5Checkpoint, authorCounts } from '../docs/research/design-map-depth/confirmation-checkpoint.mjs';

function fixture() {
  const books=Array.from({length:10},(_,i)=>({source_id:'book-'+i,cohort:i<7?'recent':'classic',section_ids:Array.from({length:12},(_,j)=>`book-${i}/section-${j}`)}));
  const inventory=books.flatMap(b=>b.section_ids.map((section_id,i)=>({section_id,source_id:b.source_id,clean:true,role:'study',spans:[{start:i*100,end:i*100+50}],token_count:100})));
  return {books,inventory};
}
test('fresh allocation preserves fixed n, era balance and caps without an inherited length filter',()=>{
  const {books,inventory}=fixture(),a=allocateFresh(books,inventory,[],78);
  assert.equal(a.feasible,true);assert.equal(a.slots.length,78);
  assert.deepEqual(a.allocations.map(x=>x.quota),[8,8,8,7,7,7,7,9,9,8]);
  assert.equal(a.slots.filter(s=>s.era==='recent').length,52);
  assert.deepEqual(allocateFresh(books,[...inventory].reverse(),[],78),a);
  assert.notDeepEqual(stageRank(inventory,'sample'),stageRank(inventory,'order'));
});
test('prior attempt identities and overlapping spans are excluded; lack of material cannot reduce n',()=>{
  const {books,inventory}=fixture(),first=inventory[0],used=[{...first,section_id:'previous',spans:[{start:25,end:125}]}];
  const a=allocateFresh(books,inventory,used,78);
  assert.ok(!a.frames[0].candidates.some(x=>['book-0/section-0','book-0/section-1'].includes(x.section_id)));
  const short=allocateFresh(books,inventory.filter(x=>x.source_id!=='book-0'||x.spans[0].start<200),[],78);
  assert.equal(short.feasible,false);assert.equal(short.slots.length,78);
  assert.throws(()=>allocateFresh(books,[...inventory,first],[],78),/duplicate/);
  assert.throws(()=>allocateFresh(books,inventory,[],201),/fixed n/);
});
test('attempt 172 is refused and eight rejected author drafts make the fixed quota unfillable',()=>{
  assert.deepEqual(allowance('answer',170,155),{target:156,cap:171});
  assert.throws(()=>allowance('answer',171,156),/ceiling/);
  assert.throws(()=>allowance('judge',171,155),/fill fixed quota/);
  assert.deepEqual(allowance('author',7,0),{target:78,cap:85});
  assert.throws(()=>allowance('author',8,0),/fill fixed quota/);
  assert.equal(LIMITS.timeout_ms,180000);assert.equal(LIMITS.reported_usd,40);
});
test('daily reserve counts cached tokens, deduplicates sessions and fails on missing usage',()=>{
  const now=Date.parse('2026-01-01T12:00:00Z'),r={started:'2026-01-01T11:00:00Z',session_id:'session',usage:{tokens:{input:20,cache_read:30,output:40}}};
  const options={now,inputReserve:100,outputReserve:131072};
  assert.equal(dailyCapacity([r,r],options).recorded_input_including_cache,50);
  assert.equal(dailyCapacity([r,r],options).recorded_output,40);
  assert.throws(()=>dailyCapacity([{...r,usage:null}],options),/usage unknown/);
  assert.throws(()=>dailyCapacity([{...r,usage:{tokens:{input:0,cache_read:0,output:900000}}}],options),/reserve exhausted/);
  assert.equal(dailyCapacity([{...r,started:'2025-12-31T11:00:00Z',usage:null}],options).recorded_output,0);
});
test('parent review binds the draft and cannot accept unsupported or reused procedures',t=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'orbit-s5-review-')));t.after(()=>rmSync(root,{recursive:true,force:true}));
  const draft_path='confirmation/s5/authoring/attempt-1-draft.json',bytes='{"synthetic":true}\n';
  writeJSON(root,draft_path,{synthetic:true});
  const ledger=[{attempt:1,status:'draft',draft_path}];assert.equal(decisions(root,ledger)[0].decision,'pending');
  const signed={attempt:1,draft_sha256:sha256(bytes),decision:'accepted',reason:'Supported application with a different procedure.',supervisor:'synthetic',source_supported:true,fresh_procedure:true,application:true};
  writeJSON(root,'confirmation/s5/authoring/review-1.json',{...signed,signature_sha256:digest(signed)});
  assert.equal(decisions(root,ledger)[0].decision,'accepted');
  const unqualified={...signed,source_supported:false};writeFileSync(join(root,'confirmation/s5/authoring/review-1.json'),JSON.stringify({...unqualified,signature_sha256:digest(unqualified)}));
  assert.throws(()=>decisions(root,ledger),/unqualified/);
  writeFileSync(join(root,'confirmation/s5/authoring/review-1.json'),JSON.stringify({...signed,signature_sha256:digest(signed)}));
  writeFileSync(join(root,draft_path),'changed');assert.throws(()=>decisions(root,ledger),/binding drift/);
});
test('native session inspection fails closed for tools, extra turns, missing usage and changed scratch',t=>{
  const scratch=mkdtempSync(join(tmpdir(),'orbit-s5-isolation-'));t.after(()=>rmSync(scratch,{recursive:true,force:true}));
  const out={state:'answered',session:'synthetic'},record={usage:{tokens:{input:1,cache_read:0,output:1},models:['Beam-1.0-501B-A23B'],apis:['reflection']},isolation:{inspected:true,malformed:0,tool_requests:0,tool_executions:0,requests:1,assistants:1,compactions:0}};
  validateIsolation(out,record,scratch);
  for(const mutate of [x=>x.isolation.tool_requests++,x=>x.isolation.tool_executions++,x=>x.isolation.requests++,x=>x.isolation.compactions++,x=>x.usage=null]){const bad=structuredClone(record);mutate(bad);assert.throws(()=>validateIsolation(out,bad,scratch));}
  writeFileSync(join(scratch,'unexpected'),'data');assert.throws(()=>validateIsolation(out,record,scratch),/scratch mutation/);
});
test('the authoring CLI cannot claim completed closure',()=>{
  const r=spawnExited('node',['docs/research/design-map-depth/confirmation.mjs','verify','unused','--disposition','completed'],{encoding:'utf8',env:withoutOrbitEnv()});
  assert.equal(r.status,1);assert.match(r.stderr,/unfinished S5 requires --checkpoint/);
});
function checkpointFixture() {
  return {schema_version:1,stage:'S5',phase:'authoring',disposition:'interrupted',complete:false,n:78,s4_verdict:'inconclusive',operator_continuation:true,eligibility:'clean-sections',limits:LIMITS,counts:{attempts:8,accepted:0,rejected:7,failed:1,interrupted:0,pending_review:0,answers:0,judgments:0},reason:'author-allowance-unfillable',resources:{active_seconds:100,reported_usd:null,known_reported_usd:0,unknown_cost_calls:8,input_tokens:100,cached_input_tokens:20,output_tokens:100,unknown_usage_calls:0},retrieval_coverage:null,checkpoint_sha256:'a'.repeat(64),evidence_sha256:'b'.repeat(64)};
}
test('an unfillable author allowance is an interruption, never completed, stopped or infeasible closure',()=>{
  const r=checkpointFixture(),options={checkpoint:true,disposition:'interrupted'};
  assert.equal(validateS5Checkpoint(r,options).verdict,'checkpoint-verified-not-complete');
  for(const disposition of ['completed','stopped','infeasible','interrupted'])assert.throws(()=>validateS5Checkpoint(r,{disposition}));
  for(const mutate of [x=>x.n=77,x=>x.s4_verdict='continue',x=>x.complete=true,x=>x.retrieval_coverage=0,x=>x.resources.reported_usd=0,x=>x.counts.answers=1,x=>x.reason='infeasible',x=>x.private_question='leak']){const bad=structuredClone(r);mutate(bad);assert.throws(()=>validateS5Checkpoint(bad,options));}
  const fillable=structuredClone(r);fillable.counts.attempts--;fillable.counts.rejected--;fillable.resources.unknown_cost_calls--;assert.throws(()=>validateS5Checkpoint(fillable,options),/still fillable/);
});
test('pending reviews and provider failures remain explicit checkpoint missingness',()=>{
  assert.deepEqual(authorCounts([{status:'draft',decision:'pending'},{status:'draft',decision:'accepted'},{status:'draft',decision:'rejected'},{status:'interrupted',decision:'interrupted'},{status:'failed',decision:'failed'},{status:'rejected',decision:'rejected'}]),{attempts:6,accepted:1,rejected:2,failed:1,interrupted:1,pending_review:1,answers:0,judgments:0});
});
test('sealed private checkpoint mutation fails before incomplete downstream evidence is considered',t=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'orbit-s5-seal-')));t.after(()=>rmSync(root,{recursive:true,force:true}));
  writeJSON(root,'synthetic.json',{source:'synthetic'});const seal=sealFiles(root,['synthetic.json']),r=checkpointFixture();
  const {checkpoint_sha256,evidence_sha256,...record}=r,path='confirmation/s5/checkpoints/001.json';
  writeJSON(root,path,{record,seal});const exported={...record,checkpoint_sha256:sha256(readFileSync(join(root,path))),evidence_sha256:seal.sha256};
  writeFileSync(join(root,'synthetic.json'),'changed');assert.throws(()=>verifyS5Checkpoint(root,exported,{checkpoint:true,disposition:'interrupted'}),/sealed bytes changed/);
});
test('the committed public checkpoint reports an interruption without claiming a confirmation effect',()=>{
  const r=JSON.parse(readFileSync(new URL('../docs/research/design-map-depth/public/confirmation.json',import.meta.url)));
  assert.equal(validateS5Checkpoint(r,{checkpoint:true,disposition:'interrupted'}).verdict,'checkpoint-verified-not-complete');
  assert.equal(r.counts.answers,0);assert.equal(r.counts.judgments,0);assert.equal(r.retrieval_coverage,null);
});
