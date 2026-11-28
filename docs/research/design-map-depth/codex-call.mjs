// Fresh tool-disabled Codex turns for RA5 fallback and independent review.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { providerEnv } from '../../../ops/design_map_distill.mjs';
import { writeJSON, writePrivate } from './library.mjs';
import { sha256 } from './extract.mjs';
import { beamPrompt, parseBeam } from './beam.mjs';

// A custom provider retains OpenAI authentication while allowing zero transport retries.
export const s3CodexPins=()=>['service_tier="default"','model_context_window=500000','model_auto_compact_token_limit=475000',
  'model_provider="orbit-study-openai"','model_providers.orbit-study-openai.name="OpenAI"',
  'model_providers.orbit-study-openai.requires_openai_auth=true','model_providers.orbit-study-openai.wire_api="responses"',
  'model_providers.orbit-study-openai.request_max_retries=0','model_providers.orbit-study-openai.stream_max_retries=0',
  'memories.use_memories=false'];
export function codexArgs(cwd,schema,reply) {
  const disabled=['apps','multi_agent','multi_agent_v2','computer_use','browser_use','browser_use_external','in_app_browser','in_app_local_automation','shell_tool','unified_exec','plugins','hooks','image_generation','view_image','remote_plugin'];
  return ['exec','--json','--skip-git-repo-check','--ignore-user-config','--ignore-rules','-s','read-only',
    '-c','approval_policy="never"','-c','agents.enabled=false','-c','project_doc_max_bytes=0','-c','web_search="disabled"','-c','model_reasoning_effort="high"',
    ...disabled.flatMap(f=>['-c',`features.${f}=false`]),'-C',cwd,'--output-schema',schema,'-o',reply,'-m','gpt-6.1-sol','-'];
}
export async function codexCall({root,prefix,prompt,schema,invoke=spawnSync,headroom=()=>JSON.parse(execFileSync(resolve('bin/orbit'),['chain','headroom','--json','--provider','codex'],{encoding:'utf8'}))}) {
  const h=headroom();
  if(h.provider!=='codex'||h.block?.length!==0||!h.readings?.codex?.windows?.length||!h.readings.codex.windows.every(w=>Number.isFinite(w.pct)&&w.pct<100))throw new Error('Codex headroom unknown or exhausted');
  writeJSON(root,prefix+'-codex-headroom.json',h);
  const cwd=mkdtempSync(join(tmpdir(),'orbit-study-codex-')),schemaPath=join(cwd,'schema.json'),reply=join(cwd,'reply.json');
  writeFileSync(schemaPath,JSON.stringify(schema),{mode:0o600});
  const input=beamPrompt(prompt,schema),started=new Date().toISOString();
  const record={provider:'codex',family:'GPT',model:'gpt-6.1-sol',effort:'high',started,prompt_sha256:sha256(input),tools:[],status:'launched',stop:false,retry:false,usage:null,reported_usd:null};
  writePrivate(root,prefix+'-prompt.txt',input);writeJSON(root,prefix+'-launch.json',record);
  let result,value=null,replyText='';
  try {
    result=invoke('codex',codexArgs(cwd,schemaPath,reply),{cwd,env:providerEnv(),input,encoding:'utf8',timeout:240000,maxBuffer:8e6});
    try{replyText=readFileSync(reply,'utf8');}catch{/* Retain missing reply as failure. */}
  }finally{rmSync(cwd,{recursive:true,force:true});}
  writePrivate(root,prefix+'-stdout.json',result.stdout??'');writePrivate(root,prefix+'-stderr.txt',result.stderr??'');writePrivate(root,prefix+'-reply.json',replyText);
  // Only an evidenced pre-session initialization failure proves no provider request.
  if(result.status!==0 && !(result.stdout??'').trim() && /Error: failed to initialize in-process app-server client:/.test(result.stderr??''))record.provider_request_made=false;
  Object.assign(record,{finished:new Date().toISOString(),output_sha256:sha256(result.stdout??'')});
  try {
    if(result.status!==0)throw new Error('Codex call failed');
    const events=result.stdout.trim().split('\n').map(JSON.parse);
    record.session_id=events.find(e=>e.type==='thread.started')?.thread_id;
    record.usage=events.find(e=>e.type==='turn.completed')?.usage??null;
    if(!record.session_id||events.some(e=>e.type==='item.completed'&&e.item.type!=='agent_message'&&e.item.type!=='reasoning'))throw new Error('Codex isolation violation');
    value=parseBeam(replyText,schema);record.status='answered';
  }catch(e){record.status='failed';record.failure=e.message;record.retry=true;}
  if(result.status!==0&&!(result.stdout??'').trim()&&/^Error loading config\.toml:/m.test(result.stderr??'')) {
    record.failure_kind='configuration';record.provider_request_made=false;record.retry=false;record.stop=true;
  }
  writeJSON(root,prefix+'-result.json',record);return {value,record};
}
