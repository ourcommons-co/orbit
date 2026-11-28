import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { slotsFor, contextsFor, queryFor, validateExposure, reserveAttempt, finishAttempt, makeTransport, hash, codexBudget, answerPrompt, runAnswers, cardTransports, verifyImplementation, sectionEmbeddingProvider } from '../docs/research/design-map-depth/run.mjs';
import { commandHash } from '../ops/design_map_provider.mjs';
import { DEFAULT_DESIGN_MAP_EMBED } from '../plugin/lib/config.mjs';
import { blindTarget, masker, validateJudgment, beamJudgment, reflectionHeadroom } from '../docs/research/design-map-depth/judge.mjs';
import { annotateCoverage, factCoverage, reviewSelection, verifyS3Public } from '../docs/research/design-map-depth/packet.mjs';
import { json, writePrivate, writeJSON, sealFiles, verifySeal } from '../docs/research/design-map-depth/library.mjs';
import { sha256 } from '../docs/research/design-map-depth/extract.mjs';
import { JEV_ENDPOINT, JEV_SNAPSHOT } from '../ops/design_map_jev.mjs';

const questions=()=>Array.from({length:70},(_,i)=>({qid:`q${i}`,scenario:'A worker receives a duplicate job.',decision_request:'Choose a safe recovery procedure.',tag:i>=60?null:i<9?'card-sufficient':'section-only',era:i<44?'recent':'classic'}));
function scratch(t,changes={}) {
  const root=realpathSync(mkdtempSync(join(tmpdir(),'orbit-s3-test-')));t.after(()=>rmSync(root,{recursive:true,force:true}));
  writeJSON(root,'pilot/s3/launch.json',{network_authorized:true,started:new Date().toISOString(),combined_usd:49,retrieval_usd:2,jev_usd_per_million_input:0.042,...changes});
  writeJSON(root,'pilot/s3/launch-freeze.json',sealFiles(root,['pilot/s3/launch.json']));return root;
}
test('post-retrieval implementation amendment binds original evidence and preserves all other pins',t=>{
  const path='docs/research/design-map-depth/packet.mjs',other='docs/research/design-map-depth/judge.mjs';
  const current=sha256(readFileSync(path)),original='0'.repeat(64);
  const make=(mutate=()=>{},sealIt=true)=>{
    const root=scratch(t,{implementation_hashes:{[path]:original,[other]:sha256(readFileSync(other))}});
    writeJSON(root,'pilot/s3/retrieval-freeze.json',sealFiles(root,[]));
    const config=json(root,'pilot/s3/launch.json');
    const amendment={version:1,scope:'post-retrieval-implementation-only',authorized_by:'operator',authorization:'Approved repair',reason:'Unicode offsets',
      launch_sha256:sha256(readFileSync(join(root,'pilot/s3/launch.json'))),retrieval_freeze_sha256:sha256(readFileSync(join(root,'pilot/s3/retrieval-freeze.json'))),
      changes:[{path,before:original,after:current}]};
    mutate(amendment);
    writeJSON(root,'pilot/s3/implementation-amendment.json',amendment);
    if(sealIt)writeJSON(root,'pilot/s3/implementation-amendment-freeze.json',sealFiles(root,['pilot/s3/implementation-amendment.json']));
    return {root,config};
  };
  const {root,config}=make(),before=readFileSync(join(root,'pilot/s3/launch.json'));
  assert.throws(()=>verifyImplementation(config),/implementation drift/);
  assert.doesNotThrow(()=>verifyImplementation(config,root));
  assert.ok(reserveAttempt(root,{kind:'answer',slot:'one',input_sha256:hash('input'),reserve_usd:0}));
  assert.deepEqual(readFileSync(join(root,'pilot/s3/launch.json')),before);
  for(const mutate of [a=>a.launch_sha256=original,a=>a.retrieval_freeze_sha256=original,a=>a.authorized_by='unknown',
    a=>a.changes[0].before=current,a=>a.changes[0].path='unlisted.mjs',a=>a.changes.push(a.changes[0]),
    a=>a.changes[0].after='1'.repeat(64),a=>a.changes=[]]) {
    const f=make(mutate);assert.throws(()=>verifyImplementation(f.config,f.root),/implementation/);
  }
  for(const invalid of [null,'predecessor','sequence','before']) {
    const f=make(a=>a.changes[0].after='1'.repeat(64));
    const originalPath='pilot/s3/implementation-amendment.json';
    const next={...json(f.root,originalPath),previous_sha256:sha256(readFileSync(join(f.root,originalPath))),
      changes:[{path,before:'1'.repeat(64),after:current}]};
    if(invalid==='predecessor')next.previous_sha256=original;
    if(invalid==='before')next.changes[0].before=original;
    const nextPath='pilot/s3/implementation-amendments/'+(invalid==='sequence'?'002':'001')+'.json';
    writeJSON(f.root,nextPath,next);writeJSON(f.root,nextPath.replace('.json','-freeze.json'),sealFiles(f.root,[nextPath]));
    if(invalid)assert.throws(()=>verifyImplementation(f.config,f.root),/implementation amendment/);
    else assert.doesNotThrow(()=>verifyImplementation(f.config,f.root));
  }
  const unsealed=make(()=>{},false);assert.throws(()=>verifyImplementation(unsealed.config,unsealed.root));
  const tampered=make();writeFileSync(join(tampered.root,'pilot/s3/implementation-amendment.json'),'{}');
  assert.throws(()=>verifyImplementation(tampered.config,tampered.root),/sealed bytes changed/);
  assert.throws(()=>verifyImplementation({...config,implementation_hashes:{[path]:original}},root),/binding/);
});
test('S3 dollar estimates and historical wall deadlines never gate attempts or completed results',t=>{
  const root=scratch(t,{combined_usd:1,retrieval_usd:5,started:'2000-01-01T00:00:00Z'}),input={kind:'answer',slot:'one',input_sha256:hash('one'),reserve_usd:93};
  const a=reserveAttempt(root,input);
  finishAttempt(root,a.prefix,{status:'answered',retry:false,budget_usd:200});
  const b=reserveAttempt(root,{...input,slot:'two',reserve_usd:NaN});
  assert.equal(json(root,b.prefix+'-launch.json').reserve_usd,null);
  finishAttempt(root,b.prefix,{status:'failed',retry:true,failure_kind:'transport',budget_usd:null});
  assert.ok(reserveAttempt(root,{...input,slot:'two'}).prefix.endsWith('003'));
  assert.throws(()=>reserveAttempt(root,{...input,slot:'three'}),/unreconciled/);
});
test('S3 allocates 180 + 20 once, balances six orders, and is independent of input order',()=>{
  const q=questions(),slots=slotsFor(q);assert.equal(slots.length,200);assert.equal(new Set(slots.map(s=>s.id)).size,200);
  assert.deepEqual(slots,slotsFor([...q].reverse()));
  const orders=new Map();for(let i=0;i<180;i+=3){const key=slots.slice(i,i+3).map(s=>s.arm).join();orders.set(key,(orders.get(key)??0)+1);}
  assert.equal(orders.size,6);assert.deepEqual([...orders.values()],[10,10,10,10,10,10]);
  assert.equal(slots.filter(s=>s.role==='probe').length,20);
  assert.throws(()=>slotsFor(q.slice(1)),/70 distinct/);
});
test('section embedding uses the registered E5 prefixes and still rejects runtime prefix drift',t=>{
  const root=scratch(t),map=join(root,'map'),runtime=join(root,'runtime.json');mkdirSync(map);
  const model={path:join(root,'model'),commandHash:commandHash(DEFAULT_DESIGN_MAP_EMBED.command),queryPrefix:'query: ',passagePrefix:'passage: '};
  const policy={version:1,python:join(root,'python'),readOnly:[root],models:{'intfloat/e5-base-v2':model}};
  writeFileSync(runtime,JSON.stringify(policy));
  const env={HOME:root,ORBIT_DESIGN_MAP_RUNTIME:runtime};
  const selected=sectionEmbeddingProvider(map,env);
  assert.equal(selected.model,model.path);assert.equal(selected.queryPrefix,'query: ');assert.equal(selected.passagePrefix,'passage: ');
  model.queryPrefix='unexpected: ';writeFileSync(runtime,JSON.stringify(policy));
  assert.throws(()=>sectionEmbeddingProvider(map,env),/prefix differs/);
});
test('card arms share exact complete bytes, sections are independent, and probes cannot use study indexes',()=>{
  const q=questions()[0],sections=['first complete text','second complete text'].map((payload,i)=>({section_id:`s${i}`,payload,payload_sha256:sha256(payload)}));
  const cards={previews:['a','b','c','d','e'],full:['complete full A','complete full B']};
  const contexts=contextsFor(q,{cards,sections,indexRole:'study'});
  assert.equal(contexts[0].payload,'');assert.equal(contexts[1].card_sha256,contexts[2].card_sha256);assert.ok(contexts[2].payload.startsWith(contexts[1].payload));
  assert.equal(contexts[2].question,queryFor(q));assert.ok(contexts[2].payload.endsWith('second complete text'));
  assert.ok(!answerPrompt(contexts[0]).includes('Reference material:'));
  assert.throws(()=>contextsFor({...q,tag:null},{cards:null,sections,indexRole:'study'}),/mixed/);
  assert.throws(()=>contextsFor(q,{cards,sections:[sections[0],sections[0]],indexRole:'study'}),/distinct/);
  assert.throws(()=>contextsFor(q,{cards,sections:[{...sections[0],payload:'clipped'},sections[1]],indexRole:'study'}),/drift/);
});
test('a successful top-five trace cannot conceal any unscored candidate or changed query',()=>{
  const query='same query',leg={query,reranker:'jev',fallback:false,unscored:0,transports:Array.from({length:50},()=>({query,score:0.2}))};
  const record={query,query_sha256:sha256(query),cards:structuredClone(leg),sections:structuredClone(leg)};
  assert.doesNotThrow(()=>validateExposure(record));
  for(const mutate of [r=>r.cards.transports[49].score=null,r=>r.sections.query='rewritten',r=>r.cards.fallback=true,r=>r.sections.transports.pop()]){const r=structuredClone(record);mutate(r);assert.throws(()=>validateExposure(r));}
});
test('duplicate card passages count separately and one successful duplicate cannot hide a failed candidate',()=>{
  const records=Array.from({length:50},(_,i)=>({prefix:`cards/${String(i+1).padStart(3,'0')}`,request_sha256:hash(i<2?'duplicate':i),score:i===0?null:0.5}));
  assert.throws(()=>cardTransports(records),/unscored/);
  records.push({prefix:'cards/051',request_sha256:hash('duplicate'),score:0.5});
  assert.equal(cardTransports(records).length,50);
});
test('attempt 221 is refused after reconstructing the immutable journal for either stage',t=>{
  const root=scratch(t);
  for(const kind of ['answer','judge']) {
    for(let n=0;n<220;n++) {const prefix=`pilot/s3/attempts/${kind}/${String(n+1).padStart(3,'0')}`;writeJSON(root,prefix+'-launch.json',{kind,slot:`slot${n}`,input_sha256:hash(n),reserve_usd:0});writeJSON(root,prefix+'-result.json',{status:'answered',retry:false,budget_usd:0});}
    assert.throws(()=>reserveAttempt(root,{kind,slot:'overflow',input_sha256:hash(221),reserve_usd:0}),/attempt ceiling/);
  }
});
test('unfinished calls retain reservations; completed or quality-failed slots cannot be retried',t=>{
  const root=scratch(t),input={kind:'answer',slot:'one',input_sha256:hash('one'),reserve_usd:3};
  const a=reserveAttempt(root,input);assert.throws(()=>reserveAttempt(root,{...input,slot:'two'}),/unreconciled/);
  finishAttempt(root,a.prefix,{status:'failed',retry:false,failure_kind:'quality',budget_usd:null});
  assert.throws(()=>reserveAttempt(root,input),/transport\/schema/);
  assert.ok(reserveAttempt(root,{...input,slot:'two',reserve_usd:45}));
});
test('schema retry consumes another attempt; unknown costs are retained and hash drift blocks launch',t=>{
  const root=scratch(t),input={kind:'judge',slot:'one',input_sha256:hash('one'),reserve_usd:0};
  const a=reserveAttempt(root,input);finishAttempt(root,a.prefix,{status:'failed',retry:true,failure_kind:'schema',budget_usd:0});
  assert.ok(reserveAttempt(root,input).prefix.endsWith('002'));
  const root2=scratch(t);assert.ok(reserveAttempt(root2,{...input,reserve_usd:NaN}));
  const p=join(root2,'pilot/s3/launch.json');writeFileSync(p,readFileSync(p,'utf8')+' ');
  assert.throws(()=>reserveAttempt(root2,input),/sealed bytes/);
});
test('Jev transport seals request and response, never retains authorization, and reserves before sending',async t=>{
  const root=scratch(t);let calls=0;
  const transport=makeTransport(root,{qid:'q0',leg:'sections',apiKey:'synthetic-secret',fetchImpl:async(url,init)=>{calls++;assert.equal(url,JEV_ENDPOINT);assert.equal(init.headers.authorization,'Bearer synthetic-secret');return {status:200,headers:{get:()=>null},text:async()=>JSON.stringify({model:JEV_SNAPSHOT,answers:{relevant:{type:'noul',noul:0.75}}})};}});
  await transport.send(JEV_ENDPOINT,{body:JSON.stringify({model:'typesafe/jev-1.14',state:{query:'q',candidate:{id:'opaque',keywords:['recovery']}}})});
  assert.equal(calls,1);assert.equal(transport.records[0].score,0.75);
  assert.ok(!readFileSync(join(root,transport.records[0].prefix+'-request.json'),'utf8').includes('synthetic-secret'));
  const exhausted=scratch(t,{retrieval_usd:0});let sent=false;const noSend=makeTransport(exhausted,{qid:'q0',leg:'sections',apiKey:'x',fetchImpl:()=>{sent=true;throw new Error('synthetic transport');}});
  await assert.rejects(noSend.send(JEV_ENDPOINT,{body:JSON.stringify({model:'typesafe/jev-1.14',state:{query:'q'}})}),/synthetic transport/);assert.equal(sent,true);
});
test('blind targets exclude arm/source metadata; unknown labels, missing facts and extras fail',()=>{
  const q={...questions()[0],key:'Use CARD-1',acceptable_alternatives:[],facts:[{fact_id:'secret-f1',proposition:'Retry safely',required:true,acceptable_equivalents:[]}]};
  const target=blindTarget(q,{id:'id',arm:3,answer:'Follow CARD-1.'},masker(['CARD-1']));
  assert.ok(!JSON.stringify(target).includes('CARD-1'));assert.equal(target.arm,undefined);assert.equal(target.facts[0].id,'F1');
  const good={label:'correct',rationale:'Satisfies the key.',facts:[{id:'F1',status:'present',rationale:'Explicit.'}],unsupported_claims:[],suspected_unblinding:false};
  assert.equal(validateJudgment(good,target),good);
  for(const bad of [{...good,label:'excellent'},{...good,facts:[]},{...good,extra:true}])assert.throws(()=>validateJudgment(bad,target));
});
test('coverage counts equivalent exact evidence in another section, keeps unresolved facts in denominator',()=>{
  const quote='Reconcile before retry.',fact={fact_id:'f',required:true,support:{sha256:sha256(quote)}};
  assert.equal(factCoverage(fact,quote,[{section_id:'different',payload:quote,payload_sha256:sha256(quote)}]).status,'supported');
  assert.equal(factCoverage(fact,quote,[{section_id:'authored',payload:'Other material',payload_sha256:sha256('Other material')}]).status,'unresolved');
});
test('coverage replays S2 code-point spans through annotation and retains exact-match guards',async t=>{
  // Literal offsets are independent of the implementation under test.
  const cases=[
    ['ASCII','x TARGET',2,8,'TARGET'],
    ['BMP','é TARGET',2,8,'TARGET'],
    ['astral before','😀 TARGET',2,8,'TARGET'],
    ['astral within','x A😀B',2,5,'A😀B'],
    ['astral after','TARGET 😀',0,6,'TARGET'],
    ['combining marks','e\u0301 TARGET',3,9,'TARGET'],
    ['multiple astral','😀𐐀 TARGET',3,9,'TARGET'],
    ['whole span','😀',0,1,'😀'],
    ['changed hash','😀 TARGET',2,8,'different'],
    ['empty span','😀 TARGET',2,2,''],
  ];
  for(const [name,body,start,end,quote] of cases)await t.test(name,t=>{
    const root=scratch(t),file='canonical/section.md';
    const bytes='---\nsection_id: s\nsource_id: source\n---\n'+body;
    writePrivate(root,file,bytes);
    writeJSON(root,'final-sub/handoff.json',{canonical_inventory:'inventory.json'});
    writeJSON(root,'inventory.json',[{section_id:'s',source_id:'source',file,file_sha256:sha256(bytes)}]);
    const fact={fact_id:'f',required:true,support:{section_id:'s',section_sha256:sha256(bytes),start,end,sha256:sha256(quote)}};
    writeJSON(root,'pilot/questions.json',[{qid:'q',section_ids:['s'],facts:[fact]}]);
    const query='query',payload='😀 '+quote+' tail';
    const sections={query,reranker:'jev',fallback:false,unscored:0,
      transports:Array.from({length:50},()=>({query,score:1})),
      hits:[{section_id:'another-section',payload,payload_sha256:sha256(payload)}]};
    writeJSON(root,'pilot/s3/retrieval/q.json',{query,query_sha256:sha256(query),cards:null,sections,
      contexts:[{arm:1,payload:'',context_sha256:sha256('')},{arm:2,payload:'unrelated',context_sha256:sha256('unrelated')},{arm:3,payload,context_sha256:sha256(payload)}]});
    const seal=sealFiles(root,['pilot/s3/retrieval/q.json']);
    writeJSON(root,'pilot/s3/retrieval-freeze.json',seal);
    if(['changed hash','empty span'].includes(name)) {
      assert.throws(()=>annotateCoverage(root),/frozen support span drift/);
      assert.throws(()=>readFileSync(join(root,'pilot/retrieval-coverage.jsonl')), {code:'ENOENT'});
      return;
    }
    assert.deepEqual(annotateCoverage(root),{questions:1,required:1,unresolved:0});
    const row=JSON.parse(readFileSync(join(root,'pilot/retrieval-coverage.jsonl'),'utf8'));
    assert.equal(row.authored_section_hit,false);
    assert.equal(row.facts[0].status,'supported');
    assert.deepEqual(row.arms.map(a=>a.facts[0].status),['absent','unresolved','supported']);
    for(const coverage of [row.facts[0],row.arms[2].facts[0]]) {
      assert.equal(coverage.witnesses.length,1);
      const witness=coverage.witnesses[0];
      assert.equal(payload.slice(witness.start,witness.end),quote);
      assert.equal(witness.sha256,sha256(quote));
    }
    verifySeal(root,seal);
    verifySeal(root,json(root,'pilot/s3/coverage-freeze.json'));
  });
});
test('packet adds both discordant answers, deduplicates ten seeded targets and excludes probes from primary review',()=>{
  const q=questions(),mapping=slotsFor(q).map(s=>({...s,blind_id:hash(['blind',s.id])}));
  const judgments=mapping.map(m=>({id:m.blind_id,label:m.qid==='q0'&&m.arm===3?'wrong':'correct'}));
  const selected=reviewSelection(mapping,q,judgments);assert.equal(selected.ten.length,10);assert.equal(new Set(selected.selected).size,selected.selected.length);
  for(const arm of [2,3])assert.ok(selected.selected.includes(mapping.find(m=>m.qid==='q0'&&m.arm===arm).blind_id));
  assert.ok(selected.ten.every(id=>mapping.find(m=>m.blind_id===id).role==='study'));
});
test('cost accounting keeps missing usage unknown and includes input, cache and reasoning/output rates',()=>{
  assert.equal(codexBudget(null,{usd_per_codex_credit:0.04}),null);
  assert.equal(codexBudget({input_tokens:1000000,cached_input_tokens:0,output_tokens:1000000},{usd_per_codex_credit:0.04}),12);
});
test('registered answer loop dispatches exactly 200 isolated calls and resumes without another call',async t=>{
  const root=scratch(t,{usd_per_codex_credit:0.04}),q=questions().map((q,i)=>({...q,author:{session_id:`author-${i}`}})),slots=slotsFor(q),paths=[];
  writeJSON(root,'pilot/questions.json',q);writeJSON(root,'pilot/s3/slots.json',slots);
  for(const question of q) {
    const query=queryFor(question),leg={query,reranker:'jev',fallback:false,unscored:0,transports:Array.from({length:50},()=>({query,score:0.2}))};
    const contexts=slots.filter(s=>s.qid===question.qid).map(s=>({arm:s.arm,question:query,payload:'',context_sha256:sha256('')}));
    const path=`pilot/s3/retrieval/${question.qid}.json`;writeJSON(root,path,{query,query_sha256:sha256(query),cards:question.tag===null?null:leg,sections:leg,contexts});paths.push(path);
  }
  writeJSON(root,'pilot/s3/retrieval-freeze.json',sealFiles(root,paths));let calls=0;
  const options={headroom:()=>({provider:'codex',block:[],readings:{codex:{windows:[{pct:20}]}}}),invoke:(command,args,opts)=>{
    calls++;assert.equal(command,'codex');assert.ok(args.includes('model_provider="orbit-study-openai"'));assert.ok(args.includes('model_providers.orbit-study-openai.request_max_retries=0'));assert.ok(!args.some(a=>a.startsWith('model_providers.openai.')));assert.equal(opts.timeout,0);assert.ok(args.includes('features.shell_tool=false'));assert.ok(args.includes('model_reasoning_effort="high"'));assert.equal(args.at(-2),'gpt-6.1-sol');
    writeFileSync(args[args.indexOf('-o')+1],JSON.stringify({answer:'Reconcile the effect before retrying.'}));
    return {status:0,stdout:JSON.stringify({type:'thread.started',thread_id:`answer-${calls}`})+'\n'+JSON.stringify({type:'turn.completed',usage:{input_tokens:100,output_tokens:10}}),stderr:''};
  }};
  assert.deepEqual(await runAnswers(root,options),{answers:200});assert.equal(calls,200);
  // A complete run is immutable: resumption must verify its seal and return its count.
  assert.deepEqual(await runAnswers(root,{...options,invoke:()=>assert.fail('completed slot redispatched')}),{answers:200});
});
test('Reflection preflight records usage without local token ceilings and still enforces provider availability',async t=>{
  const model={id:'Beam-1.0-501B-A23B',context_length:1048576,max_output_tokens:131072,default_parameters:{temperature:1},reasoning:{enabled:true}};
  const root=scratch(t,{judge_defaults_sha256:hash({parameters:model.default_parameters,reasoning:model.reasoning})});
  const empty=join(root,'empty'),bin=join(root,'bin');mkdirSync(empty,{mode:0o700});mkdirSync(bin);mkdirSync(join(root,'.mirror'));
  writeFileSync(join(bin,'mirror'),'#!/bin/sh\nexit 1\n',{mode:0o755});
  writeJSON(root,'.mirror/config.json',{usage_warning_acknowledged:true,trusted_directories:[empty]});
  const now=Date.parse('2030-01-02T12:00:00Z');
  writeJSON(root,'pilot/s3/attempts/judge/001-launch.json',{started:'2030-01-02T10:00:00Z'});
  writeJSON(root,'pilot/s3/attempts/judge/001-result.json',{usage:{tokens:{input:266242,cache_read:12000000,output:875367}}});
  // Unknown usage is disclosed, not replaced with a model-maximum reservation.
  writeJSON(root,'pilot/s3/attempts/judge/002-launch.json',{started:'2030-01-02T10:01:00Z'});
  writeJSON(root,'pilot/s3/attempts/judge/002-result.json',{usage:null});
  const env={HOME:root,PATH:bin,REFLECTION_API_KEY:'synthetic-key'};let requests=0;
  const options={env,now,sleep:()=>assert.fail('old requests need no rate delay'),fetchImpl:async()=>{requests++;return {status:200,headers:{get:()=>59},json:async()=>({data:[model]})};}};
  const result=await reflectionHeadroom(root,empty,options);
  assert.equal(requests,1);assert.equal(result.available,true);
  assert.equal(result.recorded_uncached_input,266242);assert.equal(result.recorded_cached_input,12000000);
  assert.equal(result.recorded_output,875367);assert.equal(result.unknown_usage_calls,1);
  await assert.rejects(reflectionHeadroom(root,empty,{...options,fetchImpl:async()=>({status:429})}),/availability request failed/);
  await assert.rejects(reflectionHeadroom(root,empty,{...options,fetchImpl:async()=>({status:200,headers:{get:()=>null},json:async()=>({data:[model]})})}),/headroom unknown/);
  await assert.rejects(reflectionHeadroom(root,empty,{...options,fetchImpl:async()=>({status:200,headers:{get:()=>59},json:async()=>({data:[{...model,default_parameters:{}}]})})}),/defaults drift/);
});
test('Beam adapter enforces the host, one iteration and native no-tools evidence without a runtime deadline',async t=>{
  const root=scratch(t),empty=join(root,'empty');mkdirSync(empty,{mode:0o700});
  const model='Beam-1.0-501B-A23B',value={label:'partly',rationale:'Missing one prerequisite.',facts:[],unsupported_claims:[],suspected_unblinding:false};
  const plan={command:'synthetic-mirror',args:['--no-update','--api','reflection','--model',model,'--approval-mode','approve','--max-iterations','1','exec','-'],cwd:empty,env:{},record:{provider:'reflection',model,endpoint:'https://api.reflection.ai/openai/v1'}};
  const options={root,scratch:empty,prefix:'pilot/s3/synthetic-1',prompt:'Synthetic target',build:()=>plan,
    invoke:(command,args,opts)=>{assert.equal(opts.timeout,0);return {status:0,stdout:JSON.stringify(value),stderr:'mirror: session '+'a'.repeat(32)};},
    usage:()=>({tokens:{input:20,output:10},requests:1,models:[model],apis:['reflection']}),
    inspect:()=>({inspected:true,malformed:0,requests:1,assistants:1,compactions:0,tool_requests:0,tool_executions:0})};
  assert.equal((await beamJudgment(options)).record.status,'answered');
  const bad=await beamJudgment({...options,prefix:'pilot/s3/synthetic-2',inspect:()=>({...options.inspect(),tool_requests:1})});
  assert.equal(bad.record.status,'failed');assert.equal(bad.record.retry,false);assert.equal(bad.value,null);
  const limited=await beamJudgment({...options,prefix:'pilot/s3/synthetic-quota',invoke:()=>({status:1,stdout:'',stderr:'429 daily_allowance_exhausted'})});
  assert.equal(limited.record.status,'failed');assert.equal(limited.record.retry,false);assert.equal(limited.value,null);
  await assert.rejects(beamJudgment({...options,prefix:'pilot/s3/synthetic-3',build:()=>({...plan,record:{...plan.record,endpoint:'https://untrusted.example'}}),invoke:()=>assert.fail('host check must precede transmission')}),/host mismatch/);
});
test('public S3 export rejects private or invented completion fields',()=>{
  const value={schema_version:1,stage:'S3',verdict:'packet-delivered-not-reviewed',answers:200,judgments:200,answer_attempts:200,judge_attempts:200,answer_model:'gpt-6.1-sol',answer_effort:'high',judge_model:'Beam-1.0-501B-A23B',unknown_reported_costs:400,packet_sha256:'a'.repeat(64),review_complete:false};
  assert.doesNotThrow(()=>verifyS3Public(value));
  for(const bad of [{...value,question:'private'},{...value,answers:199},{...value,review_complete:true},{...value,judge_attempts:221}])assert.throws(()=>verifyS3Public(bad));
});
