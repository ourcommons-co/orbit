#!/usr/bin/env node
// Research only. Default: offline verification. --live <registration SHA>: one paid pass over frozen inputs.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { cpus, platform, release } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256 } from './corpus.mjs';
import { HARDENED_RECIPE } from './recipe.mjs';
import { proxyFetch } from '../../lib/proxy-fetch.mjs';
import { createBudget, createJevClient, priceFor, replayKey, validateResponse,
  DOORS, OPENROUTER_MODEL, OPENROUTER_SNAPSHOT } from './typesafe.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const PATHS = Object.freeze({
  sample: 'docs/research/design-map-brief-retrieval/sample.json',
  host: 'docs/research/design-map-brief-retrieval/results.json',
  inputs: 'docs/research/design-map-brief-gate/inputs.json',
  replay: 'experiments/jev/replay/design-map-brief-gate.json',
  results: 'experiments/jev/results/design-map-brief-gate.json',
  prices: 'experiments/jev/prices.json',
});
export const CONCURRENCY = 6;
export const CEILINGS = { requests: 500, usd: 1 };
export const INPUT_SHA256 = '3dc007a3886fe736c1b5780f0795921860dcbb3d1adbfcb5636ba3585970dd87';
export const QUESTIONS = { worth_injecting: {
  type: 'noul',
  instructions: 'The state holds a software task and one retrieved catalog entry. Would including this entry verbatim in the task brief give the implementing agent directly useful guidance for this task?',
  criteria: {
    true: 'The entry gives actionable guidance that applies to the task title, summary or acceptance criteria, and its applicability conditions fit this task.',
    false: 'The entry is merely related in topic, concerns a different situation, conflicts with the task constraints, or adds no actionable guidance for this task.',
  },
} };
export const VERSION = 'design-map-brief-gate/1';
export const STATE_SHAPE = '{ task: { title, summary, criteria }, candidate: { code, title, directive, problem, applies_when, does_not_apply_when } }';
export const QUESTION_SHA256 = sha256(JSON.stringify({ version: VERSION, questions: QUESTIONS, state: STATE_SHAPE }));
export const RUBRIC = { version: VERSION, questions: QUESTIONS, sha256: QUESTION_SHA256,
  state: (query, candidate) => ({ task: JSON.parse(query).task, candidate: JSON.parse(candidate.text) }) };
const read = p => readFileSync(resolve(ROOT, p));
const json = p => JSON.parse(read(p));
const equal = (actual, expected, message) => assert.deepEqual(actual, expected, message);
const finite = n => Number.isFinite(n) && n >= 0;
const ratio = (n,d) => d ? n/d : null;
const p95 = xs => xs.length ? [...xs].sort((a,b)=>a-b)[Math.ceil(xs.length*.95)-1] : null;
const round = n => Number(n.toFixed(8));
const seededOrder = (ids,seed) => [...ids].sort((a,b)=>sha256(JSON.stringify([seed,a])).localeCompare(sha256(JSON.stringify([seed,b]))) || a.localeCompare(b));
function save(path, data) {
  const file = resolve(ROOT,path);
  writeFileSync(file+'.tmp',JSON.stringify(data,null,2)+'\n');
  renameSync(file+'.tmp',file);
}

export function labelOf(records, map, code) {
  const labels = new Set(records.filter(r=>r.map===map && r.code===code).map(r=>r.verdict));
  if (labels.size > 1) throw new Error('conflicting host labels');
  const label = [...labels][0];
  if (label === undefined) return 'unjudged';
  if (!['applied','not-applicable'].includes(label)) throw new Error('unknown host verdict');
  return label === 'applied' ? 'relevant' : 'irrelevant';
}

export function metrics(rows, threshold, tasks) {
  const kept = rows.filter(r => threshold === -Infinity || (r.score !== null && r.score >= threshold));
  const count = (list,label) => list.filter(r=>r.label===label).length;
  const relevant = count(rows,'relevant'), irrelevant = count(rows,'irrelevant');
  const tp = count(kept,'relevant'), fp = count(kept,'irrelevant');
  return { slots: rows.length, relevant, irrelevant, unjudged: count(rows,'unjudged'), injected: kept.length,
    relevant_kept: tp, irrelevant_kept: fp, unjudged_kept: count(kept,'unjudged'),
    entries_per_task: ratio(kept.length,tasks), judged_precision: ratio(tp,tp+fp),
    precision_lower_bound: ratio(tp,kept.length), relevant_retention: ratio(tp,relevant),
    irrelevant_rejection: ratio(irrelevant-fp,irrelevant) };
}

/** A single threshold, pooled across modes. The function itself excludes held-out rows. */
export function chooseThreshold(rows) {
  const dev = rows.filter(r=>r.half==='development');
  const candidates = Array.from({length:101},(_,i)=>i/100).map(threshold=>({threshold,...metrics(dev,threshold,12)}));
  const eligible = candidates.filter(m=>m.relevant_retention!==null && m.relevant_retention>=.9);
  eligible.sort((a,b)=>(b.irrelevant_rejection??0)-(a.irrelevant_rejection??0) || b.threshold-a.threshold);
  return { threshold: eligible[0]?.threshold??null, development: eligible[0]??null, candidates };
}

export function decide(m,complete) {
  if (!complete) return 'inconclusive';
  if ((m.relevant_retention!==null && m.relevant_retention<.9) ||
      (m.irrelevant_rejection!==null && m.irrelevant_rejection<.5) ||
      (m.gate_p95_ms!==null && m.gate_p95_ms>=1000)) return 'do not recommend trial';
  if ([m.relevant_retention,m.irrelevant_rejection,m.gate_p95_ms].some(v=>v===null)) return 'inconclusive';
  return 'recommend trial';
}

function sources() {
  const sample=json(PATHS.sample), host=json(PATHS.host);
  equal(sample.seed,20261027,'sample seed'); equal(sample.tasks.length,24,'sample size');
  equal(sample.tasks.map(t=>t.id),seededOrder(sample.tasks.map(t=>t.id),sample.seed),'seeded order');
  equal(host.tasks.map(t=>t.id),sample.tasks.map(t=>t.id),'host task order');
  return {sample,host};
}
export function splitOf(sample) {
  return { seed: sample.seed, development: sample.tasks.slice(0,12).map(t=>t.id), 'held-out': sample.tasks.slice(12).map(t=>t.id) };
}

export function loadInputs(inputs=json(PATHS.inputs)) {
  equal(sha256(Buffer.from(JSON.stringify(inputs,null,2)+'\n')),INPUT_SHA256,'frozen inputs hash');
  equal(inputs.sample_sha256,sha256(read(PATHS.sample)),'sample hash');
  equal(inputs.host_sha256,sha256(read(PATHS.host)),'host hash');
  const {sample,host}=sources();
  equal(inputs.split,splitOf(sample),'seeded split'); equal(inputs.map_hash,host.map_hash,'map hash');
  equal(inputs.tasks.map(t=>t.id),sample.tasks.map(t=>t.id),'frozen task order');
  for (const [i,t] of inputs.tasks.entries()) {
    const q=[t.task.title,t.task.summary,...t.task.criteria].filter(Boolean).join('\n');
    equal(sha256(q),host.tasks[i].query_sha256,'frozen task text');
  }
  for (const c of Object.values(inputs.candidates)) equal(sha256(c.text),c.sha256,'candidate passage hash');
  return {inputs,sample,host};
}

export function batchesOf({inputs,host}) {
  return inputs.tasks.flatMap((t,i)=>['bm25','hybrid'].map(mode=>({
    id:t.id, mode, half:i<12?'development':'held-out',
    // Mode namespaces replay records; it is not included in the model state.
    query:JSON.stringify({task:t.task,mode}),
    search_ms:host.tasks[i].arms[`${mode}:design`].ms+host.tasks[i].arms[`${mode}:project`].ms,
    candidates:['design','project'].flatMap(map=>host.tasks[i].arms[`${mode}:${map}`].top.slice(0,3).map(code=>({
      id:`${map}:${code}`,text:inputs.candidates[`${map}:${code}`].text,
      label:labelOf(host.tasks[i].record,map,code),
    }))),
  })));
}
const keyOf=(query,text)=>replayKey({model:OPENROUTER_MODEL,rubricSha256:QUESTION_SHA256,querySha256:sha256(query),candidateSha256:sha256(text)});

/** Derive scores and labels again; no stored summary or classification is trusted. */
export function recompute({results=json(PATHS.results),replay=json(PATHS.replay),loaded=loadInputs()}={}) {
  equal(results.inputs_sha256,INPUT_SHA256,'result inputs hash');
  equal(results.question,{version:VERSION,questions:QUESTIONS,state_shape:STATE_SHAPE,sha256:QUESTION_SHA256},'question hash/text');
  equal([results.model,results.response_model,results.endpoint,results.concurrency],
    [OPENROUTER_MODEL,OPENROUTER_SNAPSHOT,DOORS.openrouter.endpoint,CONCURRENCY],'model/door/concurrency');
  equal(replay.version,1,'replay version'); equal(replay.provenance,'recorded','replay provenance');
  const records=new Map();
  for (const r of replay.records) {
    equal([r.model,r.rubric_sha256],[OPENROUTER_MODEL,QUESTION_SHA256],'replay model/question');
    equal(r.key,replayKey({model:r.model,rubricSha256:r.rubric_sha256,querySha256:r.query_sha256,candidateSha256:r.candidate_sha256}),'replay key');
    assert(!records.has(r.key),'duplicate replay'); assert(finite(r.latency_ms),'invalid request latency');
    records.set(r.key,r);
  }
  const expected=batchesOf(loaded),rows=[],batches=[],used=new Set();
  assert(results.batches.length<=expected.length,'extra batches');
  for (const [i,b] of results.batches.entries()) {
    const e=expected[i]; equal([b.id,b.mode,b.half],[e.id,e.mode,e.half],'batch order/split');
    assert(finite(b.gate_ms),'invalid fan-out latency');
    equal(b.items.map(c=>c.id),e.candidates.map(c=>c.id),'candidate order');
    let requests=0,cost=0,input=0,output=0;
    const batchRows=e.candidates.map((c,j)=>{
      const item=b.items[j],key=keyOf(e.query,c.text),r=records.get(key);
      equal(item.key,key,'item replay key');
      assert(Number.isInteger(item.attempts)&&item.attempts>=0&&item.attempts<=2,'invalid attempts'); requests+=item.attempts;
      let score=null;
      if(r) {
        assert(item.attempts>=1,'successful request without attempt');
        assert(!used.has(key),'reused live request'); used.add(key);
        equal(item.reason,null,'successful request marked unavailable');
        const v=validateResponse(r.response,{model:OPENROUTER_MODEL,responseModel:OPENROUTER_SNAPSHOT,rubric:RUBRIC});
        assert(v.usage && finite(v.usage.cost),'missing provider usage');
        score=v.scores.worth_injecting;cost+=v.usage.cost;input+=v.usage.input_tokens;output+=v.usage.output_tokens;
        assert(b.gate_ms+1>=r.latency_ms,'fan-out shorter than request');
      } else assert(typeof item.reason==='string','missing replay without reason');
      return {id:e.id,mode:e.mode,half:e.half,candidate:c.id,label:c.label,score};
    });
    rows.push(...batchRows);batches.push({...e,gate_ms:b.gate_ms,requests,cost,input,output});
  }
  equal(used.size,records.size,'unused replay records');
  const ledger=results.ledger, sum=f=>batches.reduce((s,b)=>s+f(b),0);
  equal(ledger.requests_attempted,sum(b=>b.requests),'ledger requests');
  equal(ledger.retries,results.batches.flatMap(b=>b.items).reduce((s,i)=>s+Math.max(0,i.attempts-1),0),'ledger retries');
  equal(Object.values(ledger.statuses).reduce((a,b)=>a+b,0),ledger.requests_attempted,'ledger statuses');
  equal(ledger.requests_succeeded,used.size,'ledger successes');
  assert(Object.values(ledger.statuses).every(n=>Number.isInteger(n)&&n>=0),'invalid status counts');
  assert((ledger.statuses['200']??0)>=used.size,'ledger HTTP 200 count below successful replay records');
  equal(ledger.usage_unmeasured_requests,ledger.requests_attempted-used.size,'ledger unmeasured usage');
  equal(ledger.input_tokens_measured,sum(b=>b.input),'ledger input tokens');
  equal(ledger.output_tokens_measured,sum(b=>b.output),'ledger output tokens');
  equal(round(ledger.provider_cost_usd),round(sum(b=>b.cost)),'ledger USD');
  assert(ledger.requests_attempted<=CEILINGS.requests && ledger.provider_cost_usd<=CEILINGS.usd,'ceiling exceeded');
  assert(ledger.max_in_flight<=CONCURRENCY,'concurrency exceeded');
  equal(results.ceilings,CEILINGS,'ceilings');
  equal(results.price,priceFor(json(PATHS.prices),OPENROUTER_MODEL),'price changed');
  const calibration=chooseThreshold(rows),complete=results.stop===null&&batches.length===48&&rows.every(r=>r.score!==null);
  const summaries=[];
  for (const half of ['development','held-out']) for (const mode of ['bm25','hybrid']) {
    const selected=rows.filter(r=>r.half===half&&r.mode===mode), bs=batches.filter(b=>b.half===half&&b.mode===mode);
    for (const arm of ['always','gate','nothing']) {
      const m=metrics(selected,arm==='always'?-Infinity:arm==='nothing'?Infinity:calibration.threshold??Infinity,bs.length);
      const gate=arm==='gate', empty=arm==='nothing';
      const totalRelevant=loaded.host.tasks.filter(t=>loaded.inputs.split[half].includes(t.id)).reduce((s,t)=>s+new Set(t.record.filter(r=>r.verdict==='applied').map(r=>`${r.map}:${r.code}`)).size,0);
      summaries.push({half,mode,arm,...m,recorded_recall:ratio(m.relevant_kept,totalRelevant),
        search_p95_ms:empty?0:p95(bs.map(b=>b.search_ms)),gate_p95_ms:gate?p95(bs.map(b=>b.gate_ms)):0,
        added_p95_ms:empty?0:p95(bs.map(b=>b.search_ms+(gate?b.gate_ms:0))),
        requests:gate?bs.reduce((s,b)=>s+b.requests,0):0,usd:gate?round(bs.reduce((s,b)=>s+b.cost,0)):0});
    }
  }
  return {complete,threshold:calibration.threshold,calibration,summaries,
    decision:Object.fromEntries(['bm25','hybrid'].map(mode=>[mode,decide(summaries.find(m=>m.mode===mode&&m.half==='held-out'&&m.arm==='gate'),complete&&calibration.threshold!==null)])),
    requests:ledger.requests_attempted,input_tokens:ledger.input_tokens_measured,output_tokens:ledger.output_tokens_measured,
    usd:round(ledger.provider_cost_usd),price_usd:round(ledger.input_tokens_measured*results.price.input_usd_per_mtok/1e6)};
}

export async function runLive(registrationCommit) {
  if (!/^[a-f0-9]{40}$/.test(registrationCommit??'')) throw new Error('--live requires the registration commit SHA');
  if (!process.env.OPENROUTER_API_KEY) throw new Error('OPENROUTER_API_KEY is not set');
  if ([PATHS.results,PATHS.replay].some(p=>existsSync(resolve(ROOT,p)))) throw new Error('recorded run exists; refusing a second paid pass');
  const loaded=loadInputs(),price=priceFor(json(PATHS.prices),OPENROUTER_MODEL),records=[];
  const budget=createBudget({maxRequests:500,maxInputTokens:20_000_000,maxUsd:1,price,hardCeilings:CEILINGS});
  const client=createJevClient({mode:'live',apiKey:process.env.OPENROUTER_API_KEY,transport:proxyFetch,budget,
    door:'openrouter',model:OPENROUTER_MODEL,responseModel:OPENROUTER_SNAPSHOT,rubric:RUBRIC,recipe:HARDENED_RECIPE,concurrency:CONCURRENCY,timeoutMs:30000,
    record:({query,candidate,response,latency_ms})=>records.push({key:keyOf(query,candidate.text),model:OPENROUTER_MODEL,
      rubric_sha256:QUESTION_SHA256,query_sha256:sha256(query),candidate_sha256:sha256(candidate.text),response,latency_ms})});
  const results={task:'T-MVQBNM05YQEK',inputs_sha256:INPUT_SHA256,question:{version:VERSION,questions:QUESTIONS,state_shape:STATE_SHAPE,sha256:QUESTION_SHA256},
    model:OPENROUTER_MODEL,response_model:OPENROUTER_SNAPSHOT,endpoint:DOORS.openrouter.endpoint,concurrency:CONCURRENCY,ceilings:CEILINGS,price,
    registration_commit:registrationCommit,started_at:new Date().toISOString(),
    environment:{cpu:cpus()[0].model,platform:platform(),release:release(),node:process.version},stop:'running',batches:[]};
  const persist=()=>{results.ledger=client.ledger();results.measured_at=new Date().toISOString();
    save(PATHS.replay,{version:1,provenance:'recorded',note:'T-MVQBNM05YQEK: new rubric, shared Jev adapter replay format',records});save(PATHS.results,results);};
  persist();
  for (const b of batchesOf(loaded)) {
    const start=performance.now(),scored=await client.score(b.query,b.candidates),gate_ms=performance.now()-start;
    const items=b.candidates.map(c=>({id:c.id,key:keyOf(b.query,c.text),attempts:scored.get(c.id).attempts,reason:scored.get(c.id).reason??null}));
    results.batches.push({id:b.id,mode:b.mode,half:b.half,gate_ms,items});
    const unavailable=items.find(i=>i.reason);
    results.stop=unavailable?.reason??'running';persist();
    console.error(`${results.batches.length}/48: ${client.ledger().requests_attempted} requests`);
    if (unavailable) break;
  }
  if(results.batches.length===48&&results.batches.every(b=>b.items.every(i=>i.reason===null)))results.stop=null;
  persist();results.summary=recompute({results,replay:{version:1,provenance:'recorded',records},loaded});persist();
  return {stop:results.stop,requests:results.summary.requests,usd:results.summary.usd,decision:results.summary.decision};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    if(process.argv.includes('--live'))console.log(JSON.stringify(await runLive(process.argv[3])));
    else {const out=recompute();equal(out,json(PATHS.results).summary,'stored metrics');console.log(JSON.stringify(out,null,2));}
  } catch(e) {console.error(e.message);process.exitCode=1;}
}
