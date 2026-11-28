import { lstatSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonical, readPrivate, safePath, seeded, sha256 } from './extract.mjs';
import { json, verifySeal } from './library.mjs';
import { G2_RULE } from './heading-g2.mjs';
import { normalizedTitle } from './heading-coverage.mjs';
import { SECTION_RULE, countRequests } from './canonical-sections.mjs';
import { evaluateSource, implementation } from './g2-pipeline.mjs';
import { corpus } from './g2-artifacts.mjs';
import { verifyF1Checkpoint } from './f1-checkpoint.mjs';
import { disjointIndexes, verifyIndex } from './section-index.mjs';

export function g2Public(root) {
  const manifest=json(root,'g2/manifest.json'),disposition=json(root,'g2/disposition.json');
  return {schema_version:2,artifact:'canonical-g2-evaluation',version:G2_RULE.version,
    freeze_sha256:sha256(readPrivate(root,'g2/freeze.json')),rule_sha256:sha256(canonical(G2_RULE)),
    verdict:disposition.feasible?'gates-passed':'infeasible',completion:'pending',
    study_sections:corpus(root,'study').length,probe_sections:corpus(root,'probe').length,
    rates:manifest.sources.map(s=>{
      const r=json(root,`g2/results/${s.source_id}.json`);
      return {source_id_hash:sha256(s.source_id),role:s.role,active_study:disposition.study.includes(s.source_id),
        heading:{references:r.heading.original_reference_count,denominator:r.heading.denominator,matched:r.heading.matched,
          excluded:r.heading.exclusions.length,dangling:r.heading.dangling.length,coverage:r.heading.coverage,passed:r.heading.passed},
        character:{denominator:r.character.denominator,represented:r.character.represented,coverage:r.character.coverage,passed:r.character.passed},
        block:{assessed:r.block.assessed,failures:r.block.failures.length,passed:r.block.passed},
        size:{assessed:r.size.assessed,exceptions:r.size.exceptions,failures:r.size.failures.length,passed:r.size.passed},
        patches:r.patches.length,sections:r.sections.length,packet:disposition.passing.includes(s.source_id),passed:r.passed};
    })};
}
const exact=(v,fields)=>v&&typeof v==='object'&&!Array.isArray(v)&&canonical(Object.keys(v).sort())===canonical(fields.sort());
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export function verifyG2Public(p) {
  if(!exact(p,['schema_version','artifact','version','freeze_sha256','rule_sha256','verdict','completion','study_sections','probe_sections','rates'])||
     p.schema_version!==2||p.artifact!=='canonical-g2-evaluation'||p.version!==G2_RULE.version||!hash(p.freeze_sha256)||
     p.rule_sha256!==sha256(canonical(G2_RULE))||!['gates-passed','infeasible'].includes(p.verdict)||p.completion!=='pending'||
     !integer(p.study_sections)||!integer(p.probe_sections)||!Array.isArray(p.rates))throw new Error('invalid G2 public record');
  const ids=new Set();
  for(const r of p.rates) {
    if(!exact(r,['source_id_hash','role','active_study','heading','character','block','size','patches','sections','packet','passed'])||
      !hash(r.source_id_hash)||ids.has(r.source_id_hash)||!['study','probe','reserve','probe-fallback'].includes(r.role)||
      typeof r.active_study!=='boolean'||typeof r.packet!=='boolean'||!integer(r.patches)||!integer(r.sections))throw new Error('invalid G2 source');
    ids.add(r.source_id_hash);
    const h=r.heading,c=r.character,b=r.block,s=r.size;
    if(!exact(h,['references','denominator','matched','excluded','dangling','coverage','passed'])||
      ![h.references,h.denominator,h.matched,h.excluded,h.dangling].every(integer)||h.matched>h.denominator||
      h.coverage!==(h.denominator?h.matched/h.denominator:null)||typeof h.passed!=='boolean'||
      (h.passed&&(!h.denominator||h.coverage<.95))||h.dangling+h.excluded>h.references||
      (h.references>0&&h.references!==h.denominator+h.dangling+h.excluded))throw new Error('invalid heading arithmetic');
    if(!exact(c,['denominator','represented','coverage','passed'])||![c.denominator,c.represented].every(integer)||c.represented>c.denominator||
      c.coverage!==(c.denominator?c.represented/c.denominator:null)||typeof c.passed!=='boolean'||(c.passed&&c.coverage<.98))throw new Error('invalid character arithmetic');
    if(!exact(b,['assessed','failures','passed'])||![b.assessed,b.failures].every(integer)||b.passed!==(b.failures===0))throw new Error('invalid block arithmetic');
    if(!exact(s,['assessed','exceptions','failures','passed'])||![s.assessed,s.exceptions,s.failures].every(integer)||s.exceptions>s.assessed||
      s.passed!==(s.assessed>0&&s.failures===0)||s.assessed!==r.sections)throw new Error('invalid size arithmetic');
    if(r.passed!==(h.passed&&c.passed&&b.passed&&s.passed)||r.packet&&!r.passed)throw new Error('invalid gate conjunction');
  }
  const fallback=p.rates.filter(r=>r.role==='probe-fallback').length;
  if(fallback>1||p.rates.filter(r=>r.active_study).length!==10||p.rates.some(r=>r.active_study&&!['study','reserve'].includes(r.role))||
    p.rates.filter(r=>r.role==='study').length!==10||p.rates.filter(r=>r.role==='reserve').length!==1||
    p.rates.filter(r=>r.role==='probe').length!==3||p.rates.length!==14+fallback)throw new Error('invalid G2 roster');
  const feasible=p.rates.filter(r=>r.active_study).every(r=>r.passed)&&p.rates.filter(r=>r.role.startsWith('probe')&&r.passed).length>=2;
  if(p.verdict!==(feasible?'gates-passed':'infeasible')||
    p.study_sections!==p.rates.filter(r=>r.active_study&&r.packet).reduce((n,r)=>n+r.sections,0)||
    p.probe_sections!==p.rates.filter(r=>r.role.startsWith('probe')&&r.packet).reduce((n,r)=>n+r.sections,0))throw new Error('invalid feasibility arithmetic');
  return {verdict:'public-verified',private_evidence:'not checked',completion:'not established'};
}
export function verifyG2(root,{checkpoint=false,feasibility=false,record=null}={}) {
  verifyF1Checkpoint(root,{checkpoint:true});
  const f=json(root,'g2/freeze.json');
  if((lstatSync(safePath(root,'g2/freeze.json')).mode&0o777)!==0o600)throw new Error('private final freeze mode');
  if(f.implementation_sha256!==implementation())throw new Error('G2 implementation drift');
  for(const [name,field] of [['input','input_freeze_sha256'],['gate','gate_freeze_sha256'],['canonical','canonical_freeze_sha256'],['index','index_freeze_sha256']]) {
    const path=`g2/${name}-freeze.json`,value=json(root,path);
    if(sha256(readPrivate(root,path))!==f[field])throw new Error('G2 freeze drift');
    verifySeal(root,value.seal);
    for(const file of [path,...value.seal.files.map(r=>r[0])]) {
      const p=safePath(root,file);
      if((lstatSync(p).mode&0o777)!==0o600)throw new Error('private file mode');
      for(let dir=dirname(p);dir.startsWith(resolve(root));dir=dirname(dir))if((lstatSync(dir).mode&0o777)!==0o700)throw new Error('private directory mode');
    }
  }
  if(json(root,'g2/gate-freeze.json').input_freeze_sha256!==f.input_freeze_sha256||
    json(root,'g2/canonical-freeze.json').gate_freeze_sha256!==f.gate_freeze_sha256||
    json(root,'g2/index-freeze.json').canonical_freeze_sha256!==f.canonical_freeze_sha256)throw new Error('dependent freeze chain drift');
  const rules=json(root,'g2/rules.json');
  if(canonical(rules.heading)!==canonical(G2_RULE)||canonical(rules.section)!==canonical(SECTION_RULE)||
    rules.predecessor_sha256!==sha256(readPrivate(root,'f1/freeze.json')))throw new Error('rule/predecessor drift');
  const manifest=json(root,'g2/manifest.json'),results=[];
  for(const s of manifest.sources) {
    const prefix=`g2/inputs/${s.source_id}`,args=[safePath(root,`${prefix}/original.${s.format}`)];
    if(sha256(readPrivate(root,`${prefix}/original.${s.format}`))!==s.original_sha256)throw new Error('original drift');
    if(s.format==='pdf') {
      for(const [name,path] of [['layout.txt',s.layout_path],['structure.xml',s.xml_path]])
        if(!readPrivate(root,`${prefix}/${name}`).equals(readPrivate(root,path)))throw new Error('retained extraction drift');
      args.push(safePath(root,`${prefix}/layout.txt`),safePath(root,`${prefix}/structure.xml`));
    }
    const actual=JSON.parse(execFileSync('python3',['-I','-B',fileURLToPath(new URL('./canonical-input.py',import.meta.url)),...args],
      {encoding:'utf8',maxBuffer:256*1024*1024,timeout:120000}));
    const located=new Set(actual.units.filter(u=>u.type==='heading').map(u=>u.heading_id));
    actual.heading.headings=actual.heading.headings.filter(h=>located.has(h.id)&&normalizedTitle(h.title));
    const accepted=new Set(actual.heading.headings.map(h=>h.id));
    for(const u of actual.units)if(u.type==='heading'&&!accepted.has(u.heading_id)){u.type='paragraph';u.body=u.raw;u.level=null;u.title=null;}
    const input=json(root,`${prefix}/input.json`);
    if(canonical(actual)!==canonical(input))throw new Error('original listing/extraction replay drift');
    const counts=json(root,`g2/results/${s.source_id}-counts.json`),request=countRequests(input,s.source_id);
    if(counts.length!==request.texts.length||!counts.every(integer))throw new Error('invalid token inventory');
    const result=evaluateSource(root,s,request.bind(counts));
    if(canonical(result)!==canonical(json(root,`g2/results/${s.source_id}.json`)))throw new Error('gate/section replay drift');
    results.push(result);
  }
  const disposition=json(root,'g2/disposition.json'),sub=json(root,'preflight-results.json').substitution;
  const active=manifest.sources.filter(s=>s.role==='study'&&s.source_id!==sub.replaced||s.source_id===sub.reserve).map(s=>s.source_id);
  const passing=results.filter(r=>r.passed&&r.source_id!==sub.replaced).map(r=>r.source_id);
  if(canonical(active)!==canonical(disposition.study)||canonical(passing)!==canonical(disposition.passing))throw new Error('passing roster drift');
  const queue=json(root,'g2/repair-queue.json');
  const flags=results.flatMap(r=>[...r.heading.unmatched.map(h=>({source_id:r.source_id,type:'unmatched-toc-heading',evidence:h})),
    ...r.block.failures.map(b=>({source_id:r.source_id,type:'missing-block-boundary',evidence:b}))]);
  if(canonical(queue.flags)!==canonical(flags)||queue.proposal_ceiling!==2*flags.length||queue.proposals!==0||queue.provider_calls!==0)throw new Error('repair queue drift');
  const audits=json(root,'g2/audits/source-records.json');
  if(canonical(audits.map(a=>a.source_id))!==canonical(passing))throw new Error('source audit membership drift');
  for(const a of audits) {
    const source=manifest.sources.find(s=>s.source_id===a.source_id);
    if(sha256(canonical(a.source_record))!==source.predecessor_source_sha256||a.source_record_sha256!==source.predecessor_source_sha256||
      a.source_record.original_sha256!==source.original_sha256||a.edition!==a.source_record.edition||
      a.publication_date!==a.source_record.publication_date||a.date_evidence.original_sha256!==source.original_sha256||
      sha256(readPrivate(root,a.date_evidence.path))!==a.source_record.date_evidence.sha256)throw new Error('source date/edition audit drift');
  }
  const inventory=json(root,'g2/section-inventory.json');
  if(new Set(inventory.map(r=>r.section_id)).size!==inventory.length)throw new Error('duplicate canonical IDs');
  const registry=results.filter(r=>passing.includes(r.source_id)).flatMap(r=>r.sections.flatMap(s=>s.aliases.map(a=>({...a,source_id:r.source_id,section_id:s.section_id}))));
  if(canonical(registry)!==canonical(json(root,'g2/id-registry.json')))throw new Error('ID registry drift');
  for(const id of passing) {
    const result=results.find(r=>r.source_id===id),packet=json(root,`g2/review/${id}-spotcheck.json`);
    const selected=seeded(result.sections,manifest.study_id,'source-spotcheck',s=>s.section_id).slice(0,10);
    if(canonical(packet.sections.map(s=>s.section_id))!==canonical(selected.map(s=>s.section_id))||packet.shortfall!==Math.max(0,10-selected.length)||
      packet.supervisor_review!=='pending')throw new Error('spotcheck seed/shortfall drift');
    for(const [i,s] of packet.sections.entries()) {
      if(sha256(readPrivate(root,s.canonical_path))!==s.canonical_sha256||
        canonical(s.spans)!==canonical(selected[i].source_spans)||canonical(s.aliases)!==canonical(selected[i].aliases)||
        canonical(s.size_exception)!==canonical(selected[i].size_exception))throw new Error('packet canonical drift');
    }
    for(const section of result.sections) {
      const row=inventory.find(r=>r.section_id===section.section_id);
      if(!row||row.file!==`g2/canonical/${section.section_id}.md`||row.token_count!==section.token_count||
        !readPrivate(root,row.file).toString().endsWith('\n\n'+section.payload+'\n'))throw new Error('canonical payload drift');
    }
  }
  const study=json(root,'g2/section-index/index.json'),probe=json(root,'g2/probe-index/index.json');
  verifyIndex(study,corpus(root,'study'));verifyIndex(probe,corpus(root,'probe'));disjointIndexes(study,probe);
  for(const [role,index] of [['study',study],['probe',probe]]) {
    if(canonical(index.pin)!==canonical(rules.tokenizer))throw new Error('index model pin drift');
    const sections=corpus(root,role),cache=json(root,`g2/${role==='study'?'section-index':'probe-index'}/embeddings.json`);
    const binding=sha256(canonical({payloads:sections.map(s=>[s.section_id,sha256(s.payload)]),pin:rules.tokenizer,
      encoder:sha256(readFileSync(new URL('./section-encode.py',import.meta.url)))}));
    if(cache.binding!==binding||canonical(cache.rows)!==canonical(index.rows.map(r=>r.embedding)))throw new Error('embedding cache linkage drift');
  }
  const exported=g2Public(root);verifyG2Public(exported);
  if(record&&canonical(exported)!==canonical(record))throw new Error('G2 public/private mismatch');
  if(!checkpoint||feasibility)throw new Error('G2 source gates failed or complete S1 evidence pending; S2 blocked');
  return {verdict:'checkpoint-verified-not-complete',sources:results.length,passing_sources:passing.length,
    study_sections:exported.study_sections,probe_sections:exported.probe_sections,feasible:disposition.feasible};
}
