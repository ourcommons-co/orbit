// Native corpus conversion is independent of the sealed study pipeline.
import { existsSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { canonical, readPrivate, safePath, seeded, sha256 } from './extract.mjs';
import { json, sealFiles, verifySeal, writePrivate } from './library.mjs';
import { countRequests, SECTION_RULE } from './canonical-sections.mjs';
import { evaluateR1 } from './r1-pipeline.mjs';
import { encode } from './g2-pipeline.mjs';
import { G2_RULE } from './heading-g2.mjs';
import { normalizedTitle } from './heading-coverage.mjs';
import { cleanSections } from './experiment-gate.mjs';
import { R1_RULE, repairQueue, proposeRepair, remainingBlockFlags } from './structure-repairs.mjs';
import { markdownInput } from './corpus-markdown.mjs';

const helper=n=>fileURLToPath(new URL(n,import.meta.url));
const assert=(ok,message)=>{if(!ok)throw new Error(message);};
const eq=(a,b)=>canonical(a)===canonical(b);
const digest=(root,path)=>sha256(readPrivate(root,path));
const implementation=()=>Object.fromEntries(['corpus-native.mjs','corpus-markdown.mjs','canonical-input.py','canonical-sections.mjs',
  'outline-preflight.py','epub-headings.py','convert.py','heading-g2.mjs','heading-coverage.mjs',
  'r1-pipeline.mjs','g2-pipeline.mjs','structure-repairs.mjs','repair-layout.py','section-encode.py','experiment-gate.mjs']
  .map(n=>[n,sha256(readFileSync(helper(n)))]));
function put(root,path,bytes) {
  if(existsSync(safePath(root,path)))assert(readPrivate(root,path).equals(Buffer.from(bytes)),'native checkpoint drift');
  else writePrivate(root,path,bytes);
}
const putJSON=(root,path,value)=>put(root,path,canonical(value)+'\n');
export function sourceVerdict(result) {
  if(!result.character.passed||result.character.coverage<0.98||!result.sections.length)return 'fail';
  return result.heading.passed&&result.block.passed&&result.size.passed?'pass':'pass-with-flags';
}
export function sourceFlags(result) {
  return {heading_unmatched:result.heading.unmatched.length,heading_unassessed:!result.heading.assessed,
    dangling_targets:result.heading.dangling?.length??0,block:result.block.failures.length,size:result.size.failures.length,
    size_exceptions:result.size.exceptions,visual_review:result.sections.filter(s=>!s.eligible).length};
}
export function freezeNative(root,runtime,{tokenize=encode}={}) {
  const path='native-rules.json';
  const rules={version:'canonical-corpus-native/1',heading:G2_RULE,section:SECTION_RULE,repair:R1_RULE,
    caps:{per_source:150,per_flagged_section:2,total:3000},implementation:implementation(),
    tokenizer:tokenize(runtime.python,runtime.model,'pin'),seed:digest(root,'inventory.json'),
    fidelity:'F1 evidence only; no inferred character corrections',legacy:'no validated lossless AZW3/MOBI converter configured'};
  putJSON(root,path,rules);return rules;
}
function parseOriginal(root,source) {
  const base=`sources/${source.source_id}`,original=base+'/isolated/original.'+(source.format==='markdown'?'md':source.format);
  if(source.format==='markdown')return markdownInput(readPrivate(root,original));
  const args=['-I','-B',helper('canonical-input.py'),safePath(root,original)];
  if(source.format==='pdf')args.push(safePath(root,base+'/layout.txt'),safePath(root,base+'/structure.xml'));
  const input=JSON.parse(execFileSync('python3',args,{encoding:'utf8',maxBuffer:256*1024*1024,timeout:120000,stdio:['pipe','pipe','pipe']}));
  // Same G2 filtering: credit only native headings that are actually carried.
  const located=new Set(input.units.filter(u=>u.type==='heading').map(u=>u.heading_id));
  input.heading.headings=input.heading.headings.filter(h=>located.has(h.id)&&normalizedTitle(h.title));
  const accepted=new Set(input.heading.headings.map(h=>h.id));
  for(const u of input.units)if(u.type==='heading'&&!accepted.has(u.heading_id)) {u.type='paragraph';u.body=u.raw;u.level=null;u.title=null;}
  return input;
}
function extractNative(root,source) {
  const base=`sources/${source.source_id}`,path=base+'/conversion.json';
  if(existsSync(safePath(root,path)))return json(root,path);
  const original=base+'/isolated/original.'+(source.format==='markdown'?'md':source.format);
  const bytes=readPrivate(dirname(source.path),source.path.split('/').at(-1));
  assert(sha256(bytes)===source.sha256,'supplied original drift');put(root,original,bytes);
  const files=[original],commands=[];
  if(['mobi','azw3'].includes(source.format)) {
    const outcome={status:'unsupported-format',reason:'no-validated-lossless-conversion-path',original,commands,seal:sealFiles(root,files)};
    putJSON(root,path,outcome);return outcome;
  }
  // Process failures belong to this source; programming, filesystem and pin errors
  // propagate instead of mislabelling a source. A missing executable needs repair.
  try {
    if(source.format==='pdf') {
      for(const [command,args,name] of [
        ['pdftotext',['-layout',safePath(root,original),'-'],'layout.txt'],
        ['pdftohtml',['-xml','-i','-q','-stdout',safePath(root,original)],'structure.xml']]) {
        commands.push({command,options:args.filter(a=>a!==safePath(root,original))});
        const data=execFileSync(command,args,{maxBuffer:256*1024*1024,timeout:120000,stdio:['pipe','pipe','pipe']});
        put(root,base+'/'+name,data);files.push(base+'/'+name);
      }
    }
    const input=parseOriginal(root,source);
    putJSON(root,base+'/raw-input.json',input);files.push(base+'/raw-input.json');
    const layout=source.format==='pdf'?JSON.parse(execFileSync('python3',['-I','-B',helper('repair-layout.py'),safePath(root,base+'/structure.xml')],
      {encoding:'utf8',maxBuffer:64*1024*1024,timeout:120000,stdio:['pipe','pipe','pipe']})):{};
    putJSON(root,base+'/layout.json',layout);files.push(base+'/layout.json');
  } catch(error) {
    if(error.code==='ENOENT'||!(typeof error.status==='number'||error.signal||error instanceof TypeError))throw error;
    const diagnostics={status:error.status??null,signal:error.signal??null,message:error.message,stderr:error.stderr?.toString()??null};
    putJSON(root,base+'/conversion-error.json',diagnostics);files.push(base+'/conversion-error.json');
    const outcome={status:'fail',reason:'native-conversion-failed',original,commands,seal:sealFiles(root,files)};
    putJSON(root,path,outcome);return outcome;
  }
  const outcome={status:'converted',original,commands,seal:sealFiles(root,files)};
  putJSON(root,path,outcome);return outcome;
}
function evaluate(input,source,values) {
  const result=evaluateR1(input,source,countRequests(input,source.source_id).bind(values));
  if(input.original.format==='markdown') {
    for(const section of result.sections) {
      section.body=input.units.slice(section.start,section.end).map(u=>u.body).join('');
      section.payload=`${source.source_id} › ${section.heading_path.join(' › ')}\n${section.body}`;
      section.body_sha256=sha256(section.body);
    }
    result.clean=cleanSections(input,result);
  }
  return result;
}
export function repairNative(original,queue,layout,limit) {
  assert(Number.isSafeInteger(limit)&&limit>=0&&limit<=Math.min(150,2*queue.length),'native proposal ceiling');
  const input=structuredClone(original),proposals=[],replacements=new Map();
  for(const entry of queue.slice(0,limit)) {
    const prompt={rule:R1_RULE,flags:entry.flags,input_sha256:sha256(canonical(original.units.slice(entry.start,entry.end))),layout_sha256:sha256(canonical(layout))};
    const p=proposeRepair(original,entry,layout);
    proposals.push({proposal:proposals.length+1,attempt:1,source_id:entry.source_id,section_id:entry.section_id,
      prompt,prompt_sha256:sha256(canonical(prompt)),model:'Codex/current-session',effort:null,tokens:null,reported_usd:null,provider_calls:0,
      diff:p.diff,actions:p.actions,verification:p.verification,status:p.diff?'accepted':'unresolved',
      reason:p.diff?'source-bound structure only':'no unique supported heading or complete literal boundary; preserve source'});
    replacements.set(entry.start,{end:entry.end,units:p.after});
  }
  const rebuilt=[];
  for(let i=0;i<input.units.length;) {const p=replacements.get(i);if(p){rebuilt.push(...p.units);i=p.end;}else rebuilt.push(input.units[i++]);}
  input.units=rebuilt;
  const byId=new Map(input.heading.headings.map(h=>[h.id,h]));
  input.heading.headings=input.units.filter(u=>u.type==='heading').map((u,position)=>byId.has(u.heading_id)?{...byId.get(u.heading_id),position}:
    {id:u.heading_id,chapter_id:u.chapter_id,position,title:u.title,locator:u.locator,evidence_sha256:u.evidence_sha256});
  // The inherited PDF procedure only resolves page/layout flags. Markdown/native
  // ambiguity flags remain unchanged without new source-bound evidence.
  if(input.original.format==='pdf')input.block_failures=remainingBlockFlags(input,layout);
  return {input,proposals};
}
function packageFiles(source,result,proposals,rules) {
  const output=new Map(),canonicalFiles=[],registry=[];
  for(const section of result.sections) {
    const eligibility=result.clean.find(s=>s.section_id===section.section_id);
    const meta={type:'Canonical Source Section',source_id:source.source_id,section_id:section.section_id,
      title:section.heading_path.at(-1),description:section.heading_path.join(' › '),heading_path:section.heading_path,
      publication_date:source.publication_date,date_evidence:source.date_evidence,rights:source.rights,
      edition_audit:'original hash identifies edition; unresolved dates remain unknown',section_type:section.blocks.length?'example':'other',
      sources:[{source_id:source.source_id,original_sha256:source.sha256}],
      source_spans:section.source_spans.map(({text,...span})=>({...span,sha256:sha256(text)})),
      token_count:section.token_count,char_count:[...section.payload].length,tokenizer:rules.tokenizer,size_exception:section.size_exception,
      repair_ids:proposals.filter(p=>p.status==='accepted'&&p.actions.some(a=>section.source_spans.some(s=>a.start<s.end&&a.end>s.start))).map(p=>p.proposal),
      fidelity_patches:[],hashes:{original:source.sha256,body:section.body_sha256,projection:sha256(section.source_spans.map(s=>s.text).join(''))},
      eligible:eligibility.clean,exclusion_reasons:eligibility.reasons,
      generated:{by:rules.version,implementation:sha256(canonical(rules.implementation))},verified:[{by:'G1/G2/F1/R1 replay',result_sha256:sha256(canonical(result))}]};
    const path=`canonical/${section.section_id}.md`;
    const bytes='---\n'+Object.entries(meta).map(([k,v])=>`${k}: ${canonical(v)}`).join('\n')+'\n---\n\n'+section.payload+'\n';
    output.set(path,bytes);canonicalFiles.push({path,section_id:section.section_id,sha256:sha256(bytes),payload_sha256:sha256(section.payload)});
    registry.push({section_id:section.section_id,source_spans:meta.source_spans,aliases:section.aliases});
  }
  const chapters=[...new Set(result.sections.map(s=>s.chapter))];
  for(const ch of chapters) output.set(`canonical/${source.source_id}/${ch}/index.md`,result.sections.filter(s=>s.chapter===ch)
    .map(s=>`- [${s.section_id}](${s.section_id.split('/').at(-1)}.md) — ${s.heading_path.join(' › ')}; ${s.blocks.length?'example':'other'}; ${s.token_count} tokens; ${canonicalFiles.find(c=>c.section_id===s.section_id).sha256}`).join('\n')+'\n');
  output.set(`canonical/${source.source_id}/index.md`,chapters.map(ch=>{
    const sections=result.sections.filter(s=>s.chapter===ch),path=`canonical/${source.source_id}/${ch}/index.md`;
    return `- [${ch}](${ch}/index.md) — ${sections[0].heading_path.join(' › ')}; ${sections.length} sections; ${sections.reduce((n,s)=>n+s.token_count,0)} tokens; ${sha256(output.get(path))}`;
  }).join('\n')+'\n');
  output.set(`sources/${source.source_id}/id-registry.json`,canonical(registry)+'\n');
  const selected=seeded(result.sections,rules.seed,'source-spotcheck',s=>s.section_id).slice(0,10);
  output.set(`sources/${source.source_id}/spotcheck.json`,canonical({source_id:source.source_id,supervisor_review:'pending',
    shortfall:Math.max(0,10-selected.length),sections:selected.map(s=>({section_id:s.section_id,canonical:canonicalFiles.find(c=>c.section_id===s.section_id),spans:s.source_spans})),
    original_sha256:source.sha256,result_sha256:sha256(canonical(result))})+'\n');
  return {output,canonicalFiles};
}
export function buildNative(root,source,{runtime,rules,used=0,tokenize=encode}={}) {
  const base=`sources/${source.source_id}`,conversion=extractNative(root,source);
  verifySeal(root,conversion.seal);
  const files=[...conversion.seal.files.map(f=>f[0]),base+'/conversion.json','native-rules.json'];
  const common={version:rules.version,source_id:source.source_id,original:conversion.original,original_sha256:source.sha256,
    mode:'native',proposals:0,sections:0,canonical:[],flags:null,character_coverage:null};
  if(conversion.status!=='converted') {
    const quality={...common,status:conversion.status,reason:conversion.reason,
      gates:Object.fromEntries(['heading','character','block','size','F1'].map(g=>[g,{assessed:false,reason:conversion.reason}])),seal:sealFiles(root,files)};
    putJSON(root,base+'/quality.json',quality);return quality;
  }
  const input=json(root,base+'/raw-input.json'),layout=json(root,base+'/layout.json');
  function values(name,input) {
    const path=base+'/'+name+'.json';
    if(!existsSync(safePath(root,path)))putJSON(root,path,tokenize(runtime.python,runtime.model,'count',countRequests(input,source.source_id).texts));
    files.push(path);return json(root,path);
  }
  const before=evaluate(input,source,values('before-counts',input)),queue=repairQueue([{input,result:before}]);
  const plan={queue,limit:Math.min(150,2*queue.length,3000-used),used_before:used,input_sha256:sha256(canonical(input)),rules_sha256:digest(root,'native-rules.json')};
  assert(plan.limit>=0,'global proposal ceiling');putJSON(root,base+'/repair-plan.json',plan);
  const repaired=repairNative(input,queue,layout,plan.limit);
  const result=evaluate(repaired.input,source,values('counts',repaired.input));
  const actualPath=base+'/payload-counts.json';
  if(!existsSync(safePath(root,actualPath)))putJSON(root,actualPath,tokenize(runtime.python,runtime.model,'count',result.sections.map(s=>s.payload)));
  const actual=json(root,actualPath);assert(eq(result.sections.map(s=>s.token_count),actual),'payload token count drift');
  for(const [name,value] of [['before-result',before],['input',repaired.input],['proposals',repaired.proposals],['result',result],['fidelity-patches',[]]]) {
    putJSON(root,base+'/'+name+'.json',value);files.push(base+'/'+name+'.json');
  }
  files.push(base+'/repair-plan.json',actualPath);
  const {output,canonicalFiles}=packageFiles(source,result,repaired.proposals,rules);
  for(const [path,bytes] of output) {put(root,path,bytes);files.push(path);}
  const quality={...common,status:sourceVerdict(result),reason:sourceVerdict(result)==='fail'?'character-fidelity-or-empty-extraction':null,
    proposals:repaired.proposals.length,sections:result.sections.length,flags:sourceFlags(result),character_coverage:result.character.coverage,
    gates:{heading:result.heading,character:result.character,block:result.block,size:result.size,F1:{assessed:true,patches:0,evidence_only:true}},
    canonical:canonicalFiles,seal:sealFiles(root,files)};
  putJSON(root,base+'/quality.json',quality);return quality;
}
export function checkNative(root,source,quality,{reextract=false}={}) {
  const base=`sources/${source.source_id}`,rules=json(root,'native-rules.json'),conversion=json(root,base+'/conversion.json');
  assert(eq(rules.implementation,implementation()),'native implementation drift');
  verifySeal(root,quality.seal);verifySeal(root,conversion.seal);
  assert(quality.source_id===source.source_id&&quality.original_sha256===source.sha256&&digest(root,conversion.original)===source.sha256,'native original drift');
  if(conversion.status!=='converted') {
    assert(['fail','unsupported-format'].includes(conversion.status)&&quality.status===conversion.status&&quality.reason===conversion.reason&&quality.proposals===0&&quality.sections===0,'conversion outcome drift');
    if(conversion.status==='unsupported-format')assert(['mobi','azw3'].includes(source.format),'unsupported-format drift');
    return;
  }
  const raw=json(root,base+'/raw-input.json');
  if(reextract)assert(eq(raw,parseOriginal(root,source)),'original extraction replay drift');
  const before=evaluate(raw,source,json(root,base+'/before-counts.json'));
  assert(eq(before,json(root,base+'/before-result.json')),'original gate drift');
  const plan=json(root,base+'/repair-plan.json'),queue=repairQueue([{input:raw,result:before}]);
  assert(eq(plan.queue,queue)&&plan.input_sha256===sha256(canonical(raw))&&plan.rules_sha256===digest(root,'native-rules.json'),'repair plan drift');
  assert(plan.limit===Math.min(150,2*queue.length,3000-plan.used_before),'repair budget drift');
  const repaired=repairNative(raw,queue,json(root,base+'/layout.json'),plan.limit);
  assert(eq(repaired.input,json(root,base+'/input.json'))&&eq(repaired.proposals,json(root,base+'/proposals.json')),'repair replay drift');
  assert(eq(json(root,base+'/fidelity-patches.json'),[]),'unexpected unevidenced F1 patch');
  const result=evaluate(repaired.input,source,json(root,base+'/counts.json'));
  assert(eq(result,json(root,base+'/result.json')),'native gate replay drift');
  assert(eq(result.sections.map(s=>s.token_count),json(root,base+'/payload-counts.json')),'payload count drift');
  assert(quality.status===sourceVerdict(result)&&quality.sections===result.sections.length&&quality.proposals===repaired.proposals.length&&
    quality.character_coverage===result.character.coverage&&eq(quality.flags,sourceFlags(result)), 'native verdict drift');
  assert(eq(quality.gates,{heading:result.heading,character:result.character,block:result.block,size:result.size,F1:{assessed:true,patches:0,evidence_only:true}}),'native gate report drift');
  const packaged=packageFiles(source,result,repaired.proposals,rules);
  assert(eq(quality.canonical,packaged.canonicalFiles),'canonical inventory drift');
  for(const [path,bytes] of packaged.output)assert(readPrivate(root,path).toString()===bytes,'canonical packaging drift');
  return result;
}
