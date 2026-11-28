// R1 repairs operate on source-bound units, never arbitrary punctuation stripping.
import { canonical, sha256 } from './extract.mjs';
import { normalizedTitle } from './heading-coverage.mjs';
export const R1_RULE = Object.freeze({version:'structure-repair/R1',proposal_ceiling:600,attempts_per_section:2,
  retry:'invalid proposals only',order:'manifest source then frozen section order',
  heading:'unique complete reference line(s), same chapter and original destination; normalize single-line native heading markup',
  code:'exact full-line monospace XML evidence; preserve every literal byte',
  unresolved:'retain flags without an evidenced complete boundary'});
const compact = s => s.replace(/\s/gu,'');
const lines = s => s.match(/[^\n]*\n|[^\n]+$/g) ?? [];
export function referenceFor(input, miss) {
  return input.heading.references[miss.ordinal] ?? input.heading.printed_references?.find(r=>r.title===miss.title&&r.chapter_id===miss.chapter_id);
}
export function flagsFor(section, result, input) {
  const units=input.units.slice(section.start,section.end);
  const flags=result.block.failures.filter(f=>f.locator?.page ? units.some(u=>u.locator.page===f.locator.page) :
    section.blocks.some(b=>b.id===f.id)).map(evidence=>({type:'block',evidence}));
  for(const miss of result.heading.unmatched) {
    const ref=referenceFor(input,miss);
    if(units.some(u=>ref ? (input.original.format==='pdf'?u.locator.page===Number(ref.location):u.locator.member===ref.location) : u.chapter_id===miss.chapter_id))
      flags.push({type:'heading',evidence:miss});
  }
  return flags;
}
export function repairQueue(sources) {
  return sources.flatMap(({input,result})=>result.sections.flatMap(s=>{
    const flags=flagsFor(s,result,input);
    return flags.length?[{source_id:result.source_id,section_id:s.section_id,start:s.start,end:s.end,flags}]:[];
  }));
}
export function checkAttempt(queue, ledger, entry, attempt=1) {
  if(ledger.length>=R1_RULE.proposal_ceiling)throw new Error('R1 proposal ceiling');
  const slot=queue.findIndex(q=>q.section_id===entry.section_id);
  if(slot<0||canonical(queue[slot])!==canonical(entry))throw new Error('not a frozen flagged section');
  const prior=ledger.filter(p=>p.section_id===entry.section_id);
  if(attempt!==prior.length+1||attempt>2||prior.length&&prior[0].status!=='invalid')throw new Error('R1 retry forbidden');
  const next=queue.find(q=>!ledger.some(p=>p.section_id===q.section_id));
  if(!prior.length&&next?.section_id!==entry.section_id)throw new Error('R1 source order');
}
function projection(u) {
  if(u.type==='heading') {
    const prefix='#'.repeat(u.level)+' ';
    const rendered=u.body.slice(prefix.length);
    if(!u.body.startsWith(prefix)||(rendered!==u.raw&&!(lines(u.raw).filter(l=>l.trim()).length===1&&rendered===u.raw.trim()+'\n')))throw new Error('heading markup outside source span');
    return u.raw;
  }
  if(u.type==='code'&&u.r1_fence) {
    if(u.body!==u.r1_fence+'\n'+u.raw+(u.raw.endsWith('\n')?'':'\n')+u.r1_fence)throw new Error('code whitespace or fence changed');
    return u.raw;
  }
  return u.body;
}
export function verifyRepairUnits(before,after) {
  if(before.map(u=>u.raw).join('')!==after.map(u=>u.raw).join(''))throw new Error('repair changed source sequence');
  if(before.length&&(!after.length||before[0].start!==after[0].start||before.at(-1).end!==after.at(-1).end))throw new Error('repair span bounds');
  for(let i=0;i<after.length;i++) {
    const u=after[i];
    if(u.end-u.start!==[...u.raw].length||i&&u.start!==after[i-1].end)throw new Error('repair span gap');
  }
  // An unchanged native HTML/code unit stays byte-identical. New units may only
  // split plain text or re-mark a heading, with an explicit source projection.
  let ai=0;
  for(const b of before) {
    const group=[];while(ai<after.length&&after[ai].start<b.end)group.push(after[ai++]);
    if(!group.length&&b.start===b.end) {group.push(after[ai++]);}
    if(group.length===1&&canonical(b)===canonical(group[0]))continue;
    if(!['paragraph','heading'].includes(b.type)||b.body!==(b.type==='heading'?'#'.repeat(b.level)+' ':'')+b.raw)
      throw new Error('literal/native block edited');
    if(group.some(u=>!['paragraph','heading','code'].includes(u.type)))throw new Error('unsupported structural edit');
    if(group.map(projection).join('')!==b.raw)throw new Error('non-markup content changed');
    if(group.some(u=>u.type==='code'&&!u.r1_fence))throw new Error('unbound literal block');
  }
  return {verdict:'content-preserved',before_sha256:sha256(canonical(before)),after_sha256:sha256(canonical(after))};
}
export function unifiedDiff(before,after) {
  if(before===after)return '';
  const split=text=>text ? (text.endsWith('\n')?text.slice(0,-1):text).split('\n') : [];
  const a=split(before),b=split(after);
  const render=(rows,prefix,text)=>rows.map(line=>prefix+line+'\n').join('')+
    (rows.length&&!text.endsWith('\n')?'\\ No newline at end of file\n':'');
  return `--- before\n+++ after\n@@ -${a.length?1:0},${a.length} +${b.length?1:0},${b.length} @@\n`+
    render(a,'-',before)+render(b,'+',after);
}
// xmlPages is parsed independently from the retained original XML. A full line
// is code only when every character is evidenced in monospace rows at that y.
export function proposeRepair(input,entry,xmlPages={}) {
  const original=input.units.slice(entry.start,entry.end),after=[],actions=[];
  for(const u of original) {
    if(u.type==='heading'&&lines(u.raw).filter(l=>l.trim()).length===1&&u.body==='#'.repeat(u.level)+' '+u.raw) {
      const body='#'.repeat(u.level)+' '+u.raw.trim()+'\n';
      after.push({...u,body});
      if(body!==u.body)actions.push({kind:'heading-layout',locator:u.locator,start:u.start,end:u.end,evidence_sha256:u.evidence_sha256});
      continue;
    }
    if(!['paragraph','heading'].includes(u.type)||u.body!==(u.type==='heading'?'#'.repeat(u.level)+' ':'')+u.raw) {after.push(u);continue;}
    const ls=lines(u.raw), marks=new Map();
    if(u.type==='paragraph')for(const f of entry.flags.filter(f=>f.type==='heading')) {
      const ref=referenceFor(input,f.evidence);
      if(!ref||u.chapter_id!==ref.chapter_id||!(input.original.format==='pdf'?u.locator.page===Number(ref.location):u.locator.member===ref.location))continue;
      const hits=[];
      for(let i=0;i<ls.length;i++)for(let n=1;n<=3&&i+n<=ls.length;n++) {
        if(!ls[i].trim()||!ls[i+n-1].trim())continue;
        const raw=ls.slice(i,i+n).join('');
        if(normalizedTitle(raw)===normalizedTitle(ref.title))hits.push({i,n});
      }
      // Never turn a prose substring or a repeated running header into a heading.
      if(hits.length===1&&!marks.has(hits[0].i))marks.set(hits[0].i,{kind:'heading',n:hits[0].n,ref});
    }
    if(u.type==='paragraph'&&u.locator.page) {
      const page=xmlPages[u.locator.page];
      const code=ls.map(l=>!!l.trim()&&page?.full_code_lines?.includes(compact(l)));
      for(let i=0;i<ls.length;i++)if(code[i]) {
        let end=i+1;while(end<ls.length&&(code[end]||!ls[end].trim()))end++;
        while(end>i+1&&!ls[end-1].trim())end--;
        // At least two evidenced code lines and explicit blank paragraph edges.
        if(code.slice(i,end).filter(Boolean).length>=2&&i>0&&!ls[i-1].trim()&&end<ls.length&&!ls[end].trim()&&
           ![...marks].some(([k,m])=>k<end&&k+m.n>i))marks.set(i,{kind:'code',n:end-i});
        i=end-1;
      }
    }
    if(!marks.size){after.push(u);continue;}
    let offset=u.start,i=0;
    while(i<ls.length) {
      const m=marks.get(i);let n=m?.n??1;
      if(!m)while(i+n<ls.length&&!marks.has(i+n))n++;
      const raw=ls.slice(i,i+n).join(''),locator={...u.locator};
      if(locator.line)locator.line+=i;else locator.subline=i;
      const v={...u,raw,body:raw,start:offset,end:offset+[...raw].length,locator,type:m?.kind??'paragraph',level:null,title:null};
      delete v.heading_id;
      if(m?.kind==='heading') {
        v.level=Math.min(6,Math.max(1,(m.ref.title.match(/^\s*\d+(\.\d+)*/)?.[0].split('.').length??1)+1));
        v.title=raw.trim();v.heading_id='r1-'+sha256(canonical(locator)).slice(0,16);v.body='#'.repeat(v.level)+' '+raw;
      }
      if(m?.kind==='code') {
        v.r1_fence='`'.repeat(Math.max(3,1+Math.max(0,...[...raw.matchAll(/`+/g)].map(x=>x[0].length))));
        v.body=v.r1_fence+'\n'+raw+(raw.endsWith('\n')?'':'\n')+v.r1_fence;
      }
      after.push(v);if(m)actions.push({kind:m.kind,locator,start:v.start,end:v.end,evidence_sha256:u.evidence_sha256});
      offset=v.end;i+=n;
    }
  }
  const verification=verifyRepairUnits(original,after);
  return {after,actions,verification,diff:unifiedDiff(original.map(u=>u.body).join('\n\n'),after.map(u=>u.body).join('\n\n'))};
}
export function remainingBlockFlags(input,xmlPages) {
  return input.block_failures.filter(f=>{
    const pageUnits=input.units.filter(u=>u.locator.page===f.locator.page),page=xmlPages[f.locator.page];
    const fenced=pageUnits.filter(u=>u.type==='code'&&u.r1_fence);
    if(f.type==='code') {
      // Inline monospace and cross-page/ambiguous blocks remain unresolved.
      return !page?.mono_texts?.length||page.mixed_monospace!==false||!page.full_code_lines.length||
        !page.full_code_lines.every(t=>fenced.some(u=>lines(u.raw).some(l=>compact(l)===t)));
    }
    if(f.type==='table')return !f.locator.lines.every(line=>fenced.some(u=>line>=u.locator.line&&line<u.locator.line+lines(u.raw).length));
    return true;
  });
}
