import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readiness } from '../ops/readiness.mjs';
import { TEMPLATES } from '../ops/templates.mjs';

const ac = (covers, command = 'node --test tests/readiness.test.mjs', extra = {}) => ({ id: covers, text: covers, covers, check: { command, ...extra } });
const complete = () => ({ kind: 'feature', acceptance_criteria: [ac('behaviour-test'), ac('docs-updated', "grep -q ready docs/CONFIG.md"), ac('suite-green', 'npm test')] });
const changed = (change) => { const row = complete(); change(row); return row; };
const cases = [
  ['1 zero criteria', { acceptance_criteria: [] }, ['no_criteria']],
  ['2 missing kind', changed(r => delete r.kind), ['kind_missing']],
  ['2 unknown kind', changed(r => r.kind = 'unrecognised'), ['kind_unknown']],
  ['3 missing coverage', { kind: 'bugfix', acceptance_criteria: [ac('suite-green', 'npm test')] }, ['uncovered']],
  ['4 template placeholder', changed(r => r.acceptance_criteria[0].check.command = 'node --test tests/<area>.test.mjs'), ['template_default']],
  ['5a blank covering check', changed(r => r.acceptance_criteria[0].check.command = '  '), ['uncovered', 'check_blank']],
  ['5b blank other check', changed(r => r.acceptance_criteria.push(ac(undefined, '  '))), ['check_blank']],
  ['5c missing covering check', changed(r => delete r.acceptance_criteria[0].check), ['uncovered']],
  ['5c optional manual criterion', changed(r => r.acceptance_criteria.push({ id: 'manual', text: 'Inspect the result' })), []],
  ...['zero', -1, 1.5, 256, null, true].map(exit => [`6 invalid exit ${exit}`, changed(r => r.acceptance_criteria[0].check.expected_exit = exit), ['exit_invalid']]),
  ['7 fully specified', complete(), []],
  ['8 shell redirection', changed(r => r.acceptance_criteria[0].check.command = 'node --test tests/readiness.test.mjs >/dev/null 2>&1 && node x.mjs < tests/fixtures/in.json'), []],
  ['9 literal brackets', changed(r => r.acceptance_criteria[1].check.command = "grep -q 'kind <id>' backlog/README.md"), []],
  ['10 adapter without criteria', { id: 'T-AAAAAAAAAAAA', status: 'TODO' }, ['readiness_unknown']],
];
for (const [name, row, codes] of cases) test(name, () => {
  const before = structuredClone(row);
  const verdict = readiness(row);
  assert.deepEqual(verdict.reasons.map(r => r.code), codes);
  assert.equal(verdict.ready, codes.length === 0);
  assert.equal(verdict.unknown, name.startsWith('10'));
  assert.deepEqual(row, before, 'readiness never mutates a task');
  assert.ok(verdict.reasons.every(r => typeof r.detail === 'string' && r.detail.length));
});

test('valid exits include absent, zero and 255', () => {
  for (const exit of [undefined, 0, 255]) {
    const row = complete();
    if (exit !== undefined) row.acceptance_criteria[0].check.expected_exit = exit;
    assert.equal(readiness(row).ready, true);
  }
});

test('placeholder defaults follow every template and an added kind without changing readiness', () => {
  for (const [kind, template] of Object.entries(TEMPLATES)) {
    for (const required of template.required.filter(r => /<[^>]+>/.test(r.check_hint))) {
      const row = { kind, acceptance_criteria: template.required.map(r => ac(r.tag, r.tag === required.tag ? r.check_hint : 'npm test')) };
      assert.deepEqual(readiness(row).reasons.map(r => r.code), ['template_default']);
    }
  }
  const templates = { future: { required: [{ tag: 'new-proof', check_hint: 'check <new target>' }] } };
  assert.deepEqual(readiness({ kind: 'future', acceptance_criteria: [ac('new-proof', 'check <new target>')] }, { templates }).reasons.map(r => r.code), ['template_default']);
  assert.deepEqual(readiness({ kind: 'future', acceptance_criteria: [ac('other', 'npm test')] }, { templates }).reasons.map(r => r.code), ['uncovered']);
  assert.equal(readiness(changed(r => r.acceptance_criteria[0].check.command = 'node --test tests/<handwritten>.test.mjs')).ready, true);
});
