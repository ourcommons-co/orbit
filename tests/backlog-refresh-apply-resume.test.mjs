// T-MVZSK9Q8E0YG, part D: a REFRESH (ops/backlog_refresh.mjs) that fails while applying, and the same-day rerun
// after it. The command runs on tests/backlog-refresh.test.mjs's kind of scratch project: a temporary git repository
// with a scratch origin, a pre-answered pick, a stand-in gh and a backlog CLI wrapper that can fail on request.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { once } from 'node:events';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { endPids } from './helpers/owned-processes.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OPS = join(ROOT, 'ops');
const ONE = 'T-CLOSEONE0001', TWO = 'T-CLOSETWO0001', UNBLOCK = 'T-UNBLOCKME001', FAILS = 'T-FAILSCHECK01';
const fileOf = (id) => `backlog/${id.toLowerCase()}.md`;
const archivedOf = (id) => `backlog/archive/${id.toLowerCase()}.md`;
const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A task file, as the built-in backlog writes one. */
function task(dir, id, f = {}) {
  const fm = { id, title: `Task ${id}`, status: 'TODO', owner: 'agent', stream: 'implement', depends_on: [], blocked_reason: null, created: '2026-10-06', ...f };
  const yaml = Object.entries(fm).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n');
  const sub = ['DONE', 'WONTFIX'].includes(fm.status) ? join(dir, 'archive') : dir;
  mkdirSync(sub, { recursive: true });
  writeFileSync(join(sub, `${id.toLowerCase()}.md`), `---\n${yaml}\n---\n\nWhy ${id} matters.\n`);
}
const criteria = (command) => [{ id: 'AC1', text: 'works', done: true, covers: ['regression-test', 'suite-green'], check: { command, expected_exit: 0 } }];

/** The shared observer a fixture's --fresh scan started under its temporary HOME, if one is recorded. */
function observerPid(home) {
  try { return JSON.parse(readFileSync(join(home, '.cache', 'orbit', 'backlog-state', 'owner', 'owner.json'), 'utf8')).pid; } catch { return null; }
}

function project(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-refresh-resume-')));
  const home = join(base, 'home');
  // The observer keeps writing its index under HOME: end it, and wait for that, before the folder goes.
  t.after(async () => {
    const pid = observerPid(home);
    if (Number.isInteger(pid) && pid > 0) await endPids([pid]);
    rmSync(base, { recursive: true, force: true, maxRetries: 3 });
  });
  mkdirSync(home);
  // Match the backlog CLI sandbox: caller run and session identities must not reach fixture children.
  const outside = Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !/^(CHAIN_|CLAUDE|CODEX_|OPS_CLAUDE|OPS_CODEX)/.test(k)));
  const env = { ...outside, HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1', CHAIN_RUNS_DIR: join(base, 'runs'), CHAIN_PROGRAMS_DIR: join(base, 'programs') };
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
  // The real backlog CLI, with two requests. REFRESH_FAIL_DONE=<id> fails `done <id>` after it has closed the task
  // and moved its file to archive/: the case a list of the rows whose command returned cannot see.
  // REFRESH_ARCHIVE_DONE=1 makes every `done` move the file there and answer the new path, as a CLI that archives
  // on close does, so the commit stages a removal and a new file.
  writeFileSync(join(main, 'bin', 'backlog'), [
    '#!/bin/sh',
    `cli() { ${JSON.stringify(process.execPath)} ${JSON.stringify(join(OPS, 'backlog_cli.mjs'))} "$@"; }`,
    `f=$(printf %s "$2" | tr 'A-Z' 'a-z')`,
    'if [ "$1" = done ] && [ -n "$REFRESH_ARCHIVE_DONE" ]; then',
    '  out=$(cli "$@") || exit',
    '  [ -f "backlog/archive/$f.md" ] || mv "backlog/$f.md" "backlog/archive/$f.md" || exit',
    '  printf \'%s\\n\' "$out" | sed "s#backlog/$f.md#backlog/archive/$f.md#g"',
    '  exit 0',
    'fi',
    'cli "$@"; rc=$?',
    'if [ "$1" = done ] && [ -n "$REFRESH_FAIL_DONE" ] && [ "$2" = "$REFRESH_FAIL_DONE" ]; then',
    '  [ -f "backlog/archive/$f.md" ] || mv "backlog/$f.md" "backlog/archive/$f.md"',
    "  echo 'fixture: done failed after writing the file' >&2; exit 9",
    'fi',
    'exit $rc',
    '',
  ].join('\n'));
  chmodSync(join(main, 'bin', 'backlog'), 0o755);
  const dir = join(main, 'backlog');
  task(dir, 'T-LANDED000001', { status: 'DONE' });
  task(dir, ONE, { status: 'IN_REVIEW', kind: 'bugfix', acceptance_criteria: criteria('true') });
  task(dir, TWO, { status: 'IN_REVIEW', kind: 'bugfix', acceptance_criteria: criteria('true') });
  task(dir, FAILS, { status: 'IN_REVIEW', kind: 'bugfix', acceptance_criteria: criteria('exit 3') });
  task(dir, UNBLOCK, { status: 'BLOCKED', blocked_reason: 'waits on T-LANDED000001', depends_on: ['T-LANDED000001'] });
  git('init', '-q', '-b', config.branches.base, main); hermeticGit(main);
  git('-C', main, 'add', '-A'); git('-C', main, 'commit', '-q', '-m', 'project');
  git('init', '-q', '--bare', '-b', config.branches.base, origin); hermeticGit(origin);
  git('-C', main, 'remote', 'add', 'origin', origin);
  git('-C', main, 'push', '-q', 'origin', config.branches.base);
  // a stand-in gh on PATH: records each call, answers pr create with a URL, fails the subcommand REFRESH_GH_FAIL names
  const bin = join(base, 'fake-bin'), calls = join(base, 'gh-calls');
  mkdirSync(bin);
  writeFileSync(join(bin, 'gh'), `#!/bin/sh\nprintf '%s\\n--end--\\n' "$*" >> ${JSON.stringify(calls)}\n` +
    `if [ -n "$REFRESH_GH_FAIL" ] && [ "$1 $2" = "$REFRESH_GH_FAIL" ]; then echo "fixture: gh $1 $2 failed" >&2; exit 1; fi\n` +
    `[ "$1 $2" = "pr create" ] && echo https://example.invalid/pr/7\nexit 0\n`);
  chmodSync(join(bin, 'gh'), 0o755);
  writeFileSync(join(bin, 'npm'), '#!/bin/sh\nmkdir -p node_modules\ncp package-lock.json node_modules/installed-lock\n');
  chmodSync(join(bin, 'npm'), 0o755);
  env.PATH = `${bin}:${env.PATH}`;
  // Keep the real worktree/task gather; replace only the machine-wide agent probe with one that reports no agent.
  env.OPS_TEST_STUBS = join(base, 'agent-probe.zsh');
  writeFileSync(env.OPS_TEST_STUBS, `_agent_holds() { return 0 }\n`);
  const wt = join(base, 'wt'), baseBranch = config.branches.base;
  const run = (...a) => spawnExited(process.execPath, [join(OPS, 'backlog_refresh.mjs'), '--root', wt, ...a], { cwd: main, env, encoding: 'utf8' });
  const dayBranch = () => git('-C', main, 'branch', '--list', '--format=%(refname:short)', 'chore/refresh-*');
  const dayWorktree = () => join(wt, dayBranch().replace(/\//g, '-'));
  const originHead = () => git('--git-dir', origin, 'rev-parse', baseBranch);
  /** One more commit on origin/<base>, made in the main checkout as a landed pull request leaves it. */
  const advanceOrigin = (name = 'landed.txt') => {
    writeFileSync(join(main, name), 'landed after the day worktree was cut\n');
    git('-C', main, 'add', name); git('-C', main, 'commit', '-q', '-m', `land ${name}`);
    git('-C', main, 'push', '-q', 'origin', baseBranch);
    return originHead();
  };
  return { base, env, git, main, origin, wt, run, calls, baseBranch, dayBranch, dayWorktree, originHead, advanceOrigin };
}

test('a throw while applying the second row rolls the first back, and the same-day rerun starts from fresh origin', async (t) => {
  const p = project(t);
  const before = readFileSync(join(p.main, fileOf(ONE)), 'utf8');
  p.env.REFRESH_FAIL_DONE = TWO;
  const failed = p.run('--pick', `${ONE},${TWO}`, '--no');
  delete p.env.REFRESH_FAIL_DONE;
  const wt = p.dayWorktree();

  await t.test('(a) the failure names the rows rolled back and the step that failed', () => {
    assert.equal(failed.status, 1, failed.stderr);
    assert.match(failed.stderr, new RegExp(`rolled back[^\\n]*${ONE}[^\\n]*${TWO}`), failed.stderr);
    assert.match(failed.stderr, new RegExp(`stopped at[^\\n]*bin/backlog done ${TWO}`), failed.stderr);
    assert.match(failed.stderr, new RegExp(`restored ${escaped(fileOf(ONE))}, ${escaped(fileOf(TWO))}; removed ${escaped(archivedOf(TWO))}`), failed.stderr);
    assert.match(failed.stderr, /fixture: done failed after writing the file/, 'the cause is kept');
    assert.match(failed.stderr, new RegExp(escaped(wt)), 'and where');
  });
  await t.test("(a) both rows' files are restored and the day's worktree is clean", () => {
    assert.equal(readFileSync(join(wt, fileOf(ONE)), 'utf8'), before, 'the first row, applied before the throw');
    assert.match(readFileSync(join(wt, fileOf(TWO)), 'utf8'), /^status: "IN_REVIEW"$/m, 'the row whose done wrote its file and then failed');
    assert.equal(existsSync(join(wt, archivedOf(TWO))), false, 'the file that failed run created is removed');
    assert.equal(existsSync(join(wt, 'backlog', 'archive', 't-landed000001.md')), true, 'a file the run did not write stays');
    assert.equal(p.git('-C', wt, 'status', '--porcelain'), '');
    assert.equal(p.git('-C', wt, 'rev-parse', 'HEAD'), p.originHead(), 'nothing committed');
    assert.equal(p.git('-C', wt, 'branch', '--show-current'), p.dayBranch(), 'the worktree and its branch stay');
  });

  const landed = p.advanceOrigin();
  const again = p.run('--pick', `${ONE},${TWO}`, '--no');
  await t.test('(b) the same-day rerun fetches and brings the reused worktree to the new origin/<base>', () => {
    assert.equal(again.status, 0, again.stderr);
    assert.match(again.stderr, new RegExp(`fetching origin/${p.baseBranch}`));
    assert.equal(p.git('-C', wt, 'rev-parse', 'HEAD~1'), landed, "the day's one commit sits on the advanced origin/<base>");
    assert.equal(existsSync(join(wt, 'landed.txt')), true, 'the checks ran on a tree that has what landed since');
  });
  await t.test('(b) no row reads "no longer closable" because of leftovers: both are applied', () => {
    assert.doesNotMatch(again.stderr, /no longer closable/);
    assert.deepEqual(p.git('-C', wt, 'show', '--no-renames', '--name-status', '--format=', 'HEAD').split('\n').sort(), [`M\t${fileOf(ONE)}`, `M\t${fileOf(TWO)}`]);
    assert.equal(p.git('-C', wt, 'status', '--porcelain'), '');
  });
});

test('a failed commit, after the task files are staged, is rolled back too: nothing stays staged', (t) => {
  const p = project(t);
  const hook = join(p.main, '.git', 'hooks', 'pre-commit');
  mkdirSync(join(p.main, '.git', 'hooks'), { recursive: true });
  writeFileSync(hook, "#!/bin/sh\necho 'fixture: the pre-commit hook refuses' >&2\nexit 1\n");
  chmodSync(hook, 0o755);
  // The close moves its file to archive/, so what is staged is a rename beside an edit in place.
  p.env.REFRESH_ARCHIVE_DONE = '1';
  const r = p.run('--pick', `${ONE},${UNBLOCK}`, '--no');
  assert.equal(r.status, 1, r.stderr);
  const wt = p.dayWorktree();
  assert.match(r.stderr, new RegExp(`rolled back[^\\n]*${ONE}[^\\n]*${UNBLOCK}`), r.stderr);
  assert.match(r.stderr, /stopped at[^\n]*git commit/, r.stderr);
  assert.match(r.stderr, /fixture: the pre-commit hook refuses/);
  assert.equal(p.git('-C', wt, 'status', '--porcelain'), '', 'neither staged nor changed');
  assert.match(readFileSync(join(wt, fileOf(ONE)), 'utf8'), /^status: "IN_REVIEW"$/m, 'back where it was, as it was');
  assert.equal(existsSync(join(wt, archivedOf(ONE))), false, 'and its archived copy is gone');
  assert.match(readFileSync(join(wt, fileOf(UNBLOCK)), 'utf8'), /^status: "BLOCKED"$/m);
  assert.equal(p.git('-C', wt, 'rev-parse', 'HEAD'), p.originHead());
});

test("(c) a day branch that carries an unlanded commit is not reused: the refusal names the commit", async (t) => {
  const p = project(t);
  const first = p.run('--pick', ONE, '--no');
  assert.equal(first.status, 0, first.stderr);
  const wt = p.dayWorktree(), branch = p.dayBranch();
  const commit = p.git('-C', wt, 'rev-parse', 'HEAD');
  const short = p.git('-C', wt, 'rev-parse', '--short', 'HEAD');
  assert.notEqual(commit, p.originHead(), 'the first run stopped at its commit');
  const names = new RegExp(`${escaped(branch)} has a commit that is not on origin/${p.baseBranch}: ${short} Refresh the backlog: close ${ONE}`);

  await t.test('with its worktree in place', () => {
    const again = p.run('--pick', TWO, '--no');
    assert.equal(again.status, 1, again.stderr);
    assert.match(again.stderr, names, again.stderr);
    assert.match(again.stderr, /land it[^\n]*or discard it/i, 'and what the operator can do');
    assert.equal(p.git('-C', wt, 'rev-parse', 'HEAD'), commit, 'the branch is where the first run left it');
    assert.match(readFileSync(join(wt, fileOf(TWO)), 'utf8'), /^status: "IN_REVIEW"$/m, 'nothing applied on top');
    assert.equal(p.git('-C', wt, 'status', '--porcelain'), '');
  });
  await t.test('with its worktree removed: the branch is not checked out again', () => {
    p.git('-C', p.main, 'worktree', 'remove', wt);
    const again = p.run('--pick', TWO, '--no');
    assert.equal(again.status, 1, again.stderr);
    assert.match(again.stderr, names, again.stderr);
    assert.equal(existsSync(wt), false, 'a refused reuse creates nothing');
    assert.equal(p.git('-C', p.main, 'rev-parse', branch), commit);
  });
});

test('a dirty day worktree is not reused: the refusal names the files and leaves them alone', async (t) => {
  const p = project(t);
  // A first run whose only pick fails its check: the day's worktree is cut and nothing is committed.
  const first = p.run('--pick', FAILS, '--no');
  assert.equal(first.status, 0, first.stderr);
  const wt = p.dayWorktree(), cut = p.git('-C', wt, 'rev-parse', 'HEAD');
  const edited = `${readFileSync(join(wt, fileOf(ONE)), 'utf8')}\nA note someone left here.\n`;
  writeFileSync(join(wt, fileOf(ONE)), edited);
  writeFileSync(join(wt, 'stray.txt'), 'not REFRESH\'s file\n');
  const landed = p.advanceOrigin();

  await t.test('refused, naming both files', () => {
    const again = p.run('--pick', TWO, '--no');
    assert.equal(again.status, 1, again.stderr);
    assert.match(again.stderr, /has uncommitted changes/, again.stderr);
    assert.match(again.stderr, new RegExp(escaped(fileOf(ONE))), again.stderr);
    assert.match(again.stderr, /stray\.txt/, again.stderr);
    assert.match(again.stderr, new RegExp(escaped(wt)), 'and the worktree they are in');
    assert.equal(readFileSync(join(wt, fileOf(ONE)), 'utf8'), edited, 'the edit is kept');
    assert.equal(existsSync(join(wt, 'stray.txt')), true, 'the untracked file is kept');
    assert.equal(p.git('-C', wt, 'rev-parse', 'HEAD'), cut, 'the branch did not move under them');
    assert.match(readFileSync(join(wt, fileOf(TWO)), 'utf8'), /^status: "IN_REVIEW"$/m, 'nothing applied');
  });
  await t.test('once clean, a day branch whose worktree was removed is checked out again at the new origin/<base>', () => {
    rmSync(join(wt, 'stray.txt'));
    p.git('-C', wt, 'checkout', '-q', '--', fileOf(ONE));
    p.git('-C', p.main, 'worktree', 'remove', wt);
    const again = p.run('--pick', TWO, '--no');
    assert.equal(again.status, 0, again.stderr);
    assert.equal(p.git('-C', wt, 'rev-parse', 'HEAD~1'), landed);
    assert.equal(p.git('-C', wt, 'show', '--no-renames', '--name-status', '--format=', 'HEAD'), `M\t${fileOf(TWO)}`);
  });
});

test('a failure after the commit rolls nothing back: it names the branch, the commit and what is left to do', async (t) => {
  await t.test('the pull request checks fail', (t) => {
    const p = project(t);
    p.env.REFRESH_GH_FAIL = 'pr checks';
    const r = p.run('--pick', UNBLOCK, '--yes');
    assert.equal(r.status, 1, r.stderr);
    const wt = p.dayWorktree(), branch = p.dayBranch();
    const short = p.git('-C', wt, 'rev-parse', '--short', 'HEAD');
    assert.equal(p.git('-C', wt, 'rev-parse', 'HEAD~1'), p.originHead(), 'the commit stays on the branch');
    assert.match(readFileSync(join(wt, fileOf(UNBLOCK)), 'utf8'), /^status: TODO$/m, 'and its change with it');
    assert.equal(p.git('-C', wt, 'status', '--porcelain'), '');
    assert.equal(p.git('--git-dir', p.origin, 'rev-parse', branch), p.git('-C', wt, 'rev-parse', 'HEAD'), 'pushed before the failure');
    assert.match(r.stderr, /fixture: gh pr checks failed/, 'the cause is kept');
    assert.match(r.stderr, new RegExp(`${short}[^\\n]*${escaped(branch)}`), r.stderr);
    assert.match(r.stderr, /nothing (was )?rolled back/i, r.stderr);
    assert.match(r.stderr, /https:\/\/example\.invalid\/pr\/7/, 'the pull request that exists');
    assert.match(r.stderr, /left to do:[^\n]*merge/i, r.stderr);
    assert.doesNotMatch(readFileSync(p.calls, 'utf8'), /^pr merge/m, 'no merge after failed checks');
  });
  await t.test('the push fails', (t) => {
    const p = project(t);
    p.git('-C', p.main, 'config', 'remote.origin.pushurl', join(p.base, 'no-such-remote.git'));
    const r = p.run('--pick', UNBLOCK, '--yes');
    assert.equal(r.status, 1, r.stderr);
    const wt = p.dayWorktree(), branch = p.dayBranch();
    const short = p.git('-C', wt, 'rev-parse', '--short', 'HEAD');
    assert.equal(p.git('-C', wt, 'rev-parse', 'HEAD~1'), p.originHead(), 'the commit stays on the branch');
    assert.equal(p.git('-C', wt, 'status', '--porcelain'), '');
    assert.match(r.stderr, new RegExp(`${short}[^\\n]*${escaped(branch)}`), r.stderr);
    assert.match(r.stderr, /nothing (was )?rolled back/i, r.stderr);
    assert.match(r.stderr, /left to do:[^\n]*push/i, r.stderr);
    assert.equal(existsSync(p.calls), false, 'no pull request without a push');
    assert.equal(p.git('--git-dir', p.origin, 'branch', '--list', 'chore/refresh-*'), '');
  });
});


// Poll an observable event, with a deadline only to report a failed fixture (never to trigger a signal).
async function until(predicate, detail) {
  const deadline = Date.now() + 20_000;
  while (!predicate()) {
    assert.ok(Date.now() < deadline, detail);
    await delay(20);
  }
}

test('an interrupted apply puts its task files back', async (t) => {
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) await t.test(signal, async (t) => {
    let child, ended;
    // Register before the project teardown so a failed gate cannot leave a child using a removed folder.
    t.after(async () => { if (child && child.exitCode === null && child.signalCode === null) { child.kill('SIGKILL'); await ended; } });
    const p = project(t), gate = join(p.base, 'gate');
    const checks = criteria(`attempts=0; deadline=600; while [ ! -f '${gate}' ]; do [ "$attempts" -lt "$deadline" ] || exit 1; attempts=$((attempts + 1)); sleep 0.05; done`);
    checks[0].check.timeout_s = 30;
    task(join(p.main, 'backlog'), TWO, { status: 'IN_REVIEW', kind: 'bugfix', acceptance_criteria: checks });
    p.git('-C', p.main, 'add', fileOf(TWO));
    p.git('-C', p.main, 'commit', '-q', '-m', 'bounded second check');
    p.git('-C', p.main, 'push', '-q', 'origin', p.baseBranch);
    const before = p.git('-C', p.main, 'ls-tree', 'HEAD', 'backlog');
    child = spawn(process.execPath, [join(OPS, 'backlog_refresh.mjs'), '--root', p.wt, '--pick', `${ONE},${TWO}`, '--no'], { cwd: p.main, env: p.env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    child.stdout.resume();
    child.stderr.on('data', (b) => { stderr += b; });
    ended = once(child, 'exit');
    // Locate the new worktree by the phase message, then wait until row one changed AND check two started.
    await until(() => /worktree (.+) \(chore\/refresh-/.test(stderr), stderr);
    const wt = stderr.match(/worktree (.+) \(chore\/refresh-/)[1];
    await until(() => readFileSync(join(wt, fileOf(ONE)), 'utf8') !== readFileSync(join(p.main, fileOf(ONE)), 'utf8') && stderr.includes(`${TWO} AC1:`), 'first mutation and second check');
    child.kill(signal);
    const [status, endedBy] = await ended;
    assert.equal(endedBy, null, stderr);
    assert.equal(status, { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 }[signal], stderr);
    assert.match(stderr, /rolled back/, stderr);
    assert.equal(p.git('-C', wt, 'status', '--porcelain'), '', stderr);
    assert.equal(p.git('-C', wt, 'ls-tree', 'HEAD', 'backlog'), before);
    assert.equal(readFileSync(join(wt, fileOf(ONE)), 'utf8'), readFileSync(join(p.main, fileOf(ONE)), 'utf8'));
    assert.equal(readFileSync(join(wt, fileOf(TWO)), 'utf8'), readFileSync(join(p.main, fileOf(TWO)), 'utf8'));
    writeFileSync(gate, 'go');
    const again = p.run('--pick', `${ONE},${TWO}`, '--no');
    assert.equal(again.status, 0, again.stderr);
    assert.match(readFileSync(join(wt, fileOf(ONE)), 'utf8'), /^status: DONE$/m);
    assert.match(readFileSync(join(wt, fileOf(TWO)), 'utf8'), /^status: DONE$/m);
  });
});

test('a day worktree whose folder is gone is named with its fix', (t) => {
  const p = project(t);
  assert.equal(p.run('--pick', FAILS, '--no').status, 0);
  const wt = p.dayWorktree(), head = p.originHead();
  rmSync(wt, { recursive: true, force: true });
  // The live gather already diagnoses this upstream; pin the shared cutter used by /unblock as well.
  const cutter = spawnExited(process.execPath, ['--input-type=module', '-e', `
    import { cutDayWorktree } from ${JSON.stringify(join(OPS, 'unblock.mjs'))};
    cutDayWorktree(${JSON.stringify({ main: p.main, root: p.wt, base: p.baseBranch, branch: p.dayBranch(), freshen: true })});
  `], { cwd: p.main, env: p.env, encoding: 'utf8' });
  assert.equal(cutter.status, 1, cutter.stderr);
  assert.match(cutter.stderr, new RegExp(escaped(wt)));
  assert.match(cutter.stderr, /git worktree prune/);
  const again = p.run('--pick', TWO, '--no');
  assert.equal(again.status, 1, again.stderr);
  assert.match(again.stderr, new RegExp(escaped(wt)));
  assert.match(again.stderr, /git worktree prune/);
  assert.equal(existsSync(wt), false);
  assert.equal(p.git('-C', p.main, 'rev-parse', p.dayBranch()), head);
  assert.equal(p.git('-C', p.main, 'status', '--porcelain'), '');
});

test('a locked day worktree whose folder is gone names the unlock', (t) => {
  const p = project(t);
  assert.equal(p.run('--pick', FAILS, '--no').status, 0);
  const wt = p.dayWorktree(), head = p.originHead();
  p.git('-C', p.main, 'worktree', 'lock', '--reason', 'keep registration', wt);
  rmSync(wt, { recursive: true, force: true });
  // The live gather already diagnoses this upstream; pin the shared cutter used by /unblock as well.
  const cutter = spawnExited(process.execPath, ['--input-type=module', '-e', `
    import { cutDayWorktree } from ${JSON.stringify(join(OPS, 'unblock.mjs'))};
    cutDayWorktree(${JSON.stringify({ main: p.main, root: p.wt, base: p.baseBranch, branch: p.dayBranch(), freshen: true })});
  `], { cwd: p.main, env: p.env, encoding: 'utf8' });
  assert.equal(cutter.status, 1, cutter.stderr);
  assert.match(cutter.stderr, new RegExp(escaped(wt)));
  assert.match(cutter.stderr, new RegExp(`git worktree unlock ${escaped(wt)}[^\\n]*git worktree prune`));
  const again = p.run('--pick', TWO, '--no');
  assert.equal(again.status, 1, again.stderr);
  assert.match(again.stderr, new RegExp(escaped(wt)));
  assert.match(again.stderr, new RegExp(`git worktree unlock ${escaped(wt)}[^\\n]*git worktree prune`));
  p.git('-C', p.main, 'worktree', 'unlock', wt);
  const unlocked = p.run('--pick', TWO, '--no');
  assert.equal(unlocked.status, 1, unlocked.stderr);
  assert.match(unlocked.stderr, /git worktree prune/);
  assert.doesNotMatch(unlocked.stderr, /git worktree unlock/);
  assert.equal(existsSync(wt), false);
  assert.equal(p.git('-C', p.main, 'rev-parse', p.dayBranch()), head);
  assert.equal(p.git('-C', p.main, 'status', '--porcelain'), '');
});

test('a reused day worktree reinstalls when the lockfile moved', (t) => {
  const p = project(t);
  writeFileSync(join(p.main, 'package-lock.json'), 'old lock\n');
  writeFileSync(join(p.main, '.gitignore'), 'node_modules/\n');
  p.git('-C', p.main, 'add', 'package-lock.json', '.gitignore');
  p.git('-C', p.main, 'commit', '-q', '-m', 'initial lock');
  p.git('-C', p.main, 'push', '-q', 'origin', p.baseBranch);
  assert.equal(p.run('--pick', FAILS, '--no').status, 0);
  const wt = p.dayWorktree();
  mkdirSync(join(wt, 'node_modules'), { recursive: true });
  writeFileSync(join(wt, 'node_modules', 'installed-lock'), 'old lock\n');
  p.advanceOrigin('package-lock.json');
  task(join(p.main, 'backlog'), ONE, { status: 'IN_REVIEW', kind: 'bugfix', acceptance_criteria: criteria('cmp package-lock.json node_modules/installed-lock') });
  p.git('-C', p.main, 'add', fileOf(ONE));
  p.git('-C', p.main, 'commit', '-q', '-m', 'check installed lock');
  p.git('-C', p.main, 'push', '-q', 'origin', p.baseBranch);
  const again = p.run('--pick', ONE, '--no');
  assert.equal(again.status, 0, again.stderr);
  assert.match(readFileSync(join(wt, fileOf(ONE)), 'utf8'), /^status: DONE$/m, again.stderr);
  assert.equal(readFileSync(join(wt, 'node_modules', 'installed-lock'), 'utf8'), readFileSync(join(wt, 'package-lock.json'), 'utf8'));
});

test('the hint after a failed landing names the lander where landing.authority is lander', (t) => {
  const p = project(t), file = join(p.main, '.orbit', 'config.json');
  const config = JSON.parse(readFileSync(file, 'utf8'));
  config.landing = { authority: 'lander' };
  writeFileSync(file, JSON.stringify(config));
  p.git('-C', p.main, 'add', '.orbit/config.json');
  p.git('-C', p.main, 'commit', '-q', '-m', 'lander authority');
  p.git('-C', p.main, 'push', '-q', 'origin', p.baseBranch);
  p.env.REFRESH_GH_FAIL = 'pr checks';
  const r = p.run('--pick', UNBLOCK, '--yes');
  assert.equal(r.status, 1, r.stderr);
  const hint = r.stderr.match(/left to do:[^\n]*/i)?.[0];
  assert.ok(hint, r.stderr);
  assert.match(hint, /lander/);
  assert.doesNotMatch(hint, /gh pr merge/);
});
