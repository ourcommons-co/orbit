import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, watchFile, unwatchFile, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { appendLaunch, launchRecord } from '../lib/router/launch-log.mjs';
import { launchProblems, launchTotals, modelMetrics, routerReport, reportText, DAY } from '../lib/router/report.mjs';
import { cacheWrite, mainHead } from '../lib/router/report-cache.mjs';
import { appendGateRecord, gateRecord, gateException } from '../lib/router/gates.mjs';
import { recordGrant } from '../lib/router/grants.mjs';
import { fixtureActivation, practicalFixture } from './helpers/practical-router.mjs';
import { HARNESS_IDS, MODELS } from '../chain/harnesses.mjs';
import { POLICY_VERSION } from '../lib/router/profiles.mjs';
import { writeActivation } from '../lib/router/activation.mjs';
import { routerProject } from './helpers/router-site.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = join(import.meta.dirname, '..'), ORBIT = join(ROOT, 'bin/orbit');
const FIXED = { harness: 'claude', model: 'claude-opus-5-5[1m]', effort: null };
const NOW = Date.parse('2026-11-05T12:00:00Z');
const context = { config: { router: { mode: 'automatic' } }, mode: 'automatic', main_mode: 'automatic', mode_source: 'main' };
const line = (over = {}) => ({ ...launchRecord({ context, site: 'headless', task: 'T-ONE', fixed: FIXED, now: NOW, result: { routed: true, executed: FIXED }, decision: { choice: FIXED } }), ...over });
const json = f => JSON.parse(readFileSync(f, 'utf8'));
const sampleLedger = [{ id: 'T-ONE', harness: 'claude', model: 'claude-opus-5-5', first_pass: true, ci_attempts: 1, refusals: 0, cost_usd: 4 },
  { id: 'T-TWO', harness: 'claude', model: FIXED.model, first_pass: false, ci_attempts: 2, refusals: null, cost_usd: null }];
function fixture(t, mode = 'fixed') {
  const f = routerProject(t, { mode });
  const config = adoptFixture(f.root, { extra: { router: { mode } } });
  const cli = join(f.root, config.backlog.cli); mkdirSync(join(f.root, 'scripts'), { recursive: true });
  writeFileSync(cli, `#!/usr/bin/env node\nconst fs=require('fs'); const rows=JSON.parse(fs.readFileSync(${JSON.stringify(join(f.dir, 'rows.json'))},'utf8')); console.log(JSON.stringify({ok:true,data:rows}));\n`, { mode: 0o755 });
  writeFileSync(join(f.dir, 'rows.json'), JSON.stringify(sampleLedger));
  const env = { ...withoutOrbitEnv(), HOME: f.dir };
  const cmd = (...args) => spawnExited(ORBIT, ['router', 'report', ...args], { cwd: f.root, env, encoding: 'utf8', timeout: 30_000 });
  const report = (...args) => { const r = cmd('--json', ...args); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
  return { ...f, env, cli, cmd, report, cache: join(f.root, '.orbit/router/report.json'), ledger: join(f.root, '.orbit/router/ledger-rows.json') };
}

test('AC3 model metrics join by task, fold context suffixes, deduplicate tasks and never attribute another model outcome', () => {
  const rows = [line(), line(), line({ task: 'T-TWO' }), line({ task: 'T-UNKNOWN', executed: { harness: 'codex', model: 'gpt-6.1-sol', effort: null } }),
    line({ task: 'T-ONE', executed: { harness: 'claude', model: 'claude-fable-5-1[1m]', effort: null } }), line({ task: 'T-ONE', executed: { ...FIXED, model: null } })];
  const metrics = modelMetrics(rows, sampleLedger), opus = metrics.find(m => m.model === FIXED.model), fable = metrics.find(m => m.model.startsWith('claude-fable'));
  assert.deepEqual([opus.launches, opus.share, opus.first_pass, opus.rework, opus.cost_per_task], [4, 4 / 6, 0.5, 0.5, 4]);
  assert.deepEqual(opus.n, { launches: 4, ledger: 2, cost: 1, first_pass: 2, rework: 2 });
  assert.deepEqual([fable.first_pass, fable.rework, fable.cost_per_task], [null, null, null]);
  assert.equal(metrics.find(m => m.model === 'gpt-6.1-sol').cost_per_task, null);
  assert.equal(modelMetrics([line({ executed: { ...FIXED, model: 'off-roster' } })], []).at(-1).label, 'off-roster (not on roster)');
});

test('AC3 rework includes refusals and linked defects, while unobserved outcomes stay null', () => {
  const cases = [{ refusals: 1 }, { objective_outcome: { defects: ['D-ONE'] } }, {}];
  for (const [i, evidence] of cases.entries()) {
    const m = modelMetrics([line()], [{ id: 'T-ONE', harness: 'claude', model: FIXED.model, ...evidence }])[0];
    assert.equal(m.rework, i < 2 ? 1 : null);
    assert.equal(m.first_pass, null); assert.equal(m.cost_per_task, null);
  }
});

test('AC3 problems are newest first and distinguish correct refusal, bare launches and mode raises', () => {
  const rows = [line({ outcome: 'held', reasons: ['automatic-refused'] }), line({ task: null, reasons: ['no-decision'] }),
    line({ at: '2026-11-05T11:00:00Z', reasons: ['automatic-unavailable'] }), line({ at: '2026-11-05T12:00:00Z', outcome: 'error', reasons: ['decision-unreadable'] }),
    line({ at: '2026-10-01T00:00:00Z', receipt: 'mismatch' }), line({ mode: 'automatic', main_mode: 'fixed' })];
  const p = launchProblems(rows, NOW);
  assert.deepEqual(p.items.map(x => x.code), ['decision-unreadable', 'mode-raise-refused', 'automatic-unavailable', 'receipt-mismatch']);
  assert.deepEqual([p.last_24h, p.last_7d], [3, 3]);
});

test('kept-default launches split by reason, and a policy skip is not a problem', () => {
  const kept = (reasons) => line({ site: 'interactive', outcome: 'kept-default', mode: 'automatic', reasons });
  const rows = [kept(['manual-unrouted']), kept(['manual-unrouted']), kept(['operator-model']), kept([]), line()];
  assert.deepEqual(launchTotals(rows).kept_default_by_reason, { 'manual-unrouted': 2, 'operator-model': 1, unexplained: 1 });
  assert.deepEqual(launchProblems(rows, NOW).items, []);
});

test('AC3 report CLI prints both grains, per-model metrics, null unknowns and cache hits; --fresh refreshes now', t => {
  const f = fixture(t), now = Date.now();
  appendLaunch(f.root, line({ at: new Date(now).toISOString() }));
  appendLaunch(f.root, line({ at: new Date(now).toISOString(), task: 'T-TWO', site: 'batch' }));
  appendLaunch(f.root, line({ at: new Date(now - 9 * DAY).toISOString(), task: null, site: 'interactive', executed: { ...FIXED, model: null }, outcome: 'fixed', mode: 'fixed', receipt: 'unknown' }));
  const first = f.report('--fresh');
  assert.deepEqual([first.launches['7d'].total, first.launches.all.total, first.launches.all.model_unknown], [2, 3, 1]);
  assert.deepEqual(first.launches.all.by_site, { interactive: 1, batch: 1, headless: 1 });
  assert.equal(first.models.find(m => m.model === FIXED.model).cost_per_task, 4);
  assert.equal(first.models.find(m => m.model === 'gpt-6.1-sol').first_pass, null);
  assert.equal(first.coverage.ledger.status, 'read'); assert.ok(first.coverage.ledger.as_of);
  const saved = json(f.cache), ledgerBefore = readFileSync(f.ledger, 'utf8');
  assert.deepEqual(saved._cache.data.grains.all.models[0].n.ledger, 2);
  writeFileSync(f.cli, '#!/bin/sh\necho fixture-ledger-failed >&2\nexit 9\n');
  const second = f.report();
  assert.equal(second.coverage.cache, 'hit');
  assert.deepEqual(json(f.cache)._cache, saved._cache);
  assert.equal(readFileSync(f.ledger, 'utf8'), ledgerBefore, 'cached report leaves ledger rows unchanged');
  const failure = f.report('--fresh');
  assert.equal(failure.coverage.ledger.status, 'unknown');
  assert.match(failure.coverage.ledger.why, /exit 9.*fixture-ledger-failed/);
  const m = failure.models.find(m => m.model === FIXED.model);
  assert.deepEqual([m.first_pass, m.rework, m.cost_per_task, m.n.ledger], [null, null, null, null]);
});

test('AC4 no log prints no data, JSON launches null, every roster row and exit 0; usage errors exit 2', t => {
  const f = fixture(t), r = f.report('--fresh');
  assert.equal(r.launches, null); assert.equal(r.problems, null); assert.equal(r.shadow, null); assert.equal(r.models.length, MODELS.length, 'one row per model row in chain/harnesses.mjs');
  assert.ok(r.models.every(m => m.launches === null && m.share === null && m.first_pass === null && m.cost_per_task === null));
  assert.match(f.cmd().stdout, /Launches: no data/);
  for (const args of [['--since', '-1'], ['--since', 'foo'], ['--since', '1.5'], ['--bad'], ['extra']]) assert.equal(f.cmd(...args).status, 2, args.join(' '));
  assert.equal(f.cmd('--since', '0').status, 0);
  assert.equal(existsSync(join(f.root, '.orbit/router/launches.jsonl')), false);
});

test('AC2/AC3 report reads rotated parts, counts and names bad lines without hiding neighbours, and counts shadow unknowns', t => {
  const f = fixture(t), at = new Date().toISOString();
  appendLaunch(f.root, line({ at, mode: 'shadow', outcome: 'shadowed', shadow: { recommended: FIXED, disagrees: true, decision_cost: null } }));
  appendFileSync(join(f.root, '.orbit/router/launches.jsonl'), 'not JSON\n');
  appendLaunch(f.root, line({ at, mode: 'shadow', outcome: 'shadowed', shadow: { recommended: null, disagrees: null, decision_cost: null }, reasons: ['no-decision'] }), { rotateBytes: 1 });
  appendLaunch(f.root, line({ at, mode: 'shadow', outcome: 'shadowed', shadow: { recommended: null, disagrees: null, decision_cost: null }, reasons: ['decision-refused'] }));
  appendFileSync(join(f.root, '.orbit/router/launches.jsonl'), '{torn');
  const r = f.report('--fresh');
  assert.equal(r.launches.all.total, 3); assert.equal(r.coverage.unreadable_lines, 2);
  assert.deepEqual(r.shadow, { recorded: 3, would_differ: 1, would_refuse: 1, unknown: 2 });
  assert.match(r.coverage.unreadable[0].file, /launches\.\d{4}-\d{2}-\d{2}\.jsonl$/);
  assert.equal(r.coverage.unreadable[0].line, 2);
  assert.match(f.cmd().stdout, /unreadable launch line/);
});

test('AC4 an unreadable ledger cache names the failure and reports unknown columns', t => {
  const f = fixture(t); appendLaunch(f.root, line({ at: new Date().toISOString() }));
  f.report('--fresh'); writeFileSync(f.ledger, '{torn');
  const r = f.report();
  assert.match(r.coverage.ledger.why, /ledger cache unreadable/);
  assert.equal(r.models[0].first_pass, null);
  assert.equal(r.models[0].cost_per_task, null);
});

test('AC4 malformed ledger configurations report unknown instead of crashing model joins', t => {
  const f = fixture(t); appendLaunch(f.root, line({ at: new Date().toISOString() }));
  writeFileSync(join(f.dir, 'rows.json'), JSON.stringify([{ ...sampleLedger[0], model: 42 }]));
  const r = f.report('--fresh');
  assert.equal(r.launches.all.total, 1);
  assert.equal(r.models[0].first_pass, null);
  assert.equal(r.coverage.ledger.status, 'unknown');
  assert.match(r.coverage.ledger.why, /malformed ledger rows/);
});

test('AC3 changing time or log invalidates rollups; --since selects model metrics without discarding all-time totals', t => {
  const f = fixture(t); appendLaunch(f.root, line({ at: new Date(NOW - 6 * DAY).toISOString() }));
  cacheWrite(f.ledger, { v: 1, head: mainHead(f.root, f.env), as_of: new Date(NOW).toISOString(), rows: sampleLedger, why: null });
  cacheWrite(join(f.root, '.orbit/router/ledger-request.json'), { at: NOW + 10 * DAY });
  const before = routerReport(f.root, { env: f.env, now: NOW }); assert.equal(before.launches['7d'].total, 1);
  const after = routerReport(f.root, { env: f.env, now: NOW + 2 * DAY }); assert.equal(after.launches['7d'].total, 0); assert.equal(after.launches.all.total, 1);
  assert.equal(after.models[0].launches, 0);
  const all = routerReport(f.root, { env: f.env, now: NOW + 2 * DAY, since: null }); assert.equal(all.models[0].launches, 1);
  appendLaunch(f.root, line({ at: new Date(NOW + 2 * DAY).toISOString() }));
  assert.equal(routerReport(f.root, { env: f.env, now: NOW + 2 * DAY }).launches['7d'].total, 1);
});

test('AC3 header state and surface counts distinguish passed/excepted gates and problems', t => {
  const f = fixture(t, 'automatic');
  let r = f.report('--fresh'); assert.equal(r.state, 'failing'); assert.equal(r.surfaces.claude.pass, 0);
  for (const g of ['G1', 'G2', 'G3', 'G4']) appendGateRecord(f.root, gateRecord({ gate: g, verdict: 'pass', evidence: 'fixture', expires: '2099-01-01', surface: 'claude' }));
  appendGateRecord(f.root, gateException({ gate: 'G2', reference: 'fixture exception', expires: '2099-01-01', surface: 'claude' }));
  r = f.report(); assert.equal(r.surfaces.claude.pass, 3); assert.equal(r.surfaces.claude.excepted, 1); assert.equal(r.state, 'on'); assert.equal(r.surfaces.claude.automatic, true); assert.equal(r.surfaces.codex.automatic, false);
  for (let i = 0; i < 3; i++) appendLaunch(f.root, line({ at: new Date().toISOString(), reasons: ['automatic-unavailable'] }));
  r = f.report(); assert.equal(r.state, 'failing'); assert.equal(r.problems.last_24h, 3);
});

test('AC3 model status distinguishes grants, expiry, incumbent, exclusions and unknown stores; availability reads cached quota only', t => {
  const f = fixture(t);
  recordGrant(f.root, 'incumbent', { harness: 'claude', model: 'claude-fable-5-1[1m]', reference: 'fixture' });
  recordGrant(f.root, 'qualification', { harness: 'claude', model: FIXED.model, role: ['implement'], consequence: 'low', tool: ['read'], permission: ['repo'], authority: 'operator-exception', reference: 'fixture', expires: '2099-01-01' });
  mkdirSync(join(f.dir, '.cache/orbit'), { recursive: true });
  writeFileSync(join(f.dir, '.cache/orbit/claude-plan-limits.json'), JSON.stringify({ at: Date.now(), windows: [{ label: '5h', pct: 30, resets_at: Date.now() + DAY }] }));
  const report = f.report('--fresh'), opus = report.models.find(m => m.model === FIXED.model);
  assert.deepEqual([opus.status, opus.available, opus.authority], ['granted', true, 'operator-exception']);
  assert.equal(report.models.find(m => m.model.startsWith('claude-fable')).status, 'default');
  const store = join(f.root, '.orbit/router/qualifications.json');
  const grants = json(store); grants[0].expires_at = '2020-01-01T00:00:00Z'; writeFileSync(store, JSON.stringify(grants));
  assert.equal(f.report().models.find(m => m.model === FIXED.model).status, 'expired');
  writeFileSync(join(f.root, '.orbit/router/excluded.json'), JSON.stringify([{ harness: 'claude', model: FIXED.model }]));
  assert.equal(f.report().models.find(m => m.model === FIXED.model).status, 'off');
  writeFileSync(store, '{torn');
  const broken = f.report(); assert.equal(broken.coverage.stores.qualifications.status, 'unknown');
  assert.equal(broken.models.find(m => m.model.startsWith('claude-fable')).status, null);
});

/** Observe the published file itself: directory notifications can be coalesced/lost on macOS. */
function published(file) {
  return new Promise((resolve, reject) => {
    const cleanup = () => { clearTimeout(timer); unwatchFile(file, changed); };
    const changed = () => { if (existsSync(file)) { cleanup(); resolve(); } };
    const timer = setTimeout(() => { cleanup(); reject(new Error(`not published: ${file}`)); }, 30_000);
    watchFile(file, { interval: 100 }, changed);
    changed();
  });
}

function assertSideSlotCommands(f, commands) {
  const slot = join(f.dir, '.cache/orbit/load-slot');
  const events = readFileSync(join(slot, 'events.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(events.map(({ event, priority, command }) => ({ event, priority, command })),
    commands.flatMap(command => ['acquired', 'released'].map(event => ({ event, priority: 'side', command }))));
  assert.equal(existsSync(join(slot, 'holder.json')), false, 'publication follows slot release');
}

test('background ledger subprocess failure publishes unknown with its exit and stderr', async t => {
  const f = fixture(t);
  appendLaunch(f.root, line({ at: new Date().toISOString() }));
  writeFileSync(f.cli, '#!/bin/sh\necho fixture-background-ledger-failed >&2\nexit 9\n');
  const ready = published(f.ledger);
  assert.equal(f.report().coverage.ledger.status, 'unknown');
  await ready;
  const cached = json(f.ledger);
  assert.equal(cached.rows, null);
  assert.match(cached.why, /ledger subprocess exit 9: fixture-background-ledger-failed/);
  const report = f.report();
  assert.equal(report.coverage.ledger.status, 'unknown');
  assert.equal(report.coverage.ledger.why, cached.why);
  const model = report.models.find(m => m.model === FIXED.model);
  assert.deepEqual([model.first_pass, model.rework, model.cost_per_task, model.n.ledger], [null, null, null, null]);
  assertSideSlotCommands(f, [[f.cli, 'ledger', '--json']]);
});

test('cold reports publish launch-ledger fallback through real side slots after CLI USAGE', async t => {
  const f = fixture(t);
  writeFileSync(f.cli, '#!/bin/sh\necho \'{"ok":false,"code":"USAGE"}\'\nexit 2\n');
  const run = join(f.root, '.orbit/dispatch/finished');
  mkdirSync(run, { recursive: true });
  writeFileSync(join(run, 'run.json'), JSON.stringify({ task: 'T-ONE', provider: 'claude', started: new Date(NOW).toISOString() }));
  writeFileSync(join(run, 'exit.json'), JSON.stringify({ code: 0 }));
  writeFileSync(join(run, 'evidence.json'), JSON.stringify({ model: FIXED.model, cost_usd: 4 }));
  const ready = published(f.ledger);
  assert.equal(f.report().coverage.ledger.status, 'unknown');
  await ready;
  const cached = json(f.ledger);
  assert.equal(cached.why, null);
  assert.equal(cached.source, 'launches');
  assert.deepEqual(cached.rows.map(({ id, model, cost_usd }) => ({ id, model, cost_usd })),
    [{ id: 'T-ONE', model: FIXED.model, cost_usd: 4 }]);
  assert.equal(f.report().coverage.ledger.status, 'read');
  assertSideSlotCommands(f, [[f.cli, 'ledger', '--json'], [process.execPath, join(ROOT, 'lib/router/launch-ledger.mjs'), f.root]]);
});

test('AC3 cold reports return immediately; the background side-slot worker publishes rows and hourly throttle survives HEAD changes', async t => {
  const f = fixture(t); appendLaunch(f.root, line({ at: new Date().toISOString() }));
  const ready = published(f.ledger);
  const first = f.report(); assert.equal(first.coverage.ledger.status, 'unknown'); assert.match(first.coverage.ledger.why, /pending/);
  await ready;
  const second = f.report(); assert.equal(second.coverage.ledger.status, 'read'); assert.equal(second.models[0].cost_per_task, 4);
  const request = join(f.root, '.orbit/router/ledger-request.json'), requested = readFileSync(request, 'utf8');
  const git = spawnExited('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', 'commit', '--allow-empty', '-qm', 'changed HEAD'], { cwd: f.root, env: f.env, encoding: 'utf8' });
  assert.equal(git.status, 0, git.stderr);
  const stale = f.report(); assert.equal(stale.coverage.ledger.status, 'stale');
  assert.equal(readFileSync(request, 'utf8'), requested);
  assert.equal(statSync(f.ledger).mode & 0o777, 0o600);
});

test("the report's gate summary names every harness", t => {
  const { root, dir } = routerProject(t, { mode: 'automatic', policy: POLICY_VERSION });
  const { env } = fixtureActivation(root, dir, { google: true });
  const report = routerReport(root, { env });
  assert.deepEqual(Object.keys(report.surfaces), HARNESS_IDS);
  assert.match(reportText(report), /^antigravity: automatic available by exception \(G1 pass, G2 excepted, G3 excepted, G4 excepted/m);
});

test('automatic reports combine live gates with current per-surface activation exceptions', t => {
  const f = practicalFixture(t), now = Date.now(), { env, root, activation } = f;
  delete activation.gates.codex.G3;
  writeActivation(root, { ready: true, record: activation }, { env });
  appendLaunch(root, line({ reasons: ['automatic-by-exception'], at: new Date(now).toISOString() }));
  const report = instant => routerReport(root, { env, now: instant });
  let r = report(now);
  assert.equal(r.state, 'on');
  assert.equal(r.surfaces.claude.automatic, true);
  assert.equal(r.surfaces.claude.pass + r.surfaces.claude.excepted, r.surfaces.claude.of);
  assert.deepEqual(r.surfaces.codex.gaps, ['G3']);
  assert.match(reportText(r), /claude: automatic available by exception .*G1 pass, G2 excepted/);
  for (const surface of ['claude', 'mirror']) {
    appendGateRecord(root, gateRecord({ gate: 'G2', surface, verdict: 'fail', evidence: 'withdrawn', expires: '2099-01-01', now: now + 1 }));
  }
  r = report(now + 2);
  assert.equal(r.state, 'failing');
  assert.equal(r.gates.find(g => g.surface === 'claude' && g.gate === 'G2').status, 'withdrawn');
  assert.match(reportText(r), /claude: automatic unavailable .*G2 withdrawn/);
  r = report(Date.parse(activation.expires_at));
  assert.equal(r.activation, null);
  assert.deepEqual(r.surfaces.codex.gaps, ['G2', 'G3', 'G4']);
});
