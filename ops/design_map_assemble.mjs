// A served map assembled from several built maps, then swapped into the live path by rename. The inputs
// (the original builds whose hashes evaluations pin) are read, never written.
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { DEFAULT_DESIGN_MAP_EMBED, expandHome, optionalProject } from '../plugin/lib/config.mjs';
import { currentEmbeddings } from '../lib/design-map-brief.mjs';
import { numeric, parseBuildArgs } from './design_map_build.mjs';
import { embedMap, mapHash, readMap, splitMap } from './design_map.mjs';

const order=(a,b)=>a<b?-1:a>b?1:0;
const text=v=>typeof v==='string'&&v.length>0;
const stamp=()=>new Date().toISOString().replace(/\.\d{3}Z$/,'Z');
const embedSettings=()=>optionalProject()?.designMap.embed??DEFAULT_DESIGN_MAP_EMBED;
const present=path=>{ try { lstatSync(path);return true; }catch(error) { if(error.code==='ENOENT')return false;throw error; } };
function folder(path,what) {
  let stat;
  try { stat=lstatSync(path); }catch(error) { if(error.code==='ENOENT')throw new Error(`${what} does not exist: ${path}`);throw error; }
  if(stat.isSymbolicLink()||!stat.isDirectory())throw new Error(`${what} must be a folder, not a link or file: ${path}`);
}
function readInput(dir) {
  folder(dir,'input map');
  const map=readMap(dir);
  if(map.faults.length)throw new Error(`${basename(dir)}: ${map.faults[0]}`);
  let meta={};
  try { meta=JSON.parse(readFileSync(join(dir,'map.json'),'utf8')); }catch(error) { if(error.code!=='ENOENT')throw error; }
  // The hash the input's own map.json records is the one evaluations pin; a map never hashed gets its entry hash.
  return {dir,name:basename(dir),map,hash:text(meta?.hash)?meta.hash:mapHash(map.files),tradeOffs:tradeOffs(dir)};
}
function tradeOffs(dir) {
  const root=join(dir,'trade-offs'),files=new Map();
  let names;
  try { names=readdirSync(root); }catch(error) { if(error.code==='ENOENT')return files;throw error; }
  for(const name of names.filter(n=>n.endsWith('.md')).sort(order)) {
    const stat=lstatSync(join(root,name));
    if(stat.isSymbolicLink()||!stat.isFile())throw new Error(`${basename(dir)}/trade-offs/${name}: regular file required`);
    files.set(name,readFileSync(join(root,name),'utf8'));
  }
  return files;
}
// One table per domain: the first input's title, then each input's rows under a heading named after its folder.
function mergeTradeOffs(name,parts) {
  const split=body=>{const m=body.match(/^# [^\n]*/);return [m?.[0]??null,(m?body.slice(m[0].length):body).trim()];};
  const heads=parts.map(p=>split(p.body)),title=heads.find(([h])=>h)?.[0]??`# ${name.slice(0,-3)}`;
  return `${title}\n`+parts.map((p,i)=>`\n## ${p.name}\n\n${heads[i][1]}\n`).join('');
}
function droppedCodes(logs) {
  const dropped=new Set();
  for(const file of logs)readFileSync(file,'utf8').split('\n').forEach((line,i)=>{
    if(!line.trim())return;
    let row;
    try { row=JSON.parse(line); }catch { throw new Error(`${file}:${i+1}: a JSON object per line is required`); }
    if(row?.action==='drop'&&text(row.code))dropped.add(row.code);
  });
  return dropped;
}
/** Builds `out` beside its final place and renames it there once split, embed and lint all pass; otherwise nothing remains. */
export function assemble({out,inputs,dropLogs=[],seed,heldOut,embed=true}) {
  out=resolve(expandHome(out));inputs=inputs.map(p=>resolve(expandHome(p)));
  if(present(out))throw new Error(`output exists: ${out}`);
  if(new Set(inputs).size!==inputs.length)throw new Error('an input is named twice');
  if(new Set(inputs.map(p=>basename(p))).size!==inputs.length)throw new Error('inputs need distinct folder names');
  for(const input of inputs)if(out===input||out.startsWith(input+sep)||input.startsWith(out+sep))throw new Error(`output overlaps an input: ${input}`);
  const dropped=droppedCodes(dropLogs.map(p=>resolve(expandHome(p)))),maps=inputs.map(readInput);
  mkdirSync(dirname(out),{recursive:true});
  const tmp=mkdtempSync(join(dirname(out),'.design-assemble-'));
  try {
    const seen=new Map(),skipped=new Set(),perDomain={},from=[];
    for(const m of maps) {
      const entries=new Map(m.map.entries.map(e=>[e.path,e]));let copied=0,left=0;
      for(const {path,bytes} of m.map.files) {
        const e=entries.get(path);
        if(dropped.has(e.code)) { skipped.add(e.code);left++;continue; }
        if(seen.has(e.code))throw new Error(`code ${e.code} is in both ${seen.get(e.code)} and ${m.name}`);
        seen.set(e.code,m.name);perDomain[e.domain]=(perDomain[e.domain]??0)+1;copied++;
        mkdirSync(join(tmp,dirname(path)),{recursive:true});writeFileSync(join(tmp,path),bytes);
      }
      from.push({name:m.name,hash:m.hash,entries:copied,dropped:left});
    }
    const tables=[...new Set(maps.flatMap(m=>[...m.tradeOffs.keys()]))].sort(order);
    if(tables.length)mkdirSync(join(tmp,'trade-offs'));
    for(const name of tables)writeFileSync(join(tmp,'trade-offs',name),mergeTradeOffs(name,maps.filter(m=>m.tradeOffs.has(name)).map(m=>({name:m.name,body:m.tradeOffs.get(name)}))));
    const codes=[...skipped].sort(order);
    const meta={written:stamp(),assembled_from:from,entries:seen.size,per_domain:Object.fromEntries(Object.entries(perDomain).sort(([a],[b])=>order(a,b))),dropped_by_repair:codes.length};
    writeFileSync(join(tmp,'map.json'),JSON.stringify(meta,null,2)+'\n');
    writeFileSync(join(tmp,'dropped-by-repair.json'),JSON.stringify(codes,null,1)+'\n');
    const built=readMap(tmp);
    if(built.faults.length)throw new Error(`lint: ${built.faults[0]}`);
    const split=splitMap(tmp,built,{seed,held_out_pct:heldOut});
    let embedded=null;
    if(embed) {
      if(!text(embedSettings().command))throw new Error('no embedding command is configured (designMap.embed.command); pass --no-embed to stop after split');
      embedded=embedMap(tmp,built).model;
    }
    const linted=readMap(tmp);
    if(linted.faults.length)throw new Error(`lint: ${linted.faults[0]}`);
    if(present(out))throw new Error(`output exists: ${out}`);
    renameSync(tmp,out);
    return {out,...meta,held_out:split.held_out.length,embedded};
  }finally { rmSync(tmp,{recursive:true,force:true}); }
}
// A served map that is a git clone keeps its repository under the live name, not in the folder renamed aside.
const REPO_FILES=['.git','.gitignore','.gitattributes'];
function carry(from,to,names) {
  const moved=[];
  try { for(const name of names) { renameSync(join(from,name),join(to,name));moved.push(name); } }
  catch(error) { for(const name of moved.reverse())renameSync(join(to,name),join(from,name));throw error; }
}
/** Renames `live` aside with a timestamp and `next` into its place: readers see the old map or the new one, never a mix.
 *  The live folder's `.git`, `.gitignore` and `.gitattributes` move into `next` first, so they travel with the live name. */
export function swap(next,live) {
  next=resolve(expandHome(next));live=resolve(expandHome(live));
  if(next===live)throw new Error('new and live maps are the same folder');
  folder(next,'new map');
  const map=readMap(next);
  if(map.faults.length)throw new Error(`${next}: ${map.faults[0]}`);
  if(!currentEmbeddings(next,map,embedSettings()))throw new Error(`${next}: embeddings are missing, stale, or not from the configured model and command; run embed there, then swap`);
  let previous=null,stat=null;
  try { stat=lstatSync(live); }catch(error) { if(error.code!=='ENOENT')throw error; }
  if(stat) {
    if(stat.isSymbolicLink()||!stat.isDirectory())throw new Error(`live map must be a folder, not a link or file: ${live}`);
    previous=`${live}-prev-${stamp().replace(/[-:Z]/g,'')}`;
    if(present(previous))throw new Error(`previous map folder exists: ${previous}`);
  }
  if(present(join(next,'.git')))throw new Error(`${next} already has its own .git; the live folder's repository moves into it on swap`);
  const carried=previous?REPO_FILES.filter(name=>present(join(live,name))):[];
  for(const name of carried)if(present(join(next,name)))throw new Error(`${next} already has ${name}; the live folder's moves into it on swap`);
  if(previous)renameSync(live,previous);
  try { carry(previous,next,carried);renameSync(next,live); }
  catch(error) {
    if(previous) { if(present(next))carry(next,previous,carried.filter(name=>present(join(next,name))));renameSync(previous,live); }
    throw error;
  }
  return {live,previous};
}
export async function assembleMain(argv) {
  if(argv[0]==='swap') {
    const {pos}=parseBuildArgs(argv.slice(1),{});
    if(pos.length!==2)throw new Error('swap needs <new map> <live map>');
    const {live,previous}=swap(pos[0],pos[1]);
    console.log(previous?`Swapped ${live} (previous map kept at ${previous})`:`Swapped ${live} (no previous map)`);return 0;
  }
  const {flags,pos}=parseBuildArgs(argv.slice(1),{'--out':'value','--drop-log':'list','--seed':'value','--held-out':'value','--no-embed':'boolean'});
  if(!pos.length||!flags['--out'])throw new Error('assemble needs --out <new map> <map> [<map> ...] [--drop-log <repair log.jsonl>]... [--seed <n>] [--held-out <pct>] [--no-embed]');
  const result=assemble({out:flags['--out'],inputs:pos,dropLogs:flags['--drop-log']??[],embed:!flags['--no-embed'],
    seed:numeric(flags,'--seed',20261014,{integer:true,min:-Number.MAX_SAFE_INTEGER}),heldOut:numeric(flags,'--held-out',10,{max:100})});
  console.log(JSON.stringify(result));return 0;
}
