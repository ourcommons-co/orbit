// High-tier independent seat hold for drains (T-MXAAXVHL1WFT, docs/DRAIN.md, docs/ROUTER.md).
// Drives:
//   - plugin/lib/rule-guard.mjs judge() over fixture seat records and a stub `orbit router severity` + `gh` on PATH
//     with a temporary HOME and withoutOrbitEnv (AC1, AC6, failure modes);
//   - ops/drain.mjs and ops/pm.mjs as child processes on scratch repositories with stubs for `orbit` and `gh`
//     (AC2, AC3, AC6, failure modes);
//   - ops/land.mjs as a child process under landing.authority: lander (AC7).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { context, judge } from '../plugin/lib/rule-guard.mjs';
import { autonomy, switchFile, yoloRules } from '../plugin/lib/autonomy.mjs';
import { inspectSeatRecord, landSeatHoldsPath, seatRecordFile, seatStoreDir } from '../plugin/lib/drain-seat.mjs';
import { noteFor } from '../ops/drain.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { drainProject, outcomes } from './helpers/drain-fixture.mjs';
import { project } from './helpers/backlog-fixture.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { SESSION_PREFIX } from '../plugin/lib/worktree-owner.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const PM = join(ROOT, 'ops', 'pm.mjs');
const LAND = join(ROOT, 'ops', 'land.mjs');
const LAND_GH_STUB = join(ROOT, 'tests', 'fixtures', 'land', 'gh-land-stub.mjs');
const GREEN = [{ name: 'ci-ok', status: 'COMPLETED', conclusion: 'SUCCESS' }];
const OLD_TIME = new Date(Date.now() - 30 * 60_000).toISOString();

const toolDir = (name) => {
  const r = spawnExited('which', [name], { encoding: 'utf8' });
  return r.status === 0 && r.stdout.trim() ? dirname(r.stdout.trim()) : '/usr/bin';
};
const GIT_DIR = toolDir('git');
const NODE_DIR = dirname(process.execPath);

const GIT_ENV = hermeticEnv({ GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' });

const git = (cwd, ...args) => {
  const r = spawnExited(
    'git',
    ['-C', cwd, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.com', '-c', 'commit.gpgsign=false', ...args],
    { env: GIT_ENV, encoding: 'utf8' },
  );
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};

/** Write a schema-valid seat record into <main>/.orbit/router/seat/pr-<pr>-<head>.json. */
function writeSeatRecord(main, { pr, headSha, verdict = 'accept', tier = 'high', unavailableReason = null, findings = [], summary = 'seat summary' }) {
  const dir = seatStoreDir(main);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = seatRecordFile(main, pr, headSha);
  const record = {
    version: 1,
    pr,
    head_sha: headSha.toLowerCase(),
    base_sha: null,
    merge_base: null,
    tasks: [],
    contract_hash: null,
    tier,
    severity_reasons: [],
    author: { harness: 'claude', provider: 'anthropic', source: 'fixture' },
    reviewer: verdict === 'unavailable' ? null : { harness: 'codex', provider: 'openai', model: 'stub', effort: null, profile: null },
    verdict,
    unavailable_reason: unavailableReason,
    summary,
    findings,
    caps: { max_budget_usd: 1, max_cost_share: 0.1, unit_cost_usd: null, effective_budget_usd: 1, timeout_seconds: 600, observed_cost_usd: null, elapsed_ms: 10 },
    recorded_at: new Date().toISOString(),
    hidden: true,
    holds_nothing: true,
  };
  writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`, { mode: 0o600 });
  chmodSync(file, 0o600);
  return file;
}

/**
 * Scratch adopted repository with temporary HOME, withoutOrbitEnv, and PATH stubs for `orbit router severity` and `gh`.
 */
function guardFixture(t, { seatEnabled = true, landing = { authority: 'agents' } } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-seat-guard-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const main = join(root, 'repo');
  const home = join(root, 'home');
  const bin = join(root, 'bin');
  const stubDir = join(root, 'stub');
  mkdirSync(main, { recursive: true });
  mkdirSync(home, { recursive: true });
  mkdirSync(bin, { recursive: true });
  mkdirSync(stubDir, { recursive: true });

  git(main, 'init', '-q', '-b', 'main'); hermeticGit(main);
  adoptFixture(main, {
    base: 'main',
    backlog: false,
    chain: false,
    adapter: false,
    extra: {
      landing,
      yolo: { migrations: 'none' },
      router: {
        severity: { high: ['guards/**'], medium: ['migrations/**'] },
        seat: { enabled: seatEnabled },
      },
    },
  });
  writeFileSync(join(main, 'README.md'), '# fixture\n');
  git(main, 'add', '.');
  git(main, 'commit', '-q', '-m', 'init');
  const baseSha = git(main, 'rev-parse', 'HEAD');

  const wt = join(main, '.claude', 'worktrees', 'feat-t-1');
  git(main, 'worktree', 'add', '-q', '-b', 'feat/t-1', wt);
  git(main, 'worktree', 'lock', '--reason', `${SESSION_PREFIX}S1`, wt);
  writeFileSync(join(wt, 'work.txt'), 'v1\n');
  git(wt, 'add', 'work.txt');
  git(wt, 'commit', '-q', '-m', 'v1');
  const head1 = git(wt, 'rev-parse', 'HEAD');
  writeFileSync(join(wt, 'work.txt'), 'v2\n');
  git(wt, 'add', 'work.txt');
  git(wt, 'commit', '-q', '-m', 'v2');
  const head2 = git(wt, 'rev-parse', 'HEAD');

  // Stub `orbit`: serves `orbit router severity` from <stubDir>/severity.json.
  writeFileSync(join(bin, 'orbit'), `#!/usr/bin/env node
import { readFileSync } from 'node:fs';
const argv = process.argv.slice(2);
if (argv[0] !== 'router' || argv[1] !== 'severity') { console.error('unexpected orbit call: ' + argv.join(' ')); process.exit(2); }
const cfg = JSON.parse(readFileSync(${JSON.stringify(join(stubDir, 'severity.json'))}, 'utf8'));
if (cfg.raw !== undefined) { process.stdout.write(cfg.raw); process.exit(cfg.exit ?? 0); }
if (cfg.fail) { console.error(cfg.stderr ?? 'severity failed'); process.exit(cfg.exit ?? 2); }
const tier = cfg.byHead?.[argv[3]] ?? cfg.tier ?? 'high';
console.log(JSON.stringify({
  tier,
  base: argv[2],
  head: argv[3],
  merge_base: argv[2],
  reasons: [],
  logged: [],
  unknown: tier === 'unknown' ? [{ code: 'unreadable', detail: 'stub unknown tier' }] : [],
  lists: { configured: true, high: 1, medium: 1 },
}));
`, { mode: 0o755 });

  // Stub `gh`: serves `gh pr view` and `gh pr checks` from <stubDir>/gh.json.
  writeFileSync(join(bin, 'gh'), `#!/usr/bin/env node
import { readFileSync } from 'node:fs';
const argv = process.argv.slice(2);
const cfg = JSON.parse(readFileSync(${JSON.stringify(join(stubDir, 'gh.json'))}, 'utf8'));
if (argv[0] === 'pr' && argv[1] === 'view') {
  if (cfg.viewFail) { console.error(cfg.viewStderr ?? 'gh pr view failed'); process.exit(1); }
  const target = argv[2] && !argv[2].startsWith('-') ? String(argv[2]).replace(/^#/, '') : null;
  const pr = (target && cfg.prs?.[target]) ?? cfg.defaultPr ?? null;
  if (!pr) { console.error('no PR'); process.exit(1); }
  console.log(JSON.stringify(pr));
  process.exit(0);
}
if (argv[0] === 'pr' && argv[1] === 'checks') {
  if (argv.includes('--required')) {
    console.log(JSON.stringify(cfg.requiredChecks ?? [{ name: 'ci-ok', bucket: 'pass' }]));
    process.exit(0);
  }
  console.log(JSON.stringify(cfg.checks ?? [{ name: 'ci-ok', bucket: 'pass' }]));
  process.exit(0);
}
console.error('unexpected gh call: ' + argv.join(' '));
process.exit(1);
`, { mode: 0o755 });

  const setSeverity = (data) => writeFileSync(join(stubDir, 'severity.json'), JSON.stringify(data));
  const setGh = (data) => writeFileSync(join(stubDir, 'gh.json'), JSON.stringify(data));
  const setConfig = (patch) => {
    const file = join(main, '.orbit', 'config.json');
    const cur = JSON.parse(readFileSync(file, 'utf8'));
    writeFileSync(file, `${JSON.stringify({ ...cur, ...patch }, null, 2)}\n`);
  };
  const baseEnv = {
    ...withoutOrbitEnv(),
    HOME: home,
    PATH: [bin, NODE_DIR, GIT_DIR, '/usr/bin', '/bin'].join(delimiter),
  };
  const runJudge = (command, { drainId = undefined, cwd = wt, extraEnv = {} } = {}) => {
    const env = { ...baseEnv, ...(drainId !== undefined ? { ORBIT_DRAIN_ID: drainId } : {}), ...extraEnv };
    return judge(
      { tool_name: 'Bash', tool_input: { command }, cwd, session_id: 'S1' },
      context({ cwd, session: 'S1', env, home }),
    );
  };
  return { root, main, home, wt, baseSha, head1, head2, baseEnv, setSeverity, setGh, setConfig, runJudge };
}

function configureSeatDrainProject(p, { seatEnabled = true, landing = { authority: 'agents' }, high = ['guards/**'], medium = ['migrations/**'] } = {}) {
  const cfgPath = join(p.main, '.orbit', 'config.json');
  const cur = JSON.parse(readFileSync(cfgPath, 'utf8'));
  const next = {
    ...cur,
    landing,
    router: {
      ...(cur.router ?? {}),
      severity: { high, medium },
      seat: { enabled: seatEnabled },
    },
  };
  writeFileSync(cfgPath, `${JSON.stringify(next, null, 2)}\n`);
  p.git('-C', p.main, 'add', '.orbit/config.json');
  p.git('-C', p.main, 'commit', '-q', '-m', 'configure independent seat and severity');
  p.git('-C', p.main, 'push', '-q', 'origin', p.config.branches.base);
}

// ── AC1 & AC6 (rule guard + failure modes) ──

test('BF-MXCN7LLT76X0: fixture git helper commits with explicit hermetic author identity regardless of host gitconfig', (t) => {
  const f = guardFixture(t, { seatEnabled: true });
  assert.equal(git(f.main, 'show', '-s', '--format=%an <%ae> | %cn <%ce>', 'HEAD'), 'Fixture <fixture@example.com> | Fixture <fixture@example.com>');
  assert.equal(git(f.wt, 'show', '-s', '--format=%an <%ae> | %cn <%ce>', 'HEAD'), 'Fixture <fixture@example.com> | Fixture <fixture@example.com>');
  writeFileSync(join(f.wt, 'unconfigured.txt'), 'x\n');
  git(f.wt, 'add', 'unconfigured.txt');
  const bare = spawnExited('git', ['-C', f.wt, '-c', 'user.useConfigOnly=true', 'commit', '-q', '-m', 'no-ident'], {
    env: GIT_ENV,
    encoding: 'utf8',
  });
  assert.notEqual(bare.status, 0, 'bare git commit without fixture author identity must fail when config-only is enforced');
});

test('AC1: rule guard refuses High-tier drain gh pr merge (with and without --auto) until exact-head accept; allows Medium, Routine, non-drain and seat-off', (t) => {
  const f = guardFixture(t, { seatEnabled: true });
  const pr42 = { number: 42, headRefOid: f.head1, baseRefName: 'main', baseRefOid: f.baseSha, headRefName: 'feat/t-1', mergeStateStatus: 'CLEAN' };
  f.setGh({ defaultPr: pr42, prs: { '42': pr42 } });
  f.setSeverity({ tier: 'high' });

  // High-tier without any seat record: refuses both direct merge and --auto merge (and branch-inferred merge).
  const directRefusal = f.runJudge('gh pr merge 42 --merge --delete-branch', { drainId: 'en-demo' });
  assert.match(directRefusal ?? '', /PR #42.*High-tier.*no accept record/i);
  const autoRefusal = f.runJudge('gh pr merge 42 --auto --merge --delete-branch', { drainId: 'en-demo' });
  assert.match(autoRefusal ?? '', /PR #42.*High-tier.*no accept record/i);
  const inferredRefusal = f.runJudge('gh pr merge --auto --merge --delete-branch', { drainId: 'en-demo' });
  assert.match(inferredRefusal ?? '', /PR #42.*High-tier.*no accept record/i);
  // Disabling auto-merge is not a merge and remains allowed.
  assert.equal(f.runJudge('gh pr merge 42 --disable-auto', { drainId: 'en-demo' }), null);

  // Reject verdict refuses and NEVER leaks findings or summary to the author.
  writeSeatRecord(f.main, {
    pr: 42,
    headSha: f.head1,
    verdict: 'reject',
    summary: 'SECRET_SUMMARY_DO_NOT_LEAK',
    findings: [{ id: 'SF-000000000001', severity: 'high', category: 'guard', file: 'guards/x.mjs', line: 7, criterion: 'AC1', title: 'SECRET_FINDING_TITLE', detail: 'SECRET_FINDING_DETAIL', evidence: 'SECRET_EVIDENCE' }],
  });
  const rejectRefusal = f.runJudge('gh pr merge 42 --auto --merge --delete-branch', { drainId: 'en-demo' });
  assert.match(rejectRefusal ?? '', /verdict is reject/);
  for (const secret of ['SECRET_SUMMARY_DO_NOT_LEAK', 'SECRET_FINDING_TITLE', 'SECRET_FINDING_DETAIL', 'SECRET_EVIDENCE']) {
    assert.ok(!rejectRefusal.includes(secret), `guard refusal leaked ${secret}`);
  }

  // Unavailable verdict refuses: unavailable never counts as accepted.
  rmSync(seatRecordFile(f.main, 42, f.head1));
  writeSeatRecord(f.main, {
    pr: 42,
    headSha: f.head1,
    verdict: 'unavailable',
    unavailableReason: { code: 'no-eligible-reviewer', detail: 'no cross-provider reviewer' },
  });
  const unavailRefusal = f.runJudge('gh pr merge 42 --auto --merge --delete-branch', { drainId: 'en-demo' });
  assert.match(unavailRefusal ?? '', /verdict is unavailable.*no-eligible-reviewer.*never counts as accepted/);

  // Accept verdict for the exact (42, head1) allows both direct and --auto merge.
  rmSync(seatRecordFile(f.main, 42, f.head1));
  writeSeatRecord(f.main, { pr: 42, headSha: f.head1, verdict: 'accept' });
  assert.equal(f.runJudge('gh pr merge 42 --merge --delete-branch', { drainId: 'en-demo' }), null);
  assert.equal(f.runJudge('gh pr merge 42 --auto --merge --delete-branch', { drainId: 'en-demo' }), null);

  // Medium and Routine heads are allowed without any seat record.
  rmSync(seatRecordFile(f.main, 42, f.head1));
  for (const tier of ['medium', 'routine']) {
    f.setSeverity({ tier });
    assert.equal(f.runJudge('gh pr merge 42 --merge --delete-branch', { drainId: 'en-demo' }), null, `${tier} direct merge allowed`);
    assert.equal(f.runJudge('gh pr merge 42 --auto --merge --delete-branch', { drainId: 'en-demo' }), null, `${tier} --auto merge allowed`);
  }

  // Non-drain session (no ORBIT_DRAIN_ID and no durable drain membership) is unchanged even on High.
  f.setSeverity({ tier: 'high' });
  assert.equal(f.runJudge('gh pr merge 42 --merge --delete-branch'), null);
  assert.equal(f.runJudge('gh pr merge 42 --auto --merge --delete-branch'), null);

  // Seat off in project config is unchanged even inside a drain on High.
  f.setConfig({ router: { severity: { high: ['guards/**'], medium: ['migrations/**'] }, seat: { enabled: false } } });
  assert.equal(f.runJudge('gh pr merge 42 --merge --delete-branch', { drainId: 'en-demo' }), null);
  assert.equal(f.runJudge('gh pr merge 42 --auto --merge --delete-branch', { drainId: 'en-demo' }), null);
});

test('AC1 & AC2 failure modes: older-head accept, unreadable seat store, failing/unknown severity, and unreadable PR head all fail closed', (t) => {
  const f = guardFixture(t, { seatEnabled: true });
  const prAt = (head) => ({ number: 42, headRefOid: head, baseRefName: 'main', baseRefOid: f.baseSha, headRefName: 'feat/t-1', mergeStateStatus: 'CLEAN' });
  f.setSeverity({ tier: 'high' });

  // 1. Accept record for an older head never authorises a newer head.
  writeSeatRecord(f.main, { pr: 42, headSha: f.head1, verdict: 'accept' });
  f.setGh({ defaultPr: prAt(f.head2), prs: { '42': prAt(f.head2) } });
  assert.match(f.runJudge('gh pr merge 42 --auto --merge --delete-branch', { drainId: 'en-demo' }) ?? '', /no accept record for this exact head/);

  // 2. Corrupt JSON in the seat record fails closed.
  writeFileSync(seatRecordFile(f.main, 42, f.head2), '{broken json', { mode: 0o600 });
  assert.match(f.runJudge('gh pr merge 42 --auto --merge --delete-branch', { drainId: 'en-demo' }) ?? '', /seat store could not be read/);

  // 3. Mismatched pr / schema inside the seat record fails closed.
  writeFileSync(seatRecordFile(f.main, 42, f.head2), JSON.stringify({ version: 1, pr: 99, head_sha: f.head2, tier: 'high', verdict: 'accept', findings: [], recorded_at: new Date().toISOString(), hidden: true }), { mode: 0o600 });
  assert.match(f.runJudge('gh pr merge 42 --auto --merge --delete-branch', { drainId: 'en-demo' }) ?? '', /seat store could not be read/);

  // 4. Unreadable seat store directory (chmod 000) fails closed.
  rmSync(seatRecordFile(f.main, 42, f.head2));
  const sDir = seatStoreDir(f.main);
  chmodSync(sDir, 0o000);
  t.after(() => { try { chmodSync(sDir, 0o700); } catch { /* removed */ } });
  assert.match(f.runJudge('gh pr merge 42 --auto --merge --delete-branch', { drainId: 'en-demo' }) ?? '', /seat store could not be read/);
  chmodSync(sDir, 0o700);

  // 5. Seat store path replaced with a regular file (ENOTDIR) fails closed.
  rmSync(sDir, { recursive: true, force: true });
  writeFileSync(sDir, 'not a dir');
  assert.match(f.runJudge('gh pr merge 42 --auto --merge --delete-branch', { drainId: 'en-demo' }) ?? '', /seat store could not be read/);
  rmSync(sDir, { force: true });

  // 6. Failing severity command (non-zero exit, invalid JSON, or unknown tier) fails closed as High.
  f.setSeverity({ fail: true, stderr: 'git exploded' });
  assert.match(f.runJudge('gh pr merge 42 --auto --merge --delete-branch', { drainId: 'en-demo' }) ?? '', /failing closed as High-tier/);
  f.setSeverity({ raw: 'not-json', exit: 0 });
  assert.match(f.runJudge('gh pr merge 42 --auto --merge --delete-branch', { drainId: 'en-demo' }) ?? '', /failing closed as High-tier/);
  f.setSeverity({ tier: 'unknown' });
  assert.match(f.runJudge('gh pr merge 42 --auto --merge --delete-branch', { drainId: 'en-demo' }) ?? '', /failing closed as High-tier/);

  // 7. Unreadable PR head (gh pr view fails) fails closed.
  f.setSeverity({ tier: 'routine' });
  f.setGh({ viewFail: true, viewStderr: 'gh: network down' });
  assert.match(f.runJudge('gh pr merge 42 --auto --merge --delete-branch', { drainId: 'en-demo' }) ?? '', /cannot read pull request head.*failing closed/);
});

test('AC6 (guard): durable drain state holds a member PR whatever ORBIT_DRAIN_ID the merging session has', (t) => {
  const f = guardFixture(t, { seatEnabled: true });
  const pr55 = { number: 55, headRefOid: f.head1, baseRefName: 'main', baseRefOid: f.baseSha, headRefName: 'feat/t-1', mergeStateStatus: 'CLEAN' };
  const pr99 = { number: 99, headRefOid: f.head1, baseRefName: 'main', baseRefOid: f.baseSha, headRefName: 'feat/unrelated', mergeStateStatus: 'CLEAN' };
  f.setGh({ defaultPr: pr55, prs: { '55': pr55, '99': pr99 } });
  f.setSeverity({ tier: 'high' });

  // Record PR #55 durably in drain state.
  const drainDir = join(f.main, '.orbit', 'drain', 'en-durable');
  mkdirSync(drainDir, { recursive: true });
  writeFileSync(join(drainDir, 'drain.json'), JSON.stringify({
    id: 'en-durable',
    initiative: 'EN-DURABLE',
    member_prs: { '55': { pr: 55, task: 'T-1', branch: 'feat/t-1', head_sha: f.head1, base_sha: f.baseSha, state: 'OPEN' } },
  }, null, 2));

  // Unset ORBIT_DRAIN_ID and a different ORBIT_DRAIN_ID are BOTH refused on durable member PR #55.
  assert.match(f.runJudge('gh pr merge 55 --auto --merge --delete-branch') ?? '', /PR #55.*no accept record/);
  assert.match(f.runJudge('gh pr merge 55 --merge --delete-branch', { drainId: '' }) ?? '', /PR #55.*no accept record/);
  assert.match(f.runJudge('gh pr merge 55 --auto --merge --delete-branch', { drainId: 'en-other' }) ?? '', /PR #55.*no accept record/);

  // Unrelated PR #99 outside a drain is NOT held.
  assert.equal(f.runJudge('gh pr merge 99 --auto --merge --delete-branch'), null);

  // Accepting head1 authorises head1, and moving PR #55 to head2 invalidates it again.
  writeSeatRecord(f.main, { pr: 55, headSha: f.head1, verdict: 'accept' });
  assert.equal(f.runJudge('gh pr merge 55 --auto --merge --delete-branch'), null);
  f.setGh({ defaultPr: { ...pr55, headRefOid: f.head2 }, prs: { '55': { ...pr55, headRefOid: f.head2 } } });
  assert.match(f.runJudge('gh pr merge 55 --auto --merge --delete-branch') ?? '', /no accept record for this exact head/);
});

test('worker brief lines: autonomy yoloRules and drain noteFor carry held-merge guidance only when the seat is enabled', (t) => {
  const f = guardFixture(t, { seatEnabled: true, landing: { authority: 'agents' } });
  const sw = switchFile(f.baseEnv, f.home);
  mkdirSync(dirname(sw), { recursive: true });
  writeFileSync(sw, JSON.stringify({ [f.main]: { since: '2026-12-07T00:00:00Z' } }));

  const inDrain = autonomy(f.main, { env: { ...f.baseEnv, ORBIT_DRAIN_ID: 'en-1' }, home: f.home });
  assert.equal(inDrain.seatHold, true);
  assert.match(yoloRules(inDrain), /orbit router seat run <n>/);
  const outsideDrain = autonomy(f.main, { env: f.baseEnv, home: f.home });
  assert.equal(outsideDrain.seatHold, false);
  assert.doesNotMatch(yoloRules(outsideDrain), /orbit router seat run/);

  const landerDrain = yoloRules({ ...inDrain, landing: 'lander', seatHold: true });
  assert.match(landerDrain, /orbit land.*holds High-tier heads/);

  const agentsNote = noteFor({ drain: { id: 'en-1', initiative: 'EN-1' }, task: 'T-1', attempt: 1, grantFile: 'docs/GRANT.md', landing: { authority: 'agents' }, seatEnabled: true });
  assert.match(agentsNote, /orbit router seat run <n>/);
  const landerNote = noteFor({ drain: { id: 'en-1', initiative: 'EN-1' }, task: 'T-1', attempt: 1, grantFile: 'docs/GRANT.md', landing: { authority: 'lander' }, seatEnabled: true });
  assert.match(landerNote, /orbit land.*holds High-tier heads/);
  const offNote = noteFor({ drain: { id: 'en-1', initiative: 'EN-1' }, task: 'T-1', attempt: 1, grantFile: 'docs/GRANT.md', landing: { authority: 'agents' }, seatEnabled: false });
  assert.doesNotMatch(offNote, /independent seat/);
});

// ── AC2: seat_rejected, seat_unavailable, and orbit pm status --json Needs you ──

test('AC2: drain blocks High-tier members with seat_rejected and seat_unavailable in REPORT.md/report.json and surfaces them under Needs you in orbit pm status --json', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'rej' }, { key: 'unavail' }, { key: 'after', deps: ['rej'] }] });
  configureSeatDrainProject(p, { seatEnabled: true, landing: { authority: 'agents' } });

  p.plan({
    rej: [{ land: false, pr: 'open', prNumber: 301, files: { 'guards/a.mjs': 'export const a = 1;\n' } }],
    unavail: [{ land: false, pr: 'open', prNumber: 302, files: { 'guards/b.mjs': 'export const b = 2;\n' } }],
  });
  p.put('seat-plan.json', JSON.stringify({
    '301': { verdict: 'reject', summary: 'SECRET_SUMMARY', findings: [{ id: 'SF-111111111111', severity: 'high', category: 'guard', file: 'guards/a.mjs', line: 1, criterion: 'AC1', title: 'Guard weakened', detail: 'bad change', evidence: 'line 1' }] },
    '302': { verdict: 'unavailable', unavailable_reason: { code: 'no-eligible-reviewer', detail: 'no cross-provider reviewer available' } },
  }));

  const r = await p.drain(['--json']);
  assert.equal(r.status, 1, `expected exit 1 on blocked drain; stderr:\n${r.stderr}`);
  const out = JSON.parse(r.stdout);
  assert.equal(out.complete, false);
  assert.deepEqual(outcomes(p, out), { landed: [], blocked: ['after', 'rej', 'unavail'], failed: [], pending: [] });

  const rejEntry = out.blocked.find((b) => b.id === p.ids.rej);
  const unavailEntry = out.blocked.find((b) => b.id === p.ids.unavail);
  const rejPr = JSON.parse(readFileSync(join(p.base, 'prs', '301.json'), 'utf8'));
  const unavailPr = JSON.parse(readFileSync(join(p.base, 'prs', '302.json'), 'utf8'));

  assert.equal(rejEntry.reasons[0].code, 'seat_rejected');
  assert.equal(rejEntry.reasons[0].pr, 301);
  assert.equal(rejEntry.reasons[0].head, rejPr.headRefOid);
  assert.equal(unavailEntry.reasons[0].code, 'seat_unavailable');
  assert.equal(unavailEntry.reasons[0].pr, 302);
  assert.equal(unavailEntry.reasons[0].head, unavailPr.headRefOid);
  assert.equal(unavailEntry.reasons[0].reason, 'no-eligible-reviewer');

  // Durable membership recorded in drain.json.
  const meta = p.json('drain.json');
  assert.equal(meta.member_prs['301'].task, p.ids.rej);
  assert.equal(meta.member_prs['301'].head_sha, rejPr.headRefOid);
  assert.equal(meta.member_prs['302'].task, p.ids.unavail);

  // REPORT.md names both codes, PR numbers, and heads.
  const md = readFileSync(join(p.dir, 'REPORT.md'), 'utf8');
  assert.ok(md.includes('seat_rejected') && md.includes('#301') && md.includes(rejPr.headRefOid), md);
  assert.ok(md.includes('seat_unavailable') && md.includes('#302') && md.includes(unavailPr.headRefOid), md);

  // orbit pm status --offline --json surfaces both under needsYou as drain escalations.
  const pmRes = spawnExited(process.execPath, [PM, 'status', '--offline', '--json'], {
    cwd: p.main,
    env: withoutOrbitEnv(p.env),
    encoding: 'utf8',
  });
  assert.equal(pmRes.status, 0, pmRes.stderr);
  const snap = JSON.parse(pmRes.stdout);
  const seatItems = snap.needsYou.filter((n) => n.kind === 'drain-seat');
  assert.equal(seatItems.length, 2, JSON.stringify(snap.needsYou));
  const pmRej = seatItems.find((n) => n.code === 'seat_rejected');
  const pmUnavail = seatItems.find((n) => n.code === 'seat_unavailable');
  assert.equal(pmRej.pr, 301);
  assert.equal(pmRej.head, rejPr.headRefOid);
  assert.equal(pmRej.urgency, 'high');
  assert.equal(pmUnavail.pr, 302);
  assert.equal(pmUnavail.head, unavailPr.headRefOid);
});

test('AC2 failure modes in drain: spend cap, failing severity command, unreadable seat store, and failed seat command all report seat_unavailable', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'cap' }, { key: 'sevfail' }, { key: 'corrupt' }, { key: 'seatfail' }] });
  configureSeatDrainProject(p, { seatEnabled: true, landing: { authority: 'agents' } });

  p.plan({
    cap: [{ land: false, pr: 'open', prNumber: 401, files: { 'guards/cap.mjs': 'export const c = 1;\n' } }],
    sevfail: [{ land: false, pr: 'open', prNumber: 402, files: { 'src/plain.mjs': 'export const p = 1;\n' } }],
    corrupt: [{ land: false, pr: 'open', prNumber: 403, files: { 'guards/corrupt.mjs': 'export const x = 1;\n' } }],
    seatfail: [{ land: false, pr: 'open', prNumber: 404, files: { 'guards/fail.mjs': 'export const y = 1;\n' } }],
  });
  // Fail severity for sevfail's head (using default fail on unknown? Use a dynamic plan: cap/corrupt/seatfail are real High, while sevfail gets tier: unknown).
  // Use severity.json only for sevfail by letting cap/corrupt/seatfail be high via stub or real severity:
  p.put('severity.json', JSON.stringify({ default: { tier: 'unknown' } }));
  p.put('seat-plan.json', JSON.stringify({
    '401': { verdict: 'unavailable', unavailable_reason: { code: 'spend-cap', detail: 'effective budget cap hit' } },
    '402': { verdict: 'unavailable', tier: 'unknown', unavailable_reason: { code: 'tier-unknown', detail: 'severity tier is unknown' } },
    '403': { corrupt: true },
    '404': { fail: true, stderr: 'seat runner crashed' },
  }));

  const r = await p.drain(['--workers', '2', '--json']);
  assert.equal(r.status, 1, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.deepEqual(outcomes(p, out), { landed: [], blocked: ['cap', 'corrupt', 'seatfail', 'sevfail'], failed: [], pending: [] });
  for (const [key, expectedReason] of [['cap', 'spend-cap'], ['sevfail', 'tier-unknown'], ['corrupt', 'seat-store-unreadable'], ['seatfail', 'seat-run-failed']]) {
    const entry = out.blocked.find((b) => b.id === p.ids[key]);
    assert.equal(entry.reasons[0].code, 'seat_unavailable', `${key}: ${JSON.stringify(entry.reasons)}`);
    assert.equal(entry.reasons[0].reason, expectedReason, `${key}: ${JSON.stringify(entry.reasons)}`);
  }
});

// ── AC3: seat_bypassed ──

test('AC3: High-tier member PR merged with no accept record for its merged head is reported as seat_bypassed; Routine and accepted High are not', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'bypassed' }, { key: 'routine' }, { key: 'stale' }, { key: 'accepted' }] });
  configureSeatDrainProject(p, { seatEnabled: true, landing: { authority: 'agents' } });

  // bypassed & routine merge immediately (simulating Mirror / no hooks).
  // stale & accepted stay open first so we can write an older-head accept for stale and an exact-head accept for accepted, then merge both.
  p.plan({
    bypassed: [{ land: true, prNumber: 501, files: { 'guards/bypass.mjs': 'export const b = 1;\n' } }],
    routine: [{ land: true, prNumber: 502, files: { 'src/routine.mjs': 'export const r = 1;\n' } }],
    stale: [{ land: false, pr: 'open', prNumber: 503, files: { 'guards/stale.mjs': 'export const s = 1;\n' } }],
    accepted: [{ land: false, pr: 'open', prNumber: 504, files: { 'guards/ok.mjs': 'export const ok = 1;\n' } }],
  });
  p.put('seat-plan.json', JSON.stringify({
    '503': { holdFile: 'release-seat' },
    '504': { holdFile: 'release-seat' },
  }));

  // Four members land with the seat enabled, so the loop's end starts a detached integration review that writes into
  // the drain folder after the loop exits. Record that spawn instead of running it: a live one outlived the test on a
  // loaded runner and broke the scratch folder's removal (ENOTEMPTY).
  const loop = p.recording(['--provider', 'mirror', '--workers', '2', '--json']);
  await p.until(() => existsSync(join(p.base, 'prs', '503.json')) && existsSync(join(p.base, 'prs', '504.json')), 'stale and accepted PRs opened');

  // For `stale`: accept the OLD open head, then mergePr adds a new commit ("close <id>") changing the merged head -> MUST be seat_bypassed!
  const staleBefore = JSON.parse(readFileSync(join(p.base, 'prs', '503.json'), 'utf8'));
  writeSeatRecord(p.main, { pr: 503, headSha: staleBefore.headRefOid, verdict: 'accept' });
  p.mergePr('stale');
  // Update merged PR 503's headRefOid to the actual merged commit SHA.
  const staleMergedSha = git(p.worktree('stale'), 'rev-parse', 'HEAD');
  const staleAfter = JSON.parse(readFileSync(join(p.base, 'prs', '503.json'), 'utf8'));
  writeFileSync(join(p.base, 'prs', '503.json'), JSON.stringify({ ...staleAfter, headRefOid: staleMergedSha }));

  // For `accepted`: mergePr first, then record exact accept for the merged head -> MUST NOT be seat_bypassed!
  p.mergePr('accepted');
  const acceptedMergedSha = git(p.worktree('accepted'), 'rev-parse', 'HEAD');
  const accAfter = JSON.parse(readFileSync(join(p.base, 'prs', '504.json'), 'utf8'));
  writeFileSync(join(p.base, 'prs', '504.json'), JSON.stringify({ ...accAfter, headRefOid: acceptedMergedSha }));
  writeSeatRecord(p.main, { pr: 504, headSha: acceptedMergedSha, verdict: 'accept' });
  p.put('release-seat');

  const r = await loop.done;
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.deepEqual(outcomes(p, out), { landed: ['accepted', 'bypassed', 'routine', 'stale'], blocked: [], failed: [], pending: [] });
  assert.deepEqual(p.spawned().map((s) => s.args[0]), [join(ROOT, 'ops', 'drain_integration_review.mjs')], 'the end records the integration review, never runs it');

  const bypassedKeys = out.seat_bypassed.map((b) => p.key(b.task)).sort();
  assert.deepEqual(bypassedKeys, ['bypassed', 'stale'], JSON.stringify(out.seat_bypassed));
  const bpEntry = out.seat_bypassed.find((b) => b.task === p.ids.bypassed);
  const bpPr = JSON.parse(readFileSync(join(p.base, 'prs', '501.json'), 'utf8'));
  assert.equal(bpEntry.code, 'seat_bypassed');
  assert.equal(bpEntry.pr, 501);
  assert.equal(bpEntry.head, bpPr.headRefOid);

  const md = readFileSync(join(p.dir, 'REPORT.md'), 'utf8');
  assert.match(md, /## Seat bypassed \(2\)/);
  assert.ok(md.includes('seat_bypassed') && md.includes('#501') && md.includes('#503'), md);

  // Also surfaced in orbit pm status --offline --json under needsYou.
  const pmRes = spawnExited(process.execPath, [PM, 'status', '--offline', '--json'], {
    cwd: p.main,
    env: withoutOrbitEnv(p.env),
    encoding: 'utf8',
  });
  assert.equal(pmRes.status, 0, pmRes.stderr);
  const snap = JSON.parse(pmRes.stdout);
  const pmBypassed = snap.needsYou.filter((n) => n.kind === 'drain-seat' && n.code === 'seat_bypassed');
  assert.equal(pmBypassed.length, 2, JSON.stringify(snap.needsYou));
});

// ── AC6 (drain loop): head moves from Routine + --auto to High without accept -> --disable-auto + hold/report ──

test('AC6 (drain loop): queued auto-merge on a Routine head is disabled when a push moves the head to High without an accept record for the new head', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'moved' }] });
  configureSeatDrainProject(p, { seatEnabled: true, landing: { authority: 'agents' } });

  p.plan({
    moved: [{ land: false, pr: 'open', prNumber: 601, autoMerge: true, files: { 'src/routine.mjs': 'export const r = 1;\n' } }],
  });
  p.put('seat-plan.json', JSON.stringify({
    '601': { holdFile: 'release-seat', verdict: 'reject', summary: 'moved head rejected' },
  }));

  const loop = p.start(['--json']);
  await p.until(() => existsSync(join(p.base, 'prs', '601.json')) && p.json('drain.json').member_prs?.['601'], 'Routine PR #601 recorded in drain.json');
  await p.ticks(2);

  // While still Routine, auto-merge stays enabled and --disable-auto was NOT called.
  assert.deepEqual(p.calls('gh-disable-auto'), []);
  const routinePr = JSON.parse(readFileSync(join(p.base, 'prs', '601.json'), 'utf8'));
  assert.ok(routinePr.autoMergeRequest, 'auto-merge remains queued on Routine head');

  // Even an accept record for the OLD head must never authorise the new High-tier head.
  writeSeatRecord(p.main, { pr: 601, headSha: routinePr.headRefOid, verdict: 'accept' });

  // Push a High-tier commit onto the PR branch, moving headRefOid while autoMergeRequest is still queued.
  const wt = p.worktree('moved');
  mkdirSync(join(wt, 'guards'), { recursive: true });
  writeFileSync(join(wt, 'guards', 'rule.mjs'), 'export const movedToHigh = true;\n');
  git(wt, 'add', 'guards/rule.mjs');
  git(wt, 'commit', '-q', '-m', 'touch high-tier guard');
  const highHead = git(wt, 'rev-parse', 'HEAD');
  writeFileSync(join(p.base, 'prs', '601.json'), JSON.stringify({ ...routinePr, headRefOid: highHead }));

  // Drain catches the moved High-tier head, calls `gh pr merge 601 --disable-auto`, starts the seat, and waits (`seat_hold`).
  await p.until(() => p.calls('gh-disable-auto').length >= 1, 'drain disables queued auto-merge on moved High-tier head');
  assert.equal(p.calls('gh-disable-auto')[0].pr, 601);
  assert.equal(JSON.parse(readFileSync(join(p.base, 'prs', '601.json'), 'utf8')).autoMergeRequest, null);
  await p.until(() => p.json('states.json').states?.[0]?.reasons?.some((x) => x.code === 'seat_hold'), 'drain reports waiting seat_hold while seat runs');

  // Release seat -> records reject -> drain blocks with seat_rejected naming PR #601 and highHead.
  p.put('release-seat');
  const r = await loop.done;
  assert.equal(r.status, 1, r.stderr);
  const out = JSON.parse(r.stdout);
  const entry = out.blocked.find((b) => b.id === p.ids.moved);
  assert.equal(entry.reasons[0].code, 'seat_rejected');
  assert.equal(entry.reasons[0].pr, 601);
  assert.equal(entry.reasons[0].head, highHead);
  assert.equal(p.json('drain.json').member_prs['601'].head_sha, highHead);
});

// ── AC7: landing.authority: lander + orbit land seat-hold + drain reads it ──

function landerSeatFixture(t, { direct = 'when-idle', seatEnabled = true } = {}) {
  const p = project(t);
  const stub = join(p.base, 'land-stub');
  const bin = join(stub, 'bin');
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, 'gh'), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(LAND_GH_STUB)} "$@"\n`, { mode: 0o755 });
  const trunk = p.config.branches.base;
  const origin = join(p.base, 'origin.git');
  const stateDir = join(p.base, 'state');
  const env = {
    ...withoutOrbitEnv(p.env),
    PATH: `${bin}${delimiter}${p.env.PATH}`,
    LAND_STUB: stub,
    LAND_STUB_ORIGIN: origin,
    ORBIT_STATE_DIR: stateDir,
  };
  delete env.NODE_TEST_CONTEXT;

  const cfgPath = join(p.main, '.orbit', 'config.json');
  const cur = JSON.parse(readFileSync(cfgPath, 'utf8'));
  writeFileSync(cfgPath, `${JSON.stringify({
    ...cur,
    landing: { authority: 'lander', ...(direct ? { direct } : {}) },
    router: {
      severity: { high: ['guards/**'], medium: ['migrations/**'] },
      seat: { enabled: seatEnabled },
    },
  }, null, 2)}\n`);
  p.git('-C', p.main, 'add', '.orbit/config.json');
  p.git('-C', p.main, 'commit', '-q', '-m', 'enable lander and independent seat');
  p.git('-C', p.main, 'push', '-q', 'origin', trunk);

  const rows = [];
  const saveRows = () => writeFileSync(join(stub, 'prs.json'), JSON.stringify(rows));
  const addPr = (number, branch, files) => {
    p.git('-C', p.main, 'switch', '-q', '-c', branch, trunk);
    for (const [rel, text] of Object.entries(files)) {
      mkdirSync(dirname(join(p.main, rel)), { recursive: true });
      writeFileSync(join(p.main, rel), text);
      p.git('-C', p.main, 'add', rel);
    }
    p.git('-C', p.main, 'commit', '-q', '-m', `pr ${number}`);
    const sha = git(p.main, 'rev-parse', 'HEAD');
    p.git('-C', p.main, 'push', '-q', 'origin', `${branch}:refs/pull/${number}/head`, `${branch}:refs/heads/${branch}`);
    p.git('-C', p.main, 'switch', '-q', trunk);
    p.git('-C', p.main, 'branch', '-q', '-D', branch);
    rows.push({
      number,
      baseRefName: trunk,
      labels: ['ready-to-land'],
      headRefOid: sha,
      headRefName: branch,
      isCrossRepository: false,
      isDraft: false,
      statusCheckRollup: GREEN,
      comments: [{ body: `ready-to-land: ${sha}`, createdAt: OLD_TIME, authorAssociation: 'MEMBER' }],
    });
    saveRows();
    // Mark settled so the first tick can judge landing eligibility immediately.
    const landDir = join(stateDir, 'land');
    mkdirSync(landDir, { recursive: true });
    const seenPath = join(landDir, 'seen.json');
    let seen = {};
    try { seen = JSON.parse(readFileSync(seenPath, 'utf8')); } catch (e) { if (e?.code !== 'ENOENT') throw e; }
    seen[String(number)] = { head_sha: sha, at: OLD_TIME };
    writeFileSync(seenPath, JSON.stringify(seen));
    return sha;
  };
  const tick = () => {
    const r = spawnExited(process.execPath, [LAND, '--once', '--json'], { cwd: p.main, env, encoding: 'utf8' });
    return { ...r, json: r.stdout.trim() ? JSON.parse(r.stdout.trim().split('\n').at(-1)) : null };
  };
  const writes = (op) => {
    const f = join(stub, 'writes.jsonl');
    if (!existsSync(f)) return [];
    return readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((w) => !op || w.op === op);
  };
  const currentRow = (n) => JSON.parse(readFileSync(join(stub, 'prs.json'), 'utf8')).find((r) => r.number === n);
  const originBase = () => git(origin, 'rev-parse', `refs/heads/${trunk}`);
  return { ...p, stub, trunk, origin, stateDir, env, rows, saveRows, addPr, tick, writes, currentRow, originBase };
}

test('AC7 (lander): orbit land refuses High-tier drain member without exact-head accept, leaves it labelled with seat-hold, lets non-drain/Routine land, and lands once accepted', (t) => {
  const f = landerSeatFixture(t, { direct: 'when-idle', seatEnabled: true });
  const baseBefore = f.originBase();

  // High-tier drain member PR #101.
  const sha101 = f.addPr(101, 'feat/t-high-drain', { 'guards/policy.mjs': 'export const strict = true;\n' });
  const drainDir = join(f.stateDir, 'drain', 'en-lander');
  mkdirSync(drainDir, { recursive: true });
  writeFileSync(join(drainDir, 'drain.json'), JSON.stringify({
    id: 'en-lander',
    initiative: 'EN-LANDER',
    member_prs: {
      '101': { pr: 101, task: 'T-HIGH', branch: 'feat/t-high-drain', head_sha: sha101, base_sha: baseBefore, state: 'OPEN' },
    },
  }, null, 2));

  // 1. No seat record -> orbit land refuses to land #101, leaves ready-to-land label intact, records seat-hold.
  const held = f.tick();
  assert.equal(held.status, 0, held.stderr);
  assert.equal(held.json.state, 'idle');
  assert.equal(held.json.reason, 'seat-hold');
  assert.deepEqual(held.json.skipped, [{ number: 101, reason: 'seat-hold' }]);
  assert.equal(f.originBase(), baseBefore, 'base must not advance while held');
  assert.deepEqual(f.writes('unlabel'), [], 'PR must stay labelled ready-to-land');
  assert.ok(f.currentRow(101).labels.includes('ready-to-land'));
  const holdFile = landSeatHoldsPath(f.main, f.env);
  assert.ok(existsSync(holdFile), 'seat-holds.json written for drain report');
  const savedHolds = JSON.parse(readFileSync(holdFile, 'utf8'));
  assert.equal(savedHolds['101'].reason, 'seat-hold');
  assert.equal(savedHolds['101'].head_sha, sha101);

  // 2. Reject and unavailable records still hold #101.
  writeSeatRecord(f.main, { pr: 101, headSha: sha101, verdict: 'reject' });
  assert.equal(f.tick().json.reason, 'seat-hold');
  rmSync(seatRecordFile(f.main, 101, sha101));
  writeSeatRecord(f.main, { pr: 101, headSha: sha101, verdict: 'unavailable', unavailableReason: { code: 'time-cap', detail: 'timed out' } });
  assert.equal(f.tick().json.reason, 'seat-hold');
  assert.equal(f.originBase(), baseBefore);

  // 3. A non-drain High-tier PR (#102) lands even while drain member #101 stays held.
  f.addPr(102, 'feat/outside-high', { 'guards/outside.mjs': 'export const ok = true;\n' });
  const mixed = f.tick();
  assert.equal(mixed.status, 0, mixed.stderr);
  assert.equal(mixed.json.state, 'landed', `non-drain High PR should land directly: ${JSON.stringify(mixed.json)}`);
  assert.deepEqual(mixed.json.prs, [102]);
  assert.equal(JSON.parse(readFileSync(holdFile, 'utf8'))['101'].reason, 'seat-hold');
  assert.ok(f.currentRow(101).labels.includes('ready-to-land'));
  const statusRes = spawnExited(process.execPath, [LAND, 'status', '--json'], { cwd: f.main, env: f.env, encoding: 'utf8' });
  assert.equal(statusRes.status, 0, statusRes.stderr);
  assert.equal(JSON.parse(statusRes.stdout).seat_holds.find((s) => s.number === 101)?.reason, 'seat-hold');
  // Mark direct landing #102 judged green on base so lander is idle again.
  writeFileSync(join(f.stub, 'runs.json'), JSON.stringify({
    [f.trunk]: [{ databaseId: 901, headSha: mixed.json.tip_sha, status: 'completed', conclusion: 'success', attempt: 1 }],
  }));
  assert.equal(f.tick().json.reason, 'judged');

  // 4. Write valid accept record for exact (101, sha101) -> orbit land clears seat-hold and lands #101!
  rmSync(seatRecordFile(f.main, 101, sha101));
  writeSeatRecord(f.main, { pr: 101, headSha: sha101, verdict: 'accept' });
  assert.equal(inspectSeatRecord(f.main, 101, sha101).record.verdict, 'accept');
  const landed = f.tick();
  assert.equal(landed.status, 0, landed.stderr);
  assert.equal(landed.json.state, 'landed', JSON.stringify(landed.json));
  assert.deepEqual(landed.json.prs, [101]);
  assert.equal(existsSync(holdFile), false, 'seat-holds.json cleared once accepted');
});

test('AC7 (drain + lander): drain report reads orbit land seat-hold reason on a pinned High-tier member', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'pinned' }] });
  configureSeatDrainProject(p, { seatEnabled: true, landing: { authority: 'lander' } });

  p.plan({
    pinned: [{ land: false, pr: 'pinned', prNumber: 701, files: { 'guards/lander-hold.mjs': 'export const x = 1;\n' } }],
  });
  p.put('seat-plan.json', JSON.stringify({
    '701': { holdFile: 'release-seat', verdict: 'reject', summary: 'rejected under lander' },
  }));

  const loop = p.start(['--json']);
  await p.until(() => existsSync(join(p.base, 'prs', '701.json')), 'pinned PR #701 opened');
  const pr701 = JSON.parse(readFileSync(join(p.base, 'prs', '701.json'), 'utf8'));

  // Simulate orbit land writing <state>/land/seat-holds.json for PR #701 at its pinned head.
  const landDir = join(p.main, '.orbit', 'land');
  mkdirSync(landDir, { recursive: true });
  writeFileSync(join(landDir, 'seat-holds.json'), JSON.stringify({
    '701': { number: 701, head_sha: pr701.headRefOid, reason: 'seat-hold', tier: 'high', seat_verdict: 'missing', detail: 'no accept record' },
  }, null, 2));

  await p.until(() => p.json('states.json').states?.[0]?.reasons?.some((x) => x.lander_reason === 'seat-hold'), 'drain reads lander seat-hold while waiting');
  p.put('release-seat');

  const r = await loop.done;
  assert.equal(r.status, 1, r.stderr);
  const out = JSON.parse(r.stdout);
  const entry = out.blocked.find((b) => b.id === p.ids.pinned);
  assert.equal(entry.reasons[0].code, 'seat_rejected');
  assert.equal(entry.reasons[0].lander_reason, 'seat-hold');
  const md = readFileSync(join(p.dir, 'REPORT.md'), 'utf8');
  assert.match(md, /seat_rejected.*#701.*seat-hold/);
});
