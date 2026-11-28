// Additive last-slot continuation. Earlier sources, gates and packets are immutable.
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonical, sha256, readPrivate, safePath, seeded } from './extract.mjs';
import { json, writeJSON, writePrivate, sealFiles, verifySeal } from './library.mjs';
import { encode } from './g2-pipeline.mjs';
import { countRequests } from './canonical-sections.mjs';
import { evaluateE1 } from './experiment-gate.mjs';
import { evaluate, resultFor } from './substitution.mjs';
import { verifySub } from './substitution-verify.mjs';
import { selectCards, probeCitations } from './substitution-snapshot.mjs';
import { buildIndex, verifyIndex, disjointIndexes } from './section-index.mjs';
import { scanPayload } from './privacy.mjs';
import { mapHash, validationRecord } from '../../../ops/design_map.mjs';
export const FINAL_RULE=Object.freeze({version:'final-substitution/1',replacements:1,retained_books:9,retained_probes:2,
  repair_proposals:0,prior_proposals:600,baseline:'explicit pending gate',snapshot:'all metadata-assigned cards; original vectors'});
export const same=(a,b,why)=>{if(canonical(a)!==canonical(b))throw new Error(why);};
export const demand=(v,why)=>{if(!v)throw new Error(why);};
const helper=n=>fileURLToPath(new URL(n,import.meta.url));
export function replaceOne(previous,source) {
  demand(!previous.some(s=>s.source_id===source.source_id),'source ID already used');
  const slot=previous.find(s=>s.source_id===source.replaces);
  demand(slot&&slot.cohort===source.era,'replacement slot or era mismatch');
  const next=previous.map(s=>s===slot?{source_id:source.source_id,cohort:s.cohort}:s);
  evaluateE1(next,[]);return next;
}
export function assertLocatedHeadings(input,result) {
  const carried=new Set(input.units.filter(u=>u.type==='heading').map(u=>u.heading_id));
  demand(result.heading.mappings.every(m=>carried.has(m.heading_id)),'credited heading absent from canonical units');
}
export function assertReplacement(result,e1,source) {
  demand(result.passed&&result.block.failures.length===0&&result.character.coverage===1,'replacement source gates failed');
  demand(e1.books.find(b=>b.source_id===source.source_id)?.passed&&e1.passed,'E1 failed');
}
export const resultOf=(root,s)=>s.final_replacement?json(root,'final-sub/result.json'):resultFor(root,s);
export function finalPrivacy(root,texts) {
  const m=json(root,'final-sub/manifest.json');
  return scanPayload(texts.join('\n'),m.sources.map(s=>json(root,s.final_replacement?'final-sub/input.json':`${s.frozen?'g2':'s2sub'}/inputs/${s.source_id}/input.json`).extracted),json(root,'final-sub/identifiers.json'));
}
export function prepare(root,python,model) {
  verifySub(root,{checkpoint:true});
  const previous=json(root,'s2sub/manifest.json'),s=json(root,'final-sub/source.json');
  const pin=encode(python,model,'pin');same(pin,json(root,'s2sub/rules.json').pin,'model pin drift');
  const manifest={...previous,roster:replaceOne(previous.roster,s),sources:previous.sources.map(p=>p.source_id===s.replaces?s:p)};
  const input=json(root,'final-sub/input.json');demand(input.original.original_sha256===s.original_sha256,'source mismatch');
  const req=countRequests(input,s.source_id),counts=json(root,'final-sub/counts.json'),result=evaluate(input,s,req.bind(counts));
  same(result,json(root,'final-sub/result.json'),'initial result drift');assertLocatedHeadings(input,result);
  same(encode(python,model,'count',result.sections.map(s=>s.payload)),result.sections.map(s=>s.token_count),'payload token drift');
  const clean=manifest.sources.flatMap(p=>p===s?result.clean.map(c=>({...c,role:'study'})):json(root,'s2sub/clean-sections.json').filter(c=>c.source_id===p.source_id));
  const e1=evaluateE1(manifest.roster,clean);assertReplacement(result,e1,s);
  writeJSON(root,'final-sub/manifest.json',manifest);writeJSON(root,'final-sub/clean-sections.json',clean);writeJSON(root,'final-sub/e1.json',e1);
  writeJSON(root,'final-sub/rules.json',{rule:FINAL_RULE,pin,generated_at:new Date().toISOString(),predecessor_sha256:sha256(readPrivate(root,'s2sub/freeze.json'))});
  const files=['source.json','input.json','counts.json','result.json','decision.md','selection.json','candidates.json','audit.json','identifiers.json','manifest.json','clean-sections.json','e1.json','rules.json'].map(p=>'final-sub/'+p);
  files.push(...json(root,'final-sub/candidates.json').map(c=>c.path));
  writeJSON(root,'final-sub/input-freeze.json',{seal:sealFiles(root,files)});
  return {clean:result.clean.filter(c=>c.clean).length,feasible:e1.passed};
}
export function packet(root,sections,inventory) {
  const s=json(root,'final-sub/source.json');
  return {seed:json(root,'final-sub/manifest.json').study_id,supervisor_review:'pending',sections:sections.map(section=>({section_id:section.section_id,
    canonical:inventory.find(r=>r.section_id===section.section_id),spans:section.source_spans,original:s.original_path,
    gates:'final-sub/result.json',repair_proposals:[],size_exception:section.size_exception}))};
}
export function canonicalize(root) {
  verifySeal(root,json(root,'final-sub/input-freeze.json').seal);
  const m=json(root,'final-sub/manifest.json'),source=json(root,'final-sub/source.json'),r=json(root,'final-sub/result.json'),rules=json(root,'final-sub/rules.json'),audit=json(root,'final-sub/audit.json');
  const inventory=[],registry=[],files=[],clean=json(root,'final-sub/clean-sections.json');
  for(const s of m.sources) {
    if(s.source_id!==source.source_id) {
      inventory.push(...json(root,'s2sub/section-inventory.json').filter(r=>r.source_id===s.source_id));
      registry.push(...json(root,'s2sub/id-registry.json').filter(r=>r.source_id===s.source_id));continue;
    }
    for(const section of r.sections) {
      const eligibility=clean.find(c=>c.section_id===section.section_id),file=`final-sub/canonical/${section.section_id}.md`;
      const meta={type:'Canonical Source Section',section_id:section.section_id,source_id:s.source_id,title:section.heading_path.at(-1),description:section.heading_path.join(' › '),
        edition:s.edition,publication_date:s.publication_date,audited_at:audit.audited_at,date_evidence:audit.evidence,
        heading_path:section.heading_path,page_range:null,location_range:section.source_spans.map(({text,...span})=>span),
        sources:[{source_id:s.source_id,original_sha256:s.original_sha256}],section_type:section.blocks.length?'example':'other',
        source_spans:section.source_spans.map(({text,...span})=>({...span,sha256:sha256(text)})),char_count:[...section.payload].length,
        token_count:section.token_count,tokenizer:rules.pin,size_exception:section.size_exception,
        conversion:{method:'native EPUB; G1/G2/F1; no R1',rule:FINAL_RULE.version,raw_sha256:sha256(readPrivate(root,'final-sub/input.json'))},
        hashes:{original:s.original_sha256,body:section.body_sha256,projection:sha256(section.source_spans.map(x=>x.text).join(''))},repair_ids:[],
        eligible:eligibility.clean,exclusion_reasons:eligibility.reasons,generated:{by:FINAL_RULE.version,at:rules.generated_at},verified:[{by:'mechanical/E1',at:rules.generated_at}]};
      const bytes='---\n'+Object.entries(meta).map(([k,v])=>`${k}: ${canonical(v)}`).join('\n')+'\n---\n\n'+section.payload+'\n';
      writePrivate(root,file,bytes);files.push(file);inventory.push({...eligibility,file,file_sha256:sha256(bytes)});
      registry.push(...section.aliases.map(a=>({...a,section_id:section.section_id,source_id:s.source_id})));
    }
  }
  const chapters=[...new Set(r.sections.map(s=>s.chapter))];
  for(const ch of chapters) {
    const file=`final-sub/canonical/${source.source_id}/${ch}/index.md`;
    writePrivate(root,file,r.sections.filter(s=>s.chapter===ch).map(s=>`- [${s.section_id.split('/').at(-1)}](${s.section_id.split('/').at(-1)}.md) — ${s.heading_path.join(' › ')}; ${s.blocks.length?'example':'other'}; ${s.token_count} tokens; ${inventory.find(r=>r.section_id===s.section_id).file_sha256}`).join('\n')+'\n');files.push(file);
  }
  const sourceIndex=`final-sub/canonical/${source.source_id}/index.md`;
  writePrivate(root,sourceIndex,chapters.map(ch=>`- [${ch}](${ch}/index.md)`).join('\n')+'\n');files.push(sourceIndex);
  writePrivate(root,'final-sub/canonical/index.md','---\nokf_version: "0.2"\n---\n\n'+m.sources.map(s=>`- [${s.source_id}](${s===source?'':s.final_replacement?'':`../../${s.frozen?'r1':'s2sub'}/canonical/`}${s.source_id}/index.md)`).join('\n')+'\n');files.push('final-sub/canonical/index.md');
  writeJSON(root,'final-sub/section-inventory.json',inventory);writeJSON(root,'final-sub/id-registry.json',registry);files.push('final-sub/section-inventory.json','final-sub/id-registry.json');
  const sample=seeded(r.sections,m.study_id,'source-spotcheck',s=>s.section_id).slice(0,10);
  writeJSON(root,'final-sub/review/source-spotcheck.json',packet(root,sample,inventory));files.push('final-sub/review/source-spotcheck.json');
  // Append; never re-sample an old packet, including historical failed-source evidence.
  writeJSON(root,'final-sub/review/spotcheck.json',{predecessor:'s2sub/review/spotcheck.json',predecessor_sha256:sha256(readPrivate(root,'s2sub/review/spotcheck.json')),
    ...packet(root,sample,inventory),retained_packets:m.sources.filter(s=>!s.final_replacement).map(s=>`${s.frozen?'r1':'s2sub'}/review/${s.source_id}-spotcheck.json`)});files.push('final-sub/review/spotcheck.json');
  writeJSON(root,'final-sub/canonical-freeze.json',{seal:sealFiles(root,files)});return {sections:inventory.length};
}
export function corpus(root,role) {
  const m=json(root,'final-sub/manifest.json'),results=new Map(m.sources.map(s=>[s.source_id,resultOf(root,s)]));
  return json(root,'final-sub/section-inventory.json').filter(r=>r.role===role).map(row=>{
    const section=results.get(row.source_id).sections.find(s=>s.section_id===row.section_id),s=m.sources.find(s=>s.source_id===row.source_id);
    demand(row.payload_sha256===sha256(section.payload)&&row.file_sha256===sha256(readPrivate(root,row.file)),'canonical corpus drift');
    return {kind:'canonical-section',role,source_id:row.source_id,section_id:row.section_id,payload:section.payload,original_sha256:s.original_sha256};
  });
}
export function index(root,python,model) {
  verifySeal(root,json(root,'final-sub/canonical-freeze.json').seal);
  const pin=json(root,'final-sub/rules.json').pin;same(encode(python,model,'pin'),pin,'model drift');
  const old=json(root,'s2sub/section-index/index.json'),cache=new Map(old.rows.map(r=>[sha256(r.payload),r.embedding])),sections=corpus(root,'study'),files=[];
  const missing=sections.filter(s=>!cache.has(sha256(s.payload)));
  for(let i=0;i<missing.length;i+=32) {
    const group=missing.slice(i,i+32),path=`final-sub/section-index/batch-${i}.json`,binding=sha256(canonical({pin,payloads:group.map(s=>sha256(s.payload))}));
    let batch;if(existsSync(safePath(root,path))) {batch=json(root,path);demand(batch.binding===binding,'embedding cache drift');}
    else {batch={binding,rows:encode(python,model,'embed',group.map(s=>s.payload))};writeJSON(root,path,batch);}
    group.forEach((s,j)=>cache.set(sha256(s.payload),batch.rows[j]));files.push(path);console.error(canonical({embedded:Math.min(i+32,missing.length),total:missing.length}));
  }
  const identifiers=[...json(root,'final-sub/identifiers.json'),...json(root,'final-sub/manifest.json').sources.flatMap(s=>resultOf(root,s).sections.flatMap(r=>r.heading_path))];
  const study=buildIndex(sections,sections.map(s=>cache.get(sha256(s.payload))),{role:'study',pin,identifiers});verifyIndex(study,sections);
  demand(finalPrivacy(root,study.rows.map(r=>canonical(r.descriptor))).passed,'descriptor privacy');
  const probe=json(root,'s2sub/probe-index/index.json');verifyIndex(probe,corpus(root,'probe'));disjointIndexes(study,probe);
  writeJSON(root,'final-sub/section-index/index.json',study);writePrivate(root,'final-sub/probe-index/index.json',readPrivate(root,'s2sub/probe-index/index.json'));
  files.push('final-sub/section-index/index.json','final-sub/probe-index/index.json');writeJSON(root,'final-sub/index-freeze.json',{seal:sealFiles(root,files)});
  return {study:study.sha256,probe:probe.sha256};
}
export function vectorSubset(entries,embeddings,bytes) {
  demand(embeddings.version===2&&Number.isSafeInteger(embeddings.dimension)&&embeddings.dimension>0,'vector metadata');
  const width=embeddings.dimension*4,positions=new Map(embeddings.codes.map((c,i)=>[c,i]));
  demand(positions.size===embeddings.codes.length&&bytes.length===embeddings.codes.length*width&&bytes.length===embeddings.byte_length&&sha256(bytes)===embeddings.checksum,'vector input drift');
  demand(new Set(entries.map(e=>e.code)).size===entries.length,'duplicate card');
  return Buffer.concat(entries.map(e=>{const i=positions.get(e.code);demand(i!==undefined,'missing frozen vector');return bytes.subarray(i*width,(i+1)*width);}));
}
export function snapshot(root,map) {
  const m=json(root,'final-sub/manifest.json'),sources=m.sources.filter(s=>s.role==='study').map(s=>({...s,book:s.final_replacement?s.book:json(root,`s2sub/audits/${s.source_id}.json`).book}));
  const entries=json(map,'index.json');same(entries,json(root,'s2sub/map-input/index.json'),'live map inventory drift');
  const selected=selectCards(entries,sources),probes=probeCitations(entries,m.sources.filter(s=>s.role==='probe'));demand(!probes.length,'probe card contamination');
  const meta=json(map,'index-embeddings.json'),bytes=readPrivate(map,'index-vectors.f32'),vectors=vectorSubset(selected.entries,meta,bytes),files=[];
  for(const name of ['index.json','index-embeddings.json','index-vectors.f32']) {const path=`final-sub/map-input/${name}`;writePrivate(root,path,readPrivate(map,name));files.push(path);}
  const cards=selected.entries.map(e=>({path:e.path,bytes:readPrivate(map,e.path)})).sort((a,b)=>a.path<b.path?-1:1);
  for(const c of cards)for(const folder of ['map-input','map']) {const path=`final-sub/${folder}/${c.path}`;writePrivate(root,path,c.bytes);files.push(path);}
  const hash=mapHash(cards);
  writeJSON(root,'final-sub/map/index.json',selected.entries);writePrivate(root,'final-sub/map/index-vectors.f32',vectors);
  writeJSON(root,'final-sub/map/index-embeddings.json',{...meta,hash,codes:selected.entries.map(e=>e.code),byte_length:vectors.length,checksum:sha256(vectors)});
  writeJSON(root,'final-sub/map/index-validation.json',validationRecord(hash,selected.entries));
  writeJSON(root,'final-sub/map-audit.json',{assignments:selected.assignments,live_index_sha256:sha256(readPrivate(map,'index.json')),probe_citation_hits:probes,
    multi_source:selected.entries.filter(e=>new Set((e.citations??[]).map(c=>c.book)).size>1).map(e=>e.code),
    outside_source:selected.entries.flatMap(e=>(e.citations??[]).filter(c=>!sources.some(s=>s.book===c.book)).map(c=>({code:e.code,citation:c}))),external_fetches:0});
  files.push(...['map/index.json','map/index-vectors.f32','map/index-embeddings.json','map/index-validation.json','map-audit.json'].map(p=>'final-sub/'+p));
  writeJSON(root,'final-sub/snapshot-freeze.json',{seal:sealFiles(root,files)});return {cards:selected.entries.length,hash};
}
export function implementation() {
  return sha256(canonical(['final-substitution.mjs','final-substitution-verify.mjs'].map(n=>[n,sha256(readFileSync(helper(n)))])));
}
export function seal(root) {
  const m=json(root,'final-sub/manifest.json'),e1=json(root,'final-sub/e1.json'),study=json(root,'final-sub/section-index/index.json'),probe=json(root,'final-sub/probe-index/index.json');
  demand(e1.passed,'E1 failed');
  const handoff={version:FINAL_RULE.version,roster:m.roster,books:e1.books,probes:e1.probes,clean_sections:'final-sub/clean-sections.json',
    canonical_inventory:'final-sub/section-inventory.json',id_registry:'final-sub/id-registry.json',
    study_index:{path:'final-sub/section-index/index.json',sha256:study.sha256,file_sha256:sha256(readPrivate(root,'final-sub/section-index/index.json'))},
    probe_index:{path:'final-sub/probe-index/index.json',sha256:probe.sha256,file_sha256:sha256(readPrivate(root,'final-sub/probe-index/index.json'))},
    snapshot:{path:'final-sub/map',sha256:json(root,'final-sub/snapshot-freeze.json').seal.sha256,freeze_sha256:sha256(readPrivate(root,'final-sub/snapshot-freeze.json'))},
    spotcheck:'final-sub/review/spotcheck.json',source_packets:json(root,'final-sub/review/spotcheck.json').retained_packets.concat('final-sub/review/source-spotcheck.json'),
    audits:m.sources.map(s=>s.final_replacement?'final-sub/audit.json':`s2sub/audits/${s.source_id}.json`),
    pending:['PR #1000 baseline export','final-head ci-ok','supervisor source-packet sign-off in S2'],authoring_calls:0};
  if(existsSync(safePath(root,'final-sub/handoff.json')))same(json(root,'final-sub/handoff.json'),handoff,'handoff changed');
  else writeJSON(root,'final-sub/handoff.json',handoff);
  const freeze={version:FINAL_RULE.version,implementation_sha256:implementation(),predecessor_sha256:sha256(readPrivate(root,'s2sub/freeze.json')),
    phases:Object.fromEntries(['input','canonical','index','snapshot'].map(p=>[p,sha256(readPrivate(root,`final-sub/${p}-freeze.json`))])),
    handoff_sha256:sha256(readPrivate(root,'final-sub/handoff.json')),feasible:true,baseline_pending:true,suite_green:'pending'};
  if(!existsSync(safePath(root,'final-sub/freeze.json')))writeJSON(root,'final-sub/freeze.json',freeze);
  writeJSON(root,'final-sub/completion-freeze.json',{...freeze,preliminary_freeze_sha256:sha256(readPrivate(root,'final-sub/freeze.json'))});
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  process.umask(0o077);const [mode,root,arg,model]=process.argv.slice(2),fn={prepare,canonical:canonicalize,index,snapshot,seal}[mode];
  demand(fn,'unknown mode');console.log(canonical(fn(root,arg,model)??{sealed:true}));
}
