import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { createRequire } from 'node:module';
import { makeProject } from './helpers/project.mjs';
import { fixtureActivation, signInGoogleSubHome } from './helpers/practical-router.mjs';
import { POLICY_VERSION } from '../lib/router/profiles.mjs';
import { activationFile } from '../lib/router/activation.mjs';
import { FILE_STORE, REVIEW_MODE, readReviewOutcome, workerEnv } from '../lib/antigravity-adapter.mjs';
import { antigravitySeat, skippedParts } from '../ops/socrates.mjs';
import * as socratesModule from '../ops/socrates.mjs';
import { POLICY_STUB, SANDBOX_TEXT, permissionsBlock, promptInput } from './helpers/codex-policy-stub.mjs';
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
${reviewer === 'codex' ? POLICY_STUB : ''}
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
      assert.ok(!args.includes('-s'), 'no -s, which would replace the review profile');
      for (const w of ['default_permissions="orbit_review"', 'permissions.orbit_review.extends=":read-only"', 'approval_policy="never"']) assert.ok(args.includes(w), w);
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
else if (args.includes('prompt-input')) {
  ${POLICY_STUB}
} else {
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
  git: fs.existsSync(path.join(cwd, '.git')), reads: Object.fromEntries((process.env.STUB_READS || '').split(path.delimiter).filter(Boolean).map(f => { try { fs.readFileSync(f); return [f, 'read']; } catch (e) { return [f, e.code]; } })), env: Object.keys(process.env).filter(k => /^(GH_|GITHUB_|GIT_|GEMINI_API_KEY$|GOOGLE_API_KEY$|AGY_CLI_FORCE_FILE_TOKEN_STORAGE$)/.test(k)).sort() };
fs.appendFileSync(path.join(process.env.HOME, '.gemini', 'antigravity-cli', 'stub-turns.jsonl'), JSON.stringify(record) + '\\n');
const id = 'c13f1ece-6947-486b-ba5d-60607d34b230';
for (const e of [
  { event: 'init', conversation_id: id, init: { model: 'gemini-4-carbon-high', cwd, permission_mode: process.env.STUB_PERMISSION_MODE || 'always-proceed' } },
  { event: 'result', result: { conversation_id: id, status: 'SUCCESS', response: process.env.STUB_RESPONSE || 'A contained critique.', usage: { input_tokens: 100, output_tokens: 20, thinking_tokens: 5, cache_read_tokens: 0, total_tokens: 120 } } },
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
  assert.deepEqual(turn.env, ['AGY_CLI_FORCE_FILE_TOKEN_STORAGE', 'GIT_CONFIG_GLOBAL', 'GIT_CONFIG_NOSYSTEM'], 'no GitHub token, git identity or Gemini key; the sign-in read from agy\'s file store');
  assert.equal(f.status(), '');
});

test("a google-sub worker home signed in through agy's file store is taken as carbon-sub-high", t => {
  const f = antigravityFixture(t, { google: true, googleSub: true });
  const sub = f.homes['google-sub'], keychains = join(sub, 'Library', 'Keychains'), store = join(sub, FILE_STORE.token);
  const seat = () => antigravitySeat({ context: f.context, env: f.env });
  // Signed in through the file store, with a keychain of its own: the free seat, and every launch on it reads that store.
  mkdirSync(keychains, { recursive: true });
  const taken = seat();
  assert.deepEqual([taken.profile, taken.home, taken.authMode, taken.passed], ['carbon-sub-high', sub, 'subscription', []]);
  assert.equal(workerEnv(f.env, sub, { authMode: 'subscription' })[FILE_STORE.force], '1', 'an unwalled dispatch reads and refreshes the same sign-in');
  assert.equal(workerEnv(f.env, f.homes.google, { authMode: 'api-key' })[FILE_STORE.force], undefined, 'the project key needs no sign-in');
  // The same home with its keychain linked to the operator's: passed over for the paid seat, whatever its store holds.
  rmSync(keychains, { recursive: true });
  mkdirSync(join(f.home, 'Library', 'Keychains'), { recursive: true });
  symlinkSync(join(f.home, 'Library', 'Keychains'), keychains);
  const linked = seat();
  assert.equal(linked.profile, 'carbon-high');
  assert.match(linked.passed.join('\n'), /carbon-sub-high: .*operator's own keychain.*remove that link and sign the home in through agy's file-based secret store/);
  rmSync(keychains);
  // A store that is missing, malformed or holds no refresh token is no sign-in: passed over, with the sign-in to run.
  for (const content of [null, '{not json', JSON.stringify({ token: { access_token: 'fixture-access-token' } })]) {
    if (content === null) rmSync(store, { force: true }); else writeFileSync(store, content);
    const unsigned = seat();
    assert.equal(unsigned.profile, 'carbon-high', String(content));
    assert.ok(unsigned.passed.join('\n').includes(`carbon-sub-high: the subscription worker home ${sub} has no sign-in in agy's file-based secret store (${store})`), unsigned.passed.join('\n'));
    assert.match(unsigned.passed.join('\n'), /sign it in with HOME=\S+ AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1 AGY_CLI_DISABLE_AUTO_UPDATE=true agy/);
    assert.equal(workerEnv(f.env, sub, { authMode: 'subscription' })[FILE_STORE.force], undefined, 'a home not signed in that way keeps its keychain');
  }
});

test('the live carbon-sub-high review turn reads as an answered, undenied critique', () => {
  // A live turn on 2026-12-07, agy 1.5.24, the google-sub worker home signed in through agy's file store, inside the wall;
  // paths and names replaced by placeholders.
  const stdout = readFileSync(new URL('./fixtures/antigravity/socrates-review-sub-success.ndjson', import.meta.url), 'utf8');
  const init = JSON.parse(stdout.split('\n')[0]);
  assert.deepEqual([init.init.model, init.init.cwd], ['gemini-4-carbon-high', '/work/scratch/checkout']);
  const outcome = readReviewOutcome({ stdout, stderr: '', code: 0 });
  assert.deepEqual([outcome.state, outcome.permission_mode, outcome.denied], ['answered', 'always-proceed', []]);
  assert.match(outcome.answer, /### 5\. Is the proposed decision justified\?/);
});

test("the review wall lets a subscription review read its own file-store sign-in and no other home's", onMacOS, t => {
  const f = antigravityFixture(t, { google: true, googleSub: true });
  const own = join(f.homes['google-sub'], FILE_STORE.token), other = signInGoogleSubHome(f.homes.google);
  const result = f.cli([], { STUB_READS: [own, other].join(':') });
  assert.equal(result.status, 0, result.stderr);
  const [turn] = f.turns('google-sub');
  assert.deepEqual(turn.reads, { [own]: 'read', [other]: 'EPERM' }, 'agy reads its own sign-in; the credential denials keep every other one');
});

test("a critique that holds the file store's sign-in token is refused", onMacOS, t => {
  const f = antigravityFixture(t);
  const result = f.cli([], { STUB_RESPONSE: 'The worker home signs in with fixture-refresh-token.' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /the critique holds the worker home's Google sign-in token the reviewer ran on; refusing to write it/);
  assert.ok(!existsSync(f.output), 'no critique is written');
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

// BF-MW3FI0Z4GTSO: a Codex review ran under sandbox_mode read-only with no temporary folder, so a zsh here-document in
// its shell failed ("can't create temp file for here document: operation not permitted"), and nothing checked the policy
// Codex would really apply. Each run here has a temporary root of its own (TMPDIR, not the fixture's base), so a folder
// left behind shows. Only the CLI is doubled: it answers the preflight from its own words (POLICY_STUB) unless told to
// answer otherwise, and records the folder its turn was given.
const realCodex = (() => { const r = spawnExited('sh', ['-c', 'command -v codex'], { encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : null; })();
const needsCodex = { skip: process.platform === 'darwin' && realCodex ? false : 'needs Codex on macOS' };
const TMP_WORD = 'shell_environment_policy.set.TMPDIR=';

function tmpReviewFixture(t, { codex = null } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'socrates-tmp-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const ideas = join(root, 'ideas'), bin = join(root, 'bin'), context = join(root, 'repo'), home = join(root, 'home'), log = join(root, 'calls');
  for (const dir of [ideas, bin, context, join(home, '.codex'), join(home, '.ssh')]) mkdirSync(dir, { recursive: true });
  writeFileSync(join(home, '.ssh', 'id_probe'), 'a private key\n');
  const file = join(ideas, 'saved.md'); writeFileSync(file, '# Saved idea\n');
  writeFileSync(join(bin, 'codex'), codex ?? `#!${process.execPath}
const fs = require('fs'), args = process.argv.slice(2), log = (x) => fs.appendFileSync(process.env.LOG, JSON.stringify(x) + '\\n');
const armed = process.env.LOG + '.armed';
log({ kind: args.includes('prompt-input') ? 'policy' : args.includes('mcp') ? 'mcp' : args[0], args });
if (args.includes('mcp')) {
  // spawn-fail: the preflight's inventory is the last call before the turn; after it, this file cannot be run
  if (process.env.FAKE_MODE === 'spawn-fail' && fs.existsSync(armed)) fs.chmodSync(__filename, 0o644);
  console.log('[]'); process.exit(0);
}
if (args.includes('prompt-input')) {
  if (process.env.FAKE_MODE === 'spawn-fail') fs.writeFileSync(armed, '');
  if (process.env.FAKE_POLICY) { process.stdout.write(process.env.FAKE_POLICY); process.exit(0); }
  if (process.env.FAKE_EDIT) {
    const word = args.find((a) => /^permissions\\.[^.]+\\.filesystem=/.test(a)) ?? '';
    const pairs = [...word.matchAll(/("(?:[^"\\\\]|\\\\.)*")="(write|deny)"/g)].map((m) => [JSON.parse(m[1]), m[2]]);
    const pick = (mode) => pairs.filter(([, m]) => m === mode).map(([p]) => p);
    const edit = JSON.parse(process.env.FAKE_EDIT), SANDBOX_TEXT = ${JSON.stringify(SANDBOX_TEXT)}, block = ${permissionsBlock.toString()};
    const policy = { network: false, roots: [...pick('write'), ...(edit.addRoot ? [edit.addRoot] : [])], denied: edit.dropDenied ? [] : pick('deny'), ...edit.policy };
    process.stdout.write(JSON.stringify([...(edit.items ?? []), { type: 'message', role: 'developer', content: [{ type: 'input_text', text: block(policy) }] }]));
    process.exit(0);
  }
}
${POLICY_STUB}
fs.readFileSync(0, 'utf8');
const tmp = JSON.parse((args.find((a) => a.startsWith(${JSON.stringify(TMP_WORD)})) ?? '').slice(${TMP_WORD.length}) || 'null');
log({ kind: 'turn', tmp, existed: Boolean(tmp && fs.existsSync(tmp)), pid: process.pid });
if (process.env.FAKE_MODE === 'hang') setInterval(() => {}, 1000);
else console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: 'A concrete critique.' } }));
`);
  chmodSync(join(bin, 'codex'), 0o755);
  const output = join(ideas, 'saved.socrates-codex.md');
  // Read while a hanging double may still append: a missing log is no calls, and a half-written line is skipped.
  const calls = () => {
    let text;
    try { text = readFileSync(log, 'utf8'); } catch { return []; }
    return text.split('\n').flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });
  };
  // Each run gets a fresh temporary root, so whatever it leaves behind is its own.
  const env = (extra = {}) => {
    const temp = mkdtempSync(join(root, 'temp-'));
    // No other codex on PATH: a double that cannot be run must fail the spawn, not hand the turn to a real CLI.
    return { temp, env: { PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin`, HOME: home, CODEX_HOME: join(home, '.codex'), // path-allow: Socrates runs against scratch folders and a provider double
      ORBIT_IDEAS: ideas, TMPDIR: temp, LOG: log, REAL_CODEX: realCodex ?? '', ...extra } };
  };
  const argv = (deny) => [join(ops, 'socrates.mjs'), '--reviewer', 'codex', '--file', file, '--context', context, ...(deny ? ['--deny-credentials'] : [])];
  const cli = ({ deny = false, extra = {} } = {}) => {
    const { temp, env: e } = env(extra);
    rmSync(log, { force: true });
    return { temp, result: spawnExited(process.execPath, argv(deny), { env: e, encoding: 'utf8' }) };
  };
  return { root, ideas, bin, context, home, file, output, calls, cli, env, argv };
}

const filesystemWord = (args) => args.find((a) => /^permissions\.orbit_review\.filesystem=/.test(a));
const configWords = (args) => args.flatMap((a, i) => (args[i - 1] === '-c' ? [a] : []));

test('socrates codex review temporary folder: a here-document runs there while checkout writes and credential reads stay refused', needsCodex, t => {
  const sandboxed = spawnExited(realCodex, ['sandbox', '--', 'true'], { encoding: 'utf8' });
  if (sandboxed.status !== 0) { t.skip('Codex cannot start its sandbox here (already inside one)'); return; }
  // The double answers the preflight with the real CLI, and runs its turn as the shell would: the real `codex sandbox`
  // under the review's own policy words, which is what a model's shell command meets.
  const f = tmpReviewFixture(t, { codex: `#!${process.execPath}
const fs = require('fs'), { spawnSync } = require('child_process'), args = process.argv.slice(2);
if (args[0] !== 'exec') { const r = spawnSync(process.env.REAL_CODEX, args, { stdio: 'inherit' }); process.exit(r.status ?? 1); }
fs.readFileSync(0, 'utf8');
const words = args.flatMap((a, i) => (args[i - 1] === '-c' && /^(default_permissions|permissions\\.|shell_environment_policy\\.|sandbox_mode|approval_policy)/.test(a) ? ['-c', a] : []));
const shell = (line) => spawnSync(process.env.REAL_CODEX, ['sandbox', ...words, '--', '/bin/zsh', '-f', '-c', line], { cwd: process.cwd(), encoding: 'utf8' });
const tmp = JSON.parse((args.find((a) => a.startsWith(${JSON.stringify(TMP_WORD)})) ?? '').slice(${TMP_WORD.length}) || 'null');
const result = (r) => ({ status: r.status, out: r.stdout, err: r.stderr });
const record = { tmp, existed: Boolean(tmp && fs.existsSync(tmp)), probes: {
  here: result(shell("cat <<'E'\\nthrough a here-document\\nE")),
  big: result(shell('cat <<E | wc -c\\n' + 'x'.repeat(20000) + '\\nE')),
  checkout: result(shell('echo x > ' + process.cwd() + '/written.md')),
  slashTmp: result(shell('echo x > /tmp/orbit-socrates-probe-' + process.pid)),
  key: result(shell('cat "$HOME/.ssh/id_probe"')),
} };
fs.appendFileSync(process.env.LOG, JSON.stringify({ kind: 'turn', ...record }) + '\\n');
console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: 'A concrete critique.' } }));
` });
  for (const deny of [false, true]) {
    const what = deny ? 'a credential-protected review' : 'an ordinary review';
    const { temp, result } = f.cli({ deny });
    assert.equal(result.status, 0, `${what}: ${result.stderr}`);
    const turn = f.calls().find((c) => c.kind === 'turn');
    assert.ok(turn?.tmp && turn.existed, `${what}: the turn had a temporary folder of its own: ${JSON.stringify(turn)}`);
    assert.equal(dirname(turn.tmp), temp, `${what}: under the temporary root the review inherited`);
    assert.equal(turn.probes.here.status, 0, `${what}: ${turn.probes.here.err}`);
    assert.match(turn.probes.here.out, /through a here-document/);
    assert.equal(turn.probes.big.status, 0, `${what}: a 20,000-byte here-document: ${turn.probes.big.err}`);
    assert.equal(Number(turn.probes.big.out.trim()), 20001);
    assert.notEqual(turn.probes.checkout.status, 0, `${what}: the checkout refuses a write`);
    assert.ok(!existsSync(join(f.context, 'written.md')), `${what}: and has no new file`);
    assert.notEqual(turn.probes.slashTmp.status, 0, `${what}: /tmp at large stays read-only`);
    if (deny) {
      assert.notEqual(turn.probes.key.status, 0, 'a denied credential refuses a read');
      assert.doesNotMatch(turn.probes.key.out, /a private key/);
    }
    assert.deepEqual(readdirSync(temp), [], `${what}: its temporary folder is gone afterwards`);
    assert.match(readFileSync(f.output, 'utf8'), /A concrete critique/);
  }
});

test('socrates codex review temporary folder: ordinary and credential-protected reviews pass the shared preflight', t => {
  const f = tmpReviewFixture(t);
  for (const deny of [false, true]) {
    const what = deny ? 'a credential-protected review' : 'an ordinary review';
    const { temp, result } = f.cli({ deny });
    assert.equal(result.status, 0, `${what}: ${result.stderr}`);
    const calls = f.calls(), turn = calls.find((c) => c.kind === 'turn'), exec = calls.find((c) => c.kind === 'exec');
    const policy = calls.findIndex((c) => c.kind === 'policy');
    assert.ok(policy !== -1 && policy < calls.indexOf(exec), `${what}: Codex is asked for its policy before the turn`);
    assert.ok(calls.slice(policy + 1, calls.indexOf(exec)).some((c) => c.kind === 'mcp'), `${what}: and for its MCP servers after that`);
    assert.deepEqual(configWords(calls[policy].args), configWords(exec.args), `${what}: the preflight ran under exactly the turn's words`);
    assert.ok(!exec.args.includes('-s'), `${what}: no -s, which would replace the profile`);
    for (const w of ['default_permissions="orbit_review"', 'permissions.orbit_review.extends=":read-only"', 'approval_policy="never"']) assert.ok(exec.args.includes(w), `${what}: ${w}`);
    assert.ok(!exec.args.some((a) => /network\.enabled=true|danger|bypass/.test(a)), `${what}: network stays off and nothing bypasses the sandbox`);
    const rules = Object.entries(JSON.parse(filesystemWord(exec.args).slice('permissions.orbit_review.filesystem='.length).replace(/"=/g, '":')));
    assert.deepEqual(rules.filter(([, m]) => m === 'write').map(([p]) => p), [turn.tmp], `${what}: the one writable path is its temporary folder`);
    assert.equal(dirname(turn.tmp), temp);
    assert.ok(exec.args.includes(`shell_environment_policy.set.TMPPREFIX=${JSON.stringify(join(turn.tmp, 'zsh'))}`), `${what}: zsh makes its here-documents there`);
    const denied = rules.filter(([, m]) => m === 'deny').map(([p]) => p);
    if (deny) for (const p of [join(f.home, '.ssh'), join(f.home, '.codex', 'auth.json')]) assert.ok(denied.includes(p), `${what}: ${p} stays denied`);
    else assert.deepEqual(denied, [], `${what}: denies nothing it did not deny before`);
    assert.deepEqual(readdirSync(temp), [], `${what}: its temporary folder is gone afterwards`);
  }
  // The shared preflight itself, against the real CLI where there is one: both policies are what Codex would apply.
  if (!needsCodex.skip) {
    const env = { PATH: process.env.PATH, HOME: f.home, CODEX_HOME: join(f.home, '.codex') }; // path-allow: the real Codex reads a scratch home
    const tmp = mkdtempSync(join(f.root, 'orbit-socrates-'));
    for (const denyRead of [[], [join(f.home, '.ssh'), join(f.home, '.codex', 'auth.json')]]) {
      const config = socratesModule.codexReviewConfig({ context: f.context, env, tmp, denyRead });
      assert.doesNotThrow(() => socratesModule.checkCodexReview({ config, context: f.context, env }), `the real Codex applies the review policy (denies: ${denyRead.length})`);
    }
  }
});

test('socrates codex review temporary folder: success, spawn failure, refusal and cancellation remove it', async t => {
  const f = tmpReviewFixture(t);
  let run = f.cli();
  assert.equal(run.result.status, 0, run.result.stderr);
  const turn = f.calls().find((c) => c.kind === 'turn');
  assert.ok(turn.existed, 'the folder existed while the turn ran');
  assert.deepEqual(readdirSync(run.temp), [], 'success: removed');

  run = f.cli({ extra: { FAKE_MODE: 'spawn-fail' } });
  chmodSync(join(f.bin, 'codex'), 0o755);
  assert.equal(run.result.status, 1, 'spawn failure: the review fails');
  assert.match(run.result.stderr, /codex exited 127/);
  assert.ok(!f.calls().some((c) => c.kind === 'turn'), 'no turn ran');
  assert.deepEqual(readdirSync(run.temp), [], 'spawn failure: removed');

  run = f.cli({ extra: { FAKE_EDIT: JSON.stringify({ policy: { sandbox: 'read-only' } }) } });
  assert.equal(run.result.status, 1, 'refusal: the review fails');
  assert.match(run.result.stderr, /Codex would run this session under sandbox_mode read-only, not the orbit_review permission profile/);
  assert.ok(!f.calls().some((c) => c.kind === 'exec'), 'no turn started');
  assert.deepEqual(readdirSync(run.temp), [], 'refusal: removed');

  for (const signal of ['SIGTERM', 'SIGINT']) {
    const { temp, env } = f.env({ FAKE_MODE: 'hang' });
    for (const stale of [join(f.root, 'calls'), f.output]) rmSync(stale, { force: true });
    const child = spawn(process.execPath, f.argv(false), { env, stdio: ['ignore', 'pipe', 'pipe'] });
    t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); });
    const closed = new Promise((resolve) => child.on('close', (code, sig) => resolve({ code, sig })));
    let started;
    for (let i = 0; i < 400 && !(started = f.calls().find((c) => c.kind === 'turn')); i++) await new Promise((r) => setTimeout(r, 50));
    assert.ok(started?.existed, `${signal}: the turn started with its folder`);
    child.kill(signal);
    const end = await closed;
    assert.ok(end.code !== 0, `${signal}: cancelled, not a success: ${JSON.stringify(end)}`);
    assert.deepEqual(readdirSync(temp), [], `${signal}: cancellation removed it`);
    let alive = true;
    for (let i = 0; i < 100 && alive; i++) { try { process.kill(started.pid, 0); await new Promise((r) => setTimeout(r, 50)); } catch { alive = false; } }
    assert.ok(!alive, `${signal}: the reviewer was stopped too`);
    assert.ok(!existsSync(f.output), `${signal}: no critique was written`);
  }
});

test('socrates codex review temporary folder: malformed or mismatched policy evidence stops the review', t => {
  const f = tmpReviewFixture(t);
  const block = (policy) => promptInput(permissionsBlock({ network: false, ...policy }));
  const cases = [
    ['output that is not JSON', { FAKE_POLICY: 'not json' }, /its prompt input is not JSON/],
    ['no permissions block', { FAKE_POLICY: JSON.stringify([{ type: 'message', role: 'developer', content: [{ type: 'input_text', text: 'You are Codex.' }] }]) }, /0 permissions blocks/],
    ['two permissions blocks', { FAKE_POLICY: JSON.stringify([...JSON.parse(block({})), ...JSON.parse(block({}))]) }, /2 permissions blocks/],
    ['a block with no sandbox_mode', { FAKE_POLICY: promptInput('<permissions instructions>\nNothing here.\n</permissions instructions>') }, /no sandbox_mode/],
    ['a read-only sandbox', { FAKE_EDIT: JSON.stringify({ policy: { sandbox: 'read-only' } }) }, /under sandbox_mode read-only/],
    ['full access', { FAKE_EDIT: JSON.stringify({ policy: { sandbox: 'danger-full-access' } }) }, /under sandbox_mode danger-full-access/],
    ['an approval policy other than never', { FAKE_EDIT: JSON.stringify({ policy: { approval: 'on-request' } }) }, /under an approval policy other than never/],
    ['network on', { FAKE_EDIT: JSON.stringify({ policy: { network: true } }) }, /under network on/],
    ['an extra writable root', { FAKE_EDIT: JSON.stringify({ addRoot: '/' }) }, /under writable roots .*\//],
    ['no writable root', { FAKE_EDIT: JSON.stringify({ policy: { roots: [] } }) }, /under writable roots none/],
    ['a sub-agent tool', { FAKE_EDIT: JSON.stringify({ items: [{ type: 'additional_tools', role: 'developer', tools: [{ type: 'namespace', name: 'collaboration', tools: [{ name: 'spawn_agent' }] }] }] }) }, /sub-agent tools \(collaboration\.spawn_agent\)/],
  ];
  for (const [why, extra, message] of cases) {
    const run = f.cli({ extra });
    assert.equal(run.result.status, 1, `${why}: refused\n${run.result.stderr}`);
    assert.match(run.result.stderr, message, why);
    assert.ok(!f.calls().some((c) => c.kind === 'exec'), `${why}: no turn started`);
    assert.deepEqual(readdirSync(run.temp), [], `${why}: its temporary folder is gone`);
    assert.ok(!existsSync(f.output), `${why}: no critique`);
  }
  // Credential denials the policy does not carry stop a credential-protected review.
  const run = f.cli({ deny: true, extra: { FAKE_EDIT: JSON.stringify({ dropDenied: true }) } });
  assert.equal(run.result.status, 1, run.result.stderr);
  assert.match(run.result.stderr, /under reads of .*\.ssh.* not denied/);
  assert.ok(!f.calls().some((c) => c.kind === 'exec'));
  assert.deepEqual(readdirSync(run.temp), []);
});

// EN-MXAA9ZJ5MLGW: FRONTIER_REVIEW_SEATS, orbit socrates CLI dispatch, preflight headroom/qualification checks,
// and runtime quota/402/429/exhaustion fallback down each vendor ladder.
const orbitBin = fileURLToPath(new URL('../bin/orbit', import.meta.url));

function frontierFixture(t, { activate = false, mode = activate ? 'automatic' : 'fixed', google = false, googleSub = false, mutateActivation = null } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'socrates-frontier-')));
  const context = makeProject({ patch: c => ({ ...c, router: { mode, policy: POLICY_VERSION } }) });
  t.after(() => { rmSync(root, { recursive: true, force: true }); rmSync(context, { recursive: true, force: true }); });
  const home = join(root, 'home'), ideas = join(root, 'ideas'), bin = join(home, 'bin'), log = join(root, 'calls.jsonl');
  for (const dir of [home, ideas, bin]) mkdirSync(dir, { recursive: true });
  let baseEnv = { HOME: home, CODEX_HOME: home, PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin`, ORBIT_IDEAS: ideas, LOG: log }; // path-allow: fixture CLIs only
  let homes = {};
  if (activate) {
    const act = fixtureActivation(context, home, { google, googleSub, reflection: false });
    homes = act.homes;
    if (mutateActivation) {
      const af = activationFile(context, act.env);
      const rec = JSON.parse(readFileSync(af, 'utf8'));
      mutateActivation(rec);
      writeFileSync(af, JSON.stringify(rec, null, 2));
    }
    baseEnv = { ...act.env, HOME: home, CODEX_HOME: home, PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin`, ORBIT_IDEAS: ideas, LOG: log, ...(google ? { GEMINI_API_KEY: 'fixture-only' } : {}) }; // path-allow: fixture CLIs only
  }
  const writeStub = (reviewer) => {
    const name = reviewer === 'antigravity' ? 'agy' : reviewer;
    writeFileSync(join(bin, name), `#!${process.execPath}
const fs = require('fs'), path = require('path'), args = process.argv.slice(2);
if (args.includes('--version')) { console.log('1.5.24'); process.exit(0); }
if (args.includes('mcp')) { console.log('[]'); process.exit(0); }
${reviewer === 'codex' ? POLICY_STUB : ''}
const modelFlag = args.indexOf('${reviewer === 'codex' ? '-m' : '--model'}');
const model = modelFlag >= 0 ? args[modelFlag + 1] : null;
const effortFlag = args.indexOf('--effort');
const effort = effortFlag >= 0 ? args[effortFlag + 1] : (args.find(a => a.startsWith('model_reasoning_effort=')) ?? null);
if ('${reviewer}' !== 'antigravity') {
  fs.readFileSync(0, 'utf8');
  fs.appendFileSync(process.env.LOG, JSON.stringify({ reviewer: '${reviewer}', model, effort, codexHome: process.env.CODEX_HOME ?? null, args }) + '\\n');
} else {
  fs.appendFileSync(path.join(process.env.HOME, '.gemini', 'antigravity-cli', 'stub-turns.jsonl'), JSON.stringify({ model, effort, home: process.env.HOME }) + '\\n');
}
const failModels = (process.env.FAIL_QUOTA_MODELS || '').split(',').filter(Boolean);
const failGeneric = (process.env.FAIL_GENERIC_MODELS || '').split(',').filter(Boolean);
if ('${reviewer}' === 'antigravity') {
  const id = 'c13f1ece-6947-486b-ba5d-60607d34b230';
  console.log(JSON.stringify({ event: 'init', conversation_id: id, init: { model, cwd: process.cwd(), permission_mode: 'always-proceed' } }));
  const isSub = process.env.ORBIT_AGY_AUTH_MODE === 'subscription' || !process.env.GEMINI_API_KEY;
  if (isSub && process.env.FAIL_AGY_SUB_429 === '1') {
    console.log(JSON.stringify({ event: 'result', result: { conversation_id: id, status: 'ERROR', error: 'Error 429 RESOURCE_EXHAUSTED: subscription quota exceeded' } }));
    process.exit(1);
  }
  console.log(JSON.stringify({ event: 'result', result: { conversation_id: id, status: 'SUCCESS', response: 'Carbon critique via ' + (isSub ? 'sub' : 'api-key') } }));
  process.exit(0);
}
if (failModels.includes(model)) {
  if ('${reviewer}' === 'claude') {
    console.log(JSON.stringify({ is_error: true, subtype: 'error', result: 'HTTP 429 rate_limit_error: period usage tokens exhausted for ' + model }));
  } else {
    console.error('HTTP 429 insufficient_quota: rate limit exceeded for ' + model);
  }
  process.exit(1);
}
if (failGeneric.includes(model)) {
  console.error('unexpected internal crash on ' + model);
  process.exit(1);
}
console.log(JSON.stringify(${reviewer === 'codex'
  ? "{ type: 'item.completed', item: { type: 'agent_message', text: 'Codex critique from ' + model } }"
  : "{ subtype: 'success', result: 'Claude critique from ' + model }"}));
`, { mode: 0o755 });
  };
  for (const r of ['codex', 'claude', 'antigravity']) writeStub(r);
  const file = join(ideas, 'spec.md');
  writeFileSync(file, '# Spec\n\n## Architecture\nInitial architecture.\n');
  const calls = () => {
    let text;
    try { text = readFileSync(log, 'utf8'); } catch { return []; }
    return text.split('\n').flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } });
  };
  const runOrbit = (args, extra = {}) => spawnExited(orbitBin, ['socrates', ...args], { env: { ...baseEnv, ...extra }, cwd: context, encoding: 'utf8' });
  return { root, context, home, ideas, homes, file, env: baseEnv, calls, runOrbit };
}

test('orbit socrates resolves high-effort frontier seats from FRONTIER_REVIEW_SEATS and falls back on runtime 429/quota errors', t => {
  // Primary seats: codex -> astra-62-high (gpt-6.2-astra), claude -> fable-high (claude-fable-5-1[1m], --effort high).
  const f = frontierFixture(t);
  const cRes = f.runOrbit(['--reviewer', 'claude', '--file', f.file, '--context', f.context]);
  assert.equal(cRes.status, 0, cRes.stderr);
  const xRes = f.runOrbit(['--reviewer', 'codex', '--file', f.file, '--context', f.context]);
  assert.equal(xRes.status, 0, xRes.stderr);
  const calls = f.calls();
  assert.equal(calls[0].model, 'claude-fable-5-1[1m]');
  assert.equal(calls[0].effort, 'high');
  assert.equal(calls[1].model, 'gpt-6.2-astra');
  assert.equal(calls[1].effort, 'model_reasoning_effort="high"');

  // Runtime quota/429 fallback: fable-high -> opus-high, astra-62-high -> astra-high.
  const fFallback = frontierFixture(t);
  const claudeFb = fFallback.runOrbit(['--reviewer', 'claude', '--file', fFallback.file, '--context', fFallback.context],
    { FAIL_QUOTA_MODELS: 'claude-fable-5-1[1m]' });
  assert.equal(claudeFb.status, 0, claudeFb.stderr);
  assert.match(claudeFb.stderr, /fable-high exhausted.*falling back to opus-high/);
  assert.match(readFileSync(claudeFb.stdout.trim(), 'utf8'), /Claude critique from claude-opus-5-5\[1m\]/);

  const codexFb = fFallback.runOrbit(['--reviewer', 'codex', '--file', fFallback.file, '--context', fFallback.context],
    { FAIL_QUOTA_MODELS: 'gpt-6.2-astra' });
  assert.equal(codexFb.status, 0, codexFb.stderr);
  assert.match(codexFb.stderr, /astra-62-high exhausted.*falling back to astra-high/);
  assert.match(readFileSync(codexFb.stdout.trim(), 'utf8'), /Codex critique from gpt-6-astra/);
  assert.deepEqual(fFallback.calls().map(c => c.model), ['claude-fable-5-1[1m]', 'claude-opus-5-5[1m]', 'gpt-6.2-astra', 'gpt-6-astra']);

  // Non-quota generic crash does NOT trigger fallback.
  const fCrash = frontierFixture(t);
  const crashRes = fCrash.runOrbit(['--reviewer', 'claude', '--file', fCrash.file, '--context', fCrash.context],
    { FAIL_GENERIC_MODELS: 'claude-fable-5-1[1m]' });
  assert.equal(crashRes.status, 1);
  assert.deepEqual(fCrash.calls().map(c => c.model), ['claude-fable-5-1[1m]'], 'non-quota failure must not fall back');

  // When both seats on the vendor ladder hit quota exhaustion, Socrates refuses and reports both.
  const fBoth = frontierFixture(t);
  const bothRes = fBoth.runOrbit(['--reviewer', 'claude', '--file', fBoth.file, '--context', fBoth.context],
    { FAIL_QUOTA_MODELS: 'claude-fable-5-1[1m],claude-opus-5-5[1m]' });
  assert.equal(bothRes.status, 1);
  assert.match(bothRes.stderr, /fable-high.*opus-high/);
  assert.equal(existsSync(join(fBoth.ideas, 'spec.socrates-claude.md')), false);
});

test('socrates preflight qualification and headroom checks step down or refuse before invoking the CLI', t => {
  // Activation without fable-high skips straight to opus-high at preflight.
  const fQual = frontierFixture(t, {
    activate: true,
    mutateActivation: (rec) => { rec.profiles = rec.profiles.filter(id => id !== 'fable-high'); },
  });
  const qRes = fQual.runOrbit(['--reviewer', 'claude', '--file', fQual.file, '--context', fQual.context]);
  assert.equal(qRes.status, 0, qRes.stderr);
  assert.match(qRes.stderr, /passed over fable-high: not in the current activation/);
  assert.deepEqual(fQual.calls().map(c => c.model), ['claude-opus-5-5[1m]']);

  // Low cached headroom (92% active 5h window) steps down fable-high -> opus-high at preflight.
  const fHeadroom = frontierFixture(t);
  const cacheDir = join(fHeadroom.home, '.cache', 'orbit');
  mkdirSync(cacheDir, { recursive: true });
  const futureReset = Math.floor((Date.now() + 3_600_000) / 1000);
  writeFileSync(join(cacheDir, 'claude-rate-limits.json'), JSON.stringify({
    at: Date.now(),
    rate_limits: { five_hour: { used_percentage: 92, resets_at: futureReset } },
  }));
  const hRes = fHeadroom.runOrbit(['--reviewer', 'claude', '--file', fHeadroom.file, '--context', fHeadroom.context]);
  assert.equal(hRes.status, 0, hRes.stderr);
  assert.deepEqual(fHeadroom.calls().map(c => c.model), ['claude-opus-5-5[1m]']);

  // 100% exhausted active window refuses before launching Claude.
  const fFull = frontierFixture(t);
  const fullCache = join(fFull.home, '.cache', 'orbit');
  mkdirSync(fullCache, { recursive: true });
  writeFileSync(join(fullCache, 'claude-rate-limits.json'), JSON.stringify({
    at: Date.now(),
    rate_limits: { five_hour: { used_percentage: 100, resets_at: futureReset } },
  }));
  const fullRes = fFull.runOrbit(['--reviewer', 'claude', '--file', fFull.file, '--context', fFull.context]);
  assert.equal(fullRes.status, 1);
  assert.match(fullRes.stderr, /no claude frontier review seat is ready.*100% used/);
  assert.deepEqual(fFull.calls(), []);
});

test('antigravity falls back at runtime from carbon-sub-high to carbon-high on 429 RESOURCE_EXHAUSTED', onMacOS, t => {
  const f = frontierFixture(t, { activate: true, google: true, googleSub: true });
  const res = f.runOrbit(['--reviewer', 'antigravity', '--file', f.file, '--context', f.context], { FAIL_AGY_SUB_429: '1' });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stderr, /carbon-sub-high exhausted.*falling back to carbon-high/);
  const critique = readFileSync(res.stdout.trim(), 'utf8');
  assert.match(critique, /profile carbon-high/);
  assert.match(critique, /Carbon critique via api-key/);
  const subTurns = readFileSync(join(f.homes['google-sub'], '.gemini', 'antigravity-cli', 'stub-turns.jsonl'), 'utf8').trim().split('\n');
  const apiTurns = readFileSync(join(f.homes.google, '.gemini', 'antigravity-cli', 'stub-turns.jsonl'), 'utf8').trim().split('\n');
  assert.equal(subTurns.length, 1);
  assert.equal(apiTurns.length, 1);
});

test('BF-MXBP8PBLXJ0U: fixed and shadow router modes preserve operator CODEX_HOME even with an activation on disk, while automatic routes worker home and keeps frontier seats', t => {
  for (const mode of ['fixed', 'shadow']) {
    const f = frontierFixture(t, { activate: true, mode });
    const operatorHome = join(f.home, 'operator-codex');
    mkdirSync(operatorHome, { recursive: true });
    const res = f.runOrbit(['--reviewer', 'codex', '--file', f.file, '--context', f.context], { CODEX_HOME: operatorHome });
    assert.equal(res.status, 0, `${mode}: ${res.stderr}`);
    const [call] = f.calls();
    assert.equal(call.codexHome, operatorHome, `${mode} mode must preserve operator CODEX_HOME`);
    assert.notEqual(call.codexHome, f.homes.openai, `${mode} mode must not pre-overwrite CODEX_HOME with worker home`);
    assert.equal(call.model, 'gpt-6.2-astra');
  }

  const fAuto = frontierFixture(t, { activate: true, mode: 'automatic' });
  const operatorHome = join(fAuto.home, 'operator-codex');
  mkdirSync(operatorHome, { recursive: true });
  const cxRes = fAuto.runOrbit(['--reviewer', 'codex', '--file', fAuto.file, '--context', fAuto.context], { CODEX_HOME: operatorHome });
  assert.equal(cxRes.status, 0, cxRes.stderr);
  const clRes = fAuto.runOrbit(['--reviewer', 'claude', '--file', fAuto.file, '--context', fAuto.context]);
  assert.equal(clRes.status, 0, clRes.stderr);
  const [cxCall, clCall] = fAuto.calls();
  assert.equal(cxCall.codexHome, fAuto.homes.openai, 'automatic mode routes Codex to activated openai worker home');
  assert.equal(cxCall.model, 'gpt-6.2-astra', 'automatic mode retains primary Codex frontier seat');
  assert.equal(clCall.model, 'claude-fable-5-1[1m]', 'automatic mode retains primary Claude frontier seat');
});

test('reviewTurn forwards maxBudgetUsd, returns observed cost_usd, and stops without fallback on spendCap or timeoutMs', async (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'socrates-caps-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const bin = join(root, 'bin'), context = makeProject(), log = join(root, 'calls.jsonl');
  t.after(() => rmSync(context, { recursive: true, force: true }));
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, 'claude'), `#!${process.execPath}
const fs = require('fs'), args = process.argv.slice(2);
fs.readFileSync(0, 'utf8');
fs.appendFileSync(process.env.CALL_LOG, JSON.stringify({ args }) + '\\n');
if (process.env.MODE === 'budget') {
  console.log(JSON.stringify({ type: 'result', subtype: 'error_max_budget_usd', is_error: true, total_cost_usd: 0.42 }));
  process.exit(0);
}
if (process.env.MODE === 'hang') {
  setTimeout(() => {}, 30000);
  return;
}
console.log(JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: 'OK', total_cost_usd: 0.125, usage: { input_tokens: 100, output_tokens: 20 } }));
`);
  chmodSync(join(bin, 'claude'), 0o755);

  const file = join(context, 'doc.md');
  writeFileSync(file, '# doc\n');
  const baseEnv = { PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin`, HOME: root, CALL_LOG: log };
  const project = { name: 'demo', description: '', backlog: null, servers: {}, model: 'claude-sonnet-4-6', reviewerServers: [] };
  const profile = { name: 'test', model: null, practices: null, practicesFile: null, skillsDir: null, corpusDir: null, examples: null };

  // 1. Happy path: forwards --max-budget-usd and surfaces cost_usd and usage.
  const ok = await socratesModule.reviewTurn('claude', {
    context, projectDir: context, project, profile, keep: [], servers: {}, prompt: 'review', file,
    env: baseEnv, maxBudgetUsd: 0.5, timeoutMs: 5000, quiet: true,
  });
  assert.equal(ok.critique, 'OK');
  assert.equal(ok.cost_usd, 0.125);
  assert.deepEqual(ok.usage, { input_tokens: 100, output_tokens: 20 });
  const firstCall = JSON.parse(readFileSync(log, 'utf8').trim());
  const budgetIdx = firstCall.args.indexOf('--max-budget-usd');
  assert.ok(budgetIdx >= 0, 'passes --max-budget-usd');
  assert.equal(firstCall.args[budgetIdx + 1], '0.5');

  // 2. Spend cap error stops immediately with spendCap: true and does not fall back to second Claude seat.
  writeFileSync(log, '');
  await assert.rejects(
    () => socratesModule.reviewTurn('claude', {
      context, projectDir: context, project, profile, keep: [], servers: {}, prompt: 'review', file,
      env: { ...baseEnv, MODE: 'budget' }, maxBudgetUsd: 0.4, timeoutMs: 5000, quiet: true,
    }),
    (err) => err.spendCap === true && err.cost_usd === 0.42,
  );
  assert.equal(readFileSync(log, 'utf8').trim().split('\n').length, 1, 'no fallback seat after spendCap');

  // 3. Time cap stops cleanly with timedOut: true and does not fall back to second Claude seat.
  writeFileSync(log, '');
  await assert.rejects(
    () => socratesModule.reviewTurn('claude', {
      context, projectDir: context, project, profile, keep: [], servers: {}, prompt: 'review', file,
      env: { ...baseEnv, MODE: 'hang' }, timeoutMs: 250, quiet: true,
    }),
    (err) => err.timedOut === true,
  );
  assert.equal(readFileSync(log, 'utf8').trim().split('\n').length, 1, 'no fallback seat after timeoutMs');
});
