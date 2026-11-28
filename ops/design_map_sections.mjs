// Optional local source retrieval. Segment bounds are authoritative; card citations never choose the hits.
import { lstatSync, readFileSync } from 'node:fs';
import { buildTermIndex, searchEntries } from './design_map.mjs';
import { safePath, sourceLines } from './design_map_segment.mjs';

const heading=s=>s.replace(/<[^>]*>/g,' ').replace(/^\s*#+\s*/,'').replace(/[*_]/g,'')
  .normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ').replace(/[.:]+$/,'');
// Same non-guidance categories as the depth study's experimental selector, without its uncalibrated cutoff.
const nonGuidance=new Set(['index','indexes','subject index','author index','name index','general index',
  'contents','table of contents','bibliography','references','acknowledgments','acknowledgements',
  'copyright','copyright page','title page','colophon','about the author','about the authors','preface','foreword']);
function excluded(segment,text) {
  const firstHeading=text.split('\n').find(line=>/^\s*#{1,6}\s+/.test(line));
  return [segment.chapter,segment.section,firstHeading].filter(Boolean).flatMap(s=>s.split('›')).some(s=>{
    const value=heading(s);return nonGuidance.has(value)||/^praise for\s+/.test(value);
  });
}
const range=s=>Number.isSafeInteger(s.start)&&Number.isSafeInteger(s.end)&&s.start>0&&s.end>=s.start;
function payload(lines,segment) {
  if(!range(segment)||segment.end>lines.length)throw new Error('invalid segment bounds');
  return lines.slice(segment.start-1,segment.end).join('\n');
}
function loadSections(dir) {
  let manifest,sources;
  try {
    const file=safePath(dir,'segments.json');
    if(!lstatSync(file).isFile())throw new Error();
    manifest=JSON.parse(readFileSync(file,'utf8'));
  }catch {throw new Error('missing or unreadable segment manifest');}
  if(!Array.isArray(manifest?.books)||manifest.books.some(b=>!Array.isArray(b?.segments)))throw new Error('invalid segment manifest');
  try {sources=safePath(dir,'sources');if(!lstatSync(sources).isDirectory())throw new Error();}
  catch {throw new Error('missing or unreadable sources folder');}
  // Ignore manifest.sources: generated metadata cannot grant reads outside the selected map.
  const entries=[],files=new Map(),seen=new Set();
  for(const book of manifest.books)for(const segment of book.segments) {
    if(!segment||!range(segment)||typeof segment.prefix!=='string'||!segment.prefix||
      typeof segment.book!=='string'||typeof segment.file!=='string'||
      [segment.chapter,segment.section].some(v=>v!==undefined&&typeof v!=='string'))throw new Error('invalid segment manifest');
    const sourceClass=segment.class??book.class??manifest.class;
    const key=JSON.stringify([sourceClass,segment.book,segment.file]);
    let lines;
    try {
      if(!files.has(key))files.set(key,sourceLines(sources,segment.book,segment.file,sourceClass));
      lines=files.get(key);
    }catch {throw new Error('missing or unreadable source');}
    const text=payload(lines,segment),id=JSON.stringify([key,segment.start,segment.end]);
    if(seen.has(id)||excluded(segment,text))continue;
    seen.add(id);
    // Adapt whole segments to the existing BM25 field analyser, with no new scorer or model/provider call.
    entries.push({code:id,title:[segment.chapter,segment.section].filter(Boolean).join(' '),directive:text,
      tags:[],domain:'',segment,sourceClass});
  }
  return {entries,index:buildTermIndex(entries)};
}

export function createSectionSearcher(dir) {
  let snapshot;
  return query=>{
    try {
      snapshot??=loadSections(dir);
      const hits=searchEntries(snapshot.entries,query,{index:snapshot.index,max:2});
      // Recheck only the selected files. A replaced/missing source cannot serve stale or unconfined text.
      for(const hit of hits) {
        let text;
        try {text=payload(sourceLines(safePath(dir,'sources'),hit.segment.book,hit.segment.file,hit.sourceClass),hit.segment);}
        catch {throw new Error('missing or unreadable source');}
        if(text!==hit.directive)throw new Error('source changed; restart the server to refresh sections');
      }
      return {hits,reason:hits.length?null:'no matching guidance sections'};
    }catch(error) {return {hits:[],reason:error.message};}
  };
}

export const renderSection=({map,segment,directive})=>
  `Source section (${map} map; book: ${segment.book}; file: ${segment.file}; lines: ${segment.start}–${segment.end})\n${directive}`;
