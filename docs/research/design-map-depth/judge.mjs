// Blind single-answer judging with the registered Beam/Reflection boundary.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { canonical, sha256, readPrivate } from './extract.mjs';
import { json, writeJSON, writePrivate, sealFiles, verifySeal } from './library.mjs';
import { ensure, hash, shuffled, reserveAttempt, finishAttempt, attempts } from './run.mjs';
import { beamPrompt, parseBeam, verifyBeamPlan, BEAM_MODEL, refusal, rateDelay } from './beam.mjs';
import { launchPlan, preflight, readExecOutcome, readSessionUsageSync, readSessionIsolationSync } from '../../../lib/mirror-adapter.mjs';

export const LABELS=['correct','partly','wrong','unsupported'];
export const JUDGE_SCHEMA={type:'object',additionalProperties:false,required:['label','rationale','facts','unsupported_claims','suspected_unblinding'],properties:{
  label:{type:'string',enum:LABELS},rationale:{type:'string'},facts:{type:'array',items:{type:'object',additionalProperties:false,required:['id','status','rationale'],properties:{id:{type:'string'},status:{type:'string',enum:['present','absent','contradicted']},rationale:{type:'string'}}}},
  unsupported_claims:{type:'array',items:{type:'string'}},suspected_unblinding:{type:'boolean'}
}};
// Exact identifiers only; no paraphrasing, truncation, or answer-dependent edits.
export function masker(identifiers) {
  const ordered=[...new Set(identifiers.filter(x=>typeof x==='string'&&x.length>2))].sort((a,b)=>b.length-a.length||a.localeCompare(b));
  const replacements=new Map(ordered.map((s,i)=>[s,`[reference ${i+1}]`]));
  return text=>ordered.reduce((out,s)=>out.split(s).join(replacements.get(s)),String(text));
}
export function blindTarget(q,answer,mask) {
  const facts=q.facts.map((f,i)=>({id:`F${i+1}`,proposition:mask(f.proposition),required:f.required,acceptable_equivalents:f.acceptable_equivalents.map(mask)}));
  return {id:hash(['blind',answer.id]),question:mask(q.scenario+'\n\n'+q.decision_request),answer:mask(answer.answer),key:mask(q.key),acceptable_alternatives:q.acceptable_alternatives.map(mask),facts};
}
export function validateJudgment(value,target) {
  parseBeam(JSON.stringify(value),JUDGE_SCHEMA);
  ensure(value.rationale.trim()&&value.facts.length===target.facts.length,'judgment fact count');
  ensure(new Set(value.facts.map(f=>f.id)).size===target.facts.length&&value.facts.every(f=>target.facts.some(t=>t.id===f.id)&&f.rationale.trim()),'judgment facts mismatch');
  return value;
}
export function prepareJudging(root) {
  verifySeal(root,json(root,'pilot/s3/answers-freeze.json'));
  verifySeal(root,json(root,'pilot/s3/coverage-freeze.json'));
  const questions=json(root,'pilot/questions.json'),slots=json(root,'pilot/s3/slots.json');
  const h=json(root,'final-sub/handoff.json'),cards=json(root,h.snapshot.path+'/index.json');
  const identifiers=[...json(root,'final-sub/identifiers.json'),...cards.flatMap(c=>[c.code,c.title]),...questions.flatMap(q=>[q.qid,q.source_id,...q.section_ids,...q.facts.map(f=>f.fact_id)])];
  const mask=masker(identifiers),targets=slots.map(s=>blindTarget(questions.find(q=>q.qid===s.qid),json(root,`pilot/s3/answers/${s.id}.json`),mask));
  const calibration=json(root,'review/ra5-calibration/packet.json');
  writeJSON(root,'pilot/s3/judge-inputs.json',{rubric:calibration.rubric,anchors:calibration.anchors,targets:shuffled(targets,'judge-order')});
  writeJSON(root,'pilot/s3/blind-mapping.json',slots.map(s=>({...s,blind_id:hash(['blind',s.id])})));
  writeJSON(root,'pilot/s3/judge-inputs-freeze.json',sealFiles(root,['pilot/s3/judge-inputs.json','pilot/s3/blind-mapping.json']));
}
export async function beamJudgment({root,prefix,scratch,prompt,env=process.env,invoke=spawnSync,build=launchPlan,usage=readSessionUsageSync,inspect=readSessionIsolationSync}) {
  ensure(statSync(scratch).isDirectory()&&(statSync(scratch).mode&0o777)===0o700&&readdirSync(scratch).length===0,'empty private scratch required');
  const input=beamPrompt(prompt,JUDGE_SCHEMA),plan=build({brief:input,worktree:scratch,provider:'reflection',model:BEAM_MODEL,permissionMode:'approve',maxIterations:1,env});
  verifyBeamPlan(plan,scratch);
  writeJSON(root,prefix+'-launch.json',{...plan.record,args:plan.args,prompt_sha256:sha256(input)});writePrivate(root,prefix+'-prompt.txt',input);
  let response;
  try{response=invoke(plan.command,plan.args,{cwd:plan.cwd,env:plan.env,input,encoding:'utf8',timeout:0,maxBuffer:4e6});}catch(e){response={status:null,stdout:'',stderr:e.message};}
  writePrivate(root,prefix+'-stdout.txt',response.stdout??'');writePrivate(root,prefix+'-stderr.txt',response.stderr??'');
  const out=readExecOutcome({stdout:response.stdout,stderr:response.stderr,code:response.status,signal:response.signal});
  const record={status:'failed',retry:false,failure_kind:'transport',session_id:out.session,usage:null,reported_usd:null,budget_usd:null,model:BEAM_MODEL,family:'Beam'};
  let value=null;
  try {
    ensure(out.session,'Mirror session missing');
    record.usage=usage({session:out.session,env});record.isolation=inspect({session:out.session,env});
    const i=record.isolation;
    ensure(i?.inspected&&i.malformed===0&&i.tool_requests===0&&i.tool_executions===0&&i.requests<=1&&i.assistants<=1&&i.compactions===0,'Mirror isolation failure');
    ensure(!refusal(response.stderr??'')&&!refusal(out.state==='answered'?'':response.stdout??''),'Reflection quota/rate refusal');
    ensure(!['credentials','approval','consent','startup'].includes(out.failure?.kind),'Mirror access failure');
    if(out.state!=='answered'){record.retry=true;throw new Error('Mirror transport failure');}
    ensure(i.requests===1&&i.assistants===1,'single inference missing');
    ensure(record.usage?.tokens&&record.usage.models.every(m=>m===BEAM_MODEL)&&record.usage.apis.every(a=>a==='reflection'),'native usage or pin unavailable');
    ensure(readdirSync(scratch).length===0,'scratch mutation');
    record.failure_kind='schema';record.retry=true;value=parseBeam(out.answer,JUDGE_SCHEMA);
    record.status='answered';record.retry=false;record.failure_kind=null;
    record.budget_usd=0; // Registered free endpoint; reported cost remains unknown.
  }catch(e){record.failure=e.message;}
  writeJSON(root,prefix+'-result.json',record);return {value,record};
}
export async function runJudgments(root,{scratch,headroom,call=beamJudgment}) {
  verifySeal(root,json(root,'pilot/s3/judge-inputs-freeze.json'));
  const inputs=json(root,'pilot/s3/judge-inputs.json'),outputs=[];
  const priorSessions=new Set(json(root,'pilot/s3/slots.json').map(s=>json(root,`pilot/s3/answers/${s.id}.json`).session_id));
  for(const q of json(root,'pilot/questions.json'))priorSessions.add(q.author.session_id);
  for(const target of inputs.targets) {
    const path=`pilot/s3/judgments/${target.id}.json`;
    if(existsSync(join(root,path))){outputs.push(path);continue;}
    const prompt='Apply the frozen rubric independently to this one answer. Accept equivalent defensible solutions. Unsupported means not established by the key/evidence, not merely missing a citation. Score every fact, including optional facts. Do not infer treatment or source.\n'+canonical({rubric:inputs.rubric,anchors:inputs.anchors,target});
    for(;;) {
      const available=await headroom();ensure(available.available===true,'Reflection headroom unknown');
      const reserved=reserveAttempt(root,{kind:'judge',slot:target.id,input_sha256:sha256(prompt),reserve_usd:0});
      writeJSON(root,reserved.prefix+'-headroom.json',available);
      const {value,record}=await call({root,prefix:reserved.prefix+'-call',scratch,prompt});
      if(record.status==='answered') {
        try{validateJudgment(value,target);}catch(e){record.status='failed';record.retry=true;record.failure_kind='schema';record.failure=e.message;}
        if(priorSessions.has(record.session_id)||attempts(root,'judge').some(a=>a.result?.session_id===record.session_id)){record.status='failed';record.retry=false;record.failure_kind='protocol';}
      }
      finishAttempt(root,reserved.prefix,{...record,call_prefix:reserved.prefix+'-call'});
      ensure(record.status==='answered'||record.retry,'judge stopped: '+record.failure);
      if(record.status==='answered') {
        writeJSON(root,path,{id:target.id,...value,attempt:reserved.prefix,session_id:record.session_id});outputs.push(path);
        console.log(JSON.stringify({stage:'judgments',complete:outputs.length,total:200}));break;
      }
    }
  }
  writeJSON(root,'pilot/s3/judgments-freeze.json',sealFiles(root,outputs));return {judgments:outputs.length};
}
export async function reflectionHeadroom(root,scratch,{env=process.env,now=Date.now(),sleep=ms=>new Promise(r=>setTimeout(r,ms)),fetchImpl=fetch}={}) {
  const faults=preflight({env,worktree:scratch,provider:'reflection'});ensure(faults.length===0,'Mirror preflight refused');
  const oldDir=join(root,'pilot/ra5/calls');
  const prior=existsSync(oldDir)?readdirSync(oldDir).filter(n=>n.endsWith('-result.json')).map(n=>json(root,'pilot/ra5/calls/'+n)):[];
  const current=attempts(root,'judge').map(a=>({...a.result,started:a.launch.started}));
  const today=new Date(now).toISOString().slice(0,10),records=[...prior,...current].filter(r=>r.started?.startsWith(today));
  const unknown=records.filter(r=>!r.usage?.tokens).length;
  // Usage is accounting-only. Cached input does not consume the uncached allowance;
  // the provider enforces its actual quota, without a local maximum-output reserve.
  const input=records.reduce((n,r)=>n+(r.usage?.tokens?.input??0),0);
  const cached=records.reduce((n,r)=>n+(r.usage?.tokens?.cache_read??0),0);
  const output=records.reduce((n,r)=>n+(r.usage?.tokens?.output??0),0);
  const delay=rateDelay(records.flatMap(r=>[Date.parse(r.started),Date.parse(r.started)]),now);if(delay)await sleep(delay);
  const response=await fetchImpl('https://api.reflection.ai/openai/v1/models',{headers:{Authorization:`Bearer ${env.REFLECTION_API_KEY}`},signal:AbortSignal.timeout(15000)});
  ensure(response.status===200,'Reflection availability request failed');
  const model=(await response.json()).data?.find(m=>m.id===BEAM_MODEL);
  ensure(model&&model.context_length===1048576&&model.max_output_tokens===131072,'Reflection model limits drift');
  const config=json(root,'pilot/s3/launch.json');
  ensure(config.judge_defaults_sha256===hash({parameters:model.default_parameters,reasoning:model.reasoning}),'Reflection defaults drift');
  const requestRemaining=Number(response.headers.get('x-ratelimit-remaining-requests'));
  ensure(Number.isFinite(requestRemaining)&&requestRemaining>=1,'Reflection request headroom unknown');
  return {available:true,at:new Date(now).toISOString(),provider:'reflection',model:BEAM_MODEL,host:'api.reflection.ai',recorded_uncached_input:input,recorded_cached_input:cached,recorded_output:output,unknown_usage_calls:unknown,request_remaining:requestRemaining,defaults_sha256:config.judge_defaults_sha256,free_daily_input:10000000,free_daily_output:1000000,paid_fallback:false};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const args=process.argv.slice(2),root=args[args.indexOf('--private')+1],scratch=args[args.indexOf('--scratch')+1];ensure(args.includes('--private')&&root,'private root required');
    if(args[0]==='prepare'){prepareJudging(root);console.log('blind judge inputs frozen');}
    else if(args[0]==='run'){ensure(args.includes('--scratch')&&scratch,'trusted scratch required');console.log(canonical(await runJudgments(root,{scratch,headroom:()=>reflectionHeadroom(root,scratch)})));}
    else throw new Error('usage: judge.mjs prepare|run --private <study> [--scratch <trusted-empty-directory>]');
  }catch(error){console.error('S3 judging stopped: '+error.message);process.exitCode=1;}
}
