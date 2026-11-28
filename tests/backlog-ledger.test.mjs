import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyOutcomes, applyReviews, ciRounds, defectErrors, gateReport, gateText, ledgerRows } from '../ops/backlog_ledger.mjs';

const row = (model, extra = {}) => ({ harness: 'codex', model, kind: 'bugfix', outcome: 'accepted',
  outcome_source: 'landed', first_pass: true, ci_attempts: 1, refusals: 0, cycle_minutes: 30, cycle_source: 'landed', ...extra });
const five = (model, extra) => Array.from({ length: 5 }, () => row(model, extra));
const gate = rows => gateReport(rows, 'codex/candidate');

test('gate compares landed cycles like for like and reaches pass or fail with five accepted dispatches', () => {
  for (const [minutes, verdict] of [[45, 'pass'], [46, 'fail']]) {
    const report = gate([...five('candidate', { cycle_minutes: minutes }), ...five('incumbent')]);
    assert.equal(report.verdict, verdict);
    assert.match(report.checks.find(c => c.name === 'cycle_minutes').detail, new RegExp(`cycle minutes \\(landed\\) median ${minutes} \\(n 5\\) vs 30 \\(n 5\\)`));
  }
});

test('gate requires five accepted candidate rows even with landed cycle and CI evidence', () => {
  const report = gate([...five('candidate').slice(1), ...five('incumbent')]);
  assert.equal(report.verdict, 'insufficient');
  assert.match(report.reason, /4 accepted units/);
});

test('gate keeps unknown dispatched refusals insufficient without inventing zero observations', () => {
  const report = gate([...five('candidate', { refusals: null }), ...five('incumbent', { refusals: null })]);
  assert.equal(report.verdict, 'insufficient');
  assert.equal(report.reason, 'refusals unknown on one side (observed on 0 of 5 accepted)');
  assert.deepEqual(report.candidate_metrics.refusals, { total: 0, rate: null, n: 0, accepted_observed: 0, intake_rejections: 0 });
  assert.equal(report.checks.find(c => c.name === 'refusals').pass, null);
  assert.ok(report.checks.filter(c => c.name !== 'refusals').every(c => c.pass));
});

test('gate refusal check needs an observation on every accepted trial unit', () => {
  const partial = five('candidate', { refusals: null }); partial[0] = row('candidate');
  const one = gate([...partial, ...five('incumbent')]);
  assert.equal(one.verdict, 'insufficient');
  assert.equal(one.checks.find(c => c.name === 'refusals').pass, null);
  assert.match(one.reason, /observed on 1 of 5 accepted/);
  assert.equal(gate([...five('candidate'), ...five('incumbent')]).verdict, 'pass');
  const refused = five('candidate'); refused[2] = row('candidate', { refusals: 1 });
  const report = gate([...refused, ...five('incumbent')]);
  assert.equal(report.verdict, 'fail');
  assert.match(report.reason, /refusals/);
});

test('gate counts review refusals only and reports rejected intakes beside them', () => {
  const rows = five('candidate'); rows[1] = row('candidate', { intake_rejections: 2 });
  const report = gate([...rows, ...five('incumbent')]);
  assert.equal(report.verdict, 'pass');
  assert.equal(report.candidate_metrics.refusals.intake_rejections, 2);
  assert.match(report.checks.find(c => c.name === 'refusals').detail, /intake rejections 2 \(reported, not gated\)/);
});

test('ledger keeps review refusals and rejected intakes apart and leaves unrecorded intakes unknown', () => {
  const closed = (actuals) => ({ id: 'T-ONE', title: 'x', status: 'DONE', kind: 'docs', actuals });
  const [both] = ledgerRows([closed({ run: '2026-10-23-1-project-map-0-1', unit: 1, model: 'gpt-6.1-sol', harness: 'codex', refusals: 1, intake_rejections: 2 })]);
  assert.equal(both.refusals, 1);
  assert.equal(both.intake_rejections, 2);
  const [old] = ledgerRows([closed({ run: '2026-10-23-1-project-map-0-1', unit: 1, model: 'gpt-6.1-sol', harness: 'codex', refusals: 0 })]);
  assert.equal(old.intake_rejections, null);
});

test('gate prefers unit cycles on both sides and falls back to landed on both if either lacks units', () => {
  const landed = [...five('candidate', { cycle_minutes: 45 }), ...five('incumbent')];
  const candidateUnit = row('candidate', { cycle_source: 'unit', cycle_minutes: 1 });
  const incumbentUnit = row('incumbent', { cycle_source: 'unit', cycle_minutes: 2 });
  for (const oneSide of [[candidateUnit], [incumbentUnit]]) {
    const report = gate([...landed, ...oneSide]);
    assert.equal(report.verdict, 'pass');
    assert.deepEqual(report.candidate_metrics.cycle_minutes, { median: 45, n: 5 });
    assert.deepEqual(report.incumbent_metrics.cycle_minutes, { median: 30, n: 5 });
  }
  const units = gate([...landed, candidateUnit, incumbentUnit]);
  assert.match(units.checks.find(c => c.name === 'cycle_minutes').detail, /cycle minutes \(unit\) median 1 \(n 1\) vs 2 \(n 1\)/);
  const incompatible = gate([...five('candidate'), ...five('incumbent', { cycle_source: 'unit' })]);
  assert.equal(incompatible.verdict, 'insufficient');
  assert.deepEqual(incompatible.incumbent_metrics.cycle_minutes, { median: null, n: 0 });
});

test('ledger preserves either recorded outcome field and never derives a BATCH outcome', () => {
  for (const [actuals, expected] of [
    [{ session: 's', pr: 7 }, [7, null, 'unit']],
    [{ session: 's', outcome: 'routed' }, [null, 'routed', 'unit']],
    [{ run: 'run', unit: 1 }, [null, null, null]],
    [{ session: 's' }, [12, null, 'landed']],
  ]) {
    const [result] = ledgerRows([{ id: 'T-1', status: 'DONE', actuals }], { landing: () => ({ pr: 12, at: 1000 }) });
    assert.deepEqual([result.pr, result.outcome, result.outcome_source], expected);
  }
});

const job = (attempt, conclusion, extra = {}) => ({ name: 'ci-ok', run_attempt: attempt, status: 'completed', conclusion,
  started_at: `2026-10-01T10:0${attempt}:00Z`, steps: [{ started_at: `2026-10-01T10:0${attempt}:00Z`, conclusion }], ...extra });
const run = (jobs, extra = {}) => ({ name: 'test', event: 'pull_request', run_attempt: 1, conclusion: 'success', jobs, ...extra });

test('CI rounds stop at the first successful ci-ok and ignore other workflows and events', () => {
  assert.deepEqual(ciRounds([run([job(1, 'failure'), job(2, 'success'), job(3, 'failure')], { run_attempt: 3 }),
    run([], { name: 'deploy' }), run([], { event: 'push' }), run([], { conclusion: 'cancelled' })]), { ci_attempts: 2, first_pass: false });
});

test('CI rounds leave missing attempts, unfinished jobs and no green ci-ok unknown', () => {
  for (const history of [[], [run([job(2, 'success')], { run_attempt: 2 })], [run([job(1, 'failure')])],
    [run([job(1, null, { status: 'in_progress' })])], [run([job(1, 'success', { steps: undefined })])]]) {
    assert.deepEqual(ciRounds(history), { ci_attempts: null, first_pass: null });
  }
});

// Recorded trial snapshots, in the shapes routingLedger passes from the JSONL and backlog readers.
const HEAD = 'a'.repeat(40), OLD_HEAD = 'b'.repeat(40);
const TASK = 'T-000000000001', DEFECT = 'BF-000000000002';
const AC = { id: 'AC1', check: { command: 'node --test acceptance.mjs', expected_exit: 0 } };
const trialTask = (extra = {}) => ({ id: TASK, actuals: { session: 'worker' }, acceptance_criteria: [AC], ...extra });
const snapshot = (extra = {}) => ({ version: 1, task: TASK, pr: 12, head: HEAD,
  session: 'collector', source: 'trial/artifacts/pr-12.json', landed_at: '2026-10-01T00:00:00Z',
  observed_through: '2026-10-15T00:00:00Z',
  required_check: { name: 'ci-ok', head: HEAD, conclusion: 'success', evidence: 'actions/runs/12' },
  acceptance_checks: [{ id: 'AC1', command: AC.check.command, head: HEAD, session: 'verifier', exit_code: 0, evidence: 'trial/rerun.log' }], ...extra });
const defectTask = (at, extra = {}) => ({ id: DEFECT, created: at.slice(0, 10),
  defects: [{ task: TASK, pr: 12, head: HEAD, observed_at: at, evidence: 'regression test fails on this change', ...extra }] });
const observe = (records = [snapshot()], tasks = [trialTask()]) => applyOutcomes([row('candidate', { id: TASK, pr: 12, run: null, outcome: null, refusals: null })],
  { records, tasks, now: Date.parse('2026-11-01T00:00:00Z') })[0];


test('objective acceptance requires final-head required check, independent acceptance reruns and completed window', () => {
  const r = observe();
  assert.deepEqual([r.outcome, r.refusals, r.refusal_source], ['accepted', 0, 'objective']);
  const report = gate([...Array(5).fill(r), ...five('incumbent')]);
  assert.equal(report.verdict, 'pass');
  assert.equal(report.candidate_metrics.objective.accepted, 5);
});

test('a failing required check refuses a trial even below the sample minimum', () => {
  const r = observe([snapshot({ required_check: { ...snapshot().required_check, conclusion: 'failure' } })]);
  assert.deepEqual([r.outcome, r.refusals], ['refused', 1]);
  assert.equal(gate([r, ...five('incumbent')]).verdict, 'fail');
});

test('a failed independent acceptance check refuses despite green required CI', () => {
  const r = observe([snapshot({ acceptance_checks: [{ ...snapshot().acceptance_checks[0], exit_code: 1 }] })]);
  assert.deepEqual([r.outcome, r.refusals], ['refused', 1]);
});

test('an unobserved dispatched unit never becomes accepted even beside five passing units', () => {
  const r = observe([]);
  assert.deepEqual([r.outcome, r.refusals], [null, null]);
  assert.equal(gate([r, ...Array(5).fill(observe()), ...five('incumbent')]).verdict, 'insufficient');
});

test('checks on an old head and checks rerun by the author leave objective acceptance unknown', () => {
  for (const changed of [
    { required_check: { ...snapshot().required_check, head: OLD_HEAD } },
    { acceptance_checks: [{ ...snapshot().acceptance_checks[0], head: OLD_HEAD }] },
    { acceptance_checks: [{ ...snapshot().acceptance_checks[0], session: 'worker' }] },
    { session: 'worker' },
  ]) assert.equal(observe([snapshot(changed)]).outcome, null);
});

test('every acceptance criterion needs a matching command and a real exit result', () => {
  for (const acceptance_checks of [[], [{ ...snapshot().acceptance_checks[0], command: 'true' }],
    [{ ...snapshot().acceptance_checks[0], exit_code: '0' }], [{ ...snapshot().acceptance_checks[0], evidence: '' }]]) {
    assert.equal(observe([snapshot({ acceptance_checks })]).outcome, null);
  }
  assert.equal(observe([snapshot()], [trialTask({ acceptance_criteria: [AC, { id: 'AC2', text: 'manual only' }] })]).outcome, null);
});

test('independent reruns compare the actual exit with the criterion expected exit', () => {
  assert.equal(observe([snapshot({ acceptance_checks: [{ ...snapshot().acceptance_checks[0], exit_code: 2 }] })],
    [trialTask({ acceptance_criteria: [{ ...AC, check: { ...AC.check, expected_exit: 2 } }] })]).outcome, 'accepted');
});

test('an open or future-dated observation window stays unknown', () => {
  for (const observed_through of ['2026-10-14T23:59:59Z', '2026-12-01T00:00:00Z', null]) {
    assert.equal(observe([snapshot({ observed_through })]).outcome, null);
  }
});

test('a defect linked by a later task within the inclusive 14-day window refuses the unit', () => {
  for (const at of ['2026-10-02T00:00:00Z', '2026-10-15T00:00:00Z']) {
    const r = observe([snapshot()], [trialTask(), defectTask(at)]);
    assert.deepEqual([r.outcome, r.refusals, r.objective_outcome.defects], ['refused', 1, [DEFECT]]);
  }
});

test('a defect linked outside the window is reported but does not change the trial outcome', () => {
  const r = observe([snapshot()], [trialTask(), defectTask('2026-10-15T00:00:01Z')]);
  assert.equal(r.outcome, 'accepted');
  assert.deepEqual(r.objective_outcome.outside_window, [DEFECT]);
});

test('defect links must identify this task, pull request and final head, with dated evidence', () => {
  for (const extra of [{ task: 'T-000000000009' }, { pr: 13 }, { head: OLD_HEAD }, { evidence: '' }]) {
    assert.equal(observe([snapshot()], [trialTask(), defectTask('2026-10-02T00:00:00Z', extra)]).outcome, 'accepted');
  }
  assert.ok(defectErrors([{ task: TASK }]).length);
});

test('a malformed later snapshot cannot resurrect an earlier successful snapshot', () => {
  const r = observe([snapshot(), { task: TASK, pr: 12, version: 999 }]);
  assert.equal(r.outcome, null);
  assert.match(r.objective_outcome.problems.join(' '), /invalid/);
});

test('operator reviews stay separate from objective outcomes and never fill absent observations', () => {
  for (const original of [observe(), observe([])]) {
    const r = applyReviews([original], { sessionOf: () => 'worker', reviewsFor: () => [
      { pr: 12, seat: 'operator', session: null, merged: true, decision: 'accepted' },
      { pr: 12, seat: 'operator', session: null, decision: 'refused' },
    ] })[0];
    assert.equal(r.outcome, original.outcome);
    assert.equal(r.refusals, original.refusals);
    const report = gate([r]);
    assert.deepEqual(report.candidate_metrics.operator_review, { accepted: 1, refused: 1 });
    assert.match(gateText(report), /operator reviews \(not gated\): 1 accepted, 1 refused/);
  }
});

test('every gate report states the wrong-problem and unobserved-defect limits even without data', () => {
  const report = gate([]);
  assert.match(report.limitations, /right problem/);
  assert.match(gateText(report), /unlinked or late defects/);
});

// Dispatched closes get their PR and cycle from landing, CI rounds from job history,
// and acceptance/refusal from an independent final-head snapshot.
test('Mirror admission evidence derives refusals, first-pass and CI attempts from independent records', () => {
  const model = 'Beam-1.0-501B-A23B';
  const tasks = Array.from({ length: 5 }, (_, i) => trialTask({ id: `T-${String(i + 1).padStart(12, '0')}`,
    status: 'DONE', kind: 'bugfix', actuals: { session: `worker-${i}`, harness: 'mirror', model } }));
  const landed = Date.parse('2026-10-01T00:00:00Z');
  const rows = ledgerRows(tasks, { sessionStart: () => landed - 30 * 60000,
    landing: t => ({ pr: 12 + tasks.indexOf(t), at: landed }) });
  const records = rows.map(r => snapshot({ task: r.id, pr: r.pr }));
  const first = [run([job(1, 'success')])];
  const repaired = [run([job(1, 'failure'), job(2, 'success')], { run_attempt: 2 })];
  function measure(snapshots, histories) {
    const enriched = rows.map((r, i) => ({ ...r, ...ciRounds(histories[i]) }));
    const trial = applyOutcomes(enriched, { records: snapshots, tasks, now: Date.parse('2026-11-01T00:00:00Z') });
    const report = gateReport([...trial, ...five('incumbent')], `mirror/${model}`);
    return { trial, report };
  }
  const histories = [repaired, first, first, first, first];
  const { trial, report } = measure(records, histories);
  assert.deepEqual(trial.map(r => [r.refusals, r.first_pass, r.ci_attempts]),
    [[0, false, 2], [0, true, 1], [0, true, 1], [0, true, 1], [0, true, 1]]);
  assert.equal(report.verdict, 'pass');
  assert.deepEqual(report.candidate_metrics.first_pass, { share: 0.8, n: 5 });
  assert.deepEqual(report.candidate_metrics.ci_attempts, { median: 1, n: 5 });

  const failed = { ...records[0], acceptance_checks: [{ ...records[0].acceptance_checks[0], exit_code: 1 }] };
  const refused = measure([failed, ...records.slice(1)], histories);
  assert.deepEqual([refused.trial[0].outcome, refused.trial[0].refusals, refused.report.verdict], ['refused', 1, 'fail']);
  const noSnapshot = measure(records.slice(1), histories);
  assert.deepEqual([noSnapshot.trial[0].refusals, noSnapshot.trial[0].ci_attempts, noSnapshot.report.verdict],
    [null, 2, 'insufficient']);
  const noCi = measure(records, tasks.map(() => []));
  assert.deepEqual([noCi.trial[0].refusals, noCi.trial[0].first_pass, noCi.trial[0].ci_attempts, noCi.report.verdict],
    [0, null, null, 'insufficient']);
});
