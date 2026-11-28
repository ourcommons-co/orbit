// Pilot-only deterministic selection; private source bytes never reach stdout.
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { canonical, readPrivate, sha256 } from './extract.mjs';
import { json, writeJSON, writePrivate, sealFiles, verifySeal } from './library.mjs';
export const SEED=20261031;
export const check=(v,m)=>{if(!v)throw new Error(m);};
export function section(root,row) {
  const bytes=readPrivate(root,row.file);check(sha256(bytes)===row.file_sha256,'canonical file drift');
  const text=bytes.toString(),end=text.indexOf('\n---\n',4);check(text.startsWith('---\n')&&end>4,'canonical envelope');
  const meta=YAML.parse(text.slice(4,end)),body=text.slice(end+5);
  check(meta.section_id===row.section_id&&meta.source_id===row.source_id,'canonical identity');
  return {meta,body};
}
export function ranked(items,seed=SEED,purpose='sample') {
  return [...items].sort((a,b)=>{
    const key=x=>sha256(canonical([seed,'S2',purpose,x.section_id??x.qid]));
    return key(a).localeCompare(key(b))||(a.section_id??a.qid).localeCompare(b.section_id??b.qid);
  });
}
export function overlap(a,b) {
  return a.source_id===b.source_id && a.spans.some(x=>b.spans.some(y=>x.end>x.start&&y.end>y.start&&x.start<y.end&&y.start<x.end));
}
// RA1 uses recounted body tokens, never the header-inclusive inventory count.
// Callers supply the untouched remaining seed order and retain every disposition.
export function prescreen(rows) {
  return rows.map(row=>{
    check(Number.isInteger(row.body_tokens)&&row.body_tokens>=0,'body token count required');
    const reasons=[];
    if(!['procedure','checklist','example','concept'].includes(row.section_type))reasons.push('ineligible-section-type');
    if(row.body_tokens<800)reasons.push('fewer-than-800-body-tokens');
    return {...row,eligible:reasons.length===0,reasons};
  });
}
export function select(handoff,inventory,seed=SEED) {
  check(handoff.books.length===10&&handoff.probes.length===2,'source counts');
  const study=new Set(handoff.books.map(x=>x.source_id)),probe=new Set(handoff.probes.map(x=>x.source_id));
  check(study.size===10&&probe.size===2&&![...probe].some(x=>study.has(x)),'study/probe mixing');
  check(new Set(inventory.map(x=>x.section_id)).size===inventory.length,'duplicate section');
  const counts={recent:0,classic:0},selected=[],reserves=[],skipped=[],frames=[];
  let q=0,p=0;
  for(const source of [...handoff.books,...handoff.probes]) {
    const role=study.has(source.source_id)?'study':'probe';
    const quota=role==='probe'?5:(source.cohort==='recent'?[6,6,6,6,6,5,5]:[7,7,6])[counts[source.cohort]++];
    check(Number.isInteger(quota)&&quota<=8,'invalid quota');
    const allowed=new Set(source.section_ids);const frame=ranked(inventory.filter(x=>x.source_id===source.source_id&&allowed.has(x.section_id)),seed);
    check(frame.length===allowed.size&&frame.every(x=>x.clean&&x.role===role),'clean frame mismatch');
    const accepted=[];
    for(const item of frame) {
      check(item.spans?.length&&item.spans.every(s=>Number.isInteger(s.start)&&s.end>=s.start),'source span missing');
      if(accepted.some(x=>overlap(x,item))) {skipped.push({section_id:item.section_id,reason:'overlapping-source-span'});continue;}
      accepted.push(item);
    }
    check(accepted.length>=quota,'insufficient distinct sections');
    const slots=accepted.slice(0,quota).map(x=>({...x,qid:role==='study'?`q${String(++q).padStart(2,'0')}`:`p${String(++p).padStart(2,'0')}`,era:role==='study'?source.cohort:null,tag:null}));
    selected.push(...slots);reserves.push(...accepted.slice(quota));frames.push({source_id:source.source_id,role,quota,ranked:frame.map(x=>x.section_id)});
  }
  check(counts.recent===7&&counts.classic===3&&q===60&&p===10,'allocation mismatch');
  const main=selected.filter(x=>x.role==='study'),probes=selected.filter(x=>x.role==='probe');
  const interleaved=Array.from({length:5},(_,i)=>handoff.probes.map(s=>probes.filter(x=>x.source_id===s.source_id)[i])).flat();
  return {schema_version:2,stage:'pilot',seed,frames,selected:[...main,...interleaved],reserves,skipped};
}
export function sample(root,commit) {
  check(/^[a-f0-9]{40}$/.test(commit),'registration commit required');
  const reg=execFileSync('git',['show',`${commit}:docs/research/design-map-depth/registration.md`]);
  check(reg.equals(readFileSync(new URL('./registration.md',import.meta.url))),'registration must be committed before sampling');
  const handoff=json(root,'final-sub/handoff.json'),raw=json(root,handoff.canonical_inventory);
  for(const role of ['study','probe'])check(sha256(readPrivate(root,handoff[role+'_index'].path))===handoff[role+'_index'].file_sha256,'index drift');
  const input=raw.filter(x=>x.clean).map(row=>{
    const {meta}=section(root,row);return {...row,spans:meta.source_spans.map(({start,end})=>({start,end}))};
  });
  const selected=select(handoff,input);
  const manifest=json(root,'final-sub/manifest.json');
  for(const row of [...selected.selected,...selected.reserves])row.domains=manifest.sources.find(s=>s.source_id===row.source_id).domains;
  writePrivate(root,'pilot/initial-registration.md',reg);
  writeJSON(root,'pilot/selection.json',{...selected,registration_commit:commit,registration_sha256:sha256(reg),input_seal:sealFiles(root,['final-sub/handoff.json',handoff.canonical_inventory,handoff.clean_sections,handoff.study_index.path,handoff.probe_index.path,'final-sub/completion-freeze.json'])});
  writeJSON(root,'pilot/selection-freeze.json',sealFiles(root,['pilot/initial-registration.md','pilot/selection.json']));
  return {selected:selected.selected.length,reserves:selected.reserves.length,excluded:selected.skipped.length};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try{console.log(canonical(sample(process.argv[2],process.argv[3])));}catch(e){console.error('sampling failed: '+e.message);process.exitCode=1;}
}

// RA2 is prospective: retain the original sampling seal and add an amended allocation.
export function reallocate(sources) {
  const rows=sources.map((s,index)=>{
    check(['recent','classic',null].includes(s.era)&&[s.quota,s.retained,s.eligible_remaining].every(n=>Number.isInteger(n)&&n>=0)&&s.retained<=s.quota,'invalid reallocation input');
    const shortfall=Math.max(0,s.quota-s.retained-s.eligible_remaining);
    return {...s,index,shortfall,allocation:s.quota-shortfall};
  });
  for(const era of ['recent','classic']) {
    const group=rows.filter(s=>s.era===era);
    let missing=group.reduce((n,s)=>n+s.shortfall,0);
    const recipients=group.filter(s=>s.shortfall===0).sort((a,b)=>b.eligible_remaining-a.eligible_remaining||a.index-b.index);
    while(missing>0){let assigned=0;for(const s of recipients){
      if(s.allocation>=10||s.allocation>=s.retained+s.eligible_remaining)continue;
      s.allocation++;missing--;assigned++;if(!missing)break;
    }check(assigned>0,'era allocation infeasible');}
  }
  check(rows.filter(s=>s.era===null).every(s=>s.shortfall===0),'probe allocation infeasible');
  return rows;
}
export function amendedSelection(original,screen,retainedQids) {
  const rows=reallocate(screen.screens.map(s=>({...s,era:original.selected.find(x=>x.source_id===s.source_id)?.era??null})));
  const keep=new Set(retainedQids),pool=[],selected=[];
  for(const r of rows){const slots=original.selected.filter(x=>x.source_id===r.source_id);
    const retained=slots.filter(x=>keep.has(x.qid));check(retained.length===r.retained,'retained draft count changed');
    const unused=slots.filter(x=>!keep.has(x.qid));
    selected.push(...retained,...unused.slice(0,Math.max(0,r.allocation-retained.length)));
    pool.push(...unused.slice(Math.max(0,r.allocation-retained.length)));
  }
  const inventory=[...original.selected,...original.reserves];
  for(const r of rows){let needed=r.allocation-selected.filter(s=>s.source_id===r.source_id).length;
    for(const candidate of r.remaining.filter(x=>x.eligible)){
      if(!needed)break;if(selected.some(s=>s.section_id===candidate.section_id))continue;
      const index=pool.findIndex(s=>s.era===r.era);check(index>=0,'era slot pool exhausted');
      const [slot]=pool.splice(index,1),row=inventory.find(x=>x.section_id===candidate.section_id);check(row,'missing candidate');
      selected.push({...row,qid:slot.qid,era:r.era,tag:null});needed--;
    }check(!needed,'eligible allocation exhausted');
  }
  check(pool.length===0&&selected.length===70,'reallocation total');
  selected.sort((a,b)=>original.selected.findIndex(s=>s.qid===a.qid)-original.selected.findIndex(s=>s.qid===b.qid));
  const ids=new Set(selected.map(x=>x.section_id));
  return {...original,amendment:'RA2',frames:original.frames.map((f,i)=>({...f,original_quota:f.quota,quota:rows[i].allocation})),selected,reserves:inventory.filter(x=>!ids.has(x.section_id))};
}
export function activeSelection(root) {
  verifySeal(root,json(root,'pilot/selection-freeze.json'));
  const original=json(root,'pilot/selection.json');verifySeal(root,original.input_seal);
  if(!existsSync(join(root,'pilot/ra2/selection.json')))return original;
  verifySeal(root,json(root,'pilot/ra1/evidence-freeze.json'));
  verifySeal(root,json(root,'pilot/ra2/allocation-freeze.json'));
  const active=json(root,'pilot/ra2/selection.json'),record=json(root,'pilot/ra2/allocation.json');
  check(sha256(readPrivate(root,'pilot/ra2/registration.md'))===record.registration_sha256,'RA2 registration drift');
  check(canonical(active)===canonical(amendedSelection(original,json(root,'pilot/ra1/pre-screen.json'),record.retained_qids)),'RA2 allocation drift');
  return replayEraCapacity(root,replayCapacity(root,active));
}
export function registerReallocation(root,commit) {
  check(!existsSync(join(root,'pilot/ra2/allocation-freeze.json')),'RA2 already registered');
  check(/^[a-f0-9]{40}$/.test(commit),'RA2 registration commit required');
  const reg=execFileSync('git',['show',`${commit}:docs/research/design-map-depth/registration.md`]);
  check(reg.equals(readFileSync(new URL('./registration.md',import.meta.url)))&&reg.includes('Registration amendment RA2'),'RA2 must be committed');
  const original=activeSelection(root);verifySeal(root,json(root,'pilot/ra1/evidence-freeze.json'));
  const retained=[];let n=1;
  for(;existsSync(join(root,`authoring/attempt-${n}.json`));n++){
    const a=json(root,`authoring/attempt-${n}.json`);
    if(a.status==='accepted'&&!existsSync(join(root,`authoring/rejections/attempt-${n}.json`)))retained.push(a.qid);
  }
  check(n===24&&retained.length===12,'RA2 requires unchanged checkpoint');
  const selection=amendedSelection(original,json(root,'pilot/ra1/pre-screen.json'),retained);
  writePrivate(root,'pilot/ra2/registration.md',reg);
  writeJSON(root,'pilot/ra2/allocation.json',{amendment:'RA2',registration_commit:commit,registration_sha256:sha256(reg),retained_qids:retained});
  writeJSON(root,'pilot/ra2/selection.json',selection);
  writeJSON(root,'pilot/ra2/allocation-freeze.json',sealFiles(root,['pilot/ra2/registration.md','pilot/ra2/allocation.json','pilot/ra2/selection.json']));
  return {allocations:selection.frames.map(f=>f.quota)};
}

// RA3 transfers only unfilled slots; all decisions are sealed at their attempt boundary.
export function capacitySelection(selection,screen,ledger,rejected=[],ra4=false) {
  const keep=new Set(ledger.filter(a=>a.status==='accepted'&&!rejected.includes(a.attempt)).map(a=>a.qid));
  const used=new Set(ledger.map(a=>a.section_id)),next=structuredClone(selection);
  const rows=next.frames.map((f,index)=>{
    const slots=next.selected.filter(s=>s.source_id===f.source_id);
    const remaining=screen.screens.find(s=>s.source_id===f.source_id).remaining.filter(s=>s.eligible&&!used.has(s.section_id));
    return {f,index,era:slots[0]?.era??null,remaining,retained:slots.filter(s=>keep.has(s.qid)).length};
  });
  const transfers=[];
  const recentOrder=rows.filter(r=>r.era==='recent').sort((a,b)=>{
    const eligible=r=>screen.screens.find(s=>s.source_id===r.f.source_id).eligible_remaining??r.remaining.length;
    return eligible(b)-eligible(a)||a.index-b.index;
  });
  let cursor=selection.ra4_cursor??0;
  for(const era of ['recent','classic',null]){
    const group=rows.filter(r=>r.era===era),short=group.map(r=>({r,n:Math.max(0,r.f.quota-r.retained-r.remaining.length)}));
    const total=short.reduce((n,s)=>n+s.n,0);
    check(ra4&&era==='classic'||total<=(era===null?0:2),'RA3 era shortfall exceeds standing rule');
    for(const {r,n} of short)for(let i=0;i<n;i++){
      let recipient=group.filter(x=>x!==r&&x.f.quota<12&&x.f.quota<x.retained+x.remaining.length).sort((a,b)=>b.remaining.length-a.remaining.length||a.index-b.index)[0];
      let targetEra=era;
      if(!recipient&&ra4&&era==='classic'){
        check(next.selected.filter(s=>s.era==='classic').length>15,'RA4 classic minimum would be violated');
        for(let j=0;j<recentOrder.length;j++){
          const position=(cursor+j)%recentOrder.length,candidate=recentOrder[position];
          if(candidate.f.quota<12&&candidate.f.quota<candidate.retained+candidate.remaining.length){
            recipient=candidate;cursor=(position+1)%recentOrder.length;targetEra='recent';break;
          }
        }
        check(recipient,'RA4 total of sixty infeasible');
      }
      check(recipient,'RA3 recipient capacity exhausted');
      const slot=next.selected.filter(s=>s.source_id===r.f.source_id&&!keep.has(s.qid)).at(-1);
      const candidate=recipient.remaining.find(c=>!next.selected.some(s=>s.section_id===c.section_id));
      check(slot&&candidate,'RA3 transfer candidate missing');
      const row=[...selection.selected,...selection.reserves].find(s=>s.section_id===candidate.section_id);
      next.selected[next.selected.findIndex(s=>s.qid===slot.qid)]={...row,qid:slot.qid,era:targetEra,tag:null};
      r.f.quota--;recipient.f.quota++;
      transfers.push({qid:slot.qid,from:r.index+1,to:recipient.index+1});
    }
  }
  const selected=new Set(next.selected.map(s=>s.section_id));
  next.reserves=[...selection.selected,...selection.reserves].filter(s=>!selected.has(s.section_id));
  next.amendment=ra4?'RA4':'RA3';if(ra4)next.ra4_cursor=cursor;return {selection:next,transfers};
}
export function ra3Files(root) {
  if(!existsSync(join(root,'pilot/ra3/registration.json')))return [];
  const files=['pilot/ra3/registration.md','pilot/ra3/registration.json','pilot/ra3/registration-freeze.json'];
  for(let i=1;existsSync(join(root,`pilot/ra3/transfer-${i}.json`));i++)files.push(`pilot/ra3/transfer-${i}.json`,`pilot/ra3/transfer-${i}-freeze.json`);
  return files;
}
function replayCapacity(root,active) {
  if(!existsSync(join(root,'pilot/ra3/registration.json')))return active;
  verifySeal(root,json(root,'pilot/ra3/registration-freeze.json'));
  const reg=json(root,'pilot/ra3/registration.json');
  check(reg.registration_sha256===sha256(readPrivate(root,'pilot/ra3/registration.md')),'RA3 registration drift');
  active={...active,amendment:'RA3'};
  let boundary=reg.attempts;
  for(let i=1;existsSync(join(root,`pilot/ra3/transfer-${i}.json`));i++){
    verifySeal(root,json(root,`pilot/ra3/transfer-${i}-freeze.json`));
    const event=json(root,`pilot/ra3/transfer-${i}.json`);
    check(event.attempts>=boundary,'RA3 boundary reversed');boundary=event.attempts;
    const ledger=Array.from({length:event.attempts},(_,j)=>json(root,`authoring/attempt-${j+1}.json`));
    const result=capacitySelection(active,json(root,'pilot/ra1/pre-screen.json'),ledger,event.rejected);
    check(canonical(result)===canonical(event.result),'RA3 transfer drift');active=result.selection;
  }
  return active;
}
export function registerCapacity(root,commit) {
  check(!existsSync(join(root,'pilot/ra3/registration.json')),'RA3 already registered');
  check(/^[a-f0-9]{40}$/.test(commit),'RA3 registration commit required');
  const reg=execFileSync('git',['show',`${commit}:docs/research/design-map-depth/registration.md`]);
  check(reg.equals(readFileSync(new URL('./registration.md',import.meta.url)))&&reg.includes('Registration amendment RA3'),'RA3 must be committed');
  verifySeal(root,json(root,'pilot/ra2/checkpoint-freeze.json'));
  check(!existsSync(join(root,'authoring/attempt-64.json')),'RA3 requires unchanged checkpoint');
  writePrivate(root,'pilot/ra3/registration.md',reg);
  writeJSON(root,'pilot/ra3/registration.json',{registration_commit:commit,registration_sha256:sha256(reg),attempts:63});
  writeJSON(root,'pilot/ra3/registration-freeze.json',sealFiles(root,['pilot/ra3/registration.md','pilot/ra3/registration.json']));
  return ensureCapacity(root);
}
export function ensureCapacity(root) {
  const selection=activeSelection(root);if(!['RA3','RA4'].includes(selection.amendment))return selection;
  const amendment=selection.amendment.toLowerCase();
  const ledger=[];for(let i=1;existsSync(join(root,`authoring/attempt-${i}.json`));i++)ledger.push(json(root,`authoring/attempt-${i}.json`));
  const rejected=ledger.filter(a=>existsSync(join(root,`authoring/rejections/attempt-${a.attempt}.json`))).map(a=>a.attempt);
  const result=capacitySelection(selection,json(root,'pilot/ra1/pre-screen.json'),ledger,rejected,selection.amendment==='RA4');
  if(result.transfers.length){
    let i=1;while(existsSync(join(root,`pilot/${amendment}/transfer-${i}.json`)))i++;
    const path=`pilot/${amendment}/transfer-${i}.json`;
    writeJSON(root,path,{attempts:ledger.length,rejected,result});
    writeJSON(root,`pilot/${amendment}/transfer-${i}-freeze.json`,sealFiles(root,[path,...ledger.map(a=>`authoring/attempt-${a.attempt}.json`),...rejected.map(n=>`authoring/rejections/attempt-${n}.json`)]));
  }
  return result.selection;
}


export function ra4Files(root) {
  if(!existsSync(join(root,'pilot/ra4/registration.json')))return [];
  const files=['pilot/ra4/registration.md','pilot/ra4/registration.json','pilot/ra4/registration-freeze.json'];
  for(let i=1;existsSync(join(root,`pilot/ra4/transfer-${i}.json`));i++)files.push(`pilot/ra4/transfer-${i}.json`,`pilot/ra4/transfer-${i}-freeze.json`);
  return files;
}
function replayEraCapacity(root,active) {
  if(!existsSync(join(root,'pilot/ra4/registration.json')))return active;
  verifySeal(root,json(root,'pilot/ra4/registration-freeze.json'));
  const reg=json(root,'pilot/ra4/registration.json');
  check(reg.registration_sha256===sha256(readPrivate(root,'pilot/ra4/registration.md')),'RA4 registration drift');
  active={...active,amendment:'RA4',ra4_cursor:0};
  let boundary=reg.attempts;
  for(let i=1;existsSync(join(root,`pilot/ra4/transfer-${i}.json`));i++){
    verifySeal(root,json(root,`pilot/ra4/transfer-${i}-freeze.json`));
    const event=json(root,`pilot/ra4/transfer-${i}.json`);
    check(event.attempts>=boundary,'RA4 boundary reversed');boundary=event.attempts;
    const ledger=Array.from({length:event.attempts},(_,j)=>json(root,`authoring/attempt-${j+1}.json`));
    const result=capacitySelection(active,json(root,'pilot/ra1/pre-screen.json'),ledger,event.rejected,true);
    check(canonical(result)===canonical(event.result),'RA4 transfer drift');active=result.selection;
  }
  return active;
}
export function registerEraCapacity(root,commit) {
  check(!existsSync(join(root,'pilot/ra4/registration.json')),'RA4 already registered');
  check(/^[a-f0-9]{40}$/.test(commit),'RA4 registration commit required');
  const reg=execFileSync('git',['show',`${commit}:docs/research/design-map-depth/registration.md`]);
  check(reg.equals(readFileSync(new URL('./registration.md',import.meta.url)))&&reg.includes('Registration amendment RA4'),'RA4 must be committed');
  verifySeal(root,json(root,'pilot/ra3/checkpoint-freeze.json'));
  check(!existsSync(join(root,'authoring/attempt-71.json')),'RA4 requires unchanged checkpoint');
  writePrivate(root,'pilot/ra4/registration.md',reg);
  writeJSON(root,'pilot/ra4/registration.json',{registration_commit:commit,registration_sha256:sha256(reg),attempts:70});
  writeJSON(root,'pilot/ra4/registration-freeze.json',sealFiles(root,['pilot/ra4/registration.md','pilot/ra4/registration.json']));
  return ensureCapacity(root);
}
