// Replay targeted gates while proving frozen source bytes and samples unchanged.
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { dirname,resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonical,sha256,readPrivate,safePath,seeded } from './extract.mjs';
import { json,verifySeal,writeJSON } from './library.mjs';
import { SUB_RULE,implementation,roster,evaluate,repair,resultFor,packetSelection,corpus,privacy } from './substitution.mjs';
import { countRequests } from './canonical-sections.mjs';
import { repairQueue,checkAttempt } from './structure-repairs.mjs';
import { evaluateE1 } from './experiment-gate.mjs';
import { verifyIndex,disjointIndexes } from './section-index.mjs';
import { selectCards,probeCitations } from './substitution-snapshot.mjs';
const helper=n=>fileURLToPath(new URL(n,import.meta.url));
const same=(a,b,why)=>{if(canonical(a)!==canonical(b))throw new Error(why);};
const demand=(value,why)=>{if(!value)throw new Error(why);};
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const integer=v=>Number.isSafeInteger(v)&&v>=0;
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&canonical(Object.keys(o).sort())===canonical(keys.sort());
export const verifierImplementation=()=>sha256(canonical(['substitution-verify.mjs','substitution-snapshot.mjs'].map(n=>[n,sha256(readFileSync(helper(n)))])));
export function seal(root) {
  const gates=json(root,'s2sub/e1.json');
  writeJSON(root,'s2sub/freeze.json',{version:SUB_RULE.version,implementation_sha256:implementation(),verifier_sha256:verifierImplementation(),
    predecessor_sha256:sha256(readPrivate(root,'r1/freeze.json')),
    ...Object.fromEntries(['input','gate','canonical','index','evidence','supplement'].map(n=>[n+'_freeze_sha256',sha256(readPrivate(root,`s2sub/${n}-freeze.json`))])),
    feasible:gates.passed,baseline_pending:true,card_snapshot_pending:true,suite_green:'pending'});
}
export function exportPublic(root) {
  const manifest=json(root,'s2sub/manifest.json'),e1=json(root,'s2sub/e1.json'),ledger=json(root,'s2sub/repairs.json');
  const rates=manifest.sources.map(s=>{
    const r=resultFor(root,s),b=e1.books.find(b=>b.source_id===s.source_id),probe=e1.probes.find(p=>p.source_id===s.source_id);
    return {source_id_hash:sha256(s.source_id),role:s.role,frozen:!!s.frozen,quota:b?.quota??null,need:b?.need??probe.need,
      heading:[r.heading.matched,r.heading.denominator],character:[r.character.represented,r.character.denominator],block_flags:r.block.failures.length,
      sections:r.sections.length,size_exceptions:r.size.exceptions,clean:r.clean.filter(c=>c.clean).length,
      gates:{heading:r.heading.passed,character:r.character.passed,block:r.block.passed,size:r.size.passed}};
  });
  return {schema_version:2,artifact:'canonical-s2-sub',version:SUB_RULE.version,rule_sha256:sha256(canonical(SUB_RULE)),
    freeze_sha256:sha256(readPrivate(root,'s2sub/freeze.json')),verdict:e1.passed?'experiment-feasible':'experiment-infeasible',
    baseline_pending:true,card_snapshot_pending:true,completion:'pending',rates,
    repairs:{previous:517,proposals:ledger.length,accepted:ledger.filter(p=>p.status==='accepted').length,unresolved:ledger.filter(p=>p.status==='unresolved').length,total:517+ledger.length,provider_calls:0},
    study_sections:rates.filter(r=>r.role==='study').reduce((n,r)=>n+r.sections,0),probe_sections:rates.filter(r=>r.role==='probe').reduce((n,r)=>n+r.sections,0),
    probe_citation_hits:json(root,'s2sub/map-audit.json').probe_citation_hits.length,spotcheck_sections:json(root,'s2sub/review/spotcheck.json').sections.length};
}
export function verifySubPublic(p) {
  demand(exact(p,['schema_version','artifact','version','rule_sha256','freeze_sha256','verdict','baseline_pending','card_snapshot_pending','completion','rates','repairs','study_sections','probe_sections','probe_citation_hits','spotcheck_sections']),'invalid substitution public shape');
  demand(p.schema_version===2&&p.artifact==='canonical-s2-sub'&&p.version===SUB_RULE.version&&hash(p.freeze_sha256)&&p.rule_sha256===sha256(canonical(SUB_RULE)),'invalid substitution pins');
  demand(p.completion==='pending'&&p.baseline_pending===true&&p.card_snapshot_pending===true,'unsupported completion claim');
  const r=p.repairs;
  demand(exact(r,['previous','proposals','accepted','unresolved','total','provider_calls'])&&Object.values(r).every(integer)&&r.previous===517&&r.proposals<=83&&r.accepted+r.unresolved===r.proposals&&r.total===517+r.proposals&&r.total<=600&&r.provider_calls===0,'invalid repair budget');
  demand(Array.isArray(p.rates)&&p.rates.length===12,'invalid source count');const ids=new Set();
  for(const s of p.rates) {
    demand(exact(s,['source_id_hash','role','frozen','quota','need','heading','character','block_flags','sections','size_exceptions','clean','gates'])&&hash(s.source_id_hash)&&!ids.has(s.source_id_hash),'invalid source fields');ids.add(s.source_id_hash);
    demand(['study','probe'].includes(s.role)&&typeof s.frozen==='boolean'&&[s.need,s.block_flags,s.sections,s.size_exceptions,s.clean].every(integer)&&s.clean<=s.sections&&s.size_exceptions<=s.sections,'invalid source arithmetic');
    demand(s.role==='study'?[5,6,7].includes(s.quota)&&s.need===s.quota*2:s.quota===null&&s.need===4&&!s.frozen,'invalid source quota');
    for(const pair of [s.heading,s.character])demand(Array.isArray(pair)&&pair.length===2&&pair.every(integer)&&pair[0]<=pair[1],'invalid coverage');
    demand(exact(s.gates,['heading','character','block','size'])&&Object.values(s.gates).every(x=>typeof x==='boolean'),'invalid gates');
    demand(s.gates.heading===(s.heading[1]>0&&s.heading[0]/s.heading[1]>=0.95)&&s.gates.block===(s.block_flags===0),'gate arithmetic');
    demand(!s.clean||s.character[0]===s.character[1]&&s.character[1]>0,'clean fidelity');
  }
  const books=p.rates.filter(r=>r.role==='study'),probes=p.rates.filter(r=>r.role==='probe');
  demand(books.length===10&&probes.length===2&&books.filter(b=>b.frozen).length===6,'substitution roster');
  same(books.map(b=>b.quota).sort(),[5,5,6,6,6,6,6,6,7,7],'quota multiset');
  demand(p.study_sections===books.reduce((n,b)=>n+b.sections,0)&&p.probe_sections===probes.reduce((n,b)=>n+b.sections,0)&&p.probe_citation_hits===0&&p.spotcheck_sections===10,'inventory totals');
  demand(p.verdict===([...books,...probes].every(r=>r.clean>=r.need)?'experiment-feasible':'experiment-infeasible'),'E1 verdict');
  return {verdict:'public-verified',private_evidence:'not checked',completion:'not established'};
}
export function verifySub(root,{checkpoint=false,feasibility=false,record=null}={}) {
  const freeze=json(root,'s2sub/freeze.json'),manifest=json(root,'s2sub/manifest.json'),rules=json(root,'s2sub/rules.json');
  demand(freeze.implementation_sha256===implementation()&&freeze.verifier_sha256===verifierImplementation(),'substitution implementation drift');
  demand(freeze.predecessor_sha256===sha256(readPrivate(root,'r1/freeze.json')),'R1 predecessor drift');
  same(rules.rule,SUB_RULE,'substitution rule drift');same(rules.pin,json(root,'g2/rules.json').tokenizer,'tokenizer drift');
  for(const phase of ['r1','s2sub'])for(const name of ['input','gate','canonical','index',...(phase==='s2sub'?['evidence','supplement']:[])]) {
    const path=`${phase}/${name}-freeze.json`,seal=json(root,path);verifySeal(root,seal.seal);
    demand(sha256(readPrivate(root,path))===(phase==='s2sub'?freeze:json(root,'r1/freeze.json'))[name+'_freeze_sha256'],'phase linkage drift');
    for(const file of [path,...seal.seal.files.map(r=>r[0])]) {
      const p=safePath(root,file);demand((lstatSync(p).mode&0o777)===0o600,'private file mode');
      for(let d=dirname(p);d.startsWith(resolve(root));d=dirname(d))demand((lstatSync(d).mode&0o777)===0o700,'private directory mode');
    }
  }
  const intake=json(root,'s2sub/intake.json');same(manifest.roster,roster(json(root,'r1/plan.json').roster,intake.filter(s=>s.role==='study')),'roster changed');
  const before=[];
  for(const s of manifest.sources.filter(s=>!s.frozen)) {
    const script=s.format==='markdown'?'markdown-input.py':'canonical-input.py';
    const args=['-I','-B',helper(script),...(s.format==='markdown'?[]:[safePath(root,s.original_path)])];
    const parsed=JSON.parse(execFileSync('python3',args,{encoding:'utf8',maxBuffer:256*1024*1024,
      input:s.format==='markdown'?JSON.stringify(s.files.map(f=>safePath(root,f.path))):undefined}));
    same(parsed,json(root,`s2sub/inputs/${s.source_id}/input.json`),'conversion replay drift');
    demand(parsed.original.original_sha256===s.original_sha256,'original hash drift');
    const counts=json(root,`s2sub/before/${s.source_id}-counts.json`),req=countRequests(parsed,s.source_id);
    demand(counts.length===req.texts.length&&counts.every(integer),'invalid token counts');
    const result=evaluate(parsed,s,req.bind(counts));same(result,json(root,`s2sub/before/${s.source_id}.json`),'initial gate drift');
    before.push({input:parsed,result});
  }
  const queue=repairQueue(before),plan=json(root,'s2sub/repair-queue.json');same(queue,plan.queue,'repair queue drift');same(plan.rule,SUB_RULE,'repair ceiling drift');
  const ledger=json(root,'s2sub/repairs.json'),replay=[],clean=[],results=[];
  demand(ledger.length===Math.min(queue.length,83),'repair queue count');
  same(json(root,'s2sub/repair-dispositions.json'),ledger.map(p=>({proposal:p.proposal,source_id:p.source_id,section_id:p.section_id,status:p.status,
    reason:p.status==='accepted'?'source-bound structural edit; unresolved flags retained':'no unique supported heading or complete literal boundary; source preserved'})),'repair disposition drift');
  const patches=json(root,'s2sub/review/patch-replay.json'),accepted=ledger.filter(p=>p.status==='accepted').length;
  demand(patches.accepted===accepted&&patches.applied_byte_exactly===accepted&&patches.proposals===ledger.length&&patches.new_proposals===0,'patch evidence counts');
  for(const s of manifest.sources) {
    const result=resultFor(root,s);results.push(result);
    if(s.frozen) {clean.push(...json(root,'r1/clean-sections.json').filter(c=>c.source_id===s.source_id));continue;}
    const input=before.find(p=>p.result.source_id===s.source_id).input,replacements=new Map();
    for(const entry of queue.filter(q=>q.source_id===s.source_id)) {
      if(replay.length>=83)break;checkAttempt(queue,replay,entry);
      const {proposal:p}=repair(input,entry);
      const expected={source_id:s.source_id,section_id:entry.section_id,proposal:518+replay.length,attempt:1,status:p.diff?'accepted':'unresolved',
        model:'Codex/current-session',effort:null,tokens:null,reported_usd:null,provider_calls:0,
        prompt_sha256:sha256(canonical({rule:SUB_RULE,entry,input_sha256:sha256(canonical(input.units.slice(entry.start,entry.end)))})),...p};
      same(expected,ledger[replay.length],'repair diff/content replay drift');replay.push(expected);replacements.set(entry.start,{end:entry.end,units:p.after});
    }
    const after=structuredClone(input);after.units=[];
    for(let i=0;i<input.units.length;) {const p=replacements.get(i);if(p){after.units.push(...p.units);i=p.end;}else after.units.push(input.units[i++]);}
    const old=new Map(input.heading.headings.map(h=>[h.id,h]));
    after.heading.headings=after.units.filter(u=>u.type==='heading').map((u,position)=>old.has(u.heading_id)?{...old.get(u.heading_id),position}:
      {id:u.heading_id,chapter_id:u.chapter_id,position,title:u.title,locator:u.locator,evidence_sha256:u.evidence_sha256});
    same(after,json(root,`s2sub/results/${s.source_id}-input.json`),'repaired input drift');
    const counts=json(root,`s2sub/results/${s.source_id}-counts.json`),req=countRequests(after,s.source_id);
    demand(counts.length===req.texts.length&&counts.every(integer),'repaired counts drift');
    same(evaluate(after,s,req.bind(counts)),result,'final gates drift');clean.push(...result.clean.map(c=>({...c,role:s.role})));
  }
  same(clean,json(root,'s2sub/clean-sections.json'),'eligibility drift');const e1=evaluateE1(manifest.roster,clean);same(e1,json(root,'s2sub/e1.json'),'E1 drift');
  demand(freeze.feasible===e1.passed,'E1 seal drift');
  const inventory=json(root,'s2sub/section-inventory.json');demand(inventory.length===clean.length,'canonical count');
  same(inventory.map(({file,file_sha256,...r})=>r),clean,'canonical eligibility changed');
  for(const s of manifest.sources.filter(s=>s.frozen))same(inventory.filter(r=>r.source_id===s.source_id),json(root,'r1/section-inventory.json').filter(r=>r.source_id===s.source_id),'frozen book rewritten');
  for(const row of inventory) {
    demand(sha256(readPrivate(root,row.file))===row.file_sha256,'canonical byte drift');
    const section=results.find(r=>r.source_id===row.source_id).sections.find(s=>s.section_id===row.section_id);
    demand(readPrivate(root,row.file).toString().endsWith('\n\n'+section.payload+'\n'),'canonical payload drift');
  }
  same(json(root,'s2sub/id-registry.json'),results.flatMap(r=>r.sections.flatMap(s=>s.aliases.map(a=>({...a,section_id:s.section_id,source_id:r.source_id})))),'ID registry drift');
  for(const s of manifest.sources.filter(s=>!s.frozen)) {
    const packet=json(root,`s2sub/review/${s.source_id}-spotcheck.json`),result=results.find(r=>r.source_id===s.source_id);
    same(packet.sections.map(r=>r.section_id),seeded(result.sections,manifest.study_id,'source-spotcheck',r=>r.section_id).slice(0,10).map(r=>r.section_id),'source sample drift');
    demand(packet.supervisor_review==='pending','unsigned review claimed');
  }
  const packet=json(root,'s2sub/review/spotcheck.json');
  same(packet.sections.map(s=>s.section_id),packetSelection(manifest.sources,results,manifest.study_id).map(s=>s.section_id),'targeted packet drift');
  demand(packet.supervisor_review==='pending','targeted review unsigned');
  const indexes=['study','probe'].map(role=>{const index=json(root,`s2sub/${role==='study'?'section-index':'probe-index'}/index.json`);verifyIndex(index,corpus(root,role));same(index.pin,rules.pin,'index pin drift');return index;});disjointIndexes(...indexes);
  const audits=manifest.sources.map(s=>json(root,`s2sub/audits/${s.source_id}.json`));
  for(const [i,a] of audits.entries()) {
    const source=manifest.sources[i];demand(a.source_id===source.source_id&&a.evidence.original_sha256===source.original_sha256,'audit original drift');
    if(a.evidence.kind==='extracted-text') {
      const text=json(root,`${source.frozen?'g2':'s2sub'}/inputs/${source.source_id}/input.json`).extracted;
      const compact=s=>s.replace(/\s/gu,'');demand(compact(text).includes(compact(a.evidence.text)),'date evidence absent from original extraction');
    }else if(a.evidence.kind==='archive-member') {
      const text=execFileSync('python3',['-I','-c','import sys,zipfile; sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read(sys.argv[2]))',safePath(root,source.original_path),a.evidence.member],{encoding:'utf8'});
      demand(text===a.evidence.text,'package date evidence drift');
    }else if(a.evidence.kind==='file-mtime') {same(a.evidence.files,source.files,'as-of evidence drift');same(a.evidence.as_of_utc,source.as_of,'as-of dates drift');}
    else throw new Error('unknown audit evidence');
    if(source.role==='study') {const cohort=manifest.roster.find(s=>s.source_id===source.source_id).cohort,year=Number(a.publication_date?.slice(0,4));demand(a.edition&&(cohort==='recent'?[2025,2026].includes(year):year>0&&year<2022),'audited era mismatch');}
  }
  const entries=json(root,'s2sub/map-input/index.json'),mapAudit=json(root,'s2sub/map-audit.json');
  demand(mapAudit.live_index_sha256===sha256(readPrivate(root,'s2sub/map-input/index.json')),'map evidence drift');
  same(selectCards(entries,manifest.sources.filter(s=>s.role==='study').map(s=>({...s,book:audits.find(a=>a.source_id===s.source_id).book}))).assignments,mapAudit.assignments,'map source presence drift');
  same(probeCitations(entries,manifest.sources.filter(s=>s.role==='probe')),mapAudit.probe_citation_hits,'probe audit drift');demand(!mapAudit.probe_citation_hits.length,'probe contamination');
  const exported=exportPublic(root);verifySubPublic(exported);if(record)same(record,exported,'public/private mismatch');
  demand(privacy(root,[canonical(exported)]).passed,'public source leak');
  if(feasibility)demand(e1.passed,'E1 failed: consolidated route required');
  if(!checkpoint&&!feasibility)throw new Error('S1 incomplete: E1, unfiltered card snapshot, baseline and CI pending');
  return {verdict:feasibility?'experiment-feasibility-verified':'checkpoint-verified-not-complete',feasible:e1.passed,
    frozen_sources:6,new_sources:6,proposals:ledger.length,total_proposals:517+ledger.length,
    study_sections:exported.study_sections,probe_sections:exported.probe_sections,probe_citations:0};
}
