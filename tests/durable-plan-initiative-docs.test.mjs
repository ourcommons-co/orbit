// EN-MVZ2GQPWX1P7 AC4: the initiative overview links each slice's completion evidence and the integrated checks; the
// operator docs and help describe dispatch application, inheritance and revision, requested versus actual, and the
// unsupported-provider fallback; what is not shipped stays labeled proposed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { operatorHelp } from '../lib/operator-help.mjs';

const read = (file) => readFileSync(file, 'utf8');

test('the overview links every slice, its landing pull request and its evidence, and the integrated checks exist', () => {
  const doc = read('docs/plans/durable-agent-plans.md');
  for (const [id, pr] of [['T-MVYYJF7KPA26', 1022], ['T-MVYYJSE8WK8D', 1033], ['T-MVYYJSM9XOZF', 1053], ['T-MVYYJT2CVD48', 1058], ['T-MVYYJTA9GABW', 1026]]) {
    const row = doc.split('\n').find((l) => l.startsWith('| ') && l.includes(`[${id}]`) && l.includes(`#${pr}`));
    assert.ok(row, `${id} is listed with #${pr}`);
    for (const [, file] of row.matchAll(/`(tests\/[\w.-]+\.test\.mjs)`/g)) assert.ok(existsSync(file), `${id}: ${file} exists`);
  }
  for (const file of ['tests/durable-plan-initiative.test.mjs', 'tests/durable-plan-routing-continuity.test.mjs']) {
    assert.ok(doc.includes(`\`${file}\``), `the overview names ${file}`);
    assert.ok(existsSync(file));
  }
  for (const anchor of ['real-client-smoke', 'codex-qualification-evidence', 'dispatch-application', 'trust-boundary-and-disabled-provider-fallback']) {
    assert.ok(doc.includes(`../DURABLE-PLAN.md#${anchor}`), `links ${anchor}`);
    assert.match(read('docs/DURABLE-PLAN.md'), new RegExp(`^##+ ${anchor.replace(/-/g, '[ -]').replace('real[ -]client', 'Real-client')}`, 'mi'), `DURABLE-PLAN has ${anchor}`);
  }
  assert.doesNotMatch(doc, /Dispatch application remains \*\*proposed\*\*/, 'shipped work is no longer labeled proposed');
  // Pinned on the gate reference, not a status word: the activation stays with the Router plan's gates until they pass.
  assert.match(doc, /Routing stays inactive until the router mode and\s+gate evidence allow it \(\[Router gates\]\(model-routing\.md#gates-and-activation\)\); that activation is future work/, 'routing activation stays future work behind the gates');
});

test('operator docs and help describe dispatch application: explicit inheritance, revision, stale writers, requested versus actual, Mirror', () => {
  const doc = read('docs/DURABLE-PLAN.md');
  const section = doc.split('## Dispatch application\n')[1].split('\n## ')[0];
  for (const phrase of ['--binding', 'scope-unbound', 'Reuse never predicts', '`revise`', 'plan-stale', 'already-authorized recorded fallback',
    'router.mode', '--router-decision', 'ORBIT_ROUTER_DECISION', 'router-decision.json', 'observation: unknown', 'Mirror']) {
    assert.ok(section.includes(phrase), `Dispatch application: ${phrase}`);
  }
  const help = operatorHelp('plan');
  assert.match(help, /orbit plan route --step <id> --binding <kind>:<id> --input <file\.json>/);
  assert.match(help, /applied only as router\.mode and the gates allow/);
  assert.match(read('docs/ROUTER.md'), /`orbit plan route --out` writes the decision file/);
});
