// Beam (Mirror) dispatch from BACKLOG, resume and closure (EN-MVOJ0ANQA7FO): the real shell entry points (_task_pick,
// _mirror_run, _wt_resume, _wt_view_action in ops/agents.zsh), ops/mirror_dispatch.mjs and the backlog CLI's closure
// against a scratch adopted project, a temporary HOME holding Mirror's consent file and stores, and a scratch PATH
// whose `mirror` is a fixture executable. The fixture reproduces what `mirror 0.1.1` prints in exec mode and the row
// its exec records in ~/.mirror/cli.db (noninteractive.py, cli_store.py; tests/mirror-adapter.test.mjs names the
// provenance); `claude` and `codex` on the same PATH only log, and every test asserts they never ran. No model is
// called and no account is used: none of this is real-model qualification.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { endPids, ownedProcesses } from './helpers/owned-processes.mjs';
import { jsonLines, readParsed } from './helpers/probe.mjs';
import { project } from './helpers/backlog-fixture.mjs';
import { switchFile } from '../plugin/lib/autonomy.mjs';
import { collect, format, agentTool, processLayer } from '../ops/agent_holds.mjs';
import { agentPhrase } from '../ops/backlog_view.mjs';
import { create, parseTask } from '../ops/backlog_cli.mjs';
import { isMirrorCommand, prepare, readRecord, recordDir, status } from '../ops/mirror_dispatch.mjs';
import { resumeLaunch, worktreeContext } from '../ops/stranded_resume.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { assistantEntry, resultEntry } from './helpers/mirror-activity.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const AGENTS = join(ROOT, 'ops', 'agents.zsh');
const DISPATCH = join(ROOT, 'ops', 'mirror_dispatch.mjs');
const NO_ZSH = spawnSync('sh', ['-c', 'command -v zsh']).status === 0 ? false : 'zsh is not installed here (the CI runner)';
const MODEL = 'Beam-1.0-501B-A23B';
const SESSION = 'c3334ad2c1634cf0ba526ac94e72190c';
const TASK = {
  id: 'EN-MIRROR000001', title: 'Mirror fixture task', stream: 'implement', status: 'TODO', owner: 'agent', points: 3,
  summary: 'A fixture task dispatched to Beam (Mirror).', depends_on: [], blocked_reason: null,
  acceptance_criteria: [{ id: 'AC1', text: 'the fixture works', done: false, check: { command: 'true', expected_exit: 0 } }],
};
const LIST_JSON = JSON.stringify({ ok: true, data: [TASK] });
const ACTIVITY_TABLE = 'CREATE TABLE IF NOT EXISTS react_entry (id INTEGER PRIMARY KEY, session_id TEXT NOT NULL, sequence INTEGER NOT NULL, entry_id TEXT NOT NULL, payload BLOB NOT NULL)';
// The scratch PATH: the fixture bin, node, and the folders git and zsh live in. Never the operator's own PATH, which
// may hold a real `mirror` that the "not on PATH" case would otherwise run against its hosted provider.
const dirOf = (tool) => { const r = spawnSync('sh', ['-c', `command -v ${tool}`], { encoding: 'utf8' }); return r.status === 0 ? dirname(r.stdout.trim()) : null; };
const TOOL_PATH = (bin) => [...new Set([bin, dirname(process.execPath), dirOf('git'), dirOf('zsh'), dirOf('ps'), '/usr/bin', '/bin'].filter(Boolean))].join(':');
const BRANCH = 'feat/en-mirror000001-mirror-fixture-task';
process.env.ORBIT_BASE = 'staging';

// The fixture mirror: logs every call (argv, cwd, the brief read on stdin in exec mode, the environment facts the
// tests read), then prints what mirror 0.1.1 prints. exec records its conversation in the CLI store as the real one
// does (cli_store.record_user_message: id, cwd, model), so the interactive resume that follows can be checked against
// it. The interactive form (no exec word) logs and exits, or waits for STUB_TUI_WAIT to appear.
const mirrorStub = (log) => `#!${process.execPath}
const fs = require('fs'), path = require('path');
const { DatabaseSync } = require('node:sqlite');
const argv = process.argv.slice(2), exec = argv.includes('exec');
if (argv[0] === '--version') { console.log('mirror 0.1.1 (fixture)'); process.exit(0); }
const stdin = exec ? fs.readFileSync(0, 'utf8') : '';
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ tool: 'mirror', argv, cwd: process.cwd(), stdin, pid: process.pid, exec,
  env: { MIRROR_SKIP_UPDATE: process.env.MIRROR_SKIP_UPDATE ?? null, MIRROR_WORKSPACE: process.env.MIRROR_WORKSPACE ?? null, HOME: process.env.HOME,
    KEY_SET: Boolean(process.env.REFLECTION_API_KEY), ORBIT_MIRROR_RECORD: process.env.ORBIT_MIRROR_RECORD ?? null, ROLE: process.env.ORBIT_SESSION_ROLE ?? null, CHAIN_RUN_ID: process.env.CHAIN_RUN_ID ?? null } }) + '\\n');
const model = argv[argv.indexOf('--model') + 1];
const record = () => {
  const file = path.join(process.env.HOME, '.mirror', 'cli.db');
  const db = new DatabaseSync(file);
  db.exec('CREATE TABLE IF NOT EXISTS cli_user_messages (conversation_id TEXT NOT NULL, entry_id TEXT NOT NULL, sequence INTEGER NOT NULL, timestamp TEXT NOT NULL, content TEXT NOT NULL, cwd TEXT NOT NULL, git_key TEXT, model TEXT NOT NULL, PRIMARY KEY (conversation_id, entry_id))');
  db.prepare('INSERT OR REPLACE INTO cli_user_messages VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run('${SESSION}', 'u1', 1, new Date().toISOString(), stdin.slice(0, 80), process.cwd(), null, model);
  db.close();
};
const session = () => { record(); process.stderr.write('mirror: session ${SESSION}\\n'); };
if (!exec) {
  const until = process.env.STUB_TUI_WAIT;
  if (until) { const t = setInterval(() => { if (fs.existsSync(until)) { clearInterval(t); process.exit(0); } }, 50); } else process.exit(0);
} else {
  const mode = process.env.STUB_MODE || 'answer';
  if (mode === 'answer') { session(); process.stdout.write('The parser now rejects empty identifiers.\\n'); process.exit(0); }
  if (mode === 'no-key') { process.stderr.write('mirror: No API key found. Export REFLECTION_API_KEY.\\n'); process.exit(1); }
  if (mode === 'approval') { session(); process.stderr.write('mirror: tool approval required; rerun interactively to review the action. exec never grants an approval\\n'); process.exit(1); }
  if (mode === 'hang') { session(); process.on('SIGTERM', () => { process.stdout.write('stopping\\n'); process.stderr.write('stopping\\n'); process.exit(143); }); setInterval(() => {}, 1000); }
  if (mode === 'activity') {
    session();
    const db = new DatabaseSync(path.join(process.env.HOME, '.mirror', 'state.db'));
    db.exec(${JSON.stringify(ACTIVITY_TABLE)});
    JSON.parse(process.env.STUB_ENTRIES).forEach((hex, i) => db.prepare('INSERT INTO react_entry (session_id, sequence, entry_id, payload) VALUES (?, ?, ?, ?)').run('${SESSION}', i + 1, 'e' + i, Buffer.from(hex, 'hex')));
    db.close();
    process.stdout.write('Done.\\n');
    process.exit(0);
  }
}
`;
const otherStub = (tool, log) => `#!${process.execPath}
require('fs').appendFileSync(${JSON.stringify(log)}, JSON.stringify({ tool: '${tool}', argv: process.argv.slice(2), cwd: process.cwd() }) + '\\n');
`;

/**
 * The scratch project: a main checkout on staging with an origin, adopted with stub scripts (the backlog CLI prints
 * TASK), ORBIT_WT for the task worktrees, a HOME with Mirror's consent file and the scratch PATH. Options: mirror
 * (the executable is on PATH), key (REFLECTION_API_KEY is set), usage (the usage notice is acknowledged), trust (the
 * folders Mirror already trusts), baseUrl (OPENROUTER_BASE_URL is set).
 */
function fixture(t, { mirror = true, key = true, usage = true, trust = [], baseUrl = false, activity = false } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'mirror-dispatch-')));
  const track = ownedProcesses(t, base);
  const home = join(base, 'home'), main = join(base, 'main'), origin = join(base, 'origin.git'), bin = join(base, 'bin'), log = join(base, 'calls.jsonl');
  for (const d of [join(home, '.mirror'), bin, join(base, 'tmp'), join(main, 'scripts'), join(base, 'wt'), join(base, 'ideas')]) mkdirSync(d, { recursive: true });
  if (activity) {
    const db = new DatabaseSync(join(home, '.mirror', 'state.db'));
    // Set the journal before launch: progress readers must coexist with the fixture's inserts.
    db.exec('PRAGMA journal_mode = WAL');
    db.exec(ACTIVITY_TABLE);
    db.close();
  }
  writeFileSync(join(home, '.gitconfig'), '[user]\n\tname = Ops Test\n\temail = ops@example.invalid\n[init]\n\tdefaultBranch = staging\n');
  writeFileSync(join(home, '.mirror', 'config.json'), JSON.stringify({ usage_warning_acknowledged: usage, trusted_directories: trust, install_id: 'fixture' }));
  const env = {
    ...Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !/^(CHAIN_|CLAUDE|CODEX_|OPS_|MIRROR_|OPENROUTER_|REFLECTION_|STUB_)/.test(k))),
    PATH: TOOL_PATH(bin), HOME: home, TMPDIR: join(base, 'tmp'),
    ORBIT_MAIN: main, ORBIT_WT: join(base, 'wt'), ORBIT_IDEAS: join(base, 'ideas'), TERM_PROGRAM: '',
    GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1', OPS_LOG: log, OPS_PROCS: join(base, 'procs.json'),
    ...(key ? { REFLECTION_API_KEY: 'fixture-key-not-real' } : {}), ...(baseUrl ? { OPENROUTER_BASE_URL: 'http://127.0.0.1:1/v1' } : {}),
  };
  writeFileSync(env.OPS_PROCS, '[]');
  const git = (...a) => { const r = spawnExited('git', a, { env, encoding: 'utf8' }); assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`); return r.stdout; };
  const script = (path, body) => { writeFileSync(path, body); chmodSync(path, 0o755); };
  script(join(main, 'scripts', 'new-worktree.sh'), '#!/bin/sh\nexec git worktree add -q "$@"\n');
  script(join(main, 'scripts', 'backlog.sh'), `#!/bin/sh\ncat <<'JSON'\n${LIST_JSON}\nJSON\n`);
  writeFileSync(join(main, '.gitignore'), '.claude/\n.orbit/*\n!.orbit/config.json\n');
  adoptFixture(main, { extra: { paths: { worktrees: join(base, 'wt'), ideas: join(base, 'ideas') }, yolo: { migrations: 'additive' } } });
  if (mirror) script(join(bin, 'mirror'), mirrorStub(log));
  for (const tool of ['claude', 'codex']) script(join(bin, tool), otherStub(tool, log));
  script(join(bin, 'fzf'), `#!${process.execPath}\nrequire('fs').readFileSync(0, 'utf8'); if (process.env.FZF_PICK) { process.stdout.write(process.env.FZF_PICK + '\\n'); process.exit(0); } process.exit(130);\n`);
  script(join(bin, 'osascript'), '#!/bin/sh\necho closed\n');
  script(join(bin, 'gh'), '#!/bin/sh\necho "[]"\n');
  git('init', '-q', '-b', 'staging', main); hermeticGit(main);
  git('-C', main, 'add', '.'); git('-C', main, 'commit', '-q', '-m', 'fixture');
  git('init', '-q', '--bare', origin); hermeticGit(origin);
  git('-C', main, 'remote', 'add', 'origin', origin);
  git('-C', main, 'push', '-q', 'origin', 'staging');
  git('-C', main, 'fetch', '-q', 'origin');
  const calls = (tool) => (readParsed(log, jsonLines) ?? []).filter((c) => c.tool === tool);   // the stubs ran under spawnSync, so they have exited
  const lockOf = (dir) => git('-C', main, 'worktree', 'list', '--porcelain').split('\n\n').find((b) => b.startsWith(`worktree ${dir}\n`))?.split('\n').find((l) => l.startsWith('locked'))?.slice(7) ?? null;
  const yoloOn = () => { mkdirSync(dirname(switchFile(env, home)), { recursive: true }); writeFileSync(switchFile(env, home), JSON.stringify({ [main]: { since: '2026-10-06T00:00:00.000Z' } })); };
  const trusted = () => JSON.parse(readFileSync(join(home, '.mirror', 'config.json'), 'utf8')).trusted_directories;
  const stateRoot = join(main, '.orbit', 'mirror');
  return { base, home, main, bin, env, git, calls, lockOf, yoloOn, trusted, stateRoot, track, log };
}

// zsh(fx, body, stubs): source agents.zsh in a clean zsh, replace the probes of live processes with fixture data, make
// the Ghostty tab run its command in this shell (the dispatch's tab, the resume's tab), then run body.
function zsh(fx, body, { holds = '', env = {} } = {}) {
  const prelude = [
    `source ${JSON.stringify(AGENTS)}`,
    '_agent_roots() { return 0; }', '_bg_sessions() { return 0; }', '_agent_jobs() { return 0; }',
    '_agent_holds() { [[ -n $STUB_HOLDS ]] && print -r -- "$STUB_HOLDS"; return 0; }',
    '_mirror_tab() { (cd "$1" && eval "$3"); }', '_agent_tab() { (cd "$2" && eval "$4"); }',
    `_task_select() { printf '%s\\t%s\\n' ${JSON.stringify(TASK.id)} ${JSON.stringify(TASK.title)}; }`,
    '_backlog_guard() { if [[ -n $GUARD ]]; then print -r -- "$GUARD"; else printf "dispatch\\t\\t\\n"; fi; }',
    'ops_fzf() { cat >/dev/null; [[ -n $RESUME_ENGINE ]] && print -r -- "$RESUME_ENGINE"; return 0; }',
  ].join('\n');
  return spawnExited('zsh', ['-f', '-c', `${prelude}\n${body}`], { cwd: fx.main, encoding: 'utf8', timeout: 120_000, env: { ...fx.env, STUB_HOLDS: holds, ...env } });
}

const EXEC_ARGV = (mode = 'approve') => ['--no-update', '--api', 'reflection', '--model', MODEL, '--approval-mode', mode, 'exec', '-'];
const TUI_ARGV = ['--no-update', '--api', 'reflection', '--model', MODEL, '--conversation-id', SESSION];
const noOtherProvider = (fx) => { assert.equal(fx.calls('claude').length, 0, 'claude never launched'); assert.equal(fx.calls('codex').length, 0, 'codex never launched'); };

// ---- AC1: dispatch ----------------------------------------------------------------------------------------------

test('D5 explicit Mirror host reaches dispatch', async t => {
  const fx = fixture(t, { key: false });
  fx.env.OPENROUTER_API_KEY = 'fixture-key-not-real';
  const configFile = join(fx.main, '.orbit', 'config.json');
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  writeFileSync(configFile, JSON.stringify({ ...config, router: { mode: 'automatic' } }));
  const dir = join(fx.base, 'wt', 'openrouter');
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', 'openrouter', dir, 'origin/staging');
  writeFileSync(join(dir, '.orbit', 'config.json'), JSON.stringify({ ...config, router: { mode: 'automatic' } }));
  const invoke = (file, args) => spawnExited(process.execPath, [join(ROOT, 'ops', file), ...args,
    '--dir', dir, '--state', join(fx.main, '.orbit'), '--host', 'openrouter'],
  { env: fx.env, cwd: fx.main, input: 'Complete the fixture task.\n', encoding: 'utf8' });
  const prepared = invoke('mirror_dispatch.mjs', ['prepare', '--task', TASK.id]);
  assert.equal(prepared.status, 0, prepared.stderr);
  const expected = { provider: 'openrouter', api: 'openrouter', model: 'reflection/beam-1.0-501b-a23b', endpoint: 'https://openrouter.ai/api/v1' };
  for (const [key, value] of Object.entries(expected)) assert.equal(JSON.parse(prepared.stdout).record[key], value, key);
  const ready = invoke('mirror_dispatch.mjs', ['ready']);
  assert.equal(ready.status, 0, ready.stdout + ready.stderr);
  const started = invoke('dispatch_headless.mjs', ['launch', '--task', TASK.id, '--provider', 'mirror']);
  assert.equal(started.status, 0, started.stdout + started.stderr);
  const [, , pid, log] = /run=(\S+) pid=(\d+) log=(.+)/.exec(started.stdout);
  fx.track(Number(pid));
  for (let i = 0; !existsSync(join(log, 'exit.json')) && i < 100; i++) await new Promise(resolve => setTimeout(resolve, 50));
  const record = readRecord(recordDir(fx.stateRoot, dir));
  for (const [key, value] of Object.entries(expected)) assert.equal(record[key], value, key);
  assert.equal(record.exec?.state, 'answered');
  const run = JSON.parse(readFileSync(join(log, 'run.json'), 'utf8'));
  assert.equal(run.route, undefined, 'explicit host stays pinned under automatic routing');
  assert.equal(run.model_provider, expected.provider);
  assert.equal(run.model, expected.model);
  assert.equal(run.launched.model_provider, expected.provider);
  assert.equal(run.launched.model, expected.model);
  assert.equal(run.host, expected.endpoint);
  assert.deepEqual(fx.calls('mirror').map(c => c.argv), [['--no-update', '--api', 'openrouter', '--model', expected.model, '--approval-mode', 'approve', 'exec', '-']]);
  noOtherProvider(fx);
});

test('explicit OpenRouter host in Ops reaches exec and the same interactive conversation', { skip: NO_ZSH }, t => {
  const fx = fixture(t, { key: false });
  fx.env.OPENROUTER_API_KEY = 'fixture-key-not-real';
  const r = zsh(fx, 'task mirror-tab --host openrouter');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const calls = fx.calls('mirror');
  assert.equal(calls.length, 2);
  for (const call of calls) {
    assert.equal(call.argv[call.argv.indexOf('--api') + 1], 'openrouter');
    assert.equal(call.argv[call.argv.indexOf('--model') + 1], 'reflection/beam-1.0-501b-a23b');
  }
  const record = JSON.parse(readFileSync(calls[0].env.ORBIT_MIRROR_RECORD, 'utf8'));
  assert.equal(record.provider, 'openrouter');
  assert.equal(record.endpoint, 'https://openrouter.ai/api/v1');
  assert.equal(record.exec.state, 'answered');
  assert.equal(record.session, SESSION);
  noOtherProvider(fx);
});

test('orbit dispatch forwards explicit OpenRouter host through the headless shell', { skip: NO_ZSH }, async t => {
  const fx = fixture(t, { key: false });
  fx.env.OPENROUTER_API_KEY = 'fixture-key-not-real';
  const r = spawnExited(join(ROOT, 'bin', 'orbit'), ['dispatch', TASK.id, '--headless', '--provider', 'mirror', '--host', 'openrouter'],
    { cwd: fx.main, env: { ...fx.env, ORBIT_ADMISSION_BY: 'drain' }, encoding: 'utf8', timeout: 30_000 });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const [, pid, log] = /pid=(\d+) log=(.+)/.exec(r.stdout);
  fx.track(Number(pid));
  for (let i = 0; !existsSync(join(log, 'exit.json')) && i < 100; i++) await new Promise(resolve => setTimeout(resolve, 50));
  const run = JSON.parse(readFileSync(join(log, 'run.json'), 'utf8'));
  assert.equal(run.model_provider, 'openrouter');
  assert.equal(run.model, 'reflection/beam-1.0-501b-a23b');
  assert.equal(run.host, 'https://openrouter.ai/api/v1');
  assert.equal(JSON.parse(readFileSync(run.record, 'utf8')).exec?.state, 'answered');
  assert.match(r.stdout, /on openrouter/);
  noOtherProvider(fx);
});

test('explicit Mirror hosts refuse unknown hosts, missing selected keys and endpoint overrides before spawn', async t => {
  for (const mode of ['unknown', 'missing-key', 'endpoint']) await t.test(mode, t => {
    const fx = fixture(t);
    const dir = join(fx.base, 'wt', 'refused');
    fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', 'refused', dir, 'origin/staging');
    if (mode === 'endpoint') {
      fx.env.OPENROUTER_API_KEY = 'fixture-key-not-real';
      fx.env.OPENROUTER_BASE_URL = 'http://127.0.0.1:9/v1';
    }
    const host = mode === 'unknown' ? 'unknown-host' : 'openrouter';
    const expected = mode === 'unknown' ? /unsupported Mirror host/ : mode === 'missing-key' ? /OPENROUTER_API_KEY/ : /OPENROUTER_BASE_URL/;
    for (const [file, args] of [['mirror_dispatch.mjs', ['ready']], ['dispatch_headless.mjs', ['launch', '--task', TASK.id, '--provider', 'mirror']]]) {
      const r = spawnExited(process.execPath, [join(ROOT, 'ops', file), ...args, '--host', host, '--dir', dir, '--state', join(fx.main, '.orbit')],
        { env: fx.env, cwd: fx.main, input: 'Complete the fixture task.\n', encoding: 'utf8' });
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.match(r.stdout + r.stderr, expected);
    }
    assert.deepEqual(fx.calls('mirror'), []);
    assert.equal(existsSync(join(fx.main, '.orbit', 'dispatch')), false, 'no monitor run created');
    noOtherProvider(fx);
  });
});

test('Reflection default: headless --provider mirror records the host, fixed endpoint and model', async t => {
  const fx = fixture(t, { baseUrl: true });
  const dir = join(fx.base, 'wt', 'headless');
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', 'headless', dir, 'origin/staging');
  const r = spawnExited(process.execPath, [join(ROOT, 'ops', 'dispatch_headless.mjs'), 'launch', '--task', TASK.id,
    '--provider', 'mirror', '--dir', dir, '--state', join(fx.main, '.orbit')],
  { env: fx.env, cwd: fx.main, input: 'Complete the fixture task.\n', encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const [, id, pid, log] = /run=(\S+) pid=(\d+) log=(.+)/.exec(r.stdout);
  const run = { id, pid: Number(pid), log };
  fx.track(run.pid);
  for (let i = 0; !existsSync(join(run.log, 'exit.json')) && i < 100; i++) await new Promise(resolve => setTimeout(resolve, 50));
  assert.ok(existsSync(join(run.log, 'exit.json')), 'the fixture turn completed');
  const record = readRecord(recordDir(fx.stateRoot, dir));
  assert.equal(record.provider, 'reflection');
  assert.equal(record.api, 'reflection');
  assert.equal(record.endpoint, 'https://api.reflection.ai/openai/v1');
  assert.equal(record.model, 'Beam-1.0-501B-A23B');
  assert.equal(record.exec.state, 'answered');
  assert.deepEqual(fx.calls('mirror').map(c => c.argv), [EXEC_ARGV()]);
  noOtherProvider(fx);
});

test('Reflection dispatch refuses a custom endpoint flag before spawn', t => {
  const fx = fixture(t);
  const r = spawnExited(process.execPath, [join(ROOT, 'ops', 'dispatch_headless.mjs'), 'launch', '--task', TASK.id,
    '--provider', 'mirror', '--dir', fx.main, '--state', join(fx.main, '.orbit'), '--', '--base-url', 'http://127.0.0.1:9/v1'],
  { env: fx.env, cwd: fx.main, input: 'Complete the fixture task.\n', encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /unsupported launch flags.*--base-url/);
  assert.deepEqual(fx.calls('mirror'), []);
  noOtherProvider(fx);
});

test('AC1: BACKLOG dispatch to Beam (Mirror) cuts the task worktree, runs the brief as one exec turn through the adapter, then opens that exact conversation; no Claude or Codex', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const r = zsh(fx, '_task_pick mirror-tab', { env: { ORBIT_SESSION_ROLE: 'scoping', CHAIN_RUN_ID: 'a-calling-run' } });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const dir = join(fx.env.ORBIT_WT, BRANCH.replaceAll('/', '-'));
  assert.ok(existsSync(dir), `the task worktree exists at ${dir}`);
  assert.equal(fx.git('-C', dir, 'branch', '--show-current').trim(), BRANCH);
  const [first, second, ...more] = fx.calls('mirror');
  assert.equal(more.length, 0, 'exactly two Mirror launches: the exec turn and the interactive view');
  assert.deepEqual(first.argv, EXEC_ARGV(), 'the brief runs through the adapter\'s exec launch with the explicit hosted Beam selection');
  assert.equal(first.cwd, dir, 'in the task worktree');
  assert.match(first.stdin, new RegExp(`backlog task ${TASK.id} in the fixture repository, dispatched from the Ops menu to Mirror`));
  assert.match(first.stdin, /This first turn runs unattended/);
  assert.match(first.stdin, new RegExp(`fresh worktree \\(${dir.replaceAll('/', '\\/')}\\) on branch ${BRANCH}`), 'the brief names the assigned worktree boundary');
  assert.match(first.stdin, /Never cd into, or run git -C against, another task's worktree/);
  assert.equal(first.env.MIRROR_SKIP_UPDATE, '1'); assert.equal(first.env.MIRROR_WORKSPACE, null, 'exec uses the worktree it runs in, never a workspace override');
  assert.equal(first.env.KEY_SET, true); assert.equal(first.env.ROLE, null, 'the dispatching shell\'s role is not Mirror\'s'); assert.equal(first.env.CHAIN_RUN_ID, null);
  assert.ok(first.env.ORBIT_MIRROR_RECORD && existsSync(first.env.ORBIT_MIRROR_RECORD), 'Mirror and its tools know the launch record');
  assert.deepEqual(second.argv, TUI_ARGV, 'the interactive view opens the conversation exec started');
  assert.equal(second.cwd, dir);
  noOtherProvider(fx);
  assert.match(fx.lockOf(dir), /^orbit:session=mirror:\d+$/, 'the worktree is held by Mirror\'s lasting lock');
  const record = JSON.parse(readFileSync(first.env.ORBIT_MIRROR_RECORD, 'utf8'));
  assert.equal(record.harness, 'mirror'); assert.equal(record.session, SESSION); assert.equal(record.task, TASK.id);
  assert.equal(record.model, MODEL); assert.equal(record.provider, 'reflection'); assert.equal(record.permission_mode, 'approve');
  assert.equal(record.phase, 'ended'); assert.equal(record.exec.state, 'answered'); assert.equal(record.worktree, dir);
  assert.deepEqual(fx.trusted(), [dir], 'the task worktree is trusted on the operator\'s behalf');
  assert.match(r.stderr, /trusted .* on your behalf, as an Orbit task worktree; undo by removing it from trusted_directories/);
  assert.match(r.stderr, /running the brief as one unattended turn/);
  assert.match(r.stdout, /dispatched EN-MIRROR000001 to Beam \(Mirror\)/);
});

test('AC1: the shared guard still decides: a refused or in-flight task dispatches nothing, and existing work is continued in its worktree', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  let r = zsh(fx, '_task_pick mirror-tab', { env: { GUARD: 'refuse\tdepends on T-OPEN000000001\t' } });
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /not dispatched: depends on T-OPEN000000001/);
  r = zsh(fx, '_task_pick mirror-tab', { env: { GUARD: 'goto\ta live Codex holds it\t/nowhere' } });
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /already in flight/);
  assert.equal(fx.calls('mirror').length, 0, 'nothing launched'); noOtherProvider(fx);
  assert.ok(!existsSync(join(fx.env.ORBIT_WT, BRANCH.replaceAll('/', '-'))), 'no worktree cut');
  // existing work: the guard names its worktree, and the dispatch continues there
  const existing = join(fx.base, 'wt', 'existing');
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', BRANCH, existing, 'origin/staging');
  r = zsh(fx, '_task_pick mirror-tab', { env: { GUARD: `continue\towned task\t${existing}` } });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const [exec, tui] = fx.calls('mirror');
  assert.equal(exec.cwd, existing); assert.match(exec.stdin, new RegExp(`Work already exists on branch ${BRANCH}`));
  assert.deepEqual(tui.argv, TUI_ARGV);
  noOtherProvider(fx);
});

test('AC1: yolo passes --approval-mode auto to the exec turn only, never to the interactive view', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  fx.yoloOn();
  const r = zsh(fx, '_task_pick mirror-tab');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const [exec, tui] = fx.calls('mirror');
  assert.deepEqual(exec.argv, EXEC_ARGV('auto'));
  assert.deepEqual(tui.argv, TUI_ARGV, 'an approval mode on the interactive launch would be saved as the operator\'s default');
  noOtherProvider(fx);
});

// ---- AC2: refusals ----------------------------------------------------------------------------------------------

for (const [name, options, expected] of [
  ['mirror is not on PATH', { mirror: false }, /mirror is not on PATH: install the pinned release \(uv tool install reflection-mirror==/],
  ['REFLECTION_API_KEY is not set', { key: false }, /REFLECTION_API_KEY is not set/],
  ["Mirror's usage notice is not acknowledged", { usage: false }, /usage notice is not acknowledged: open mirror interactively once/],
]) test(`AC2: ${name}: the dispatch refuses before any worktree is cut or reserved, with the fix named, and no other provider starts`, { skip: NO_ZSH }, (t) => {
  const fx = fixture(t, options);
  const r = zsh(fx, '_task_pick mirror-tab');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /not dispatched to Beam \(Mirror\)/); assert.match(r.stdout, expected);
  assert.ok(!existsSync(join(fx.env.ORBIT_WT, BRANCH.replaceAll('/', '-'))), 'no worktree cut');
  assert.doesNotMatch(fx.git('-C', fx.main, 'worktree', 'list', '--porcelain'), /locked/, 'no reservation');
  assert.equal(fx.calls('mirror').length, 0); noOtherProvider(fx);
});

test('AC2: a cancelled agent choice dispatches nothing', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const result = join(fx.base, 'result');
  const r = zsh(fx, '_task_pick', { env: { OPS_RESULT_FILE: result } });   // the agent choice (the stubbed picker) answers nothing
  assert.equal(r.status, 0, r.stderr); assert.match(readFileSync(result, 'utf8'), /^cancelled/);
  assert.equal(fx.calls('mirror').length, 0); noOtherProvider(fx);
  assert.ok(!existsSync(join(fx.env.ORBIT_WT, BRANCH.replaceAll('/', '-'))));
});

test('AC2: a first turn that starts no conversation ends the dispatch with an actionable refusal, no interactive view, no fallback, and releases the reservation', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const r = zsh(fx, '_task_pick mirror-tab', { env: { STUB_MODE: 'no-key' } });
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stderr, /mirror started no conversation \(credentials: No API key found/);
  assert.match(r.stderr, /export the hosted route's key in the shell that dispatches/);
  const calls = fx.calls('mirror');
  assert.equal(calls.length, 1, 'the exec turn only'); assert.ok(calls[0].exec);
  noOtherProvider(fx);
  const dir = join(fx.env.ORBIT_WT, BRANCH.replaceAll('/', '-'));
  assert.equal(readRecord(recordDir(fx.stateRoot, dir)).phase, 'failed');
  assert.equal(fx.lockOf(dir), null, 'the reservation went with the failed launch, so a retry is not refused as held');
});

test('AC2: a turn that fails on an approval still opens that conversation interactively, where the operator approves', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const r = zsh(fx, '_task_pick mirror-tab', { env: { STUB_MODE: 'approval' } });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const [exec, tui] = fx.calls('mirror');
  assert.ok(exec.exec); assert.deepEqual(tui.argv, TUI_ARGV);
  assert.match(r.stderr, /the unattended turn ended failed \(approval: tool approval required/);
  noOtherProvider(fx);
});

test('AC2: a worktree a live agent holds is refused, and nothing is launched into it', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const existing = join(fx.base, 'wt', 'held');
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', BRANCH, existing, 'origin/staging');
  const holds = `AGENT\tcodex:4242\tcodex\t4242\t\tinteractive\tworking\t0\t${existing}\t\t\t\t0\t[]\nHOLD\t${existing}\tcodex:4242\tfolder\t0\t`;
  const r = zsh(fx, '_task_pick mirror-tab', { holds, env: { GUARD: `continue\towned task\t${existing}` } });
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stderr, /already has an agent \(codex:4242\)/);
  assert.equal(fx.calls('mirror').length, 0); noOtherProvider(fx);
  assert.equal(fx.lockOf(existing), null);
});

test('AC2: headless dispatch --provider mirror shares the setup check: a shell Mirror cannot start from dispatches nothing, and never another provider (the wired path is tests/mirror-workers.test.mjs)', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t, { mirror: false });
  const r = spawnExited(join(ROOT, 'bin', 'orbit'), ['dispatch', TASK.id, '--headless', '--provider', 'mirror'], { cwd: fx.main, env: fx.env, encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout + r.stderr); assert.match(r.stderr, new RegExp(`${TASK.id} not dispatched to Beam \\(Mirror\\): mirror is not on PATH`));
  const inner = zsh(fx, `_task_headless ${TASK.id} mirror`);
  assert.equal(inner.status, 1); assert.match(inner.stderr, /not dispatched to Beam \(Mirror\): mirror is not on PATH/);
  assert.ok(!existsSync(join(fx.env.ORBIT_WT, BRANCH.replaceAll('/', '-'))) && !existsSync(join(fx.main, '.claude', 'worktrees')), 'nothing cut');
  assert.equal(fx.calls('mirror').length, 0); noOtherProvider(fx);
});

// ---- AC3: identity, status, resume ----------------------------------------------------------------------------

test('AC3: the record names the conversation as Mirror\'s, and status never takes a reused or stale pid for the session', { skip: NO_ZSH }, async (t) => {
  const fx = fixture(t);
  assert.equal(zsh(fx, '_task_pick mirror-tab').status, 0);
  const dir = join(fx.env.ORBIT_WT, BRANCH.replaceAll('/', '-'));
  const read = () => JSON.parse(spawnSync(process.execPath, [DISPATCH, 'status', '--dir', dir, '--json'], { cwd: fx.main, env: fx.env, encoding: 'utf8' }).stdout);
  let s = read();
  assert.equal(s.harness, 'mirror'); assert.equal(s.session, SESSION); assert.equal(s.state, 'exited'); assert.equal(s.task, TASK.id);
  const file = join(recordDir(fx.stateRoot, dir), 'record.json');
  const record = JSON.parse(readFileSync(file, 'utf8'));
  const withPid = (pid) => writeFileSync(file, JSON.stringify({ ...record, phase: 'interactive', pid }));
  // a live process the system gave the old pid to, which is not Mirror
  const other = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { detached: true, stdio: 'ignore' });
  fx.track(other.pid);
  withPid(other.pid);
  s = read(); assert.equal(s.state, 'exited'); assert.equal(s.reused_pid, true);
  // a live Mirror process (the fixture one: an interpreter running a script named mirror)
  const wait = join(fx.base, 'release-tui');
  const live = spawn(join(fx.bin, 'mirror'), TUI_ARGV, { cwd: dir, env: { ...fx.env, STUB_TUI_WAIT: wait }, detached: true, stdio: 'ignore' });
  fx.track(live.pid);
  withPid(live.pid);
  s = read(); assert.equal(s.state, 'running'); assert.equal(s.pid, live.pid);
  writeFileSync(wait, '');
  await new Promise((r) => live.on('exit', r));
  s = read(); assert.equal(s.state, 'exited', 'the pid is gone');
  assert.equal(status({ worktree: dir, root: fx.stateRoot, probe: () => undefined }).state, 'unknown', 'a pid ps cannot read is unknown, never exited');
});

test('AC3: the holds scanner shows a Mirror process as a Mirror agent holding its worktree, through its interpreter', (t) => {
  const fx = fixture(t);
  const dir = join(fx.base, 'wt', 'held-by-mirror'); mkdirSync(dir);
  const python = '/opt/homebrew/bin/python3.12';
  const procs = [
    { pid: 501, ppid: 1, args: `${python} /somewhere/.local/bin/mirror --no-update --api reflection --model ${MODEL} --conversation-id ${SESSION}`, cwd: dir, started: 1000 },
    { pid: 502, ppid: 501, args: '/somewhere/site-packages/mirror/bin/mirror-agent', cwd: dir, started: 1001 },
    { pid: 503, ppid: 1, args: `${python} /somewhere/.local/bin/mirror --version`, cwd: dir, started: 1002 },
    { pid: 504, ppid: 1, args: 'vim mirror', cwd: dir, started: 1003 },
    { pid: 505, ppid: 1, args: `${python} /somewhere/.local/bin/mirror acp`, cwd: dir, started: 1004 },
  ];
  writeFileSync(fx.env.OPS_PROCS, JSON.stringify(procs));
  const out = format(collect({ worktrees: [fx.main, dir], main: fx.main, env: { OPS_PROCS: fx.env.OPS_PROCS, OPS_CLAUDE_SESSIONS: join(fx.base, 'none'), OPS_CLAUDE_PROJECTS: join(fx.base, 'none'), OPS_CODEX_SESSIONS: join(fx.base, 'none') } }));
  assert.match(out, /^AGENT\tmirror:501\tmirror\t501\t\tinteractive\t\t1000\t/m, 'the session is a Mirror agent');
  assert.match(out, new RegExp(`^HOLD\\t${dir}\\tmirror:501\\tfolder\\t`, 'm'));
  assert.doesNotMatch(out, /AGENT\t\w+:50[345]\t/, 'a version print, an editor on a file named mirror and the ACP server are no agents');
  assert.equal(agentTool(procs[0].args), 'mirror'); assert.equal(agentTool(procs[2].args), null); assert.equal(agentTool(procs[3].args), null);
  assert.deepEqual(processLayer(procs[4].args), { layer: 'infra', name: 'Mirror ACP server' });
  assert.ok(isMirrorCommand('mirror --no-update exec -') && !isMirrorCommand('/bin/zsh mirror') && !isMirrorCommand(''));
  assert.match(agentPhrase({ agent: { tool: 'mirror', pid: 501, kind: 'interactive', name: '' }, state: 'working', worktree: dir }), /^Mirror \(pid 501\), working, in /);
});

// A stranded task in a worktree Mirror held: the task file committed on its branch, Mirror's lock, the launch record
// naming the conversation, and the conversation in Mirror's CLI store (as exec left it), started in that worktree.
function strandedMirror(fx, { cwd = null } = {}) {
  const id = 'T-RESUME000001', branch = 'chore/mint-resume', dir = join(fx.base, 'wt', 'resume');
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', branch, dir, 'origin/staging');
  const file = join(dir, 'docs', 'backlog', 't-resume000001.md');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `---\nid: ${id}\ntitle: Resume fixture\nstatus: TODO\n---\nExisting criteria\n`);
  fx.git('-C', dir, 'add', file); fx.git('-C', dir, 'commit', '-q', '-m', 'stranded task');
  writeFileSync(file, readFileSync(file, 'utf8') + 'Uncommitted refinement\n');
  fx.git('-C', fx.main, 'worktree', 'lock', '--reason', 'orbit:session=mirror:1700000000000', dir);
  const { dir: recordAt } = prepare({ task: id, worktree: dir, brief: 'the first brief', root: fx.stateRoot });
  const record = readRecord(recordAt);
  writeFileSync(join(recordAt, 'record.json'), JSON.stringify({ ...record, session: SESSION, phase: 'ended', started: '2026-10-30T01:00:00.000Z', ended: '2026-10-30T01:10:00.000Z' }));
  const db = new DatabaseSync(join(fx.home, '.mirror', 'cli.db'));
  db.exec('CREATE TABLE IF NOT EXISTS cli_user_messages (conversation_id TEXT NOT NULL, entry_id TEXT NOT NULL, sequence INTEGER NOT NULL, timestamp TEXT NOT NULL, content TEXT NOT NULL, cwd TEXT NOT NULL, git_key TEXT, model TEXT NOT NULL, PRIMARY KEY (conversation_id, entry_id))');
  db.prepare('INSERT INTO cli_user_messages VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(SESSION, 'u1', 1, '2026-10-30T01:00:05.000Z', 'the first brief', cwd ?? dir, null, MODEL);
  db.close();
  return { id, branch, dir, recordAt };
}

test('AC3: NOT LANDED resume opens the exact recorded Mirror conversation with the resume brief saved beside it; a store mismatch or a missing record refuses; fresh is a deliberate new conversation; never Claude or Codex', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const { id, dir, recordAt } = strandedMirror(fx);
  let r = zsh(fx, `_wt_resume '${id}'`, { env: { RESUME_ENGINE: 'mirror' } });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  let calls = fx.calls('mirror');
  assert.equal(calls.length, 1, 'the interactive view alone: no exec turn on a resume');
  assert.deepEqual(calls[0].argv, TUI_ARGV); assert.equal(calls[0].cwd, dir);
  const brief = readFileSync(join(recordAt, 'resume-brief.md'), 'utf8');
  assert.match(brief, /Continue the stranded backlog work T-RESUME000001/); assert.match(brief, /Uncommitted refinement/); assert.match(brief, /grants no consent to commit, push, open or merge/);
  assert.match(r.stdout, /Continue the stranded backlog work/, 'the brief is shown in the tab');
  assert.match(r.stderr, /resume brief above is saved at/); assert.match(r.stderr, new RegExp(`resuming conversation ${SESSION}`));
  assert.match(fx.git('-C', dir, 'status', '--porcelain'), /t-resume000001/, 'uncommitted work is preserved');
  const context = worktreeContext(dir, { engine: 'mirror', env: fx.env });
  assert.equal(context.source, 'conversation'); assert.equal(context.session, SESSION); assert.equal(context.engine, 'mirror');
  assert.deepEqual(resumeLaunch({ id, title: 'Resume fixture', branch: 'chore/mint-resume', path: 'docs/backlog/t-resume000001.md' }, dir, { engine: 'mirror', env: fx.env }).args.length, 1, 'the prompt alone: Mirror\'s interactive view takes none');
  // the store says the conversation was started elsewhere: refuse, never another conversation
  const db = new DatabaseSync(join(fx.home, '.mirror', 'cli.db'));
  db.prepare('UPDATE cli_user_messages SET cwd = ? WHERE conversation_id = ?').run(join(fx.base, 'elsewhere'), SESSION); db.close();
  r = zsh(fx, `_wt_resume '${id}'`, { env: { RESUME_ENGINE: 'mirror' } });
  assert.equal(r.status, 1, r.stdout); assert.match(r.stderr, new RegExp(`cannot resume the Mirror session .* conversation ${SESSION} was started in .*elsewhere, not ${dir}`));
  assert.match(r.stderr, /Start fresh \(R, or ctrl-f in BACKLOG\)/);
  assert.equal(fx.calls('mirror').length, 1, 'nothing launched on a mismatch');
  assert.throws(() => worktreeContext(dir, { engine: 'mirror', env: fx.env }), /was started in/);
  // fresh: a new conversation on the task record, as a dispatch: the exec turn, then its view
  r = zsh(fx, `_wt_resume '${id}' --fresh`, { env: { RESUME_ENGINE: 'mirror' } });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  calls = fx.calls('mirror');
  assert.equal(calls.length, 3); assert.deepEqual(calls[1].argv, EXEC_ARGV()); assert.match(calls[1].stdin, /Continue the stranded backlog work/); assert.deepEqual(calls[2].argv, TUI_ARGV);
  // no record at all: refuse
  rmSync(recordAt, { recursive: true });
  r = zsh(fx, `_wt_resume '${id}'`, { env: { RESUME_ENGINE: 'mirror' } });
  assert.equal(r.status, 1); assert.match(r.stderr, /no Mirror launch record exists for this worktree/);
  assert.equal(fx.calls('mirror').length, 3);
  noOtherProvider(fx);
});

test('AC3: the WORKTREES view resumes a Mirror-held worktree the same way', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const { dir, recordAt } = strandedMirror(fx);
  const token = Buffer.from(JSON.stringify({ path: dir })).toString('base64url');
  const r = zsh(fx, `_wt_view_action resume '${token}'`, { env: { RESUME_ENGINE: 'mirror' } });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const calls = fx.calls('mirror');
  assert.equal(calls.length, 1); assert.deepEqual(calls[0].argv, TUI_ARGV); assert.equal(calls[0].cwd, dir);
  assert.match(readFileSync(join(recordAt, 'resume-brief.md'), 'utf8'), /Continue the existing worktree work: chore\/mint-resume/);
  noOtherProvider(fx);
});

test('a dispatched turn shows its steps as Mirror records them, then a summary, ahead of the interactive view', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t, { activity: true });
  const entries = [
    assistantEntry({ reasoning: 'Read the parser first.', tools: [['bash', { command: 'git status' }]], usage: { prompt: 100, completion: 5, cached: 40 } }),
    resultEntry({ name: 'bash', output: 'Exit code: 1\nboom', exit: 1 }),
  ].map((b) => Buffer.from(b).toString('hex'));
  const reader = new DatabaseSync(join(fx.home, '.mirror', 'state.db'), { readOnly: true });
  let r;
  try {
    // Hold a real snapshot through the entire provider process, including every insert and its exit.
    // A rollback-journal writer fails deterministically here; no scheduling delay arranges the race.
    reader.exec('BEGIN');
    assert.equal(reader.prepare('SELECT COUNT(*) AS n FROM react_entry').get().n, 0);
    r = zsh(fx, '_task_pick mirror-tab', { env: { STUB_MODE: 'activity', STUB_ENTRIES: JSON.stringify(entries) } });
    assert.equal(reader.prepare('SELECT COUNT(*) AS n FROM react_entry').get().n, 0, 'the held snapshot stays stable');
  } finally { reader.exec('ROLLBACK'); reader.close(); }
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stderr, /conversation [0-9a-f]{32}; its steps follow as Mirror records them/);
  assert.doesNotMatch(r.stderr, /Mirror's own log/, 'the empty log is no longer what the tab points at');
  assert.match(r.stderr, /^ {2}\d\d:\d\d:\d\d · Read the parser first\.$/m);
  assert.match(r.stderr, /^ {2}\d\d:\d\d:\d\d \$ git status$/m);
  assert.match(r.stderr, /^ {2}\d\d:\d\d:\d\d ✗ exit 1: Exit code: 1$/m);
  assert.match(r.stderr, /the turn took \d+s: 1 tool call \(1 failed\), 1 model request, 100 prompt tokens \(40 cached\), 5 output tokens/);
  assert.equal(fx.calls('mirror').length, 2, 'the interactive view still opens');
  noOtherProvider(fx);
});

test('activity fixture reports a competing writer lock without successful partial output', t => {
  const fx = fixture(t, { activity: true });
  const writer = new DatabaseSync(join(fx.home, '.mirror', 'state.db'));
  const entries = [Buffer.from(assistantEntry({ reasoning: 'must not be written' })).toString('hex')];
  let r;
  try {
    writer.exec('BEGIN IMMEDIATE');
    r = spawnExited(process.execPath, [join(fx.bin, 'mirror'), ...EXEC_ARGV()], {
      cwd: fx.main, env: { ...fx.env, STUB_MODE: 'activity', STUB_ENTRIES: JSON.stringify(entries) },
      input: 'Fixture brief', encoding: 'utf8', timeout: 10000,
    });
    assert.equal(writer.prepare('SELECT COUNT(*) AS n FROM react_entry').get().n, 0);
  } finally { writer.exec('ROLLBACK'); writer.close(); }
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /database is locked/);
  assert.equal(r.stdout, '', 'a failed fixture never prints Done or partial success');
});

// ---- AC4: closure ----------------------------------------------------------------------------------------------

// AgentMessage payloads encoded with mirror 0.1.1's descriptors (tests/mirror-adapter.test.mjs): two assistant
// records with usage (prompt 1000/completion 50/cached 400; prompt 2000/completion 100/cached 1500/cache write 10).
const PAYLOADS = {
  a1: '1202613122141a060a04646f6e652a0808e8071032189003380142380a1d7265666c656374696f6e2f6265616d2d312e302d353031622d6132336212176f70656e61692d636861742d636f6d706c6574696f6e7372067475726e2d31',
  a2: '1202613222161a060a04646f6e652a0a08d00f106418dc0b200a380142380a1d7265666c656374696f6e2f6265616d2d312e302d353031622d6132336212176f70656e61692d636861742d636f6d706c6574696f6e7372067475726e2d31',
};
function agentStore(file, session, workspace) {
  const db = new DatabaseSync(file);
  db.exec("CREATE TABLE IF NOT EXISTS react_session (id TEXT PRIMARY KEY, workspace TEXT NOT NULL, lineage TEXT NOT NULL DEFAULT '[]', fork_points TEXT NOT NULL DEFAULT '[]')");
  db.exec('CREATE TABLE IF NOT EXISTS react_entry (id INTEGER PRIMARY KEY, session_id TEXT NOT NULL REFERENCES react_session(id), sequence INTEGER NOT NULL, entry_id TEXT NOT NULL, payload BLOB NOT NULL, UNIQUE (session_id, sequence), UNIQUE (session_id, entry_id))');
  db.prepare('INSERT INTO react_session (id, workspace) VALUES (?, ?)').run(session, workspace);
  Object.entries(PAYLOADS).forEach(([id, hex], i) => db.prepare('INSERT INTO react_entry (session_id, sequence, entry_id, payload) VALUES (?, ?, ?, ?)').run(session, i + 1, id, Uint8Array.from(Buffer.from(hex, 'hex'))));
  db.close();
}
const USAGE = { input: 1100, cache_creation: 10, cache_read: 1900, output: 150 };

test('AC4: closing a task in a Mirror-held worktree records harness mirror, the served model and the session\'s tokens once; unreadable records stay unknown; the ledger and lint accept the block', (t) => {
  // Historical OpenRouter payloads still close against their recorded host and model.
  const MODEL = 'reflection/beam-1.0-501b-a23b';
  const p = project(t);
  const task = create(p.b, { title: 'Closed by Mirror' }), second = create(p.b, { title: 'Closed with unreadable records' }), third = create(p.b, { title: 'Closed elsewhere' });
  p.git('-C', p.main, 'add', '-A'); p.git('-C', p.main, 'commit', '-q', '-m', 'tasks');
  const wt = join(p.base, 'wt-mirror');
  p.git('-C', p.main, 'worktree', 'add', '-q', '-b', 'feat/mirror', wt);
  p.git('-C', p.main, 'worktree', 'lock', '--reason', 'orbit:session=mirror:1700000000000', wt);
  const root = join(p.main, '.orbit', 'mirror');
  const { dir } = prepare({ task: task.id, worktree: wt, brief: 'brief', root, provider: 'openrouter', model: MODEL });
  const record = { ...readRecord(dir), session: SESSION, phase: 'ended', started: '2026-10-30T01:00:00.000Z' };
  writeFileSync(join(dir, 'record.json'), JSON.stringify(record));
  mkdirSync(join(p.env.HOME, '.mirror'), { recursive: true });
  agentStore(join(p.env.HOME, '.mirror', 'state.db'), SESSION, wt);
  const close = (id, env = {}) => {
    const r = spawnExited(join(p.main, 'bin', 'backlog'), ['done', id, '--json'], { cwd: wt, env: { ...p.env, ...env }, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return { actuals: parseTask(readFileSync(join(wt, 'backlog', `${id.toLowerCase()}.md`), 'utf8')).fm.actuals, stderr: r.stderr };
  };
  const expected = { session: SESSION, harness: 'mirror', model: MODEL, usage: USAGE };
  assert.deepEqual(close(task.id).actuals, expected, 'the worktree\'s own record, under Mirror\'s lock');
  assert.deepEqual(close(task.id).actuals, expected, 'closing twice never sums the session\'s records twice');
  // Mirror's records unreadable: the identity stays, the measurements are unknown, the closure still happens
  writeFileSync(join(p.env.HOME, '.mirror', 'state.db'), 'not a database');
  const unreadable = close(second.id);
  assert.deepEqual(unreadable.actuals, { session: SESSION, harness: 'mirror', model: MODEL });
  assert.match(unreadable.stderr, /Mirror's records cannot be read/); assert.match(unreadable.stderr, /closing with unknown measurements/);
  // the environment names the record (Mirror's tools inherit ORBIT_MIRROR_RECORD): the same session without the lock
  p.git('-C', p.main, 'worktree', 'unlock', wt);
  rmSync(join(p.env.HOME, '.mirror', 'state.db')); agentStore(join(p.env.HOME, '.mirror', 'state.db'), SESSION, wt);
  const other = create(p.b, { title: 'Closed from the environment' });
  p.git('-C', wt, 'add', '-A'); p.git('-C', wt, 'commit', '-q', '-m', 'closes in place');
  p.git('-C', p.main, 'add', '-A'); p.git('-C', p.main, 'commit', '-q', '-m', 'another task'); p.git('-C', wt, 'merge', '-q', p.config.branches.base);
  assert.deepEqual(close(other.id, { ORBIT_MIRROR_RECORD: join(dir, 'record.json') }).actuals,
    { session: SESSION, harness: 'mirror', model: MODEL },
    'another task cannot repeat the session total; the earlier unreadable allocation leaves usage unknown');
  // a record of another worktree is never this closure's, and nothing else is guessed
  const elsewhere = join(p.base, 'wt-other'); p.git('-C', p.main, 'worktree', 'add', '-q', '-b', 'feat/other', elsewhere);
  const r = spawnExited(join(p.main, 'bin', 'backlog'), ['done', third.id, '--json'], { cwd: elsewhere, env: { ...p.env, ORBIT_MIRROR_RECORD: join(dir, 'record.json') }, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(parseTask(readFileSync(join(elsewhere, 'backlog', `${third.id.toLowerCase()}.md`), 'utf8')).fm.actuals, undefined);
  // readers
  const report = spawnExited(join(p.main, 'bin', 'backlog'), ['ledger', '--json'], { cwd: wt, env: p.env, encoding: 'utf8' });
  assert.equal(report.status, 0, report.stderr);
  const row = JSON.parse(report.stdout).data.find((x) => x.id === task.id);
  assert.equal(row.harness, 'mirror'); assert.equal(row.model, MODEL); assert.deepEqual(row.usage, USAGE);
  const lint = spawnExited(join(p.main, 'bin', 'backlog'), ['lint'], { cwd: wt, env: p.env, encoding: 'utf8' });
  assert.equal(lint.status, 0, lint.stdout + lint.stderr);
});

for (const scenario of ['SIGHUP', 'closed-output', 'SIGINT', 'SIGTERM', 'interactive']) test(`a closed terminal (SIGHUP) ends the unattended turn and settles the record: ${scenario}`, { timeout: 25000 }, async t => {
  let child, interactivePid;
  t.after(async () => { await endPids([child?.pid, interactivePid].filter(Boolean)); });
  const fx = fixture(t, { trust: [] });
  const dir = fx.main;
  writeFileSync(join(fx.home, '.mirror', 'config.json'), JSON.stringify({ usage_warning_acknowledged: true, trusted_directories: [dir] }));
  const prepared = prepare({ worktree: dir, root: fx.stateRoot, brief: 'Hold this turn.' });
  child = spawn(process.execPath, [DISPATCH, 'run', '--dir', dir], { env: { ...fx.env, STUB_MODE: scenario === 'interactive' ? 'answer' : 'hang', ...(scenario === 'interactive' ? { STUB_TUI_WAIT: join(fx.base, 'release-tui') } : {}) }, stdio: scenario === 'closed-output' ? ['ignore', 'pipe', 'pipe'] : 'ignore' });
  const closed = new Promise(resolve => child.on('exit', (code, signal) => resolve({ code, signal })));
  for (let i = 0; i < 300 && !(scenario === 'interactive' ? readRecord(prepared.dir)?.phase === 'interactive' && fx.calls('mirror').length === 2 : readRecord(prepared.dir)?.session); i++) await new Promise(resolve => setTimeout(resolve, 20));
  const record = readRecord(prepared.dir);
  assert.equal(record.session, SESSION, 'the held turn started');
  if (scenario !== 'interactive') fx.track(record.pid);
  else interactivePid = record.pid;
  if (scenario === 'closed-output') { child.stdout.destroy(); child.stderr.destroy(); }
  child.kill(['SIGINT', 'SIGTERM'].includes(scenario) ? scenario : 'SIGHUP');
  await closed;
  assert.throws(() => process.kill(record.pid, 0), { code: 'ESRCH' }, 'Mirror is gone');
  if (scenario !== 'interactive') assert.throws(() => process.kill(-record.pid, 0), { code: 'ESRCH' }, 'the whole Mirror group is gone');
  const ended = readRecord(prepared.dir);
  assert.equal(ended.pid, null);
  assert.equal(ended.phase, 'ended');
  assert.equal(ended.exec.state, scenario === 'interactive' ? 'answered' : 'interrupted');
  assert.ok(ended.exec.ended && ended.ended);
  assert.equal(status({ worktree: dir, root: fx.stateRoot }).state, 'exited');
  assert.equal(fx.calls('mirror').length, ['SIGINT', 'SIGTERM', 'interactive'].includes(scenario) ? 2 : 1, 'interactive view opens only on a live terminal');
});
