import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ORBIT_STOP_CODES } from '../chain/plan-check.mjs';
import { respond } from '../chain/playbook.mjs';

const until = '2026-10-07T10:00:00.000Z';
const situation = (code, extra = {}) => ({ code, detail: '', until, run_id: 'replacement', stage: 'engine', lane: 0, first_unit: 2, ...extra });
const health = (code, extra = {}) => ({ event: 'health', ts: until, stage: 'engine', lane: 0, first_unit: 2, code, run_id: 'previous-run', response: 'retry', count: 1, ...extra });
const rules = {
  'plan-invalid': 'replan', 'yolo-limits': 'replan',
  'main-dirty': 'route', 'main-not-base': 'route', 'main-diverged': 'route', 'authorisation-missing': 'route',
  'dry-run-failed': 'route', 'second-crash': 'route', oom: 'route', external: 'route', 'no-handover': 'route', 'guard-refused': 'route',
  budget: 'route', 'coordinator-refused': 'route',
  'open-prs-incomplete': 'report', 'in-plan-dependency': 'report', 'dirty-worktrees': 'report', 'live-run': 'report',
  'installed-copy-behind': 'report', 'merge-lock': 'report', 'custom-adapter-lock': 'report', 'headroom-unknown': 'report',
  'smoke-complete': 'report', operator: 'report', 'stale-rows': 'refresh',
  'headroom-memory': 'continue', 'headroom-quota': 'continue', 'headroom-processes': 'continue',
  'headroom-cpu': 'continue', 'headroom-github': 'continue', 'headroom-ci': 'continue', 'headroom-sessions': 'continue', 'headroom-actions-budget': 'continue',
  'stop-file': 'continue', 'unit-cap': 'continue', 'wall-clock': 'continue', 'recovery-complete': 'continue', 'plan-complete': 'continue',
  'usage-limit': 'park',
};
for (const [code, action] of Object.entries(rules)) test(`${code}: ${action}`, () => {
  const s = situation(code, { detail: 'original message; fix: the pre-flight command', can_refresh: true });
  const r = respond(s, []);
  assert.equal(r.action, action);
  if (action === 'route') {
    const skipping = ['budget', 'coordinator-refused'].includes(code);
    assert.equal(r.class, code === 'coordinator-refused' ? 'product' : 'ops');
    assert.equal(r[skipping ? 'skip' : 'hold'], true);
    assert.equal(r[skipping ? 'hold' : 'skip'], undefined);
    assert.equal(r.detail, s.detail, 'never rewrite the originating fix');
  }
  if (action === 'replan') assert.equal(r.reason, 'run-fault');
  if (action === 'park') assert.equal(r.until, until);
});
const delays = {
  'plan-not-landed': [5, 5, 5], 'fetch-failed': [1, 2, 4], 'base-red': [30], 'base-pending': [2, 4, 8],
  'open-prs-unknown': [2, 2], 'launch-failed': [2], hang: [2], 'test-failure': [2],
};
for (const [code, minutes] of Object.entries(delays)) test(`${code}: bounded waits, across replacement runs, then route`, () => {
  const history = [], s = situation(code, { detail: 'exact upstream fix' });
  for (const [n, delay] of minutes.entries()) {
    const r = respond(s, history);
    assert.deepEqual(r, { action: 'retry', until: new Date(Date.parse(until) + delay * 60_000).toISOString(), cap: minutes.length });
    history.push(health(code, { run_id: `run-${n}`, count: n + 1, until: r.until }));
  }
  const r = respond(s, history);
  assert.equal(r.action, 'route'); assert.equal(r.class, 'ops'); assert.equal(r.attempts, minutes.length);
  assert.equal(r.cap, minutes.length); assert.equal(r.detail, s.detail);
  assert.equal(r[code === 'test-failure' ? 'skip' : 'hold'], true);
});
test('the standard stop set has no accidental fallback', () => {
  assert.deepEqual(ORBIT_STOP_CODES.filter(code => !rules[code] && !delays[code] && code !== 'vendor-capacity'), []);
});
test('BF-MV6EFCUNNS40: vendor capacity retries after five minutes then parks for fifteen, never routes or holds', () => {
  const s = situation('vendor-capacity', { detail: 'Selected model is at capacity' });
  assert.deepEqual(respond(s), { action: 'retry', until: '2026-10-07T10:05:00.000Z', cap: 1 });
  assert.deepEqual(respond(s, [health('vendor-capacity')]), { action: 'park', until: '2026-10-07T10:15:00.000Z' });
  assert.deepEqual(respond(s, [health('vendor-capacity'), health('vendor-capacity', { response: 'park' })]),
    { action: 'park', until: '2026-10-07T10:15:00.000Z' });
  assert.equal(respond(s, [health('vendor-capacity', { first_unit: 1 })]).action, 'retry');
  assert.throws(() => respond(situation('vendor-capacity', { until: null }), [health('vendor-capacity')]), /observation time/);
});
test('retry history counts only retries in the same episode, not the current run', () => {
  const s = situation('hang');
  const unrelated = [health('hang', { stage: 'other' }), health('hang', { lane: 1 }), health('hang', { first_unit: 1 }),
    health('launch-failed'), health('hang', { response: 'report' }), health('hang', { event: 'run-ended' })];
  assert.equal(respond(s, unrelated).action, 'retry');
  assert.equal(respond(s, [...unrelated, health('hang')]).action, 'route');
  assert.equal(respond(situation('hang', { first_unit: 3 }), [health('hang')]).action, 'retry');
});
for (const detail of [
  "BLOCKED: a repository rule (Orbit's rule-bypass guard). Do not retry this another way.",
  'BLOCKED: /repo is in the installed copy of Orbit that this machine runs. Do not retry this edit, and do not make it another way (Bash, a script).',
  'dispatch guard refused this launch', 'BLOCKED: the rule-bypass guard failed (bad input).',
  'pre-commit: no commits on main; a change reaches it through a pull request.',
]) test(`guard takes precedence: ${detail}`, () => {
  for (const code of ['launch-failed', 'fetch-failed', 'unknown']) {
    assert.deepEqual(respond(situation(code, { detail }), []), { action: 'route', class: 'ops', hold: true, detail });
  }
});
test('worktree-owner refusal retries once and never removes or takes over the held worktree', () => {
  const s = situation('launch-failed', { detail: '/worktree is held by session abc. If that session has finished, resume it from Ops (wt stranded), which takes it over.' });
  assert.equal(respond(s).action, 'retry');
  assert.deepEqual(respond(s, [health('launch-failed')]), { action: 'route', class: 'ops', hold: true, cap: 1, attempts: 1, detail: s.detail });
});
for (const code of ['stop-file', 'budget', 'wall-clock']) test(`${code}: program is a gate stop, not a fault`, () => {
  assert.deepEqual(respond(situation(code, { detail: 'program' })), { action: 'continue' });
});
test('a run budget detail mentioning a program incidentally still skips the unit', () => {
  assert.equal(respond(situation('budget', { detail: 'unit spent its budget in this program' })).skip, true);
});
for (const can_refresh of [true, false]) test(`refresh capability ${can_refresh}: stale rows and a task landed elsewhere`, () => {
  for (const s of [situation('stale-rows', { can_refresh }), situation('external', { can_refresh, detail: 'task T-AAAAAAAAAAAA landed elsewhere' })]) {
    assert.deepEqual(respond(s), { action: can_refresh ? 'refresh' : 'report' });
  }
  assert.equal(respond(situation('external', { can_refresh, detail: 'external process stopped the agent' })).hold, true);
});
test('untimed usage HOLD parks for the operator; timed gate usage uses the same HOLD', () => {
  assert.deepEqual(respond(situation('usage-limit', { until: null })), { action: 'park', until: null });
  assert.deepEqual(respond(situation('usage-limit', { detail: `resets ${until}` })), { action: 'park', until });
});
test('unknown faults fail closed as playbook candidates, including new headroom codes', () => {
  for (const code of ['new-fault', 'headroom-new', 'constructor', 'toString']) assert.deepEqual(respond(situation(code, { detail: 'evidence' })), {
    action: 'route', code: 'playbook-unknown', class: 'ops', hold: true, detail: 'evidence',
  });
});
test('the policy is deterministic and does not mutate its inputs or read the clock', () => {
  const s = Object.freeze(situation('fetch-failed')), history = Object.freeze([Object.freeze(health('fetch-failed'))]);
  assert.deepEqual(respond(s, history), respond(s, history));
  assert.throws(() => respond(situation('fetch-failed', { until: null })), /observation time/);
});
