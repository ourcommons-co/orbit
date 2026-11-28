import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative as relative_ } from 'node:path';
import { stringify } from 'yaml';
import { adoptFixture } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { create, originErrors } from '../ops/backlog_cli.mjs';
import { parseProposals, countOpenProposals } from '../ops/einstein_pool.mjs';
import { renderBrief } from '../ops/brainstorm_brief.mjs';
import { launch, backlogWorktree } from '../ops/brainstorm.mjs';
import { readSeedling, writeSeedlingHeader, recordSeedlingSession } from '../ops/seedling.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const OPS = join(import.meta.dirname, '..', 'ops');
const view = await import('../ops/einstein_view.mjs').catch(() => ({}));
const qualify = await import('../ops/einstein_qualify.mjs').catch(() => ({}));
const RUN = '2026-10-13-signal-scan-aaaaaaaa', OTHER = '2026-10-14-signal-scan-bbbbbbbb';
const THREAD = '11111111-1111-4111-8111-111111111111';
const problem = (id, lens = 'verification-gaps', extra = {}) => ({ id, title: `Problem ${id}`, lens, family: 'verification', statement: 'tests/check.mjs:12 is the evidence', hypothesis: 'input omitted', test_result: 'reproduced with fixture command', impact: 'one missing check', confidence: 'high, direct', rank: 1, solutions: [], verdict: 'solution unknown: investigate', ...extra });
const markdown = (run, problems) => `---\n${stringify({ run, lenses: ['verification-gaps', 'toil'], why: 'fixture coverage' })}---\n# Proposals\n\n## Scan\nFixture scan.\n\n## Problems\n${problems.length ? '```yaml\n' + stringify(problems) + '```\n' : 'No recommendations\n'}\n## Refutations\nNone.\n\n## Socrates\nReviewed once.\n`;
function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'ops-einstein-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const main = join(root, 'main'), ideas = join(root, 'ideas'), state = join(root, 'state', 'einstein'), home = join(root, 'home');
  mkdirSync(join(main, 'bin'), { recursive: true }); mkdirSync(ideas); mkdirSync(state, { recursive: true }); mkdirSync(home);
  const env = { ...hermeticEnv(), FORCE_COLOR: undefined, HOME: home, ORBIT_IDEAS: ideas, ORBIT_STATE_DIR: dirname(state), GIT_CONFIG_GLOBAL: join(home, 'gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\nname = Fixture\nemail = fixture@example.invalid\n[commit]\ngpgsign = false\n');
  const git = (...args) => { const r = spawnExited('git', args, { env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  adoptFixture(main, { adapter: false, chain: false, extra: { backlog: { dir: 'backlog', cli: 'bin/backlog' } } });
  mkdirSync(join(main, 'backlog'), { recursive: true }); writeFileSync(join(main, 'backlog', 'README.md'), 'Backlog\n');
  writeFileSync(join(main, '.gitignore'), '.orbit/\n');
  writeFileSync(join(main, 'bin', 'backlog'), `#!/bin/sh\nexec node '${join(OPS, 'backlog_cli.mjs')}' "$@"\n`); chmodSync(join(main, 'bin', 'backlog'), 0o755);
  git('init','-q','-b','staging',main); hermeticGit(main); git('-C',main,'add','.'); git('-C',main,'commit','-qm','fixture');
  const origin = join(root,'origin.git'); git('init','--bare','-q',origin); hermeticGit(origin); git('-C',main,'remote','add','origin',origin); git('-C',main,'push','-q','origin','staging');
  const pool = join(ideas, 'einstein'); mkdirSync(pool);
  const put = (run, problems) => { const note = join(pool, run, 'PROPOSALS.md'); mkdirSync(dirname(note), { recursive: true }); writeFileSync(note, markdown(run, problems)); return note; };
  const note = put(RUN, [problem('P1'), problem('P2','toil'), problem('P3')]);
  const bwt = backlogWorktree({ main, root: join(root,'trees'), topic: `Einstein ${RUN}`, base: 'staging', backlog: { cli: 'bin/backlog', dir: 'backlog' } });
  return { root, main, ideas, state, env, pool, note, put, bwt, git };
}
function prepare(options) {
  const receipt = qualify.prepareQualification(options);
  writeSeedlingHeader({ ...options, topic: 'Einstein', provider: 'claude', session: receipt, launch: receipt, backlogWt: options.worktree });
  return receipt;
}
function writeProposals(f, problems) {
  const saved = readSeedling({ note: f.note, ideas: f.ideas, main: f.main });
  writeFileSync(f.note, markdown(RUN, problems));
  if (saved?.launch) writeSeedlingHeader({ note: f.note, ideas: f.ideas, main: f.main, topic: 'Einstein', provider: saved.provider,
    session: saved.session, launch: saved.launch, backlogWt: saved.backlogWt });
}
const requireFeature = (object, name) => assert.equal(typeof object[name], 'function', `${name} is implemented`);

test('preview uses run-scoped host qualifications, last ledger outcome and per-lens graduation denominators', () => {
  requireFeature(view, 'buildEinsteinView');
  const snapshot = { runs: [{ id: RUN, started: '2026-10-13T10:00:00Z', lenses: ['toil'], outcome: 'proposals' }, { id: OTHER, started: '2026-10-14T10:00:00Z', lenses: ['verification-gaps'], outcome: 'none' }],
    pool: [{ run: RUN, note: '/ideas/einstein/a/PROPOSALS.md', problems: [problem('P1'), problem('P2'), problem('P3'), problem('P4','toil')] }, { run: OTHER, note: '/ideas/einstein/b/PROPOSALS.md', problems: [problem('P1')] }],
    qualified: [{ run: RUN, proposal: 'P1', task: 'RS-000000000001' }, { run: RUN, proposal: 'P1', task: 'RS-000000000001' }],
    verdicts: [{ run: RUN, proposal: 'P2', verdict: 'parked', reason: 'later' }, { run: RUN, proposal: 'P3', verdict: 'rejected', reason: 'already done' }] };
  const before = JSON.stringify(snapshot), result = view.buildEinsteinView(snapshot);
  assert.deepEqual(result.open.map(p => [p.run, p.id]), [[RUN,'P4'],[OTHER,'P1']]);
  assert.deepEqual(result.rates.find(r => r.lens === 'verification-gaps'), { lens: 'verification-gaps', graduated: 1, parked: 1, rejected: 1, rate: 1/3 });
  assert.equal(result.rates.find(r => r.lens === 'toil').rate, null);
  const pane = view.previewText(result);
  const d = new Date('2026-10-14T10:00:00Z'), p2 = n => String(n).padStart(2, '0');
  const last = `${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;   // local time
  for (const text of [last, 'verification-gaps', 'no recommendations', RUN, OTHER, '1/3', '33%', 'Run now', 'Qualify']) assert.ok(pane.includes(text), text);
  assert.equal(JSON.stringify(snapshot), before);
  assert.match(view.previewText(view.buildEinsteinView({ runs: [], pool: [], qualified: [], verdicts: [] })), /No runs|no runs/);
});

test('view CLI reads proposals with parseProposals and writes nothing; escaping notes fail closed', t => {
  const f = fixture(t); requireFeature(view, 'readEinsteinSnapshot');
  writeFileSync(join(f.state,'runs.jsonl'), JSON.stringify({ id: RUN, started: '2026-10-13T10:00:00Z', lenses:['toil'], outcome:'proposals' })+'\n');
  const digest = () => createHash('sha256').update(readdirSync(f.root, { recursive:true }).filter(n => { try { return !readdirSync(join(f.root,n)); } catch { return true; } }).map(n => n + (existsSync(join(f.root,n)) ? readFileSync(join(f.root,n)) : '')).join('')).digest('hex');
  const before = digest();
  const r = spawnExited(process.execPath,[join(OPS,'einstein_view.mjs'),'preview','--main',f.main],{env:f.env,encoding:'utf8'});
  assert.equal(r.status,0,r.stderr); assert.match(r.stdout,/Problem P1/); assert.equal(digest(),before);
  rmSync(f.note); const outside = join(f.root,'outside.md'); writeFileSync(outside,markdown(RUN,[problem('P1')])); symlinkSync(outside,f.note);
  assert.throws(() => view.readEinsteinSnapshot({ main:f.main, env:f.env }),/escapes/);
  assert.throws(() => countOpenProposals(f.pool, f.state), /escapes/);
});

test('qualification brief keeps evidence before solutions, one proposal at a time, verdict schema and Einstein provenance', () => {
  const note = `/ideas/einstein/${RUN}/PROPOSALS.md`, backlogWt = { worktree:'/trees/mint', branch:'chore/mint-brainstorm-einstein', dir:'/trees/mint/backlog' };
  for (const agent of ['claude','codex']) {
    const b = renderBrief({ agent, topic:'Einstein', sha:'abc', note, ops:OPS, main:'/project', backlog:{cli:'ops/backlog_cli.mjs',dir:'backlog'}, backlogWt, einstein:{run:RUN,open:['P1','P2']} });
    assert.match(b,/one open proposal at a time/); assert.ok(b.indexOf('evidence, test result, impact and confidence') < b.indexOf('Executable by AI'));
    for (const text of ['graduated: <task-id>','parked: <reason>','rejected: <reason>','RS investigation','by: agent','via: einstein',RUN,note,'spec questions','PROPOSALS.md','host']) assert.ok(b.includes(text),text);
    assert.doesNotMatch(b,/by: operator, via: seedling|Start it with "# Einstein"/);
  }
});

test('nested Einstein note launch headers and Codex notification retain parseable proposal provenance', t => {
  const f=fixture(t), before=parseProposals(readFileSync(f.note,'utf8'));
  writeSeedlingHeader({note:f.note,ideas:f.ideas,main:f.main,topic:'Einstein',provider:'codex',session:null,launch:THREAD,backlogWt:f.bwt.worktree});
  recordSeedlingSession({type:'agent-turn-complete','thread-id':THREAD},{ORBIT_SEEDLING_NOTE:f.note,ORBIT_SEEDLING_IDEAS:f.ideas,ORBIT_SEEDLING_LAUNCH:THREAD});
  assert.deepEqual(parseProposals(readFileSync(f.note,'utf8')),before);
  assert.match(readFileSync(f.note,'utf8'),new RegExp(`^Session: ${THREAD}$`,'m'));
});

test('host imports changed verdicts only after graduation tasks exist in the locked mint worktree; replay is idempotent', t => {
  const f=fixture(t); requireFeature(qualify,'prepareQualification'); requireFeature(qualify,'finishQualification');
  const receipt=prepare({main:f.main,ideas:f.ideas,state:f.state,run:RUN,note:f.note,worktree:f.bwt.worktree,session:THREAD});
  const b={root:f.bwt.worktree,dir:f.bwt.dir,rel:'backlog',cli:'bin/backlog'};
  const task=create(b,{title:'Investigate input',type:'RS',origin:{by:'agent',via:'einstein',note:f.note,run:RUN}});
  writeProposals(f,[problem('P1','verification-gaps',{verdict:`graduated: ${task.id}`}),problem('P2','toil',{verdict:'parked: later'}),problem('P3','verification-gaps',{verdict:'rejected: duplicate'})]);
  assert.equal(countOpenProposals(f.pool,f.state),3,'Markdown alone never qualifies');
  assert.equal(qualify.finishQualification({main:f.main,ideas:f.ideas,state:f.state,receipt}),3);
  assert.deepEqual(JSON.parse(readFileSync(join(f.state,'qualified.json'),'utf8')),[{run:RUN,proposal:'P1',task:task.id}]);
  assert.equal(countOpenProposals(f.pool,f.state),0);
  assert.equal(qualify.finishQualification({main:f.main,ideas:f.ideas,state:f.state,receipt}),3);
  assert.equal(JSON.parse(readFileSync(join(f.state,'qualified.json'),'utf8')).length,1);
  f.put(OTHER,[problem('P1')]); assert.equal(countOpenProposals(f.pool,f.state),1,'same proposal id in a later run stays open');
});

test('a graduated task may record its Einstein note home-relative, so it passes the scan, and a different note is still refused', t => {
  // Einstein signal-scan P2 (2026-10-15): the note sits under the home folder, so an absolute origin.note fails
  // tests/scan.test.mjs in every graduated task on Orbit's own backlog. One receipt pins one exit note, so the
  // refusal and the acceptance each get their own fixture and launch.
  requireFeature(qualify,'prepareQualification'); requireFeature(qualify,'finishQualification');
  const home=process.env.HOME; t.after(()=>{ process.env.HOME=home; });
  const graduate=(note)=>{
    const f=fixture(t); process.env.HOME=f.root;
    const receipt=prepare({main:f.main,ideas:f.ideas,state:f.state,run:RUN,note:f.note,worktree:f.bwt.worktree,session:THREAD});
    const b={root:f.bwt.worktree,dir:f.bwt.dir,rel:'backlog',cli:'bin/backlog'};
    const task=create(b,{title:'Investigate input',type:'RS',origin:{by:'agent',via:'einstein',note:note(f),run:RUN}});
    writeProposals(f,[problem('P1','verification-gaps',{verdict:`graduated: ${task.id}`}),problem('P2'),problem('P3')]);
    return { f, run:()=>qualify.finishQualification({main:f.main,ideas:f.ideas,state:f.state,receipt}) };
  };
  assert.throws(graduate(()=>'~/elsewhere/PROPOSALS.md').run,/origin|minted/,'a different note is refused');
  const ok=graduate(f=>'~/'+relative_(f.root,f.note));
  assert.equal(ok.run(),1,'the home-relative note of this run is accepted');
  const f=ok.f, relative='~/'+relative_(f.root,f.note);
  const brief=renderBrief({ agent:'claude', topic:'Einstein', sha:'abc', note:f.note, ops:OPS, main:'/project', backlog:{cli:'ops/backlog_cli.mjs',dir:'backlog'}, backlogWt:{worktree:'/trees/mint',branch:'chore/mint-brainstorm-einstein',dir:'/trees/mint/backlog'}, einstein:{run:RUN,open:['P1']}, home:f.root });
  assert.ok(brief.includes(`note: ${JSON.stringify(relative)}`), 'the brief asks for the home-relative note');
  assert.ok(!brief.includes(`note: ${JSON.stringify(f.note)}`), 'and never the absolute one');
});

test('host refuses a fabricated graduation, foreign origin and an unregistered backlog path without publishing partial verdicts', t => {
  const f=fixture(t); requireFeature(qualify,'prepareQualification');
  assert.throws(() => prepare({main:f.main,ideas:f.ideas,state:f.state,run:RUN,note:f.note,worktree:f.main,session:THREAD}),/locked|worktree/);
  const receipt=prepare({main:f.main,ideas:f.ideas,state:f.state,run:RUN,note:f.note,worktree:f.bwt.worktree,session:THREAD});
  const task=create({root:f.bwt.worktree,dir:f.bwt.dir,rel:'backlog'}, {title:'Foreign task',origin:{by:'operator'}});
  writeProposals(f,[problem('P1','verification-gaps',{verdict:`graduated: ${task.id}`}),problem('P2','toil',{verdict:'parked: later'}),problem('P3')]);
  assert.throws(() => qualify.finishQualification({main:f.main,ideas:f.ideas,state:f.state,receipt}),/origin|minted/);
  assert.ok(!existsSync(join(f.state,'qualified.json'))); assert.ok(!existsSync(join(f.state,'verdicts.json')));
});

test('an investigator verdict present before qualification stays open until the operator changes it', t => {
  const f=fixture(t); requireFeature(qualify,'prepareQualification');
  writeProposals(f,[problem('P1','toil',{verdict:'rejected: investigator says so'})]);
  const receipt=prepare({main:f.main,ideas:f.ideas,state:f.state,run:RUN,note:f.note,worktree:f.bwt.worktree,session:THREAD});
  qualify.finishQualification({main:f.main,ideas:f.ideas,state:f.state,receipt});
  assert.equal(countOpenProposals(f.pool,f.state),1);
});

const NO_ZSH = spawnSync('sh',['-c','command -v zsh']).status !== 0;
const plain = s => s.replace(/\x1b\[[0-9;]*m/g,'');
test('EINSTEIN row and cache wiring remain in WORK with section shortcuts', () => {
  const r=spawnSync('sh',[join(OPS,'ops_view.sh'),'rows','0','0','off','0'],{encoding:'utf8'});
  const rows=plain(r.stdout).trim().split('\n');
  assert.ok(rows.some(row=>row.startsWith('__einstein__\t  🔬  ')));
  assert.ok(rows.findIndex(row => row.startsWith('__einstein__\t')) < rows.findIndex(row => row.startsWith('__sep_maintain__\t')));
  const menu=readFileSync(join(OPS,'ops_menu.zsh'),'utf8');
  assert.match(menu,/__einstein__\).*_ops_einstein/);
  assert.match(menu,/node "\$OPS_DIR\/einstein_view\.mjs" preview --main/);
  assert.match(menu,/_ops_einstein_watch "\$_OPS_CACHE"/,'the EINSTEIN pane and row have their own watch');
});
test('zsh Run now forwards an optional lens to the existing runner', {skip:NO_ZSH}, t => {
  const f=fixture(t), calls=join(f.root,'run-args');
  mkdirSync(join(f.root,'orbit','bin'),{recursive:true});
  writeFileSync(join(f.root,'orbit','bin','orbit'),`#!/bin/sh\nprintf '%s\\n' "$@" >> '${calls}'\n`); chmodSync(join(f.root,'orbit','bin','orbit'),0o755);
  const source=join(OPS,'einstein.zsh'); assert.ok(existsSync(source),'Einstein shell actions exist');
  const r=spawnExited('zsh',['-f','-c',`source "$OPS_DIR/einstein.zsh"; _ops_einstein_run; _ops_einstein_run verification-gaps`],{env:{...f.env,OPS_DIR:OPS,ORBIT_HOME:join(f.root,'orbit'),ORBIT_MAIN:f.main},encoding:'utf8'});
  assert.equal(r.status,0,r.stderr); assert.equal(readFileSync(calls,'utf8'),'einstein\nrun\neinstein\nrun\n--lens\nverification-gaps\n');
});
test('zsh Qualify opens the chosen proposal note in a sandboxed seedling and reuses its locked backlog worktree', {skip:NO_ZSH}, t => {
  const f=fixture(t), opened=join(f.root,'opened');
  writeSeedlingHeader({note:f.note,ideas:f.ideas,main:f.main,topic:'Einstein',provider:'claude',session:THREAD,launch:THREAD,backlogWt:f.bwt.worktree});
  const source=join(OPS,'einstein.zsh'); assert.ok(existsSync(source),'Einstein shell actions exist');
  const r=spawnExited('zsh',['-f','-c',`source "$OPS_DIR/einstein.zsh"
_bs_refresh() { print -r -- "$ORBIT_MAIN"; }
_bs_model() { print opus; }
ops_fzf() { cat >/dev/null; print -r -- $'claude\\tx'; }
ops_result() { :; }
_agent_tab() { print -r -- "$2" > "$OPENED"; print -r -- "$4" >> "$OPENED"; }
_ops_einstein_qualify '${RUN}'`],{env:{...f.env,OPS_DIR:OPS,ORBIT_MAIN:f.main,ORBIT_WT:join(f.root,'trees'),ORBIT_BASE:'staging',OPENED:opened},encoding:'utf8'});
  assert.equal(r.status,0,r.stderr); const command=readFileSync(opened,'utf8');
  assert.ok(command.includes(f.note)); assert.ok(command.includes(f.bwt.worktree)); assert.match(command,/--strict-mcp-config/);
  assert.match(command,/einstein_qualify\.mjs/); assert.match(command,/one open proposal at a time/);
  assert.equal(parseProposals(readFileSync(f.note,'utf8')).run,RUN);
  assert.equal(readdirSync(join(f.state,'qualifications')).length,1);
  // Both host steps follow the agent, even on failure, and neither replaces its exit status.
  const order=join(f.root,'host-order');
  const executed=spawnExited('zsh',['-f','-c',`
claude() { print agent >> "$HOST_ORDER"; return 23; }
node() { print -r -- "$1" >> "$HOST_ORDER"; return 7; }
eval "$SEEDLING_COMMAND"`], {env:{...f.env,HOST_ORDER:order,SEEDLING_COMMAND:command.split('\n').slice(1).join('\n')},encoding:'utf8'});
  assert.equal(executed.status,23,executed.stderr);
  assert.deepEqual(readFileSync(order,'utf8').trim().split('\n'),['agent',join(OPS,'einstein_qualify.mjs'),join(OPS,'seedling_land.mjs')]);
});

test('each graduated proposal requires its own minted task across qualification sessions', t => {
  const f=fixture(t), b={root:f.bwt.worktree,dir:f.bwt.dir,rel:'backlog'};
  const task=create(b,{title:'Research first proposal',type:'RS',origin:{by:'agent',via:'einstein',note:f.note,run:RUN}});
  const first=prepare({main:f.main,ideas:f.ideas,state:f.state,run:RUN,note:f.note,worktree:f.bwt.worktree,session:THREAD});
  writeProposals(f,[problem('P1','verification-gaps',{verdict:`graduated: ${task.id}`}),problem('P2','toil'),problem('P3')]);
  qualify.finishQualification({main:f.main,ideas:f.ideas,state:f.state,receipt:first});
  const second=prepare({main:f.main,ideas:f.ideas,state:f.state,run:RUN,note:f.note,worktree:f.bwt.worktree,session:'22222222-2222-4222-8222-222222222222'});
  writeProposals(f,[problem('P1','verification-gaps',{verdict:`graduated: ${task.id}`}),problem('P2','toil',{verdict:`graduated: ${task.id}`}),problem('P3')]);
  assert.throws(()=>qualify.finishQualification({main:f.main,ideas:f.ideas,state:f.state,receipt:second}),/same task|another proposal/);
  assert.equal(JSON.parse(readFileSync(join(f.state,'qualified.json'),'utf8')).length,1);
});

test('completed receipts never import later edits on replay', t => {
  const f=fixture(t);
  const receipt=prepare({main:f.main,ideas:f.ideas,state:f.state,run:RUN,note:f.note,worktree:f.bwt.worktree,session:THREAD});
  writeProposals(f,[problem('P1','verification-gaps',{verdict:'parked: later'}),problem('P2','toil'),problem('P3')]);
  assert.equal(qualify.finishQualification({main:f.main,ideas:f.ideas,state:f.state,receipt}),1);
  writeProposals(f,[problem('P1','verification-gaps',{verdict:'parked: later'}),problem('P2','toil',{verdict:'rejected: later edit'}),problem('P3')]);
  assert.equal(qualify.finishQualification({main:f.main,ideas:f.ideas,state:f.state,receipt}),1);
  assert.equal(countOpenProposals(f.pool,f.state),2);
});

test('a new qualification launch can reaffirm an interrupted graduation with its original task id', t => {
  const f=fixture(t), b={root:f.bwt.worktree,dir:f.bwt.dir,rel:'backlog'};
  const old=prepare({main:f.main,ideas:f.ideas,state:f.state,run:RUN,note:f.note,worktree:f.bwt.worktree,session:THREAD});
  const task=create(b,{title:'Original research task',type:'RS',origin:{by:'agent',via:'einstein',note:f.note,run:RUN}});
  writeProposals(f,[problem('P1','verification-gaps',{verdict:`graduated: ${task.id}`}),problem('P2','toil'),problem('P3')]);
  const receipt=prepare({main:f.main,ideas:f.ideas,state:f.state,run:RUN,note:f.note,worktree:f.bwt.worktree,session:'22222222-2222-4222-8222-222222222222'});
  writeProposals(f,[problem('P1','verification-gaps',{verdict:`graduated: ${task.id}`,qualification:receipt}),problem('P2','toil'),problem('P3')]);
  assert.equal(qualify.finishQualification({main:f.main,ideas:f.ideas,state:f.state,receipt}),1);
  assert.equal(countOpenProposals(f.pool,f.state),2);
});

test('an unsealed old receipt cannot import a newer launch, while a sealed failed receipt retries its captured verdict', t => {
  const f=fixture(t), options={main:f.main,ideas:f.ideas,state:f.state,run:RUN,note:f.note,worktree:f.bwt.worktree};
  const old=prepare({...options,session:THREAD});
  const missing='RS-000000000001';
  writeProposals(f,[problem('P1','verification-gaps',{verdict:`graduated: ${missing}`}),problem('P2','toil'),problem('P3')]);
  assert.throws(()=>qualify.finishQualification({...options,receipt:old}),/minted/);
  const next=prepare({...options,session:'22222222-2222-4222-8222-222222222222'});
  const task=create({root:f.bwt.worktree,dir:f.bwt.dir,rel:'backlog'},{title:'Captured task',type:'RS',origin:{by:'agent',via:'einstein',note:f.note,run:RUN}});
  const taskFile=join(f.bwt.worktree,task.file);
  writeFileSync(taskFile,readFileSync(taskFile,'utf8').replace(task.id,missing));
  writeProposals(f,[problem('P1','verification-gaps',{verdict:`graduated: ${missing}`}),problem('P2','toil',{verdict:'rejected: later unrelated edit'}),problem('P3')]);
  assert.equal(qualify.finishQualification({...options,receipt:old}),1);
  assert.equal(countOpenProposals(f.pool,f.state),2);
  const third=prepare({...options,session:'33333333-3333-4333-8333-333333333333'});
  assert.throws(()=>qualify.finishQualification({...options,receipt:next}),/another launch/);
  // A completed receipt survives the operator landing/removing its mint tree.
  f.git('-C',f.main,'worktree','unlock',f.bwt.worktree);
  f.git('-C',f.main,'worktree','remove','--force',f.bwt.worktree);
  assert.equal(qualify.finishQualification({...options,receipt:old}),1);
});

test('EINSTEIN pane loader has its readable destination name', t => {
  const cache=mkdtempSync(join(tmpdir(),'einstein-loader-'));
  t.after(()=>rmSync(cache,{recursive:true,force:true}));
  const r=spawnExited('sh',[join(OPS,'ops_view.sh'),'pane',cache,'__einstein__'],{encoding:'utf8'});
  assert.equal(r.status,0,r.stderr); assert.match(plain(r.stdout),/building the EINSTEIN preview/);
});

test('worktree validation failures seal the exit snapshot before reporting the refusal', t => {
  const f=fixture(t), options={main:f.main,ideas:f.ideas,state:f.state,run:RUN,note:f.note,worktree:f.bwt.worktree};
  const receipt=prepare({...options,session:THREAD});
  writeProposals(f,[problem('P1','verification-gaps',{verdict:'parked: wait for evidence'}),problem('P2','toil'),problem('P3')]);
  f.git('-C',f.main,'worktree','unlock',f.bwt.worktree);
  assert.throws(()=>qualify.finishQualification({...options,receipt}),/locked/);
  writeProposals(f,[problem('P1','verification-gaps',{verdict:'parked: wait for evidence'}),problem('P2','toil',{verdict:'rejected: later edit'}),problem('P3')]);
  f.git('-C',f.main,'worktree','lock','--reason','orbit:brainstorm=fixture',f.bwt.worktree);
  assert.equal(qualify.finishQualification({...options,receipt}),1);
  assert.equal(countOpenProposals(f.pool,f.state),2);
});

test('a malformed exit note is sealed and cannot approve later corrected edits on receipt retry', t => {
  const f=fixture(t), options={main:f.main,ideas:f.ideas,state:f.state,run:RUN,note:f.note,worktree:f.bwt.worktree};
  const receipt=prepare({...options,session:THREAD});
  writeProposals(f,[problem('P1','verification-gaps',{verdict:'parked: first verdict'}),problem('P2','toil'),problem('P3')]);
  writeFileSync(f.note,readFileSync(f.note,'utf8').replace('## Problems','## Malformed'));
  assert.throws(()=>qualify.finishQualification({...options,receipt}),/Problems/);
  writeProposals(f,[problem('P1','verification-gaps',{verdict:'parked: first verdict'}),problem('P2','toil',{verdict:'rejected: later edit'}),problem('P3')]);
  assert.throws(()=>qualify.finishQualification({...options,receipt}),/Problems/);
  assert.ok(!existsSync(join(f.state,'verdicts.json')));
});

// ── The Einstein page: live band, status, proposals in detail, and the row ──
const strip = s => s.replace(/\x1b\[[0-9;]*m/g, '');
const local = iso => { const d = new Date(iso), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const NOW = Date.parse('2026-10-15T12:00:00Z');
const LIVE = { id: '2026-10-15-signal-scan-cccccccc', pid: 1, started: '2026-10-15T11:47:56Z', provider: 'claude', lenses: [], runDir: '/ideas/einstein/2026-10-15-signal-scan-cccccccc', phase: 'investigating', caps: { budgetUsd: 5, agentMinutes: null }, notes: ['SHORTLIST.md', 'SHORTLIST.socrates-codex.md'], stale: false };
const base = () => ({ runs: [{ id: RUN, started: '2026-10-13T10:00:00Z', lenses: ['toil'], outcome: 'proposals', proposals: 3, cost_usd: 1.5 }], pool: [{ run: RUN, note: '/n', problems: [problem('P1', 'verification-gaps', { rank: 1, impact: 'every unit pays a retry', confidence: 'high, direct' }), problem('P2', 'toil', { rank: 2 })] }], qualified: [], verdicts: [], live: null, schedule: { cadence: 'daily' }, maxOpenProposals: 10 });

test('the page shows a live run first: phase, provider, lens, elapsed against its cap, and the notes so far', () => {
  const v = view.buildEinsteinView({ ...base(), live: LIVE });
  const pane = strip(view.previewText(v, { now: NOW, width: 72 }));
  for (const text of ['LIVE', 'investigating', 'claude', 'signal scan', '12m 4s', 'cap $5', 'SHORTLIST.md', 'SHORTLIST.socrates-codex.md', 'Stop']) assert.ok(pane.includes(text), text);
  assert.ok(pane.indexOf('LIVE') < pane.indexOf('Last run'), 'the live band leads');
  const animated = view.previewText(v, { now: NOW, width: 72, animate: true });
  assert.ok(animated.includes('{{spin}}') && animated.includes('{{elapsed}}'), 'the menu pane carries tokens its tick redraws');
  assert.ok(!animated.includes('12m 4s'));
  assert.equal(view.rowText(v, { now: NOW }), 'live\tEINSTEIN · live 12m · investigating');
});

test('the page shows status, schedule, pool backpressure and proposals with rank, impact and confidence', () => {
  const v = view.buildEinsteinView(base());
  const pane = strip(view.previewText(v, { now: NOW, width: 72 }));
  for (const text of ['Not running', `Last run   ${local('2026-10-13T10:00:00Z')}`, 'toil', '3 proposals', '$1.50', 'Schedule   daily', 'Pool       2 open of 10',
    '#1', 'every unit pays a retry', 'high, direct', 'Problem P2', 'Run now', 'Qualify']) assert.ok(pane.includes(text), text);
  for (const line of pane.split('\n')) assert.ok([...line].length <= 72, `fits the width: ${line}`);
  assert.equal(view.rowText(v, { now: NOW }), 'idle\tEINSTEIN · 2 open proposals');
  const off = view.buildEinsteinView({ ...base(), schedule: null, pool: [] });
  assert.match(strip(view.previewText(off, { now: NOW })), /Schedule\s+off/);
  assert.equal(view.rowText(off, { now: NOW }), 'idle\tEINSTEIN: run now and qualify proposals');
  const full = view.buildEinsteinView({ ...base(), maxOpenProposals: 2 });
  assert.match(strip(view.previewText(full, { now: NOW })), /2 open of 2 · scheduled runs pause/);
});

test('a live file whose runner is gone reads as stale and says how to clear it', () => {
  const v = view.buildEinsteinView({ ...base(), live: { ...LIVE, stale: true } });
  const pane = strip(view.previewText(v, { now: NOW, width: 80 }));
  assert.match(pane, /stale/i); assert.match(pane, /live\.lock/); assert.doesNotMatch(pane, /LIVE ·/);
  assert.equal(view.rowText(v, { now: NOW }), 'idle\tEINSTEIN · stale live run: inspect');
});

test('the menu row, pane tokens and tick follow a live Einstein run', t => {
  const cache = mkdtempSync(join(tmpdir(), 'einstein-anim-')); t.after(() => rmSync(cache, { recursive: true, force: true }));
  writeFileSync(join(cache, 'einstein.row'), 'live\tEINSTEIN · live 3m · investigating\n');
  const rows = plain(spawnSync('sh', [join(OPS, 'ops_view.sh'), 'rows', '0', '0', 'off', '0', '', '', '', '', '', cache], { encoding: 'utf8' }).stdout);
  assert.match(rows, /^__einstein__\t.*EINSTEIN · live 3m · investigating/m);
  writeFileSync(join(cache, 'pane.__einstein__'), 'EINSTEIN  {{spin}} LIVE · {{elapsed}}\n');
  writeFileSync(join(cache, 'anim.__einstein__'), `${Math.floor(Date.now() / 1000) - 75}\n`);
  const pane = plain(spawnSync('sh', [join(OPS, 'ops_view.sh'), 'pane', cache, '__einstein__'], { encoding: 'utf8' }).stdout);
  assert.match(pane, /^EINSTEIN  [⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏] LIVE · 1m 1[5-9]s$/m); assert.doesNotMatch(pane, /\{\{/);
  const tick = spawnSync('sh', [join(OPS, 'ops_view.sh'), 'tick', cache, '__einstein__'], { encoding: 'utf8' }).stdout;
  assert.match(tick, /refresh-preview/, 'the focused live pane redraws on the tick');
  assert.equal(spawnSync('sh', [join(OPS, 'ops_view.sh'), 'tick', cache, '__pull__'], { encoding: 'utf8' }).stdout, '', 'other rows do not');
});

test('zsh Run now opens its own tab in Ghostty and refuses a second run while one is live', { skip: NO_ZSH }, t => {
  const f = fixture(t), opened = join(f.root, 'opened');
  const shell = body => spawnExited('zsh', ['-f', '-c', `source "$OPS_DIR/einstein.zsh"
_in_ghostty() { return 0; }
ops_result() { print -r -- "RESULT $*"; }
_agent_tab() { print -rl -- "$1" "$2" "$3" "$4" > "$OPENED"; }
${body}`], { env: { ...f.env, OPS_DIR: OPS, ORBIT_HOME: join(f.root, 'orbit'), ORBIT_MAIN: f.main, OPENED: opened }, encoding: 'utf8' });
  let r = shell('_ops_einstein_run verification-gaps');
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /RESULT .*new tab/);
  const [role, dir, title, cmd] = readFileSync(opened, 'utf8').split('\n');
  assert.equal(role, 'einstein'); assert.equal(dir, f.main); assert.match(title, /Einstein · verification-gaps/);
  assert.match(cmd, /bin\/orbit' einstein run --lens verification-gaps|bin\/orbit einstein run --lens verification-gaps/);
  rmSync(opened);
  // a process whose command line is the runner's, as `orbit einstein run` execs it
  const runner = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)', join(OPS, 'einstein.mjs'), 'run']); t.after(() => runner.kill('SIGKILL'));
  writeFileSync(join(f.state, 'live.json'), JSON.stringify({ ...LIVE, pid: runner.pid }));
  r = shell('_ops_einstein_run');
  assert.equal(r.status, 1); assert.match(r.stdout + r.stderr, /already live/); assert.ok(!existsSync(opened), 'no second tab');
});

test('the Einstein picker shows the page beside its actions and offers Stop only while a run is live (source)', () => {
  const src = readFileSync(join(OPS, 'einstein.zsh'), 'utf8'), body = src.match(/^_ops_einstein\(\) \{[\s\S]*?^\}/m)[0];
  assert.match(body, /--preview="node [^"]*einstein_view\.mjs preview --main/);
  assert.match(body, /every\(1\):refresh-preview/);
  assert.match(body, /stop\) _ops_run 'EINSTEIN Stop' _ops_einstein_stop/); assert.match(src, /einstein_view\.mjs" stop --main/);
  assert.match(body, /actions=\(stop 'Stop the live run'/, 'Stop replaces Run now only while live');
  const menu = readFileSync(join(OPS, 'ops_menu.zsh'), 'utf8');
  assert.match(menu, /_ops_einstein_watch "\$_OPS_CACHE"/, 'the menu keeps the row and pane current');
});


for (const [label, badMarkdown, reason] of [
  ['invalid YAML', () => '---\nrun: [broken\nlenses: [toil]\n---\n', /YAML|flow|sequence/i],
  ['incomplete records', run => markdown(run, [{ id: 'P1' }]), /incomplete problem/],
  ['metadata directory mismatch', () => markdown(RUN, [problem('P1')]), /another pool run/],
]) for (const badRun of ['000-invalid', 'zzz-invalid']) test(`mixed pool isolates ${label} (${badRun})`, t => {
  const f = fixture(t), note = f.put(badRun, []), content = badMarkdown(badRun);
  writeFileSync(note, content);
  const before = readFileSync(note, 'utf8');
  const snapshot = view.readEinsteinSnapshot({ main: f.main, env: f.env });
  assert.deepEqual(snapshot.pool.map(r => r.run), [RUN]);
  assert.equal(snapshot.pool[0].problems.length, 3);
  assert.equal(snapshot.invalidRuns.length, 1);
  assert.equal(snapshot.invalidRuns[0].run, badRun);
  assert.equal(snapshot.invalidRuns[0].note, note);
  assert.match(snapshot.invalidRuns[0].reason, reason);
  assert.equal(countOpenProposals(f.pool, f.state), 4);
  if (label !== 'metadata directory mismatch') assert.throws(() => parseProposals(content));
  assert.equal(readFileSync(note, 'utf8'), before);
});

const treeDigest = root => createHash('sha256').update(readdirSync(root, { recursive: true }).sort().map(n => {
  try { readdirSync(join(root, n)); return `${n}/`; } catch { return n + readFileSync(join(root, n)).toString('hex'); }
}).join('\n')).digest('hex');

test('mixed pool CLI preview and qualification rows retain evidence and host state', t => {
  const f = fixture(t), note = f.put(OTHER, []);
  writeFileSync(note, 'malformed');
  writeFileSync(join(f.state, 'qualified.json'), JSON.stringify([{ run: RUN, proposal: 'P1', task: 'T1' }]));
  writeFileSync(join(f.state, 'verdicts.json'), JSON.stringify([{ run: RUN, proposal: 'P2', verdict: 'parked', reason: 'later' }]));
  const before = treeDigest(f.root);
  const snapshot = view.readEinsteinSnapshot({ main: f.main, env: f.env });
  assert.equal(countOpenProposals(f.pool, f.state), 2);
  const built = view.buildEinsteinView(snapshot);
  assert.deepEqual(built.open.map(p => p.id), ['P3']);
  assert.match(view.runRows(built), new RegExp(`^${RUN}\\t`));
  for (const mode of ['preview', 'rows']) {
    const result = spawnExited(process.execPath, [join(OPS, 'einstein_view.mjs'), mode, '--main', f.main], { env: f.env, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, new RegExp(RUN));
    if (mode === 'preview') {
      assert.match(result.stdout, /INVALID/); assert.match(result.stdout, new RegExp(OTHER)); assert.match(result.stdout, /metadata/);
      assert.match(result.stdout, /Problem P3/);
    } else assert.doesNotMatch(result.stdout, new RegExp(OTHER));
  }
  assert.equal(treeDigest(f.root), before, 'reads preserve every note, path and host state file');
  const receipt = prepare({ main: f.main, ideas: f.ideas, state: f.state, run: RUN, note: f.note, worktree: f.bwt.worktree, session: THREAD });
  writeProposals(f, [problem('P1'), problem('P2', 'toil'), problem('P3', 'verification-gaps', { verdict: 'parked: later' })]);
  assert.equal(qualify.finishQualification({ main: f.main, ideas: f.ideas, state: f.state, receipt }), 1);
  assert.equal(countOpenProposals(f.pool, f.state), 1, 'healthy qualification succeeds while the invalid run remains');
  assert.equal(readFileSync(note, 'utf8'), 'malformed');
});

test('pure view distinguishes invalid runs from known proposals and lens observations, sanitizing their reasons', () => {
  const snapshot = { ...base(), maxOpenProposals: 4, invalidRuns: [
    { run: 'broken-a', note: '/a', reason: 'incomplete\x1b[31m\nrecord' },
    { run: 'broken-b', note: '/b', reason: 'bad metadata' },
  ] };
  const before = JSON.stringify(snapshot), built = view.buildEinsteinView(snapshot);
  assert.equal(built.open.length, 2);
  assert.equal(built.rates.length, 2);
  assert.ok(built.rates.every(r => r.graduated === 0 && r.parked === 0 && r.rejected === 0));
  const pane = plain(view.previewText(built, { width: 80 }));
  for (const text of ['INVALID', 'broken-a', 'broken-b', 'bad metadata', '2 open', '2 invalid runs', '4 items of 4']) assert.ok(pane.includes(text), text);
  assert.match(pane.replace(/\s+/g, ' '), /scheduled runs pause/);
  assert.doesNotMatch(pane, /\x1b|incomplete\nrecord/);
  assert.match(pane, /incomplete \[31m record/);
  assert.match(view.rowText(built), /2 open proposals.*2 INVALID runs/);
  assert.doesNotMatch(view.runRows(built), /broken-/);
  assert.equal(JSON.stringify(snapshot), before);
});

test('invalid notes count once despite host decisions and recover on the next read after repair', t => {
  const f = fixture(t), note = f.put(OTHER, []);
  f.put(RUN, [problem('P1'), problem('P2'), problem('P3'), problem('P4')]);
  writeFileSync(note, markdown(OTHER, [problem('P1', 'toil', { verdict: 'rejected: not host approved' })]).replace('## Scan', '## Missing'));
  writeFileSync(join(f.state, 'qualified.json'), JSON.stringify([{ run: RUN, proposal: 'P1', task: 'T1' }, { run: OTHER, proposal: 'P1', task: 'T2' }]));
  writeFileSync(join(f.state, 'verdicts.json'), JSON.stringify([{ run: RUN, proposal: 'P2', verdict: 'parked', reason: 'later' }, { run: RUN, proposal: 'P3', verdict: 'rejected', reason: 'duplicate' }]));
  mkdirSync(join(f.pool, 'interrupted'));
  assert.equal(countOpenProposals(f.pool, f.state), 2, 'one healthy open proposal and one invalid run');
  assert.throws(() => prepare({ main: f.main, ideas: f.ideas, state: f.state, run: OTHER, note, worktree: f.bwt.worktree, session: THREAD }), /Scan/);
  assert.ok(!existsSync(join(f.state, 'qualifications')), 'invalid note grants no qualification receipt');
  f.put(OTHER, [problem('P1'), problem('P2'), problem('P3')]);
  assert.equal(countOpenProposals(f.pool, f.state), 3, 'repair replaces the placeholder with two real open proposals');
  const snapshot = view.readEinsteinSnapshot({ main: f.main, env: f.env });
  assert.equal(snapshot.invalidRuns.length, 0);
  assert.equal(snapshot.pool.length, 2, 'missing notes stay ignored');
});

for (const [file, content, reason] of [
  ['qualified.json', '{broken', /JSON|property/i],
  ['qualified.json', '{}', /qualification state/],
  ['verdicts.json', '{broken', /JSON|property/i],
  ['verdicts.json', '[{"run":"bad","proposal":"P1","verdict":"graduated","reason":"wrong authority"}]', /verdict state/],
]) test(`mixed pool still refuses corrupt host ${file}: ${content}`, t => {
  const f = fixture(t), note = f.put(OTHER, []); writeFileSync(note, 'malformed');
  writeFileSync(join(f.state, file), content);
  assert.throws(() => view.readEinsteinSnapshot({ main: f.main, env: f.env }), reason);
  assert.throws(() => countOpenProposals(f.pool, f.state), reason);
});

test('mixed pool still reports corrupt run ledger and filesystem read errors', t => {
  const f = fixture(t), note = f.put(OTHER, []); writeFileSync(note, 'malformed');
  writeFileSync(join(f.state, 'runs.jsonl'), '{broken\n');
  assert.throws(() => view.readEinsteinSnapshot({ main: f.main, env: f.env }), /JSON|property/i);
  rmSync(join(f.state, 'runs.jsonl')); rmSync(note); mkdirSync(note);
  assert.throws(() => view.readEinsteinSnapshot({ main: f.main, env: f.env }), /EISDIR|directory/i);
  assert.throws(() => countOpenProposals(f.pool, f.state), /EISDIR|directory/i);
});
