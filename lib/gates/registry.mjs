// The gate registry (docs/GATES.md): each gate's described options, its ordered rules, its empty model slot, its fallback
// and where its truth is later observed, and evaluate(), which answers a gate from those alone. This module is the pure
// table: no process, clock or file. decide() in decide.mjs writes the ledger row and reads the mode.
import { createHash } from 'node:crypto';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const sha = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16);

function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (!isObject(v)) return v;
  return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]));
}
/** The same state hashes the same whatever order its keys were built in. */
export const inputsHash = (state) => sha(JSON.stringify(sortKeys(state ?? null)));

/** A rule answers for a set of failures only when every one is covered: an empty set, or one uncovered failure, is not. */
const allIn = (items, set) => Array.isArray(items) && items.length > 0 && Array.isArray(set) && items.every((item) => set.includes(item));
const anyIn = (items, set) => Array.isArray(items) && Array.isArray(set) && items.some((item) => set.includes(item));

/** The share of cause entries that repeat an earlier entry: [first, fix round, fix round, fix round] is 0.5. */
export function repeatRate(causes) {
  if (!Array.isArray(causes) || causes.length === 0) return 0;
  return (causes.length - new Set(causes).size) / causes.length;
}

const GATE_TABLE = {
  'ci-failure-class': {
    options: {
      flake: 'Every failing test is on the quarantine list: the failure says nothing about this change.',
      'pre-existing': 'Every failing test fails on the tip of the base too: the failure is not this change\'s.',
      regression: 'This change broke something: a test it adds is failing.',
      infrastructure: 'The run never got to test the change: the runner or the environment failed.',
      abstain: 'The rules cannot say.',
    },
    canonical_order: ['flake', 'pre-existing', 'regression', 'infrastructure', 'abstain'],
    rules: [
      { id: 'runner-acquire-error', verdict: 'infrastructure', says: 'A runner-acquire error', when: (s) => s.runner_acquire_error === true },
      { id: 'all-quarantined', verdict: 'flake', says: 'Every failing test is on the quarantine list', when: (s) => allIn(s.failing_tests, s.quarantined_tests) },
      { id: 'all-fail-on-tip', verdict: 'pre-existing', says: 'Every failing test also fails on the tip', when: (s) => allIn(s.failing_tests, s.tip_failing_tests) },
      { id: 'new-test-fails', verdict: 'regression', says: 'A failing test is one this diff adds', when: (s) => anyIn(s.failing_tests, s.added_tests) },
    ],
    model: null,
    fallback: { kind: 'operator', verdict: 'abstain' },
    truth_source: 'The Linux rerun on the batch tree and the tip, and the eventual green.',
  },
  'macos-only-class': {
    options: {
      'timing-flake': 'Every failing test is in the Darwin timing quarantine.',
      'darwin-real': 'A real failure on macOS.',
      abstain: 'The rules cannot say.',
    },
    canonical_order: ['timing-flake', 'darwin-real', 'abstain'],
    rules: [
      { id: 'all-timing-quarantined', verdict: 'timing-flake', says: 'Every failing test is in the Darwin timing quarantine', when: (s) => allIn(s.failing_tests, s.darwin_quarantined_tests) },
    ],
    model: null,
    fallback: { kind: 'operator', verdict: 'abstain' },
    truth_source: 'The macOS rerun of the failing tests on the batch tree.',
  },
  'risk-tier': {
    options: {
      low: 'A small change away from the hub files, with no red round.',
      medium: 'A middling diff (over 100 lines changed), or one red round so far.',
      high: 'Irreversible, on a hub file, a large diff (over 500 lines changed), or two or more red rounds.',
    },
    canonical_order: ['low', 'medium', 'high'],
    rules: [
      { id: 'irreversible-route', verdict: 'high', says: 'The task is routed irreversible', when: (s) => s.route_class === 'irreversible' },
      { id: 'touches-hub-file', verdict: 'high', says: 'A touched path is a hub file', when: (s) => anyIn(s.paths, s.hub_files) },
      { id: 'two-red-rounds', verdict: 'high', says: 'Two or more red rounds so far', when: (s) => s.prior_red_rounds >= 2 },
      { id: 'large-diff', verdict: 'high', says: 'Over 500 lines changed', when: (s) => s.lines_changed > 500 },
      { id: 'middling-diff-or-one-red-round', verdict: 'medium', says: 'Over 100 lines changed, or one red round', when: (s) => s.lines_changed > 100 || s.prior_red_rounds === 1 },
      { id: 'small-diff', verdict: 'low', says: 'At most 100 lines changed and no red round', when: (s) => Number.isFinite(s.lines_changed) },
    ],
    model: null,
    fallback: { kind: 'deterministic', verdict: 'high' },
    truth_source: 'Whether the change lands green or goes red at landing.',
  },
  'needs-socrates': {
    options: {
      'additive-only': 'The plan change only adds, and no pinned section changed: no Socrates.',
      'changes-pinned': 'The plan change alters a pinned section: Socrates reviews it.',
      abstain: 'The detector has no verdict: Socrates reviews it.',
    },
    canonical_order: ['additive-only', 'changes-pinned', 'abstain'],
    rules: [
      { id: 'detector-additive', verdict: 'additive-only', says: 'The append detector says additive', when: (s) => s.append_detector === 'additive' },
      { id: 'detector-changes-pinned', verdict: 'changes-pinned', says: 'The append detector says a pinned section changed', when: (s) => s.append_detector === 'changes-pinned' },
    ],
    model: null,
    fallback: { kind: 'socrates', verdict: 'abstain' },
    truth_source: 'A sample of the operator\'s adjudications, and CI.',
  },
  'stuck-worker': {
    options: {
      'retry-same': 'Another attempt with the same family.',
      'reroute-family': 'The causes are repeating: another model family.',
      'route-operator': 'Two attempts are spent, or the state cannot say: the operator.',
    },
    canonical_order: ['retry-same', 'reroute-family', 'route-operator'],
    rules: [
      { id: 'causes-repeat', verdict: 'reroute-family', says: 'RRR of at least 0.5 over at least 3 cause entries', when: (s) => Array.isArray(s.causes) && s.causes.length >= 3 && repeatRate(s.causes) >= 0.5 },
      { id: 'two-attempts', verdict: 'route-operator', says: 'Two attempts spent', when: (s) => s.attempts >= 2 },
      { id: 'attempts-left', verdict: 'retry-same', says: 'Fewer than two attempts spent', when: (s) => Number.isInteger(s.attempts) && s.attempts >= 0 },
    ],
    model: null,
    fallback: { kind: 'operator', verdict: 'route-operator' },
    truth_source: 'The next attempt\'s outcome.',
  },
};

/** A hash of the gate's whole policy, predicates included, so a rule edit cannot be judged under its old version. */
const policyVersion = (gate) => sha(JSON.stringify(gate, (_, v) => (typeof v === 'function' ? v.toString() : v)));

export const GATES = Object.freeze(Object.fromEntries(Object.entries(GATE_TABLE).map(([id, gate]) => [id, Object.freeze({ id, ...gate, policy_version: policyVersion(gate) })])));

/**
 * The gate's answer over the state: the first rule that holds, else the fallback. `q` is 1 for a rule and null for a
 * fallback, which is no measure of anything. `abstained` means the gate escalates to its fallback's owner rather than
 * answering; a deterministic fallback answers. A state that is not an object reaches the fallback; an unknown gate is the
 * caller's bug and throws.
 */
export function evaluate(gateId, state) {
  const gate = Object.hasOwn(GATES, gateId) ? GATES[gateId] : null;
  if (!gate) throw new Error(`unknown gate: ${gateId}`);
  const { policy_version, canonical_order } = gate;
  const facts = isObject(state) ? state : {};
  const rule = gate.rules.find(({ when }) => when(facts));
  if (rule) return { verdict: rule.verdict, q: 1, layer: 'rule', rule: rule.id, policy_version, canonical_order, abstained: false };
  return { verdict: gate.fallback.verdict, q: null, layer: 'fallback', rule: null, policy_version, canonical_order, abstained: gate.fallback.kind !== 'deterministic' };
}
