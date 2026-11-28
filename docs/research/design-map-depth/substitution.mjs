// Targeted continuation: frozen sources are referenced, never rebuilt or sampled.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, lstatSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonical, sha256, safePath, readPrivate, seeded } from './extract.mjs';
import { json, rows, writeJSON, writePrivate, sealFiles, verifySeal } from './library.mjs';
import { encode, evaluateHeading } from './g2-pipeline.mjs';
import { evaluateR1 } from './r1-pipeline.mjs';
import { countRequests } from './canonical-sections.mjs';
import { cleanSections, evaluateE1 } from './experiment-gate.mjs';
import { repairQueue, checkAttempt, proposeRepair } from './structure-repairs.mjs';
import { normalizedTitle } from './heading-coverage.mjs';
import { buildIndex, verifyIndex, disjointIndexes } from './section-index.mjs';
import { scanPayload } from './privacy.mjs';
const helper=n=>fileURLToPath(new URL(n,import.meta.url));
export const SUB_RULE=Object.freeze({version:'S2-sub/1',frozen_sources:6,new_study:4,new_probes:2,
  prior_proposals:517,remaining_proposals:83,total_ceiling:600,markdown:'one file per chapter; LF only; complete blocks',
  quota_order:'replace in active R1 roster order',spotcheck:'one per new source, then seeded remainder to ten',baseline:'pending'});
const same=(a,b,why)=>{if(canonical(a)!==canonical(b))throw new Error(why);};
export const implementation=()=>sha256(canonical(['substitution.mjs','markdown-input.py','canonical-input.py','epub-headings.py',
  'canonical-sections.mjs','heading-coverage.mjs','heading-g2.mjs','structure-repairs.mjs','experiment-gate.mjs',
  'r1-pipeline.mjs','section-index.mjs','section-encode.py'].map(n=>[n,sha256(readFileSync(helper(n)))])));
export function evaluate(input,source,counts) {
  const result=evaluateR1(input,source,counts);
  if(source.format==='markdown') {
    for(const section of result.sections) {
      section.body=input.units.slice(section.start,section.end).map(u=>u.body).join('');
      section.body_sha256=sha256(section.body);
      section.payload=`${source.source_id} › ${section.heading_path.join(' › ')}\n${section.body}`;
    }
    result.clean=cleanSections(input,result);
  }
  return result;
}
export function roster(previous,substitutes) {
  if(substitutes.length!==4||new Set(substitutes.map(s=>s.replaces)).size!==4)throw new Error('four distinct replacement slots required');
  const result=previous.map(s=>{
    const replacement=substitutes.find(n=>n.replaces===s.source_id);
    if(replacement&&replacement.era!==s.cohort)throw new Error('substitution era drift');
    return replacement?{source_id:replacement.source_id,cohort:s.cohort}:s;
  });
  if(substitutes.some(s=>!previous.some(p=>p.source_id===s.replaces)))throw new Error('unknown replaced slot');
  evaluateE1(result,[]);return result;
}
export function prepare(root,python,model) {
  for(const stage of ['input','gate','canonical','index'])verifySeal(root,json(root,`r1/${stage}-freeze.json`).seal);
  const intake=json(root,'s2sub/intake.json'),old=json(root,'g2/manifest.json'),prior=json(root,'r1/plan.json');
  const active=roster(prior.roster,intake.filter(s=>s.role==='study'));
  const sources=active.map(s=>intake.find(n=>n.source_id===s.source_id)??{...old.sources.find(n=>n.source_id===s.source_id),frozen:true})
    .concat(intake.filter(s=>s.role==='probe'));
  if(sources.filter(s=>s.frozen).length!==6||sources.filter(s=>s.role==='probe').length!==2)throw new Error('continuation roster mismatch');
  const pin=encode(python,model,'pin');same(pin,json(root,'g2/rules.json').tokenizer,'E5 pin drift');
  const files=['s2sub/intake.json'];
  for(const s of sources.filter(s=>!s.frozen)) {
    const path=`s2sub/inputs/${s.source_id}/input.json`;
    if(s.format==='markdown') {
      const input=JSON.parse(execFileSync('python3',['-I','-B',helper('markdown-input.py')],{
        input:JSON.stringify(s.files.map(f=>safePath(root,f.path))),encoding:'utf8',maxBuffer:128*1024*1024}));
      s.original_sha256=input.original.original_sha256;
      if(!existsSync(safePath(root,path)))writeJSON(root,path,input);else same(json(root,path),input,'Markdown extraction drift');
      for(const f of s.files){if(sha256(readPrivate(root,f.path))!==f.sha256)throw new Error('probe original drift');files.push(f.path);}
    }else {
      if(sha256(readPrivate(root,s.original_path))!==s.original_sha256)throw new Error('original drift');files.push(s.original_path);
    }
    const input=json(root,path);
    if(input.original.original_sha256!==s.original_sha256)throw new Error('extraction original mismatch');
    files.push(path);
  }
  writeJSON(root,'s2sub/manifest.json',{study_id:old.study_id,baseline_sha:null,roster:active,sources});files.push('s2sub/manifest.json');
  writeJSON(root,'s2sub/rules.json',{rule:SUB_RULE,pin,generated_at:new Date().toISOString(),
    predecessor_sha256:sha256(readPrivate(root,'r1/freeze.json')),implementation_sha256:implementation()});files.push('s2sub/rules.json');
  writeJSON(root,'s2sub/input-freeze.json',{seal:sealFiles(root,files)});
  return {frozen:6,substitutes:4,probes:2};
}
export function repair(input,entry) {
  const proposal=proposeRepair(input,entry,{}),after=structuredClone(input);
  after.units.splice(entry.start,entry.end-entry.start,...proposal.after);
  const headings=new Map(input.heading.headings.map(h=>[h.id,h]));
  after.heading.headings=after.units.filter(u=>u.type==='heading').map((u,position)=>headings.has(u.heading_id)?{...headings.get(u.heading_id),position}:
    {id:u.heading_id,chapter_id:u.chapter_id,position,title:u.title,locator:u.locator,evidence_sha256:u.evidence_sha256});
  return {proposal,after};
}
export function run(root,python,model) {
  verifySeal(root,json(root,'s2sub/input-freeze.json').seal);
  const manifest=json(root,'s2sub/manifest.json'),files=[],pre=[];
  for(const s of manifest.sources.filter(s=>!s.frozen)) {
    const input=json(root,`s2sub/inputs/${s.source_id}/input.json`),request=countRequests(input,s.source_id);
    const prefix=`s2sub/before/${s.source_id}`;
    const values=existsSync(safePath(root,prefix+'-counts.json'))?json(root,prefix+'-counts.json'):encode(python,model,'count',request.texts);
    const result=evaluate(input,s,request.bind(values));pre.push({input,result});
    if(!existsSync(safePath(root,prefix+'.json'))) {writeJSON(root,prefix+'.json',result);writeJSON(root,prefix+'-counts.json',values);}
    files.push(prefix+'.json',prefix+'-counts.json');
  }
  const queue=repairQueue(pre);
  if(!existsSync(safePath(root,'s2sub/repair-queue.json')))writeJSON(root,'s2sub/repair-queue.json',{queue,rule:SUB_RULE});
  same(json(root,'s2sub/repair-queue.json').queue,queue,'queue drift');files.push('s2sub/repair-queue.json');
  const ledger=[],clean=[];
  for(const s of manifest.sources) {
    if(s.frozen) {
      clean.push(...json(root,'r1/clean-sections.json').filter(c=>c.source_id===s.source_id));continue;
    }
    const {input}=pre.find(p=>p.result.source_id===s.source_id),replacements=new Map();
    for(const entry of queue.filter(q=>q.source_id===s.source_id)) {
      if(ledger.length>=SUB_RULE.remaining_proposals)break;
      checkAttempt(queue,ledger,entry);
      const {proposal:p}=repair(input,entry);
      ledger.push({source_id:s.source_id,section_id:entry.section_id,proposal:518+ledger.length,attempt:1,status:p.diff?'accepted':'unresolved',
        model:'Codex/current-session',effort:null,tokens:null,reported_usd:null,provider_calls:0,
        prompt_sha256:sha256(canonical({rule:SUB_RULE,entry,input_sha256:sha256(canonical(input.units.slice(entry.start,entry.end)))})),...p});
      replacements.set(entry.start,{end:entry.end,units:p.after});
    }
    const after=structuredClone(input);after.units=[];
    for(let i=0;i<input.units.length;) {const p=replacements.get(i);if(p){after.units.push(...p.units);i=p.end;}else after.units.push(input.units[i++]);}
    const old=new Map(input.heading.headings.map(h=>[h.id,h]));
    after.heading.headings=after.units.filter(u=>u.type==='heading').map((u,position)=>old.has(u.heading_id)?{...old.get(u.heading_id),position}:
      {id:u.heading_id,chapter_id:u.chapter_id,position,title:u.title,locator:u.locator,evidence_sha256:u.evidence_sha256});
    const request=countRequests(after,s.source_id),prefix=`s2sub/results/${s.source_id}`;
    const values=existsSync(safePath(root,prefix+'-counts.json'))?json(root,prefix+'-counts.json'):encode(python,model,'count',request.texts);
    const result=evaluate(after,s,request.bind(values)),actual=encode(python,model,'count',result.sections.map(s=>s.payload));
    if(result.sections.some((s,i)=>s.token_count!==actual[i]))throw new Error('payload count drift');
    if(!existsSync(safePath(root,prefix+'.json'))) {
      writeJSON(root,prefix+'.json',result);writeJSON(root,prefix+'-counts.json',values);writeJSON(root,prefix+'-input.json',after);
    }
    files.push(prefix+'.json',prefix+'-counts.json',prefix+'-input.json');
    clean.push(...result.clean.map(c=>({...c,role:s.role})));
    console.error(canonical({source:sha256(s.source_id).slice(0,8),heading:[result.heading.matched,result.heading.denominator],blocks:result.block.failures.length,clean:result.clean.filter(c=>c.clean).length}));
  }
  writeJSON(root,'s2sub/repairs.json',ledger);writeJSON(root,'s2sub/clean-sections.json',clean);
  writeJSON(root,'s2sub/e1.json',evaluateE1(manifest.roster,clean));files.push('s2sub/repairs.json','s2sub/clean-sections.json','s2sub/e1.json');
  writeJSON(root,'s2sub/gate-freeze.json',{input_freeze_sha256:sha256(readPrivate(root,'s2sub/input-freeze.json')),seal:sealFiles(root,files)});
  return {proposals:ledger.length,e1:json(root,'s2sub/e1.json').passed};
}
export function resultFor(root,s) {return json(root,`${s.frozen?'r1':'s2sub'}/results/${s.source_id}.json`);}
export function packetSelection(sources,results,seed) {
  const lists=sources.filter(s=>!s.frozen).map(s=>seeded(results.find(r=>r.source_id===s.source_id).sections,seed,'S2-sub-spotcheck',s=>s.section_id));
  if(lists.some(l=>!l.length))throw new Error('spotcheck source empty');
  const mandatory=lists.map(l=>l[0]),rest=seeded(lists.flatMap(l=>l.slice(1)),seed,'S2-sub-spotcheck',s=>s.section_id);
  return [...mandatory,...rest.slice(0,10-mandatory.length)];
}
export function canonicalize(root) {
  verifySeal(root,json(root,'s2sub/gate-freeze.json').seal);
  const manifest=json(root,'s2sub/manifest.json'),rules=json(root,'s2sub/rules.json'),clean=json(root,'s2sub/clean-sections.json');
  const files=[],inventory=[],registry=[],results=manifest.sources.map(s=>resultFor(root,s));
  for(const s of manifest.sources) {
    const result=results.find(r=>r.source_id===s.source_id);
    if(s.frozen) {
      inventory.push(...json(root,'r1/section-inventory.json').filter(r=>r.source_id===s.source_id));
      registry.push(...json(root,'r1/id-registry.json').filter(r=>r.source_id===s.source_id));continue;
    }
    for(const section of result.sections) {
      const eligibility=clean.find(c=>c.section_id===section.section_id),file=`s2sub/canonical/${section.section_id}.md`;
      const meta={type:'Canonical Source Section',section_id:section.section_id,source_id:s.source_id,title:section.heading_path.at(-1),description:section.heading_path.join(' › '),
        heading_path:section.heading_path,publication_date:s.publication_date??null,date_audit:`s2sub/audits/${s.source_id}.json`,sources:[{source_id:s.source_id,original_sha256:s.original_sha256}],
        section_type:section.blocks.length?'example':'other',source_spans:section.source_spans.map(({text,...span})=>({...span,sha256:sha256(text)})),
        char_count:[...section.payload].length,token_count:section.token_count,tokenizer:rules.pin,size_exception:section.size_exception,
        hashes:{original:s.original_sha256,body:section.body_sha256,projection:sha256(section.source_spans.map(x=>x.text).join(''))},
        repair_ids:json(root,'s2sub/repairs.json').filter(p=>p.source_id===s.source_id&&p.status==='accepted').map(p=>p.proposal),
        eligible:eligibility.clean,exclusion_reasons:eligibility.reasons,generated:{by:SUB_RULE.version,at:rules.generated_at},verified:[{by:'mechanical/E1',at:rules.generated_at}]};
      const bytes='---\n'+Object.entries(meta).map(([k,v])=>`${k}: ${canonical(v)}`).join('\n')+'\n---\n\n'+section.payload+'\n';
      writePrivate(root,file,bytes);files.push(file);inventory.push({...eligibility,file,file_sha256:sha256(bytes)});
      registry.push(...section.aliases.map(a=>({...a,section_id:section.section_id,source_id:s.source_id})));
    }
    const chapters=[...new Set(result.sections.map(s=>s.chapter))];
    for(const ch of chapters) {
      const file=`s2sub/canonical/${s.source_id}/${ch}/index.md`;
      writePrivate(root,file,result.sections.filter(s=>s.chapter===ch).map(s=>`- [${s.section_id.split('/').at(-1)}](${s.section_id.split('/').at(-1)}.md) — ${s.heading_path.join(' › ')}; ${s.blocks.length?'example':'other'}; ${s.token_count} tokens; ${inventory.find(r=>r.section_id===s.section_id).file_sha256}`).join('\n')+'\n');files.push(file);
    }
    const file=`s2sub/canonical/${s.source_id}/index.md`;writePrivate(root,file,chapters.map(c=>`- [${c}](${c}/index.md)`).join('\n')+'\n');files.push(file);
    const packet=`s2sub/review/${s.source_id}-spotcheck.json`,sample=seeded(result.sections,manifest.study_id,'source-spotcheck',s=>s.section_id).slice(0,10);
    writeJSON(root,packet,packetRows(root,sample,manifest,inventory));files.push(packet);
  }
  const file='s2sub/canonical/index.md';writePrivate(root,file,'---\nokf_version: "0.2"\n---\n\n'+manifest.sources.map(s=>`- [${s.source_id}](${s.frozen?'../../r1/canonical/':''}${s.source_id}/index.md)`).join('\n')+'\n');files.push(file);
  writeJSON(root,'s2sub/section-inventory.json',inventory);writeJSON(root,'s2sub/id-registry.json',registry);
  writeJSON(root,'s2sub/review/spotcheck.json',packetRows(root,packetSelection(manifest.sources,results,manifest.study_id),manifest,inventory));
  files.push('s2sub/section-inventory.json','s2sub/id-registry.json','s2sub/review/spotcheck.json');
  writeJSON(root,'s2sub/canonical-freeze.json',{gate_freeze_sha256:sha256(readPrivate(root,'s2sub/gate-freeze.json')),seal:sealFiles(root,files)});
  return {sections:inventory.length};
}
function packetRows(root,sample,manifest,inventory) {
  return {seed:manifest.study_id,supervisor_review:'pending',sections:sample.map(section=>{
    const source=manifest.sources.find(s=>s.source_id===section.source_id);
    return {section_id:section.section_id,canonical:inventory.find(r=>r.section_id===section.section_id),spans:section.source_spans,
      original:source.original_path??source.files,gates:`s2sub/results/${source.source_id}.json`,
      repair_proposals:json(root,'s2sub/repairs.json').filter(p=>p.source_id===source.source_id),size_exception:section.size_exception};
  })};
}
export function corpus(root,role) {
  const manifest=json(root,'s2sub/manifest.json'),results=new Map();
  return json(root,'s2sub/section-inventory.json').filter(r=>r.role===role).map(r=>{
    const source=manifest.sources.find(s=>s.source_id===r.source_id);
    if(!results.has(r.source_id))results.set(r.source_id,resultFor(root,source));
    const section=results.get(r.source_id).sections.find(s=>s.section_id===r.section_id);
    if(sha256(section.payload)!==r.payload_sha256||sha256(readPrivate(root,r.file))!==r.file_sha256)throw new Error('canonical corpus drift');
    return {kind:'canonical-section',role,section_id:r.section_id,source_id:r.source_id,payload:section.payload,original_sha256:source.original_sha256};
  });
}
export function index(root,python,model) {
  verifySeal(root,json(root,'s2sub/canonical-freeze.json').seal);
  const pin=json(root,'s2sub/rules.json').pin;same(encode(python,model,'pin'),pin,'E5 pin drift');
  const cache=new Map(),files=[],indexes=[],manifest=json(root,'s2sub/manifest.json');
  for(const dir of ['section-index','probe-index'])for(const r of json(root,`r1/${dir}/index.json`).rows)cache.set(sha256(r.payload),r.embedding);
  const identifiers=[...json(root,'s2sub/identifiers.json'),...manifest.sources.flatMap(s=>resultFor(root,s).sections.flatMap(r=>r.heading_path))];
  for(const role of ['study','probe']) {
    const sections=corpus(root,role),prefix=`s2sub/${role==='study'?'section-index':'probe-index'}`,embeddings=[];
    for(let i=0;i<sections.length;i+=48) {
      const group=sections.slice(i,i+48),path=`${prefix}/batch-${i}.json`,binding=sha256(canonical({pin,payloads:group.map(s=>sha256(s.payload))}));
      let batch;
      if(existsSync(safePath(root,path))){batch=json(root,path);if(batch.binding!==binding)throw new Error('batch drift');}
      else {
        const missing=group.filter(s=>!cache.has(sha256(s.payload))),encoded=missing.length?encode(python,model,'embed',missing.map(s=>s.payload)):[];
        missing.forEach((s,j)=>cache.set(sha256(s.payload),encoded[j]));batch={binding,rows:group.map(s=>cache.get(sha256(s.payload)))};writeJSON(root,path,batch);
      }
      embeddings.push(...batch.rows);files.push(path);console.error(canonical({role,embedded:Math.min(i+48,sections.length),total:sections.length}));
    }
    const result=buildIndex(sections,embeddings,{role,pin,identifiers});verifyIndex(result,sections);
    if(!privacy(root,result.rows.map(r=>canonical(r.descriptor))).passed)throw new Error('descriptor privacy');
    const path=prefix+'/index.json';writeJSON(root,path,result);files.push(path);indexes.push(result);
  }
  disjointIndexes(...indexes);writeJSON(root,'s2sub/index-freeze.json',{canonical_freeze_sha256:sha256(readPrivate(root,'s2sub/canonical-freeze.json')),seal:sealFiles(root,files)});
  return {indexes:indexes.map(i=>i.sha256)};
}
export function privacy(root,texts) {
  const m=json(root,'s2sub/manifest.json');
  return scanPayload(texts.join('\n'),m.sources.map(s=>json(root,`${s.frozen?'g2':'s2sub'}/inputs/${s.source_id}/input.json`).extracted),json(root,'s2sub/identifiers.json'));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  process.umask(0o077);const [mode,root,python,model]=process.argv.slice(2);
  const fn={prepare,evaluate:run,canonical:canonicalize,index}[mode];if(!fn)throw new Error('unknown continuation mode');
  console.log(canonical(fn(root,python,model)));
}
