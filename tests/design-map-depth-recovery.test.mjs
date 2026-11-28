import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, mkdirSync, writeFileSync, readFileSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { validateRecovery, verifyPrivateRecovery, verifyPublicRecovery, REQUIRED_FILES } from '../docs/research/design-map-depth/recovery.mjs';
import { canonical, sha256 } from '../docs/research/design-map-depth/extract.mjs';
import { sealFiles } from '../docs/research/design-map-depth/library.mjs';
const record=JSON.parse(readFileSync(new URL('../docs/research/design-map-depth/public/recovery.json',import.meta.url)));
const script=resolve('docs/research/design-map-depth/recovery.mjs');
const save=(p,v)=>{mkdirSync(dirname(p),{recursive:true});writeFileSync(p,typeof v==='string'?v:JSON.stringify(v)+'\n');};
const descriptor=(root,path)=>({path,sha256:sha256(readFileSync(join(root,path)))});
function fixture(t) {
  const root=realpathSync(mkdtempSync(join(tmpdir(),'orbit-recovery-')));t.after(()=>rmSync(root,{recursive:true,force:true}));
  const repo=join(root,'repo'),archive=join(root,'recovery'),home=join(root,'home');for(const p of [repo,archive,home])mkdirSync(p);
  const env={...withoutOrbitEnv(),HOME:home,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:join(home,'gitconfig')};
  const git=(...args)=>execFileSync('git',args,{cwd:repo,env,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  git('init','-b','retained');hermeticGit(repo,{env});git('config','user.name','Fixture');git('config','user.email','fixture@example.test');adoptFixture(repo);
  const commits=[];
  for(let i=0;i<6;i++){
    save(join(repo,'artifact.txt'),'synthetic '+i+'\n');git('add','artifact.txt');git('commit','-m','synthetic '+i);
    const commit=git('rev-parse','HEAD'),tree=git('rev-parse','HEAD^{tree}'),blob=git('rev-parse','HEAD:artifact.txt'),bytes=readFileSync(join(repo,'artifact.txt'));
    commits.push({commit,tree,files:[{path:'artifact.txt',sha256:sha256(bytes)}],blob});
  }
  git('bundle','create',join(archive,'retained.bundle'),'retained');git('clone','--bare','--no-hardlinks',join(archive,'retained.bundle'),join(archive,'restore.git'));hermeticGit(join(archive,'restore.git'),{env});
  save(join(archive,'restore-receipt.json'),{version:1,bundle_sha256:descriptor(archive,'retained.bundle').sha256,repository:'restore.git',commits:commits.map(({blob,...c})=>c)});
  const pub=structuredClone(record),indices=[[0,1],[2],[3],[4,5]];
  pub.sources.forEach((s,i)=>{s.selected=commits[indices[i][0]].commit;s.alternate=indices[i][1]===undefined?null:commits[indices[i][1]].commit;});
  const roots=['study','trial','trial2','diagnostic'].map(id=>{
    const source=join(root,'source-'+id),copy=join(archive,'evidence',id);mkdirSync(source);mkdirSync(copy,{recursive:true});
    for(const p of [source,copy])save(join(p,'payload.txt'),'synthetic evidence\n');
    return {id,source,archive:'evidence/'+id,inventory:id+'-inventory.json',inventory_sha256:null,excluded:[]};
  });
  const seals=pub.evidence.map(e=>{
    const r=roots[0],base=join(archive,r.archive),path=e.id+'-seal.json';save(join(base,path),sealFiles(base,['payload.txt']));
    save(join(r.source,path),readFileSync(join(base,path),'utf8'));e.sha256=descriptor(base,path).sha256;
    return {id:e.id,root:r.archive,path,sha256:e.sha256,format:'tuples'};
  });
  for(const r of roots){const p=join(archive,r.archive),rows=readdirSync(p).sort().map(f=>{const b=readFileSync(join(p,f));return [f,b.length,sha256(b)];});save(join(archive,r.inventory),rows);r.inventory_sha256=descriptor(archive,r.inventory).sha256;}
  const trees=['s4','s5','selector','diagnostic'].map((id,i)=>{
    const c=commits[[0,3,4,5][i]],path=id+'-tracked.json';save(join(archive,path),{'artifact.txt':{blob:c.blob,sha256:c.files[0].sha256,matches:true}});
    return {id,worktree:join(root,'candidate-'+id),branch:'retained/'+id,head:c.commit,tree:c.tree,tracked_inventory:descriptor(archive,path),unique_tracked:[],unique_untracked:[],holder:'no live hold observed',holder_evidence:'holders.tsv',proposed_action:'retain-pending-operator-decision',disposition:'publication-pending'};
  });
  save(join(archive,'worktrees.json'),trees);save(join(archive,'holders.tsv'),'');save(join(archive,'decisions.json'),{synthetic:true});
  save(join(archive,'hold.json'),{removed_original_worktrees:0,release_condition:'S3 and independent review completed, followed by a fresh reconciliation and operator cleanup decision'});
  save(join(archive,'cleanup-candidates.md'),'git clone retained.bundle restore; operator hold; recheck\n'+trees.map(t=>[t.worktree,t.branch,t.head].join(' ')).join('\n')); // hermetic-allow: inert restore instructions, not a Git process
  for(const p of REQUIRED_FILES)save(join(repo,p),'synthetic publication\n');save(join(repo,'docs/research/design-map-depth/public/recovery.json'),pub);
  const m={version:1,task:pub.task,captured_at:'2026-11-08T00:00:00.000Z',baseline:commits[0].commit,public_sha256:descriptor(repo,'docs/research/design-map-depth/public/recovery.json').sha256,bundle:descriptor(archive,'retained.bundle'),restore:descriptor(archive,'restore-receipt.json'),roots,seals,worktrees:descriptor(archive,'worktrees.json'),holders:descriptor(archive,'holders.tsv'),hold:descriptor(archive,'hold.json'),decisions:descriptor(archive,'decisions.json'),inventory_review:'complete-no-unique-unarchived-payload',cleanup:{authorization:'pending-named-operator-decision',removed:[],candidates:trees.map(t=>t.id),instructions:descriptor(archive,'cleanup-candidates.md')}};
  const persist=()=>save(join(archive,'manifest.json'),m);persist();
  git('add',...REQUIRED_FILES);git('commit','-m','publication fixture');const head=git('rev-parse','HEAD');git('update-ref','refs/remotes/origin/main',head);
  const receipt={version:1,task:pub.task,merge:head,head,ci:{run:123,head,result:'success',check:'ci-ok'},sources:pub.sources.map(s=>s.selected),files:REQUIRED_FILES.map(path=>descriptor(repo,path))};
  return {root,repo,archive,env,m,persist,receipt,trees,git,check:opts=>verifyPrivateRecovery(archive,{repo,...opts}),cli:(...args)=>spawnExited(process.execPath,[script,'--verify-private',archive,'--repository',repo,...args],{cwd:repo,env,encoding:'utf8'})};
}

test('public record preserves machine/adjudicated results, interruption and later parking separately',()=>{
  assert.equal(validateRecovery(record).disposition,'parked');
  assert.equal(record.stages.s4.machine_losses,2);assert.equal(record.stages.s4.losses,0);
  assert.equal(record.stages.s5.complete,false);assert.equal(record.stages.trials.completes_s5,false);
  assert.equal(record.stages.diagnostics.structured_descriptor_evaluated,false);
});
for(const [name,change] of [
  ['S5 completion',r=>r.stages.s5.complete=true],['later trial closure',r=>r.stages.trials.completes_s5=true],
  ['changed predecessor',r=>r.stages.s5.after='trials'],['wrong task ID',r=>r.stages.s4.task='T-OTHER'],
  ['calibrated cutoff',r=>r.selector.calibrated_probability=true],['production selection',r=>r.selector.production_default=true],
  ['unknown costs turned known',r=>r.costs=0],['sender claimed verified',r=>r.stages.diagnostics.sender_fully_verified=true],
  ['raw source payload',r=>r.source_text='private source'],['raw model output',r=>r.stages.s5.answer='private answer'],
  ['private path',r=>r.evidence[0].sha256='/home/someone/evidence'],['unknown nested field',r=>r.sources[0].location='private'],
  ['duplicate delta',r=>r.sources[0].alternate=r.sources[0].selected],['missing evidence',r=>r.evidence.pop()]
])test('public recovery rejects '+name,()=>{const bad=structuredClone(record);change(bad);assert.throws(()=>validateRecovery(bad));});

test('CLI verifies a scratch bundle restore and immutable evidence without changing bytes',t=>{
  const f=fixture(t),before=readFileSync(join(f.archive,'manifest.json'));const result=f.cli('--require-cleanup-readiness');
  assert.equal(result.status,0,result.stderr);assert.equal(JSON.parse(result.stdout).cleanup,'ready-pending-approval');
  assert.deepEqual(readFileSync(join(f.archive,'manifest.json')),before);assert.equal(f.check().removed,0);
});
test('malformed manifest fails through CLI without exposing private content',t=>{
  const f=fixture(t);save(join(f.archive,'manifest.json'),'{private malformed');const result=f.cli();
  assert.equal(result.status,1);assert.match(result.stderr,/missing, invalid or changed evidence/);assert.ok(!result.stderr.includes(f.root));
});
test('private manifest refuses unknown fields',t=>{const f=fixture(t);f.m.extra=true;f.persist();assert.throws(()=>f.check(),/allowlist/);});
test('missing restore receipt cannot be replaced by a bundle alone',t=>{const f=fixture(t);rmSync(join(f.archive,'restore-receipt.json'));assert.throws(()=>f.check());});
test('bundle corruption invalidates restore evidence',t=>{const f=fixture(t);save(join(f.archive,'retained.bundle'),'corrupt');assert.throws(()=>f.check(),/hash mismatch/);});
test('changed original evidence fails even when the independent copy survives',t=>{const f=fixture(t);save(join(f.m.roots[0].source,'payload.txt'),'changed');assert.throws(()=>f.check(),/immutable evidence/);});
test('changed historical seal fails even with an updated inventory digest',t=>{
  const f=fixture(t),r=f.m.roots[0],seal=f.m.seals[0],base=join(f.archive,r.archive);
  const changed=JSON.parse(readFileSync(join(base,seal.path)));changed.sha256='0'.repeat(64);
  for(const p of [base,r.source])save(join(p,seal.path),changed);
  const rows=JSON.parse(readFileSync(join(f.archive,r.inventory)));const row=rows.find(x=>x[0]===seal.path),bytes=readFileSync(join(base,seal.path));row[1]=bytes.length;row[2]=sha256(bytes);save(join(f.archive,r.inventory),rows);r.inventory_sha256=descriptor(f.archive,r.inventory).sha256;f.persist();
  assert.throws(()=>f.check(),/seal digest mismatch/);
});
test('cleanup requires exact named candidates and restore instructions',t=>{const f=fixture(t);f.m.cleanup.candidates.pop();f.persist();assert.throws(()=>f.check({requireCleanupReadiness:true}),/candidate mismatch/);});
test('cleanup cannot silently authorize removals under the retained hold',t=>{const f=fixture(t);f.m.cleanup.removed=['s4'];f.persist();assert.throws(()=>f.check(),/unauthorized cleanup/);});
test('new live holder evidence prevents a stale cleanup-ready claim',t=>{const f=fixture(t);save(join(f.archive,'holders.tsv'),'HOLD\t'+f.trees[0].worktree+'\tactive\n');f.m.holders=descriptor(f.archive,'holders.tsv');f.persist();assert.throws(()=>f.check(),/holder evidence/);});
test('publication-required mode refuses a missing or incomplete landing receipt',t=>{
  const f=fixture(t);assert.equal(f.cli('--require-publication').status,1);
  save(join(f.archive,'publication-receipt.json'),{...f.receipt,files:f.receipt.files.slice(1)});assert.throws(()=>f.check({requirePublication:true}),/incomplete publication/);
});
test('publication-required mode binds final-head CI and main content',t=>{
  const f=fixture(t);save(join(f.archive,'publication-receipt.json'),f.receipt);
  assert.equal(f.check({requirePublication:true,requireCleanupReadiness:true}).publication,'verified');
  save(join(f.archive,'publication-receipt.json'),{...f.receipt,ci:{...f.receipt.ci,result:'failure'}});assert.throws(()=>f.check({requirePublication:true}),/CI missing/);
  save(join(f.archive,'publication-receipt.json'),f.receipt);save(join(f.repo,REQUIRED_FILES[0]),'changed after merge');f.git('add',REQUIRED_FILES[0]);f.git('commit','-m','subsequent drift');f.git('update-ref','refs/remotes/origin/main',f.git('rev-parse','HEAD'));assert.throws(()=>f.check({requirePublication:true}),/published content mismatch/);
});
test('public entry point requires the entire publication before claiming success',t=>{
  const f=fixture(t);publicFixture(f);assert.equal(verifyPublicRecovery(f.repo).disposition,'parked');rmSync(join(f.repo,REQUIRED_FILES[0]));assert.throws(()=>verifyPublicRecovery(f.repo),/ENOENT/);
});
test('tracked inventory changes cannot manufacture a clean candidate',t=>{
  const f=fixture(t),p=f.trees[0].tracked_inventory.path;save(join(f.archive,p),{'artifact.txt':{matches:true,blob:'a'.repeat(40),sha256:'b'.repeat(64)}});assert.throws(()=>f.check(),/hash mismatch/);
});
function publicFixture(f) {
  const area='docs/research/design-map-depth';
  for(const name of ['pilot','sizing','confirmation'])save(join(f.repo,area,'public',name+'.json'),readFileSync(new URL('../'+area+'/public/'+name+'.json',import.meta.url),'utf8'));
  for(const [id,status] of [['t-mvvzko6p3uyo','DONE'],['t-mvvzkob7kth7','DEFERRED']])save(join(f.repo,'backlog',id+'.md'),`---\nid: ${id.toUpperCase()}\nstatus: ${status}\norigin: {by: operator}\nacceptance_criteria: [{id: AC, done: false}]\n---\ndocs/research/design-map-depth/closeout.md\n`);
}
test('public verification binds task dispositions and rejects production selector wiring',t=>{
  const f=fixture(t);publicFixture(f);
  assert.equal(verifyPublicRecovery(f.repo).disposition,'parked');
  save(join(f.repo,'ops','production.mjs'),"import '../docs/research/design-map-depth/section-selection.mjs';\n");
  assert.throws(()=>verifyPublicRecovery(f.repo),/connected to production/);
});
