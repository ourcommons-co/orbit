import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { exited } from './helpers/probe.mjs';
import { readPidFile } from './helpers/pid-file.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const cli=join(import.meta.dirname,'../bin/orbit');
function fixture(t) {
  const root=realpathSync(mkdtempSync(join(tmpdir(),'orbit-project-map-'))),repo=join(root,'repo'),home=join(root,'home'),out=join(root,'map'),sources=join(out,'sources');
  for(const dir of [repo,home,out])mkdirSync(dir);
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const env={...withoutOrbitEnv(),HOME:home,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),GIT_CONFIG_GLOBAL:join(home,'gitconfig'),GIT_CONFIG_NOSYSTEM:'1'};
  const git=(...args)=>execFileSync('git',['-c','user.name=Fixture','-c','user.email=fixture@example.invalid','-c','commit.gpgsign=false',...args],{cwd:repo,env,encoding:'utf8'}).trim();
  const put=(path,text)=>{mkdirSync(join(repo,path,'..'),{recursive:true});writeFileSync(join(repo,path),text);};
  adoptFixture(repo,{adapter:false,chain:false});
  put('docs/backlog/archive/bf-123.md','---\nid: BF-123\nacceptance_criteria:\n  - text: Reject expired leases\n---\n# Lease failure\nA stale owner published.\n## Root cause\nTokens outlived leases.\n## Agent decisions\nCompare the lease token before publishing.\n');
  put('docs/backlog/nf-999.md','---\nid: NF-999\nstatus: TODO\n---\nOpen task excluded.\n');
  put('docs/research/lease.md','# Lease trial\nOn 2026-10-15, 8 of 10 attempts were fenced.\n');
  put('memory/lease.md','---\nname: Lease trap\n---\n# Trap\nCheck expiry before retries.\n');
  git('init','-q','-b','main');hermeticGit(repo);git('add','.');git('commit','-qm','fixture history');const commit=git('rev-parse','HEAD');
  const prs=join(root,'prs.json');writeFileSync(prs,JSON.stringify([{number:23,title:'Fence lease publication',body:'A lease check now rejects obsolete owners.',mergedAt:'2026-10-15T00:00:00Z',mergeCommit:{oid:commit},url:'https://example.invalid/pull/23'}]));
  const run=(...args)=>spawnExited(cli,['design-map',...args],{cwd:repo,env,encoding:'utf8'});
  const segment=()=>run('segment','--class','project',repo,'--sources',sources,'--prs',prs,'--out',join(out,'segments.json'));
  return {root,repo,home,out,sources,prs,env,git,put,commit,run,segment};
}
const ok=r=>{assert.equal(r.status,0,r.stderr||r.stdout);return r.stdout;};

test('project CLI snapshots all four history sources with stable identities and committed text',t=>{
  const f=fixture(t);f.put('docs/research/lease.md','UNCOMMITTED content must not be cited.');
  ok(f.segment());const data=JSON.parse(readFileSync(join(f.out,'segments.json'))),segments=data.books.flatMap(b=>b.segments);
  assert.equal(segments.length,4);assert.deepEqual(segments.map(s=>s.source_kind).sort(),['memory','pr','research','task']);
  const task=segments.find(s=>s.source_kind==='task'),pr=segments.find(s=>s.source_kind==='pr'),research=segments.find(s=>s.source_kind==='research');
  assert.equal(task.source_id,'task:BF-123');assert.equal(pr.source_id,'pr:23');assert.equal(pr.commit,f.commit);
  assert.equal(research.source_id,`path:project:docs/research/lease.md@${f.commit}`);
  assert.match(readFileSync(join(f.sources,task.file),'utf8'),/Root cause[\s\S]*Agent decisions/);
  assert.match(readFileSync(join(f.sources,research.file),'utf8'),/8 of 10/);
  const before=readFileSync(join(f.out,'segments.json'),'utf8');rmSync(f.prs);
  ok(f.run('segment','--class','project',f.repo,'--sources',f.sources,'--out',join(f.out,'segments.json')));
  assert.equal(readFileSync(join(f.out,'segments.json'),'utf8'),before,'cached snapshot resumes without network');
});

// T-MVQLMIA31EJQ: a backlog with older dotted task IDs (D.100) was refused whole as an invalid identity.
test('project CLI snapshots archived tasks with dotted IDs and still refuses malformed task identities',async t=>{
  const f=fixture(t);f.put('docs/backlog/archive/d-100.md','---\nid: D.100\n---\n# Older task\nA dotted ID from an earlier numbering.\n');
  f.git('add','.');f.git('commit','-qm','dotted task');
  ok(f.segment());const segments=JSON.parse(readFileSync(join(f.out,'segments.json'))).books.flatMap(b=>b.segments);
  assert.deepEqual(segments.filter(s=>s.source_kind==='task').map(s=>s.source_id).sort(),['task:BF-123','task:D.100']);
  const {projectIdentityFaults}=await import('../ops/design_map_project.mjs'),base={source_kind:'task',repository:'project',path:'docs/backlog/archive/x.md',commit:'a'.repeat(40)};
  for(const id of ['D.100','BF-123','T-MVQLMIA31EJQ'])assert.deepEqual(projectIdentityFaults({...base,source_id:`task:${id}`}),[],id);
  for(const id of ['d.100','D..100','D.','.100','D-1.2','D 100'])assert.deepEqual(projectIdentityFaults({...base,source_id:`task:${id}`}),['invalid project source identity'],id);
});

const details={
  decision:{choice:'Fence each publication.',why:'A lease can expire.',alternatives:'Polling alone was rejected because owners overlap.'},
  incident:{symptom:'Old owners wrote.',cause:'Expiry was unchecked.',fix:'Compare tokens.',guard:'Reject stale tokens in tests.'},
  finding:{result:'Eight attempts were fenced.',denominator:10,date:'2026-10-15'},
  convention:{rule:'Every publication checks a token.'},
  gotcha:{trap:'Retries may outlive leases.',workaround:'Recheck the token on retry.'}
};
function unit(kind='decision',patch={}) {
  return {slug:`lease-${kind}`,title:'Fence expired leases',kind,domain:'concurrency',source_form:'prose',directive:'Verify lease ownership before publishing.',rationale:'Expired leases permit competing writers.',problem:'',applies_when:'A lease protects a write.',does_not_apply_when:'',trade_off:'Extra validation.',check:'An expired token is rejected.',anti_pattern:'',lines:[1,2],section:'Lease',tags:['lease','fencing'],confidence:'stated',eval_queries:['Why fence lease writes?','What stops stale owners?'],details:structuredClone(details[kind]),...patch};
}
const reply=units=>({code:0,stdout:JSON.stringify({structured_output:{units,skipped:''},total_cost_usd:0.01}),stderr:''});
test('project evidence fields participate in lexical search and embedding passages',async()=>{
  const {searchEntries}=await import('../ops/design_map.mjs'),{embeddingText}=await import('../ops/design_map_embeddings.mjs');
  const entry=unit('decision',{code:'PH123-S1-LEASE',details:{...details.decision,alternatives:'Semaphore polling was rejected.'}});
  assert.deepEqual(searchEntries([entry],'semaphore').map(e=>e.code),[entry.code]);
  assert.match(embeddingText(entry),/alternatives: Semaphore polling was rejected\./);
  const finding=unit('finding');assert.match(embeddingText(finding),/denominator: 10/);
  assert.match(embeddingText(finding),/date: 2026-10-15/);
  const book={...entry,kind:'rule'};assert.doesNotMatch(embeddingText(book),/Semaphore/);
});
const headroom=async()=>({readings:{claude:{windows:[{label:'7d',pct:1},{label:'5h',pct:1}]}}});
async function distilled(t,units) {
  const f=fixture(t);ok(f.segment());const data=JSON.parse(readFileSync(join(f.out,'segments.json')));
  data.books=data.books.filter(b=>b.book==='project-task');
  const {runDistill}=await import('../ops/design_map_distill.mjs');
  const raw=join(f.out,'raw');await runDistill(data,{raw,model:'fixture',cap:1},{headroom,report:()=>{},invoke:async()=>reply(units)});
  const s=data.books[0].segments[0],record=JSON.parse(readFileSync(join(raw,s.book,s.prefix+'.json')));
  return {...f,data,raw,s,record};
}

test('project distill accepts the five kinds and preserves their fields and citations through publication',async t=>{
  const f=await distilled(t,Object.keys(details).map(kind=>unit(kind)));
  assert.equal(f.record.units.length,5,JSON.stringify(f.record));
  assert.equal(f.record.units[0].citation.source_id,'task:BF-123');
  const {runMerge}=await import('../ops/design_map_merge.mjs');
  const result=await runMerge({raw:f.raw,out:f.out,model:'fixture',sources:f.sources},{invoke:()=>{throw new Error('project units must preserve their distinct histories');},report:()=>{}});
  assert.equal(result.entries,5);ok(f.run('lint','--dir',f.out,'--sources',f.sources));
  const {readMap}=await import('../ops/design_map.mjs');
  const map=readMap(f.out);assert.deepEqual(map.faults,[]);
  for(const e of map.entries)assert.deepEqual(e.details,details[e.kind]);
  assert.equal(JSON.parse(ok(f.run('search','lease','--dir',f.out,'--json'))).length,5);
});

for(const [kind,fields] of Object.entries(details))for(const key of Object.keys(fields))test(`${kind} refuses missing required detail ${key} after one repair without losing its valid sibling`,async t=>{
  const bad=unit(kind,{slug:'bad-'+key});delete bad.details[key];
  const f=await distilled(t,[unit(),bad]);
  assert.equal(f.record.units.length,1,JSON.stringify(f.record));
  assert.equal(f.record.units[0].slug,'lease-decision');
  assert.equal(f.record.repair.attempted,true);assert.equal(f.record.dropped.length,1);
  assert.match(f.record.dropped[0].messages.join(' '),new RegExp(key));
});

for(const [label,text] of [['home',`/${'Users'}/private-person/project`],['secret',`sk-ant-${'a'.repeat(32)}`]])test(`project privacy gate refuses a ${label} in structured details`,async t=>{
  const bad=unit('gotcha',{details:{trap:text,workaround:'Try a clean environment.'}}),f=await distilled(t,[unit(),bad]);
  assert.equal(f.record.units.length,1);assert.equal(f.record.dropped.length,1);
  assert.ok(!f.record.dropped[0].messages.join(' ').includes(text),'diagnostics must not repeat the private value');
});

test('project kind checker uses the shared denylist scanner, including substrings',async()=>{
  const mod=await import('../ops/design_map_project.mjs');
  assert.equal(typeof mod.projectUnitFaults,'function');
  const {createHash}=await import('node:crypto'),denylist=[[8,createHash('sha256').update('zzprobez').digest('hex')]];
  assert.match(mod.projectUnitFaults(unit('convention',{details:{rule:'Use ZzProbeZClient.'}}),{denylist}).join(' '),/denylisted/);
});

test('source lint rejects invented task IDs and altered path-at-commit provenance',async t=>{
  const f=await distilled(t,[unit()]);assert.equal(f.record.units.length,1);
  const {sourceChecker}=await import('../ops/design_map_sources.mjs'),check=sourceChecker(f.sources,f.data),entry=f.record.units[0];
  assert.deepEqual(check([entry]),{faults:[],quotations:[]});
  for(const patch of [{source_id:'task:BF-999'},{commit:'f'.repeat(40)},{path:'elsewhere.md'},{class:undefined}]) {
    const report=check([{...entry,citation:{...entry.citation,...patch}}]);assert.ok(report.faults.length,JSON.stringify(patch));
  }
});

test('project intake refuses output inside repository, malformed PR records and altered snapshots',t=>{
  const f=fixture(t);
  const bad=f.run('segment','--class','project',f.repo,'--sources',join(f.repo,'sources'),'--prs',f.prs,'--out',join(f.out,'segments.json'));
  assert.equal(bad.status,1);assert.match(bad.stderr,/outside the repository/);
  writeFileSync(f.prs,JSON.stringify([{number:23,body:'Unmerged.'}]));
  assert.equal(f.segment().status,1);
  writeFileSync(f.prs,'[]');ok(f.segment());
  const catalog=JSON.parse(readFileSync(join(f.sources,'project-sources.json')));
  writeFileSync(join(f.sources,catalog.records[0].file),'changed');
  const changed=f.segment();assert.equal(changed.status,1);assert.match(changed.stderr,/checksum/);
});

test('projectMap configuration resolves external output and rejects malformed options',async()=>{
  const {validate,resolveConfig}=await import('../plugin/lib/config.mjs');
  const {fixtureConfig}=await import('./helpers/ops-fixture.mjs');
  const base=fixtureConfig({extra:{projectMap:{dir:'~/project-map',memory:'~/project-memory'}}});
  assert.deepEqual(validate(base),[]);
  assert.deepEqual(resolveConfig(base,'/tmp/repo','/home/worker').projectMap,{dir:'/home/worker/project-map',memory:'/home/worker/project-memory'});
  for(const value of [false,{dir:4},{dir:''},{memory:4},{unknown:true}])assert.ok(validate({...base,projectMap:value}).some(f=>f.startsWith('projectMap')));
});

test('project CLI uses configured sources and a separate committed memory repository',t=>{
  const f=fixture(t),memory=join(f.root,'topics');mkdirSync(memory);
  const git=(...args)=>execFileSync('git',['-c','user.name=Fixture','-c','user.email=fixture@example.invalid','-c','commit.gpgsign=false',...args],{cwd:memory,env:f.env,encoding:'utf8'}).trim();
  writeFileSync(join(memory,'MEMORY.md'),'# Index\n');writeFileSync(join(memory,'trap.md'),'# Trap\nVerify the token at the write boundary.');
  git('init','-q','-b','main');hermeticGit(memory);git('add','.');git('commit','-qm','memory fixture');const memoryCommit=git('rev-parse','HEAD');
  const config=JSON.parse(readFileSync(join(f.repo,'.orbit/config.json')));config.projectMap={dir:f.out,memory};f.put('.orbit/config.json',JSON.stringify(config));
  ok(f.run('segment','--class','project',f.repo,'--prs',f.prs,'--out',join(f.out,'segments.json')));
  const data=JSON.parse(readFileSync(join(f.out,'segments.json'))),ext=data.books.flatMap(b=>b.segments).filter(s=>s.repository==='memory');
  assert.equal(ext.length,1);assert.equal(ext[0].source_id,`path:memory:trap.md@${memoryCommit}`);
});

test('project distill command invokes an isolated stub provider and resumes without another turn',t=>{
  const f=fixture(t);ok(f.segment());
  const script=join(f.root,'provider'),gate=join(f.root,'gate'),calls=join(f.root,'calls');
  writeFileSync(script,`#!${process.execPath}\nconst fs=require('node:fs');fs.appendFileSync(${JSON.stringify(calls)},'turn\\n');if(process.cwd()===${JSON.stringify(f.repo)}||Object.keys(process.env).some(k=>/^(ORBIT_|CHAIN_|CLAUDE_CODE_)/.test(k)&&!['CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS','CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH'].includes(k))||process.env.CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS!=='5'||process.env.CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH!=='1')process.exit(9);process.stdin.resume();process.stdin.on('end',()=>console.log(${JSON.stringify(reply([unit()]).stdout)}));\n`,{mode:0o755});
  writeFileSync(gate,`#!${process.execPath}\nconsole.log(${JSON.stringify(JSON.stringify({readings:{claude:{windows:[{label:'7d',pct:1},{label:'5h',pct:1}]}}}))});\n`,{mode:0o755});
  const args=['distill','--class','project',f.repo,'--sources',f.sources,'--raw',join(f.out,'raw'),'--claude',script,'--orbit',gate,'--model','fixture'];
  ok(f.run(...args));const before=readFileSync(calls,'utf8');ok(f.run(...args));assert.equal(readFileSync(calls,'utf8'),before);
  assert.equal(before.trim().split('\n').length,4);
});

test('project merge sets aside private and unverifiable units and lint refuses them independently',async t=>{
  const f=await distilled(t,[unit(),unit('gotcha')]);assert.equal(f.record.units.length,2);
  const bad=f.record.units[1];bad.details.trap=`/${'home'}/private-person/thing`;
  writeFileSync(join(f.raw,f.s.book,f.s.prefix+'.json'),JSON.stringify(f.record));
  const {runMerge,writeEntry}=await import('../ops/design_map_merge.mjs');
  const result=await runMerge({raw:f.raw,out:f.out,model:'fixture',sources:f.sources},{report:()=>{}});
  assert.equal(result.entries,1);
  const refused=JSON.parse(readFileSync(join(f.out,'merge-refused.json')));assert.equal(refused.refused.length,1);assert.equal(refused.refused[0].code,bad.code);
  const {citation,...rest}=bad;writeEntry(join(f.out,'entries',bad.domain,bad.code+'.md'),{...rest,citations:[citation]});
  const lint=f.run('lint','--dir',f.out);assert.equal(lint.status,1);assert.match(lint.stderr,/home folder/);
});

test('finding requires an actual calendar date and positive integer denominator',async()=>{
  const {projectUnitFaults}=await import('../ops/design_map_project.mjs');
  for(const patch of [{date:'2026-02-30'},{date:'2026-10-99'},{denominator:0},{denominator:-1},{denominator:1.5},{denominator:'10'}])assert.ok(projectUnitFaults(unit('finding',{details:{...details.finding,...patch}})).length,JSON.stringify(patch));
});

test('snapshot reuse rejects another commit and source symlinks without reading their targets',async t=>{
  const f=fixture(t);ok(f.segment());f.put('new.txt','new commit');f.git('add','new.txt');f.git('commit','-qm','next');
  const stale=f.segment();assert.equal(stale.status,1);assert.match(stale.stderr,/another commit/);
  const {symlinkSync}=await import('node:fs');symlinkSync(join(f.root,'outside.md'),join(f.repo,'docs/research/link.md'));
  writeFileSync(join(f.root,'outside.md'),'Private target');f.git('add','docs/research/link.md');f.git('commit','-qm','linked history');
  const linked=f.run('segment','--class','project',f.repo,'--sources',join(f.root,'linked-sources'),'--prs',f.prs,'--out',join(f.out,'next.json'));
  assert.equal(linked.status,1);assert.match(linked.stderr,/symlink/);
});

test('project repair can rescue a rejected unit and accounts for both turns once',async t=>{
  const f=fixture(t);ok(f.segment());const data=JSON.parse(readFileSync(join(f.out,'segments.json')));data.books=data.books.slice(0,1);
  const {runDistill}=await import('../ops/design_map_distill.mjs');let calls=0;
  const broken=unit('incident');delete broken.details.guard;
  const result=await runDistill(data,{raw:join(f.out,'raw'),model:'fixture',cap:1},{headroom,report:()=>{},invoke:async()=>reply(++calls===1?[unit(),broken]:[unit('incident')])});
  const s=data.books[0].segments[0],record=JSON.parse(readFileSync(join(f.out,'raw',s.book,s.prefix+'.json')));
  assert.equal(calls,2);assert.equal(result.spent,0.02);assert.equal(record.units.length,2);assert.deepEqual(record.dropped,[]);assert.equal(record.repair.attempted,true);
});

test('project quotation gate includes kind details and refuses missing source sets in lint',async t=>{
  const f=fixture(t);f.put('docs/backlog/archive/bf-123.md','---\nid: BF-123\n---\n# Rule\nAlways compare the current lease token against the saved token before allowing any publication to proceed.\n');f.git('add','docs/backlog/archive/bf-123.md');f.git('commit','-qm','long source');ok(f.segment());
  const data=JSON.parse(readFileSync(join(f.out,'segments.json')));data.books=data.books.slice(0,1);
  const {runDistill}=await import('../ops/design_map_distill.mjs');
  await runDistill(data,{raw:join(f.out,'raw'),model:'fixture',cap:1},{headroom,report:()=>{},invoke:async()=>reply([unit('convention',{lines:[5,5],details:{rule:'Always compare the current lease token against the saved token before allowing any publication to proceed.'}}),unit()])});
  const s=data.books[0].segments[0],record=JSON.parse(readFileSync(join(f.out,'raw',s.book,s.prefix+'.json')));
  assert.equal(record.units.length,1);assert.match(record.dropped[0].messages.join(' '),/quotation in details/);
  const {runMerge}=await import('../ops/design_map_merge.mjs');await runMerge({raw:join(f.out,'raw'),out:f.out,model:'fixture',sources:f.sources},{report:()=>{}});
  rmSync(join(f.sources,'project-sources.json'));assert.equal(f.run('lint','--dir',f.out).status,1);
});

test('project intake rereads headroom before each 24-source batch',async t=>{
  const f=fixture(t);ok(f.segment());const data=JSON.parse(readFileSync(join(f.out,'segments.json')));data.books=data.books.slice(0,1);
  const s=data.books[0].segments[0];data.books[0].segments=Array.from({length:25},(_,i)=>({...s,prefix:`PH${i}-S1`}));
  const {runDistill}=await import('../ops/design_map_distill.mjs');let reads=0;
  const result=await runDistill(data,{raw:join(f.out,'raw'),cap:1},{headroom:async()=>{reads++;return headroom();},invoke:async()=>reply([]),report:()=>{}});
  assert.equal(result.count,25);assert.equal(reads,2);
});

test('project intake honors the real headroom block field before launching a provider',async t=>{
  const f=fixture(t);ok(f.segment());const data=JSON.parse(readFileSync(join(f.out,'segments.json')));
  const {runDistill}=await import('../ops/design_map_distill.mjs');let calls=0;
  const result=await runDistill(data,{raw:join(f.out,'raw'),cap:1},{headroom:async()=>({...await headroom(),block:['memory pressure']}),invoke:async()=>{calls++;return reply([]);},report:()=>{}});
  assert.equal(calls,0);assert.match(result.stop,/headroom blocks/);
});

test('project cache is bound to repository identity even when HEAD is identical',t=>{
  const f=fixture(t);f.git('remote','add','origin','https://example.invalid/team/first.git');ok(f.segment());
  f.git('remote','set-url','origin','https://example.invalid/team/second.git');
  const changed=f.segment();assert.equal(changed.status,1);assert.match(changed.stderr,/repository identity/);
});

test('an incomplete unbound PR cache cannot override the explicit recorded list',t=>{
  const f=fixture(t);mkdirSync(f.sources);writeFileSync(join(f.sources,'pull-requests.json'),'[]');
  ok(f.segment());const data=JSON.parse(readFileSync(join(f.out,'segments.json')));
  assert.ok(data.books.flatMap(b=>b.segments).some(s=>s.source_id==='pr:23'));
});

test('relative external memory resolves from the target repository and missing explicit memory fails',async t=>{
  const f=fixture(t),memory=join(f.root,'topics');mkdirSync(memory);
  const git=(...args)=>execFileSync('git',['-c','user.name=Fixture','-c','user.email=fixture@example.invalid','-c','commit.gpgsign=false',...args],{cwd:memory,env:f.env,encoding:'utf8'});
  writeFileSync(join(memory,'topic.md'),'# Topic\nCheck lease validity.');git('init','-q','-b','main');hermeticGit(memory);git('add','.');git('commit','-qm','topic');
  const {segmentProject}=await import('../ops/design_map_project.mjs');
  const data=segmentProject(f.repo,{sources:f.sources,prs:f.prs,memory:'../topics'});
  assert.equal(data.books.flatMap(b=>b.segments).filter(s=>s.repository==='memory').length,1);
  assert.throws(()=>segmentProject(f.repo,{sources:join(f.root,'other-sources'),prs:f.prs,memory:'../absent'}),/memory.*missing/);
});

test('project output confinement includes sibling checkout roots and the merge destination',async t=>{
  const f=await distilled(t,[unit()]),linked=join(f.root,'linked');f.git('worktree','add','-qb','linked',linked);
  const {outsideRepository}=await import('../ops/design_map_project.mjs');
  assert.throws(()=>outsideRepository(linked,join(f.repo,'map')),/outside the repository/);
  assert.throws(()=>outsideRepository(f.repo,join(linked,'map')),/outside the repository/);
  const {runMerge}=await import('../ops/design_map_merge.mjs');
  await assert.rejects(runMerge({raw:f.raw,out:join(linked,'map'),sources:f.sources,model:'fixture'},{report:()=>{}}),/outside the repository/);
  await assert.rejects(runMerge({raw:f.raw,out:join(f.repo,'map'),sources:f.sources,model:'fixture'},{report:()=>{}}),/outside the repository/);
  const {runDistill}=await import('../ops/design_map_distill.mjs');
  await assert.rejects(runDistill(f.data,{raw:join(f.repo,'raw')},{headroom,invoke:async()=>reply([]),report:()=>{}}),/outside the repository/);
});

test('project pipeline refuses in-repository progress records before writing or spending',async t=>{
  const f=await distilled(t,[unit()]),dest=join(f.repo,'map');
  const {existsSync}=await import('node:fs');
  const result=f.run('pipeline',join(f.out,'segments.json'),'--raw',f.raw,'--out',dest,'--skip-distill','--model','fixture');
  assert.equal(result.status,1);assert.equal(existsSync(join(dest,'distill-missing.json')),false);
  const {runDistillPasses}=await import('../ops/design_map_distill.mjs');
  await assert.rejects(runDistillPasses(f.data,{raw:f.raw,out:dest},{headroom,invoke:async()=>reply([]),report:()=>{}}),/outside the repository/);
});

test('relative projectMap configuration resolves consistently across worktrees',t=>{
  const f=fixture(t),config=JSON.parse(readFileSync(join(f.repo,'.orbit/config.json')));
  config.projectMap={dir:'../map'};f.put('.orbit/config.json',JSON.stringify(config));f.git('add','.orbit/config.json');f.git('commit','-qm','project map config');
  const linked=join(f.root,'worktrees','linked');f.git('worktree','add','-qb','linked',linked);
  ok(f.run('segment','--class','project',linked,'--prs',f.prs,'--out',join(f.out,'segments.json')));
  const data=JSON.parse(readFileSync(join(f.out,'segments.json')));assert.equal(data.sources,f.sources);
});

// Refresh: the sources new or changed since the last build, distilled into the existing map.
function stubs(f,{block=false}={}) {
  const script=join(f.root,'provider'),gate=join(f.root,block?'gate-blocked':'gate'),calls=join(f.root,'calls');
  writeFileSync(script,`#!${process.execPath}\nconst fs=require('node:fs');fs.appendFileSync(${JSON.stringify(calls)},'turn\\n');if(process.cwd()===${JSON.stringify(f.repo)}||Object.keys(process.env).some(k=>/^(ORBIT_|CHAIN_|CLAUDE_CODE_)/.test(k)&&!['CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS','CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH'].includes(k))||process.env.CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS!=='5'||process.env.CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH!=='1')process.exit(9);process.stdin.resume();process.stdin.on('end',()=>console.log(${JSON.stringify(reply([unit()]).stdout)}));\n`,{mode:0o755});
  const reading={readings:{claude:{windows:[{label:'7d',pct:1},{label:'5h',pct:1}]}},block:block?[{code:'headroom-quota',detail:'quota exhausted'}]:[]};
  writeFileSync(gate,`#!${process.execPath}\nconsole.log(${JSON.stringify(JSON.stringify(reading))});process.exit(${block?1:0});\n`,{mode:0o755});
  const turns=()=>existsSync(calls)?readFileSync(calls,'utf8').trim().split('\n').length:0;
  return {script,gate,calls,turns};
}
function embedStub(f) {
  const file=join(f.root,'embed stub.mjs'),log=join(f.root,'embed-input.jsonl');
  writeFileSync(file,`import {readFileSync,appendFileSync} from 'node:fs';\nconst rows=readFileSync(0,'utf8').trim().split('\\n').map(JSON.parse);\nappendFileSync(${JSON.stringify(log)},rows.map(r=>JSON.stringify(r)).join('\\n')+'\\n');\nfor(const row of rows)console.log(JSON.stringify({vector:[row.text.length%7+1,1]}));\n`);
  const q=v=>"'"+v.replaceAll("'","'\\''")+"'";
  return {command:`${q(process.execPath)} ${q(file)}`,log,texts:()=>existsSync(log)?readFileSync(log,'utf8').trim().split('\n').map(l=>JSON.parse(l).text):[]}; // safety-allow: the embed stub ran under the CLI, which ran under spawnSync, so both have exited before the read
}
// A built project map in the fixture: segment, distill (stub provider), merge, embed (stub command).
function builtMap(t) {
  const f=fixture(t),s=stubs(f),e=embedStub(f);
  const config=JSON.parse(readFileSync(join(f.repo,'.orbit/config.json')));
  config.projectMap={dir:f.out};config.designMap={embed:{command:e.command,model:'fixture-model'}};
  f.put('.orbit/config.json',JSON.stringify(config));
  // The CLI loads the project to find the embedding command; validation wants the configured backlog CLI to exist.
  f.put(config.backlog.cli,'#!/bin/sh\n');
  ok(f.run('segment','--class','project',f.repo,'--prs',f.prs,'--out',join(f.out,'segments.json')));
  ok(f.run('distill','--class','project',f.repo,'--raw',join(f.out,'raw'),'--claude',s.script,'--orbit',s.gate,'--model','fixture'));
  ok(f.run('merge','--raw',join(f.out,'raw'),'--out',f.out,'--model','fixture','--sources',f.sources));
  ok(f.run('embed','--dir',f.out));
  assert.equal(s.turns(),4);assert.equal(e.texts().length,4);
  const refresh=(...args)=>f.run('refresh','--class','project',f.repo,'--claude',s.script,'--orbit',s.gate,'--model','fixture',...args);
  return {...f,s,e,refresh};
}
const mapCodes=f=>JSON.parse(readFileSync(join(f.out,'index.json'))).map(e=>e.code).sort();

// These stubs replace executables only: the real CLI snapshots, validates, resumes,
// merges and embeds. Derive a distinct unit from the segment named in each prompt.
function codexRefresh(f,{mode='valid',quota=1,afterQuota,repairQuota,quotaAge=0,cleanupRace=false}={}) {
  const script=join(f.root,'codex-provider'),gate=join(f.root,'codex-gate'),reads=join(f.root,'quota-reads');
  if(cleanupRace) {
    // macOS can report EPERM when close re-signals a group killed by the timeout.
    // Keep the real subprocess and first SIGKILL; control only that redundant syscall.
    const preload=join(f.root,'cleanup-race.cjs');
    writeFileSync(preload,`const fs=require('node:fs'),kill=process.kill;let killed;
process.kill=function(pid,signal){
  if(pid<0&&signal==='SIGKILL'&&fs.existsSync(${JSON.stringify(join(f.root,'provider-started'))})) {
    if(killed===pid)throw Object.assign(new Error('kill EPERM'),{code:'EPERM',syscall:'kill',errno:-1});
    const result=kill.call(process,pid,signal);killed=pid;return result;
  }
  return kill.call(process,pid,signal);
};\n`);
    f.env.NODE_OPTIONS=`${f.env.NODE_OPTIONS??''} --require=${JSON.stringify(preload)}`.trim();
  }
  writeFileSync(script,`#!${process.execPath}
const fs=require('node:fs'),a=process.argv.slice(2),value=k=>a[a.indexOf(k)+1];
const escape=(options={})=>{const child=require('node:child_process').spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore',...options});const __p=${JSON.stringify(join(f.root,'escaped-provider.pid'))};fs.writeFileSync(__p+'.tmp',String(child.pid));fs.renameSync(__p+'.tmp',__p);return child;};
if(a[0]!=='exec'||!a.includes('--ignore-user-config')||!a.includes('--ignore-rules')||value('-s')!=='read-only'||!a.includes('approval_policy="never"')||!a.includes('features.shell_tool=false')||!a.includes('web_search="disabled"')||a.includes('--ephemeral')||process.cwd()===${JSON.stringify(f.repo)}||Object.keys(process.env).some(k=>/^(ORBIT_|CHAIN_|CLAUDE_CODE_)/.test(k)))throw Error('isolation failed');
const schema=JSON.parse(fs.readFileSync(value('--output-schema'),'utf8'));if(!schema.properties.units)throw Error('missing project schema');
let prompt='';process.stdin.on('data',b=>prompt+=b);process.stdin.on('end',()=>{
 const prefix=prompt.match(/Citation code prefix: ([A-Z0-9-]+)/)[1];
 if(${JSON.stringify(mode)}==='timeout'){
   escape();fs.writeFileSync(${JSON.stringify(join(f.root,'provider-started'))},'started');
   setInterval(()=>{},1000);return;
 }
 if(${JSON.stringify(mode)}==='forbid')throw Error('unexpected provider turn on resume');
 const u=${JSON.stringify(unit())};u.slug='source-'+prefix.toLowerCase();u.title='Evidence '+prefix;
 if(${JSON.stringify(mode)}==='orphan')escape({cwd:${JSON.stringify(f.root)}}).unref();
 const output=${JSON.stringify(mode)}==='malformed'?{units:'invalid',skipped:''}:{units:${JSON.stringify(mode)}==='repair'?[u,{...u,slug:'bad-citation',lines:[9999,10000]}]:[u],skipped:''};
 fs.writeFileSync(value('-o'),JSON.stringify(output));
 console.log(JSON.stringify({type:'turn.completed',usage:{input_tokens:40,cached_input_tokens:10,output_tokens:20}}));
 if(${JSON.stringify(mode)}==='timeout-reply')require('node:child_process').spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:['ignore',1,2]}).unref();
});
`,{mode:0o755});
  writeFileSync(gate,`#!${process.execPath}
const fs=require('node:fs'),a=process.argv.slice(2);if(a.join(' ')!=='chain headroom --json --provider codex')throw Error('wrong quota provider');
const n=fs.existsSync(${JSON.stringify(reads)})?Number(fs.readFileSync(${JSON.stringify(reads)},'utf8')):0;fs.writeFileSync(${JSON.stringify(reads)},String(n+1)); // safety-allow: the gate's own count, written whole by its previous invocation, which has exited
const pct=n===0?${JSON.stringify(quota)}:n===1?${JSON.stringify(afterQuota??quota)}:${JSON.stringify(repairQuota??afterQuota??quota)};
console.log(JSON.stringify({readings:{codex:{as_of:Date.now()-${quotaAge},windows:pct===null?[]:[{label:'7d',pct}]},claude:{windows:[{label:'7d',pct:99},{label:'5h',pct:99}]}}}));
`,{mode:0o755});
  return (...args)=>f.run('refresh','--class','project',f.repo,'--prs',f.prs,'--provider','codex','--codex',script,'--orbit',gate,'--model','fixture-codex',...args);
}
function addHistory(f,id='BF-201') {
  f.put(`docs/backlog/archive/${id.toLowerCase()}.md`,`---\nid: ${id}\n---\n# Lock history\nA new lease check prevented stale publication.\n`);
  f.git('add','.');f.git('commit','-qm','refresh delta');
}
const served=f=>Object.fromEntries(['index.json','map.json','index-embeddings.json','index-vectors.f32','sources/project-sources.json','segments.json'].map(p=>[p,readFileSync(join(f.out,p)).toString('base64')]));
const ledger=f=>readFileSync(join(f.out,'refresh-log.jsonl'),'utf8').trim().split('\n').map(JSON.parse).at(-1);
// The escaped child the provider stub spawned (escape()) hangs; the test reads its pid and waits, bounded, for it to be
// gone (a zombie counts as ended). A survivor is ended at teardown, so it cannot outlive the test either way.
const nap=ms=>Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms);
function escapedGone(t,f) {
  const pidFile=join(f.root,'escaped-provider.pid');
  const pid=readPidFile(pidFile);
  t.after(()=>{if(pid!==null){try{process.kill(pid,'SIGKILL');}catch{}}});
  if(pid===null)return true;
  for(let i=0;i<250&&!exited(pid);i++)nap(20);
  return exited(pid);
}

test('Codex project refresh: publishes an incremental delta with source identities, embeddings and unknown cost',t=>{
  const f=builtMap(t),before=mapCodes(f);addHistory(f);
  const result=JSON.parse(ok(codexRefresh(f)()));
  assert.equal(result.outcome,'refreshed');assert.equal(result.provider,'codex');assert.equal(result.model,'fixture-codex');
  assert.equal(result.cost_usd,null);assert.equal(result.turns,1);assert.equal(result.embedded,1);assert.equal(result.reused,4);
  const entries=JSON.parse(readFileSync(join(f.out,'index.json')));assert.equal(entries.length,5);
  assert.ok(before.every(c=>entries.some(e=>e.code===c)));
  const entry=entries.find(e=>e.citations.some(c=>c.source_id==='task:BF-201'));
  assert.equal(entry.citations[0].commit,f.git('rev-parse','HEAD'));assert.match(entry.title,/Evidence PH/);
  const raw=JSON.parse(readFileSync(join(f.out,'raw','project-task',entry.citations[0].prefix+'.json')));
  assert.equal(raw.provider,'codex');assert.equal(raw.model,'fixture-codex');assert.equal(raw.cost_usd,null);
  assert.equal(raw.usage.output_tokens,20);assert.equal(raw.attempts[0].cost_usd,null);
  const embeddings=JSON.parse(readFileSync(join(f.out,'index-embeddings.json')));
  assert.equal(embeddings.hash,JSON.parse(readFileSync(join(f.out,'map.json'))).hash);assert.deepEqual(embeddings.codes,mapCodes(f));
  assert.equal(ledger(f).cost_usd,null);ok(f.run('lint','--dir',f.out));
});

test('Codex project refresh: replaces a changed source and retains unchanged original identities',t=>{
  const f=builtMap(t),old=JSON.parse(readFileSync(join(f.sources,'project-sources.json'))),before=mapCodes(f);
  addHistory(f,'BF-123');const result=JSON.parse(ok(codexRefresh(f)()));assert.equal(result.changed,1);assert.equal(result.entries,4);
  const entries=JSON.parse(readFileSync(join(f.out,'index.json'))),entry=entries.find(e=>e.citations[0].source_id==='task:BF-123');
  assert.equal(entry.citations[0].commit,f.git('rev-parse','HEAD'));assert.ok(!before.includes(entry.code));
  assert.equal(entries.filter(e=>before.includes(e.code)).length,3);
  const catalog=JSON.parse(readFileSync(join(f.sources,'project-sources.json')));
  assert.equal(catalog.records.find(r=>r.source_id==='pr:23').commit,old.commit);ok(f.run('lint','--dir',f.out));
});

test('Codex project refresh: bounded partial work resumes without re-distilling completed or unchanged sources',t=>{
  const f=builtMap(t);addHistory(f);addHistory(f,'BF-202');const before=served(f),run=codexRefresh(f);
  const partial=run('--max-turns','1');assert.equal(partial.status,1,partial.stdout+partial.stderr);
  assert.match(ledger(f).reason,/turn budget/);assert.equal(ledger(f).turns,1);assert.deepEqual(served(f),before);
  const result=JSON.parse(ok(run('--max-turns','1')));assert.equal(result.outcome,'refreshed');assert.equal(result.turns,1);assert.equal(result.entries,6);
  const entries=JSON.parse(readFileSync(join(f.out,'index.json')));
  assert.ok(['task:BF-201','task:BF-202'].every(id=>entries.some(e=>e.citations[0].source_id===id)));
});

test('Codex project refresh: no-change skips even with missing quota and an unusable provider',t=>{
  const f=builtMap(t),before=served(f),result=JSON.parse(ok(codexRefresh(f,{mode:'forbid',quota:null})()));
  assert.equal(result.outcome,'skipped');assert.match(result.reason,/no change/);assert.equal(result.turns,0);assert.deepEqual(served(f),before);
});

for(const [name,quota,pattern] of [['missing quota',null,/7d|windows/],['exhausted quota',92,/7d.*92|92.*7d/]])test(`Codex project refresh: ${name} preserves the served generation`,t=>{
  const f=builtMap(t);addHistory(f);const before=served(f),r=codexRefresh(f,{mode:'forbid',quota})();
  assert.ok([0,1].includes(r.status));assert.match(ledger(f).reason,pattern);assert.equal(ledger(f).turns,0);assert.deepEqual(served(f),before);
});

test('Codex project refresh: fresh quota exhaustion after preflight stops before publication',t=>{
  const f=builtMap(t);addHistory(f);const before=served(f),r=codexRefresh(f,{mode:'forbid',afterQuota:95})();
  assert.equal(r.status,1);assert.match(ledger(f).reason,/95/);assert.equal(ledger(f).turns,0);assert.deepEqual(served(f),before);
});

test('Codex project refresh: stale quota cannot authorize a turn even before its weekly reset',t=>{
  const f=builtMap(t);addHistory(f);const before=served(f),r=codexRefresh(f,{mode:'forbid',quotaAge:16*60*1000})();
  assert.equal(r.status,1);assert.match(ledger(f).reason,/stale|fresh/i);assert.equal(ledger(f).turns,0);assert.deepEqual(served(f),before);
});

test('Codex project refresh: an unfinished repair cannot publish its valid sibling or mark the source complete',t=>{
  const f=builtMap(t);addHistory(f);const before=served(f),run=codexRefresh(f,{mode:'repair'});
  const r=run('--max-turns','1');assert.equal(r.status,1,r.stdout+r.stderr);assert.match(ledger(f).reason,/turn budget/);
  assert.deepEqual(served(f),before);
  const retry=JSON.parse(ok(codexRefresh(f)()));assert.equal(retry.turns,1);assert.equal(retry.entries,5);
});

test('Codex project refresh: quota refusal in a repair keeps a valid sibling unpublished and retryable',t=>{
  const f=builtMap(t);addHistory(f);const before=served(f),r=codexRefresh(f,{mode:'repair',repairQuota:95})();
  assert.equal(r.status,1,r.stdout+r.stderr);assert.match(ledger(f).reason,/95/);assert.equal(ledger(f).turns,1);assert.deepEqual(served(f),before);
  const retry=JSON.parse(ok(codexRefresh(f)()));assert.equal(retry.turns,1);assert.equal(retry.entries,5);
});

test('Codex project refresh: successful provider exit also terminates its remaining subprocesses',t=>{
  const f=builtMap(t);addHistory(f);const result=JSON.parse(ok(codexRefresh(f,{mode:'orphan'})()));
  assert.equal(result.entries,5);
  assert.ok(escapedGone(t,f),'no provider subprocess outlives its completed turn');
});

test('Codex project refresh: elapsed budget bounds quota reading before any provider launch',t=>{
  const f=builtMap(t);addHistory(f);const before=served(f),r=codexRefresh(f,{mode:'forbid'})('--budget-ms','1');
  assert.equal(r.status,1);assert.match(ledger(f).reason,/timeout|budget/);assert.equal(ledger(f).turns,0);assert.deepEqual(served(f),before);
});

for(const [mode,pattern,args,cleanupRace] of [['malformed',/structured output|units.*array/,[]],['timeout',/timeout/,['--timeout-ms','2000']],['timeout',/timeout/,['--timeout-ms','2000'],true],['timeout-reply',/timeout/,['--timeout-ms','2000']]])test(`Codex project refresh: ${mode} stops within its budget and preserves publication${cleanupRace?' when cleanup races with exit':''}`,t=>{
  const f=builtMap(t);addHistory(f);const before=served(f),r=codexRefresh(f,{mode,cleanupRace})(...args);
  const diagnostic=JSON.stringify({status:r.status,signal:r.signal,stdout:r.stdout,stderr:r.stderr});
  assert.equal(r.status,1,diagnostic);
  assert.ok(existsSync(join(f.out,'refresh-log.jsonl')),`missing refresh ledger: ${diagnostic}`);
  const record=ledger(f);assert.match(record.reason,pattern);assert.equal(record.outcome,'incomplete');assert.equal(record.cost_usd,null);
  assert.equal(record.turns,1);assert.deepEqual(served(f),before);
  assert.match(r.stderr,pattern,diagnostic);assert.deepEqual(JSON.parse(r.stdout),record);
  assert.equal(existsSync(join(f.out,'.project-refresh.lock')),false,'failed refresh releases its lock');
  if(mode==='timeout') {
    assert.equal(existsSync(join(f.root,'provider-started')),true,'the timeout reaches the provider process boundary');
    assert.ok(escapedGone(t,f),'timeout kills the provider process group');
  }
});

for(const binary of ['codex-provider','codex-gate'])test(`Codex project refresh: missing ${binary} produces a controlled diagnostic`,t=>{
  const f=builtMap(t);addHistory(f);const before=served(f),run=codexRefresh(f);rmSync(join(f.root,binary));
  const r=run();assert.equal(r.status,1);assert.match(ledger(f).reason,/missing|ENOENT/);
  assert.doesNotMatch(r.stderr,/ERR_INVALID_ARG_TYPE|NaN|Unhandled/);assert.deepEqual(served(f),before);
});

test('Codex project refresh: interrupted provider switch excludes abandoned delta records',t=>{
  const f=builtMap(t);addHistory(f);addHistory(f,'BF-202');const before=served(f),run=codexRefresh(f);
  assert.equal(run('--max-turns','1').status,1);assert.deepEqual(served(f),before);
  rmSync(join(f.repo,'docs/backlog/archive/bf-201.md'));f.git('add','.');f.git('commit','-qm','drop abandoned delta');
  const result=JSON.parse(ok(f.refresh('--prs',f.prs)));assert.equal(result.outcome,'refreshed');assert.equal(result.entries,5);
  const entries=JSON.parse(readFileSync(join(f.out,'index.json')));assert.ok(!entries.some(e=>e.citations[0].source_id==='task:BF-201'));
  assert.ok(entries.some(e=>e.citations[0].source_id==='task:BF-202'));ok(f.run('lint','--dir',f.out));
});

test('Codex project refresh: switching model and then provider retries unpublished records with explicit provenance',t=>{
  const f=builtMap(t);addHistory(f);addHistory(f,'BF-202');const before=served(f),run=codexRefresh(f);
  assert.equal(run('--max-turns','1').status,1);assert.deepEqual(served(f),before);
  // Invoke a different model without rebuilding the fixture or changing its sources.
  const next=f.run('refresh','--class','project',f.repo,'--prs',f.prs,'--provider','codex','--codex',join(f.root,'codex-provider'),'--orbit',join(f.root,'codex-gate'),'--model','fixture-next','--max-turns','1');
  assert.equal(next.status,1);assert.match(ledger(f).reason,/turn budget/);assert.deepEqual(served(f),before);
  const result=JSON.parse(ok(f.refresh('--prs',f.prs)));assert.equal(result.entries,6);
  const entries=JSON.parse(readFileSync(join(f.out,'index.json')));
  for(const id of ['task:BF-201','task:BF-202']) {
    const e=entries.find(e=>e.citations[0].source_id===id),c=e.citations[0];
    const raw=JSON.parse(readFileSync(join(f.out,'raw',c.book,c.prefix+'.json')));
    assert.equal(raw.provider,'claude');assert.equal(raw.model,'fixture');assert.equal(raw.cost_usd,0.01);
  }
  ok(f.run('lint','--dir',f.out));
});

test('Codex project refresh: embedding failure leaves the old catalog and entries usable, then resumes completed records',t=>{
  const f=builtMap(t);addHistory(f);const before=served(f),config=JSON.parse(readFileSync(join(f.repo,'.orbit/config.json')));
  const command=config.designMap.embed.command;config.designMap.embed.command='exit 9';f.put('.orbit/config.json',JSON.stringify(config));
  const r=codexRefresh(f)();assert.equal(r.status,1);assert.deepEqual(served(f),before);
  config.designMap.embed.command=command;f.put('.orbit/config.json',JSON.stringify(config));
  const result=JSON.parse(ok(codexRefresh(f,{mode:'forbid'})()));assert.equal(result.outcome,'refreshed');assert.equal(result.turns,0);assert.equal(result.entries,5);
});

test('Codex project refresh: refuses dollar caps and execution bounds above the hard ceilings',t=>{
  const f=builtMap(t);addHistory(f);const before=served(f),run=codexRefresh(f,{mode:'forbid'});
  for(const args of [['--cap-usd','10'],['--merge-cap','1'],['--max-turns','25'],['--timeout-ms','120001'],['--budget-ms','600001'],['--parallel','2'],['--max-7d','81']]) {
    const r=run(...args);assert.equal(r.status,1,r.stdout+r.stderr);assert.match(r.stderr,/Codex|codex|invalid/);
  }
  assert.deepEqual(served(f),before);
});

test('project refresh distils only new and changed sources, replaces superseded units by stable identity, re-embeds incrementally and swaps the result in',t=>{
  const f=builtMap(t),before=mapCodes(f),old=JSON.parse(readFileSync(join(f.sources,'project-sources.json')));
  const firstCommit=old.commit;
  assert.equal(before.length,4);
  f.put('docs/backlog/archive/bf-123.md','---\nid: BF-123\nacceptance_criteria:\n  - text: Reject expired leases\n---\n# Lease failure\nA stale owner published; the fix now also logs the rejected token.\n');
  f.put('docs/backlog/archive/bf-200.md','---\nid: BF-200\n---\n# Retry storm\nRetries without jitter hammered the lock.\n## Root cause\nNo backoff.\n');
  f.put('docs/research/jitter.md','# Jitter trial\nOn 2026-10-20, 9 of 10 storms ended with jitter.\n');
  f.git('add','.');f.git('commit','-qm','more history');const commit=f.git('rev-parse','HEAD');
  const prs=join(f.root,'prs2.json');
  writeFileSync(prs,JSON.stringify([...JSON.parse(readFileSync(f.prs)),{number:24,title:'Add jitter to lock retries',body:'Retries now back off with jitter.',mergedAt:'2026-10-20T00:00:00Z',mergeCommit:{oid:commit},url:'https://example.invalid/pull/24'}]));
  const first=f.refresh('--prs',prs);const result=JSON.parse(ok(first));
  assert.equal(result.outcome,'refreshed',first.stderr);
  assert.deepEqual([result.added,result.changed,result.removed,result.segments],[3,1,0,4]);
  assert.equal(result.previous_commit,firstCommit);assert.equal(result.commit,commit);
  assert.equal(f.s.turns(),8,'only the four new or changed segments cost a provider turn');
  const after=mapCodes(f);
  assert.equal(after.length,7);
  const oldTaskPrefix='PH'+createHash('sha256').update(`task:BF-123@${firstCommit}`).digest('hex').slice(0,20).toUpperCase();
  assert.ok(before.some(c=>c.startsWith(oldTaskPrefix)),'the first build cited the task at the first commit');
  assert.ok(!after.some(c=>c.startsWith(oldTaskPrefix)),'the superseded task units are gone');
  const newTaskPrefix='PH'+createHash('sha256').update(`task:BF-123@${commit}`).digest('hex').slice(0,20).toUpperCase();
  assert.ok(after.some(c=>c.startsWith(newTaskPrefix)),'the changed task is distilled again at the new commit');
  for(const code of before.filter(c=>!c.startsWith(oldTaskPrefix)))assert.ok(after.includes(code),`${code} is retained without a new turn`);
  assert.ok(!existsSync(join(f.out,'raw','project-task',oldTaskPrefix+'-S1.json')),'the superseded raw record is removed');
  const catalog=JSON.parse(readFileSync(join(f.sources,'project-sources.json')));
  assert.equal(catalog.commit,commit);assert.equal(catalog.records.length,7);
  assert.ok(catalog.records.some(r=>r.source_id==='pr:24')&&catalog.records.some(r=>r.source_id==='task:BF-200'));
  assert.equal(catalog.records.find(r=>r.source_id==='pr:23').commit,firstCommit,'an unchanged source keeps its first identity');
  assert.equal(JSON.parse(readFileSync(join(f.out,'segments.json'))).commit,commit);
  const map=JSON.parse(readFileSync(join(f.out,'map.json'))),embeddings=JSON.parse(readFileSync(join(f.out,'index-embeddings.json')));
  assert.equal(embeddings.hash,map.hash);assert.deepEqual(embeddings.codes,after);
  assert.equal(f.e.texts().length,8,'only the four new entries are embedded; the rest reuse their vectors');
  assert.equal(result.embedded,4);assert.equal(result.reused,3);
  ok(f.run('lint','--dir',f.out));
  assert.equal(JSON.parse(ok(f.run('search','lease','--dir',f.out,'--json'))).length,7,'the republished map serves retained and new entries');
  const log=readFileSync(join(f.out,'refresh-log.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(log.at(-1).outcome,'refreshed');assert.equal(typeof log.at(-1).cost_usd,'number');
  const again=JSON.parse(ok(f.refresh('--prs',prs)));
  assert.equal(again.outcome,'skipped');assert.match(again.reason,/no change/);
  assert.equal(f.s.turns(),8);assert.equal(f.e.texts().length,8);
  assert.equal(mapCodes(f).length,7);
});

test('project refresh obeys the headroom gate and the schedule before any provider turn',t=>{
  const f=builtMap(t),blocked=stubs(f,{block:true});
  f.put('docs/backlog/archive/bf-201.md','---\nid: BF-201\n---\n# Slow lock\nThe lock waited on a dead owner.\n');
  f.git('add','.');f.git('commit','-qm','one more');
  const turns=f.s.turns();
  const gated=f.run('refresh','--class','project',f.repo,'--prs',f.prs,'--claude',f.s.script,'--orbit',blocked.gate,'--model','fixture');
  const result=JSON.parse(ok(gated));
  assert.equal(result.outcome,'skipped');assert.match(result.reason,/headroom.*quota/);
  assert.equal(f.s.turns(),turns);assert.equal(mapCodes(f).length,4);
  const off=JSON.parse(ok(f.refresh('--prs',f.prs,'--scheduled')));
  assert.equal(off.outcome,'skipped');assert.match(off.reason,/schedule is off/);
  mkdirSync(join(f.repo,'.orbit','project-map'),{recursive:true});
  writeFileSync(join(f.repo,'.orbit','project-map','schedule.json'),JSON.stringify({cadence:'daily',label:'x',platform:'darwin'}));
  const on=JSON.parse(ok(f.refresh('--prs',f.prs,'--scheduled')));
  assert.equal(on.outcome,'refreshed',JSON.stringify(on));assert.equal(on.added,1);assert.equal(f.s.turns(),turns+1);
  const log=readFileSync(join(f.out,'refresh-log.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(log.map(r=>r.outcome),['skipped','skipped','refreshed']);
  assert.equal(log.at(-1).trigger,'scheduled');
});

test('project refresh schedule previews a launchd or cron job that runs the scheduled refresh',t=>{
  const f=builtMap(t);
  const module=join(import.meta.dirname,'../ops/design_map_refresh.mjs');
  for(const platform of ['darwin','linux']) {
    const r=spawnExited(process.execPath,['--input-type=module','-e',`const {refreshMain}=await import(${JSON.stringify(module)});process.exitCode=await refreshMain(['--class','project','schedule','daily','--check'],{platform:${JSON.stringify(platform)}});`],{cwd:f.repo,env:f.env,encoding:'utf8'});
    assert.equal(r.status,0,r.stderr);const preview=JSON.parse(r.stdout);
    assert.equal(preview.check,true);assert.match(preview.content,/refresh/);assert.match(preview.content,/--class/);assert.match(preview.content,/--scheduled/);
    assert.match(preview.label,/^org\.orbit\.project-map\./);assert.ok(preview.state.endsWith(join('project-map','schedule.json')));
  }
  const bad=spawnExited(process.execPath,['--input-type=module','-e',`const {refreshMain}=await import(${JSON.stringify(module)});process.exitCode=await refreshMain(['--class','project','schedule','hourly'],{platform:'darwin'});`],{cwd:f.repo,env:f.env,encoding:'utf8'});
  assert.notEqual(bad.status,0);
});

test('a program end starts the scheduled refresh only when its schedule is on',async t=>{
  const f=fixture(t),{refreshAfterProgram}=await import('../ops/design_map_refresh.mjs');
  const spawned=[];const spawn=(bin,args,opts)=>{spawned.push({bin,args,opts});return {pid:1,unref(){},on(){}};};
  assert.equal(refreshAfterProgram(f.repo,{program:'p1',reason:'program-complete',env:f.env},{spawn}),false);
  assert.equal(spawned.length,0);
  mkdirSync(join(f.repo,'.orbit','project-map'),{recursive:true});
  writeFileSync(join(f.repo,'.orbit','project-map','schedule.json'),JSON.stringify({cadence:'daily',label:'x',platform:'darwin'}));
  assert.equal(refreshAfterProgram(f.repo,{program:'p1',reason:'program-complete',env:f.env},{spawn}),true);
  assert.equal(spawned.length,1);
  const {args,opts}=spawned[0];
  for(const flag of ['refresh','--class','project','--scheduled','--trigger','program-end'])assert.ok(args.includes(flag),flag);
  assert.equal(opts.detached,true);assert.equal(opts.cwd,f.repo);
  assert.ok(existsSync(join(f.repo,'.orbit','project-map','program-end.log')));
});
