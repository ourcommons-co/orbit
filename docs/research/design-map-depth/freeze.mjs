// S2 pilot evidence. Strict completion never treats missing annotations as absence.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonical, readPrivate, sha256 } from './extract.mjs';
import { json, writeJSON, writePrivate, sealFiles, verifySeal } from './library.mjs';
import { check, section, overlap, ranked, activeSelection, ra3Files, ra4Files } from './sample.mjs';
import { promptFor, validateDraft, AUTHOR_SCHEMA, chargedAuthorAttempts } from './author.mjs';
import { beamPrompt, BEAM_MODEL, parseBeam } from './beam.mjs';
import { privacyCheck } from './privacy.mjs';
export const calibrationPath=root=>existsSync(join(root,'pilot/ra5/registration.json'))?'review/ra5-calibration/return.json':'review/calibration-return.json';
export function closed(value,keys) {
  check(value&&typeof value==='object'&&!Array.isArray(value),'object required');
  check(canonical(Object.keys(value).sort())===canonical([...keys].sort()),'unknown or missing field');
}
export function validateCalibration(c,{authorSessions=[]}={}) {
  if(c.version===2)return validateBeamCalibration(c,{authorSessions});
  closed(c,['version','packet_sha256','rubric_sha256','reviewer','judge_family','signed_by','signature_sha256','raw_output_sha256','labels','reconciliation','agreement','disagreements','verdict','reported_usd']);
  check(c.version===1&&c.reviewer.family==='GPT'&&c.judge_family==='Claude'&&c.reviewer.family!==c.judge_family,'reviewer family');
  check(c.signed_by&&c.signed_by===c.reviewer.session_id&&c.reviewer.attestation&&/^[a-f0-9]{64}$/.test(c.signature_sha256),'unsigned reconciliation');
  check(!authorSessions.includes(c.reviewer.session_id),'reviewer is an author');
  check(c.labels.length===8&&c.reconciliation.length===8&&new Set(c.labels.map(x=>x.id)).size===8,'eight anchors required');
  const labels=['correct','partly','wrong','unsupported'];
  let disagreements=0;for(const x of c.labels){check(labels.includes(x.label)&&x.rationale?.length>0,'review label');const r=c.reconciliation.find(y=>y.id===x.id);check(r&&r.label===x.label&&labels.includes(r.intended)&&r.agrees===(x.label===r.intended)&&r.disposition?.length>0,'reconciliation mismatch');if(!r.agrees)disagreements++;}
  for(const label of labels)check(c.reconciliation.filter(x=>x.intended===label).length===2,'two anchors per category');
  check(c.disagreements===disagreements&&c.agreement===8-disagreements&&disagreements<=2&&c.verdict==='calibrated','calibration stop');return true;
}
export function validateQuestions(questions,selection,{bodyFor,annotationFor,cardsFor,ra5=false}={}) {
  check(questions.length===70&&new Set(questions.map(x=>x.qid)).size===70,'70 distinct questions required');
  const counts=new Map(),seen=[],sessions=new Set();
  for(const q of questions){
    closed(q,['schema_version','qid','stage','source_id','section_ids','section_sha256','era','domains','difficulty','procedure_type','scenario','decision_request','key','acceptable_alternatives','facts','tag','author','review']);
    check(q.schema_version===2&&q.stage==='pilot','pilot schema');
    const slot=selection.selected.find(x=>x.qid===q.qid);check(slot&&slot.source_id===q.source_id&&slot.era===q.era,'allocation changed');
    check(q.section_ids.length===1,'one section per question');
    const row=[...selection.selected,...selection.reserves].find(x=>x.section_id===q.section_ids[0]);
    check(row&&row.source_id===q.source_id&&row.clean&&row.file_sha256===q.section_sha256,'source provenance');
    check(!seen.some(x=>x.section_id===row.section_id||overlap(x,row)),'duplicate or overlapping question section');seen.push(row);
    closed(q.author,['provider','family','model','effort','session_id','prompt_sha256','output_sha256','attempt']);
    closed(q.review,['status','actor','reason']);
    const pins={claude:['Claude','claude-sonnet-5-5','high'],...(ra5?{reflection:['Beam',BEAM_MODEL,null],codex:['GPT','gpt-6.1-sol','high']}:{})};
    check(canonical(pins[q.author.provider])===canonical([q.author.family,q.author.model,q.author.effort])&&Number.isInteger(q.author.attempt)&&q.author.attempt>=1&&(ra5||q.author.attempt<=(['RA2','RA3','RA4'].includes(selection.amendment)?168:77)),'author settings');
    check(!sessions.has(q.author.session_id)&&q.author.session_id,'author isolation');sessions.add(q.author.session_id);
    check(q.author.prompt_sha256&&q.author.output_sha256,'author provenance');
    check(q.review.status==='accepted'&&q.review.actor&&q.review.reason,'scenario not reviewed');
    check([1,2,3].includes(q.difficulty)&&q.procedure_type&&q.domains.length&&q.key&&q.scenario&&q.decision_request&&[...q.scenario+q.decision_request].length<=2000,'question fields');
    check(Array.isArray(q.acceptable_alternatives)&&q.facts.length>=2&&new Set(q.facts.map(f=>f.fact_id)).size===q.facts.length&&q.facts.some(f=>f.required),'key facts');
    const body=bodyFor?bodyFor(row):null;
    for(const f of q.facts){
      closed(f,['fact_id','proposition','kind','required','support','acceptable_equivalents']);closed(f.support,['section_id','section_sha256','start','end','sha256']);
      check(f.proposition&&['step','prerequisite','exception'].includes(f.kind)&&typeof f.required==='boolean'&&Array.isArray(f.acceptable_equivalents),'fact fields');
      check(f.support.section_id===row.section_id&&f.support.section_sha256===row.file_sha256&&Number.isInteger(f.support.start)&&f.support.start>=0&&f.support.end>f.support.start,'support provenance');
      if(body!==null){const text=[...body].slice(f.support.start,f.support.end).join('');check(text&&f.support.end<=[...body].length&&sha256(text)===f.support.sha256,'missing source support');}
    }
    counts.set(q.source_id,(counts.get(q.source_id)??0)+1);
    if(slot.role==='probe')check(q.tag===null,'probe card tag');
    else {check(['card-sufficient','section-only'].includes(q.tag),'tag enum');if(annotationFor)validateAnnotation(q,annotationFor(q),cardsFor(q));}
  }
  for(const f of selection.frames)check((counts.get(f.source_id)??0)===f.quota&&f.quota<=(f.role==='probe'?5:['RA2','RA3','RA4'].includes(selection.amendment)&&f.quota>f.original_quota?(['RA3','RA4'].includes(selection.amendment)?12:10):8),'source quota');
  const recent=questions.filter(x=>x.era==='recent').length,classic=questions.filter(x=>x.era==='classic').length;
  check(recent+classic===60&&(selection.amendment==='RA4'?classic>=15&&classic<=20:recent===40&&classic===20),'era totals');return true;
}
export function validateAnnotation(q,a,cards){
  closed(a,['qid','tag','actor','inventory_sha256','cards','witness','reason']);
  check(a.qid===q.qid&&a.tag===q.tag&&a.actor&&a.reason,'annotation provenance');
  const expected=cards.map(x=>[x.code,x.sha256]).sort((a,b)=>a[0].localeCompare(b[0]));
  check(a.inventory_sha256===sha256(canonical(expected)),'inspected card inventory hash');
  check(a.cards.length===cards.length&&new Set(a.cards.map(x=>x.code)).size===cards.length,'incomplete inventory inspection');
  const facts=q.facts.filter(x=>x.required).map(x=>x.fact_id);
  for(const c of a.cards){const original=cards.find(x=>x.code===c.code);check(original&&original.sha256===c.sha256&&c.assessment&&Array.isArray(c.missing_facts)&&c.missing_facts.every(x=>facts.includes(x)),'card evidence');}
  if(q.tag==='card-sufficient'){const witness=a.cards.find(x=>x.code===a.witness?.code);check(witness&&witness.sha256===a.witness.sha256&&witness.missing_facts.length===0,'sufficient witness');check(a.witness.facts.length===facts.length&&facts.every(id=>a.witness.facts.some(x=>x.fact_id===id&&x.evidence)),'witness fact evidence');}
  else check(a.witness===null&&a.cards.every(x=>x.missing_facts.length>0),'absence cannot be inferred from failed search');
}
export function attempts(root){const records=[];for(let i=1;existsSync(join(root,`authoring/attempt-${i}.json`));i++)records.push(json(root,`authoring/attempt-${i}.json`));check(chargedAuthorAttempts(root,records)<=(existsSync(join(root,'pilot/ra2/allocation-freeze.json'))?168:77),'author attempt ceiling');return records;}
export function draftQuestions(root){
  const selection=activeSelection(root);
  const records=attempts(root),accepted=records.filter(x=>x.status==='accepted'&&!existsSync(join(root,`authoring/rejections/attempt-${x.attempt}.json`)));
  check(accepted.length===70&&new Set(accepted.map(x=>x.qid)).size===70,'authoring incomplete');
  const questions=selection.selected.map(slot=>{
    const a=accepted.find(x=>x.qid===slot.qid),row=[...selection.selected,...selection.reserves].find(x=>x.section_id===a.section_id);
    const {body}=section(root,row),draft=json(root,a.draft_path);validateDraft(draft,body);
    const prompt=readPrivate(root,`authoring/attempt-${a.attempt}-prompt.txt`);check(prompt.toString()===(a.provider?beamPrompt(promptFor(body),AUTHOR_SCHEMA):promptFor(body))&&sha256(prompt)===a.prompt_sha256,'leaked author context');
    check(sha256(readPrivate(root,`authoring/attempt-${a.attempt}-stdout.json`))===a.output_sha256,'author output drift');
    return {schema_version:2,qid:slot.qid,stage:'pilot',source_id:row.source_id,section_ids:[row.section_id],section_sha256:row.file_sha256,era:slot.era,domains:row.domains,difficulty:draft.difficulty,procedure_type:draft.procedure_type,scenario:draft.scenario,decision_request:draft.decision_request,key:draft.key,acceptable_alternatives:draft.acceptable_alternatives,
      facts:draft.facts.map((f,i)=>{const start=body.indexOf(f.support_quote);return {fact_id:`${slot.qid}-f${i+1}`,proposition:f.proposition,kind:f.kind,required:f.required,support:{section_id:row.section_id,section_sha256:row.file_sha256,start:[...body.slice(0,start)].length,end:[...body.slice(0,start+f.support_quote.length)].length,sha256:sha256(f.support_quote)},acceptable_equivalents:f.acceptable_equivalents};}),tag:null,
      author:{provider:a.provider??'claude',family:a.family??'Claude',model:a.model??'claude-sonnet-5-5',effort:a.provider==='reflection'?null:'high',session_id:a.session_id,prompt_sha256:a.prompt_sha256,output_sha256:a.output_sha256,attempt:a.attempt},review:{status:'pending',actor:null,reason:null}};
  });
  writeJSON(root,'pilot/drafts.json',questions);writeJSON(root,'pilot/draft-freeze.json',sealFiles(root,['pilot/drafts.json',...records.flatMap(a=>[`authoring/attempt-${a.attempt}.json`,`authoring/attempt-${a.attempt}-prompt.txt`,`authoring/attempt-${a.attempt}-stdout.json`,`authoring/attempt-${a.attempt}-launch.json`,`authoring/attempt-${a.attempt}-headroom.json`,...(a.draft_path?[a.draft_path]:[]),...(existsSync(join(root,`authoring/rejections/attempt-${a.attempt}.json`))?[`authoring/rejections/attempt-${a.attempt}.json`]:[])])]));
  return {drafts:questions.length,attempts:records.length};
}
export function publicSummary(root){
  const f=json(root,'pilot/freeze.json'),questions=json(root,'pilot/questions.json'),cal=json(root,calibrationPath(root)),sel=activeSelection(root);
  return {...(cal.version===2?{ra5:{registration_sha256:sha256(readPrivate(root,'pilot/ra5/registration.md')),author_families:Object.fromEntries(['Claude','Beam','GPT'].map(f=>[f,questions.filter(q=>q.author.family===f).length])),charged_author_attempts:chargedAuthorAttempts(root,attempts(root))}}:{}),...(sel.amendment?{amendment:{id:sel.amendment,registration_commit:json(root,['RA3','RA4'].includes(sel.amendment)?`pilot/${sel.amendment.toLowerCase()}/registration.json`:'pilot/ra2/allocation.json').registration_commit,registration_sha256:sha256(readPrivate(root,`pilot/${sel.amendment.toLowerCase()}/registration.md`)),ra1_registration_sha256:sha256(readPrivate(root,'pilot/ra1/registration.md')),allocation_sha256:['RA3','RA4'].includes(sel.amendment)?sha256(canonical(sel)):sha256(readPrivate(root,'pilot/ra2/selection.json'))}}:{}),schema_version:2,stage:'S2',verdict:'frozen-awaiting-supervisor',baseline_status:'provisional',suite_green:'pending',registration_commit:sel.registration_commit,registration_sha256:sel.registration_sha256,selection_sha256:sha256(readPrivate(root,'pilot/selection.json')),questions_sha256:sha256(readPrivate(root,'pilot/questions.json')),freeze_sha256:sha256(readPrivate(root,'pilot/freeze.json')),calibration_sha256:sha256(readPrivate(root,calibrationPath(root))),seal_sha256:f.seal.sha256,questions:60,probes:10,recent:questions.filter(q=>q.era==='recent').length,classic:questions.filter(q=>q.era==='classic').length,reserves:f.reserves,source_counts:sel.frames.map(s=>({source_id_hash:sha256(s.source_id),role:s.role,count:questions.filter(q=>q.source_id===s.source_id).length})),tags:{'card-sufficient':questions.filter(q=>q.tag==='card-sufficient').length,'section-only':questions.filter(q=>q.tag==='section-only').length},calibration:{agreement:cal.agreement,disagreements:cal.disagreements,judge_family:cal.judge_family??cal.judge.family,reviewer_family:cal.reviewer.family},author_attempts:attempts(root).length,reported_usd:attempts(root).reduce((n,x)=>n+(x.reported_usd??0),0),unknown_cost_calls:attempts(root).filter(x=>x.reported_usd===null).length};
}
export function validatePublic(p){
  closed(p,[...(p.ra5?['ra5']:[]),...(p.amendment?['amendment']:[]),'schema_version','stage','verdict','baseline_status','suite_green','registration_commit','registration_sha256','selection_sha256','questions_sha256','freeze_sha256','calibration_sha256','seal_sha256','questions','probes','recent','classic','reserves','source_counts','tags','calibration','author_attempts','reported_usd','unknown_cost_calls']);
  check(p.schema_version===2&&p.stage==='S2'&&p.verdict==='frozen-awaiting-supervisor'&&p.baseline_status==='provisional'&&p.suite_green==='pending','public status');
  for(const k of ['registration_sha256','selection_sha256','questions_sha256','freeze_sha256','calibration_sha256','seal_sha256'])check(/^[a-f0-9]{64}$/.test(p[k]),'public digest');check(/^[a-f0-9]{40}$/.test(p.registration_commit),'registration commit');
  if(p.amendment){closed(p.amendment,['id','registration_commit','registration_sha256','ra1_registration_sha256','allocation_sha256']);check(['RA2','RA3','RA4'].includes(p.amendment.id)&&/^[a-f0-9]{40}$/.test(p.amendment.registration_commit),'public amendment');for(const k of ['registration_sha256','ra1_registration_sha256','allocation_sha256'])check(/^[a-f0-9]{64}$/.test(p.amendment[k]),'amendment digest');}
  check(p.questions===60&&p.probes===10&&p.recent+p.classic===60&&(p.amendment?.id==='RA4'?Number.isInteger(p.classic)&&p.classic>=15&&p.classic<=20:p.recent===40&&p.classic===20)&&Number.isInteger(p.reserves)&&p.reserves>=0,'public counts');
  check(p.source_counts.length===12&&new Set(p.source_counts.map(x=>x.source_id_hash)).size===12,'public sources');
  for(const s of p.source_counts){closed(s,['source_id_hash','role','count']);check(/^[a-f0-9]{64}$/.test(s.source_id_hash)&&['study','probe'].includes(s.role)&&Number.isInteger(s.count)&&s.count>=(p.amendment?0:1)&&s.count<=(s.role==='probe'?5:['RA3','RA4'].includes(p.amendment?.id)?12:p.amendment?10:8),'public source count');}
  for(const [role,count,n] of [['study',60,10],['probe',10,2]])check(p.source_counts.filter(x=>x.role===role).length===n&&p.source_counts.filter(x=>x.role===role).reduce((s,x)=>s+x.count,0)===count,'public source total');
  closed(p.tags,['card-sufficient','section-only']);check(Object.values(p.tags).every(x=>Number.isInteger(x)&&x>=0)&&Object.values(p.tags).reduce((a,b)=>a+b,0)===60,'public tags');
  closed(p.calibration,['agreement','disagreements','judge_family','reviewer_family']);check(p.calibration.judge_family===(p.ra5?'Beam':'Claude')&&p.calibration.reviewer_family==='GPT'&&p.calibration.agreement+p.calibration.disagreements===8&&p.calibration.disagreements<=2,'public calibration');
  if(p.ra5){closed(p.ra5,['registration_sha256','author_families','charged_author_attempts']);closed(p.ra5.author_families,['Claude','Beam','GPT']);check(/^[a-f0-9]{64}$/.test(p.ra5.registration_sha256)&&Object.values(p.ra5.author_families).every(x=>Number.isInteger(x)&&x>=0)&&Object.values(p.ra5.author_families).reduce((a,b)=>a+b,0)===70&&Number.isInteger(p.ra5.charged_author_attempts)&&p.ra5.charged_author_attempts>=70&&p.ra5.charged_author_attempts<=168&&p.ra5.charged_author_attempts<=p.author_attempts,'RA5 public accounting');}
  check(p.author_attempts>=70&&(p.ra5||p.author_attempts<=(p.amendment?168:77))&&p.reported_usd>=0&&p.reported_usd<=20&&Number.isInteger(p.unknown_cost_calls),'public budget');return {verdict:'public-verified',private_evidence:'not checked'};
}
export function freezePilot(root){
  const ra5=existsSync(join(root,'pilot/ra5/registration.json'));
  if(!ra5)verifyCalibrationPrivate(root);
  verifySeal(root,json(root,'pilot/draft-freeze.json'));
  const selection=activeSelection(root),questions=json(root,'pilot/questions.json');
  const inventory=json(root,'pilot/card-inventory.json');
  check(canonical(inventory)===canonical(cardInventory(root)),'incomplete frozen card inventory');
  const drafts=json(root,'pilot/drafts.json');
  check(canonical(questions.map(({tag,review,...rest})=>rest))===canonical(drafts.map(({tag,review,...rest})=>rest)),'draft changed during annotation');
  validateQuestions(questions,selection,{bodyFor:r=>section(root,r).body,annotationFor:q=>json(root,`pilot/annotations/${q.qid}.json`),cardsFor:q=>inventory.filter(c=>c.source_id===q.source_id),ra5});
  if(!ra5){const cal=json(root,calibrationPath(root));validateCalibration(cal,{authorSessions:questions.map(q=>q.author.session_id)});check(cal.packet_sha256===sha256(readPrivate(root,'review/calibration-packet.json')),'calibration packet drift');}
  const used=new Set(attempts(root).map(a=>a.section_id));
  const reserves=[...selection.selected,...selection.reserves].filter(x=>!used.has(x.section_id));
  writeJSON(root,'pilot/reserves.json',reserves);
  writePrivate(root,'pilot/questions.jsonl',questions.map(q=>canonical(q)).join('\n')+'\n');
  const files=['pilot/selection.json','pilot/selection-freeze.json','pilot/initial-registration.md','pilot/drafts.json','pilot/draft-freeze.json','pilot/questions.json','pilot/questions.jsonl','pilot/card-inventory.json','pilot/reserves.json',...(!ra5?['review/calibration-return.json','review/calibration-packet.json']:ra5EvidenceFiles(root)),...questions.filter(q=>q.tag!==null).map(q=>`pilot/annotations/${q.qid}.json`)];
  writeJSON(root,'pilot/freeze.json',{schema_version:2,stage:'pilot',registration_commit:selection.registration_commit,reserves:reserves.length,seal:sealFiles(root,[...files,...ra3Files(root),...ra4Files(root),...(['RA2','RA3','RA4'].includes(selection.amendment)?['pilot/ra2/selection.json','pilot/ra2/allocation.json','pilot/ra2/registration.md','pilot/ra2/allocation-freeze.json','pilot/ra1/registration.md','pilot/ra1/evidence-freeze.json']:[])])});
  return ra5?{verdict:'questions-frozen-awaiting-calibration',questions:70}:publicSummary(root);
}
export function verifyPilot(root,record){
  verifyCalibrationPrivate(root);
  const f=json(root,'pilot/freeze.json');closed(f,['schema_version','stage','registration_commit','reserves','seal']);check(f.schema_version===2&&f.stage==='pilot','freeze mode');verifySeal(root,f.seal);
  verifySeal(root,json(root,'pilot/selection-freeze.json'));verifySeal(root,json(root,'pilot/selection.json').input_seal);verifySeal(root,json(root,'pilot/draft-freeze.json'));
  const questions=json(root,'pilot/questions.json'),sel=activeSelection(root),inventory=json(root,'pilot/card-inventory.json');
  check(canonical(inventory)===canonical(cardInventory(root)),'incomplete frozen card inventory');
  validateQuestions(questions,sel,{bodyFor:r=>section(root,r).body,annotationFor:q=>json(root,`pilot/annotations/${q.qid}.json`),cardsFor:q=>inventory.filter(x=>x.source_id===q.source_id),ra5:existsSync(join(root,'pilot/ra5/registration.json'))});
  validateCalibration(json(root,calibrationPath(root)),{authorSessions:questions.map(q=>q.author.session_id)});
  for(const c of inventory)check(sha256(readPrivate(root,c.path))===c.sha256,'card inventory drift');
  const publicRecord=publicSummary(root);validatePublic(publicRecord);if(record)check(canonical(record)===canonical(publicRecord),'public private mismatch');
  check(privacyCheck(root,[canonical(publicRecord)]).passed,'export leakage');return {verdict:'private-verified',questions:60,probes:10,calibration:'verified',supervisor:'pending',baseline:'provisional'};
}


export function verifyCalibrationPrivate(root){
  if(existsSync(join(root,'pilot/ra5/registration.json'))){check(existsSync(join(root,calibrationPath(root))),'RA5 Beam calibration pending; historical calibration is not current evidence');return verifyBeamCalibration(root);}
  const c=json(root,calibrationPath(root));validateCalibration(c,{authorSessions:attempts(root).map(a=>a.session_id).filter(Boolean)});
  const raw=readPrivate(root,'review/calibration-stdout.jsonl').toString(),packet=readPrivate(root,'review/calibration-packet.json');
  check(sha256(raw)===c.raw_output_sha256&&sha256(packet)===c.packet_sha256,'review packet or transcript drift');
  const events=raw.trim().split('\n').map(JSON.parse),session=events.find(e=>e.type==='thread.started')?.thread_id;
  check(session===c.signed_by,'review session signature');
  const reply=JSON.parse(events.find(e=>e.type==='item.completed'&&e.item.type==='agent_message').item.text);
  check(canonical(reply.labels)===canonical(c.labels)&&reply.family===c.reviewer.family&&reply.attestation===c.reviewer.attestation,'review labels changed');
  check(sha256(JSON.stringify({session,reply}))===c.signature_sha256,'review signature hash');
  check(readFileSync(new URL('./registration.md',import.meta.url),'utf8').includes(sha256(readPrivate(root,calibrationPath(root)))),'registration calibration hash missing');
  return {verdict:'calibration-verified',agreement:c.agreement,disagreements:c.disagreements,judge_family:c.judge_family,reviewer_family:c.reviewer.family};
}
export function checkpointSummary(root){
  const a=attempts(root),sel=json(root,'pilot/selection.json'),c=json(root,'review/calibration-return.json');
  const rejected=a.filter(x=>existsSync(join(root,`authoring/rejections/attempt-${x.attempt}.json`)));
  const usable=a.filter(x=>x.status==='accepted'&&!rejected.some(y=>y.attempt===x.attempt));
  return {schema_version:2,stage:'S2',verdict:'blocked-author-allowance',suite_green:'pending',baseline_status:'provisional',registration_commit:sel.registration_commit,registration_sha256:sel.registration_sha256,selection_sha256:sha256(readPrivate(root,'pilot/selection.json')),calibration_sha256:sha256(readPrivate(root,'review/calibration-return.json')),checkpoint_sha256:sha256(readPrivate(root,'pilot/checkpoint-freeze.json')),questions_required:60,probes_required:10,selected:sel.selected.length,author_attempts:a.length,mechanically_accepted:a.filter(x=>x.status==='accepted').length,failed:a.filter(x=>x.status==='failed').length,interrupted:a.filter(x=>x.status==='interrupted').length,review_rejected:rejected.length,provisional_drafts:usable.length,recent:usable.filter(x=>sel.selected.find(q=>q.qid===x.qid).era==='recent').length,classic:usable.filter(x=>sel.selected.find(q=>q.qid===x.qid).era==='classic').length,probe_drafts:usable.filter(x=>sel.selected.find(q=>q.qid===x.qid).role==='probe').length,source_counts:sel.frames.map(f=>({source_id_hash:sha256(f.source_id),role:f.role,quota:f.quota,drafts:usable.filter(x=>sel.selected.find(q=>q.qid===x.qid).source_id===f.source_id).length})),tagged:0,calibration:{agreement:c.agreement,disagreements:c.disagreements,judge_family:c.judge_family,reviewer_family:c.reviewer.family},reported_usd:a.reduce((n,x)=>n+(x.reported_usd??0),0),unknown_cost_calls:a.filter(x=>x.reported_usd===null).length,freeze_ready:false,supervisor_packet_ready:false};
}
export function validateCheckpointPublic(p){
  closed(p,['schema_version','stage','verdict','suite_green','baseline_status','registration_commit','registration_sha256','selection_sha256','calibration_sha256','checkpoint_sha256','questions_required','probes_required','selected','author_attempts','mechanically_accepted','failed','interrupted','review_rejected','provisional_drafts','recent','classic','probe_drafts','source_counts','tagged','calibration','reported_usd','unknown_cost_calls','freeze_ready','supervisor_packet_ready']);
  check(p.schema_version===2&&p.stage==='S2'&&p.verdict==='blocked-author-allowance'&&p.suite_green==='pending'&&p.baseline_status==='provisional','checkpoint status');
  for(const k of ['registration_sha256','selection_sha256','calibration_sha256','checkpoint_sha256'])check(/^[a-f0-9]{64}$/.test(p[k]),'checkpoint digest');
  check(/^[a-f0-9]{40}$/.test(p.registration_commit),'registration commit');
  const countKeys=['selected','author_attempts','mechanically_accepted','failed','interrupted','review_rejected','provisional_drafts','recent','classic','probe_drafts','tagged','unknown_cost_calls'];
  check(countKeys.every(k=>Number.isInteger(p[k])&&p[k]>=0),'checkpoint counts');
  check(p.questions_required===60&&p.probes_required===10&&p.selected===70&&p.author_attempts<=77&&p.author_attempts===p.mechanically_accepted+p.failed+p.interrupted,'attempt accounting');
  check(p.provisional_drafts===p.mechanically_accepted-p.review_rejected&&p.provisional_drafts===p.recent+p.classic+p.probe_drafts,'draft accounting');
  check(77-p.author_attempts<70-p.provisional_drafts,'allowance not infeasible');
  check(p.tagged===0&&p.freeze_ready===false&&p.supervisor_packet_ready===false,'checkpoint must not claim completion');
  check(p.source_counts.length===12&&new Set(p.source_counts.map(x=>x.source_id_hash)).size===12,'checkpoint source rows');
  for(const x of p.source_counts){closed(x,['source_id_hash','role','quota','drafts']);check(/^[a-f0-9]{64}$/.test(x.source_id_hash)&&['study','probe'].includes(x.role)&&Number.isInteger(x.quota)&&x.quota>0&&x.quota<=(x.role==='probe'?5:8)&&Number.isInteger(x.drafts)&&x.drafts>=0&&x.drafts<=x.quota,'checkpoint source row');}
  check(p.source_counts.reduce((n,x)=>n+x.drafts,0)===p.provisional_drafts&&p.source_counts.reduce((n,x)=>n+x.quota,0)===70,'source count accounting');
  closed(p.calibration,['agreement','disagreements','judge_family','reviewer_family']);check(p.calibration.agreement+p.calibration.disagreements===8&&p.calibration.disagreements<=2&&p.calibration.judge_family==='Claude'&&p.calibration.reviewer_family==='GPT','checkpoint calibration');
  check(Number.isFinite(p.reported_usd)&&p.reported_usd>=0&&p.reported_usd<=20&&p.unknown_cost_calls<=p.author_attempts,'checkpoint cost');
  return {verdict:'public-checkpoint-verified-not-complete',private_evidence:'not checked'};
}
export function verifyCheckpoint(root,record){
  verifySeal(root,json(root,'pilot/checkpoint-freeze.json'));verifySeal(root,json(root,'pilot/selection-freeze.json'));
  const sel=json(root,'pilot/selection.json');verifySeal(root,sel.input_seal);
  check(sha256(readPrivate(root,'pilot/initial-registration.md'))===sel.registration_sha256,'initial registration drift');
  verifyCalibrationPrivate(root);
  for(const a of attempts(root)){
    const row=[...sel.selected,...sel.reserves].find(x=>x.section_id===a.section_id),{body}=section(root,row);
    const prefix=`authoring/attempt-${a.attempt}`,prompt=readPrivate(root,prefix+'-prompt.txt');
    check(prompt.toString()===promptFor(body)&&sha256(prompt)===a.prompt_sha256,'author input leakage');
    check(sha256(readPrivate(root,prefix+'-stdout.json'))===a.output_sha256,'attempt output drift');
    if(a.status==='accepted')validateDraft(json(root,a.draft_path),body);
  }
  const p=checkpointSummary(root);validateCheckpointPublic(p);if(record)check(canonical(record)===canonical(p),'checkpoint reconciliation');check(privacyCheck(root,[canonical(p)]).passed,'checkpoint export leakage');
  return {verdict:'private-checkpoint-verified-not-complete',attempts:p.author_attempts,provisional_drafts:p.provisional_drafts,calibration_agreement:p.calibration.agreement,freeze_ready:false};
}

export function supervisorTargets(questions) {
  const groups=['recent','classic'].flatMap(era=>['card-sufficient','section-only'].map(tag=>ranked(questions.filter(q=>q.era===era&&q.tag===tag),20261031,'supervisor-spotcheck')));
  const result=[];
  while(result.length<10){let added=0;for(const group of groups){if(group.length){result.push(group.shift());added++;if(result.length===10)break;}}check(added>0,'ten supervisor targets required');}
  return result;
}
export function supervisorPacket(root) {
  verifyPilot(root);
  const sel=activeSelection(root),questions=json(root,'pilot/questions.json'),screen=json(root,'pilot/ra1/pre-screen.json');
  const targets=supervisorTargets(questions),used=new Set(attempts(root).map(a=>a.section_id)),cal=json(root,calibrationPath(root)),ra5=cal.version===2;
  const packet={schema_version:2,stage:'S2',verdict:'awaiting-supervisor',seed:20261031,purpose:'supervisor-spotcheck',
    selection_policy:'Round robin recent/card-sufficient, recent/section-only, classic/card-sufficient, classic/section-only; SHA-256 ranked within each nonempty stratum.',
    sources:sel.frames.map((f,i)=>{const s=screen.screens.find(x=>x.source_id===f.source_id);return {position:i+1,source_id:f.source_id,role:f.role,era:questions.find(q=>q.source_id===f.source_id)?.era??null,allocation:f.quota,clean:s.clean,eligible_total:s.eligible_total,eligible_remaining_at_ra2:s.eligible_remaining,eligible_unused:s.remaining.filter(x=>x.eligible&&!used.has(x.section_id)).length,questions:questions.filter(q=>q.source_id===f.source_id).length};}),
    targets:targets.map(q=>{const row=[...sel.selected,...sel.reserves].find(x=>x.section_id===q.section_ids[0]);return {question:q,canonical_file:row.file,canonical_sha256:row.file_sha256,annotation:`pilot/annotations/${q.qid}.json`};}),
    hashes:Object.fromEntries([...ra3Files(root),...ra4Files(root),...(ra5?ra5EvidenceFiles(root):[]),'pilot/initial-registration.md','pilot/ra1/registration.md','pilot/ra2/registration.md','pilot/ra2/allocation-freeze.json','pilot/freeze.json',calibrationPath(root),'final-sub/handoff.json','final-sub/completion-freeze.json'].map(p=>[p,sha256(readPrivate(root,p))])),
    calibration:{agreement:cal.agreement,disagreements:cal.disagreements,judge_family:cal.judge_family??cal.judge.family,reviewer_family:cal.reviewer.family},
    author_families:Object.fromEntries(['Claude','Beam','GPT'].map(f=>[f,questions.filter(q=>q.author.family===f).length])),
    author_attempts:attempts(root).length,amendment_attempts:chargedAuthorAttempts(root,attempts(root))-23,
    tags:{'card-sufficient':questions.filter(q=>q.tag==='card-sufficient').length,'section-only':questions.filter(q=>q.tag==='section-only').length},
    baseline:'provisional; reverify before S3',supervisor_signature:null};
  writeJSON(root,'pilot/go-no-go-packet.json',packet);
  writeJSON(root,'pilot/go-no-go-packet-freeze.json',sealFiles(root,['pilot/go-no-go-packet.json','pilot/freeze.json',...targets.map(q=>`pilot/annotations/${q.qid}.json`)]));
  return {targets:targets.length,packet_sha256:sha256(readPrivate(root,'pilot/go-no-go-packet.json')),verdict:packet.verdict};
}

export function cardInventory(root) {
  const handoff=json(root,'final-sub/handoff.json');
  verifySeal(root,json(root,'final-sub/snapshot-freeze.json').seal);
  const assignments=json(root,'final-sub/map-audit.json').assignments;
  const entries=json(root,handoff.snapshot.path+'/index.json');
  return inventoryFromAssignments(entries,assignments,handoff.books.map(b=>b.source_id),handoff.snapshot.path,p=>sha256(readPrivate(root,p)));
}
export function inventoryFromAssignments(entries,assignments,sourceIds,prefix,hashFile) {
  check(assignments.length===sourceIds.length&&new Set(assignments.map(a=>a.source_id)).size===sourceIds.length&&sourceIds.every(id=>assignments.some(a=>a.source_id===id)),'source assignment mismatch');
  const codes=new Set(assignments.flatMap(a=>a.codes));
  check(entries.length===codes.size&&entries.every(e=>codes.has(e.code)),'snapshot assignment mismatch');
  return assignments.flatMap(s=>{check(s.codes.length>0&&new Set(s.codes).size===s.codes.length,'empty or duplicate assignment');return s.codes.map(code=>{
    const e=entries.find(e=>e.code===code);check(e,'missing assigned card');
    const path=prefix+'/'+e.path;return {source_id:s.source_id,code,path,sha256:hashFile(path)};
  });}).sort((a,b)=>a.source_id.localeCompare(b.source_id)||a.code.localeCompare(b.code));
}

// RA5 freezes questions before the independent Beam/GPT calibration.
export const CALIBRATION_SCHEMA={type:'object',additionalProperties:false,required:['labels','attestation'],properties:{labels:{type:'array',items:{type:'object',additionalProperties:false,required:['id','label','rationale'],properties:{id:{type:'string'},label:{enum:['correct','partly','wrong','unsupported']},rationale:{type:'string'}}}},attestation:{type:'string'}}};
export function calibrationPrompt(packet){return 'Independently label all eight anchors using only the supplied rubric, keys and answers. Do not infer intended labels or use another reviewer. Return a rationale for each label and attest that only this packet was used.\n'+canonical(packet);}
export function validateBeamCalibration(c,{authorSessions=[]}={}){
 closed(c,['version','packet_sha256','rubric_sha256','freeze_sha256','judge','reviewer','labels','judge_labels','reconciliation','agreement','disagreements','verdict','signature_sha256']);
 check(c.version===2&&c.judge.family==='Beam'&&c.judge.model===BEAM_MODEL&&c.reviewer.family==='GPT'&&c.reviewer.model==='gpt-6.1-sol','calibration family pins');
 check(c.reviewer.session_id&&c.judge.session_id&&c.reviewer.session_id!==c.judge.session_id&&!authorSessions.includes(c.reviewer.session_id)&&!authorSessions.includes(c.judge.session_id),'calibration session isolation');
 for(const k of ['packet_sha256','rubric_sha256','freeze_sha256','signature_sha256'])check(/^[a-f0-9]{64}$/.test(c[k]),'calibration hash');
 for(const rows of [c.labels,c.judge_labels])check(rows.length===8&&new Set(rows.map(x=>x.id)).size===8&&rows.every(x=>['correct','partly','wrong','unsupported'].includes(x.label)&&x.rationale),'eight independent labels');
 check(c.reconciliation.length===8,'eight reconciliations');
 let disagreements=0;
 for(const x of c.labels){const j=c.judge_labels.find(y=>y.id===x.id),r=c.reconciliation.find(y=>y.id===x.id);check(j&&r&&r.judge_label===j.label&&r.reviewer_label===x.label&&r.agrees===(j.label===x.label)&&r.disposition,'reconciliation mismatch');if(!r.agrees)disagreements++;}
 check(disagreements===c.disagreements&&c.agreement===8-disagreements&&disagreements<=2&&c.verdict==='calibrated','calibration stop');return true;
}
export function verifyBeamCalibration(root,{registrationText=readFileSync(new URL('./registration.md',import.meta.url),'utf8')}={}){
 const dir='review/ra5-calibration',c=json(root,dir+'/return.json');
 validateBeamCalibration(c,{authorSessions:attempts(root).map(a=>a.session_id).filter(Boolean)});
 verifySeal(root,json(root,dir+'/freeze.json'));
 check(c.freeze_sha256===sha256(readPrivate(root,'pilot/freeze.json')),'pre-calibration question freeze drift');
 const packet=json(root,dir+'/packet.json');
 check(c.packet_sha256===sha256(readPrivate(root,dir+'/packet.json'))&&c.rubric_sha256===sha256(canonical(packet.rubric)),'calibration packet drift');
 check(packet.anchors.length===8&&c.labels.every(l=>packet.anchors.some(a=>a.id===l.id)),'anchor identity');
 const values={};
 for(const [role,pin] of [['judge',c.judge],['reviewer',c.reviewer]]){
  const p=dir+'/'+role,r=json(root,p+'-result.json');
  check(r.status==='answered'&&!r.stop&&!r.protocol_violation&&r.session_id===pin.session_id&&r.model===pin.model&&r.family===pin.family,'calibration call failed');
  const prompt=readPrivate(root,p+'-prompt.txt'),raw=readPrivate(root,p+'-stdout.json');
  check(prompt.toString()===beamPrompt(calibrationPrompt(packet),CALIBRATION_SCHEMA)&&sha256(prompt)===r.prompt_sha256&&sha256(raw)===r.output_sha256,'calibration context drift');
  if(role==='judge'){
   const i=r.isolation,l=json(root,p+'-launch.json');check(i?.inspected&&i.requests===1&&i.assistants===1&&i.compactions===0&&i.tool_requests===0&&i.tool_executions===0&&l.host==='api.reflection.ai'&&l.args[l.args.indexOf('--max-iterations')+1]==='1'&&l.args[l.args.indexOf('--approval-mode')+1]==='approve'&&l.permission_mode==='approve','judge isolation');
   values[role]=parseBeam(raw.toString(),CALIBRATION_SCHEMA);
  }else{
   const events=raw.toString().trim().split('\n').map(JSON.parse);check(events.find(e=>e.type==='thread.started')?.thread_id===pin.session_id&&!events.some(e=>e.type==='item.completed'&&!['agent_message','reasoning'].includes(e.item.type)),'reviewer isolation');
   values[role]=parseBeam(readPrivate(root,p+'-reply.json').toString(),CALIBRATION_SCHEMA);
   check(events.some(e=>e.type==='item.completed'&&e.item.type==='agent_message'&&canonical(JSON.parse(e.item.text))===canonical(values[role])),'review reply transcript mismatch');
  }
  check(values[role].attestation&&canonical(values[role].labels)===canonical(role==='judge'?c.judge_labels:c.labels),'calibration labels drift');
 }
 check(c.signature_sha256===sha256(canonical({judge_session:c.judge.session_id,reviewer_session:c.reviewer.session_id,packet_sha256:c.packet_sha256,judge:values.judge,reviewer:values.reviewer})),'calibration signature');
 check(registrationText.includes(sha256(readPrivate(root,dir+'/return.json'))),'registration calibration hash missing');
 return {verdict:'calibration-verified',agreement:c.agreement,disagreements:c.disagreements,judge_family:'Beam',reviewer_family:'GPT'};
}
export function ra5EvidenceFiles(root){
 return ['pilot/ra5/registration.md','pilot/ra5/registration.json','pilot/ra5/i1/registration-freeze.json','pilot/ra5/i1/resolution.json','pilot/ra5/author-accounting/registration.md','pilot/ra5/author-accounting/registration.json','pilot/ra5/author-accounting/registration-freeze.json',...attempts(root).filter(a=>a.provider).flatMap(a=>[`authoring/attempt-${a.attempt}-result.json`])];
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try{const [mode,root]=process.argv.slice(2);check(['draft','seal','verify'].includes(mode),'pilot mode required');console.log(canonical(mode==='draft'?draftQuestions(root):mode==='seal'?freezePilot(root):verifyPilot(root)));}catch(e){console.error('freeze failed: '+e.message);process.exitCode=1;}
}
