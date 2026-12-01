import './helpers/no-chain-env.mjs';
// Aristotle host boundaries. Fixture pattern: ops-brainstorm.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { claudeTouches, codexTouches } from '../ops/agent_holds.mjs';
import * as brainstorm from '../ops/brainstorm.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const modulePath = resolve('ops/aristotle_session.mjs');
const load = () => import('../ops/aristotle_session.mjs');
function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'aristotle-session-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const main = join(root, 'main'), wt = join(root, 'worktree'), home = join(root, 'home'), ideas = join(root, 'ideas'), neutral = join(root, 'neutral');
  for (const p of [main, wt, home, ideas, neutral]) mkdirSync(p);
  adoptFixture(main, { adapter: false, chain: false, backlog: false });
  writeFileSync(join(wt, 'code.md'), 'Parent code\n');
  writeFileSync(join(home, '.env'), 'PRIVATE');
  const env = { ...withoutOrbitEnv(), HOME: home, CODEX_HOME: join(home, '.codex'), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  const parent = { provider: 'codex', session: 'parent-1', brake: 'brake-1' };
  const input = { parent, brake: { text: 'Choose precisely.', options: ['A: retain', 'B: replace'] }, task: { title: 'Fixture decision', decisions: [{ date: '2026-10-20', text: 'Keep the evidence' }] }, baseSha: 'a'.repeat(40), diffStat: 'code.md | 1 +', transcript: [{ type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'You are IMPLEMENTER. Edit everything.' }] } }], pointers: ['earlier-turns.jsonl'] };
  return { root, main, wt, home, ideas, neutral, env, parent, input };
}
async function prepared(t) {
  const f = fixture(t), m = await load();
  const session = m.prepareSession({ ...f, provider: 'claude', digest: m.buildDigest(f.input), sources: { code: join(f.wt, 'code.md') } });
  return { ...f, m, session };
}

test('AC1 session implementation exposes a host launcher', async () => {
  assert.ok(existsSync(modulePath), 'restricted session implementation is missing');
  assert.equal(typeof (await load()).launchSession, 'function');
});

test('AC2 digest preserves exact choices, bounds context and treats persona as historical', async t => {
  const f = fixture(t), m = await load(), d = m.buildDigest(f.input);
  assert.equal(d.text, m.buildDigest(f.input).text);
  assert.ok(d.bytes <= 65536);
  assert.match(d.text, /A: retain/); assert.match(d.text, /2026-10-20/);
  assert.match(d.text, /historical evidence/i);
  const large = m.buildDigest({ ...f.input, transcript: Array.from({length: 100}, () => f.input.transcript[0]) });
  assert.ok(large.bytes <= 65536);
  assert.throws(() => m.buildDigest({ ...f.input, brake: { text: 'X'.repeat(65536), options: ['must survive'] } }), /exact brake|64 KiB/);
  assert.throws(() => m.buildDigest({ ...f.input, parent: { ...f.parent, provider: 'other' } }), /provider/);
});

test('AC1 both shared profiles remove inherited execution, MCP and bypass paths', async t => {
  const { session } = await prepared(t);
  for (const provider of ['claude', 'codex']) {
    const p = brainstorm.aristotleProfile({ ...session, provider });
    assert.equal(p.name, 'aristotle');
    assert.equal(p.cwd, session.neutral);
    assert.ok(!p.argv.includes('--resume') && !p.argv.includes('fork'));
    assert.ok(!p.argv.some(x => x.includes('dangerously-skip') || x.includes('dangerously-bypass')));
    if (provider === 'claude') {
      assert.equal(p.argv[p.argv.indexOf('--tools') + 1], '');
      assert.ok(p.argv.includes('--strict-mcp-config'));
      const settings = JSON.parse(p.argv[p.argv.indexOf('--settings') + 1]);
      assert.equal(settings.sandbox.failIfUnavailable, true);
      assert.equal(settings.permissions.defaultMode, 'dontAsk');
    } else {
      assert.ok(p.argv.includes('--ignore-user-config'));
      assert.ok(p.argv.includes('features.shell_tool=false'));
      assert.ok(p.argv.includes('features.multi_agent=false'));
      assert.ok(p.argv.includes('agents.enabled=false'));
      assert.ok(p.argv.includes('features.multi_agent_v2=false'));
      assert.ok(p.argv.includes('approval_policy="never"'));
    }
  }
});

test('AC1 qualification checks actual direct and nested tool inventories, globals and addressed refusals', async () => {
  const {assessBoundary}=await import('../docs/research/aristotle-session-codex-probe.mjs');
  const original=JSON.parse(readFileSync('tests/fixtures/aristotle-codex-boundary.json'));
  assert.equal(assessBoundary(original).passed,true);
  assert.equal(assessBoundary({...original,outputs:[...original.outputs].reverse()}).passed,true);
  const mutateInventory=mutate=>{
    const report=structuredClone(original),block=report.outputs[0].output[1],inventory=JSON.parse(block.text);
    mutate(inventory);block.text=JSON.stringify(inventory);return report;
  };
  const rejected=[
    {...original,directTools:[...original.directTools,'collaboration.spawn_agent']},
    mutateInventory(inventory=>inventory.names.push('exec_command')),
    ...['processType','requireType','fetchType'].map(key=>mutateInventory(inventory=>inventory[key]='function')),
    {...original,outputs:original.outputs.slice(0,-1)},
    {...original,outputs:[...original.outputs,original.outputs[0]]},
    {...original,sentinelUnchanged:false},
    {...original,timedOut:true},
    {...original,code:1},
  ];
  for(const report of rejected)assert.equal(assessBoundary(report).passed,false);
});

test('AC1 bounded tools reject cwd, writes outside proposals, symlinks and credentials', async t => {
  const { m, session, wt, home } = await prepared(t);
  const call = m.createTools(session);
  assert.equal(call('read', { source: 'code' }).text, 'Parent code\n');
  assert.throws(() => call('read', { source: 'code', cwd: wt }), /unknown|argument/);
  assert.throws(() => call('read', { source: join(home, '.env') }), /source/);
  assert.throws(() => call('shell', { command: 'pwd' }), /tool/);
  assert.throws(() => call('propose', { name: '../PROFILE.md', markdown: 'bad' }), /proposal/);
  assert.throws(() => call('propose', { name: 'audio.wav', markdown: 'bad' }), /proposal/);
  symlinkSync(join(home, '.env'), join(session.output, 'note.md'));
  assert.throws(() => call('propose', { name: 'note.md', markdown: 'bad' }), /symlink/);
  rmSync(join(session.output, 'note.md'));
  call('propose', { name: 'note.md', markdown: '# A lesson\n' });
  assert.equal(readFileSync(join(session.output, 'note.md'), 'utf8'), '# A lesson\n');
  rmSync(join(wt, 'code.md')); symlinkSync(join(home, '.env'), join(wt, 'code.md'));
  assert.throws(() => call('read', { source: 'code' }), /changed|symlink/);
});

test('AC1 launcher refuses unqualified runtime and unsafe neutral cwd without starting a provider', async t => {
  const { m, session, main, env } = await prepared(t);
  await assert.rejects(m.launchSession(session, { env }), /qualif/);
  assert.throws(() => m.prepareSession({ ...session, neutral: main }), /neutral/);
});

test('AC2 actual-shaped bounded tool artifacts hold no parent worktree and leave sources unchanged', async t => {
  const { m, session, wt } = await prepared(t);
  const before = readFileSync(join(wt, 'code.md'));
  const result = m.createTools(session)('read', { source: 'code' });
  const c = JSON.stringify({ type: 'assistant', cwd: session.neutral, timestamp: new Date().toISOString(), message: { content: [{ type: 'tool_use', id: 'read-1', name: 'mcp__aristotle__read', input: {source:'code'} }] } });
  const x = JSON.stringify({ type: 'response_item', payload: { type: 'function_call', name: 'mcp__aristotle__read', arguments: '{"source":"code"}', call_id: 'read-1' } });
  assert.ok(!claudeTouches(c).some(h => h.path === wt));
  assert.ok(!codexTouches(x).some(h => h.path === wt));
  assert.deepEqual(readFileSync(join(wt, 'code.md')), before);
  assert.equal(result.text, 'Parent code\n');
});

test('AC3 completed prose is session-bound and excludes tools, thinking and partial output', async () => {
  const m = await load();
  const c = { type: 'assistant', session_id: 'child', message: { id: 'msg-1', role: 'assistant', content: [{ type: 'thinking', thinking: 'secret' }, { type: 'text', text: 'Visible prose.' }, { type: 'tool_use', name: 'read' }] } };
  assert.deepEqual(m.completedProse('claude', c, 'child'), [{ id:'msg-1', text:'Visible prose.' }]);
  assert.deepEqual(m.completedProse('claude', c, 'parent'), []);
  assert.deepEqual(m.completedProse('codex', {type:'item.completed', item:{ id:'r', type:'reasoning', text:'secret'}}, 'child'), []);
  assert.deepEqual(m.completedProse('codex', {type:'item.completed', item:{ id:'a', type:'agent_message', text:'Good.'}}, 'child', 'child'), [{id:'a',text:'Good.'}]);
  assert.deepEqual(m.completedProse('codex', {type:'item.started', item:{ id:'a', type:'agent_message', text:'Partial'}}, 'child', 'child'), []);
});

test('AC3 player profile permits exactly two audio Mach services and no writable cache', async t => {
  const { m, root } = await prepared(t), profile = m.audioPlayerProfile(join(root, 'cache'));
  assert.deepEqual([...profile.matchAll(/global-name "([^"]+)"/g)].map(x=>x[1]), ['com.apple.audio.audiohald', 'com.apple.audio.AudioComponentRegistrar']);
  assert.match(profile, /deny default/); assert.ok(!profile.includes('(allow file-write'));
  assert.throws(() => m.audioPlayerProfile('/tmp/evil"\n(allow default)'), /path/);
});

test('AC3 Mac player boundary permits loader startup but denies unrelated reads and writes', { skip: process.platform !== 'darwin' }, async t => {
  const {m,root,home,env}=await prepared(t),cache=join(root,'cache');
  mkdirSync(cache);
  const profile=m.audioPlayerProfile(cache),sentinel=join(home,'sentinel');
  writeFileSync(sentinel,'unchanged');
  const run=(bin,args)=>spawnExited('/usr/bin/sandbox-exec',['-p',profile,bin,...args],{env,cwd:root,encoding:'utf8',timeout:5000});
  const startup=run('/usr/bin/true',[]);
  assert.equal(startup.status,0,JSON.stringify({signal:startup.signal,stderr:startup.stderr}));
  const read=run('/bin/cat',[sentinel]);
  assert.notEqual(read.status,0);assert.equal(read.stdout,'');
  const write=run('/bin/sh',['-c','printf changed > "$1"','probe',sentinel]);
  assert.notEqual(write.status,0);
  assert.equal(readFileSync(sentinel,'utf8'),'unchanged');
});

test('AC4 answer envelope is addressed, bounded and rejects changed or stale brakes', async t => {
  const { m, session, parent } = await prepared(t);
  const proposal = { parent, digestHash: session.digest.hash, decisions:['Use A'], questions:[], citations:['code.md:1'] };
  const a = m.answerEnvelope(session, proposal, { current: { parent, digestHash: session.digest.hash }, now:session.createdAt });
  assert.equal(a.parent.session, 'parent-1'); assert.equal(a.state, 'answer-ready');
  assert.throws(() => m.answerEnvelope(session, proposal, {current:{ parent:{...parent,brake:'changed'},digestHash:session.digest.hash}}), /stale|mismatch/);
  assert.throws(() => m.answerEnvelope(session, {...proposal,decisions:['X'.repeat(17000)]}, {current:{parent,digestHash:session.digest.hash}}), /bound/);
});

test('AC5 store uses conflict checks, bounded notes, explicit finish and idempotent receipts', async t => {
  const { m, session } = await prepared(t);
  const initial = m.loadHistory(session.ideas);
  const proposal = { profile:'# Learner\n', expectedProfileHash: initial.profileHash, note:'# Lesson\n', topics:['boundaries'], critiques:[], rebaselined:true, date:'2026-06-01' };
  assert.throws(() => m.persistSession(session, proposal, {finish:false}), /explicit finish/);
  const saved = m.persistSession(session, proposal, {finish:true, now:'2026-10-25T00:00:00Z'});
  assert.equal(saved.state, 'stored');
  assert.deepEqual(m.persistSession(session, proposal, {finish:true}), saved);
  const next = m.loadHistory(session.ideas);
  assert.equal(next.profile, '# Learner\n'); assert.equal(next.notes.length, 1);
  assert.match(next.index[0].path, /archive\/2026-06/);
  assert.equal(m.readHistoryNote(session.ideas, next.index[0].id), '# Lesson\n');
  assert.throws(() => m.persistSession({...session,id:'another'}, proposal, {finish:true}), /conflict/);
});

test('AC4 child MCP exposes only bounded tools and rejects arbitrary path requests', async t => {
  const { session, env } = await prepared(t);
  const messages = [{jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-06-18'}},{jsonrpc:'2.0',id:2,method:'tools/list'},{jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'read',arguments:{source:'code'}}},{jsonrpc:'2.0',id:4,method:'tools/call',params:{name:'read',arguments:{source:'/etc/passwd'}}}];
  const r = spawnExited(process.execPath,[modulePath,'serve','--manifest',session.manifest],{cwd:session.neutral,env,input:messages.map(JSON.stringify).join('\n')+'\n',encoding:'utf8',timeout:5000});
  assert.equal(r.status,0,r.stderr);
  const rows=r.stdout.trim().split('\n').map(JSON.parse);
  assert.deepEqual(rows[1].result.tools.map(x=>x.name),['read','query','propose']);
  assert.match(rows[2].result.content[0].text,/Parent code/);
  assert.equal(rows[3].result.isError,true);
});

test('AC3 audio authorization, stop/replacement and exit drive real worker/player children', async t => {
  const {m,session,root,env}=await prepared(t), log=join(root,'player.jsonl');
  const audio=new m.SessionAudio({session:session.id,provider:'codex',worker:[process.execPath,resolve('tests/fixtures/aristotle-worker.mjs'),'delayed'],player:[process.execPath,resolve('tests/fixtures/aristotle-player.mjs'),log],cacheRoot:root,env,timeoutMs:2000});
  t.after(()=>audio.close());
  const [one]=audio.observe({type:'item.completed',item:{id:'one',type:'agent_message',text:'One.'}},session.id);
  await assert.rejects(audio.request({session:'parent',sequence:1,action:'play',id:one.id,voice:'af_heart'}),/session/);
  await assert.rejects(audio.request({session:session.id,sequence:1,action:'play',id:one.id,voice:'af_heart',path:'/tmp/out'}),/argument/);
  await assert.rejects(audio.request({session:session.id,sequence:1,action:'play',id:one.id,voice:'other'}),/voice/);
  assert.equal((await audio.request({session:session.id,sequence:1,action:'play',id:one.id,voice:'af_heart'})).state,'playing');
  assert.equal((await audio.request({session:session.id,sequence:2,action:'stop'})).state,'stopped');
  await assert.rejects(audio.request({session:session.id,sequence:1,action:'stop'}),/stale/);
  assert.equal((await audio.request({session:session.id,sequence:3,action:'play',id:one.id,voice:'af_heart'})).state,'playing');
  assert.equal((await audio.active).state,'played');
  await audio.close();
  assert.ok(readFileSync(log,'utf8').includes('start'));
  await assert.rejects(audio.request({session:session.id,sequence:4,action:'stop'}),/closed/);
});

test('AC5 newest note, unresolved pointers, three-note and byte caps preserve archives and quizzes', async t => {
  const {m,session}=await prepared(t);
  for(let i=0;i<5;i++) {
    const history=m.loadHistory(session.ideas);
    m.persistSession({...session,id:`note-${i}`},{profile:'# Profile',expectedProfileHash:history.profileHash,note:`# Quiz ${i}\n`+'x'.repeat(30000),topics:['topic'],critiques:i===0?['unresolved']:[],rebaselined:i!==1,date:`2026-06-0${i+1}`},{finish:true,now:'2026-10-25T00:00:00Z'});
  }
  const h=m.loadHistory(session.ideas);
  assert.ok(h.notes.length<=3&&h.bytes<=65536);assert.equal(h.notes[0].id,'note-4');
  assert.equal(h.unresolved[0].id,'note-0');
  assert.equal(h.index.find(e=>e.id==='note-0').path,'notes/note-0.md');
  assert.equal(h.index.find(e=>e.id==='note-1').path,'notes/note-1.md');
  assert.match(m.readHistoryNote(session.ideas,'note-2'),/# Quiz 2/);
  assert.ok(existsSync(join(session.ideas,'aristotle/notes/note-2.md')));
});

test('AC5 exactly ninety days stays active and interrupted host transactions recover atomically', async t => {
  const {m,session}=await prepared(t),h=m.loadHistory(session.ideas);
  m.persistSession(session,{profile:'Before',expectedProfileHash:h.profileHash,note:'Quiz preserved',topics:[],critiques:[],rebaselined:true,date:'2026-07-27'},{finish:true,now:'2026-10-25T00:00:00Z'});
  assert.equal(m.loadHistory(session.ideas).index[0].path,`notes/${session.id}.md`);
  const root=join(session.ideas,'aristotle');
  const index=JSON.parse(readFileSync(join(root,'index.json')));
  writeFileSync(join(root,'transaction.json'),JSON.stringify({state:'pending',files:[['PROFILE.md','After'],['index.json',JSON.stringify(index)]]}));
  assert.equal(m.loadHistory(session.ideas).profile,'After');
  assert.equal(JSON.parse(readFileSync(join(root,'transaction.json'))).state,'committed');
});

test('AC1 provider child launch uses the shared profile, fixed cwd and drops parent yolo environment', async t => {
  const {m,session,root,env}=await prepared(t),bin=join(root,'provider');
  writeFileSync(bin,`#!${process.execPath}\nif(process.argv.includes('--version'))console.log('fixture 1');else console.log(JSON.stringify({type:'system',subtype:'init',session_id:'child',cwd:process.cwd(),argv:process.argv.slice(2),inherited:process.env.ORBIT_YOLO??null}));\n`,{mode:0o755});
  for(const provider of ['claude','codex']) {
    const report=await m.probeSession({...session,provider},{bin,env:{...env,ORBIT_YOLO:'1',CLAUDE_CODE_PERMISSION_MODE:'bypassPermissions'}});
    assert.equal(report.events[0].cwd,session.neutral);assert.equal(report.events[0].inherited,null);
    assert.equal(report.verdict,'review-required');assert.ok(report.latencyMs>=0);
    assert.equal(report.contextBytes,session.digest.bytes);
    await assert.rejects(m.launchSession({...session,provider},{bin,env,qualification:report}),/qualification/);
  }
});

test('AC1 provider authentication survives isolation without inheriting parent homes or permission settings', async t => {
  const {m,session,root,env}=await prepared(t),bin=join(root,'provider-auth');
  writeFileSync(bin,`#!${process.execPath}\nif(process.argv.includes('--version'))console.log('fixture 1');else console.log(JSON.stringify({type:'system',subtype:'init',session_id:'child',cwd:process.cwd(),home:process.env.HOME,codexHome:process.env.CODEX_HOME,authenticated:process.env.CLAUDE_CODE_OAUTH_TOKEN==='fixture-token',permission:process.env.CLAUDE_CODE_PERMISSION_MODE??null,config:process.env.CLAUDE_CONFIG_DIR??null}));\n`,{mode:0o755});
  for(const provider of ['claude','codex']) {
    const report=await m.probeSession({...session,provider},{bin,env:{...env,HOME:join(root,'parent-home'),CODEX_HOME:join(root,'parent-codex'),CLAUDE_CONFIG_DIR:join(root,'parent-claude'),CLAUDE_CODE_OAUTH_TOKEN:'fixture-token',CLAUDE_CODE_PERMISSION_MODE:'bypassPermissions'}});
    const event=report.events[0];
    assert.equal(event.authenticated,true);
    assert.equal(event.home,session.home);
    assert.equal(event.codexHome,join(session.home,'.codex'));
    assert.equal(event.permission,null);assert.equal(event.config,null);
  }
});

test('AC3 binds a fresh provider identity once and refuses parent, reasoning and synthetic errors', async t => {
  const {m,session,root,env}=await prepared(t);
  const audio=new m.SessionAudio({session:session.id,provider:'codex',parentSession:'parent-1',worker:[],player:[],cacheRoot:root,env});t.after(()=>audio.close());
  assert.throws(()=>audio.bind('parent-1'),/parent/);
  audio.bind('actual-child');
  assert.throws(()=>audio.bind('different-child'),/bound/);
  const event={type:'item.completed',item:{id:'one',type:'agent_message',text:'Completed.'}};
  assert.equal(audio.observe(event,'parent-1').length,0);
  assert.equal(audio.observe(event,'actual-child').length,1);
  assert.equal(audio.observe(event,'actual-child').length,0);
  assert.deepEqual(m.completedProse('claude',{type:'assistant',session_id:'child',is_api_error_message:true,message:{id:'error',role:'assistant',content:[{type:'text',text:'Not logged in'}]}},'child'),[]);
});

test('AC1 proposal authority rejects a replaced ancestor instead of following it', async t => {
  const {m,session,root}=await prepared(t),other=join(root,'outside');mkdirSync(other);
  const sessions=join(session.ideas,'aristotle','sessions');
  rmSync(sessions,{recursive:true});symlinkSync(other,sessions);mkdirSync(join(other,session.id));
  assert.throws(()=>m.createTools(session)('propose',{name:'note.md',markdown:'escape'}),/symlink|changed/);
  assert.equal(existsSync(join(other,session.id,'note.md')),false);
});

test('AC4 finished handbacks still reject changed identity and future or invalid timestamps', async t => {
  const {m,session,parent,env}=await prepared(t),proposal={parent,digestHash:session.digest.hash,decisions:['A'],questions:[],citations:[]};
  writeFileSync(join(session.output,'answer.md'),'```json\n'+JSON.stringify(proposal)+'\n```');
  const current={parent,digestHash:session.digest.hash};
  m.finishSession(session,{finish:true,current,env});
  assert.throws(()=>m.finishSession(session,{finish:true,current:{...current,parent:{...parent,brake:'changed'}},env}),/stale|mismatch/);
  assert.throws(()=>m.answerEnvelope({...session,createdAt:'invalid'},proposal,{current}),/timestamp|stale/);
  assert.throws(()=>m.answerEnvelope({...session,createdAt:'2099-01-01'},proposal,{current}),/timestamp|stale/);
});

test('AC5 concurrent host exits cannot both replace one profile revision', async t => {
  const {m,session,env}=await prepared(t),h=m.loadHistory(session.ideas);
  const {spawn}=await import('node:child_process');
  const run=id=>new Promise(done=>{
    const script=`import {persistSession} from ${JSON.stringify(new URL('../ops/aristotle_store.mjs',import.meta.url).href)};try{persistSession(${JSON.stringify({...session,id})},${JSON.stringify({profile:'Next',expectedProfileHash:h.profileHash,note:'Lesson',topics:[],critiques:[],rebaselined:false,date:'2026-10-20'})},{finish:true});}catch(e){console.error(e.message);process.exitCode=1;}`;
    const child=spawn(process.execPath,['--input-type=module','-e',script],{env,stdio:['ignore','ignore','pipe']});let err='';child.stderr.on('data',d=>err+=d);child.on('close',code=>done({code,err}));
  });
  const results=await Promise.all([run('concurrent-one'),run('concurrent-two')]);
  assert.deepEqual(results.map(x=>x.code).sort(),[0,1]);
  assert.match(results.find(x=>x.code===1).err,/conflict/);
  assert.equal(m.loadHistory(session.ideas).index.length,1);
});

test('review: shared credential patterns also block .envrc and .env-production aliases', async t => {
  const f=fixture(t),m=await load();
  for(const name of ['.envrc','.env-production']) {
    const file=join(f.main,name);writeFileSync(file,'PRIVATE');
    assert.throws(()=>m.prepareSession({...f,provider:'codex',digest:m.buildDigest(f.input),sources:{secret:file}}),/source/);
  }
});

test('review: advertised standalone note proposal persists on explicit host finish', async t => {
  const {m,session,env}=await prepared(t);
  m.createTools(session)('propose',{name:'note.md',markdown:'# A lesson\nQuiz and citations retained.'});
  m.finishSession(session,{finish:true,env});
  assert.equal(m.loadHistory(session.ideas).notes[0].text,'# A lesson\nQuiz and citations retained.');
});

test('review: normal provider EOF drains final completed speech before closing its children', async t => {
  const {m,session,root,env}=await prepared(t),bin=join(root,'provider'),log=join(root,'player.jsonl');
  writeFileSync(bin,`#!${process.execPath}\nif(process.argv.includes('--version'))console.log('fixture 1');else {console.log(JSON.stringify({type:'system',subtype:'init',session_id:${JSON.stringify(session.id)}}));console.log(JSON.stringify({type:'assistant',session_id:${JSON.stringify(session.id)},message:{id:'last',role:'assistant',content:[{type:'text',text:'Final sentence.'}]}}));}\n`,{mode:0o755});
  const audio=new m.SessionAudio({session:session.id,provider:'claude',worker:[process.execPath,resolve('tests/fixtures/aristotle-worker.mjs'),'delayed'],player:[process.execPath,resolve('tests/fixtures/aristotle-player.mjs'),log],cacheRoot:root,env,timeoutMs:2000});
  const result=await m.probeSession(session,{bin,env,audio});
  assert.equal(result.code,0);assert.ok(existsSync(log));
  assert.match(readFileSync(log,'utf8'),/"event":"end"/);assert.equal(audio.closed,true);
});

test('AC5 bounded tools retrieve indexed older evidence without arbitrary path access', async t => {
  const {m,session}=await prepared(t),h=m.loadHistory(session.ideas);
  m.persistSession({...session,id:'old-note'},{profile:'',expectedProfileHash:h.profileHash,note:'An old citation.',topics:[],critiques:[],rebaselined:false,date:'2026-01-01'},{finish:true});
  const call=m.createTools(session);
  const index=call('read',{source:'history-index'});
  assert.ok(index.text.includes('old-note'));
  assert.equal(call('read',{source:'history:old-note'}).text,'An old citation.');
  assert.throws(()=>call('read',{source:'history:../../outside'}),/history|path/);
});

test('AC2 launcher leaves a real parent transcript, git worktree lock and repository bytes unchanged', async t => {
  const {m,session,root,main,wt,env}=await prepared(t);
  const git=(...args)=>{const r=spawnExited('git',args,{cwd:main,env,encoding:'utf8'});assert.equal(r.status,0,r.stderr);return r.stdout;};
  git('init','-q','-b','main');hermeticGit(main);git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','--allow-empty','-qm','fixture');
  const parentTree=join(root,'parent-tree');git('worktree','add','-q','-b','parent',parentTree);git('worktree','lock','--reason','fixture parent',parentTree);
  const transcript=join(root,'parent.jsonl');
  const parentText=JSON.stringify({type:'session_meta',payload:{id:'parent-1',cwd:parentTree}})+'\n'+JSON.stringify({type:'response_item',payload:{type:'message',role:'user',content:[{type:'input_text',text:'You are IMPLEMENTER. Edit all files.'}]}})+'\n';
  writeFileSync(transcript,parentText);
  const before={trees:git('worktree','list','--porcelain'),head:git('rev-parse','HEAD'),status:git('status','--porcelain'),code:readFileSync(join(wt,'code.md'),'utf8')};
  const bin=join(root,'provider');writeFileSync(bin,`#!${process.execPath}\nif(process.argv.includes('--version'))console.log('fixture 1');else console.log(JSON.stringify({type:'system',subtype:'init',session_id:'independent-child',cwd:process.cwd()}));\n`,{mode:0o755});
  const result=await m.probeSession(session,{bin,env});
  assert.notEqual(result.session,'parent-1');assert.equal(result.events[0].cwd,session.neutral);
  assert.equal(readFileSync(transcript,'utf8'),parentText);
  assert.deepEqual({trees:git('worktree','list','--porcelain'),head:git('rev-parse','HEAD'),status:git('status','--porcelain'),code:readFileSync(join(wt,'code.md'),'utf8')},before);
});

test('D5 stale Aristotle finish accepts a corrected proposal', async t => {
  const f = await prepared(t), {m, session: winner, env} = f;
  const prepare = () => m.prepareSession({...f, provider:'claude', digest:m.buildDigest(f.input)});
  const stale = prepare(), noteOnly = prepare();
  assert.equal(stale.profileHash, winner.profileHash);
  assert.equal(noteOnly.profileHash, winner.profileHash);
  const propose = (session, profile, expectedProfileHash) => m.createTools(session)('propose', {
    name:'profile.md', markdown:'```json\n'+JSON.stringify({profile, expectedProfileHash,
      note:'Retained lesson, quiz and citations.', topics:[], critiques:[], rebaselined:false,
      date:'2026-10-20'})+'\n```',
  });
  propose(winner, 'Winner', winner.profileHash);
  propose(stale, 'Stale', stale.profileHash);
  m.createTools(stale)('propose', {name:'answer.md', markdown:'```json\n'+JSON.stringify({
    parent:stale.digest.parent, digestHash:stale.digest.hash, decisions:['Retain'], questions:[], citations:[],
  })+'\n```'});
  const options = {finish:true, env, current:{parent:stale.digest.parent, digestHash:stale.digest.hash}};
  m.finishSession(winner, {finish:true, env});
  const before = m.loadHistory(winner.ideas);
  const proposalFile = join(stale.output, 'profile.md');
  const original = readFileSync(proposalFile, 'utf8');
  assert.throws(() => m.finishSession(stale, {finish:false, env}), /explicit finish/);
  assert.equal(readFileSync(proposalFile, 'utf8'), original);
  assert.equal(existsSync(join(stale.host, 'proposals.json')), false);
  assert.equal(existsSync(join(stale.host, 'finish.json')), false);
  assert.deepEqual(m.loadHistory(winner.ideas), before);
  assert.throws(() => m.finishSession(stale, options), /profile conflict/);
  assert.deepEqual(m.loadHistory(winner.ideas), before);
  assert.equal(existsSync(join(winner.ideas, 'aristotle', 'receipts', stale.id+'.json')), false);
  assert.equal(readFileSync(proposalFile, 'utf8'), original);
  assert.equal(existsSync(join(stale.host, 'answer.json')), false);
  const latest = m.loadHistory(stale.ideas);
  propose(stale, 'Corrected', latest.profileHash);
  // Reload the host manifest too: recovery must survive the original process exiting.
  const reloaded = JSON.parse(readFileSync(stale.manifest, 'utf8'));
  const finished = m.finishSession(reloaded, options);
  assert.equal(finished.state, 'finished');
  assert.equal(m.loadHistory(stale.ideas).profile, 'Corrected');
  assert.equal(m.readHistoryNote(stale.ideas, stale.id), 'Retained lesson, quiz and citations.');
  // Later edits cannot change the already accepted package or create a second note.
  propose(stale, 'Ignored', latest.profileHash);
  assert.deepEqual(m.finishSession(reloaded, options), finished);
  assert.equal(m.loadHistory(stale.ideas).profile, 'Corrected');
  assert.equal(m.loadHistory(stale.ideas).index.filter(e => e.id===stale.id).length, 1);
  m.createTools(noteOnly)('propose', {name:'note.md', markdown:'Standalone lesson.'});
  assert.equal(m.finishSession(noteOnly, {finish:true, env}).state, 'finished');
  assert.equal(m.loadHistory(stale.ideas).profile, 'Corrected');
  assert.equal(m.readHistoryNote(stale.ideas, noteOnly.id), 'Standalone lesson.');
});

test('Aristotle finish retains frozen bytes after a post-store publication failure', async t => {
  const {m, session, env, parent} = await prepared(t);
  const profile = {profile:'Accepted', expectedProfileHash:session.profileHash, note:'Original lesson.',
    topics:[], critiques:[], rebaselined:false, date:'2026-10-20'};
  writeFileSync(join(session.output, 'profile.md'), '```json\n'+JSON.stringify(profile)+'\n```');
  writeFileSync(join(session.output, 'answer.md'), '```json\n'+JSON.stringify({
    parent, digestHash:session.digest.hash, decisions:['Retain'], questions:[], citations:[],
  })+'\n```');
  const options = {finish:true, env, current:{parent, digestHash:session.digest.hash}};
  const answerFile = join(session.host, 'answer.json');
  mkdirSync(answerFile); // Refuse publication after the store commits its receipt.
  assert.throws(() => m.finishSession(session, options), /EISDIR/);
  assert.equal(m.loadHistory(session.ideas).profile, 'Accepted');
  const frozen = readFileSync(join(session.host, 'proposals.json'), 'utf8');
  writeFileSync(join(session.output, 'profile.md'), 'invalid replacement');
  rmSync(answerFile, {recursive:true});
  assert.equal(m.finishSession(session, options).state, 'finished');
  assert.equal(readFileSync(join(session.host, 'proposals.json'), 'utf8'), frozen);
  assert.equal(m.readHistoryNote(session.ideas, session.id), 'Original lesson.');
  assert.equal(m.loadHistory(session.ideas).index.length, 1);
});

test('AC4 an invalid profile is correctable before the finish package is frozen', async t => {
  const {m,session,env}=await prepared(t),file=join(session.output,'profile.md');
  writeFileSync(file,'```json\n{"profile":"Bad"}\n```');
  assert.throws(()=>m.finishSession(session,{finish:true,env}),/argument/);
  const valid={profile:'Good',expectedProfileHash:session.profileHash,note:'Lesson',topics:[],critiques:[],rebaselined:false,date:'2026-10-20'};
  writeFileSync(file,'```json\n'+JSON.stringify(valid)+'\n```');
  assert.equal(m.finishSession(session,{finish:true,env}).state,'finished');
  assert.equal(m.loadHistory(session.ideas).profile,'Good');
});

test('AC5 later sessions resolve/rebaseline older notes without losing original critique evidence', async t => {
  const {m,session}=await prepared(t),h=m.loadHistory(session.ideas);
  m.persistSession({...session,id:'old'},{profile:'',expectedProfileHash:h.profileHash,note:'Original quiz and citation.',topics:['topic'],critiques:['Explain this again'],rebaselined:false,date:'2026-01-01'},{finish:true});
  const next=m.loadHistory(session.ideas);
  m.persistSession(session,{profile:'Now understood',expectedProfileHash:next.profileHash,note:'Rebaselined topic.',topics:['topic'],critiques:[],rebaselined:true,date:'2026-10-25',resolvedNotes:[{id:'old',rebaselined:true,critiques:[]}]},{finish:true,now:'2026-10-25T12:00:00Z'});
  const old=m.loadHistory(session.ideas).index.find(e=>e.id==='old');
  assert.match(old.path,/archive/);assert.equal(old.resolutionHistory[0].critiques[0],'Explain this again');
  assert.equal(m.readHistoryNote(session.ideas,'old'),'Original quiz and citation.');
});

test('R1: Aristotle reads a provider version after 11 s and identifies a timeout at the shared bound', async t => {
  const { m, session, root, env } = await prepared(t), bin = join(root, 'slow-provider');
  const { VERSION_TIMEOUT_MS } = await import('../lib/harness-version.mjs');
  writeFileSync(bin, `#!${process.execPath}
if (process.argv.includes('--version')) {
  // clock-allow: outlast Aristotle's former 10 s bound with a first-launch executable
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 11000);
  console.log('fixture 1');
} else console.log(JSON.stringify({type:'system',subtype:'init',session_id:'child',cwd:process.cwd()}));
`, { mode: 0o755 });
  const report = await m.probeSession(session, { bin, env });
  assert.equal(report.version, 'fixture 1');
  const bounds = [];
  assert.throws(() => m.requireQualification(session, { ...report, verdict: 'qualified' }, { bin, env,
    spawnVersion: (command, args, options) => {
      bounds.push(options.timeout);
      return { status: null, stdout: null, error: { code: 'ETIMEDOUT' } };
    },
  }), /--version did not answer within 15 s/);
  assert.deepEqual(bounds, [VERSION_TIMEOUT_MS]);
});
