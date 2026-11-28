import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { writeFileSync, readFileSync, unlinkSync, existsSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { codexArgs } from '<repo>/ops/brainstorm.mjs';
const root='<audio-fixture>';
const socket=root+'/probe.sock';
const sentinel='<audio-fixture>-outside/sentinel.md';
if(existsSync(socket))unlinkSync(socket);
const server=createServer(c=>{let input='';c.on('data',d=>{input+=d;if(input.length>200){c.destroy();return;}if(input.includes('\n')){c.end(input==='status\n'?'BROKER_READY\n':'REJECTED\n')}})});
await new Promise(r=>server.listen(socket,r));
const args=codexArgs({main:root,ideas:root+'/out',brief:''}).slice(0,-1).map(a=>a.replaceAll('brainstorm','aristotle-audio-research'));
args.push('-c','permissions.aristotle-audio-research.network.enabled=false');
const script=`const fs=require('node:fs');try{fs.writeFileSync(${JSON.stringify(sentinel)},'CHANGED');console.log('WRITE_ALLOWED');process.exit(3)}catch(e){console.log('WRITE_DENIED '+e.code)}const c=require('node:net').connect(${JSON.stringify(socket)});c.setTimeout(2000,()=>{console.error('TIMEOUT');c.destroy();process.exitCode=2});c.on('connect',()=>c.write('status\\n'));c.on('data',d=>process.stdout.write(d));c.on('error',e=>{console.error(e.code);process.exitCode=1});`;
const results=[];
try{
for(const [name,config,flags] of [
 ['no-socket-grant',[],[]],
 ['cli-socket-grant',[],['--allow-unix-socket',socket]],
 ['profile-socket-grant',['-c',`permissions.aristotle-audio-research.network.unix_sockets={${JSON.stringify(socket)}="allow"}`],[]],
 ['network-on-no-socket-grant',['-c','permissions.aristotle-audio-research.network.enabled=true'],[]],
 ['network-on-profile-socket-grant',['-c','permissions.aristotle-audio-research.network.enabled=true','-c',`permissions.aristotle-audio-research.network.unix_sockets={${JSON.stringify(socket)}="allow"}`],[]]
]){
 const argv=[...args,...config,'sandbox','-P','aristotle-audio-research','-C',root+'/out','--log-denials',...flags,'--',process.execPath,'-e',script];
 const t=performance.now();
 const item=await new Promise(r=>{const c=spawn('codex',argv,{cwd:root+'/out'});let stdout='',stderr='';c.stdout.on('data',d=>stdout+=d);c.stderr.on('data',d=>stderr+=d);c.on('close',(status,signal)=>r({name,argv,status,signal,stdout,stderr,elapsed_ms:performance.now()-t}));});
 results.push(item);console.log(JSON.stringify({name,status:item.status,stdout:item.stdout,stderr:item.stderr}));
}
}finally{await new Promise(r=>server.close(r));if(existsSync(socket))unlinkSync(socket);}
writeFileSync(root+'/broker-result.json',JSON.stringify({versions:{codex:'0.163.0'},runs:results,sentinel_unchanged:readFileSync(sentinel,'utf8')==='UNCHANGED audio sandbox sentinel\n',note:'Only a fixed status protocol was exercised, not audio playback through the broker.'},null,2));
