import { execFileSync } from 'node:child_process';
import { lstatSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonical, readPrivate, safePath, sha256, seeded } from './extract.mjs';
import { json, rows, verifySeal } from './library.mjs';
import { countRequests } from './canonical-sections.mjs';
import { R1_RULE, repairQueue } from './structure-repairs.mjs';
import { E1_RULE, evaluateE1 } from './experiment-gate.mjs';
import { patchedInput, r1Implementation, repairSource, evaluateR1, r1Corpus } from './r1-pipeline.mjs';
import { disjointIndexes, verifyIndex } from './section-index.mjs';
const same=(a,b,why)=>{if(canonical(a)!==canonical(b))throw new Error(why);};
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&canonical(Object.keys(o).sort())===canonical(keys.sort());
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const hash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
export function r1Public(root) {
  const e1=json(root,'r1/e1.json'),count=json(root,'r1/repair-counts.json'),inventory=json(root,'r1/section-inventory.json');
  return {schema_version:2,artifact:'canonical-r1-e1',version:'R1/E1',freeze_sha256:sha256(readPrivate(root,'r1/freeze.json')),
    rule_sha256:sha256(canonical({repair:R1_RULE,experiment:E1_RULE})),verdict:e1.passed?'experiment-feasible':'experiment-infeasible',completion:'pending',
    repairs:{proposals:count.proposals,accepted:count.accepted,unresolved:count.unresolved,retries:count.retries,unattempted:count.unattempted.length,provider_calls:count.provider_calls,reported_usd:null},
    study_sections:inventory.filter(r=>r.role==='study').length,probe_sections:inventory.filter(r=>r.role==='probe').length,
    rates:json(root,'g2/manifest.json').sources.map(s=>{
      const before=json(root,`g2/results/${s.source_id}.json`),after=json(root,`r1/results/${s.source_id}.json`),book=e1.books.find(b=>b.source_id===s.source_id);
      return {source_id_hash:sha256(s.source_id),role:s.role,active_study:!!book,quota:book?.quota??null,need:book?.need??null,
        before:{heading:[before.heading.matched,before.heading.denominator],block_flags:before.block.failures.length},
        after:{heading:[after.heading.matched,after.heading.denominator],block_flags:after.block.failures.length,
          character:[after.character.represented,after.character.denominator],size_exceptions:after.size.exceptions,
          sections:after.sections.length,clean:after.clean.filter(c=>c.clean).length}};
    })};
}
export function verifyR1Public(p) {
  if(!exact(p,['schema_version','artifact','version','freeze_sha256','rule_sha256','verdict','completion','repairs','study_sections','probe_sections','rates'])||
    p.schema_version!==2||p.artifact!=='canonical-r1-e1'||p.version!=='R1/E1'||!hash(p.freeze_sha256)||
    p.rule_sha256!==sha256(canonical({repair:R1_RULE,experiment:E1_RULE}))||p.completion!=='pending'||
    !['experiment-feasible','experiment-infeasible'].includes(p.verdict)||!integer(p.study_sections)||!integer(p.probe_sections)||!Array.isArray(p.rates))throw new Error('invalid R1 public shape');
  const n=p.repairs;
  if(!exact(n,['proposals','accepted','unresolved','retries','unattempted','provider_calls','reported_usd'])||
    ![n.proposals,n.accepted,n.unresolved,n.retries,n.unattempted,n.provider_calls].every(integer)||n.proposals>600||
    n.accepted+n.unresolved!==n.proposals||n.retries!==0||n.provider_calls!==0||n.reported_usd!==null)throw new Error('invalid proposal counts');
  const ids=new Set();
  for(const r of p.rates) {
    if(!exact(r,['source_id_hash','role','active_study','quota','need','before','after'])||!hash(r.source_id_hash)||ids.has(r.source_id_hash)||
      !['study','reserve','probe','probe-fallback'].includes(r.role)||typeof r.active_study!=='boolean'||
      r.active_study&&(![5,6,7].includes(r.quota)||r.need!==2*r.quota)||!r.active_study&&(r.quota!==null||r.need!==null))throw new Error('invalid source counts');
    ids.add(r.source_id_hash);
    if(!exact(r.before,['heading','block_flags'])||!exact(r.after,['heading','block_flags','character','size_exceptions','sections','clean']))throw new Error('invalid source fields');
    for(const x of [r.before,r.after])if(!Array.isArray(x.heading)||x.heading.length!==2||!x.heading.every(integer)||x.heading[0]>x.heading[1]||!integer(x.block_flags))throw new Error('invalid heading/block arithmetic');
    const a=r.after;
    if(!Array.isArray(a.character)||a.character.length!==2||!a.character.every(integer)||a.character[0]>a.character[1]||
      ![a.size_exceptions,a.sections,a.clean].every(integer)||a.size_exceptions>a.sections||a.clean>a.sections||
      a.clean>0&&(!a.character[1]||a.character[0]!==a.character[1]))throw new Error('invalid clean/character arithmetic');
    if(r.before.heading[1]!==a.heading[1])throw new Error('heading denominator changed');
  }
  const books=p.rates.filter(r=>r.active_study),probes=p.rates.filter(r=>r.role.startsWith('probe'));
  if(books.length!==10||books.some(r=>!['study','reserve'].includes(r.role))||probes.length<3||probes.length>4||
    p.rates.filter(r=>r.role==='study').length!==10||p.rates.filter(r=>r.role==='reserve').length!==1||
    canonical(books.map(b=>b.quota).sort())!==canonical([6,6,6,6,6,5,5,7,7,6].sort())||
    p.study_sections!==books.reduce((n,r)=>n+r.after.sections,0)||p.probe_sections!==probes.reduce((n,r)=>n+r.after.sections,0))throw new Error('invalid R1 roster/index counts');
  const feasible=books.every(r=>r.after.clean>=r.need)&&probes.filter(r=>r.after.clean>=4).length>=2;
  if(p.verdict!==(feasible?'experiment-feasible':'experiment-infeasible'))throw new Error('invalid E1 verdict');
  return {verdict:'public-verified',private_evidence:'not checked',completion:'not established'};
}
export function verifyR1(root,{checkpoint=false,feasibility=false,record=null}={}) {
  const f=json(root,'r1/freeze.json');
  if(f.implementation_sha256!==r1Implementation()||f.predecessor_sha256!==sha256(readPrivate(root,'g2/freeze.json')))throw new Error('R1 implementation/predecessor drift');
  for(const phase of ['g2','r1'])for(const name of ['input','gate','canonical','index']) {
    const path=`${phase}/${name}-freeze.json`,value=json(root,path);verifySeal(root,value.seal);
    const final=phase==='r1'?f:json(root,'g2/freeze.json');
    if(sha256(readPrivate(root,path))!==final[name+'_freeze_sha256'])throw new Error('freeze linkage drift');
    if(phase==='r1'&&name!=='input') {
      const predecessor={gate:'input',canonical:'gate',index:'canonical'}[name];
      if(value[predecessor+'_freeze_sha256']!==f[predecessor+'_freeze_sha256'])throw new Error('dependent freeze drift');
    }
    for(const file of [path,...value.seal.files.map(r=>r[0])]) {
      const p=safePath(root,file);if((lstatSync(p).mode&0o777)!==0o600)throw new Error('private file mode');
      for(let d=dirname(p);d.startsWith(resolve(root));d=dirname(d))if((lstatSync(d).mode&0o777)!==0o700)throw new Error('private directory mode');
    }
  }
  const plan=json(root,'r1/plan.json'),manifest=json(root,'g2/manifest.json'),ledger=[],clean=[],results=[];
  same(plan.rule,R1_RULE,'repair rule drift');same(plan.experiment,E1_RULE,'E1 rule drift');
  if(plan.predecessor_sha256!==f.predecessor_sha256||plan.queue_sha256!==sha256(readPrivate(root,'g2/repair-queue.json')))throw new Error('queue predecessor drift');
  same(plan.roster.map(r=>r.source_id),json(root,'g2/disposition.json').study,'active roster drift');
  same(plan.queue,repairQueue(manifest.sources.map(s=>({input:patchedInput(root,s).input,result:json(root,`g2/results/${s.source_id}.json`)}))),'frozen queue drift');
  for(const source of manifest.sources) {
    if(sha256(readPrivate(root,`g2/inputs/${source.source_id}/original.${source.format}`))!==source.original_sha256)throw new Error('original drift');
    const layout=source.format==='pdf'?JSON.parse(execFileSync('python3',['-I','-B',fileURLToPath(new URL('./repair-layout.py',import.meta.url)),safePath(root,`g2/inputs/${source.source_id}/structure.xml`)],{encoding:'utf8',maxBuffer:64*1024*1024})):{};
    same(layout,json(root,`r1/layout/${source.source_id}.json`),'layout replay drift');
    const repaired=repairSource(root,source,ledger,plan.queue),request=countRequests(repaired.input,source.source_id),counts=json(root,`r1/results/${source.source_id}-counts.json`);
    if(counts.length!==request.texts.length||!counts.every(integer))throw new Error('invalid R1 token counts');
    same(repaired.input,json(root,`r1/results/${source.source_id}-input.json`),'repair input replay drift');
    const result=evaluateR1(repaired.input,source,request.bind(counts),repaired.patches);results.push(result);
    same(result,json(root,`r1/results/${source.source_id}.json`),'all-gate replay drift');
    clean.push(...result.clean.map(c=>({...c,role:source.role.startsWith('probe')?'probe':plan.roster.some(r=>r.source_id===source.source_id)?'study':'inactive'})));
  }
  same(ledger,rows(root,'repairs/structure-repairs.jsonl'),'repair diff/prompt/count replay drift');
  const replay=json(root,'r1/input-freeze.json').serialization_replay;
  if(replay) {
    if(replay.version!=='R1/unified-diff-format/1'||replay.no_new_proposals!==true||
      sha256(readPrivate(root,'r1-format0/input-freeze.json'))!==replay.previous_input_freeze_sha256||
      sha256(readPrivate(root,'r1-format0/gate-freeze.json'))!==replay.previous_gate_freeze_sha256||
      sha256(readPrivate(root,'repairs/structure-repairs-format0.jsonl'))!==replay.previous_ledger_sha256)throw new Error('diff format lineage drift');
    for(const phase of ['input','gate'])for(const [path,length,hash] of json(root,`r1-format0/${phase}-freeze.json`).seal.files) {
      const archived=path==='repairs/structure-repairs.jsonl'?'repairs/structure-repairs-format0.jsonl':path.replace(/^r1\//,'r1-format0/');
      const bytes=readPrivate(root,archived);if(bytes.length!==length||sha256(bytes)!==hash)throw new Error('archived repair evidence drift');
    }
    const previous=rows(root,'repairs/structure-repairs-format0.jsonl');
    same(previous.map(({diff,...r})=>r),ledger.map(({diff,...r})=>r),'serialization replay changed proposal decisions');
    same(json(root,'r1-format0/plan.json'),plan,'serialization replay changed frozen plan');
    for(const r of results)same(json(root,`r1-format0/results/${r.source_id}.json`),r,'serialization replay changed source result');
  }
  const count={proposals:ledger.length,accepted:ledger.filter(p=>p.status==='accepted').length,unresolved:ledger.filter(p=>p.status==='unresolved').length,
    retries:0,provider_calls:0,reported_usd:null,unattempted:plan.queue.filter(q=>!ledger.some(p=>p.section_id===q.section_id)).map(q=>({section_id:q.section_id,reason:'R1 ceiling reached'}))};
  same(count,json(root,'r1/repair-counts.json'),'proposal budget drift');same(clean,json(root,'r1/clean-sections.json'),'clean inventory drift');
  const e1=evaluateE1(plan.roster,clean);same(e1,json(root,'r1/e1.json'),'E1 replay drift');if(f.feasibility!==e1.passed)throw new Error('feasibility seal drift');
  const inventory=json(root,'r1/section-inventory.json');
  if(inventory.length!==clean.length||new Set(inventory.map(r=>r.section_id)).size!==inventory.length)throw new Error('canonical membership drift');
  for(const [i,row] of inventory.entries()) {
    const {file,file_sha256,...eligibility}=row;same(eligibility,clean[i],'canonical eligibility drift');
    if(file!==`r1/canonical/${row.section_id}.md`||sha256(readPrivate(root,file))!==file_sha256)throw new Error('canonical hash drift');
    const section=results.find(r=>r.source_id===row.source_id).sections.find(s=>s.section_id===row.section_id);
    if(!readPrivate(root,file).toString().endsWith('\n\n'+section.payload+'\n'))throw new Error('canonical body drift');
  }
  same(results.flatMap(r=>r.sections.flatMap(s=>s.aliases.map(a=>({...a,section_id:s.section_id,source_id:r.source_id})))),json(root,'r1/id-registry.json'),'registry drift');
  for(const r of results) {
    const packet=json(root,`r1/review/${r.source_id}-spotcheck.json`),sample=seeded(r.sections,manifest.study_id,'source-spotcheck',s=>s.section_id).slice(0,10);
    same(packet.sections.map(s=>s.section_id),sample.map(s=>s.section_id),'source packet drift');
    if(packet.supervisor_review!=='pending'||packet.shortfall!==Math.max(0,10-sample.length))throw new Error('source packet review drift');
  }
  const indexes=['study','probe'].map(role=>{
    const index=json(root,`r1/${role==='study'?'section-index':'probe-index'}/index.json`);verifyIndex(index,r1Corpus(root,role));
    same(index.pin,json(root,'g2/rules.json').tokenizer,'index pin drift');return index;
  });disjointIndexes(...indexes);
  const exported=r1Public(root);verifyR1Public(exported);if(record)same(exported,record,'public/private mismatch');
  if(feasibility&&!e1.passed)throw new Error('E1 clean-section quotas failed; consolidated route required');
  if(!checkpoint&&!feasibility)throw new Error('S1 complete evidence pending: baseline, source audits, card snapshot and CI');
  return {verdict:feasibility?'experiment-feasibility-verified':'checkpoint-verified-not-complete',sources:results.length,proposals:ledger.length,
    accepted:count.accepted,feasible:e1.passed,study_sections:exported.study_sections,probe_sections:exported.probe_sections,
    clean_study:clean.filter(c=>c.role==='study'&&c.clean).length,clean_probe:clean.filter(c=>c.role==='probe'&&c.clean).length};
}
