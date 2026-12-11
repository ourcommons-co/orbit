// A run's state record may name a failure attribution (lib/state-record.mjs, EN-MXIY5YNNGCD5): context, procedure,
// interface or none, with an optional root cause. Optional keys: a record without them stays valid; a bad value is refused.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FAILURE_ATTRIBUTIONS, STATE_RECORD_BRIEF, readStateRecord, validateStateRecord } from '../lib/state-record.mjs';

const record = (extra = {}) => ({ facts: ['a fact'], numbers: { tests: 1 }, uncertainty: [], conclusion: 'Partly done.', next_action: 'fix the fixture',
  changed_paths: ['lib/x.mjs'], ac_results: { AC1: 'fail' }, pr: null, decisions: [], left_undone: ['AC1'], confidence: { value: 30, reason: 'AC1 fails' }, ...extra });

test('each attribution is accepted and kept in the record, with its cause', () => {
  assert.deepEqual(FAILURE_ATTRIBUTIONS, ['context', 'procedure', 'interface', 'none']);
  for (const a of FAILURE_ATTRIBUTIONS) {
    const r = validateStateRecord(record({ failure_attribution: a, failure_cause: 'the pack named the old fixture path' }));
    assert.equal(r.ok, true, JSON.stringify(r.errors));
    assert.equal(r.record.failure_attribution, a);
    assert.equal(r.record.failure_cause, 'the pack named the old fixture path');
    assert.deepEqual(r.ignored, []);
  }
});

test('a record without the optional keys is valid and carries neither', () => {
  const r = validateStateRecord(record());
  assert.equal(r.ok, true);
  assert.equal(Object.hasOwn(r.record, 'failure_attribution'), false);
  assert.equal(Object.hasOwn(r.record, 'failure_cause'), false);
});

test('an unknown attribution, an empty cause or an over-long cause is refused with every fault named', () => {
  const r = validateStateRecord(record({ failure_attribution: 'model', failure_cause: 'x'.repeat(301) }));
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => /failure_attribution must be one of context, procedure, interface, none/.test(e)), r.errors.join('; '));
  assert.ok(r.errors.some((e) => /failure_cause must be/.test(e)));
  assert.equal(validateStateRecord(record({ failure_cause: '  ' })).ok, false);
});

test('final.json with an attribution reads back valid, and the brief asks for it', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'state-record-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'final.json'), JSON.stringify(record({ failure_attribution: 'interface' })));
  const read = readStateRecord(dir);
  assert.equal(read.state, 'valid');
  assert.equal(read.record.failure_attribution, 'interface');
  assert.match(STATE_RECORD_BRIEF, /failure_attribution/);
  assert.match(STATE_RECORD_BRIEF, /root cause, not the symptom/);
});
