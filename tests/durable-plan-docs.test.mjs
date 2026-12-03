import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { operatorHelp } from '../lib/operator-help.mjs';
import { fixture, firstCreate } from './helpers/durable-plan-fixture.mjs';

const doc = readFileSync('docs/DURABLE-PLAN.md', 'utf8');
test('documented create payload runs through the real CLI and matches the shipped snapshot schema', t => {
  const f = fixture(t);
  const input = JSON.parse(doc.split("<<'JSON'\n")[1].split('\nJSON\n')[0]);
  const r = f.cli(firstCreate, input);
  assert.equal(r.status, 0, r.stderr);
  const { plan, record } = JSON.parse(r.stdout);
  assert.equal(plan.version, 1); assert.equal(plan.current_step, 'implement');
  assert.deepEqual(plan.goal, input.goal);
  assert.deepEqual(JSON.parse(readFileSync(record)).revisions, [plan]);
  for (const field of Object.keys(plan)) assert.ok(doc.includes(`\`${field}\``) || doc.includes(field), `schema omits ${field}`);
});

test('help and operator documentation pin explicit verbs, lifecycle, recovery and disabled-provider fallback', () => {
  const help = operatorHelp('plan');
  assert.ok(operatorHelp().includes('orbit plan create|show|history'));
  for (const verb of ['create', 'show', 'history', 'update', 'attach', 'retire', 'replace', 'revise', 'receipt']) {
    assert.ok(help.includes(verb)); assert.ok(doc.includes(verb));
  }
  for (const flag of ['--input', '--expected-revision', '--plan', '--json']) assert.ok(help.includes(flag) && doc.includes(flag));
  for (const contract of ['writer.lock', 'record.json', '2048', '256 KiB', '8 MiB', 'compare-and-swap', 'disabled', 'Mirror', 'corrupt', 'symlink', 'retired', 'No network call', 'not permission']) assert.ok(doc.includes(contract), contract);
  assert.match(help, /Reference: docs\/DURABLE-PLAN.md/);
  assert.match(readFileSync('docs/README.md', 'utf8'), /\(DURABLE-PLAN.md\)/);
  assert.match(readFileSync('CHANGELOG.md', 'utf8').split('## [Unreleased]')[1].split('\n## ')[0], /orbit plan create\|show/);
});

test('Router baseline and store guide agree on optional versioned intent, immutable actual references and authority limits', () => {
  const baseline = readFileSync('docs/superpowers/specs/2026-11-02-model-routing-design.md', 'utf8');
  for (const field of ['extensions.routing', 'step_revision', 'decision_revision', 'requested', 'actual', 'acceptance_ref', 'policy_ref', 'qualification_ref', 'input_refs', 'recovery_refs', 'receipt_ref', 'dispatch_key', 'needs_revalidation']) assert.ok(doc.includes(field) && baseline.includes(field), field);
  assert.match(baseline, /Version 1 persistence agreement \(T-MVYYJF7KPA26\)/);
  assert.match(doc, /Absence of `extensions.routing` is fully supported/);
  assert.match(doc, /never grants launch, spending, budget renewal or acceptance/);
  assert.match(doc, /Do not store credentials, whole prompts/);
  assert.match(doc, /Dispatch, restore and checklist progress must not rerun suitability prediction/);
});


test('PlanFence documents fork-point task progress and non-advancing dispatch checks', () => {
  for (const contract of ['fork-point content', 'spec.effects.writes', 'Uncommitted edits', 'untracked task files',
    'missing disk', 'Task changes merged', 'validate --check', 'without writing or clearing', 'refused dispatch spends no strike']) {
    assert.ok(doc.includes(contract), contract);
  }
});
