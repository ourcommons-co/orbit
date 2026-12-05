import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { createRequire } from 'node:module';
import { makeProject } from './helpers/project.mjs';
import { fixtureActivation } from './helpers/practical-router.mjs';
import { POLICY_VERSION } from '../lib/router/profiles.mjs';
import { activationFile } from '../lib/router/activation.mjs';
import { REVIEW_MODE } from '../lib/antigravity-adapter.mjs';
import { antigravitySeat, skippedParts } from '../ops/socrates.mjs';
import { createHandler } from '../ops/socrates_mcp.mjs';

const DEFAULT_PRACTICES = readFileSync(new URL('../templates/socrates/default/practices.md', import.meta.url), 'utf8');

const ops = fileURLToPath(new URL('../ops/', import.meta.url));
for (const reviewer of ['codex', 'claude']) {
  test(`Socrates runs a single read-only ${reviewer} critique`, t => {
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
    const result = spawnExited(process.execPath, [join(ops, 'socrates.mjs'), '--reviewer', reviewer, '--file', file, '--context', context], { env, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), output);
    assert.ok(readFileSync(output, 'utf8').startsWith(`# Socrates (${reviewer}) on saved.md\n`));
    assert.match(readFileSync(output, 'utf8'), /A concrete critique/);
    const calls = readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse);
    assert.equal(calls.length, 1, 'one turn per invocation');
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

// The antigravity reviewer (T-MX8FD4XGYYB6). Only agy is doubled: the stub answers --version, and for a turn records
// its argv, cwd and environment in the worker home's agy state (one of the few places the wall lets it write) and
// prints a stream-json run. A turn runs inside the real macOS sandbox-exec wall, so those tests run on macOS only.
const onMacOS = { skip: process.platform !== 'darwin' && 'the antigravity reviewer runs only inside macOS sandbox-exec' };
const AGY_STUB = `#!${process.execPath}
const fs = require('fs'), path = require('path');
const argv = process.argv.slice(2);
try { fs.appendFileSync(process.env.STUB_LOG, JSON.stringify(argv.slice(0, 1)) + '\\n'); } catch { /* inside the wall */ }
if (argv[0] === '--version') { console.log(process.env.STUB_AGY_VERSION || '1.5.24'); process.exit(0); }
const cwd = process.cwd();
const record = { argv, cwd, home: process.env.HOME, tmpdir: process.env.TMPDIR, copied: fs.existsSync(path.join(cwd, '.orbit', 'config.json')),
  git: fs.existsSync(path.join(cwd, '.git')), env: Object.keys(process.env).filter(k => /^(GH_|GITHUB_|GIT_|GEMINI_API_KEY$|GOOGLE_API_KEY$)/.test(k)).sort() };
fs.appendFileSync(path.join(process.env.HOME, '.gemini', 'antigravity-cli', 'stub-turns.jsonl'), JSON.stringify(record) + '\\n');
const id = 'c13f1ece-6947-486b-ba5d-60607d34b230';
for (const e of [
  { event: 'init', conversation_id: id, init: { model: 'gemini-4-carbon-high', cwd, permission_mode: process.env.STUB_PERMISSION_MODE || 'always-proceed' } },
  { event: 'result', result: { conversation_id: id, status: 'SUCCESS', response: 'A contained critique.', usage: { input_tokens: 100, output_tokens: 20, thinking_tokens: 5, cache_read_tokens: 0, total_tokens: 120 } } },
]) console.log(JSON.stringify(e));
`;

function antigravityFixture(t, { google = false, googleSub = true } = {}) {
  const context = makeProject({ patch: c => ({ ...c, router: { mode: 'automatic', policy: POLICY_VERSION } }) });
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'socrates-agy-')));
  t.after(() => { rmSync(context, { recursive: true, force: true }); rmSync(root, { recursive: true, force: true }); });
  const home = join(root, 'home'), ideas = join(root, 'ideas'), log = join(root, 'agy-calls');
  for (const dir of [home, ideas]) mkdirSync(dir);
  const { env, homes } = fixtureActivation(context, home, { google, googleSub });
  writeFileSync(join(home, 'bin', 'agy'), AGY_STUB, { mode: 0o755 });
  const file = join(ideas, 'saved.md'); writeFileSync(file, '# Saved idea\n');
  // A parent environment with the credentials and identity a reviewer must not receive.
  const base = { ...env, ORBIT_IDEAS: ideas, STUB_LOG: log, GH_TOKEN: 'github_pat_fixture', GIT_AUTHOR_NAME: 'Fixture Operator',
    GEMINI_API_KEY: env.GEMINI_API_KEY ?? 'fixture-only' };
  const cli = (args = [], extra = {}) => spawnExited(process.execPath, [join(ops, 'socrates.mjs'), '--reviewer', 'antigravity', '--file', file, '--context', context, ...args],
    { env: { ...base, ...extra }, encoding: 'utf8' });
  const turns = provider => { try { return readFileSync(join(homes[provider], '.gemini', 'antigravity-cli', 'stub-turns.jsonl'), 'utf8').trim().split('\n').map(JSON.parse); } catch { return []; } };
  const calls = () => { try { return readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse); } catch { return []; } };
  const status = () => execFileSync('git', ['status', '--porcelain'], { cwd: context, encoding: 'utf8' });
  return { context, home, homes, ideas, file, env: base, cli, turns, calls, status, output: join(ideas, 'saved.socrates-antigravity.md') };
}

test('Socrates runs a single contained antigravity critique on gemini-4-carbon-high', onMacOS, t => {
  const f = antigravityFixture(t);
  const result = f.cli();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), f.output);
  const critique = readFileSync(f.output, 'utf8');
  assert.ok(critique.startsWith('# Socrates (antigravity) on saved.md\n'), critique);
  assert.match(critique, /^Profile: default\. SHA-256: [0-9a-f]{64}\. Skipped parts: none\.$/m);
  assert.match(critique, /^Antigravity: gemini-4-carbon-high, profile carbon-sub-high, agy 1\.5\.24, permission mode always-proceed, inside \/usr\/bin\/sandbox-exec over a scratch copy/m);
  assert.match(critique, /^Denied actions: none\.$/m);
  assert.match(critique, /A contained critique\./);
  const turns = f.turns('google-sub');
  assert.equal(turns.length, 1, 'one turn per invocation');
  const [turn] = turns;
  assert.deepEqual([turn.argv[0], ...turn.argv.slice(2)],
    ['-p', '--output-format', 'stream-json', '--model', 'gemini-4-carbon-high', '--effort', 'high', ...REVIEW_MODE.flags]);
  const prompt = turn.argv[1];
  assert.match(prompt, /one-turn Socrates/);
  assert.ok(prompt.includes(`The repository at ${turn.cwd} is a read-only checkout`), 'the prompt names the scratch copy');
  assert.ok(prompt.includes(DEFAULT_PRACTICES.trim().split('\n')[0]), 'the default practices travel in the prompt');
  assert.equal(turn.home, f.homes['google-sub']);
  assert.ok(!turn.cwd.startsWith(f.context), `${turn.cwd} is the reviewed checkout`);
  assert.ok(turn.copied && turn.git, 'the scratch copy holds the checkout and its history');
  assert.ok(!existsSync(turn.cwd) && !existsSync(turn.tmpdir), 'the scratch copy is removed afterwards');
  assert.deepEqual(turn.env, ['GIT_CONFIG_GLOBAL', 'GIT_CONFIG_NOSYSTEM'], 'no GitHub token, git identity or Gemini key');
  assert.equal(f.status(), '');
});

test('the antigravity reviewer takes carbon-sub-high on a subscription worker home and carbon-high on the project key', t => {
  const seat = (options, linkKeychain = false) => {
    const f = antigravityFixture(t, options);
    if (linkKeychain) {
      mkdirSync(join(f.home, 'Library', 'Keychains'), { recursive: true });
      mkdirSync(join(f.homes['google-sub'], 'Library'));
      symlinkSync(join(f.home, 'Library', 'Keychains'), join(f.homes['google-sub'], 'Library', 'Keychains'));
    }
    return { f, seat: antigravitySeat({ context: f.context, env: f.env }) };
  };
  assert.equal(seat({ googleSub: true }).seat.profile, 'carbon-sub-high');
  const keyed = seat({ google: true, googleSub: false });
  assert.deepEqual([keyed.seat.profile, keyed.seat.model, keyed.seat.home], ['carbon-high', 'gemini-4-carbon-high', keyed.f.homes.google]);
  assert.equal(seat({ google: true, googleSub: true }).seat.profile, 'carbon-sub-high', 'the subscription is taken first');
  const linked = seat({ google: true, googleSub: true }, true).seat;
  assert.equal(linked.profile, 'carbon-high', 'a subscription home signed in through the operator\'s keychain is passed over');
  assert.match(linked.passed.join('\n'), /carbon-sub-high: .*operator's own keychain/);
  if (process.platform !== 'darwin') return;
  // A launch on the project key keeps the key it runs on, and nothing else.
  const result = keyed.f.cli();
  assert.equal(result.status, 0, result.stderr);
  assert.match(readFileSync(keyed.f.output, 'utf8'), /^Antigravity: gemini-4-carbon-high, profile carbon-high, agy 1\.5\.24,/m);
  const [turn] = keyed.f.turns('google');
  assert.equal(turn.home, keyed.f.homes.google);
  assert.deepEqual(turn.env, ['GEMINI_API_KEY', 'GIT_CONFIG_GLOBAL', 'GIT_CONFIG_NOSYSTEM']);
});

test('an antigravity critique names the profile parts it skipped', t => {
  assert.deepEqual(skippedParts('antigravity', { skillsDir: '/profile/skills' }, ['design-map']),
    ['skills (the review launch loads none)', 'MCP servers design-map (the review launch starts none)']);
  assert.deepEqual(skippedParts('antigravity', { skillsDir: null }, []), []);
  assert.deepEqual(skippedParts('codex', { skillsDir: '/profile/skills' }, ['design-map']), ['skills (no per-run plugin equivalent)']);
  if (process.platform !== 'darwin') return;
  const f = antigravityFixture(t);
  const dir = join(f.context, '.orbit', 'socrates', 'checker');
  mkdirSync(join(dir, 'skills', 'skills', 'check'), { recursive: true });
  writeFileSync(join(dir, 'skills', 'skills', 'check', 'SKILL.md'), 'Check evidence.');
  writeFileSync(join(dir, 'practices.md'), 'Method checker: test every claim against the code.');
  const result = f.cli(['--profile', 'checker']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(readFileSync(f.output, 'utf8'), /^Profile: checker\. SHA-256: [0-9a-f]{64}\. Skipped parts: skills \(the review launch loads none\)\.$/m);
  assert.match(f.turns('google-sub')[0].argv[1], /Method checker: test every claim against the code\./, 'practices travel in the prompt');
});

test('the antigravity reviewer refuses the operator\'s own Google home before agy starts', t => {
  const own = antigravityFixture(t);
  const file = activationFile(own.context, own.env);
  const record = JSON.parse(readFileSync(file, 'utf8'));
  writeFileSync(file, JSON.stringify({ ...record, homes: { ...record.homes, 'google-sub': own.home } }));
  let result = own.cli();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /operator's own \(HOME or ~\/\.gemini\)/);
  assert.ok(!existsSync(own.output));
  assert.deepEqual(own.calls(), [], 'agy never ran');

  const none = antigravityFixture(t, { googleSub: false });
  result = none.cli();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no Carbon worker home is ready.*carbon-sub-high: the activation names no google-sub worker home.*carbon-high: the activation names no google worker home/);
  assert.ok(!existsSync(none.output));
  assert.deepEqual(none.calls(), []);

  const old = antigravityFixture(t);
  result = old.cli([], { STUB_AGY_VERSION: '1.5.23' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /"1\.5\.23" is not the release this adapter was checked against agy 1\.5\.24/);
  assert.ok(!existsSync(old.output));
  assert.deepEqual(old.calls(), [['--version']], 'only the version probe ran');
  assert.deepEqual(old.turns('google-sub'), []);
});

test('the antigravity reviewer writes no critique when the stream reports another permission mode', onMacOS, t => {
  const f = antigravityFixture(t);
  const result = f.cli([], { STUB_PERMISSION_MODE: 'request-review' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /antigravity permission_mode: the review launch requires always-proceed inside its wall, but init reported request-review/);
  assert.ok(!existsSync(f.output));
  assert.equal(f.turns('google-sub').length, 1, 'the turn ran and was refused afterwards');
});

// T-MW1GMTFSD3XN: Einstein's review server starts with the run, before the investigator writes SHORTLIST.md.
test('a review of a SHORTLIST.md not yet written is refused and succeeds once it is written', async t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'socrates-mcp-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const run = join(root, 'einstein', 'run-one'); mkdirSync(run, { recursive: true });
  const note = join(run, 'SHORTLIST.md'), critique = join(run, 'SHORTLIST.socrates-codex.md');
  const turns = [];
  const turn = async (args) => { turns.push(args); writeFileSync(critique, 'A concrete critique.\n'); return { code: 0, out: `${critique}\n`, err: '' }; };
  const handle = createHandler({ note, ideas: run, reviewer: 'codex', context: root, profile: null, turn });
  const call = (id, args) => handle({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: 'review', arguments: args } }).then(r => r.result);
  await handle({ jsonrpc: '2.0', id: 0, method: 'initialize', params: {} });

  const early = await call(1, { file: note });
  assert.equal(early.isError, true);
  assert.match(early.content[0].text, /has not been written yet/);
  assert.match(early.content[0].text, /write it, then call review again/);
  assert.equal(turns.length, 0, 'no reviewer turn on a missing note');

  writeFileSync(note, '# Shortlist\n');
  const done = await call(2, { file: note });
  assert.equal(done.isError, false, done.content[0].text);
  assert.match(done.content[0].text, /A concrete critique/);
  assert.equal(turns.length, 1); assert.equal(turns[0].file, note); assert.equal(turns[0].ideas, run);

  writeFileSync(join(run, 'PROPOSALS.md'), '# Proposals\n');
  for (const file of [join(run, 'PROPOSALS.md'), 'PROPOSALS.md', join(run, '..', 'run-one', 'BRIEF.md'), '/etc/hosts']) {
    const other = await call(3, { file });
    assert.equal(other.isError, true, file);
    assert.match(other.content[0].text, /reviews only this session's idea note/);
  }
  assert.equal(turns.length, 1, 'no other path reaches a turn');
});
