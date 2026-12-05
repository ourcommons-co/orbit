import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative as relative_ } from 'node:path';
import { stringify } from 'yaml';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { setTimeout as delay } from 'node:timers/promises';
import { landingPaths } from '../ops/seedling_land.mjs';
import { switchFile } from '../plugin/lib/autonomy.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { create, originErrors } from '../ops/backlog_cli.mjs';
import { parseProposals, countOpenProposals } from '../ops/einstein_pool.mjs';
import { renderBrief } from '../ops/brainstorm_brief.mjs';
import { launch, backlogWorktree } from '../ops/brainstorm.mjs';
import { readSeedling, writeSeedlingHeader, recordSeedlingSession } from '../ops/seedling.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { endGroups } from './helpers/owned-processes.mjs';

const OPS = join(import.meta.dirname, '..', 'ops');
const view = await import('../ops/einstein_view.mjs').catch(() => ({}));
const qualify = await import('../ops/einstein_qualify.mjs').catch(() => ({}));
const RUN = '2026-10-13-signal-scan-aaaaaaaa', OTHER = '2026-10-14-signal-scan-bbbbbbbb';
const THREAD = '11111111-1111-4111-8111-111111111111';
const problem = (id, lens = 'verification-gaps', extra = {}) => ({ id, title: `Problem ${id}`, lens, family: 'verification', statement: 'tests/check.mjs:12 is the evidence', hypothesis: 'input omitted', test_result: 'reproduced with fixture command', impact: 'one missing check', confidence: 'high, direct', rank: 1, solutions: [], verdict: 'solution unknown: investigate', ...extra });
const markdown = (run, problems) => `---\n${stringify({ run, lenses: ['verification-gaps', 'toil'], why: 'fixture coverage' })}---\n# Proposals\n\n## Scan\nFixture scan.\n\n## Problems\n${problems.length ? '```yaml\n' + stringify(problems) + '```\n' : 'No recommendations\n'}\n## Refutations\nNone.\n\n## Socrates\nReviewed once.\n`;
function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'ops-einstein-')));
  const cleanup = [];
  t.after(async () => {
    for (const finish of cleanup.reverse()) await finish();
    rmSync(root, { recursive: true, force: true });
  });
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
  return { root, main, ideas, state, env, pool, note, put, bwt, git, cleanup };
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
  assert.equal(readdirSync(join(f.state,'qualifications')).filter(p => p.endsWith('.json')).length,1);
  // Both host steps follow the agent, even on failure, and neither replaces its exit status.
  const order=join(f.root,'host-order');
  const executed=spawnExited('zsh',['-f','-c',`
claude() { print agent >> "$HOST_ORDER"; return 23; }
node() { print -r -- "$1" >> "$HOST_ORDER"; return 7; }
eval "$SEEDLING_COMMAND"`], {env:{...f.env,HOST_ORDER:order,SEEDLING_COMMAND:command.split('\n').slice(1).join('\n')},encoding:'utf8'});
  assert.equal(executed.status,23,executed.stderr);
  assert.deepEqual(readFileSync(order,'utf8').trim().split('\n'),['agent',join(OPS,'einstein_qualify.mjs'),join(OPS,'seedling_land.mjs')]);
});

// BF-MW3DJISP8OAW: Qualify cut and locked a backlog worktree, then returned when its tab did not open, leaving one
// locked worktree per attempt. The worktree this attempt cut goes; one a saved seedling named is never this attempt's.
test('zsh Qualify whose tab does not open removes the backlog worktree it cut, and keeps a saved one', {skip:NO_ZSH}, t => {
  const f=fixture(t);
  const run=() => spawnExited('zsh',['-f','-c',`source "$OPS_DIR/agents.zsh"
_bs_refresh() { print -r -- "$ORBIT_MAIN"; }
_bs_model() { print opus; }
ops_fzf() { cat >/dev/null; print -r -- $'claude\\tx'; }
ops_result() { :; }
_agent_tab() { return 1; }
_ops_einstein_qualify '${RUN}'`],{env:{...f.env,OPS_DIR:OPS,ORBIT_MAIN:f.main,ORBIT_WT:join(f.root,'trees'),ORBIT_BASE:'staging'},cwd:f.main,encoding:'utf8',timeout:60_000});
  const configFile=join(f.main,'.orbit','config.json');
  writeFileSync(configFile,JSON.stringify({...JSON.parse(readFileSync(configFile,'utf8')),paths:{ideas:f.ideas,worktrees:join(f.root,'trees')}},null,2));
  const trees=() => f.git('-C',f.main,'worktree','list','--porcelain').split('\n').filter(l => l.startsWith('worktree ')).map(l => l.slice(9)).filter(w => w.includes('chore-mint-brainstorm-'));
  const before=trees(); assert.deepEqual(before,[f.bwt.worktree],'the fixture\'s own worktree');
  let r=run(); assert.equal(r.status,1,r.stderr);
  assert.deepEqual(trees(),before,'the worktree this attempt cut is gone');
  assert.equal(f.git('-C',f.main,'branch','--list','chore/mint-brainstorm-einstein-*-2'),'','with its new branch');
  writeSeedlingHeader({note:f.note,ideas:f.ideas,main:f.main,topic:'Einstein',provider:'claude',session:THREAD,launch:THREAD,backlogWt:f.bwt.worktree});
  r=run(); assert.equal(r.status,1,r.stderr);
  assert.deepEqual(trees(),before,'a saved seedling\'s worktree stays');
  assert.match(f.git('-C',f.main,'worktree','list','--porcelain'),/locked/,'and stays locked');
});

// BF-MX4L09HFCRK0: Qualify failed two seconds after the qualifier was chosen, because the main checkout had been cloned
// again while its worktrees folder was kept, orphaning the brainstorm space. The real _bs_refresh runs here, no stub.
test('BF-MX4L09HFCRK0: zsh Qualify through the real _bs_refresh rebuilds an orphaned space after a re-clone; a foreign folder is refused with "move it aside and retry"', {skip:NO_ZSH}, t => {
  const f=fixture(t), opened=join(f.root,'opened'), origin=join(f.root,'origin.git');
  const run=(extra={}) => spawnExited('zsh',['-f','-c',`source "$OPS_DIR/agents.zsh"
_bs_model() { print opus; }
ops_fzf() { cat >/dev/null; print -r -- $'claude\\tx'; }
ops_result() { :; }
_agent_tab() { print -r -- "$2" > "$OPENED"; print -r -- "$4" >> "$OPENED"; }
_ops_einstein_qualify '${RUN}'`],{env:{...f.env,OPS_DIR:OPS,ORBIT_MAIN:f.main,ORBIT_BASE:'staging',OPENED:opened,...extra},cwd:f.main,encoding:'utf8',timeout:60_000});
  // agents.zsh loads the project's config, so it names the fixture's ideas and worktrees folders
  const configFile=join(f.main,'.orbit','config.json');
  writeFileSync(configFile,JSON.stringify({...JSON.parse(readFileSync(configFile,'utf8')),paths:{ideas:f.ideas,worktrees:join(f.root,'trees')}},null,2));
  const where=spawnExited('zsh',['-f','-c',`source "$OPS_DIR/agents.zsh"; print -r -- "$ORBIT_BRAINSTORM"`],{cwd:f.main,env:{...f.env,OPS_DIR:OPS,ORBIT_MAIN:f.main},encoding:'utf8'});
  assert.equal(where.status,0,where.stderr); const space=where.stdout.trim();
  assert.equal(space,join(f.root,'trees','brainstorm'),'the fixture\'s space, never a real one');
  const header=(backlogWt) => writeSeedlingHeader({note:f.note,ideas:f.ideas,main:f.main,topic:'Einstein',provider:'claude',session:THREAD,launch:THREAD,backlogWt});
  header(f.bwt.worktree);
  // the space as Qualify made it, with a stray file of a session's
  let r=run(); assert.equal(r.status,0,r.stderr); assert.equal(readFileSync(opened,'utf8').split('\n')[0],space);
  writeFileSync(join(space,'stray-idea.md'),'kept\n');
  // the re-clone: the main checkout's .git is replaced by a fresh clone of its origin; the worktrees folder stays
  const config=readFileSync(join(f.main,'.orbit','config.json'));
  rmSync(join(f.main,'.git'),{recursive:true,force:true});
  const fresh=join(f.root,'fresh'); f.git('clone','-q','--no-hardlinks','--no-checkout','-b','staging',origin,fresh); hermeticGit(fresh);
  renameSync(join(fresh,'.git'),join(f.main,'.git')); hermeticGit(f.main); f.git('-C',f.main,'reset','-q');
  writeFileSync(join(f.main,'.orbit','config.json'),config);
  rmSync(f.bwt.worktree,{recursive:true,force:true});   // its old backlog tree went with the old clone: cut a new one
  header(backlogWorktree({ main:f.main, root:join(f.root,'trees'), topic:`Einstein ${RUN}`, base:'staging', backlog:{ cli:'bin/backlog', dir:'backlog' } }).worktree);
  assert.ok(!f.git('-C',f.main,'worktree','list','--porcelain').includes(space),'the new clone knows no space');
  rmSync(opened);
  r=run();
  assert.equal(r.status,0,r.stderr+r.stdout);
  assert.doesNotMatch(r.stderr,/is not the brainstorm space/);
  assert.equal(readFileSync(opened,'utf8').split('\n')[0],space,'its tab opens in the rebuilt space');
  assert.match(f.git('-C',f.main,'worktree','list','--porcelain'),new RegExp(`worktree ${space}\\nHEAD [0-9a-f]+\\ndetached\\nlocked ops brainstorm space\\n`));
  const aside=readdirSync(dirname(space)).filter(n=>n.startsWith('brainstorm.orphaned-'));
  assert.equal(aside.length,1); assert.equal(readFileSync(join(dirname(space),aside[0],'stray-idea.md'),'utf8'),'kept\n');
  assert.match(r.stderr,/moved aside to /);
  // a folder that is no worktree at all is still refused, and the message names no menu entry
  f.git('-C',f.main,'worktree','unlock',space); f.git('-C',f.main,'worktree','remove','--force',space);
  mkdirSync(space); writeFileSync(join(space,'mine.txt'),'keep\n'); rmSync(opened);
  r=run();
  assert.equal(r.status,1);
  assert.match(r.stderr,/is not the brainstorm space .*; move it aside and retry/);
  assert.doesNotMatch(r.stderr,/open BRAINSTORM/);
  assert.ok(!existsSync(opened),'no tab opens'); assert.deepEqual(readdirSync(space),['mine.txt']);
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


async function qualificationUntil(predicate, description) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await delay(20);
  }
  assert.fail(`timed out: ${description}`);
}

// Run the generated command, including the real host import and landing. Only the model and GitHub
// are stand-ins. A git process boundary inside mintTree pauses the import without replacing its code.
async function qualificationTab(t, { yolo = true, invalid = null, hangup = true } = {}) {
  const f = fixture(t), bin = join(f.root, 'host-bin'); mkdirSync(bin);
  const env = { ...withoutOrbitEnv(f.env), ORBIT_STATE_DIR: dirname(f.state),
    XDG_CONFIG_HOME: join(f.root, 'config'), PATH: `${bin}:${f.env.PATH}` };
  const configFile = join(f.main, '.orbit/config.json');
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  config.yolo = { migrations: 'none' };
  writeFileSync(configFile, JSON.stringify(config));
  if (yolo) {
    const file = switchFile(env); mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ [f.main]: { since: '2026-11-30' } }));
  }
  const generated = spawnExited(process.execPath, [join(OPS, 'brainstorm.mjs'), 'command', 'claude',
    '--topic', 'Einstein', '--dir', f.main, '--main', f.main, '--wt', join(f.root, 'trees'),
    '--sha', f.git('-C', f.main, 'rev-parse', 'HEAD'), '--ideas', f.ideas, '--note', f.note,
    '--backlog-wt', f.bwt.worktree, '--einstein-run', RUN], { env, encoding: 'utf8' });
  assert.equal(generated.status, 0, generated.stderr);
  const command = generated.stdout.trimEnd().split('\n').slice(2).join('\n');
  const receipt = readSeedling({ note: f.note, ideas: f.ideas, main: f.main }).launch;
  const receiptFile = join(f.state, 'qualifications', `${receipt}.json`);
  const taskId = 'RS-123456789ABC';
  writeFileSync(join(f.bwt.dir, 'rs-123456789abc.md'), `---\n${stringify({ id: taskId, title: 'Research qualified input',
    status: 'TODO', owner: 'agent', stream: 'implement', points: 1, depends_on: [],
    origin: { by: 'agent', via: 'einstein', note: f.note, run: RUN } })}---\n\nA qualified research task.\n`);
  writeProposals(f, [problem('P1', 'verification-gaps', { verdict: `graduated: ${taskId}` }),
    problem('P2', 'toil', { verdict: 'parked: later' }), problem('P3', 'verification-gaps', { verdict: 'rejected: duplicate' })]);
  writeFileSync(join(f.bwt.dir, 'README.md'), 'Backlog with qualified proposals\n');
  if (invalid === 'malformed') writeFileSync(receiptFile, '{bad json');
  if (invalid === 'mismatched') {
    const saved = JSON.parse(readFileSync(receiptFile, 'utf8'));
    writeFileSync(receiptFile, JSON.stringify({ ...saved, main: join(f.root, 'another-project') }));
  }
  if (invalid === 'provenance') {
    const task = create({ root: f.bwt.worktree, dir: f.bwt.dir, rel: 'backlog' },
      { title: 'Unrelated research', type: 'RS', origin: { by: 'operator', via: 'seedling', note: f.note } });
    writeProposals(f, [problem('P1', 'verification-gaps', { verdict: `graduated: ${task.id}` })]);
  }
  const ready = join(f.root, 'import-ready'), release = join(f.root, 'import-release');
  const preload = join(f.root, 'import-boundary.cjs');
  // Set a marker only in the actual qualification process, never the command generator or landing.
  writeFileSync(preload, `if (process.argv[1]?.endsWith('/einstein_qualify.mjs') && !process.argv.includes('--detached')) {
    process.env.QUALIFICATION_PID = String(process.pid);
  }\n`);
  const realGit = spawnExited('sh', ['-c', 'command -v git'], { env: f.env, encoding: 'utf8' }).stdout.trim();
  writeFileSync(join(bin, 'git'), `#!/bin/sh
if [ -n "$QUALIFICATION_PID" ] && [ "$3" = worktree ]; then
  echo "$QUALIFICATION_PID" > "$IMPORT_READY.tmp"
  mv "$IMPORT_READY.tmp" "$IMPORT_READY"
  count=0; deadline=1500
  while [ ! -f "$IMPORT_RELEASE" ]; do
    [ "$count" -lt "$deadline" ] || exit 98
    count=$((count + 1)); sleep 0.02
  done
fi
exec '${realGit}' "$@"
`); chmodSync(join(bin, 'git'), 0o755);
  // Malformed receipts fail before Git. Pause the real Node process at its entry boundary instead.
  if (invalid === 'malformed' || invalid === 'mismatched') writeFileSync(preload, `const fs = require('node:fs');
if (process.argv[1]?.endsWith('/einstein_qualify.mjs') && !process.argv.includes('--detached')) {
  fs.writeFileSync(process.env.IMPORT_READY + '.tmp', String(process.pid));
  fs.renameSync(process.env.IMPORT_READY + '.tmp', process.env.IMPORT_READY);
  const deadline = Date.now() + 15000;
  while (!fs.existsSync(process.env.IMPORT_RELEASE)) {
    if (Date.now() > deadline) throw new Error('import boundary timed out');
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
  }
}\n`);
  const ghCalls = join(f.root, 'gh-calls');
  writeFileSync(join(bin, 'gh'), `#!${process.execPath}
const fs = require('node:fs'), args = process.argv.slice(2);
fs.appendFileSync(process.env.GH_CALLS, args.join(' ') + '\\n');
// A deliberate lookup refusal stops the real landing worker before any network contact.
console.error('fixture GitHub lookup refused'); process.exit(1);
`); chmodSync(join(bin, 'gh'), 0o755);
  const child = spawn('zsh', ['-f', '-c', `claude() { return 23; }; ${command}`], {
    cwd: f.main, detached: true, stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...env, NODE_OPTIONS: `--require=${preload}`, IMPORT_READY: ready, IMPORT_RELEASE: release, GH_CALLS: ghCalls },
  });
  let output = '', closed = false, answered = false;
  child.stdout.on('data', b => { output += b; }); child.stderr.on('data', b => { output += b; });
  child.on('error', e => { output += e.message; }); child.on('close', () => { closed = true; });
  child.stdin.on('error', () => {});
  let importPid;
  const statusFile = landingPaths(f.main, f.bwt.worktree, dirname(f.state)).status;
  const status = () => existsSync(statusFile) ? JSON.parse(readFileSync(statusFile, 'utf8')) : null; // safety-allow: landing journal publishes whole records by atomic rename
  f.cleanup.push(async () => {
    writeFileSync(release, 'release');
    await endGroups([child.pid, importPid, status()?.pid].filter(pid => Number.isSafeInteger(pid) && pid > 0));
  });
  await qualificationUntil(() => existsSync(ready), `import boundary: ${output}`);
  importPid = Number(readFileSync(ready, 'utf8'));
  if (hangup) {
    process.kill(-child.pid, 'SIGHUP');
    child.stdin.destroy(); child.stdout.destroy(); child.stderr.destroy();
  }
  writeFileSync(release, 'release');
  await qualificationUntil(() => {
    const record = status();
    if (!hangup && !answered && output.includes('[y/N]')) { answered = true; child.stdin.write('y\n'); }
    if (record && ['declined', 'failed', 'unchanged'].includes(record.state)) return true;
    return false;
  }, `host completion: ${output}`);
  if (!hangup) await qualificationUntil(() => closed, 'open-tab command exits');
  return { f, receipt, receiptFile, status: status(), ghCalls, child, output: () => output };
}

test('qualification import hangup: yolo keeps verdicts exactly once and starts backlog landing', { skip: NO_ZSH }, async t => {
  const r = await qualificationTab(t);
  assert.equal(JSON.parse(readFileSync(r.receiptFile, 'utf8')).completed, true, 'host receipt completes after group SIGHUP');
  const verdicts = JSON.parse(readFileSync(join(r.f.state, 'verdicts.json'), 'utf8'));
  assert.deepEqual(verdicts, [
    { run: RUN, proposal: 'P2', verdict: 'parked', reason: 'later' },
    { run: RUN, proposal: 'P3', verdict: 'rejected', reason: 'duplicate' },
  ]);
  assert.equal(qualify.finishQualification({ main: r.f.main, ideas: r.f.ideas, state: r.f.state, receipt: r.receipt }), 3);
  assert.deepEqual(JSON.parse(readFileSync(join(r.f.state, 'qualified.json'), 'utf8')),
    [{ run: RUN, proposal: 'P1', task: 'RS-123456789ABC' }]);
  assert.deepEqual(JSON.parse(readFileSync(join(r.f.state, 'verdicts.json'), 'utf8')), verdicts, 'replay records no duplicates');
  assert.equal(r.status.yolo, true);
  assert.equal(r.status.state, 'failed');
  assert.match(readFileSync(r.status.log, 'utf8'), /Seedling: landing 1 tasks/);
  assert.match(readFileSync(r.ghCalls, 'utf8'), /repo view/, 'landing reaches the GitHub process boundary');
  assert.match(readFileSync(r.receiptFile.replace(/\.json$/, '.log'), 'utf8'), /EINSTEIN: recorded 3 qualification verdicts/);
});

test('qualification import hangup: non-yolo records decline and keeps imported verdicts', { skip: NO_ZSH }, async t => {
  const r = await qualificationTab(t, { yolo: false });
  assert.equal(JSON.parse(readFileSync(r.receiptFile, 'utf8')).completed, true);
  assert.equal(JSON.parse(readFileSync(join(r.f.state, 'verdicts.json'), 'utf8')).length, 2);
  assert.equal(r.status?.state, 'declined');
  assert.match(readFileSync(r.status.log, 'utf8'), /landing declined/);
  assert.equal(existsSync(r.ghCalls), false);
  assert.match(r.f.git('-C', r.f.bwt.worktree, 'diff', '--', 'backlog/README.md'), /qualified proposals/);
});

test('qualification import hangup: malformed receipts, mismatches and invalid provenance still refuse', { skip: NO_ZSH }, async t => {
  for (const invalid of ['malformed', 'mismatched', 'provenance']) await t.test(invalid, async t => {
    const r = await qualificationTab(t, { yolo: false, invalid });
    assert.equal(existsSync(join(r.f.state, 'qualified.json')), false);
    assert.equal(existsSync(join(r.f.state, 'verdicts.json')), false);
    assert.equal(r.status?.state, 'declined', 'refusal still reaches the existing landing consent boundary');
    assert.match(readFileSync(r.receiptFile.replace(/\.json$/, '.log'), 'utf8'), /EINSTEIN qualification:/);
    assert.equal(existsSync(r.ghCalls), false);
  });
});


test('qualification import hangup: an open tab retains explicit consent and agent exit status', { skip: NO_ZSH }, async t => {
  const r = await qualificationTab(t, { yolo: false, hangup: false });
  assert.equal(r.child.exitCode, 23, r.output());
  assert.match(r.output(), /EINSTEIN: recorded 3 qualification verdicts/);
  assert.match(r.output(), /\[y\/N\]/);
  assert.equal(r.status.yolo, false);
  assert.equal(r.status.state, 'failed', 'explicit yes reaches the fixture GitHub refusal');
  assert.match(readFileSync(r.status.log, 'utf8'), /Seedling: landing 1 tasks/);
});
