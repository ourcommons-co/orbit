// REFRESH on the built-in backlog (ops/backlog_refresh.mjs): the piles, over hand-built ledgers in the shapes the
// backlog CLI's list and blockers --json answer, its --summary text, and the command run on a temporary git
// repository with a scratch origin, a pre-answered pick and a stand-in gh.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { blockers } from '../ops/backlog_cli.mjs';
import { piles, REASON, summaryText } from '../ops/backlog_refresh.mjs';
import { parseLive } from '../ops/backlog_view.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OPS = join(ROOT, 'ops');

const ac = (id, f = {}) => ({ id, text: `criterion ${id}`, done: true, check: { command: 'true', expected_exit: 0 }, ...f });
/** One open row, as list --json gives it. */
const row = (id, f = {}) => ({ id, title: `Task ${id}`, status: 'TODO', owner: 'agent', stream: 'implement', depends_on: [], blocked_reason: null, summary: 'Why it matters.', acceptance_criteria: [], ...f });
/** A ledger as backlog_view.mjs loadLedger reads it, from open rows and the ids of closed ones. */
function ledgerOf(rows, closed = {}) {
  const status = new Map([...Object.entries(closed), ...rows.map((r) => [r.id, r.status])]);
  return { rows, actionable: [], blockers: blockers({ rows, statusOf: (id) => status.get(id) ?? null }), unblockers: [] };
}
const ids = (p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v.map((r) => r.id)]));

test('held rows stay kept with their agent, worktree or run reason while unheld rows remain selectable', () => {
  const ledger = ledgerOf([
    row('T-AGENT0000001', { status: 'IN_REVIEW', acceptance_criteria: [ac('AC1')] }),
    row('T-WORKTREE001', { status: 'IN_REVIEW', acceptance_criteria: [ac('AC1')] }),
    row('T-RUN00000001', { status: 'BLOCKED', depends_on: ['T-LANDED00001'] }),
    row('T-FREE0000001', { status: 'IN_REVIEW', acceptance_criteria: [ac('AC1')] }),
    row('T-FREE0000002', { status: 'BLOCKED', depends_on: ['T-LANDED00001'] }),
  ], { 'T-LANDED00001': 'DONE' });
  const live = parseLive([
    'WT\t/scratch/agent\tfeat/t-agent0000001-fix\tT-AGENT0000001',
    'AGENT\tcodex:77\tcodex\t77\t\tfg\tworking\t1\t/scratch/agent\tfix',
    'HOLD\t/scratch/agent\tcodex:77\tfolder\t1',
    // Branch-token matching works even before the worktree has a task commit.
    'WT\t/scratch/worktree\tfeat/t-worktree001-fix\t',
    'BR\tfeat/t-free0000001-old',
  ].join('\n'));
  live.batch = { 'T-RUN00000001': { batch: 'fixture', run: 'fixture-live', unit: 2 } };
  const p = piles(ledger, live);
  assert.deepEqual(p.closable.map((r) => r.id), ['T-FREE0000001']);
  assert.deepEqual(p.unblockable.map((r) => r.id), ['T-FREE0000002']);
  assert.deepEqual(p.kept.map((r) => r.id), ['T-AGENT0000001', 'T-WORKTREE001', 'T-RUN00000001']);
  assert.match(p.kept[0].reasons.join('; '), /held by agent.*Codex.*77/);
  assert.match(p.kept[1].reasons.join('; '), /held by worktree.*\/scratch\/worktree/);
  assert.match(p.kept[2].reasons.join('; '), /held by run.*fixture-live.*unit 2/);
  assert.match(summaryText(p), /kept · 3/);
});

test('the reused refresh worktree alone does not hold its own picks, but its live agent and run still do', () => {
  const ledger = ledgerOf([row('T-AGENT0000001', { status: 'IN_REVIEW', acceptance_criteria: [ac('AC1')] })]);
  const live = parseLive('WT\t/scratch/refresh\tchore/refresh-2026-10-23\tT-AGENT0000001');
  live.refreshBranch = 'chore/refresh-2026-10-23';
  assert.deepEqual(piles(ledger, live).closable.map((r) => r.id), ['T-AGENT0000001']);
  live.batch = { 'T-AGENT0000001': { batch: 'fixture', run: 'fixture-live', unit: 1 } };
  assert.match(piles(ledger, live).kept[0].reasons[0], /held by run/);
  Object.assign(live, parseLive([
    'WT\t/scratch/refresh\tchore/refresh-2026-10-23\tT-AGENT0000001',
    'AGENT\tcodex:77\tcodex\t77\t\tfg\tworking\t1\t/scratch/refresh\tfix',
    'HOLD\t/scratch/refresh\tcodex:77\tfolder\t1',
  ].join('\n')));
  assert.match(piles(ledger, live).kept[0].reasons[0], /held by agent/);
});

test('closable: IN_REVIEW with every criterion done; a criterion not done, or any other status, is in no pile', () => {
  const p = piles(ledgerOf([
    row('T-CLOSABLE0001', { status: 'IN_REVIEW', acceptance_criteria: [ac('AC1'), ac('AC2')] }),
    row('T-NOTDONE00001', { status: 'IN_REVIEW', acceptance_criteria: [ac('AC1'), ac('AC2', { done: false })] }),
    row('T-UNMARKED0001', { status: 'IN_REVIEW', acceptance_criteria: [ac('AC1', { done: undefined })] }),
    row('T-INPROGRESS01', { status: 'IN_PROGRESS', acceptance_criteria: [ac('AC1')] }),
    row('T-TODO00000001', { acceptance_criteria: [ac('AC1')] }),
  ]));
  assert.deepEqual(ids(p), { closable: ['T-CLOSABLE0001'], unblockable: [], unjudged: [], kept: [] });
});

test('unblockable: BLOCKED with every dependency DONE, archived ones included; an open, WONTFIX or no dependency is in no pile', () => {
  const p = piles(ledgerOf([
    row('T-UNBLOCK00001', { status: 'BLOCKED', blocked_reason: 'waits on T-ARCHIVEDDONE, then rerun the importer', depends_on: ['T-ARCHIVEDDONE'] }),
    row('T-STILLOPEN001', { status: 'BLOCKED', blocked_reason: 'waits', depends_on: ['T-ARCHIVEDDONE', 'T-OPENDEP00001'] }),
    row('T-OPENDEP00001'),
    row('T-WONTFIXDEP01', { status: 'BLOCKED', blocked_reason: 'waits', depends_on: ['T-DROPPED00001'] }),
    row('T-OPERATORHOLD', { status: 'BLOCKED', blocked_reason: 'waiting on the vendor' }),
  ], { 'T-ARCHIVEDDONE': 'DONE', 'T-DROPPED00001': 'WONTFIX' }));
  assert.deepEqual(ids(p), { closable: [], unblockable: ['T-UNBLOCK00001'], unjudged: [], kept: [] });
});

test('unjudged: each reason, listed with the row, and never in closable or unblockable', () => {
  const p = piles(ledgerOf([
    row('T-NOSUMMARY001', { status: 'IN_REVIEW', summary: '', acceptance_criteria: [ac('AC1')] }),
    row('T-PLACEHOLDER1', { status: 'BLOCKED', blocked_reason: 'waits on T-ARCHIVEDDONE', depends_on: ['T-ARCHIVEDDONE'], summary: '(What is wrong or wanted, and why. The acceptance criteria above say what done looks like.)' }),
    row('T-NOCHECK00001', { status: 'IN_REVIEW', acceptance_criteria: [ac('AC1'), ac('AC2', { check: undefined })] }),
    row('T-NOCRITERIA01', { status: 'IN_REVIEW' }),
    row('T-LOSTDEP00001', { status: 'BLOCKED', blocked_reason: 'waits', depends_on: ['T-ARCHIVEDDONE', 'T-NOWHERE00001'] }),
    row('T-TWOREASONS01', { status: 'IN_REVIEW', summary: ' ', acceptance_criteria: [ac('AC1', { check: { command: '' } })] }),
  ], { 'T-ARCHIVEDDONE': 'DONE' }));
  assert.deepEqual(p.closable, []);
  assert.deepEqual(p.unblockable, []);
  assert.deepEqual(Object.fromEntries(p.unjudged.map((r) => [r.id, r.reasons])), {
    'T-NOSUMMARY001': [REASON.summary],
    'T-PLACEHOLDER1': [REASON.summary],
    'T-NOCHECK00001': [REASON.check],
    'T-NOCRITERIA01': [REASON.criteria],
    'T-LOSTDEP00001': [`${REASON.dependency} (T-NOWHERE00001)`],
    'T-TWOREASONS01': [REASON.summary, REASON.check],
  });
});

test('an empty backlog, or one with nothing stale, gives four empty piles', () => {
  const empty = { closable: [], unblockable: [], unjudged: [], kept: [] };
  assert.deepEqual(piles(ledgerOf([])), empty);
  assert.deepEqual(piles({ rows: [], actionable: [], blockers: [], unblockers: [] }), empty);
  assert.deepEqual(piles(ledgerOf([
    row('T-TODO00000001'),
    row('T-WORKING00001', { status: 'IN_PROGRESS' }),
    row('T-REVIEWING001', { status: 'IN_REVIEW', acceptance_criteria: [ac('AC1', { done: false })] }),
    row('T-DEFERRED0001', { status: 'DEFERRED' }),
  ])), empty);
});

test('summaryText: each pile with its count and ids, unjudged rows with their reasons', () => {
  const text = summaryText(piles(ledgerOf([
    row('T-CLOSABLE0001', { status: 'IN_REVIEW', acceptance_criteria: [ac('AC1')], title: 'Ship it' }),
    row('T-NOCHECK00001', { status: 'IN_REVIEW', acceptance_criteria: [ac('AC1', { check: undefined })] }),
  ])));
  assert.match(text, /^closable · 1 .*\n {2}T-CLOSABLE0001 {2}Ship it\n/);
  assert.match(text, /\nunblockable · 0\n/);
  assert.match(text, /\nunjudged · 1 {2}\(never picked\)\n {2}T-NOCHECK00001 {2}Task T-NOCHECK00001\n {6}a criterion with no check command\nkept · 0$/);
});

// ── The command, on a scratch project ──

/** A task file, as the built-in backlog writes one. */
function task(dir, id, f = {}) {
  const fm = { id, title: `Task ${id}`, status: 'TODO', owner: 'agent', stream: 'implement', depends_on: [], blocked_reason: null, created: '2026-10-06', ...f };
  const yaml = Object.entries(fm).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n');
  const sub = ['DONE', 'WONTFIX'].includes(fm.status) ? join(dir, 'archive') : dir;
  mkdirSync(sub, { recursive: true });
  writeFileSync(join(sub, `${id.toLowerCase()}.md`), `---\n${yaml}\n---\n\nWhy ${id} matters.\n`);
}
const passing = [{ id: 'AC1', text: 'works', done: true, covers: ['regression-test', 'suite-green'], check: { command: 'true', expected_exit: 0 } }];
const failing = [{ id: 'AC1', text: 'works', done: true, covers: ['regression-test', 'suite-green'], check: { command: 'exit 3', expected_exit: 0 } }];

const backlogCommand = `${JSON.stringify(process.execPath)} ${JSON.stringify(join(OPS, 'backlog_cli.mjs'))} "$@"`;
const padAnswer = "printf '%1048577s' ''";
// Keep each verb's answer so the tests can measure what the CLI actually sent to REFRESH.
const largeAnswers = `answer="$HOME/$*.out"
${backlogCommand} > "$answer"
status=$?
${padAnswer} >> "$answer"
cat "$answer"
exit "$status"`;

function project(t, backlogScript = `exec ${backlogCommand}`) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-refresh-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home');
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
  writeFileSync(join(main, 'bin', 'backlog'), `#!/bin/sh\n${backlogScript}\n`);
  chmodSync(join(main, 'bin', 'backlog'), 0o755);
  const dir = join(main, 'backlog');
  task(dir, 'T-LANDED000001', { status: 'DONE' });
  task(dir, 'T-CLOSEME00001', { status: 'IN_REVIEW', kind: 'bugfix', acceptance_criteria: passing });
  task(dir, 'T-FAILSCHECK01', { status: 'IN_REVIEW', kind: 'bugfix', acceptance_criteria: failing });
  task(dir, 'T-UNBLOCKME001', { status: 'BLOCKED', blocked_reason: 'waits on T-LANDED000001', depends_on: ['T-LANDED000001'] });
  task(dir, 'T-NOCHECK00001', { status: 'IN_REVIEW', kind: 'bugfix', acceptance_criteria: [...passing, { id: 'AC2', text: 'by eye', done: true }] });
  task(dir, 'T-PLAINTODO001');
  git('init', '-q', '-b', config.branches.base, main); hermeticGit(main);
  git('-C', main, 'add', '-A'); git('-C', main, 'commit', '-q', '-m', 'project');
  git('init', '-q', '--bare', '-b', config.branches.base, origin); hermeticGit(origin);
  git('-C', main, 'remote', 'add', 'origin', origin);
  git('-C', main, 'push', '-q', 'origin', config.branches.base);
  // a stand-in gh on PATH: records each call, answers pr create with a URL
  const bin = join(base, 'fake-bin'), calls = join(base, 'gh-calls');
  mkdirSync(bin);
  writeFileSync(join(bin, 'gh'), `#!/bin/sh\nprintf '%s\\n--end--\\n' "$*" >> ${JSON.stringify(calls)}\n[ "$1 $2" = "pr create" ] && echo https://example.invalid/pr/7\nexit 0\n`);
  chmodSync(join(bin, 'gh'), 0o755);
  env.PATH = `${bin}:${env.PATH}`;
  const wt = join(base, 'wt');
  const run = (...a) => spawnExited(process.execPath, [join(OPS, 'backlog_refresh.mjs'), '--root', wt, ...a], { cwd: main, env, encoding: 'utf8' });
  const script = (code) => spawnExited(process.execPath, ['--input-type=module', '-e', code], { cwd: main, env, encoding: 'utf8' });
  const p = { base, env, git, main, origin, config, wt, run, calls, script };
  agentProbe(p);
  return p;
}

test('backlog-refresh fixtures carry no CHAIN_* from the caller', (t) => {
  for (const [key, value] of Object.entries({
    CHAIN_RUN_ID: '2026-01-01-1-fixture-0-1',
    CHAIN_UNIT: '1',
    CHAIN_SESSION_ID: '00000000-0000-0000-0000-000000000000',
  })) {
    const previous = process.env[key];
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
    process.env[key] = value;
  }
  const p = project(t);
  const child = p.script(`console.log(JSON.stringify(Object.fromEntries(Object.entries(process.env).filter(([key]) => key.startsWith('CHAIN_')))));`); // env-allow: the child inspects the environment it was given
  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(JSON.parse(child.stdout), {
    CHAIN_RUNS_DIR: join(p.base, 'runs'),
    CHAIN_PROGRAMS_DIR: join(p.base, 'programs'),
  });
});

// Keep the real worktree/task gather; replace only the machine-wide agent probe with controlled records.
function agentProbe(p) {
  const stubs = join(p.base, 'agent-probe.zsh');
  writeFileSync(stubs, `_agent_holds() {\n` +
    `  if [[ -n $REFRESH_PROBE_FAIL ]]; then print -u2 'fixture agent probe failed'; return 17; fi\n` +
    `  print -rn -- "$REFRESH_HOLDS"\n}\n`);
  p.env.OPS_TEST_STUBS = stubs;
}

function liveRun(p, id, events = []) {
  const dir = join(p.env.CHAIN_RUNS_DIR, 'fixture-live');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'run.json'), JSON.stringify({ first_unit: 1, plan_snapshot: { batch: 'fixture', units: [{ scope: { tasks: [id] } }] } }));
  writeFileSync(join(dir, 'log.jsonl'), [
    { event: 'supervisor-start', pid: process.pid, ts: new Date().toISOString() }, ...events,
  ].map((e) => JSON.stringify(e) + '\n').join(''));
  return dir;
}

test('REFRESH refuses unreadable batch claims', async (t) => {
  for (const [name, file, content] of [
    ['malformed state', 'run.json', '{'],
    ['malformed complete log record', 'log.jsonl', '{bad\n'],
  ]) for (const args of [['--summary'], ['--pick', 'T-CLOSEME00001,T-UNBLOCKME001', '--yes']]) {
    await t.test(`${name}: ${args[0]}`, (t) => {
      const p = project(t);
      const dir = liveRun(p, 'T-CLOSEME00001');
      mkdirSync(join(p.env.CHAIN_RUNS_DIR, 'launch.lock'));
      writeFileSync(join(dir, file), content);
      const result = p.run(...args);
      assert.equal(result.status, 1, result.stdout);
      assert.match(result.stderr, /batch holds unavailable:.*fixture-live:/);
      assert.equal(result.stdout, '', 'no writable piles produced from unknown holds');
      assert.equal(existsSync(p.wt), false, 'no refresh worktree');
      assert.equal(existsSync(p.calls), false, 'no publication');
      assert.equal(p.git('-C', p.main, 'status', '--porcelain'), '', 'backlog unchanged');
      assert.equal(p.git('--git-dir', p.origin, 'branch', '--list', 'chore/refresh-*'), '', 'no refresh branch published');
    });
  }
});

test('T-MVQBS29NWSAF: REFRESH refuses unreadable batch roots', async (t) => {
  for (const args of [['--summary'], ['--pick', 'T-CLOSEME00001,T-UNBLOCKME001', '--yes']]) {
    await t.test(args[0], (t) => {
      const p = project(t);
      // a regular file where the runs dir belongs: listing it fails (ENOTDIR), unlike a missing root
      writeFileSync(p.env.CHAIN_RUNS_DIR, '');
      const result = p.run(...args);
      assert.equal(result.status, 1, result.stdout);
      assert.match(result.stderr, /batch holds unavailable:.*ENOTDIR/);
      assert.ok(result.stderr.includes(p.env.CHAIN_RUNS_DIR), `names the root: ${result.stderr}`);
      assert.equal(result.stdout, '', 'no writable piles produced from unknown holds');
      assert.equal(existsSync(p.wt), false, 'no refresh worktree');
      assert.equal(existsSync(p.calls), false, 'no publication');
      assert.equal(p.git('-C', p.main, 'status', '--porcelain'), '', 'backlog unchanged');
      assert.equal(p.git('--git-dir', p.origin, 'branch', '--list', 'chore/refresh-*'), '', 'no refresh branch published');
    });
  }
});

test('live records keep held rows out of --summary and explicit picks, leaving unheld work available', (t) => {
  const p = project(t);
  const held = join(p.base, 'agent worktree');
  p.git('-C', p.main, 'worktree', 'add', '-q', '-b', 'feat/t-closeme00001-fix', held);
  p.env.REFRESH_HOLDS = `AGENT\tcodex:77\tcodex\t77\t\tfg\tworking\t1\t${held}\tfix\nHOLD\t${held}\tcodex:77\tfolder\t1\n`;
  liveRun(p, 'T-UNBLOCKME001');
  mkdirSync(join(p.env.CHAIN_RUNS_DIR, 'launch.lock'));
  const summary = p.run('--summary');
  assert.equal(summary.status, 0, summary.stderr);
  assert.match(summary.stdout, /^closable · 1 .*\n {2}T-FAILSCHECK01/);
  assert.match(summary.stdout, /unblockable · 0/);
  assert.match(summary.stdout, /kept · 2/);
  assert.match(summary.stdout, /T-CLOSEME00001[^\n]*\n +held by agent/);
  assert.match(summary.stdout, /T-UNBLOCKME001[^\n]*\n +held by run.*fixture-live/);
  const result = p.run('--pick', 'T-CLOSEME00001,T-UNBLOCKME001', '--yes');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /not closable or unblockable, so not picked: T-CLOSEME00001, T-UNBLOCKME001/);
  assert.equal(existsSync(p.wt), false, 'forced held picks cut no refresh worktree');
  assert.equal(existsSync(p.calls), false, 'no publication');
  const confirmation = p.run('--pick', 'T-FAILSCHECK01', '--no');
  assert.equal(confirmation.status, 0, confirmation.stderr);
  assert.match(confirmation.stderr, /kept \(never applied\):\n +T-CLOSEME00001: held by agent[^\n]*\n +T-UNBLOCKME001: held by run/);
  // A stopped run releases its claim; a worktree without an agent still holds its row.
  liveRun(p, 'T-UNBLOCKME001', [{ event: 'supervisor-stop' }]);
  p.env.REFRESH_HOLDS = '';
  const released = p.run('--summary');
  assert.equal(released.status, 0, released.stderr);
  assert.match(released.stdout, /unblockable · 1/);
  assert.match(released.stdout, /kept · 1/);
  assert.match(released.stdout, /T-CLOSEME00001[^\n]*\n +held by worktree/);
});

test('a task held after selection is dropped by the worktree rescan', (t) => {
  const p = project(t);
  const result = p.script(`
    import { scan, piles, apply } from ${JSON.stringify(join(OPS, 'backlog_refresh.mjs'))};
    import { loadProject } from ${JSON.stringify(join(ROOT, 'plugin/lib/config.mjs'))};
    import { execFileSync } from 'node:child_process';
    const project = loadProject(process.cwd());
    const first = piles(scan(project.main, project.backlog));
    if (!first.closable.some(r => r.id === 'T-CLOSEME00001')) throw new Error('not initially offered');
    execFileSync('git', ['worktree', 'add', '-q', '-b', 'feat/t-closeme00001-late', ${JSON.stringify(join(p.base, 'late'))}]);
    const result = await apply({ project, root: ${JSON.stringify(p.wt)}, picked: [{ id: 'T-CLOSEME00001', pile: 'closable' }], land: false });
    console.log(JSON.stringify(result));
  `);
  assert.equal(result.status, 0, result.stderr);
  const r = JSON.parse(result.stdout);
  assert.deepEqual(r.applied, []);
  assert.match(r.dropped[0].why, /held by worktree/);
  assert.equal(p.git('-C', r.worktree, 'rev-parse', 'HEAD'), p.git('-C', p.main, 'rev-parse', 'HEAD'));
});

test('a failed live gather refuses refresh instead of treating every task as unheld', (t) => {
  const p = project(t);
  p.env.REFRESH_PROBE_FAIL = '1';
  const r = p.run('--pick', 'T-CLOSEME00001,T-UNBLOCKME001', '--yes');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /live.*fixture agent probe failed/s);
  assert.equal(existsSync(p.wt), false);
  assert.equal(existsSync(p.calls), false);
});

test('a worktree appearing during a criterion check keeps the task unchanged', (t) => {
  const p = project(t);
  const late = join(p.base, 'during-check');
  task(join(p.main, 'backlog'), 'T-CLOSEME00001', { status: 'IN_REVIEW', kind: 'bugfix', acceptance_criteria: [{
    ...passing[0], check: { command: `git worktree add -q -b feat/t-closeme00001-check ${JSON.stringify(late)}`, expected_exit: 0 },
  }] });
  p.git('-C', p.main, 'add', 'backlog/t-closeme00001.md');
  p.git('-C', p.main, 'commit', '-q', '-m', 'check creates a concurrent holder');
  p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
  const r = p.run('--pick', 'T-CLOSEME00001', '--no');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /dropped T-CLOSEME00001: held by worktree/);
  const branch = p.git('-C', p.main, 'branch', '--list', '--format=%(refname:short)', 'chore/refresh-*');
  const wt = join(p.wt, branch.replace(/\//g, '-'));
  assert.equal(existsSync(join(wt, 'backlog/t-closeme00001.md')), true);
  assert.equal(p.git('-C', wt, 'rev-parse', 'HEAD'), p.git('-C', p.main, 'rev-parse', 'HEAD'), 'no close-out commit');
});

test('--summary prints the piles of the main checkout as the pane text', (t) => {
  const p = project(t);
  assert.equal(existsSync(p.env.CHAIN_RUNS_DIR), false, 'missing runs root means no batch holds');
  const r = p.run('--summary');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^closable · 2 .*\n {2}T-CLOSEME00001 .*\n {2}T-FAILSCHECK01 /);
  assert.match(r.stdout, /\nunblockable · 1 .*\n {2}T-UNBLOCKME001 /);
  assert.match(r.stdout, /\nunjudged · 1 .*\n {2}T-NOCHECK00001 .*\n {6}a criterion with no check command\nkept · 0\n$/);
  mkdirSync(join(p.env.CHAIN_RUNS_DIR, 'launch.lock'), { recursive: true });
  const locked = p.run('--summary');
  assert.equal(locked.status, 0, locked.stderr);
  assert.equal(locked.stdout, r.stdout, 'launch.lock alone is not an unreadable run or a hold');
});

test('BF-MWXKY7Q30N92: --summary reads a list --json answer larger than 1 MiB', (t) => {
  const p = project(t, largeAnswers);
  const r = p.run('--summary');
  assert.ok(statSync(join(p.env.HOME, 'list --json.out')).size > 1_048_576);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^closable · 2/);
  assert.match(r.stdout, /\nunblockable · 1/);
  assert.match(r.stdout, /\nunjudged · 1/);
  assert.match(r.stdout, /\nkept · 0/);
});

test('BF-MWXKY7Q30N92: a backlog CLI that fails still reports its own reason', async (t) => {
  const fail = 'echo "ledger unavailable" >&2\nexit 7';
  for (const [name, script, reason] of [
    ['stderr', fail, 'ledger unavailable'],
    ['stderr after large stdout', `${padAnswer}\n${fail}`, 'ledger unavailable'],
    ['JSON refusal', `echo '{"ok":false,"error":"ledger refused"}'`, 'ledger refused'],
  ]) await t.test(name, (t) => {
    const p = project(t, script);
    const r = p.run('--summary');
    assert.equal(r.status, 1);
    assert.equal(r.stderr.trim(), `refresh: bin/backlog list --json: ${reason}`);
    assert.equal(r.stdout, '');
  });
});

test('a REFRESH run records what it found', (t) => {
  const p = project(t);
  const audit = join(p.main, '.git', 'orbit', 'refresh-audit.jsonl');
  const dir = join(p.main, 'backlog');
  const typed = 'T-TYPEDHOLD001';
  task(dir, typed, { status: 'BLOCKED', depends_on: ['T-LANDED000001'], blocked_reason: 'waits on T-LANDED000001',
    waits_for: [{ kind: 'operator', ref: 'approve the change' }] });
  liveRun(p, 'T-PLAINTODO001');
  const preview = p.run('--summary');
  assert.equal(preview.status, 0, preview.stderr);
  assert.equal(existsSync(audit), false);
  const first = p.run('--pick', typed, '--no');
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stderr, /not closable or unblockable, so not picked: T-TYPEDHOLD001/);
  assert.equal(existsSync(p.wt), false);
  task(dir, 'T-UNBLOCKME001', { status: 'TODO' });
  const second = p.run();
  assert.equal(second.status, 0, second.stderr);
  const runs = readFileSync(audit, 'utf8').trim().split('\n').map(line => JSON.parse(line));
  assert.equal(runs.length, 2);
  assert.ok(Number.isFinite(Date.parse(runs[0].at)));
  assert.deepEqual(runs[0].piles, {
    closable: { count: 2, ids: ['T-CLOSEME00001', 'T-FAILSCHECK01'] },
    unblockable: { count: 1, ids: ['T-UNBLOCKME001'] },
    unjudged: { count: 1, ids: ['T-NOCHECK00001'] },
    kept: { count: 1, ids: ['T-PLAINTODO001'] },
  });
  assert.deepEqual(runs[1].piles, { ...runs[0].piles, unblockable: { count: 0, ids: [] } });
});

test('with no terminal and no pick it prints the piles and changes nothing', (t) => {
  const p = project(t);
  const r = p.run();
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /closable · 2/);
  assert.match(r.stderr, /no terminal to pick on: nothing changed/);
  assert.equal(existsSync(p.wt), false, 'no worktree cut');
  assert.equal(p.git('-C', p.main, 'branch', '--list', 'chore/refresh-*'), '');
});

test('a pre-answered pick cuts chore/refresh-<date>, closes, unblocks, drops a failing check, and leaves the main checkout alone', (t) => {
  const p = project(t);
  const head = p.git('-C', p.main, 'rev-parse', 'HEAD');
  const r = p.run('--pick', 'T-CLOSEME00001,T-FAILSCHECK01,T-UNBLOCKME001,T-NOCHECK00001', '--no');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /not closable or unblockable, so not picked: T-NOCHECK00001/, 'an unjudged row is never picked');
  assert.match(r.stderr, /dropped T-FAILSCHECK01: AC1: `exit 3` exited 3, expected 0/);
  const branch = p.git('-C', p.main, 'branch', '--list', '--format=%(refname:short)', 'chore/refresh-*');
  assert.match(branch, /^chore\/refresh-\d{4}-\d{2}-\d{2}$/);
  const wt = join(p.wt, branch.replace(/\//g, '-'));
  assert.equal(p.git('-C', wt, 'branch', '--show-current'), branch);
  assert.equal(p.git('-C', wt, 'rev-parse', 'HEAD~1'), p.git('-C', p.main, 'rev-parse', `origin/${p.config.branches.base}`), 'one commit on fresh origin/<base>');
  assert.deepEqual(p.git('-C', wt, 'show', '--no-renames', '--name-status', '--format=', 'HEAD').split('\n').sort(), [
    'M\tbacklog/t-closeme00001.md',
    'M\tbacklog/t-unblockme001.md',
  ], 'only the task files, edited in place');
  assert.match(readFileSync(join(wt, 'backlog', 't-closeme00001.md'), 'utf8'), /^status: DONE$/m);
  assert.match(readFileSync(join(wt, 'backlog', 't-unblockme001.md'), 'utf8'), /^status: TODO$/m);
  assert.match(readFileSync(join(wt, 'backlog', 't-failscheck01.md'), 'utf8'), /^status: "IN_REVIEW"$/m, 'the failing row is untouched');
  assert.equal(p.git('-C', wt, 'status', '--porcelain'), '');
  assert.equal(p.git('-C', p.main, 'branch', '--show-current'), p.config.branches.base, 'the main checkout stays on its base');
  assert.equal(p.git('-C', p.main, 'rev-parse', 'HEAD'), head);
  assert.equal(p.git('-C', p.main, 'status', '--porcelain'), '');
  assert.equal(p.git('--git-dir', p.origin, 'branch', '--list', 'chore/refresh-*'), '', 'a no stops at the commit: nothing pushed');
  assert.equal(existsSync(p.calls), false, 'and no gh call');
  assert.match(r.stderr, new RegExp(`not pushed\\. A second REFRESH today is refused until that commit is on origin/${p.config.branches.base} or discarded`), 'the no says what the next run today will do');

  // the same day again: the day's branch carries a commit that has not landed, so its reuse is refused and it stays
  // as it is (T-MVZSK9Q8E0YG; tests/backlog-refresh-apply-resume.test.mjs has the reuse that is freshened)
  const again = p.run('--pick', 'T-CLOSEME00001,T-FAILSCHECK01', '--no');
  assert.equal(again.status, 1, again.stderr);
  assert.match(again.stderr, new RegExp(`${branch} has a commit that is not on origin/${p.config.branches.base}: \\S+ Refresh the backlog: close T-CLOSEME00001; unblock T-UNBLOCKME001`));
  assert.equal(p.git('-C', wt, 'rev-parse', 'HEAD~1'), p.git('-C', p.main, 'rev-parse', `origin/${p.config.branches.base}`), 'the refused branch keeps its one commit');
  assert.equal(p.git('-C', wt, 'status', '--porcelain'), '');
});

test('BF-MWXKY7Q30N92: an apply reads every backlog CLI answer larger than 1 MiB', (t) => {
  const p = project(t, largeAnswers);
  const r = p.run('--pick', 'T-CLOSEME00001,T-UNBLOCKME001', '--no');
  assert.equal(r.status, 0, r.stderr);
  for (const args of ['list --json', 'blockers --json', 'done T-CLOSEME00001 --json', 'status T-UNBLOCKME001 TODO --json', 'lint']) {
    assert.ok(statSync(join(p.env.HOME, `${args}.out`)).size > 1_048_576, args);
  }
  const branch = p.git('-C', p.main, 'branch', '--list', '--format=%(refname:short)', 'chore/refresh-*');
  assert.match(p.git('-C', p.main, 'show', `${branch}:backlog/t-closeme00001.md`), /^status: DONE$/m);
  assert.match(p.git('-C', p.main, 'show', `${branch}:backlog/t-unblockme001.md`), /^status: TODO$/m);
});

test('on a yes it pushes the branch, opens one PR to the base branch, waits for its checks and merges it', (t) => {
  const p = project(t);
  const r = p.run('--pick', 'T-UNBLOCKME001', '--yes');
  assert.equal(r.status, 0, r.stderr);
  const branch = p.git('-C', p.main, 'branch', '--list', '--format=%(refname:short)', 'chore/refresh-*');
  assert.equal(p.git('--git-dir', p.origin, 'rev-parse', branch), p.git('-C', join(p.wt, branch.replace(/\//g, '-')), 'rev-parse', 'HEAD'), 'pushed');
  const calls = readFileSync(p.calls, 'utf8').split('\n--end--\n').filter(Boolean);
  assert.equal(calls.length, 3, calls.join('\n'));
  assert.match(calls[0], new RegExp(`^pr create --base ${p.config.branches.base} --head ${branch} --title Refresh the backlog: unblock T-UNBLOCKME001 `));
  assert.equal(calls[1], 'pr checks https://example.invalid/pr/7 --watch --interval 60 --fail-fast');
  assert.equal(calls[2], 'pr merge https://example.invalid/pr/7 --merge');
  assert.match(r.stderr, /merged https:\/\/example.invalid\/pr\/7/);
  assert.equal(p.git('-C', p.main, 'branch', '--show-current'), p.config.branches.base);
});


test('an fzf failure at the pick is reported, not read as nothing picked', (t) => {
  const p = project(t), fzf = join(p.base, 'fake-bin', 'fzf');
  for (const picker of ['fzfPick', 'fzfProposals']) {
    const argument = picker === 'fzfPick' ? '{ closable: [{ id: "T-PICK", title: "pick" }], unblockable: [] }' : '[{ key: "proposal", line: "pick", card: "detail" }]';
    const line = picker === 'fzfPick' ? 'T-PICK\tclose\tpick' : '0\tpick';
    for (const [status, output, want] of [[2, line, null], [130, line, []], [1, line, []], [0, '', []], [0, line, [picker === 'fzfPick' ? 'T-PICK' : 'proposal']]]) {
      writeFileSync(fzf, `#!/bin/sh\ncat >/dev/null\nprintf '%s' '${output}'\nexit ${status}\n`);
      chmodSync(fzf, 0o755);
      const r = p.script(`import * as refresh from ${JSON.stringify(join(OPS, 'backlog_refresh.mjs'))}; console.log(JSON.stringify(refresh.${picker}(${argument})));`);
      if (status === 2) {
        assert.notEqual(r.status, 0, r.stderr);
        assert.match(r.stderr, /fzf[^\n]*exit(?:ed| status)?[^\n]*2/i);
      } else {
        assert.equal(r.status, 0, r.stderr);
        assert.deepEqual(JSON.parse(r.stdout), want);
      }
    }
  }
});

// BF-MWYVSJLQ6701: backlog.dir is a committed relative symlink to a tracked folder inside the checkout. Git names
// changes under the target, so REFRESH's clean check, its staging and its rollback must use the target's path.
/** Move the fixture's backlog into tasks/ and commit backlog as a relative symlink to it (or to link, if given). */
function symlinkBacklog(p, link = 'tasks') {
  p.git('-C', p.main, 'mv', 'backlog', 'tasks');
  symlinkSync(link, join(p.main, 'backlog'));
  p.git('-C', p.main, 'add', 'backlog');
  p.git('-C', p.main, 'commit', '-q', '-m', 'the backlog is an alias');
  p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
}
/** A hook every checkout of the fixture runs (worktrees share the main repository's hooks). */
function hook(p, name, body) {
  const dir = join(p.main, '.git', 'hooks');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), `#!/bin/sh\n${body}\n`);
  chmodSync(join(dir, name), 0o755);
}
const dayWorktree = (p) => join(p.wt, p.git('-C', p.main, 'branch', '--list', '--format=%(refname:short)', 'chore/refresh-*').replace(/\//g, '-'));
const originRefs = (p) => p.git('--git-dir', p.origin, 'for-each-ref', '--format=%(refname) %(objectname)');

test('refresh through a backlog symlink', async (t) => {
  await t.test('a yes stages and publishes only the canonical target task paths', (t) => {
    const p = project(t);
    symlinkBacklog(p);
    const r = p.run('--pick', 'T-CLOSEME00001,T-UNBLOCKME001', '--yes');
    assert.equal(r.status, 0, r.stderr);
    const wt = dayWorktree(p);
    assert.deepEqual(p.git('-C', wt, 'show', '--no-renames', '--name-status', '--format=', 'HEAD').split('\n').sort(), [
      'M\ttasks/t-closeme00001.md',
      'M\ttasks/t-unblockme001.md',
    ], 'only the target task files, edited in place');
    assert.equal(readlinkSync(join(wt, 'backlog')), 'tasks', 'the alias stays a symlink');
    assert.match(readFileSync(join(wt, 'tasks', 't-closeme00001.md'), 'utf8'), /^status: DONE$/m);
    assert.match(readFileSync(join(wt, 'tasks', 't-unblockme001.md'), 'utf8'), /^status: TODO$/m);
    assert.equal(p.git('-C', wt, 'status', '--porcelain'), '');
    const branch = p.git('-C', wt, 'branch', '--show-current');
    assert.equal(p.git('--git-dir', p.origin, 'rev-parse', branch), p.git('-C', wt, 'rev-parse', 'HEAD'), 'pushed');
    const calls = readFileSync(p.calls, 'utf8').split('\n--end--\n').filter(Boolean);
    assert.equal(calls.length, 3, calls.join('\n'));
    assert.match(calls[0], /^pr create .*--title Refresh the backlog: close T-CLOSEME00001; unblock T-UNBLOCKME001 /);
    assert.equal(calls[2], 'pr merge https://example.invalid/pr/7 --merge');
  });

  await t.test('a failure before publication restores the target task bytes and index, and a retry then lands', (t) => {
    const p = project(t);
    symlinkBacklog(p);
    const remote = originRefs(p);
    const was = Object.fromEntries(['t-closeme00001.md', 't-unblockme001.md'].map((f) => [f, readFileSync(join(p.main, 'tasks', f), 'utf8')]));
    // Refuse the commit after the task files are staged, and leave a change of its own outside the backlog.
    hook(p, 'pre-commit', "echo 'not a task' > stray.txt\necho 'fixture: the pre-commit hook refuses' >&2\nexit 1");
    const r = p.run('--pick', 'T-CLOSEME00001,T-UNBLOCKME001', '--yes');
    assert.equal(r.status, 1, r.stderr);
    const wt = dayWorktree(p);
    assert.match(r.stderr, /stopped at git commit; rolled back T-CLOSEME00001, T-UNBLOCKME001 .*restored tasks\/t-closeme00001\.md, tasks\/t-unblockme001\.md/, r.stderr);
    assert.match(r.stderr, /still uncommitted there, outside this rollback: stray\.txt/, 'an unrelated change is named and left');
    for (const [f, text] of Object.entries(was)) assert.equal(readFileSync(join(wt, 'tasks', f), 'utf8'), text, `${f} is back as it was`);
    assert.equal(p.git('-C', wt, 'diff', '--cached', '--name-only'), '', 'nothing stays staged');
    assert.equal(p.git('-C', wt, 'status', '--porcelain'), '?? stray.txt', 'only the unrelated file is left');
    assert.equal(p.git('-C', wt, 'rev-parse', 'HEAD'), p.git('-C', p.main, 'rev-parse', `origin/${p.config.branches.base}`), 'nothing committed');
    assert.equal(existsSync(p.calls), false, 'no publication');
    assert.equal(originRefs(p), remote, 'the remote is unchanged');

    // The retry reuses the day worktree once the operator has cleared what was not REFRESH's.
    rmSync(join(p.main, '.git', 'hooks', 'pre-commit'));
    rmSync(join(wt, 'stray.txt'));
    const again = p.run('--pick', 'T-CLOSEME00001,T-UNBLOCKME001', '--no');
    assert.equal(again.status, 0, again.stderr);
    assert.deepEqual(p.git('-C', wt, 'show', '--no-renames', '--name-status', '--format=', 'HEAD').split('\n').sort(), [
      'M\ttasks/t-closeme00001.md',
      'M\ttasks/t-unblockme001.md',
    ]);
    assert.equal(p.git('-C', wt, 'status', '--porcelain'), '');
  });

  await t.test('a target task already changed in the day worktree is refused before anything is applied', (t) => {
    const p = project(t);
    symlinkBacklog(p);
    const remote = originRefs(p);
    // The change lands as the day worktree is checked out, after the freshen's own clean check.
    hook(p, 'post-checkout', "printf 'someone else\\n' >> tasks/t-plaintodo001.md");
    const r = p.run('--pick', 'T-CLOSEME00001', '--yes');
    assert.equal(r.status, 1, r.stderr);
    const wt = dayWorktree(p);
    assert.match(r.stderr, /has uncommitted changes under backlog \(tasks\/t-plaintodo001\.md\): nothing applied/, r.stderr);
    assert.match(readFileSync(join(wt, 'tasks', 't-plaintodo001.md'), 'utf8'), /someone else\n$/, 'the change is kept');
    assert.match(readFileSync(join(wt, 'tasks', 't-closeme00001.md'), 'utf8'), /^status: "IN_REVIEW"$/m, 'nothing applied');
    assert.equal(p.git('-C', wt, 'status', '--porcelain'), 'M tasks/t-plaintodo001.md');
    assert.equal(existsSync(p.calls), false, 'no publication');
    assert.equal(originRefs(p), remote, 'the remote is unchanged');
  });

  await t.test('a link that escapes the checkout is refused without publication', (t) => {
    const p = project(t);
    const outside = join(p.base, 'outside');
    p.git('-C', p.main, 'mv', 'backlog', 'tasks');
    cpSync(join(p.main, 'tasks'), outside, { recursive: true });
    symlinkSync('../outside', join(p.main, 'backlog'));
    p.git('-C', p.main, 'add', 'backlog');
    p.git('-C', p.main, 'commit', '-q', '-m', 'the backlog escapes');
    p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
    const remote = originRefs(p);
    const r = p.run('--pick', 'T-CLOSEME00001', '--yes');
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /escapes/, r.stderr);
    assert.match(readFileSync(join(outside, 't-closeme00001.md'), 'utf8'), /^status: "IN_REVIEW"$/m, 'nothing written outside');
    assert.equal(existsSync(p.calls), false, 'no publication');
    assert.equal(originRefs(p), remote, 'the remote is unchanged');
  });
});
