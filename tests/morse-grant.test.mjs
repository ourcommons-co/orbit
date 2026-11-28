// Morse's grant (lib/morse/grant.mjs; docs/MORSE.md, "Grant"): the operator's delegation, checked by host code at every
// action. What a standing project-lead grant allows, what `authorize` refuses whatever a proposal says (no grant, a
// revoked or expired one, a stale revision, an undelegated class, an excluded, blocked or routed task), and the rolling
// reasoning budget. Also the one check every Morse module shares: the test file its header names exists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ACTION_FOR, authorize, budgetAllows, DEFAULT_LIMITS, grantProblem, projectLeadGrant } from '../lib/morse/grant.mjs';
import { ACTION_CLASSES, validateGrant } from '../lib/morse/contracts.mjs';
import { load, transact } from '../lib/morse/store.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const PROJECT = '/work/project';
function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'morse-grant-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const grantTo = (dir, extra = {}) => transact(dir, (s, emit) => emit('grant.set', { grant: projectLeadGrant({ project: PROJECT, ...extra }) }));

// BF-MWK1WNTJ42C1: headers named tests/morse-{grant,triage,reasoning}.test.mjs while the cases lived in morse-host.
test('every test file a morse module names exists', () => {
  const dir = join(ROOT, 'lib', 'morse');
  const named = new Map();
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.mjs')).sort()) {
    const header = readFileSync(join(dir, file), 'utf8').split('\n').filter((l) => l.startsWith('//')).join('\n');
    for (const [spec] of header.matchAll(/\btests\/[\w./-]+\.test\.mjs\b/g)) named.set(spec, [...(named.get(spec) ?? []), file]);
  }
  assert.ok(named.size >= 5, 'the Morse module headers name their spec files');
  const missing = [...named].filter(([spec]) => !existsSync(join(ROOT, spec))).map(([spec, files]) => `${spec} (named by ${files.join(', ')})`);
  assert.deepEqual(missing, [], 'a header names a test file that does not exist');
});

test('grant: the standing project-lead grant allows every action class but transfer unless asked, with the default limits', () => {
  const g = projectLeadGrant({ project: PROJECT });
  assert.deepEqual(g.allowed, ACTION_CLASSES.filter((a) => a !== 'transfer'));
  assert.deepEqual(g.limits, DEFAULT_LIMITS);
  assert.equal(g.scope_editing, true);
  assert.equal(g.by, 'operator');
  assert.ok(projectLeadGrant({ project: PROJECT, transfer: true }).allowed.includes('transfer'));
  assert.deepEqual(projectLeadGrant({ project: PROJECT, limits: { workers: 5 } }).limits, { ...DEFAULT_LIMITS, workers: 5 });
  for (const [cls, action] of Object.entries(ACTION_FOR)) assert.ok(g.allowed.includes(action), `${cls} is answered by ${action}`);
  assert.throws(() => projectLeadGrant({ project: PROJECT, excluded: 'T-A' }), /grant:/, 'a malformed grant is refused, never recorded');
});

test('grant: revoked, expired, excluded, blocked and undelegated work is refused', (t) => {
  const dir = folder(t);
  assert.match(authorize(load(dir).state, { action: 'answer-decision' }).reason, /no grant/);
  grantTo(dir, { excluded: ['T-EXCL'], validUntil: '2026-11-16T00:00:00.000Z' });
  let { state } = load(dir);
  const now = Date.parse('2026-11-15T00:00:00Z');
  assert.equal(grantProblem(state, { now }), null);
  assert.equal(authorize(state, { action: 'answer-decision', questionClass: 'decision', now }).ok, true);
  assert.match(authorize(state, { action: 'answer-decision', questionClass: 'decision', now: Date.parse('2026-11-17T00:00:00Z') }).reason, /expired/);
  assert.match(authorize(state, { action: 'launch', task: { id: 'T-EXCL', status: 'TODO' }, now }).reason, /excluded/);
  assert.match(authorize(state, { action: 'launch', task: { id: 'T-B', status: 'BLOCKED' }, now }).reason, /never unblocks/);
  assert.match(authorize(state, { action: 'launch', task: { id: 'T-B', status: 'DEFERRED' }, now }).reason, /DEFERRED/);
  assert.match(authorize(state, { action: 'reprioritize', task: { id: 'T-D', status: 'DONE' }, now }).reason, /DONE/);
  assert.match(authorize(state, { action: 'revise-scope', task: { id: 'T-R', status: 'TODO', route: { detail: 'premise: the criteria contradict' } }, now }).reason, /operator's: premise/);
  assert.match(authorize(state, { action: 'launch', task: { id: 'T-S', status: 'TODO', stream: 'needs_operator' }, now }).reason, /needs_operator/);
  assert.equal(authorize(state, { action: 'answer-decision', questionClass: 'decision', task: { id: 'T-B', status: 'BLOCKED' }, now }).ok, true, 'answering is not unblocking');
  assert.match(authorize(state, { action: 'transfer', now }).reason, /does not allow transfer/);
  assert.match(authorize(state, { action: 'answer-decision', questionClass: 'permission', now }).reason, /operator's/);
  assert.match(authorize(state, { action: 'answer-decision', questionClass: 'failure', now }).reason, /operator's/);
  assert.match(authorize(state, { action: 'answer-decision', questionClass: 'decision', grantRevision: 7, now }).reason, /revision 7/);
  transact(dir, (s, emit) => emit('grant.revoked', { id: s.grant.id, reason: 'the operator took over' }));
  ({ state } = load(dir));
  assert.match(grantProblem(state, { now }), /revoked/);
  assert.match(authorize(state, { action: 'answer-decision', questionClass: 'decision', now }).reason, /revoked/);
});

test('grant: only the named tasks may be launched', () => {
  const taskA = { id: 'T-A', status: 'TODO' }, taskB = { id: 'T-B', status: 'TODO' };
  const grant = projectLeadGrant({ project: PROJECT, only: ['T-A'] });
  const launch = (grant, task) => authorize({ grant }, { action: 'launch', task });
  assert.equal(launch(grant, taskA).ok, true);
  assert.deepEqual(launch(grant, taskB), { ok: false, reason: 'T-B is not among the tasks the grant names (--only: T-A)' });
  assert.equal(launch(grant, null).ok, false, 'a wake with no backlog row cannot verify its task against --only');
  assert.equal(authorize({ grant }, { action: 'answer-decision', questionClass: 'decision', task: taskB }).ok, true);
  assert.deepEqual(launch({ ...grant, excluded: ['T-A'] }, taskA), { ok: false, reason: 'T-A is excluded from the grant' });

  const unrestricted = projectLeadGrant({ project: PROJECT });
  assert.equal(Object.hasOwn(unrestricted, 'only'), false);
  assert.equal(validateGrant(unrestricted).ok, true, 'grants recorded before --only remain valid');
  for (const g of [unrestricted, projectLeadGrant({ project: PROJECT, only: [] })]) {
    assert.ok(launch(g, taskA).ok && launch(g, taskB).ok);
  }
  assert.throws(() => projectLeadGrant({ project: PROJECT, only: 'T-A' }), /grant.only must be a list of task ids/);
});

test('grant: the reasoning budget is a rolling window', (t) => {
  const dir = folder(t);
  grantTo(dir, { limits: { reasoning_turns_per_hour: 2 } });
  for (let i = 0; i < 2; i++) transact(dir, (s, emit) => emit('usage.recorded', { turns: 1, usd: 0 }), { now: new Date('2026-11-15T10:00:00Z') });
  const { state } = load(dir);
  assert.match(budgetAllows(state, { now: Date.parse('2026-11-15T10:30:00Z') }).reason, /2 reasoning turns in the last hour/);
  assert.equal(budgetAllows(state, { now: Date.parse('2026-11-15T11:30:00Z') }).ok, true);
});

test('grant: the dollar budget refuses a turn once spent, and when a turn\'s cost is unknown', (t) => {
  const dir = folder(t);
  grantTo(dir, { limits: { usd_per_day: 1 } });
  const at = new Date('2026-11-15T10:00:00Z');
  transact(dir, (s, emit) => emit('usage.recorded', { turns: 1, usd: 0.6 }), { now: at });
  assert.equal(budgetAllows(load(dir).state, { now: Date.parse('2026-11-15T12:00:00Z') }).ok, true);
  transact(dir, (s, emit) => emit('usage.recorded', { turns: 1, usd: 0.5 }), { now: at });
  assert.match(budgetAllows(load(dir).state, { now: Date.parse('2026-11-15T12:00:00Z') }).reason, /\$1\.10 of reasoning in the last day/);
  assert.equal(budgetAllows(load(dir).state, { now: Date.parse('2026-11-16T12:00:00Z') }).ok, true, 'a day later the window is clear');
  transact(dir, (s, emit) => emit('usage.recorded', { turns: 1, usd: null }), { now: new Date('2026-11-16T11:00:00Z') });
  assert.match(budgetAllows(load(dir).state, { now: Date.parse('2026-11-16T12:00:00Z') }).reason, /cost is unknown/);
});
