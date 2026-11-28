#!/usr/bin/env node
// Fresh, isolated answer and blind-judge sessions; checkpoints prevent completed-turn retries.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { readMap } from '../../../ops/design_map.mjs';
import { projectDetailTexts } from '../../../ops/design_map_project.mjs';
import { CLAUDE_ISOLATION, execute, providerEnv } from '../../../ops/design_map_distill.mjs';
import { sha } from '../design-map-dev/evaluate.mjs';
import { ARMS, validateProject, summarizeRows, chooseArm } from './measure.mjs';

export const ABOUT='The questions are about one software repository: Orbit, an agent toolkit (a shell layer, an Ops menu, a batch chain engine and a Claude plugin) that other projects adopt. Answer in at most 80 words, concretely. If you do not know, say so plainly in one sentence rather than guessing.';
export const RUBRIC=`You are grading an answer to a question about a software repository against the one source entry that holds the answer. You see only the question, the source entry and the answer; grade only against the source. Verdicts:
- correct: the answer states the source's key fact or rule (the thing the question asks for) and contradicts nothing in it; extra detail is fine.
- partly: the answer states some of it, or is vague but compatible with it, and contradicts nothing.
- wrong: the answer contradicts the source on the point asked.
- unsupported: the answer states nothing the source states: it declines, speaks only in generalities, or asserts specifics the source does not contain without contradicting it.
Reply with the verdict and one sentence of reason.`;
const VERDICTS=['correct','partly','wrong','unsupported'];
const SCHEMA={type:'object',additionalProperties:false,required:['verdict','reason'],properties:{verdict:{type:'string',enum:VERDICTS},reason:{type:'string'}}};
export const entryText=e=>[`Title: ${e.title}`,`Kind: ${e.kind}`,`Directive: ${e.directive}`,e.rationale?`Rationale: ${e.rationale}`:'',e.applies_when?`Applies when: ${e.applies_when}`:'',...projectDetailTexts(e).map(t=>t[0].toUpperCase()+t.slice(1))].filter(Boolean).join('\n');
export function answerPrompt(q,hits) {
  if(hits.some(e=>e.code===q.code))throw new Error('answer-key leak');
  assert.equal(hits.length,5,'five contexts required');
  return `${ABOUT}\n\nRetrieved from the project's history map (five entries, best match first):\n\n${hits.map((h,i)=>`[${i+1}] ${entryText(h)}`).join('\n\n')}\n\nAnswer from the retrieved entries where they answer the question; if they do not, say so.\n\nQuestion: ${q.question}`;
}
export const judgePrompt=(q,answer)=>`${RUBRIC}\n\nQuestion: ${q.question}\n\nSource entry:\n${q.answer_key}\n\nAnswer:\n${answer}`;
const read=file=>JSON.parse(readFileSync(file));
const write=(file,value)=>writeFileSync(file,JSON.stringify(value,null,2)+'\n');
export function recordedSpend(dir) {
  return readdirSync(dir).filter(n=>n.startsWith('raw-')&&n.endsWith('.json')).reduce((s,n)=>{
    const cost=read(join(dir,n)).total_cost_usd;
    assert.ok(typeof cost==='number'&&Number.isFinite(cost)&&cost>=0,'unknown cost in prior attempt');
    return s+cost;
  },0);
}
export function checkpoint(dir,key,promptHash,{retryInvalidJudge=false}={}) {
  const file=join(dir,key+'.json');
  if(existsSync(file)) {
    const row=read(file);assert.equal(row.prompt_sha256,promptHash,'checkpoint prompt differs');return row;
  }
  const pending=join(dir,'pending-'+key+'.json');
  const attempts=readdirSync(dir).filter(n=>n.startsWith('raw-'+key+'-'));
  if(retryInvalidJudge&&key.startsWith('judge-')&&attempts.length===1&&existsSync(pending)&&
    !existsSync(join(dir,'retry-consumed-'+key+'.json'))) {
    const raw=read(join(dir,attempts[0]));
    if(raw.is_error===true&&raw.terminal_reason==='structured_output_retry_exhausted'&&
      Array.isArray(raw.permission_denials)&&raw.permission_denials.length===0&&raw.safety_stops===0&&
      raw.structured_output===undefined&&raw.result===undefined&&
      JSON.stringify(Object.keys(raw.modelUsage??{}))===JSON.stringify(['claude-sonnet-5-5'])&&
      read(pending).prompt_sha256===promptHash)return null;
  }
  if(existsSync(pending)||attempts.length||existsSync(join(dir,'retry-consumed-'+key+'.json')))
    throw new Error('ambiguous prior provider turn: refusing to rerun '+key);
  return null;
}
export function reserveRetry(dir,key,promptHash) {
  if(readdirSync(dir).some(n=>n.startsWith('raw-'+key+'-')))
    writeFileSync(join(dir,'retry-consumed-'+key+'.json'),JSON.stringify({prompt_sha256:promptHash}),{flag:'wx'});
}
export function isolatedTurnDir(base=tmpdir()) {
  const root=realpathSync(fileURLToPath(new URL('../../../',import.meta.url))),parent=realpathSync(base);
  assert.ok(parent!==root&&!parent.startsWith(root+'/'),'answer working directory must be outside the repository');
  return mkdtempSync(join(parent,'orbit-map-turn-'));
}
export async function runPool(items,fn) {
  let cursor=0,failure=null;const results=[];
  await Promise.allSettled(Array.from({length:4},async()=>{
    while(cursor<items.length&&!failure) {
      const i=cursor++;
      try {results[i]=await fn(items[i]);}catch(error){failure??=error;}
    }
  }));
  if(failure)throw failure;
  return results;
}
export function wilson(k,n) {
  const p=k/n,z=1.96,d=1+z*z/n,c=p+z*z/(2*n),s=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n));
  return [(c-s)/d,(c+s)/d];
}
export function answerSummary(rows,retrieval) {
  assert.equal(rows.length,40,'forty judgments required');assert.equal(new Set(rows.map(r=>r.id)).size,40,'unique judgment ids');
  const counts=Object.fromEntries(VERDICTS.map(v=>[v,rows.filter(r=>r.verdict===v).length]));
  assert.equal(Object.values(counts).reduce((a,b)=>a+b,0),40,'valid verdicts required');
  const hitIds=new Set(retrieval.filter(r=>r.rank!==null&&r.rank<=5).map(r=>r.id));
  return {n:40,...counts,accuracy:counts.correct/40,correct_ci:wilson(counts.correct,40),
    by_source:Object.fromEntries([true,false].map(hit=>{const selected=rows.filter(r=>hitIds.has(r.id)===hit);
      return [hit?'hit':'miss',{n:selected.length,correct:selected.filter(r=>r.verdict==='correct').length,wrong:selected.filter(r=>r.verdict==='wrong').length}];}))};
}
// Only complete, internally consistent evidence reaches the trusted-summary selector.
export function validateRetrieval(retrieval) {
  for(const [name,path,key,count,candidates] of [
    ['dev','../design-map-dev/queries.json','queries',300,10991],
    ['project','../project-knowledge-value/questions.json','questions',40,5448],
  ]) {
    const bytes=readFileSync(new URL(path,import.meta.url)),questions=JSON.parse(bytes)[key];
    assert.equal(retrieval.query_hashes[name],sha(bytes),'frozen query identity');
    const c=retrieval.corpora[name];
    assert.equal(c.candidate_count,candidates,'candidate count');
    assert.equal(questions.length,count,'query count');
    assert.deepEqual(c.queries.map(q=>q.id),questions.map(q=>q.id),'relevance query identities');
    assert.deepEqual(c.arms.map(a=>a.id),ARMS.map(a=>a.id),'complete registered arms');
    for(const a of c.arms) {
      assert.deepEqual(a.per_query.map(q=>q.id),questions.map(q=>q.id),'complete query identities');
      for(const [i,r] of a.per_query.entries()) {
        assert.equal(r.returned_count,candidates,'complete candidate ranking');
        assert.ok(r.rank===null||(Number.isSafeInteger(r.rank)&&r.rank>=1&&r.rank<=candidates),'valid rank');
        for(const k of ['milliseconds','first_stage_ms','rerank_ms'])assert.ok(Number.isFinite(r[k])&&r[k]>=0,'finite timing');
        assert.ok(Math.abs(r.first_stage_ms+r.rerank_ms-r.milliseconds)<1e-6,'component timings');
        assert.equal(r.window.length,50,'scored window');assert.equal(new Set(r.candidates).size,50,'unique candidates');
        assert.deepEqual([...r.candidates].sort(),r.window.map(e=>e.code).sort(),'scored candidates');
        assert.deepEqual(r.top10,r.window.slice(0,10).map(e=>e.code),'top10 follows scores');
        assert.deepEqual(r.fused.top10,r.candidates.slice(0,10),'fused candidates');
        const relevant=new Set(c.queries[i].relevant);
        if(name==='dev')assert.deepEqual([...relevant],[questions[i].target],'frozen dev target');
        else {
          assert.ok(!relevant.has(questions[i].code),'answer-key leak');
          assert.ok([...relevant].every(code=>code.startsWith(questions[i].code.split('-').slice(0,2).join('-')+'-')),'same source segment');
        }
        const scoredRank=(r.window.findIndex(e=>relevant.has(e.code))+1)||null;
        assert.equal(r.rank,scoredRank??r.fused.rank,'reranked target or unchanged tail');
        for(const [j,e] of r.window.entries()) {
          assert.ok(Number.isFinite(e.score),'finite score');
          if(j)assert.ok(r.window[j-1].score>=e.score,'descending rerank scores');
        }
      }
      assert.deepEqual(a.overall,summarizeRows(a.per_query),'summary recomputed from complete rows');
    }
  }
}
export function summarize(retrieval,answers,judgments) {
  validateRetrieval(retrieval);
  const arms=ARMS.map(({id})=>{
    const dev=retrieval.corpora.dev.arms.find(a=>a.id===id),project=retrieval.corpora.project.arms.find(a=>a.id===id);
    const a=answers.filter(r=>r.arm===id),j=judgments.filter(r=>r.arm===id);
    assert.equal(a.length,40,'forty answers required');
    assert.deepEqual(a.map(r=>r.id).sort(),j.map(r=>r.id).sort(),'answers and judgments pair');
    return {id,dev:dev.overall,project:project.overall,answers:answerSummary(j,project.per_query),
      answer_cost_usd:a.reduce((s,r)=>s+r.cost_usd,0),judge_cost_usd:j.reduce((s,r)=>s+r.cost_usd,0)};
  });
  return {arms,selected:chooseArm(arms)};
}
export async function collect(retrievalFile,projectDir,scratch,{retryInvalidJudge=false}={}) {
  const retrieval=read(retrievalFile),set=read(new URL('../project-knowledge-value/questions.json',import.meta.url));
  validateRetrieval(retrieval);
  assert.equal(sha(readFileSync(new URL('../project-knowledge-value/questions.json',import.meta.url))),retrieval.query_hashes.project);
  const map=readMap(projectDir);validateProject(map,set);
  const byCode=new Map(map.entries.map(e=>[e.code,e])),byId=new Map(set.questions.map(q=>[q.id,q]));
  mkdirSync(scratch,{recursive:true});
  let identity={retrieval_sha256:sha(readFileSync(retrievalFile)),script_sha256:sha(readFileSync(fileURLToPath(import.meta.url))),
    answer_model:'claude-haiku-5-5',judge_model:'claude-sonnet-5-5'};
  const identityFile=join(scratch,'identity.json');
  if(existsSync(identityFile)) {
    const previous=read(identityFile);
    if(retryInvalidJudge) {
      const registered=sha(readFileSync(new URL('answers-registered.mjs',import.meta.url)));
      assert.equal(previous.script_sha256,registered,'registered runner identity');
      assert.deepEqual({...previous,script_sha256:identity.script_sha256},identity,'frozen model/retrieval identities');
      identity={...previous,continuation_script_sha256:identity.script_sha256};
      const continuation=join(scratch,'continuation.json');
      if(existsSync(continuation))assert.deepEqual(read(continuation),identity,'continuation identity changed');
      else write(continuation,identity);
    }else assert.deepEqual(previous,identity,'resume identity changed');
  }else write(identityFile,identity);
  let spent=recordedSpend(scratch),failure=null;
  const headroom=phase=>{
    const r=JSON.parse(execFileSync(resolve('bin/orbit'),['chain','headroom','--json','--provider','claude'],{encoding:'utf8'}));
    write(join(scratch,`headroom-${phase}.json`),{at:r.readings.at,block:r.block,warn:r.warn,claude:r.readings.claude});
    if(r.block.length)throw new Error('provider headroom refused: '+JSON.stringify(r.block));
  };
  const turn=async(kind,item,prompt,model,schema)=>{
    const file=join(scratch,`${kind}-${item.arm}-${item.id}.json`),prompt_sha256=sha(prompt);
    const previous=checkpoint(scratch,`${kind}-${item.arm}-${item.id}`,prompt_sha256,{retryInvalidJudge});
    if(previous)return previous;
    if(failure)throw failure;
    if(spent>=9)throw new Error('cost stop: reserve USD 1 below the registered USD 10 cap for in-flight turns');
    reserveRetry(scratch,`${kind}-${item.arm}-${item.id}`,prompt_sha256);
    const cwd=isolatedTurnDir(),started=Date.now();
    const pending=join(scratch,`pending-${kind}-${item.arm}-${item.id}.json`);
    write(pending,{started,prompt_sha256});
    try {
      const result=await execute('claude',['-p','--output-format','json','--model',model,...(schema?['--json-schema',JSON.stringify(schema)]:[]),...CLAUDE_ISOLATION],
        {input:prompt,env:providerEnv(),cwd,timeout:180_000});
      write(join(scratch,`transport-${kind}-${item.arm}-${item.id}-${started}.json`),
        {...result,seconds:(Date.now()-started)/1000,prompt_sha256});
      let body;try {body=JSON.parse(result.stdout);}catch {throw new Error('provider returned non-JSON output');}
      const rawFile=join(scratch,`raw-${kind}-${item.arm}-${item.id}-${started}.json`);write(rawFile,body);
      const cost=body.total_cost_usd;
      if(typeof cost!=='number'||!Number.isFinite(cost)||cost<0)throw new Error('missing provider cost');
      spent+=cost;
      if(result.code!==0||body.is_error)throw new Error('provider failed: '+(body.result??result.stderr));
      assert.deepEqual(Object.keys(body.modelUsage??{}),[model],'actual provider model must match pin');
      const text=schema?body.structured_output:body.result;
      if(schema){assert.ok(VERDICTS.includes(text?.verdict));assert.equal(typeof text.reason,'string');}
      else assert.equal(typeof text,'string');
      const row={id:item.id,arm:item.arm,...(schema?text:{answer:text,retrieved:item.retrieved}),prompt_sha256,
        cost_usd:cost,seconds:(Date.now()-started)/1000,models:Object.keys(body.modelUsage),raw_sha256:sha(readFileSync(rawFile)),
        script_sha256:identity.continuation_script_sha256??identity.script_sha256};
      write(file,row);rmSync(pending);console.error(`${kind} ${item.arm} ${item.id}: ${row.seconds.toFixed(1)}s; total USD ${spent.toFixed(3)}`);return row;
    }catch(e){failure=e;write(join(scratch,`failure-${kind}-${item.arm}-${item.id}-${started}.json`),{message:e.message,prompt_sha256});throw e;}
    finally{rmSync(cwd,{recursive:true,force:true});}
  };
  headroom('answers');
  const items=retrieval.corpora.project.arms.flatMap(a=>a.per_query.map(r=>({arm:a.id,id:r.id,retrieved:r.top10.slice(0,5)})));
  const answers=await runPool(items,item=>turn('answer',item,answerPrompt(byId.get(item.id),item.retrieved.map(c=>{
    assert.ok(byCode.has(c),'unknown retrieved entry');return byCode.get(c);
  })),identity.answer_model));
  write(join(scratch,'answers.json'),{identity,answers});
  headroom('judges');
  const shuffled=[...answers].sort((a,b)=>{
    const x=sha(JSON.stringify([20261025,a.id,a.arm])),y=sha(JSON.stringify([20261025,b.id,b.arm]));return x<y?-1:x>y?1:0;
  });
  const judgments=await runPool(shuffled,item=>turn('judge',item,judgePrompt(byId.get(item.id),item.answer),identity.judge_model,SCHEMA));
  write(join(scratch,'judgments.json'),{identity,judgments});
  const result={identity,...summarize(retrieval,answers,judgments),cost_usd:spent,measured_at:new Date().toISOString()};
  write(join(scratch,'summary.json'),result);console.log(JSON.stringify(result,null,2));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const args=process.argv.slice(2);
  if(args[0]==='report'&&args.length===4) {
    console.log(JSON.stringify(summarize(read(args[1]),read(args[2]).answers,read(args[3]).judgments),null,2));
  }else {
    const retryInvalidJudge=args[0]==='resume-missing-judge';
    if(retryInvalidJudge)args.shift();
    if(args.length!==3)throw new Error('usage: answers.mjs RETRIEVAL_JSON PROJECT_TRAINING SCRATCH | report RETRIEVAL_JSON ANSWERS_JSON JUDGMENTS_JSON');
    collect(...args.map(p=>resolve(p)),{retryInvalidJudge}).catch(e=>{console.error(e);process.exitCode=1;});
  }
}
