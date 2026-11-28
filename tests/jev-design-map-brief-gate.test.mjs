import test from 'node:test';
import assert from 'node:assert/strict';
import { labelOf, chooseThreshold, metrics, decide } from '../experiments/jev/design-map-brief-gate.mjs';

test('unrecorded slots stay unjudged, and records are map-specific', () => {
  const records = [{ map: 'design', code: 'A', verdict: 'applied' }, { map: 'project', code: 'B', verdict: 'not-applicable' }];
  assert.equal(labelOf(records, 'design', 'A'), 'relevant');
  assert.equal(labelOf(records, 'project', 'B'), 'irrelevant');
  assert.equal(labelOf(records, 'project', 'A'), 'unjudged');
});

test('threshold training ignores held-out scores and unjudged slots', () => {
  const rows = [
    { half: 'development', label: 'relevant', score: .6 },
    { half: 'development', label: 'relevant', score: .85 },
    { half: 'development', label: 'irrelevant', score: .59 },
    { half: 'development', label: 'unjudged', score: .01 },
    { half: 'held-out', label: 'relevant', score: .1 },
  ];
  assert.equal(chooseThreshold(rows).threshold, .6);
  rows[4].score = .99;
  assert.equal(chooseThreshold(rows).threshold, .6);
  assert.equal(chooseThreshold(rows.slice(2,4)).threshold, null);
});

test('precision excludes unjudged slots and absent denominators stay null', () => {
  const rows = [{label:'relevant',score:.8},{label:'irrelevant',score:.7},{label:'unjudged',score:.9}];
  const m = metrics(rows, .75, 1);
  assert.equal(m.entries_per_task, 2);
  assert.equal(m.judged_precision, 1);
  assert.equal(m.relevant_retention, 1);
  assert.equal(m.irrelevant_rejection, 1);
  assert.equal(m.precision_lower_bound, .5);
  const empty = metrics(rows, Infinity, 1);
  assert.equal(empty.judged_precision, null);
  assert.equal(empty.relevant_retention, 0);
  assert.equal(metrics(rows.filter(r=>r.label!=='irrelevant'),0,1).irrelevant_rejection,null);
});

test('a trial requires all three bounds, enough labels and a complete run', () => {
  const m = { relevant_retention: .9, irrelevant_rejection: .5, gate_p95_ms: 999 };
  assert.equal(decide(m,true), 'recommend trial');
  assert.equal(decide({...m,gate_p95_ms:1000},true), 'do not recommend trial');
  assert.equal(decide({...m,relevant_retention:.89},true), 'do not recommend trial');
  assert.equal(decide({...m,irrelevant_rejection:null},true), 'inconclusive');
  assert.equal(decide(m,false), 'inconclusive');
});

import { readFileSync } from 'node:fs';
import { loadInputs, splitOf, batchesOf, recompute, PATHS, QUESTION_SHA256, INPUT_SHA256, QUESTIONS, VERSION, STATE_SHAPE, CEILINGS } from '../experiments/jev/design-map-brief-gate.mjs';
import { replayKey, OPENROUTER_MODEL, OPENROUTER_SNAPSHOT, DOORS, priceFor } from '../experiments/jev/typesafe.mjs';
import { sha256 } from '../experiments/jev/corpus.mjs';

const loaded=loadInputs();
function evidence() {
  const records=[],price=priceFor(JSON.parse(readFileSync(PATHS.prices)),OPENROUTER_MODEL);
  const batches=batchesOf(loaded).map(b=>({id:b.id,mode:b.mode,half:b.half,gate_ms:100,items:b.candidates.map(c=>{
    const query_sha256=sha256(b.query),candidate_sha256=sha256(c.text);
    const key=replayKey({model:OPENROUTER_MODEL,rubricSha256:QUESTION_SHA256,querySha256:query_sha256,candidateSha256:candidate_sha256});
    records.push({key,model:OPENROUTER_MODEL,rubric_sha256:QUESTION_SHA256,query_sha256,candidate_sha256,latency_ms:90,
      response:{model:OPENROUTER_SNAPSHOT,answers:{worth_injecting:{type:'noul',noul:.6}},usage:{input_tokens:100,output_tokens:20,cost:.0000042}}});
    return {id:c.id,key,attempts:1,reason:null};
  })}));
  return {loaded,replay:{version:1,provenance:'recorded',records},results:{inputs_sha256:INPUT_SHA256,
    question:{version:VERSION,questions:QUESTIONS,state_shape:STATE_SHAPE,sha256:QUESTION_SHA256},
    model:OPENROUTER_MODEL,response_model:OPENROUTER_SNAPSHOT,endpoint:DOORS.openrouter.endpoint,concurrency:6,ceilings:CEILINGS,
    price,stop:null,batches,ledger:{requests_attempted:288,requests_succeeded:288,retries:0,statuses:{200:288},
      input_tokens_measured:28800,output_tokens_measured:5760,provider_cost_usd:.0012096,max_in_flight:6,usage_unmeasured_requests:0}}};
}

test('frozen host labels and split retain all 288 slots without relabelling',()=>{
  assert.deepEqual(loaded.inputs.split,splitOf(loaded.sample));
  const bs=batchesOf(loaded);
  assert.equal(bs.length,48);
  const slots=bs.flatMap(b=>b.candidates);
  assert.equal(slots.length,288);
  assert.equal(slots.filter(c=>c.label==='relevant').length,6);
  assert.equal(slots.filter(c=>c.label==='irrelevant').length,3);
  assert.equal(slots.filter(c=>c.label==='unjudged').length,279);
  assert.equal(bs.filter(b=>b.half==='held-out').flatMap(b=>b.candidates).filter(c=>c.label==='irrelevant').length,0);
});

test('offline replay computes exact usage, threshold and undefined held-out rejection',()=>{
  const out=recompute(evidence());
  assert.equal(out.threshold,.6);
  assert.equal(out.requests,288);
  assert.equal(out.usd,.0012096);
  assert.deepEqual(out.decision,{bm25:'inconclusive',hybrid:'inconclusive'});
  const m=out.summaries.find(m=>m.half==='held-out'&&m.mode==='bm25'&&m.arm==='gate');
  assert.equal(m.entries_per_task,6);assert.equal(m.relevant_retention,1);assert.equal(m.irrelevant_rejection,null);
});

test('changed question, model, keys, frozen input or task half invalidates evidence',()=>{
  for(const mutate of [
    e=>e.results.question.sha256='changed',
    e=>e.replay.records[0].rubric_sha256='changed',
    e=>e.replay.records[0].response.model='changed',
    e=>e.replay.records[0].key='changed',
    e=>e.results.batches[0].half='held-out',
    e=>e.results.inputs_sha256='changed',
    e=>e.replay.records.push(e.replay.records[0]),
    e=>e.replay.records.pop(),
    e=>e.results.ledger.requests_attempted++,
    e=>e.results.ledger.provider_cost_usd++,
    e=>e.results.batches[0].gate_ms=0,
  ]) {const e=structuredClone(evidence());mutate(e);assert.throws(()=>recompute(e));}
  const inputs=structuredClone(loaded.inputs);inputs.tasks[0].task.title='changed';
  assert.throws(()=>loadInputs(inputs),/frozen inputs hash/);
});

test('mutating held-out scores does not choose a different threshold',()=>{
  const e=evidence();
  for(const b of e.results.batches.filter(b=>b.half==='held-out')) for(const i of b.items) {
    e.replay.records.find(r=>r.key===i.key).response.answers.worth_injecting.noul=.01;
  }
  const out=recompute(e);
  assert.equal(out.threshold,.6);
  assert.equal(out.decision.bm25,'do not recommend trial');
});

test('retries and prices cannot drift away from raw attempt and usage evidence',()=>{
  const e=evidence();e.results.ledger.retries=1;
  assert.throws(()=>recompute(e),/retries/);
  const p=evidence();p.results.price.input_usd_per_mtok=1;
  assert.throws(()=>recompute(p),/price/);
});

test('successful raw responses cannot coexist with a failed-status or unmeasured-usage ledger',()=>{
  const status=evidence();status.results.ledger.statuses={500:288};
  assert.throws(()=>recompute(status),/HTTP 200/);
  const usage=evidence();usage.results.ledger.usage_unmeasured_requests=1;
  assert.throws(()=>recompute(usage),/unmeasured usage/);
});

test('registered report pins the runnable question and frozen sample',()=>{
  const report=readFileSync('docs/research/design-map-brief-gate.md','utf8');
  assert.ok(report.includes(QUESTION_SHA256));assert.ok(report.includes(INPUT_SHA256));
  for(const ids of [loaded.inputs.split.development,loaded.inputs.split['held-out']]) for(const id of ids)assert.ok(report.includes(id));
});

test('committed raw replay recomputes its complete metric file',()=>{
  const out=recompute();const stored=JSON.parse(readFileSync(PATHS.results));
  assert.deepEqual(out,stored.summary);
});


test('report held-out quality, cost and latency rows match the raw replay calculation',()=>{
  const out=recompute(),report=readFileSync('docs/research/design-map-brief-gate.md','utf8');
  for(const m of out.summaries.filter(m=>m.half==='held-out')) {
    const mode=m.mode==='bm25'?'BM25':'Hybrid',arm=m.arm[0].toUpperCase()+m.arm.slice(1);
    const line=`| ${mode} | ${arm} | ${m.search_p95_ms.toFixed(1)} | ${m.gate_p95_ms.toFixed(1)} | ${m.added_p95_ms.toFixed(1)} | ${m.requests} | ${m.usd.toFixed(8)} |`;
    assert.ok(report.includes(line),line);
    const fraction=(n,d)=>d?`${n}/${d}`:'—';
    const quality=`| ${mode} | ${arm} | ${m.injected} / ${m.entries_per_task.toFixed(2)} | ${fraction(m.relevant_kept,m.relevant_kept+m.irrelevant_kept)} | ${fraction(m.relevant_kept,m.relevant)} | ${m.relevant_kept}/38 | ${fraction(m.relevant_kept,m.injected)} |`;
    assert.ok(report.includes(quality),quality);
  }
  assert.ok(report.includes(`**${out.threshold}**`));
  assert.ok(report.includes(out.usd.toFixed(8)));
  assert.deepEqual(out.decision,{bm25:'inconclusive',hybrid:'inconclusive'});
});
