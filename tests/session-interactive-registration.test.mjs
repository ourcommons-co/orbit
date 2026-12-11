// Interactive launches show a spoken session name, and hand-started conversations register explicitly
// (EN-MX5G8H29ICER; docs/PROVIDERS.md, "Interactive launches and hand-started sessions"). The real launcher
// (_agent_launch in ops/agents.zsh), the real provider hooks, ops/dispatch_bg.mjs, ops/mirror_dispatch.mjs and
// `orbit session` run against a scratch adopted project and scratch provider homes; only the provider CLIs are stubs.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { appendFileSync, chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { identifySelf, readStore, registerSession, resolveProjectState } from '../lib/session-names.mjs';
import { projectDir } from '../plugin/lib/claude-paths.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';

const ROOT = realpathSync(join(import.meta.dirname, '..'));
const ORBIT = join(ROOT, 'bin', 'orbit');
const AGENTS = join(ROOT, 'ops', 'agents.zsh');
const HOOKS = {
  claude: join(ROOT, 'plugin', 'hooks', 'session-name.mjs'),
  codex: join(ROOT, 'codex', 'hooks', 'session-start.mjs'),
  antigravity: join(ROOT, 'plugin', 'antigravity', 'orbit', 'hooks', 'session-start.mjs'),
};
const NO_ZSH = spawnExited('sh', ['-c', 'command -v zsh']).status === 0 ? false : 'zsh is not installed here';
const UUID_A = '11111111-2222-4333-8444-5555555555a1';
const UUID_B = '11111111-2222-4333-8444-5555555555b2';
const UUID_C = '11111111-2222-4333-8444-5555555555c3';
const THREAD = '01a0f000-0000-7000-8000-0000000000d4';
const MIRROR_ID = 'c3334ad2c1634cf0ba526ac94e72190c';
const TASK = 'T-ABCDEFGHIJKL Fixture task';

function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'session-interactive-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home'), bin = join(root, 'bin'), main = join(root, 'alpha'), tmp = join(root, 'tmp');
  for (const d of [home, bin, main, tmp, join(home, '.mirror')]) mkdirSync(d, { recursive: true });
  const env = withoutOrbitEnv(hermeticEnv({
    HOME: home, CLAUDE_CONFIG_DIR: join(home, '.claude'), CODEX_HOME: join(home, '.codex'), TMPDIR: tmp, ORBIT_HOME: ROOT,
    PATH: `${bin}${delimiter}${process.env.PATH}`, // path-allow: zsh, git and node run the launcher with stand-in provider CLIs
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(home, '.gitconfig'),
    GIT_AUTHOR_NAME: 'Fixture', GIT_AUTHOR_EMAIL: 'fixture@localhost.invalid', GIT_COMMITTER_NAME: 'Fixture', GIT_COMMITTER_EMAIL: 'fixture@localhost.invalid',
  }));
  const git = (...a) => { const r = spawnExited('git', a, { cwd: main, env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
  git('init', '-q', '-b', 'main', main); hermeticGit(main, { env });
  writeFileSync(join(main, '.gitignore'), '.claude/\n.orbit/*\n!.orbit/config.json\n');
  adoptFixture(main, { base: 'main', backlog: false, chain: false, adapter: false, extra: { name: 'alpha', worktrees: { autoClean: false } } });
  git('add', '.gitignore', '.orbit/config.json'); git('commit', '-q', '-m', 'init');
  const trees = {};
  for (const wt of ['wt-a', 'wt-b']) { git('worktree', 'add', '-q', '-b', `feat/${wt}`, join(root, wt), 'main'); trees[wt] = realpathSync(join(root, wt)); }
  return { root, home, bin, main: realpathSync(main), trees, env, tmp };
}

const orbit = (f, args, { cwd = f.trees['wt-b'], env = {} } = {}) =>
  spawnExited(ORBIT, ['session', ...args], { cwd, env: { ...f.env, ...env }, encoding: 'utf8', timeout: 30_000 });
const json = (r) => { assert.ok(r.stdout.trim(), `no JSON on stdout: ${r.stderr}`); return JSON.parse(r.stdout); };
const store = (f) => readStore(resolveProjectState({ cwd: f.main, env: f.env }));

function writeJsonl(file, ...rows) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
}
const claudeTurn = (f, cwd, id) => writeJsonl(join(projectDir(cwd, f.env), `${id}.jsonl`), { type: 'user', sessionId: id, cwd, isSidechain: false });
const codexRollout = (home, cwd, id) => writeJsonl(join(home, 'sessions', '2026', '12', '08', `rollout-2026-12-08T00-00-00-${id}.jsonl`),
  { type: 'session_meta', payload: { id, cwd, source: 'cli' } });
function mirrorTurn(f, cwd, id, model = 'Beam-1.0-501B-A23B') {
  const db = new DatabaseSync(join(f.home, '.mirror', 'cli.db'));
  db.exec('CREATE TABLE IF NOT EXISTS cli_user_messages (conversation_id TEXT NOT NULL, entry_id TEXT NOT NULL, sequence INTEGER NOT NULL, timestamp TEXT NOT NULL, content TEXT NOT NULL, cwd TEXT NOT NULL, git_key TEXT, model TEXT NOT NULL, PRIMARY KEY (conversation_id, entry_id))');
  db.prepare('INSERT OR REPLACE INTO cli_user_messages VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(id, 'u1', 1, '2026-12-08T00:00:00.000Z', 'hello', cwd, null, model);
  db.close();
}

/**
 * A stand-in provider CLI. It records its argv and the launch variables it inherited, then, as the real client would,
 * runs its provider's real startup hook with that provider's hook input shape (STUB_HOOK=1; absent otherwise) and
 * records a native turn (STUB_TURN=1) under the ID it was given or chose.
 */
function stub(f, tool) {
  const file = join(f.bin, tool === 'antigravity' ? 'agy' : tool);
  writeFileSync(file, `#!${process.execPath}
(async () => {
  const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process'), { randomUUID } = require('crypto');
  const argv = process.argv.slice(2), cwd = fs.realpathSync(process.cwd()), tool = ${JSON.stringify(tool)};
  const bg = argv.includes('--bg');
  const id = tool === 'claude' ? (argv.includes('--session-id') ? argv[argv.indexOf('--session-id') + 1] : randomUUID())
    : (process.env.STUB_ID || randomUUID());
  const log = path.join(${JSON.stringify(f.root)}, 'calls.jsonl');
  fs.appendFileSync(log, JSON.stringify({ tool, argv, cwd, id, ref: process.env.ORBIT_SESSION_LAUNCH_REF ?? null, name: process.env.ORBIT_SESSION_NAME ?? null }) + '\\n');
  if (process.env.STUB_HOOK === '1' && !bg) {
    const input = tool === 'claude' ? { session_id: id, cwd, hook_event_name: 'SessionStart', source: 'startup' }
      : tool === 'codex' ? { cwd, session_id: id, hook_event_name: 'SessionStart', source: 'startup' }
      : { cwd, conversationId: id, workspacePaths: [cwd] };
    const r = spawnSync(process.execPath, [${JSON.stringify(HOOKS)}[tool]], { input: JSON.stringify(input), encoding: 'utf8' });
    fs.appendFileSync(path.join(${JSON.stringify(f.root)}, 'hooks.jsonl'), JSON.stringify({ tool, id, out: r.stdout }) + '\\n');
  }
  if (process.env.STUB_TURN === '1') {
    const write = (file, row) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(row) + '\\n'); };
    if (tool === 'claude') {
      const { projectDir } = await import(${JSON.stringify(pathToFileURL(join(ROOT, 'plugin/lib/claude-paths.mjs')).href)});
      write(path.join(projectDir(cwd, process.env), id + '.jsonl'), { type: 'user', sessionId: id, cwd, isSidechain: false });
    } else if (tool === 'codex') {
      write(path.join(process.env.CODEX_HOME, 'sessions', '2026', '12', '08', 'rollout-2026-12-08T00-00-00-' + id + '.jsonl'), { type: 'session_meta', payload: { id, cwd, source: 'cli' } });
    }
  }
  if (bg) {
    // Claude --bg: the daemon (reused, so without this shell's environment) hosts the session; the client prints its job.
    const job = 'job' + process.pid;
    const jobDir = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(process.env.HOME, '.claude'), 'jobs', job);
    fs.mkdirSync(jobDir, { recursive: true });
    fs.writeFileSync(path.join(jobDir, 'state.json'), JSON.stringify({ state: 'done', sessionId: id, ended: new Date().toISOString() }));
    process.stdout.write('Started background job ' + job + '\\n');
  }
})().catch((e) => { console.error(e); process.exit(1); });
`);
  chmodSync(file, 0o755);
}

const STUBS = ['_agent_guard', '_agent_reserve', '_agent_term', '_agent_tab_record', '_agent_tint', '_agent_retitle', '_tab_watch', '_agent_ops_hint', '_yolo_flags', '_wt_auto_trigger', '_plan_companion']
  .map((fn) => `${fn}() { return 0; }`).join('\n');

/** `_agent_launch <tool> <dir> <args...>` in its own zsh, as the claude/codex/agy wrappers run it. */
function launch(f, tool, dir, args, { env = {}, task = TASK, sync = true } = {}) {
  const body = `source ${JSON.stringify(AGENTS)}\n${STUBS}\n_task_label() { print -r -- ${JSON.stringify(task)}; }\n_agent_launch ${tool} ${JSON.stringify(dir)} ${args.map((a) => JSON.stringify(a)).join(' ')}`;
  const options = { cwd: dir, env: { ...f.env, ...env }, encoding: 'utf8', timeout: 60_000 };
  if (sync) return spawnExited('zsh', ['-f', '-c', body], options);
  return new Promise((resolveRun) => {
    const child = spawn('zsh', ['-f', '-c', body], { ...options, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    child.stdout.on('data', (d) => { stdout += d; }); child.stderr.on('data', (d) => { stderr += d; });
    child.on('close', (status) => resolveRun({ status, stdout, stderr }));
  });
}
// A stub that never ran leaves no log: that reads as no rows, any other read failure stays an error.
function jsonLines(file) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  return text.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
}
const calls = (f) => jsonLines(join(f.root, 'calls.jsonl'));
const hooks = (f) => jsonLines(join(f.root, 'hooks.jsonl'));
const spokenIn = (text) => /SESSION NAME: ([a-z]+-[a-z]+(?:-\d+)?)/.exec(text)?.[1] ?? null;

test('managed interactive Claude: a pending name and preallocated UUID before start, mirrored --name, the hook shows it, exit binds it; self and peer agree', { skip: NO_ZSH }, async (t) => {
  const f = fixture(t); stub(f, 'claude');
  const wt = f.trees['wt-a'];
  const r = launch(f, 'claude', wt, ['hello'], { env: { STUB_HOOK: '1', STUB_TURN: '1' } });
  assert.equal(r.status, 0, r.stderr);
  const [call] = calls(f);
  const name = /session: ([a-z]+-[a-z]+(?:-\d+)?) \(pending/.exec(r.stderr)?.[1];
  assert.ok(name, `the operator sees the pending name at launch: ${r.stderr}`);
  assert.equal(call.argv[call.argv.indexOf('--session-id') + 1], call.id, 'a fresh launch gets its native UUID up front');
  assert.equal(call.argv[call.argv.indexOf('-n') + 1], `${name} T-ABCDEFGHIJKL-Fixture-task`, 'the spoken name leads the native display name');
  assert.deepEqual([call.name, typeof call.ref], [name, 'string'], 'the session inherits its own launch reference and name');
  assert.equal(spokenIn(hooks(f)[0].out), name, 'the SessionStart hook shows the same name in the session\'s own context');
  assert.match(r.stderr, new RegExp(`session ${name}: bound \\(claude ${call.id}\\)`), 'the launch end binds it and says so');

  const peer = json(orbit(f, ['show', name, '--json']));
  assert.deepEqual([peer.status, peer.session.provider, peer.session.nativeId, peer.session.cwd, peer.session.task, peer.session.evidence.state],
    ['bound', 'claude', call.id, wt, 'T-ABCDEFGHIJKL', 'verified'], 'a peer in another worktree resolves the exact conversation');
  const self = await registerSession({ cwd: wt, env: f.env, claudeAncestor: { session: call.id, pid: 4242 } });
  assert.deepEqual([self.status, self.name, self.identity, self.self, self.reused], ['bound', name, 'self', 'verified', true], 'self (its ancestor record) agrees with the peer');
});

test('managed Claude keeps an operator\'s explicit --name, and absent hooks still bind the preallocated UUID at exit', { skip: NO_ZSH }, (t) => {
  const f = fixture(t); stub(f, 'claude');
  const r = launch(f, 'claude', f.trees['wt-a'], ['-n', 'my-own-title', 'hello'], { env: { STUB_TURN: '1' } });
  assert.equal(r.status, 0, r.stderr);
  const [call] = calls(f);
  assert.deepEqual(call.argv.filter((a, i) => call.argv[i - 1] === '-n'), ['my-own-title'], 'no second -n: the operator\'s name stays');
  assert.equal(hooks(f).length, 0, 'no hook ran');
  const name = /session: ([a-z]+-[a-z]+(?:-\d+)?) \(pending/.exec(r.stderr)[1];
  const shown = json(orbit(f, ['show', name, '--json']));
  assert.deepEqual([shown.status, shown.session.nativeId], ['bound', call.id], 'the launch-time UUID binds without any hook');

  rmSync(join(f.root, 'calls.jsonl'));
  const used = store(f).usedNames.length;
  const optOut = launch(f, 'claude', f.trees['wt-b'], ['hello'], { env: { ORBIT_NO_SESSION_NAME: '1' } });
  assert.equal(optOut.status, 0, optOut.stderr);
  const [plain] = calls(f);
  assert.deepEqual([plain.argv.includes('--session-id'), plain.argv[plain.argv.indexOf('-n') + 1], plain.ref, store(f).usedNames.length],
    [false, 'T-ABCDEFGHIJKL-Fixture-task', null, used], 'ORBIT_NO_SESSION_NAME=1 launches as before, unnamed');
});

test('managed Claude --bg: two simultaneous launches in a reused daemon each bind the job they returned, under a non-default CLAUDE_CONFIG_DIR', { skip: NO_ZSH }, async (t) => {
  const f = fixture(t); stub(f, 'claude');
  // Claude's home is not ~/.claude here: the job registry and the transcripts both live under CLAUDE_CONFIG_DIR.
  const config = join(f.root, 'claude-config');
  f.env.CLAUDE_CONFIG_DIR = config;
  const [a, b] = await Promise.all([
    launch(f, 'claude', f.trees['wt-a'], ['--bg', 'hello'], { env: { STUB_TURN: '1' }, sync: false }),
    launch(f, 'claude', f.trees['wt-b'], ['--bg', 'hello'], { env: { STUB_TURN: '1' }, sync: false }),
  ]);
  assert.equal(existsSync(join(f.home, '.claude')), false, 'nothing was read or written under the default home');
  assert.equal(a.status, 0, a.stderr); assert.equal(b.status, 0, b.stderr);
  const byCwd = Object.fromEntries(calls(f).map((c) => [c.cwd, c]));
  for (const c of Object.values(byCwd)) assert.equal(c.ref, null, 'the daemon-hosted session sees no launch reference');
  const records = readdirSync(join(f.main, '.orbit', 'dispatch-bg')).map((n) => JSON.parse(readFileSync(join(f.main, '.orbit', 'dispatch-bg', n), 'utf8')));
  assert.equal(records.length, 2, 'two job records');
  const names = new Set();
  for (const rec of records) {
    const call = byCwd[rec.worktree];
    assert.deepEqual([rec.job_id, rec.session, rec.session_binding], [`job${/job(\d+)/.exec(rec.job_id)[1]}`, call.id, 'bound']);
    const shown = json(orbit(f, ['show', rec.session_name, '--json']));
    assert.deepEqual([shown.status, shown.session.nativeId, shown.session.cwd, shown.session.store], ['bound', call.id, rec.worktree, config], 'each name resolves to its own job\'s conversation');
    names.add(rec.session_name);
    assert.match(rec.worktree === f.trees['wt-a'] ? a.stderr : b.stderr, new RegExp(`dispatch-bg: session ${rec.session_name} \\(bound, job ${rec.job_id}\\)`));
  }
  assert.equal(names.size, 2, 'two launches, two names');
});

test('managed Codex: its SessionStart hook input joins the thread; absent hooks withdraw the name and self stays unknown', { skip: NO_ZSH }, (t) => {
  const f = fixture(t); stub(f, 'codex');
  const wt = f.trees['wt-a'];
  // This Codex home runs Orbit's SessionStart hook (the shape lib/codex-hooks.mjs installs).
  const hooksFile = join(f.home, '.codex', 'hooks.json');
  mkdirSync(dirname(hooksFile), { recursive: true });
  writeFileSync(hooksFile, JSON.stringify({ hooks: { SessionStart: [{ matcher: '', hooks: [{ type: 'command', command: `node "${HOOKS.codex}"`, timeout: 10 }] }] } }));
  const r = launch(f, 'codex', wt, ['hello'], { env: { STUB_HOOK: '1', STUB_TURN: '1', STUB_ID: THREAD } });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(calls(f)[0].argv.at(-1), 'hello', 'with its hook, the session learns its name from the hook, not the prompt');
  const name = spokenIn(hooks(f)[0].out);
  assert.ok(name, `the Codex hook shows a name: ${hooks(f)[0].out}`);
  assert.match(r.stderr, new RegExp(`session ${name}: bound \\(codex ${THREAD}\\)`));
  const peer = json(orbit(f, ['show', name, '--json']));
  const self = json(orbit(f, ['self', '--json'], { cwd: wt, env: { CODEX_THREAD_ID: THREAD } }));
  assert.deepEqual([peer.session.nativeId, self.status, self.session.name], [THREAD, 'bound', name], 'self and peer agree');

  rmSync(join(f.root, 'calls.jsonl')); rmSync(hooksFile);
  const hookless = launch(f, 'codex', f.trees['wt-b'], ['hello'], { env: { STUB_ID: UUID_C, STUB_TURN: '1' } });
  assert.equal(hookless.status, 0, hookless.stderr);
  const withdrawn = /session ([a-z]+-[a-z]+(?:-\d+)?): withdrawn/.exec(hookless.stderr)?.[1];
  assert.ok(withdrawn, `a name no hook claimed is withdrawn at exit: ${hookless.stderr}`);
  assert.equal(calls(f)[0].argv.at(-1), `Your Orbit session name is ${withdrawn} (pending until Codex records this thread); peers look it up with \`orbit session show ${withdrawn}\`.\n\nhello`,
    'without a hook, the session receives its name in its own prompt');
  assert.equal(json(orbit(f, ['show', withdrawn, '--json'])).status, 'withdrawn');
  const unknown = orbit(f, ['self', '--json'], { cwd: f.trees['wt-b'], env: { CODEX_THREAD_ID: UUID_C } });
  assert.deepEqual([unknown.status, json(unknown).status, json(unknown).reason], [1, 'missing', 'unbound-session'], 'missing join evidence leaves self unknown');
  assert.ok(store(f).usedNames.includes(withdrawn), 'the withdrawn name is never reused');
});

test('managed Antigravity: its hook conversation joins the reservation but stays pending with unsupported-evidence', { skip: NO_ZSH }, (t) => {
  const f = fixture(t); stub(f, 'antigravity');
  const r = launch(f, 'antigravity', f.trees['wt-a'], [], { env: { STUB_HOOK: '1', STUB_ID: UUID_A } });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(hooks(f)[0].out);
  const context = out.injectSteps[0].systemMessage.systemMessage;
  const name = spokenIn(context);
  assert.ok(name); assert.match(context, /unsupported-evidence/);
  const shown = json(orbit(f, ['show', name, '--json']));
  assert.deepEqual([shown.status, shown.session.provider, shown.session.nativeId, shown.session.evidence.reason],
    ['pending', 'antigravity', UUID_A, 'unsupported-evidence']);
});

test('hookless Mirror launch: the dispatch names itself in the exec brief and binds the conversation Mirror printed', (t) => {
  const f = fixture(t);
  const wt = f.trees['wt-a'];
  writeFileSync(join(f.home, '.mirror', 'config.json'), JSON.stringify({ usage_warning_acknowledged: true, trusted_directories: [wt], install_id: 'fixture' }));
  writeFileSync(join(f.bin, 'mirror'), `#!${process.execPath}
const fs = require('fs'), path = require('path'), { DatabaseSync } = require('node:sqlite');
const argv = process.argv.slice(2), exec = argv.includes('exec');
if (argv[0] === '--version') { console.log('mirror 0.1.1 (fixture)'); process.exit(0); }
if (!exec) process.exit(0);
const stdin = fs.readFileSync(0, 'utf8');
fs.writeFileSync(path.join(${JSON.stringify(f.root)}, 'mirror-stdin.txt'), stdin);
const db = new DatabaseSync(path.join(process.env.HOME, '.mirror', 'cli.db'));
db.exec('CREATE TABLE IF NOT EXISTS cli_user_messages (conversation_id TEXT NOT NULL, entry_id TEXT NOT NULL, sequence INTEGER NOT NULL, timestamp TEXT NOT NULL, content TEXT NOT NULL, cwd TEXT NOT NULL, git_key TEXT, model TEXT NOT NULL, PRIMARY KEY (conversation_id, entry_id))');
db.prepare('INSERT OR REPLACE INTO cli_user_messages VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run('${MIRROR_ID}', 'u1', 1, new Date().toISOString(), 'brief', process.cwd(), null, argv[argv.indexOf('--model') + 1]);
db.close();
process.stderr.write('mirror: session ${MIRROR_ID}\\n');
process.stdout.write('Done.\\n');
`);
  chmodSync(join(f.bin, 'mirror'), 0o755);
  const env = { ...f.env, REFLECTION_API_KEY: 'fixture-key-not-real' };
  const dispatch = (args, input = '') => spawnExited(process.execPath, [join(ROOT, 'ops', 'mirror_dispatch.mjs'), ...args], { cwd: wt, env, input, encoding: 'utf8', timeout: 30_000 });
  const prepared = dispatch(['prepare', '--dir', wt, '--task', 'T-ABCDEFGHIJKL'], 'Fix the parser.');
  assert.equal(prepared.status, 0, prepared.stderr);
  const { record } = JSON.parse(prepared.stdout);
  assert.ok(record.sessionName && record.sessionLaunchRef, 'prepare reserves a pending name');
  const run = dispatch(['run', '--dir', wt]);
  assert.equal(run.status, 0, run.stderr);
  assert.match(readFileSync(join(f.root, 'mirror-stdin.txt'), 'utf8'), new RegExp(`^Your Orbit session name is ${record.sessionName} \\(pending`), 'no hook: the name rides in the brief');
  assert.match(run.stderr, new RegExp(`session ${record.sessionName} \\(bound, conversation ${MIRROR_ID}\\)`));
  const peer = json(orbit(f, ['show', record.sessionName, '--json']));
  assert.deepEqual([peer.status, peer.session.provider, peer.session.nativeId, peer.session.hostedProvider, peer.session.evidence.state],
    ['bound', 'mirror', MIRROR_ID, null, 'verified'], 'Mirror\'s store records no hosted route, so the binding names none');
  const recordFile = join(f.main, '.orbit', 'mirror', readdirSync(join(f.main, '.orbit', 'mirror'))[0], 'record.json');
  const self = json(orbit(f, ['self', '--json'], { cwd: wt, env: { ORBIT_MIRROR_RECORD: recordFile } }));
  assert.deepEqual([self.status, self.session.name], ['bound', record.sessionName], 'self (its launch record) and peer agree');

  const reopened = dispatch(['run', '--dir', wt, '--resume']);
  assert.equal(reopened.status, 0, reopened.stderr);
  assert.match(reopened.stderr, new RegExp(`mirror dispatch: session ${record.sessionName} \\(bound\\); look it up with orbit session show ${record.sessionName}`),
    'no startup hook: the reopen itself prints the name');

  const optOut = spawnExited(process.execPath, [join(ROOT, 'ops', 'mirror_dispatch.mjs'), 'prepare', '--dir', f.trees['wt-b']],
    { cwd: f.trees['wt-b'], env: { ...env, ORBIT_NO_SESSION_NAME: '1' }, input: 'Fix the lexer.', encoding: 'utf8', timeout: 30_000 });
  assert.equal(optOut.status, 0, optOut.stderr);
  const plain = JSON.parse(optOut.stdout).record;
  assert.deepEqual([plain.sessionName ?? null, plain.sessionLaunchRef ?? null, store(f).usedNames.length], [null, null, 1], 'ORBIT_NO_SESSION_NAME=1: a Mirror tab dispatches unnamed');
});

test('Claude hook: a verified resume keeps its name, a /clear that allocates a new UUID gets a new one (and self resolves it), a native rename changes nothing', async (t) => {
  const f = fixture(t);
  const wt = f.trees['wt-a'];
  const reserved = orbit(f, ['reserve', '--provider', 'claude', '--cwd', wt, '--native-id', UUID_A]);
  assert.equal(reserved.status, 0, reserved.stderr);
  const ref = /launch_ref=(.+)/.exec(reserved.stdout)[1], first = /name=(.+)/.exec(reserved.stdout)[1];
  const hook = (input, env = {}) => {
    const r = spawnExited(process.execPath, [HOOKS.claude], { input: JSON.stringify({ cwd: wt, hook_event_name: 'SessionStart', ...input }), env: { ...f.env, ...env }, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput.additionalContext : '';
  };
  assert.equal(spokenIn(hook({ session_id: UUID_A, source: 'startup' }, { ORBIT_SESSION_LAUNCH_REF: ref })), first);
  claudeTurn(f, wt, UUID_A);
  const cleared = spokenIn(hook({ session_id: UUID_B, source: 'clear' }, { ORBIT_SESSION_LAUNCH_REF: ref }));
  assert.ok(cleared && cleared !== first, '/clear with a new UUID is a new conversation and a new name');
  // Inside the cleared session: the process still carries the launch's base reference, its ancestor record the new UUID.
  const inCleared = { cwd: wt, env: { ...f.env, ORBIT_SESSION_LAUNCH_REF: ref }, claudeAncestor: { session: UUID_B, pid: 4242 } };
  const pendingSelf = await identifySelf(inCleared);
  assert.deepEqual([pendingSelf.status, pendingSelf.session?.name], ['pending', cleared], 'self names the cleared conversation, not a conflict with the base reservation');
  claudeTurn(f, wt, UUID_B);
  const finished = orbit(f, ['finish', '--launch-ref', ref, '--cwd', wt]);
  assert.match(finished.stdout, new RegExp(`session ${first}: bound \\(claude ${UUID_A}\\)`));
  assert.match(finished.stdout, new RegExp(`session ${cleared}: bound \\(claude ${UUID_B}\\)`));
  const boundSelf = await identifySelf(inCleared);
  assert.deepEqual([boundSelf.status, boundSelf.session?.name], ['bound', cleared]);
  const used = store(f).usedNames.length;
  appendFileSync(join(projectDir(wt, f.env), `${UUID_A}.jsonl`), `${JSON.stringify({ type: 'custom-title', customTitle: 'renamed by the operator', sessionId: UUID_A })}\n`);
  const resumed = hook({ session_id: UUID_A, source: 'resume' });
  assert.match(resumed, new RegExp(`SESSION NAME: ${first} \\(claude ${UUID_A}\\)`), 'a resume without a launch reference keeps the verified name');
  assert.deepEqual([json(orbit(f, ['show', first, '--json'])).session.evidence.state, store(f).usedNames.length], ['verified', used], 'renamed: still verified, no name allocated');
  assert.equal(hook({ session_id: UUID_C, source: 'startup' }), '', 'a hand-started session is never published by the hook');
  assert.equal(store(f).usedNames.length, used);

  // A CLI started by hand inside the managed session inherits its reference: neither a new Claude conversation that is
  // not a /clear nor another provider's conversation may use it.
  assert.equal(hook({ session_id: UUID_C, source: 'startup' }, { ORBIT_SESSION_LAUNCH_REF: ref }), '', 'an inherited reference publishes nothing');
  const codex = spawnExited(process.execPath, [HOOKS.codex], { input: JSON.stringify({ cwd: wt, session_id: THREAD, hook_event_name: 'SessionStart', source: 'startup' }),
    env: { ...f.env, ORBIT_SESSION_LAUNCH_REF: ref }, encoding: 'utf8' });
  assert.equal(codex.status, 0, codex.stderr);
  assert.doesNotMatch(codex.stdout, /SESSION NAME/, 'another provider cannot claim a Claude launch\'s reference');
  assert.equal(store(f).usedNames.length, used, 'no name was reserved for either');

  // A resume announces a stored binding only while the native store still agrees with it.
  writeJsonl(join(projectDir(wt, f.env), `${UUID_A}.jsonl`), { type: 'user', sessionId: UUID_A, cwd: f.trees['wt-b'], isSidechain: false });
  const contradicted = hook({ session_id: UUID_A, source: 'resume' });
  assert.match(contradicted, new RegExp(`SESSION NAME: ${first} is in conflict \\(record-mismatch\\)`));
  rmSync(join(projectDir(wt, f.env), `${UUID_A}.jsonl`));
  assert.equal(hook({ session_id: UUID_A, source: 'resume' }), '', 'without native evidence the stale name is withheld');
});

test('orbit session register: Claude transcript store, two hand-started conversations sharing a folder, explicit lookup is not self', async (t) => {
  const f = fixture(t);
  const wt = f.trees['wt-a'];
  claudeTurn(f, wt, UUID_A); claudeTurn(f, wt, UUID_B);
  const ra = orbit(f, ['register', '--provider', 'claude', '--native-id', UUID_A, '--cwd', wt]);
  const rb = orbit(f, ['register', '--provider', 'claude', '--native-id', UUID_B, '--cwd', wt, '--json']);
  assert.equal(ra.status, 0, ra.stderr); assert.equal(rb.status, 0, rb.stderr);
  const nameA = /^registered ([a-z-]+\d*): claude/.exec(ra.stdout)[1], b = json(rb);
  assert.match(ra.stdout, /self: unknown \(an explicit native lookup names that conversation, not the caller\)/);
  assert.match(ra.stdout, new RegExp(`look it up from any worktree of alpha: orbit session show ${nameA}`));
  assert.deepEqual([b.identity, b.self, b.sources], ['explicit', 'unknown', [join(projectDir(wt, f.env), `${UUID_B}.jsonl`)]]);
  assert.notEqual(b.name, nameA, 'two conversations in one folder get two names');
  assert.match(orbit(f, ['register', '--provider', 'claude', '--native-id', UUID_A, '--cwd', wt]).stdout, new RegExp(`^already registered as ${nameA}`));
  const caller = orbit(f, ['self', '--json'], { cwd: f.trees['wt-b'] });
  assert.deepEqual([caller.status, json(caller).reason], [1, 'no-caller-evidence'], 'the explicit lookup did not make the caller that conversation');
  const self = await registerSession({ cwd: wt, env: f.env, claudeAncestor: { session: UUID_B, pid: 4242 } });
  assert.deepEqual([self.name, self.identity, self.self], [b.name, 'self', 'verified'], 'the conversation itself registering agrees with the peer');
  const peer = json(orbit(f, ['show', nameA, '--json'], { cwd: f.main }));
  assert.deepEqual([peer.session.nativeId, peer.session.evidence.state], [UUID_A, 'verified']);
  assert.doesNotMatch(spawnExited('git', ['worktree', 'list', '--porcelain'], { cwd: f.main, env: f.env, encoding: 'utf8' }).stdout, /^locked/m,
    'registration takes no worktree lock');

  // A shell whose evidence names two conversations (a Claude ancestor and a Codex thread) may still register a named
  // conversation from its store, but its own identity stays in conflict, as orbit session self reports it.
  const mixed = { cwd: wt, env: { ...f.env, CODEX_THREAD_ID: THREAD }, claudeAncestor: { session: UUID_B, pid: 4242 } };
  const explicitFromMixed = await registerSession({ ...mixed, provider: 'claude', nativeId: UUID_B, sessionCwd: wt });
  assert.deepEqual([explicitFromMixed.status, explicitFromMixed.name, explicitFromMixed.self, explicitFromMixed.selfReason],
    ['bound', b.name, 'conflict', 'conflicting-caller-evidence'], 'never self: verified while self is in conflict');
  const mixedSelf = await identifySelf(mixed);
  assert.deepEqual([mixedSelf.status, mixedSelf.reason], ['conflict', 'conflicting-caller-evidence']);
});

test('orbit session register: Codex rollout store from the caller\'s own thread, and evidence that belongs to another store', (t) => {
  const f = fixture(t);
  const wt = f.trees['wt-a'];
  codexRollout(join(f.home, '.codex'), wt, THREAD);
  const r = orbit(f, ['register', '--json'], { cwd: wt, env: { CODEX_THREAD_ID: THREAD } });
  assert.equal(r.status, 0, r.stderr);
  const reg = json(r);
  assert.deepEqual([reg.identity, reg.self, reg.provider, reg.nativeId], ['self', 'verified', 'codex', THREAD]);
  const self = json(orbit(f, ['self', '--json'], { cwd: wt, env: { CODEX_THREAD_ID: THREAD } }));
  const peer = json(orbit(f, ['show', reg.name, '--json']));
  assert.deepEqual([self.session.name, peer.session.nativeId], [reg.name, THREAD], 'self and peer agree');

  const before = store(f).usedNames.length;
  const wrongProvider = orbit(f, ['register', '--provider', 'claude', '--native-id', THREAD, '--cwd', wt]);
  assert.equal(wrongProvider.status, 1);
  assert.match(wrongProvider.stderr, new RegExp(`not registered: claude ${THREAD}: unresolved \\(missing-evidence\\)`));
  assert.match(wrongProvider.stderr, /belongs to another store/);
  const otherHome = orbit(f, ['register', '--provider', 'codex', '--native-id', THREAD, '--cwd', wt, '--store', join(f.root, 'worker-codex'), '--json']);
  assert.deepEqual([otherHome.status, json(otherHome).reason, json(otherHome).self], [1, 'missing-evidence', 'unknown']);
  assert.equal(store(f).usedNames.length, before, 'nothing is bound from evidence in another store');
});

test('orbit session register: a raw receiptless Mirror conversation verifies against Mirror\'s native store alone', (t) => {
  const f = fixture(t);
  const wt = f.trees['wt-a'];
  mirrorTurn(f, wt, MIRROR_ID);
  const r = orbit(f, ['register', '--provider', 'mirror', '--native-id', MIRROR_ID, '--cwd', wt, '--json']);
  assert.equal(r.status, 0, r.stderr);
  const reg = json(r);
  assert.deepEqual([reg.status, reg.sources, reg.self], ['bound', [join(f.home, '.mirror', 'cli.db')], 'unknown']);
  assert.equal(existsSync(join(f.main, '.orbit', 'mirror')), false, 'no .orbit/mirror record was needed or written');
  const peer = json(orbit(f, ['show', reg.name, '--json']));
  assert.deepEqual([peer.status, peer.session.evidence.state], ['bound', 'verified']);
  const elsewhere = orbit(f, ['register', '--provider', 'mirror', '--native-id', MIRROR_ID, '--cwd', f.trees['wt-b'], '--json']);
  assert.deepEqual([elsewhere.status, json(elsewhere).reason], [1, 'record-mismatch'], 'the native store names another workspace');
});

test('orbit session register: hand-started Antigravity has no stream/run evidence and gets an explicit unsupported-evidence diagnostic', (t) => {
  const f = fixture(t);
  const r = orbit(f, ['register', '--provider', 'antigravity', '--native-id', UUID_A, '--cwd', f.trees['wt-a']]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, new RegExp(`not registered: antigravity ${UUID_A}: unresolved \\(unsupported-evidence\\)`));
  assert.match(r.stderr, /only a launch's stream \(--run-dir with run\.json and events\.jsonl\) can verify/);
  assert.match(r.stderr, /self: unknown/);
  const emptyRun = join(f.root, 'run'); mkdirSync(emptyRun);
  const j = json(orbit(f, ['register', '--provider', 'antigravity', '--native-id', UUID_A, '--cwd', f.trees['wt-a'], '--run-dir', emptyRun, '--json']));
  assert.deepEqual([j.status, j.reason], ['unresolved', 'unsupported-evidence'], 'a run folder without run.json and events.jsonl is no evidence');
  assert.equal(existsSync(join(f.main, '.orbit', 'sessions', 'bindings.json')), false, 'nothing registered');
});

test('orbit session register refuses without evidence or with half an explicit identity, leaving self unknown', (t) => {
  const f = fixture(t);
  const none = orbit(f, ['register']);
  assert.equal(none.status, 1);
  assert.match(none.stderr, /not registered: this session: missing \(no-caller-evidence\)/);
  assert.match(none.stderr, /pass --provider and --native-id/);
  const half = orbit(f, ['register', '--provider', 'claude']);
  assert.equal(half.status, 2);
  assert.match(half.stderr, /needs both --provider and --native-id/);
  assert.equal(orbit(f, ['register', '--native-id', UUID_A, '--all']).status, 2);
  assert.equal(orbit(f, ['show', 'quiet-fern', '--provider', 'claude']).status, 2, 'lookup commands take no registration flags');
});
