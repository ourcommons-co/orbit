// A necessary-condition test can disprove feasibility, never certify layer 1.
// Deliberately generous: all text at the target location, not just headings;
// either extraction representation; arbitrary whitespace repair; no uniqueness
// or hierarchy requirement. A missing label cannot be repaired with markup.
import { existsSync, lstatSync, mkdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { basename, dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonical, readPrivate, safePath, sha256 } from './extract.mjs';
import { json, sealFiles, verifySeal, writeJSON, writePrivate } from './library.mjs';
export const PREFLIGHT_RULE = Object.freeze({
  version:'canonical-outline-upper-bound/1', minimum:0.95,
  normalization:'NFKC-lowercase-sharp-s-sigma-leading-number-whitespace',
  candidates:'all-target-location-text-layout-or-xml',
  missing_reference:'unassessed', success:'not-disproven-is-not-a-pass',
});
export const preflightImplementation = () => sha256(canonical(['outline-preflight.mjs','outline-preflight.py'].map(name =>
  [name,sha256(readFileSync(new URL(name,import.meta.url)))])));
const fold = text => text.normalize('NFKC').toLowerCase().replaceAll('ß','ss').replaceAll('ς','σ');
export const titleProjection = text => {
  const value=fold(text).trim();
  const unnumbered=value.replace(/^(?:(?:chapter|part)\s+)?\d+(?:\.\d+)*[.\s:–—-]*/u,'');
  // A numeral-only chapter label is still an authoritative reference, not an
  // empty string that may match everything or disappear from the denominator.
  return (unnumbered||value).replace(/\s/gu,'');
};
export const sourceProjection = text => fold(text).replace(/\s/gu,'');
export function outlineUpperBound(inventory) {
  if (!inventory || inventory.complete_extraction !== true || !Array.isArray(inventory.references) ||
      !inventory.locations || inventory.location_count !== Object.keys(inventory.locations).length) throw new Error('incomplete extraction inventory');
  const projected = new Map(Object.entries(inventory.locations).map(([key,values]) => {
    if (!Array.isArray(values) || !values.length || values.some(x=>typeof x!=='string')) throw new Error('invalid location');
    return [key,values.map(sourceProjection)];
  }));
  const rows = inventory.references.map((reference,ordinal) => {
    if (typeof reference.title!=='string' || !titleProjection(reference.title) ||
        (!projected.has(reference.location) && !inventory.unresolved_targets?.includes(reference.location))) throw new Error('invalid reference');
    const possible = (projected.get(reference.location)??[]).some(text=>text.includes(titleProjection(reference.title)));
    return {ordinal,reference_sha256:sha256(canonical(reference)),possible,
      reason:possible?'literal-possible-not-verified-heading':projected.has(reference.location)?'non-whitespace-label-absent':'navigation-target-unresolved'};
  });
  const denominator=rows.length, possible=rows.filter(r=>r.possible).length;
  return {schema_version:2,rule_sha256:sha256(canonical(PREFLIGHT_RULE)),inventory_sha256:sha256(canonical(inventory)),
    denominator,possible,upper_bound:denominator?possible/denominator:null,rows,
    verdict:!denominator?'unassessed':possible/denominator<PREFLIGHT_RULE.minimum?'cannot-pass-heading-gate':'not-disproven'};
}

// Only parser-recognized heading/list prefixes can change. Fenced code retains
// exact whitespace. Table punctuation remains in the content projection.
function repairProjection(text) {
  let fence=null; const literal=[], projection=[];
  for (const line of text.replaceAll('\r\n','\n').split('\n')) {
    const marker=/^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (fence) {
      literal.push(line);projection.push(line);
      if (new RegExp(`^ {0,3}${fence[0]}{${fence.length},}\\s*$`).test(line)) fence=null;
    } else if(marker) { fence=marker[1];literal.push(line);projection.push(line); }
    else if (/^(?: {4}|\t)/.test(line)) { literal.push(line);projection.push(line); }
    else projection.push(line.replace(/^ {0,3}#{1,6}\s+/, '').replace(/^ {0,3}(?:[-+*]|\d+[.)])\s+/,''));
  }
  if(fence) throw new Error('unclosed code fence');
  return {content:projection.join('\n').replace(/\s/gu,''),code:literal.join('\n')};
}
export function verifyStructureRepair(before,after) {
  const a=repairProjection(before), b=repairProjection(after);
  if(a.content!==b.content) throw new Error('repair changed non-whitespace content');
  if(a.code!==b.code) throw new Error('repair changed literal code whitespace');
  // Preflight supports heading/list markup only. Table layout needs the future
  // source-cell map verifier; don't certify arbitrary whitespace table repairs.
  const tables=text=>text.split('\n').filter(line=>line.includes('|'));
  if(canonical(tables(before))!==canonical(tables(after))) throw new Error('table repair requires cell-map verifier');
  return {verdict:'content-preserved',before_sha256:sha256(before),after_sha256:sha256(after)};
}

const parser=fileURLToPath(new URL('./outline-preflight.py',import.meta.url));
export function readInventory(root,source) {
  const args=source.format==='pdf'?['pdf',safePath(root,source.layout_path),safePath(root,source.xml_path)]:
    ['epub',safePath(root,source.original_path)];
  if(!['pdf','epub'].includes(source.format)) throw new Error('unsupported format');
  return JSON.parse(execFileSync('python3',['-I','-B',parser,...args],{encoding:'utf8',maxBuffer:64*1024*1024,timeout:120000}));
}

export function preparePreflight(root,previous,reserve) {
  if(existsSync(root)) throw new Error('fresh private root required');
  // Check ancestors before creating the new directory.
  safePath(dirname(root),root.slice(dirname(root).length+1));
  const before=json(previous,'manifest.json'), alternative=json(reserve,'manifest.json');
  verifySeal(previous,json(previous,'source-freeze.json').seal);
  verifySeal(reserve,json(reserve,'source-freeze.json').seal);
  const reserveSources=alternative.sources.filter(s=>!before.sources.some(b=>b.source_id===s.source_id));
  if(reserveSources.length!==1 || !reserveSources[0].in_map) throw new Error('exactly one predeclared book reserve required');
  mkdirSync(root,{mode:0o700});
  const sources=[], files=['input-manifest.json','preflight-rule.json','privacy-identifiers.json'];
  const identifiers=[];
  for(const [input,s,role] of [...before.sources.map(s=>[previous,s,s.in_map?'study':'probe']),[reserve,reserveSources[0],'reserve']]) {
    if(!/^s[0-9]+$/.test(s.source_id)) throw new Error('opaque source ID required');
    const prefix=`originals/${s.source_id}`, format=s.original_path.split('.').at(-1);
    const original_path=`${prefix}/original.${format}`, original=readPrivate(input,s.original_path);
    if(sha256(original)!==s.original_sha256) throw new Error('original hash mismatch');
    // writePrivate creates a fresh per-source directory; no converter reads the
    // supplied original. Native archive parsing reads only this copied original.
    writePrivate(root,original_path,original);files.push(original_path);
    const filename=basename(s.supplied_original_path);
    identifiers.push(s.book,s.supplied_original_path,filename,filename.slice(0,-extname(filename).length));
    const source={source_id:s.source_id,role,format,original_path,original_sha256:s.original_sha256,
      era:s.era,domains:s.domains,in_map:s.in_map,publication_date:s.publication_date,
      predecessor_source_sha256:sha256(canonical(s)),layout_path:null,xml_path:null,
      inventory_path:`preflight/${s.source_id}.json`};
    if(format==='pdf') {
      const folder=s.converted_path.slice(0,s.converted_path.lastIndexOf('/')+1);
      for(const [name,key] of [['layout.txt','layout_path'],['structure.xml','xml_path']]) {
        const path=`converted/${s.source_id}/${name}`;
        writePrivate(root,path,readPrivate(input,folder+name));files.push(path);source[key]=path;
      }
    }
    const inventory=readInventory(root,source);
    writeJSON(root,source.inventory_path,inventory);files.push(source.inventory_path);sources.push(source);
  }
  writeJSON(root,'input-manifest.json',{schema_version:2,artifact:'outline-preflight',study_id:before.study_id,
    baseline_sha:before.baseline_sha,sources,
    predecessor_source_freeze_sha256:sha256(readPrivate(previous,'source-freeze.json')),
    reserve_source_freeze_sha256:sha256(readPrivate(reserve,'source-freeze.json')),
    substitution:{maximum_attempts:1,reserve_source_id:reserveSources[0].source_id,
      selection:'pre-existing-sealed-reserve',target:'first-disproven-study-source-in-manifest-order'}});
  writeJSON(root,'preflight-rule.json',PREFLIGHT_RULE);
  writeJSON(root,'privacy-identifiers.json',identifiers);
  writeJSON(root,'preflight-freeze.json',{schema_version:2,implementation_sha256:preflightImplementation(),seal:sealFiles(root,files)});
  return {verdict:'inputs-frozen-not-evaluated',sources:sources.length};
}

export function calculatePreflight(root) {
  const freeze=json(root,'preflight-freeze.json');verifySeal(root,freeze.seal);
  if(freeze.implementation_sha256!==preflightImplementation() || canonical(json(root,'preflight-rule.json'))!==canonical(PREFLIGHT_RULE)) throw new Error('preflight implementation drift');
  const manifest=json(root,'input-manifest.json');
  const reports=manifest.sources.map(source=>({source_id:source.source_id,role:source.role,
    ...outlineUpperBound(json(root,source.inventory_path))}));
  const failed=reports.filter(r=>r.role==='study' && r.verdict==='cannot-pass-heading-gate');
  const reserve=manifest.sources.find(s=>s.role==='reserve'), target=manifest.sources.find(s=>s.source_id===failed[0]?.source_id);
  const applicable=!!target && target.era!==null && target.era===reserve.era && reserve.in_map && target.domains.every(d=>reserve.domains.includes(d));
  const replacement=reports.find(r=>r.role==='reserve');
  const substitution={attempts:applicable?1:0,replaced:applicable?target.source_id:null,reserve:reserve.source_id,
    eligible:applicable,verdict:applicable?replacement.verdict:'not-applicable',
    remaining_disproven_study_sources:failed.length-(applicable?1:0)+(applicable && replacement.verdict==='cannot-pass-heading-gate'?1:0)};
  return {schema_version:2,artifact:'outline-preflight',reports,substitution,
    verdict:substitution.remaining_disproven_study_sources?'blocked':'incomplete',
    canonical_quality:'not-evaluated',index_status:'not-built',supervisor_status:'not-reviewed'};
}

export function evaluatePreflight(root) {
  const result=calculatePreflight(root);
  writeJSON(root,'preflight-results.json',result);
  const flags=result.reports.flatMap(report=>report.rows.filter(r=>!r.possible).map(row=>({
    source_id:report.source_id,ordinal:row.ordinal,reference_sha256:row.reference_sha256,
    reason:'unmatched-toc-heading',disposition:'content-or-locator-change-required',proposals:0})));
  writeJSON(root,'repairs/queue.json',{schema_version:2,flags,proposal_ceiling:flags.length*2,
    attempts:0,provider_calls:0,reported_usd:null,reason:'No structure-only proposal can insert absent non-whitespace content.'});
  writeJSON(root,'preflight-result-freeze.json',{schema_version:2,
    input_freeze_sha256:sha256(readPrivate(root,'preflight-freeze.json')),
    seal:sealFiles(root,['preflight-results.json','repairs/queue.json'])});
  return publicPreflight(root);
}

export function publicPreflight(root) {
  const result=json(root,'preflight-results.json');
  return {schema_version:2,artifact:'outline-preflight',version:PREFLIGHT_RULE.version,
    input_freeze_sha256:sha256(readPrivate(root,'preflight-freeze.json')),
    result_freeze_sha256:sha256(readPrivate(root,'preflight-result-freeze.json')),
    verdict:result.verdict,substitution_attempts:result.substitution.attempts,
    remaining_disproven_study_sources:result.substitution.remaining_disproven_study_sources,
    rates:result.reports.map(r=>({source_id_hash:sha256(r.source_id),role:r.role,denominator:r.denominator,
      possible:r.possible,upper_bound:r.upper_bound,verdict:r.verdict}))};
}

export function verifyPublicPreflight(record) {
  const fields=['schema_version','artifact','version','input_freeze_sha256','result_freeze_sha256','verdict',
    'substitution_attempts','remaining_disproven_study_sources','rates'];
  const exact=(value,keys)=>value && typeof value==='object' && !Array.isArray(value) &&
    canonical(Object.keys(value).sort())===canonical([...keys].sort());
  const hash=value=>typeof value==='string' && /^[a-f0-9]{64}$/.test(value);
  if(!exact(record,fields) || record.schema_version!==2 || record.artifact!=='outline-preflight' || record.version!==PREFLIGHT_RULE.version ||
    !hash(record.input_freeze_sha256) || !hash(record.result_freeze_sha256) || !Array.isArray(record.rates) ||
    !['blocked','incomplete'].includes(record.verdict) || ![0,1].includes(record.substitution_attempts)) throw new Error('invalid public preflight');
  const seen=new Set();
  for(const row of record.rates) {
    if(!exact(row,['source_id_hash','role','denominator','possible','upper_bound','verdict']) || !hash(row.source_id_hash) || seen.has(row.source_id_hash) ||
      !['study','probe','reserve'].includes(row.role) || !Number.isSafeInteger(row.denominator) || row.denominator<0 ||
      !Number.isSafeInteger(row.possible) || row.possible<0 || row.possible>row.denominator ||
      row.upper_bound!==(row.denominator?row.possible/row.denominator:null) ||
      row.verdict!==(!row.denominator?'unassessed':row.upper_bound<0.95?'cannot-pass-heading-gate':'not-disproven')) throw new Error('invalid public preflight row');
    seen.add(row.source_id_hash);
  }
  if(record.rates.filter(r=>r.role==='reserve').length!==1) throw new Error('reserve count');
  const failures=record.rates.filter(r=>r.role==='study' && r.verdict==='cannot-pass-heading-gate').length;
  const reserveFailed=record.rates.some(r=>r.role==='reserve' && r.verdict==='cannot-pass-heading-gate');
  const remaining=failures-record.substitution_attempts+(reserveFailed?record.substitution_attempts:0);
  if(record.substitution_attempts>failures || record.remaining_disproven_study_sources!==remaining || record.verdict!==(remaining?'blocked':'incomplete')) throw new Error('preflight arithmetic');
  return {verdict:'public-verified',private_evidence:'not checked',completion:'not established'};
}

export function verifyPreflight(root,{checkpoint=false,feasibility=false,record=null}={}) {
  const manifest=json(root,'input-manifest.json'), freeze=json(root,'preflight-result-freeze.json');
  if(freeze.input_freeze_sha256!==sha256(readPrivate(root,'preflight-freeze.json'))) throw new Error('freeze chain drift');
  verifySeal(root,freeze.seal);
  for(const [path] of [...json(root,'preflight-freeze.json').seal.files,...freeze.seal.files]) {
    const file=safePath(root,path);
    if((lstatSync(file).mode & 0o777)!==0o600) throw new Error('private file mode');
    for(let dir=dirname(file);dir.startsWith(resolve(root));dir=dirname(dir)) {
      if((lstatSync(dir).mode & 0o777)!==0o700) throw new Error('private directory mode');
    }
  }
  for(const source of manifest.sources) {
    if(sha256(readPrivate(root,source.original_path))!==source.original_sha256) throw new Error('original drift');
    if(canonical(readInventory(root,source))!==canonical(json(root,source.inventory_path))) throw new Error('reference inventory drift');
  }
  const actual=calculatePreflight(root);
  if(canonical(actual)!==canonical(json(root,'preflight-results.json'))) throw new Error('preflight replay mismatch');
  verifyPublicPreflight(publicPreflight(root));
  if(record && canonical(record)!==canonical(publicPreflight(root))) throw new Error('public/private preflight mismatch');
  if(!checkpoint || feasibility) throw new Error('v5 incomplete: canonical source gates and indexes are not complete');
  return {verdict:'checkpoint-verified-not-complete',study_sources_disproven:actual.substitution.remaining_disproven_study_sources};
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    process.umask(0o077);const args=process.argv.slice(2), mode=args.shift();
    const option=name=>args.includes(name)?args[args.indexOf(name)+1]:null, root=option('--private');
    if(!root) throw new Error('private root required');
    let result;
    if(mode==='prepare' && option('--previous') && option('--reserve')) result=preparePreflight(resolve(root),option('--previous'),option('--reserve'));
    else if(mode==='evaluate') result=evaluatePreflight(root);
    else if(mode==='verify') result=verifyPreflight(root,{checkpoint:args.includes('--checkpoint'),feasibility:args.includes('--feasibility')});
    else throw new Error('invalid mode');
    console.log(canonical(result));
  } catch { console.error('outline preflight failed; inspect private evidence (no source text exported)');process.exitCode=1; }
}
