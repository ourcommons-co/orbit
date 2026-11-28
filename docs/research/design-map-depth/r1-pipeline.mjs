// R1/E1 is an additive continuation. Sealed G2 evidence is never overwritten.
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonical, readPrivate, safePath, seeded, sha256 } from './extract.mjs';
import { json, rows, sealFiles, verifySeal, writeJSON, writePrivate } from './library.mjs';
import { encode, evaluateHeading } from './g2-pipeline.mjs';
import { countRequests, segment } from './canonical-sections.mjs';
import { characterCoverage, blockIntegrity } from './heading-coverage.mjs';
import { verifyFidelityPatch } from './fidelity-patches.mjs';
import { R1_RULE, repairQueue, checkAttempt, proposeRepair, remainingBlockFlags } from './structure-repairs.mjs';
import { E1_RULE, cleanSections, evaluateE1 } from './experiment-gate.mjs';
import { buildIndex, verifyIndex, disjointIndexes } from './section-index.mjs';
import { privacyCheck } from './privacy.mjs';
const helper=n=>fileURLToPath(new URL(n,import.meta.url));
export const r1Implementation=()=>sha256(canonical(['r1-pipeline.mjs','r1-verify.mjs','structure-repairs.mjs','experiment-gate.mjs','repair-layout.py',
  'g2-pipeline.mjs','canonical-sections.mjs','heading-coverage.mjs','heading-g2.mjs','section-index.mjs','section-encode.py','fidelity-patches.mjs']
  .map(n=>[n,sha256(readFileSync(helper(n)))])));
export function patchedInput(root,source) {
  const input=json(root,`g2/inputs/${source.source_id}/input.json`),patches=[];
  for(const p of rows(root,'repairs/fidelity-patches.jsonl').filter(p=>p.source===source.source_id)) {
    patches.push(verifyFidelityPatch(root,p,source));
    const before=readPrivate(root,p.before_path).toString(),after=readPrivate(root,p.after_path).toString();
    const us=input.units.filter(u=>u.body.includes(before));if(us.length!==1)throw new Error('F1 span ambiguity');
    us[0].body=us[0].body.replace(before,after);
  }
  return {input,patches};
}
export function prepareR1(root) {
  for(const f of ['input','gate','canonical','index'])verifySeal(root,json(root,`g2/${f}-freeze.json`).seal);
  const manifest=json(root,'g2/manifest.json'),sources=[],files=[];
  for(const source of manifest.sources) {
    const {input}=patchedInput(root,source),result=json(root,`g2/results/${source.source_id}.json`);
    sources.push({input,result});
    const path=`r1/layout/${source.source_id}.json`;
    const xml=source.format==='pdf'?JSON.parse(execFileSync('python3',['-I','-B',helper('repair-layout.py'),safePath(root,`g2/inputs/${source.source_id}/structure.xml`)],{encoding:'utf8',maxBuffer:64*1024*1024})):{};
    writeJSON(root,path,xml);files.push(path);
  }
  const active=json(root,'g2/disposition.json').study;
  // The declared seven-recent/three-classic study allocation is separate from
  // unresolved edition/date audits. Unknown dates never become audited here.
  const roster=manifest.sources.filter(s=>active.includes(s.source_id)).map(s=>({source_id:s.source_id,cohort:s.era==='recent'?'recent':'classic'}));
  evaluateE1(roster,[]);
  const queue=repairQueue(sources);
  const headroom=JSON.parse(execFileSync(helper('../../../bin/orbit'),['chain','headroom','--json','--provider','codex'],{encoding:'utf8',maxBuffer:4*1024*1024}));
  if(headroom.block.length||headroom.models.codex.pct===null)throw new Error('Codex headroom unavailable');
  writeJSON(root,'r1/headroom.json',headroom);files.push('r1/headroom.json');
  writeJSON(root,'r1/plan.json',{rule:R1_RULE,experiment:E1_RULE,roster,queue,
    predecessor_sha256:sha256(readPrivate(root,'g2/freeze.json')),queue_sha256:sha256(readPrivate(root,'g2/repair-queue.json')),
    generated_at:new Date().toISOString(),agent:'Codex/current-session',effort:null,tokens:null,reported_usd:null,
    execution:'Codex-authored deterministic proposals; no additional provider calls; unresolved proposals count toward ceiling'});
  files.push('r1/plan.json');
  writeJSON(root,'r1/input-freeze.json',{implementation_sha256:r1Implementation(),seal:sealFiles(root,files)});
  return {flagged_sections:queue.length,proposal_ceiling:R1_RULE.proposal_ceiling};
}
function refreshHeadings(input) {
  const byId=new Map(input.heading.headings.map(h=>[h.id,h]));
  input.heading.headings=input.units.filter(u=>u.type==='heading').map((u,position)=>byId.has(u.heading_id)?{...byId.get(u.heading_id),position}:
    {id:u.heading_id,chapter_id:u.chapter_id,position,title:u.title,locator:u.locator,evidence_sha256:u.evidence_sha256});
}
export function repairSource(root,source,ledger,queue) {
  const {input,patches}=patchedInput(root,source),layout=json(root,`r1/layout/${source.source_id}.json`),replacements=new Map();
  const proposed=[];
  for(const entry of queue.filter(q=>q.source_id===source.source_id)) {
    if(ledger.length>=R1_RULE.proposal_ceiling)break;
    checkAttempt(queue,ledger,entry);
    const prompt={instruction:R1_RULE,input_sha256:sha256(canonical(input.units.slice(entry.start,entry.end))),flags:entry.flags,
      layout_sha256:sha256(canonical(layout))};
    const p=proposeRepair(input,entry,layout),temp=structuredClone(input);
    temp.units.splice(entry.start,entry.end-entry.start,...p.after);refreshHeadings(temp);
    const remaining=remainingBlockFlags(temp,layout),heading=evaluateHeading(temp);
    const entryPages=new Set(input.units.slice(entry.start,entry.end).map(u=>u.locator.page));
    const record={proposal:ledger.length+1,attempt:1,source_id:source.source_id,section_id:entry.section_id,
      model:'Codex/current-session',effort:null,tokens:null,reported_usd:null,provider_calls:0,
      prompt,prompt_sha256:sha256(canonical(prompt)),diff:p.diff,actions:p.actions,verification:p.verification,
      status:p.diff?'accepted':'unresolved',reason:p.diff?'source-bound structural edit; unresolved flags retained':'no unique supported heading or complete literal boundary; preserve source',
      checks:{heading_matched:heading.matched,heading_denominator:heading.denominator,
        local_block_flags:remaining.filter(f=>entryPages.has(f.locator?.page)).length}};
    ledger.push(record);proposed.push(record);replacements.set(entry.start,{end:entry.end,units:p.after});
  }
  const rebuilt=[];for(let i=0;i<input.units.length;) {
    const p=replacements.get(i);if(p){rebuilt.push(...p.units);i=p.end;}else rebuilt.push(input.units[i++]);
  }
  input.units=rebuilt;refreshHeadings(input);input.block_failures=remainingBlockFlags(input,layout);
  return {input,patches,proposed};
}
export function evaluateR1(input,source,counts,patches=[]) {
  const heading=evaluateHeading(input),sections=segment(input,counts,source.source_id);
  const character=characterCoverage(input.extracted,sections.flatMap(s=>s.source_spans),input.complete_extraction);
  const blocks=input.units.filter(u=>['code','table'].includes(u.type)).map(u=>({id:sha256(canonical(u.locator)),type:u.type,payload:u.raw,cells:u.cells,complete:true,ambiguity:u.ambiguity}));
  const block=blockIntegrity(blocks,sections.flatMap(s=>s.blocks));block.failures.push(...input.block_failures);block.passed=block.failures.length===0;
  const size={assessed:sections.length,exceptions:sections.filter(s=>s.size_exception).length,failures:sections.filter(s=>(s.token_count<300||s.token_count>3000)&&!s.size_exception).map(s=>s.section_id)};
  size.passed=!!sections.length&&!size.failures.length;
  const result={source_id:source.source_id,heading,character,block,size,patches,sections,passed:heading.passed&&character.passed&&block.passed&&size.passed};
  result.clean=cleanSections(input,result);return result;
}
export function runR1(root,python,model) {
  const freeze=json(root,'r1/input-freeze.json');verifySeal(root,freeze.seal);
  if(freeze.implementation_sha256!==r1Implementation())throw new Error('R1 frozen implementation drift');
  const pin=encode(python,model,'pin');if(canonical(pin)!==canonical(json(root,'g2/rules.json').tokenizer))throw new Error('E5 pin drift');
  const plan=json(root,'r1/plan.json'),manifest=json(root,'g2/manifest.json'),ledger=[],files=[],all=[];
  for(const source of manifest.sources) {
    const repaired=repairSource(root,source,ledger,plan.queue),request=countRequests(repaired.input,source.source_id);
    const prefix=`r1/results/${source.source_id}`;
    let result;
    if(existsSync(safePath(root,prefix+'.json'))) {
      const values=json(root,prefix+'-counts.json');result=evaluateR1(repaired.input,source,request.bind(values),repaired.patches);
      if(canonical(result)!==canonical(json(root,prefix+'.json')))throw new Error('resumed result drift');
    } else {
      const values=encode(python,model,'count',request.texts);result=evaluateR1(repaired.input,source,request.bind(values),repaired.patches);
      const actual=encode(python,model,'count',result.sections.map(s=>s.payload));
      if(result.sections.some((s,i)=>s.token_count!==actual[i]))throw new Error('payload token count drift');
      writeJSON(root,prefix+'-counts.json',values);writeJSON(root,prefix+'-input.json',repaired.input);writeJSON(root,prefix+'.json',result);
    }
    files.push(prefix+'-counts.json',prefix+'-input.json',prefix+'.json');
    all.push(...result.clean.map(c=>({...c,role:source.role.startsWith('probe')?'probe':plan.roster.some(s=>s.source_id===source.source_id)?'study':'inactive'})));
    console.error(canonical({source:sha256(source.source_id).slice(0,8),proposals:ledger.length,heading:[result.heading.matched,result.heading.denominator],blocks:result.block.failures.length,clean:result.clean.filter(c=>c.clean).length}));
  }
  writePrivate(root,'repairs/structure-repairs.jsonl',ledger.map(canonical).join('\n')+'\n');files.push('repairs/structure-repairs.jsonl');
  writeJSON(root,'r1/repair-counts.json',{proposals:ledger.length,accepted:ledger.filter(p=>p.status==='accepted').length,
    unresolved:ledger.filter(p=>p.status==='unresolved').length,retries:0,provider_calls:0,reported_usd:null,
    unattempted:plan.queue.filter(q=>!ledger.some(p=>p.section_id===q.section_id)).map(q=>({section_id:q.section_id,reason:'R1 ceiling reached'}))});
  writeJSON(root,'r1/clean-sections.json',all);writeJSON(root,'r1/e1.json',evaluateE1(plan.roster,all));
  files.push('r1/repair-counts.json','r1/clean-sections.json','r1/e1.json');
  writeJSON(root,'r1/gate-freeze.json',{input_freeze_sha256:sha256(readPrivate(root,'r1/input-freeze.json')),seal:sealFiles(root,files)});
  return json(root,'r1/repair-counts.json');
}
export function writeR1Canonical(root) {
  verifySeal(root,json(root,'r1/gate-freeze.json').seal);
  const manifest=json(root,'g2/manifest.json'),plan=json(root,'r1/plan.json'),clean=json(root,'r1/clean-sections.json'),ledger=rows(root,'repairs/structure-repairs.jsonl');
  const inventory=[],registry=[],files=[],packets=[];
  for(const source of manifest.sources) {
    const result=json(root,`r1/results/${source.source_id}.json`),paths=[];
    for(const section of result.sections) {
      const eligibility=clean.find(c=>c.section_id===section.section_id),file=`r1/canonical/${section.section_id}.md`;
      const repair_ids=ledger.filter(p=>p.source_id===source.source_id&&p.status==='accepted'&&p.actions.some(a=>section.source_spans.some(s=>a.start<s.end&&a.end>s.start))).map(p=>p.proposal);
      const meta={type:'Canonical Source Section',section_id:section.section_id,source_id:source.source_id,title:section.heading_path.at(-1),
        description:section.heading_path.join(' › '),heading_path:section.heading_path,publication_date:source.publication_date,
        predecessor_source_sha256:source.predecessor_source_sha256??null,edition_audit:'inherited source record; unresolved audits remain pending',
        sources:[{source_id:source.source_id,original_sha256:source.original_sha256}],section_type:section.blocks.length?'example':'other',
        source_spans:section.source_spans.map(({text,...s})=>({...s,sha256:sha256(text)})),
        char_count:[...section.payload].length,token_count:section.token_count,tokenizer:json(root,'g2/rules.json').tokenizer,
        size_exception:section.size_exception,repair_ids,fidelity_patches:result.patches,
        hashes:{original:source.original_sha256,body:section.body_sha256,projection:sha256(section.source_spans.map(s=>s.text).join(''))},
        eligible:eligibility.clean,exclusion_reasons:eligibility.reasons,
        generated:{by:R1_RULE.version,at:plan.generated_at},verified:[{by:E1_RULE.version,at:plan.generated_at}]};
      const bytes='---\n'+Object.entries(meta).map(([k,v])=>`${k}: ${canonical(v)}`).join('\n')+'\n---\n\n'+section.payload+'\n';
      writePrivate(root,file,bytes);files.push(file);
      const row={...eligibility,file,file_sha256:sha256(bytes)};inventory.push(row);paths.push({section,row});
      for(const alias of section.aliases)registry.push({...alias,section_id:section.section_id,source_id:source.source_id});
    }
    const chapters=[...new Set(paths.map(p=>p.section.chapter))];
    for(const chapter of chapters) {
      const path=`r1/canonical/${source.source_id}/${chapter}/index.md`;
      writePrivate(root,path,paths.filter(p=>p.section.chapter===chapter).map(({section:s,row:r})=>`- [${s.section_id.split('/').at(-1)}](${s.section_id.split('/').at(-1)}.md) — ${s.heading_path.join(' › ')}; ${s.blocks.length?'example':'other'}; ${s.token_count} tokens; ${r.file_sha256}`).join('\n')+'\n');files.push(path);
    }
    const path=`r1/canonical/${source.source_id}/index.md`;writePrivate(root,path,chapters.map(c=>`- [${c}](${c}/index.md)`).join('\n')+'\n');files.push(path);
    const selected=seeded(result.sections,manifest.study_id,'source-spotcheck',s=>s.section_id).slice(0,10);
    const packet=`r1/review/${source.source_id}-spotcheck.json`;
    writeJSON(root,packet,{source_id:source.source_id,supervisor_review:'pending',shortfall:Math.max(0,10-selected.length),
      original_path:`g2/inputs/${source.source_id}/original.${source.format}`,original_sha256:source.original_sha256,
      sections:selected.map(s=>({section_id:s.section_id,canonical:inventory.find(r=>r.section_id===s.section_id),spans:s.source_spans,
        repairs:ledger.filter(r=>r.source_id===source.source_id&&r.status==='accepted').map(r=>r.proposal)}))});files.push(packet);packets.push(packet);
  }
  writePrivate(root,'r1/canonical/index.md','---\nokf_version: "0.2"\n---\n\n'+manifest.sources.map(s=>`- [${s.source_id}](${s.source_id}/index.md)`).join('\n')+'\n');
  writeJSON(root,'r1/section-inventory.json',inventory);writeJSON(root,'r1/id-registry.json',registry);
  files.push('r1/canonical/index.md','r1/section-inventory.json','r1/id-registry.json');
  writeJSON(root,'r1/canonical-freeze.json',{gate_freeze_sha256:sha256(readPrivate(root,'r1/gate-freeze.json')),packets,seal:sealFiles(root,files)});
  return {sections:inventory.length,packets:packets.length};
}
export function r1Corpus(root,role) {
  const manifest=json(root,'g2/manifest.json'),results=new Map();
  return json(root,'r1/section-inventory.json').filter(r=>r.role===role).map(r=>{
    if(!results.has(r.source_id))results.set(r.source_id,json(root,`r1/results/${r.source_id}.json`));
    const s=results.get(r.source_id).sections.find(s=>s.section_id===r.section_id);
    if(!s||sha256(s.payload)!==r.payload_sha256||sha256(readPrivate(root,r.file))!==r.file_sha256)throw new Error('R1 corpus drift');
    return {kind:'canonical-section',role,section_id:s.section_id,source_id:r.source_id,payload:s.payload,
      original_sha256:manifest.sources.find(s=>s.source_id===r.source_id).original_sha256};
  });
}
export function buildR1Indexes(root,python,model) {
  verifySeal(root,json(root,'r1/canonical-freeze.json').seal);
  const pin=json(root,'g2/rules.json').tokenizer;
  if(canonical(encode(python,model,'pin'))!==canonical(pin))throw new Error('E5 pin drift');
  const files=[],indexes=[],cache=new Map();
  for(const dir of ['section-index','probe-index'])for(const row of json(root,`g2/${dir}/index.json`).rows)cache.set(sha256(row.payload),row.embedding);
  const titles=json(root,'g2/manifest.json').sources.flatMap(s=>json(root,`r1/results/${s.source_id}.json`).sections.flatMap(s=>s.heading_path));
  for(const role of ['study','probe']) {
    const sections=r1Corpus(root,role),prefix=`r1/${role==='study'?'section-index':'probe-index'}`,embeddings=[];
    for(let i=0;i<sections.length;i+=48) {
      const group=sections.slice(i,i+48),path=`${prefix}/batch-${i}.json`,binding=sha256(canonical({pin,payloads:group.map(s=>sha256(s.payload))}));
      let batch;
      if(existsSync(safePath(root,path))) {batch=json(root,path);if(batch.binding!==binding)throw new Error('embedding batch drift');}
      else {
        const missing=group.filter(s=>!cache.has(sha256(s.payload)));
        const encoded=missing.length?encode(python,model,'embed',missing.map(s=>s.payload)):[];
        missing.forEach((s,j)=>cache.set(sha256(s.payload),encoded[j]));
        batch={binding,rows:group.map(s=>cache.get(sha256(s.payload)))};writeJSON(root,path,batch);
      }
      embeddings.push(...batch.rows);files.push(path);
      console.error(canonical({role,embedded:Math.min(i+48,sections.length),total:sections.length}));
    }
    const index=buildIndex(sections,embeddings,{role,pin,identifiers:[...json(root,'g2/privacy-identifiers.json'),...titles]});
    verifyIndex(index,sections);if(!privacyCheck(root,index.rows.map(r=>canonical(r.descriptor))).passed)throw new Error('R1 descriptor privacy');
    const path=prefix+'/index.json';writeJSON(root,path,index);files.push(path);indexes.push(index);
  }
  disjointIndexes(...indexes);writeJSON(root,'r1/index-freeze.json',{canonical_freeze_sha256:sha256(readPrivate(root,'r1/canonical-freeze.json')),seal:sealFiles(root,files)});
  writeJSON(root,'r1/freeze.json',{implementation_sha256:r1Implementation(),predecessor_sha256:sha256(readPrivate(root,'g2/freeze.json')),
    ...Object.fromEntries(['input','gate','canonical','index'].map(n=>[n+'_freeze_sha256',sha256(readPrivate(root,`r1/${n}-freeze.json`))])),
    feasibility:json(root,'r1/e1.json').passed,completion:'local E1 evaluation; CI and unresolved evidence remain pending'});
  return {indexes:indexes.map(i=>i.sha256)};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  process.umask(0o077);const [mode,root,python,model]=process.argv.slice(2);
  const fn={prepare:prepareR1,evaluate:runR1,canonical:writeR1Canonical,index:buildR1Indexes}[mode];
  if(!fn)throw new Error('unknown R1 mode');console.log(canonical(fn(root,python,model)));
}
