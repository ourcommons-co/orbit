// A worktree with a detached HEAD (an agent mid-rebase or mid-bisect) holds its tasks as one on a branch does.
// The gather behind REFRESH and BACKLOG, _backlog_live_records (ops/backlog.zsh), has two paths:
//   shared path   the built-in backlog: `backlog_state.mjs associations` prints one WT row per worktree,
//                 `WT<TAB>path<TAB>branch<TAB>ids`, and a detached worktree's branch field is empty. The gather
//                 read each row with a tab IFS, which folds the two tabs around an empty field into one: the ids
//                 moved into the branch field and their holds were lost (T-MVZSK9Q8E0YG, part B).
//   direct path   any other backlog: `git worktree list --porcelain`, read by an awk that printed only worktrees
//                 with a `branch refs/heads/` line, so a detached worktree was never emitted at all.
// Both run here as REFRESH runs them (scanLive's own zsh line), with the machine-wide probes replaced by records
// the test controls; the hold is then judged by REFRESH's piles and BACKLOG's in-flight tag.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { piles } from '../ops/backlog_refresh.mjs';
import { inFlightTag, parseLive } from '../ops/backlog_view.mjs';
import { adoptFixture } from './helpers/ops-fixture.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { BacklogIndex } from '../lib/backlog-index.mjs';

const TASK_DIR = 'docs/backlog';   // adoptFixture's backlog.dir
const OPS = join(fileURLToPath(new URL('..', import.meta.url)), 'ops');
const NO_ZSH = spawnExited('sh',['-c', 'command -v zsh']).status === 0 ? false : 'zsh is not installed here; the gather is a zsh function';

// The gather's own probes, replaced: the associations step answers the rows a case gives it (and fails a case that
// gave none, so the direct path cannot pass by reading the shared one), the Agent View jobs and the agent holds
// are the case's records. Sourced as agents.zsh's last step (OPS_TEST_STUBS).
const STUBS = `node() {
  if [[ $1 == */backlog_state.mjs && $2 == associations ]]; then
    [[ -n \${FIXTURE_ASSOCIATIONS+set} ]] || { print -u2 'associations: this case gave no rows'; return 1; }
    print -rn -- "$FIXTURE_ASSOCIATIONS"; return 0
  fi
  command node "$@"
}
_agent_jobs() { print -rn -- "$FIXTURE_JOBS"; }
_agent_holds() { print -rn -- "$FIXTURE_HOLDS"; }
`;
// REFRESH's scan line (ops/backlog_refresh.mjs scanLive), plus the one fact a case sets: which backlog it is.
const GATHER = 'source "$1/agents.zsh" || exit; trap \'rm -rf -- "$_OPS_PR_CACHE"\' EXIT; _orbit_load "$2" || exit; ORBIT_BACKLOG_BUILTIN=$3; _backlog_live_records';

/** A project with a scratch origin and a temporary HOME; gather(builtin, records) runs the gather in it. */
function project(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-detached-holds-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'main'), home = join(base, 'home'), origin = join(base, 'origin.git'), scratch = join(base, 'tmp');
  for (const d of [join(main, 'scripts'), home, scratch]) mkdirSync(d, { recursive: true });
  const env = hermeticEnv({ HOME: home, TMPDIR: scratch, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1',
    OPS_TEST_STUBS: join(base, 'stubs.zsh') });
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Detached Test\n\temail = detached@example.invalid\n[commit]\n\tgpgsign = false\n');
  writeFileSync(env.OPS_TEST_STUBS, STUBS);
  const config = adoptFixture(main, { chain: false, adapter: false, extra: { commands: {} } });
  writeFileSync(join(main, config.backlog.cli), '#!/bin/sh\necho \'{"ok":true,"data":[]}\'\n');
  chmodSync(join(main, config.backlog.cli), 0o755);
  const git = (...a) => { const r = spawnExited('git', a, { env, encoding: 'utf8' }); assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };
  const base_ = config.branches.base;
  git('init', '-q', '-b', base_, main); hermeticGit(main, { env });
  git('-C', main, 'add', '-A'); git('-C', main, 'commit', '-q', '-m', 'project');
  git('init', '-q', '--bare', '-b', base_, origin); hermeticGit(origin, { env });
  git('-C', main, 'remote', 'add', 'origin', origin);
  git('-C', main, 'push', '-q', 'origin', base_);
  git('-C', main, 'fetch', '-q', 'origin');
  const gather = (builtin, { associations, jobs = '', holds = '' } = {}) => {
    const r = spawnExited('zsh', ['-f', '-c', GATHER, 'detached-holds', OPS, main, builtin], { cwd: main, encoding: 'utf8', timeout: 60_000,
      env: { ...env, FIXTURE_ASSOCIATIONS: associations, FIXTURE_JOBS: jobs, FIXTURE_HOLDS: holds } });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  return { base, main, git, gather, env, branch: base_ };
}

function rebaseProject(t, { backend = 'merge', detached = false } = {}) {
  const p = project(t), wt = join(p.base, 'wt', 'rebasing');
  writeFileSync(join(p.main, 'conflict'), 'base\n');
  p.git('-C', p.main, 'add', 'conflict');
  p.git('-C', p.main, 'commit', '-qm', 'common ancestor');
  p.git('-C', p.main, 'worktree', 'add', '-qb', 'fix/t-rebasebranch-work', wt);
  writeFileSync(join(wt, 'conflict'), 'topic\n');
  p.git('-C', wt, 'add', 'conflict');
  p.git('-C', wt, 'commit', '-qm', 'fix T-REBASECOMMIT');
  if (detached) p.git('-C', wt, 'checkout', '-q', '--detach');
  writeFileSync(join(p.main, 'conflict'), 'upstream\n');
  p.git('-C', p.main, 'add', 'conflict');
  p.git('-C', p.main, 'commit', '-qm', 'upstream change');
  p.git('-C', p.main, 'push', '-q', 'origin', p.branch);
  const common = p.git('-C', p.main, 'rev-parse', '--absolute-git-dir');
  // A real descriptor carries the project's backlog config (lib/backlog-state.mjs descriptor): its folder decides
  // which commits change only task files.
  const desc = { common, base: `origin/${p.branch}`, config: { dir: TASK_DIR, cli: 'scripts/backlog.sh' } };
  const read = async (builtin, index = new BacklogIndex(null), holds = '') => {
    if (builtin === '0') return p.gather(builtin, { holds });
    const value = await index.freshAssociations(desc);
    const associations = [
      ...value.worktrees.filter(w => w.path !== p.main).map(w => ['WT', w.path, w.branch, w.tasks.join(' ')].join('\t')),
      ...value.branches.map(b => `BR\t${b}`),
    ].join('\n');
    return p.gather(builtin, { associations, holds });
  };
  const start = () => {
    const r = spawnExited('git', ['-C', wt, 'rebase', `--${backend}`, desc.base], { env: p.env, encoding: 'utf8' });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(p.git('-C', wt, 'diff', '--name-only', '--diff-filter=U'), /conflict/);
    assert.equal(p.git('-C', wt, 'branch', '--show-current'), '');
    assert.equal(p.git('-C', wt, 'log', '--format=%s', `${desc.base}..HEAD`), '');
  };
  return { ...p, wt, desc, read, start };
}

test('a worktree in the middle of a rebase keeps its task hold', { skip: NO_ZSH }, async t => {
  for (const builtin of ['0', '1']) for (const backend of ['merge', 'apply']) for (const detached of [false, true]) {
    await t.test(`${builtin === '1' ? 'shared' : 'direct'}: ${backend}, ${detached ? 'detached' : 'branch'}`, async t => {
      const p = rebaseProject(t, { backend, detached }), index = new BacklogIndex(null);
      const expected = detached ? ['T-REBASECOMMIT'] : ['T-REBASEBRANCH', 'T-REBASECOMMIT'];
      const before = wtFields(await p.read(builtin, index))[p.wt];
      p.start();
      for (const holds of ['', agentIn(p.wt)]) {
        const records = await p.read(builtin, index, holds), live = parseLive(records);
        assert.deepEqual(wtFields(records)[p.wt], ['', expected.join(' ')], 'the rebasing WT keeps both sources of task ids');
        const sorted = piles(ledgerOf(...expected, 'T-FREE00000001'), live);
        assert.deepEqual(ids(sorted.closable), ['T-FREE00000001']);
        assert.deepEqual(ids(sorted.kept), expected);
        for (const id of expected) {
          assert.equal(inFlightTag(id, live).worktree, p.wt);
          if (holds) assert.equal(inFlightTag(id, live).kind, 'agent');
        }
      }
      p.git('-C', p.wt, 'rebase', '--abort');
      assert.deepEqual(wtFields(await p.read(builtin, index))[p.wt], before);
    });
  }
});

test('rebase associations change with metadata alone, survive restart, and retain their cache through prune', { skip: NO_ZSH }, async t => {
  const { DatabaseSync } = await import('node:sqlite');
  const p = rebaseProject(t), db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  let index = new BacklogIndex(db);
  p.start();
  const folder = join(p.git('-C', p.wt, 'rev-parse', '--absolute-git-dir'), 'rebase-merge'), hidden = join(p.base, 'paused-rebase');
  const name = readFileSync(join(folder, 'head-name'), 'utf8'), tip = readFileSync(join(folder, 'orig-head'), 'utf8');
  const desc = { ...p.desc, main: p.main };
  const tasks = async () => (await index.freshAssociations(p.desc)).worktrees.find(w => w.path === p.wt).tasks;
  // Removing only the metadata leaves the porcelain HEAD, branch and path unchanged.
  renameSync(folder, hidden);
  const before = await index.reconcile(desc);
  assert.deepEqual(before.worktrees.find(w => w.path === p.wt).tasks, []);
  index = new BacklogIndex(db);
  renameSync(hidden, folder);
  assert.deepEqual(await tasks(), ['T-REBASEBRANCH', 'T-REBASECOMMIT']);
  writeFileSync(join(folder, 'head-name'), 'refs/heads/fix/t-otherbranch1-work\n');
  assert.deepEqual(await tasks(), ['T-OTHERBRANCH1', 'T-REBASECOMMIT'], 'branch alone invalidates the cache');
  writeFileSync(join(folder, 'orig-head'), p.git('-C', p.main, 'rev-parse', p.desc.base) + '\n');
  assert.deepEqual(await tasks(), ['T-OTHERBRANCH1'], 'original tip alone invalidates the cache');
  writeFileSync(join(folder, 'head-name'), name);
  writeFileSync(join(folder, 'orig-head'), tip);
  await index.reconcile(desc);
  index = new BacklogIndex(db);
  index.prune();
  const command = index.command.bind(index);
  let logs = 0;
  index.command = async (...args) => { if (args[1][0] === 'log') logs++; return command(...args); };
  assert.deepEqual(await tasks(), ['T-REBASEBRANCH', 'T-REBASECOMMIT']);
  assert.equal(logs, 0, 'constructor and prune retain the same rebase cache key');
  renameSync(folder, hidden);
  assert.deepEqual(await tasks(), [], 'a stored rebase association is not reused after its metadata disappears');
  renameSync(hidden, folder);
  p.git('-C', p.wt, 'rebase', '--abort');
});

test('unreadable rebase original history refuses both readers even after caching', { skip: NO_ZSH }, async t => {
  for (const backend of ['merge', 'apply']) await t.test(backend, async t => {
    const p = rebaseProject(t, { backend }), index = new BacklogIndex(null);
    p.start();
    await p.read('1', index);
    const original = join(p.git('-C', p.wt, 'rev-parse', '--absolute-git-dir'), `rebase-${backend}`, 'orig-head');
    for (const value of ['not-a-valid-original-tip\n', '', null]) {
      if (value === null) rmSync(original); else writeFileSync(original, value);
      await assert.rejects(index.freshAssociations(p.desc), e => e.message.includes(p.wt) && /cannot read Git state/.test(e.message));
      const r = spawnExited('zsh', ['-f', '-c', GATHER, 'failed-rebase-log', OPS, p.main, '0'], {
        cwd: p.main, env: p.env, encoding: 'utf8', timeout: 60_000,
      });
      assert.notEqual(r.status, 0, r.stderr);
      assert.match(r.stderr, /not-a-valid-original-tip|empty rebase original tip|orig-head/);
      assert.equal(wtFields(r.stdout)[p.wt], undefined, 'no empty WT record on failure');
    }
  });
});

test('rebase-apply without head-name is git am and adds no ids', { skip: NO_ZSH }, async t => {
  const p = rebaseProject(t), index = new BacklogIndex(null);
  const before = await p.read('1', index);
  const folder = join(p.git('-C', p.wt, 'rev-parse', '--absolute-git-dir'), 'rebase-apply');
  mkdirSync(folder);
  writeFileSync(join(folder, 'orig-head'), 'unreadable-git-am-tip\n');
  assert.deepEqual(wtFields(await p.read('1', index)), wtFields(before));
  assert.deepEqual(wtFields(await p.read('0')), wtFields(before));
});

/** The gather's WT records, by worktree path: [branch field, task ids field], exactly as printed. */
const wtFields = (records) => Object.fromEntries(records.split('\n').map((l) => l.split('\t')).filter((f) => f[0] === 'WT').map((f) => [f[1], f.slice(2)]));
/** An IN_REVIEW row with every criterion done: closable by REFRESH unless something holds it. */
const closable = (id) => ({ id, title: `Task ${id}`, status: 'IN_REVIEW', owner: 'agent', stream: 'implement', depends_on: [], blocked_reason: null,
  summary: 'Why it matters.', acceptance_criteria: [{ id: 'AC1', text: 'works', done: true, check: { command: 'true', expected_exit: 0 } }] });
const ledgerOf = (...ids) => ({ rows: ids.map(closable), actionable: [], blockers: [], unblockers: [] });
const ids = (rows) => rows.map((r) => r.id);
/** A live agent whose own folder is the worktree: agent_holds.mjs's AGENT and HOLD records. */
const agentIn = (wt) => [`AGENT\tcodex:77\tcodex\t77\t\tfg\tworking\t1\t${wt}\tfix`, `HOLD\t${wt}\tcodex:77\tfolder\t1`].join('\n');
const job = (wt, id) => `${wt.replace(/[^A-Za-z0-9]/g, '-')}\t${id}\tAgent View job\tworking`;

test('shared path: a detached worktree with one task id keeps the id in its WT record, and the hold binds', { skip: NO_ZSH }, (t) => {
  const p = project(t);
  const wt = join(p.base, 'wt', 'mid-rebase');
  const records = p.gather('1', { associations: `WT\t${wt}\t\tT-DETACHED0001\nBR\tfix/rebased-work`, holds: agentIn(wt) });
  assert.deepEqual(wtFields(records), { [wt]: ['', 'T-DETACHED0001'] }, 'the empty branch field stays empty; the id stays in the fourth field');
  const live = parseLive(records);
  assert.deepEqual(live.worktrees, [{ path: wt, branch: '', tasks: ['T-DETACHED0001'] }]);
  assert.deepEqual(live.branches, ['fix/rebased-work']);
  // REFRESH: kept, never closable, and named for the agent in the detached worktree
  const sorted = piles(ledgerOf('T-DETACHED0001', 'T-FREE00000001'), live);
  assert.deepEqual(ids(sorted.closable), ['T-FREE00000001']);
  assert.deepEqual(ids(sorted.kept), ['T-DETACHED0001']);
  assert.match(sorted.kept[0].reasons.join('; '), /held by agent.*Codex.*77/);
  // BACKLOG: the same tag, so the row reads in flight and its dispatch is refused
  assert.equal(inFlightTag('T-DETACHED0001', live).kind, 'agent');
  assert.equal(inFlightTag('T-DETACHED0001', live).worktree, wt);
});

test('shared path: a detached worktree with several task ids holds each of them, with and without an agent', { skip: NO_ZSH }, (t) => {
  const p = project(t);
  const wt = join(p.base, 'wt', 'mid-rebase'), onBranch = join(p.base, 'wt', 'on-branch'), idle = join(p.base, 'wt', 'bisect');
  const associations = [
    `WT\t${wt}\t\tT-DETACHED0002 T-DETACHED0003`,
    `WT\t${onBranch}\tfeat/t-onbranch0001-fix\tT-ONBRANCH0001`,   // a worktree on a branch: unchanged by the fix
    `WT\t${idle}\t\t`,                                           // detached and carrying nothing: two empty fields
    'BR\tfeat/t-onbranch0001-fix',
  ].join('\n');
  const ledger = ledgerOf('T-DETACHED0002', 'T-DETACHED0003', 'T-ONBRANCH0001', 'T-FREE00000001');

  // no agent anywhere: the worktree itself holds its tasks
  const alone = p.gather('1', { associations });
  const held = piles(ledger, parseLive(alone));
  assert.deepEqual(ids(held.closable), ['T-FREE00000001'], 'a task in a detached worktree is never closable');
  assert.deepEqual(ids(held.kept), ['T-DETACHED0002', 'T-DETACHED0003', 'T-ONBRANCH0001']);
  for (const row of held.kept.slice(0, 2)) assert.deepEqual(row.reasons, [`held by worktree ${wt}`]);
  for (const id of ['T-DETACHED0002', 'T-DETACHED0003']) assert.deepEqual(inFlightTag(id, parseLive(alone)), { kind: 'worktree', worktree: wt });
  assert.deepEqual(wtFields(alone), { [wt]: ['', 'T-DETACHED0002 T-DETACHED0003'], [onBranch]: ['feat/t-onbranch0001-fix', 'T-ONBRANCH0001'], [idle]: ['', ''] });
  assert.equal(alone, `${associations}\n`, 'every record leaves the gather as associations printed it');

  // an agent in the detached worktree, and an Agent View job whose session folder it is: the job's id joins the
  // worktree's own, and the agent's HOLD binds to every one of them
  const busy = p.gather('1', { associations, jobs: job(wt, 'T-JOB000000001'), holds: agentIn(wt) });
  assert.deepEqual(wtFields(busy)[wt], ['', 'T-DETACHED0002 T-DETACHED0003 T-JOB000000001']);
  const live = parseLive(busy);
  const worked = piles(ledgerOf('T-DETACHED0002', 'T-DETACHED0003', 'T-JOB000000001', 'T-FREE00000001'), live);
  assert.deepEqual(ids(worked.closable), ['T-FREE00000001']);
  assert.deepEqual(ids(worked.kept), ['T-DETACHED0002', 'T-DETACHED0003', 'T-JOB000000001']);
  for (const row of worked.kept) assert.match(row.reasons.join('; '), /held by agent.*Codex.*77/, row.id);
  for (const id of ids(worked.kept)) assert.equal(inFlightTag(id, live).kind, 'agent', id);
});

test('direct path: a real detached worktree is emitted with an empty branch, and its tasks are held', { skip: NO_ZSH }, (t) => {
  const p = project(t);
  const wt = join(p.base, 'wt', 'mid-rebase'), onBranch = join(p.base, 'wt', 'on-branch');
  // An agent's worktree whose commits name its tasks, then HEAD detached as a rebase or bisect leaves it.
  p.git('-C', p.main, 'worktree', 'add', '-q', '-b', 'fix/rebased-work', wt);
  p.git('-C', wt, 'commit', '-q', '--allow-empty', '-m', 'fix: half of the change (T-DETACHED0001, T-DETACHED0002)');
  p.git('-C', wt, 'checkout', '-q', '--detach');
  p.git('-C', p.main, 'worktree', 'add', '-q', '-b', 'feat/t-onbranch0001-fix', onBranch);
  assert.match(p.git('-C', p.main, 'worktree', 'list', '--porcelain'), new RegExp(`worktree ${wt}\nHEAD [0-9a-f]+\ndetached(\n|$)`), 'the fixture worktree is detached');

  // ORBIT_BACKLOG_BUILTIN=0: not the built-in backlog, so the gather reads git itself (no associations rows given)
  const alone = p.gather('0');
  const ledger = ledgerOf('T-DETACHED0001', 'T-DETACHED0002', 'T-ONBRANCH0001', 'T-FREE00000001');
  const held = piles(ledger, parseLive(alone));
  assert.deepEqual(ids(held.closable), ['T-FREE00000001'], 'a task in a detached worktree is never closable');
  assert.deepEqual(ids(held.kept), ['T-DETACHED0001', 'T-DETACHED0002', 'T-ONBRANCH0001']);
  for (const row of held.kept.slice(0, 2)) assert.deepEqual(row.reasons, [`held by worktree ${wt}`]);
  assert.deepEqual(wtFields(alone), { [wt]: ['', 'T-DETACHED0001 T-DETACHED0002'], [onBranch]: ['feat/t-onbranch0001-fix', 'T-ONBRANCH0001'] });

  const live = parseLive(p.gather('0', { holds: agentIn(wt) }));
  const worked = piles(ledger, live);
  for (const row of worked.kept.slice(0, 2)) assert.match(row.reasons.join('; '), /held by agent.*Codex.*77/, row.id);
  for (const id of ['T-DETACHED0001', 'T-DETACHED0002']) assert.equal(inFlightTag(id, live).kind, 'agent', id);
});


test('a worktree whose commit log cannot be read fails the live gather', { skip: NO_ZSH }, (t) => {
  const p = project(t), wt = join(p.base, 'wt', 'unreadable'), bin = join(p.base, 'bin');
  p.git('-C', p.main, 'worktree', 'add', '-q', '-b', 'fix/unreadable', wt);
  mkdirSync(bin);
  const git = spawnExited('sh', ['-c', 'command -v git'], { env: p.env, encoding: 'utf8' }).stdout.trim();
  writeFileSync(join(bin, 'git'), `#!/bin/sh
if [ "$1" = -C ] && [ "$2" = "$FIXTURE_WT" ] && [ "$3" = log ]; then
  if [ "$FIXTURE_GONE" = 1 ]; then rm -rf -- "$FIXTURE_WT"; fi
  echo 'git-log-marker: missing base ref' >&2
  exit 7
fi
exec "${git}" "$@"
`);
  chmodSync(join(bin, 'git'), 0o755);
  const run = (gone = '') => spawnExited('zsh', ['-f', '-c', GATHER, 'failed-log', OPS, p.main, '0'], {
    cwd: p.main, encoding: 'utf8', timeout: 60_000,
    env: { ...p.env, PATH: `${bin}:${p.env.PATH}`, FIXTURE_WT: wt, FIXTURE_GONE: gone },
  });
  const failed = run();
  assert.equal(failed.status, 7, failed.stderr + failed.stdout);
  assert.match(failed.stderr, /git-log-marker: missing base ref/);
  assert.ok(failed.stderr.includes(wt), failed.stderr);
  assert.equal(wtFields(failed.stdout)[wt], undefined, 'no empty WT record on failure');
  const gone = run('1');
  assert.equal(gone.status, 0, gone.stderr);
  assert.equal(wtFields(gone.stdout)[wt], undefined, 'a folder lost during git log is skipped');
  assert.equal(gone.stderr, '');
});

// BF-MWYBSBJVBYLC: a commit names other tasks without working on them (a dependency edit, a mint naming its drain).
// A commit that changes at least one file and only task files (`<backlog.dir>/<type>-<id>.md`, archive included)
// claims only the ids it names whose files it changes; every other commit claims every id its message names.
/** A TODO row with nothing done: free to dispatch unless something holds it. */
const todo = (id) => ({ ...closable(id), status: 'TODO', acceptance_criteria: [{ id: 'AC1', text: 'works', done: false, check: { command: 'true', expected_exit: 0 } }] });
/** A worktree of `p` on `branch` (detached when `detach`), with one commit per step: { files: {path: text}, message } or { merge }. */
function worktreeWith(p, name, branch, steps, { detach = false } = {}) {
  const wt = join(p.base, 'wt', name);
  p.git('-C', p.main, 'worktree', 'add', '-q', '-b', branch, wt);
  for (const step of steps) {
    if (step.merge) { p.git('-C', wt, 'merge', '-q', '--no-ff', '-m', step.message, step.merge); continue; }
    if (step.branch) p.git('-C', wt, 'checkout', '-q', '-b', step.branch);
    const files = Object.entries(step.files ?? {});
    for (const [file, text] of files) { mkdirSync(join(wt, file, '..'), { recursive: true }); writeFileSync(join(wt, file), text); }
    if (files.length) p.git('-C', wt, 'add', '--', ...files.map(([file]) => file));
    p.git('-C', wt, 'commit', '-q', ...(files.length ? [] : ['--allow-empty']), '-m', step.message);
    if (step.back) p.git('-C', wt, 'checkout', '-q', step.back);
  }
  if (detach) p.git('-C', wt, 'checkout', '-q', '--detach');
  return wt;
}
/** Both readers' records for `p`, with `holds`: the direct path's own gather, and the shared path's freshAssociations rows. */
async function bothReaders(p, holds = '', index = new BacklogIndex(null)) {
  const common = p.git('-C', p.main, 'rev-parse', '--absolute-git-dir');
  const value = await index.freshAssociations({ common, base: `origin/${p.branch}`, config: { dir: TASK_DIR, cli: 'scripts/backlog.sh' } });
  const associations = [
    ...value.worktrees.filter(w => w.path !== p.main).map(w => ['WT', w.path, w.branch, w.tasks.join(' ')].join('\t')),
    ...value.branches.map(b => `BR\t${b}`),
  ].join('\n');
  return { direct: p.gather('0', { holds }), shared: p.gather('1', { associations, holds }) };
}
const sortedIds = (field) => field.split(' ').filter(Boolean).sort();

test('a commit that only mentions a task does not hold it', { skip: NO_ZSH }, async t => {
  const { guard } = await import('../ops/backlog_view.mjs');
  const p = project(t), task = (id) => `${TASK_DIR}/${id.toLowerCase()}.md`;
  const subject = worktreeWith(p, 'subject', 'feat/t-holdera00001-work', [
    { files: { [task('T-HOLDERA00001')]: 'depends_on: [RS-MENTIONED001]\n' }, message: "backlog: T-HOLDERA00001 waits on RS-MENTIONED001's decision" }]);
  const body = worktreeWith(p, 'body', 'feat/t-holderb00001-work', [
    { files: { [task('T-HOLDERB00001')]: 'depends_on: [RS-MENTIONED002]\n' }, message: 'backlog: T-HOLDERB00001 waits on a decision\n\nThe decision is RS-MENTIONED002.' }]);
  const two = worktreeWith(p, 'two', 'feat/t-holderc00001-work', [
    { files: { [task('T-HOLDERC00001')]: 'a\n', [`${TASK_DIR}/archive/t-holderc00002.md`]: 'b\n' },
      message: 'backlog: T-HOLDERC00001 and T-HOLDERC00002 wait on RS-MENTIONED003' }]);
  const expected = { [subject]: ['T-HOLDERA00001'], [body]: ['T-HOLDERB00001'], [two]: ['T-HOLDERC00001', 'T-HOLDERC00002'] };
  const mentioned = ['RS-MENTIONED001', 'RS-MENTIONED002', 'RS-MENTIONED003'], held = Object.values(expected).flat();
  const holds = [subject, body, two].map((wt, i) => agentIn(wt).replaceAll('codex:77', `codex:7${i}`).replaceAll('\t77\t', `\t7${i}\t`)).join('\n');
  const reads = await bothReaders(p, holds);
  for (const [reader, records] of Object.entries(reads)) {
    const fields = wtFields(records);
    for (const [wt, ids] of Object.entries(expected)) assert.deepEqual(sortedIds(fields[wt][1]), ids, `${reader}: ${wt}`);
    const live = parseLive(records);
    const dispatch = { rows: [...held, ...mentioned].map(todo), actionable: [], blockers: [], unblockers: [] };
    for (const id of mentioned) {
      assert.equal(inFlightTag(id, live).kind, 'none', `${reader}: ${id} is not in flight`);
      assert.equal(guard(id, dispatch, live).action, 'dispatch', `${reader}: ${id} dispatches`);
    }
    for (const id of held) assert.equal(inFlightTag(id, live).kind, 'agent', `${reader}: ${id} is still agent-held`);
    const sorted = piles(ledgerOf(...held, ...mentioned), live);
    assert.deepEqual(ids(sorted.kept).sort(), [...held].sort(), `${reader}: REFRESH keeps only the worked tasks`);
    assert.deepEqual(ids(sorted.closable).sort(), mentioned, `${reader}: REFRESH can close the mentioned tasks`);
  }

  // A store written before the rule held the mention for this unchanged head; it is not answered again.
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const common = p.git('-C', p.main, 'rev-parse', '--absolute-git-dir');
  const desc = { common, main: p.main, base: `origin/${p.branch}`, config: { dir: TASK_DIR, cli: 'scripts/backlog.sh' } };
  await new BacklogIndex(db).reconcile(desc);
  const [row] = db.prepare('SELECT body FROM snapshots').all(), stored = JSON.parse(row.body);
  const { associationRule: _, ...old } = stored;   // the code before the rule wrote no rule version
  old.worktrees = old.worktrees.map(w => w.path === subject ? { ...w, tasks: ['T-HOLDERA00001', 'RS-MENTIONED001'] } : w);
  db.prepare('UPDATE snapshots SET body = ?').run(JSON.stringify(old));
  const reloaded = await new BacklogIndex(db).freshAssociations(desc);
  assert.deepEqual(reloaded.worktrees.find(w => w.path === subject).tasks, ['T-HOLDERA00001'], 'a list stored by the old rule is not reloaded');
});

test('a commit that changes code, or no file, still claims the ids its message names', { skip: NO_ZSH }, async t => {
  const p = project(t);
  const wt = worktreeWith(p, 'detached-code', 'fix/code-work', [
    { files: { 'src/code.txt': 'code\n' }, message: 'fix: code for T-CODE00000001 (T-CODE00000002)' },
    { message: 'chore: T-EMPTY0000001 and RS-EMPTY0000002' },                                   // --allow-empty: no file
    { files: { [`${TASK_DIR}/t-mixed0000001.md`]: 'a\n', 'src/other.txt': 'b\n' }, message: 'feat: T-MIXED0000001 with RS-MIXED0000002' },
    // a task-only commit reached through a merge keeps the rule; the merge itself lists no files and claims its ids
    { branch: 'side-work', files: { [`${TASK_DIR}/t-side00000001.md`]: 'c\n' }, message: 'backlog: T-SIDE00000001 notes RS-SIDE00000002', back: 'fix/code-work' },
    { merge: 'side-work', message: 'merge: T-MERGE0000001' },
  ], { detach: true });
  const expected = ['RS-EMPTY0000002', 'RS-MIXED0000002', 'T-CODE00000001', 'T-CODE00000002', 'T-EMPTY0000001', 'T-MERGE0000001', 'T-MIXED0000001', 'T-SIDE00000001'];
  for (const holds of ['', agentIn(wt)]) {
    for (const [reader, records] of Object.entries(await bothReaders(p, holds))) {
      assert.equal(wtFields(records)[wt][0], '', `${reader}: the worktree is detached`);
      assert.deepEqual(sortedIds(wtFields(records)[wt][1]), expected, reader);
      const live = parseLive(records);
      for (const id of expected) assert.equal(inFlightTag(id, live).kind, holds ? 'agent' : 'worktree', `${reader}: ${id}`);
      assert.equal(inFlightTag('RS-SIDE00000002', live).kind, 'none', `${reader}: a task-only commit's mention holds nothing`);
      const sorted = piles(ledgerOf(...expected, 'RS-SIDE00000002'), live);
      assert.deepEqual(ids(sorted.kept).sort(), expected, reader);
      assert.deepEqual(ids(sorted.closable), ['RS-SIDE00000002'], reader);
    }
  }
});

test('unreadable evidence for the mention rule refuses the scan', { skip: NO_ZSH }, async t => {
  const p = project(t), bin = join(p.base, 'bin');
  const wt = worktreeWith(p, 'mention', 'feat/t-holdera00001-work', [
    { files: { [`${TASK_DIR}/t-holdera00001.md`]: 'a\n' }, message: "backlog: T-HOLDERA00001 waits on RS-MENTIONED001's decision" }]);
  const head = p.git('-C', wt, 'rev-parse', 'HEAD'), common = p.git('-C', p.main, 'rev-parse', '--absolute-git-dir');
  const desc = { common, base: `origin/${p.branch}`, config: { dir: TASK_DIR, cli: 'scripts/backlog.sh' } };

  // direct path: Git cannot list the files the worktree's commits change
  mkdirSync(bin);
  const git = spawnExited('sh', ['-c', 'command -v git'], { env: p.env, encoding: 'utf8' }).stdout.trim();
  writeFileSync(join(bin, 'git'), `#!/bin/sh
if [ "$1" = -C ] && [ "$2" = "$FIXTURE_WT" ]; then
  for a; do if [ "$a" = --name-only ]; then echo 'name-only-marker: cannot list changed files' >&2; exit 9; fi; done
fi
exec "${git}" "$@"
`);
  chmodSync(join(bin, 'git'), 0o755);
  const failed = spawnExited('zsh', ['-f', '-c', GATHER, 'failed-names', OPS, p.main, '0'], {
    cwd: p.main, encoding: 'utf8', timeout: 60_000, env: { ...p.env, PATH: `${bin}:${p.env.PATH}`, FIXTURE_WT: wt },
  });
  assert.equal(failed.status, 9, failed.stderr + failed.stdout);
  assert.ok(failed.stderr.includes(`cannot read commits in ${wt}: name-only-marker: cannot list changed files`), failed.stderr);
  assert.equal(wtFields(failed.stdout)[wt], undefined, 'no WT record, and so none with fewer ids');

  // shared path: Git exits non-zero on the read, then the read runs past the deadline; neither is cached
  const index = new BacklogIndex(null), run = index.command.bind(index);
  let fail = true;
  index.command = async (common, args, options) => {
    if (fail && args[0] === 'log' && args.includes('--name-only') && args.at(-1).endsWith(head)) throw Object.assign(new Error('fixture: cannot list changed files'), { code: 128 });
    return run(common, args, options);
  };
  await assert.rejects(index.freshAssociations(desc), e => e.message.includes(`cannot read Git state of worktree ${wt}: fixture: cannot list changed files`));
  let clock = 0;
  const slow = new BacklogIndex(null, { now: () => clock }), read = slow.command.bind(slow);
  slow.command = async (common, args, options) => {
    const result = await read(common, args, options);
    if (args[0] === 'log' && args.includes('--name-only') && args.at(-1).endsWith(head)) clock += 6000;
    return result;
  };
  await assert.rejects(slow.freshAssociations(desc), /fresh association deadline exceeded/);
  fail = false;
  assert.deepEqual((await index.freshAssociations(desc)).worktrees.find(w => w.path === wt).tasks, ['T-HOLDERA00001'], 'a refused read left nothing cached');
});
