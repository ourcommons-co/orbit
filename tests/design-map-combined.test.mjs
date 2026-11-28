import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARMS, sourceCodes, summarizeRows, chooseArm, validateProject } from '../docs/research/design-map-combined/measure.mjs';

// A source-id-only match would credit another revision/segment and inflate recall.
test('project relevance requires the same source revision and segment, not the held-out key', () => {
  const q={code:'PHABC-S1-TARGET',source:{source_id:'pr:1',commit:'abc'}};
  const entry=(code,source_id='pr:1',commit='abc',prefix='PHABC-S1')=>({code,citations:[{source_id,commit,prefix}]});
  assert.deepEqual(sourceCodes(q,[entry('sibling'),entry('wrong-source','pr:2'),entry('wrong-revision','pr:1','def'),entry('wrong-segment','pr:1','abc','PHABC-S2')]),['sibling']);
  assert.throws(()=>sourceCodes(q,[entry(q.code)]),/answer-key leak/);
});
test('metrics retain missing targets and deep ranks, with nearest-rank p95', () => {
  const rows=[{rank:1,milliseconds:10},{rank:5,milliseconds:20},{rank:11,milliseconds:30},{rank:null,milliseconds:40}];
  const m=summarizeRows(rows);
  assert.equal(m.hit5,.5);assert.equal(m.hit10,.5);assert.equal(m.mrr,(1+.2+1/11)/4);
  assert.equal(m.p95_ms,40);assert.equal(m.p50_ms,20);
  assert.throws(()=>summarizeRows([]),/empty/);
});
const baseline=()=>({id:'baseline',dev:{hit10:.63,mrr:.44,p95_ms:400},project:{hit5:.4,hit10:.6,mrr:.4,p95_ms:300},answers:{correct:10,wrong:2,n:40}});
const passing=()=>({id:'combined',dev:{hit10:.70,mrr:.5,p95_ms:500},project:{hit5:.5,hit10:.7,mrr:.5,p95_ms:400},answers:{correct:12,wrong:4,n:40}});
test('adoption rejects incomplete evidence, quality regressions, unchanged project accuracy and the 2s boundary', () => {
  assert.equal(chooseArm([baseline(),passing()]),'combined');
  for(const change of [a=>a.dev.hit10=.65,a=>a.dev.mrr=.43,a=>a.project.hit5=.4,a=>a.project.hit10=.59,
    a=>a.project.mrr=.39,a=>a.answers.correct=10,a=>a.answers.wrong=5,a=>a.dev.p95_ms=2000,a=>a.project.p95_ms=2000,
    a=>a.answers.n=39,a=>delete a.answers]) {
    const a=passing();change(a);assert.equal(chooseArm([baseline(),a]),null);
  }
});
test('adoption orders passing arms by project correct count, dev hits, latency, then registered order', () => {
  const a=passing(),b=passing();a.id='long-0.75';b.id='weighted';
  assert.equal(chooseArm([baseline(),b,a]),'long-0.75');
  b.project.p95_ms=399;assert.equal(chooseArm([baseline(),a,b]),'weighted');
  a.dev.hit10=.71;assert.equal(chooseArm([baseline(),a,b]),'long-0.75');
  b.answers.correct=13;assert.equal(chooseArm([baseline(),a,b]),'weighted');
});
test('project validation refuses stale bytes, changed counts and answer-key contamination', () => {
  const set={questions:[{code:'held'}]};
  const map={files:[],entries:[{code:'held'}],faults:[]};
  assert.throws(()=>validateProject(map,set),/hash|count|leak/);
});
test('five arms isolate lexical, fusion and passage changes', () => {
  assert.deepEqual(ARMS.map(a=>[a.id,a.lexical,a.weight,a.k,a.input]),[
    ['baseline','baseline',.5,60,'stub'],['long-0.75','long-0.75',.5,60,'stub'],
    ['weighted','baseline',.3,10,'stub'],['five-field','baseline',.5,60,'full'],
    ['combined','long-0.75',.3,10,'full']]);
});

import { readFileSync } from 'node:fs';
import { answerPrompt, judgePrompt, ABOUT, RUBRIC, answerSummary } from '../docs/research/design-map-combined/answers.mjs';
import { fuse } from '../docs/research/design-map-combined/measure.mjs';
test('weighted ranks credit a missing lexical match and preserve entry text for reranking',()=>{
  const a={code:'A',title:'a'},b={code:'B',title:'b'};
  const rows=fuse([a],[b,a],{weight:.3,k:10});
  assert.deepEqual(rows.map(r=>r.code),['A','B']);
  assert.equal(rows[0].score,.3/11+.7/12);assert.equal(rows[1].score,.7/11);assert.equal(rows[1].title,'b');
});
test('answer frame matches the frozen pilot and blind grading contains no arm or retrieved context',()=>{
  const original=readFileSync(new URL('../docs/research/project-knowledge-value/run.mjs',import.meta.url),'utf8');
  assert.equal(ABOUT,original.match(/const ABOUT = '([^']+)';/)[1]);
  assert.equal(RUBRIC,original.match(/const RUBRIC = `([\s\S]*?)`;/)[1]);
  const q={code:'held',question:'Which rule?',answer_key:'Key fact'};
  const hits=Array.from({length:5},(_,i)=>({code:'entry'+i,title:'t',kind:'rule',directive:'d',details:{}}));
  assert.ok(answerPrompt(q,hits).endsWith('Question: Which rule?'));
  assert.ok(!answerPrompt(q,hits).includes('Key fact'));
  assert.equal(judgePrompt(q,'I do not know.'),RUBRIC+'\n\nQuestion: Which rule?\n\nSource entry:\nKey fact\n\nAnswer:\nI do not know.');
  assert.throws(()=>answerPrompt(q,[{...hits[0],code:'held'},...hits.slice(1)]),/leak/);
});
test('answer accuracy and source-hit strata use judged correctness, not retrieval hits',()=>{
  const rows=Array.from({length:40},(_,i)=>({id:'q'+i,verdict:i<10?'correct':i<12?'wrong':'unsupported'}));
  const ranks=rows.map((r,i)=>({id:r.id,rank:i%2?null:1}));
  const result=answerSummary(rows,ranks);
  assert.equal(result.accuracy,.25);assert.equal(result.wrong,2);
  assert.deepEqual(result.by_source,{hit:{n:20,correct:5,wrong:1},miss:{n:20,correct:5,wrong:1}});
  assert.throws(()=>answerSummary(rows.slice(1),ranks),/forty/);
});

import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { checkpoint, recordedSpend } from '../docs/research/design-map-combined/answers.mjs';
test('resume counts paid failed turns and refuses an ambiguous completed provider call',()=>{
  const dir=mkdtempSync(join(tmpdir(),'combined-resume-'));
  try {
    writeFileSync(join(dir,'raw-answer-baseline-Q01-1.json'),JSON.stringify({total_cost_usd:.25}));
    assert.equal(recordedSpend(dir),.25);
    assert.throws(()=>checkpoint(dir,'answer-baseline-Q01','p'),/ambiguous/);
    writeFileSync(join(dir,'answer-baseline-Q01.json'),JSON.stringify({prompt_sha256:'p'}));
    assert.deepEqual(checkpoint(dir,'answer-baseline-Q01','p'),{prompt_sha256:'p'});
    assert.throws(()=>checkpoint(dir,'answer-baseline-Q01','changed'),/prompt/);
    writeFileSync(join(dir,'pending-answer-baseline-Q02.json'),'{}');
    assert.throws(()=>checkpoint(dir,'answer-baseline-Q02','p'),/ambiguous/);
    assert.equal(checkpoint(dir,'answer-baseline-Q03','p'),null);
  }finally{rmSync(dir,{recursive:true,force:true});}
});

import { isolatedTurnDir } from '../docs/research/design-map-combined/answers.mjs';
test('answer sessions cannot inherit repository instructions from an ancestor working directory',()=>{
  assert.throws(()=>isolatedTurnDir(new URL('../',import.meta.url)),/outside the repository/);
  const dir=isolatedTurnDir();rmSync(dir,{recursive:true,force:true});
});

import { validateRetrieval } from '../docs/research/design-map-combined/answers.mjs';
test('the decision boundary rejects partial, mismatched and forged retrieval summaries',()=>{
  const make=()=>({query_hashes:{},corpora:{dev:{arms:[]},project:{arms:[]}}});
  assert.throws(()=>validateRetrieval(make()),/query|arms|count/);
});

import { runPool } from '../docs/research/design-map-combined/answers.mjs';
test('a preflight refusal stops scheduling and waits for in-flight turns to finish',async()=>{
  const started=[],finished=[];
  await assert.rejects(()=>runPool(Array.from({length:20},(_,i)=>i),async i=>{
    started.push(i);if(i===0)throw new Error('ambiguous checkpoint');
    await new Promise(r=>setTimeout(r,10));finished.push(i);
  }),/ambiguous checkpoint/);
  assert.deepEqual(started,[0,1,2,3]);assert.deepEqual(finished,[1,2,3]);
});

import { createHash } from 'node:crypto';
import { summarize } from '../docs/research/design-map-combined/answers.mjs';
const artifact=name=>JSON.parse(readFileSync(new URL('../docs/research/design-map-combined/'+name,import.meta.url)));
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
test('committed evidence independently reproduces every retrieval and answer metric and the production decision',()=>{
  const retrieval=artifact('retrieval.json'),answers=artifact('answers.json'),judgments=artifact('judgments.json'),summary=artifact('summary.json');
  validateRetrieval(retrieval);
  assert.deepEqual(retrieval.inputs_after,retrieval.inputs_before);
  assert.deepEqual(retrieval.models_after,retrieval.models_before);
  const doc=readFileSync(new URL('../docs/research/design-map-combined-retrieval.md',import.meta.url),'utf8');
  assert.equal(digest(doc.slice(0,doc.indexOf('\n## Run provenance'))),retrieval.protocol_sha256,'registered rule unchanged');
  for(const [file,hash] of Object.entries(retrieval.digests)) {
    assert.match(hash,/^[a-f0-9]{64}$/);
    if(file.startsWith('docs/research/'))assert.equal(digest(readFileSync(new URL('../'+file,import.meta.url))),hash,'measurement script pinned');
  }
  assert.equal(answers.identity.retrieval_sha256,digest(readFileSync(new URL('../docs/research/design-map-combined/retrieval.json',import.meta.url))));
  assert.equal(answers.identity.script_sha256,digest(readFileSync(new URL('../docs/research/design-map-combined/answers-registered.mjs',import.meta.url))));
  assert.equal(answers.identity.continuation_script_sha256,digest(readFileSync(new URL('../docs/research/design-map-combined/answers-continuation.mjs',import.meta.url))));
  assert.deepEqual(answers.identity,judgments.identity);
  assert.equal(answers.answers.length,200);assert.equal(judgments.judgments.length,200);
  for(const row of answers.answers)assert.deepEqual(row.models,['claude-haiku-5-5']);
  for(const row of judgments.judgments)assert.deepEqual(row.models,['claude-sonnet-5-5']);
  const questions=JSON.parse(readFileSync(new URL('../docs/research/project-knowledge-value/questions.json',import.meta.url))).questions;
  for(const j of judgments.judgments) {
    const a=answers.answers.find(a=>a.arm===j.arm&&a.id===j.id),q=questions.find(q=>q.id===j.id);
    assert.equal(j.prompt_sha256,digest(judgePrompt(q,a.answer)),'same blind rubric and completed answer');
    const r=retrieval.corpora.project.arms.find(r=>r.id===a.arm).per_query.find(r=>r.id===a.id);
    assert.deepEqual(a.retrieved,r.top10.slice(0,5),'answer context follows measured ranking');
    assert.ok(!a.retrieved.some(code=>questions.some(q=>q.code===code)),'held-out answer keys excluded');
  }
  const failure=artifact('failed-attempt.json');
  assert.equal(failure.completed_verdict,false);assert.equal(failure.terminal_reason,'structured_output_retry_exhausted');
  assert.deepEqual(failure.permission_denials,[]);assert.equal(failure.safety_stops,0);
  assert.equal(judgments.judgments.find(j=>j.arm===failure.arm&&j.id===failure.id).prompt_sha256,failure.prompt_sha256);
  const costs=[...answers.answers,...judgments.judgments].reduce((s,r)=>s+r.cost_usd,0)+failure.cost_usd;
  assert.ok(Math.abs(costs-summary.cost_usd)<1e-9,'failed attempt remains in spend');
  for(const corpus of Object.values(retrieval.corpora))for(const arm of corpus.arms) {
    const rows=arm.per_query,n=rows.length;
    const hit5=rows.filter(q=>q.rank!==null&&q.rank<=5).length/n;
    const hit10=rows.filter(q=>q.rank!==null&&q.rank<=10).length/n;
    const mrr=rows.reduce((s,q)=>s+(q.rank===null?0:1/q.rank),0)/n;
    const sorted=rows.map(q=>q.milliseconds).sort((a,b)=>a-b);
    assert.deepEqual(arm.overall,{n,hit5,hit10,mrr,p50_ms:sorted[Math.ceil(n*.5)-1],p95_ms:sorted[Math.ceil(n*.95)-1]});
    for(const row of rows)for(let i=1;i<row.window.length;i++)if(row.window[i-1].score===row.window[i].score)
      assert.ok(row.candidates.indexOf(row.window[i-1].code)<row.candidates.indexOf(row.window[i].code),'stable fused ties');
  }
  assert.equal(retrieval.corpora.project.lexical_diagnostic.filter(q=>q.rank!==null&&q.rank<=5).length,14);
  const result=summarize(retrieval,answers.answers,judgments.judgments);
  assert.deepEqual(result,{arms:summary.arms,selected:summary.selected});
  assert.equal(summary.selected,null);
  assert.ok(doc.includes('Production decision: retain the existing defaults. No candidate passes.'));
  for(const arm of summary.arms) {
    const j=judgments.judgments.filter(q=>q.arm===arm.id);
    assert.equal(arm.answers.correct,j.filter(q=>q.verdict==='correct').length);
    assert.equal(arm.answers.accuracy,arm.answers.correct/40);
    assert.ok(doc.includes(`| ${arm.id} | ${arm.dev.hit5.toFixed(4)} | ${arm.dev.hit10.toFixed(4)} | ${arm.dev.mrr.toFixed(4)} | ${arm.dev.p95_ms.toFixed(2)} |`),'dev table follows evidence');
    assert.ok(doc.includes(`| ${arm.id} | ${Math.round(arm.project.hit5*40)}/40 | ${arm.project.hit10.toFixed(4)} | ${arm.project.mrr.toFixed(4)} | ${arm.project.p95_ms.toFixed(2)} | ${arm.answers.correct}/40 | ${arm.answers.wrong} |`),'project table follows evidence');
  }
});
test('the real decision boundary rejects a missing query, a changed summary and invalid timing',()=>{
  const retrieval=artifact('retrieval.json');
  for(const mutate of [r=>r.corpora.dev.arms[0].per_query.pop(),r=>r.corpora.project.arms[0].overall.hit5=2,
    r=>r.corpora.dev.arms[0].per_query[0].milliseconds=null]) {
    const changed=structuredClone(retrieval);mutate(changed);assert.throws(()=>validateRetrieval(changed));
  }
});

test('one explicit retry is allowed only for a known invalid judge output, never a refusal or a completed answer',()=>{
  const dir=mkdtempSync(join(tmpdir(),'combined-judge-retry-'));
  const raw=join(dir,'raw-judge-combined-Q03-1.json');
  try {
    writeFileSync(join(dir,'pending-judge-combined-Q03.json'),JSON.stringify({prompt_sha256:'p'}));
    const body={is_error:true,terminal_reason:'structured_output_retry_exhausted',permission_denials:[],safety_stops:0,modelUsage:{'claude-sonnet-5-5':{}},total_cost_usd:.02};
    writeFileSync(raw,JSON.stringify(body));
    assert.throws(()=>checkpoint(dir,'judge-combined-Q03','p'),/ambiguous/);
    assert.equal(checkpoint(dir,'judge-combined-Q03','p',{retryInvalidJudge:true}),null);
    for(const override of [{permission_denials:['denied']},{safety_stops:1},{structured_output:{verdict:'correct',reason:'done'}},{terminal_reason:'quota_exhausted'}]) {
      writeFileSync(raw,JSON.stringify({...body,...override}));
      assert.throws(()=>checkpoint(dir,'judge-combined-Q03','p',{retryInvalidJudge:true}),/ambiguous/);
    }
    writeFileSync(raw,JSON.stringify(body));
    writeFileSync(join(dir,'raw-judge-combined-Q03-2.json'),JSON.stringify(body));
    assert.throws(()=>checkpoint(dir,'judge-combined-Q03','p',{retryInvalidJudge:true}),/ambiguous/);
  }finally{rmSync(dir,{recursive:true,force:true});}
});

import { reserveRetry } from '../docs/research/design-map-combined/answers.mjs';
test('an interrupted allowed retry is consumed even without a second structured response',()=>{
  const dir=mkdtempSync(join(tmpdir(),'combined-consumed-'));
  try {
    writeFileSync(join(dir,'raw-judge-combined-Q03-1.json'),JSON.stringify({is_error:true,terminal_reason:'structured_output_retry_exhausted',permission_denials:[],safety_stops:0,modelUsage:{'claude-sonnet-5-5':{}}}));
    writeFileSync(join(dir,'pending-judge-combined-Q03.json'),JSON.stringify({prompt_sha256:'p',started:2}));
    reserveRetry(dir,'judge-combined-Q03','p');
    assert.throws(()=>reserveRetry(dir,'judge-combined-Q03','p'),/EEXIST/);
    assert.throws(()=>checkpoint(dir,'judge-combined-Q03','p',{retryInvalidJudge:true}),/ambiguous/);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
