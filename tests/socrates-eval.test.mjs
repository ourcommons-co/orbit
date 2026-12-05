import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { POLICY_STUB } from './helpers/codex-policy-stub.mjs';

const cliPath = fileURLToPath(new URL('../ops/socrates.mjs', import.meta.url));
const starter = fileURLToPath(new URL('../templates/socrates/eval/', import.meta.url));
function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'socrates-eval-')));
  t.after(() => rmSync(root, {recursive:true,force:true}));
  const main = join(root,'repo'), home = join(root,'home'), bin = join(root,'bin'), set = join(root,'set');
  for (const dir of [main,home,bin,set]) mkdirSync(dir);
  const env = {...Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !/^CHAIN_/.test(k) && k !== 'NO_COLOR')),
    HOME:home,CODEX_HOME:home,PATH:`${bin}:${process.env.PATH}`,LOG:join(root,'calls')}; // path-allow: git inspects the scratch repository with fixture reviewer executables
  assert.equal(spawnExited('git',['init','-q',main],{env}).status,0); hermeticGit(main);
  adoptFixture(main,{base:'main',backlog:false,chain:false,adapter:false});
  for (const [name,provider] of [['a','claude'],['b','codex']]) {
    const dir = join(main,'.orbit/socrates',name); mkdirSync(dir,{recursive:true});
    writeFileSync(join(dir,'profile.json'),JSON.stringify({provider,model:name,mcpServers:[]}));
    writeFileSync(join(dir,'practices.md'),`Method ${name}`);
  }
  const flaws = [
    {id:'premise',kind:'false premise',match:{words:['offline','network']}},
    {id:'alternative',kind:'missed alternative',match:{regex:'local\\s+cache',flags:'i'}},
  ];
  for (const name of ['n01','n02']) {
    writeFileSync(join(set,`${name}.md`),`# ${name}\nAlways-online notes proposal.`);
    writeFileSync(join(set,`${name}.md.flaws.json`),JSON.stringify(flaws));
  }
  for (const provider of ['claude','codex']) {
    writeFileSync(join(bin,provider),`#!${process.execPath}
const fs=require('fs'),args=process.argv.slice(2);
if(args.includes('mcp')){console.log('[]');process.exit(0);}
${provider === 'codex' ? POLICY_STUB : ''}
const input=fs.readFileSync(0,'utf8');fs.appendFileSync(process.env.LOG,JSON.stringify({provider:'${provider}',args,input})+'\\n');
if(process.env.FAIL_REVIEW){console.error('review unavailable');process.exit(1);}
const findings=${provider === 'claude' ? "['Offline use requires a network.','Consider a local cache.','A separate concern.']" : "['Offline use requires a network.','A separate concern.']"};
const result=JSON.stringify({findings});
${provider === 'claude' ? "console.log(JSON.stringify({subtype:'success',result:'Markdown review summary.',structured_output:{findings},total_cost_usd:0.125,usage:{input_tokens:10,output_tokens:5}}));" : "console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:result}}));console.log(JSON.stringify({type:'turn.completed',usage:{input_tokens:20,cached_input_tokens:3,output_tokens:6}}));"}
`); chmodSync(join(bin,provider),0o755);
  }
  const cli = (...args) => spawnExited(process.execPath,[cliPath,'eval','--context',main,'--set',set,...args],{env,encoding:'utf8'});
  return {root,main,env,set,cli};
}

test('eval compares two profiles on two notes, with deterministic matches, cost, usage and hashes', t => {
  const f=fixture(t), r=f.cli('--profile','a','--profile','b','--json');
  assert.equal(r.status,0,r.stderr);
  const report=JSON.parse(r.stdout);
  assert.equal(report.planted,4); assert.equal(report.profiles.length,2);
  const [a,b]=report.profiles;
  assert.deepEqual([a.name,a.found,a.planted,a.cost_usd],['a',4,4,0.25]);
  assert.deepEqual([b.name,b.found,b.planted,b.cost_usd],['b',2,4,null]);
  assert.deepEqual(a.usage,{input_tokens:20,output_tokens:10});
  assert.deepEqual(b.usage,{input_tokens:40,cached_input_tokens:6,output_tokens:12});
  for(const p of report.profiles){assert.match(p.hash,/^[a-f0-9]{64}$/); assert.equal(p.notes.length,2); assert.equal(p.unmatched.length,2);}
  assert.deepEqual(a.notes[0].matches.map(m=>m.id),['premise','alternative']);
  assert.match(a.unmatched[0].finding,/separate concern/);
  assert.ok(report.path.startsWith(join(f.set,'results'))); assert.match(report.path,/\d{4}-\d{2}-\d{2}.*-a-b\.md$/);
  const md=readFileSync(report.path,'utf8'); assert.match(md,/4\/4/); assert.match(md,/2\/4/); assert.match(md,/A separate concern/); assert.match(md,/unavailable/i); assert.ok(md.includes(a.hash));
  const calls=readFileSync(f.env.LOG,'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(calls.length,4);
  for(const call of calls){assert.match(call.input,/Do not edit anything/); assert.match(call.input,/findings/); assert.ok(call.args.includes(call.provider==='claude' ? '--json-schema' : '--output-schema'),'provider enforces findings schema'); assert.doesNotMatch(call.input,/"id":"premise"/);}
  assert.ok(!existsSync(join(f.set,'n01.socrates-claude.md')));
});

test('starter set has three generic, valid notes and can be compared with the default', t => {
  assert.ok(existsSync(starter),'starter set exists');
  const notes=readdirSync(starter).filter(n=>n.endsWith('.md'));
  assert.ok(notes.length>=3);
  for(const name of notes){assert.ok(JSON.parse(readFileSync(join(starter,`${name}.flaws.json`),'utf8')).length>0);}
  const f=fixture(t);
  for(const name of readdirSync(starter)) writeFileSync(join(f.set,name),readFileSync(join(starter,name)));
  const r=f.cli('--profile','default','--reviewer','claude');
  assert.equal(r.status,0,r.stderr); assert.ok(existsSync(r.stdout.trim()));
});

test('invalid sets and profile arguments refuse before any reviewer launches', t => {
  const f=fixture(t);
  for(const name of readdirSync(f.set).filter(n=>n.endsWith('.flaws.json'))) rmSync(join(f.set,name));
  let r=f.cli('--profile','a'); assert.equal(r.status,64); assert.match(r.stderr,/no flaws files/);
  for(const value of ['{}','"[]"','[{"id":"x","kind":"unknown","match":{"words":["x"]}}]',
    '[{"id":"x","kind":"false premise","match":{"regex":"["}}]',
    '[{"id":"x","kind":"false premise","match":{"words":[]}}]']) {
    writeFileSync(join(f.set,'n01.md.flaws.json'),value);
    r=f.cli('--profile','a'); assert.equal(r.status,64,value+': '+r.stderr);
  }
  assert.ok(!existsSync(f.env.LOG));
  r=f.cli('--profile'); assert.equal(r.status,64);
  r=f.cli('--profile','a','--profile','a'); assert.equal(r.status,64);
});

test('a sound note has an empty sidecar: its findings are false accusations, never recall', t => {
  const f=fixture(t);
  writeFileSync(join(f.set,'n03.md'),'# three\nA sound proposal with nothing planted.');
  writeFileSync(join(f.set,'n03.md.flaws.json'),'[]');
  const r=f.cli('--profile','a','--profile','b','--json');
  assert.equal(r.status,0,r.stderr);
  const report=JSON.parse(r.stdout);
  assert.equal(report.planted,4); assert.equal(report.sound,1);
  const [a,b]=report.profiles;
  assert.deepEqual([a.found,a.planted,a.sound,a.false_accusations.length,a.unmatched.length],[4,4,1,3,2]);
  assert.deepEqual([b.found,b.planted,b.sound,b.false_accusations.length,b.unmatched.length],[2,4,1,2,2]);
  const three=a.notes.find(n=>n.name==='n03.md');
  assert.deepEqual([three.sound,three.planted,three.found,three.findings.length,three.unmatched.length],[true,0,0,3,3]);
  assert.ok(a.false_accusations.every(x=>x.note==='n03.md'));
  assert.ok(a.unmatched.every(x=>x.note!=='n03.md'));
  const md=readFileSync(report.path,'utf8');
  assert.match(md,/Sound notes: 1, false accusations: 3\./); assert.match(md,/Sound notes: 1, false accusations: 2\./);
  assert.match(md,/### n03\.md\n\nSound note: no planted flaw, so each of its 3 findings is a false accusation\./);
  assert.doesNotMatch(md,/### n03\.md\n\nFound:/);
  // A set of sound notes alone is a valid set: it measures false accusations only.
  for(const name of ['n01','n02']) writeFileSync(join(f.set,`${name}.md.flaws.json`),'[]');
  const only=f.cli('--profile','a','--json'); assert.equal(only.status,0,only.stderr);
  const sound=JSON.parse(only.stdout); assert.deepEqual([sound.planted,sound.sound,sound.profiles[0].false_accusations.length],[0,3,9]);
});

test('notes need sidecars, links and unsafe results directories refuse, and failures do not publish reports', t => {
  const f=fixture(t);
  writeFileSync(join(f.set,'n98.md'),'orphan');
  let r=f.cli('--profile','a');assert.equal(r.status,64);assert.match(r.stderr,/sidecar/);rmSync(join(f.set,'n98.md'));
  symlinkSync(join(f.set,'n01.md'),join(f.set,'n99.md'));
  r=f.cli('--profile','a');assert.equal(r.status,64);assert.match(r.stderr,/regular|symlink/);rmSync(join(f.set,'n99.md'));
  symlinkSync(f.root,join(f.set,'results'));
  r=f.cli('--profile','a');assert.equal(r.status,64);assert.match(r.stderr,/results/);assert.ok(!existsSync(f.env.LOG));rmSync(join(f.set,'results'));
  f.env.FAIL_REVIEW='1';r=f.cli('--profile','a');assert.equal(r.status,1);assert.match(r.stderr,/review unavailable/);assert.ok(!existsSync(join(f.set,'results')));
});

test('a missing provider is rejected before comparison starts', t => {
  const f=fixture(t), r=f.cli('--profile','a','--profile','default');
  assert.equal(r.status,64);assert.match(r.stderr,/reviewer|provider/);assert.ok(!existsSync(f.env.LOG));
});

test('matches stay inside one finding, use whole words, and count a planted flaw once', async t => {
  const {loadEvalSet,scoreFindings,reviewUsage}=await import('../ops/socrates_eval.mjs');
  const f=fixture(t), flaws=loadEvalSet(f.set).notes[0].flaws;
  assert.equal(scoreFindings(['Offline only.','Network only.'],flaws).found,0);
  assert.equal(scoreFindings(['offline networking'],flaws).found,0);
  const score=scoreFindings(['OFFLINE NETWORK','offline network','LOCAL CACHE','local cache'],flaws);
  assert.equal(score.found,2);assert.deepEqual(score.matches[0].findings,[0,1]);assert.equal(score.unmatched.length,0);assert.equal(score.sound,false);
  assert.deepEqual(scoreFindings(['anything at all'],[]),{found:0,planted:0,sound:true,matches:[],missed:[],unmatched:['anything at all']});
  assert.deepEqual(reviewUsage('claude',JSON.stringify({total_cost_usd:0})),{usage:null,cost_usd:0});
  assert.deepEqual(reviewUsage('codex','{"type":"turn.completed","usage":{"input_tokens":2}}'),{usage:{input_tokens:2},cost_usd:null});
});

test('malformed findings and mid-comparison profile edits do not publish a result', t => {
  const f=fixture(t), bin=join(f.root,'bin','claude');
  writeFileSync(bin,`#!${process.execPath}\nrequire('fs').readFileSync(0,'utf8');console.log(JSON.stringify({subtype:'success',result:'not JSON'}));\n`);
  let r=f.cli('--profile','a');assert.equal(r.status,1);assert.ok(!existsSync(join(f.set,'results')));
  writeFileSync(bin,`#!${process.execPath}
const fs=require('fs');fs.readFileSync(0,'utf8');fs.appendFileSync(${JSON.stringify(join(f.main,'.orbit/socrates/a/practices.md'))},' changed');
console.log(JSON.stringify({subtype:'success',result:'review',structured_output:{findings:[]}}));\n`);
  r=f.cli('--profile','a');assert.equal(r.status,1);assert.match(r.stderr,/profile changed/);assert.ok(!existsSync(join(f.set,'results')));
});

function history(f) {
  const git=(...args)=>{const r=spawnExited('git',['-C',f.main,'-c','user.name=Fixture','-c','user.email=fixture@example.test','-c','commit.gpgsign=false',...args],{env:f.env,encoding:'utf8'});assert.equal(r.status,0,r.stderr);return r.stdout.trim();};
  writeFileSync(join(f.main,'version.txt'),'before');git('add','.');git('commit','-qm','before');const old=git('rev-parse','HEAD');
  writeFileSync(join(f.main,'version.txt'),'after');git('add','.');git('commit','-qm','after');const current=git('rev-parse','HEAD');
  for(const name of ['claude','codex']) {
    const path=join(f.root,'bin',name);let source=readFileSync(path,'utf8');
    source=source.replace("args,input})", "args,input,cwd:process.cwd(),version:fs.readFileSync('version.txt','utf8')})");writeFileSync(path,source);
  }
  return {git,old,current};
}

for(const profile of ['a','b'])test(`historical context: ${profile} reads pinned note at its commit and unpinned note at current context, then cleans up`,t=>{
  const f=fixture(t),h=history(f),before=h.git('worktree','list','--porcelain');
  writeFileSync(join(f.set,'eval-manifest.json'),JSON.stringify({'n01.md':h.old}));
  const r=f.cli('--profile',profile,'--json');assert.equal(r.status,0,r.stderr);
  const report=JSON.parse(r.stdout),notes=report.profiles[0].notes;assert.equal(notes[0].context_commit,h.old);assert.equal(notes[1].context_commit,null);
  const calls=readFileSync(f.env.LOG,'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(calls[0].version,'before');assert.notEqual(calls[0].cwd,f.main);assert.ok(calls[0].input.includes(calls[0].cwd));
  assert.equal(calls[1].version,'after');assert.equal(calls[1].cwd,f.main);assert.ok(!existsSync(calls[0].cwd));
  assert.equal(h.git('worktree','list','--porcelain'),before);assert.equal(h.git('rev-parse','HEAD'),h.current);assert.equal(h.git('status','--porcelain'),'');
  assert.match(readFileSync(report.path,'utf8'),new RegExp(`Context commit: ${h.old}`));
});

test('historical context validates the entire manifest before launching and removes worktrees when review fails',t=>{
  const f=fixture(t),h=history(f),manifest=join(f.set,'eval-manifest.json'),before=h.git('worktree','list','--porcelain');
  for(const value of ['[]','{bad',JSON.stringify({'missing.md':h.old}),JSON.stringify({'n01.md':123}),JSON.stringify({'n02.md':'missing-commit'})]) {
    writeFileSync(manifest,value);const r=f.cli('--profile','a');assert.equal(r.status,64,r.stderr);assert.ok(!existsSync(f.env.LOG));assert.equal(h.git('worktree','list','--porcelain'),before);
  }
  writeFileSync(manifest,JSON.stringify({'n01.md':h.old}));f.env.FAIL_REVIEW='1';const r=f.cli('--profile','a');assert.equal(r.status,1);
  const call=JSON.parse(readFileSync(f.env.LOG,'utf8').trim());assert.equal(call.version,'before');assert.ok(!existsSync(call.cwd));assert.equal(h.git('worktree','list','--porcelain'),before);
});

test('reports leave judgments and profile review minutes empty for flawed and sound notes',t=>{
  const f=fixture(t);writeFileSync(join(f.set,'n02.md.flaws.json'),'[]');
  const r=f.cli('--profile','a','--profile','b','--json');assert.equal(r.status,0,r.stderr);const report=JSON.parse(r.stdout),md=readFileSync(report.path,'utf8');
  let findings=0;
  for(const profile of report.profiles) {
    assert.equal(profile.review_minutes,'');
    for(const note of profile.notes) {assert.equal(note.context_commit,null);assert.deepEqual(note.judgments,note.findings.map((_,i)=>({finding:i+1,judgment:''})));findings+=note.findings.length;}
  }
  assert.equal((md.match(/judgment: $/gm)||[]).length,findings);assert.equal((md.match(/^Review minutes: $/gm)||[]).length,2);
  assert.match(md,/matched, adjacent, useful, incidental, wrong/);
});

function adjudicationRun() {
  return {
    frozen_inputs: [
      {name:'n01.md',note:'# Frozen note\nA proposal.',sound:false,check:'Check retry limits.'},
      {name:'n02.md',note:'# Second note',sound:false,check:'Check capacity.'},
      {name:'n03.md',note:'# Sound note',sound:true},
      {name:'n04.md',note:'# No findings',sound:false,check:'Check ownership.'},
    ],
    profiles: [
      {name:'plain-secret',hash:'hash-secret',reviewer:'provider-secret',notes:[
        {name:'n01.md',sound:false,findings:['same finding','second finding']},
        {name:'n02.md',sound:false,findings:['plain capacity']},
        {name:'n03.md',sound:true,findings:['plain sound one','plain sound two']},
        {name:'n04.md',sound:false,findings:[]},
      ]},
      {name:'map-secret',notes:[
        {name:'n01.md',sound:false,findings:['same finding']},
        {name:'n02.md',sound:false,findings:['map capacity','another capacity']},
        {name:'n03.md',sound:true,findings:['map sound one','map sound two','map sound three']},
        {name:'n04.md',sound:false,findings:[]},
      ]},
    ],
  };
}

test('adjudication projects only frozen note/check and shuffled opaque findings, including empty notes', async () => {
  const mod=await import('../ops/socrates_adjudication.mjs');
  const run=adjudicationRun(), first=mod.buildAdjudication(run), second=mod.buildAdjudication(run);
  assert.equal(first.sheets.length,4);
  assert.equal(first.sheets[0].note,run.frozen_inputs[0].note);
  assert.equal(first.sheets[0].check,'Check retry limits.');
  assert.equal(first.sheets[2].sound,true);
  assert.deepEqual(first.sheets[3].findings,[]);
  assert.doesNotMatch(JSON.stringify(first.sheets),/plain-secret|map-secret|hash-secret|provider-secret|profile|reviewer|context_commit/);
  assert.deepEqual(first.sheets.flatMap(s=>s.findings.map(f=>f.text)).sort(),run.profiles.flatMap(p=>p.notes.flatMap(n=>n.findings)).sort());
  const ids=first.sheets.flatMap(s=>s.findings.map(f=>f.id));
  assert.equal(new Set(ids).size,11);
  assert.ok(ids.every(id=>/^[a-f0-9-]{36}$/.test(id)));
  assert.ok(second.sheets.flatMap(s=>s.findings).every(f=>!ids.includes(f.id)));
  for (const sheet of first.sheets) for (const finding of sheet.findings) {
    const entry=first.key.findings.find(f=>f.id===finding.id);
    assert.equal(run.profiles.find(p=>p.name===entry.profile).notes.find(n=>n.name===entry.note).findings[entry.index],finding.text);
  }
  assert.deepEqual(Object.keys(first.labels).sort(),ids.sort());
  assert.ok(Object.values(first.labels).every(v=>v===''));
});

function handKey() {
  return {version:1,profiles:['plain','map'],notes:[{name:'n01.md',sound:false},{name:'n02.md',sound:false},{name:'n03.md',sound:true},{name:'n04.md',sound:false}],
    findings:[
      {id:'a',profile:'plain',note:'n01.md',index:0},{id:'b',profile:'plain',note:'n01.md',index:1},
      {id:'c',profile:'plain',note:'n02.md',index:0},{id:'d',profile:'plain',note:'n03.md',index:0},
      {id:'e',profile:'plain',note:'n03.md',index:1},{id:'f',profile:'map',note:'n01.md',index:0},
      {id:'g',profile:'map',note:'n02.md',index:0},{id:'h',profile:'map',note:'n02.md',index:1},
      {id:'i',profile:'map',note:'n03.md',index:0},{id:'j',profile:'map',note:'n03.md',index:1},
      {id:'k',profile:'map',note:'n03.md',index:2},
    ]};
}
const handLabels={a:'supported',b:'supported',c:'adjacent',d:'unsupported',e:'irrelevant',f:'adjacent',g:'supported',h:'supported',i:'supported',j:'adjacent',k:'unsupported'};

test('score joins labels to key: counts notes once, separates sound findings, and includes paired losses', async () => {
  const {scoreAdjudication}=await import('../ops/socrates_adjudication.mjs');
  const score=scoreAdjudication(handLabels,handKey()), [a,b]=score.profiles;
  assert.deepEqual([a.flawed_notes,a.supported_count,a.supported_notes,a.raw_sound_findings,a.unsupported_sound_findings],[3,1,['n01.md'],2,1]);
  assert.deepEqual([b.flawed_notes,b.supported_count,b.supported_notes,b.raw_sound_findings,b.unsupported_sound_findings],[3,1,['n02.md'],3,1]);
  assert.deepEqual(a.label_counts,{supported:2,adjacent:1,unsupported:1,irrelevant:1});
  assert.deepEqual(b.label_counts,{supported:3,adjacent:2,unsupported:1,irrelevant:0});
  assert.deepEqual(b.flawed_label_counts,{supported:2,adjacent:1,unsupported:0,irrelevant:0});
  assert.deepEqual(b.sound_label_counts,{supported:1,adjacent:1,unsupported:1,irrelevant:0});
  assert.deepEqual(score.paired,[{baseline:'plain',profile:'map',gains:['n02.md'],losses:['n01.md'],net_gain:0}]);
  assert.equal(scoreAdjudication({...handLabels,f:'supported'},handKey()).paired[0].net_gain,1);
  const empty={version:1,profiles:['plain','map'],notes:handKey().notes,findings:[]};
  assert.equal(scoreAdjudication({},empty).profiles[0].supported_count,0);
});

test('scoring refuses incomplete/extra/invalid labels and malformed keys instead of reporting a partial score', async () => {
  const {scoreAdjudication,buildAdjudication}=await import('../ops/socrates_adjudication.mjs');
  for(const labels of [{...handLabels,a:''},{...handLabels,a:'matched'},{...handLabels,z:'supported'},{a:'supported'},[]]) {
    assert.throws(()=>scoreAdjudication(labels,handKey()),/label/i);
  }
  for(const change of [k=>k.findings.push(k.findings[0]),k=>k.findings[0].profile='unknown',k=>k.findings[0].note='unknown',k=>k.profiles.push('plain'),k=>k.findings[1].index=0,k=>k.notes[0].sound='false']) {
    const key=handKey();change(key);assert.throws(()=>scoreAdjudication(handLabels,key),/key/i);
  }
  for(const change of [r=>delete r.frozen_inputs,r=>delete r.frozen_inputs[0].check,r=>r.profiles[0].notes.pop(),r=>r.profiles[0].notes[0].sound=true]) {
    const run=adjudicationRun();change(run);assert.throws(()=>buildAdjudication(run),/frozen|check|note|sound/i);
  }
});

test('CLI adjudication uses run snapshots after source edits and keeps the key outside sheets; scoring round trips',t=>{
  const f=fixture(t);
  writeFileSync(join(f.root,'source-manifest.json'),JSON.stringify({notes:{'n01.md':{sound:false,check:'Check the network.'},'n02.md':{sound:false,check:'Check the cache.'}},private_metadata:'never publish'}));
  const result=f.cli('--profile','a','--profile','b','--json');assert.equal(result.status,0,result.stderr);
  for (const call of readFileSync(f.env.LOG,'utf8').trim().split('\n').map(JSON.parse)) {
    assert.doesNotMatch(call.input,/Check the network|Check the cache|never publish/);
    assert.match(call.input,/Do not inspect.*source-manifest\.json/);
  }
  const run=join(f.root,'run.json');writeFileSync(run,result.stdout);
  writeFileSync(join(f.set,'n01.md'),'Changed after the run');rmSync(join(f.root,'source-manifest.json'));
  const out=join(f.root,'adjudication');
  const command=(...args)=>spawnExited(process.execPath,[cliPath,'eval',...args],{cwd:f.main,env:f.env,encoding:'utf8'});
  let r=command('adjudicate','--run',run,'--out',out);assert.equal(r.status,0,r.stderr);
  const sheets=readdirSync(join(out,'sheets'));assert.equal(sheets.length,2);
  const text=sheets.map(n=>readFileSync(join(out,'sheets',n),'utf8')).join('\n');
  assert.match(text,/Always-online/);assert.doesNotMatch(text,/Changed after|never publish|profile|reviewer/);
  assert.ok(existsSync(join(out,'key.json')));assert.ok(!existsSync(join(out,'sheets','key.json')));
  const labels=JSON.parse(readFileSync(join(out,'labels.json'),'utf8'));
  r=command('score','--labels',join(out,'labels.json'),'--key',join(out,'key.json'));assert.equal(r.status,64);
  for(const id of Object.keys(labels))labels[id]='supported';writeFileSync(join(out,'labels.json'),JSON.stringify(labels));
  r=command('score','--labels',join(out,'labels.json'),'--key',join(out,'key.json'));assert.equal(r.status,0,r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).profiles.map(p=>p.supported_count),[2,2]);
  r=command('adjudicate','--run',run,'--out',out);assert.equal(r.status,64);assert.match(r.stderr,/exist/);
  assert.ok(!existsSync(join(f.main,'results')));
});

async function freezeFixture(f) {
  const {createHash}=await import('node:crypto');
  writeFileSync(join(f.set,'eval-manifest.json'),'{}\n');
  writeFileSync(join(f.root,'source-manifest.json'),JSON.stringify({notes:{'n01.md':{sound:false,check:'Check retry bounds: café.'},'n02.md':{sound:false,check:'Check capacity.'}}}));
  const files=['source-manifest.json',...readdirSync(f.set).map(name=>`${relative(f.root,f.set)}/${name}`)].sort((a,b)=>Buffer.compare(Buffer.from(a),Buffer.from(b)));
  // Independent framing implementation: construct the entire byte stream before hashing.
  const framed=Buffer.concat(files.flatMap(path=>{
    const name=Buffer.from(path), bytes=readFileSync(join(f.root,path));
    return [Buffer.from(String(name.length)+':'),name,Buffer.from(String(bytes.length)+':'),bytes];
  }));
  const registration={version:1,algorithm:'sha256-length-framed-v1',files,sha256:createHash('sha256').update(framed).digest('hex')};
  const path=join(f.root,'freeze.json');writeFileSync(path,JSON.stringify(registration));
  return {path,registration};
}

for (const name of ['f01.md','s01.md','n01-flawed.md','offline.md']) test(`eval refuses revealing filename ${name} before any reviewer launches`,t=>{
  const f=fixture(t);
  writeFileSync(join(f.set,name),'# Revealing name');writeFileSync(join(f.set,name+'.flaws.json'),'[]');
  const r=f.cli('--profile','a');assert.equal(r.status,64);assert.match(r.stderr,/opaque|filename/);assert.ok(!existsSync(f.env.LOG));
});

test('freeze accepts precisely the registered length-framed bytes and records the verified hash',async t=>{
  const f=fixture(t),freeze=await freezeFixture(f);
  const r=f.cli('--profile','a','--profile','b','--freeze',freeze.path,'--json');assert.equal(r.status,0,r.stderr);
  const report=JSON.parse(r.stdout);assert.equal(report.freeze.sha256,freeze.registration.sha256);
  assert.equal(report.frozen_inputs[0].check,'Check retry bounds: café.');
  // Result files are not inputs and must not invalidate a second run.
  const again=f.cli('--profile','a','--freeze',freeze.path);assert.equal(again.status,0,again.stderr);
});

test('freeze refuses different framing, missing coverage, altered inputs and missing required manifests before review',async t=>{
  const {createHash}=await import('node:crypto');
  const f=fixture(t),freeze=await freezeFixture(f);
  const badHash=createHash('sha256').update(freeze.registration.files.map(path=>path+'\0'+readFileSync(join(f.root,path),'utf8')).join('\n')).digest('hex');
  for (const bad of [{...freeze.registration,sha256:badHash},{...freeze.registration,files:freeze.registration.files.filter(p=>p!=='source-manifest.json')},{...freeze.registration,algorithm:'sha256'}, {...freeze.registration,files:[...freeze.registration.files,'../outside.md']}]) {
    writeFileSync(freeze.path,JSON.stringify(bad));const r=f.cli('--profile','a','--freeze',freeze.path);
    assert.equal(r.status,64,r.stderr);assert.match(r.stderr,/freeze/);assert.ok(!existsSync(f.env.LOG));
  }
  writeFileSync(freeze.path,JSON.stringify(freeze.registration));
  for (const path of ['set/n01.md','set/n01.md.flaws.json','set/eval-manifest.json','source-manifest.json']) {
    const file=join(f.root,path),bytes=readFileSync(file);rmSync(file);
    let r=f.cli('--profile','a','--freeze',freeze.path);assert.equal(r.status,64);assert.ok(!existsSync(f.env.LOG));
    writeFileSync(file,Buffer.concat([bytes,Buffer.from(' ')]));r=f.cli('--profile','a','--freeze',freeze.path);assert.equal(r.status,64);assert.ok(!existsSync(f.env.LOG));
    writeFileSync(file,bytes);
  }
});

for(const target of ['set/n01.md','set/n01.md.flaws.json','set/eval-manifest.json','source-manifest.json','freeze.json','set/n03.md','set/orphan.flaws.json']) {
  test(`freeze catches a change to ${target} after a profile, before the next profile starts`,async t=>{
    const f=fixture(t),freeze=await freezeFixture(f),bin=join(f.root,'bin','claude');
    let source=readFileSync(bin,'utf8');
    source=source.replace("const result=JSON.stringify({findings});",`fs.appendFileSync(${JSON.stringify(join(f.root,target))},' ');const result=JSON.stringify({findings});`);
    writeFileSync(bin,source);
    const r=f.cli('--profile','a','--profile','b','--freeze',freeze.path);assert.equal(r.status,1,r.stderr);assert.match(r.stderr,/freeze/);
    assert.ok(!existsSync(join(f.set,'results')));
    const calls=readFileSync(f.env.LOG,'utf8').trim().split('\n').map(JSON.parse);assert.ok(calls.every(c=>c.provider==='claude'));
  });
}

test('freeze checks the final profile too, refusing a changed input instead of publishing',async t=>{
  const f=fixture(t),freeze=await freezeFixture(f),bin=join(f.root,'bin','codex');
  writeFileSync(bin,readFileSync(bin,'utf8').replace('const result=JSON.stringify({findings});',`fs.appendFileSync(${JSON.stringify(join(f.root,'source-manifest.json'))},' ');const result=JSON.stringify({findings});`));
  const r=f.cli('--profile','a','--profile','b','--freeze',freeze.path);assert.equal(r.status,1,r.stderr);assert.match(r.stderr,/freeze/);
  assert.ok(!existsSync(join(f.set,'results')));
  assert.ok(readFileSync(f.env.LOG,'utf8').includes('"provider":"codex"'));
});

test('freeze frames UTF-8 path lengths in bytes and rejects a symlinked registered input',async t=>{
  const {registeredFreeze}=await import('../ops/socrates_eval_freeze.mjs');
  const f=fixture(t),set=join(f.root,'éval');mkdirSync(set);
  for(const name of readdirSync(f.set))writeFileSync(join(set,name),readFileSync(join(f.set,name)));
  const freeze=await freezeFixture({...f,set});
  const registered=registeredFreeze(freeze.path,set);assert.doesNotThrow(()=>registered.verify());
  rmSync(join(set,'n01.md'));symlinkSync(join(f.set,'n01.md'),join(set,'n01.md'));
  assert.throws(()=>registered.verify(),/freeze.*symlink/);
});

test('socrates eval refuses the antigravity reviewer before any model turn', t => {
  const f = fixture(t), r = f.cli('--profile', 'a', '--reviewer', 'antigravity');
  assert.equal(r.status, 64);
  assert.match(r.stderr, /the antigravity reviewer has no eval path: eval reads Claude's and Codex's usage and structured findings only/);
  assert.ok(!existsSync(f.env.LOG), 'no reviewer ran');
});
