// Evaluate every source and every gate before deciding feasibility. No network.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonical, readPrivate, safePath, seeded, sha256, spanText } from './extract.mjs';
import { json, rows, sealFiles, verifySeal, writeJSON, writePrivate } from './library.mjs';
import { headingCoverageG2, G2_RULE } from './heading-g2.mjs';
import { characterCoverage, blockIntegrity, normalizedTitle } from './heading-coverage.mjs';
import { countRequests, segment, SECTION_RULE } from './canonical-sections.mjs';
import { verifyFidelityPatch } from './fidelity-patches.mjs';

const helper = name => fileURLToPath(new URL(name, import.meta.url));
export const implementation = () => sha256(canonical(['g2-pipeline.mjs','heading-g2.mjs','canonical-input.py','canonical-sections.mjs','section-encode.py','section-index.mjs','g2-artifacts.mjs','g2-verify.mjs','heading-coverage.mjs','epub-headings.py','outline-preflight.py','convert.py','privacy.mjs','verify.mjs','schema.json'].map(p=>[p,sha256(readFileSync(new URL(p,import.meta.url)))])));
export function encode(python, model, mode, texts=[]) {
  return JSON.parse(execFileSync(python,['-I','-B',helper('section-encode.py')],{
    input:JSON.stringify({mode,model_path:model,texts})+'\n',encoding:'utf8',maxBuffer:256*1024*1024,timeout:3600000,
    env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}}));
}
export function prepareG2(root, python, model) {
  const manifest=json(root,'input-manifest.json');
  if(existsSync(safePath(root,'g2-probe-fallback.json')))manifest.sources.push(json(root,'g2-probe-fallback.json'));
  writeJSON(root,'g2/manifest.json',manifest);
  writeJSON(root,'g2/privacy-identifiers.json',[...json(root,'privacy-identifiers.json'),...(existsSync(safePath(root,'g2-probe-identifiers.json'))?json(root,'g2-probe-identifiers.json'):[])]);
  const pin=encode(python,model,'pin');
  writeJSON(root,'g2/rules.json',{heading:G2_RULE,section:SECTION_RULE,tokenizer:pin,
    generated_at:new Date().toISOString(),execution:'evaluate-all-then-report', predecessor_sha256:sha256(readPrivate(root,'f1/freeze.json'))});
  const files=['g2/rules.json','g2/manifest.json','g2/privacy-identifiers.json','input-manifest.json','preflight-results.json'];
  for(const s of manifest.sources) {
    const prefix=`g2/inputs/${s.source_id}`;
    const original=`${prefix}/original.${s.format}`;
    if(sha256(readPrivate(root,s.original_path))!==s.original_sha256)throw new Error('original drift');
    // First write creates a new empty private source subdirectory, before parsing.
    writePrivate(root,original,readPrivate(root,s.original_path));files.push(original);
    const args=[safePath(root,original)];
    if(s.format==='pdf') {
      for(const [name,path] of [['layout.txt',s.layout_path],['structure.xml',s.xml_path]]) {
        writePrivate(root,`${prefix}/${name}`,readPrivate(root,path));files.push(`${prefix}/${name}`);args.push(safePath(root,`${prefix}/${name}`));
      }
    }
    const input=JSON.parse(execFileSync('python3',['-I','-B',helper('canonical-input.py'),...args],{encoding:'utf8',maxBuffer:256*1024*1024,timeout:120000}));
    // Only headings actually carried into the canonical conversion can earn credit.
    const located=new Set(input.units.filter(u=>u.type==='heading').map(u=>u.heading_id));
    input.heading.headings=input.heading.headings.filter(h=>located.has(h.id)&&normalizedTitle(h.title));
    const accepted=new Set(input.heading.headings.map(h=>h.id));
    for(const u of input.units)if(u.type==='heading'&&!accepted.has(u.heading_id)){u.type='paragraph';u.body=u.raw;u.level=null;u.title=null;}
    writeJSON(root,`${prefix}/input.json`,input);files.push(`${prefix}/input.json`);
    console.error(canonical({source:sha256(s.source_id).slice(0,8),prepared:true,units:input.units.length}));
  }
  writeJSON(root,'g2/input-freeze.json',{implementation_sha256:implementation(),seal:sealFiles(root,files)});
}
export function evaluateHeading(input) {
  return input.heading.fallback_unresolved ? {
    version:G2_RULE.version,rule_sha256:sha256(canonical(G2_RULE)),inventory_sha256:sha256(canonical(input.heading)),
    assessed:false,method:'unresolved-chapter-structure',original_reference_count:0,denominator:0,matched:0,coverage:null,
    passed:false,exclusions:[],mappings:[],unmatched:[],dangling:[],source_completeness:'no absent navigation targets',
    located_headings:input.heading.headings.length,unresolved:'independent chapter structure absent; typography alone earns no denominator',
  } : headingCoverageG2(input.heading,input.original);
}
export function evaluateSource(root, source, counts) {
  const input=json(root,`g2/inputs/${source.source_id}/input.json`);
  const patchResults=[];
  const patches=rows(root,'repairs/fidelity-patches.jsonl').filter(p=>p.source===source.source_id);
  for(const p of patches) {
    patchResults.push(verifyFidelityPatch(root,p,source));
    const before=readPrivate(root,p.before_path).toString(),after=readPrivate(root,p.after_path).toString();
    const candidates=input.units.filter(u=>u.body.includes(before));
    if(candidates.length!==1)throw new Error('F1 block cannot be uniquely located');
    candidates[0].body=candidates[0].body.replace(before,after);
  }
  const heading=evaluateHeading(input);
  const sections=segment(input,counts,source.source_id);
  const character=characterCoverage(input.extracted,sections.flatMap(s=>s.source_spans),input.complete_extraction);
  const blocks=input.units.filter(u=>['code','table'].includes(u.type)).map(u=>({id:sha256(canonical(u.locator)),
    type:u.type,payload:u.raw,cells:u.cells,complete:true,ambiguity:u.ambiguity}));
  const block=blockIntegrity(blocks,sections.flatMap(s=>s.blocks));
  block.failures.push(...input.block_failures);block.passed=block.failures.length===0;
  const size={assessed:sections.length,exceptions:sections.filter(s=>s.size_exception).length,
    failures:sections.filter(s=>s.token_count<300||s.token_count>3000).filter(s=>!s.size_exception).map(s=>s.section_id),passed:sections.length>0};
  size.passed&&=size.failures.length===0;
  return {source_id:source.source_id,heading,character,block,size,patches:patchResults,sections,
    passed:heading.passed&&character.passed&&block.passed&&size.passed};
}
export function runG2(root,python,model) {
  verifySeal(root,json(root,'g2/input-freeze.json').seal);
  const manifest=json(root,'g2/manifest.json'),files=[],results=[];
  for(const source of manifest.sources) {
    if(existsSync(safePath(root,`g2/results/${source.source_id}.json`))) {
      results.push(json(root,`g2/results/${source.source_id}.json`));
      files.push(`g2/results/${source.source_id}.json`,`g2/results/${source.source_id}-counts.json`);continue;
    }
    const input=json(root,`g2/inputs/${source.source_id}/input.json`);
    // Count the patched retrieval text, while keeping extraction denominators fixed.
    for(const p of rows(root,'repairs/fidelity-patches.jsonl').filter(p=>p.source===source.source_id)) {
      verifyFidelityPatch(root,p,source);
      const before=readPrivate(root,p.before_path).toString(),after=readPrivate(root,p.after_path).toString();
      const unit=input.units.filter(u=>u.body.includes(before));
      if(unit.length!==1)throw new Error('F1 span location ambiguity');
      unit[0].body=unit[0].body.replace(before,after);
    }
    const request=countRequests(input,source.source_id),values=encode(python,model,'count',request.texts);
    const result=evaluateSource(root,source,request.bind(values));
    const actualCounts=encode(python,model,'count',result.sections.map(s=>s.payload));
    result.sections.forEach((s,i)=>{if(s.token_count!==actualCounts[i])throw new Error('payload token count drift');});
    const path=`g2/results/${source.source_id}.json`;
    writeJSON(root,path,result);files.push(path);
    writeJSON(root,`g2/results/${source.source_id}-counts.json`,values);files.push(`g2/results/${source.source_id}-counts.json`);
    results.push(result);
    console.error(canonical({source:sha256(source.source_id).slice(0,8),heading:result.heading.coverage,
      character:result.character.coverage,block:result.block.passed,size:result.size.passed,sections:result.sections.length}));
  }
  const substitution=json(root,'preflight-results.json').substitution;
  const active=manifest.sources.filter(s=>s.role==='study'&&s.source_id!==substitution.replaced||s.source_id===substitution.reserve).map(s=>s.source_id);
  const study=results.filter(r=>active.includes(r.source_id));
  const probes=results.filter(r=>manifest.sources.find(s=>s.source_id===r.source_id).role.startsWith('probe'));
  const passing=results.filter(r=>r.passed&&r.source_id!==substitution.replaced);
  // All flags are frozen together, with a bounded unused proposal budget.
  const flags=results.flatMap(r=>[...r.heading.unmatched.map(h=>({source_id:r.source_id,type:'unmatched-toc-heading',evidence:h})),
    ...r.block.failures.map(b=>({source_id:r.source_id,type:'missing-block-boundary',evidence:b}))]);
  writeJSON(root,'g2/repair-queue.json',{flags,proposal_ceiling:flags.length*2,proposals:0,retries:0,
    provider_calls:0,reported_usd:null,disposition:'unresolved flags retained; deterministic conversion and evidenced F1 only'});
  files.push('g2/repair-queue.json');
  writeJSON(root,'g2/disposition.json',{study:study.map(r=>r.source_id),probes:probes.filter(r=>r.passed).map(r=>r.source_id),
    passing:passing.map(r=>r.source_id),feasible:study.every(r=>r.passed)&&probes.filter(r=>r.passed).length>=2,
    failures:results.filter(r=>!r.passed).map(r=>({source_id:r.source_id,gates:['heading','character','block','size'].filter(g=>!r[g].passed)}))});
  files.push('g2/disposition.json');
  writeJSON(root,'g2/gate-freeze.json',{input_freeze_sha256:sha256(readPrivate(root,'g2/input-freeze.json')),seal:sealFiles(root,files)});
  return results;
}

export function importAudits(root,previous) {
  verifySeal(previous,json(previous,'source-freeze.json').seal);
  const before=json(previous,'manifest.json'),manifest=json(root,'g2/manifest.json'),audits=[];
  for(const id of json(root,'g2/disposition.json').passing) {
    const current=manifest.sources.find(s=>s.source_id===id);
    const source=before.sources.find(s=>sha256(canonical(s))===current.predecessor_source_sha256);
    if(!source?.edition||!source.publication_date||!source.date_evidence||source.original_sha256!==current.original_sha256)
      throw new Error('passing source requires original-bound edition/date evidence');
    const evidence=spanText(readPrivate(previous,source.date_evidence.path).toString(),source.date_evidence.ranges);
    if(sha256(evidence)!==source.date_evidence.sha256)throw new Error('inherited date evidence drift');
    const path=`g2/audits/${id}-date.txt`;writePrivate(root,path,evidence);
    audits.push({source_id:id,source_record:source,source_record_sha256:sha256(canonical(source)),
      predecessor_source_freeze_sha256:sha256(readPrivate(previous,'source-freeze.json')),
      edition:source.edition,publication_date:source.publication_date,audited_at:source.verified.at(-1)?.at??source.generated.at,
      date_evidence:{path,sha256:sha256(evidence),original_sha256:source.original_sha256,original_locator:source.date_evidence}});
  }
  writeJSON(root,'g2/audits/source-records.json',audits);
}

export function writeCanonical(root) {
  const disposition=json(root,'g2/disposition.json'), manifest=json(root,'g2/manifest.json');
  const audits=json(root,'g2/audits/source-records.json');
  const inventory=[], registry=[], files=['g2/audits/source-records.json',...audits.map(a=>a.date_evidence.path)], packets=[];
  for(const id of disposition.passing) {
    const result=json(root,`g2/results/${id}.json`),source={...manifest.sources.find(s=>s.source_id===id),...audits.find(a=>a.source_id===id)};
    if(!source.edition||!source.date_evidence)throw new Error('missing canonical source audit');
    const paths=[];
    for(const section of result.sections) {
      const file=`g2/canonical/${section.section_id}.md`;
      const meta={type:'Canonical Source Section',title:section.heading_path.at(-1),description:section.heading_path.join(' › '),
        section_id:section.section_id,source_id:id,edition:source.edition??null,publication_date:source.publication_date,
        audited_at:source.audited_at??null,date_evidence:source.date_evidence??null,heading_path:section.heading_path,
        page_range:source.format==='pdf'?[section.source_spans[0].locator.page,section.source_spans.at(-1).locator.page]:null,
        location_range:source.format==='epub'?[section.source_spans[0].locator,section.source_spans.at(-1).locator]:null,
        source_spans:section.source_spans.map(({text,...s})=>({...s,sha256:sha256(text)})),section_type:section.blocks.length?'example':'other',
        char_count:[...section.payload].length,token_count:section.token_count,tokenizer:json(root,'g2/rules.json').tokenizer,
        conversion:{version:SECTION_RULE.version},hashes:{original:source.original_sha256,body:section.body_sha256,
          extracted:sha256(json(root,`g2/inputs/${id}/input.json`).extracted),projection:sha256(section.source_spans.map(s=>s.text).join(''))},
        repair_ids:result.patches.map(p=>p.after_sha256),size_exception:section.size_exception,sources:[{source_id:id,original_sha256:source.original_sha256}],
        generated:{by:SECTION_RULE.version,at:json(root,'g2/rules.json').generated_at},verified:[{by:'mechanical/G2',at:json(root,'g2/rules.json').generated_at}]};
      const bytes='---\n'+Object.entries(meta).map(([k,v])=>`${k}: ${canonical(v)}`).join('\n')+'\n---\n\n'+section.payload+'\n';
      writePrivate(root,file,bytes);files.push(file);paths.push({section,...meta,file,sha256:sha256(bytes)});
      inventory.push({section_id:section.section_id,source_id:id,role:source.role.startsWith('probe')?'probe':'study',file,file_sha256:sha256(bytes),
        payload_sha256:sha256(section.payload),body_sha256:section.body_sha256,token_count:section.token_count,
        eligible:section.eligible,exclusion_reason:section.exclusion_reason});
      for(const alias of section.aliases)registry.push({...alias,source_id:id,section_id:section.section_id});
    }
    const chapters=[...new Set(paths.map(p=>p.section.chapter))];
    for(const ch of chapters) {
      const index=`g2/canonical/${id}/${ch}/index.md`;
      writePrivate(root,index,paths.filter(p=>p.section.chapter===ch).map(p=>`- [${p.section_id.split('/').at(-1)}](${p.section_id.split('/').at(-1)}.md) — ${p.heading_path.join(' › ')}; ${p.section_type}; ${p.token_count} tokens; ${p.sha256}`).join('\n')+'\n');files.push(index);
    }
    const index=`g2/canonical/${id}/index.md`;
    writePrivate(root,index,chapters.map(ch=>`- [${ch}](${ch}/index.md)`).join('\n')+'\n');files.push(index);
    const selected=seeded(result.sections,manifest.study_id,'source-spotcheck',s=>s.section_id).slice(0,10);
    const packet={source_id:id,seed:manifest.study_id,purpose:'source-spotcheck',shortfall:Math.max(0,10-selected.length),
      supervisor_review:'pending',original_path:`g2/inputs/${id}/original.${source.format}`,
      original_sha256:source.original_sha256,gates_path:`g2/results/${id}.json`,
      sections:selected.map(s=>({section_id:s.section_id,canonical_path:`g2/canonical/${s.section_id}.md`,canonical_sha256:inventory.find(i=>i.section_id===s.section_id).file_sha256,
        spans:s.source_spans,aliases:s.aliases,size_exception:s.size_exception,repair_diffs:result.patches}))};
    const packetPath=`g2/review/${id}-spotcheck.json`;writeJSON(root,packetPath,packet);files.push(packetPath);packets.push(packetPath);
  }
  writePrivate(root,'g2/canonical/index.md','---\nokf_version: "0.2"\n---\n\n'+disposition.passing.map(id=>`- [${id}](${id}/index.md)`).join('\n')+'\n');
  writeJSON(root,'g2/section-inventory.json',inventory);writeJSON(root,'g2/id-registry.json',registry);
  files.push('g2/canonical/index.md','g2/section-inventory.json','g2/id-registry.json');
  writeJSON(root,'g2/canonical-freeze.json',{gate_freeze_sha256:sha256(readPrivate(root,'g2/gate-freeze.json')),packets,seal:sealFiles(root,files)});
  return inventory;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  process.umask(0o077);
  const [mode,root,python,model]=process.argv.slice(2);
  if(mode==='prepare')prepareG2(root,python,model);
  else if(mode==='evaluate')runG2(root,python,model);
  else if(mode==='audit')importAudits(root,python);
  else if(mode==='canonical')writeCanonical(root);
  else throw new Error('unknown G2 mode');
}
