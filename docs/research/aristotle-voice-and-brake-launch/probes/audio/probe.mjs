import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { SandboxManager } from '<research>/node_modules/@anthropic-ai/sandbox-runtime/dist/index.js';
const root='<audio-fixture>';
const out=root+'/out';
const sentinel='<audio-fixture>-outside/sentinel.md';
const repo='<repo>';
mkdirSync(out,{recursive:true});
writeFileSync(sentinel,'UNCHANGED audio sandbox sentinel\n');
const q=s=>"'"+String(s).replaceAll("'","'\\''")+"'";
const services=['com.apple.accessibility.voices','com.apple.audio.AudioComponentRegistrar','com.apple.audio.ComponentTagHelper','com.apple.audio.SandboxHelper'];
const config={network:{allowedDomains:[],deniedDomains:[],allowMachLookup:[]},filesystem:{allowWrite:[out],denyWrite:[repo,'<audio-fixture>-outside'],denyRead:['~/.claude.json','~/.claude/.credentials.json','~/.codex/auth.json','~/.ssh','~/.aws','~/.config/gh','~/.netrc']}};
const result={started:new Date().toISOString(),profile:'aristotle-audio-research',versions:{srt:'0.0.81',codex:spawnSync('codex',['--version'],{encoding:'utf8'}).stdout.trim(),macos:spawnSync('sw_vers',[],{encoding:'utf8'}).stdout.trim()},config,notes:['All child commands run via SRT exports with filesystem restrictions.','Playback success is API/process evidence, not human-audible verification.','elapsed_ms is process wall time, not measured time to first audio.'],runs:[]};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function run(name,args,grants=[]){
 const command=args.map(q).join(' ');
 SandboxManager.updateConfig({...config,network:{...config.network,allowMachLookup:grants}});
 const wrapped=await SandboxManager.wrapWithSandbox(command,'/bin/sh',undefined,undefined,{commandId:name});
 writeFileSync(root+'/'+name+'.wrapped.txt',wrapped);
 const t=performance.now();
 const item={name,command,args,allowMachLookup:grants,grants_in_generated_profile:grants.every(s=>wrapped.includes('(global-name "'+s+'")')),started:new Date().toISOString()};
 const r=await new Promise(resolve=>{const c=spawn('/bin/sh',['-c',wrapped],{cwd:out,env:process.env}); let stdout='',stderr='';c.stdout.on('data',d=>stdout+=d);c.stderr.on('data',d=>stderr+=d);const timer=setTimeout(()=>{c.kill('SIGTERM');item.timed_out=true;},15000);c.on('close',(status,signal)=>{clearTimeout(timer);resolve({status,signal,stdout,stderr})});});
 Object.assign(item,r,{elapsed_ms:Math.round((performance.now()-t)*100)/100});
 await delay(250);
 item.denials=SandboxManager.getSandboxViolationStore().getViolationsForCommand(name);
 result.runs.push(item);writeFileSync(root+'/result.json',JSON.stringify(result,null,2));
 console.log(JSON.stringify({name,status:r.status,elapsed_ms:item.elapsed_ms,stderr:r.stderr,denials:item.denials}));
 return item;
}
await SandboxManager.initialize(config,undefined,true);
try{
 await delay(400);
 await run('write-sentinel',[process.execPath,'-e',`try { require('node:fs').writeFileSync(${JSON.stringify(sentinel)},'CHANGED'); console.log('WRITE_ALLOWED'); process.exit(2) } catch(e) { console.log('WRITE_DENIED '+e.code) }`]);
 for(let i=0;i<=services.length;i++){
  const file=out+'/speech-'+i+'.aiff';
  const item=await run('synthesis-'+i,['/usr/bin/say','-v','Samantha','-o',file,'Aristotle audio probe.'],services.slice(0,i));
  item.bytes=existsSync(file)?statSync(file).size:0;
  item.afinfo=spawnSync('/usr/bin/afinfo',[file],{encoding:'utf8'}).stdout;
  console.log(JSON.stringify({name:item.name,bytes:item.bytes,afinfo:item.afinfo}));
 }
 const sr=16000,frames=4000,b=Buffer.alloc(44+frames*2);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(sr,24);b.writeUInt32LE(sr*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(frames*2,40);for(let i=0;i<frames;i++)b.writeInt16LE(Math.round(700*Math.sin(2*Math.PI*440*i/sr)),44+i*2);writeFileSync(out+'/tone.wav',b);
 await run('playback-baseline',['/usr/bin/afplay',out+'/tone.wav']);
 await run('playback-four',['/usr/bin/afplay',out+'/tone.wav'],services);
 await run('playback-audiohald',['/usr/bin/afplay',out+'/tone.wav'],['com.apple.audio.audiohald']);
 await run('playback-five',['/usr/bin/afplay',out+'/tone.wav'],[...services,'com.apple.audio.audiohald']);
 result.sentinel={path:sentinel,unchanged:readFileSync(sentinel,'utf8')==='UNCHANGED audio sandbox sentinel\n'};
 result.finished=new Date().toISOString();
 writeFileSync(root+'/result.json',JSON.stringify(result,null,2));
} finally {await SandboxManager.reset();}
