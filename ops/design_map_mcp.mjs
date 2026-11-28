// Retrieval-only MCP adapter with optional local observation logging. stdout is exclusively JSON-RPC.
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { expandHome, loadProject, optionalProject } from '../plugin/lib/config.mjs';
import { CODE_PATTERN, DOMAINS, readMap, searchMap, searchEntries, createMapSearcher, renderDirectives, trustTier, entryStatus, entryScanFaults } from './design_map.mjs';
import { jevSettings } from './design_map_jev.mjs';
import { createQueryLogger, rankingFields } from './design_map_log.mjs';
import { searchRow } from '../lib/design-map-search-row.mjs';
import { createSectionSearcher, renderSection } from './design_map_sections.mjs';
import { fuseMapHits } from './design_map_maps.mjs';

const QUERY_LIMIT=2000, BUDGET_LIMIT=12000, FRAME_LIMIT=65536, RESULT_LIMIT=65536;
// March 2025 mandated JSON-RPC batches; negotiate it to a single-message revision.
const VERSION='2025-11-25', VERSIONS=['2024-11-05','2025-06-18',VERSION];
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const clean=value=>String(value).replace(/[\r\n\t]+/g,' ');
const querySchema={type:'string',minLength:1,maxLength:QUERY_LIMIT};
const domainSchema={type:'string',enum:DOMAINS};
// The maps served: the design map and, when configured, the project map (docs/DESIGN-MAP.md, Serving the project map).
const SOURCES=['project','design','all'],sourceSchema={type:'string',enum:SOURCES,default:'all'};
const schema=(properties,required)=>({type:'object',properties,required,additionalProperties:false});
export const TOOLS=[
  {name:'search',description:'Search the local design map (engineering guidance) and this project\'s own map (its decisions, incidents, findings, conventions and gotchas). Phrase the query as the directive you expect (for example, "Prefer X over Y when Z"), or as the history you need ("why was X chosen over Y"). source selects project, design or all (default all). Returns map, code, title, directive, applies_when preview, kind, confidence and relative path; defaults to five rows (at most 20), never padded. Call get on at most two rows whose applicability fits.',
    inputSchema:schema({query:querySchema,max:{type:'integer',minimum:1,maximum:20,default:5},domain:domainSchema,source:sourceSchema},['query'])},
  {name:'get',description:'Read one complete entry by its code, including rationale and citations, followed by its trust tier, status and map. source selects project, design or all (default all).',
    inputSchema:schema({code:{type:'string',minLength:1,maxLength:200},source:sourceSchema},['code'])},
  {name:'directives',description:'Render whole directives within a Unicode character budget. Supply a domain, a query, or both. A domain without a query lists entries by confidence then title.',
    inputSchema:{...schema({domain:domainSchema,query:querySchema,budget:{type:'integer',minimum:0,maximum:BUDGET_LIMIT}},['budget']),
      anyOf:[{required:['domain']},{required:['query']}]}},
].map(tool=>({...tool,annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}}));
const result=(text,isError=false,notices=[])=>({content:[{type:'text',text},...notices.map(notice=>({type:'text',text:notice}))],isError});
const rpcError=(id,code,message)=>({jsonrpc:'2.0',id,error:{code,message}});

const observation=(entry,bm25_rank=null)=>({code:entry.code,bm25_rank,vector_rank:null,rerank_score:null});
function domainDirectives(entries,{domain,budget},onTrace) {
  const order=(a,b)=>a<b?-1:a>b?1:0;
  const ranked=entries.filter(e=>e.domain===domain&&entryStatus(e)!=='deprecated')
    .sort((a,b)=>Number(b.confidence==='stated')-Number(a.confidence==='stated')||order(a.title,b.title)||order(a.code,b.code));
  onTrace?.(ranked.slice(0,10).map(e=>observation(e)));
  let text='';
  for(const entry of ranked.slice(0,20)) {
    // Render one at a time to retain index order, sharing whole-line budget accounting.
    const line=renderDirectives([entry],{budget});
    if(!line)break;
    text+=line;budget-=Array.from(line).length;
  }
  return text;
}

// Kept separate from transport so the same validation applies to every request shape.
export function validateArguments(name,args) {
  const tool=TOOLS.find(t=>t.name===name);
  if(!tool)throw new Error('Unknown tool');
  if(!object(args))throw new Error('arguments must be an object');
  for(const key of Object.keys(args))if(!Object.hasOwn(tool.inputSchema.properties,key))throw new Error(`Unknown argument: ${key}`);
  for(const key of tool.inputSchema.required)if(!Object.hasOwn(args,key))throw new Error(`Missing argument: ${key}`);
  if(args.domain!==undefined&&!DOMAINS.includes(args.domain))throw new Error('Unknown domain');
  if(args.source!==undefined&&!SOURCES.includes(args.source))throw new Error('source must be project, design or all');
  if(args.query!==undefined&&(typeof args.query!=='string'||!args.query.trim()||Array.from(args.query).length>QUERY_LIMIT))throw new Error(`query must contain 1–${QUERY_LIMIT} characters`);
  if(name==='search'&&args.max!==undefined&&(!Number.isSafeInteger(args.max)||args.max<1||args.max>20))throw new Error('max must be an integer from 1 to 20');
  if(name==='get'&&(typeof args.code!=='string'||args.code.length>200||!CODE_PATTERN.test(args.code)))throw new Error('Invalid entry code');
  if(name==='directives') {
    if(args.domain===undefined&&args.query===undefined)throw new Error('Supply a domain or query');
    if(!Number.isSafeInteger(args.budget)||args.budget<0||args.budget>BUDGET_LIMIT)throw new Error(`budget must be an integer from 0 to ${BUDGET_LIMIT}`);
  }
}

// `maps` owns the served folders: `dir` (the design map, or the Error that stopped its discovery), `projectDir`
// (null when none is configured), one resident searcher per map, and a once-only warning for a project map
// that cannot be read. search and get take a `source`; directives stay on the design map.
async function callTool(maps,name,args,onTrace,onSections) {
  const {dir,projectDir}=maps;
  try {
    validateArguments(name,args);
    const source=name==='directives'?'design':args.source??'all';
    const wanted=source==='all'?['design',...(projectDir?['project']:[])]:[source];
    if(wanted.includes('project')&&!projectDir)throw new Error('no project map configured (projectMap.dir or --project-dir)');
    if(wanted.includes('design')&&dir instanceof Error)throw dir;
    // Within `all`, a project map that cannot be read drops out with one warning; asked for alone, it is an error.
    const optional=label=>label==='project'&&source==='all';
    let text,map;const notices=[];
    if(name==='search') {
      const {source:_,...options}=args,lists=[],traces={},rankings={};
      for(const label of wanted) {
        let searcher;
        try { searcher=maps.searcher(label); }
        catch(error) { if(optional(label)) { maps.projectFault(error);continue; }throw error; }
        // Each map's ranking is read even without a log: the fused order needs to know which reranker scored it.
        const hits=await searchMap(maps.folder(label),null,args.query,{max:5,...options,searcher,onTrace:(rows,ranking)=>{traces[label]=rows;rankings[label]=ranking;}});
        lists.push({label,hits,reranker:rankings[label]?.reranker??null});
        // The rows stay a plain JSON array; a second text block tells the agent its ranking is degraded, every call.
        for(const notice of searcher.notices?.()??[])notices.push(`Degraded retrieval (${label} map): ${notice}`);
      }
      const fused=fuseMapHits(lists,args.max??5),labelled=lists.some(l=>l.label==='project');
      // The log's top ten fuses each map's trace rows (ten per map, independent of the row limit). Design-only
      // rows keep their shape; a search that reached the project map labels each row's map.
      onTrace?.(fuseMapHits(lists.map(l=>({label:l.label,hits:traces[l.label]??[]})),10).map(({map,...row})=>labelled?{...row,map}:row),rankings);
      text=JSON.stringify(fused.map(entry=>({map:entry.map,...searchRow(entry)})));
      if(maps.sections) {
        const sectionLists=[];
        const unavailable=(label,reason)=>`Source sections unavailable (${label} map): ${reason}; returning cards alone.`;
        for(const {label} of lists) {
          const {hits,reason}=maps.sectionSearcher(label)(args.query);
          sectionLists.push({label,hits});
          if(reason)notices.push(unavailable(label,reason));
        }
        // Reserve room for two omission notices before spending the remaining bytes on whole sections.
        let remaining=RESULT_LIMIT-256-Buffer.byteLength(text)-notices.reduce((n,s)=>n+Buffer.byteLength(s),0),chars=0;
        for(const section of fuseMapHits(sectionLists,2)) {
          const block=renderSection(section),bytes=Buffer.byteLength(block);
          // Keep complete segments and the existing response bound. Never cut a source into a line window.
          if(bytes>remaining) {
            notices.push(`Source section omitted (${section.map} map): complete segment exceeds the response byte budget.`);
            continue;
          }
          notices.push(block);remaining-=bytes;chars+=Array.from(block).length;
        }
        onSections?.(chars);
      }
    }
    if(name==='get') {
      let found=null;
      for(const label of wanted) {
        map=readMap(maps.folder(label));
        if(map.faults.length) { if(optional(label)) { maps.projectFault(new Error(map.faults[0]));continue; }throw new Error(map.faults.slice(0,3).join('\n')); }
        const entry=map.entries.find(e=>e.code===args.code);
        if(entry) { found={label,entry};break; }
      }
      if(!found)throw new Error('Unknown entry code');
      // Return the bytes readMap just read, never open a client-supplied path or citation, and avoid a second
      // open racing a replaced file/symlink. When the read trusted the map's validation record instead of scanning,
      // the one entry returned is scanned here, so what get returns is always scanned content
      // (docs/DESIGN-MAP.md, Validation record).
      const {bytes}=map.files.find(f=>f.path===found.entry.path);
      const faults=map.validation==='record'?entryScanFaults(found.entry,bytes):[];
      if(faults.length)throw new Error(faults.slice(0,3).map(message=>`${found.entry.path}: ${message}`).join('\n'));
      text=bytes.toString('utf8');
      // The tier is derived from `verified` here, never stored (docs/DESIGN-MAP.md, Unit format).
      text+=`\nTrust tier: ${trustTier(found.entry)}; status: ${entryStatus(found.entry)}; map: ${found.label}\n`;
      onTrace?.([observation(found.entry)]);
    }
    if(name==='directives') {
      map=readMap(dir);
      if(map.faults.length)throw new Error(map.faults.slice(0,3).join('\n'));
      if(args.query===undefined)text=domainDirectives(map.entries,args,onTrace);
      else {
        if(onTrace) {
          const ranked=searchEntries(map.entries,args.query,{max:Infinity});
          onTrace(ranked.map((e,i)=>({...observation(e,i+1),domain:e.domain,status:entryStatus(e)}))
            .filter(e=>e.status!=='deprecated'&&(args.domain===undefined||e.domain===args.domain))
            .slice(0,10).map(({domain,status,...e})=>e));
        }
        text=renderDirectives(map.entries,{...args,max:20});
      }
    }
    if(Buffer.byteLength(text)>RESULT_LIMIT)throw new Error('Result exceeds 65536 bytes; narrow the query or read a smaller entry');
    return result(text,false,notices);
  }catch(error) { return result(String(error.message).slice(0,1024),true); }
}

// `jev` (designMap.rerank.jev) turns the Jev leg on for the design map's searcher alone: a project-map query never
// leaves the machine (docs/DESIGN-MAP.md, Jev reranking).
export function createHandler(dir,{log,sessionId=randomUUID(),projectDir=null,jev=false,sections=false}={}) {
  let initialized=false,projectWarned=false;
  const record=createQueryLogger(log,[dir,projectDir].filter(Boolean)),searchers={},sectionSearchers={};
  const maps={dir,projectDir,sections,
    sectionSearcher:label=>sectionSearchers[label]??=createSectionSearcher(maps.folder(label)),
    folder:label=>label==='design'?dir:projectDir,
    // The project map's own lexical-fallback warning names its map, so an operator can tell the two apart.
    searcher:label=>searchers[label]??=createMapSearcher(maps.folder(label),{providerPolicy:'confined',rerank:true,
      ...(label==='design'&&jev?{jev}:{}),
      ...(label==='project'?{warn:message=>console.error(String(message).replace(/^design-map: /,'design-map: project map: '))}:{})}),
    projectFault:error=>{
      if(!projectWarned)console.error(`design-map: project map unavailable: ${clean(error.message)}; serving the design map alone`);
      projectWarned=true;
    }};
  const handle=message=>{
    const validId=typeof message?.id==='string'||Number.isSafeInteger(message?.id);
    const id=validId?message.id:null;
    if(!object(message)||message.jsonrpc!=='2.0'||typeof message.method!=='string'||
      (Object.hasOwn(message,'id')&&!validId)||(message.params!==undefined&&!object(message.params)))return rpcError(id,-32600,'Invalid Request');
    // Notifications never receive responses and cannot execute a tool.
    if(!Object.hasOwn(message,'id'))return null;
    const {method,params={}}=message;
    if(method==='initialize') {
      if(typeof params.protocolVersion!=='string'||!object(params.capabilities)||!object(params.clientInfo)||
        typeof params.clientInfo.name!=='string'||typeof params.clientInfo.version!=='string')return rpcError(id,-32602,'Invalid initialize params');
      initialized=true;
      return {jsonrpc:'2.0',id,result:{protocolVersion:VERSIONS.includes(params.protocolVersion)?params.protocolVersion:VERSION,
        capabilities:{tools:{}},serverInfo:{name:'orbit-design-map',version:'1.0.0'}}};
    }
    if(method==='ping')return {jsonrpc:'2.0',id,result:{}};
    if(!initialized)return rpcError(id,-32000,'Initialize first');
    if(method==='tools/list')return {jsonrpc:'2.0',id,result:{tools:TOOLS}};
    if(method==='tools/call') {
      if(typeof params.name!=='string'||!object(params.arguments??{})||!TOOLS.some(t=>t.name===params.name))return rpcError(id,-32602,'Invalid tool call or unknown tool');
      const started=performance.now(),args=params.arguments??{};let top10=[],ranked={},sectionChars=0;
      return callTool(maps,params.name,args,record?(rows,rankings)=>{top10=rows;ranked=rankingFields(rankings);}:undefined,chars=>{sectionChars=chars;}).then(result=>{
        record?.({version:1,ts:new Date().toISOString(),session_id:sessionId,request_id:id,tool:params.name,
          ...(args.query===undefined?{}:{query:args.query}),...(args.code===undefined?{}:{code:args.code}),
          ...(params.name==='search'?{sections_chars:result.isError?0:sectionChars,sections_estimated_tokens:result.isError?0:Math.ceil(sectionChars/4)}:{}),
          parameters:args,top10,latency_ms:performance.now()-started,...ranked,...(result.isError?{error:result.content[0].text}:{})});
        return {jsonrpc:'2.0',id,result};
      });
    }
    return rpcError(id,-32601,'Method not found');
  };
  handle.close=()=>{for(const searcher of Object.values(searchers))searcher?.close();};
  return handle;
}

// Incrementally frame input with a byte cap, discarding oversized lines through their
// next newline. Async iteration and drain keep both input and output backpressured.
export async function serve(dir,{input=process.stdin,output=process.stdout,log,sessionId,projectDir,jev=false,sections=false}={}) {
  const handle=createHandler(dir,{log,sessionId,projectDir,jev,sections});
  let pending=Buffer.alloc(0),discard=false;
  async function send(response) {
    if(response&&!output.write(JSON.stringify(response)+'\n'))await once(output,'drain');
  }
  async function line(bytes) {
    let message;
    try { message=JSON.parse(bytes.toString('utf8')); }
    catch { await send(rpcError(null,-32700,'Parse error'));return; }
    await send(await handle(message));
  }
  try {
  for await(const chunk of input) {
    const bytes=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);
    let start=0;
    while(start<bytes.length) {
      const newline=bytes.indexOf(10,start),end=newline===-1?bytes.length:newline;
      if(!discard) {
        if(pending.length+end-start>FRAME_LIMIT) {
          pending=Buffer.alloc(0);discard=true;await send(rpcError(null,-32600,'Request exceeds 65536 bytes'));
        }else pending=Buffer.concat([pending,bytes.subarray(start,end)]);
      }
      if(newline!==-1) {
        if(!discard)await line(pending);
        pending=Buffer.alloc(0);discard=false;
      }
      start=end+1;
    }
  }
  if(pending.length&&!discard)await line(pending);
  }finally {handle.close();}
}

export async function mcpMain(argv) {
  let dir,log,projectDir=null,jev=false,sections=false;
  try {
    const flags={};
    for(let i=0;i<argv.length;i+=2) {
      const key=argv[i],value=argv[i+1];
      if(!['--dir','--project-dir','--log'].includes(key)||key in flags||!value||value.startsWith('--'))throw new Error('usage: orbit design-map mcp [--dir <folder>] [--project-dir <folder>] [--log <file>]');
      flags[key]=value;
    }
    // Explicit --dir names the design map, so the server starts in any repository, including an unadopted one. The
    // project map and query log still follow the session's own project (the client starts the server in it): setup
    // registers one server for every repository. --project-dir and --log override them.
    let project=null;
    if(!flags['--dir'])project=loadProject();
    else try { project=optionalProject(); }
    catch(error) { console.error(`design-map: project configuration unavailable: ${clean(error.message)}; serving the design map alone`); }
    const config=project?.designMap??null;
    dir=flags['--dir']?resolve(expandHome(flags['--dir'])):config.dir;
    projectDir=flags['--project-dir']?resolve(expandHome(flags['--project-dir'])):project?.projectMap?.dir??null;
    log=flags['--log']?resolve(expandHome(flags['--log'])):config?.log;
    sections=config?.sections===true;
    jev=config?.rerank?.jev===true?jevSettings(project):false;
  }catch(error) { dir=error; }
  await serve(dir,{log,projectDir,jev,sections});
  return 0;
}
