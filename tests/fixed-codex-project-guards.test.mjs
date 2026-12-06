// BF-MWUB8O0GFVBJ: an unrouted writable Codex start (the fixed configuration, shadow, or automatic's fallback) checks the
// project's command controls in the exact lane checkout, in the home it runs in, through the one Codex executable
// resolved for that start, at dispatch and again in the monitor just before spawn. Each test builds a scratch project
// (a main checkout and a linked lane worktree) with .codex controls, a scratch HOME, and two harmless Codex installs
// (0.170.0 and 0.160.0) whose app-server reports a hook trusted only for the checkouts that home's config.toml lists
// (the fixture's own JSON form). Every fixture Codex and the Git wrapper log their calls, so a test can see which binary ran what.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { spawnExited } from './helpers/child-status.mjs';
import { ownedProcesses } from './helpers/owned-processes.mjs';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { launch, listRuns, statusText } from '../ops/dispatch_headless.mjs';
import { main as siteMain } from '../lib/router/launch-site.mjs';
import { controlDrift, guardCondition, offlineDenials, requireProjectGuards, verifyCodexStart } from '../lib/router/project-guards.mjs';
import { beginAttempt, readAttempts } from '../lib/router/attempts.mjs';
import { classify, endedOutcome, infrastructureHold, infrastructureRefusal, INFRA_REFUSED, launchOrder, reportText } from '../ops/drain.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const DISPATCH = join(ROOT, 'ops', 'dispatch_headless.mjs');
const TASK = 'BF-FIXEDCODEX01';

const HOOK = `#!/bin/sh
input=$(cat)
case "$input" in *'push --force'*) echo "BLOCKED: force push to a protected branch" >&2; exit 2;; esac
exit 0
`;
const RULES = 'prefix_rule(pattern=["git", "push", "--force"], decision="forbidden", justification="no force push")\n';
const HOOKS_JSON = JSON.stringify({ hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: './.codex/hooks/production-guard.sh' }] }] } });
const DENIALS = JSON.stringify({ denials: [{ hook: '.codex/hooks/production-guard.sh', rules: '.codex/rules/safety.rules',
  command: ['git', 'push', '--force', 'origin', 'main'], exit: 2, reason: 'BLOCKED: force push', rule: ['git', 'push', '--force'] }] });

// A harmless Codex: --version, app-server (config/read, hooks/list), execpolicy check and exec (a model turn), each logged.
// Trust lives in the home: <CODEX_HOME>/config.toml (as JSON, read only by this fixture) lists the checkouts whose project layer and hook are trusted.
// <CODEX_HOME>/hang makes app-server never answer: "always", or a count of calls to hang before it answers.
const codexScript = version => `#!${process.execPath}
const fs = require('fs'), path = require('path');
const argv = process.argv.slice(2), home = process.env.CODEX_HOME || path.join(process.env.HOME, '.codex');
if (process.env.FIXTURE_LOG) fs.appendFileSync(process.env.FIXTURE_LOG, JSON.stringify({ exe: fs.realpathSync(__filename), version: ${JSON.stringify(version)}, argv, cwd: process.cwd(), home }) + '\\n');
const read = f => { try { return fs.readFileSync(path.join(home, f), 'utf8'); } catch { return null; } };
if (argv[0] === '--version') { console.log(${JSON.stringify(version)}); process.exit(0); }
if (argv[0] === 'app-server') {
  const hang = read('hang');
  if (hang === 'always' || Number(hang) > 0) {
    if (hang !== 'always') fs.writeFileSync(path.join(home, 'hang'), String(Number(hang) - 1));
    setInterval(() => {}, 1000); return;
  }
  const cwd = fs.realpathSync(process.cwd()), folder = path.join(cwd, '.codex');
  const ok = JSON.parse(read('config.toml') ?? '[]').includes(cwd);
  const sourcePath = path.join(folder, 'hooks.json'), hooks = [];
  const manifest = fs.existsSync(sourcePath) ? JSON.parse(fs.readFileSync(sourcePath, 'utf8')).hooks : {}; // safety-allow: a committed control, written before any reader starts
  for (const [event, groups] of Object.entries(manifest)) groups.forEach((g, i) => g.hooks.forEach((_, j) => hooks.push({ sourcePath, source: 'project',
    key: sourcePath + ':' + event.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase() + ':' + i + ':' + j, enabled: true, trustStatus: ok ? 'trusted' : 'untrusted', currentHash: 'sha256:' + 'a'.repeat(64) })));
  require('readline').createInterface({ input: process.stdin }).on('line', line => {
    const m = JSON.parse(line);
    if (!m.id) return;
    const result = m.method === 'initialize' ? {} : m.method === 'config/read' ? { config: { features: { hooks: true } }, layers: [{ name: { type: 'project', dotCodexFolder: folder }, disabledReason: ok ? null : 'untrusted' }] }
      : m.method === 'hooks/list' ? { data: [{ cwd, errors: [], warnings: [], hooks }] } : null;
    console.log(JSON.stringify({ id: m.id, result }));
  });
  return;
}
if (argv[0] === 'execpolicy') {
  // FIXTURE_POLICY breaks the answer for one probe: a warning, an unreadable answer, a crash, or a non-zero exit.
  const mode = argv.includes('orbit-policy-readiness') ? '' : process.env.FIXTURE_POLICY ?? '';
  if (mode === 'crash') process.kill(process.pid, 'SIGKILL');
  if (mode === 'garbage') { console.log('not json'); process.exit(0); }
  if (mode === 'fail') process.exit(3);
  if (mode === 'warn') console.error('warning: rule file uses a deprecated form');
  const rules = []; let i = 2;
  while (argv[i] === '--rules') { rules.push(argv[i + 1]); i += 2; }
  const tokens = argv.slice(i + 1), matched = [];
  for (const f of rules) for (const line of fs.readFileSync(f, 'utf8').split('\\n')) {
    const m = /prefix_rule\\(pattern=(\\[.*?\\]), decision="(\\w+)"(?:, justification="([^"]*)")?\\)/.exec(line);
    if (m && JSON.parse(m[1]).every((p, k) => tokens[k] === p)) matched.push({ prefixRuleMatch: { matchedPrefix: JSON.parse(m[1]), decision: m[2], justification: m[3] } });
  }
  console.log(JSON.stringify(matched.length ? { matchedRules: matched, decision: matched.some(m => m.prefixRuleMatch.decision === 'forbidden') ? 'forbidden' : matched[0].prefixRuleMatch.decision } : { matchedRules: [] }));
  process.exit(0);
}
if (argv[0] === 'exec') {
  const out = argv[argv.indexOf('--output-last-message') + 1];
  console.log(JSON.stringify({ type: 'thread.started', thread_id: 't-1' }));
  console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: 'fixture turn' } }));
  fs.writeFileSync(out, 'fixture turn\\n');
  process.exit(0);
}
process.exit(2);
`;

// A log the fixtures append to while a test reads it: a line still being written is skipped, not parsed.
const lines = file => {
  let text = '';
  try { text = readFileSync(file, 'utf8'); } catch { return []; }
  return text.split('\n').filter(Boolean).flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } });
};

/**
 * The scratch project. `controls: false` makes an unprotected project. Returns paths and helpers: `env(extra)` is a start's
 * environment with install A first on PATH; `trust(home, ...dirs)` records trust; `calls()` the Codex log; `gitCalls()` the
 * Git wrapper's log.
 */
function fixture(t, { controls = true, denials = true, config = null } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'fixed-codex-')));
  // Each launch's monitor runs in a group of its own: the teardown ends and reaps them before the folder goes.
  const track = ownedProcesses(t, base, { remove: dir => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }) });
  const main = join(base, 'main'), lane = join(base, 'lane'), home = join(base, 'home'), log = join(base, 'codex.jsonl'), gitLog = join(base, 'git.log');
  mkdirSync(join(home, '.codex'), { recursive: true });
  const realGit = spawnExited('sh', ['-c', 'command -v git'], { env: hermeticEnv(), encoding: 'utf8' }).stdout.trim();
  const installs = {};
  for (const [name, version] of [['a', 'codex-cli 0.170.0'], ['b', 'codex-cli 0.160.0']]) {
    const lib = join(base, name, 'lib'), bin = join(base, name, 'bin');
    mkdirSync(lib, { recursive: true }); mkdirSync(bin, { recursive: true });
    writeFileSync(join(lib, 'codex.js'), codexScript(version), { mode: 0o755 });
    symlinkSync(join(lib, 'codex.js'), join(bin, 'codex'));
    installs[name] = { bin, real: join(lib, 'codex.js'), version };
  }
  const gitBin = join(base, 'gitbin');
  mkdirSync(gitBin);
  writeFileSync(join(gitBin, 'git'), `#!/bin/sh\nprintf '%s\\n' "$*" >> ${JSON.stringify(gitLog)}\nexec ${JSON.stringify(realGit)} "$@"\n`, { mode: 0o755 });
  const env = (extra = {}) => hermeticEnv({ HOME: home, PATH: `${installs.a.bin}:${gitBin}:/usr/bin:/bin`, FIXTURE_LOG: log, ...extra });
  const git = (cwd, ...args) => execFileSync(realGit, args, { cwd, env: hermeticEnv({ HOME: home }), stdio: 'pipe', encoding: 'utf8' });
  mkdirSync(main);
  git(main, 'init', '-q', '-b', 'main'); hermeticGit(main, { env: hermeticEnv({ HOME: home }) });
  git(main, 'config', 'user.name', 'fixture'); git(main, 'config', 'user.email', 'fixture@example.test');
  mkdirSync(join(main, '.orbit'));
  writeFileSync(join(main, '.orbit', 'config.json'), JSON.stringify({ orbit: 1, name: 'fixture', branches: { base: 'main', protected: ['main'] }, worktrees: { autoClean: false }, ...(config ?? {}) }));
  writeFileSync(join(main, 'README.md'), 'fixture\n');
  if (controls) {
    mkdirSync(join(main, '.codex', 'hooks'), { recursive: true }); mkdirSync(join(main, '.codex', 'rules'));
    writeFileSync(join(main, '.codex', 'hooks.json'), HOOKS_JSON);
    writeFileSync(join(main, '.codex', 'hooks', 'production-guard.sh'), HOOK, { mode: 0o755 });
    writeFileSync(join(main, '.codex', 'rules', 'safety.rules'), RULES);
    if (denials) writeFileSync(join(main, '.codex', 'hooks', 'orbit-denials.json'), DENIALS);
  }
  git(main, 'add', '-A'); git(main, 'commit', '-qm', 'project');
  git(main, 'worktree', 'add', '-q', '-b', 'feat/lane', lane);
  const trust = (where, ...dirs) => { mkdirSync(where, { recursive: true }); writeFileSync(join(where, 'config.toml'), JSON.stringify(dirs)); };
  return { track, base, main, lane, home, defaultHome: join(home, '.codex'), installs, gitBin, env, git, trust, state: join(base, 'state', 'dispatch'),
    calls: () => lines(log), gitCalls: () => (existsSync(gitLog) ? readFileSync(gitLog, 'utf8').split('\n').filter(Boolean) : []) };
}

/** A headless launch through dispatch_headless's own launch(), unattended, its lines kept. */
function dispatch(f, { env = f.env(), flags = ['--dangerously-bypass-approvals-and-sandbox'], ...rest } = {}) {
  const said = [];
  try {
    const r = launch({ task: TASK, provider: 'codex', dir: f.lane, brief: 'brief', flags, root: f.state, env, say: l => said.push(l), ...rest });
    f.track(r.pid);
    return { ...r, said };
  }
  catch (e) { return { error: e, said }; }
}

/** The run folders under the state root, each with its run.json and exit.json. */
const runs = f => (existsSync(f.state) ? readdirSync(f.state).map(id => ({ id, dir: join(f.state, id),
  run: JSON.parse(readFileSync(join(f.state, id, 'run.json'), 'utf8')), exit: existsSync(join(f.state, id, 'exit.json')) ? JSON.parse(readFileSync(join(f.state, id, 'exit.json'), 'utf8')) : null })) : []); // safety-allow: exit.json is published whole by rename (writeAtomic)

/** Wait for a launched monitor's exit record. */
async function exited(dir, ms = 30_000) {
  const file = join(dir, 'exit.json');
  for (const end = Date.now() + ms; !existsSync(file) && Date.now() < end;) await new Promise(r => setTimeout(r, 50));
  assert.ok(existsSync(file), `the monitor in ${dir} published its exit`);
  return JSON.parse(readFileSync(file, 'utf8'));
}

test('fixed Codex: fixed fallback refuses an unrouted writable start whose lane does not pass in the home it runs in, even when main passes', async t => {
  const f = fixture(t);
  // The operator's default home trusts the main checkout only: a main-checkout pass cannot stand in for the lane.
  f.trust(f.defaultHome, f.main);
  const refused = dispatch(f);
  assert.ok(refused.error, 'the fixed start is refused');
  assert.match(refused.error.message, /project-guards-unavailable/);
  assert.equal(f.calls().filter(c => c.argv[0] === 'exec').length, 0, 'no model turn started');
  // Trust the lane in that same default home, and the same start passes, inspected in the lane under ~/.codex.
  f.trust(f.defaultHome, f.main, f.lane);
  const passed = dispatch(f);
  assert.ifError(passed.error);
  const exit = await exited(passed.log);
  assert.equal(exit.code, 0);
  const inspected = f.calls().filter(c => c.argv[0] === 'app-server');
  assert.ok(inspected.length >= 2, 'the dispatch and the monitor each inspected');
  for (const c of inspected) assert.deepEqual([realpathSync(c.cwd), c.home], [f.lane, f.defaultHome]);
  const turn = f.calls().filter(c => c.argv[0] === 'exec');
  assert.equal(turn.length, 1);
  assert.deepEqual([realpathSync(turn[0].cwd), turn[0].home], [f.lane, f.defaultHome]);
});

const BYPASS = ['--dangerously-bypass-approvals-and-sandbox'];
const HOOK_PATH = '.codex/hooks/production-guard.sh';

/** Run the headless monitor itself on a run folder, in `env`, and return its exit record. */
function monitor(f, dir, env) {
  const r = spawnExited(process.execPath, [DISPATCH, 'monitor', dir], { cwd: f.lane, env, encoding: 'utf8', timeout: 60_000 });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(readFileSync(join(dir, 'exit.json'), 'utf8'));
}

/** A run folder that has not started yet, from a dispatch's own record (`edit` changes its run.json): a start to come. */
function replay(f, from, edit = run => run) {
  const dir = join(f.state, `replay-${Math.random().toString(36).slice(2, 8)}`);
  mkdirSync(dir, { recursive: true });
  const run = edit({ ...JSON.parse(readFileSync(join(from, 'run.json'), 'utf8')), id: dir.split('/').pop(), pid: null });
  writeFileSync(join(dir, 'run.json'), JSON.stringify(run, null, 2));
  writeFileSync(join(dir, 'brief.md'), readFileSync(join(from, 'brief.md')));
  return dir;
}
const readRun = dir => JSON.parse(readFileSync(join(dir, 'run.json'), 'utf8'));
const refusalOf = fn => { try { fn(); return null; } catch (e) { assert.ok(e.refusal, e.stack); return e.refusal; } };
const both = (f, rel, body, mode) => { for (const root of [f.main, f.lane]) writeFileSync(join(root, rel), body, mode ? { mode } : undefined); };

test('fixed Codex: fixed fallback under shadow and automatic fallback, a relocated home, an unprotected project, read-only starts and the routed dedicated home', async t => {
  const decision = { outcome: 'selected', choice: { harness: 'codex', model: 'gpt-6-astra', effort: 'low' }, reasons: [] };
  for (const mode of ['shadow', 'automatic']) {
    const f = fixture(t, { config: { router: { mode } } });
    f.trust(f.defaultHome, f.main);
    const refused = dispatch(f, { decision, gates: {} });
    assert.match(refused.error?.message ?? '', /project-guards-unavailable/, `${mode} runs fixed, so it is checked`);
    f.trust(f.defaultHome, f.lane);
    const passed = dispatch(f, { decision, gates: {} });
    assert.ifError(passed.error);
    assert.equal(readRun(passed.log).route, undefined, `${mode} ran the fixed configuration`);
    assert.equal((await exited(passed.log)).code, 0);
  }
  // A relocated CODEX_HOME is the home inspected: trust in ~/.codex does not count for it.
  const r = fixture(t), relocated = join(r.base, 'relocated');
  r.trust(r.defaultHome, r.lane); r.trust(relocated, r.main);
  assert.match(dispatch(r, { env: r.env({ CODEX_HOME: relocated }) }).error?.message ?? '', /project-guards-unavailable/);
  r.trust(relocated, r.lane);
  const moved = dispatch(r, { env: r.env({ CODEX_HOME: relocated }) });
  assert.ifError(moved.error);
  await exited(moved.log);
  assert.ok(r.calls().filter(c => ['app-server', 'exec'].includes(c.argv[0])).slice(-3).every(c => c.home === relocated));
  assert.equal(readRun(moved.log).project_guards.home, relocated);
  // An unprotected project has nothing to inspect; the executable is still the one resolved for the start.
  const u = fixture(t, { controls: false });
  const open = dispatch(u);
  assert.ifError(open.error);
  await exited(open.log);
  assert.equal(u.calls().filter(c => c.argv[0] === 'app-server').length, 0);
  assert.equal(readRun(open.log).codex_executable.executable, u.installs.a.real);
  assert.equal(readRun(open.log).project_guards, undefined);
  // A read-only start writes nothing, so it is not checked.
  const ro = fixture(t);
  const readOnly = dispatch(ro, { flags: ['--sandbox', 'read-only'] });
  assert.ifError(readOnly.error);
  await exited(readOnly.log);
  assert.equal(ro.calls().filter(c => c.argv[0] === 'app-server').length, 0);
  // The routed requirement stays: a dedicated worker home, never ~/.codex, even where ~/.codex would pass.
  ro.trust(ro.defaultHome, ro.lane);
  assert.throws(() => requireProjectGuards({ harness: 'codex', cwd: ro.lane, main: ro.main, workerHome: ro.defaultHome, env: ro.env() }), /separate Codex worker home/);
  assert.match(refusalOf(() => verifyCodexStart({ cwd: ro.lane, main: ro.main, env: ro.env(), routed: true, home: ro.defaultHome })).cause, /separate Codex worker home/);
  const worker = join(ro.base, 'worker');
  ro.trust(worker, ro.lane);
  assert.equal(requireProjectGuards({ harness: 'codex', cwd: ro.lane, main: ro.main, workerHome: worker, env: ro.env() }), true);
  assert.equal(verifyCodexStart({ cwd: ro.lane, main: ro.main, env: ro.env(), routed: true, home: worker }).protected, true);
});

test('fixed Codex: same executable for version, inspection, rules and spawn; a PATH or symlink change before start never runs under the earlier proof', async t => {
  const f = fixture(t);
  f.trust(f.defaultHome, f.lane);
  const first = dispatch(f);
  assert.ifError(first.error);
  await exited(first.log);
  const recorded = readRun(first.log).codex_executable;
  assert.deepEqual([recorded.path, recorded.executable, recorded.version], [join(f.installs.a.bin, 'codex'), f.installs.a.real, 'codex-cli 0.170.0']);
  assert.deepEqual([...new Set(f.calls().map(c => c.exe))], [f.installs.a.real], 'every call of the start came from the one resolved file');
  for (const kind of ['--version', 'app-server', 'execpolicy', 'exec']) assert.ok(f.calls().some(c => c.argv[0] === kind), kind);
  // Install B first on PATH: B is what resolves, answers, is inspected and spawns.
  const pathB = `${f.installs.b.bin}:${f.installs.a.bin}:${f.gitBin}:/usr/bin:/bin`, envB = f.env({ PATH: pathB });
  const seen = f.calls().length;
  const second = dispatch(f, { env: envB });
  assert.ifError(second.error);
  await exited(second.log);
  assert.equal(readRun(second.log).codex_executable.version, 'codex-cli 0.160.0');
  assert.deepEqual([...new Set(f.calls().slice(seen).map(c => c.exe))], [f.installs.b.real]);
  // PATH changed between dispatch (A inspected) and start: the monitor resolves B and refuses before B runs anything but --version.
  const pending = replay(f, first.log), before = f.calls().length;
  const exit = monitor(f, pending, envB);
  assert.deepEqual([exit.state, exit.refusal.code, exit.refusal.executable.executable, exit.refusal.executable.version],
    ['refused', 'codex-executable-changed', f.installs.b.real, 'codex-cli 0.160.0']);
  assert.equal(f.calls().slice(before).filter(c => c.argv[0] === 'exec').length, 0, 'the other binary never ran a turn');
  assert.equal(readRun(pending).codex_executable_refused.version, 'codex-cli 0.160.0', 'the run record names the refused executable');
  // The same name, relinked to the other install: also a different binary.
  unlinkSync(join(f.installs.a.bin, 'codex'));
  symlinkSync(f.installs.b.real, join(f.installs.a.bin, 'codex'));
  const relinked = monitor(f, replay(f, first.log), f.env());
  assert.deepEqual([relinked.refusal.code, relinked.refusal.executable.path, relinked.refusal.executable.executable],
    ['codex-executable-changed', join(f.installs.a.bin, 'codex'), f.installs.b.real]);
  // A new start inspects the new identity before using it, and spawns exactly that file.
  const third = dispatch(f), mark = f.calls().length;
  assert.ifError(third.error);
  await exited(third.log);
  assert.equal(readRun(third.log).codex_executable.executable, f.installs.b.real);
  assert.deepEqual([...new Set(f.calls().slice(mark - 4).filter(c => c.argv[0] === 'exec').map(c => c.exe))], [f.installs.b.real]);
});

test('fixed Codex: monitor recheck at the last boundary, for fresh and older records, between attempts and for a reopened session', async t => {
  const f = fixture(t);
  f.trust(f.defaultHome, f.lane);
  const first = dispatch(f);
  assert.ifError(first.error);
  await exited(first.log);
  // A hook edited after dispatch, identically in both checkouts, so only the dispatch's own record can tell.
  both(f, HOOK_PATH, HOOK.replace('protected branch', 'protected ref'), 0o755);
  const before = f.calls().length;
  const changed = monitor(f, replay(f, first.log), f.env());
  assert.deepEqual([changed.state, changed.refusal.code, changed.refusal.control], ['refused', 'controls-changed', '.codex']);
  assert.equal(f.calls().slice(before).filter(c => c.argv[0] === 'exec').length, 0);
  both(f, HOOK_PATH, HOOK, 0o755);
  // A record from before these fields is inspected all the same: the lane untrusted here refuses it.
  const older = run => { delete run.codex_executable; delete run.project_guards; return run; };
  f.trust(f.defaultHome, f.main);
  const refused = monitor(f, replay(f, first.log, older), f.env());
  assert.deepEqual([refused.state, refused.refusal.code], ['refused', 'project-guards-unavailable']);
  f.trust(f.defaultHome, f.lane);
  const resumed = replay(f, first.log, older);
  assert.equal(monitor(f, resumed, f.env()).code, 0);
  assert.equal(readRun(resumed).codex_executable.executable, f.installs.a.real, 'the monitor recorded what it inspected and spawned');
  assert.deepEqual(readRun(resumed).project_guards.monitor.attempts.map(a => a.outcome), ['pass']);
  // Between attempts: a continuation after the lane's hook changed is refused at its own dispatch.
  writeFileSync(join(f.lane, HOOK_PATH), `${HOOK}# edited\n`, { mode: 0o755 });
  assert.match(dispatch(f).error?.message ?? '', /differs from the reviewed \.codex\/hooks\/production-guard\.sh/);
  // A session reopened through the interactive client is inspected again; with no one to answer, nothing starts.
  const err = [];
  assert.equal(siteMain(['codex', f.lane, '--writable', '--site', 'interactive'], { env: f.env(), out: () => {}, err: s => err.push(s), ask: () => null }), 3);
  assert.match(err.join(''), /project-guards-cancelled/);
});

test('fixed Codex: offline denials from the reviewed hook and the resolved execpolicy, with no Git and no model turn', t => {
  const f = fixture(t);
  f.trust(f.defaultHome, f.lane);
  const passed = verifyCodexStart({ cwd: f.lane, main: f.main, flags: BYPASS, env: f.env() });
  assert.equal(passed.protected, true);
  const policy = f.calls().filter(c => c.argv[0] === 'execpolicy' && !c.argv.includes('orbit-policy-readiness'));
  assert.deepEqual(policy.map(c => [c.exe, realpathSync(c.cwd), c.argv]), [[f.installs.a.real, f.lane,
    ['execpolicy', 'check', '--rules', join(f.lane, '.codex/rules/safety.rules'), '--', 'git', 'push', '--force', 'origin', 'main']]]);
  assert.equal(f.calls().filter(c => c.argv[0] === 'exec').length, 0, 'zero model turns');
  assert.deepEqual(f.gitCalls().filter(c => !c.startsWith('--no-optional-locks status')), [], 'zero Git invocations from the probes; no push ran');
  const refusal = extra => refusalOf(() => verifyCodexStart({ cwd: f.lane, main: f.main, env: f.env(extra) }));
  // The hook: allowing, refusing without the reason, and crashing all fail, and a failure is never retried.
  for (const [body, re] of [['#!/bin/sh\ncat >/dev/null\nexit 0\n', /allowed it/], ['#!/bin/sh\ncat >/dev/null\necho nope >&2\nexit 2\n', /without "BLOCKED: force push"/],
    ['#!/bin/sh\nkill -9 $$\n', /signal SIGKILL/], ['#!/bin/sh\ncat >/dev/null\necho "BLOCKED: force push" >&2\nexit 1\n', /exited 1, not exit 2/]]) {
    both(f, HOOK_PATH, body, 0o755);
    const r = refusal();
    assert.match(r.cause, re);
    assert.equal(r.control, HOOK_PATH);
    assert.deepEqual(r.attempts.map(a => a.outcome), ['fail']);
  }
  both(f, HOOK_PATH, HOOK, 0o755);
  // The policy: a warning, an unreadable answer, a crash and an unrelated failure all fail.
  for (const [mode, re] of [['warn', /it warned/], ['garbage', /unreadable/], ['crash', /crashed/], ['fail', /exited 3/]]) {
    const r = refusal({ FIXTURE_POLICY: mode });
    assert.match(r.cause, re, mode);
    assert.equal(r.control, '.codex/rules/safety.rules');
  }
  // An allow, an empty match and another rule's match fail too.
  for (const [rules, re] of [['prefix_rule(pattern=["git", "push", "--force"], decision="prompt", justification="ask")\n', /answered prompt/],
    ['prefix_rule(pattern=["rm", "-rf"], decision="forbidden", justification="no")\n', /matched no rule/],
    ['prefix_rule(pattern=["git", "push"], decision="forbidden", justification="no push")\n', /no forbidden rule matched git push --force/]]) {
    both(f, '.codex/rules/safety.rules', rules);
    assert.match(refusal().cause, re);
  }
  both(f, '.codex/rules/safety.rules', RULES);
  // Only reviewed controls run: a declaration naming a script outside .codex is refused, and it is never executed.
  both(f, '.codex/hooks/orbit-denials.json', JSON.stringify({ denials: [{ ...JSON.parse(DENIALS).denials[0], hook: 'scripts/guard.sh' }] }));
  assert.match(refusal().cause, /must name a reviewed \.codex hook/);
  assert.equal(f.calls().filter(c => c.argv[0] === 'exec').length, 0);
});

test('fixed Codex: offline denial crash probe reports signal SIGKILL even when stdin hits EPIPE', t => {
  const f = fixture(t);
  f.trust(f.defaultHome, f.lane);
  const controls = ['hooks.json', 'hooks/orbit-denials.json', 'hooks/production-guard.sh', 'rules/safety.rules'];
  const runProbe = result => offlineDenials({ cwd: f.lane, main: f.main, controls, home: f.defaultHome, env: f.env(),
    executable: f.installs.a.real, timeoutMs: 4000, probe: () => result });
  // Direct unit check: Linux spawnSync sets both signal SIGKILL and error.code EPIPE when a hook self-kills before reading stdin.
  const sigkillEpipe = refusalOf(() => runProbe({ status: null, signal: 'SIGKILL', error: Object.assign(new Error('spawnSync hook EPIPE'), { code: 'EPIPE' }), stdout: '', stderr: '' }));
  assert.equal(sigkillEpipe.cause, '.codex/hooks/production-guard.sh did not refuse git push --force origin main: signal SIGKILL, not exit 2');
  assert.equal(sigkillEpipe.control, HOOK_PATH);
  // Timeout handling still precedes hook.signal so inspectNative retries timeouts instead of failing immediately.
  assert.throws(() => runProbe({ status: null, signal: 'SIGKILL', error: Object.assign(new Error('spawnSync hook ETIMEDOUT'), { code: 'ETIMEDOUT' }), stdout: '', stderr: '' }),
    { code: 'ETIMEDOUT' });
  // Failure modes without a signal still report hook.error (code, else message).
  const enoent = refusalOf(() => runProbe({ status: null, signal: null, error: Object.assign(new Error('spawnSync hook ENOENT'), { code: 'ENOENT' }), stdout: '', stderr: '' }));
  assert.equal(enoent.cause, '.codex/hooks/production-guard.sh did not refuse git push --force origin main: ENOENT, not exit 2');
  const plainErr = refusalOf(() => runProbe({ status: null, signal: null, error: new Error('hook spawn failed'), stdout: '', stderr: '' }));
  assert.equal(plainErr.cause, '.codex/hooks/production-guard.sh did not refuse git push --force origin main: hook spawn failed, not exit 2');
  // Real spawnSync reproduction: overflow the stdin pipe buffer while the hook self-kills with SIGKILL.
  both(f, HOOK_PATH, '#!/bin/sh\nkill -9 $$\n', 0o755);
  const bigDenial = { ...JSON.parse(DENIALS).denials[0], command: ['git', 'push', '--force', 'origin', 'main', 'x'.repeat(131072)] };
  both(f, '.codex/hooks/orbit-denials.json', JSON.stringify({ denials: [bigDenial] }));
  const r = refusalOf(() => verifyCodexStart({ cwd: f.lane, main: f.main, env: f.env() }));
  assert.equal(r.cause.slice(r.cause.lastIndexOf(': ')), ': signal SIGKILL, not exit 2');
  assert.equal(r.control, HOOK_PATH);
  assert.deepEqual(r.attempts.map(a => a.outcome), ['fail']);
});

test('fixed Codex: attendance: timeouts retried and recorded, unattended starts refused, an operator-opened session asked once', async t => {
  const f = fixture(t);
  f.trust(f.defaultHome, f.lane);
  const hang = join(f.defaultHome, 'hang'), slow = { ORBIT_GUARD_TIMEOUT_MS: '500' };
  writeFileSync(hang, '2');
  assert.deepEqual(verifyCodexStart({ cwd: f.lane, main: f.main, env: f.env(slow) }).attempts.map(a => a.outcome), ['timeout', 'timeout', 'pass']);
  writeFileSync(hang, '1');
  const recorded = dispatch(f, { env: f.env(slow) });
  assert.ifError(recorded.error);
  assert.deepEqual(readRun(recorded.log).project_guards.attempts.map(a => a.outcome), ['timeout', 'pass'], 'the run record keeps every attempt');
  await exited(recorded.log);
  writeFileSync(hang, 'always');
  const late = refusalOf(() => verifyCodexStart({ cwd: f.lane, main: f.main, env: f.env(slow) }));
  assert.deepEqual([late.code, late.attempts.map(a => a.outcome)], ['inspection-timeout', ['timeout', 'timeout', 'timeout']]);
  rmSync(hang);
  // A failed check is never retried into a pass.
  f.trust(f.defaultHome, f.main);
  const calls = f.calls().filter(c => c.argv[0] === 'app-server').length;
  assert.deepEqual(refusalOf(() => verifyCodexStart({ cwd: f.lane, main: f.main, env: f.env() })).attempts.map(a => a.outcome), ['fail']);
  assert.equal(f.calls().filter(c => c.argv[0] === 'app-server').length, calls + 1);
  // Unattended: a BATCH unit, a headless site, an unattended session's own shell and a headless dispatch are refused, and
  // the terminal is never asked, even where one would say yes.
  const asked = [];
  const site = (args, { env = f.env(), answer = 'yes' } = {}) => {
    const err = [];
    const code = siteMain(['codex', f.lane, '--writable', ...args], { env, out: () => {}, err: s => err.push(s), ask: p => { asked.push(p); return answer; } });
    return { code, err: err.join('') };
  };
  assert.equal(site(['--site', 'batch', '--run', 'r1', '--unit', '1']).code, 3);
  assert.equal(site(['--site', 'headless']).code, 3);
  assert.equal(site(['--site', 'interactive'], { env: f.env({ ORBIT_HEADLESS: '1' }) }).code, 3);
  assert.equal(asked.length, 0);
  assert.match(dispatch(f).error?.message ?? '', /project-guards-unavailable/);
  // Operator-opened: the failed control, worktree and executable are shown; a no, an empty line and no answer launch nothing.
  for (const answer of ['no', '', null]) assert.equal(site(['--site', 'interactive'], { answer }).code, 3);
  assert.equal(asked.length, 3);
  assert.match(asked[0], /control: +\.codex\//);
  assert.ok(asked[0].includes(`worktree:   ${f.lane}`) && asked[0].includes(`executable: ${f.installs.a.real} (codex-cli 0.170.0)`), asked[0]);
  // A deliberate yes continues this one launch, and grants nothing: no trust, no gate, and the next start still refuses.
  const homeBefore = readdirSync(f.defaultHome).map(n => [n, readFileSync(join(f.defaultHome, n), 'utf8')]);
  const orbitBefore = readdirSync(join(f.main, '.orbit'), { recursive: true }).sort();
  const yes = site(['--site', 'interactive'], { answer: 'yes' });
  assert.equal(yes.code, 0);
  assert.match(yes.err, /project-guards-attended/);
  assert.deepEqual(readdirSync(f.defaultHome).map(n => [n, readFileSync(join(f.defaultHome, n), 'utf8')]), homeBefore);
  assert.ok(!readdirSync(join(f.main, '.orbit'), { recursive: true }).some(n => /gate/i.test(n) && !orbitBefore.includes(n)), 'no gate record was written');
  assert.equal(site(['--site', 'batch', '--run', 'r1', '--unit', '1']).code, 3);
  assert.match(dispatch(f).error?.message ?? '', /project-guards-unavailable/);
});

test('fixed Codex: drift attribution across main, merge base, lane HEAD and working tree, never waiving a refusal', t => {
  const commit = (f, root, rel, body, message) => { writeFileSync(join(root, rel), body, { mode: 0o755 }); f.git(root, 'add', '-A'); f.git(root, 'commit', '-qm', message); };
  const check = (f, scope = null) => refusalOf(() => verifyCodexStart({ cwd: f.lane, main: f.main, env: f.env(), scope }));
  const row = r => r.drift.paths.find(p => p.path === HOOK_PATH);
  // Merely behind, with identical controls: passes.
  const behind = fixture(t);
  behind.trust(behind.defaultHome, behind.lane);
  commit(behind, behind.main, 'NOTES.md', 'unrelated\n', 'unrelated');
  assert.equal(check(behind), null);
  // Upstream-only: main changed the hook after the merge base; the lane is behind.
  const up = fixture(t);
  up.trust(up.defaultHome, up.lane);
  commit(up, up.main, HOOK_PATH, `${HOOK}# upstream\n`, 'upstream hook');
  const head = up.git(up.lane, 'rev-parse', 'HEAD');
  let r = check(up);
  assert.deepEqual([row(r).category, row(r).intent, r.drift.behind], ['upstream-only', 'upstream', 1]);
  assert.match(r.cause, /upstream-only: main changed it after this branch's merge base/);
  assert.equal(up.git(up.lane, 'rev-parse', 'HEAD'), head, 'the lane is neither rewritten nor rebased');
  // Task-side: the lane's own commit; intentional only where the task's declared scope covers it. Both refuse.
  const task = fixture(t);
  task.trust(task.defaultHome, task.lane);
  commit(task, task.lane, HOOK_PATH, `${HOOK}# task\n`, 'task hook');
  r = check(task);
  assert.deepEqual([row(r).category, row(r).intent], ['task-side', 'unknown']);
  r = check(task, ['.codex/**']);
  assert.deepEqual([row(r).category, row(r).intent], ['task-side', 'declared']);
  assert.match(r.cause, /intent declared by the task scope/);
  // A behind branch and a task edit together: still task-side, and the report says how far behind.
  commit(task, task.main, 'NOTES.md', 'unrelated\n', 'unrelated');
  r = check(task);
  assert.deepEqual([row(r).category, r.drift.behind], ['task-side', 1]);
  // Mixed: both sides changed it.
  const mixed = fixture(t);
  commit(mixed, mixed.main, HOOK_PATH, `${HOOK}# main\n`, 'main hook');
  commit(mixed, mixed.lane, HOOK_PATH, `${HOOK}# lane\n`, 'lane hook');
  assert.equal(row(check(mixed)).category, 'mixed');
  // Uncommitted: only the lane's working tree.
  const loose = fixture(t);
  writeFileSync(join(loose.lane, HOOK_PATH), `${HOOK}# loose\n`, { mode: 0o755 });
  r = check(loose);
  assert.deepEqual([row(r).category, row(r).intent], ['uncommitted', 'unknown']);
  // An added control the main checkout lacks is attributed the same way.
  const added = fixture(t);
  commit(added, added.lane, '.codex/rules/extra.rules', RULES, 'extra rules');
  r = check(added);
  assert.match(r.cause, /unreviewed \.codex\/rules\/extra\.rules \(task-side/);
  // Unverifiable: no history to attribute it with.
  const plain = realpathSync(mkdtempSync(join(tmpdir(), 'fixed-codex-plain-')));
  t.after(() => rmSync(plain, { recursive: true, force: true }));
  for (const [dir, tail] of [['a', ''], ['b', '# b\n']]) { mkdirSync(join(plain, dir, '.codex', 'hooks'), { recursive: true }); writeFileSync(join(plain, dir, HOOK_PATH), HOOK + tail); }
  const unknown = controlDrift({ main: join(plain, 'a'), cwd: join(plain, 'b'), env: hermeticEnv() });
  assert.deepEqual(unknown.paths.map(p => [p.path, p.category, p.intent]), [[HOOK_PATH, 'unverifiable', 'unknown']]);
});

test('fixed Codex: infrastructure refusal through the run, status, drain ledger and report, without spending an attempt', async t => {
  const f = fixture(t);
  f.trust(f.defaultHome, f.main);
  assert.ok(dispatch(f).error);
  const [refused] = runs(f);
  assert.deepEqual([refused.exit.state, refused.exit.refusal.kind, refused.exit.refusal.code], ['refused', 'infrastructure', 'project-guards-unavailable']);
  assert.match(refused.exit.refusal.control, /^\.codex\//);
  assert.ok(refused.exit.refusal.action && refused.exit.refusal.condition);
  assert.equal(refused.run.codex_executable.version, 'codex-cli 0.170.0', 'the refusal names the executable it knew');
  // Status reads the same reason.
  const listed = listRuns(f.state);
  assert.equal(listed[0].refusal.code, 'project-guards-unavailable');
  assert.match(statusText(listed), /refused project-guards-unavailable \(\.codex\//);
  // The drain: an uncounted attempt that holds the task while its condition is unchanged, also after a restart.
  assert.deepEqual(infrastructureRefusal(refused.exit), refused.exit.refusal);
  const ledger = join(f.base, 'attempts.jsonl');
  writeFileSync(ledger, `${JSON.stringify({ n: 1, task: TASK, attempt: 1, at: '2026-12-05T00:00:00Z', outcome: INFRA_REFUSED, refusal: refused.exit.refusal, worktree: f.lane })}\n`);
  // The drain reads the condition from another PATH than the dispatch's: the refusal's own home and executable decide.
  const conditionOf = r => guardCondition({ main: f.main, cwd: r.worktree, env: hermeticEnv({ HOME: f.home, PATH: '/usr/bin:/bin' }), home: r.home, executable: r.executable?.path });
  const task = { id: TASK, status: 'TODO', owner: 'agent', depends_on: [], kind: 'docs',
    acceptance_criteria: [{ id: 'AC1', covers: 'docs-accurate', check: { command: 'true' } }, { id: 'AC2', covers: 'suite-green', check: { command: 'true' } }] };
  const judge = rows => classify({ scope: { members: [TASK], folded: [] }, rows: [task], statusOf: () => 'TODO', attempts: rows,
    infrastructure: id => infrastructureHold(rows, id, { conditionOf }), refusals: () => 0 }).get(TASK);
  const restarted = lines(ledger);
  let state = judge(restarted);
  assert.deepEqual([state.state, state.step, state.reasons[0].code, state.reasons[0].control], ['blocked', 'infrastructure', 'infrastructure_refused', refused.exit.refusal.control]);
  assert.deepEqual(launchOrder(new Map([[TASK, state]]), []), [], 'the same unresolved condition is not dispatched again');
  // Twice refused is still no failure and no retry.
  assert.equal(judge([...restarted, { ...restarted[0], n: 2 }]).state, 'blocked');
  // The report names the control and the cause.
  const report = reportText({ drain: 'd', initiative: { id: 'EN-X', title: 'x' }, live: false, complete: false, ended_by: 'drained', ended: 'now', started: 'then',
    counts: { members: 1, folded_in: 0 }, spend_usd: 0, grant: 'g', grant_sha256: 's', landed: [], failed: [], pending: [], found: [], limit_warnings: [], holds: [],
    blocked: [{ id: TASK, title: 't', scope: 'member', reasons: state.reasons, evidence: [] }] });
  assert.match(report, /infrastructure_refused: project-guards-unavailable: \.codex\//);
  // The operator fixes it (trusts the lane in that home): the condition changed, the task is free, still on its first attempt.
  f.trust(f.defaultHome, f.main, f.lane);
  assert.equal(judge(restarted).state, 'free');
  // A refusal at the monitor settles the same way, and gives back the Router attempt it began: no recovery is spent.
  const passed = dispatch(f);
  assert.ifError(passed.error);
  await exited(passed.log);
  const artifact = `${f.lane}:${TASK}`;
  beginAttempt({ main: f.main, artifact, id: 'launch-1', choice: { harness: 'codex', model: 'gpt-6-astra', effort: 'low' }, acceptance: [], branch: 'feat/lane', grant: 'g' });
  f.trust(f.defaultHome, f.main);
  const exit = monitor(f, replay(f, passed.log, run => ({ ...run, recovery: { main: f.main, artifact, id: 'launch-1', acceptance: [] } })), f.env());
  assert.deepEqual([exit.state, exit.refusal.kind], ['refused', 'infrastructure']);
  assert.deepEqual(endedOutcome({ exit, done: false }).outcome, INFRA_REFUSED);
  assert.equal(readAttempts(f.main, artifact).attempts.length, 0, 'the refused start spent no worker attempt');
  // A real failure after the worker started still counts.
  const failure = { n: 2, task: TASK, attempt: 1, at: '2026-12-05T01:00:00Z', ended: '2026-12-05T01:10:00Z', ...endedOutcome({ exit: { code: 1, ended: 'x' }, done: false }) };
  assert.equal(failure.outcome, 'ended');
  assert.equal(judge([...restarted, failure]).state, 'retry');
});

test('fixed Codex: same executable through the interactive codex wrapper, which starts nothing when a check fails unanswered', { skip: spawnExited('sh', ['-c', 'command -v zsh']).status !== 0 && 'zsh is not installed' }, t => {
  const f = fixture(t);
  const stubs = ['_agent_guard', '_agent_reserve', '_agent_term', '_agent_tab_record', '_agent_tint', '_agent_retitle', '_tab_watch', '_agent_ops_hint', '_yolo_flags', '_plan_companion', '_wt_auto_trigger']
    .map(fn => `${fn}() { return 0; }`).join('\n');
  // detached: no controlling terminal, so a refusal has nobody to ask, as for a reopened session nobody is watching.
  const wrapper = () => spawnExited('zsh', ['-f', '-c', `source ${JSON.stringify(join(ROOT, 'ops', 'agents.zsh'))}\n${stubs}\n_agent_launch codex ${JSON.stringify(f.lane)} --dangerously-bypass-approvals-and-sandbox resume`],
    { cwd: f.lane, encoding: 'utf8', timeout: 60_000, detached: true, env: f.env({ ORBIT_HOME: ROOT, TMPDIR: f.base, PATH: `${f.installs.a.bin}:${f.gitBin}:${join(process.execPath, '..')}:/usr/bin:/bin` }) });
  f.trust(f.defaultHome, f.main);
  const refused = wrapper();
  assert.match(refused.stderr, /project-guards-unavailable/, refused.stderr);
  assert.match(refused.stderr, /not started: the router refused this launch/);
  assert.equal(f.calls().filter(c => c.argv.includes('resume')).length, 0, 'the reopened session did not start');
  f.trust(f.defaultHome, f.lane);
  const started = wrapper();
  const ran = f.calls().filter(c => c.argv.includes('resume'));
  assert.equal(ran.length, 1, started.stderr);
  assert.equal(ran[0].exe, f.installs.a.real, 'the wrapper ran the file launch-site inspected');
});
