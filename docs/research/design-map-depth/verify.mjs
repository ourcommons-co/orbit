// Stage-specific verification; unsupported stages fail closed.
import { verifyPilot, validatePublic as verifyS2Public, verifyCheckpoint, validateCheckpointPublic, verifyCalibrationPrivate } from './freeze.mjs';
import { verifyS3, verifyS3Public, publicS3 } from './packet.mjs';
import { verifyS4, verifyS4Public, verifyS4Memo } from './analyze.mjs';
import { validateS5Checkpoint, verifyS5Checkpoint } from './confirmation-checkpoint.mjs';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonical, readPrivate, RULE, safePath, sha256, seeded, spanText } from './extract.mjs';
import { calculate, extractorSeal, json, rows, verifySeal } from './library.mjs';
import { privacyCheck } from './privacy.mjs';
import { verifyPreflight, verifyPublicPreflight } from './outline-preflight.mjs';
import { verifyG1Public, verifyG1Checkpoint } from './g1-checkpoint.mjs';
import { verifyF1Public, verifyF1Checkpoint } from './f1-checkpoint.mjs';
import { verifyG2, verifyG2Public } from './g2-verify.mjs';
import { verifyR1, verifyR1Public } from './r1-verify.mjs';
import { verifySub, verifySubPublic } from './substitution-verify.mjs';
import { verifyFinal, verifyFinalPublic } from './final-substitution-verify.mjs';
const schemas = JSON.parse(readFileSync(new URL('./schema.json',import.meta.url))).$defs;
class VerificationError extends Error {}
function requireThat(v, message) { if(!v) throw new VerificationError(message); }
export function validate(value, schema) {
  if(schema.anyOf) { requireThat(schema.anyOf.some(s => {try{validate(value,s);return true;}catch{return false;}}),'nullable shape');return; }
  if('const' in schema) requireThat(value===schema.const,'constant');
  if(schema.enum) requireThat(schema.enum.includes(value),'enum');
  if(schema.type==='object') {
    requireThat(value!==null && typeof value==='object' && !Array.isArray(value),'object');
    for(const k of schema.required ?? []) requireThat(Object.hasOwn(value,k),'required field');
    for(const [k,v] of Object.entries(value)) {requireThat(Object.hasOwn(schema.properties,k) || schema.additionalProperties!==false,'unknown field');if(schema.properties[k]) validate(v,schema.properties[k]);}
  } else if(schema.type==='array') {
    requireThat(Array.isArray(value),'array');
    requireThat(value.length >= (schema.minItems ?? 0) && value.length <= (schema.maxItems ?? Infinity),'array length');
    value.forEach(v => validate(v,schema.items));
  } else if(schema.type==='null') requireThat(value===null,'null');
  else if(schema.type) requireThat(typeof value===(schema.type==='integer'?'number':schema.type) && (schema.type!=='integer'||Number.isSafeInteger(value)),'type');
  if(typeof value==='number') requireThat(Number.isFinite(value) && value >= (schema.minimum ?? -Infinity) && value <= (schema.maximum ?? Infinity),'number range');
  if(schema.pattern) requireThat(new RegExp(schema.pattern).test(value),'pattern');
}
export const validateRecord = (value,kind) => validate(value,schemas[kind]);
export function publicRecord(root) {
  const m=json(root,'manifest.json'), f=json(root,'library-freeze.json');
  return {schema_version:1,extractor_version:RULE.version,extractor_sha256:extractorSeal(),source_freeze_sha256:sha256(readPrivate(root,'source-freeze.json')),
    library_freeze_sha256:sha256(readPrivate(root,'library-freeze.json')),manifest_sha256:sha256(readPrivate(root,'manifest.json')),
    books:m.sources.filter(s=>s.in_map).length,probes:m.sources.filter(s=>!s.in_map).length,domains:new Set(m.sources.filter(s=>s.in_map).flatMap(s=>s.domains)).size,
    baseline_pending:m.baseline_sha===null,verdict:f.verdict,rates:json(root,'feasibility.json')};
}
export function verifyPublic(record) {
  if(record.artifact==='canonical-final-substitution')return verifyFinalPublic(record);
  if(record.artifact==='canonical-s2-sub')return verifySubPublic(record);
  if(record.artifact==='canonical-r1-e1')return verifyR1Public(record);
  if(record.artifact==='canonical-g2-evaluation'){validateRecord(record,'g2_public');return verifyG2Public(record);}
  if(record.artifact==='canonical-f1-stop') {validateRecord(record,'f1_stop_public');return verifyF1Public(record);}
  if(record.artifact==='canonical-g1-stop') {validateRecord(record,'g1_stop_public');return verifyG1Public(record);}
  if(record.schema_version===2) {validateRecord(record,'preflight_public');return verifyPublicPreflight(record);}
  validateRecord(record,'public'); requireThat(record.books===record.rates.length,'book rows');
  requireThat(new Set(record.rates.map(r=>r.source_id_hash)).size===record.books,'duplicate book rows');
  for(const r of record.rates) {
    requireThat(r.candidates>0 && r.anchored<=r.candidates && r.rate===r.anchored/r.candidates && r.passed===(r.rate>=0.8),'rate arithmetic');
    requireThat((r.resolved_by_window ?? 0) <= r.candidates,'resolution counts');
    const failures=r.candidates-r.anchored, counts=Object.values(r.reason_counts);
    requireThat(counts.every(n=>n>0 && n<=failures) && counts.reduce((n,v)=>n+v,0)>=failures,'failure counts');
  }
  requireThat(record.verdict===(record.rates.every(r=>r.passed)?'feasible':'infeasible'),'verdict arithmetic');
  return {verdict:'public-verified',private_evidence:'not checked'};
}
export function verifyPrivate(root, {checkpoint=false,feasibility=false,allowPendingBaseline=false,record=null}={}) {
  if(existsSync(safePath(root,'final-sub/freeze.json')))return verifyFinal(root,{checkpoint,feasibility,allowPendingBaseline,record});
  if(existsSync(safePath(root,'s2sub/freeze.json')))return verifySub(root,{checkpoint,feasibility,record});
  if(existsSync(safePath(root,'r1/freeze.json'))) {
    const result=verifyR1(root,{checkpoint,feasibility,record});
    requireThat(privacyCheck(root,record?[canonical(record)]:[]).passed,'private export leakage');
    return result;
  }
  if(existsSync(safePath(root,'g2/freeze.json'))) {
    const result=verifyG2(root,{checkpoint,feasibility,record});
    requireThat(privacyCheck(root,record?[canonical(record)]:[]).passed,'private export leakage');
    return result;
  }
  if(existsSync(safePath(root,'f1/freeze.json'))) {
    const result=verifyF1Checkpoint(root,{checkpoint,feasibility,record});
    requireThat(privacyCheck(root,record?[canonical(record)]:[]).passed,'private export leakage');
    return result;
  }
  if(existsSync(safePath(root,'g1/freeze.json'))) {
    const result=verifyG1Checkpoint(root,{checkpoint,feasibility,record});
    requireThat(privacyCheck(root,record?[canonical(record)]:[]).passed,'private export leakage');
    return result;
  }
  if(existsSync(safePath(root,'preflight-freeze.json'))) {
    const result=verifyPreflight(root,{checkpoint,feasibility,record});
    requireThat(privacyCheck(root,record?[canonical(record)]:[]).passed,'private export leakage');
    return result;
  }
  const manifest=json(root,'manifest.json');validateRecord(manifest,'manifest');
  for(const s of manifest.sources) {
    if(s.date_evidence) requireThat(sha256(spanText(readPrivate(root,s.date_evidence.path).toString(),s.date_evidence.ranges))===s.date_evidence.sha256,'date evidence drift');
    if(s.publication_date) {
      requireThat(/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(s.publication_date),'publication date');
      const year=Number(s.publication_date.slice(0,4));
      requireThat(s.era===(year>=2025 && year<=2026?'recent':year<2022?'classic':null),'era audit');
    } else requireThat(s.era===null,'unknown date cannot establish era');
  }
  const source=json(root,'source-freeze.json'), library=json(root,'library-freeze.json');
  requireThat(source.extractor_sha256===extractorSeal(),'extractor drift');verifySeal(root,source.seal);verifySeal(root,library.seal);
  requireThat(library.source_freeze_sha256===sha256(readPrivate(root,'source-freeze.json')),'freeze chain');
  for(const [p] of [...source.seal.files,...library.seal.files]) {
    const path=safePath(root,p); requireThat((lstatSync(path).mode & 0o777)===0o600,'private file mode');
    for(let d=dirname(path); d.startsWith(resolve(root)); d=dirname(d)) requireThat((lstatSync(d).mode & 0o777)===0o700,'private directory mode');
  }
  const frame=json(root,'candidate-frame.json'), population=json(root,'population.json');
  if (existsSync(safePath(root,'attempt-origin.json'))) requireThat(json(root,'attempt-origin.json').previous_frame_sha256===sha256(readPrivate(root,'candidate-frame.json')),'attempt frame drift');
  requireThat(frame.length===manifest.sources.filter(s=>s.in_map).length,'frame books');
  for(const f of frame) {
    const p=population.find(p=>p.source_id===f.source_id);requireThat(p && f.population===p.codes.length,'population');
    requireThat(canonical(f.codes)===canonical(seeded(p.codes.map(code=>({code})),manifest.study_id,'sample').slice(0,RULE.candidates_per_book).map(x=>x.code)),'seeded frame');
  }
  const actual=calculate(root), anchors=rows(root,'anchors.jsonl'), probes=rows(root,'probe-headings.jsonl');
  anchors.forEach(a=>validateRecord(a,'anchor')); probes.forEach(p=>validateRecord(p,'probe'));
  requireThat(canonical(anchors)===canonical(actual.anchors),'anchor replay');requireThat(canonical(probes)===canonical(actual.probes),'probe replay');
  requireThat(canonical(json(root,'feasibility.json'))===canonical(actual.rates),'rate replay');
  requireThat(canonical(json(root,'review/anchor-sample.json'))===canonical(actual.sample),'review sample replay');
  for(const [hash,text] of actual.sections) requireThat(readPrivate(root,`sections/${hash}.txt`).toString()===text,'section bytes');
  if(actual.eligible.length) {
    requireThat(canonical(json(root,'map/index.json'))===canonical(actual.eligible),'bounded map');
    const before=json(root,'input-map/index-embeddings.json'), after=json(root,'map/index-embeddings.json');
    const b=readPrivate(root,'input-map/index-vectors.f32'), a=readPrivate(root,'map/index-vectors.f32'), width=before.dimension*4;
    requireThat(sha256(a)===after.checksum && a.length===after.byte_length,'vector seal');
    requireThat(canonical(after.codes)===canonical(actual.eligible.map(c=>c.code)),'vector order');
    for(const [i,code] of after.codes.entries()) {const j=before.codes.indexOf(code);requireThat(j>=0 && a.subarray(i*width,(i+1)*width).equals(b.subarray(j*width,(j+1)*width)),'vector preservation');}
    for(const c of actual.eligible) requireThat(readPrivate(root,`map/${c.path}`).equals(readPrivate(root,`input-map/${c.path}`)),'card byte preservation');
  }
  const exported=publicRecord(root);verifyPublic(exported);
  if(record) requireThat(canonical(record)===canonical(exported),'public/private reconciliation');
  requireThat(privacyCheck(root,[canonical(exported)]).passed,'private export leakage');
  const complete=manifest.sources.filter(s=>s.in_map).length===10 && manifest.sources.filter(s=>!s.in_map).length>=3 && exported.domains>=4 &&
    manifest.sources.every(s=>s.edition && s.publication_date && s.date_evidence && s.era && s.domains.length && s.conversion_review==='reviewed') &&
    manifest.sources.filter(s=>s.in_map && s.era==='recent').length===7 && manifest.sources.filter(s=>s.in_map && s.era==='classic').length===3 && actual.sample.length===10;
  if(feasibility || !checkpoint) requireThat(actual.rates.every(r=>r.passed),'feasibility below 80%');
  if(!checkpoint) requireThat(complete && !exported.baseline_pending,'incomplete manifest or baseline');
  return {verdict:checkpoint?'checkpoint-verified-not-complete':'private-verified',anchored:actual.eligible.length,books:actual.rates.length,feasible:actual.rates.every(r=>r.passed),baseline_pending:exported.baseline_pending};
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const args=process.argv.slice(2);
    const unit=args[args.indexOf('--unit')+1];requireThat(args.includes('--unit')&&['S1','S2','S3','S4','S5'].includes(unit),'only S1/S2/S3/S4 and S5 authoring checkpoints implemented');
    if(unit==='S5') {
      const record=JSON.parse(readFileSync(new URL('./public/confirmation.json',import.meta.url))),options={checkpoint:args.includes('--checkpoint'),disposition:args.includes('--disposition')?args[args.indexOf('--disposition')+1]:null};
      if(args.includes('--private')){const root=args[args.indexOf('--private')+1];requireThat(privacyCheck(root,[canonical(record)]).passed,'S5 export leakage');console.log(canonical(verifyS5Checkpoint(root,record,options)));}
      else {requireThat(args.includes('--public'),'mode required');console.log(canonical(validateS5Checkpoint(record,options)));console.log('private evidence not checked');}
    } else if(unit==='S4') {
      const pilot=JSON.parse(readFileSync(new URL('./public/pilot.json',import.meta.url))),sizing=JSON.parse(readFileSync(new URL('./public/sizing.json',import.meta.url)));
      verifyS4Memo(pilot,readFileSync(new URL('../design-map-depth.md',import.meta.url),'utf8'));
      if(args.includes('--private'))console.log(canonical(verifyS4(args[args.indexOf('--private')+1],pilot,sizing)));
      else {requireThat(args.includes('--public'),'mode required');console.log(canonical(verifyS4Public(pilot,sizing)));console.log('private evidence not checked');}
    } else if(unit==='S3') {
      const record=JSON.parse(readFileSync(new URL('./public/execution.json',import.meta.url)));
      verifyS3Public(record);
      if(args.includes('--private')) {
        const root=args[args.indexOf('--private')+1];requireThat(canonical(record)===canonical(publicS3(root)),'S3 public/private mismatch');
        requireThat(privacyCheck(root,[canonical(record)]).passed,'S3 export leakage');console.log(canonical(verifyS3(root)));
      }else{requireThat(args.includes('--public'),'mode required');console.log(canonical(verifyS3Public(record)));}
    } else if(unit==='S2') {
      if(args.includes('--calibration')) {
        requireThat(args.includes('--private'),'calibration requires private evidence');
        console.log(canonical(verifyCalibrationPrivate(args[args.indexOf('--private')+1])));
      } else {
        const exported=JSON.parse(readFileSync(new URL('./public/pilot.json',import.meta.url))),record=exported.stage==='S4'?exported.registration:exported;
        if(args.includes('--private')) console.log(canonical((args.includes('--checkpoint')?verifyCheckpoint:verifyPilot)(args[args.indexOf('--private')+1],record)));
        else {requireThat(args.includes('--public'),'mode required');console.log(canonical((args.includes('--checkpoint')?validateCheckpointPublic:verifyS2Public)(record)));console.log('private evidence not checked');}
      }
    } else {
    const record=JSON.parse(readFileSync(new URL('./public/sources.json',import.meta.url)));
    if(args.includes('--private')) console.log(canonical(verifyPrivate(args[args.indexOf('--private')+1],{checkpoint:args.includes('--checkpoint'),feasibility:args.includes('--feasibility'),allowPendingBaseline:args.includes('--allow-pending-baseline'),record})));
    else {requireThat(args.includes('--public'),'mode required'); console.log(canonical(verifyPublic(record)));console.log('private evidence not checked');}
    }
  } catch(error) { console.error('verification failed: '+(error instanceof VerificationError || error.message==='PR #1000 baseline export pending' ? error.message : 'missing, invalid or changed private evidence')); process.exitCode=1; }
}
