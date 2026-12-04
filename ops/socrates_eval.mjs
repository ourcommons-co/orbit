// Deterministic planted-flaw recall; no model grades another model's critique.
import { reason } from '../lib/child-reason.mjs';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mainCheckout } from '../plugin/lib/config.mjs';
import { loadProfile } from './socrates_profile.mjs';
import { adjudicationMain } from './socrates_adjudication.mjs';
import { registeredFreeze } from './socrates_eval_freeze.mjs';

const FINDINGS_SCHEMA = fileURLToPath(new URL('../templates/socrates/findings.schema.json',import.meta.url));
const KINDS = ['false premise','unsupported claim','missed alternative','wrong consequence','existing duplicate'];
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const fail = message => { throw new Error(message); };
function regular(path) {
  if (!existsSync(path) || !lstatSync(path).isFile() || lstatSync(path).isSymbolicLink()) fail(`eval requires a regular file (no symlink): ${path}`);
}
function resultsDir(set) {
  const dir = join(set,'results');
  // Reject links, including broken ones, rather than following a planted output directory.
  let stat;
  try { stat = lstatSync(dir); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  if (stat && (!stat.isDirectory() || stat.isSymbolicLink())) fail('eval results must be a directory, not a symlink');
  return dir;
}
function matcher(match) {
  if (!object(match)) fail('flaw match must contain words or regex');
  if (Array.isArray(match.words) && match.words.length && match.words.every(w => typeof w === 'string' && /^\p{L}[\p{L}\p{N}_-]*$/u.test(w)) && Object.keys(match).length === 1) {
    const words = match.words.map(w=>w.toLocaleLowerCase('en-US'));
    return text => {
      const tokens = new Set(text.toLocaleLowerCase('en-US').match(/[\p{L}\p{N}_-]+/gu) ?? []);
      return words.every(w=>tokens.has(w));
    };
  }
  if (typeof match.regex === 'string' && match.regex.length && Object.keys(match).every(k=>['regex','flags'].includes(k)) && (match.flags === undefined || typeof match.flags === 'string' && /^[imsu]*$/.test(match.flags))) {
    const regex = new RegExp(match.regex,match.flags ?? 'i');
    return text => regex.test(text);
  }
  fail('flaw match must contain nonempty words or a valid regex with optional i/m/s/u flags');
}

/** Flat, paired Markdown/JSON fixtures; snapshot note bytes before the first review. */
export function loadEvalSet(given) {
  const set = realpathSync(given);
  if (!lstatSync(set).isDirectory()) fail('eval set must be a directory');
  resultsDir(set);
  const names = readdirSync(set).sort(), sidecars = names.filter(n=>n.endsWith('.flaws.json'));
  if (!sidecars.length) fail('eval set has no flaws files');
  const notes = names.filter(n=>n.endsWith('.md'));
  if (!notes.length) fail('eval set has no Markdown notes');
  for (const name of notes) if (!/^n\d+\.md$/.test(name)) fail(`eval note filename must be opaque (n<digits>.md): ${name}`);
  for (const name of sidecars) if (!notes.includes(name.slice(0,-'.flaws.json'.length))) fail(`flaws sidecar has no note: ${name}`);
  return { set, notes: notes.map(name => {
    const file = join(set,name), sidecar = file+'.flaws.json';
    regular(file);
    if (!names.includes(name+'.flaws.json')) fail(`note needs a flaws sidecar: ${name}`);
    regular(sidecar);
    const flaws = JSON.parse(readFileSync(sidecar,'utf8'));
    // An empty array marks a sound note: nothing is planted, so every finding on it is a false accusation.
    if (!Array.isArray(flaws)) fail(`flaws sidecar must be an array (empty for a sound note): ${name}`);
    const ids = new Set();
    for (const flaw of flaws) {
      if (!object(flaw) || typeof flaw.id !== 'string' || !flaw.id.trim() || ids.has(flaw.id) || !KINDS.includes(flaw.kind)) fail(`invalid or duplicate flaw id/kind in ${name}`);
      ids.add(flaw.id); flaw.test = matcher(flaw.match);
    }
    return { name, file, note:readFileSync(file,'utf8'), flaws, sound:flaws.length===0 };
  }) };
}

// Resolve every requested revision before any reviewer runs; snapshots never follow a moving branch.
function git(context, ...args) {
  const r = spawnSync('git', ['-C', context, '-c', 'core.hooksPath=/dev/null', ...args], {encoding:'utf8'});
  if (r.status !== 0) fail(`context commit: ${reason(r)}`);
  return r.stdout.trim();
}
function contextCommits(fixture, context) {
  const file=join(fixture.set,'eval-manifest.json');
  let stat;try { stat=lstatSync(file); } catch(e) { if(e.code!=='ENOENT')throw e; }
  if(!stat)return;
  regular(file);
  const manifest=JSON.parse(readFileSync(file,'utf8'));
  if(!object(manifest))fail('eval-manifest.json must map note filenames to context commits');
  for(const [name,revision] of Object.entries(manifest)) {
    const note=fixture.notes.find(n=>n.name===name);
    if(!note)fail(`context commit names an unknown note: ${name}`);
    if(typeof revision!=='string'||!revision.trim()||revision.startsWith('-'))fail(`invalid context commit for ${name}`);
    note.context_commit=git(context,'rev-parse','--verify','--end-of-options',`${revision}^{commit}`);
  }
}
async function withContexts(fixture, context, run) {
  const paths=new Map(),created=[];
  let root;
  try {
    const commits=[...new Set(fixture.notes.map(n=>n.context_commit).filter(Boolean))];
    if(commits.length)root=realpathSync(mkdtempSync(join(tmpdir(),'orbit-eval-context-')));
    for(const commit of commits) {
      const path=join(root,commit);
      git(context,'worktree','add','--detach',path,commit);
      created.push(path);paths.set(commit,path);
    }
    return await run(note=>note.context_commit?paths.get(note.context_commit):context);
  } finally {
    const errors=[];
    for(const path of created.reverse())try { git(context,'worktree','remove','--force',path); } catch(e) { errors.push(e.message); }
    // Keep failed removals for inspection, never hide registered worktrees by deleting their files.
    if(root&&!errors.length)rmSync(root,{recursive:true,force:true});
    if(errors.length)fail(`context cleanup failed: ${errors.join('; ')}`);
  }
}

export function scoreFindings(findings, flaws) {
  const matched = new Set();
  const matches = flaws.flatMap(flaw => {
    const indices = findings.flatMap((finding,i)=>flaw.test(finding) ? [i] : []);
    indices.forEach(i=>matched.add(i));
    return indices.length ? [{id:flaw.id,kind:flaw.kind,findings:indices}] : [];
  });
  return { found:matches.length, planted:flaws.length, sound:flaws.length===0, matches, missed:flaws.filter(f=>!matches.some(m=>m.id===f.id)).map(f=>({id:f.id,kind:f.kind})),
    unmatched:findings.filter((_,i)=>!matched.has(i)) };
}

/** Provider-reported dollars only. Codex exec generally provides tokens, not a dollar price. */
export function reviewUsage(reviewer, raw) {
  const events = reviewer === 'claude' ? [JSON.parse(raw)] : raw.split('\n').filter(Boolean).flatMap(l=>{try{return [JSON.parse(l)];}catch{return [];}});
  const turns = reviewer === 'claude' ? events : events.filter(e=>e.type==='turn.completed');
  const usage = {};
  for (const turn of turns) for (const [key,value] of Object.entries(turn.usage ?? {})) {
    if (key.endsWith('_tokens') && Number.isFinite(value) && value>=0) usage[key]=(usage[key] ?? 0)+value;
  }
  const costs = turns.map(t=>t.total_cost_usd ?? t.usage?.cost_usd);
  return {usage:turns.some(t=>object(t.usage)) ? usage : null,
    cost_usd:costs.length && costs.every(c=>Number.isFinite(c) && c>=0) ? costs.reduce((a,b)=>a+b,0) : null};
}
function findingsFrom(text) {
  const stripped = text.trim().replace(/^```(?:json)?\s*\n([\s\S]*?)\n```$/,'$1');
  const result = JSON.parse(stripped);
  if (!object(result) || !Array.isArray(result.findings) || !result.findings.every(f=>typeof f==='string' && f.trim())) fail('eval critique must be JSON with a findings array of nonempty strings');
  return result.findings;
}
function markdown(report) {
  const lines = ['# Socrates profile comparison','',`Run: ${report.date}. Set: ${report.set}.`,'',
    'Planted-flaw matching is a coarse signal for operator judgment, not a verdict. Unmatched findings may be useful or incorrect.',
    'Allowed judgment values: matched, adjacent, useful, incidental, wrong. Leave blank until reviewed.',''];
  for (const p of report.profiles) {
    lines.push(`## Profile ${p.name}`, '', `Reviewer: ${p.reviewer}. Model: ${p.model ?? '(provider default)'}. SHA-256: ${p.hash}.`, '',
      `Recall: ${p.found}/${p.planted}. Sound notes: ${p.sound}, false accusations: ${p.false_accusations.length}. Cost USD: ${p.cost_usd === null ? 'unavailable (provider did not report all costs)' : p.cost_usd.toFixed(6)}.`,
      `Usage: ${JSON.stringify(p.usage)}. Skipped parts: ${p.skipped.join(', ') || 'none'}.`, '', 'Review minutes: ', '');
    for (const note of p.notes) {
      lines.push(`### ${note.name}`, '');
      const contextLine = `Context commit: ${note.context_commit ?? '(current context; unpinned)'}`;
      if (note.sound) {
        lines.push(`Sound note: no planted flaw, so each of its ${note.findings.length} findings is a false accusation.`, '', contextLine, '', 'Findings:', '');
        note.findings.forEach((f,i)=>lines.push(`${i+1}. ${f.replace(/\n/g,'\n   ')}`, '   judgment: '));
        lines.push('');
        continue;
      }
      lines.push(`Found: ${note.found}/${note.planted}.`, '', contextLine, '',
        `Matched flaws: ${note.matches.map(m=>`${m.id} (${m.kind}; findings ${m.findings.map(i=>i+1).join(', ')})`).join('; ') || 'none'}.`,
        `Missed flaws: ${note.missed.map(m=>`${m.id} (${m.kind})`).join('; ') || 'none'}.`, '', 'Findings:', '');
      note.findings.forEach((f,i)=>lines.push(`${i+1}. ${f.replace(/\n/g,'\n   ')}`, '   judgment: '));
      lines.push('', 'Unmatched findings (operator judgment):', '');
      lines.push(...(note.unmatched.length ? note.unmatched.map(f=>`- ${f.replace(/\n/g,'\n  ')}`) : ['- none']), '');
    }
  }
  return lines.join('\n')+'\n';
}

export async function evalMain(argv, {context,project,socrates,reviewPrompt,reviewSetup,reviewTurn}) {
  if (['adjudicate','score'].includes(argv[0])) return adjudicationMain(argv);
  let fixture, profiles, reviewerOverride, options, freeze;
  try {
    let given, studyDir, freezeFile; const names = [];
    for (let i=0;i<argv.length;i++) {
      const flag=argv[i];
      if (flag==='--json') continue;
      if (!['--set','--profile','--reviewer','--context','--study','--freeze'].includes(flag)) fail(`unknown eval argument: ${flag}`);
      const value=argv[++i];
      if (!value || value.startsWith('--')) fail(`${flag} requires a value`);
      if (flag==='--set') { if(given) fail('give --set once'); given=value; }
      if (flag==='--profile') names.push(value);
      if (flag==='--freeze') { if(freezeFile) fail('give --freeze once'); freezeFile=value; }
      // The planted-flaw comparison reads Claude's and Codex's usage and structured findings only (reviewUsage, the
      // --json-schema/--output-schema envelope); comparing the antigravity reviewer is follow-on work (T-MX8FD4XGYYB6).
      if (flag==='--reviewer' && value==='antigravity') fail('the antigravity reviewer has no eval path: eval reads Claude\'s and Codex\'s usage and structured findings only, so compare it with --reviewer codex|claude or review one file with socrates.mjs --reviewer antigravity');
      if (flag==='--reviewer') reviewerOverride=value;
      if (flag==='--study') { if(studyDir) fail('give --study once'); studyDir=value; }
    }
    if (!given || !names.length) fail('usage: socrates.mjs eval --set <dir> --profile <a> [--profile <b> ...] [--reviewer codex|claude] [--json]');
    if (new Set(names).size!==names.length) fail('duplicate --profile names');
    if (freezeFile) freeze=registeredFreeze(freezeFile,realpathSync(given));
    fixture=loadEvalSet(given);
    const source=freeze?.source ?? join(dirname(fixture.set),'source-manifest.json');
    if (existsSync(source)) {
      regular(source);
      const manifest=JSON.parse(readFileSync(source,'utf8'));
      if (!object(manifest?.notes) || Object.keys(manifest.notes).length!==fixture.notes.length) fail('source-manifest.json needs a notes map covering the eval set');
      fixture.frozen_inputs=fixture.notes.map(({name,note,sound})=>{
        const entry=manifest.notes[name];
        if (!object(entry) || entry.sound!==sound || (!sound && (typeof entry.check!=='string' || !entry.check.trim()))) fail(`source-manifest.json needs matching sound status and a check for flawed note: ${name}`);
        return {name,note,sound,...(!sound ? {check:entry.check} : {})};
      });
    }
    contextCommits(fixture,context);
    if (studyDir) fail('--study is retired with design-map studies');
    options={main:mainCheckout(context) ?? context,config:socrates};
    profiles=names.map(name=> {
      const profile=loadProfile({...options,name}), reviewer=reviewerOverride ?? profile.provider;
      if (reviewer==='antigravity') fail('the antigravity reviewer has no eval path: eval reads Claude\'s and Codex\'s usage and structured findings only');
      return {profile,reviewer,...reviewSetup(reviewer,{profile,project}),denyRead:[]};
    });
  } catch(e) { console.error(`socrates eval: ${e.message}`); return 64; }
  const report={date:new Date().toISOString(),set:fixture.set,...(freeze ? {freeze:freeze.record} : {}),...(fixture.frozen_inputs ? {frozen_inputs:fixture.frozen_inputs} : {}),planted:fixture.notes.reduce((sum,n)=>sum+n.flaws.length,0),
    sound:fixture.notes.filter(n=>n.sound).length,profiles:[]};
  try {
    await withContexts(fixture,context,async contextFor=>{
    for (const {profile,reviewer,keep,servers,denyRead} of profiles) {
      freeze?.verify();
      const row={name:profile.name,hash:profile.hash,reviewer,...(denyRead.length ? {deny_read:denyRead} : {}),model:profile.model ?? (reviewer==='claude' ? project.model : null),
        skipped:reviewer==='codex' && profile.skillsDir ? ['skills (no per-run plugin equivalent)'] : [],found:0,planted:report.planted,sound:report.sound,false_accusations:[],cost_usd:0,usage:{},unmatched:[],notes:[],review_minutes:''};
      for (const note of fixture.notes) {
        const noteContext=contextFor(note);
        const prompt=reviewPrompt({note:note.note,file:note.file,context:noteContext,name:project.name,description:project.description,
          backlogDir:project.backlog?.dir ?? '',idea:true,profile,reviewer})+
          '\n\nFor this comparison, reply only with JSON: {"findings":["one concrete finding", "another finding"]}. Use [] if there are none. Do not inspect .flaws.json sidecars, source-manifest.json, adjudication artifacts or results directories; they are scoring answers, not reference material.';
        const result=await reviewTurn(reviewer,{context:noteContext,project,profile,keep,servers,prompt,file:note.file,outputSchema:FINDINGS_SCHEMA,denyRead});
        const findings=findingsFrom(result.critique), score=scoreFindings(findings,note.flaws), usage=reviewUsage(reviewer,result.raw);
        row.found+=score.found;
        row.cost_usd=row.cost_usd===null || usage.cost_usd===null ? null : row.cost_usd+usage.cost_usd;
        if (usage.usage===null) row.usage=null;
        else if(row.usage!==null) for(const [key,value] of Object.entries(usage.usage)) row.usage[key]=(row.usage[key] ?? 0)+value;
        row.notes.push({name:note.name,context_commit:note.context_commit??null,findings,judgments:findings.map((_,i)=>({finding:i+1,judgment:''})),...score,...usage});
        if (score.sound) row.false_accusations.push(...findings.map(finding=>({note:note.name,finding})));
        else row.unmatched.push(...score.unmatched.map(finding=>({note:note.name,finding})));
        if(loadProfile({...options,name:profile.name}).hash!==profile.hash) fail('profile changed during eval; retry with fixed profiles');
      }
      freeze?.verify();
      report.profiles.push(row);
    }
    });
    // A later profile turn may have changed an earlier profile; validate the whole comparison again.
    for(const {profile} of profiles) if(loadProfile({...options,name:profile.name}).hash!==profile.hash) fail('profile changed during eval; retry with fixed profiles');
    const dir=resultsDir(fixture.set);
    const date=report.date.replace(/[:.]/g,'-');
    const names=profiles.map(p=>p.profile.name).join('-');
    if(names.length>160) fail('combined profile names exceed 160 characters for the result filename');
    mkdirSync(dir,{recursive:true});
    report.path=join(dir,`${date}-${names}.md`);
    const tmp=report.path+`.${process.pid}.tmp`;
    try { writeFileSync(tmp,markdown(report),{flag:'wx'}); renameSync(tmp,report.path); }
    finally { rmSync(tmp,{force:true}); }
    console.log(argv.includes('--json') ? JSON.stringify(report) : report.path);
    return 0;
  } catch(e) { console.error(`socrates eval: ${e.message}`); return 1; }
}
