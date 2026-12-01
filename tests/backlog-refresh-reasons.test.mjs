// REFRESH failures name the step that failed and its cause (T-MVZSK9Q8E0YG, part C). Run on the scratch project of
// tests/backlog-refresh.test.mjs (a temporary git repository with a scratch origin, a pre-answered pick, a stand-in
// gh): a backlog CLI or gh whose reason is only on stdout, a thrown failure's Ops toast result, a criterion check's
// output with its dropped row, and a failed Agent View job gather.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { endPids } from './helpers/owned-processes.mjs';
import { readParsed } from './helpers/probe.mjs';
import { removeTree } from './helpers/remove-tree.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OPS = join(ROOT, 'ops');
const REFRESH = join(OPS, 'backlog_refresh.mjs');

/** A task file, as the built-in backlog writes one. */
function task(dir, id, f = {}) {
  const fm = { id, title: `Task ${id}`, status: 'TODO', owner: 'agent', stream: 'implement', depends_on: [], blocked_reason: null, created: '2026-10-06', ...f };
  const yaml = Object.entries(fm).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n');
  const sub = ['DONE', 'WONTFIX'].includes(fm.status) ? join(dir, 'archive') : dir;
  mkdirSync(sub, { recursive: true });
  writeFileSync(join(sub, `${id.toLowerCase()}.md`), `---\n${yaml}\n---\n\nWhy ${id} matters.\n`);
}
/** A closable row's one criterion, done, with this check. */
const criterion = (check) => [{ id: 'AC1', text: 'works', done: true, covers: ['regression-test', 'suite-green'], check: { expected_exit: 0, ...check } }];
/** A check prints its marker through this variable, so the marker is in its output and never in its command text. */
const M = 'm=marker;';
const closable = (dir, id, check) => task(dir, id, { status: 'IN_REVIEW', kind: 'bugfix', acceptance_criteria: criterion(check) });

/** The pid of the shared backlog observer under this HOME: a positive integer, or null when no owner file names one. */
function observerPid(home) {
  const owner = readParsed(join(home, '.cache', 'orbit', 'backlog-state', 'owner', 'owner.json'));
  return Number.isSafeInteger(owner?.pid) && owner.pid > 0 ? owner.pid : null;
}
/** End the shared backlog observer the scans started under this HOME, before its state directory goes. */
async function endObserver(home) {
  const pid = observerPid(home);
  if (pid === null) return;
  const alive = () => { try { process.kill(pid, 0); return true; } catch { return false; } };
  // SIGTERM first: the observer removes its own socket on the way out.
  try { process.kill(pid, 'SIGTERM'); } catch { /* already gone */ }
  for (const until = Date.now() + 2000; alive() && Date.now() < until;) await sleep(20);
  await endPids([pid]);
}

/**
 * The scratch project: `backlog` and `gh` are sh snippets that run first in the project's backlog CLI and in the
 * stand-in gh (each may exit); seed(dir) adds task files before the first commit.
 */
function project(t, { backlog = '', gh = '', seed = () => {} } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-refresh-reasons-')));
  const home = join(base, 'home');
  t.after(async () => { await endObserver(home); removeTree(base); });
  mkdirSync(home);
  // Match the backlog CLI sandbox: caller run and session identities must not reach fixture children.
  const outside = Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !/^(CHAIN_|CLAUDE|CODEX_|OPS_)/.test(k)));
  const env = { ...outside, HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1', CHAIN_RUNS_DIR: join(base, 'runs'), CHAIN_PROGRAMS_DIR: join(base, 'programs'), OPS_RESULT_FILE: join(base, 'ops-result') };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Refresh Test\n\temail = refresh@example.invalid\n[commit]\n\tgpgsign = false\n');
  const git = (...a) => { const r = spawnExited('git', a, { env, encoding: 'utf8' }); assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };
  const main = join(base, 'main'), origin = join(base, 'origin.git');
  mkdirSync(join(main, 'bin'), { recursive: true });
  adoptFixture(main);
  const file = join(main, '.orbit', 'config.json');
  const config = JSON.parse(readFileSync(file, 'utf8'));
  config.backlog = { dir: 'backlog', cli: 'bin/backlog', operator: 'operator' };
  config.commands.refresh = 'node ops/backlog_refresh.mjs';
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
  writeFileSync(join(main, 'bin', 'backlog'), `#!/bin/sh\n${backlog}\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(join(OPS, 'backlog_cli.mjs'))} "$@"\n`);
  chmodSync(join(main, 'bin', 'backlog'), 0o755);
  const dir = join(main, 'backlog');
  task(dir, 'T-LANDED000001', { status: 'DONE' });
  task(dir, 'T-UNBLOCKME001', { status: 'BLOCKED', blocked_reason: 'waits on T-LANDED000001', depends_on: ['T-LANDED000001'] });
  seed(dir);
  git('init', '-q', '-b', config.branches.base, main); hermeticGit(main);
  git('-C', main, 'add', '-A'); git('-C', main, 'commit', '-q', '-m', 'project');
  git('init', '-q', '--bare', '-b', config.branches.base, origin); hermeticGit(origin);
  git('-C', main, 'remote', 'add', 'origin', origin);
  git('-C', main, 'push', '-q', 'origin', config.branches.base);
  // a stand-in gh on PATH: answers pr create with a URL unless the snippet exits first
  const bin = join(base, 'fake-bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'gh'), `#!/bin/sh\n${gh}\n[ "$1 $2" = "pr create" ] && echo https://example.invalid/pr/7\nexit 0\n`);
  chmodSync(join(bin, 'gh'), 0o755);
  env.PATH = `${bin}:${env.PATH}`;
  // Keep the real worktree/task gather; replace only the machine-wide agent probe.
  env.OPS_TEST_STUBS = join(base, 'agent-probe.zsh');
  writeFileSync(env.OPS_TEST_STUBS, `_agent_holds() {\n  if [[ -n $REFRESH_PROBE_FAIL ]]; then print -u2 'fixture agent probe failed'; return 17; fi\n}\n`);
  const wt = join(base, 'wt');
  const run = (...a) => spawnExited(process.execPath, [REFRESH, '--root', wt, ...a], { cwd: main, env, encoding: 'utf8' });
  const script = (code) => spawnExited(process.execPath, ['--input-type=module', '-e', code], { cwd: main, env, encoding: 'utf8' });
  /** The Ops toast result REFRESH left: '' when it wrote none. */
  const toast = () => readParsed(env.OPS_RESULT_FILE, (text) => text) ?? '';
  return { base, bin, env, git, main, wt, run, script, toast };
}

/** One line for the toast: `failed: <something>`, with no tab (a tab would read as `outcome<TAB>result`). */
function assertFailedToast(text, cause) {
  assert.match(text, /^failed: \S.*\n$/, `the toast result: ${JSON.stringify(text)}`);
  assert.equal(text.trimEnd().includes('\n'), false, `one line: ${JSON.stringify(text)}`);
  assert.equal(text.includes('\t'), false, `no tab: ${JSON.stringify(text)}`);
  assert.ok(text.includes(cause), `names the cause (${cause}): ${JSON.stringify(text)}`);
}

/** The `dropped <id>` line REFRESH printed, with the indented lines under it. */
function droppedBlock(stderr, id) {
  const m = stderr.match(new RegExp(`^ {2}dropped ${id}: .*(?:\\n {4,}.*)*`, 'm'));
  assert.ok(m, `a dropped line for ${id}: ${stderr}`);
  return m[0];
}

test('reason(r): the spawn error, else stderr, else the tail of stdout, else how the child ended', async () => {
  const { reason } = await import('../ops/backlog_refresh.mjs');
  assert.equal(typeof reason, 'function', 'ops/backlog_refresh.mjs exports reason');
  assert.equal(reason({ error: new Error('spawn gh ENOENT'), status: null, stdout: null, stderr: null }), 'spawn gh ENOENT');
  assert.equal(reason({ status: 1, stdout: 'on stdout\n', stderr: ' on stderr\n' }), 'on stderr');
  assert.equal(reason({ status: 1, stdout: 'only on stdout\n', stderr: '' }), 'only on stdout', 'an empty stderr does not hide stdout');
  assert.equal(reason({ status: 1, stdout: 'only on stdout\n', stderr: ' \n' }), 'only on stdout', 'nor does a blank one');
  const long = reason({ status: 1, stdout: Array.from({ length: 50 }, (_, i) => `line ${i + 1}`).join('\n') + '\n', stderr: '' });
  assert.equal(long.split('\n').length, 20, 'stdout is limited to its last 20 lines');
  assert.match(long, /^line 31\n[^]*\nline 50$/);
  assert.equal(reason({ status: 3, stdout: '', stderr: '' }), 'exited 3');
  assert.equal(reason({ status: null, signal: 'SIGKILL', stdout: '', stderr: '' }), 'exited SIGKILL');
  assert.equal(reason({ status: 2, stdout: null, stderr: null }), 'exited 2', 'output that was not captured');
});

test('a backlog CLI whose lint prints its reason on stdout: REFRESH reports that reason, on stderr and in the toast', (t) => {
  const p = project(t, { backlog: `if [ "$1" = lint ]; then echo 'lint-stdout-marker: backlog/t-unblockme001.md has no summary'; exit 1; fi` });
  const r = p.run('--pick', 'T-UNBLOCKME001', '--no');
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /refresh: .*bin\/backlog lint: .*lint-stdout-marker: backlog\/t-unblockme001\.md has no summary/, 'the step and its cause');
  assertFailedToast(p.toast(), 'lint-stdout-marker');
});

test('a gh that fails with its reason on stdout: REFRESH reports that reason, and the toast keeps it on one line', (t) => {
  // gh pr create carries a body of several lines; the toast still has to reach the cause.
  const p = project(t, { gh: `if [ "$1 $2" = "pr create" ]; then printf 'gh-stdout-marker:\\tno checks reported\\n'; exit 1; fi` });
  const r = p.run('--pick', 'T-UNBLOCKME001', '--yes');
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /refresh: .*gh pr create .*gh-stdout-marker:\s+no checks reported/s, 'the step and its cause');
  assertFailedToast(p.toast(), 'gh-stdout-marker');
});

test('a thrown failure writes a non-empty `failed: …` toast result', (t) => {
  const p = project(t);
  p.env.REFRESH_PROBE_FAIL = '1';
  const r = p.run('--pick', 'T-UNBLOCKME001', '--yes');
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /refresh: .*fixture agent probe failed/s);
  assertFailedToast(p.toast(), 'fixture agent probe failed');
});

test('a dropped row whose criterion check failed shows the check\'s output, on both check paths', (t) => {
  const p = project(t, { seed: (dir) => {
    // The streaming supervisor runs with and without a deadline.
    closable(dir, 'T-BOOMSYNC0001', { command: `${M} echo "boom-$m-sync-out"; echo "boom-$m-sync-err" >&2; exit 1` });
    closable(dir, 'T-BOOMBOUND001', { command: `${M} echo "boom-$m-bounded-out"; echo "boom-$m-bounded-err" >&2; exit 1`, timeout_s: 60 });
    closable(dir, 'T-QUIETFAIL001', { command: 'exit 3' });
  } });
  const r = p.run('--pick', 'T-BOOMSYNC0001,T-BOOMBOUND001,T-QUIETFAIL001,T-UNBLOCKME001', '--no');
  assert.equal(r.status, 0, r.stderr);
  for (const [id, path] of [['T-BOOMSYNC0001', 'sync'], ['T-BOOMBOUND001', 'bounded']]) {
    const block = droppedBlock(r.stderr, id);
    assert.match(block, /exited 1, expected 0/, 'the exit status stays');
    assert.ok(block.includes(`boom-marker-${path}-out`), `stdout with the dropped row: ${block}`);
    assert.ok(block.includes(`boom-marker-${path}-err`), `stderr with the dropped row: ${block}`);
  }
  assert.equal(droppedBlock(r.stderr, 'T-QUIETFAIL001'), '  dropped T-QUIETFAIL001: AC1: `exit 3` exited 3, expected 0', 'a silent check keeps its one line');
  // The rows are still dropped, never applied: only the unblock is committed.
  const worktree = r.stderr.match(/^worktree (.+) \(chore\/refresh-[\d-]+\)$/m)?.[1];
  assert.ok(worktree, r.stderr);
  assert.equal(p.git('-C', worktree, 'show', '--no-renames', '--name-status', '--format=', 'HEAD'), 'M\tbacklog/t-unblockme001.md');
  for (const id of ['t-boomsync0001', 't-boombound001', 't-quietfail001']) assert.match(readFileSync(join(worktree, 'backlog', `${id}.md`), 'utf8'), /^status: "IN_REVIEW"$/m);
});

test('failedCheck keeps a bounded tail of a noisy check, and reports a check whose background child holds its output', (t) => {
  const p = project(t);
  const noisy = `${M} i=0; while [ $i -lt 4000 ]; do echo "filler line $i 0123456789012345678901234567890123456789"; i=$((i+1)); done; echo "boom-$m-tail"; exit 1`;
  const rows = {
    sync: { id: 'T-NOISYSYNC001', acceptance_criteria: criterion({ command: noisy }) },
    bounded: { id: 'T-NOISYBOUND01', acceptance_criteria: criterion({ command: noisy, timeout_s: 120 }) },
    // The shell exits at once; its background child keeps the output open until the check's group is ended.
    lingering: { id: 'T-LINGERING001', acceptance_criteria: criterion({ command: `${M} sleep 600 & echo "boom-$m-lingering"; exit 1`, timeout_s: 120 }) },
    timedOut: { id: 'T-TIMEDOUT0001', acceptance_criteria: criterion({ command: `${M} echo "boom-$m-slow"; exec sleep 600`, timeout_s: 2 }) },
  };
  const r = p.script(`
    import { failedCheck } from ${JSON.stringify(REFRESH)};
    const rows = ${JSON.stringify(rows)}, out = {};
    for (const [name, row] of Object.entries(rows)) out[name] = await failedCheck(row, process.cwd());
    console.log(JSON.stringify(out));
  `);
  assert.equal(r.status, 0, r.stderr);
  const why = JSON.parse(r.stdout);
  for (const name of ['sync', 'bounded']) {
    assert.match(why[name], /^AC1: `.*` exited 1, expected 0/, name);
    assert.ok(why[name].includes('boom-marker-tail'), `${name} keeps the end of the output: ${why[name].slice(-300)}`);
    assert.equal(why[name].includes('filler line 0 '), false, `${name} drops the start of 180 KB of output`);
    assert.ok(why[name].length < noisy.length + 4096 + 200, `${name} is bounded: ${why[name].length} characters`);
  }
  assert.match(why.lingering, /exited 1, expected 0[^]*boom-marker-lingering/);
  assert.match(why.timedOut, /timed out after 2 s[^]*boom-marker-slow/);
});

test('a check without a timeout that prints more than 1 MiB is judged by its exit status', (t) => {
  const p = project(t);
  const noisy = `${JSON.stringify(process.execPath)} -e 'process.stdout.write("x".repeat(1.5 * 1024 * 1024) + "\\n")'`;
  const rows = {
    passing: { id: 'T-NOISYPASS001', acceptance_criteria: criterion({ command: `${noisy}; exit 0` }) },
    failing: { id: 'T-NOISYFAIL001', acceptance_criteria: criterion({ command: `${noisy}; ${M} echo "boom-$m-tail"; exit 1` }) },
  };
  const r = p.script(`
    import { failedCheck } from ${JSON.stringify(REFRESH)};
    const rows = ${JSON.stringify(rows)}, out = {};
    for (const [name, row] of Object.entries(rows)) out[name] = await failedCheck(row, process.cwd());
    console.log(JSON.stringify(out));
  `);
  assert.equal(r.status, 0, r.stderr);
  const why = JSON.parse(r.stdout);
  assert.equal(why.passing, null);
  assert.match(why.failing, /exited 1, expected 0/);
  assert.match(why.failing, /boom-marker-tail/);
  assert.doesNotMatch(why.failing, /ENOBUFS/);
  assert.ok(why.failing.length < rows.failing.acceptance_criteria[0].check.command.length + 4096 + 200);
});

test('a failed Agent View job gather keeps python\'s stderr; a clean one stays quiet', (t) => {
  const p = project(t);
  const python = join(p.bin, 'python3');
  writeFileSync(python, `#!/bin/sh\necho 'python-broke-marker: No module named glob' >&2\nexit 3\n`);
  chmodSync(python, 0o755);
  const failed = p.run('--summary');
  assert.equal(failed.status, 1, failed.stdout);
  assert.match(failed.stderr, /refresh: live backlog scan failed: .*python-broke-marker: No module named glob/s, 'the gather says why python failed');
  // A python that warns on stderr and succeeds: nothing of it reaches the operator.
  writeFileSync(python, `#!/bin/sh\necho 'python-warning-marker' >&2\nexit 0\n`);
  const clean = p.run('--summary');
  assert.equal(clean.status, 0, clean.stderr);
  assert.equal(clean.stderr.includes('python-warning-marker'), false, clean.stderr);
  assert.match(clean.stdout, /unblockable · 1/);
});
