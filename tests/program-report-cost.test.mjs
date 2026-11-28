import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { appendProgramEvent, queryProgram } from '../chain/program.mjs';
import { recordProgram } from '../chain/program-records.mjs';
import { programFixture } from './helpers/program-fixture.mjs';
import { recordWorktree } from './helpers/program-test-fixture.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';

test('BF-MVUJ2X0B6TX7: reporting keeps a live reservation after reporter readiness is delayed', () => {
  const result = spawnExited(process.execPath, ['--import', './tests/helpers/program-report-clock.mjs', '--test',
    '--test-name-pattern=^program report preserves status metrics and stage reports in the boundary worktree before settlement$',
    'tests/program-state.test.mjs'], { encoding: 'utf8', env: hermeticEnv(), timeout: 60_000 });
  assert.equal(result.status, 0, `${result.error?.message ?? ''}\n${result.stdout}\n${result.stderr}`);
  const output = result.stdout + result.stderr;
  assert.match(output, /report-cost clock advanced after readiness/);
  const observation = JSON.parse(output.match(/report-cost observation: (.+)/)[1]);
  assert.equal(observation.launch.ts, observation.boundary.since);
  assert.equal(observation.boundary_alive, true);
  assert.equal(observation.budget.settled, 1.5);
  assert.equal(observation.budget.outstanding, 1);
});

for (const example of [
  { name: 'live boundary without usage', live: true, settled: 1.5, outstanding: 1, unknown: false },
  { name: 'dead boundary without usage', live: false, settled: 2.5, outstanding: 0, unknown: true },
  { name: 'ended boundary with unknown usage', live: true, cost: null, settled: 2.5, outstanding: 0, unknown: true },
  { name: 'ended boundary with known usage', live: true, cost: 0.25, settled: 1.75, outstanding: 0, unknown: false },
]) test(`program report accounting: ${example.name}`, async t => {
  const f = await programFixture(t), w = recordWorktree(f), r = f.member();
  r.append('agent-launched', { unit: 1, pid: 999999, budget_usd: 2 });
  r.append('unit-end', { unit: 1, pr: 41, merge_sha: 'merged', closed: [], routed: [], found: [], cost_usd: 1.5 });
  r.append('handover-ready', { unit: 1, next_unit: 2 });
  f.log('unit-accepted', { run_id: r.runId, unit: 1, pr: 41, merge_sha: 'merged', ci: 'success' });
  for (const stage of ['engine', 'briefs']) {
    const report = `report-${stage}.md`;
    writeFileSync(path.join(f.dir, report), `# ${stage}\n`);
    f.log('stage-end', { stage, units_done: 0, cost_usd: 0, clean: true, report });
  }
  const since = new Date(Date.now()).toISOString(), pid = 1234;
  appendProgramEvent(f.context(), 'boundary-launched', {
    lease: 1, run_id: null, boundary_session_id: 'reporter', pid, budget_usd: 1, resumed: false,
  }, null, since);
  f.edit(s => { s.boundary = { lease: 1, session_id: 'reporter', pid, since }; });
  const ended = Object.hasOwn(example, 'cost');
  if (ended) f.log('boundary-ended', { lease: 1, cost_usd: example.cost, last_action: 'end', next_wake: null });
  const probes = [];
  const options = { ...f.opts, at: Date.now() + 1000, isAlive: (candidate, launchedAt) => {
    if (candidate !== pid) return false;
    probes.push({ pid: candidate, since: launchedAt });
    assert.equal(launchedAt, since, 'budget and status observe the same boundary identity');
    return example.live;
  } };
  const before = { state: f.state(), entries: f.entries() };
  const status = await queryProgram(f.id, options);
  const statusProbes = probes.length;
  await recordProgram(f.id, { ...options, worktree: w.worktree });
  const saved = JSON.parse(readFileSync(w.report, 'utf8').match(/```json\n([\s\S]*?)\n```/)[1]);
  assert.deepEqual(saved.metrics, status.metrics);
  assert.deepEqual(saved.budget, status.budget);
  assert.equal(status.boundary_alive, example.live && !ended);
  assert.equal(saved.boundary_alive, status.boundary_alive);
  assert.equal(saved.budget.settled, example.settled);
  assert.equal(saved.budget.outstanding, example.outstanding);
  assert.equal(saved.budget.cost_unknown, example.unknown);
  assert.equal(saved.metrics.program.cost_per_accepted_unit, example.settled);
  assert.deepEqual(saved.budget.invocations.find(i => i.kind === 'boundary'), {
    kind: 'boundary', id: 1, stage: null, settled: ended || !example.live,
    cost_usd: example.cost ?? 1, cost_unknown: example.unknown,
  });
  assert.deepEqual(saved.metrics.program.boundary_coverage, {
    launched: 1, ended: Number(ended), cost_unknown: Number(ended && example.unknown),
  });
  assert.equal(saved.metrics.program.boundary_usd_per_accepted_unit, ended ? example.cost : null);
  if (!ended) {
    assert.ok(statusProbes > 0, 'status checked the controlled process identity');
    assert.ok(probes.length > statusProbes, 'report checked the same controlled process identity');
  }
  assert.deepEqual({ state: f.state(), entries: f.entries() }, before, 'neither read settles the active boundary');
});
