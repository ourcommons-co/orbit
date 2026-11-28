// Honest S5 authoring checkpoints; no terminal disposition is inferred from unfinished work.
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonical, sha256, readPrivate } from './extract.mjs';
import { json, writeJSON, sealFiles, verifySeal } from './library.mjs';
import { LIMITS, PREFIX, verifyRegistration, authorLedger, decisions } from './confirmation.mjs';
import { section } from './sample.mjs';
import { AUTHOR_SCHEMA, promptFor, validateDraft } from './author.mjs';
import { beamPrompt, parseBeam, BEAM_MODEL } from './beam.mjs';
import { aggregateIsolation, aggregateUsage } from '../../../lib/mirror-adapter.mjs';
const need=(v,m)=>{if(!v)throw new Error(m);};
const same=(a,b,m)=>need(canonical(a)===canonical(b),m);
const keys=(v,expected)=>need(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===[...expected].sort().join(','),'checkpoint field allowlist');
const REASONS=['authoring-in-progress','author-allowance-unfillable','provider-interruption'];
export function authorCounts(ledger) {
  const count=f=>ledger.filter(f).length;
  return {attempts:ledger.length,accepted:count(a=>a.decision==='accepted'),rejected:count(a=>a.decision==='rejected'),failed:count(a=>a.status==='failed'),interrupted:count(a=>a.status==='interrupted'),pending_review:count(a=>a.decision==='pending'),answers:0,judgments:0};
}
export function validateS5Checkpoint(record,{checkpoint=false,disposition}={}) {
  need(checkpoint&&disposition==='interrupted','S5 authoring is interrupted; --checkpoint is required and closure is unavailable');
  keys(record,['schema_version','stage','phase','disposition','complete','n','s4_verdict','operator_continuation','eligibility','limits','counts','reason','resources','retrieval_coverage','checkpoint_sha256','evidence_sha256']);
  need(record.schema_version===1&&record.stage==='S5'&&record.phase==='authoring'&&record.disposition==='interrupted'&&record.complete===false,'invalid authoring checkpoint');
  need(record.n===78&&record.s4_verdict==='inconclusive'&&record.operator_continuation===true&&record.eligibility==='clean-sections','changed registered follow-up');
  same(record.limits,LIMITS,'limit drift');need(REASONS.includes(record.reason),'unknown interruption reason');
  keys(record.counts,['attempts','accepted','rejected','failed','interrupted','pending_review','answers','judgments']);
  const c=record.counts;need(Object.values(c).every(x=>Number.isInteger(x)&&x>=0),'invalid counts');
  need(c.attempts===c.accepted+c.rejected+c.failed+c.interrupted+c.pending_review&&c.attempts<=85&&c.accepted<=78&&c.answers===0&&c.judgments===0,'authoring counts inconsistent');
  if(record.reason==='author-allowance-unfillable')need(85-c.attempts<78-c.accepted&&c.pending_review===0,'allowance is still fillable');
  if(record.reason==='provider-interruption')need(c.interrupted>0,'provider interruption evidence missing');
  need(record.retrieval_coverage===null,'unmeasured coverage is not zero');
  keys(record.resources,['active_seconds','reported_usd','known_reported_usd','unknown_cost_calls','input_tokens','cached_input_tokens','output_tokens','unknown_usage_calls']);
  const r=record.resources;need(Number.isFinite(r.active_seconds)&&r.active_seconds>=0&&r.active_seconds<=86400&&Number.isFinite(r.known_reported_usd)&&r.known_reported_usd>=0&&r.known_reported_usd<=40,'invalid cost or duration');
  need(['unknown_cost_calls','input_tokens','cached_input_tokens','output_tokens','unknown_usage_calls'].every(k=>Number.isSafeInteger(r[k])&&r[k]>=0),'invalid usage');
  need(r.unknown_cost_calls<=c.attempts&&r.unknown_usage_calls<=c.attempts,'invalid missingness');
  need(r.reported_usd===(r.unknown_cost_calls?null:r.known_reported_usd),'unknown cost presented as known');
  for(const h of [record.checkpoint_sha256,record.evidence_sha256])need(/^[a-f0-9]{64}$/.test(h),'missing evidence hash');
  return {stage:'S5',disposition:'interrupted',verdict:'checkpoint-verified-not-complete',author_attempts:c.attempts,accepted:c.accepted,private_evidence:'not checked'};
}
export function auditAuthors(root) {
  verifyRegistration(root);const allocation=json(root,PREFIX+'/allocation.json'),ledger=decisions(root,authorLedger(root)),paths=[PREFIX+'/registration-freeze.json',PREFIX+'/registration.json',PREFIX+'/allocation.json'];
  const completed=new Set(),used=new Set(),sessions=new Set();
  for(const [i,a] of ledger.entries()) {
    need(['draft','rejected','failed','interrupted'].includes(a.status),'unknown attempt status');
    const prefix=`${PREFIX}/authoring/attempt-${a.attempt}`,launch=json(root,prefix+'-launch.json');
    const slot=allocation.slots.find(s=>!completed.has(s.qid)),candidate=allocation.frames.find(f=>f.source_id===slot?.source_id)?.candidates.find(c=>!used.has(c.section_id));
    need(slot&&candidate&&slot.qid===a.qid&&candidate.section_id===a.section_id,'attempt order or replacement drift');
    need(85-i>=78-completed.size,'attempt launched after allowance became unfillable');
    need(launch.attempt===a.attempt&&launch.qid===a.qid&&launch.section_id===a.section_id&&launch.started===a.started&&launch.timeout_ms===180000,'launch binding drift');
    need(launch.registration_sha256===sha256(readPrivate(root,PREFIX+'/registration.json')),'launch registration drift');
    need(launch.provider==='reflection'&&launch.model===BEAM_MODEL&&new URL(launch.endpoint).hostname==='api.reflection.ai','launch pin drift');
    const {body}=section(root,candidate),prompt=beamPrompt(promptFor(body),AUTHOR_SCHEMA);
    need(readPrivate(root,prefix+'-prompt.txt').toString()===prompt&&sha256(prompt)===a.prompt_sha256&&a.prompt_sha256===launch.prompt_sha256,'prompt drift');
    need(sha256(readPrivate(root,prefix+'-stdout.txt'))===a.output_sha256,'raw output drift');
    need(Number.isFinite(a.active_seconds)&&a.active_seconds>=0&&a.active_seconds===(Date.parse(a.finished)-Date.parse(a.started))/1000,'duration drift');
    if(a.session_id){need(!sessions.has(a.session_id),'author session reused');sessions.add(a.session_id);}
    const nativePath=`${PREFIX}/native/attempt-${a.attempt}.json`,native=json(root,nativePath);
    need(native.session_id===a.session_id&&Array.isArray(native.entries),'native session binding drift');
    const entries=native.entries.map(e=>({...e,payload:Buffer.from(e.payload,'base64')}));
    same(aggregateIsolation(entries),a.isolation,'native isolation replay drift');
    for(const [k,v] of Object.entries(aggregateUsage(entries)))same(v,a.usage[k],'native usage replay drift');
    paths.push(nativePath);
    if(a.status==='draft') {
      const draft=json(root,a.draft_path);same(draft,parseBeam(readPrivate(root,prefix+'-stdout.txt').toString(),AUTHOR_SCHEMA),'draft/raw mismatch');validateDraft(draft,body);
      const iso=a.isolation;need(iso?.inspected&&iso.malformed===0&&iso.requests===1&&iso.assistants===1&&iso.compactions===0&&iso.tool_requests===0&&iso.tool_executions===0,'invalid draft isolation');
      paths.push(a.draft_path);if(a.review_path)paths.push(a.review_path);
    }
    if(a.decision==='accepted')completed.add(a.qid);
    if(['accepted','rejected'].includes(a.decision))used.add(a.section_id);
    need(a.decision!=='pending'||i===ledger.length-1,'unreviewed draft followed by another call');
    need(a.status!=='interrupted'||i===ledger.length-1,'unresolved interruption followed by another call');
    const freeze=`${PREFIX}/authoring/freeze-${a.attempt}.json`;verifySeal(root,json(root,freeze));paths.push(freeze,...json(root,freeze).files.map(f=>f[0]));
  }
  const dir=join(root,PREFIX,'authoring'),launches=existsSync(dir)?readdirSync(dir).filter(f=>/^attempt-\d+-launch\.json$/.test(f)):[];
  need(launches.length===ledger.length,'unfinished launch requires reconciliation');
  for(const phase of ['answers','judgments'])need(!existsSync(join(root,PREFIX,phase))||readdirSync(join(root,PREFIX,phase)).length===0,'authoring checkpoint cannot omit outcomes');
  return {ledger,paths,counts:authorCounts(ledger)};
}
function resources(ledger) {
  const sum=f=>ledger.reduce((s,a)=>s+f(a),0),unknown_cost_calls=ledger.filter(a=>a.reported_usd===null).length,known_reported_usd=sum(a=>a.reported_usd??0);
  return {active_seconds:sum(a=>a.active_seconds),reported_usd:unknown_cost_calls?null:known_reported_usd,known_reported_usd,unknown_cost_calls,input_tokens:sum(a=>a.usage?.tokens?.input??0),cached_input_tokens:sum(a=>a.usage?.tokens?.cache_read??0),output_tokens:sum(a=>a.usage?.tokens?.output??0),unknown_usage_calls:ledger.filter(a=>!a.usage?.tokens).length};
}
export function writeS5Checkpoint(root,reason) {
  const {ledger,paths,counts}=auditAuthors(root),dir=join(root,PREFIX,'checkpoints'),number=existsSync(dir)?readdirSync(dir).filter(f=>/^\d{3}\.json$/.test(f)).length+1:1,path=`${PREFIX}/checkpoints/${String(number).padStart(3,'0')}.json`;
  const record={schema_version:1,stage:'S5',phase:'authoring',disposition:'interrupted',complete:false,n:78,s4_verdict:'inconclusive',operator_continuation:true,eligibility:'clean-sections',limits:LIMITS,counts,reason,resources:resources(ledger),retrieval_coverage:null};
  const seal=sealFiles(root,paths),privateRecord={record,seal,recorded_at:new Date().toISOString()};
  validateS5Checkpoint({...record,checkpoint_sha256:'0'.repeat(64),evidence_sha256:seal.sha256},{checkpoint:true,disposition:'interrupted'});
  writeJSON(root,path,privateRecord);return {...record,checkpoint_sha256:sha256(readPrivate(root,path)),evidence_sha256:seal.sha256};
}
export function verifyS5Checkpoint(root,record,options) {
  const status=validateS5Checkpoint(record,options),dir=join(root,PREFIX,'checkpoints');
  const files=readdirSync(dir).filter(f=>/^\d{3}\.json$/.test(f)).sort(),path=PREFIX+'/checkpoints/'+files.at(-1),saved=json(root,path);
  need(sha256(readPrivate(root,path))===record.checkpoint_sha256,'checkpoint binding drift');verifySeal(root,saved.seal);
  same(record,{...saved.record,checkpoint_sha256:sha256(readPrivate(root,path)),evidence_sha256:saved.seal.sha256},'public/private checkpoint mismatch');
  const actual=auditAuthors(root);same(actual.counts,record.counts,'checkpoint counts drift');same(resources(actual.ledger),record.resources,'checkpoint usage drift');
  return {...status,private_evidence:'verified'};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try{const [command,root,reason]=process.argv.slice(2);need(command==='write','usage: write <private root> <reason>');console.log(canonical(writeS5Checkpoint(root,reason)));}
  catch(e){console.error('S5 checkpoint failed: '+e.message);process.exitCode=1;}
}
