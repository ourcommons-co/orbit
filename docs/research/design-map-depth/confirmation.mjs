// S5 authoring boundary. Later exposure requires a separately sealed phase gate.
import { existsSync, readFileSync, readdirSync, statSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { launchPlan, readExecOutcome, readSessionUsageSync, readSessionIsolationSync } from '../../../lib/mirror-adapter.mjs';
import { canonical, sha256, readPrivate } from './extract.mjs';
import { json, writeJSON, writePrivate, sealFiles, verifySeal } from './library.mjs';
import { section, overlap } from './sample.mjs';
import { AUTHOR_SCHEMA, promptFor, validateDraft } from './author.mjs';
import { BEAM_MODEL, beamPrompt, parseBeam, verifyBeamPlan, refusal } from './beam.mjs';

const need=(v,m)=>{if(!v)throw new Error(m);};
export const PREFIX='confirmation/s5';
export const digest=v=>sha256(canonical(v));
export const LIMITS=Object.freeze({n:78,authors:85,answers:156,judgments:156,answer_attempts:171,judge_attempts:171,review_turns:4,reported_usd:40,retrieval_usd:2,timeout_ms:180000,active_seconds:86400});
export function stageRank(items,purpose='sample',id=x=>x.section_id) {
  const key=x=>digest(['design-map-depth-20261031','confirmation',purpose,id(x)]);
  return [...items].sort((a,b)=>key(a).localeCompare(key(b))||id(a).localeCompare(id(b)));
}
export function allocateFresh(books,inventory,used,n) {
  need(Number.isInteger(n)&&n>0&&n<=200,'invalid fixed n');
  need(books.length===10&&new Set(books.map(b=>b.source_id)).size===10,'ten distinct books required');
  need(new Set(inventory.map(x=>x.section_id)).size===inventory.length,'duplicate inventory section');
  const allocations=[],frames=[],slots=[];
  for(const [era,total,count] of [['recent',Math.round(2*n/3),7],['classic',n-Math.round(2*n/3),3]]) {
    const group=books.filter(b=>b.cohort===era);need(group.length===count,'era frame mismatch');
    const cap=Math.ceil(total/count);
    for(const [i,b] of group.entries()) {
      const quota=Math.floor(total/count)+(i<total%count?1:0),fresh=[];
      const candidates=stageRank(inventory.filter(x=>x.source_id===b.source_id&&x.clean&&x.role==='study'&&b.section_ids.includes(x.section_id)));
      for(const row of candidates) {
        need(row.spans?.length&&row.spans.every(s=>Number.isInteger(s.start)&&Number.isInteger(s.end)&&s.end>=s.start)&&row.spans.some(s=>s.end>s.start),'source spans required');
        if(used.some(x=>x.section_id===row.section_id||overlap(x,row))||fresh.some(x=>overlap(x,row)))continue;
        fresh.push(row);
      }
      allocations.push({source_id:b.source_id,era,quota,cap,available:fresh.length});
      frames.push({source_id:b.source_id,era,candidates:fresh});
      for(let k=0;k<quota;k++)slots.push({qid:'c'+String(slots.length+1).padStart(3,'0'),source_id:b.source_id,era});
    }
  }
  return {n,allocations,frames,slots,feasible:allocations.every(a=>a.available>=a.quota)};
}
export function allowance(kind,attempted,retained,n=LIMITS.n) {
  need(Number.isInteger(n)&&n>0&&n<=200,'invalid fixed n');
  const target=kind==='author'?n:2*n,cap=kind==='author'?n+Math.floor(n/10):Math.floor(2.2*n);
  need(['author','answer','judge'].includes(kind)&&Number.isInteger(attempted)&&Number.isInteger(retained)&&attempted>=retained&&retained>=0&&retained<=target&&attempted<=cap,'invalid attempt accounting');
  need(cap-attempted>=target-retained,'remaining allowance cannot fill fixed quota');
  need(attempted<cap,'attempt ceiling exhausted');
  return {target,cap};
}
export function dailyCapacity(records,{inputReserve,outputReserve,now=Date.now()}) {
  const day=new Date(now).toISOString().slice(0,10),seen=new Set(),daily=[];
  for(const r of records.filter(r=>r.started?.startsWith(day))) {
    if(r.session_id&&seen.has(r.session_id))continue;
    if(r.session_id)seen.add(r.session_id);
    daily.push(r);
  }
  need(daily.every(r=>r.usage?.tokens&&['input','cache_read','output'].every(k=>Number.isFinite(r.usage.tokens[k])&&r.usage.tokens[k]>=0)),'daily provider usage unknown');
  const input=daily.reduce((s,r)=>s+r.usage.tokens.input+r.usage.tokens.cache_read,0),output=daily.reduce((s,r)=>s+r.usage.tokens.output,0);
  need(inputReserve>=0&&outputReserve>0&&input+inputReserve<=10000000&&output+outputReserve<=1000000,'daily provider reserve exhausted');
  return {day,recorded_input_including_cache:input,recorded_output:output,input_reserve:inputReserve,output_reserve:outputReserve,unknown:0};
}
export function authorLedger(root) {
  const dir=join(root,PREFIX,'authoring');if(!existsSync(dir))return [];
  const files=readdirSync(dir).filter(n=>/^attempt-\d+\.json$/.test(n)).sort((a,b)=>Number(a.match(/\d+/)[0])-Number(b.match(/\d+/)[0]));
  return files.map((p,i)=>{const r=json(root,PREFIX+'/authoring/'+p);need(r.attempt===i+1,'noncontiguous attempts');return r;});
}
export function decisions(root,ledger) {
  return ledger.map(a=>{
    const path=`${PREFIX}/authoring/review-${a.attempt}.json`;
    if(!existsSync(join(root,path)))return {...a,decision:a.status==='draft'?'pending':a.status};
    const r=json(root,path),{signature_sha256,...signed}=r;
    need(signature_sha256===digest(signed)&&r.attempt===a.attempt&&r.draft_sha256===sha256(readPrivate(root,a.draft_path)),'review binding drift');
    need(['accepted','rejected'].includes(r.decision)&&r.reason&&r.supervisor&&typeof r.source_supported==='boolean'&&typeof r.fresh_procedure==='boolean'&&typeof r.application==='boolean','review incomplete');
    need(r.decision!=='accepted'||r.source_supported&&r.fresh_procedure&&r.application,'unqualified draft accepted');
    return {...a,decision:r.decision,review_path:path};
  });
}
export function inputs(root) {
  const h=json(root,'final-sub/handoff.json');
  const inventory=json(root,h.canonical_inventory).filter(x=>x.clean).map(row=>({...row,spans:section(root,row).meta.source_spans.map(({start,end})=>({start,end}))}));
  const used=[];let i=1;
  while(existsSync(join(root,`authoring/attempt-${i}.json`))) {
    const a=json(root,`authoring/attempt-${i++}.json`),row=inventory.find(x=>x.section_id===a.section_id);
    need(row,'previous authored section missing');used.push(row);
  }
  return {h,inventory,used};
}
const RUNTIME=['confirmation.mjs','author.mjs','beam.mjs','sample.mjs','extract.mjs','library.mjs'];
export function runtimeHashes() {
  const base=new URL('../../../',import.meta.url),seen=new Map();
  const visit=url=>{
    const path=fileURLToPath(url).slice(fileURLToPath(base).length);if(seen.has(path))return;
    const bytes=readFileSync(url);seen.set(path,sha256(bytes));
    for(const match of bytes.toString().matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.{1,2}\/[^'"]+\.mjs)['"]/g))visit(new URL(match[1],url));
  };
  for(const p of RUNTIME)visit(new URL(p,import.meta.url));
  return Object.fromEntries([...seen].sort(([a],[b])=>a.localeCompare(b)));
}
export function register(root,{preflight,eligibility}) {
  verifySeal(root,json(root,preflight+'/freeze.json'));verifySeal(root,json(root,'pilot/s4/completion-freeze.json'));
  const commit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
  const regPath='docs/research/design-map-depth/confirmation-registration.md',reg=execFileSync('git',['show',`${commit}:${regPath}`]);
  need(reg.equals(readFileSync(new URL('./confirmation-registration.md',import.meta.url))),'registration must be committed');
  for(const [p,hash] of Object.entries(runtimeHashes()))need(sha256(execFileSync('git',['show',`${commit}:${p}`]))===hash,'author implementation must be committed');
  const operator=json(root,preflight+'/operator-decision.json');need(operator.stage==='S5'&&operator.n===78&&operator.s4_verdict_unchanged==='inconclusive','operator continuation missing');
  const choice=json(root,eligibility);need(choice.policy==='S5-clean-sections'&&choice.operator_instruction==='You decide.'&&choice.no_answer_exposure===true,'eligibility decision missing');
  const {h,inventory,used}=inputs(root),allocation=allocateFresh(h.books,inventory,used,LIMITS.n);
  need(allocation.feasible,'insufficient fresh section capacity');
  const earlier=json(root,preflight+'/material-preflight.json').clean_section_scenario;
  for(const a of earlier.allocations)need(canonical(allocation.frames.find(f=>f.source_id===a.source_id).candidates.slice(0,a.selected.length).map(x=>x.section_id))===canonical(a.selected),'preflight candidate order changed');
  const calibration=json(root,'review/ra5-calibration/return.json');need(calibration.agreement===8&&calibration.disagreements===0,'calibration failed');
  const paths=[preflight+'/freeze.json',preflight+'/operator-decision.json',eligibility,'pilot/s4/completion-freeze.json','pilot/s4/sizing.json','final-sub/handoff.json','final-sub/completion-freeze.json',h.canonical_inventory,'pilot/selection.json','pilot/reserves.json',h.study_index.path,h.snapshot.path+'/index.json','review/ra5-calibration/return.json','review/ra5-calibration/packet.json',...inventory.map(x=>x.file)];
  for(let i=1;i<=used.length;i++){paths.push(`authoring/attempt-${i}.json`);const a=json(root,`authoring/attempt-${i}.json`);if(a.draft_path)paths.push(a.draft_path);}
  writePrivate(root,PREFIX+'/registration.md',reg);
  writeJSON(root,PREFIX+'/allocation.json',allocation);
  writeJSON(root,PREFIX+'/registration.json',{version:1,stage:'S5',phase:'authoring',commit,registered_at:new Date().toISOString(),limits:LIMITS,eligibility,operator:preflight+'/operator-decision.json',registration_sha256:sha256(reg),implementation:runtimeHashes(),model_defaults:json(root,preflight+'/reflection-headroom.json').model,inputs:sealFiles(root,paths),reviewer:{family:'GPT',model:'gpt-6.1-sol',effort:'high',max_turns:4},judge:{family:'Beam',model:BEAM_MODEL},answers_authorized:false});
  writeJSON(root,PREFIX+'/registration-freeze.json',sealFiles(root,[PREFIX+'/registration.md',PREFIX+'/allocation.json',PREFIX+'/registration.json']));
  return {registered:true,n:LIMITS.n,answers_authorized:false};
}
export function verifyRegistration(root) {
  verifySeal(root,json(root,PREFIX+'/registration-freeze.json'));
  const r=json(root,PREFIX+'/registration.json');verifySeal(root,r.inputs);
  need(r.stage==='S5'&&r.phase==='authoring'&&r.answers_authorized===false&&canonical(r.limits)===canonical(LIMITS),'registration limits drift');
  need(canonical(r.implementation)===canonical(runtimeHashes()),'registered author implementation drift');
  const {h,inventory,used}=inputs(root),allocation=allocateFresh(h.books,inventory,used,LIMITS.n);
  need(canonical(allocation)===canonical(json(root,PREFIX+'/allocation.json')),'allocation drift');
  return r;
}
function historicCalls(root) {
  const prior=[],dir=join(root,'pilot/ra5/calls');
  if(existsSync(dir))for(const f of readdirSync(dir).filter(f=>f.endsWith('-result.json')))prior.push(json(root,'pilot/ra5/calls/'+f));
  const s3=join(root,'pilot/s3/attempts/judge');
  if(existsSync(s3))for(const f of readdirSync(s3).filter(f=>/^\d{3}-result\.json$/.test(f))) {
    const p='pilot/s3/attempts/judge/'+f,r=json(root,p),launch=p.replace('-result.json','-launch.json');
    prior.push({...r,started:json(root,launch).started});
  }
  return prior;
}
export async function authorHeadroom(root,prompt,{fetchImpl=fetch,now=Date.now()}={}) {
  const r=json(root,PREFIX+'/registration.json');
  const response=await fetchImpl('https://api.reflection.ai/openai/v1/models',{headers:{Authorization:`Bearer ${process.env.REFLECTION_API_KEY}`},signal:AbortSignal.timeout(15000)});
  need(response.status===200,'Reflection availability refused');
  const model=(await response.json()).data?.find(m=>m.id===BEAM_MODEL),request_remaining=Number(response.headers.get('x-ratelimit-remaining-requests'));
  need(model&&request_remaining>=1,'Reflection headroom unavailable');
  for(const key of ['id','context_length','max_output_tokens','default_parameters','reasoning'])need(canonical(model[key])===canonical(r.model_defaults[key]),'Reflection defaults drift');
  const capacity=dailyCapacity([...historicCalls(root),...authorLedger(root)],{now,inputReserve:Buffer.byteLength(prompt)+4096,outputReserve:model.max_output_tokens});
  return {at:new Date(now).toISOString(),available:true,provider:'reflection',request_remaining,model_defaults_sha256:digest(r.model_defaults),...capacity};
}
export function validateIsolation(out,record,scratch) {
  const i=record.isolation;
  need(i?.inspected&&i.malformed===0&&i.tool_requests===0&&i.tool_executions===0&&i.requests<=1&&i.assistants<=1&&i.compactions===0,'provider isolation failure');
  need(out.session&&record.usage?.tokens&&record.usage.models.every(m=>m===BEAM_MODEL)&&record.usage.apis.every(a=>a==='reflection'),'provider usage or session missing');
  need(readdirSync(scratch).length===0,'scratch mutation');
  if(out.state==='answered')need(i.requests===1&&i.assistants===1,'single inference not evidenced');
}
export async function authorOne(root,{scratch,invoke=spawnSync,headroom=authorHeadroom,usage=readSessionUsageSync,inspect=readSessionIsolationSync,build=launchPlan}={}) {
  const registration=verifyRegistration(root),ledger=decisions(root,authorLedger(root));
  need(!ledger.some(a=>a.decision==='pending'),'parent draft review required before another wave');
  need(!ledger.some(a=>a.status==='interrupted'),'interrupted call requires a recorded prospective resolution');
  const completed=new Set(ledger.filter(a=>a.decision==='accepted').map(a=>a.qid));
  const allocation=json(root,PREFIX+'/allocation.json'),slot=allocation.slots.find(s=>!completed.has(s.qid));
  if(!slot)return {complete:true,accepted:completed.size};
  allowance('author',ledger.length,completed.size);
  need(ledger.reduce((s,a)=>s+(a.reported_usd??0),0)<LIMITS.reported_usd,'reported provider cost exhausted');
  need(ledger.reduce((s,a)=>s+a.active_seconds,0)<LIMITS.active_seconds,'active execution exhausted');
  const used=new Set(ledger.filter(a=>a.status==='rejected'||a.decision==='accepted'||a.decision==='rejected').map(a=>a.section_id));
  const candidate=allocation.frames.find(f=>f.source_id===slot.source_id).candidates.find(c=>!used.has(c.section_id));need(candidate,'source reserves exhausted');
  const {body}=section(root,candidate),input=beamPrompt(promptFor(body),AUTHOR_SCHEMA),attempt=ledger.length+1,prefix=`${PREFIX}/authoring/attempt-${attempt}`;
  const available=await headroom(root,input);need(available.available===true,'provider headroom unavailable');
  writeJSON(root,prefix+'-headroom.json',available);
  need(scratch,'trusted private scratch required');scratch=realpathSync(scratch);
  need((statSync(scratch).mode&0o777)===0o700&&readdirSync(scratch).length===0,'empty private scratch required');
  const plan=build({brief:input,worktree:scratch,provider:'reflection',model:BEAM_MODEL,permissionMode:'approve',maxIterations:1,env:process.env});verifyBeamPlan(plan,scratch);
  const started=new Date().toISOString();
  writePrivate(root,prefix+'-prompt.txt',input);
  writeJSON(root,prefix+'-launch.json',{...plan.record,args:plan.args,attempt,qid:slot.qid,section_id:candidate.section_id,prompt_sha256:sha256(input),started,timeout_ms:LIMITS.timeout_ms,registration_sha256:sha256(readPrivate(root,PREFIX+'/registration.json'))});
  let result;try{result=invoke(plan.command,plan.args,{cwd:plan.cwd,env:plan.env,input,encoding:'utf8',timeout:LIMITS.timeout_ms,killSignal:'SIGKILL',maxBuffer:4e6});}catch(e){result={status:null,stdout:'',stderr:e.message};}
  const finished=new Date().toISOString();writePrivate(root,prefix+'-stdout.txt',result.stdout??'');writePrivate(root,prefix+'-stderr.txt',result.stderr??'');
  const out=readExecOutcome({stdout:result.stdout,stderr:result.stderr,code:result.status,signal:result.signal});
  const record={attempt,qid:slot.qid,section_id:candidate.section_id,status:'interrupted',failure:null,started,finished,active_seconds:(Date.parse(finished)-Date.parse(started))/1000,provider:'reflection',model:BEAM_MODEL,family:'Beam',session_id:out.session,usage:null,isolation:null,reported_usd:null,draft_path:null,prompt_sha256:sha256(input),output_sha256:sha256(result.stdout??'')};
  try {
    record.usage=out.session?usage({session:out.session,env:process.env}):null;record.isolation=out.session?inspect({session:out.session,env:process.env}):null;
    validateIsolation(out,record,scratch);
    need(!ledger.some(a=>a.session_id===out.session),'session reuse');
    need(!refusal(result.stderr??'')&&!refusal(out.state==='answered'?'':result.stdout??''),'quota or rate refusal');
    need(!['credentials','approval','consent','startup'].includes(out.failure?.kind),'provider access refused');
    record.status='failed';need(out.state==='answered','provider transport failure');
    const draft=parseBeam(out.answer,AUTHOR_SCHEMA);validateDraft(draft,body);
    record.status=draft.status==='reject'?'rejected':'draft';record.failure=draft.status==='reject'?draft.reason:null;
    if(record.status==='draft'){record.draft_path=prefix+'-draft.json';writeJSON(root,record.draft_path,draft);}
  }catch(e){record.failure=e.message;}
  // The operator-trusted scratch is shared sequentially; never delete it or unexpected output.
  if(readdirSync(scratch).length)record.retained_scratch=scratch;
  writeJSON(root,prefix+'.json',record);
  return {attempt,status:record.status,accepted:completed.size,failure:record.failure};
}
export function checkpoint(root) {
  verifyRegistration(root);const ledger=decisions(root,authorLedger(root));
  return {stage:'S5',disposition:'interrupted',complete:false,n:LIMITS.n,author_attempts:ledger.length,accepted:ledger.filter(a=>a.decision==='accepted').length,pending_review:ledger.filter(a=>a.decision==='pending').length,rejected:ledger.filter(a=>a.decision==='rejected').length,failed:ledger.filter(a=>['failed','interrupted'].includes(a.status)).length,answers:0,judgments:0};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const [command,root,...args]=process.argv.slice(2);
    if(command==='register')console.log(canonical(register(root,{preflight:args[0],eligibility:args[1]})));
    else if(command==='author')console.log(canonical(await authorOne(root,{scratch:args[0]})));
    else if(command==='verify'){need(args.includes('--checkpoint'),'unfinished S5 requires --checkpoint; closure is not implemented');console.log(canonical(checkpoint(root)));}
    else throw new Error('supported commands: register, author, verify --checkpoint');
  }catch(e){console.error('S5 stopped: '+e.message);process.exitCode=1;}
}
