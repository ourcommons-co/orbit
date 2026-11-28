import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { createRequire } from 'node:module';
import { makeProject } from './helpers/project.mjs';
import { fixtureActivation } from './helpers/practical-router.mjs';
import { POLICY_VERSION } from '../lib/router/profiles.mjs';

const ops = fileURLToPath(new URL('../ops/', import.meta.url));
for (const reviewer of ['codex', 'claude']) {
  test(`Socrates and the legacy alias run the same single read-only ${reviewer} critique`, t => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'socrates-')));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const ideas = join(root, 'ideas'), bin = join(root, 'bin'), context = join(root, 'repo'), log = join(root, 'calls');
    for (const dir of [ideas, bin, context]) mkdirSync(dir);
    const file = join(ideas, 'saved.md'); writeFileSync(file, '# Saved idea\n');
    writeFileSync(join(bin, reviewer), `#!${process.execPath}
const fs = require('fs'), args = process.argv.slice(2);
if (args.includes('mcp')) { console.log('[]'); process.exit(0); }
fs.appendFileSync(process.env.LOG, JSON.stringify({ args, input: fs.readFileSync(0, 'utf8'), cwd: process.cwd(), role: process.env.ORBIT_SESSION_ROLE ?? null }) + '\\n');
console.log(JSON.stringify(${reviewer === 'codex' ? "{ type: 'item.completed', item: { type: 'agent_message', text: 'A concrete critique.' } }" : "{ subtype: 'success', result: 'A concrete critique.' }"}));
`);
    chmodSync(join(bin, reviewer), 0o755);
    const env = { PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, HOME: root, CODEX_HOME: root, // path-allow: git inspects the scratch context with fixture reviewer executables
      ORBIT_IDEAS: ideas, ORBIT_SESSION_ROLE: 'scoping', LOG: log };
    const output = join(ideas, `saved.socrates-${reviewer}.md`);
    for (const entry of ['socrates.mjs', 'review_once.mjs']) {
      const result = spawnExited(process.execPath, [join(ops, entry), '--reviewer', reviewer, '--file', file, '--context', context], { env, encoding: 'utf8' });
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout.trim(), output);
      assert.ok(readFileSync(output, 'utf8').startsWith(`# Socrates (${reviewer}) on saved.md\n`));
      assert.match(readFileSync(output, 'utf8'), /A concrete critique/);
    }
    const calls = readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse);
    assert.equal(calls.length, 2, 'one turn per invocation');
    assert.deepEqual(calls[0], calls[1], 'both commands use the same protocol and arguments');
    assert.equal(calls[0].role, null);
    assert.match(calls[0].input, /one-turn Socrates/);
    assert.match(calls[0].input, /Do not edit anything/);
    assert.equal(calls[0].cwd, context);
    const args = calls[0].args;
    if (reviewer === 'codex') {
      assert.ok(args.includes('--ephemeral'));
      assert.equal(args[args.indexOf('-s') + 1], 'read-only');
      assert.ok(args.includes('approval_policy="never"'));
    } else {
      assert.equal(args[args.indexOf('--tools') + 1], 'Read,Grep,Glob');
      assert.ok(args.includes('--strict-mcp-config'));
      assert.ok(args.includes('--no-session-persistence'));
    }
  });
}

for (const reviewer of ['codex','claude']) test(`rendered map profile lists and supplies an external corpus to ${reviewer}`,t=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'socrates-map-')));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const context=join(root,'repo'),corpus=join(root,'map'),bin=join(root,'bin'),ideas=join(root,'ideas');
  for(const dir of [context,bin,ideas])mkdirSync(dir);
  const env={PATH:`${bin}:${dirname(process.execPath)}:${process.env.PATH}`,HOME:root,CODEX_HOME:root,ORBIT_IDEAS:ideas,LOG:join(root,'calls')}; // path-allow: git inspects the scratch context with fixture reviewer executables
  assert.equal(spawnExited('git',['init','-q',context],{env}).status,0);hermeticGit(context);
  mkdirSync(join(context,'.orbit'));
  writeFileSync(join(context,'.orbit/config.json'),JSON.stringify({orbit:1,name:'fixture',branches:{base:'main',protected:['main']}}));
  cpSync(join(ops,'../templates/design-map'),corpus,{recursive:true});
  const profile=join(context,'.orbit/socrates/design');
  const render=spawnExited(process.execPath,[join(ops,'design_map.mjs'),'render','profile','--dir',corpus,'--out',profile],{env,encoding:'utf8'});
  assert.equal(render.status,0,render.stderr);
  const cli=(...args)=>spawnExited(process.execPath,[join(ops,'socrates.mjs'),...args,'--context',context],{env,encoding:'utf8'});
  const listing=cli('profiles','--json');assert.equal(listing.status,0,listing.stderr);
  const listed=JSON.parse(listing.stdout).find(p=>p.name==='design');
  assert.deepEqual(listed.parts,['practices','examples','corpus']);assert.match(listed.hash,/^[a-f0-9]{64}$/);
  writeFileSync(join(corpus,'intake.md'),'New reference material.');
  const changed=cli('profiles','--json');assert.equal(changed.status,0,changed.stderr);
  assert.equal(JSON.parse(changed.stdout).find(p=>p.name==='design').hash,listed.hash);
  writeFileSync(join(bin,reviewer),`#!${process.execPath}
const fs=require('fs'),args=process.argv.slice(2);
if(args.includes('mcp')) { console.log('[]');process.exit(0); }
fs.writeFileSync(process.env.LOG,JSON.stringify({args,input:fs.readFileSync(0,'utf8')}));
console.log(JSON.stringify(${reviewer==='claude'?"{subtype:'success',result:'Map-informed critique.'}":"{type:'item.completed',item:{type:'agent_message',text:'Map-informed critique.'}}"}));
`);
  chmodSync(join(bin,reviewer),0o755);
  const file=join(ideas,'proposal.md');writeFileSync(file,'# Proposed work');
  const review=cli('--reviewer',reviewer,'--file',file,'--profile','design');assert.equal(review.status,0,review.stderr);
  const call=JSON.parse(readFileSync(env.LOG,'utf8'));
  assert.equal(call.args[call.args.indexOf('--add-dir')+1],corpus);
  assert.ok(call.input.includes(`Reference documents are available read-only under ${corpus}.`));
  assert.ok(readFileSync(review.stdout.trim(),'utf8').includes(`SHA-256: ${listed.hash}`));
});

function routedReviewerFixture(t, { workerServer = '', failInventory = false } = {}) {
  const context = makeProject({ patch: c => ({ ...c, router: { mode: 'automatic', policy: POLICY_VERSION } }) });
  t.after(() => rmSync(context, { recursive: true, force: true }));
  const home = join(context, 'home');
  const { env, homes } = fixtureActivation(context, home);
  const operator = join(home, 'operator'); mkdirSync(operator);
  writeFileSync(join(operator, 'config.toml'), '[mcp_servers.design-map]\ncommand="operator-map"\n[mcp_servers.design-map.env]\nFIXTURE="value"\n');
  writeFileSync(join(homes.openai, 'config.toml'), workerServer);
  const log = join(home, 'calls');
  // Only the CLI is doubled: load the selected home, merge TOML overrides, and enforce Codex's transport rules.
  writeFileSync(join(home, 'bin/codex'), `#!${process.execPath}
const fs = require('fs'), path = require('path'), TOML = require(${JSON.stringify(createRequire(import.meta.url).resolve('@iarna/toml'))});
const args = process.argv.slice(2), home = process.env.CODEX_HOME;
fs.appendFileSync(process.env.LOG, JSON.stringify({ args, home }) + '\\n');
if (args.includes('--version')) { console.log('fixture'); process.exit(0); }
if (${failInventory} && args.includes('mcp')) { console.error('inventory unavailable'); process.exit(2); }
let config = TOML.parse(fs.readFileSync(path.join(home, 'config.toml'), 'utf8'));
function merge(a, b) {
  for (const [k, v] of Object.entries(b)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) merge(a[k] ??= {}, v);
    else a[k] = v;
  }
}
for (let i = 0; i < args.length; i++) if (args[i] === '-c') merge(config, TOML.parse(args[++i]));
const servers = Object.entries(config.mcp_servers ?? {}).map(([name, s]) => {
  if ((!s.command && !s.url) || (s.command && s.url)) {
    console.error('invalid transport in mcp_servers.' + name); process.exit(1);
  }
  return { name, enabled: s.enabled !== false, transport: s.command
    ? { type: 'stdio', command: s.command, args: s.args ?? [], env: s.env }
    : { type: 'streamable_http', url: s.url } };
});
if (args.includes('mcp')) console.log(JSON.stringify(servers));
else {
  fs.readFileSync(0, 'utf8');
  console.log(JSON.stringify({type:'turn.started'}));
  console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:'Routed critique.'}}));
}
`);
  chmodSync(join(home, 'bin/codex'), 0o755);
  const file = join(context, 'proposal.md'); writeFileSync(file, '# Proposed work');
  const result = spawnExited(process.execPath, [join(ops, 'socrates.mjs'), '--reviewer', 'codex', '--file', file, '--context', context],
    { env: { ...env, CODEX_HOME: operator, LOG: log }, encoding: 'utf8' });
  return { result, calls: readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse), operator, worker: homes.openai };
}

test('the codex reviewer MCP override keeps a valid transport', t => {
  const f = routedReviewerFixture(t);
  assert.equal(f.result.status, 0, f.result.stderr);
  const probes = f.calls.filter(c => c.args.includes('mcp'));
  const turn = f.calls.find(c => c.args[0] === 'exec');
  assert.equal(probes.length, 2, 'discover and validate in the launch home');
  assert.ok(probes.every(c => c.home === f.worker));
  assert.equal(turn.home, f.worker);
  assert.ok(!turn.args.includes('mcp_servers.design-map.enabled=false'), 'operator-only server must not create a transport-less entry in the worker home');
  assert.match(readFileSync(f.result.stdout.trim(), 'utf8'), /Routed critique/);
});

test('the routed codex reviewer preserves a URL transport when disabling its worker server', t => {
  const f = routedReviewerFixture(t, { workerServer: '[mcp_servers.remote]\nurl="https://example.com/mcp"\n' });
  assert.equal(f.result.status, 0, f.result.stderr);
  const turn = f.calls.find(c => c.args[0] === 'exec');
  assert.ok(turn.args.includes('mcp_servers.remote.enabled=false'));
  assert.ok(!turn.args.some(a => a.startsWith('mcp_servers.remote={command=')));
  assert.ok(f.calls.filter(c => c.args.includes('mcp')).every(c => c.home === turn.home));
});

test('the routed codex reviewer refuses a failed inventory before starting a turn', t => {
  const f = routedReviewerFixture(t, { failInventory: true });
  assert.equal(f.result.status, 1);
  assert.match(f.result.stderr, /inventory unavailable/);
  assert.ok(f.calls.filter(c => c.args.includes('mcp')).every(c => c.home === f.worker));
  assert.equal(f.calls.filter(c => c.args[0] === 'exec').length, 0);
});
