// The routing ledger on a project whose backlog CLI has no `ledger` command: rows derived from Orbit's own launch
// records (lib/router/launch-ledger.mjs), an empty ledger that still decides, and a CLI that implements it winning.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launchLedgerRows } from '../lib/router/launch-ledger.mjs';
import { refreshLedger } from '../lib/router/report-cache.mjs';
import { INCUMBENT, fixture, runFolder, withoutLedgerCommand } from './helpers/router-request-fixture.mjs';

const STARTED = '2026-11-01T10:00:00.000Z';
const evidence = (model, cost) => ({ provider: 'claude', model, usage: { input: 1, cache_creation: 2, cache_read: 3, output: 4 }, cost_usd: cost, ended: STARTED });

/** The fixture project with a CLI that answers USAGE to `ledger`, committed so worktrees carry it too. */
function project(t) {
  const f = fixture(t), file = join(f.main, 'backlog', `${f.id.toLowerCase()}.md`);
  writeFileSync(file, readFileSync(file, 'utf8').replace('status: TODO', 'status: TODO\nkind: bug'));
  withoutLedgerCommand(f.main);
  f.git('-C', f.main, 'add', '-A'); f.git('-C', f.main, 'commit', '-qm', 'a backlog CLI without ledger');
  return f;
}

/** A pull request merge of a branch carrying `task`'s token, as GitHub writes its subject. */
function mergeTask(f, task, pr) {
  const branch = `feat/${task.toLowerCase()}-work`;
  f.git('-C', f.main, 'switch', '-qc', branch);
  writeFileSync(join(f.main, 'work.txt'), task); f.git('-C', f.main, 'add', '-A'); f.git('-C', f.main, 'commit', '-qm', 'work');
  f.git('-C', f.main, 'switch', '-q', '-');
  f.git('-C', f.main, 'merge', '-q', '--no-ff', branch, '-m', `Merge pull request #${pr} from owner/${branch}`);
}

test('a CLI without ledger: two finished runs give two rows from the run records, unknown fields null', t => {
  const f = project(t);
  runFolder(f.main, 'landed', { task: f.id, started: STARTED, evidence: evidence('claude-opus-5-5', 1.5) });
  runFolder(f.main, 'failed', { task: f.dep, started: STARTED, exit: 1, evidence: evidence('claude-fable-5-1', 0.25) });
  runFolder(f.main, 'live', { task: f.id, started: STARTED, exit: null });
  mergeTask(f, f.id, 42);
  const r = refreshLedger(f.main, { env: f.env });
  assert.equal(r.why, null, r.why);
  assert.equal(r.source, 'launches');
  assert.deepEqual(r.skipped, []);
  const byRun = Object.fromEntries(r.rows.map(x => [x.run, x]));
  assert.deepEqual(Object.keys(byRun).sort(), ['failed', 'landed']);
  const landed = byRun.landed;
  assert.deepEqual([landed.id, landed.kind, landed.points, landed.harness, landed.model, landed.cost_usd, landed.outcome, landed.pr],
    [f.id, 'bug', 2, 'claude', 'claude-opus-5-5', 1.5, 'landed', 42]);
  assert.ok(Number.isInteger(landed.cycle_minutes) && landed.cycle_source === 'landed');
  assert.deepEqual([byRun.failed.id, byRun.failed.outcome, byRun.failed.cost_usd, byRun.failed.pr, byRun.failed.cycle_minutes], [f.dep, 'failed', 0.25, null, null]);
  for (const row of r.rows) for (const k of ['first_pass', 'ci_attempts', 'refusals', 'points_mint', 'reason']) assert.equal(row[k], null, `${row.run} ${k}`);
  assert.deepEqual(JSON.parse(readFileSync(join(f.stores, 'ledger-rows.json'), 'utf8')).rows, r.rows);
});

test('a CLI without ledger and no finished run: the ledger is known and empty, and the Router keeps the incumbent', t => {
  const f = project(t);
  runFolder(f.main, 'live', { task: f.id, started: STARTED, exit: null });
  const r = refreshLedger(f.main, { env: f.env });
  assert.deepEqual([r.rows, r.why, r.source], [[], null, 'launches']);
  const req = f.request('--ledger-cached');
  assert.equal(req.status, 0, req.stderr);
  const { sources } = f.read();
  assert.deepEqual([sources.ledger.status, sources.ledger.count, sources.ledger.from], ['none-recorded', 0, 'launches']);
  const decision = f.decide();
  assert.equal(decision.outcome, 'selected', JSON.stringify(decision.reasons));
  assert.deepEqual([decision.choice.harness, decision.choice.model], [INCUMBENT.harness, INCUMBENT.model]);
});

test('a CLI that implements ledger --json still wins over the derived rows', t => {
  const f = fixture(t);
  runFolder(f.main, 'landed', { task: f.id, started: STARTED, evidence: evidence('claude-opus-5-5', 1.5) });
  const r = refreshLedger(f.main, { env: f.env });
  assert.equal(r.why, null, r.why);
  assert.equal(r.source, 'cli');
  assert.deepEqual(r.rows.map(x => [x.id, x.outcome]), [[f.dep, 'accepted']]);
});

test('a malformed run folder is skipped and named, and the rest still read', t => {
  const f = project(t);
  runFolder(f.main, 'good', { task: f.id, started: STARTED, evidence: evidence('claude-opus-5-5', 1) });
  runFolder(f.main, 'torn', { raw: '{torn' });
  runFolder(f.main, 'taskless', { raw: '{}' });
  runFolder(f.main, 'bad-evidence', { task: f.dep, started: STARTED }); writeFileSync(join(f.main, '.orbit/dispatch/bad-evidence/evidence.json'), '{');
  writeFileSync(join(f.main, '.orbit/dispatch/outcomes.jsonl'), '');
  const r = refreshLedger(f.main, { env: f.env });
  assert.equal(r.why, null, r.why);
  assert.deepEqual(r.rows.map(x => x.run), ['good']);
  assert.deepEqual(r.skipped.map(s => s.run), ['bad-evidence', 'taskless', 'torn']);
  for (const s of r.skipped) assert.ok(s.why, s.run);
});

test('launchLedgerRows: a drain attempt names the outcome, and a merge lands only the task\'s last run before it', () => {
  const runs = [{ id: 'a1', task: 'T-AAAAAAAAAAAA', provider: 'codex', started: '2026-11-01T10:00:00Z', exit_code: 0, model: null, cost_usd: null, usage: null },
    { id: 'a2', task: 'T-AAAAAAAAAAAA', provider: 'claude', started: '2026-11-01T12:00:00Z', exit_code: 0, model: 'm', cost_usd: 2, usage: null },
    { id: 'b1', task: 'T-BBBBBBBBBBBB', provider: 'claude', started: '2026-11-01T10:00:00Z', exit_code: 0, model: 'm', cost_usd: null, usage: null }];
  const rows = launchLedgerRows({ runs, attempts: [{ run: 'b1', outcome: 'ended', branch: 'feat/t-bbbbbbbbbbbb-x' }],
    merges: [{ pr: 9, branch: 'feat/t-aaaaaaaaaaaa-x', at: Date.parse('2026-11-01T13:00:00Z') }], records: [{ id: 'T-AAAAAAAAAAAA', kind: 'bug', points: 3 }] });
  const by = Object.fromEntries(rows.map(r => [r.run, r]));
  assert.deepEqual([by.a1.outcome, by.a1.pr, by.a1.model, by.a1.cost_usd], [null, null, null, null]);
  assert.deepEqual([by.a2.outcome, by.a2.pr, by.a2.cycle_minutes, by.a2.kind, by.a2.points], ['landed', 9, 60, 'bug', 3]);
  assert.deepEqual([by.b1.outcome, by.b1.outcome_source, by.b1.kind], ['ended', 'drain', null]);
});
