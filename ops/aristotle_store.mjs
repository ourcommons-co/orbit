// Host-owned Aristotle state. Agents submit Markdown proposals; only explicit finish applies them.
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { containedPath } from '../plugin/lib/paths.mjs';
import { withLock, writeAtomic } from '../plugin/lib/state.mjs';

export const hash = text => createHash('sha256').update(text).digest('hex');
export const bounded = (text, limit = 65536) => {
  if (typeof text !== 'string' || Buffer.byteLength(text) > limit || text.includes('\0')) throw new Error('text bound exceeded');
  return text;
};
export function exactKeys(value, keys, required = keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(k => !keys.includes(k)) || required.some(k => !Object.hasOwn(value, k))) throw new Error('unknown or missing argument');
}
export function safePath(root, rel) {
  const target = containedPath(root, rel);
  let p = resolve(root);
  let ancestor = sep;
  for (const part of p.split(sep).filter(Boolean)) {
    ancestor = join(ancestor, part);
    try { if (lstatSync(ancestor).isSymbolicLink()) throw new Error('symlink ancestor refused'); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  // Refuse links even when they happen to point inside the root. Authority must not move between calls.
  if (existsSync(p) && lstatSync(p).isSymbolicLink()) throw new Error('symlink root refused');
  for (const part of rel.split('/')) {
    p = join(p, part);
    try { if (lstatSync(p).isSymbolicLink()) throw new Error('symlink path refused'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  return target;
}
export const rootOf = ideas => safePath(ideas, 'aristotle');
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const read = path => existsSync(path) ? bounded(readFileSync(path, 'utf8')) : '';
const list = value => Array.isArray(value) && value.length <= 100 && value.every(x => typeof x === 'string' && x.length <= 2000);

function recover(root) {
  const path = safePath(root, 'transaction.json');
  if (!existsSync(path)) return;
  const tx = json(path);
  if (tx.state !== 'pending') return;
  // A write-ahead transaction contains immutable host-validated bytes, and is replayed under the same lock.
  for (const [name, text] of tx.files) writeAtomic(safePath(root, name), text);
  writeAtomic(path, JSON.stringify({ ...tx, state: 'committed' }));
}
function transact(root, files) {
  writeAtomic(safePath(root, 'transaction.json'), JSON.stringify({ state:'pending', files }));
  recover(root);
}
function snapshot(root) {
  const profile = read(safePath(root, 'PROFILE.md'));
  const indexFile = safePath(root, 'index.json');
  const index = existsSync(indexFile) ? json(indexFile) : [];
  return { profile, profileHash: hash(profile), index };
}
export function loadHistory(ideas) {
  const root = rootOf(ideas); mkdirSync(root, {recursive:true,mode:0o700});
  return withLock(safePath(root, '.store-lock'), () => {
    recover(root);
    const state = snapshot(root), notes = []; let bytes = 0;
    const newest = [...state.index].sort((a,b) => (b.createdAt??b.date).localeCompare(a.createdAt??a.date) || b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    for (const entry of newest) {
      if (notes.length === 3) break;
      const file = safePath(root, entry.path);
      if (bytes + statSync(file).size > 65536) continue;
      const text = read(file);
      if (bytes + Buffer.byteLength(text) > 65536) continue;
      notes.push({...entry,text}); bytes += Buffer.byteLength(text);
    }
    return {...state, notes, bytes, unresolved: state.index.filter(e=>e.critiques.length).map(e=>({id:e.id,path:e.path,critiques:e.critiques}))};
  });
}
export function readHistoryNote(ideas, id) {
  const root=rootOf(ideas);
  return withLock(safePath(root,'.store-lock'),()=>{
    recover(root); const entry=snapshot(root).index.find(e=>e.id===id);
    if(!entry) throw new Error('unknown history note');
    return read(safePath(root,entry.path));
  });
}
export function validateProfileProposal(proposal, now = new Date().toISOString()) {
  exactKeys(proposal,['profile','expectedProfileHash','note','topics','critiques','rebaselined','date','resolvedNotes'],['profile','expectedProfileHash','note','topics','critiques','rebaselined','date']);
  if(proposal.resolvedNotes!==undefined) {
    if(!Array.isArray(proposal.resolvedNotes)||proposal.resolvedNotes.length>100)throw new Error('invalid resolved notes');
    const seen=new Set();
    for(const entry of proposal.resolvedNotes) {
      exactKeys(entry,['id','rebaselined','critiques']);
      if(typeof entry.id!=='string'||seen.has(entry.id)||typeof entry.rebaselined!=='boolean'||!list(entry.critiques))throw new Error('invalid resolved note');
      seen.add(entry.id);
    }
  }
  bounded(proposal.profile); bounded(proposal.note);
  if(!list(proposal.topics)||!list(proposal.critiques)||typeof proposal.rebaselined!=='boolean'||!/^\d{4}-\d{2}-\d{2}$/.test(proposal.date)||!Number.isFinite(Date.parse(proposal.date))||!Number.isFinite(Date.parse(now))||new Date(proposal.date).toISOString().slice(0,10)!==proposal.date||Date.parse(proposal.date)>Date.parse(now)) throw new Error('invalid note metadata');
  if(typeof proposal.expectedProfileHash!=='string'||!/^[a-f0-9]{64}$/.test(proposal.expectedProfileHash))throw new Error('invalid profile revision');
}
export function persistSession(session, proposal, {finish=false, now=new Date().toISOString()}={}) {
  if (!finish) throw new Error('explicit finish required');
  const root=rootOf(session.ideas);
  mkdirSync(root,{recursive:true,mode:0o700});
  return withLock(safePath(root,'.store-lock'),()=>{
    recover(root);
    const receiptPath=`receipts/${session.id}.json`, receipt=safePath(root,receiptPath);
    if(existsSync(receipt)) return json(receipt);
    validateProfileProposal(proposal,now);
    const state=snapshot(root);
    if(proposal.expectedProfileHash!==state.profileHash) throw Object.assign(new Error('profile conflict: reload and propose again'), {code:'PROFILE_CONFLICT'});
    for(const update of proposal.resolvedNotes??[]) {
      const old=state.index.find(e=>e.id===update.id);
      if(!old)throw new Error('unknown resolved note');
      old.resolutionHistory=[...(old.resolutionHistory??[]),{at:now,critiques:old.critiques,rebaselined:old.rebaselined}];
      old.critiques=update.critiques;old.rebaselined=update.rebaselined;
    }
    const entry={id:session.id,createdAt:now,date:proposal.date,topics:proposal.topics,critiques:proposal.critiques,rebaselined:proposal.rebaselined,path:`notes/${session.id}.md`};
    const entries=[...state.index,entry], files=[[entry.path,proposal.note]];
    for(const e of entries) {
      if(!e.path.startsWith('archive/') && Date.parse(now)-Date.parse(e.date)>90*86400000 && e.rebaselined && !e.critiques.length) {
        const content=e.id===session.id?proposal.note:read(safePath(root,e.path));
        e.path=`archive/${e.date.slice(0,7)}/${e.id}.md`;
        files.push([e.path,content]); // keep the original note, citations and quiz record too
      }
    }
    const result={state:'stored',session:session.id,profileHash:hash(proposal.profile)};
    files.push(['PROFILE.md',proposal.profile],['index.json',JSON.stringify(entries)], [receiptPath,JSON.stringify(result)]);
    transact(root,files);
    return result;
  });
}

export function answerEnvelope(session, proposal, {current, now=new Date().toISOString(), maxAgeMs=86400000}={}) {
  exactKeys(proposal,['parent','digestHash','decisions','questions','citations']);
  const same = (a,b) => a?.provider===b?.provider && a?.session===b?.session && a?.brake===b?.brake;
  if(!same(proposal.parent,session.digest.parent)||!same(current?.parent,proposal.parent)||proposal.digestHash!==session.digest.hash||current?.digestHash!==proposal.digestHash) throw new Error('stale or mismatched brake identity');
  if(!Number.isFinite(Date.parse(now)) || !Number.isFinite(Date.parse(session.createdAt)) || Date.parse(session.createdAt)>Date.parse(now)+60000) throw new Error('invalid or future session timestamp');
  if(Date.parse(now)-Date.parse(session.createdAt)>maxAgeMs) throw new Error('stale answer session');
  if(!list(proposal.decisions)||!list(proposal.questions)||!list(proposal.citations)) throw new Error('answer bound exceeded');
  const result={version:1,...proposal,createdAt:now,state:'answer-ready',delivery:'manual transfer'};
  const text=JSON.stringify(result,null,2);
  if(Buffer.byteLength(text)>16384||text.split('\n').length>100) throw new Error('answer bound exceeded');
  return result;
}
