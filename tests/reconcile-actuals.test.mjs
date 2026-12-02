import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnExited } from './helpers/child-status.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { codexTranscript } from '../chain/codex.mjs';
import { sessionGrowth, transcriptForSession, workerClaudeTranscripts } from '../ops/task_actuals.mjs';
import { actualsErrors, backlogOf, create, parseTask, setStatus } from '../ops/backlog_cli.mjs';
import { classifyFailure, detectDefects, reconcileBacklog, reconcileTask } from '../ops/reconcile_actuals.mjs';
import { limitsReached, parseDrain, tokensOf } from '../ops/drain.mjs';
import { formatSpend, liveDetail } from '../ops/drain_view.mjs';

const SESSION = '11111111-2222-3333-4444-555555555555';

const temp = (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-reconcile-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};

test('worker home transcript scanning finds Codex and Claude transcripts under ~/.orbit/router/workers/*', (t) => {
  const home = temp(t);
  const env = { HOME: home };
  const codexFile = join(home, '.orbit', 'router', 'workers', 'openai', 'sessions', '2026', '11', `rollout-2026-11-29-${SESSION}.jsonl`);
  mkdirSync(join(home, '.orbit', 'router', 'workers', 'openai', 'sessions', '2026', '11'), { recursive: true });
  writeFileSync(codexFile, '{"type":"turn.completed","usage":{"input_tokens":500,"cached_input_tokens":100,"output_tokens":50}}\n');
  assert.equal(codexTranscript(SESSION, env), codexFile);

  const claudeDir = join(home, '.orbit', 'router', 'workers', 'anthropic', '.claude', 'projects', '-tmp-repo');
  mkdirSync(claudeDir, { recursive: true });
  const claudeFile = join(claudeDir, `${SESSION}.jsonl`);
  writeFileSync(claudeFile, '{"type":"assistant","message":{"model":"claude-opus-5-5","usage":{"input_tokens":10,"cache_creation_input_tokens":0,"cache_read_input_tokens":0,"output_tokens":5}}}\n');
  assert.ok(workerClaudeTranscripts(SESSION, env).includes(claudeFile));
  assert.match(transcriptForSession('claude', SESSION, { cwd: home, main: home, env }), /claude-opus-5-5/);
});

test('sessionGrowth prevents shared-session Claude double-counting and marks cost_attribution: shared-session', () => {
  const current = { session: SESSION, harness: 'claude', cost_usd: 116.20, usage: { input: 1000, cache_creation: 0, cache_read: 500, output: 200 } };
  // Previous task missing cost_usd: cannot isolate delta -> omit cost_usd rather than stamping $116.20 again.
  const unattributable = sessionGrowth(current, [{ session: SESSION, harness: 'claude', usage: { input: 400, cache_creation: 0, cache_read: 200, output: 100 } }]);
  assert.equal(unattributable.cost_usd, undefined);
  assert.equal(unattributable.cost_attribution, 'shared-session');
  assert.deepEqual(unattributable.usage, { input: 600, cache_creation: 0, cache_read: 300, output: 100 });

  // Strict monotonic delta computable -> records delta without stamping full cumulative cost.
  const delta = sessionGrowth(current, [{ session: SESSION, harness: 'claude', cost_usd: 100.0, usage: { input: 400, cache_creation: 0, cache_read: 200, output: 100 } }]);
  assert.equal(Math.round(delta.cost_usd * 100) / 100, 16.2);
});

test('classifyFailure and detectDefects produce deterministic classifications and 14-day follow-up defect matches', () => {
  assert.equal(classifyFailure({ errorText: 'HTTP 402 payment required' }), 'billing-halt');
  assert.equal(classifyFailure({ mergeState: 'CONFLICTING' }), 'conflict');
  assert.equal(classifyFailure({ checks: [{ conclusion: 'TIMED_OUT' }] }), 'infra');
  assert.equal(classifyFailure({ checks: [{ conclusion: 'FAILURE' }] }), 'code-fix');
  assert.equal(classifyFailure({ checks: [{ conclusion: 'SUCCESS' }], ciAttempts: 2, firstPass: false }), 'flake');
  assert.equal(classifyFailure({ checks: [{ conclusion: 'SUCCESS' }], ciAttempts: 1, firstPass: true }), 'none');

  const log = [
    'aaaa1111aaaa\t2026-11-10T10:00:00Z\tfeat: ship T-ABC123456789 (#42)',
    'bbbb2222bbbb\t2026-11-15T10:00:00Z\tfix: repair regression from #42',
    'cccc3333cccc\t2026-11-18T10:00:00Z\tRevert "ship T-ABC123456789"',
    'dddd4444dddd\t2026-12-05T10:00:00Z\tfix: outside 14-day window #42',
  ];
  const found = detectDefects(log, { taskId: 'T-ABC123456789', pr: 42, closedAt: '2026-11-10T00:00:00Z', windowDays: 14 });
  assert.deepEqual(found.map((d) => d.sha), ['bbbb2222bbbb', 'cccc3333cccc']);
});

test('reconcileBacklog recovers post-exit tokens, PR/CI outcomes, subscription attribution, and passes lint', (t) => {
  const dir = temp(t);
  assert.equal(spawnExited('git', ['init', '-q', dir]).status, 0); hermeticGit(dir);
  const home = join(dir, 'home');
  const codexDir = join(home, '.orbit', 'router', 'workers', 'openai', 'sessions');
  mkdirSync(codexDir, { recursive: true });
  writeFileSync(join(codexDir, `rollout-2026-11-29-${SESSION}.jsonl`), [
    JSON.stringify({ type: 'turn_context', payload: { model: 'gpt-5-codex' } }),
    JSON.stringify({ type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: { input_tokens: 5000, cached_input_tokens: 2000, output_tokens: 400 } } } }),
  ].join('\n') + '\n');

  const b = backlogOf(dir, { ORBIT_BACKLOG_DIR: 'backlog' });
  const made = create(b, { title: 'Post-exit telemetry task', points: 2 });
  // Simulate mid-session close-time truncation (small usage, no PR/outcome fields yet).
  setStatus(b, made.id, 'DONE', null, { actuals: { session: SESSION, harness: 'codex', usage: { input: 100, output: 10 } } });

  const fakeGh = () => [{
    number: 88, state: 'MERGED', headRefName: `feat/${made.id.toLowerCase()}`,
    createdAt: '2026-11-29T00:00:00Z', mergedAt: '2026-11-29T00:25:00Z', mergeStateStatus: 'CLEAN',
    statusCheckRollup: [{ name: 'test/ci-ok', conclusion: 'SUCCESS' }],
  }];

  const report = reconcileBacklog(b, { last: 10, env: { HOME: home }, gh: fakeGh, gitLog: () => [] });
  assert.equal(report.reconciled, 1);
  const after = parseTask(readFileSync(join(dir, made.file), 'utf8')).fm.actuals;
  assert.deepEqual(actualsErrors(after), []);
  assert.deepEqual(after.usage, { input: 3000, cache_read: 2000, output: 400 });
  assert.equal(after.cost_usd, undefined);
  assert.equal(after.cost_attribution, 'subscription');
  assert.equal(after.pr, 88);
  assert.equal(after.cycle_minutes, 25);
  assert.equal(after.ci_attempts, 1);
  assert.equal(after.first_pass, true);
  assert.equal(after.outcome, 'accepted');
  assert.equal(after.failure_class, 'none');
});

test('triple-axis drain budget caps enforce --budget-tokens and --budget-wall-minutes even when cost_usd is null', (t) => {
  const parsed = parseDrain(['EN-TEST00000001', '--provider', 'codex', '--budget-tokens', '10000', '--budget-wall-minutes', '30', '--hard']);
  assert.equal(parsed.error, undefined);
  assert.equal(parsed.limits.budget_tokens, 10000);
  assert.equal(parsed.limits.budget_wall_minutes, 30);

  const runDir = temp(t);
  writeFileSync(join(runDir, 'evidence.json'), JSON.stringify({ cost_usd: null, usage: { input: 8000, cache_read: 3000, output: 500 } }));
  const attempts = [{ task: 'T-1', provider: 'codex', outcome: 'ended', run_dir: runDir }];
  const toks = tokensOf(attempts);
  assert.equal(toks, 11500);

  const started = '2026-11-29T00:00:00Z';
  const reached = limitsReached({
    limits: parsed.limits, started, now: Date.parse('2026-11-29T00:45:00Z'),
    spendUsd: 0, spendTokens: toks, members: 2, folded: 0,
  });
  assert.deepEqual(reached.map((r) => r.kind), ['budget-tokens', 'budget-wall-minutes']);

  // drain_view displays "— (sub)" instead of "USD 0.00" for subscription attempts with null cost_usd.
  const sp = formatSpend(attempts);
  assert.match(sp.label, /^— \(sub\)/);
  assert.match(sp.label, /12k tok/);
  const detail = liveDetail({ id: 'en-test', meta: { initiative: 'EN-TEST00000001', limits: {} }, attempts, log: [] }, { word: 'working', why: '1 live', landed: 0, total: 1 });
  assert.match(detail, /— \(sub\)/);
  assert.doesNotMatch(detail, /USD 0\.00/);
});

// ── BF-MX5UB2ZXDR6G: reconcile the scorecard's window, and record a merged PR when gh is unavailable ──

function closedBacklog(t, tasks) {
  const dir = temp(t);
  assert.equal(spawnExited('git', ['init', '-q', dir]).status, 0); hermeticGit(dir);
  mkdirSync(join(dir, 'backlog'), { recursive: true });
  for (const { id, created, status = 'DONE' } of tasks) {
    writeFileSync(join(dir, 'backlog', `${id.toLowerCase()}.md`), `---\nid: ${id}\ntitle: Task ${id}\ntype: T\nstatus: ${status}\nowner: agent\ncreated: ${created}\n`
      + `actuals: {session: ${SESSION.replace(/5$/, String(tasks.findIndex((x) => x.id === id)))}, harness: claude}\n---\n\nDone.\n`);
  }
  return { dir, b: backlogOf(dir, { ORBIT_BACKLOG_DIR: 'backlog' }), env: { HOME: join(dir, 'home') } };
}

test('R6: reconcileBacklog takes the newest closes by created then id, as the telemetry window does', (t) => {
  const { b, env } = closedBacklog(t, [
    { id: 'T-AAAA00000001', created: '2026-11-29' }, { id: 'T-ZZZZ00000001', created: '2026-11-01' },
    { id: 'T-MMMM00000001', created: '2026-11-15' }, { id: 'T-BBBB00000001', created: '2026-11-29', status: 'WONTFIX' },
  ]);
  const report = reconcileBacklog(b, { last: 2, dryRun: true, env, gh: () => null, gitLog: () => [] });
  assert.deepEqual(report.tasks.map((r) => r.id), ['T-MMMM00000001', 'T-AAAA00000001']);
});

test('R6: queryPr asks gh for the title it matches on', (t) => {
  const { b, env } = closedBacklog(t, [{ id: 'T-AAAA00000001', created: '2026-11-29' }]);
  const calls = [];
  const gh = (_main, args) => {
    calls.push(args);
    return [{ number: 5, state: 'OPEN', headRefName: 'feat/other', title: 'Unrelated' },
      { number: 9, state: 'MERGED', headRefName: 'fix/renamed', title: 'Fix T-AAAA00000001 for good', statusCheckRollup: [{ name: 'ci-ok', conclusion: 'SUCCESS' }] }];
  };
  const [task] = reconcileBacklog(b, { last: 1, dryRun: true, env, gh, gitLog: () => [] }).tasks;
  assert.ok(calls[0].at(-1).split(',').includes('title'), calls[0].join(' '));
  assert.equal(task.actuals.pr, 9, 'the title match, not the first row');
  assert.equal(task.actuals.outcome, 'accepted');
});

test('R6: with gh unavailable a merge commit on the base records the PR, accepted, and at least one CI run', (t) => {
  const { b, env } = closedBacklog(t, [{ id: 'T-AAAA00000001', created: '2026-11-29' }, { id: 'T-CCCC00000001', created: '2026-11-29' }]);
  const log = [
    'aaaa111\t2026-11-29T03:00:00Z\tMerge pull request #171 from acme/feat/t-cccc00000002-other',
    'bbbb222\t2026-11-29T02:00:00Z\tRecord T-CCCC00000001 notes',
    'cccc333\t2026-11-29T01:00:00Z\tMerge pull request #166 from acme/feat/t-aaaa00000001-fix-the-thing',
  ];
  const report = reconcileBacklog(b, { last: 5, dryRun: true, env, gh: () => null, gitLog: () => log });
  const byId = Object.fromEntries(report.tasks.map((r) => [r.id, r.actuals]));
  assert.equal(byId['T-AAAA00000001'].pr, 166);
  assert.equal(byId['T-AAAA00000001'].outcome, 'accepted');
  assert.equal(byId['T-AAAA00000001'].ci_attempts, 1, 'a merge on the protected base proves one passing run, a lower bound');
  assert.equal(byId['T-AAAA00000001'].first_pass, undefined, 'whether it passed first time is not known offline');
  // No merge names the other task: nothing is invented.
  assert.equal(byId['T-CCCC00000001'].pr, undefined);
  assert.equal(byId['T-CCCC00000001'].outcome, undefined);
});
