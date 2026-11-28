// Private corpus checkpoints. Source content is data; nothing here executes it.
import { appendFileSync, chmodSync, closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { canonical, readPrivate, safePath, sha256 } from './extract.mjs';
import { json, rows, sealFiles, verifySeal, writePrivate } from './library.mjs';
import { countRequests } from './canonical-sections.mjs';
import { evaluateR1 } from './r1-pipeline.mjs';
import { verifyFidelityPatch } from './fidelity-patches.mjs';
import { scanPayload, stagedAdditions } from './privacy.mjs';
import { buildNative, checkNative, freezeNative, sourceVerdict, sourceFlags } from './corpus-native.mjs';

export const CORPUS_RULE = Object.freeze({version:'canonical-corpus/1', character_minimum:0.98,
  proposals_per_source:150, proposals_per_flagged_section:2, proposals_total:3000,
  order:'sealed inventory; existing canonical sources first, then root and lexical file order',
  duplicates:'explicit title group or identical hash; EPUB > PDF > MOBI/AZW3; prefer existing canonical evidence on ties',
  era:'unknown unless supported by source evidence', reuse:'unchanged S1 canonical files and sealed evidence; historical repairs do not consume new proposals'});
const helper = name => fileURLToPath(new URL(name,import.meta.url));
const terminal = new Set(['pass','pass-with-flags','fail','unsupported-format']);
const eq = (a,b) => canonical(a) === canonical(b);
const assert = (ok,message) => { if(!ok) throw new Error(message); };
const digest = (root,path) => sha256(readPrivate(root,path));
const readExternal = file => readPrivate(dirname(resolve(file)),basename(file));
const normalize = s => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function put(root,path,bytes) {
  if(existsSync(safePath(root,path))) assert(readPrivate(root,path).equals(Buffer.from(bytes)),'checkpoint bytes changed');
  else writePrivate(root,path,bytes);
}
const putJSON = (root,path,value) => put(root,path,canonical(value)+'\n');
function atomic(root,path,bytes) {
  const file=safePath(root,path),temp=file+'.tmp';
  mkdirSync(dirname(file),{recursive:true,mode:0o700});
  // Never follow a leftover symlink, including after an interrupted rename.
  if(existsSync(temp)) assert(!lstatSync(temp).isSymbolicLink(),'symlink');
  writeFileSync(temp,bytes,{mode:0o600});renameSync(temp,file);
}
function append(root,row) {
  const path=safePath(root,'ledger.jsonl');
  const fd=openSync(path,'a',0o600);
  try { appendFileSync(fd,canonical(row)+'\n');fsyncSync(fd); } finally { closeSync(fd); }
}
export function walk(root) {
  const found=[];
  function visit(prefix) {
    for(const name of readdirSync(prefix?safePath(root,prefix):root).sort()) {
      const path=prefix?prefix+'/'+name:name,file=safePath(root,path),stat=lstatSync(file);
      assert(!stat.isSymbolicLink(),'source symlink');
      if(stat.isDirectory()) visit(path); else if(stat.isFile()) found.push(path);
    }
  }
  visit('');return found;
}
function s1Catalog(study) {
  if(!study) return [];
  const manifest=json(study,'g2/manifest.json');
  const seals=Object.fromEntries(['g2/input','r1/gate','r1/canonical'].map(x=>[x,json(study,x+'-freeze.json').seal]));
  // Only read these immutable bytes. A source is reusable only with all three seals.
  for(const seal of Object.values(seals)) verifySeal(study,seal);
  return manifest.sources.map((s,order)=>({...s,order,reuse:{root:resolve(study),source_id:s.source_id,
    gate_freeze_sha256:digest(study,'r1/gate-freeze.json'),canonical_freeze_sha256:digest(study,'r1/canonical-freeze.json'),
    input_freeze_sha256:digest(study,'g2/input-freeze.json')}}));
}
export function initialize(root,config) {
  mkdirSync(root,{recursive:true,mode:0o700});assert(!lstatSync(root).isSymbolicLink(),'symlink');chmodSync(root,0o700);
  assert(!existsSync(safePath(root,'ledger.jsonl')),'already initialized');
  const reused=s1Catalog(config.study),sources=[],identifiers=[...(config.identifiers??[])];
  for(const [rootOrder,base] of config.roots.entries()) for(const relative of walk(base)) {
    const path=resolve(base,relative),bytes=readExternal(path),hash=sha256(bytes),extension=extname(path).toLowerCase().slice(1);
    const decision=config.decisions?.[path]??{},native=reused.find(s=>s.original_sha256===hash);
    const format=extension==='md'||extension==='txt'?'markdown':extension;
    const supported=['pdf','epub','azw3','mobi','md'].includes(extension)||(extension==='txt'&&decision.include===true);
    const included=decision.exclude?false:supported;
    const source_id=native?.source_id??'SRC-'+hash.slice(0,20);
    sources.push({source_id,path,format,size:bytes.length,sha256:hash,in_scope:included,
      reason:decision.exclude??(included?'source original':'supporting artifact; not a document source'),
      title_group:decision.title_group??(format==='markdown'?path:normalize(basename(path,extname(path)))),
      map_codes:decision.map_codes??[],map_match:decision.map_match??'no confirmed source binding',
      era:decision.era??'unknown',publication_date:decision.publication_date??null,date_evidence:decision.date_evidence??null,
      rights:decision.rights??'not audited; private use only; no redistribution grant',
      reuse:native?.reuse??null,reuse_order:native?.order??null,root_order:rootOrder});
    identifiers.push(path,basename(path),basename(path,extname(path)));
  }
  const preference={epub:0,pdf:1,mobi:2,azw3:2,markdown:0};
  const candidates=sources.filter(s=>s.in_scope).sort((a,b)=>preference[a.format]-preference[b.format]||Number(!!b.reuse)-Number(!!a.reuse)||a.root_order-b.root_order||a.path.localeCompare(b.path));
  const groups=[];
  for(const s of candidates) {
    const matched=groups.filter(g=>g.some(k=>k.sha256===s.sha256||k.title_group===s.title_group));
    const merged=[...matched.flat(),s].sort((a,b)=>candidates.indexOf(a)-candidates.indexOf(b));
    for(const group of matched)groups.splice(groups.indexOf(group),1);
    groups.push(merged);
  }
  for(const [preferred,...duplicates] of groups)for(const s of duplicates) {
    s.in_scope=false;s.duplicate_of=preferred.source_id;
    s.reason=s.sha256===preferred.sha256?'identical bytes':'same confirmed title group; preferred format or existing canonical evidence';
  }
  sources.sort((a,b)=>(a.reuse_order??1e6)-(b.reuse_order??1e6)||a.root_order-b.root_order||a.path.localeCompare(b.path));
  const ids=sources.filter(s=>s.in_scope).map(s=>s.source_id);
  assert(new Set(ids).size===ids.length,'duplicate source IDs');
  const inventory={version:CORPUS_RULE.version,rule:CORPUS_RULE,sources};
  putJSON(root,'inventory.json',inventory);putJSON(root,'privacy-identifiers.json',[...new Set(identifiers)]);
  putJSON(root,'config.json',config);
  putJSON(root,'inventory-freeze.json',{seal:sealFiles(root,['inventory.json','privacy-identifiers.json','config.json'])});
  // Publish the complete initial ledger in one rename. A setup interrupted before
  // publication may repeat only byte-identical inventory/configuration writes.
  atomic(root,'ledger.jsonl',sources.filter(s=>s.in_scope).map(s=>canonical({source_id:s.source_id,status:'pending',original_sha256:s.sha256})).join('\n')+'\n');
  return progress(root);
}
export function ledger(root) {
  const inventory=json(root,'inventory.json');verifySeal(root,json(root,'inventory-freeze.json').seal);
  const sources=inventory.sources.filter(s=>s.in_scope),latest=new Map(),events=rows(root,'ledger.jsonl');
  for(const row of events) {
    const source=sources.find(s=>s.source_id===row.source_id),prior=latest.get(row.source_id);
    assert(source&&source.sha256===row.original_sha256,'ledger source mismatch');
    assert(['pending','in_progress',...terminal].includes(row.status),'unknown ledger status');
    assert(!prior||!terminal.has(prior.status),'terminal ledger was appended again');
    assert(prior?row.status!=='pending':row.status==='pending','invalid ledger transition');
    latest.set(row.source_id,row);
  }
  assert(latest.size===sources.length,'ledger inventory incomplete');return {sources,latest};
}
export function progress(root) {
  const {sources,latest}=ledger(root),counts={};
  for(const row of latest.values()) counts[row.status]=(counts[row.status]??0)+1;
  return {sources:sources.length,counts,proposals:[...latest.values()].reduce((n,r)=>n+(r.proposals??0),0),done:existsSync(safePath(root,'DONE'))};
}
function validateBindings(root,entries,bindings) {
  assert(Array.isArray(entries)&&Array.isArray(bindings)&&bindings.length,'explicit bindings required');
  const sources=json(root,'inventory.json').sources.filter(s=>s.in_scope),bound=new Map();
  for(const b of bindings) {
    const source=sources.find(s=>s.source_id===b.source_id);
    assert(source&&!source.map_codes.length&&!bound.has(b.source_id),'invalid supplementary source binding');
    assert(typeof b.book==='string'&&b.book&&typeof b.reason==='string'&&b.reason.trim(),'binding evidence required');
    const codes=[...new Set(entries.filter(e=>e.citations?.some(c=>c.book===b.book)).map(e=>e.code))].sort();
    assert(codes.length&&codes.every(c=>typeof c==='string'&&c),'binding has no cited map entries');
    bound.set(b.source_id,codes);
  }
  return bound;
}
function replayBindings(root) {
  if(!existsSync(safePath(root,'map-bindings/freeze.json')))return null;
  const freeze=json(root,'map-bindings/freeze.json');verifySeal(root,freeze.seal);
  assert(freeze.inventory_sha256===digest(root,'inventory.json'),'binding inventory drift');
  const bound=validateBindings(root,json(root,'map-bindings/index.json'),json(root,'map-bindings/aliases.json'));
  return {bound,sha256:digest(root,'map-bindings/freeze.json')};
}
// Supplement provenance instead of editing the frozen inventory or canonical bytes.
export function bindMap(root,{map_index,bindings}) {
  assert(!existsSync(safePath(root,'DONE')),'completed corpus cannot acquire new bindings');
  const bytes=readExternal(map_index);validateBindings(root,JSON.parse(bytes),bindings);
  put(root,'map-bindings/index.json',bytes);
  putJSON(root,'map-bindings/aliases.json',bindings);
  putJSON(root,'map-bindings/freeze.json',{inventory_sha256:digest(root,'inventory.json'),
    seal:sealFiles(root,['map-bindings/index.json','map-bindings/aliases.json'])});
  const result=replayBindings(root);snapshot(root);
  return {bound_sources:result.bound.size,binding_sha256:result.sha256};
}
export function verdict(result) {
  return sourceVerdict(result);
}
function flags(result) {
  return sourceFlags(result);
}
function sealedCopy(root,study,seal,path,destination) {
  const tuple=seal.files.find(f=>f[0]===path),bytes=readPrivate(study,path);
  assert(tuple&&tuple[1]===bytes.length&&tuple[2]===sha256(bytes),'predecessor source evidence drift');
  put(root,destination,bytes);return destination;
}
function checkReuse(root,source,quality) {
  const base=`sources/${source.source_id}`,input=json(root,base+'/input.json'),stored=json(root,base+'/result.json');
  for(const [p,key] of [['g2/input-freeze.json','input_freeze_sha256'],['r1/gate-freeze.json','gate_freeze_sha256'],['r1/canonical-freeze.json','canonical_freeze_sha256']]) {
    assert(digest(root,`${base}/predecessor/${p}`)===source.reuse[key],'copied predecessor freeze drift');
    const seal=json(root,`${base}/predecessor/${p}`).seal;
    for(const [original,size,hash] of seal.files) {
      const targets=[];
      if(original.startsWith(`g2/inputs/${source.source_id}/`)||original==='repairs/structure-repairs.jsonl')targets.push(`${base}/predecessor/${original}`);
      if(original===`r1/results/${source.source_id}-input.json`)targets.push(base+'/input.json');
      if(original===`r1/results/${source.source_id}-counts.json`)targets.push(base+'/counts.json');
      if(original===`r1/results/${source.source_id}.json`)targets.push(base+'/result.json');
      if(original.startsWith(`r1/canonical/${source.source_id}/`))targets.push(original.replace(/^r1\//,''));
      for(const target of targets) {
        const bytes=readPrivate(root,target);assert(bytes.length===size&&sha256(bytes)===hash,'copied sealed evidence drift');
      }
    }
  }
  const patches=json(root,base+'/fidelity-patches.json').map(p=>verifyFidelityPatch(safePath(root,base+'/predecessor'),p,
    {source_id:source.source_id,original_sha256:source.sha256,original_path:`g2/inputs/${source.source_id}/original.${source.format}`,layout_path:p.extraction_path}));
  assert(eq(patches,stored.patches),'F1 evidence replay drift');
  const values=json(root,base+'/counts.json'),counts=countRequests(input,source.source_id).bind(values);
  const replay=evaluateR1(input,{source_id:source.source_id},counts,stored.patches);
  assert(eq(stored,replay),'source gate replay drift');
  assert(quality.status===verdict(replay)&&eq(quality.flags,flags(replay)),'quality verdict drift');
  assert(quality.sections===replay.sections.length,'section count drift');
  assert(digest(root,quality.original)===source.sha256,'isolated original drift');
  for(const s of replay.sections) {
    const entry=quality.canonical.find(e=>e.section_id===s.section_id);
    assert(entry&&entry.payload_sha256===sha256(s.payload),'canonical payload binding');
    const bytes=readPrivate(root,entry.path).toString();
    assert(sha256(bytes)===entry.sha256&&bytes.endsWith('\n---\n\n'+s.payload+'\n'),'canonical bytes drift');
  }
  verifySeal(root,quality.seal);return replay;
}
export function reuseSource(root,source) {
  const study=source.reuse.root,id=source.source_id,base=`sources/${id}`;
  const freezeFiles=['g2/input-freeze.json','r1/gate-freeze.json','r1/canonical-freeze.json'];
  for(const [i,key] of ['input_freeze_sha256','gate_freeze_sha256','canonical_freeze_sha256'].entries())
    assert(digest(study,freezeFiles[i])===source.reuse[key],'predecessor freeze drift');
  const [inputSeal,gateSeal,canonicalSeal]=freezeFiles.map(p=>json(study,p).seal),files=[],canonicalFiles=[];
  // The isolated directory starts empty; original is its first file. Never parse in the supplier's directory.
  const original=`${base}/isolated/original.${source.format}`,bytes=readExternal(source.path);
  assert(sha256(bytes)===source.sha256,'supplied original drift');put(root,original,bytes);files.push(original);
  for(const p of freezeFiles) {put(root,`${base}/predecessor/${p}`,readPrivate(study,p));files.push(`${base}/predecessor/${p}`);}
  for(const [from,to] of [[`r1/results/${id}-input.json`,'input.json'],[`r1/results/${id}-counts.json`,'counts.json'],[`r1/results/${id}.json`,'result.json']])
    files.push(sealedCopy(root,study,gateSeal,from,`${base}/${to}`));
  // Keep the complete source conversion evidence, layouts, proposal ledger and F1 backing files.
  for(const [p] of inputSeal.files.filter(([p])=>p.startsWith(`g2/inputs/${id}/`)))
    files.push(sealedCopy(root,study,inputSeal,p,`${base}/predecessor/${p}`));
  const proposalFile='repairs/structure-repairs.jsonl';
  files.push(sealedCopy(root,study,gateSeal,proposalFile,`${base}/predecessor/${proposalFile}`));
  const patches=rows(study,'repairs/fidelity-patches.jsonl').filter(p=>p.source===id);
  putJSON(root,base+'/fidelity-patches.json',patches);files.push(base+'/fidelity-patches.json');
  const copied=new Set();
  function copyReferences(value) {
    if(Array.isArray(value)) {value.forEach(copyReferences);return;}
    if(!value||typeof value!=='object')return;
    for(const [k,v] of Object.entries(value)) {
      if((k.endsWith('_path')||k==='path')&&typeof v==='string'&&!copied.has(v)) {
        copied.add(v);const destination=`${base}/predecessor/${v}`,data=readPrivate(study,v);
        put(root,destination,data);files.push(destination);
        if(v.endsWith('.json'))copyReferences(JSON.parse(data));
      } else if(typeof v==='object') copyReferences(v);
    }
  }
  patches.forEach(copyReferences);
  const result=json(root,base+'/result.json');
  for(const [p] of canonicalSeal.files.filter(([p])=>p.startsWith(`r1/canonical/${id}/`))) {
    const target=p.replace(/^r1\//,'');files.push(sealedCopy(root,study,canonicalSeal,p,target));
    const section=result.sections.find(s=>target===`canonical/${s.section_id}.md`);
    if(section) canonicalFiles.push({section_id:section.section_id,path:target,sha256:digest(root,target),payload_sha256:sha256(section.payload)});
  }
  const quality={version:CORPUS_RULE.version,source_id:id,original,original_sha256:source.sha256,status:verdict(result),
    mode:'reused-S1-unchanged',proposals:0,historical_proposals:rows(study,proposalFile).filter(p=>p.source_id===id).length,
    sections:result.sections.length,flags:flags(result),character_coverage:result.character.coverage,
    canonical:canonicalFiles,seal:sealFiles(root,files)};
  checkReuse(root,source,quality);putJSON(root,base+'/quality.json',quality);return quality;
}
export function headroom() {
  const reading=JSON.parse(execFileSync(helper('../../../bin/orbit'),['chain','headroom','--json','--provider','codex'],{encoding:'utf8',maxBuffer:4*1024*1024}));
  return reading;
}
export function resumeReuse(root,{limit=5,readHeadroom=headroom}={}) {
  assert(Number.isSafeInteger(limit)&&limit>0,'positive source limit required');
  let processed=0,stop='batch-limit';
  const {sources,latest}=ledger(root);
  for(const source of sources) {
    if(terminal.has(latest.get(source.source_id).status))continue;
    if(processed>=limit)break;
    if(!source.reuse) {stop='native-conversion-pending';break;}
    const reading=readHeadroom();
    if(reading.block?.length||reading.models?.codex?.pct==null) {stop='HEADROOM BLOCK';break;}
    const base=`sources/${source.source_id}`,prior=latest.get(source.source_id);
    if(prior.status==='pending') {
      if(!existsSync(safePath(root,base+'/headroom.json')))putJSON(root,base+'/headroom.json',reading);
      append(root,{source_id:source.source_id,original_sha256:source.sha256,status:'in_progress'});
    }
    const q=existsSync(safePath(root,base+'/quality.json'))?json(root,base+'/quality.json'):reuseSource(root,source);
    checkReuse(root,source,q);
    append(root,{source_id:source.source_id,original_sha256:source.sha256,status:q.status,
      quality_sha256:digest(root,base+'/quality.json'),sections:q.sections,proposals:q.proposals});processed++;
    console.error(canonical({processed,status:q.status,sections:q.sections}));
  }
  snapshot(root);return {processed,stop,...progress(root)};
}
export function resumeNative(root,{limit=5,readHeadroom=headroom,runtime=json(root,'runtime.json'),tokenize}={}) {
  assert(Number.isSafeInteger(limit)&&limit>0,'positive source limit required');
  const {sources,latest}=ledger(root);
  let rules,processed=0,stop='batch-limit',used=progress(root).proposals;
  for(const source of sources) {
    if(terminal.has(latest.get(source.source_id).status))continue;
    if(processed>=limit)break;
    const reading=readHeadroom();
    if(reading.block?.length||reading.models?.codex?.pct==null) {stop='HEADROOM BLOCK';break;}
    const base=`sources/${source.source_id}`,prior=latest.get(source.source_id);
    if(!source.reuse&&!rules)rules=freezeNative(root,runtime,{tokenize});
    if(prior.status==='pending') {
      if(!existsSync(safePath(root,base+'/headroom.json')))putJSON(root,base+'/headroom.json',reading);
      append(root,{source_id:source.source_id,original_sha256:source.sha256,status:'in_progress'});
    }
    const q=existsSync(safePath(root,base+'/quality.json'))?json(root,base+'/quality.json'):
      source.reuse?reuseSource(root,source):buildNative(root,source,{runtime,rules,used,tokenize});
    if(source.reuse)checkReuse(root,source,q);else checkNative(root,source,q);
    append(root,{source_id:source.source_id,original_sha256:source.sha256,status:q.status,
      quality_sha256:digest(root,base+'/quality.json'),sections:q.sections,proposals:q.proposals});
    used+=q.proposals;processed++;
    console.error(canonical({processed,status:q.status,sections:q.sections,proposals:q.proposals,total_proposals:used}));
  }
  snapshot(root);return {processed,stop,...progress(root)};
}
export function reproduce(root,{reextract=false}={}) {
  const {sources,latest}=ledger(root),manifest=[];
  const bindings=replayBindings(root);
  let used=0;
  for(const s of sources) {
    const row=latest.get(s.source_id),base=`sources/${s.source_id}`;
    let quality=null;
    if(terminal.has(row.status)) {
      assert(digest(root,base+'/quality.json')===row.quality_sha256,'quality hash drift');
      quality=json(root,base+'/quality.json');
      if(s.reuse)checkReuse(root,s,quality);else {
        checkNative(root,s,quality,{reextract});
        if(existsSync(safePath(root,base+'/repair-plan.json')))assert(json(root,base+'/repair-plan.json').used_before===used,'global proposal accounting drift');
      }
      assert(row.status===quality.status&&row.sections===quality.sections&&row.proposals===quality.proposals,'ledger verdict drift');
      used+=quality.proposals;assert(used<=CORPUS_RULE.proposals_total,'global proposal ceiling');
    }
    manifest.push({source_id:s.source_id,status:row.status,original_sha256:s.sha256,format:s.format,era:s.era,
      map_codes:bindings?.bound.get(s.source_id)??s.map_codes,rights:s.rights,quality_sha256:row.quality_sha256??null,sections:quality?.sections??0,
      proposals:quality?.proposals??0,flags:quality?.flags??null,reason:quality?.reason??null,
      index_sha256:quality?.sections?digest(root,`canonical/${s.source_id}/index.md`):null});
  }
  const aggregate=field=>Object.fromEntries([...new Set(manifest.map(s=>s[field]))].sort().map(v=>[v,manifest.filter(s=>s[field]===v).length]));
  const counts={status:aggregate('status'),format:aggregate('format'),era:aggregate('era')};
  const pending=manifest.filter(s=>!terminal.has(s.status)).length;
  const report=['# Private canonical corpus',`Sources: ${manifest.length}; remaining: ${pending}.`,
    ...Object.entries(counts).map(([k,v])=>`${k}: ${canonical(v)}`),
    `Sections: ${manifest.reduce((n,s)=>n+s.sections,0)}.`,
    `New repair proposals: ${manifest.reduce((n,s)=>n+s.proposals,0)} / ${CORPUS_RULE.proposals_total}.`,
    'Unknown eras are unaudited. Historical S1 repairs are reused evidence, not new proposals.',
    '## Residual flags',...manifest.filter(s=>s.flags&&Object.values(s.flags).some(Boolean)).map(s=>`${s.source_id}: ${canonical(s.flags)}`),
    '## Failures',...manifest.filter(s=>['fail','unsupported-format'].includes(s.status)).map(s=>`${s.source_id}: ${s.status}; ${s.reason??'character fidelity gate failed'}`),
    'Private only. No source redistribution or experiment readiness is implied.',''].join('\n\n');
  return {manifest:{version:CORPUS_RULE.version,inventory_sha256:digest(root,'inventory.json'),
    ...(bindings?{map_bindings_sha256:bindings.sha256}:{}),complete:pending===0,counts,sources:manifest},report};
}
const rootIndex=manifest=>'---\nokf_version: "0.2"\n---\n\n'+manifest.sources.filter(s=>s.sections).map(s=>`- [${s.source_id}](${s.source_id}/index.md) — ${s.status}; ${s.sections} sections; ${s.index_sha256}`).join('\n')+'\n';
const corpusLog=root=>'# Corpus change log\n\n'+rows(root,'ledger.jsonl').filter(r=>terminal.has(r.status))
  .map((r,i)=>`- ${i+1}: ${r.source_id}; ${r.status}; ${r.sections} sections; quality ${r.quality_sha256}`).join('\n')+'\n';
export function snapshot(root) {
  const {manifest,report}=reproduce(root);
  atomic(root,'manifest.json',canonical(manifest)+'\n');atomic(root,'report.md',report);
  atomic(root,'canonical/index.md',rootIndex(manifest));
  atomic(root,'canonical/log.md',corpusLog(root));
  if(manifest.complete) putJSON(root,'DONE',{manifest_sha256:digest(root,'manifest.json'),report_sha256:digest(root,'report.md')});
  return manifest;
}
export function verify(root,{checkpoint=false}={}) {
  const {manifest,report}=reproduce(root,{reextract:true});
  assert(eq(manifest,json(root,'manifest.json'))&&report===readPrivate(root,'report.md').toString(),'manifest/report reproduction drift');
  assert(rootIndex(manifest)===readPrivate(root,'canonical/index.md').toString(),'root index drift');
  assert(corpusLog(root)===readPrivate(root,'canonical/log.md').toString(),'corpus log drift');
  if(!checkpoint) {
    assert(manifest.complete,'corpus incomplete');
    assert(eq(json(root,'DONE'),{manifest_sha256:digest(root,'manifest.json'),report_sha256:digest(root,'report.md')}),'DONE binding drift');
  }
  return {verified:true,complete:manifest.complete,...progress(root)};
}
export function privacy(root,text=stagedAdditions(process.cwd())) {
  const {sources,latest}=ledger(root),texts=[];
  for(const s of sources) if(terminal.has(latest.get(s.source_id).status)&&existsSync(safePath(root,`sources/${s.source_id}/input.json`)))texts.push(json(root,`sources/${s.source_id}/input.json`).extracted);
  // Format-wide filenames and an ordinary schema noun are not source identifiers.
  // Keep their full private paths and all source shingles in the scan. The sealed
  // raw identifier inventory remains intact for auditing this deterministic rule.
  const generic=new Set(['readme md','index md','document']);
  const identifiers=json(root,'privacy-identifiers.json').filter(s=>!generic.has(normalize(s)));
  return {...scanPayload(text,texts,identifiers),identifier_policy:'distinctive-identifiers/1'};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  process.umask(0o077);
  try {
    const [mode,root,arg]=process.argv.slice(2);let result;
    if(mode==='init')result=initialize(root,JSON.parse(readExternal(arg)));
    else if(mode==='bind-map')result=bindMap(root,JSON.parse(readExternal(arg)));
    else if(mode==='reuse')result=resumeReuse(root,{limit:arg?Number(arg):5});
    else if(mode==='run')result=resumeNative(root,{limit:arg?Number(arg):5});
    else if(mode==='verify')result=verify(root,{checkpoint:arg==='--checkpoint'});
    else if(mode==='status')result=progress(root);
    else if(mode==='privacy') {result=privacy(root);if(!result.passed)process.exitCode=1;}
    else throw new Error('unknown corpus mode');
    console.log(canonical(result));
  } catch(error) {
    // Fail closed without accidentally exporting source paths or payloads in a traceback.
    console.error('corpus command failed; inspect private checkpoint evidence');process.exitCode=1;
  }
}
