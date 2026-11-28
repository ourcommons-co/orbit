import test from 'node:test';
import assert from 'node:assert/strict';
import {select,overlap,prescreen} from '../docs/research/design-map-depth/sample.mjs';
import {validateDraft,headroomAllowed,promptFor} from '../docs/research/design-map-depth/author.mjs';
function fixture(){
  const books=Array.from({length:10},(_,i)=>({source_id:`book${i}`,cohort:i<7?'recent':'classic'}));
  const probes=[{source_id:'probe0'},{source_id:'probe1'}],inventory=[];
  for(const s of [...books,...probes]){s.section_ids=[];for(let i=0;i<12;i++){const section_id=s.source_id+'/'+i;s.section_ids.push(section_id);inventory.push({source_id:s.source_id,section_id,role:s.source_id.startsWith('book')?'study':'probe',clean:true,spans:[{start:i*10,end:i*10+10}]});}}
  return {handoff:{books,probes},inventory};
}
test('RA1 pre-screen preserves seed order and requires eligible type plus 800 body tokens',()=>{
  const rows=[{section_id:'c',section_type:'concept',body_tokens:800},
    {section_id:'a',section_type:'example',body_tokens:799,token_count:810},
    {section_id:'b',section_type:'other',body_tokens:900},
    {section_id:'d',section_type:'other',body_tokens:1},
    {section_id:'e',section_type:'procedure',body_tokens:801},
    {section_id:'f',section_type:'checklist',body_tokens:800}];
  const before=structuredClone(rows),result=prescreen(rows);
  assert.deepEqual(rows,before);assert.deepEqual(result.map(x=>x.section_id),rows.map(x=>x.section_id));
  assert.deepEqual(result.map(x=>x.eligible),[true,false,false,false,true,true]);
  assert.deepEqual(result[3].reasons,['ineligible-section-type','fewer-than-800-body-tokens']);
  assert.deepEqual(result,prescreen(rows));
  for(const body_tokens of [undefined,NaN,-1,800.5,'800'])assert.throws(()=>prescreen([{section_type:'concept',body_tokens}]),/body token/);
});
test('identical canonical frame and seed preserve 40/20 and 5/5 pilot allocation',()=>{
  const {handoff,inventory}=fixture(),a=select(handoff,inventory),b=select(handoff,[...inventory].reverse());
  assert.deepEqual(a,b);assert.equal(a.selected.length,70);assert.equal(a.selected.filter(x=>x.era==='recent').length,40);assert.equal(a.selected.filter(x=>x.era==='classic').length,20);
  for(const s of handoff.books)assert.ok(a.selected.filter(x=>x.source_id===s.source_id).length<=8);
  assert.deepEqual(a.selected.slice(60).map(x=>x.source_id),Array.from({length:5},()=>['probe0','probe1']).flat());
  assert.equal(a.reserves.length,74);
});
test('duplicate sections, mixed roles, missing clean evidence and quota changes fail',()=>{
  for(const mutate of [f=>f.inventory.push(f.inventory[0]),f=>f.inventory[0].role='probe',f=>f.inventory[0].clean=false,f=>f.handoff.books[0].cohort='future',f=>f.handoff.probes[0].source_id='book0']){
    const f=fixture();mutate(f);assert.throws(()=>select(f.handoff,f.inventory));
  }
});
test('overlapping source spans are explicitly skipped and never used twice',()=>{
  const f=fixture();f.inventory[1].spans=f.inventory[0].spans;const s=select(f.handoff,f.inventory);
  assert.equal(s.skipped.length,1);assert.equal(s.skipped[0].reason,'overlapping-source-span');
  for(const a of s.selected)for(const b of s.selected)if(a!==b)assert.equal(overlap(a,b),false);
  assert.equal(overlap({source_id:'a',spans:[{start:2,end:2}]},{source_id:'a',spans:[{start:1,end:3}]}),false);
});
test('unknown or exhausted provider headroom refuses a call despite zero exit status',()=>{
  const h={provider:'claude',block:[],readings:{claude:{windows:[{pct:92}]}}};assert.doesNotThrow(()=>headroomAllowed(h,'claude'));
  for(const bad of [{...h,provider:'codex'},{...h,block:[{}]},{...h,readings:{}},{...h,readings:{claude:{windows:[{pct:100}]}}}])assert.throws(()=>headroomAllowed(bad,'claude'));
});
test('section-only author prompt and exact support validation reject invented evidence',()=>{
  const body='Check the lease. Reconcile the transaction before retry.';
  const draft={status:'draft',scenario:'A job times out after submitting a charge.',decision_request:'How should recovery proceed?',key:'Reconcile before retry.',acceptable_alternatives:[],difficulty:2,procedure_type:'recovery',facts:[{proposition:'Check lease',kind:'prerequisite',required:true,support_quote:'Check the lease.',acceptable_equivalents:[]},{proposition:'Reconcile',kind:'step',required:true,support_quote:'Reconcile the transaction before retry.',acceptable_equivalents:[]}]};
  assert.equal(validateDraft(draft,body),draft);assert.ok(promptFor(body).endsWith(body));assert.ok(!promptFor(body).includes('arm 3'));
  const bad=structuredClone(draft);bad.facts[0].support_quote='invented';assert.throws(()=>validateDraft(bad,body));
  assert.throws(()=>validateDraft({...draft,scenario:'a'.repeat(2001)},body));
});
import {validateQuestions,validateCalibration,validateAnnotation,validatePublic} from '../docs/research/design-map-depth/freeze.mjs';
import {canonical,sha256} from '../docs/research/design-map-depth/extract.mjs';
import {sealFiles,verifySeal,writePrivate} from '../docs/research/design-map-depth/library.mjs';
import {mkdtempSync,rmSync,writeFileSync,realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
function questionsFixture(){
  const f=fixture();for(const r of f.inventory)r.file_sha256=sha256(r.section_id);
  const selection=select(f.handoff,f.inventory),body='First verify. Then commit.';
  const questions=selection.selected.map((s,i)=>({schema_version:2,qid:s.qid,stage:'pilot',source_id:s.source_id,section_ids:[s.section_id],section_sha256:s.file_sha256,era:s.era,domains:['testing'],difficulty:2,procedure_type:'recovery',scenario:'A worker is interrupted.',decision_request:'How should it finish safely?',key:'Verify before commit.',acceptable_alternatives:[],facts:[{fact_id:'f1',proposition:'Verify',kind:'prerequisite',required:true,support:{section_id:s.section_id,section_sha256:s.file_sha256,start:0,end:13,sha256:sha256('First verify.')},acceptable_equivalents:[]},{fact_id:'f2',proposition:'Commit',kind:'step',required:true,support:{section_id:s.section_id,section_sha256:s.file_sha256,start:14,end:26,sha256:sha256('Then commit.')},acceptable_equivalents:[]}],tag:s.role==='probe'?null:'section-only',author:{session_id:'session'+i,provider:'claude',family:'Claude',model:'claude-sonnet-5-5',effort:'high',attempt:i+1,prompt_sha256:sha256('prompt'),output_sha256:sha256('output')},review:{status:'accepted',actor:'independent-annotation-session',reason:'Changed scenario with explicit constraint.'}}));
  // Code-point end is exclusive.
  for(const q of questions)q.facts[1].support.end=[...body].length;
  return {questions,selection,body};
}
test('complete synthetic pilot validates; ninth, duplicate, unsupported, mixed and leaked rows fail',()=>{
  const f=questionsFixture();assert.doesNotThrow(()=>validateQuestions(f.questions,f.selection,{bodyFor:()=>f.body}));
  const cases=[q=>q.push(q[0]),q=>q[1].section_ids=q[0].section_ids,q=>q[0].source_id='probe0',q=>q[0].facts[0].support.sha256=sha256('invented'),q=>q[0].arm='augmented',q=>q[0].tag='maybe',q=>q[1].author.session_id=q[0].author.session_id,q=>q[0].review.status='pending'];
  for(const change of cases){const q=structuredClone(f.questions);change(q);assert.throws(()=>validateQuestions(q,f.selection,{bodyFor:()=>f.body}));}
});
test('freeze verifies exact bytes and refuses mutation after sealing',()=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'depth-freeze-')));
  try{writePrivate(root,'payload.json','{"synthetic":true}\n');const seal=sealFiles(root,['payload.json']);verifySeal(root,seal);writeFileSync(join(root,'payload.json'),'{"synthetic":false}\n');assert.throws(()=>verifySeal(root,seal));}finally{rmSync(root,{recursive:true,force:true});}
});
function calibration(){const labels=['correct','correct','partly','partly','wrong','wrong','unsupported','unsupported'].map((label,i)=>({id:'anchor'+i,label,rationale:'Rubric and source key checked.'}));return {version:1,packet_sha256:sha256('packet'),rubric_sha256:sha256('rubric'),reviewer:{session_id:'review-session',family:'GPT',attestation:'Only packet and rubric reviewed.'},judge_family:'Claude',signed_by:'review-session',signature_sha256:sha256('signature'),raw_output_sha256:sha256('raw'),labels,reconciliation:labels.map(x=>({...x,intended:x.label,agrees:true,disposition:'agreed'})),agreement:8,disagreements:0,verdict:'calibrated',reported_usd:null};}
test('signed separate-family eight-anchor reconciliation is mandatory',()=>{
  assert.doesNotThrow(()=>validateCalibration(calibration()));
  for(const change of [c=>c.signed_by=null,c=>c.reviewer.family='Claude',c=>c.labels.pop(),c=>c.reconciliation[0].intended='wrong',c=>c.disagreements=3,c=>c.private_notes='leak']){const c=calibration();change(c);assert.throws(()=>validateCalibration(c));}
  assert.throws(()=>validateCalibration(calibration(),{authorSessions:['review-session']}));
});
test('annotation requires exhaustive card inventory and per-fact single-card witness',()=>{
  const q={qid:'q1',tag:'section-only',facts:[{fact_id:'f1',required:true},{fact_id:'f2',required:true}]},cards=[{code:'A',sha256:sha256('a')},{code:'B',sha256:sha256('b')}];
  const a={qid:'q1',tag:'section-only',actor:'annotator',inventory_sha256:sha256(canonical(cards.map(c=>[c.code,c.sha256]))),cards:cards.map(c=>({...c,missing_facts:['f2'],assessment:'Provides first step but no required recovery prerequisite.'})),witness:null,reason:'Every card inspected separately.'};
  assert.doesNotThrow(()=>validateAnnotation(q,a,cards));
  for(const change of [a=>a.cards.pop(),a=>a.cards[0].missing_facts=[],a=>a.inventory_sha256=sha256('wrong')]){const b=structuredClone(a);change(b);assert.throws(()=>validateAnnotation(q,b,cards));}
  const b=structuredClone(a);b.tag='card-sufficient';b.cards[0].missing_facts=[];b.witness={code:'A',sha256:cards[0].sha256,facts:[{fact_id:'f1',evidence:'first step'},{fact_id:'f2',evidence:'prerequisite'}]};assert.doesNotThrow(()=>validateAnnotation({...q,tag:b.tag},b,cards));b.witness.facts.pop();assert.throws(()=>validateAnnotation({...q,tag:b.tag},b,cards));
});
import {authorAllowance} from '../docs/research/design-map-depth/author.mjs';
import {validateCheckpointPublic} from '../docs/research/design-map-depth/freeze.mjs';
test('author budget refuses the first call that cannot fill the fixed quota',()=>{
  assert.doesNotThrow(()=>authorAllowance(7,0));
  assert.throws(()=>authorAllowance(8,0),/cannot fill/);
  assert.doesNotThrow(()=>authorAllowance(76,69));
  assert.throws(()=>authorAllowance(77,69),/cannot fill/);
  assert.doesNotThrow(()=>authorAllowance(77,70));
  assert.throws(()=>authorAllowance(78,70));
  assert.throws(()=>authorAllowance(20,12),/cannot fill/);
});
test('incomplete public checkpoint is allowlisted and cannot pass strict completion',()=>{
  const p={schema_version:2,stage:'S2',verdict:'blocked-author-allowance',suite_green:'pending',baseline_status:'provisional',registration_commit:'a'.repeat(40),registration_sha256:sha256('registration'),selection_sha256:sha256('selection'),calibration_sha256:sha256('calibration'),checkpoint_sha256:sha256('checkpoint'),questions_required:60,probes_required:10,selected:70,author_attempts:23,mechanically_accepted:13,failed:9,interrupted:1,review_rejected:1,provisional_drafts:12,recent:12,classic:0,probe_drafts:0,source_counts:[6,6,6,6,6,5,5,7,7,6,5,5].map((quota,i)=>({source_id_hash:sha256('synthetic'+i),role:i<10?'study':'probe',quota,drafts:i===0?6:i===1?5:i===2?1:0})),tagged:0,calibration:{agreement:8,disagreements:0,judge_family:'Claude',reviewer_family:'GPT'},reported_usd:1,unknown_cost_calls:1,freeze_ready:false,supervisor_packet_ready:false};
  assert.equal(validateCheckpointPublic(p).verdict,'public-checkpoint-verified-not-complete');assert.throws(()=>validatePublic(p));
  for(const change of [p=>p.source_title='private',p=>p.source_counts[0].title='private',p=>p.freeze_ready=true,p=>p.suite_green='passed',p=>p.provisional_drafts=70,p=>p.author_attempts=78]){const bad=structuredClone(p);change(bad);assert.throws(()=>validateCheckpointPublic(bad));}
});

import {reallocate,amendedSelection} from '../docs/research/design-map-depth/sample.mjs';
import {amendedAuthorAllowance,amendedCandidate} from '../docs/research/design-map-depth/author.mjs';
import {writeJSON} from '../docs/research/design-map-depth/library.mjs';
test('RA2 reallocates only within era in fixed descending round robin, preserving inputs',()=>{
  const quotas=[6,6,6,6,6,5,7,7,6,5,5,5],retained=[6,5,1,0,0,0,0,0,0,0,0,0],eligible=[24,89,0,11,123,0,53,12,1,29,104,36];
  const rows=quotas.map((quota,i)=>({quota,retained:retained[i],eligible_remaining:eligible[i],era:i>=10?null:[6,7,8].includes(i)?'classic':'recent'}));
  const original=structuredClone(rows),result=reallocate(rows);
  assert.deepEqual(result.map(s=>s.allocation),[8,8,1,8,8,0,10,9,1,7,5,5]);assert.deepEqual(rows,original);
  assert.deepEqual(result,reallocate(rows));
  const ties=[{era:'recent',quota:1,retained:0,eligible_remaining:0},...Array.from({length:2},()=>({era:'recent',quota:1,retained:0,eligible_remaining:4}))];
  assert.deepEqual(reallocate(ties).map(s=>s.allocation),[0,2,1]);
  assert.throws(()=>reallocate([{era:'recent',quota:6,retained:0,eligible_remaining:0}]),/infeasible/);
  assert.throws(()=>reallocate([{era:null,quota:5,retained:0,eligible_remaining:4}]),/probe/);
});
test('RA2 selection retains drafted IDs and original evidence, never crosses eras',()=>{
  const original=select(fixture().handoff,fixture().inventory);
  const retained=[original.selected[0].qid];
  const screens=original.frames.map((f,i)=>({...f,retained:i===0?1:0,eligible_remaining:i===0?0:12,remaining:original.frames[i].ranked.map(section_id=>({section_id,eligible:i!==0}))}));
  const amended=amendedSelection(original,{screens},retained);
  assert.equal(amended.selected.length,70);assert.deepEqual(amended.selected.find(x=>x.qid===retained[0]),original.selected[0]);
  assert.equal(amended.frames[0].quota,1);assert.equal(original.frames[0].quota,6);
  for(const q of amended.selected)assert.equal(q.era,original.selected.find(s=>s.qid===q.qid).era);
  assert.equal(new Set(amended.selected.map(x=>x.section_id)).size,70);
});
test('RA1 observed-yield guard includes original failures and separately rejected drafts',()=>{
  assert.doesNotThrow(()=>amendedAuthorAllowance(23,12,13));
  assert.throws(()=>amendedAuthorAllowance(70,29,29),/observed yield/);
  assert.doesNotThrow(()=>amendedAuthorAllowance(70,30,30));
  assert.throws(()=>amendedAuthorAllowance(70,27,30),/observed yield/);
  assert.throws(()=>amendedAuthorAllowance(168,69,70),/observed yield/);
  assert.doesNotThrow(()=>amendedAuthorAllowance(168,70,71));
  assert.throws(()=>amendedAuthorAllowance(169,70,71));
});
test('RA1 candidate uses untouched eligible seed order and stops globally on source exhaustion',()=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'depth-ra2-')));
  try {
    writeJSON(root,'pilot/ra1/pre-screen.json',{screens:[{source_id:'a',remaining:[{section_id:'thin',eligible:false},{section_id:'first',eligible:true},{section_id:'second',eligible:true}]},{source_id:'b',remaining:[{section_id:'only',eligible:true}]}]});
    const selection={frames:[{source_id:'a'},{source_id:'b'}],selected:[{qid:'q1',source_id:'a',section_id:'thin'},{qid:'q2',source_id:'b',section_id:'only'}],reserves:[{source_id:'a',section_id:'first'},{source_id:'a',section_id:'second'}]};
    assert.equal(amendedCandidate(root,selection,[],new Set(),selection.selected[0]).section_id,'first');
    assert.equal(amendedCandidate(root,selection,[{section_id:'first'}],new Set(),selection.selected[0]).section_id,'second');
    assert.throws(()=>amendedCandidate(root,selection,[{section_id:'only'}],new Set(),selection.selected[0]),/cannot fill/);
  } finally {rmSync(root,{recursive:true,force:true});}
});

import {supervisorTargets} from '../docs/research/design-map-depth/freeze.mjs';
test('supervisor ten-question selection is seeded, stratified and independent of input order',()=>{
  const questions=Array.from({length:60},(_,i)=>({qid:'q'+i,era:i<40?'recent':'classic',tag:i%2?'section-only':'card-sufficient'}));
  const a=supervisorTargets(questions),b=supervisorTargets([...questions].reverse());
  assert.deepEqual(a,b);assert.equal(a.length,10);assert.equal(new Set(a.map(x=>x.qid)).size,10);
  assert.deepEqual(a.slice(0,4).map(x=>[x.era,x.tag]),[['recent','card-sufficient'],['recent','section-only'],['classic','card-sufficient'],['classic','section-only']]);
  assert.equal(supervisorTargets(questions.map(x=>({...x,tag:'section-only'}))).length,10);
  assert.throws(()=>supervisorTargets(questions.slice(0,9)),/ten/);
});
test('RA2 permits only reallocated high quotas and author attempts within amended ceiling',()=>{
  const f=questionsFixture();f.selection.amendment='RA2';
  for(const frame of f.selection.frames)frame.original_quota=frame.quota;
  f.questions[0].author.attempt=168;
  assert.doesNotThrow(()=>validateQuestions(f.questions,f.selection,{bodyFor:()=>f.body}));
  f.questions[0].author.attempt=169;assert.throws(()=>validateQuestions(f.questions,f.selection),/author settings/);
  f.questions[0].author.attempt=78;delete f.selection.amendment;
  assert.throws(()=>validateQuestions(f.questions,f.selection),/author settings/);
});

test('RA2 ninth and tenth require reallocated slots; eleventh remains forbidden',()=>{
  const f=questionsFixture(),base=f.selection;
  const screens=base.frames.map((x,i)=>({...x,retained:0,eligible_remaining:i===0||i===1?0:12,remaining:x.ranked.map(section_id=>({section_id,eligible:i!==0&&i!==1}))}));
  const amended=amendedSelection(base,{screens},[]);
  const questions=amended.selected.map(slot=>{
    const q=structuredClone(f.questions.find(x=>x.qid===slot.qid));
    q.source_id=slot.source_id;q.section_ids=[slot.section_id];q.section_sha256=slot.file_sha256;
    for(const fact of q.facts){fact.support.section_id=slot.section_id;fact.support.section_sha256=slot.file_sha256;}
    return q;
  });
  assert.ok(amended.frames.some(x=>x.quota===9));
  assert.doesNotThrow(()=>validateQuestions(questions,amended,{bodyFor:()=>f.body}));
  const same=structuredClone(amended);for(const x of same.frames)x.original_quota=x.quota;
  assert.throws(()=>validateQuestions(questions,same),/source quota/);
  const high=amended.frames.find(x=>x.quota===9),donor=amended.frames.find(x=>x.source_id!==high.source_id&&x.quota>2&&x.role==='study');
  const changed=structuredClone(amended),qs=structuredClone(questions);
  for(const q of qs.filter(x=>x.source_id===donor.source_id).slice(0,2)){
    const row=changed.reserves.find(x=>x.source_id===high.source_id&&!qs.some(q=>q.section_ids[0]===x.section_id));
    q.source_id=row.source_id;q.section_ids=[row.section_id];q.section_sha256=row.file_sha256;
    const slot=changed.selected.find(x=>x.qid===q.qid);slot.source_id=row.source_id;
    for(const fact of q.facts){fact.support.section_id=row.section_id;fact.support.section_sha256=row.file_sha256;}
  }
  changed.frames.find(x=>x.source_id===high.source_id).quota+=2;
  changed.frames.find(x=>x.source_id===donor.source_id).quota-=2;
  assert.throws(()=>validateQuestions(qs,changed),/source quota/);
  changed.amendment='RA3';
  assert.doesNotThrow(()=>validateQuestions(qs,changed));
});

import {inventoryFromAssignments} from '../docs/research/design-map-depth/freeze.mjs';
test('annotation inventory uses sealed source assignments and rejects omitted or mixed cards',()=>{
  const entries=[{code:'a',path:'a.md',citations:[{book:'historical alias'}]},{code:'b',path:'b.md'}],assignments=[{source_id:'s1',codes:['a','b']},{source_id:'s2',codes:['b']}];
  const result=inventoryFromAssignments(entries,assignments,['s1','s2'],'map',sha256);
  assert.equal(result.length,3);assert.deepEqual(result.map(x=>x.code),['a','b','b']);
  for(const change of [a=>a[0].codes.pop(),a=>a[0].codes.push('c'),a=>a.pop(),a=>a[0].codes.push('a')]){
    const a=structuredClone(assignments);change(a);
    // Removing b from s1 still leaves the complete global union; source membership is
    // sealed separately. Exercise the cardinality failures with no alternative owner.
    if(a[0]?.codes.length===1&&a.length===2)a[1].codes=[];
    assert.throws(()=>inventoryFromAssignments(entries,a,['s1','s2'],'map',sha256));
  }
});

import {capacitySelection} from '../docs/research/design-map-depth/sample.mjs';
function capacityFixture(){
  const selection=select(fixture().handoff,fixture().inventory);selection.amendment='RA2';
  for(const f of selection.frames)f.original_quota=f.quota;
  const screen={screens:selection.frames.map(f=>({source_id:f.source_id,remaining:f.ranked.map(section_id=>({section_id,eligible:true}))}))};
  return {selection,screen};
}
test('RA3 transfers only missing same-era slots, retains drafts and ranks spare books deterministically',()=>{
  const {selection,screen}=capacityFixture(),before=structuredClone(selection);
  const source=selection.frames[7],slots=selection.selected.filter(s=>s.source_id===source.source_id);
  screen.screens[7].remaining=screen.screens[7].remaining.slice(0,5);
  const result=capacitySelection(selection,screen,[],[]);
  assert.equal(result.transfers.length,2);assert.deepEqual(result.transfers.map(x=>x.to),[9,9]);
  assert.equal(result.selection.frames[7].quota,5);assert.equal(result.selection.frames[8].quota,9);
  assert.deepEqual(selection,before);assert.deepEqual(result,capacitySelection(selection,screen,[],[]));
  assert.equal(result.selection.selected.filter(s=>s.era==='classic').length,20);
  const ledger=[{attempt:1,qid:slots.at(-1).qid,section_id:slots.at(-1).section_id,status:'accepted'}];
  const kept=capacitySelection(selection,screen,ledger,[]);
  assert.equal(kept.selection.selected.find(s=>s.qid===slots.at(-1).qid).source_id,source.source_id);
});
test('RA3 refuses larger shortages, probe shortages and exhausted recipients',()=>{
  for(const mode of ['large','probe','exhausted']){
    const {selection,screen}=capacityFixture();
    if(mode==='large')screen.screens[7].remaining=[];
    if(mode==='probe')screen.screens[10].remaining=[];
    if(mode==='exhausted')for(let i=7;i<10;i++)screen.screens[i].remaining=screen.screens[i].remaining.slice(0,selection.frames[i].quota-(i===7?1:0));
    assert.throws(()=>capacitySelection(selection,screen,[],[]),/RA3/);
  }
});
test('RA3 consumes rejected source sections and never changes probe allocations',()=>{
  const {selection,screen}=capacityFixture();
  const f=selection.frames[7];screen.screens[7].remaining=screen.screens[7].remaining.slice(0,f.quota);
  const ledger=[{attempt:1,qid:selection.selected.find(s=>s.source_id===f.source_id).qid,section_id:screen.screens[7].remaining[0].section_id,status:'accepted'}];
  const result=capacitySelection(selection,screen,ledger,[1]);assert.equal(result.transfers.length,1);
  assert.deepEqual(result.selection.frames.slice(10).map(x=>x.quota),[5,5]);
});
test('RA3 recipients stop at twelve even with spare sections',()=>{
  const {selection,screen}=capacityFixture();
  const a=selection.frames[7],b=selection.frames[8],c=selection.frames[9];
  // Move five unused slots from a to b, preserving the twenty-slot era total.
  for(const slot of selection.selected.filter(s=>s.source_id===a.source_id).slice(0,5)){
    const row=selection.reserves.find(r=>r.source_id===b.source_id&&!selection.selected.some(s=>s.section_id===r.section_id));
    Object.assign(slot,{...row,qid:slot.qid,era:'classic'});
  }
  a.quota-=5;b.quota+=5;
  screen.screens[7].remaining=[];
  screen.screens[9].remaining=screen.screens[9].remaining.slice(0,c.quota);
  assert.equal(b.quota,12);
  assert.throws(()=>capacitySelection(selection,screen,[],[]),/recipient capacity/);
});

test('RA4 transfers exhausted classic capacity across eras in persistent frozen round robin',()=>{
  const {selection,screen}=capacityFixture();
  for(let i=7;i<10;i++)screen.screens[i].remaining=screen.screens[i].remaining.slice(0,selection.frames[i].quota-(i===7?1:0));
  screen.screens.forEach((s,i)=>s.eligible_remaining=i===2?30:i===1?20:12);
  const before=structuredClone(selection),first=capacitySelection(selection,screen,[],[],true);
  assert.deepEqual(first.transfers,[{qid:selection.selected.filter(s=>s.era==='classic')[6].qid,from:8,to:3}]);
  assert.equal(first.selection.selected.filter(s=>s.era==='classic').length,19);
  assert.equal(first.selection.selected.filter(s=>s.era==='recent').length,41);
  assert.deepEqual(selection,before);assert.deepEqual(first,capacitySelection(selection,screen,[],[],true));
  screen.screens[7].remaining.pop();
  const second=capacitySelection(first.selection,screen,[],[],true);
  assert.equal(second.transfers[0].to,2);assert.equal(second.selection.selected.filter(s=>s.era==='classic').length,18);
  assert.deepEqual(second.selection.frames.slice(10).map(x=>x.quota),[5,5]);
});
test('RA4 keeps same-era capacity first and refuses classic below fifteen or impossible sixty',()=>{
  const same=capacityFixture();same.screen.screens[7].remaining=same.screen.screens[7].remaining.slice(0,6);
  const result=capacitySelection(same.selection,same.screen,[],[],true);
  assert.equal(result.selection.selected.filter(s=>s.era==='classic').length,20);
  for(const missing of [5,6]){
    const f=capacityFixture();for(let i=7;i<10;i++)f.screen.screens[i].remaining=f.screen.screens[i].remaining.slice(0,f.selection.frames[i].quota-(i===7?missing:0));
    if(missing===6)assert.throws(()=>capacitySelection(f.selection,f.screen,[],[],true),/classic minimum/);
    else assert.equal(capacitySelection(f.selection,f.screen,[],[],true).selection.selected.filter(s=>s.era==='classic').length,15);
  }
  const f=capacityFixture();f.screen.screens.forEach((s,i)=>s.remaining=s.remaining.slice(0,f.selection.frames[i].quota-(i===7?1:0)));
  assert.throws(()=>capacitySelection(f.selection,f.screen,[],[],true),/sixty infeasible/);
  const probe=capacityFixture();probe.screen.screens[10].remaining=[];
  assert.throws(()=>capacitySelection(probe.selection,probe.screen,[],[],true),/shortfall/);
});
test('RA4 retains accepted classic drafts while consuming rejected candidates',()=>{
  const f=capacityFixture();for(let i=7;i<10;i++)f.screen.screens[i].remaining=f.screen.screens[i].remaining.slice(0,f.selection.frames[i].quota);
  const slots=f.selection.selected.filter(s=>s.source_id===f.selection.frames[7].source_id);
  const ledger=slots.slice(-2).map((s,i)=>({attempt:i+1,qid:s.qid,section_id:s.section_id,status:'accepted'}));
  // Both consumed sections are in the eligible frame; one retained and one rejected.
  f.screen.screens[7].remaining=slots.map(s=>({section_id:s.section_id,eligible:true}));
  const result=capacitySelection(f.selection,f.screen,ledger,[2],true);
  assert.equal(result.transfers.length,1);assert.equal(result.transfers[0].qid,ledger[1].qid);
  assert.equal(result.selection.selected.find(s=>s.qid===ledger[0].qid).era,'classic');
});

test('RA4 final question validation binds changed eras to allocation and keeps the classic floor',()=>{
  const f=questionsFixture();for(const frame of f.selection.frames)frame.original_quota=frame.quota;
  const screen={screens:f.selection.frames.map((s,i)=>({source_id:s.source_id,eligible_remaining:12,remaining:s.ranked.slice(0,i<7?12:s.quota-(i===7?5:0)).map(section_id=>({section_id,eligible:true}))}))};
  const selection=capacitySelection(f.selection,screen,[],[],true).selection;
  const questions=selection.selected.map(slot=>{
    const q=structuredClone(f.questions.find(q=>q.qid===slot.qid));
    Object.assign(q,{source_id:slot.source_id,era:slot.era,section_ids:[slot.section_id],section_sha256:slot.file_sha256});
    for(const fact of q.facts)Object.assign(fact.support,{section_id:slot.section_id,section_sha256:slot.file_sha256});
    return q;
  });
  assert.equal(questions.filter(q=>q.era==='classic').length,15);
  assert.doesNotThrow(()=>validateQuestions(questions,selection,{bodyFor:()=>f.body}));
  const old=structuredClone(selection);old.amendment='RA3';assert.throws(()=>validateQuestions(questions,old),/era totals/);
  const q=questions.find(q=>q.era==='classic'),slot=selection.selected.find(s=>s.qid===q.qid);
  q.era='recent';slot.era='recent';assert.throws(()=>validateQuestions(questions,selection),/era totals/);
});
test('RA4 public aggregate accepts amended era totals but never a thirteenth question',()=>{
  const digest=sha256('synthetic'),p={schema_version:2,stage:'S2',verdict:'frozen-awaiting-supervisor',baseline_status:'provisional',suite_green:'pending',registration_commit:'a'.repeat(40),registration_sha256:digest,selection_sha256:digest,questions_sha256:digest,freeze_sha256:digest,calibration_sha256:digest,seal_sha256:digest,questions:60,probes:10,recent:41,classic:19,reserves:10,source_counts:[8,8,1,8,9,0,12,6,1,7,5,5].map((count,i)=>({source_id_hash:sha256('source'+i),role:i<10?'study':'probe',count})),tags:{'card-sufficient':30,'section-only':30},calibration:{agreement:8,disagreements:0,judge_family:'Claude',reviewer_family:'GPT'},author_attempts:100,reported_usd:5,unknown_cost_calls:1,amendment:{id:'RA4',registration_commit:'b'.repeat(40),registration_sha256:digest,ra1_registration_sha256:digest,allocation_sha256:digest}};
  assert.equal(validatePublic(p).verdict,'public-verified');
  for(const change of [p=>{p.classic=14;p.recent=46;},p=>{p.classic=21;p.recent=39;},p=>p.amendment.id='RA3',p=>{p.source_counts[6].count=13;p.source_counts[7].count=5;},p=>p.author_attempts=169]){
    const bad=structuredClone(p);change(bad);assert.throws(()=>validatePublic(bad));
  }
});

import {validateBeamCalibration,CALIBRATION_SCHEMA,calibrationPrompt} from '../docs/research/design-map-depth/freeze.mjs';
import {BEAM_MODEL,parseBeam} from '../docs/research/design-map-depth/beam.mjs';
test('RA5 preserves historical authors and accepts only the pinned Beam/GPT settings',()=>{
 const {questions,selection,body}=questionsFixture();
 Object.assign(questions[0].author,{provider:'reflection',family:'Beam',model:BEAM_MODEL,effort:null});
 Object.assign(questions[1].author,{provider:'codex',family:'GPT',model:'gpt-6.1-sol',effort:'high'});
 assert.throws(()=>validateQuestions(questions,selection,{bodyFor:()=>body}));
 assert.doesNotThrow(()=>validateQuestions(questions,selection,{bodyFor:()=>body,ra5:true}));
 for(const change of [q=>q[0].author.model='other',q=>q[0].author.effort='high',q=>q[1].author.session_id=q[0].author.session_id]){
  const q=structuredClone(questions);change(q);assert.throws(()=>validateQuestions(q,selection,{bodyFor:()=>body,ra5:true}));
 }
});
function beamCalibrationFixture(){
 const labels=calibration().labels,judge={family:'Beam',model:BEAM_MODEL,session_id:'judge'},reviewer={family:'GPT',model:'gpt-6.1-sol',session_id:'reviewer'};
 return {version:2,packet_sha256:sha256('packet'),rubric_sha256:sha256('rubric'),freeze_sha256:sha256('freeze'),judge,reviewer,labels,judge_labels:structuredClone(labels),reconciliation:labels.map(x=>({id:x.id,judge_label:x.label,reviewer_label:x.label,agrees:true,disposition:'independent agreement'})),agreement:8,disagreements:0,verdict:'calibrated',signature_sha256:sha256('signature')};
}
test('Beam calibration compares both independent label sets and stops above two disagreements',()=>{
 const c=beamCalibrationFixture();assert.doesNotThrow(()=>validateBeamCalibration(c));
 for(let i=0;i<3;i++){
  c.judge_labels[i].label='unsupported';c.reconciliation[i].judge_label='unsupported';c.reconciliation[i].agrees=false;c.disagreements++;c.agreement--;
  if(i<2)assert.doesNotThrow(()=>validateBeamCalibration(c));else assert.throws(()=>validateBeamCalibration(c),/calibration stop/);
 }
});
test('Beam calibration refuses reused sessions, missing anchors and unsigned reconciliation',()=>{
 for(const change of [c=>c.reviewer.family='Beam',c=>c.reviewer.session_id='judge',c=>c.signature_sha256=null,c=>c.judge_labels.pop(),c=>c.labels[0].id='unknown',c=>c.reconciliation[0].agrees=false]){const c=beamCalibrationFixture();change(c);assert.throws(()=>validateBeamCalibration(c));}
 assert.throws(()=>validateBeamCalibration(beamCalibrationFixture(),{authorSessions:['reviewer']}));
});
test('calibration prompt/schema requires one complete independent response without treatment metadata',()=>{
 const packet={rubric:{correct:'all critical requirements'},anchors:[{id:'synthetic',question:'test',key:['safe'],answer:'safe'}]};
 assert.ok(calibrationPrompt(packet).endsWith(canonical(packet)));
 assert.deepEqual(parseBeam(JSON.stringify({labels:[],attestation:'independent'}),CALIBRATION_SCHEMA),{labels:[],attestation:'independent'});
 assert.throws(()=>parseBeam(JSON.stringify({labels:[],attestation:'independent',other_judge_labels:[]}),CALIBRATION_SCHEMA));
});

import {verifyBeamCalibration} from '../docs/research/design-map-depth/freeze.mjs';
import {beamPrompt} from '../docs/research/design-map-depth/beam.mjs';
import {readFileSync} from 'node:fs';
test('RA5 private calibration replays independent transcripts, signatures and pre-calibration freeze',t=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'calibration-fixture-')));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const dir='review/ra5-calibration',c=beamCalibrationFixture(),packet={rubric:{version:'synthetic'},anchors:c.labels.map(x=>({id:x.id,question:'choose safe recovery',key:['verify'],answer:'verify'}))},reply={labels:c.labels,attestation:'Only this packet used.'};
 writeJSON(root,'pilot/freeze.json',{stage:'pilot',seal:{}});writeJSON(root,dir+'/packet.json',packet);
 c.freeze_sha256=sha256(readFileSync(join(root,'pilot/freeze.json')));c.packet_sha256=sha256(readFileSync(join(root,dir+'/packet.json')));c.rubric_sha256=sha256(canonical(packet.rubric));
 const files=['pilot/freeze.json',dir+'/packet.json'];
 for(const role of ['judge','reviewer']){
  const prefix=dir+'/'+role,pin=c[role],prompt=beamPrompt(calibrationPrompt(packet),CALIBRATION_SCHEMA);
  const raw=role==='judge'?JSON.stringify(reply):[{type:'thread.started',thread_id:pin.session_id},{type:'item.completed',item:{type:'agent_message',text:JSON.stringify(reply)}},{type:'turn.completed'}].map(JSON.stringify).join('\n');
  writePrivate(root,prefix+'-prompt.txt',prompt);writePrivate(root,prefix+'-stdout.json',raw);
  writeJSON(root,prefix+'-result.json',{...pin,status:'answered',stop:false,prompt_sha256:sha256(prompt),output_sha256:sha256(raw),isolation:{inspected:true,requests:1,assistants:1,compactions:0,tool_requests:0,tool_executions:0}});
  files.push(prefix+'-prompt.txt',prefix+'-stdout.json',prefix+'-result.json');
  if(role==='judge'){writeJSON(root,prefix+'-launch.json',{host:'api.reflection.ai',permission_mode:'approve',args:['--max-iterations','1','--approval-mode','approve']});files.push(prefix+'-launch.json');}
  else{writeJSON(root,prefix+'-reply.json',reply);files.push(prefix+'-reply.json');}
 }
 c.signature_sha256=sha256(canonical({judge_session:c.judge.session_id,reviewer_session:c.reviewer.session_id,packet_sha256:c.packet_sha256,judge:reply,reviewer:reply}));
 writeJSON(root,dir+'/return.json',c);files.push(dir+'/return.json');writeJSON(root,dir+'/freeze.json',sealFiles(root,files));
 const registrationText=sha256(readFileSync(join(root,dir+'/return.json')));
 assert.equal(verifyBeamCalibration(root,{registrationText}).agreement,8);
 assert.throws(()=>verifyBeamCalibration(root,{registrationText:'unsigned'}),/registration calibration hash/);
 writeFileSync(join(root,dir+'/reviewer-reply.json'),'{}');assert.throws(()=>verifyBeamCalibration(root,{registrationText}),/sealed bytes changed/);
});
