// AC4 (T-MVYYJT2CVD48): docs/OPS-MENU.md documents the in-tab plan view, its keys and fallbacks, and names its tests in
// "Behaviour the tests pin"; help, the status-line installation and the opt-out match what the code does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { operatorHelp } from '../lib/operator-help.mjs';

const read = f => readFileSync(f, 'utf8');
const ops = read('docs/OPS-MENU.md');
const section = ops.slice(ops.indexOf("## PLAN: the agent tab's durable plan"), ops.indexOf('## Markdown in the views'));
const pins = ops.slice(ops.indexOf('## Behaviour the tests pin'));

test('OPS-MENU documents the view, its surfaces, keys, fallbacks, labels and routing limits', () => {
  assert.ok(section.length > 1000, 'the PLAN section exists before Markdown in the views');
  for (const s of ['ops/durable_plan_view.mjs', 'claude/statusline-throttled.sh', 'orbit plan view --once --compact --no-pr', 'orbit plan view --watch',
    'wt plan [<worktree>]', 'ORBIT_PLAN_PANE=1', 'ORBIT_PLAN_STATUSLINE=0', '300-second', '`q` quits', '`r` refreshes', 'SIGHUP', 'resize',
    'task-progress', 'pull-request-number', 'no script callback', 'Mirror', 'unknown', 'STALE', 'none', 'unavailable', 'older head',
    'never a bare "X of N"', 'escaped', 'requested', 'applied', 'evidence gap', 'a recommendation is not a launch grant', 'orbit backlog-state plan',
    'lib/durable-plan-observations.mjs', 'planSnapshot', 'no network call', 'backlog.liveIndex.enabled: false', 'orbit update']) {
    assert.ok(section.includes(s), `PLAN section names ${s}`);
  }
  for (const t of ['tests/durable-plan-view.test.mjs', 'tests/durable-plan-tab.test.mjs', 'tests/durable-plan-observations.test.mjs', 'tests/durable-plan-view-docs.test.mjs']) {
    assert.ok(pins.includes(t), `Behaviour the tests pin names ${t}`);
  }
  assert.match(ops, /\| `ops\/durable_plan_view\.mjs` \|/, 'What lives where has the module');
});

test('help, status line, CLI and changelog agree with the documented install and opt-out', () => {
  const plan = operatorHelp('plan');
  assert.match(plan, /orbit plan view \[--once\|--watch\] \[--compact\|--full\]/); assert.match(plan, /q quits, r refreshes the PR check/); assert.match(plan, /selects no route/);
  assert.match(operatorHelp('wt'), /wt plan \[<worktree>\]/);
  assert.match(operatorHelp('backlog-state'), /snapshot\|watch\|status\|rebuild\|plan/);
  const statusline = read('claude/statusline-throttled.sh');
  assert.match(statusline, /ORBIT_PLAN_STATUSLINE:-1/); assert.match(statusline, /--once --compact --no-pr/); assert.match(statusline, /TTL=300/);
  assert.match(read('install.sh'), /install_file status-line "\$ORBIT\/claude\/statusline-throttled\.sh"/, 'orbit update installs the wrapper that carries the segment');
  assert.match(read('ops/plan.mjs'), /command === 'view'/);
  assert.match(read('ops/agents.zsh'), /\$branch == plan \]\]; then _plan_tab/);
  const unreleased = read('CHANGELOG.md').split('## [Unreleased]')[1].split('\n## ')[0];
  assert.match(unreleased, /wt plan/); assert.match(unreleased, /ORBIT_PLAN_STATUSLINE=0/); assert.match(unreleased, /ORBIT_PLAN_PANE=1/);
  assert.match(read('docs/DURABLE-PLAN.md'), /OPS-MENU\.md#plan-the-agent-tabs-durable-plan/);
  assert.match(read('docs/plans/durable-agent-plans.md'), /OPS-MENU\.md#plan-the-agent-tabs-durable-plan/);
});
