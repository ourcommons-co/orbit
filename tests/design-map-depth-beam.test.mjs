import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {beamCall,BEAM_MODEL,parseBeam,rateDelay} from '../docs/research/design-map-depth/beam.mjs';
const schema={type:'object',required:['label'],properties:{label:{enum:['correct','wrong']}}};
function fixture(t){const root=realpathSync(mkdtempSync(join(tmpdir(),'beam-fixture-'))),scratch=join(root,'scratch');mkdirSync(scratch,{mode:0o700});t.after(()=>rmSync(root,{recursive:true,force:true}));return {root,scratch,prefix:'authoring/attempt-1',prompt:'Synthetic rubric',schema,build:({brief})=>({command:'fixture',args:['--no-update','--api','reflection','--model',BEAM_MODEL,'--approval-mode','approve','--max-iterations','1','exec','-'],cwd:scratch,env:{},stdin:brief,record:{provider:'reflection',model:BEAM_MODEL,endpoint:'https://api.reflection.ai/openai/v1'}}),usage:()=>null,inspect:()=>({inspected:true,requests:1,assistants:1,compactions:0,tool_requests:0,tool_executions:0})};}
test('strict JSON schema refuses fences, arrays, extra fields, missing fields and enum errors',()=>{
 assert.deepEqual(parseBeam('{"label":"correct"}',schema),{label:'correct'});
 for(const text of ['```json\n{"label":"correct"}\n```','[]','{}','{"label":"x"}','{"label":"correct","extra":1}','{"label":"correct"} trailing'])assert.throws(()=>parseBeam(text,schema));
});
test('Reflection host mismatch aborts before invocation',async t=>{const f=fixture(t),build=f.build;f.build=x=>{const p=build(x);p.record.endpoint='https://untrusted.example/v1';return p;};await assert.rejects(beamCall({...f,invoke:()=>assert.fail('must not transmit')}),/host mismatch/);});
test('single turn uses scratch, stdin, exact argv and retains unknown usage/cost',async t=>{const f=fixture(t);const r=await beamCall({...f,invoke:(cmd,args,opts)=>{assert.equal(args[args.indexOf('--approval-mode')+1],'approve');assert.equal(args[args.indexOf('--max-iterations')+1],'1');assert.equal(opts.cwd,f.scratch);assert.match(opts.input,/Use no tools/);return {status:0,stdout:'{"label":"correct"}',stderr:'mirror: session '+ 'a'.repeat(32)};}});assert.equal(r.record.status,'answered');assert.equal(r.record.usage,null);assert.equal(r.record.reported_usd,null);assert.equal(r.record.host,'api.reflection.ai');});
test('schema error consumes retry; rate refusal checkpoints and blocks later calls',async t=>{const f=fixture(t);let r=await beamCall({...f,invoke:()=>({status:0,stdout:'{}',stderr:'mirror: session '+'a'.repeat(32)})});assert.equal(r.record.retry,true);r=await beamCall({...f,prefix:'authoring/attempt-2',invoke:()=>({status:1,stdout:'',stderr:'mirror: 429 rate limiting'})});assert.equal(r.record.stop,true);await assert.rejects(beamCall({...f,prefix:'authoring/attempt-3',invoke:()=>assert.fail('must stop')}),/checkpoint/);});
test('pacing waits at the fiftieth launch in a rolling minute',()=>{assert.equal(rateDelay(Array(49).fill(1000),2000),0);assert.equal(rateDelay(Array(50).fill(1000),2000),59001);assert.equal(rateDelay(Array(50).fill(1000),61001),0);});
test('multiple native requests stop before accepting a response',async t=>{const f=fixture(t),r=await beamCall({...f,usage:()=>({requests:2,compactions:0}),invoke:()=>({status:0,stdout:'{"label":"correct"}',stderr:'mirror: session '+'a'.repeat(32)})});assert.equal(r.record.stop,true);assert.equal(r.value,null);});
import {authorProvider,authorOne} from '../docs/research/design-map-depth/author.mjs';
import {writeJSON} from '../docs/research/design-map-depth/library.mjs';
test('two failed Beam drafts per slot enable Codex; historical Claude failures do not',()=>{
 assert.equal(authorProvider([{provider:'claude',status:'failed'},{provider:'reflection',status:'failed'}]),'reflection');
 assert.equal(authorProvider([{provider:'reflection',status:'failed'},{provider:'reflection',status:'failed'}]),'codex');
 assert.equal(authorProvider([{provider:'reflection',status:'failed'},{provider:'reflection',status:'rejected'}]),'reflection');
 assert.equal(authorProvider([{provider:'reflection',status:'accepted'}]),'reflection');
});
test('registered RA5 refuses the legacy Claude entry point before invoking a provider',t=>{const f=fixture(t);writeJSON(f.root,'pilot/ra5/registration.json',{});assert.throws(()=>authorOne(f.root,{invoke:()=>assert.fail('must not call Claude')}),/forbids legacy/);});
import {codexCall,codexArgs} from '../docs/research/design-map-depth/codex-call.mjs';
import {writeFileSync} from 'node:fs';
test('Codex fallback pins high effort and disables tools; records a fresh session',async t=>{
 const f=fixture(t),h={provider:'codex',block:[],readings:{codex:{windows:[{pct:20}]}}};
 const r=await codexCall({...f,headroom:()=>h,invoke:(cmd,args,opts)=>{assert.equal(cmd,'codex');assert.ok(args.includes('model_reasoning_effort="high"'));assert.ok(args.includes('features.shell_tool=false'));assert.ok(args.includes('--ignore-rules'));assert.equal(args.at(-2),'gpt-6.1-sol');writeFileSync(args[args.indexOf('-o')+1],'{"label":"correct"}');return {status:0,stdout:JSON.stringify({type:'thread.started',thread_id:'fresh-review'})+'\n'+JSON.stringify({type:'turn.completed',usage:{input_tokens:10,output_tokens:4}}),stderr:''};}});
 assert.equal(r.record.status,'answered');assert.equal(r.record.family,'GPT');assert.equal(r.record.session_id,'fresh-review');
});
test('Codex headroom exhaustion refuses before launch',async t=>{const f=fixture(t);await assert.rejects(codexCall({...f,headroom:()=>({provider:'codex',block:[],readings:{codex:{windows:[{pct:100}]}}}),invoke:()=>assert.fail('must not launch')}),/headroom/);});
import {transportRetries} from '../docs/research/design-map-depth/author.mjs';
test('transport/schema retry accounting spans historical interruptions and both providers',()=>{
 const ledger=[{attempt:1,status:'interrupted'},{attempt:2,status:'failed',provider:'reflection'},{attempt:3,status:'failed',provider:'codex'},{attempt:4,status:'failed',failure:'missing source support'}];
 assert.equal(transportRetries(ledger,a=>({retry:[2,3].includes(a.attempt)})),3);
});
test('successful source JSON mentioning rate limits is data, not a provider refusal',async t=>{
 const f=fixture(t),schema={type:'object',required:['reason'],properties:{reason:{type:'string'}}};
 const r=await beamCall({...f,schema,invoke:()=>({status:0,stdout:'{"reason":"Apply rate limiting and a daily quota."}',stderr:'mirror: session '+'a'.repeat(32)})});
 assert.equal(r.record.status,'answered');assert.equal(r.record.stop,false);assert.equal(r.record.retry,false);
});
test('successful source JSON still stops on multiple native requests after false-refusal correction',async t=>{
 const f=fixture(t),schema={type:'object',required:['reason'],properties:{reason:{type:'string'}}};
 const usage={requests:2,compactions:0,models:[BEAM_MODEL],apis:['reflection']};
 const r=await beamCall({...f,schema,usage:()=>usage,invoke:()=>({status:0,stdout:'{"reason":"Apply rate limiting."}',stderr:'mirror: session '+'a'.repeat(32)})});
 assert.equal(r.record.failure,'single inference boundary violated');
 assert.deepEqual(r.record.usage,usage);assert.equal(r.record.stop,true);assert.equal(r.record.retry,false);assert.equal(r.value,null);
 await assert.rejects(beamCall({...f,prefix:'authoring/attempt-2',invoke:()=>assert.fail('must not transmit')}),/checkpoint/);
});
import {verifyCalibrationPrivate} from '../docs/research/design-map-depth/freeze.mjs';
test('RA5 cannot pass its calibration gate with historical Claude evidence',t=>{const f=fixture(t);writeJSON(f.root,'pilot/ra5/registration.json',{});assert.throws(()=>verifyCalibrationPrivate(f.root),/RA5 Beam calibration pending/);});
test('source-support review failures count toward the same-slot Beam fallback',()=>{
 const prior=[{attempt:1,provider:'reflection',status:'failed'},{attempt:2,provider:'reflection',status:'accepted'}];
 assert.equal(authorProvider(prior),'reflection');assert.equal(authorProvider(prior,[2]),'codex');
});

import {aggregateIsolation} from '../lib/mirror-adapter.mjs';
const pb=(n,b)=>Buffer.concat([Buffer.from([n*8+2,b.length]),b]);
const txt=(n,s)=>pb(n,Buffer.from(s));
const entry=fields=>({entry_id:'fixture',payload:Buffer.concat([txt(2,'fixture'),...fields])});
test('native tool result is detected without relying on request counts or stdout',async t=>{
 const evidence=aggregateIsolation([entry([pb(4,pb(4,txt(1,'call')))])]);
 assert.equal(evidence.inspected,true);assert.equal(evidence.tool_executions,1);
 const f=fixture(t),r=await beamCall({...f,inspect:()=>evidence,invoke:()=>({status:0,stdout:'{"label":"correct"}',stderr:'mirror: session '+'a'.repeat(32)})});
 assert.equal(r.value,null);assert.equal(r.record.protocol_violation,true);assert.equal(r.record.stop,false);assert.equal(r.record.retry,false);
});
test('native tool request and approved execution are distinct evidence',()=>{
 assert.equal(aggregateIsolation([entry([pb(4,pb(3,pb(2,txt(1,'call'))))])]).tool_requests,1);
 assert.equal(aggregateIsolation([entry([pb(13,Buffer.from([24,2]))])]).tool_executions,1);
 assert.equal(aggregateIsolation([entry([pb(13,Buffer.from([24,3]))])]).tool_executions,0);
 assert.equal(aggregateIsolation([{payload:Buffer.from([255])}]).inspected,false);
});
test('missing native evidence fails closed',async t=>{
 const f=fixture(t),r=await beamCall({...f,inspect:()=>null,invoke:()=>({status:0,stdout:'{"label":"correct"}',stderr:'mirror: session '+'a'.repeat(32)})});
 assert.equal(r.value,null);assert.equal(r.record.stop,true);assert.match(r.record.failure,/evidence unavailable/);
});
test('three consecutive violations stop; each consumes an attempt',async t=>{
 const f=fixture(t);for(let n=1;n<=3;n++){
 const r=await beamCall({...f,prefix:'authoring/attempt-'+n,inspect:()=>({inspected:true,tool_executions:1}),invoke:()=>({status:0,stdout:'{"label":"correct"}',stderr:'mirror: session '+'a'.repeat(32)})});
 assert.equal(r.value,null);assert.equal(r.record.consecutive_violations,n);assert.equal(r.record.stop,n>=3);
 }
 await assert.rejects(beamCall({...f,prefix:'authoring/attempt-5',invoke:()=>assert.fail('must not transmit')}),/checkpoint/);
});
import {DatabaseSync} from 'node:sqlite';
import {readSessionIsolationSync} from '../lib/mirror-adapter.mjs';
import {resolvedI1} from '../docs/research/design-map-depth/beam.mjs';
import {sha256} from '../docs/research/design-map-depth/extract.mjs';
import {readFileSync} from 'node:fs';
test('read-only native database inspection proves a clean single assistant turn',t=>{
 const f=fixture(t),database=join(f.root,'native.db'),session='b'.repeat(32);
 const assistant=entry([pb(4,Buffer.concat([pb(3,txt(1,'{"label":"correct"}')),pb(5,Buffer.alloc(0)),Buffer.from([56,1])])),pb(8,Buffer.concat([txt(1,BEAM_MODEL),txt(2,'reflection')]))]);
 const db=new DatabaseSync(database);db.exec('CREATE TABLE react_entry(session_id TEXT,entry_id TEXT,payload BLOB,sequence INTEGER)');
 db.prepare('INSERT INTO react_entry VALUES(?,?,?,?)').run(session,assistant.entry_id,assistant.payload,1);db.close();
 const before=sha256(readFileSync(database)),i=readSessionIsolationSync({session,database});
 assert.deepEqual(i,{inspected:true,tool_requests:0,tool_executions:0,malformed:0,requests:1,assistants:1,compactions:0});
 assert.equal(sha256(readFileSync(database)),before);
 assert.equal(readSessionIsolationSync({session:'c'.repeat(32),database}).inspected,false);
});
test('operator I1 disposition resolves only the exact immutable excluded record',t=>{
 const f=fixture(t),path='authoring/attempt-87.json';writeJSON(f.root,path,{status:'blocked'});
 writeJSON(f.root,'pilot/ra5/i1/resolution.json',{boundary:'I1',excluded_attempt:87,records:{[path]:sha256(readFileSync(join(f.root,path)))}});
 assert.equal(resolvedI1(f.root,path),true);
 writeFileSync(join(f.root,path),JSON.stringify({status:'accepted'}));assert.equal(resolvedI1(f.root,path),false);
});

import {authorRetryPolicy} from '../docs/research/design-map-depth/beam.mjs';
import {chargedAuthorAttempts,amendedAuthorAllowance} from '../docs/research/design-map-depth/author.mjs';
function registerAccounting(f,exempt_records={}) {
 writeFileSync(join(f.root,'registration.txt'),'prospective');
 writeJSON(f.root,'pilot/ra5/author-accounting/registration.json',{policy:'RA1-author-attempts',ceiling:145,prior_attempts:23,registration_commit:'a'.repeat(40),registration_sha256:sha256('prospective'),exempt_records});
 const p=join(f.root,'pilot/ra5/author-accounting/registration.md');writeFileSync(p,'prospective');
}
test('author schema failures use RA1 budget while non-author retry cap remains',async t=>{
 const f=fixture(t);registerAccounting(f);
 for(let n=1;n<=9;n++) {
  const r=await beamCall({...f,prefix:'authoring/attempt-'+n,invoke:()=>({status:0,stdout:'{}',stderr:'mirror: session '+'a'.repeat(32)})});assert.equal(r.record.retry,true);
 }
 for(let n=1;n<=7;n++)await beamCall({...f,prefix:'judging/attempt-'+n,invoke:()=>({status:0,stdout:'{}',stderr:'mirror: session '+'a'.repeat(32)})});
 await assert.rejects(beamCall({...f,prefix:'judging/attempt-8',invoke:()=>assert.fail('must not transmit')}),/retry ceiling/);
});
test('immutable local failure disposition refunds only proven launches; budget and yield still stop',t=>{
 const f=fixture(t),p='authoring/attempt-88-result.json';
 writeJSON(f.root,p,{provider:'codex',status:'failed',session_id:null,usage:null});registerAccounting(f,{[p]:sha256(readFileSync(join(f.root,p)))});
 const ledger=[{attempt:87},{attempt:88},{attempt:89}];assert.equal(chargedAuthorAttempts(f.root,ledger),2);
 assert.throws(()=>amendedAuthorAllowance(168,69,70),/yield/);
 assert.throws(()=>amendedAuthorAllowance(150,55,60),/yield/);
 writeFileSync(join(f.root,p),'{}');assert.throws(()=>authorRetryPolicy(f.root),/disposition drift/);
});
test('Codex startup failures are logged without charging a provider request; unknown failures stay charged',async t=>{
 const f=fixture(t),headroom=()=>({provider:'codex',block:[],readings:{codex:{windows:[{pct:20}]}}});
 const first=await codexCall({...f,headroom,invoke:()=>({status:1,stdout:'',stderr:'Error: failed to initialize in-process app-server client: permission denied'})});
 assert.equal(first.record.provider_request_made,false);assert.equal(first.record.retry,true);
 const second=await codexCall({...f,prefix:'authoring/attempt-2',headroom,invoke:()=>({status:1,stdout:'',stderr:'unknown network failure'})});assert.notEqual(second.record.provider_request_made,false);
});

import {replayInterruptedTransport} from '../docs/research/design-map-depth/beam.mjs';
import {writePrivate} from '../docs/research/design-map-depth/library.mjs';
const emptyIteration={inspected:true,malformed:0,requests:0,assistants:0,compactions:0,tool_requests:0,tool_executions:0};
test('empty failed turn is a charged transport retry; claimed success still requires a final iteration',async t=>{
 const f=fixture(t),invoke=()=>({status:120,stdout:'',stderr:'mirror: session '+'a'.repeat(32)});
 const failed=await beamCall({...f,inspect:()=>emptyIteration,invoke});
 assert.equal(failed.record.status,'failed');assert.equal(failed.record.retry,true);assert.equal(failed.record.stop,false);assert.equal(failed.value,null);
 const success=await beamCall({...f,prefix:'annotation/next',inspect:()=>emptyIteration,invoke:()=>({status:0,stdout:'{"label":"correct"}',stderr:'mirror: session '+'b'.repeat(32)})});
 assert.equal(success.record.stop,true);assert.equal(success.value,null);
});
test('legacy empty-turn classification replays exact raw evidence and counts against retries',async t=>{
 const f=fixture(t),session='a'.repeat(32),prefix='annotation/legacy';
 const r={prefix,status:'failed',stop:true,retry:false,failure:'single final iteration not evidenced',exit:{code:120,signal:null},isolation:emptyIteration,session_id:session,output_sha256:sha256(''),started:'2000-01-01T00:00:00.000Z'};
 writePrivate(f.root,prefix+'-stdout.json','');writePrivate(f.root,prefix+'-stderr.txt','mirror: session '+session+'\n');
 assert.equal(replayInterruptedTransport(f.root,r),true);
 for(const change of [{exit:{code:0}},{isolation:{...emptyIteration,inspected:false}},{isolation:{...emptyIteration,tool_requests:1}},{isolation:{...emptyIteration,malformed:1}},{protocol_violation:true},{output_sha256:'0'.repeat(64)}])assert.equal(replayInterruptedTransport(f.root,{...r,...change}),false);
 for(let n=0;n<7;n++){writeJSON(f.root,`pilot/ra5/calls/legacy-${n}-launch.json`,r);writeJSON(f.root,`pilot/ra5/calls/legacy-${n}-result.json`,r);}
 await assert.rejects(beamCall({...f,invoke:()=>assert.fail('retry ceiling must stop')}),/retry ceiling/);
 writeFileSync(join(f.root,prefix+'-stderr.txt'),'mirror: session '+session+'\nmirror: quota exceeded');assert.equal(replayInterruptedTransport(f.root,r),false);
 writeFileSync(join(f.root,prefix+'-stderr.txt'),'mirror: session '+session);writeFileSync(join(f.root,prefix+'-stdout.json'),'{}');assert.equal(replayInterruptedTransport(f.root,r),false);
});

test('Codex configuration errors stop without transport retries or a provider request',async t=>{
 const f=fixture(t),headroom=()=>({provider:'codex',block:[],readings:{codex:{windows:[{pct:20}]}}});
 const result=await codexCall({...f,headroom,invoke:()=>({status:1,stdout:'',stderr:'Error loading config.toml: model_providers contains reserved built-in provider IDs: `openai`.'})});
 assert.equal(result.record.retry,false);assert.equal(result.record.failure_kind,'configuration');assert.equal(result.record.provider_request_made,false);
});
