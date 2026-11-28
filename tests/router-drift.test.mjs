// Router S8 (T29, T30): drift invalidation and retirement, through S1's route.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { route } from '../lib/router/controller.mjs';
import { driftCheck, forSelection, historyFor, retirement } from '../lib/router/drift.mjs';
import { MODELS } from '../chain/harnesses.mjs';
import { OPUS, FABLE, request, ctx, qual, ledger, unreachable, codes } from './helpers/router-fixture.mjs';

const pinned = (config, over = {}) => qual(config, { pinned: { build: '2.1.309', alias_target: 'claude-opus-5-5', effort_semantics: 'v2', ...over } });
const observed = { builds: { claude: '2.1.309' }, aliases: { [OPUS.model]: 'claude-opus-5-5', [FABLE.model]: 'claude-opus-5-5' }, effortSemantics: { claude: 'v2' } };

test('T29: a changed build, alias target or effort semantics invalidates automatic eligibility pending requalification', () => {
  const q = pinned(OPUS);
  assert.equal(driftCheck([q], observed).valid.length, 1);
  for (const [label, seen] of [['build', { ...observed, builds: { claude: '2.1.310' } }], ['alias', { ...observed, aliases: { [OPUS.model]: 'claude-opus-5-6' } }],
    ['effort', { ...observed, effortSemantics: { claude: 'v3' } }], ['unobserved', { ...observed, builds: {} }]]) {
    const { valid, invalidated } = driftCheck([q], seen);
    assert.equal(valid.length, 0, label);
    assert.ok(['drift', 'drift-unknown'].includes(invalidated[0].reasons[0].code), label);
    // Without a valid qualification the configuration is excluded before any choice.
    const decision = route(request(), ctx({ qualifications: valid, predictor: unreachable }));
    assert.equal(decision.outcome, 'refused', label);
    assert.ok(decision.excluded.some(x => x.config.model === OPUS.model && codes(x.reasons).includes('unqualified-role')), label);
  }
});

test('T30: retirement excludes a configuration from new selection and keeps its history queryable', () => {
  const rows = [...ledger(OPUS, 3), ...ledger(FABLE, 2)];
  const retired = [retirement(OPUS, { at: '2026-11-03T00:00:00Z', by: 'operator', reference: 'retire:opus-test' })];
  const selection = forSelection({ roster: MODELS, qualifications: [qual(OPUS), qual(FABLE)] }, retired);
  assert.ok(!selection.roster.some(m => m.id === OPUS.model));
  assert.deepEqual(selection.qualifications.map(q => q.model), [FABLE.model]);
  const decision = route(request(), ctx({ ...selection, incumbents: [OPUS, FABLE], predictor: unreachable }));
  assert.equal(decision.outcome, 'selected');
  assert.deepEqual(decision.choice, { ...FABLE, effort: null });
  assert.equal(historyFor(rows, OPUS).length, 3, 'the retired configuration\'s outcomes stay queryable');
});
