// Strict local completion with a separately named baseline exception; never CI evidence.
import { execFileSync } from 'node:child_process';
import { lstatSync } from 'node:fs';
import { dirname,resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonical,sha256,readPrivate,safePath,seeded } from './extract.mjs';
import { json,verifySeal } from './library.mjs';
import { countRequests } from './canonical-sections.mjs';
import { evaluateE1 } from './experiment-gate.mjs';
import { evaluate } from './substitution.mjs';
import { verifySub } from './substitution-verify.mjs';
import { selectCards,probeCitations } from './substitution-snapshot.mjs';
import { verifyIndex,disjointIndexes } from './section-index.mjs';
import { mapHash,validationRecord } from '../../../ops/design_map.mjs';
import { FINAL_RULE,same,demand,replaceOne,assertReplacement,assertLocatedHeadings,resultOf,packet,corpus,vectorSubset,implementation,finalPrivacy } from './final-substitution.mjs';
const integer=v=>Number.isSafeInteger(v)&&v>=0;
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&canonical(Object.keys(o).sort())===canonical(keys.sort());
export function verifySnapshotValidation(record,hash,entries) {
  demand(typeof record.validated_at==='string'&&Number.isFinite(Date.parse(record.validated_at)),'validation timestamp');
  same(record,{...validationRecord(hash,entries),validated_at:record.validated_at},'snapshot validation');
}
export function completionGate({feasible,snapshot,baselinePending,allowPendingBaseline=false}) {
  demand(feasible&&snapshot,'incomplete local evidence');
  demand(!baselinePending||allowPendingBaseline,'PR #1000 baseline export pending');
  return {verdict:baselinePending?'local-complete-baseline-pending':'private-verified',baseline_pending:baselinePending,suite_green:'pending'};
}
export function exportFinal(root) {
  const m=json(root,'final-sub/manifest.json'),e1=json(root,'final-sub/e1.json');
  const rates=m.sources.map(s=>{const r=resultOf(root,s),g=[...e1.books,...e1.probes].find(b=>b.source_id===s.source_id);
    return {source_id_hash:sha256(s.source_id),role:s.role,quota:g.quota??null,need:g.need,clean:g.clean,sections:r.sections.length,
      heading:[r.heading.matched,r.heading.denominator],character:[r.character.represented,r.character.denominator],block_flags:r.block.failures.length,size_exceptions:r.size.exceptions};});
  return {schema_version:2,artifact:'canonical-final-substitution',version:FINAL_RULE.version,freeze_sha256:sha256(readPrivate(root,'final-sub/completion-freeze.json')),
    verdict:e1.passed?'experiment-feasible':'experiment-infeasible',baseline_pending:true,card_snapshot_pending:false,suite_green:'pending',
    retained_books:9,retained_probes:2,new_proposals:0,total_proposals:600,rates,
    cards:json(root,'final-sub/map/index.json').length,probe_citation_hits:json(root,'final-sub/map-audit.json').probe_citation_hits.length,
    study_index_sha256:json(root,'final-sub/section-index/index.json').sha256,probe_index_sha256:json(root,'final-sub/probe-index/index.json').sha256,
    snapshot_sha256:json(root,'final-sub/snapshot-freeze.json').seal.sha256,handoff_sha256:sha256(readPrivate(root,'final-sub/handoff.json')),
    spotcheck_added:json(root,'final-sub/review/source-spotcheck.json').sections.length};
}
export function verifyFinalPublic(p) {
  demand(exact(p,['schema_version','artifact','version','freeze_sha256','verdict','baseline_pending','card_snapshot_pending','suite_green','retained_books','retained_probes','new_proposals','total_proposals','rates','cards','probe_citation_hits','study_index_sha256','probe_index_sha256','snapshot_sha256','handoff_sha256','spotcheck_added']),'public fields');
  demand(p.schema_version===2&&p.artifact==='canonical-final-substitution'&&p.version===FINAL_RULE.version,'public version');
  for(const k of ['freeze_sha256','study_index_sha256','probe_index_sha256','snapshot_sha256','handoff_sha256'])demand(hash(p[k]),'public hash');
  demand(p.baseline_pending===true&&p.card_snapshot_pending===false&&p.suite_green==='pending','unsupported completion claim');
  demand(p.retained_books===9&&p.retained_probes===2&&p.new_proposals===0&&p.total_proposals===600,'frozen budget');
  demand(integer(p.cards)&&p.cards>0&&p.probe_citation_hits===0&&p.spotcheck_added===10,'snapshot or packet counts');
  demand(Array.isArray(p.rates)&&p.rates.length===12&&new Set(p.rates.map(r=>r.source_id_hash)).size===12,'source roster');
  for(const r of p.rates) {
    demand(exact(r,['source_id_hash','role','quota','need','clean','sections','heading','character','block_flags','size_exceptions'])&&hash(r.source_id_hash),'source fields');
    demand(['study','probe'].includes(r.role)&&[r.need,r.clean,r.sections,r.block_flags,r.size_exceptions].every(integer)&&r.clean<=r.sections&&r.size_exceptions<=r.sections,'source counts');
    demand(r.role==='study'?[5,6,7].includes(r.quota)&&r.need===2*r.quota:r.quota===null&&r.need===4,'source quota');
    for(const pair of [r.heading,r.character])demand(Array.isArray(pair)&&pair.length===2&&pair.every(integer)&&pair[0]<=pair[1],'coverage counts');
    demand(r.character[0]===r.character[1]&&r.character[1]>0,'fidelity');
  }
  const books=p.rates.filter(r=>r.role==='study');demand(books.length===10,'book count');
  same(books.map(b=>b.quota).sort(),[5,5,6,6,6,6,6,6,7,7],'quota distribution');
  demand(p.verdict===(p.rates.every(r=>r.clean>=r.need)?'experiment-feasible':'experiment-infeasible'),'E1 arithmetic');
  return {verdict:'public-verified',private_evidence:'not checked',baseline_pending:true,suite_green:'pending'};
}
export function verifyFinal(root,{checkpoint=false,feasibility=false,allowPendingBaseline=false,record=null}={}) {
  // Earlier failed-source evidence stays verifiable, but is not the active E1 roster.
  verifySub(root,{checkpoint:true});
  const freeze=json(root,'final-sub/completion-freeze.json'),m=json(root,'final-sub/manifest.json'),source=json(root,'final-sub/source.json'),rules=json(root,'final-sub/rules.json');
  demand(freeze.preliminary_freeze_sha256===sha256(readPrivate(root,'final-sub/freeze.json')),'preliminary seal drift');
  demand(freeze.version===FINAL_RULE.version&&freeze.implementation_sha256===implementation(),'implementation drift');
  demand(freeze.predecessor_sha256===sha256(readPrivate(root,'s2sub/freeze.json'))&&rules.predecessor_sha256===freeze.predecessor_sha256,'predecessor drift');
  same(rules.rule,FINAL_RULE,'rule drift');same(rules.pin,json(root,'s2sub/rules.json').pin,'pin drift');
  for(const phase of ['input','canonical','index','snapshot']) {
    const path=`final-sub/${phase}-freeze.json`,seal=json(root,path);demand(freeze.phases[phase]===sha256(readPrivate(root,path)),'phase drift');verifySeal(root,seal.seal);
    for(const f of [path,...seal.seal.files.map(r=>r[0])]) {
      const p=safePath(root,f);demand((lstatSync(p).mode&0o777)===0o600,'file mode');
      for(let d=dirname(p);d.startsWith(resolve(root));d=dirname(d))demand((lstatSync(d).mode&0o777)===0o700,'directory mode');
    }
  }
  const previous=json(root,'s2sub/manifest.json');
  same(m.roster,replaceOne(previous.roster,source),'roster drift');
  same(m.sources,previous.sources.map(s=>s.source_id===source.replaces?source:s),'frozen metadata drift');
  demand(m.sources.filter(s=>s.final_replacement).length===1&&source.role==='study'&&source.format==='epub','replacement scope');
  const parsed=JSON.parse(execFileSync('python3',['-I','-B',fileURLToPath(new URL('./canonical-input.py',import.meta.url)),safePath(root,source.original_path)],{encoding:'utf8',maxBuffer:256*1024*1024}));
  same(parsed,json(root,'final-sub/input.json'),'conversion drift');demand(parsed.original.original_sha256===source.original_sha256,'original drift');
  const counts=json(root,'final-sub/counts.json'),req=countRequests(parsed,source.source_id);demand(counts.length===req.texts.length&&counts.every(integer),'token counts');
  const result=evaluate(parsed,source,req.bind(counts));same(result,json(root,'final-sub/result.json'),'gate replay');assertLocatedHeadings(parsed,result);
  const clean=m.sources.flatMap(s=>s.final_replacement?result.clean.map(c=>({...c,role:'study'})):json(root,'s2sub/clean-sections.json').filter(c=>c.source_id===s.source_id));
  same(clean,json(root,'final-sub/clean-sections.json'),'clean lists changed');
  const e1=evaluateE1(m.roster,clean);same(e1,json(root,'final-sub/e1.json'),'E1 replay');assertReplacement(result,e1,source);
  demand(freeze.feasible===e1.passed&&freeze.baseline_pending===true&&freeze.suite_green==='pending','unsupported freeze verdict');
  const inventory=json(root,'final-sub/section-inventory.json');same(inventory.map(({file,file_sha256,...r})=>r),clean,'canonical eligibility');
  for(const s of m.sources.filter(s=>!s.final_replacement))same(inventory.filter(r=>r.source_id===s.source_id),json(root,'s2sub/section-inventory.json').filter(r=>r.source_id===s.source_id),'frozen inventory drift');
  for(const row of inventory) {
    const s=m.sources.find(s=>s.source_id===row.source_id),section=resultOf(root,s).sections.find(s=>s.section_id===row.section_id),bytes=readPrivate(root,row.file);
    demand(sha256(bytes)===row.file_sha256&&bytes.toString().endsWith('\n\n'+section.payload+'\n'),'canonical bytes');
  }
  same(json(root,'final-sub/id-registry.json'),m.sources.flatMap(s=>resultOf(root,s).sections.flatMap(r=>r.aliases.map(a=>({...a,source_id:s.source_id,section_id:r.section_id})))),'registry replay');
  const sample=seeded(result.sections,m.study_id,'source-spotcheck',s=>s.section_id).slice(0,10),expectedPacket=packet(root,sample,inventory);
  same(json(root,'final-sub/review/source-spotcheck.json'),expectedPacket,'packet replay');
  const extended=json(root,'final-sub/review/spotcheck.json');
  same(extended,{predecessor:'s2sub/review/spotcheck.json',predecessor_sha256:sha256(readPrivate(root,'s2sub/review/spotcheck.json')),...expectedPacket,
    retained_packets:m.sources.filter(s=>!s.final_replacement).map(s=>`${s.frozen?'r1':'s2sub'}/review/${s.source_id}-spotcheck.json`)},'extended packet drift');
  for(const path of extended.retained_packets)demand(json(root,path).sections.length===10,'retained packet missing');
  const audit=json(root,'final-sub/audit.json'),compact=s=>s.replace(/\s/gu,'');
  demand(audit.source_id===source.source_id&&audit.evidence.original_sha256===source.original_sha256&&parsed.extracted.includes(audit.evidence.text),'date evidence absent');
  demand(parsed.units.some(u=>canonical(u.locator)===canonical(audit.evidence.locator)&&compact(u.raw).includes(compact(audit.evidence.text))),'date locator mismatch');
  same([audit.publication_date,audit.edition,audit.era,audit.book],[source.publication_date,source.edition,source.era,source.book],'date audit drift');
  demand(/^202[56]/.test(audit.publication_date)&&audit.edition&&audit.audited_at,'date cohort');
  demand(new Set(m.sources.filter(s=>s.role==='study').flatMap(s=>s.domains)).size>=4,'domain spread');
  const study=json(root,'final-sub/section-index/index.json'),probe=json(root,'final-sub/probe-index/index.json');
  verifyIndex(study,corpus(root,'study'));verifyIndex(probe,corpus(root,'probe'));same(study.pin,rules.pin,'study pin');same(probe.pin,rules.pin,'probe pin');disjointIndexes(study,probe);
  demand(readPrivate(root,'final-sub/probe-index/index.json').equals(readPrivate(root,'s2sub/probe-index/index.json')),'probe index rewritten');
  const entries=json(root,'final-sub/map-input/index.json'),sources=m.sources.filter(s=>s.role==='study').map(s=>({...s,book:s.final_replacement?s.book:json(root,`s2sub/audits/${s.source_id}.json`).book}));
  same(entries,json(root,'s2sub/map-input/index.json'),'map input changed');
  const selected=selectCards(entries,sources),mapAudit=json(root,'final-sub/map-audit.json');
  same(selected.entries,json(root,'final-sub/map/index.json'),'card filter drift');same(selected.assignments,mapAudit.assignments,'source card assignment');
  same(probeCitations(entries,m.sources.filter(s=>s.role==='probe')),mapAudit.probe_citation_hits,'probe citation audit');demand(!mapAudit.probe_citation_hits.length,'probe citations');
  demand(mapAudit.live_index_sha256===sha256(readPrivate(root,'final-sub/map-input/index.json'))&&mapAudit.external_fetches===0,'map audit binding');
  same(mapAudit.multi_source,selected.entries.filter(e=>new Set((e.citations??[]).map(c=>c.book)).size>1).map(e=>e.code),'multi-source audit');
  same(mapAudit.outside_source,selected.entries.flatMap(e=>(e.citations??[]).filter(c=>!sources.some(s=>s.book===c.book)).map(c=>({code:e.code,citation:c}))),'outside-source audit');
  const before=json(root,'final-sub/map-input/index-embeddings.json'),after=json(root,'final-sub/map/index-embeddings.json'),vectors=readPrivate(root,'final-sub/map/index-vectors.f32');
  demand(vectors.equals(vectorSubset(selected.entries,before,readPrivate(root,'final-sub/map-input/index-vectors.f32'))),'vector bytes changed');
  const cards=selected.entries.map(e=>{const bytes=readPrivate(root,`final-sub/map/${e.path}`);demand(bytes.equals(readPrivate(root,`final-sub/map-input/${e.path}`)),'card bytes changed');return {path:e.path,bytes};}).sort((a,b)=>a.path<b.path?-1:1);
  const mapDigest=mapHash(cards);same(after,{...before,hash:mapDigest,codes:selected.entries.map(e=>e.code),byte_length:vectors.length,checksum:sha256(vectors)},'snapshot metadata');
  verifySnapshotValidation(json(root,'final-sub/map/index-validation.json'),mapDigest,selected.entries);
  const h=json(root,'final-sub/handoff.json');demand(freeze.handoff_sha256===sha256(readPrivate(root,'final-sub/handoff.json')),'handoff seal');
  same(h.books,e1.books,'handoff quotas');same(h.probes,e1.probes,'handoff probes');same(h.roster,m.roster,'handoff roster');
  for(const [field,index] of [['study_index',study],['probe_index',probe]])demand(h[field].sha256===index.sha256&&h[field].file_sha256===sha256(readPrivate(root,h[field].path)),'handoff index hash');
  demand(h.snapshot.sha256===json(root,'final-sub/snapshot-freeze.json').seal.sha256&&h.snapshot.freeze_sha256===sha256(readPrivate(root,'final-sub/snapshot-freeze.json')),'handoff snapshot');
  same(h.source_packets,extended.retained_packets.concat('final-sub/review/source-spotcheck.json'),'handoff packets');
  same(h.audits,m.sources.map(s=>s.final_replacement?'final-sub/audit.json':`s2sub/audits/${s.source_id}.json`),'handoff audits');
  demand(h.clean_sections==='final-sub/clean-sections.json'&&h.canonical_inventory==='final-sub/section-inventory.json'&&h.id_registry==='final-sub/id-registry.json'&&h.spotcheck==='final-sub/review/spotcheck.json'&&h.authoring_calls===0,'handoff paths');
  same(h.pending,['PR #1000 baseline export','final-head ci-ok','supervisor source-packet sign-off in S2'],'pending gates');
  const exported=exportFinal(root);verifyFinalPublic(exported);if(record)same(record,exported,'public/private mismatch');
  demand(finalPrivacy(root,[canonical(exported),...study.rows.map(r=>canonical(r.descriptor))]).passed,'private export leak');
  if(feasibility)return {verdict:'experiment-feasibility-verified',books:10,probes:2,feasible:true};
  if(checkpoint)return {verdict:'checkpoint-verified-not-complete',feasible:true,baseline_pending:true};
  return {...completionGate({feasible:e1.passed,snapshot:true,baselinePending:true,allowPendingBaseline}),cards:selected.entries.length,study_sections:study.rows.length,probe_sections:probe.rows.length};
}
