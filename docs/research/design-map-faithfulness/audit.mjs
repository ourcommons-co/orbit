// Research utility: deterministic selection, source windows and arithmetic only; never assigns grades.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readMap, mapHash } from '../../../ops/design_map.mjs';
import { sourceLines } from '../../../ops/design_map_segment.mjs';
export const SEED = 'RS-MV82K9IPPN2P-faithfulness-20261014';
export const GRADES = ['faithful', 'partial', 'unsupported', 'contradicted'];
export const sha = s => createHash('sha256').update(s).digest('hex');
const order = (a,b) => a < b ? -1 : a > b ? 1 : 0;
export const stratum = e => `${e.domain}/${new Set(e.citations.map(c=>c.book)).size > 1 ? 'merged' : 'single-book'}`;
export function select(entries, seed=SEED, size=200) {
  const groups = new Map();
  for (const e of entries) { const k=stratum(e); if(!groups.has(k))groups.set(k,[]); groups.get(k).push(e); }
  const strata=[...groups].sort(([a],[b])=>order(a,b)).map(([key,es])=>({key,population:es.length,n:Math.min(2,es.length)}));
  const minimum=strata.reduce((s,h)=>s+h.n,0), capacity=entries.length-minimum;
  if(!Number.isInteger(size)||size<minimum||size>entries.length)throw new Error('sample size outside allocation bounds');
  let remaining=size-minimum;
  for(const h of strata) { const quota=capacity ? remaining*(h.population-h.n)/capacity : 0;h.remainder=quota-Math.floor(quota);h.n+=Math.floor(quota); }
  let left=size-strata.reduce((s,h)=>s+h.n,0);
  for(const h of [...strata].sort((a,b)=>b.remainder-a.remainder||order(a.key,b.key))) { if(!left)break;if(h.n<h.population){h.n++;left--;} }
  const selected=strata.flatMap(h=>groups.get(h.key).map(e=>({e,rank:sha(`${seed}\n${e.code}`)})).sort((a,b)=>order(a.rank,b.rank)||order(a.e.code,b.e.code)).slice(0,h.n).map(({e,rank})=>({...e,stratum:h.key,rank})));
  return {seed,population:entries.length,strata:strata.map(({remainder,...h})=>h),entries:selected};
}
export function selectProcessed(entries, codes, seed, size) {
  if (!Array.isArray(codes) || !codes.every(c => typeof c === 'string')) throw new Error('processed codes must be an array of strings');
  const eligible = new Set(codes), known = new Set(entries.map(e => e.code));
  if (eligible.size !== codes.length) throw new Error('duplicate processed code');
  if (codes.some(c => !known.has(c))) throw new Error('unknown processed code');
  const population = entries.filter(e => eligible.has(e.code));
  const sample = select(population, seed, size);
  sample.eligible = population.map(e => ({code:e.code,domain:e.domain,citations:e.citations.map(c=>({book:c.book}))})).sort((a,b)=>order(a.code,b.code));
  return sample;
}
export function window(lines, citation) {
  const [a,b]=citation.lines;
  if(!Number.isInteger(a)||!Number.isInteger(b)||a<1||b<a||b>lines.length)throw new Error('citation outside source');
  const start=Math.max(1,a-20),end=Math.min(lines.length,b+20);
  return {start,end,text:lines.slice(start-1,end).join('\n')};
}
export const weakest = values => {
  if (!values.length) throw new Error('missing grades');
  return GRADES[Math.max(...values.map(g=>{ const i=GRADES.indexOf(g);if(i<0)throw new Error('invalid grade');return i; }))];
};
export function wilson(k,n) {
  if(!Number.isInteger(k)||!Number.isInteger(n)||n<1||k<0||k>n)throw new Error('invalid binomial count');
  const z=1.959963984540054,p=k/n,d=1+z*z/n,c=(p+z*z/(2*n))/d,m=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;
  return {k,n,rate:p,low:Math.max(0,c-m),high:Math.min(1,c+m)};
}
export function summarize(sample, grades) {
  validateAudit(sample, grades);
  return ['overall',...sample.strata.map(s=>s.key)].map(key=>{
    const codes=new Set(sample.entries.filter(e=>key==='overall'||e.stratum===key).map(e=>e.code));
    const rows=grades.filter(g=>codes.has(g.code));
    if(rows.length!==codes.size||new Set(rows.map(r=>r.code)).size!==codes.size)throw new Error('missing or duplicate grades');
    return {stratum:key,n:rows.length,...Object.fromEntries(['directive','rationale','overall'].map(field=>[field,Object.fromEntries(GRADES.map(g=>[g,wilson(rows.filter(r=>r[field]===g).length,rows.length)]))])),citation:Object.fromEntries(['locates','does-not-locate'].map(g=>[g,wilson(rows.filter(r=>r.citation===g).length,rows.length)])),severe:wilson(rows.filter(r=>['unsupported','contradicted'].includes(r.overall)).length,rows.length)};
  });
}
export function validateAudit(sample, grades) {
  const byCode = new Map(grades.map(g => [g.code, g]));
  if (byCode.size !== grades.length || grades.length !== sample.entries.length) throw new Error('missing or duplicate grades');
  for (const e of sample.entries) {
    const g = byCode.get(e.code);
    if (!g || g.stratum !== e.stratum || g.citations.length !== e.citations.length) throw new Error('grade coverage mismatch');
    for (const [i, c] of g.citations.entries()) {
      if (c.citation_index !== i || JSON.stringify(c.citation) !== JSON.stringify(e.citations[i])) throw new Error('citation mismatch');
      weakest([c.directive, c.rationale]);
      if (!['locates', 'does-not-locate'].includes(c.location) || !c.mode || !c.reason?.trim() || /[\r\n]/.test(c.reason)) throw new Error('invalid citation judgment');
    }
    const d = weakest(g.citations.map(c => c.directive)), r = weakest(g.citations.map(c => c.rationale));
    const location = g.citations.some(c => c.location === 'does-not-locate') ? 'does-not-locate' : 'locates';
    if (g.directive !== d || g.rationale !== r || g.overall !== weakest([d,r]) || g.citation !== location) throw new Error('incorrect weakest aggregation');
  }
}
export function renderTables(sample, grades) {
  const stats = summarize(sample, grades);
  const cell = x => `${x.k}/${x.n}: ${(100*x.rate).toFixed(1)}% [${(100*x.low).toFixed(1)}, ${(100*x.high).toFixed(1)}]`;
  return ['directive','rationale','overall','citation'].map(field => {
    const labels = field === 'citation' ? ['locates','does-not-locate'] : GRADES;
    return `### ${field === 'overall' ? 'Weakest overall' : field[0].toUpperCase()+field.slice(1)} grades\n\n` +
      `| Stratum | ${labels.join(' | ')} |\n|---|${labels.map(()=>'---').join('|')}|\n` +
      stats.map(s => `| ${s.stratum} | ${labels.map(g=>cell(s[field][g])).join(' | ')} |`).join('\n');
  }).join('\n\n');
}
export function compareAudits(originalSample, originalGrades, repairedSample, repairedGrades) {
  const identity = sample => sample.entries.map(e => [e.code,e.stratum,e.citations]).sort((a,b)=>order(a[0],b[0]));
  if (originalSample.seed !== repairedSample.seed || JSON.stringify(identity(originalSample)) !== JSON.stringify(identity(repairedSample))) throw new Error('paired entries or citation windows differ');
  const original = summarize(originalSample,originalGrades), repaired = summarize(repairedSample,repairedGrades);
  const byCode = new Map(repairedGrades.map(g=>[g.code,g]));
  const repairedText = new Map(repairedSample.entries.map(e=>[e.code,e]));
  const originalText = new Map(originalSample.entries.map(e=>[e.code,e]));
  const transitions = Object.fromEntries(GRADES.map(a=>[a,Object.fromEntries(GRADES.map(b=>[b,0]))]));
  const worsened = [];
  let improved=0,worsenedOverall=0;
  for (const a of originalGrades) {
    const b=byCode.get(a.code);
    transitions[a.overall][b.overall]++;
    if(GRADES.indexOf(b.overall)<GRADES.indexOf(a.overall))improved++;
    if(GRADES.indexOf(b.overall)>GRADES.indexOf(a.overall))worsenedOverall++;
    const fields=['directive','rationale','overall'].filter(f=>GRADES.indexOf(b[f])>GRADES.indexOf(a[f]));
    if(a.citation==='locates'&&b.citation==='does-not-locate')fields.push('citation');
    const citations=a.citations.flatMap((c,index)=>{
      const other=b.citations[index], declined=['directive','rationale'].filter(f=>GRADES.indexOf(other[f])>GRADES.indexOf(c[f]));
      if(c.location==='locates'&&other.location==='does-not-locate')declined.push('location');
      return declined.length ? [{index,fields:declined}] : [];
    });
    if(fields.length||citations.length)worsened.push({code:a.code,fields,citations,before:a.overall,after:b.overall,
      text_changed:['directive','rationale'].some(f=>originalText.get(a.code)[f]!==repairedText.get(a.code)[f])});
  }
  return {n:originalGrades.length,keep:repaired[0].severe.k<=original[0].severe.k&&repaired[0].overall.faithful.k>original[0].overall.faithful.k,
    improved,worsenedOverall,unchanged:originalGrades.length-improved-worsenedOverall,transitions,worsened,original,repaired};
}
export function main(args) {
  const [cmd,...rest]=args,opts={};
  for(let i=0;i<rest.length;i+=2){if(!rest[i]?.startsWith('--')||!rest[i+1])throw new Error('expected --key value');opts[rest[i].slice(2)]=rest[i+1];}
  const need=k=>{if(!opts[k])throw new Error(`--${k} required`);return opts[k];};
  if(cmd==='sample') {
    const map=readMap(resolve(need('map')));if(map.faults.length)throw new Error(map.faults.join('\n'));
    const sample=opts.codes ? selectProcessed(map.entries,JSON.parse(readFileSync(opts.codes,'utf8')),opts.seed??SEED,Number(opts.size??200)) : select(map.entries,opts.seed??SEED,Number(opts.size??200));sample.map_hash=mapHash(map.files);
    sample.metadata_hash=JSON.parse(readFileSync(resolve(opts.map,'map.json'),'utf8')).hash;
    const cache=new Map();
    sample.entries=sample.entries.map(e=>({code:e.code,domain:e.domain,stratum:e.stratum,rank:e.rank,confidence:e.confidence,merged_from:e.merged_from,directive:e.directive,rationale:e.rationale,citations:e.citations.map(c=>{
      const key=JSON.stringify([c.book,c.file]);if(!cache.has(key))cache.set(key,sourceLines(resolve(need('sources')),c.book,c.file));
      const lines=cache.get(key),w=window(lines,c);return {...c,read_range:[w.start,w.end],source_sha256:sha(lines.join('\n')),window_sha256:sha(w.text)};
    })}));
    writeFileSync(need('out'),JSON.stringify(sample,null,2)+'\n');
  } else if(cmd==='read') {
    const sample=JSON.parse(readFileSync(need('sample'),'utf8'));
    const start=Number(opts.start??0),count=Number(opts.count??1);
    if (!Number.isInteger(start) || start < 0 || start >= sample.entries.length || !Number.isInteger(count) || count < 1) throw new Error('invalid read range');
    for(const [offset,e] of sample.entries.slice(start,start+count).entries()) {
      console.log(`\nENTRY ${start+offset} ${e.code} (${e.confidence})\nD: ${e.directive}\nR: ${e.rationale}`);
      for(const [i,c] of e.citations.entries()) {
        const lines=sourceLines(resolve(need('sources')),c.book,c.file),w=window(lines,c);
        if(sha(lines.join('\n'))!==c.source_sha256||sha(w.text)!==c.window_sha256)throw new Error('source changed since sample');
        console.log(`CITATION ${i} ${c.book} ${c.lines.join('-')} (read ${w.start}-${w.end})\n`+w.text.split('\n').map((l,j)=>`${w.start+j}${w.start+j>=c.lines[0]&&w.start+j<=c.lines[1]?'*':' '}: ${l}`).join('\n'));
      }
    }
  } else if(cmd==='stats' || cmd==='tables' || cmd==='compare') {
    const sample=JSON.parse(readFileSync(need('sample'),'utf8')), grades=JSON.parse(readFileSync(need('grades'),'utf8'));
    if (grades.seed !== sample.seed || grades.map_hash !== sample.map_hash) throw new Error('audit snapshot mismatch');
    if(cmd==='compare') {
      const repairedSample=JSON.parse(readFileSync(need('repaired-sample'),'utf8')),repairedGrades=JSON.parse(readFileSync(need('repaired-grades'),'utf8'));
      if(repairedGrades.seed!==repairedSample.seed||repairedGrades.map_hash!==repairedSample.map_hash||sample.seed!==repairedSample.seed)throw new Error('audit snapshot mismatch');
      console.log(JSON.stringify(compareAudits(sample,grades.entries,repairedSample,repairedGrades.entries),null,2));
    } else console.log(cmd==='tables' ? renderTables(sample, grades.entries) : JSON.stringify(summarize(sample,grades.entries),null,2));
  } else throw new Error('commands: sample --map DIR --sources DIR --out FILE [--codes FILE --seed NAME --size N]; read --sample FILE --sources DIR [--start N --count N]; stats --sample FILE --grades FILE; compare --sample FILE --grades FILE --repaired-sample FILE --repaired-grades FILE');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)try{main(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=1;}
