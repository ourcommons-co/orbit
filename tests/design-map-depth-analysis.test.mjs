import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, writeFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnExited } from './helpers/child-status.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { exactMcNemar, pilotRule, paired, python, validateReview, validateAdjudications, verifyS4Public, verifyS4, verifyS4Memo } from '../docs/research/design-map-depth/analyze.mjs';
import { reviewSelection } from '../docs/research/design-map-depth/packet.mjs';
import { JUDGE_SCHEMA } from '../docs/research/design-map-depth/judge.mjs';
import { canonical, sha256 } from '../docs/research/design-map-depth/extract.mjs';
import { hash } from '../docs/research/design-map-depth/run.mjs';
import { writeJSON, sealFiles } from '../docs/research/design-map-depth/library.mjs';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/design-map-depth/analysis.json',import.meta.url)));
for(const {name,verdict,...input} of fixture.cases)test('registered pilot rule: '+name,()=>assert.equal(pilotRule(input),verdict));
test('exact paired test uses all binary losses; strict wrong losses remain separate',()=>{
  assert.equal(exactMcNemar(6,0),.03125);assert.equal(exactMcNemar(0,0),1);
  assert.equal(exactMcNemar(2,5),exactMcNemar(5,2));
  const p=paired([...Array.from({length:7},()=>['partly','correct']),...Array.from({length:3},()=>['correct','partly'])]);
  assert.equal(p.losses,3);assert.equal(p.wrong_losses,0);assert.equal(p.net,4);assert.equal(p.p,exactMcNemar(7,3));
  assert.equal(pilotRule(p),'continue');assert.throws(()=>paired([['correct','unknown']]));
  assert.equal(paired([]).difference,null);
});
test('exact power reference and the smallest feasible n are reproduced by isolated Python',()=>{
  const result=python({mode:'power',n:170,gain:.15,loss:.05});assert.ok(Math.abs(result.power-.8061024399497931)<1e-12);
  const s=python({mode:'sizing',gains:6,losses:6,n:60});
  assert.ok(s.primary.n<=200);assert.ok(s.primary.power>=.8);
  assert.ok(python({mode:'power',n:s.primary.n-1,gain:s.primary.gain_probability,loss:s.primary.loss_probability}).power<.8);
  assert.equal(s.sensitivity.length,9);assert.ok(s.discordance_interval[0]<.2&&s.discordance_interval[1]>.2);
  const r=spawnExited('python3',['-I','docs/research/design-map-depth/power.py'],{input:canonical({mode:'sizing',gains:4,losses:0,n:59}),encoding:'utf8',env:withoutOrbitEnv()});assert.equal(r.status,1);
});
test('100,000 registered hash draws are retained, reproducible, and sensitive to drift',t=>{
  const root=mkdtempSync(join(tmpdir(),'orbit-s4-draws-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  const frames={test:{question_frame:['a','b'],differences:[1,0],clusters:['one','two'],source_frame:['one','two']},degenerate:{question_frame:['a','b'],differences:[0,0],clusters:['one','two'],source_frame:['one','two']}};
  const request={mode:'bootstrap',frames,draw_directory:root},a=python(request),b=python(request);assert.deepEqual(a,b);
  assert.deepEqual(a.intervals.test.paired,{lower:0,upper:1,degenerate:false,empty_replicates:0});assert.equal(a.intervals.degenerate.paired.degenerate,true);
  const bytes=readFileSync(join(root,'2.u8'));assert.equal(bytes.length,200000);
  for(let i=0;i<12;i++)assert.equal(bytes[i],Number(BigInt('0x'+sha256(canonical(['design-map-depth-20261031','pilot','bootstrap',Math.floor(i/2),i%2])))%2n));
  bytes[0]=1-bytes[0];writeFileSync(join(root,'2.u8'),bytes);
  const r=spawnExited('python3',['-I','docs/research/design-map-depth/power.py'],{input:canonical(request),encoding:'utf8',env:withoutOrbitEnv()});assert.equal(r.status,1);assert.match(r.stderr,/changed draw evidence/);
});

function reviewFixture() {
  const questions=Array.from({length:4},(_,i)=>({qid:'synthetic-'+i,era:i%2?'classic':'recent',tag:i%2?'card-sufficient':'section-only'}));
  const mapping=questions.flatMap(q=>[1,2,3].map(arm=>({qid:q.qid,arm,role:'study',id:q.qid+'-'+arm,blind_id:hash([q.qid,arm])})));
  const judgments=mapping.map(m=>({id:m.blind_id,label:m.qid==='synthetic-0'&&m.arm===2?'partly':'correct',rationale:'Synthetic assessment.',facts:[{id:'F1',status:'present',rationale:'Synthetic fact.'}],unsupported_claims:[],suspected_unblinding:false}));
  const selected=reviewSelection(mapping,questions,judgments).selected;
  const packet={judge:{family:'Beam'},reviewer:{family:'GPT',model:'gpt-6.1-sol',effort:'high',fresh_session:true,max_turns:4},targets:selected.map(id=>({id,facts:[{id:'F1'}]}))};
  const schema={type:'object',additionalProperties:false,required:['judgments'],properties:{judgments:{type:'array',items:{...JUDGE_SCHEMA,required:['id',...JUDGE_SCHEMA.required],properties:{id:{type:'string'},...JUDGE_SCHEMA.properties}}}}};
  const size=Math.ceil(selected.length/4),chunks=Array.from({length:Math.ceil(selected.length/size)},(_,i)=>selected.slice(i*size,(i+1)*size));
  const routing={version:1,delegated_by:'synthetic supervisor',schema_sha256:hash(schema),script_sha256:hash('synthetic script'),packet_sha256:hash(packet),reviewer:{family:'GPT',model:'gpt-6.1-sol',effort:'high',fresh_session:true,tools:false,memories:false},chunks};
  const returns=chunks.map((ids,i)=>({packet_sha256:routing.packet_sha256,delegation_reference:'review/s3-independent-routing.json',reviewer:routing.reviewer,session_id:'review-'+i,judgments:ids.map(id=>judgments.find(j=>j.id===id))}));
  return {packet,mapping,questions,judgments,routing,returns};
}
test('delegated review covers every discordant pair and all ten seeded targets',()=>{
  const f=reviewFixture(),r=validateReview(f);assert.equal(r.selection.ten.length,10);assert.equal(r.selection.discordant.length,2);assert.equal(r.disagreements.length,0);
  for(const mutation of [f=>f.packet.targets.pop(),f=>f.returns[0].judgments.pop(),f=>f.routing.chunks[0].reverse(),f=>f.returns[0].judgments[0].label='unknown',f=>f.packet.reviewer.family='Beam',f=>f.usedSessions=['review-0'],f=>f.returns[0].packet_sha256=hash('wrong packet')]){const bad=structuredClone(f);mutation(bad);assert.throws(()=>validateReview(bad));}
});
test('three independent disagreements cannot be hidden by adjudication',()=>{
  const f=reviewFixture(),ids=reviewSelection(f.mapping,f.questions,f.judgments).ten.slice(0,3);
  // Independent objects: changing the reviewer must never change machine labels.
  f.returns=structuredClone(f.returns);for(const j of f.returns.flatMap(r=>r.judgments))if(ids.includes(j.id))j.label=j.label==='correct'?'partly':'correct';
  const r=validateReview(f);assert.equal(r.disagreements.length,3);assert.equal(pilotRule({gains:8,losses:0,wrong_losses:0,review_disagreements:r.disagreements.length}),'inconclusive');
});
test('adjudications require every signed target and preserve both original hashes',()=>{
  const f=reviewFixture(),r={...validateReview(f),routing:f.routing};
  const signed={version:1,stage:'S4',packet_sha256:f.routing.packet_sha256,delegation_sha256:hash(f.routing),independent_freeze_sha256:hash(f.returns),supervisor:{session_id:'parent',role:'S4 supervising analysis session'},adjudications:r.judgments.map(j=>({id:j.id,machine_sha256:hash(f.judgments.find(m=>m.id===j.id)),review_sha256:hash(j),decision:'accept-independent',reason:'Synthetic reconciliation.'}))};
  const record={...signed,signature_sha256:hash(signed)};assert.equal(validateAdjudications(record,r,f.judgments).length,r.judgments.length);
  for(const change of [v=>v.adjudications.pop(),v=>v.adjudications[0].review_sha256=hash('drift'),v=>v.adjudications[0].decision='invent-label',v=>v.adjudications[0].reason='']){const bad=structuredClone(record);change(bad);const {signature_sha256,...rest}=bad;bad.signature_sha256=hash(rest);assert.throws(()=>validateAdjudications(bad,r,f.judgments));}
});
test('source, index, and review drift fail the real private verifier before inference',t=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'orbit-s4-seal-')));t.after(()=>rmSync(root,{recursive:true,force:true}));
  const paths=['source.json','index.json','review.json'];for(const p of paths)writeJSON(root,p,{synthetic:true});writeJSON(root,'pilot/s4/freeze.json',sealFiles(root,paths));
  for(const p of paths){const original=readFileSync(join(root,p));writeFileSync(join(root,p),'{}');assert.throws(()=>verifyS4(root,{},{}),/sealed bytes changed/);writeFileSync(join(root,p),original);}
});
test('public exports replay arithmetic, enforce an allowlist, and keep S5 gated',()=>{
  const p=JSON.parse(readFileSync(new URL('../docs/research/design-map-depth/public/pilot.json',import.meta.url))),s=JSON.parse(readFileSync(new URL('../docs/research/design-map-depth/public/sizing.json',import.meta.url)));
  assert.equal(verifyS4Public(p,s).private_evidence,'not checked');assert.equal(p.next_stage.live_confirmation_authorized,false);
  for(const change of [v=>v.private_question='forbidden',v=>v.tables.adjudicated[0].paired.gains++,v=>v.tables.machine[0].arms[0].labels.correct++,v=>v.tables.machine[0].retrieval_coverage.required++,v=>v.review.seeded_disagreements=3,v=>v.next_stage.live_confirmation_authorized=true,v=>v.tables.machine.pop(),v=>v.bootstrap.replicates=1000]){const bad=structuredClone(p);change(bad);assert.throws(()=>verifyS4Public(bad,s));}
  const zero=structuredClone(p);
  for(const tables of Object.values(zero.tables))for(const t of tables){const c=t.retrieval_coverage;c.supported=0;c.absent=c.required;c.unresolved=0;c.contradicted=0;c.fraction=c.required?0:null;c.all_required_supported=0;}
  // Descriptive coverage alone cannot change the continuation rule.
  assert.equal(verifyS4Public(zero,{...s,pilot_sha256:hash(zero)}).pilot_verdict,p.verdict);
});
test('memo verification binds the verdict, paired counts and required-fact denominators',()=>{
  const p=JSON.parse(readFileSync(new URL('../docs/research/design-map-depth/public/pilot.json',import.meta.url)));
  const text=readFileSync(new URL('../docs/research/design-map-depth.md',import.meta.url),'utf8');assert.equal(verifyS4Memo(p,text).memo,'verified');
  assert.throws(()=>verifyS4Memo(p,text.replace('**Verdict: inconclusive.**','**Verdict: continue.**')));
  assert.throws(()=>verifyS4Memo(p,text.replace('| Adjudicated | 52 |','| Adjudicated | 60 |')));
});
test('sizing replay tolerates platform rounding only in calculated power, preserving discrete decisions',async()=>{
  const {verifySizingReplay}=await import('../docs/research/design-map-depth/analyze.mjs');
  const saved={n:170,p:.25,power:.8061024399497931,power_at_200:.94};
  assert.doesNotThrow(()=>verifySizingReplay(saved,{...saved,power:.8061024399497934}));
  for(const delta of [{power:saved.power+1e-8},{n:171},{p:.25+1e-15},{power:null},{power:NaN},{extra:true}])assert.throws(()=>verifySizingReplay(saved,{...saved,...delta}));
});
