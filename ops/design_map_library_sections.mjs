// A local, rebuildable projection of the private canonical library into the existing segment contract.
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { parse } from 'yaml';
import { safePath } from './design_map_segment.mjs';
import { readMap } from './design_map.mjs';

const generator='canonical-library-sections/1';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=path=>JSON.parse(readFileSync(path,'utf8'));
const requireValue=(condition,message)=>{if(!condition)throw new Error(message);};
const component=value=>typeof value==='string'&&/^[\w.-]+$/.test(value)&&!['.','..'].includes(value);

/** Pure adaptation: canonical metadata is not source text and never becomes a searchable payload. */
export function canonicalSection(bytes,sourceId) {
  const match=bytes.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n\r?\n([\s\S]*)$/);
  requireValue(match,'invalid canonical section front matter');
  const meta=parse(match[1]);
  requireValue(meta?.source_id===sourceId&&typeof meta.section_id==='string'&&meta.section_id.startsWith(sourceId+'/'),
    'canonical section identity mismatch');
  requireValue(Array.isArray(meta.heading_path)&&meta.heading_path.every(x=>typeof x==='string'),'invalid canonical heading path');
  const payload=match[2].replace(/\r\n/g,'\n').replace(/\n$/,'');
  requireValue(payload.length>0,'empty canonical section');
  return {prefix:meta.section_id,chapter:meta.heading_path.slice(0,-1).join(' › '),
    section:meta.heading_path.at(-1)??'',payload};
}

function indexedSections(root,source) {
  const base=safePath(root,'canonical',source.source_id),seen=new Set(),sections=[];
  const qualityBytes=readFileSync(safePath(root,'sources',source.source_id,'quality.json'),'utf8');
  requireValue(hash(qualityBytes)===source.quality_sha256,'canonical quality hash mismatch');
  const quality=JSON.parse(qualityBytes);
  requireValue(Array.isArray(quality.canonical),'canonical quality inventory missing');
  const hashes=new Map(quality.canonical.map(row=>[row.path,row.sha256]));
  function visit(path,expected) {
    requireValue(!seen.has(path),'duplicate or cyclic canonical index link');seen.add(path);
    const bytes=readFileSync(path,'utf8');
    requireValue(!expected||hash(bytes)===expected,'canonical index or section hash mismatch');
    if(path.endsWith('/index.md')) {
      const links=[...bytes.matchAll(/^- \[[^\]]+\]\(([^)]+)\)([^\n]*)$/gm)];
      requireValue(links.length>0,'empty canonical index');
      for(const [,link,description] of links) {
        const child=safePath(base,relative(base,dirname(path)),link);
        requireValue(link.endsWith('.md'),'invalid canonical index link');
        const digest=hashes.get(relative(root,child).split(sep).join('/'))??description.match(/; ([a-f0-9]{64})$/)?.[1];
        requireValue(link.endsWith('index.md')||digest,'canonical section hash missing');
        visit(child,digest);
      }
    } else sections.push(canonicalSection(bytes,source.source_id));
  }
  requireValue(/^[a-f0-9]{64}$/.test(source.index_sha256),'canonical index hash missing');
  visit(safePath(base,'index.md'),source.index_sha256);
  requireValue(sections.length===source.sections,'canonical section count mismatch');
  return sections;
}

function identity(source,entries,alias) {
  const codes=new Set(source.map_codes??[]),pairs=new Map();
  const exact=entries.some(entry=>codes.has(entry.code));
  for(const entry of entries)if(codes.has(entry.code)||(!exact&&[...codes].some(code=>entry.code?.startsWith(code+'-'))))for(const citation of entry.citations??[]) {
    if(citation.class&&!['book'].includes(citation.class))continue;
    if(alias&&citation.book!==alias)continue;
    const key=JSON.stringify([citation.book,citation.file]);
    pairs.set(key,(pairs.get(key)??0)+1);
  }
  // Older inventories use code prefixes; ambiguous title-level matches cannot choose a book.
  if(!exact&&!alias&&new Set([...pairs.keys()].map(key=>JSON.parse(key)[0])).size>1)pairs.clear();
  const selected=[...pairs].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0];
  const [book,file]=selected?JSON.parse(selected[0]):[alias??source.source_id,source.source_id+'.md'];
  requireValue(component(book)&&typeof file==='string'&&file&&!file.startsWith('/')&&!file.split(/[\\/]/).some(p=>!component(p)),
    'unsafe citation book or file');
  return {book,file};
}

export function librarySections(libraryDir,mapDir) {
  const library=realpathSync(libraryDir),map=realpathSync(mapDir);
  // Never put private output inside this Orbit checkout (including a nested map).
  const repository=resolve(import.meta.dirname,'..'),rel=relative(repository,map);
  requireValue(rel==='..'||rel.startsWith('..'+sep),
    'map must be outside the Orbit repository');
  safePath(map);safePath(library);
  const packagePath=safePath(map,'package.json');
  requireValue(!existsSync(packagePath)||json(packagePath).name!=='orbit','map must be outside the Orbit repository');
  const git=(...args)=>execFileSync('git',['-C',map,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  requireValue(resolve(git('rev-parse','--show-toplevel'))===map,'map must be the root of a git clone');
  requireValue(!git('ls-files','--','sources','segments.json'),'refusing tracked sources/ or segments.json');
  const manifestPath=safePath(map,'segments.json'),sourcesPath=safePath(map,'sources');
  const old=existsSync(manifestPath)?json(manifestPath):null;
  requireValue(!old||old.generator===generator,'refusing to replace an unrelated segment manifest');
  const manifest=json(safePath(library,'manifest.json'));
  requireValue(manifest.version==='canonical-corpus/1'&&Array.isArray(manifest.sources),'invalid canonical library manifest');
  const binding=safePath(library,'map-bindings','index.json');
  const entries=existsSync(binding)?json(binding):readMap(map).entries;
  requireValue(Array.isArray(entries),'invalid map bindings');
  const aliasPath=safePath(library,'map-bindings','aliases.json');
  const aliases=new Map((existsSync(aliasPath)?json(aliasPath):[]).map(row=>[row.source_id,row.book]));
  const books=[],files=[],skipped=[],destinations=new Set(),sourceIds=new Set();
  for(const source of manifest.sources) {
    requireValue(component(source.source_id)&&!sourceIds.has(source.source_id),'invalid or duplicate canonical source identity');
    sourceIds.add(source.source_id);
    if(['fail','unsupported-format'].includes(source.status)) {skipped.push({source_id:source.source_id,status:source.status});continue;}
    requireValue(['pass','pass-with-flags'].includes(source.status),'library contains an unfinished or unknown source status');
    let {book,file}=identity(source,entries,aliases.get(source.source_id));
    let path=safePath(sourcesPath,book,file);
    // Several editions can back the same cards. Keep their book alias, but never overwrite an edition.
    if(destinations.has(path)){file=source.source_id+'.md';path=safePath(sourcesPath,book,file);}
    requireValue(!destinations.has(path),'duplicate source destination');destinations.add(path);
    requireValue(!existsSync(path)||old?.books?.some(b=>b.segments?.some(s=>s.book===book&&s.file===file)),
      'refusing to overwrite an unrelated source file');
    const sections=indexedSections(library,source),segments=[];let line=1;
    const text=sections.map(({payload,...meta})=>{
      const count=payload.split('\n').length;
      segments.push({...meta,book,file,start:line,end:line+count-1});line+=count+1;
      return payload+'\n\n';
    }).join('');
    books.push({book,file,segments});files.push({path,text});
  }
  // Local excludes must be installed BEFORE any private bytes reach the clone. Worktrees use git's common dir.
  const gitDir=resolve(map,git('rev-parse','--git-common-dir'));
  const exclude=safePath(gitDir,'info','exclude');
  mkdirSync(dirname(exclude),{recursive:true});
  const previous=existsSync(exclude)?readFileSync(exclude,'utf8'):'';
  const rules=['/sources/','/segments.json'].filter(rule=>!previous.split(/\r?\n/).includes(rule));
  if(rules.length)writeFileSync(exclude,previous+'\n# Private canonical library projection (local only)\n'+rules.join('\n')+'\n',{mode:0o600});
  const protectedPaths=['segments.json','sources/.orbit-library-check',...files.map(({path})=>relative(map,path))];
  const ignored=new Set(git('check-ignore','--no-index','--',...protectedPaths).split('\n'));
  requireValue(protectedPaths.every(path=>ignored.has(path)),'map ignore rules override the private source exclusions');
  mkdirSync(sourcesPath,{recursive:true,mode:0o700});
  for(const {path,text} of files) {
    mkdirSync(dirname(path),{recursive:true,mode:0o700});
    requireValue(!existsSync(path)||lstatSync(path).isFile(),'regular output file required');
    const temporary=safePath(sourcesPath,`.library-${randomUUID()}`);
    writeFileSync(temporary,text,{mode:0o600,flag:'wx'});renameSync(temporary,path);
  }
  // Publish the reader's manifest last; the temporary manifest also stays under the ignored sources folder.
  const temporary=safePath(sourcesPath,`.manifest-${randomUUID()}`);
  writeFileSync(temporary,JSON.stringify({generator,books},null,2)+'\n',{mode:0o600,flag:'wx'});
  renameSync(temporary,manifestPath);
  return {books:books.length,sections:books.reduce((n,b)=>n+b.segments.length,0),skipped};
}

export function librarySectionsMain(args) {
  try {
    const {values,positionals}=parseArgs({args,allowPositionals:true,options:{map:{type:'string'}}});
    requireValue(positionals.length===1&&values.map,'usage: orbit design-map library-sections <library dir> --map <map dir>');
    console.log(JSON.stringify(librarySections(positionals[0],values.map),null,2));return 0;
  } catch(error) {console.error(`design-map library-sections: ${error.message}`);return 1;}
}
