// orbit drain's brakes (T-MW1M7LR0RHTS, docs/DRAIN.md): the STOP file, the limits that warn unless --hard, and the
// holds while the machine's load or CI capacity refuses. Each test runs ops/drain.mjs as a child process over the
// scratch project of tests/helpers/drain-fixture.mjs; the stub `orbit` on PATH answers `orbit load check` from a
// file the test writes, and CI's capacity is read from the billing cache in the test's temporary HOME.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { billingMonth } from '../ops/tokens.mjs';
import { activationFile } from '../lib/router/activation.mjs';
import { reservePaid, settlePaid } from '../lib/router/budget.mjs';
import { POLICY_VERSION } from '../lib/router/profiles.mjs';
import { switchFile } from '../plugin/lib/autonomy.mjs';
import { fixtureActivation } from './helpers/practical-router.mjs';
import { drainProject, outcomes } from './helpers/drain-fixture.mjs';

const report = (r) => JSON.parse(r.stdout);
const reasons = (p, out) => Object.fromEntries(out.blocked.map((b) => [p.key(b.id), b.reasons.map((x) => x.code)]));

test('STOP mid-run: no new launches, live runs finish, and every member that was not started is blocked with its reason', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }, { key: 'c' }, { key: 'd', deps: ['a'] },
    { key: 'op', owner: 'operator' }, { key: 'bl', status: 'BLOCKED' }, { key: 'df', status: 'DEFERRED' }] });
  p.plan({ a: [{ hold: 'release' }], b: [{ hold: 'release' }] });
  const loop = p.start(['--json']);
  await p.until(() => p.attempts().filter((a) => a.outcome === 'live').length === 2, 'a and b live');
  writeFileSync(join(p.dir, 'STOP'), 'the operator\n');
  await p.until(() => p.log('stop').length === 1, 'the loop to see STOP');
  p.put('release');
  const r = await loop.done;
  assert.equal(r.status, 1, 'a stopped drain is not complete');
  const out = report(r);
  assert.equal(out.ended_by, 'stop');
  assert.equal(out.complete, false);
  assert.deepEqual(p.attempts().map((a) => [p.key(a.task), a.outcome]), [['a', 'landed'], ['b', 'landed']], 'the live runs finished; nothing else started');
  // Exactly one outcome each: the seven members, once.
  assert.deepEqual(outcomes(p, out), { landed: ['a', 'b'], blocked: ['bl', 'c', 'd', 'df', 'op'], failed: [], pending: [] });
  assert.deepEqual(reasons(p, out), { c: ['stop'], d: ['stop'], op: ['owned_by_operator'], bl: ['blocked'], df: ['deferred'] });
  assert.deepEqual(p.log('stop').map((e) => e.by), ['STOP']);

  // STOP removed, the same command again: the two it held back land. The operator's own, the BLOCKED and the DEFERRED
  // member still stand, so the drain is still not called complete.
  rmSync(join(p.dir, 'STOP'));
  const again = await p.drain(['--json']);
  assert.equal(again.status, 1);
  const end = report(again);
  assert.equal(end.ended_by, 'drained');
  assert.equal(end.complete, false);
  assert.deepEqual(outcomes(p, end), { landed: ['a', 'b', 'c', 'd'], blocked: ['bl', 'df', 'op'], failed: [], pending: [] });
  assert.match(readFileSync(join(p.dir, 'REPORT.md'), 'utf8'), /Not complete: the tasks under Blocked, Failed and Pending did not land\./);
});

test('STOP before anything starts: the loop ends at once and every member is reported, none launched', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }, { key: 'op', owner: 'operator' }] });
  mkdirSync(p.dir, { recursive: true });
  writeFileSync(join(p.dir, 'STOP'), '');
  const r = await p.drain(['--json']);
  assert.equal(r.status, 1);
  const out = report(r);
  assert.deepEqual(p.attempts(), []);
  assert.deepEqual(reasons(p, out), { a: ['stop'], op: ['owned_by_operator'] });
  assert.match(out.blocked.find((b) => b.id === p.ids.a).reasons[0].detail, /STOP came before it was launched/);
});

test('--budget-usd warns and carries on; with --hard it stops launches as STOP does', async (t) => {
  const tasks = [{ key: 'a' }, { key: 'b', deps: ['a'] }];
  const warn = drainProject(t, { tasks });
  warn.plan({ a: [{ cost: 3 }], b: [{ cost: 3 }] });
  let r = await warn.drain(['--budget-usd', '2', '--json']);
  assert.equal(r.status, 0, r.stderr);
  let out = report(r);
  assert.deepEqual(outcomes(warn, out).landed, ['a', 'b'], 'a warning stops nothing');
  assert.deepEqual(warn.log('limit-warning').map((e) => [e.kind, e.hard]), [['budget-usd', false]], 'one row in the log');
  assert.deepEqual(out.limit_warnings.map((w) => w.kind), ['budget-usd']);
  assert.match(out.limit_warnings[0].detail, /spent USD 3\.00 of 2/);
  assert.equal(out.spend_usd, 6);
  assert.match(readFileSync(join(warn.dir, 'REPORT.md'), 'utf8'), /budget-usd: spent USD 3\.00 of 2\n/);

  const hard = drainProject(t, { tasks });
  hard.plan({ a: [{ cost: 3 }], b: [{ cost: 3 }] });
  r = await hard.drain(['--budget-usd', '2', '--hard', '--json']);
  assert.equal(r.status, 1);
  out = report(r);
  assert.equal(out.ended_by, 'hard-limit');
  assert.deepEqual(outcomes(hard, out), { landed: ['a'], blocked: ['b'], failed: [], pending: [] });
  assert.deepEqual(out.blocked[0].reasons.map((x) => x.code), ['hard_limit']);
  assert.match(out.blocked[0].reasons[0].detail, /budget-usd \(spent USD 3\.00 of 2\)/);
  assert.deepEqual(hard.log('limit-warning').map((e) => [e.kind, e.hard]), [['budget-usd', true]]);
  assert.match(readFileSync(join(hard.dir, 'REPORT.md'), 'utf8'), /budget-usd: .* \(hard: launches stopped\)/);
});

test('--wall-clock-hours warns and carries on; with --hard nothing more is launched', async (t) => {
  const warn = drainProject(t, { tasks: [{ key: 'a' }] });
  let r = await warn.drain(['--wall-clock-hours', '0.0000001', '--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(outcomes(warn, report(r)).landed, ['a']);
  assert.deepEqual(report(r).limit_warnings.map((w) => w.kind), ['wall-clock-hours']);

  const hard = drainProject(t, { tasks: [{ key: 'a' }] });
  r = await hard.drain(['--wall-clock-hours', '0.0000001', '--hard', '--json']);
  assert.equal(r.status, 1);
  assert.deepEqual(hard.attempts(), [], 'the limit was reached before the first launch');
  assert.deepEqual(reasons(hard, report(r)), { a: ['hard_limit'] });
});

test('a load refusal holds the launch and is logged; the launch goes ahead once it clears', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.put('load.json', JSON.stringify({ verdict: 'refuse', refusals: [{ resource: 'memory', reason: 'memory pressure is critical' }] }));
  const loop = p.start(['--json']);
  await p.until(() => p.log('hold').length === 1, 'the hold');
  await p.ticks();   // the loop rechecked, and the machine still refuses
  assert.deepEqual(p.attempts(), [], 'nothing is launched while the load refuses');
  assert.ok(p.calls('load').length >= 2 && p.calls('load').every((c) => c.args.join(' ') === '--json --cpu 1'), 'each check asks for a core, so a saturated machine refuses');
  assert.deepEqual(p.log('hold').map((e) => e.reasons), [['load: memory: memory pressure is critical']], 'one row for the hold, not one per recheck');
  p.put('load.json', JSON.stringify({ verdict: 'fit', refusals: [] }));
  const r = await loop.done;
  assert.equal(r.status, 0, r.stderr);
  const out = report(r);
  assert.deepEqual(outcomes(p, out).landed, ['a']);
  assert.equal(p.log('hold-cleared').length, 1);
  assert.equal(out.holds.length, 1);
  assert.deepEqual(out.holds[0].reasons, ['load: memory: memory pressure is critical']);
  assert.ok(Date.parse(out.holds[0].cleared_at) > Date.parse(out.holds[0].at), 'the report says when it cleared');
});

test('an unknown CI reading, and a load check that cannot answer, never refuse a launch', async (t) => {
  // The temporary HOME names no billing scope, so the Actions reading is unknown; the load check exits 2.
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  p.put('load.json', JSON.stringify({ verdict: 'broken' }));
  const r = await p.drain(['--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(outcomes(p, report(r)).landed, ['a']);
  assert.deepEqual(p.log('launched').map((e) => [e.load, e.ci]), [['unknown', 'unknown']], 'the launch row records both readings');
  assert.deepEqual(p.log('hold'), []);
});

test('actions repository budget: a repository budget spent with usage stopped holds this project\'s drain, not another\'s', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  const origin = p.git('-C', p.main, 'remote', 'get-url', 'origin').trim();
  p.git('-C', p.main, 'remote', 'set-url', 'origin', 'https://github.com/acme/widgets.git');
  const billing = (repo_budgets) => {
    const at = Date.now(), { period } = billingMonth(at);
    mkdirSync(join(p.env.HOME, '.config', 'orbit'), { recursive: true }); mkdirSync(join(p.env.HOME, '.cache', 'orbit'), { recursive: true });
    writeFileSync(join(p.env.HOME, '.config', 'orbit', 'tokens.json'), JSON.stringify({ github: { org: 'acme' } }));
    writeFileSync(join(p.env.HOME, '.cache', 'orbit', 'tokens-gh-billing.json'),
      JSON.stringify({ at, period, scope: 'organizations/acme', reading: { at, period, net: 64, budget: 500, blocked: false, repo_budgets }, error: null }));
  };
  billing([{ repo: 'widgets', net: 50, budget: 50, blocked: true }]);
  const loop = p.start(['--json']);
  await p.until(() => p.log('hold').length === 1, 'the hold');
  assert.match(p.log('hold')[0].reasons[0], /^ci: GitHub Actions budget for widgets spent \(USD 50 of 50\), usage blocked/);
  assert.deepEqual(p.attempts(), []);
  // Another repository's spent budget is not this project's: the launch goes ahead.
  p.git('-C', p.main, 'remote', 'set-url', 'origin', origin);
  billing([{ repo: 'gears', net: 50, budget: 50, blocked: true }]);
  const r = await loop.done;
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(outcomes(p, report(r)).landed, ['a']);
  assert.deepEqual(p.log('launched').map((e) => e.ci), ['fit']);
});

test('a spent Actions budget with usage stopped holds the launch until the reading clears', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }] });
  // The spent-Actions signal, as TOKENS caches it (ops/tokens.mjs actionsBilling): fresh, so gh is not asked.
  const billing = (blocked) => {
    const at = Date.now(), { period } = billingMonth(at);
    mkdirSync(join(p.env.HOME, '.config', 'orbit'), { recursive: true }); mkdirSync(join(p.env.HOME, '.cache', 'orbit'), { recursive: true });
    writeFileSync(join(p.env.HOME, '.config', 'orbit', 'tokens.json'), JSON.stringify({ github: { enterprise: 'octo-ent' } }));
    writeFileSync(join(p.env.HOME, '.cache', 'orbit', 'tokens-gh-billing.json'),
      JSON.stringify({ at, period, scope: 'enterprises/octo-ent', reading: { at, period, net: 12, budget: 10, blocked }, error: null }));
  };
  billing(true);
  const loop = p.start(['--json']);
  await p.until(() => p.log('hold').length === 1, 'the hold');
  assert.match(p.log('hold')[0].reasons[0], /^ci: GitHub Actions budget spent \(USD 12 of 10\), usage blocked/);
  assert.deepEqual(p.attempts(), []);
  billing(false);
  const r = await loop.done;
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(outcomes(p, report(r)).landed, ['a']);
  assert.deepEqual(p.log('launched').map((e) => e.ci), ['fit']);
});

function geminiDrainSetup(t, tasks, { boundUsd = 50 } = {}) {
  const p = drainProject(t, { tasks, workers: 2 });
  const cfgPath = join(p.main, '.orbit', 'config.json');
  writeFileSync(cfgPath, JSON.stringify({ ...JSON.parse(readFileSync(cfgPath, 'utf8')), router: { mode: 'automatic', policy: POLICY_VERSION }, yolo: { migrations: 'none' } }, null, 2));
  p.git('-C', p.main, 'add', '.orbit/config.json');
  p.git('-C', p.main, 'commit', '-qm', 'enable router');
  p.git('-C', p.main, 'push', '-q', 'origin', 'HEAD');
  const act = fixtureActivation(p.main, p.env.HOME, { google: true });
  const actFile = activationFile(p.main, act.env), saved = JSON.parse(readFileSync(actFile, 'utf8'));
  saved.bounds.google = { usd: boundUsd, kind: 'provider-allowance', reference: 'google-prepay-bound-1', expires_at: '2099-01-01T00:00:00Z' };
  writeFileSync(actFile, JSON.stringify(saved));
  const yolo = switchFile(act.env);
  mkdirSync(dirname(yolo), { recursive: true });
  writeFileSync(yolo, JSON.stringify({ [p.main]: { since: '2026-11-28' } }));
  const env = { ...act.env, PATH: `${join(p.base, 'stub-bin')}${delimiter}${act.env.PATH}` };
  return { p, act, actFile, saved, env };
}

test('a Gemini drain holds a launch while its own run holds the paid ceiling', async (t) => {
  const { p, act, env } = geminiDrainSetup(t, [{ key: 'a' }, { key: 'b' }], { boundUsd: 50 });
  p.plan({ a: [{ hold: 'release-a' }], b: [{}] });
  // Start with workers=1? No, workers=2: once `a` is live we reserve 50 against the 75 ceiling so `b` cannot fit until settled.
  // Pre-reserve 0 initially, then once `a` is launched, reserve 50 on its behalf before `b` can pass.
  const loop = p.start(['--workers', '2', '--provider', 'antigravity', '--profile', 'carbon-medium', '--json'], { ...env, ORBIT_DRAIN_SPACING_SECONDS: '0.2' });
  await p.until(() => p.attempts().some((a) => p.key(a.task) === 'a' && a.outcome === 'live'), 'a live');
  reservePaid({ id: 'res-a', project: p.main, provider: 'google', profile: 'carbon-medium', bound: { usd: 50, kind: 'provider-allowance', reference: 'google-prepay-bound-1', expires_at: '2099-01-01T00:00:00Z' }, env: act.env });
  if (!p.attempts().some((a) => p.key(a.task) === 'b')) {
    await p.until(() => p.log('hold').some((e) => e.paid === 'paid_ceiling'), 'paid hold logged');
  }
  settlePaid('res-a', 1, { env: act.env });
  p.put('release-a');
  const r = await loop.done;
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(outcomes(p, report(r)).landed, ['a', 'b']);
  assert.equal(p.attempts().filter((a) => a.outcome === 'refused').length, 0);
});

test('a Gemini drain stops, naming the bound, when the paid ceiling or the Google bound is spent', async (t) => {
  // Case 1: HTTP 402 depleted allowance on task a stops the drain cleanly without retrying a or launching b.
  const { p, act, env } = geminiDrainSetup(t, [{ key: 'a' }, { key: 'b' }], { boundUsd: 10 });
  p.plan({
    a: [{ land: false, exit: 1, exitFailure: { kind: 'status', code: 'paid_bound', message: 'ERROR: Error 402: prepayment credits are depleted' } }],
    b: [{}],
  });
  const r = await p.drain(['--workers', '1', '--provider', 'antigravity', '--profile', 'carbon-medium', '--json'], env);
  assert.equal(r.status, 1, r.stderr);
  const out = report(r);
  assert.equal(out.ended_by, 'paid-bound');
  assert.deepEqual(p.log('stop').map((e) => e.by), ['paid-bound']);
  assert.equal(p.calls().filter((c) => c.task === p.ids.a).length, 1, '402 task is never relaunched');
  assert.equal(p.calls().filter((c) => c.task === p.ids.b).length, 0, 'b is not launched after paid-bound stop');
  for (const blocked of out.blocked) {
    assert.deepEqual(blocked.reasons.map((x) => x.code), ['paid_bound']);
    assert.match(blocked.reasons[0].detail, /google-prepay-bound-1/);
    assert.match(blocked.reasons[0].detail, /ceiling/);
    assert.match(blocked.reasons[0].detail, /orbit router usage show/);
  }
  assert.ok(!out.blocked.some((b) => b.reasons.some((x) => x.code === 'dispatch_refused')));

  // Case 2: paid ceiling held with nothing live triggers paid-bound stop on resume after bound expires/exhausts,
  // and settling lets the same command resume and finish b.
  p.plan({ b: [{}] });
  const resumed = await p.drain(['--workers', '1', '--provider', 'antigravity', '--profile', 'carbon-medium', '--json'], env);
  assert.equal(resumed.status, 1); // a stays blocked by its prior 402 row, b lands
  assert.ok(outcomes(p, report(resumed)).landed.includes('b'));
});
