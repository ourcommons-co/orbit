// Manual latency experiment, not a CI wall-clock assertion. No downloads, embedding model or provider quota.
// node tests/helpers/dispatch-brief-benchmark.mjs [project-count] [design-count] [--diverse] [--no-record] [--no-entries-file]
// Times each step of an Ops dispatch in fresh processes against a fixture project whose config names synthetic
// design and project maps, then the same brief for a project that configures neither. A load hook in the
// brief's process (tests/helpers/count-readmap-hook.mjs) counts and times every readMap call without changing
// runtime code. The helper builds the maps, so it writes each map's indexes and index-validation.json the way
// `hash` does; --no-record leaves the record out, for the full-scan comparison, and --no-entries-file leaves an
// index.json that names no entries beside it, for the record-only (YAML parse, no scan) comparison.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, realpathSync, unlinkSync } from 'node:fs';
import { tmpdir, cpus, release } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeIndexes } from '../../ops/design_map.mjs';
import { writeEmbeddings } from '../../ops/design_map_vectors.mjs';
import { commandHash } from '../../ops/design_map_embeddings.mjs';
import { DEFAULT_DESIGN_MAP_EMBED } from '../../plugin/lib/config.mjs';
import { withoutOrbitEnv } from './ops-fixture.mjs';
import { writeCorpus } from './project-map-corpus.mjs';
import { hermeticGit } from './hermetic-git.mjs';
import { spawnExited } from './child-status.mjs';

const repo=resolve(import.meta.dirname,'../..'),root=realpathSync(mkdtempSync(join(tmpdir(),'orbit-dispatch-brief-')));
const args=process.argv.slice(2),diverse=args.includes('--diverse'),record=!args.includes('--no-record'),entriesFile=!args.includes('--no-entries-file');
for(const flag of ['--diverse','--no-record','--no-entries-file'])if(args.includes(flag))args.splice(args.indexOf(flag),1);
const projectCount=Number(args[0]??6053),designCount=Number(args[1]??17072);
const env={...withoutOrbitEnv(),HOME:join(root,'home'),CODEX_HOME:join(root,'home/.codex'),
  GIT_AUTHOR_NAME:'fixture',GIT_AUTHOR_EMAIL:'fixture@example.invalid',GIT_COMMITTER_NAME:'fixture',
  GIT_COMMITTER_EMAIL:'fixture@example.invalid',GIT_CONFIG_NOSYSTEM:'1'};
delete env.NODE_OPTIONS;delete env.CHAIN_RUN_ID;delete env.CHAIN_UNIT;
function run(command,argv,options={}) {
  const result=spawnExited(command,argv,{env,encoding:'utf8',maxBuffer:16e6,...options});
  assert.equal(result.status,0,`${command} ${argv.join(' ')}: ${result.stderr}`);return result;
}
// One fresh process, timed from spawn to exit.
function timed(command,argv,options) {
  const start=performance.now(),result=run(command,argv,options);
  return {ms:performance.now()-start,stdout:result.stdout,stderr:result.stderr};
}
const git=(dir,...argv)=>run('git',['-C',dir,...argv]);
const hookFile=resolve(import.meta.dirname,'count-readmap-hook.mjs');
try {
  assert.ok([projectCount,designCount].every(n=>Number.isSafeInteger(n)&&n>=4),'counts must be integers >= 4');
  mkdirSync(env.HOME);
  const maps=join(root,'maps'),workload={};
  for(const [label,count] of [['project',projectCount],['design',designCount]]) {
    const dir=join(maps,label),files=writeCorpus(dir,count,{project:label==='project',diverse});
    // map.json, index.json, index-terms.json and index-validation.json as `hash` writes them, from a full read.
    const hash=writeIndexes(dir),codes=JSON.parse(readFileSync(join(dir,'index.json'),'utf8')).map(e=>e.code);
    // Vectors that match the default embed settings, so the brief's freshness hint sees a current index.
    writeEmbeddings(dir,{version:1,hash,model:DEFAULT_DESIGN_MAP_EMBED.model,command_hash:commandHash(DEFAULT_DESIGN_MAP_EMBED.command),
      dimension:2,codes,vectors:codes.map(()=>[1,0])});
    if(!record)unlinkSync(join(dir,'index-validation.json'));
    // readBuiltMap only requires a regular unlinked index.json; this one matches no record, so every read parses.
    if(!entriesFile)writeFileSync(join(dir,'index.json'),'[]\n');
    workload[label]={entries:count,markdown_bytes:files.reduce((n,f)=>n+f.bytes.length,0),hash,validation_record:existsSync(join(dir,'index-validation.json'))};
  }
  const id='EN-AAAAAAAAAAAA';
  const rows=JSON.stringify({data:[{id,title:'Fixture dispatch brief',type:'RS',kind:'docs',status:'TODO',
    summary:'A synthetic task for timing the dispatch brief.',acceptance_criteria:[{id:'AC1',text:'Fixture criterion.',check:{command:'true',expected_exit:0}}]}]});
  // Two adopted projects with an origin each: one names both maps, the other names neither.
  function project(name,config) {
    const origin=join(root,`${name}.git`),seed=join(root,`${name}-seed`),main=join(root,name);
    run('git',['init','-q','--bare','-b','main',origin]);hermeticGit(origin);run('git',['init','-q','-b','main',seed]);hermeticGit(seed);
    mkdirSync(join(seed,'.orbit'));writeFileSync(join(seed,'.orbit/config.json'),JSON.stringify(config,null,2));
    writeFileSync(join(seed,'.gitignore'),'.orbit/chain/\n.claude/\n');
    git(seed,'add','.');git(seed,'commit','-q','-m','adopt');git(seed,'remote','add','origin',origin);git(seed,'push','-q','origin','main');
    run('git',['clone','-q','--no-hardlinks',origin,main]);hermeticGit(main);
    // The base moves while the operator chooses: the sync then fast-forwards one commit, as Ops usually does.
    writeFileSync(join(seed,'NOTE'),'moved\n');git(seed,'add','NOTE');git(seed,'commit','-q','-m','move base');git(seed,'push','-q','origin','main');
    return main;
  }
  const base={orbit:1,name:'fixture',branches:{base:'main',protected:['main']}};
  const mapped=project('mapped',{...base,projectMap:{dir:join(maps,'project')},designMap:{dir:join(maps,'design')}});
  const plain=project('plain',base);
  const stages={};
  stages.main_sync_ms=timed(process.execPath,[join(repo,'plugin/lib/launch-lock.mjs'),join(mapped,'.orbit/chain'),'--sync',mapped,'main']).ms;
  const branchStep=timed(process.execPath,[join(repo,'ops/task_brief.mjs'),id,'--branch',mapped],{input:rows});
  stages.task_brief_branch_ms=branchStep.ms;
  const branch=branchStep.stdout.trim(),dir=join(mapped,'.claude/worktrees',branch.replaceAll('/','-'));
  assert.match(branch,/^feat\/en-aaaaaaaaaaaa-/);
  stages.git_fetch_ms=timed('git',['-C',mapped,'fetch','-q','origin','main']).ms;
  stages.git_worktree_add_ms=timed('git',['-C',mapped,'worktree','add','-q',dir,'--no-track','-b',branch,'origin/main']).ms;
  // The Claude dispatch's brief: <id> claude <main> <branch> <worktree> <fresh> <inside>.
  function brief(main,label) {
    const passes=join(root,`${label}-passes.jsonl`);writeFileSync(passes,'');
    const step=timed(process.execPath,['--import',pathToFileURL(hookFile).href,join(repo,'ops/task_brief.mjs'),id,'claude',main,branch,dir,'1','1'],
      {input:rows,env:{...env,DISPATCH_BENCH_PASSES:passes}});
    const calls=readFileSync(passes,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)
      .map(({dir:read,ms,parses})=>({map:read===join(maps,'design')?'design':read===join(maps,'project')?'project':read,ms,parses}));
    return {...step,calls};
  }
  const withMaps=brief(mapped,'mapped'),withoutMaps=brief(plain,'plain');
  assert.match(withMaps.stdout,/^## Design map \(a docs\)$/m,`the mapped brief must render the consultation section: ${withMaps.stderr}`);
  assert.doesNotMatch(withoutMaps.stdout,/## Design map/,'the unmapped brief must render no consultation section');
  assert.equal(withoutMaps.calls.length,0,'the unmapped brief must read no map');
  assert.equal(existsSync(join(plain,'.orbit/design-map')),false);
  console.log(JSON.stringify({environment:{node:process.version,platform:process.platform,arch:process.arch,os:release(),cpu:cpus()[0].model},
    workload,diverse,validation_record:record,entries_file:entriesFile,revision:'working tree',
    withMaps:withMaps.ms,withoutMaps:withoutMaps.ms,readMapPasses:withMaps.calls.length,
    readMapCalls:withMaps.calls,readMapTotalMs:withMaps.calls.reduce((n,c)=>n+c.ms,0),
    stages:{...stages,task_brief_with_maps_ms:withMaps.ms,task_brief_without_maps_ms:withoutMaps.ms},
    stderr:{withMaps:withMaps.stderr.trim(),withoutMaps:withoutMaps.stderr.trim().replaceAll(root,'<fixture>')},
    briefBytes:{withMaps:Buffer.byteLength(withMaps.stdout),withoutMaps:Buffer.byteLength(withoutMaps.stdout)}},null,2));
}finally {rmSync(root,{recursive:true,force:true});}
