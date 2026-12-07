import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate, resolveConfig } from '../plugin/lib/config.mjs';
import { CODEX_CONTRACT } from '../lib/router/launch.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { POLICY_STUB } from './helpers/codex-policy-stub.mjs';

const ops = fileURLToPath(new URL('../ops/', import.meta.url));
const profiles = await import('../ops/socrates_profile.mjs').catch(() => ({}));
const cleanEnv = () => hermeticEnv();
function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'socrates-profile-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const main = join(root, 'repo'), home = join(root, 'home'), bin = join(root, 'bin'), ideas = join(root, 'ideas');
  for (const dir of [main, home, bin, ideas]) mkdirSync(dir);
  const env = { ...cleanEnv(), HOME: home, CODEX_HOME: home, PATH: `${bin}:${process.env.PATH}`, ORBIT_IDEAS: ideas, LOG: join(root, 'calls') }; // path-allow: git inspects the scratch context with fixture reviewer executables
  assert.equal(spawnExited('git', ['init', '-q', main], { env }).status, 0); hermeticGit(main);
  const config = { orbit: 1, name: 'fixture', branches: { base: 'main', protected: ['main'] },
    brainstorm: { mcpServers: { notes: { command: 'notes-server', args: ['--read-only', '{main}'], deny: ['mcp__notes__write_note'] } } },
    socrates: { defaultProfile: 'careful' } };
  mkdirSync(join(main, '.orbit'));
  writeFileSync(join(main, '.orbit/config.json'), JSON.stringify(config));
  const dir = join(main, '.orbit/socrates/careful');
  const put = (path, text) => { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), text); };
  put('profile.json', JSON.stringify({ provider: 'claude', model: 'fixture-model', mcpServers: ['notes'], maxExampleChars: 80 }));
  put('practices.md', 'Check facts before proposing fixes.');
  put('examples/a.md', 'SOURCE: duplicate feature. CRITIQUE: cite the existing code.');
  put('examples/b.md', 'SOURCE: uncertain claim. CRITIQUE: ask for evidence.');
  put('corpus/reference.md', 'Reference material.');
  put('skills/skills/check/SKILL.md', 'Check evidence.');
  for (const reviewer of ['claude', 'codex']) {
    writeFileSync(join(bin, reviewer), `#!${process.execPath}
const fs = require('fs'), args = process.argv.slice(2);
if (args.includes('mcp')) { console.log(JSON.stringify([{name:'notes',enabled:true,transport:{command:'notes-server',args:['--read-only',process.cwd()]}}])); process.exit(0); }
${reviewer === 'codex' ? POLICY_STUB : ''}
fs.appendFileSync(process.env.LOG, JSON.stringify({reviewer:'${reviewer}',args,input:fs.readFileSync(0,'utf8')})+'\\n');
console.log(JSON.stringify(${reviewer === 'claude' ? "{subtype:'success',result:'Supported critique.'}" : "{type:'item.completed',item:{type:'agent_message',text:'Supported critique.'}}"}));
`);
    chmodSync(join(bin, reviewer), 0o755);
  }
  const file = join(ideas, 'note.md'); writeFileSync(file, '# Proposed work');
  const cli = (...args) => spawnExited(process.execPath, [join(ops, 'socrates.mjs'), ...args, '--context', main], { env, encoding: 'utf8' });
  return { root, main, config, dir, put, env, file, cli };
}

test('loadProfile loads all parts, bounds examples, and tolerates missing optional files', t => {
  assert.equal(typeof profiles.loadProfile, 'function', 'profile loader exists');
  const f = fixture(t), p = profiles.loadProfile({ main: f.main, config: f.config.socrates });
  assert.equal(p.name, 'careful'); assert.equal(p.provider, 'claude'); assert.equal(p.model, 'fixture-model');
  assert.equal(p.practices, 'Check facts before proposing fixes.');
  assert.equal(p.examples.length, 80); assert.match(p.examples, /duplicate feature/);
  assert.deepEqual(p.mcpServers, ['notes']);
  assert.deepEqual(p.parts, ['practices', 'examples', 'corpus', 'skills', 'mcpServers', 'model']);
  mkdirSync(join(f.main, '.orbit/socrates/partial'));
  const partial = profiles.loadProfile({ main: f.main, name: 'partial' });
  assert.equal(partial.practices, ''); assert.equal(partial.examples, '');
  assert.equal(partial.corpusDir, null); assert.equal(partial.skillsDir, null);
  assert.deepEqual(partial.parts, []);
  assert.throws(() => profiles.loadProfile({ main: f.main, name: 'missing' }), /no such profile/);
  assert.throws(() => profiles.loadProfile({ main: f.main, name: '../escape' }), /profile name/);
});

test('invalid profile metadata and linked files fail before launching a reviewer', t => {
  const f = fixture(t);
  for (const value of ['{broken', '[]', '{"provider":"local"}', '{"model":3}', '{"maxExampleChars":-1}', '{"mcpServers":["bad.name"]}', '{"unknown":true}']) {
    f.put('profile.json', value);
    const r = f.cli('--file', f.file, '--reviewer', 'claude');
    assert.equal(r.status, 64, value + ': ' + r.stderr); assert.match(r.stderr, /profile/);
    assert.ok(!existsSync(f.env.LOG));
  }
  f.put('profile.json', '{}');
  const outside = join(f.root, 'private.md'); writeFileSync(outside, 'secret');
  symlinkSync(outside, join(f.dir, 'corpus/linked.md'));
  assert.throws(() => profiles.loadProfile({ main: f.main, config: f.config.socrates }), /symlink/);
});

test('hash covers sorted paths and raw bytes, including unused profile files', t => {
  const f = fixture(t), load = () => profiles.loadProfile({ main: f.main, config: f.config.socrates });
  const first = load().hash; assert.match(first, /^[a-f0-9]{64}$/);
  assert.equal(load().hash, first);
  f.put('corpus/reference.md', 'Changed reference.'); assert.notEqual(load().hash, first);
  const second = load().hash; f.put('unused.bin', Buffer.from([0, 255])); assert.notEqual(load().hash, second);
  const third = load().hash; rmSync(join(f.dir, 'unused.bin')); f.put('renamed.bin', Buffer.from([0, 255])); assert.notEqual(load().hash, third);
  const a = join(f.main, '.orbit/socrates/order-a'), b = join(f.main, '.orbit/socrates/order-b'); mkdirSync(a); mkdirSync(b);
  for (const name of ['z.md','a.md']) writeFileSync(join(a,name), name);
  for (const name of ['a.md','z.md']) writeFileSync(join(b,name), name);
  assert.equal(profiles.loadProfile({main:f.main,name:'order-a'}).hash, profiles.loadProfile({main:f.main,name:'order-b'}).hash);
});

for (const reviewer of ['claude', 'codex']) test(`${reviewer} launches a complete profile with pinned read-only arguments and trace header`, t => {
  const f = fixture(t), r = f.cli('--file', f.file, '--reviewer', reviewer);
  assert.equal(r.status, 0, r.stderr);
  const call = JSON.parse(readFileSync(f.env.LOG, 'utf8').trim());
  const mcp = JSON.stringify({mcpServers:{notes:{command:'notes-server',args:['--read-only',f.main]}}});
  const common = ['--add-dir', join(f.dir, 'corpus')];
  if (reviewer === 'claude') {
    assert.deepEqual(call.args, ['-p','--output-format','json','--model','fixture-model','--setting-sources','','--strict-mcp-config',
      '--no-session-persistence','--no-chrome','--tools','Read,Grep,Glob,Skill',
      '--append-system-prompt-file',join(f.dir,'practices.md'), ...common, '--plugin-dir',join(f.dir,'skills'),'--settings','{"disableAllHooks":true}',
      '--mcp-config',mcp,'--allowedTools','mcp__notes__*', '--disallowedTools',
      'Edit,Write,NotebookEdit,EnterWorktree,ExitWorktree,CronCreate,CronDelete,RemoteTrigger,Workflow,mcp__notes__write_note']);
    assert.doesNotMatch(call.input, /Check facts before proposing fixes/);
  } else {
    // The review profile names the turn's own temporary folder (BF-MW3FI0Z4GTSO); no -s, which would replace it, and no
    // --add-dir, which would make the corpus writable beside it.
    const tmp = JSON.parse(call.args.find(a => a.startsWith('shell_environment_policy.set.TMPDIR=')).split('=')[1]);
    assert.match(basename(tmp), /^orbit-socrates-/);
    assert.deepEqual(call.args, ['exec','--json','--ephemeral','--skip-git-repo-check',
      '-c','default_permissions="orbit_review"','-c','permissions.orbit_review.extends=":read-only"','-c',`permissions.orbit_review.filesystem={${JSON.stringify(tmp)}="write"}`,
      '-c',`shell_environment_policy.set.TMPDIR=${JSON.stringify(tmp)}`,'-c',`shell_environment_policy.set.TMPPREFIX=${JSON.stringify(join(tmp, 'zsh'))}`,
      '-c','approval_policy="never"','-c','model_reasoning_effort="high"',
      ...['apps','multi_agent','computer_use','browser_use','browser_use_external','in_app_browser','in_app_local_automation'].flatMap(x=>['--disable',x]),
      '-c','agents.enabled=false','-c','features.multi_agent=false','-c','features.multi_agent_v2=false','-c','agents.max_threads=1',
      '-c',`mcp_servers.notes={command="notes-server",args=["--read-only",${JSON.stringify(f.main)}],enabled=true,disabled_tools=["write_note"]}`,
      '-C',f.main,'-m','fixture-model',...CODEX_CONTRACT]);
    assert.ok(!existsSync(tmp), 'and removes it after the turn');
    assert.match(call.input, /Check facts before proposing fixes/);
  }
  assert.match(call.input, /worked-examples/); assert.match(call.input, /duplicate feature/);
  assert.match(call.input, /Reference documents/); assert.match(call.input, /Do not edit anything/);
  const output = readFileSync(r.stdout.trim(),'utf8'), p = profiles.loadProfile({main:f.main,config:f.config.socrates});
  assert.match(output, /Profile: careful/); assert.ok(output.includes(`SHA-256: ${p.hash}`));
  assert.ok(output.includes(reviewer === 'codex' ? 'Skipped parts: skills' : 'Skipped parts: none'));
});

test('profile provider works without --reviewer; listings and private roots select the same profile', t => {
  const f = fixture(t); assert.equal(f.cli('--file',f.file).status,0);
  let r = f.cli('profiles','--json'); assert.equal(r.status,0,r.stderr);
  const listed = JSON.parse(r.stdout); assert.deepEqual(listed.map(p=>p.name),['careful','constructive','default']);
  assert.deepEqual(listed[0].parts,['practices','examples','corpus','skills','mcpServers','model']);
  r = f.cli('profiles'); assert.match(r.stdout,/careful\s+[a-f0-9]{64}/);
  const privateRoot = join(f.root,'private'); mkdirSync(privateRoot); mkdirSync(join(privateRoot,'quiet'));
  writeFileSync(join(privateRoot,'quiet','practices.md'),'Private method.');
  const p = profiles.loadProfile({main:f.main,config:{profilesDir:privateRoot,defaultProfile:'quiet'}});
  assert.equal(p.practices,'Private method.'); assert.equal(p.dir,join(privateRoot,'quiet'));
  const builtin = profiles.loadProfile({main:f.main}); assert.equal(builtin.name,'default');
  assert.match(builtin.practices,/Is the problem real/);
  const shippedConstructive = profiles.loadProfile({main:f.main,name:'constructive'});
  assert.equal(shippedConstructive.name,'constructive');
  assert.match(shippedConstructive.practices,/make this work better/i);
  assert.match(shippedConstructive.practices,/Do not hunt for faults/i);
  const overrideDir = join(f.main,'.orbit','socrates','constructive');
  mkdirSync(overrideDir,{recursive:true});
  writeFileSync(join(overrideDir,'practices.md'),'Project constructive practices.');
  const overridden = profiles.loadProfile({main:f.main,name:'constructive'});
  assert.equal(overridden.practices,'Project constructive practices.');
  assert.notEqual(overridden.hash,shippedConstructive.hash);
});

test('project config validates and resolves Socrates settings', () => {
  const base = {orbit:1,name:'fixture',branches:{base:'main',protected:['main']}};
  assert.deepEqual(validate({...base,socrates:{profilesDir:'~/private',defaultProfile:'careful'}}),[]);
  assert.deepEqual(resolveConfig({...base,socrates:{profilesDir:'~/private',defaultProfile:'careful'}},'/repo','/h').socrates,
    {profilesDir:'/h/private',defaultProfile:'careful',researchPanel:true,carbonFirst:true,specPanelGate:false});
  assert.deepEqual(validate({...base,socrates:{researchPanel:false}}), []);
  assert.equal(resolveConfig({...base,socrates:{researchPanel:false}},'/repo','/h').socrates.researchPanel, false);
  for (const socrates of [null, [], {profilesDir:5}, {defaultProfile:'../x'}, {unknown:true}, {researchPanel:'false'}]) assert.ok(validate({...base,socrates}).some(e=>e.startsWith('socrates')));
});

test('unknown servers and incomplete profile flags refuse without a model turn', t => {
  const f = fixture(t);
  f.put('profile.json','{"mcpServers":["unconfigured"]}');
  let r = f.cli('--reviewer','claude','--file',f.file);
  assert.equal(r.status,64); assert.match(r.stderr,/not in brainstorm.mcpServers/); assert.ok(!existsSync(f.env.LOG));
  f.put('profile.json','{}');
  r = spawnExited(process.execPath,[join(ops,'socrates.mjs'),'--context',f.main,'--reviewer','claude','--file',f.file,'--profile'],{env:f.env,encoding:'utf8'});
  assert.equal(r.status,64); assert.match(r.stderr,/--profile requires/); assert.ok(!existsSync(f.env.LOG));
});

test('a changed profile during review cannot produce a misleading trace header', t => {
  const f = fixture(t);
  const bin = join(f.root,'bin','claude');
  writeFileSync(bin,`#!${process.execPath}
const fs=require('fs'); fs.readFileSync(0,'utf8'); fs.appendFileSync(${JSON.stringify(join(f.dir,'practices.md'))},' changed');
console.log(JSON.stringify({subtype:'success',result:'Supported critique.'}));\n`);
  const r = f.cli('--reviewer','claude','--file',f.file);
  assert.equal(r.status,1); assert.match(r.stderr,/profile changed during review/);
  assert.ok(!existsSync(join(f.root,'ideas','note.socrates-claude.md')));
});

test('profile skills cannot load hooks or executable plugin integrations into a read-only reviewer', t => {
  const f = fixture(t);
  const unsafe = [
    ['skills/hooks/hooks.json','{"hooks":{"SessionStart":[]}}'],
    ['skills/.mcp.json','{"mcpServers":{}}'],
    ['skills/.claude-plugin/plugin.json','{"name":"fixture","hooks":"./hooks.json"}'],
    ['skills/skills/check/SKILL.md','---\nhooks:\n  Stop: []\n---\nCheck facts.'],
    ['skills/skills/check/SKILL.md','---\nallowed-tools: Bash\n---\nCheck facts.'],
  ];
  for (const [path,text] of unsafe) {
    f.put(path,text);
    const r = f.cli('--reviewer','claude','--file',f.file);
    assert.equal(r.status,64,path+': '+r.stderr); assert.match(r.stderr,/skills-only/);
    assert.ok(!existsSync(f.env.LOG));
    rmSync(join(f.dir,path));
  }
});

test('external corpus metadata validates paths and references contents without hashing them',t=>{
  const f=fixture(t),corpus=join(f.root,'external');mkdirSync(corpus);
  const load=()=>profiles.loadProfile({main:f.main,config:f.config.socrates});
  f.put('profile.json',JSON.stringify({corpusDir:corpus}));
  const first=load();assert.equal(first.corpusDir,corpus);assert.ok(first.parts.includes('corpus'));
  writeFileSync(join(corpus,'reference.md'),'First external reference.');assert.equal(load().hash,first.hash);
  writeFileSync(join(corpus,'reference.md'),'Changed external reference.');assert.equal(load().hash,first.hash);
  f.put('practices.md','Changed method.');assert.notEqual(load().hash,first.hash);
  const other=join(f.root,'other');mkdirSync(other);const previous=load().hash;
  f.put('profile.json',JSON.stringify({corpusDir:other}));assert.notEqual(load().hash,previous);
  for(const corpusDir of [null,4,[],{},'', 'relative/path','~someone/corpus',join(f.root,'missing'),f.file,'/bad\0path']) {
    f.put('profile.json',JSON.stringify({corpusDir}));
    const r=f.cli('--file',f.file,'--reviewer','claude');assert.equal(r.status,64,JSON.stringify(corpusDir)+': '+r.stderr);
    assert.match(r.stderr,/corpusDir/);assert.ok(!existsSync(f.env.LOG));
  }
});

test('home-relative external corpus paths resolve before listing and review',t=>{
  const f=fixture(t),corpus=join(f.env.HOME,'references');mkdirSync(corpus);
  f.put('profile.json',JSON.stringify({corpusDir:'~/references'}));
  const listing=f.cli('profiles','--json');assert.equal(listing.status,0,listing.stderr);
  assert.ok(JSON.parse(listing.stdout).find(p=>p.name==='careful').parts.includes('corpus'));
  const r=f.cli('--file',f.file,'--reviewer','claude');assert.equal(r.status,0,r.stderr);
  const call=JSON.parse(readFileSync(f.env.LOG,'utf8').trim());
  assert.equal(call.args[call.args.indexOf('--add-dir')+1],corpus);
  assert.ok(call.input.includes(`Reference documents are available read-only under ${corpus}.`));
});
