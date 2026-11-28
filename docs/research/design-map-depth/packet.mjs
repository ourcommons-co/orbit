// Descriptive coverage and a blind review packet; no efficacy decisions in S3.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readdirSync } from 'node:fs';
import { canonical, sha256 } from './extract.mjs';
import { json, writeJSON, writePrivate, sealFiles, verifySeal } from './library.mjs';
import { section } from './sample.mjs';
import { ensure, hash, shuffled, attempts, validateExposure, verifyImplementation } from './run.mjs';
import { LABELS } from './judge.mjs';

export function factCoverage(fact,quote,sections) {
  ensure(quote&&sha256(quote)===fact.support.sha256,'frozen support span drift');
  const witnesses=sections.flatMap(s=>{
    const start=s.payload.indexOf(quote);
    return start<0?[]:[{section_id:s.section_id,payload_sha256:s.payload_sha256,start,end:start+quote.length,sha256:sha256(quote)}];
  });
  return {fact_id:fact.fact_id,required:fact.required,status:witnesses.length?'supported':'unresolved',witnesses,
    assessor:'parent-session mechanical replay of S2-approved exact supporting span; unmatched equivalents require semantic review'};
}
export function annotateCoverage(root) {
  verifyImplementation(json(root,'pilot/s3/launch.json'),root);
  verifySeal(root,json(root,'pilot/s3/retrieval-freeze.json'));
  const h=json(root,'final-sub/handoff.json'),inventory=json(root,h.canonical_inventory),rows=[];
  for(const q of json(root,'pilot/questions.json')) {
    const retrieval=json(root,`pilot/s3/retrieval/${q.qid}.json`),hits=retrieval.sections.hits;
    validateExposure(retrieval);
    const quotes=new Map();
    const facts=q.facts.map(f=>{
      const row=inventory.find(r=>r.section_id===f.support.section_id);ensure(row,'support section missing');
      // S2 freezes support offsets in Unicode code points, not UTF-16 code units.
      const body=section(root,row).body,quote=[...body].slice(f.support.start,f.support.end).join('');
      quotes.set(f.fact_id,quote);
      return factCoverage(f,quote,hits);
    });
    const required=facts.filter(f=>f.required);
    const arms=retrieval.contexts.map(context=>({arm:context.arm,context_sha256:context.context_sha256,facts:q.facts.map(f=>context.payload
      ?factCoverage(f,quotes.get(f.fact_id),[{section_id:'complete-arm-payload',payload:context.payload,payload_sha256:context.context_sha256}])
      :{fact_id:f.fact_id,required:f.required,status:'absent',witnesses:[],assessor:'closed-book payload is empty; this says nothing about model knowledge'})}));
    rows.push({qid:q.qid,authored_section_hit:q.section_ids.some(id=>hits.some(s=>s.section_id===id)),facts,
      supported:required.filter(f=>f.status==='supported').length,required:required.length,unresolved:required.filter(f=>f.status==='unresolved').length,
      all_required_supported:required.every(f=>f.status==='supported'),scope:'section-only',arms,answers_observed:false});
  }
  writePrivate(root,'pilot/retrieval-coverage.jsonl',rows.map(canonical).join('\n')+'\n');
  writeJSON(root,'pilot/s3/coverage-freeze.json',sealFiles(root,['pilot/retrieval-coverage.jsonl']));
  return {questions:rows.length,required:rows.reduce((n,r)=>n+r.required,0),unresolved:rows.reduce((n,r)=>n+r.unresolved,0)};
}
export function reviewSelection(mapping,questions,judgments) {
  const byQuestion=new Map(questions.map(q=>[q.qid,q])),strata=new Map();
  for(const row of mapping.filter(r=>r.role==='study')) {
    const q=byQuestion.get(row.qid),key=canonical([q.era,q.tag,row.arm]);
    if(!strata.has(key))strata.set(key,[]);strata.get(key).push({...row,id:row.blind_id});
  }
  const keys=[...strata.keys()].sort((a,b)=>hash([20261031,'S3','review-stratum',a]).localeCompare(hash([20261031,'S3','review-stratum',b])));
  for(const key of keys)strata.set(key,shuffled(strata.get(key),'review-target'));
  const ten=[];
  while(ten.length<10)for(const key of keys){const row=strata.get(key).shift();if(row)ten.push(row.blind_id);if(ten.length===10)break;}
  const discordant=[];
  for(const q of questions.filter(q=>q.tag!==null)) {
    const pair=[2,3].map(arm=>mapping.find(m=>m.qid===q.qid&&m.arm===arm));
    const labels=pair.map(p=>judgments.find(j=>j.id===p.blind_id)?.label);
    ensure(labels.every(l=>LABELS.includes(l)),'judgment missing');
    if(labels[0]!==labels[1])discordant.push(...pair.map(p=>p.blind_id));
  }
  return {ten,discordant,selected:[...new Set([...ten,...discordant])]};
}
export function buildPacket(root) {
  for(const path of ['launch','retrieval','coverage','answers','judge-inputs','judgments'])verifySeal(root,json(root,`pilot/s3/${path}-freeze.json`));
  const mapping=json(root,'pilot/s3/blind-mapping.json'),inputs=json(root,'pilot/s3/judge-inputs.json');
  const judgments=inputs.targets.map(t=>json(root,`pilot/s3/judgments/${t.id}.json`));
  const selection=reviewSelection(mapping,json(root,'pilot/questions.json'),judgments);
  const packet={version:1,stage:'S3',judge:{family:'Beam',model:'Beam-1.0-501B-A23B'},reviewer:{family:'GPT',model:'gpt-6.1-sol',effort:'high',fresh_session:true,max_turns:4},
    instructions:'Independently label every supplied answer using the frozen rubric. Do not infer treatment. Preserve each target id. Record reasons and fact-level judgments. No tools or external context. Delivery is not completed review.',
    rubric:inputs.rubric,anchors:inputs.anchors,targets:shuffled(inputs.targets.filter(t=>selection.selected.includes(t.id)),'packet-order')};
  writeJSON(root,'review/pilot-packet.json',packet);
  writeJSON(root,'review/pilot-mapping.json',{mapping,selection,judge_labels:judgments.map(j=>({id:j.id,label:j.label}))});
  writeJSON(root,'review/pilot-packet-freeze.json',sealFiles(root,['review/pilot-packet.json','review/pilot-mapping.json']));
  const retrieval=json(root,'pilot/questions.json').map(q=>json(root,`pilot/s3/retrieval/${q.qid}.json`));
  writePrivate(root,'pilot/retrieval.jsonl',retrieval.map(canonical).join('\n')+'\n');
  writePrivate(root,'pilot/answers.jsonl',mapping.map(m=>canonical(json(root,`pilot/s3/answers/${m.id}.json`))).join('\n')+'\n');
  writePrivate(root,'pilot/judgments.jsonl',judgments.map(canonical).join('\n')+'\n');
  writePrivate(root,'pilot/attempts.jsonl',['answer','judge','review'].flatMap(k=>attempts(root,k)).map(canonical).join('\n')+'\n');
  const walk=path=>readdirSync(resolve(root,path),{withFileTypes:true}).flatMap(entry=>{
    ensure(!entry.isSymbolicLink(),'evidence symlink');const name=path+'/'+entry.name;return entry.isDirectory()?walk(name):[name];
  });
  writeJSON(root,'pilot/s3-completion-freeze.json',sealFiles(root,[...walk('pilot/s3'),'pilot/retrieval.jsonl','pilot/retrieval-coverage.jsonl','pilot/answers.jsonl','pilot/judgments.jsonl','pilot/attempts.jsonl','review/pilot-packet.json','review/pilot-mapping.json','review/pilot-packet-freeze.json']));
  return {stage:'S3',answers:200,judgments:200,review_targets:packet.targets.length,review_complete:false,packet_sha256:hash(packet)};
}
export function verifyS3(root) {
  verifySeal(root,json(root,'pilot/s3-completion-freeze.json'));
  for(const path of ['launch','retrieval','coverage','answers','judge-inputs','judgments'])verifySeal(root,json(root,`pilot/s3/${path}-freeze.json`));
  verifySeal(root,json(root,'review/pilot-packet-freeze.json'));
  const slots=json(root,'pilot/s3/slots.json');ensure(slots.length===200,'answer slot count');
  const sessions=new Set();
  for(const slot of slots) {
    const answer=json(root,`pilot/s3/answers/${slot.id}.json`),judge=json(root,`pilot/s3/judgments/${hash(['blind',slot.id])}.json`);
    ensure(answer.id===slot.id&&answer.qid===slot.qid&&answer.arm===slot.arm,'answer mapping drift');
    const context=json(root,`pilot/s3/retrieval/${slot.qid}.json`).contexts.find(c=>c.arm===slot.arm);
    ensure(answer.context_sha256===context.context_sha256,'answer context drift');
    for(const row of [answer,judge]){const attempt=json(root,row.attempt+'-result.json');ensure(attempt.status==='answered'&&attempt.session_id===row.session_id,'attempt/result mismatch');}
    for(const row of [answer,judge]){ensure(row.session_id&&!sessions.has(row.session_id),'session reuse');sessions.add(row.session_id);}
    ensure(LABELS.includes(judge.label),'invalid judgment');
  }
  for(const kind of ['answer','judge'])ensure(attempts(root,kind).length<=220&&attempts(root,kind).every(a=>a.result),'attempt accounting incomplete');
  return {verdict:'S3-private-verified',answers:200,judgments:200,review:'packet-delivered-not-reviewed'};
}
export function publicS3(root) {
  verifyS3(root);
  const all=['answer','judge'].flatMap(k=>attempts(root,k));
  return {schema_version:1,stage:'S3',verdict:'packet-delivered-not-reviewed',answers:200,judgments:200,
    answer_attempts:attempts(root,'answer').length,judge_attempts:attempts(root,'judge').length,
    answer_model:'gpt-6.1-sol',answer_effort:'high',judge_model:'Beam-1.0-501B-A23B',
    unknown_reported_costs:all.filter(a=>a.result.reported_usd===null).length,
    packet_sha256:sha256(canonical(json(root,'review/pilot-packet.json'))),review_complete:false};
}
export function verifyS3Public(value) {
  const keys=['schema_version','stage','verdict','answers','judgments','answer_attempts','judge_attempts','answer_model','answer_effort','judge_model','unknown_reported_costs','packet_sha256','review_complete'];
  ensure(canonical(Object.keys(value).sort())===canonical(keys.sort()),'public export allowlist');
  ensure(value.schema_version===1&&value.stage==='S3'&&value.verdict==='packet-delivered-not-reviewed'&&value.answers===200&&value.judgments===200&&value.review_complete===false,'public S3 completion');
  for(const key of ['answer_attempts','judge_attempts'])ensure(Number.isInteger(value[key])&&value[key]>=200&&value[key]<=220,'public attempts');
  ensure(value.answer_model==='gpt-6.1-sol'&&value.answer_effort==='high'&&value.judge_model==='Beam-1.0-501B-A23B','public model pins');
  ensure(Number.isInteger(value.unknown_reported_costs)&&value.unknown_reported_costs>=0&&value.unknown_reported_costs<=value.answer_attempts+value.judge_attempts&&/^[a-f0-9]{64}$/.test(value.packet_sha256),'public cost/hash');
  return {verdict:'S3-public-verified',private_evidence_checked:false};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const args=process.argv.slice(2),root=args[args.indexOf('--private')+1];ensure(args.includes('--private')&&root,'private root required');
    ensure(['coverage','build','verify'].includes(args[0]),'usage: packet.mjs coverage|build|verify --private <study>');
    console.log(canonical(({coverage:annotateCoverage,build:buildPacket,verify:verifyS3})[args[0]](root)));
  }catch(error){console.error('S3 packet stopped: '+error.message);process.exitCode=1;}
}
