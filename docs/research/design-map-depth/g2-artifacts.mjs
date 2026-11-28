import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonical, readPrivate, safePath, sha256 } from './extract.mjs';
import { json, sealFiles, verifySeal, writeJSON } from './library.mjs';
import { encode, implementation } from './g2-pipeline.mjs';
import { buildIndex, disjointIndexes, verifyIndex } from './section-index.mjs';
import { privacyCheck } from './privacy.mjs';

export function corpus(root,role) {
  const manifest=json(root,'g2/manifest.json'), inventory=json(root,'g2/section-inventory.json');
  const results=new Map();
  return inventory.filter(r=>r.role===role).map(row=>{
    if(!results.has(row.source_id))results.set(row.source_id,json(root,`g2/results/${row.source_id}.json`));
    const section=results.get(row.source_id).sections.find(s=>s.section_id===row.section_id);
    if(!section||sha256(readPrivate(root,row.file))!==row.file_sha256||sha256(section.payload)!==row.payload_sha256)throw new Error('canonical corpus drift');
    return {kind:'canonical-section',role,section_id:row.section_id,source_id:row.source_id,payload:section.payload,
      original_sha256:manifest.sources.find(s=>s.source_id===row.source_id).original_sha256};
  });
}
export function buildG2Indexes(root,python,model) {
  verifySeal(root,json(root,'g2/canonical-freeze.json').seal);
  const files=[],indexes=[];
  const identifiers=json(root,'g2/privacy-identifiers.json');
  for(const role of ['study','probe']) {
    const sections=corpus(root,role);
    const prefix=`g2/${role==='study'?'section-index':'probe-index'}`;
    const binding=sha256(canonical({payloads:sections.map(s=>[s.section_id,sha256(s.payload)]),pin:json(root,'g2/rules.json').tokenizer,
      encoder:sha256(readFileSync(new URL('./section-encode.py',import.meta.url)))}));
    const cachePath=prefix+'/embeddings.json';
    let cached;
    if(existsSync(safePath(root,cachePath))) {cached=json(root,cachePath);if(cached.binding!==binding)throw new Error('embedding cache drift');}
    else {cached={binding,rows:encode(python,model,'embed',sections.map(s=>s.payload))};writeJSON(root,cachePath,cached);}
    const result=cached.rows;files.push(cachePath);
    const titles=json(root,'g2/disposition.json').passing.flatMap(id=>json(root,`g2/results/${id}.json`).sections.flatMap(s=>s.heading_path));
    const index=buildIndex(sections,result,{role,pin:json(root,'g2/rules.json').tokenizer,identifiers:[...identifiers,...titles]});
    verifyIndex(index,sections);
    if(!privacyCheck(root,index.rows.map(r=>canonical(r.descriptor))).passed)throw new Error('descriptor privacy failure');
    const path=`g2/${role==='study'?'section-index':'probe-index'}/index.json`;
    if(existsSync(safePath(root,path))) {if(canonical(json(root,path))!==canonical(index))throw new Error('existing index drift');}
    else writeJSON(root,path,index);
    files.push(path);indexes.push(index);
    console.error(canonical({role,sections:sections.length,windows:result.reduce((n,r)=>n+r.windows,0),index_sha256:index.sha256}));
  }
  disjointIndexes(...indexes);
  writeJSON(root,'g2/index-freeze.json',{canonical_freeze_sha256:sha256(readPrivate(root,'g2/canonical-freeze.json')),seal:sealFiles(root,files)});
  writeJSON(root,'g2/freeze.json',{implementation_sha256:implementation(),input_freeze_sha256:sha256(readPrivate(root,'g2/input-freeze.json')),
    gate_freeze_sha256:sha256(readPrivate(root,'g2/gate-freeze.json')),canonical_freeze_sha256:sha256(readPrivate(root,'g2/canonical-freeze.json')),
    index_freeze_sha256:sha256(readPrivate(root,'g2/index-freeze.json')),completion:'source gates determine feasibility; partial passing corpus never licenses S2'});
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  process.umask(0o077);buildG2Indexes(...process.argv.slice(2));
}
