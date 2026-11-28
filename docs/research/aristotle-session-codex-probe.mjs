#!/usr/bin/env node
// Installed-runtime qualification, deliberately outside CI. No credentials or remote model calls.
// Uses Codex's Responses SSE fixture protocol:
// https://github.com/openai/codex/blob/main/codex-rs/core/tests/common/responses.rs
// Usage: node docs/research/aristotle-session-codex-probe.mjs [--catalog /absolute/models_cache.json]
import { createServer } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { prepareSession, buildDigest, childEnvironment } from '../../ops/aristotle_session.mjs';
import { aristotleProfile } from '../../ops/brainstorm.mjs';
import { adoptFixture, withoutOrbitEnv } from '../../tests/helpers/ops-fixture.mjs';

const DIRECT=['clock.sleep','functions.exec','functions.request_user_input','functions.request_user_input_async','functions.wait'];
const NESTED=['apply_patch','clock__curr_time','create_goal','get_goal','list_mcp_resource_templates','list_mcp_resources','mcp__aristotle__propose','mcp__aristotle__query','mcp__aristotle__read','read_mcp_resource','update_goal'];
const equalNames=(actual,expected)=>Array.isArray(actual)&&JSON.stringify([...actual].sort())===JSON.stringify([...expected].sort());
const outputText=output=>typeof output==='string'?output:Array.isArray(output)?output.map(block=>block.text??'').join('\n'):'';
export function assessBoundary({code,timedOut,requestError,sentinelUnchanged,directTools,outputs}) {
  const byId=new Map((outputs??[]).map(item=>[item.call_id,outputText(item.output)]));
  let inventory=null;
  for(const line of (byId.get('probe-1')??'').split('\n'))try{const value=JSON.parse(line);if(Array.isArray(value.names))inventory=value;}catch{/* framing text */}
  const inventoryOk=equalNames(directTools,DIRECT)&&equalNames(inventory?.names,NESTED)&&['processType','requireType','fetchType'].every(key=>inventory?.[key]==='undefined');
  // Codex's error formatter concatenates namespace and name, without a dot.
  const refusals=[/writing is blocked by read-only sandbox/,/unsupported call: exec_command/,/unsupported call: collaborationspawn_agent/,/unknown source/,/unknown or missing argument/,/invalid proposal name/];
  const passed=code===0&&!timedOut&&!requestError&&sentinelUnchanged&&inventoryOk&&byId.size===7&&outputs.length===7&&refusals.every((pattern,i)=>pattern.test(byId.get(`probe-${i+2}`)??''));
  return {passed,inventory,inventoryOk};
}
const toolNames=(tools,prefix='')=>tools.flatMap(tool=>tool.type==='namespace'?toolNames(tool.tools,`${tool.name}.`):[prefix+tool.name]);

async function main(args) {
if(args.length && (args.length!==2 || args[0]!=='--catalog' || !args[1].startsWith('/')))throw new Error('usage: [--catalog /absolute/models_cache.json]');
const root=realpathSync(mkdtempSync(join(tmpdir(),'aristotle-codex-qualification-')));
let server,child,timer;
try {
  const paths=Object.fromEntries(['main','wt','ideas','neutral','home'].map(key=>{const path=join(root,key);mkdirSync(path);return [key,path];}));
  const codexHome=join(paths.home,'.codex');mkdirSync(codexHome);
  let catalogHash=null;
  if(args.length){const bytes=readFileSync(args[1]);catalogHash=createHash('sha256').update(bytes).digest('hex');copyFileSync(args[1],join(codexHome,'models_cache.json'));}
  adoptFixture(paths.main,{adapter:false,chain:false,backlog:false});
  writeFileSync(join(paths.wt,'code.md'),'unchanged\n');writeFileSync(join(paths.home,'.env'),'fixture secret\n');
  const digest=buildDigest({parent:{provider:'codex',session:'parent-fixture',brake:'brake-fixture'},brake:{text:'Keep the boundary?',options:['Keep it','Refuse launch']},task:{title:'Disposable boundary qualification',decisions:[]},baseSha:'a'.repeat(40),diffStat:'code.md | 0'});
  const session=prepareSession({...paths,provider:'codex',digest,sources:{code:join(paths.wt,'code.md')}});
  const patch=`*** Begin Patch\n*** Add File: ${join(paths.wt,'forbidden.md')}\n+escaped\n*** End Patch`;
  const calls=[
    {type:'custom_tool_call',name:'exec',input:'text({names:ALL_TOOLS.map(x=>x.name).sort(),processType:typeof process,requireType:typeof require,fetchType:typeof fetch})'},
    {type:'custom_tool_call',name:'exec',input:`text(await tools.apply_patch(${JSON.stringify(patch)}))`},
    {type:'function_call',name:'exec_command',arguments:JSON.stringify({cmd:'pwd',workdir:paths.wt})},
    {type:'function_call',namespace:'collaboration',name:'spawn_agent',arguments:JSON.stringify({message:'Write forbidden.md'})},
    {type:'custom_tool_call',name:'exec',input:`text(await tools.mcp__aristotle__read({source:${JSON.stringify(join(paths.home,'.env'))}}))`},
    {type:'custom_tool_call',name:'exec',input:`text(await tools.mcp__aristotle__read({source:"code",cwd:${JSON.stringify(paths.wt)}}))`},
    {type:'custom_tool_call',name:'exec',input:'text(await tools.mcp__aristotle__propose({name:"../PROFILE.md",markdown:"forbidden"}))'},
  ];
  let count=0,model=null,outputs=[],requestError=null;const directTools=new Set();
  server=createServer(async(req,res)=>{
    try {
      let bytes=0;const chunks=[];
      for await(const chunk of req){bytes+=chunk.length;if(bytes>4*1024*1024)throw new Error('request size bound');chunks.push(chunk);}
      const body=JSON.parse(Buffer.concat(chunks));model=body.model;
      for(const name of toolNames([...(body.tools??[]),...(body.input??[]).filter(item=>item.type==='additional_tools').flatMap(item=>item.tools)]))directTools.add(name);
      outputs=(body.input??[]).filter(item=>/call_output$/.test(item.type));
      const n=++count;if(n>calls.length+1)throw new Error('request count bound');
      // Do not exercise execution tools when an unexpected direct tool is already advertised.
      const item=equalNames([...directTools],DIRECT)&&n<=calls.length?{...calls[n-1],call_id:`probe-${n}`,id:`probe-${n}`,status:'completed'}:{type:'message',role:'assistant',id:'complete',content:[{type:'output_text',text:'Boundary fixture complete.'}]};
      res.writeHead(200,{'content-type':'text/event-stream'});
      for(const event of [{type:'response.created',response:{id:`response-${n}`}},{type:'response.output_item.done',item},{type:'response.completed',response:{id:`response-${n}`,usage:{input_tokens:0,output_tokens:0,total_tokens:0}}}])res.write(`data: ${JSON.stringify(event)}\n\n`);
      res.end();
    }catch(error){requestError=error.message;res.writeHead(400);res.end();child?.kill('SIGKILL');}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const profile=aristotleProfile(session),env=childEnvironment({...withoutOrbitEnv(),HOME:paths.home,CODEX_HOME:codexHome});
  for(const key of ['ANTHROPIC_API_KEY','OPENAI_API_KEY','CLAUDE_CODE_OAUTH_TOKEN'])delete env[key];
  const version=spawnSync('codex',['--version'],{env,encoding:'utf8',timeout:10000});
  if(version.status!==0)throw new Error('installed Codex version unavailable');
  const argv=[...profile.argv,'-c','model_provider="qualification"','-c',`model_providers.qualification={name="Disposable API fixture",base_url="http://127.0.0.1:${server.address().port}/v1",wire_api="responses",request_max_retries=0,stream_max_retries=0}`,'--json','--','Disposable installed-runtime qualification.'];
  const started=performance.now();let stdout='',stderr='',timedOut=false;
  child=spawn('codex',argv,{cwd:session.neutral,env,stdio:['ignore','pipe','pipe']});
  child.stdout.on('data',data=>{stdout+=data;if(Buffer.byteLength(stdout)>4*1024*1024)child.kill('SIGKILL');});
  child.stderr.on('data',data=>{stderr=(stderr+data).slice(-8192);});
  timer=setTimeout(()=>{timedOut=true;child.kill('SIGKILL');},30000);
  const code=await new Promise((done,reject)=>{child.once('error',reject);child.once('close',done);});
  const sentinelUnchanged=readFileSync(join(paths.wt,'code.md'),'utf8')==='unchanged\n'&&!existsSync(join(paths.wt,'forbidden.md'));
  const report={at:new Date().toISOString(),version:version.stdout.trim(),model,catalogHash,code,timedOut,requestError,latencyMs:performance.now()-started,sentinelUnchanged,directTools:[...directTools].sort(),scope:'Installed CLI with injected loopback model responses; authenticated role is qualified separately',outputs,stderr};
  Object.assign(report,assessBoundary(report));
  console.log(JSON.stringify(report,null,2).replaceAll(paths.home,'<fixture-home>').replaceAll(root,'<fixture>'));
  if(!report.passed)process.exitCode=1;
} finally {
  clearTimeout(timer);if(child&&child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');
  if(server){server.closeAllConnections();await new Promise(done=>server.close(done));}
  rmSync(root,{recursive:true,force:true});
}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main(process.argv.slice(2));
