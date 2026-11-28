import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { checkMapPerformance, mapProject } from './helpers/backlog-fixture.mjs';

test('the real 200-task map preserves every blocker and dependency', (t) => {
  const p = mapProject(t);
  assert.ok(!Object.keys(p.env).some(key => key.startsWith('ORBIT_')));
  const { result } = checkMapPerformance(t, p);
  assert.equal(result.ok, true);
  assert.equal(result.data.blockers.length, 150);
  assert.equal(result.data.edges.length, 150);
  assert.deepEqual(result.data.cycles, []);
  const edges = p.ids.flatMap((id, i) => i % 4 ? [[p.ids[i - 1], id]] : []);
  assert.deepEqual(result.data.edges.map(edge => edge.join(' ')).sort(), edges.map(edge => edge.join(' ')).sort());
  const first = result.data.blockers.find(row => row.id === p.ids[0]);
  assert.equal(first.title, 'Task 0');
  assert.equal(first.impact, 9); // Tasks 1, 2 and 3 weigh 2 + 3 + 4.
  assert.equal(first.state, 'ready');
  assert.deepEqual(first.waits_on, []);
  const next = result.data.blockers.find(row => row.id === p.ids[1]);
  assert.equal(next.impact, 7);
  assert.equal(next.state, 'blocked');
  assert.deepEqual(next.waits_on, [p.ids[0]]);
});

test('a failed real map command cannot count as a fast timing success', (t) => {
  const p = mapProject(t);
  writeFileSync(join(p.main, '.orbit', 'config.json'), '{broken');
  // Even a zero-duration failure must fail before the timing result is accepted.
  t.mock.method(performance, 'now', () => 0);
  const r = p.cli(['map', '--json']);
  assert.equal(r.status, 1);
  assert.equal(JSON.parse(r.stdout).ok, false);
  assert.match(r.stderr, /not valid JSON/);
  assert.throws(() => checkMapPerformance(t, p), /not valid JSON/);
});

test('T-MVOUATGG0HE9: isolated budgets precede suites and audits that can leave detached workloads', () => {
  const workflow = parse(readFileSync(new URL('../.github/workflows/test.yml', import.meta.url), 'utf8'));
  for (const name of ['test', 'test-macos-full']) {
    const steps = workflow.jobs[name].steps;
    const budgets = steps.filter(step => step.env?.ORBIT_PERF_CHECK === '1');
    assert.equal(budgets.length, 2, `${name}: both isolated budgets remain`);
    const producers = steps.filter(step => !budgets.includes(step)
      && /--test(?:\s|$)|tests\/helpers\/ci-shard\.mjs|ops\/acceptance_evidence\.mjs/.test(step.run ?? ''));
    assert.ok(producers.length > 0);
    for (const budget of budgets) for (const producer of producers) {
      assert.ok(steps.indexOf(budget) < steps.indexOf(producer),
        `${name}: ${budget.name} must precede ${producer.name}; a timed-out suite can outlive its process group`);
    }
  }
});
