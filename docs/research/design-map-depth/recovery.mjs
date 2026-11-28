// Read-only publication/restore checks. No provider, authoring or cleanup actions.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { parse } from 'yaml';
import { canonical, readPrivate, safePath, sha256 } from './extract.mjs';
import { json, verifySeal } from './library.mjs';
import { verifyS4Public } from './analyze.mjs';
import { validateS5Checkpoint } from './confirmation-checkpoint.mjs';
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'../../..');
const AREA='docs/research/design-map-depth';
const need=(v,m)=>{if(!v)throw new Error(m);};
const same=(a,b,m)=>need(canonical(a)===canonical(b),m);
const keys=(v,ks)=>{need(v&&typeof v==='object'&&!Array.isArray(v),'object required');same(Object.keys(v).sort(),[...ks].sort(),'field allowlist');};
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const oid=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const ids=['s3','review','s4','s5','s5-interruption','trial','trial2','diagnostic','resume','relationship','closeout'];
// Fixed historical facts, not a configurable experiment registration.
const FACTS={
  "version":1,
  "task":"EN-MW1TUJHQ8NK4",
  "disposition":"parked",
  "operator_decision_at":"2026-11-03T08:25:30.514Z",
  "stages":{"s3":{"task":"T-MVVZKO245SHR","disposition":"completed-reviewed","answers":200,"judgments":200,"review_targets":18,"seeded_disagreements":1,"evidence":["s3","review"]},"s4":{"task":"T-MVVZKO6P3UYO","after":"s3","disposition":"inconclusive","machine_gains":2,"machine_losses":2,"cards_correct":56,"sections_correct":59,"n":60,"gains":3,"losses":0,"p":0.25,"evidence":["s4"]},"s5":{"task":"T-MVVZKOB7KTH7","after":"s4","disposition":"interrupted","backlog":"DEFERRED","historical_launch_exception":true,"registered_n":78,"attempts":8,"accepted":1,"answers":0,"judgments":0,"complete":false,"evidence":["s5","s5-interruption"]},"trials":{"after":"s5","completes_s5":false,"cases":2,"demonstrated_source_dependent_gains":0,"excluded_sections":61,"v2_card_only_cases":2,"evidence":["trial","trial2"]},"diagnostics":{"after":"trials","completes_s5":false,"new_scoring_requests":12,"reused_requests":200,"additive_examples_after_audit":0,"structured_descriptor_evaluated":false,"sender_fully_verified":false,"validated_cutoff":false,"evidence":["diagnostic","resume","relationship"]},"park":{"after":"diagnostics","s5_resumes":false,"production_source_fetching":false,"delivery_benefit_demonstrated":false,"sources_never_help":false,"targeted_consultation_plausible":true,"evidence":["closeout"]}},
  "selector":{"scope":"research-only","cutoff":0.5,"calibrated_probability":false,"production_default":false},
  "sources":[{"role":"s4","selected":"427f4caf41f8ad7dd11aeaac4128621e561bc65f","alternate":"e2838b96951b25958b79b88bb21ef9b2e1b80f43","equivalence":"same-research-delta-coverage-context-differs"},{"role":"s5-registration","selected":"cc1307b4e318f4c30372858b4e264683baf70e6d","alternate":null,"equivalence":"single-source"},{"role":"s5-interruption","selected":"7c23aec6a0fd53e2a899660160bc8447c94fd385","alternate":null,"equivalence":"single-source"},{"role":"selector","selected":"3764a55472df1df1a241ae54f39349bfd82d59a3","alternate":"0ba6aaac6109c1f6cb3a4769586753ec72e56027","equivalence":"identical-stable-patch-id"}],
  "costs":"unknown-components-remain-unknown",
  "cleanup":{"authorization":"pending-named-operator-decision","removed":0,"original_s3":"retain","evidence":"retain"},
};
export function validateRecovery(record) {
  keys(record,[...Object.keys(FACTS),'evidence']);
  for(const [k,v] of Object.entries(FACTS))if(k!=='sources')same(record[k],v,'historical relationship or disposition changed');
  need(Array.isArray(record.sources)&&record.sources.length===4,'source inventory');
  for(const [i,s] of record.sources.entries()){keys(s,['role','selected','alternate','equivalence']);need(s.role===FACTS.sources[i].role&&s.equivalence===FACTS.sources[i].equivalence&&oid(s.selected)&&(FACTS.sources[i].alternate?oid(s.alternate):s.alternate===null),'source provenance');}
  need(new Set(record.sources.flatMap(s=>[s.selected,...(s.alternate?[s.alternate]:[])])).size===6,'duplicate source delta');
  need(Array.isArray(record.evidence),'evidence required');
  same(record.evidence.map(x=>x.id),ids,'evidence inventory');
  for(const row of record.evidence){keys(row,['id','sha256']);need(hash(row.sha256),'evidence digest');}
  return {verdict:'public-record-verified',disposition:'parked',private_evidence:'not checked'};
}
export const REQUIRED_FILES=[
  `${AREA}/closeout.md`,`${AREA}/public/recovery.json`,`${AREA}/analyze.mjs`,`${AREA}/power.py`,
  `${AREA}/confirmation.mjs`,`${AREA}/confirmation-checkpoint.mjs`,`${AREA}/confirmation-registration.md`,
  `${AREA}/section-selection.mjs`,`${AREA}/recovery.mjs`,`${AREA}/verify.mjs`,`${AREA}/README.md`,
  `${AREA}/public/pilot.json`,`${AREA}/public/sizing.json`,`${AREA}/public/confirmation.json`,
  'docs/research/design-map-depth.md','docs/README.md',
  ...['analysis','confirmation','selection','recovery'].map(n=>`tests/design-map-depth-${n}.test.mjs`),
  'backlog/t-mvvzko6p3uyo.md','backlog/t-mvvzkob7kth7.md','backlog/en-mw1tujhq8nk4.md'
];
function files(root) {
  return readdirSync(root,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(join(root,e.name)):e.isFile()?[join(root,e.name)]:[]);
}
export function verifyPublicRecovery(repo=ROOT) {
  const record=json(repo,`${AREA}/public/recovery.json`);validateRecovery(record);
  for(const p of REQUIRED_FILES)need(readPrivate(repo,p).length>0,'publication file missing');
  verifyS4Public(json(repo,`${AREA}/public/pilot.json`),json(repo,`${AREA}/public/sizing.json`));
  validateS5Checkpoint(json(repo,`${AREA}/public/confirmation.json`),{checkpoint:true,disposition:'interrupted'});
  for(const [id,status] of [['t-mvvzko6p3uyo','DONE'],['t-mvvzkob7kth7','DEFERRED']]) {
    const text=readPrivate(repo,`backlog/${id}.md`).toString(),fm=parse(text.split(/^---\s*$/m)[1]);
    need(fm.id===id.toUpperCase()&&fm.status===status&&fm.origin,'task disposition');
    if(status==='DEFERRED')need(fm.acceptance_criteria.every(a=>a.done!==true),'unmet S5 criteria changed');
    need(text.includes('design-map-depth/closeout.md'),'task closeout backlink');
  }
  for(const dir of ['ops','lib','plugin','bin'])if(existsSync(join(repo,dir)))for(const p of files(join(repo,dir))) {
    if(/\.(mjs|js|sh|zsh)$/.test(p)||dir==='bin')need(!readFileSync(p,'utf8').includes('section-selection'),'experimental selector connected to production');
  }
  return {verdict:'public-recovery-verified',private_evidence:'not checked',disposition:'parked'};
}
function checkedFile(root,record) {
  keys(record,['path','sha256']);need(hash(record.sha256),'file digest');
  const bytes=readPrivate(root,record.path);need(sha256(bytes)===record.sha256,'artifact hash mismatch');return bytes;
}
function git(repo,args) {
  return execFileSync('git',['--git-dir='+repo,...args],{encoding:'utf8',maxBuffer:32*1024*1024,stdio:['ignore','pipe','pipe']});
}
export function verifyPrivateRecovery(root,{requirePublication=false,requireCleanupReadiness=false,repo=ROOT}={}) {
  const m=json(root,'manifest.json');
  keys(m,['version','task','captured_at','baseline','public_sha256','bundle','restore','roots','seals','worktrees','holders','hold','decisions','inventory_review','cleanup']);
  need(m.version===1&&m.task===FACTS.task&&oid(m.baseline)&&typeof m.captured_at==='string'&&Number.isFinite(Date.parse(m.captured_at)),'manifest identity');
  const pub=json(repo,`${AREA}/public/recovery.json`);validateRecovery(pub);
  need(sha256(readPrivate(repo,`${AREA}/public/recovery.json`))===m.public_sha256,'public binding');
  checkedFile(root,m.bundle);const restore=JSON.parse(checkedFile(root,m.restore));
  keys(restore,['version','bundle_sha256','repository','commits']);need(restore.version===1&&restore.bundle_sha256===m.bundle.sha256,'restore bundle binding');
  const restored=safePath(root,restore.repository);
  git(restored,['bundle','verify',safePath(root,m.bundle.path)]);
  const commits=pub.sources.flatMap(s=>[s.selected,...(s.alternate?[s.alternate]:[])]).sort();
  same(restore.commits.map(c=>c.commit).sort(),commits,'missing restored commit');
  for(const c of restore.commits) {
    keys(c,['commit','tree','files']);need(oid(c.tree)&&git(restored,['rev-parse',c.commit+'^{tree}']).trim()===c.tree,'restore tree mismatch');
    const changed=git(restored,['diff-tree','--root','--no-commit-id','--name-only','-r',c.commit]).trim().split('\n').sort();
    same(c.files.map(f=>f.path).sort(),changed,'restore file inventory');
    for(const f of c.files){keys(f,['path','sha256']);need(hash(f.sha256)&&sha256(Buffer.from(git(restored,['show',c.commit+':'+f.path])))===f.sha256,'restore file mismatch');}
  }
  need(Array.isArray(m.roots)&&m.roots.length===4,'private roots');
  same(m.roots.map(r=>r.id),['study','trial','trial2','diagnostic'],'root inventory');
  for(const r of m.roots) {
    keys(r,['id','source','archive','inventory','inventory_sha256','excluded']);
    need(Array.isArray(r.excluded)&&r.excluded.every(x=>typeof x==='string'),'exclusions');
    need(sha256(readPrivate(root,r.inventory))===r.inventory_sha256,'inventory digest');
    const rows=json(root,r.inventory);need(Array.isArray(rows)&&rows.length>0,'empty evidence inventory');
    need(new Set(rows.map(row=>row[0])).size===rows.length,'duplicate evidence path');
    for(const row of rows) {
      need(Array.isArray(row)&&row.length===3&&Number.isSafeInteger(row[1])&&row[1]>=0&&hash(row[2]),'inventory row');
      for(const base of [safePath(root,r.archive),r.source]) {
        const b=readPrivate(base,row[0]);need(b.length===row[1]&&sha256(b)===row[2],'immutable evidence hash mismatch');
      }
    }
  }
  same(m.seals.map(s=>s.id),ids,'seal inventory');
  for(const s of m.seals) {
    keys(s,['id','root','path','sha256','format']);
    const base=safePath(root,s.root),b=readPrivate(base,s.path);
    need(hash(s.sha256)&&sha256(b)===s.sha256&&s.sha256===pub.evidence.find(e=>e.id===s.id).sha256,'seal digest mismatch');
    const seal=JSON.parse(b);
    if(s.format==='tuples')verifySeal(base,seal);
    else {need(s.format==='hash-map'&&s.id==='diagnostic','unknown seal format');for(const [p,h] of Object.entries(seal.files))need(hash(h)&&sha256(readPrivate(base,p))===h,'historical seal mismatch');}
  }
  const trees=JSON.parse(checkedFile(root,m.worktrees));
  same(trees.map(t=>t.id),['s4','s5','selector','diagnostic'],'candidate inventory');
  const holders=checkedFile(root,m.holders).toString();need(!holders.includes('CHAIN_ERROR\t'),'incomplete holder evidence');const hold=JSON.parse(checkedFile(root,m.hold));checkedFile(root,m.decisions);
  need(hold.removed_original_worktrees===0&&hold.release_condition==='S3 and independent review completed, followed by a fresh reconciliation and operator cleanup decision','preservation hold');
  need(m.inventory_review==='complete-no-unique-unarchived-payload','inventory review missing');
  for(const t of trees) {
    keys(t,['id','worktree','branch','head','tree','tracked_inventory','unique_tracked','unique_untracked','holder','holder_evidence','proposed_action','disposition']);
    need(oid(t.head)&&restore.commits.some(c=>c.commit===t.head&&c.tree===t.tree),'candidate restore missing');
    need(t.branch&&t.worktree&&t.holder_evidence===m.holders.path&&t.holder==='no live hold observed'&&!holders.includes('HOLD\t'+t.worktree+'\t'),'holder evidence');
    for(const r of m.roots)need(!resolve(r.source).startsWith(resolve(t.worktree)+'/'),'evidence inside disposable tree');
    need(!resolve(root).startsWith(resolve(t.worktree)+'/'),'archive inside disposable tree');
    const inventory=JSON.parse(checkedFile(root,t.tracked_inventory));
    same(Object.keys(inventory).sort(),git(restored,['ls-tree','-r','--name-only',t.head]).trim().split('\n').sort(),'tracked inventory incomplete');
    need(Object.values(inventory).every(f=>f.matches===true&&oid(f.blob)&&hash(f.sha256)),'unique tracked payload unresolved');
    same(t.unique_tracked,[],'unpreserved tracked payload');same(t.unique_untracked,[],'unpreserved untracked payload');
    need(t.proposed_action==='retain-pending-operator-decision'&&['publication-pending','landed-or-retained-only'].includes(t.disposition),'unauthorized cleanup');
  }
  keys(m.cleanup,['authorization','removed','candidates','instructions']);
  need(m.cleanup.authorization==='pending-named-operator-decision','cleanup authorization unsupported');same(m.cleanup.removed,[],'unauthorized cleanup');
  if(requireCleanupReadiness) {
    const instructions=checkedFile(root,m.cleanup.instructions).toString();
    same(m.cleanup.candidates,trees.map(t=>t.id),'cleanup candidate mismatch');
    for(const t of trees)need(instructions.includes(t.worktree)&&instructions.includes(t.branch)&&instructions.includes(t.head),'named cleanup details missing');
    for(const word of ['git clone','retained.bundle','operator','hold','recheck','restore'])need(instructions.includes(word),'restore instructions missing');
  }
  if(requirePublication) {
    const receipt=json(root,'publication-receipt.json');
    keys(receipt,['version','task','merge','head','ci','sources','files']);
    keys(receipt.ci,['run','head','result','check']);
    need(receipt.version===1&&receipt.task===FACTS.task&&oid(receipt.merge)&&oid(receipt.head),'publication identity');
    need(Number.isSafeInteger(receipt.ci.run)&&receipt.ci.run>0&&receipt.ci.head===receipt.head&&receipt.ci.result==='success'&&receipt.ci.check==='ci-ok','successful final-head CI missing');
    same(receipt.sources,pub.sources.map(s=>s.selected),'publication source mapping');
    same(receipt.files.map(f=>f.path).sort(),[...REQUIRED_FILES].sort(),'incomplete publication');
    execFileSync('git',['merge-base','--is-ancestor',receipt.merge,'origin/main'],{cwd:repo,stdio:'pipe'});
    execFileSync('git',['merge-base','--is-ancestor',receipt.head,receipt.merge],{cwd:repo,stdio:'pipe'});
    for(const f of receipt.files) {
      keys(f,['path','sha256']);need(hash(f.sha256),'publication digest');
      const bytes=execFileSync('git',['show',receipt.merge+':'+f.path],{cwd:repo,maxBuffer:32*1024*1024,stdio:['ignore','pipe','pipe']});
      const main=execFileSync('git',['show','origin/main:'+f.path],{cwd:repo,maxBuffer:32*1024*1024,stdio:['ignore','pipe','pipe']});
      need(sha256(bytes)===f.sha256&&sha256(main)===f.sha256,'published content mismatch');
    }
  }
  return {verdict:'private-recovery-verified',publication:requirePublication?'verified':'not checked',cleanup:requireCleanupReadiness?'ready-pending-approval':'not checked',removed:0};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const {values:v}=parseArgs({options:{'verify-public':{type:'boolean'},'verify-private':{type:'string'},'repository':{type:'string'},'require-publication':{type:'boolean'},'require-cleanup-readiness':{type:'boolean'}}});
    need(Boolean(v['verify-public'])!==Boolean(v['verify-private']),'choose one mode');
    const repo=v.repository?resolve(v.repository):ROOT;
    if(v['verify-public']){need(!v['require-publication']&&!v['require-cleanup-readiness'],'public flags');console.log(canonical(verifyPublicRecovery(repo)));}
    else console.log(canonical(verifyPrivateRecovery(v['verify-private'],{repo,requirePublication:v['require-publication'],requireCleanupReadiness:v['require-cleanup-readiness']})));
  }catch{console.error('recovery verification failed: missing, invalid or changed evidence; no cleanup authorized');process.exitCode=1;}
}
