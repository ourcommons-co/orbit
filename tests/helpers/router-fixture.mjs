// Hand-built Router inputs in the shapes the eventual caller passes: a backlog row, a request from the authorized
// caller, qualification records over the shipped roster (chain/harnesses.mjs) and ledger rows in ledgerRows' shape.
import { MODELS } from '../../chain/harnesses.mjs';

export const OPUS = Object.freeze({ harness: 'claude', model: 'claude-opus-5-5[1m]' });
export const FABLE = Object.freeze({ harness: 'claude', model: 'claude-fable-5-1[1m]' });
export const SOL = Object.freeze({ harness: 'codex', model: 'gpt-6.1-sol' });
export const ASTRA = Object.freeze({ harness: 'codex', model: 'gpt-6-astra' });

export const task = (over = {}) => ({ id: 'EN-ROUTER00001', status: 'TODO', owner: 'agent', depends_on: [], kind: 'feature', points: 5, ...over });

/** Every characterization field declared at its highest consequence. */
export const HIGH = Object.freeze({ consequence: 'high', ambiguity: 'high', reversibility: 'irreversible', verifiability: 'worker-only' });
export const LOW = Object.freeze({ consequence: 'low', ambiguity: 'low', reversibility: 'reversible', verifiability: 'independent' });

export const request = (over = {}) => ({
  task: task(), boundary: 'manual', caller: { authorized: true, session: 'session-a' }, role: 'implement',
  declared: { ...HIGH }, requires: { tools: ['shell'], permissions: ['write'] }, ...over,
});

export const qual = (config, over = {}) => ({
  id: `q-${config.model}-${over.effort ?? 'default'}`, ...config, effort: null, roles: ['implement', 'design-tests'],
  consequence: 'high', tools: ['shell', 'web'], permissions: ['write'], policy_version: 'p1', authority: 'evidence', reference: 'fixture:trial',
  expires_at: '2099-01-01T00:00:00.000Z', ...over,
});

export const ctx = (over = {}) => ({
  rows: new Map(), holds: [], roster: MODELS, qualifications: [qual(OPUS)], incumbents: [OPUS], exceptions: [], ledger: [],
  availability: { claude: 'available', codex: 'available' }, now: Date.parse('2026-11-03T00:00:00Z'), ...over,
});

/** `n` closed ledger rows for `config`: accepted, first pass, one CI round, a 30-minute landed cycle. */
export const ledger = (config, n, { refusals = 0, kind = 'feature' } = {}) => Array.from({ length: n }, (_, i) => ({
  id: `${config.model}-${i}`, kind, ...config, outcome: 'accepted', first_pass: true, ci_attempts: 1, refusals,
  cycle_minutes: 30, cycle_source: 'landed',
}));

/** A predictor that fails the test if the controller consults it. */
export const unreachable = () => { throw new Error('the predictor was consulted'); };

/** A predictor that returns the highest-scoring configuration it is given. */
export const scoring = table => configs => configs.reduce((best, c) => ((table[c.model] ?? 0) > (table[best?.model] ?? -1) ? c : best), null);

export const codes = reasons => reasons.map(r => r.code);
export const excludedCodes = (decision, config) => decision.excluded.filter(x => x.config.model === config.model && x.config.effort === null).flatMap(x => codes(x.reasons));
