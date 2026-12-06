// orbit dispatch <id> --headless --provider claude|codex (NF-MV8S57RUSFLF): Ops' dispatch with no terminal. Each test
// builds a scratch project (a main checkout on staging with a bare origin, adopted with a stub backlog CLI), a
// temporary HOME and a scratch PATH whose `claude`, `codex` and `npm` are fixture binaries that log their call. No real
// session is launched. The provider stubs print a short event stream and a final message; STUB_WAIT names a file they
// wait for, so a test can watch a run while it is still going.
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { assistantEntry } from './helpers/mirror-activity.mjs';
import { decodeActivity } from '../lib/mirror-adapter.mjs';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { endGroups, ownedProcesses } from './helpers/owned-processes.mjs';
import { localePs } from './helpers/locale-ps.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { jsonLines, readParsed } from './helpers/probe.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { MIRROR_SESSION, MIRROR_VERSION, waitExit } from './helpers/provider-launch.mjs';
import { fixtureActivation } from './helpers/practical-router.mjs';
import { readLaunches } from '../lib/router/launch-log.mjs';
import { activationFile } from '../lib/router/activation.mjs';
import { POLICY_VERSION, profileById, profileConfig } from '../lib/router/profiles.mjs';
import { budgetFile } from '../lib/router/budget.mjs';
import { switchFile } from '../plugin/lib/autonomy.mjs';
import { main as routerCommand } from '../ops/router.mjs';
import { agentTool, processLayer } from '../ops/agent_holds.mjs';
import { claim, listTrees, treeAt } from '../plugin/lib/worktree-owner.mjs';
import { cliVersion, listRuns, providerArgs } from '../ops/dispatch_headless.mjs';
import { readStateRecord, validateStateRecord } from '../lib/state-record.mjs';
import { VERSION_TIMEOUT_MS } from '../lib/harness-version.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const ORBIT = join(ROOT, 'bin', 'orbit');
const NO_ZSH = spawnSync('zsh', ['-c', 'true']).status !== 0 && 'zsh is not installed';
const ID = 'T-HEADLESS0001';
const nap = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const row = (id, status, extra = {}) => ({
  id, status, owner: 'agent', stream: 'implement', title: `headless task ${id.slice(-4)}`, points: 2, depends_on: [], blocked_reason: null,
  kind: 'feature', summary: 'A task the headless dispatch tests start.',
  acceptance_criteria: [{ id: 'AC1', text: 'it works', check: { command: 'true' } }], ...extra,
});

// A stub provider: logs its argv, cwd, process group and the env facts the tests read, prints an event stream on
// stdout, waits for STUB_WAIT when set, then ends with its final message (claude: a result event; codex: the file
// named by --output-last-message, as `codex exec` writes it).
const provider = (tool, log) => `#!${process.execPath}
const fs = require('fs'), { spawnSync } = require('child_process');
const argv = process.argv.slice(2);
if (argv[0] === '--version') { console.log('fixture'); process.exit(0); }
const pgid = spawnSync('ps', ['-o', 'pgid=', '-p', String(process.pid)], { encoding: 'utf8' }).stdout.trim(); // probe-allow: the stub logs its own group as a fact, not a probe of another process
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ tool: '${tool}', cwd: process.cwd(), argv, pid: process.pid, ppid: process.ppid, pgid,
  env: { CODEX_HOME: process.env.CODEX_HOME, ORBIT_HEADLESS: process.env.ORBIT_HEADLESS, ORBIT_STATE_DIR: process.env.ORBIT_STATE_DIR, CI: process.env.CI, CHAIN_RUN_ID: process.env.CHAIN_RUN_ID ?? null, ORBIT_SESSION_ROLE: process.env.ORBIT_SESSION_ROLE ?? null, ORBIT_ADMISSION_BY: process.env.ORBIT_ADMISSION_BY ?? null, CLAUDECODE: process.env.CLAUDECODE ?? null } }) + '\\n');
${tool === 'claude'
    ? "console.log(JSON.stringify({ type: 'system', subtype: 'init', session_id: 's-1' }));"
    : "console.log(JSON.stringify({ type: 'thread.started', thread_id: 't-1' }));"}
console.error('${tool} stderr line');
const until = process.env.STUB_WAIT;
const end = () => {
  if (process.env.STUB_FINISH && !fs.existsSync(process.env.STUB_FINISH)) { setTimeout(end, 25); return; }
${tool === 'claude'
    ? "  console.log(JSON.stringify({ type: 'result', subtype: 'success', result: 'claude finished ' + process.env.STUB_TAG }));"
    : `  const out = argv[argv.indexOf('--output-last-message') + 1];
  console.log(JSON.stringify({ type: 'item.completed', item: { type: 'command_execution', command: 'cat skills/observed/SKILL.md', exit_code: 0, status: 'completed' } }));
  console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: 'codex finished ' + process.env.STUB_TAG } }));
  fs.writeFileSync(out, 'codex finished ' + process.env.STUB_TAG + '\\n');`}
  process.exit(Number(process.env.STUB_EXIT || 0));
};
if (until) { const t = setInterval(() => { if (fs.existsSync(until)) { clearInterval(t); end(); } }, 50); } else end();
`;

// newWorktree: the project names a newWorktree command (scripts/new-worktree.sh) that logs each run's arguments and
// install hint to new-worktree.log, then cuts the worktree with git worktree add.
function fixture(t, rows = [row(ID, 'TODO')], { newWorktree = false, router = null, morse = null, pm = null, completionMs = 30_000, autoClean = false } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'dispatch-headless-')));
  const monitors = [];
  t.after(async () => {
    try {
      writeFileSync(join(base, 'release'), '');
      for (const { pid, dir } of monitors) {
        const marker = join(dir, 'exit.json');
        for (const end = Date.now() + completionMs; !existsSync(marker) && Date.now() < end;) await delay(25);
        assert.ok(existsSync(marker), `missing completion ${marker} (pid=${pid}); stderr: ${existsSync(join(dir, 'stderr.log')) ? readFileSync(join(dir, 'stderr.log'), 'utf8') : 'unavailable'}`);
        // exit.json precedes completeWorker: retain HOME and the project until the monitor exits too.
        await waitExit(pid);
      }
    } finally {
      await endGroups(monitors.map(({ pid }) => pid));
      rmSync(base, { recursive: true, force: true });
    }
  });
  const main = join(base, 'main'), origin = join(base, 'origin.git'), bin = join(base, 'bin'), home = join(base, 'home'), log = join(base, 'calls.jsonl');
  for (const d of [join(main, 'scripts'), bin, home, join(base, 'tmp'), join(base, 'sessions'), join(base, 'projects')]) mkdirSync(d, { recursive: true });
  writeFileSync(join(base, 'ledger.json'), JSON.stringify({ rows }));
  writeFileSync(join(main, 'scripts', 'backlog.sh'), `#!${process.execPath}\nconst fs = require('fs'); const a = process.argv.slice(2);\n` +
    `const rows = JSON.parse(fs.readFileSync(${JSON.stringify(join(base, 'ledger.json'))}, 'utf8')).rows;\n` +
    "const data = a[0] === 'blockers' || a[0] === 'unblockers' ? [] : a[0] === 'show' ? (rows.find((r) => r.id === a[1]) ?? {}) : rows;\n" +
    "process.stdout.write(JSON.stringify({ ok: true, data }));\n");
  chmodSync(join(main, 'scripts', 'backlog.sh'), 0o755);
  for (const tool of ['claude', 'codex']) { writeFileSync(join(bin, tool), provider(tool, log)); chmodSync(join(bin, tool), 0o755); }
  // npm ci leaves npm's own record of the install, node_modules/.package-lock.json, as the real one does
  writeFileSync(join(bin, 'npm'), `#!${process.execPath}\nconst fs = require('fs');\nfs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ tool: 'npm', cwd: process.cwd(), argv: process.argv.slice(2) }) + '\\n');\n` +
    "if (process.argv[2] === 'ci') { fs.mkdirSync('node_modules', { recursive: true }); fs.writeFileSync('node_modules/.package-lock.json', '{}\\n'); }\n");
  chmodSync(join(bin, 'npm'), 0o755);
  writeFileSync(join(bin, 'gh'), '#!/bin/sh\necho "[]"\n'); chmodSync(join(bin, 'gh'), 0o755);
  writeFileSync(join(base, 'procs.json'), '[]');
  const env = {
    ...Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !k.startsWith('CHAIN_') && !k.startsWith('CLAUDE'))),
    PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, HOME: home, TMPDIR: join(base, 'tmp'), TERM_PROGRAM: '', // path-allow: git, zsh and ps run the scratch dispatch and inspect the fixture process groups
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), OPS_PROGRESS_TTY: '/dev/null', OPS_ACTIVITY_LOG: join(base, 'activity.log'),
    OPS_PROCS: join(base, 'procs.json'), OPS_CLAUDE_SESSIONS: join(base, 'sessions'), OPS_CLAUDE_PROJECTS: join(base, 'projects'), OPS_CODEX_SESSIONS: join(base, 'codex'),
    CHAIN_RUN_ID: 'a-calling-run', ORBIT_SESSION_ROLE: 'scoping', CLAUDECODE: '1', STUB_TAG: 'ok',
  };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Ops Test\n\temail = ops@example.invalid\n[maintenance]\n\tauto = false\n[gc]\n\tauto = 0\n');
  writeFileSync(join(main, '.gitignore'), '.claude/\n.orbit/*\n!.orbit/config.json\n!.orbit/adapter.mjs\nnode_modules/\n');
  writeFileSync(join(main, 'package-lock.json'), '{"lockfileVersion": 3}\n');
  if (newWorktree) {
    writeFileSync(join(main, 'scripts', 'new-worktree.sh'), '#!/bin/sh\n' +
      `printf 'ORBIT_WORKTREE_INSTALL=%s ORBIT_WORKTREE_PURPOSE=%s args=%s\\n' "$ORBIT_WORKTREE_INSTALL" "$ORBIT_WORKTREE_PURPOSE" "$*" >> ${JSON.stringify(join(base, 'new-worktree.log'))}\n` +
      'dir=$1; shift\n[ "$1" = --no-track ] && shift\nexec git worktree add -q "$dir" "$@"\n');
    chmodSync(join(main, 'scripts', 'new-worktree.sh'), 0o755);
  }
  // Cleanup has its own enabled launch/drain tests; these fixtures own only dispatch monitors at teardown.
  const config = adoptFixture(main, { chain: false, extra: { worktrees: { autoClean } }, commands: { newWorktree: newWorktree ? 'scripts/new-worktree.sh' : undefined, mint: undefined, mintBrief: undefined, batchPlanBrief: undefined, refresh: undefined, mergeStatus: undefined } });
  if (router || morse || pm) writeFileSync(join(main, '.orbit', 'config.json'), `${JSON.stringify({ ...config, ...(router ? { router: { mode: router, workerHome: join(home, 'worker') } } : {}), ...(morse ? { morse } : {}), ...(pm ? { pm } : {}) }, null, 2)}\n`);
  const git = (...a) => {
    const r = spawnExited('git', a, { env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  git('init', '-q', '--bare', '-b', 'staging', origin); hermeticGit(origin);
  git('init', '-q', '-b', 'staging', main); hermeticGit(main);
  git('-C', main, 'add', '.');
  git('-C', main, 'commit', '-q', '-m', 'fixture');
  git('-C', main, 'remote', 'add', 'origin', origin);
  git('-C', main, 'push', '-q', '-u', 'origin', 'staging');
  const orbit = (args, extra = {}, command = ORBIT) => {
    const result = spawnExited(command, args, { cwd: main, encoding: 'utf8', timeout: 120_000, env: { ...env, ...extra } });
    // Register only launches this fixture owns; status tests can contain deliberately reused PIDs.
    for (const match of result.stdout.matchAll(/^run=\S+ pid=(\d+) log=(.+)$/gm)) monitors.push({ pid: Number(match[1]), dir: match[2] });
    return result;
  };
  // A headless session is still appending while a test polls for its first call: a half-written line reads as nothing yet.
  const calls = (tool) => (readParsed(log, jsonLines) ?? []).filter((c) => c.tool === tool);
  const runs = () => { const d = join(main, '.orbit', 'dispatch'); return existsSync(d) ? readdirSync(d).map((r) => join(d, r)) : []; };
  const waitFor = (file, ms = 30_000) => {
    for (const end = Date.now() + ms; !existsSync(file); nap(100)) assert.ok(Date.now() < end, `waited for ${file}`);
  };
  const status = (extra = {}, args = []) => {
    const r = orbit(['dispatch', 'status', '--json', ...args], extra);
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  return { base, main, origin, env, git, orbit, calls, runs, waitFor, status };
}

// T-MWXLVOODI5VD: a harness's first run after an upgrade is slow while macOS checks the new binary (codex 0.171.0 took
// 6.2 s). The 2 s bound killed the run's version probe, so cli_version went unrecorded with nothing said.
test('R1: the run\'s cli_version reads a mirror whose first --version takes 3 s, and a probe that never answers says it timed out', t => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-cli-version-')), seen = [];
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const command = join(dir, 'mirror');
  writeFileSync(command, `#!${process.execPath}
// clock-allow: outlasts the old 2 s version-probe bound on purpose, as a freshly upgraded binary's first run did
Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3000);
console.log(${JSON.stringify(MIRROR_VERSION)});
`, { mode: 0o755 });
  const plan = { command, cwd: dir, env: { PATH: '/usr/bin:/bin' } };
  for (const detached of [true, false]) assert.deepEqual(cliVersion(plan, { detached }), { version: MIRROR_VERSION, timeout: null }, `detached: ${detached}`);
  const lost = cliVersion(plan, { probe: (cmd, _args, options) => { seen.push(options.timeout);
    return { status: null, stdout: null, error: Object.assign(new Error(`spawnSync ${cmd} ETIMEDOUT`), { code: 'ETIMEDOUT' }) }; } });
  assert.equal(lost.version, null);
  assert.ok(lost.timeout.startsWith(`${command} --version did not answer within 15 s`), lost.timeout);
  // A probe that fails outright is still just unknown: only a timeout is reported as one.
  assert.deepEqual(cliVersion(plan, { probe: () => ({ status: 1, stdout: '' }) }), { version: null, timeout: null });
  assert.deepEqual(seen, [VERSION_TIMEOUT_MS]);
});

test('delayed writer: failed-assertion cleanup retains the folder until completion', { skip: NO_ZSH }, async (t) => {
  const hooks = [];
  const fx = fixture({ after: (hook) => hooks.push(hook) });
  const track = ownedProcesses(t, fx.base);
  const launched = fx.orbit(['dispatch', ID, '--headless', '--provider', 'claude'], {
    STUB_WAIT: join(fx.base, 'release'), STUB_FINISH: join(fx.base, 'finish'),
  });
  const pid = Number(/pid=(\d+)/.exec(launched.stdout)?.[1]);
  track(pid);
  assert.equal(launched.status, 0, launched.stderr);
  fx.waitFor(join(fx.base, 'calls.jsonl'));
  assert.throws(() => assert.fail('following assertion fails'), /following assertion fails/);
  const cleanup = Promise.resolve(hooks[0]());
  await delay(100);
  assert.ok(existsSync(fx.base), 'cleanup must retain the folder while the delayed writer is active');
  writeFileSync(join(fx.base, 'finish'), '');
  await cleanup;
  assert.equal(existsSync(fx.base), false);
});

test('missing completion: cleanup fails boundedly with the run and monitor named', { skip: NO_ZSH }, async (t) => {
  const hooks = [];
  const fx = fixture({ after: (hook) => hooks.push(hook) }, undefined, { completionMs: 200 });
  const track = ownedProcesses(t, fx.base);
  const launched = fx.orbit(['dispatch', ID, '--headless', '--provider', 'claude'], {
    STUB_WAIT: join(fx.base, 'never-release'),
  });
  const pid = Number(/pid=(\d+)/.exec(launched.stdout)?.[1]);
  track(pid);
  assert.equal(launched.status, 0, launched.stderr);
  const [run] = fx.runs();
  const start = Date.now();
  await assert.rejects(async () => hooks[0](), (error) => {
    assert.ok(error.message.includes(join(run, 'exit.json')), error.message);
    assert.ok(error.message.includes(`pid=${pid}`), error.message);
    return true;
  });
  assert.ok(Date.now() - start < 5000, 'bounded wait and process reaping'); // clock-allow: the missing-completion deadline itself is under test
  assert.equal(existsSync(fx.base), false, 'abnormal cleanup removes only after ending the owned group');
});

/** A second clone pushes a commit to origin/staging, so the main checkout is behind until dispatch pulls it. */
function advanceOrigin(fx) {
  const other = join(fx.base, 'other');
  fx.git('clone', '-q', '--no-hardlinks', '-b', 'staging', fx.origin, other); hermeticGit(other);
  writeFileSync(join(other, 'later.txt'), 'landed after the main checkout was cut\n');
  fx.git('-C', other, 'add', 'later.txt');
  fx.git('-C', other, 'commit', '-q', '-m', 'later');
  fx.git('-C', other, 'push', '-q', 'origin', 'staging');
  return spawnSync('git', ['-C', other, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
}

for (const [tool, delivery] of [['claude', 'hook'], ['codex', 'hook']]) {
  test(`${tool}: the dispatch writes the kind's pack before the session starts and records pack_delivery ${delivery}`, { skip: NO_ZSH }, (t) => {
    const fx = fixture(t);
    const r = fx.orbit(['dispatch', ID, '--headless', '--provider', tool]);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const [run] = fx.runs();
    fx.waitFor(join(run, 'exit.json'));
    const [call] = fx.calls(tool);
    assert.equal(readFileSync(join(call.cwd, '.orbit', 'pack.md'), 'utf8'), readFileSync(join(ROOT, 'packs', 'implement-feature.md'), 'utf8'));
    assert.equal(JSON.parse(readFileSync(join(run, 'run.json'), 'utf8')).pack_delivery, delivery);
    const [row] = jsonLines(readFileSync(join(fx.main, '.orbit', 'pack-delivery.jsonl'), 'utf8'));
    assert.deepEqual([row.task, row.site, row.harness, row.pack, row.pack_delivery], [ID, 'headless', tool, 'implement-feature', delivery]);
    assert.equal(row.run, JSON.parse(readFileSync(join(run, 'run.json'), 'utf8')).id);
    assert.equal(spawnExited('git', ['-C', call.cwd, 'status', '--porcelain'], { encoding: 'utf8' }).stdout, '');
  });
}

test('claude: pulls the main checkout, cuts the task worktree, runs npm ci and starts claude -p detached inside it, logging brief, events and final message', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const tip = advanceOrigin(fx);
  writeFileSync(join(fx.base, 'note.md'), 'Start with the parser; the operator is away until morning.\n');
  const r = fx.orbit(['dispatch', ID, '--headless', '--provider', 'claude', '--note', join(fx.base, 'note.md')]);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.equal(spawnSync('git', ['-C', fx.main, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim(), tip, 'the main checkout was pulled first');

  const [run, ...more] = fx.runs();
  assert.ok(run && !more.length, `one run folder: ${fx.runs()}`);
  fx.waitFor(join(run, 'exit.json'));
  const wt = join(fx.main, '.claude', 'worktrees', 'feat-t-headless0001-headless-task-0001');
  assert.ok(existsSync(join(wt, 'later.txt')), 'the worktree is cut from the pulled origin/staging');
  assert.equal(spawnSync('git', ['-C', wt, 'branch', '--show-current'], { encoding: 'utf8' }).stdout.trim(), 'feat/t-headless0001-headless-task-0001');

  const [npm] = fx.calls('npm');
  assert.deepEqual(npm?.argv, ['ci', '--prefer-offline', '--no-audit', '--no-fund'], 'npm ci, since the worktree has a lockfile');
  assert.equal(realpathSync(npm.cwd), wt);
  const [call, ...again] = fx.calls('claude');
  assert.ok(call && !again.length, 'one claude session');
  assert.equal(realpathSync(call.cwd), wt, 'started inside its worktree');
  assert.equal(call.argv[0], '-p');
  assert.deepEqual(call.argv.slice(call.argv.indexOf('--output-format'), call.argv.indexOf('--output-format') + 2), ['--output-format', 'stream-json']);
  assert.ok(call.argv.includes('--verbose'), 'stream-json in print mode needs --verbose');
  const record = JSON.parse(readFileSync(join(run, 'run.json'), 'utf8')), session = record.session;
  assert.match(r.stdout, new RegExp(`^dispatched ${ID} headless to Claude in .*: orbit dispatch status$`, 'm'), 'no model named: Orbit set none, so Claude runs its own default');
  assert.deepEqual([record.requested, record.launched], [{ harness: 'claude', pinned: true }, { harness: 'claude', model: null, effort: null, model_provider: null }]);
  assert.equal(call.argv[call.argv.indexOf('--session-id') + 1], session, 'the session id run.json records, for claude --resume');
  assert.notEqual(call.pgid, String(process.pid), 'its own process group, away from the caller');
  assert.equal(call.pgid, String(call.ppid), 'the group the detached monitor leads');
  assert.deepEqual(call.env, { ORBIT_HEADLESS: '1', ORBIT_STATE_DIR: join(fx.main, '.orbit'), CI: 'true', CHAIN_RUN_ID: null, ORBIT_SESSION_ROLE: null, ORBIT_ADMISSION_BY: null, CLAUDECODE: null }, 'headless, with its run state directory and no caller run, session or role');

  const brief = call.argv.at(-1);
  assert.equal(readFileSync(join(run, 'brief.md'), 'utf8').trim(), brief.trim(), 'the brief is logged as sent');
  assert.equal(record.brief_digest, createHash('sha256').update(brief).digest('hex'));
  assert.match(brief, new RegExp(`backlog task ${ID}`));
  assert.match(brief, /launched inside that worktree, so it is already isolated: do not call EnterWorktree/, 'the Claude form says it was launched inside its worktree');
  assert.match(brief, /headless/i);
  assert.match(brief, /No operator is at a terminal/);
  assert.doesNotMatch(brief, /watches this session in agent view/);
  assert.match(brief, /## Note from the operator\nStart with the parser/);
  assert.match(readFileSync(join(run, 'events.jsonl'), 'utf8'), /"subtype":"init"/, 'the event stream');
  assert.match(readFileSync(join(run, 'stderr.log'), 'utf8'), /claude stderr line/);
  assert.equal(readFileSync(join(run, 'final.md'), 'utf8').trim(), 'claude finished ok', 'the final message');
  assert.equal(JSON.parse(readFileSync(join(run, 'exit.json'), 'utf8')).code, 0);

  const [s] = fx.status();
  assert.equal(s.state, 'exited');
  assert.equal(s.task, ID);
  assert.equal(s.provider, 'claude');
  assert.equal(s.exit_code, 0);
  assert.equal(s.session, session);
  assert.equal(realpathSync(s.worktree), wt);
  const text = fx.orbit(['dispatch', 'status']);
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, new RegExp(`exited\\s+${ID}\\s+claude`));
});

// bin/orbit execs the dispatch shell or the Router in place. Record its actual pid and cwd
// at each entry, so the Router's child hold first appears after dispatch has cut the worktree.
function agentShell(fx) {
  const wrapper = join(fx.base, 'bin', 'orbit');
  writeFileSync(wrapper, `#!/bin/sh
case "$1:$2" in dispatch:*|router:request)
  node -e '
    const agent = ${process.pid}, parent = Number(process.argv[1]);
    const procs = [{pid: agent, ppid: 1, args: "claude", cwd: process.env.HOME}];
    if (parent !== agent) procs.push({pid: parent, ppid: agent, args: "node", cwd: process.env.HOME});
    procs.push({pid: process.ppid, ppid: parent, args: "sh", cwd: process.cwd()});
    require("node:fs").writeFileSync(process.env.OPS_PROCS, JSON.stringify(procs));
  ' "$PPID"
esac
exec "$FIXTURE_ORBIT" "$@"
`, { mode: 0o755 });
  return (extra = {}) => fx.orbit(['dispatch', ID, '--headless', '--provider', 'codex'], { FIXTURE_ORBIT: ORBIT, ...extra }, wrapper);
}

test("an agent session's own shell cannot dispatch headless, and nothing is cut", { skip: NO_ZSH }, async (t) => {
  for (const router of ['automatic', 'fixed']) await t.test(router, (t) => {
    const fx = fixture(t, undefined, { router });
    const head = advanceOrigin(fx);
    const stores = join(fx.main, '.orbit', 'router');
    mkdirSync(stores, { recursive: true });
    writeFileSync(join(stores, 'ledger-rows.json'), JSON.stringify({ v: 1, head, as_of: new Date().toISOString(), rows: [] }));
    const git = (...args) => fx.git('-C', fx.main, ...args);
    const trees = git('worktree', 'list', '--porcelain'), branches = git('branch', '--list');
    const gates = join(fx.base, 'gates.json');
    writeFileSync(gates, JSON.stringify(PASS));
    const launch = agentShell(fx);
    const r = launch({ ORBIT_ROUTER_GATES: gates });
    assert.equal(r.status, 1, r.stderr + r.stdout);
    assert.equal(r.stderr, `${ID} not dispatched: an agent session cannot launch a headless dispatch: hand the operator the list (orbit backlog ready)\n`);
    assert.equal(r.stdout, '');
    assert.equal(existsSync(join(fx.main, 'later.txt')), false, 'main was not pulled');
    assert.equal(git('worktree', 'list', '--porcelain'), trees, 'no cut or reservation');
    assert.equal(git('branch', '--list'), branches);
    assert.deepEqual(fx.calls('npm'), []);
    assert.deepEqual(fx.runs(), []);
  });
});

test('a named launcher can dispatch from the same process tree', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const launch = agentShell(fx);
  const r = launch({ ORBIT_ADMISSION_BY: 'drain' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fx.runs().length, 1);
});

// EN-MX4M70W9HFDW: an interactive PM session (ORBIT_SESSION_ROLE=pm) may dispatch where the main checkout's config grants
// pm.allowDispatch; the launch is admitted as `pm`, and the worker it starts carries neither the role nor the launcher.
test('a PM session dispatches headless under pm.allowDispatch, admitted as pm, and its worker inherits no PM authority', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t, undefined, { pm: { allowDispatch: true } });
  const launch = agentShell(fx);
  const r = launch({ ORBIT_SESSION_ROLE: 'pm' });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, new RegExp(`dispatched ${ID} headless`));
  const [run] = fx.runs();
  const record = JSON.parse(readFileSync(join(run, 'run.json'), 'utf8'));
  assert.equal(record.admission_by, 'pm');
  fx.waitFor(join(run, 'exit.json'));
  const [call] = fx.calls('codex');
  assert.equal(call.env.ORBIT_SESSION_ROLE, null, 'the worker is not a PM session');
  assert.equal(call.env.ORBIT_ADMISSION_BY, null, 'the worker launches nothing as pm');
});

test('a PM session is refused like any agent where pm.allowDispatch is false or absent, and nothing is cut', { skip: NO_ZSH }, async (t) => {
  for (const [name, pm] of [['absent', null], ['false', { allowDispatch: false, allowDrain: true, allowMerge: true }]]) await t.test(name, (t) => {
    const fx = fixture(t, undefined, { pm });
    const branches = fx.git('-C', fx.main, 'branch', '--list');
    const r = agentShell(fx)({ ORBIT_SESSION_ROLE: 'pm' });
    assert.equal(r.status, 1, r.stderr + r.stdout);
    assert.equal(r.stderr, `${ID} not dispatched: an agent session cannot launch a headless dispatch: hand the operator the list (orbit backlog ready)\n` +
      "a PM session may dispatch only where the main checkout's .orbit/config.json sets pm.allowDispatch: true\n");
    assert.equal(fx.git('-C', fx.main, 'branch', '--list'), branches);
    assert.deepEqual(fx.runs(), []);
  });
});

test('pm.allowDispatch grants nothing to an agent session that is not a PM session', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t, undefined, { pm: { allowDispatch: true } });
  const r = agentShell(fx)({ ORBIT_SESSION_ROLE: 'scoping' });
  assert.equal(r.status, 1, r.stderr + r.stdout);
  assert.equal(r.stderr, `${ID} not dispatched: an agent session cannot launch a headless dispatch: hand the operator the list (orbit backlog ready)\n`);
  assert.deepEqual(fx.runs(), []);
});

test('an unreadable launcher process table refuses before pulling', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  advanceOrigin(fx);
  const r = fx.orbit(['dispatch', ID, '--headless', '--provider', 'codex'], { OPS_PROCS: join(fx.base, 'missing.json') });
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /cannot determine the dispatch launcher: .*missing\.json/);
  assert.equal(existsSync(join(fx.main, 'later.txt')), false);
  assert.deepEqual(fx.runs(), []);
});

test('codex: starts codex exec --json in the task worktree; the final message comes from --output-last-message', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const r = fx.orbit(['dispatch', ID, '--headless', '--provider', 'codex'], { STUB_TAG: 'codex-run' });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const [run] = fx.runs();
  fx.waitFor(join(run, 'exit.json'));
  const [call, ...again] = fx.calls('codex');
  assert.ok(call && !again.length, 'one codex session');
  assert.deepEqual(call.argv.slice(0, 2), ['exec', '--json']);
  assert.match(realpathSync(call.cwd), /\.claude\/worktrees\/feat-t-headless0001-/);
  assert.notEqual(call.pgid, String(process.pid));
  const brief = call.argv.at(-1);
  assert.match(brief, /No operator is at a terminal/);
  assert.doesNotMatch(brief, /EnterWorktree/, 'the launched-inside sentence is the Claude form');
  assert.doesNotMatch(brief, /The operator is at this terminal/);
  assert.match(readFileSync(join(run, 'events.jsonl'), 'utf8'), /thread\.started/);
  assert.deepEqual(JSON.parse(readFileSync(join(run, 'evidence.json'), 'utf8')).skill_loads, [{ skill: 'observed', count: 1 }]);
  assert.equal(readFileSync(join(run, 'final.md'), 'utf8').trim(), 'codex finished codex-run');
  assert.deepEqual(fx.calls('claude'), []);
  const [s] = fx.status();
  assert.deepEqual([s.state, s.provider, s.exit_code], ['exited', 'codex', 0]);
});

// T-MWAIWJYTWT4N: an explicit --provider pins the harness. The project routes automatically and the launcher is handed
// a decision and passing gates the way a launch site hands them (ORBIT_ROUTER_DECISION, ORBIT_ROUTER_GATES), so no
// Router command runs: what is under test is which harness the decision may move.
const PASS = Object.fromEntries(['G1', 'G2', 'G3', 'G4'].map((g) => [g, { verdict: 'pass', expires_at: '2099-01-01' }]));
const CHOICE = { claude: { harness: 'claude', model: 'claude-fable-5-1[1m]', effort: 'high' }, codex: { harness: 'codex', model: 'gpt-6.1-sol', effort: 'medium' } };
function decided(fx, harness) {
  const decision = join(fx.base, 'decision.json'), gates = join(fx.base, 'gates.json');
  writeFileSync(decision, JSON.stringify({ outcome: 'selected', choice: CHOICE[harness], reasons: [] }));
  writeFileSync(gates, JSON.stringify(PASS));
  return { ORBIT_ROUTER_DECISION: decision, ORBIT_ROUTER_GATES: gates };
}

test('automatic routing: --provider pins the harness, so a decision for Codex refuses a Claude or Mirror dispatch with its reason and starts nothing', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t, [row(ID, 'TODO')], { router: 'automatic' });
  const route = decided(fx, 'codex');
  const r = fx.orbit(['dispatch', ID, '--headless', '--provider', 'claude'], route);
  assert.equal(r.status, 1, r.stderr + r.stdout);
  assert.match(r.stderr, /router: site-harness: the decision chose codex.* but this site launches claude/);
  assert.match(r.stderr, /dispatch: route refused: site-harness/);
  assert.match(r.stderr, new RegExp(`not dispatched: ${ID}`));
  assert.doesNotMatch(r.stdout, /dispatched/);
  // Mirror, at the launcher: the refusal comes before Mirror's own setup is read, and Codex is never the substitute.
  const mirror = spawnExited(process.execPath, [join(ROOT, 'ops', 'dispatch_headless.mjs'), 'launch', '--task', ID, '--provider', 'mirror', '--dir', fx.main, '--state', join(fx.main, '.orbit')],
    { cwd: fx.main, env: { ...fx.env, ...route }, input: 'the brief', encoding: 'utf8', timeout: 60_000 });
  assert.equal(mirror.status, 1, mirror.stderr + mirror.stdout);
  assert.match(mirror.stderr, /router: site-harness: the decision chose codex.* but this site launches mirror/);
  assert.equal(mirror.stdout, '');
  assert.deepEqual([fx.calls('claude'), fx.calls('codex'), fx.runs()], [[], [], []]);
});

test('automatic routing: the pinned harness takes the Router\'s model, and the dispatched line and run.json name what launched', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t, [row(ID, 'TODO')], { router: 'automatic' });
  const r = fx.orbit(['dispatch', ID, '--headless', '--provider', 'codex'], decided(fx, 'codex'));
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const [run] = fx.runs();
  fx.waitFor(join(run, 'exit.json'));
  assert.match(r.stdout, new RegExp(`^dispatched ${ID} headless to Codex, gpt-6\\.1-sol medium in .*: orbit dispatch status$`, 'm'));
  assert.match(r.stdout, /^run=\S+ pid=\d+ log=.+$/m, 'the launch\'s own line still names the run, as the drain reads it');
  assert.doesNotMatch(r.stdout, /^launched=/m);
  const record = JSON.parse(readFileSync(join(run, 'run.json'), 'utf8'));
  assert.equal(record.provider, 'codex');
  assert.deepEqual(record.requested, { harness: 'codex', pinned: true });
  assert.deepEqual(record.launched, { harness: 'codex', model: 'gpt-6.1-sol', effort: 'medium', model_provider: null });
  const [call, ...again] = fx.calls('codex');
  assert.ok(call && !again.length, 'one codex session');
  assert.equal(call.argv[call.argv.indexOf('-m') + 1], 'gpt-6.1-sol', 'the model the Router chose within Codex');
  assert.deepEqual(fx.calls('claude'), []);
});

test('Let Orbit decide: only that path lets the decision choose the harness, and the dispatched line names the one that launched', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t, [row(ID, 'TODO')], { router: 'automatic' });
  // The chooser's call (_task_pick, orbit-auto): Codex is only the fallback when no decision can be built.
  const r = spawnExited('zsh', ['-f', '-c', 'source "$ORBIT_HOME/ops/agents.zsh" && _orbit_here && _task_headless "$@"', 'orbit-dispatch', ID, 'codex', '', '', 'decide'],
    { cwd: fx.main, encoding: 'utf8', timeout: 120_000, env: { ...fx.env, ORBIT_HOME: ROOT, ...decided(fx, 'claude') } });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const [run] = fx.runs();
  fx.waitFor(join(run, 'exit.json'));
  assert.match(r.stdout, new RegExp(`^dispatched ${ID} headless to Claude, claude-fable-5-1\\[1m\\] high in .*: orbit dispatch status$`, 'm'), 'the launched harness, not the requested one');
  const record = JSON.parse(readFileSync(join(run, 'run.json'), 'utf8'));
  assert.equal(record.provider, 'claude');
  assert.deepEqual(record.requested, { harness: 'codex', pinned: false });
  assert.deepEqual(record.launched, { harness: 'claude', model: 'claude-fable-5-1[1m]', effort: 'high', model_provider: null });
  const [call] = fx.calls('claude');
  assert.equal(call.argv[call.argv.indexOf('--model') + 1], 'claude-fable-5-1[1m]');
  assert.deepEqual(fx.calls('codex'), []);
});

// BF-MX4KRPE43MX2. `orbit dispatch --provider auto` names Codex only as what runs when no decision can be applied, but
// the shell reserved the worktree and rendered the brief for Codex before the Router had chosen: the worktree was locked
// orbit:session=codex:<ms>, which only Codex's SessionStart claims, so a routed Claude or Antigravity session was refused
// every edit by the worktree guard; and it was told to read AGENTS.md and never that it was already inside its worktree.
const lockReason = (fx, dir) => {
  const block = fx.git('-C', fx.main, 'worktree', 'list', '--porcelain').split('\n\n').find((b) => b.split('\n')[0] === `worktree ${dir}`);
  assert.ok(block, `no worktree ${dir}`);
  return block.split('\n').find((l) => l.startsWith('locked'))?.slice(7) ?? null;
};
// What each harness's SessionStart claim may take: Claude's (plugin/hooks/worktree-claim.mjs) accepts no provider's reservation.
const claudeClaims = (fx, dir) => claim(treeAt(listTrees(fx.main), dir), 'claude-session-fixture', Date.now(), null);

test('R1: --provider auto reserves the worktree as a launch the routed session can claim, and briefs the harness that runs', { skip: NO_ZSH }, async (t) => {
  for (const [harness, title] of [['claude', 'Claude'], ['codex', 'Codex']]) await t.test(`the Router chooses ${title}`, (t) => {
    const fx = fixture(t, [row(ID, 'TODO')], { router: 'automatic' });
    writeFileSync(join(fx.base, 'note.md'), 'Start with the parser.\n');
    const r = fx.orbit(['dispatch', ID, '--headless', '--provider', 'auto', '--note', join(fx.base, 'note.md')], decided(fx, harness));
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const [run] = fx.runs();
    fx.waitFor(join(run, 'exit.json'));
    const record = JSON.parse(readFileSync(join(run, 'run.json'), 'utf8'));
    assert.deepEqual([record.requested, record.launched.harness], [{ harness: 'codex', pinned: false }, harness]);
    const [call] = fx.calls(harness), wt = realpathSync(call.cwd);
    // The stub runs no SessionStart hook, so the lock is still the one the dispatch reserved.
    assert.match(lockReason(fx, wt), /^orbit:launch=\d+$/, 'a launch reservation, whichever harness the Router then chose');
    assert.equal(claudeClaims(fx, wt), true, 'which a Claude session claims at SessionStart');
    assert.match(lockReason(fx, wt), /^orbit:session=claude-session-fixture$/);
    const brief = call.argv.at(-1);
    assert.equal(readFileSync(join(run, 'brief.md'), 'utf8').trim(), brief.trim());
    assert.match(brief, /No operator is at a terminal/);
    assert.match(brief, /## Note from the operator\nStart with the parser\./, 'the note is on the form that was sent');
    if (harness === 'claude') {
      assert.match(brief, /launched inside that worktree, so it is already isolated: do not call EnterWorktree/);
      assert.match(brief, /Read CLAUDE\.md first/);
      assert.doesNotMatch(brief, /AGENTS\.md|Re-read `\.orbit\/pack\.md`/, 'nothing of the Codex form');
    } else {
      assert.match(brief, /Read AGENTS\.md first/);
      assert.doesNotMatch(brief, /EnterWorktree|CLAUDE\.md/, 'the fallback harness keeps its own form');
      // A routed Codex worker reads no ~/.codex block: its brief gives the guidance and the route it has (T-MW30UA9DTRKH).
      assert.match(brief, /Delegating: stay inline by default\..* (No child route exists here: stay inline|Child route here: `orbit router child`)\./);
      assert.doesNotMatch(brief, /Child route here: Codex sub-agents/, 'a routed launch has the delegation namespace removed');
    }
    // Every form the shell rendered is kept with the run, so a recovery on another harness is briefed for it too.
    const forms = JSON.parse(readFileSync(join(run, 'briefs.json'), 'utf8'));
    assert.deepEqual(Object.keys(forms).sort(), ['antigravity', 'claude', 'codex', 'mirror']);
    assert.match(forms.antigravity, /This session is one unattended Antigravity turn\..*git push and gh pr create use this repository's token/s);
    assert.match(forms.mirror, /This session is one unattended Mirror turn/);
    for (const form of Object.values(forms)) assert.match(form, /## Note from the operator\nStart with the parser\./);
  });
});

test('a pinned --provider codex keeps its lasting Codex reservation, which no Claude session claims, and writes no other brief', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const r = fx.orbit(['dispatch', ID, '--headless', '--provider', 'codex']);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const [run] = fx.runs();
  fx.waitFor(join(run, 'exit.json'));
  const wt = realpathSync(fx.calls('codex')[0].cwd);
  assert.match(lockReason(fx, wt), /^orbit:session=codex:\d+$/);
  assert.equal(claudeClaims(fx, wt), false);
  assert.equal(existsSync(join(run, 'briefs.json')), false);
  assert.doesNotMatch(readFileSync(join(run, 'brief.md'), 'utf8'), /Delegating: stay inline/, 'an unrouted Codex reads the guidance in its ~/.codex block');
});

test('a brief named for a harness the launcher cannot start, or one that cannot be read, refuses the launch', (t) => {
  const fx = fixture(t);
  const launch = (...forms) => spawnExited(process.execPath, [join(ROOT, 'ops', 'dispatch_headless.mjs'), 'launch', '--task', ID, '--provider', 'codex', '--router-harness',
    '--dir', fx.main, '--state', join(fx.main, '.orbit'), ...forms.flatMap((f) => ['--brief-for', f])], { cwd: fx.main, env: fx.env, input: 'the brief', encoding: 'utf8', timeout: 60_000 });
  writeFileSync(join(fx.base, 'form.md'), 'a form\n');
  writeFileSync(join(fx.base, 'empty.md'), '');
  for (const [form, expected] of [[`gemini=${join(fx.base, 'form.md')}`, /--brief-for takes <harness>=<file>.*not gemini/], ['claude', /--brief-for takes <harness>=<file>/],
    [`claude=${join(fx.base, 'missing.md')}`, /cannot read the claude brief .*missing\.md/], [`claude=${join(fx.base, 'empty.md')}`, /the claude brief .*empty\.md is empty/]]) {
    const r = launch(form);
    assert.equal(r.status, 1, form + r.stdout);
    assert.match(r.stderr, expected, form);
    assert.equal(r.stdout, '');
  }
  assert.deepEqual([fx.runs(), fx.calls('codex'), fx.calls('claude')], [[], [], []]);
});

test('continues its existing worktree: the same task dispatched twice runs in one worktree, cut once through the project\'s newWorktree command and installed once', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t, [row(ID, 'TODO')], { newWorktree: true });
  const wt = join(fx.main, '.claude', 'worktrees', 'feat-t-headless0001-headless-task-0001');
  const first = fx.orbit(['dispatch', ID, '--headless', '--provider', 'claude'], { STUB_TAG: 'first' });
  assert.equal(first.status, 0, first.stderr + first.stdout);
  fx.waitFor(join(fx.runs()[0], 'exit.json'));
  // A real session's SessionStart hook claims the launch reservation as orbit:session=<id>@<its process>
  // (plugin/lib/worktree-owner.mjs); the stub has no hooks, so the test claims it as the hook would. Its process has
  // ended, so the next dispatch takes the worktree over.
  fx.git('-C', fx.main, 'worktree', 'unlock', wt);
  fx.git('-C', fx.main, 'worktree', 'lock', '--reason', `orbit:session=s-1@${fx.calls('claude')[0].pid}`, wt);
  const second = fx.orbit(['dispatch', ID, '--headless', '--provider', 'claude'], { STUB_TAG: 'second' });
  assert.equal(second.status, 0, second.stderr + second.stdout);
  for (const run of fx.runs()) fx.waitFor(join(run, 'exit.json'));
  assert.equal(fx.runs().length, 2, 'two runs');
  const trees = spawnSync('git', ['-C', fx.main, 'worktree', 'list', '--porcelain'], { encoding: 'utf8' }).stdout.match(/^worktree .*/gm);
  assert.deepEqual(trees.map((l) => realpathSync(l.slice(9))), [fx.main, wt], 'one task worktree, beside the main checkout');
  assert.deepEqual(readFileSync(join(fx.base, 'new-worktree.log'), 'utf8').trim().split('\n'),
    [`ORBIT_WORKTREE_INSTALL=lean ORBIT_WORKTREE_PURPOSE=dispatch args=${wt} --no-track -b feat/t-headless0001-headless-task-0001 origin/staging`],
    'the newWorktree command ran once, for dispatch, with the lean install hint: no second cut');
  assert.deepEqual(fx.calls('npm').map((c) => [c.argv, realpathSync(c.cwd)]), [[['ci', '--prefer-offline', '--no-audit', '--no-fund'], wt]], 'npm ci once: the second run keeps the current install');
  assert.deepEqual(fx.calls('claude').map((c) => realpathSync(c.cwd)), [wt, wt], 'both sessions start in the one worktree');
});

test('status: a live run is running, one silent past the threshold is silent, and it is exited once it ends', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const release = join(fx.base, 'release');
  const r = fx.orbit(['dispatch', ID, '--headless', '--provider', 'claude'], { STUB_WAIT: release, STUB_EXIT: '3' });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const [run] = fx.runs();
  for (const end = Date.now() + 30_000; !fx.calls('claude').length; nap(100)) assert.ok(Date.now() < end, 'claude started');
  let [s] = fx.status();
  assert.equal(s.state, 'running', JSON.stringify(s));
  // nothing written for an hour: silent at a 30-minute threshold, still running at a two-hour one
  const old = new Date(Date.now() - 60 * 60_000);
  for (const f of readdirSync(run)) utimesSync(join(run, f), old, old);
  [s] = fx.status({}, ['--silent-minutes', '30']);
  assert.equal(s.state, 'silent', JSON.stringify(s));
  assert.ok(s.silent_minutes >= 59, JSON.stringify(s));
  [s] = fx.status({}, ['--silent-minutes', '120']);
  assert.equal(s.state, 'running');
  assert.match(fx.orbit(['dispatch', 'status', '--silent-minutes', '30']).stdout, new RegExp(`silent\\s+${ID}`));
  writeFileSync(release, '');
  fx.waitFor(join(run, 'exit.json'));
  [s] = fx.status({}, ['--silent-minutes', '30']);
  assert.deepEqual([s.state, s.exit_code], ['exited', 3], 'an ended run is exited, never silent');
});

// Native timestamps are fixed by the activity encoder; move the status clock around them.
function mirrorStatusFixture(t) {
  const base = mkdtempSync(join(tmpdir(), 'dispatch-mirror-activity-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'dispatch'), dir = join(root, 'live');
  mkdirSync(dir, { recursive: true });
  const session = 'a'.repeat(32), other = 'b'.repeat(32);
  const payload = assistantEntry({ reasoning: 'Working' });
  // Whole-second file times survive utimesSync conversion on Linux without losing a millisecond.
  const at = decodeActivity(payload).at, old = Math.floor(at / 1000) * 1000 - 60 * 60_000;
  const file = join(base, 'state.db');
  const db = new DatabaseSync(file);
  db.exec('CREATE TABLE react_entry (session_id TEXT, sequence INTEGER, entry_id TEXT, payload BLOB)');
  t.after(() => db.close());
  const add = (id, bytes = payload) => db.prepare('INSERT INTO react_entry VALUES (?, 1, ?, ?)').run(id, id, bytes);
  const run = { id: 'live', provider: 'mirror', session, pid: process.pid };
  const write = (extra = {}) => {
    writeFileSync(join(dir, 'run.json'), JSON.stringify({ ...run, ...extra }));
    for (const name of readdirSync(dir)) utimesSync(join(dir, name), new Date(old), new Date(old));
  };
  write();
  const status = (options = {}) => listRuns(root, { now: at + 60_000, env: { MIRROR_STATE_DB: file },
    probe: pid => { assert.equal(pid, process.pid); return `monitor ${dir}`; }, ...options })[0];
  return { base, dir, file, at, old, session, other, add, write, status };
}

test('Mirror session activity prevents false silence', t => {
  const fx = mirrorStatusFixture(t);
  fx.add(fx.other);
  assert.equal(fx.status().state, 'silent', 'another session cannot refresh this run');
  fx.add(fx.session);
  const active = fx.status();
  assert.equal(active.state, 'running', 'matching native activity keeps a live run running');
  assert.equal(active.last_activity, new Date(fx.at).toISOString());
  const stale = fx.status({ now: fx.at + 60 * 60_000 });
  assert.equal(stale.state, 'silent');
  assert.equal(stale.last_activity, active.last_activity);
  // A more recent dispatch write still wins over native evidence.
  const recent = new Date(Math.ceil(fx.at / 1000) * 1000 + 30_000);
  utimesSync(join(fx.dir, 'run.json'), recent, recent);
  assert.equal(fx.status().last_activity, recent.toISOString());
});

test('Mirror activity failure preserves status evidence', t => {
  const fx = mirrorStatusFixture(t);
  const unchanged = options => {
    const result = fx.status(options);
    assert.equal(result.state, 'silent');
    assert.equal(result.last_activity, new Date(fx.old).toISOString());
  };
  unchanged({ env: { MIRROR_STATE_DB: join(fx.base, 'absent.db') } });
  const corrupt = join(fx.base, 'corrupt.db');
  writeFileSync(corrupt, 'not sqlite');
  unchanged({ env: { MIRROR_STATE_DB: corrupt } });
  unchanged({ env: { MIRROR_STATE_DB: fx.base } }); // cannot open a directory as a database
  unchanged(); // session absent
  fx.add(fx.session, Uint8Array.from([0x12, 0x40, 0x41]));
  unchanged(); // malformed protobuf
  fx.write({ session: 'invalid session!' });
  unchanged();
  fx.write({ session: null });
  unchanged();
  fx.write();
  fx.add(fx.session);
  assert.equal(fx.status().state, 'running', 'valid evidence is usable after read failures');
  assert.equal(fx.status({ probe: () => null }).state, 'crashed');
  assert.equal(fx.status({ probe: () => 'unrelated process' }).state, 'crashed');
  assert.equal(fx.status({ probe: () => undefined }).state, 'unknown');
  for (const provider of ['claude', 'codex']) { fx.write({ provider }); unchanged(); }
  fx.write();
  for (const [name, content] of [['final.md', 'done'], ['exit.json', '{"code":0}']]) {
    writeFileSync(join(fx.dir, name), content);
    assert.equal(fx.status({ probe: () => { throw new Error('exited run must not probe'); } }).state, 'exited');
    rmSync(join(fx.dir, name));
  }
});

test('status never takes a reused process id for a live run, and a run whose final message is written stays exited', (t) => {
  const state = realpathSync(mkdtempSync(join(tmpdir(), 'dispatch-headless-state-')));
  // Each stand-in runs in a group of its own, ended and reaped before state goes (R3, tests/helpers/owned-processes.mjs).
  const track = ownedProcesses(t, state);
  const make = (name, pid, files = {}) => {
    const dir = join(state, 'dispatch', name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'run.json'), JSON.stringify({ id: name, task: ID, provider: 'claude', worktree: '/nowhere', started: new Date().toISOString(), pid }));
    for (const [f, text] of Object.entries(files)) writeFileSync(join(dir, f), text);
    return dir;
  };
  // the pid now belongs to an unrelated process: a sleep that never was this run's monitor
  const stranger = spawn('sleep', ['60'], { stdio: 'ignore', detached: true }); track(stranger.pid);
  make('reused', stranger.pid);
  // a process that does name its run folder, as the monitor does: running without a final message, exited with one
  const owner = (dir) => { const k = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)', 'monitor', dir], { stdio: 'ignore', detached: true }); track(k.pid); return k.pid; };
  const live = join(state, 'dispatch', 'live'), done = join(state, 'dispatch', 'done');
  make('live', owner(live));
  make('done', owner(done), { 'final.md': 'all done\n' });
  make('gone', 999_999);
  nap(300);
  const r = spawnExited(process.execPath, [join(ROOT, 'ops', 'dispatch_headless.mjs'), 'status', '--json'], { encoding: 'utf8', env: { ...withoutOrbitEnv(), ORBIT_STATE_DIR: state } });
  assert.equal(r.status, 0, r.stderr);
  const by = Object.fromEntries(JSON.parse(r.stdout).map((s) => [s.id, s.state]));
  assert.deepEqual(by, { reused: 'crashed', live: 'running', done: 'exited', gone: 'crashed' });
});

test('a run whose monitor died reads crashed', (t) => {
  const state = realpathSync(mkdtempSync(join(tmpdir(), 'dispatch-headless-crashed-')));
  t.after(() => rmSync(state, { recursive: true, force: true }));
  const make = (name, files = {}) => {
    const dir = join(state, 'dispatch', name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'run.json'), JSON.stringify({ id: name, task: ID, provider: 'claude', worktree: '/nowhere', started: new Date().toISOString(), pid: 999_999 }));
    for (const [f, text] of Object.entries(files)) writeFileSync(join(dir, f), text);
  };
  make('died');                                                          // no monitor, no exit record, no final message
  make('ended', { 'exit.json': JSON.stringify({ code: 3, signal: null }) });   // its exit record outlives its monitor
  const status = (...args) => spawnExited(process.execPath, [join(ROOT, 'ops', 'dispatch_headless.mjs'), 'status', ...args], { encoding: 'utf8', env: { ...withoutOrbitEnv(), ORBIT_STATE_DIR: state } });
  const json = status('--json');
  assert.equal(json.status, 0, json.stderr);
  const by = Object.fromEntries(JSON.parse(json.stdout).map((s) => [s.id, [s.state, s.exit_code]]));
  assert.deepEqual(by, { died: ['crashed', null], ended: ['exited', 3] });
  const text = status();
  assert.match(text.stdout, new RegExp(`^crashed\\s+${ID}\\s+claude.*monitor gone, no exit record`, 'm'));
  assert.doesNotMatch(text.stdout, /exit \?/, 'never exited with an unknown code');
  assert.match(text.stdout, new RegExp(`^exited\\s+${ID}\\s+claude.*exit 3`, 'm'));
});

// BF-MVTBA7Z52YA5: under C, ps prints a non-ASCII run folder in meta notation, so the monitor's command line no
// longer names it; and a ps that cannot be read says nothing about whether the monitor is alive. stateUnder makes
// one run whose pid's command line ps answers with rows(<the monitor's command line>), read in a C caller.
function stateUnder(t, folder, pid, rows) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'dispatch-headless-locale-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const dir = join(base, folder, 'dispatch', 'run-1');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'run.json'), JSON.stringify({ id: 'run-1', task: ID, provider: 'claude', worktree: '/nowhere', started: new Date().toISOString(), pid }));
  const PATH = localePs(t, { args: ['-ww', '-o', 'args=', '-p', String(pid)], ...rows(`${process.execPath} ${join(ROOT, 'ops', 'dispatch_headless.mjs')} monitor ${dir}`) });
  const r = spawnExited(process.execPath, [join(ROOT, 'ops', 'dispatch_headless.mjs'), 'status', '--json'],
    { encoding: 'utf8', env: { ...withoutOrbitEnv(), PATH, LC_ALL: 'C', ORBIT_STATE_DIR: join(base, folder) } });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout)[0].state;
}

const native = (command) => ({ utf8: `${command}\n`, c: `${command.replaceAll('é', 'M-CM-)').replaceAll('\u2028', 'M-bM^@M-(')}\n` });

test('status: a live run in a non-ASCII folder stays running under LC_ALL=C', (t) => {
  assert.equal(stateUnder(t, 'state-é', process.pid, native), 'running');
  assert.equal(stateUnder(t, 'state-\u2028', process.pid, native), 'running');
});

test('status: an ASCII folder reads the same in both locales, and a ps that cannot be read is unknown while the pid lives', (t) => {
  assert.equal(stateUnder(t, 'state', process.pid, native), 'running');
  assert.equal(stateUnder(t, 'state', process.pid, () => ({ utf8: 'sleep 60\n', c: 'sleep 60\n' })), 'crashed', 'a command line naming no run folder is a reused pid');
  assert.equal(stateUnder(t, 'state', process.pid, () => ({ error: true })), 'unknown', 'ps fails with stderr');
  assert.equal(stateUnder(t, 'state', process.pid, () => ({})), 'unknown', 'ps prints nothing');
  assert.equal(stateUnder(t, 'state', 999_999, () => ({ error: true })), 'crashed', 'a pid that is gone, whatever ps says');
});

test('refusals: a closed task, a missing --headless and an unknown provider start nothing', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t, [row(ID, 'DONE')]);
  const closed = fx.orbit(['dispatch', ID, '--headless', '--provider', 'claude']);
  assert.notEqual(closed.status, 0, 'a closed task is refused');
  assert.match(closed.stderr, new RegExp(`${ID} not dispatched`));
  const noMode = fx.orbit(['dispatch', ID, '--provider', 'claude']);
  assert.equal(noMode.status, 2);
  assert.match(noMode.stderr, /--headless/);
  const bad = fx.orbit(['dispatch', ID, '--headless', '--provider', 'gemini']);
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /claude, codex, mirror, antigravity or auto/);
  assert.deepEqual([fx.calls('claude'), fx.calls('codex'), fx.calls('npm'), fx.runs()], [[], [], [], []]);
  assert.ok(!existsSync(join(fx.main, '.claude', 'worktrees')) || !readdirSync(join(fx.main, '.claude', 'worktrees')).length, 'no worktree cut');
});

test('help: orbit dispatch --help names the headless form and status', () => {
  const r = spawnExited(ORBIT, ['dispatch', '--help'], { encoding: 'utf8', env: withoutOrbitEnv() });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^orbit dispatch <task-id> --headless --provider claude\|codex\|mirror\|auto \[--note <file>\] \[--outside-program\]$/m);
  assert.match(r.stdout, /^orbit dispatch <task-id> --headless --provider antigravity --profile <gemini-profile> \[--note <file>\] \[--outside-program\]$/m);
  assert.match(r.stdout, /orbit dispatch status/);
});

test('bounded Codex headless args enforce offline workspace writes, including against a broader worker configuration', t => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'headless-workspace-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const cwd = join(base, 'work'), home = join(base, 'home');
  mkdirSync(cwd); mkdirSync(home);
  const route = { harness: 'codex', assignment: { model: 'gpt-6.1-sol', effort: 'low', provider: 'openai' }, workerHome: home, writable: true, sandbox: 'workspace-write' };
  const args = providerArgs('codex', { brief: 'task', runDir: base, route });
  assert.equal(args[args.indexOf('--sandbox') + 1], 'workspace-write');
  assert.throws(() => providerArgs('codex', { brief: 'task', runDir: base, route, flags: ['--dangerously-bypass-approvals-and-sandbox'] }), /incompatible/);
  // The real sandbox runs only where codex is installed. A missing binary never starts, so sh looks it up (the macOS runner has none).
  if (process.platform !== 'darwin' || spawnExited('sh', ['-c', 'command -v codex']).status !== 0) return;
  writeFileSync(join(home, 'config.toml'), 'sandbox_mode="danger-full-access"\n');
  const config = args.flatMap((word, i) => word === '-c' ? ['-c', args[i + 1]] : []);
  const outside = join(base, 'outside');
  writeFileSync(outside, 'intact');
  const r = spawnExited('codex', ['sandbox', '-c', 'sandbox_mode="workspace-write"', ...config, '--', process.execPath, '-e',
    "const fs = require('node:fs'); fs.writeFileSync('inside','ok'); fs.writeFileSync(process.argv[1],'changed');", outside],
    { cwd, env: { ...withoutOrbitEnv(), HOME: home, CODEX_HOME: home }, encoding: 'utf8' });
  assert.equal(readFileSync(join(cwd, 'inside'), 'utf8'), 'ok');
  assert.match(r.stderr, /EPERM|EACCES/);
  assert.equal(readFileSync(outside, 'utf8'), 'intact');
});

// A project under automatic routing with a current activation. `left` names what the activation's settings leave out or
// still name (fixtureActivation's reflection and legacyDeepseek options).
function routedFixture(t, left = {}) {
  const f = fixture(t, undefined, { router: 'automatic' });
  const file = join(f.main, '.orbit/config.json'), config = JSON.parse(readFileSync(file));
  config.router.policy = POLICY_VERSION;
  writeFileSync(file, JSON.stringify(config));
  mkdirSync(join(f.main, 'docs/backlog'), { recursive: true });
  const acceptance = row(ID, 'TODO').acceptance_criteria;
  writeFileSync(join(f.main, `docs/backlog/${ID.toLowerCase()}.md`), `---\n${JSON.stringify({ acceptance_criteria: acceptance })}\n---\n`);
  f.git('-C', f.main, 'add', '.orbit/config.json', 'docs/backlog');
  f.git('-C', f.main, 'commit', '-qm', 'enable fixture policy');
  f.git('-C', f.main, 'push', '-q');
  const activation = fixtureActivation(f.main, f.env.HOME, { stubs: false, ...left });
  // An inherited decision for a different provider must never displace the explicit profile.
  Object.assign(f.env, decided(f, 'claude'));
  return { ...f, activation };
}

// BF-MX3WI4TYVTEF: DeepSeek is retired. Its pinned profiles refuse at once, before the main checkout is synced, a
// worktree is cut, a run is published or anything is reserved, even under an activation written before the retirement
// that still names their ids, home and bound, and with the operator's DEEPSEEK_API_KEY still set. Nothing falls back.
const RETIRED = /DeepSeek is retired from Orbit.*remove homes\.deepseek and bounds\.deepseek from the activation settings, unset DEEPSEEK_API_KEY and delete ~\/\.orbit\/router\/workers\/deepseek by hand/;
function legacyDeepseekFixture(t) {
  const f = routedFixture(t), file = activationFile(f.main, f.env), activation = JSON.parse(readFileSync(file));
  activation.profiles.unshift('flash-none', 'flash-low', 'pro-high');
  activation.homes.deepseek = join(f.env.HOME, 'deepseek');
  activation.bounds.deepseek = { ...activation.bounds.reflection };
  mkdirSync(activation.homes.deepseek);
  writeFileSync(file, JSON.stringify(activation));
  f.env.DEEPSEEK_API_KEY = 'fixture-only';
  return f;
}
const nothingStarted = f => {
  assert.equal(existsSync(join(f.main, '.claude/worktrees')), false, 'no worktree is cut');
  assert.equal(f.runs().length, 0);
  assert.equal(f.calls('codex').length + f.calls('claude').length + f.calls('agy').length, 0);
  assert.equal(existsSync(budgetFile(f.env)), false, 'nothing is reserved');
};

for (const profile of ['pro-high', 'flash-low', 'flash-none']) test(`a DeepSeek ${profile} dispatch refuses as retired before cutting a worktree`, { skip: NO_ZSH }, t => {
  const f = legacyDeepseekFixture(t);
  const head = f.git('-C', f.main, 'rev-parse', 'HEAD');
  const r = f.orbit(['dispatch', ID, '--headless', '--provider', 'codex', '--profile', profile]);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, RETIRED);
  assert.equal(f.git('-C', f.main, 'rev-parse', 'HEAD'), head);
  nothingStarted(f);
});

test('the launcher and its readiness check refuse a DeepSeek profile as retired without the shell preflight', t => {
  const f = legacyDeepseekFixture(t);
  const direct = spawnExited(process.execPath, [join(ROOT, 'ops/dispatch_headless.mjs'), 'launch', '--task', ID,
    '--provider', 'codex', '--profile', 'pro-high', '--dir', f.main],
  { cwd: f.main, env: f.env, input: 'fixture brief', encoding: 'utf8' });
  assert.equal(direct.status, 1);
  assert.match(direct.stderr, RETIRED);
  const ready = spawnExited(process.execPath, [join(ROOT, 'ops/dispatch_headless.mjs'), 'profile-ready', '--dir', f.main,
    '--provider', 'codex', '--profile', 'flash-low', '--json'], { cwd: f.main, env: f.env, encoding: 'utf8' });
  assert.equal(ready.status, 1);
  assert.equal(JSON.parse(ready.stdout).ready, false);
  assert.match(JSON.parse(ready.stdout).reason, RETIRED);
  nothingStarted(f);
});

// The monitor must read native inference from its scratch HOME (or explicit store override).
async function mirrorCompletionFixture(t, { store = 'home', records = 'matching' } = {}) {
  const f = fixture(t, undefined, { router: 'fixed' });
  const env = { ...f.env, REFLECTION_API_KEY: 'fixture-only' };
  delete env.MIRROR_STATE_DB; delete env.MIRROR_CLI_DB;
  const nativeHome = join(env.HOME, '.mirror');
  mkdirSync(nativeHome);
  writeFileSync(join(nativeHome, 'config.json'), JSON.stringify({ usage_warning_acknowledged: true, trusted_directories: [f.main] }));
  const database = store === 'home' ? join(nativeHome, 'state.db') : join(f.base, 'override.db');
  if (store !== 'home') env.MIRROR_STATE_DB = database;
  const inference = { model: 'native-observed-model', api: 'reflection', reasoning_effort: 'high' };
  if (records === 'corrupt') writeFileSync(database, 'not sqlite');
  else if (records === 'unreadable') mkdirSync(database); // a directory cannot be opened as a database, even as root
  else if (records !== 'missing') {
    const db = new DatabaseSync(database);
    try {
      db.exec('CREATE TABLE react_session (id TEXT, workspace TEXT); CREATE TABLE react_entry (session_id TEXT, sequence INTEGER, entry_id TEXT, payload BLOB)');
      const session = records === 'unrelated-session' ? 'b'.repeat(32) : MIRROR_SESSION;
      db.prepare('INSERT INTO react_session VALUES (?, ?)').run(session, f.main);
      const payload = records === 'malformed' ? Uint8Array.from([0x12, 0x40, 0x41]) : assistantEntry({ inference });
      db.prepare('INSERT INTO react_entry VALUES (?, 1, ?, ?)').run(session, 'assistant', payload);
    } finally { db.close(); }
  }
  writeFileSync(join(f.base, 'bin/mirror'), `#!${process.execPath}
if (process.argv[2] === '--version') { console.log(${JSON.stringify(MIRROR_VERSION)}); process.exit(0); }
require('node:fs').readFileSync(0);
console.error('mirror: session ${MIRROR_SESSION}');
console.log('fixture answer');
`, { mode: 0o755 });
  const r = f.orbit(['dispatch', ID, '--headless', '--provider', 'mirror'], env);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const [dir] = f.runs();
  f.waitFor(join(dir, 'exit.json'));
  const run = JSON.parse(readFileSync(join(dir, 'run.json')));
  await waitExit(Number(/^run=\S+ pid=(\d+)/m.exec(r.stdout)[1]));
  assert.equal(readFileSync(join(dir, 'final.md'), 'utf8'), 'fixture answer\n');
  const exit = JSON.parse(readFileSync(join(dir, 'exit.json')));
  assert.equal(exit.state, 'answered'); assert.equal(exit.code, 0); assert.equal(exit.session, MIRROR_SESSION);
  const log = readLaunches(f.main);
  assert.deepEqual(log.unreadable, []);
  assert.equal(log.rows.length, 1);
  assert.equal(log.rows[0].attempt_outcome, 'exited-successfully');
  return { run, row: log.rows[0], inference };
}

test('Mirror completion reads native environment', { skip: NO_ZSH }, async t => {
  for (const store of ['home', 'override']) await t.test(store, async t => {
    const { run, row, inference } = await mirrorCompletionFixture(t, { store });
    assert.notEqual(run.model, inference.model, 'native evidence differs from the requested model');
    assert.deepEqual(row.observed, { model: inference.model, provider: inference.api, effort: inference.reasoning_effort });
  });
});

test('Mirror completion missing records stay unknown', { skip: NO_ZSH }, async t => {
  for (const records of ['missing', 'corrupt', 'unreadable', 'malformed', 'unrelated-session']) await t.test(records, async t => {
    const { row } = await mirrorCompletionFixture(t, { records });
    assert.equal(row.observed, null);
    assert.equal(row.receipt, 'unknown');
  });
});

// Mirror's one profile is Reflection's, so an activation without Reflection leaves Mirror an unactivated harness: its
// dispatch runs the fixed configuration and reserves nothing, even when a decision chose beam-low.
test('Mirror runs its fixed configuration when the activation leaves Reflection out', { skip: NO_ZSH }, async t => {
  const f = routedFixture(t, { reflection: false });
  const env = { ...f.env, REFLECTION_API_KEY: 'fixture-only' };   // Mirror's own setup still needs the operator's key
  delete env.ORBIT_ROUTER_DECISION; delete env.ORBIT_ROUTER_GATES;
  const call = join(f.base, 'mirror-call.json'), decision = join(f.base, 'mirror-decision.json');
  writeFileSync(join(f.base, 'bin/mirror'), `#!/usr/bin/env node
if (process.argv[2] === '--version') { console.log(${JSON.stringify(MIRROR_VERSION)}); process.exit(0); }
const fs = require('node:fs');
fs.readFileSync(0);
fs.writeFileSync(${JSON.stringify(call)}, JSON.stringify({ args: process.argv.slice(2) }));
console.error('mirror: session ${MIRROR_SESSION}');
console.log('fixture answer');
`, { mode: 0o755 });
  mkdirSync(join(env.HOME, '.mirror'));
  writeFileSync(join(env.HOME, '.mirror/config.json'), JSON.stringify({ usage_warning_acknowledged: true, trusted_directories: [f.main] }));
  const beam = profileConfig(profileById('beam-low'));
  writeFileSync(decision, JSON.stringify({ outcome: 'selected', choice: beam, reasons: [] }));
  const r = spawnExited(process.execPath, [join(ROOT, 'ops/dispatch_headless.mjs'), 'launch', '--task', ID, '--provider', 'mirror', '--dir', f.main,
    '--state', join(f.main, '.orbit'), '--router-decision', decision, '--', '--approval-mode', 'auto'],
  { cwd: f.main, env, input: 'fixture brief', encoding: 'utf8', timeout: 60_000 });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const [, pid, dir] = /^run=\S+ pid=(\d+) log=(.+)$/m.exec(r.stdout);
  f.waitFor(join(dir, 'exit.json'));
  await waitExit(Number(pid));
  assert.match(r.stderr, /router: automatic-unavailable: gate evidence missing or stale: .*the qualified fixed configuration runs/);
  assert.match(r.stderr, /router: reflection-left-out: the current activation leaves Reflection out, so Mirror runs its fixed configuration; name bounds\.reflection in the settings file and activate again/);
  assert.deepEqual(JSON.parse(readFileSync(call)).args, ['--no-update', '--api', 'reflection', '--model', beam.model, '--approval-mode', 'auto', 'exec', '-'], 'no routed effort: the fixed launch');
  const run = JSON.parse(readFileSync(join(dir, 'run.json')));
  assert.deepEqual([run.launched, run.route, run.paid_reservation], [{ harness: 'mirror', model: beam.model, effort: null, model_provider: 'reflection' }, undefined, undefined]);
  // The monitor has exited, so the ledger is whole or absent.
  assert.deepEqual(readParsed(budgetFile(env))?.reservations ?? {}, {}, 'nothing reserved against a bound the activation does not hold');
  assert.equal(f.calls('codex').length + f.calls('claude').length, 0);
});

// BF-MX4KRPE43MX2: Mirror runs no SessionStart hook, so nothing claims a launch reservation for it and the reservation
// would lapse after ten minutes with Mirror still working. When the Router chooses Mirror the launch re-keys it to the
// lasting lock a pinned Mirror dispatch writes.
test('R1: --provider auto re-keys the launch reservation to a lasting Mirror lock only when the Router chooses Mirror', { skip: NO_ZSH }, async t => {
  const f = routedFixture(t);
  const beam = profileConfig(profileById('beam-low')), decision = join(f.base, 'mirror-decision.json');
  writeFileSync(decision, JSON.stringify({ outcome: 'selected', choice: beam, reasons: [] }));
  const env = { ...f.env, REFLECTION_API_KEY: 'fixture-only', ORBIT_ROUTER_DECISION: decision };
  writeFileSync(join(f.base, 'bin/mirror'), `#!${process.execPath}
if (process.argv[2] === '--version') { console.log('mirror 0.1.1'); process.exit(0); }
const fs = require('node:fs');
fs.appendFileSync(${JSON.stringify(join(f.base, 'calls.jsonl'))}, JSON.stringify({ tool: 'mirror', cwd: process.cwd(), argv: process.argv.slice(2), brief: fs.readFileSync(0, 'utf8') }) + '\\n');
console.error('mirror: session ${MIRROR_SESSION}');
console.log('fixture answer');
`, { mode: 0o755 });
  mkdirSync(join(env.HOME, '.mirror'));
  writeFileSync(join(env.HOME, '.mirror/config.json'), JSON.stringify({ usage_warning_acknowledged: true, trusted_directories: [] }));
  const r = f.orbit(['dispatch', ID, '--headless', '--provider', 'auto'], env);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const [dir] = f.runs(); f.waitFor(join(dir, 'exit.json'));
  const run = JSON.parse(readFileSync(join(dir, 'run.json')));
  await waitExit(run.pid);
  assert.deepEqual([run.requested, run.launched.harness, run.launched.model], [{ harness: 'codex', pinned: false }, 'mirror', beam.model]);
  const [call] = f.calls('mirror');
  assert.match(lockReason(f, realpathSync(call.cwd)), /^orbit:session=mirror:\d+$/, 'the lasting lock a pinned Mirror dispatch reserves');
  assert.match(call.brief, /This session is one unattended Mirror turn/, 'the Mirror form of the brief');
  assert.match(call.brief, /launched inside that worktree/);
  assert.equal(f.calls('codex').length + f.calls('claude').length, 0);
});

// The launch that re-keyed the reservation gives the worktree back when it then fails, so the dispatch can be retried at once.
test('a routed Mirror launch that fails after taking its lock leaves the worktree unlocked', { skip: NO_ZSH }, t => {
  const f = routedFixture(t);
  const beam = profileConfig(profileById('beam-low')), decision = join(f.base, 'mirror-decision.json');
  writeFileSync(decision, JSON.stringify({ outcome: 'selected', choice: beam, reasons: [] }));
  writeFileSync(join(f.base, 'bin/mirror'), `#!${process.execPath}\nif (process.argv[2] === '--version') { console.log('mirror 0.1.1'); process.exit(0); }\nprocess.exit(1);\n`, { mode: 0o755 });
  // Mirror's usage notice is not accepted: its setup is read only once routing has settled on Mirror, after the re-key.
  mkdirSync(join(f.env.HOME, '.mirror'));
  writeFileSync(join(f.env.HOME, '.mirror/config.json'), JSON.stringify({ usage_warning_acknowledged: false, trusted_directories: [] }));
  const r = f.orbit(['dispatch', ID, '--headless', '--provider', 'auto'], { ...f.env, REFLECTION_API_KEY: 'fixture-only', ORBIT_ROUTER_DECISION: decision });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /dispatch: Mirror cannot launch: /);
  assert.match(r.stderr, new RegExp(`not dispatched: ${ID} \\(the headless launch failed; .* released, so you can retry at once\\)`));
  const wt = join(f.main, '.claude', 'worktrees', 'feat-t-headless0001-headless-task-0001');
  assert.equal(lockReason(f, wt), null, r.stderr);
  assert.deepEqual([f.runs().length, f.calls('codex').length], [0, 0]);
});

for (const args of [
  ['--provider', 'codex', '--profile', 'sol-high'],
  ['--provider', 'claude', '--profile', 'pro-high'],
  ['--provider', 'codex', '--profile'],
  ['--provider', 'codex', '--profile='],
]) test(`the dispatch CLI rejects invalid profile arguments: ${args.join(' ')}`, { skip: NO_ZSH }, t => {
  const f = fixture(t);
  const r = f.orbit(['dispatch', ID, '--headless', ...args]);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /--profile/);
  assert.equal(existsSync(join(f.main, '.claude/worktrees')), false);
  assert.equal(f.runs().length, 0);
});


// ---- Gemini 4 through Antigravity (NF-MWWRKC0OCHUR) ---------------------------------------------------------------

const AGY_STREAMS = fileURLToPath(new URL('./fixtures/antigravity/', import.meta.url));
const GEMINI = ['hydrogen-low', 'carbon-medium', 'neon-high'];

// A stub agy: --version prints the checked build; a run logs its call (argv, cwd, HOME, key, the update switch) to the
// fixture's calls log, writes a file in its worktree, then replays STUB_STREAM (default: the success fixture) and
// STUB_STDERR, and exits STUB_EXIT.
const agyStub = (log) => `#!${process.execPath}
const fs = require('fs');
const argv = process.argv.slice(2);
if (argv[0] === '--version') {
  fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ tool: 'agy-version', env: { HOME: process.env.HOME, UPDATE: process.env.AGY_CLI_DISABLE_AUTO_UPDATE ?? null } }) + '\\n');
  console.log(process.env.STUB_AGY_VERSION || '1.5.24'); process.exit(0);
}
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ tool: 'agy', argv, cwd: process.cwd(), env: { HOME: process.env.HOME, KEY: process.env.GEMINI_API_KEY ?? null,
  UPDATE: process.env.AGY_CLI_DISABLE_AUTO_UPDATE ?? null, ORBIT_HEADLESS: process.env.ORBIT_HEADLESS ?? null } }) + '\\n');
fs.writeFileSync('gemini-was-here.txt', 'ok\\n');
// STUB_CLAIM: Orbit's own Antigravity SessionStart hook claims the worktree for this conversation, as agy runs it.
if (process.env.STUB_CLAIM) require('child_process').execFileSync(process.execPath, [${JSON.stringify(join(ROOT, 'plugin/antigravity/orbit/hooks/session-start.mjs'))}],
  { input: JSON.stringify({ cwd: process.cwd(), conversationId: process.env.STUB_CLAIM }), stdio: ['pipe', 'ignore', 'inherit'] });
if (process.env.STUB_PUBLISH) {
  const { execFileSync } = require('child_process');
  execFileSync('git', ['add', 'gemini-was-here.txt']);
  execFileSync('git', ['commit', '-qm', 'Gemini change']);
  execFileSync('git', ['push', '-u', 'origin', 'HEAD']);
  execFileSync('gh', ['pr', 'create', '--fill']);
}
if (process.env.STUB_STDERR) process.stderr.write(process.env.STUB_STDERR);
// init echoes the requested model, as agy's does.
process.stdout.write(fs.readFileSync(process.env.STUB_STREAM || ${JSON.stringify(join(AGY_STREAMS, 'success.ndjson'))}, 'utf8').replace(/"model":"gemini-4-[a-z]+-[a-z]+"/, '"model":"' + argv[argv.indexOf('--model') + 1] + '"'));
process.exit(Number(process.env.STUB_EXIT || 0));
`;

// failure: the task's one criterion is a check that fails in every worktree, and the task has no pull request, so an
// attempt that exits 0 is a verified implementation failure (completeWorker in ops/dispatch_headless.mjs).
function geminiFixture(t, { yolo = true, failure = false } = {}) {
  const f = fixture(t, undefined, { router: 'automatic' });
  const file = join(f.main, '.orbit/config.json'), config = JSON.parse(readFileSync(file));
  config.router.policy = POLICY_VERSION;
  if (yolo) config.yolo = { migrations: 'none' };
  writeFileSync(file, JSON.stringify(config));
  mkdirSync(join(f.main, 'docs/backlog'), { recursive: true });
  const acceptance = row(ID, 'TODO').acceptance_criteria;
  if (failure) {
    mkdirSync(join(f.main, 'tests'));
    writeFileSync(join(f.main, 'tests/failure.test.mjs'), "import assert from 'node:assert/strict'; assert.fail('fixture failure');\n");
    acceptance[0].check = { command: 'node --test tests/failure.test.mjs', expected_exit: 0 };
    f.git('-C', f.main, 'add', 'tests/failure.test.mjs');
    writeFileSync(join(f.base, 'bin/gh'), '#!/bin/sh\necho "no pull requests found" >&2\nexit 1\n');
  }
  writeFileSync(join(f.main, `docs/backlog/${ID.toLowerCase()}.md`), `---\n${JSON.stringify({ acceptance_criteria: acceptance })}\n---\n`);
  f.git('-C', f.main, 'add', '.orbit/config.json', 'docs/backlog');
  f.git('-C', f.main, 'commit', '-qm', 'enable fixture policy');
  f.git('-C', f.main, 'push', '-q');
  if (yolo) { mkdirSync(dirname(switchFile(f.env, f.env.HOME)), { recursive: true }); writeFileSync(switchFile(f.env, f.env.HOME), JSON.stringify({ [f.main]: { since: '2026-11-26T00:00:00.000Z' } })); }
  const activation = fixtureActivation(f.main, f.env.HOME, { stubs: false, google: true });
  writeFileSync(join(f.base, 'bin', 'agy'), agyStub(join(f.base, 'calls.jsonl'))); chmodSync(join(f.base, 'bin', 'agy'), 0o755);
  f.env.GEMINI_API_KEY = 'fixture-gemini-key';
  f.env.ORBIT_ANTIGRAVITY_GITHUB_TOKEN = 'github_pat_fixture';
  // An inherited decision for another harness must never displace the explicit profile.
  Object.assign(f.env, decided(f, 'claude'));
  return { ...f, activation };
}
const reportOf = f => { let out = ''; routerCommand(['report', '--json', '--fresh', '--since', '0'], { env: f.env, cwd: f.main, out: s => { out += s; }, err: () => {} }); return JSON.parse(out); };

test('an antigravity worker pushes and opens its pull request without the operator sign-in in its home', { skip: NO_ZSH }, async t => {
  const f = geminiFixture(t);
  // A file remote needs no password. Gate the real push on the credential Git would send over HTTPS.
  const hook = join(f.main, '.git/hooks/pre-push');
  writeFileSync(hook, `#!${process.execPath}
const { execFileSync } = require('child_process');
const credential = execFileSync('git', ['credential', 'fill'], { input: 'url=https://github.com/example/fixture.git\\n\\n', encoding: 'utf8' });
if (!credential.split('\\n').includes('password=github_pat_fixture')) process.exit(1);
`);
  chmodSync(hook, 0o755);
  const pr = join(f.base, 'opened-pr');
  writeFileSync(join(f.base, 'bin/gh'), `#!${process.execPath}
const cmd = process.argv.slice(2).join(' ');
if (cmd === 'auth git-credential get') {
  console.log('username=x-access-token\\npassword=' + process.env.GH_TOKEN);
} else if (cmd === 'pr create --fill') {
  if (process.env.GH_TOKEN !== 'github_pat_fixture') process.exit(1);
  require('fs').writeFileSync(${JSON.stringify(pr)}, require('child_process').execFileSync('git', ['rev-parse', 'HEAD']));
} else console.log('[]');
`);
  const r = f.orbit(['dispatch', ID, '--headless', '--provider', 'antigravity', '--profile', 'neon-high'], {
    STUB_PUBLISH: '1', GH_TOKEN: 'operator-token', GITHUB_TOKEN: 'operator-token',
  });
  assert.equal(r.status, 0, r.stderr);
  const [dir] = f.runs(); f.waitFor(join(dir, 'exit.json'));
  const run = JSON.parse(readFileSync(join(dir, 'run.json')));
  await waitExit(run.pid);
  assert.equal(JSON.parse(readFileSync(join(dir, 'exit.json'))).code, 0, readFileSync(join(dir, 'stderr.log'), 'utf8'));
  const branch = f.git('-C', run.worktree, 'branch', '--show-current').trim();
  assert.equal(f.git('-C', f.origin, 'show', `${branch}:gemini-was-here.txt`), 'ok\n');
  assert.equal(readFileSync(pr, 'utf8'), f.git('-C', f.origin, 'rev-parse', branch));
  const files = readdirSync(f.activation.homes.google, { withFileTypes: true, recursive: true }).filter(e => !e.isDirectory());
  const settings = join(f.activation.homes.google, '.gemini/antigravity-cli/settings.json');
  const plugins = join(f.activation.homes.google, '.gemini/config/plugins.json');
  // BF-MX9ZWRZ4EOAB: the launch carries this checkout's yolo switch entry, and nothing else, into the worker home.
  const yolo = join(f.activation.homes.google, '.config/orbit/yolo.json');
  assert.deepEqual(files.map(e => join(e.parentPath, e.name)).sort(), [settings, plugins, yolo].sort());
  assert.ok(files.every(e => e.isFile()));
  assert.deepEqual(JSON.parse(readFileSync(settings)), { modelProvider: 'gemini' });
  const carried = JSON.parse(readFileSync(yolo, 'utf8'));
  assert.deepEqual(Object.keys(carried), [realpathSync(f.main)]);
  assert.equal(typeof carried[realpathSync(f.main)].since, 'string');
  for (const e of readdirSync(dir, { withFileTypes: true, recursive: true }).filter(e => e.isFile()))
    assert.doesNotMatch(readFileSync(join(e.parentPath, e.name), 'utf8'), /github_pat_fixture|operator-token/);
  assert.doesNotMatch(r.stdout + r.stderr, /github_pat_fixture|operator-token/);
});

test('antigravity pinned dispatch launches and settles usage', { skip: NO_ZSH }, async t => {
  const f = geminiFixture(t);
  const operatorGemini = join(f.env.HOME, '.gemini'); mkdirSync(operatorGemini);
  writeFileSync(join(operatorGemini, 'sentinel'), 'operator');
  const r = f.orbit(['dispatch', ID, '--headless', '--provider', 'antigravity', '--profile', 'neon-high']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /dispatched T-HEADLESS0001 headless to Antigravity, gemini-4-neon-high high on google/);
  const [dir] = f.runs(); f.waitFor(join(dir, 'exit.json'));
  await waitExit(JSON.parse(readFileSync(join(dir, 'run.json'))).pid);
  const run = JSON.parse(readFileSync(join(dir, 'run.json')));
  assert.deepEqual(run.launched, { harness: 'antigravity', model: 'gemini-4-neon-high', effort: 'high', model_provider: 'google' });
  assert.deepEqual(run.requested, { harness: 'antigravity', pinned: true, profile: 'neon-high' });
  assert.equal(run.session, 'c13f1ece-6947-486b-ba5d-60607d34b230', 'the conversation id the stream named');
  const [call] = f.calls('agy');
  assert.equal(call.env.HOME, f.activation.homes.google, 'agy runs under the dedicated worker home');
  assert.equal(call.env.KEY, 'fixture-gemini-key');
  assert.equal(call.env.UPDATE, 'true');
  assert.deepEqual(call.argv.slice(2), ['--output-format', 'stream-json', '--model', 'gemini-4-neon-high', '--effort', 'high', '--dangerously-skip-permissions']);
  assert.equal(call.cwd, run.worktree);
  assert.equal(f.calls('claude').length + f.calls('codex').length, 0, 'no other harness starts');
  assert.deepEqual(readdirSync(operatorGemini), ['sentinel'], 'the operator\'s ~/.gemini is untouched');
  // Every build probe, the shell's preflight and the launch's included, runs under the worker home with updates off.
  const probes = f.calls('agy-version');
  assert.ok(probes.length >= 2, `${probes.length} version probes`);
  assert.deepEqual(probes.filter(p => p.env.HOME !== f.activation.homes.google || p.env.UPDATE !== 'true'), [], 'never agy under the operator\'s HOME or with auto-update on');
  const exit = JSON.parse(readFileSync(join(dir, 'exit.json')));
  assert.equal(exit.state, 'answered');
  assert.equal(exit.code, 0);
  assert.deepEqual(exit.usage, { input: 14402, cache_creation: 0, cache_read: 15709, output: 272 });
  // Google's Standard rates for Neon: $3 in, $0.15 cached, $15 out per million tokens.
  const cost = (14402 * 3 + 15709 * 0.15 + 272 * 15) / 1e6;
  assert.ok(Math.abs(exit.cost_usd - cost) < 1e-6, String(exit.cost_usd));
  assert.equal(readFileSync(join(dir, 'final.md'), 'utf8'), '`?? README.md ?? notes.txt`\n');
  assert.match(readFileSync(join(dir, 'events.jsonl'), 'utf8'), /"event":"result"/, 'the stream is logged as it arrives');
  // The paid launch reserved the google bound before it started and settled at the priced usage.
  const ledger = JSON.parse(readFileSync(budgetFile(f.env)));
  const reservation = ledger.reservations[run.paid_reservation];
  assert.equal(reservation.provider, 'google');
  assert.equal(reservation.profile, 'neon-high');
  assert.equal(reservation.state, 'settled');
  assert.ok(Math.abs(reservation.spent - cost) < 1e-6);
  const launch = readFileSync(join(f.main, '.orbit/router/launches.jsonl'), 'utf8').trim().split('\n').map(JSON.parse).find(x => x.site === 'headless');
  assert.equal(launch.executed.harness, 'antigravity');
  assert.equal(launch.executed.provider, 'google');
  assert.ok(launch.reasons.includes('profile-pinned'));
  // orbit router report lists the launch, with its reason.
  const report = reportOf(f);
  assert.equal(report.launches.all.by_harness.antigravity, 1);
  assert.ok(report.models.some(m => m.harness === 'antigravity' && m.model === 'gemini-4-neon-high' && m.launches === 1), JSON.stringify(report.models.filter(m => m.harness === 'antigravity')));
});

for (const [name, stream, extra, check] of [
  ['push credentials unavailable despite an operator login', 'success', { ORBIT_ANTIGRAVITY_GITHUB_TOKEN: ' ', GH_TOKEN: 'operator-token' }, (exit, reservation, f) => {
    assert.equal(exit.code, 1); assert.equal(exit.failure.kind, 'push_credentials');
    assert.match(exit.failure.message, /ORBIT_ANTIGRAVITY_GITHUB_TOKEN.*this repository/);
    assert.equal(exit.process.code, null);
    assert.equal(reservation.spent, 0);
    assert.equal(f.git('-C', f.origin, 'for-each-ref', '--format=%(refname:short)', 'refs/heads').trim(), 'staging');
  }],
  ['an answer with no usage keeps the reservation', 'missing-usage', {}, (exit, reservation) => {
    assert.equal(exit.state, 'answered'); assert.equal(exit.cost_usd, null); assert.equal(reservation.state, 'reserved', 'unknown usage is never settled as zero');
  }],
  ['a soft-denied run is a failure on exit 0', 'success', { STUB_STDERR: readFileSync(join(AGY_STREAMS, 'soft-denied.stderr'), 'utf8') }, (exit, reservation) => {
    assert.equal(exit.state, 'failed'); assert.equal(exit.failure.kind, 'soft_denied'); assert.equal(exit.code, 1); assert.equal(reservation.state, 'settled', 'its tokens were spent and priced');
  }],
  ['an ERROR result is a failure', 'error-status', { STUB_EXIT: '1' }, exit => { assert.equal(exit.state, 'failed'); assert.equal(exit.failure.kind, 'status'); }],
  ['a stream with no result event is unknown', 'no-result', {}, (exit, reservation) => {
    assert.equal(exit.state, 'unknown'); assert.equal(exit.failure.kind, 'no_result'); assert.equal(reservation.state, 'reserved');
  }],
  ['an endpoint override is refused by the adapter before agy starts, releasing its reservation', 'success', { GOOGLE_GEMINI_BASE_URL: 'https://proxy.example.invalid' }, (exit, reservation, f) => {
    assert.equal(exit.state, 'failed'); assert.equal(exit.failure.kind, 'base_url'); assert.equal(f.calls('agy').length, 0);
    assert.equal(reservation.state, 'settled', 'nothing ran, so nothing is held against the paid ceiling'); assert.equal(reservation.spent, 0);
  }],
]) test(`antigravity pinned dispatch: ${name}`, { skip: NO_ZSH }, async t => {
  const f = geminiFixture(t);
  const r = f.orbit(['dispatch', ID, '--headless', '--provider', 'antigravity', '--profile', 'hydrogen-low'], { STUB_STREAM: join(AGY_STREAMS, `${stream}.ndjson`), ...extra });
  assert.equal(r.status, 0, r.stderr);
  const [dir] = f.runs(); f.waitFor(join(dir, 'exit.json'));
  const run = JSON.parse(readFileSync(join(dir, 'run.json')));
  await waitExit(run.pid);
  const exit = JSON.parse(readFileSync(join(dir, 'exit.json')));
  check(exit, JSON.parse(readFileSync(budgetFile(f.env))).reservations[run.paid_reservation], f);
  assert.equal(f.runs().length, 1, 'a pinned attempt starts no recovery on another provider');
  assert.equal(f.calls('claude').length + f.calls('codex').length, 0);
});

// ---- Gemini under --provider auto (BF-MX4KRPE43MX2) -----------------------------------------------------------------

// The decision a launch site hands the launcher, for one Gemini profile; `--provider auto` names Codex as the fallback.
function decidedGemini(f, profile = 'neon-high') {
  const decision = join(f.base, 'gemini-decision.json'), gates = join(f.base, 'gates.json');
  writeFileSync(decision, JSON.stringify({ outcome: 'selected', choice: profileConfig(profileById(profile)), reasons: [] }));
  writeFileSync(gates, JSON.stringify(PASS));
  return { ORBIT_ROUTER_DECISION: decision, ORBIT_ROUTER_GATES: gates };
}
// The Router command a recovery asks for its decision (lib/router/dispatch.mjs buildDecision): a stub that answers
// `router request` and `plan route` with a decision offering `eligible`, as the Router lists what the work may run on.
function routerStub(f, eligible) {
  const offered = eligible.map(id => ({ ...profileConfig(profileById(id)), admission: 'incumbent', qualification: `activation-${id}`, authority: 'operator-exception', reference: 'fixture-only' }));
  writeFileSync(join(f.base, 'bin/orbit'), `#!${process.execPath}
const fs = require('fs'), args = process.argv.slice(2), flag = name => args[args.indexOf(name) + 1];
fs.appendFileSync(${JSON.stringify(join(f.base, 'calls.jsonl'))}, JSON.stringify({ tool: 'orbit', argv: args }) + '\\n');
if (args[0] === 'router' && args[1] === 'request') fs.writeFileSync(flag('--out'), JSON.stringify({ request: { task: { id: args[2] } }, writer: JSON.parse(fs.readFileSync(flag('--dispatch'))).writer }));
else if (args[0] === 'plan' && args[1] === 'route') fs.writeFileSync(flag('--out'), JSON.stringify(${JSON.stringify({ outcome: 'selected', choice: offered[0], eligible: offered, reasons: [] })}));
else process.exit(2);
`, { mode: 0o755 });
}
// The run a first attempt's monitor starts, once it is there: its folder and record, with its own monitor ended.
async function successor(f, first, ms = 60_000) {
  let dir;
  for (const end = Date.now() + ms; !(dir = f.runs().find(d => d !== first && existsSync(join(d, 'run.json')))) && Date.now() < end;) await delay(50);
  if (!dir) return null;
  for (const end = Date.now() + ms; !JSON.parse(readFileSync(join(dir, 'run.json'))).pid && Date.now() < end;) await delay(25);
  f.waitFor(join(dir, 'exit.json'), ms);
  const run = JSON.parse(readFileSync(join(dir, 'run.json')));
  await waitExit(run.pid);
  return { dir, run };
}

// The first attempt ran on Antigravity, so its run named that as its provider, and the monitor started the recovery with
// it: an Antigravity launch without --profile, refused before the Router could name the successor. And the worktree was
// still locked to the Gemini conversation, a lock no other harness's session claims.
test('R3: bounded recovery after a failed --provider auto Antigravity attempt escalates to Opus on Claude, in a worktree its session can claim', { skip: NO_ZSH }, async t => {
  const f = geminiFixture(t, { failure: true });
  routerStub(f, ['opus-high', 'astra-high']);
  const conversation = 'c13f1ece-6947-486b-ba5d-60607d34b230';
  const r = f.orbit(['dispatch', ID, '--headless', '--provider', 'auto'], { ...decidedGemini(f), STUB_CLAIM: conversation });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /dispatched T-HEADLESS0001 headless to Antigravity, gemini-4-neon-high high on google/);
  const [first] = f.runs(); f.waitFor(join(first, 'exit.json'));
  const one = JSON.parse(readFileSync(join(first, 'run.json')));
  await waitExit(one.pid);
  const next = await successor(f, first);
  const said = existsSync(join(first, 'stderr.log')) ? readFileSync(join(first, 'stderr.log'), 'utf8') : '';
  assert.ok(next, `the monitor started no successor: ${said}`);
  assert.doesNotMatch(said, /recovery stopped/);
  assert.deepEqual([one.requested, one.launched.harness, one.requested_flags, one.flags], [{ harness: 'codex', pinned: false }, 'antigravity',
    ['--dangerously-bypass-approvals-and-sandbox'], ['--dangerously-skip-permissions']], 'what was asked for is kept beside what ran');
  const opus = profileById('opus-high');
  assert.deepEqual([next.run.requested, next.run.launched], [{ harness: 'codex', pinned: false }, { harness: 'claude', model: opus.model, effort: opus.effort, model_provider: 'anthropic' }]);
  assert.equal(next.run.worktree, one.worktree, 'the same worktree and branch');
  const [call, ...more] = f.calls('claude');
  assert.ok(call && !more.length && f.calls('codex').length === 0, 'one Claude session, and Codex never stands in');
  assert.ok(call.argv.includes('--dangerously-skip-permissions') && !call.argv.includes('--dangerously-bypass-approvals-and-sandbox'), 'yolo in Claude\'s own word');
  const brief = call.argv.at(-1).split('\n## Delegating read-only sub-work')[0];
  assert.match(brief, /Read CLAUDE\.md first/, 'the Claude form of the brief');
  assert.match(brief, /launched inside that worktree, so it is already isolated: do not call EnterWorktree/);
  assert.doesNotMatch(brief, /one unattended Antigravity turn/);
  assert.match(brief, /Bounded recovery: the predecessor has stopped\. Continue the existing branch and PR\. Preserve its changes\. This is the final worker attempt\.\n\[\{"criterion":"AC1"/);
  // Gemini claimed the worktree for its conversation; the monitor handed it on as a launch, which Claude claims.
  assert.match(lockReason(f, one.worktree), /^orbit:launch=\d+$/);
  assert.equal(claudeClaims(f, one.worktree), true);
  assert.equal(f.runs().length, 2, 'this was the final attempt: its own failure starts nothing');
});

test('a recovery stops, and starts nothing, when the worktree is locked to someone other than the attempt that ended', { skip: NO_ZSH }, async t => {
  const f = geminiFixture(t, { failure: true });
  routerStub(f, ['opus-high', 'astra-high']);
  // The conversation the stream names is not the one that holds the worktree: a pid-less lock with no known owner.
  const r = f.orbit(['dispatch', ID, '--headless', '--provider', 'auto'], { ...decidedGemini(f), STUB_CLAIM: 'another-conversation' });
  assert.equal(r.status, 0, r.stderr);
  const [first] = f.runs(); f.waitFor(join(first, 'exit.json'));
  const one = JSON.parse(readFileSync(join(first, 'run.json')));
  await waitExit(one.pid);
  assert.match(readFileSync(join(first, 'stderr.log'), 'utf8'), /dispatch: recovery stopped: .* is held by session another-conversation, not by the attempt that ended: no successor could claim it/);
  assert.equal(lockReason(f, one.worktree), 'orbit:session=another-conversation', 'the lock is left as it was');
  assert.deepEqual([f.runs().length, f.calls('claude').length, f.calls('codex').length], [1, 0, 0]);
});

test('R4: under --provider auto a drifted agy runs the Codex fixed configuration and says why; nothing is refused', { skip: NO_ZSH }, async t => {
  const f = geminiFixture(t);
  // The operator's own Codex is signed in to its subscription: the fixed launch is theirs and reserves no paid bound.
  mkdirSync(join(f.env.HOME, '.codex'));
  writeFileSync(join(f.env.HOME, '.codex/auth.json'), JSON.stringify({ tokens: { account_id: 'fixture-only' } }));
  const r = f.orbit(['dispatch', ID, '--headless', '--provider', 'auto'], { ...decidedGemini(f), STUB_AGY_VERSION: '9.9.9' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /router: build-unqualified: agy qualified 1\.5\.24, observed 9\.9\.9\. Running fixed\./);
  assert.match(r.stdout, /dispatched T-HEADLESS0001 headless to Codex in /);
  const [dir] = f.runs(); f.waitFor(join(dir, 'exit.json'));
  const run = JSON.parse(readFileSync(join(dir, 'run.json')));
  await waitExit(run.pid);
  assert.deepEqual([run.requested, run.launched, run.route, run.paid_reservation], [{ harness: 'codex', pinned: false }, { harness: 'codex', model: null, effort: null, model_provider: null }, undefined, undefined]);
  const [call] = f.calls('codex');
  assert.ok(call.argv.includes('--dangerously-bypass-approvals-and-sandbox'), 'the fixed launch keeps the words it was given');
  assert.match(call.argv.at(-1), /Read AGENTS\.md first/);
  assert.equal(f.calls('agy').length + f.calls('claude').length, 0);
  assert.deepEqual(readParsed(budgetFile(f.env))?.reservations ?? {}, {}, 'no Gemini spend is reserved for a launch that did not route');
});

for (const [name, change, expected] of [
  ['yolo off', null, /Gemini runs only unattended.*yolo/],
  ['manual routing', (f, a, config) => { config.router.mode = 'shadow'; }, /Gemini requires automatic routing with orbit-best-guess-v2.*orbit config set router.mode automatic/],
  ['missing activation', (f, a) => { a.expires_at = '2000-01-01'; }, /Gemini activation missing or expired.*orbit router activate --policy orbit-best-guess-v2/],
  // EN-MX5EMS5HMMFF: a current grant written under orbit-best-guess-v1 is superseded, and the refusal names the step.
  ['activation recorded under orbit-best-guess-v1', (f, a) => { a.policy = 'orbit-best-guess-v1'; }, /Gemini activation recorded under orbit-best-guess-v1, which orbit-best-guess-v2 supersedes.*set its policy to orbit-best-guess-v2.*orbit router activate --check --policy orbit-best-guess-v2/],
  ['profile not activated', (f, a) => { a.profiles = a.profiles.filter(p => p !== 'carbon-medium'); }, /Gemini profile carbon-medium is not activated.*orbit router activate/],
  ['missing key', f => { delete f.env.GEMINI_API_KEY; }, /GEMINI_API_KEY missing.*router-keychains\.json/],
  ['missing worker home', (f, a) => { rmSync(a.homes.google, { recursive: true }); }, /google worker home missing.*orbit router provider-home --provider google/],
  ['the operator\'s own home as the worker home', (f, a) => { writeFileSync(join(f.env.HOME, 'placeholder'), ''); prepareOperatorAsWorker(f); a.homes.google = f.env.HOME; }, /operator's own.*orbit router provider-home --provider google/],
  ['missing google bound', (f, a) => { delete a.bounds.google; }, /Gemini not ready: google requires an enforced paid allowance.*orbit router activate/],
  ['expired google bound', (f, a) => { a.bounds.google.expires_at = '2000-01-01'; }, /Gemini needs a current provider-enforced paid allowance/],
  ['paid ceiling', (f, a) => { a.bounds.google.usd = 76; }, /Gemini paid ceiling exhausted.*orbit router usage show/],
  // BF-MX5U4B3IMOU9: readiness asks the adapter's release question, so the refusal names the build before any launch check.
  ['unqualified agy build', (f, a) => { a.builds.antigravity = '1.5.16'; }, /Gemini not ready: agy 1\.5\.16 is not the release the Antigravity adapter was checked on \(1\.5\.24\)/],
]) test(`antigravity pinned dispatch refuses before the worktree: ${name}`, { skip: NO_ZSH }, t => {
  const f = geminiFixture(t, { yolo: name !== 'yolo off' });
  const file = activationFile(f.main, f.env), activation = JSON.parse(readFileSync(file));
  const configFile = join(f.main, '.orbit/config.json'), config = JSON.parse(readFileSync(configFile));
  change?.(f, activation, config);
  writeFileSync(file, JSON.stringify(activation));
  if (name === 'manual routing') { writeFileSync(configFile, JSON.stringify(config)); f.git('-C', f.main, 'commit', '-qam', 'shadow'); f.git('-C', f.main, 'push', '-q'); }
  const r = f.orbit(['dispatch', ID, '--headless', '--provider', 'antigravity', '--profile', 'carbon-medium']);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, expected);
  assert.equal(existsSync(join(f.main, '.claude/worktrees')), false, 'no worktree is cut');
  assert.equal(f.runs().length, 0);
  assert.equal(f.calls('agy').length + f.calls('codex').length + f.calls('claude').length, 0, 'nothing starts, and nothing else stands in');
});
// The operator's own HOME, prepared as a worker home would be, still refuses: it holds their sign-in.
function prepareOperatorAsWorker(f) {
  mkdirSync(join(f.env.HOME, '.gemini', 'antigravity-cli'), { recursive: true });
  writeFileSync(join(f.env.HOME, '.gemini', 'antigravity-cli', 'settings.json'), JSON.stringify({ modelProvider: 'gemini' }));
}

for (const args of [
  ['--provider', 'antigravity'],
  ['--provider', 'antigravity', '--profile', 'pro-high'],
  ['--provider', 'codex', '--profile', 'neon-high'],
  ['--provider', 'antigravity', '--profile', 'gemini-4-neon-high'],
]) test(`antigravity CLI refuses an unpinned or mismatched profile: ${args.join(' ')}`, { skip: NO_ZSH }, t => {
  const f = fixture(t);
  const r = f.orbit(['dispatch', ID, '--headless', ...args]);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--profile/);
  assert.equal(existsSync(join(f.main, '.claude/worktrees')), false);
  assert.equal(f.runs().length, 0);
});

test('antigravity launch rechecks readiness without the shell preflight, and an unpinned launch is refused', t => {
  const f = geminiFixture(t);
  const launch = (args, env = f.env) => spawnExited(process.execPath, [join(ROOT, 'ops/dispatch_headless.mjs'), 'launch', '--task', ID, '--provider', 'antigravity', ...args, '--dir', f.main, '--', '--dangerously-skip-permissions'],
    { cwd: f.main, env, input: 'fixture brief', encoding: 'utf8' });
  const noKey = launch(['--profile', 'hydrogen-low'], { ...f.env, GEMINI_API_KEY: '' });
  assert.equal(noKey.status, 1);
  assert.match(noKey.stderr, /GEMINI_API_KEY missing/);
  const unpinned = launch([]);
  assert.equal(unpinned.status, 1);
  assert.match(unpinned.stderr, /Antigravity runs only a pinned Gemini profile/);
  assert.equal(f.runs().length, 0);
  assert.equal(f.calls('agy').length, 0);
});

test('the hold scan counts an agy session as an agent holding its worktree, and its listing commands as none', () => {
  assert.equal(agentTool('/somewhere/.local/bin/agy -p brief --output-format stream-json --model gemini-4-neon-high'), 'antigravity');
  assert.equal(agentTool('agy'), 'antigravity', 'the interactive CLI is a session too');
  for (const args of ['agy --version', 'agy models', 'agy agents', 'vim agy']) assert.equal(agentTool(args), null, args);
  assert.deepEqual(processLayer('agy -p brief'), { layer: 'agent', name: 'antigravity' });
  assert.deepEqual(processLayer('agy models'), { layer: 'infra', name: 'antigravity models' });
});

// "Let Orbit decide" (--router-harness): a decision for a Gemini profile moves the launch to Antigravity, with yolo's
// flag translated, and only under yolo; without it the decision cannot apply and the fixed harness runs.
for (const [name, provider, flags, expected] of [
  ['a Gemini decision launches Antigravity under yolo', 'codex', ['--dangerously-bypass-approvals-and-sandbox'], 'antigravity'],
  ['a Gemini decision without yolo runs the fixed harness', 'claude', [], 'claude'],
]) test(`antigravity under Let Orbit decide: ${name}`, { skip: NO_ZSH }, async t => {
  const f = geminiFixture(t);
  const decision = join(f.base, 'gemini-decision.json');
  writeFileSync(decision, JSON.stringify({ outcome: 'selected', choice: profileConfig(profileById('carbon-medium')), reasons: [] }));
  const r = spawnExited(process.execPath, [join(ROOT, 'ops/dispatch_headless.mjs'), 'launch', '--task', ID, '--provider', provider, '--router-harness', '--dir', f.main, '--', ...flags],
    { cwd: f.main, env: { ...f.env, ORBIT_ROUTER_DECISION: decision, ORBIT_ROUTER_GATES: '' }, input: 'fixture brief', encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const dir = r.stdout.match(/^run=\S+ pid=\d+ log=(.+)$/m)[1];
  f.waitFor(join(dir, 'exit.json'));
  const run = JSON.parse(readFileSync(join(dir, 'run.json')));
  await waitExit(run.pid);
  assert.equal(run.launched.harness, expected);
  if (expected === 'antigravity') {
    assert.deepEqual(run.launched, { harness: 'antigravity', model: 'gemini-4-carbon-medium', effort: 'medium', model_provider: 'google' });
    assert.equal(f.calls('agy').length, 1);
    assert.equal(f.calls('codex').length, 0);
    assert.equal(JSON.parse(readFileSync(join(dir, 'exit.json'))).state, 'answered');
  } else {
    assert.equal(f.calls('agy').length, 0, 'agy never runs without yolo');
    assert.equal(f.calls('claude').length, 1);
    assert.match(r.stderr, /Gemini runs only unattended under yolo; the fixed configuration runs/);
  }
});

test('a pinned neon-xhigh dispatch launches gemini-4-neon-xhigh at xhigh effort', { skip: NO_ZSH }, async t => {
  const f = geminiFixture(t);
  const r = f.orbit(['dispatch', ID, '--headless', '--provider', 'antigravity', '--profile', 'neon-xhigh'],
    { STUB_STREAM: join(AGY_STREAMS, 'neon-xhigh-success.ndjson') });
  assert.equal(r.status, 0, r.stderr);
  const [dir] = f.runs(); f.waitFor(join(dir, 'exit.json'));
  const run = JSON.parse(readFileSync(join(dir, 'run.json')));
  await waitExit(run.pid);
  assert.deepEqual(run.launched, { harness: 'antigravity', model: 'gemini-4-neon-xhigh', effort: 'xhigh', model_provider: 'google' });
  assert.deepEqual(run.requested, { harness: 'antigravity', pinned: true, profile: 'neon-xhigh' });
  const agyCall = f.calls('agy')[0];
  assert.ok(agyCall.argv.includes('--model') && agyCall.argv[agyCall.argv.indexOf('--model') + 1] === 'gemini-4-neon-xhigh');
  assert.ok(agyCall.argv.includes('--effort') && agyCall.argv[agyCall.argv.indexOf('--effort') + 1] === 'xhigh');
  assert.ok(agyCall.argv.includes('--dangerously-skip-permissions'));
  const reservation = JSON.parse(readFileSync(budgetFile(f.env))).reservations[run.paid_reservation];
  assert.equal(reservation.profile, 'neon-xhigh');
  assert.equal(reservation.state, 'settled');
  // Activation without neon-xhigh refuses before cutting a worktree.
  const f2 = geminiFixture(t);
  const actFile = activationFile(f2.main, f2.env);
  const act = JSON.parse(readFileSync(actFile));
  act.profiles = act.profiles.filter(p => p !== 'neon-xhigh');
  writeFileSync(actFile, JSON.stringify(act));
  const refused = f2.orbit(['dispatch', ID, '--headless', '--provider', 'antigravity', '--profile', 'neon-xhigh']);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /Gemini profile neon-xhigh is not activated.*orbit router activate/);
  assert.equal(existsSync(join(f2.main, '.claude/worktrees')), false);
});

// EN-MX4KRPJM16HU: Carbon at high effort is pinned like the other Gemini profiles. The API-key profile launches
// gemini-4-carbon-high at high effort; the subscription one passes the CLI's profile check and is refused by name when
// the activation leaves its provider out, before a worktree exists; a Carbon effort with no profile is refused by the CLI.
test('a pinned carbon-high dispatch launches gemini-4-carbon-high at high effort, and carbon-sub-high needs google-sub activated', { skip: NO_ZSH }, async t => {
  const f = geminiFixture(t);
  const r = f.orbit(['dispatch', ID, '--headless', '--provider', 'antigravity', '--profile', 'carbon-high'],
    { STUB_STREAM: join(AGY_STREAMS, 'carbon-high-success.ndjson') });
  assert.equal(r.status, 0, r.stderr);
  const [dir] = f.runs(); f.waitFor(join(dir, 'exit.json'));
  const run = JSON.parse(readFileSync(join(dir, 'run.json')));
  await waitExit(run.pid);
  assert.deepEqual(run.launched, { harness: 'antigravity', model: 'gemini-4-carbon-high', effort: 'high', model_provider: 'google' });
  assert.deepEqual(run.requested, { harness: 'antigravity', pinned: true, profile: 'carbon-high' });
  const [agyCall] = f.calls('agy');
  assert.equal(agyCall.argv[agyCall.argv.indexOf('--model') + 1], 'gemini-4-carbon-high');
  assert.equal(agyCall.argv[agyCall.argv.indexOf('--effort') + 1], 'high');
  assert.equal(JSON.parse(readFileSync(join(dir, 'exit.json'))).state, 'answered');
  assert.equal(JSON.parse(readFileSync(budgetFile(f.env))).reservations[run.paid_reservation].profile, 'carbon-high');

  const f2 = geminiFixture(t);
  const sub = f2.orbit(['dispatch', ID, '--headless', '--provider', 'antigravity', '--profile', 'carbon-sub-high']);
  assert.equal(sub.status, 1, 'the CLI accepts the profile; readiness refuses it');
  assert.match(sub.stderr, /Gemini is not in the current activation: its settings name no homes\.google-sub/);
  const unknown = f2.orbit(['dispatch', ID, '--headless', '--provider', 'antigravity', '--profile', 'carbon-xhigh']);
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /must be a Gemini profile/);
  assert.equal(existsSync(join(f2.main, '.claude/worktrees')), false, 'neither refusal cuts a worktree');
  assert.equal(f2.calls('agy').length, 0);
});

test('Gemini refuses a project whose Codex controls it cannot enforce before the worktree', { skip: NO_ZSH }, t => {
  const f = geminiFixture(t);
  mkdirSync(join(f.main, '.codex', 'agents'), { recursive: true });
  writeFileSync(join(f.main, '.codex', 'agents', 'guard.sh'), '#!/bin/sh\nexit 0\n');
  f.git('-C', f.main, 'add', '.codex'); f.git('-C', f.main, 'commit', '-qm', 'add unsupported codex agent script');
  f.git('-C', f.main, 'push', '-q');
  const r = f.orbit(['dispatch', ID, '--headless', '--provider', 'antigravity', '--profile', 'carbon-medium']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /agents\/guard\.sh/);
  assert.equal(existsSync(join(f.main, '.claude/worktrees')), false, 'refused before any worktree exists');
  const preview = spawnExited(process.execPath, [join(ROOT, 'ops/router_dispatch_choice.mjs'), f.main, ID, '--gemini-preview'],
    { env: f.env, encoding: 'utf8' });
  assert.equal(preview.status, 0);
  assert.match(preview.stdout, /Unavailable:.*agents\/guard\.sh/);
});

test('profile-ready --json carries paid_ceiling and paid_bound codes for money refusals and null for setup', t => {
  const f = geminiFixture(t);
  const check = () => spawnExited(process.execPath, [join(ROOT, 'ops/dispatch_headless.mjs'), 'profile-ready', '--dir', f.main, '--provider', 'antigravity', '--profile', 'carbon-medium', '--json'], { env: f.env, encoding: 'utf8' });
  const ok = check();
  assert.equal(ok.status, 0, ok.stderr);
  assert.deepEqual(JSON.parse(ok.stdout), { ready: true });
  const actFile = activationFile(f.main, f.env), act = JSON.parse(readFileSync(actFile));
  writeFileSync(actFile, JSON.stringify({ ...act, bounds: { ...act.bounds, google: { ...act.bounds.google, usd: 76 } } }));
  const ceil = check();
  assert.equal(ceil.status, 1);
  assert.equal(JSON.parse(ceil.stdout).code, 'paid_ceiling');
  writeFileSync(actFile, JSON.stringify({ ...act, bounds: { ...act.bounds, google: { ...act.bounds.google, expires_at: '2020-01-01T00:00:00Z' } } }));
  const expired = check();
  assert.equal(expired.status, 1);
  assert.equal(JSON.parse(expired.stdout).code, 'paid_bound');
  writeFileSync(actFile, JSON.stringify({ ...act, profiles: act.profiles.filter(p => p !== 'carbon-medium') }));
  const setup = check();
  assert.equal(setup.status, 1);
  assert.equal(JSON.parse(setup.stdout).code, null);
});


test('headless dispatch triggers enabled cleanup after reserving its worktree', { skip: NO_ZSH }, async t => {
  const f = fixture(t, [row(ID, 'TODO')], { autoClean: true });
  const marker = join(f.base, 'cleanup-launch.json'), stub = join(f.base, 'bin', 'orbit');
  writeFileSync(stub, `#!${process.execPath}\n` +
    `require('fs').writeFileSync(${JSON.stringify(marker)}, JSON.stringify({ args:process.argv.slice(2), trees:require('child_process').execFileSync('git', ['worktree','list','--porcelain'], {encoding:'utf8'}) }));\n`);
  chmodSync(stub, 0o755);
  const r = f.orbit(['dispatch', ID, '--headless', '--provider', 'claude']);
  assert.equal(r.status, 0, r.stderr);
  f.waitFor(marker);
  const cleanup = JSON.parse(readFileSync(marker, 'utf8'));
  assert.deepEqual(cleanup.args, ['wt', 'clean', '--unattended']);
  assert.match(cleanup.trees, /locked orbit:/, 'the cleanup sees the launch reservation');
});

test('dispatch status shows a verdict', t => {
  const f = fixture(t);
  const dir = join(f.main, '.orbit/dispatch', 'fixture-lane'); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'run.json'), JSON.stringify({ id: 'fixture-lane', task: ID, provider: 'codex', worktree: f.main, started: '2026-11-01T12:00:00Z' }));
  writeFileSync(join(dir, 'exit.json'), JSON.stringify({ code: 3, ended: '2026-11-01T13:00:00Z' }));
  const text = f.orbit(['dispatch', 'status']);
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, /Verdict/);
  assert.match(text.stdout, /exited.*failed.*exit 3/);
  assert.equal(f.status()[0].verdict, 'failed');
  writeFileSync(join(dir, 'exit.json'), '{');
  const unavailable = f.orbit(['dispatch', 'status']);
  assert.equal(unavailable.status, 0, unavailable.stderr);
  assert.match(unavailable.stdout, /lanes: unavailable.*exit.json/);
  assert.match(f.status()[0].lanes_unavailable, /exit.json/);
});

// No provider launch: the public command consumes stdin in the session's existing run folder.
function recordFixture(t) {
  const state = mkdtempSync(join(tmpdir(), 'orbit-record-'));
  t.after(() => rmSync(state, { recursive: true, force: true }));
  const run = 'fixture-run', dir = join(state, 'dispatch', run);
  mkdirSync(dir, { recursive: true });
  const value = { facts: ['recorded'], numbers: {}, uncertainty: [], conclusion: 'Complete', next_action: null,
    changed_paths: [], ac_results: { AC1: 'pass' }, pr: null, decisions: [], left_undone: [],
    confidence: { value: 90, reason: 'checked' } };
  const command = (input = JSON.stringify(value), extra = {}, args = []) => spawnExited(ORBIT, ['dispatch', 'record', ...args], {
    cwd: state, env: { ...withoutOrbitEnv(), ORBIT_STATE_DIR: state, ORBIT_DISPATCH_RUN: run, ...extra }, input, encoding: 'utf8',
  });
  return { state, run, dir, value, command };
}

test('BF-MX8E6V02BRUD: orbit dispatch record writes a valid state record into the run folder', t => {
  const f = recordFixture(t);
  const r = f.command(JSON.stringify({ ...f.value, extra_note: 'ignored' }));
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /ignored.*extra_note/);
  assert.deepEqual(readStateRecord(f.dir), { state: 'valid', record: f.value, ignored: [] });
  assert.deepEqual(readdirSync(f.dir), ['final.json'], 'no temporary file survives');
  const replaced = { ...f.value, conclusion: 'Updated' };
  assert.equal(f.command(JSON.stringify(replaced)).status, 0);
  assert.deepEqual(readStateRecord(f.dir).record, replaced);
  assert.deepEqual(readdirSync(f.dir), ['final.json']);
  // Replacement must leave an existing symlink target outside the run alone.
  const outside = join(f.state, 'outside.json');
  writeFileSync(outside, 'unchanged');
  rmSync(join(f.dir, 'final.json'));
  symlinkSync(outside, join(f.dir, 'final.json'));
  assert.equal(f.command().status, 0);
  assert.equal(readFileSync(outside, 'utf8'), 'unchanged');
  assert.deepEqual(readStateRecord(f.dir).record, f.value);
  const large = { ...f.value, facts: [...Array(16).fill('x'.repeat(4000)), ''] };
  large.facts[16] = 'x'.repeat(65536 - Buffer.byteLength(JSON.stringify(large)));
  assert.equal(Buffer.byteLength(JSON.stringify(large)), 65536);
  assert.equal(validateStateRecord(large).ok, true);
  const boundary = f.command(JSON.stringify(large));
  assert.equal(boundary.status, 0, boundary.stderr);
  assert.equal(readStateRecord(f.dir).state, 'valid', 'a record at the byte limit still fits on disk');
});

test('BF-MX8E6V02BRUD: orbit dispatch record refuses outside a headless run and refuses an invalid record', t => {
  const f = recordFixture(t);
  const before = readdirSync(f.state, { recursive: true });
  for (const extra of [{ ORBIT_DISPATCH_RUN: undefined }, { ORBIT_STATE_DIR: undefined },
    { ORBIT_DISPATCH_RUN: '' }, { ORBIT_STATE_DIR: '' }, { ORBIT_DISPATCH_RUN: 'missing' },
    { ORBIT_DISPATCH_RUN: 'a/b' }, { ORBIT_DISPATCH_RUN: '..' }, { ORBIT_DISPATCH_RUN: '../escape' },
    { ORBIT_DISPATCH_RUN: '.' }, { ORBIT_DISPATCH_RUN: '/absolute' }, { ORBIT_DISPATCH_RUN: 'a\\b' }]) {
    const r = f.command(undefined, extra);
    assert.notEqual(r.status, 0, JSON.stringify(extra));
    assert.match(r.stderr, /writes only into the current headless run's folder/);
    assert.deepEqual(readdirSync(f.state, { recursive: true }), before, 'refusal writes nothing');
  }
  symlinkSync(f.dir, join(f.state, 'dispatch', 'linked'));
  assert.notEqual(f.command(undefined, { ORBIT_DISPATCH_RUN: 'linked' }).status, 0);
  writeFileSync(join(f.dir, 'final.json'), 'previous bytes\n');
  const invalid = { ...f.value, facts: 'wrong', confidence: { value: 101 } };
  for (const input of [JSON.stringify(invalid), '{bad JSON']) {
    const r = f.command(input);
    assert.notEqual(r.status, 0);
    if (input === JSON.stringify(invalid)) for (const fault of validateStateRecord(invalid).errors) assert.ok(r.stderr.includes(fault), fault);
    assert.equal(readFileSync(join(f.dir, 'final.json'), 'utf8'), 'previous bytes\n');
    assert.deepEqual(readdirSync(f.dir), ['final.json']);
  }
  assert.notEqual(f.command(undefined, {}, ['--state', f.state]).status, 0, 'cannot redirect the destination with arguments');
});

// ---- Option 3C pending_ci reconciliation and drain pinned-profile retries (BF-MXBURT7H6CX5) -------------------------

function writePrViewStub(f, prFile) {
  const gh = join(f.base, 'bin', 'gh');
  writeFileSync(gh, `#!${process.execPath}
const fs = require('fs');
const args = process.argv.slice(2);
if (args[0] === 'pr' && args[1] === 'view') {
  const payload = JSON.parse(fs.readFileSync(${JSON.stringify(prFile)}, 'utf8'));
  if (payload.error) { process.stderr.write(payload.error + '\\n'); process.exit(1); }
  process.stdout.write(JSON.stringify(payload) + '\\n');
  process.exit(0);
}
process.stdout.write('[]\\n');
`, { mode: 0o755 });
}

function makeTaskWorktree(f, branch = 'feat/t-headless0001-option3c') {
  const wt = join(f.main, '.claude', 'worktrees', branch.replaceAll('/', '-'));
  f.git('-C', f.main, 'worktree', 'add', '-q', wt, '-b', branch, 'origin/staging');
  const head = f.git('-C', wt, 'rev-parse', 'HEAD').trim();
  return { wt, branch, head };
}

function runHeadlessLaunch(f, args, extraEnv = {}, brief = 'Fix the bug.\n') {
  const env = { ...f.env, ...extraEnv };
  for (const [k, v] of Object.entries(extraEnv)) if (v === undefined) delete env[k];
  return spawnExited(process.execPath, [join(ROOT, 'ops', 'dispatch_headless.mjs'), 'launch', ...args], {
    cwd: f.main, env, input: brief, encoding: 'utf8', timeout: 60_000,
  });
}

test('BF-MXBURT7H6CX5: unpinned Option 3C retry reconciles pending_ci on red head-bound newestRuns and escalates via RECOVERY[from] with CI diagnostics', async t => {
  const f = geminiFixture(t);
  routerStub(f, ['opus-high', 'astra-high']);
  const { wt, head } = makeTaskWorktree(f);
  const prFile = join(f.base, 'pr.json');
  writePrViewStub(f, prFile);
  const prUrl = 'https://github.com/example/fixture/pull/274';
  writeFileSync(prFile, JSON.stringify({
    number: 274, state: 'OPEN', url: prUrl, headRefOid: head,
    statusCheckRollup: [{ name: 'ci-ok', workflowName: 'test', status: 'IN_PROGRESS', conclusion: null, detailsUrl: 'https://github.com/example/fixture/actions/runs/101/job/1', startedAt: '2026-12-06T00:00:00Z' }],
  }));
  const first = runHeadlessLaunch(f, [
    '--task', ID, '--provider', 'codex', '--router-harness', '--dir', wt, '--state', join(f.main, '.orbit'),
    '--', '--dangerously-bypass-approvals-and-sandbox',
  ], { ...decidedGemini(f, 'neon-high'), ORBIT_ADMISSION_BY: 'drain' });
  assert.equal(first.status, 0, first.stderr);
  const [firstDir] = f.runs();
  f.waitFor(join(firstDir, 'exit.json'));
  await waitExit(JSON.parse(readFileSync(join(firstDir, 'run.json'), 'utf8')).pid);

  // Remote CI now finishes red on the exact PR head.
  writeFileSync(prFile, JSON.stringify({
    number: 274, state: 'OPEN', url: prUrl, headRefOid: head,
    statusCheckRollup: [
      { name: 'scope', workflowName: 'test', status: 'COMPLETED', conclusion: 'SUCCESS', detailsUrl: 'https://github.com/example/fixture/actions/runs/101/job/1', startedAt: '2026-12-06T00:00:00Z' },
      { name: 'test (ubuntu-latest, 5)', workflowName: 'test', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'https://github.com/example/fixture/actions/runs/101/job/2', startedAt: '2026-12-06T00:01:00Z' },
      { name: 'ci-ok', workflowName: 'test', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'https://github.com/example/fixture/actions/runs/101/job/3', startedAt: '2026-12-06T00:02:00Z' },
    ],
  }));

  const second = runHeadlessLaunch(f, [
    '--task', ID, '--provider', 'codex', '--router-harness', '--dir', wt, '--state', join(f.main, '.orbit'),
    '--', '--dangerously-bypass-approvals-and-sandbox',
  ], { ORBIT_ROUTER_DECISION: undefined, ORBIT_ROUTER_GATES: undefined, ORBIT_ADMISSION_BY: 'drain' });
  assert.equal(second.status, 0, second.stderr);
  const secondDir = f.runs().find(d => d !== firstDir);
  f.waitFor(join(secondDir, 'exit.json'));
  const secondRun = JSON.parse(readFileSync(join(secondDir, 'run.json'), 'utf8'));
  await waitExit(secondRun.pid);
  assert.equal(secondRun.launched.harness, 'claude');
  assert.equal(secondRun.launched.model, profileById('opus-high').model);
  const brief = readFileSync(join(secondDir, 'brief.md'), 'utf8');
  assert.match(brief, /Bounded recovery: the predecessor has stopped\. Continue the existing branch and PR\. Preserve its changes\. This is the final worker attempt\./);
  assert.match(brief, /"source":"remote-ci"/);
  assert.match(brief, /test \(ubuntu-latest, 5\)/);
});

test('BF-MXBURT7H6CX5: drain-admitted --profile Option 3C retry runs attempt 2 on the pinned profile and caps at 2 while standalone --profile stays single-attempt', async t => {
  const f = geminiFixture(t);
  const { wt, head } = makeTaskWorktree(f, 'feat/t-headless0001-pinned');
  const prFile = join(f.base, 'pr.json');
  writePrViewStub(f, prFile);
  const prUrl = 'https://github.com/example/fixture/pull/287';
  writeFileSync(prFile, JSON.stringify({
    number: 287, state: 'OPEN', url: prUrl, headRefOid: head,
    statusCheckRollup: [{ name: 'ci-ok', workflowName: 'test', status: 'IN_PROGRESS', conclusion: null, detailsUrl: 'https://github.com/example/fixture/actions/runs/201/job/1', startedAt: '2026-12-06T00:00:00Z' }],
  }));
  const first = runHeadlessLaunch(f, [
    '--task', ID, '--provider', 'antigravity', '--profile', 'neon-high', '--dir', wt, '--state', join(f.main, '.orbit'),
    '--', '--dangerously-skip-permissions',
  ], { ORBIT_ADMISSION_BY: 'drain' });
  assert.equal(first.status, 0, first.stderr);
  const [firstDir] = f.runs();
  f.waitFor(join(firstDir, 'exit.json'));
  await waitExit(JSON.parse(readFileSync(join(firstDir, 'run.json'), 'utf8')).pid);

  // Remote CI finishes red on the pinned profile's PR head.
  writeFileSync(prFile, JSON.stringify({
    number: 287, state: 'OPEN', url: prUrl, headRefOid: head,
    statusCheckRollup: [
      { name: 'prescreen', workflowName: 'test', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'https://github.com/example/fixture/actions/runs/201/job/2', startedAt: '2026-12-06T00:01:00Z' },
      { name: 'ci-ok', workflowName: 'test', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'https://github.com/example/fixture/actions/runs/201/job/3', startedAt: '2026-12-06T00:02:00Z' },
    ],
  }));

  // Standalone --profile dispatch (no ORBIT_ADMISSION_BY=drain) must still refuse attempt 2.
  const standalone = runHeadlessLaunch(f, [
    '--task', ID, '--provider', 'antigravity', '--profile', 'neon-high', '--dir', wt, '--state', join(f.main, '.orbit'),
    '--', '--dangerously-skip-permissions',
  ], { ORBIT_ADMISSION_BY: undefined });
  assert.equal(standalone.status, 1);
  assert.match(standalone.stderr, /route refused: recovery-held: standalone --profile dispatch does not auto-recover/);

  // Drain-admitted --profile dispatch runs attempt 2 on the same pinned profile.
  const second = runHeadlessLaunch(f, [
    '--task', ID, '--provider', 'antigravity', '--profile', 'neon-high', '--dir', wt, '--state', join(f.main, '.orbit'),
    '--', '--dangerously-skip-permissions',
  ], { ORBIT_ADMISSION_BY: 'drain' });
  assert.equal(second.status, 0, second.stderr);
  const secondDir = f.runs().find(d => d !== firstDir);
  f.waitFor(join(secondDir, 'exit.json'));
  const secondRun = JSON.parse(readFileSync(join(secondDir, 'run.json'), 'utf8'));
  await waitExit(secondRun.pid);
  assert.equal(secondRun.launched.harness, 'antigravity');
  assert.equal(secondRun.launched.model, profileById('neon-high').model);
  assert.equal(f.calls('claude').length + f.calls('codex').length, 0);
  const brief = readFileSync(join(secondDir, 'brief.md'), 'utf8');
  assert.match(brief, /Bounded recovery: the predecessor has stopped\. Continue the existing branch and PR\. Preserve its changes\. This is the final worker attempt\./);
  assert.match(brief, /"source":"remote-ci"/);
  assert.match(brief, /prescreen/);
  const launches = readLaunches(f.main).rows.filter(r => r.site === 'headless');
  assert.equal(launches.at(-1).recovery?.authority, 'drain-pinned-profile');

  // Hard cap at 2 attempts: a 3rd drain --profile attempt is refused.
  const third = runHeadlessLaunch(f, [
    '--task', ID, '--provider', 'antigravity', '--profile', 'neon-high', '--dir', wt, '--state', join(f.main, '.orbit'),
    '--', '--dangerously-skip-permissions',
  ], { ORBIT_ADMISSION_BY: 'drain' });
  assert.equal(third.status, 1);
  assert.match(third.stderr, /route refused: recovery-held: two worker attempts used/);
});

test('BF-MXBURT7H6CX5: Option 3C retries hold fail-closed on infrastructure CI failures, stale head SHAs, and closed PRs without burning attempt 2', async t => {
  for (const [label, prPayload, expected] of [
    ['infrastructure TIMED_OUT failure', head => ({
      number: 288, state: 'OPEN', url: 'https://github.com/example/fixture/pull/288', headRefOid: head,
      statusCheckRollup: [
        { name: 'test (ubuntu-latest, 5)', workflowName: 'test', status: 'COMPLETED', conclusion: 'TIMED_OUT', detailsUrl: 'https://github.com/example/fixture/actions/runs/301/job/1', startedAt: '2026-12-06T00:00:00Z' },
        { name: 'ci-ok', workflowName: 'test', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'https://github.com/example/fixture/actions/runs/301/job/2', startedAt: '2026-12-06T00:01:00Z' },
      ],
    }), /route refused: recovery-held: no verified implementation failure/],
    ['stale headRefOid mismatch', () => ({
      number: 288, state: 'OPEN', url: 'https://github.com/example/fixture/pull/288', headRefOid: '0'.repeat(40),
      statusCheckRollup: [
        { name: 'prescreen', workflowName: 'test', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'https://github.com/example/fixture/actions/runs/301/job/1', startedAt: '2026-12-06T00:00:00Z' },
        { name: 'ci-ok', workflowName: 'test', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'https://github.com/example/fixture/actions/runs/301/job/2', startedAt: '2026-12-06T00:01:00Z' },
      ],
    }), /route refused: recovery-held: CI is pending or unknown/],
    ['CLOSED PR', head => ({
      number: 288, state: 'CLOSED', url: 'https://github.com/example/fixture/pull/288', headRefOid: head,
      statusCheckRollup: [
        { name: 'prescreen', workflowName: 'test', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'https://github.com/example/fixture/actions/runs/301/job/1', startedAt: '2026-12-06T00:00:00Z' },
        { name: 'ci-ok', workflowName: 'test', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'https://github.com/example/fixture/actions/runs/301/job/2', startedAt: '2026-12-06T00:01:00Z' },
      ],
    }), /route refused: recovery-held: PR is CLOSED/],
  ]) await t.test(label, async t => {
    const f = geminiFixture(t);
    const { wt, head } = makeTaskWorktree(f, 'feat/t-headless0001-hold');
    const prFile = join(f.base, 'pr.json');
    writePrViewStub(f, prFile);
    writeFileSync(prFile, JSON.stringify({
      number: 288, state: 'OPEN', url: 'https://github.com/example/fixture/pull/288', headRefOid: head,
      statusCheckRollup: [{ name: 'ci-ok', workflowName: 'test', status: 'IN_PROGRESS', conclusion: null, detailsUrl: 'https://github.com/example/fixture/actions/runs/301/job/1', startedAt: '2026-12-06T00:00:00Z' }],
    }));
    const first = runHeadlessLaunch(f, [
      '--task', ID, '--provider', 'antigravity', '--profile', 'neon-high', '--dir', wt, '--state', join(f.main, '.orbit'),
      '--', '--dangerously-skip-permissions',
    ], { ORBIT_ADMISSION_BY: 'drain' });
    assert.equal(first.status, 0, first.stderr);
    const [firstDir] = f.runs();
    f.waitFor(join(firstDir, 'exit.json'));
    await waitExit(JSON.parse(readFileSync(join(firstDir, 'run.json'), 'utf8')).pid);

    writeFileSync(prFile, JSON.stringify(prPayload(head)));
    const retry = runHeadlessLaunch(f, [
      '--task', ID, '--provider', 'antigravity', '--profile', 'neon-high', '--dir', wt, '--state', join(f.main, '.orbit'),
      '--', '--dangerously-skip-permissions',
    ], { ORBIT_ADMISSION_BY: 'drain' });
    assert.equal(retry.status, 1);
    assert.match(retry.stderr, expected);
    assert.equal(f.runs().length, 1, 'attempt 2 must not launch when held');
  });
});
