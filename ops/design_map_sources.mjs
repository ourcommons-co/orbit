// Mechanical source checks shared by lint and every merge publication path.
import { PROJECT_KINDS, projectUnitFaults, projectCitationFaults, readProjectSources } from './design_map_project.mjs';
import { rfcUnitFaults, rfcCitationFaults, segmentRfcText } from './design_map_rfc.mjs';
import { sourceLines } from './design_map_segment.mjs';
export const TEXT_FIELDS=['title','directive','rationale','problem','applies_when','does_not_apply_when','trade_off','check','anti_pattern','slug','section','tags','details'];
const words=s=>String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu)??[];
const range=r=>Array.isArray(r)&&r.length===2&&r.every(n=>Number.isSafeInteger(n)&&n>0)&&r[0]<=r[1];
export function sourceChecker(sources,segments) {
  let projectRecords;
  const cache=new Map(),rfcCache=new Map(),manifest=segments?.books?.flatMap(b=>b.segments)??[];
  return entries=>{
    const faults=[],quotations=[];
    for(const e of entries) {
      if(PROJECT_KINDS.includes(e.kind)||e.citation?.class==='project'||e.citations?.some(c=>c.class==='project'))faults.push(...projectUnitFaults(e).map(f=>`${e.code}: ${f}`));
      const citations=e.citations??(e.citation?[e.citation]:[]);
      if(!citations.length){faults.push(`${e.code}: missing citation`);continue;}
      for(const c of citations) {
        if(PROJECT_KINDS.includes(e.kind)||c.class==='project') {
          try {projectRecords??=readProjectSources(sources).records;faults.push(...projectCitationFaults(c,projectRecords).map(f=>`${e.code}: ${f}`));}
          catch {faults.push(`${e.code}: missing or invalid project source set`);}
        }
        const sourceKey=JSON.stringify([c.class,c.book,c.file]);let lines;
        try { if(!cache.has(sourceKey))cache.set(sourceKey,sourceLines(sources,c.book,c.file,c.class));lines=cache.get(sourceKey); }
        catch(err){faults.push(`${e.code}: missing or invalid source: ${err.message}`);continue;}
        const candidates=manifest.filter(s=>s.book===c.book&&s.file===c.file&&(c.prefix
          ?c.prefix===s.prefix
          :(e.merged_from??[e.code]).some(code=>code.startsWith(s.prefix+'-'))&&range(c.lines)&&s.start<=c.lines[0]&&c.lines[1]<=s.end));
        if(manifest.length&&candidates.length!==1){faults.push(`${e.code}: citation has no unambiguous originating segment`);continue;}
        const sg=candidates[0];
        const bounds=sg?[sg.start,sg.end]:c.segment;
        if(!range(bounds)){faults.push(`${e.code}: citation lacks originating segment range`);continue;}
        if(!range(c.lines)||c.lines[0]<bounds[0]||c.lines[1]>bounds[1]||bounds[1]>lines.length){faults.push(`${e.code}: citation lines outside segment or source`);continue;}
        // Lint options are structured configuration data, intentionally preserved verbatim.
        // File membership and exact source bounds above still apply to every lint citation.
        if(c.class==='lint')continue;
        if(c.class==='rfc') {
          try {
            if(!rfcCache.has(sourceKey))rfcCache.set(sourceKey,segmentRfcText(lines.join('\n'),c.file));
            faults.push(...rfcCitationFaults(c,e.code,rfcCache.get(sourceKey)).map(f=>`${e.code}: ${f}`));
          }catch(err){faults.push(`${e.code}: RFC citation: ${err.message}`);}
          faults.push(...rfcUnitFaults({...e,lines:c.lines},lines).map(f=>`${e.code}: ${f}`));
        }
        const source=words(lines.slice(c.lines[0]-1,c.lines[1]).join(' ')),grams=new Set();
        for(let i=0;i+12<=source.length;i++)grams.add(source.slice(i,i+12).join(' '));
        for(const field of TEXT_FIELDS) {
          if(c.class==='rfc'&&field==='directive'&&e.requirement!=='PROCEDURE')continue;
          const tokens=words(Array.isArray(e[field])?e[field].join(' '):typeof e[field]==='object'?JSON.stringify(e[field]):e[field]??'');
          for(let i=0;i+12<=tokens.length;i++) {
            const run=tokens.slice(i,i+12).join(' ');
            if(grams.has(run)){quotations.push({code:e.code,field,run});break;}
          }
        }
      }
    }
    return {faults,quotations};
  };
}
export function sourceFaults(report) { return [...report.faults,...report.quotations.map(q=>`${q.code}: quotation in ${q.field}: ${q.run}`)]; }

// Partition without changing the gates. sourceOnly is the pre-spend check: book
// merge turns may still paraphrase quotations and repair empty/long text fields.
export function publicationReport(entries,check,{sourceOnly=false}={}) {
  const accepted=[],refused=[];
  for(const e of entries) {
    const report=check([e]),messages=[...report.faults],fields=new Set();
    if(messages.some(m=>/RFC directive/.test(m)))fields.add('directive');
    if(!sourceOnly) {
      for(const q of report.quotations){messages.push(`${e.code}: quotation in ${q.field}: ${q.run}`);fields.add(q.field);}
      for(const field of ['title','directive','check'])if(typeof e[field]!=='string'||!e[field].trim()) {
        messages.push(`${e.code}: ${field} is required`);fields.add(field);
      }
      if(typeof e.directive==='string'&&e.directive.trim().split(/\s+/).length>40) {
        messages.push(`${e.code}: directive must contain 1–40 words`);fields.add('directive');
      }
      if(!Array.isArray(e.tags)||e.tags.some(t=>typeof t!=='string'||!t.trim())) {
        messages.push(`${e.code}: tags must be an array of nonempty strings`);fields.add('tags');
      }
    }
    if(messages.length)refused.push({code:e.code,messages:[...new Set(messages)],fields:[...fields].sort()});
    else accepted.push(e);
  }
  return {entries:accepted,refused};
}
