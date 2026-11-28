// Router S4 (T21, T22): complete delivery episodes and delayed outcomes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { denominators, observeDefect } from '../lib/router/episodes.mjs';

test('T21: delivered, failed, abstained, abandoned and unknown episodes all stay in the denominators', () => {
  const d = denominators([{ id: 'a', outcome: 'delivered' }, { id: 'b', outcome: 'failed' }, { id: 'c', outcome: 'abstained' },
    { id: 'd', outcome: 'abandoned' }, { id: 'e', outcome: null }]);
  assert.deepEqual(d, { total: 5, delivered: 1, failed: 1, abstained: 1, abandoned: 1, missing: 1, delivered_rate: 0.2, coverage: 0.8 });
  assert.deepEqual(denominators([]), { total: 0, delivered: 0, failed: 0, abstained: 0, abandoned: 0, missing: 0, delivered_rate: null, coverage: null });
});

test('T22: an escaped defect updates the provisional outcome, links the parent repair and keeps uncertainty', () => {
  const delivered = { id: 'child-1', outcome: 'delivered', observation: 'provisional' };
  const after = observeDefect(delivered, { defect: 'regression in stage verify', attributed_to: 'uncertain', repair: 'PR-1201', at: '2026-11-04T00:00:00Z' });
  assert.equal(after.outcome, 'delivered', 'the delivery event stands');
  assert.equal(after.observation, 'defect-observed');
  assert.deepEqual(after.repairs, ['PR-1201']);
  assert.equal(after.attribution_uncertain, true);
  assert.deepEqual(after.history, [{ at: '2026-11-04T00:00:00Z', from: 'provisional', to: 'defect-observed' }]);
  const again = observeDefect(after, { defect: 'second', attributed_to: 'child', at: '2026-11-05T00:00:00Z' });
  assert.equal(again.defects.length, 2);
  assert.equal(again.attribution_uncertain, true, 'earlier uncertainty is not erased');
  assert.equal(delivered.observation, 'provisional', 'the original record is not rewritten');
});
