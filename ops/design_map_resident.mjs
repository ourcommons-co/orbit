// Private JSON-lines child owned by a search session; no socket or shared daemon.
import { spawn } from 'node:child_process';
import { validateVectors } from './design_map_embeddings.mjs';

// A detached leader's PID names its group until Node reaps the leader, and afterwards while
// the group has members: the kernel does not reuse a live PGID as a PID. A process holding
// the PID proves reuse and an absent group owns nothing. A denied group probe proves neither
// ownership nor absence, so it is thrown.
export function ownsGroup(child) {
  if(!Number.isInteger(child.pid)||child.pid<1)return false;
  if(child.exitCode===null&&child.signalCode===null)return true;
  try { process.kill(child.pid,0);return false; }catch(error) { if(error.code==='EPERM')return false;if(error.code!=='ESRCH')throw error; }
  try { process.kill(-child.pid,0);return true; }catch(error) { if(error.code==='ESRCH')return false;throw error; }
}

export function createResidentEmbedder({command,cwd,model,env=process.env,timeout=60_000,launch,encodeRequest=text=>({model,text}),decodeResponse=row=>{validateVectors([row.vector],1);return row.vector;}}) {
  let child=null,pending=null,starts=0,closed=false,queue=Promise.resolve();
  function stop() {
    if(!child)return;
    const current=child;child=null;
    if(current.exitCode===null&&current.signalCode===null) {
      try { process.kill(-current.pid,'SIGKILL'); }catch { current.kill('SIGKILL'); }
      return;
    }
    // A reaped leader: signal only a group still proved ours, then release our pipe
    // ends so a holder outside the group cannot keep the caller pending.
    let owned=false;
    try { owned=ownsGroup(current); }catch { /* a denied probe proves neither; a signal would be denied too */ }
    if(owned)try { process.kill(-current.pid,'SIGKILL'); }catch(error) { if(error.code!=='ESRCH')throw error; }
    for(const stream of [current.stdin,current.stdout,current.stderr])stream?.destroy();
  }
  const cleanups=new Set();
  const cleanupAll=()=>{for(const cleanup of cleanups)cleanup();};
  const onExit=()=>{stop();cleanupAll();};process.once('exit',onExit);
  const signals=new Map(['SIGINT','SIGTERM'].map(signal=>[signal,()=>{
    close();
    // Preserve the default termination when no caller-owned signal handler exists.
    if(process.listenerCount(signal)===0)process.kill(process.pid,signal);
  }]));
  // Run before ordinary once handlers remove themselves to preserve their cleanup.
  for(const [signal,handler] of signals)process.prependOnceListener(signal,handler);
  function start() {
    if(starts>=2)throw new Error('embedding child restart exhausted');
    starts++;
    const childEnv={...env,ORBIT_EMBED_STREAM:'1'};
    const prepared=launch?.();
    const current=prepared
      ?spawn(prepared.executable,prepared.args,{cwd:prepared.cwd,env:prepared.env,detached:true,stdio:prepared.stdio})
      :spawn(command,{shell:true,cwd,env:childEnv,detached:true,stdio:['pipe','pipe','pipe']}); // safety-allow: CLI-only trusted project command; MCP supplies a shell-free confined launch.
    prepared?.afterSpawn();
    if(prepared) {
      // A failed cleanup must not turn provider failure into server failure.
      const cleanup=()=>{try {prepared.cleanup();}catch { /* best effort after termination */ }};
      cleanups.add(cleanup);
      current.once('close',()=>{cleanup();cleanups.delete(cleanup);});
    }
    child=current;let output='',stderr='';
    current.stdout.setEncoding('utf8');current.stderr.setEncoding('utf8');
    current.stderr.on('data',data=>{stderr=(stderr+data).slice(-4096);});
    const fail=error=>{if(child===current) {stop();pending?.reject(error);pending=null;}};
    current.on('error',error=>fail(Object.assign(error,{died:true})));
    current.on('exit',()=>fail(Object.assign(new Error(`embedding child exited: ${stderr.trim()}`),{died:true})));
    current.stdin.on('error',error=>fail(Object.assign(error,{died:true})));
    current.stdout.on('data',data=>{
      if(child!==current)return;
      output+=data;
      if(output.length>1024*1024)return fail(new Error('embedding response exceeds limit'));
      let end;
      while((end=output.indexOf('\n'))>=0) {
        const line=output.slice(0,end);output=output.slice(end+1);
        if(!pending)return fail(new Error('unsolicited embedding response'));
        try {
          const vector=decodeResponse(JSON.parse(line),pending.request);
          pending.resolve(vector);pending=null;
        }catch(error) {fail(new Error(`invalid embedding response: ${error.message}`));return;}
      }
    });
  }
  async function request(text) {
    if(closed)throw new Error('embedding session closed');
    for(let attempt=0;attempt<2;attempt++) {
      if(!child)start();
      try {
        return await new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>{stop();pending=null;reject(new Error('embedding response timed out'));},timeout);
          pending={request:text,resolve:value=>{clearTimeout(timer);resolve(value);},reject:error=>{clearTimeout(timer);reject(error);}};
          child.stdin.write(JSON.stringify(encodeRequest(text))+'\n');
        });
      }catch(error) {if(!error.died||starts>=2||closed)throw error;}
    }
  }
  function close() {
    closed=true;stop();cleanupAll();pending?.reject(new Error('embedding session closed'));pending=null;
    process.removeListener('exit',onExit);
    for(const [signal,handler] of signals)process.removeListener(signal,handler);
  }
  return {
    embed(text) {const result=queue.then(()=>request(text));queue=result.catch(()=>{});return result;},
    close,
  };
}
