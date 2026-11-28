// Session-bound audio: only host-observed completed assistant prose can acquire an opaque audio id.
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { SpeechClient } from './aristotle_speech.mjs';
import { listeningText, taskTitles } from './aristotle_listening.mjs';
import { bounded, exactKeys } from './aristotle_store.mjs';

export function completedProse(provider,event,session,streamSession=null) {
  if(provider==='claude') {
    if(event?.is_api_error_message||event?.error||event?.parent_tool_use_id||event?.type!=='assistant'||event.session_id!==session||event.message?.role!=='assistant'||!event.message.id) return [];
    const text=(event.message.content??[]).filter(b=>b.type==='text'&&typeof b.text==='string').map(b=>b.text).join('\n');
    return text?[{id:event.message.id,text}]:[];
  }
  if(provider==='codex'&&streamSession===session&&event?.type==='item.completed'&&event.item?.type==='agent_message'&&typeof event.item.text==='string'&&event.item.id) return [{id:event.item.id,text:event.item.text}];
  return [];
}
export function audioPlayerProfile(cacheRoot) {
  if(typeof cacheRoot!=='string'||!cacheRoot.startsWith('/')||/["\\\x00-\x1f]/.test(cacheRoot)) throw new Error('invalid audio cache path');
  const path=resolve(cacheRoot);
  // dyld opens the root directory during startup. A literal grant does not admit its descendants.
  return `(version 1)\n(deny default)\n(allow process-exec process-fork signal sysctl-read)\n(allow file-read-metadata)\n(allow file-read* (literal "/") (subpath "/System") (subpath "/usr/lib") (literal "/usr/bin/afplay") (subpath "${path}"))\n(allow mach-lookup (global-name "com.apple.audio.audiohald"))\n(allow mach-lookup (global-name "com.apple.audio.AudioComponentRegistrar"))\n`;
}
export class SessionAudio {
  constructor({session,provider,parentSession=null,project,paths={},worker,cacheRoot,player,env,timeoutMs}) {
    this.session=session;this.provider=provider;this.parentSession=parentSession;this.providerSession=null;this.project=project;this.paths=paths;
    this.client=new SpeechClient({worker,cacheRoot,env,timeoutMs,player:player??['/usr/bin/sandbox-exec','-p',audioPlayerProfile(cacheRoot),'/usr/bin/afplay']});
    this.ids=new Map();this.seen=new Set();this.sequence=0;this.closed=false;this.active=null;this.serial=Promise.resolve();
  }
  bind(providerSession) {
    if(typeof providerSession!=='string'||!providerSession||providerSession===this.parentSession)throw new Error('invalid or parent audio identity');
    if(this.providerSession&&this.providerSession!==providerSession)throw new Error('audio identity already bound');
    this.providerSession=providerSession;
  }
  observe(event,streamSession) {
    if(this.closed) return [];
    const out=[];
    for(const prose of completedProse(this.provider,event,this.providerSession??this.session,streamSession)) {
      if(this.seen.has(prose.id)) continue;
      bounded(prose.text);this.seen.add(prose.id);
      if(this.seen.size>1024) this.seen.delete(this.seen.values().next().value);
      const text=listeningText(prose.text,{pronunciation:this.project?.speech?.entries,titles:this.project?taskTitles(prose.text,this.project):{},paths:this.paths});
      bounded(text,16384);
      const id=randomUUID();this.ids.set(id,text);out.push({id,text});
      while(this.ids.size>16)this.ids.delete(this.ids.keys().next().value);
    }
    return out;
  }
  async request(request) {
    exactKeys(request,['session','sequence','action','id','voice'],['session','sequence','action']);
    if(this.closed||request.session!==this.session)throw new Error('unknown or closed audio session');
    if(!Number.isSafeInteger(request.sequence)||request.sequence<=this.sequence)throw new Error('stale audio request');
    if(!['play','stop'].includes(request.action))throw new Error('unknown audio action');
    if(request.action==='play'&&(!this.ids.has(request.id)||request.voice!=='af_heart'))throw new Error('unknown audio id or voice');
    if(request.action==='stop'&&(request.id!==undefined||request.voice!==undefined))throw new Error('stop takes no audio id or voice');
    this.sequence=request.sequence;
    const sequence=request.sequence;
    const op=this.serial.then(async()=>{
      await this.client.stop();await this.active;this.active=null;
      if(sequence!==this.sequence||this.closed)return {state:'superseded'};
      if(request.action==='play') {
        this.active=this.client.speak(this.ids.get(request.id)).then(()=>({state:'played'}),error=>({state:'failed',error:error.message}));
        return {state:'playing',id:request.id};
      }
      return {state:'stopped'};
    });
    this.serial=op.catch(()=>{});return op;
  }
  async close() {
    this.closed=true;this.sequence++;await this.serial;await this.client.close();await this.active;this.ids.clear();
  }
}
