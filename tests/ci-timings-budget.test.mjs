import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MODULE = join(ROOT, 'tests/helpers/ci-timings-budget.mjs');
const FIXTURE = 'tests/fixtures/ci-timings.json';
async function budget() {
  assert.ok(existsSync(MODULE), 'timing ceiling validator exists');
  return import('./helpers/ci-timings-budget.mjs');
}
const source = { run_id: 42, commit: 'a'.repeat(40), tested_merge_commit: 'b'.repeat(40),
  date: '2026-10-19', platform: 'ubuntu-latest', unit: 'milliseconds' };
function snapshot() {
  return { source, duration_ms: { 'tests/a.test.mjs': 100, 'tests/b.test.mjs': 200 }, ceilings: {
    version: 1, reason: 'Initial measured budget from run 42.', measured_source: source,
    calibration: { observed_min_total_ms: 1000, observed_max_total_ms: 1500, derivation: 'Observed range divided by minimum; apply proportionally.' },
    serial_total: { snapshot_ms: 300, margin_ms: 150, ceiling_ms: 450 },
    per_file: {
      'tests/a.test.mjs': { snapshot_ms: 100, margin_ms: 50, ceiling_ms: 150 },
      'tests/b.test.mjs': { snapshot_ms: 200, margin_ms: 100, ceiling_ms: 300 },
    },
  } };
}
const cases = [
  ['under ceiling', () => {}, null],
  ['equal ceiling', s => { s.duration_ms = { 'tests/a.test.mjs': 150, 'tests/b.test.mjs': 300 }; }, null],
  ['serial total over ceiling', s => { s.duration_ms['tests/b.test.mjs'] = 351; }, /serial total.*ceiling/],
  ['one file over ceiling', s => { s.duration_ms['tests/a.test.mjs'] = 151; }, /tests\/a\.test\.mjs.*ceiling/],
  ['missing ceiling block', s => { delete s.ceilings; }, /ceiling.*block/],
  ['malformed ceiling block', s => { s.ceilings = []; }, /ceiling.*block/],
  ['unsupported ceiling version', s => { s.ceilings.version = 2; }, /ceiling.*version/],
  ['missing serial ceiling', s => { delete s.ceilings.serial_total; }, /serial total.*ceiling/],
  ['missing per-file ceiling', s => { delete s.ceilings.per_file['tests/a.test.mjs']; }, /tests\/a\.test\.mjs.*ceiling/],
  ['missing per-file block', s => { delete s.ceilings.per_file; }, /per.file.*ceiling/],
  ['non-numeric ceiling', s => { s.ceilings.serial_total.ceiling_ms = '450'; }, /serial total.*ceiling/],
  ['non-finite duration', s => { s.duration_ms['tests/a.test.mjs'] = Infinity; }, /tests\/a\.test\.mjs.*duration/],
  ['zero duration', s => { s.duration_ms['tests/a.test.mjs'] = 0; }, /tests\/a\.test\.mjs.*duration/],
  ['missing durations', s => { delete s.duration_ms; }, /duration/],
  ['empty durations', s => { s.duration_ms = {}; }, /duration/],
  ['blank reason', s => { s.ceilings.reason = '  '; }, /reason/],
  ['missing measured source', s => { delete s.ceilings.measured_source; }, /measured.source/],
  ['missing margin derivation', s => { delete s.ceilings.calibration.derivation; }, /derivation/],
  ['reversed observed range', s => { s.ceilings.calibration.observed_min_total_ms = 1600; }, /observed/],
  ['margin not derived from spread', s => { s.ceilings.serial_total.margin_ms = 100; }, /serial total.*margin/],
  ['ceiling not measurement plus margin', s => { s.ceilings.serial_total.ceiling_ms = 999; }, /serial total.*ceiling/],
];
for (const [name, mutate, error] of cases) test(`committed ceiling: ${name}`, async () => {
  const { validateBudget } = await budget(); const s = snapshot(); mutate(s);
  const errors = validateBudget(s);
  if (error) assert.match(errors.join('\n'), error);
  else assert.deepEqual(errors, []);
});
function raise(s) {
  s.duration_ms['tests/a.test.mjs'] = 200;
  s.ceilings.per_file['tests/a.test.mjs'] = { snapshot_ms: 200, margin_ms: 100, ceiling_ms: 300 };
  s.ceilings.serial_total = { snapshot_ms: 400, margin_ms: 200, ceiling_ms: 600 };
}
for (const reason of [undefined, '', 'Initial measured budget from run 42.']) test(`raised ceiling requires a fresh reason: ${String(reason)}`, async () => {
  const { validateBudget } = await budget(); const s = snapshot(); raise(s); s.ceilings.reason = reason;
  assert.match(validateBudget(s, snapshot()).join('\n'), /reason/);
});
test('a reviewed ceiling change records its reason and measured snapshot; unchanged ceilings allow a refresh', async () => {
  const { validateBudget } = await budget(); const s = snapshot(); raise(s);
  s.ceilings.reason = 'Run 42 includes the additional integration scenario.';
  assert.deepEqual(validateBudget(s, snapshot()), []);
  s.ceilings.measured_source = { ...source, run_id: 43 };
  assert.match(validateBudget(s, snapshot()).join('\n'), /measured.source/);
  const refresh = snapshot(); refresh.source = { ...source, run_id: 43 }; refresh.duration_ms['tests/a.test.mjs'] = 110;
  assert.deepEqual(validateBudget(refresh, snapshot()), []);
});

function project(t) {
  const home = mkdtempSync(join(tmpdir(), 'orbit-timing-budget-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const cwd = join(home, 'repo'); mkdirSync(cwd); adoptFixture(cwd);
  const env = { ...withoutOrbitEnv(), HOME: home, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(home, '.gitconfig') };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n name = Test\n email = test@example.invalid\n[commit]\n gpgsign = false\n');
  const git = (...args) => { const r = spawnExited('git', args, { cwd, env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  git('init', '-q', '-b', 'main'); hermeticGit(cwd); mkdirSync(join(cwd, 'tests/fixtures'), { recursive: true });
  const write = s => writeFileSync(join(cwd, FIXTURE), JSON.stringify(s));
  const commit = () => { git('add', FIXTURE); git('commit', '-qm', 'snapshot'); };
  const run = (...args) => spawnExited(process.execPath, [MODULE, ...args], { cwd, env, encoding: 'utf8' });
  return { cwd, env, write, commit, run, git };
}
test('check command compares both working and committed ceilings to Git history in a scratch repository', async t => {
  await budget(); const p = project(t); p.write(snapshot()); p.commit();
  assert.equal(p.run('check').status, 0);
  const s = snapshot(); raise(s); p.write(s);
  let r = p.run('check'); assert.equal(r.status, 1); assert.match(r.stderr, /reason/);
  p.commit(); r = p.run('check'); assert.equal(r.status, 1); assert.match(r.stderr, /reason/);
  s.ceilings.reason = 'Reviewed measured growth from a new scenario in run 42.'; p.write(s); p.commit();
  r = p.run('check'); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /ceiling.*pass/i);
  p.git('commit', '-q', '--allow-empty', '-m', 'unrelated'); assert.equal(p.run('check').status, 0);
  delete s.ceilings; p.write(s); r = p.run('check'); assert.equal(r.status, 1); assert.match(r.stderr, /ceiling.*block/);
});
test('the real committed snapshot passes its own ceilings', async () => {
  const { checkSnapshot } = await budget();
  assert.deepEqual(checkSnapshot(ROOT, FIXTURE), []);
});

function log(rows = [['tests/a.test.mjs', 100], ['tests/b.test.mjs', 200]], files = ['tests/a.test.mjs', 'tests/b.test.mjs']) {
  return '# CI_SHARD ' + JSON.stringify({ index: 1, total: 3, files, duration_ms: 300, parallelism: 2 }) + '\nTAP version 13\n' +
    rows.map(([file, duration_ms]) => 'CI_TIMING ' + JSON.stringify({ file, duration_ms, success: true })).join('\n');
}
test('advisory lists every file and the shard total over its snapshot margin, never a full-suite total', async () => {
  const { advisory } = await budget();
  const report = advisory(snapshot(), log([['tests/a.test.mjs', 151], ['tests/b.test.mjs', 301]]));
  assert.match(report, /tests\/a\.test\.mjs/); assert.match(report, /tests\/b\.test\.mjs/); assert.match(report, /shard 1\/3.*452.*450/i);
  assert.doesNotMatch(report, /serial total/);
  assert.match(advisory(snapshot(), log([['tests/a.test.mjs', 150], ['tests/b.test.mjs', 300]])), /No measured.*over/i);
});
for (const [name, input] of [
  ['empty', ''], ['missing row', log([['tests/a.test.mjs', 100]])],
  ['duplicate row', log([['tests/a.test.mjs', 100], ['tests/a.test.mjs', 100], ['tests/b.test.mjs', 200]])],
  ['malformed row', log() + '\nCI_TIMING {'], ['failed file', log().replaceAll('"success":true', '"success":false')],
  ['invalid duration', log([['tests/a.test.mjs', -1], ['tests/b.test.mjs', 200]])],
  ['wrong file', log([['tests/c.test.mjs', 100], ['tests/b.test.mjs', 200]])],
]) test(`advisory marks ${name} evidence unavailable`, async () => {
  const { advisory } = await budget();
  assert.match(advisory(snapshot(), input), /unavailable/i);
  assert.doesNotMatch(advisory(snapshot(), input), /No measured.*over/i);
});
test('advisory compares against the current snapshot plus margin, and names new files needing refresh', async () => {
  const { advisory } = await budget(); const s = snapshot(); s.duration_ms['tests/a.test.mjs'] = 120;
  assert.match(advisory(s, log([['tests/a.test.mjs', 170], ['tests/b.test.mjs', 200]])), /No measured.*over/i);
  assert.match(advisory(s, log([['tests/new.test.mjs', 20]], ['tests/new.test.mjs'])), /tests\/new\.test\.mjs.*refresh/i);
});
test('report command succeeds even when evidence or snapshot cannot be read', async t => {
  await budget(); const p = project(t); p.write(snapshot()); p.commit();
  const path = join(p.cwd, 'run.log'); writeFileSync(path, log([['tests/a.test.mjs', 151], ['tests/b.test.mjs', 301]]));
  let r = p.run('report', path); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /tests\/a\.test\.mjs/);
  for (const args of [['report', 'missing.log'], ['report', path, 'missing.json']]) {
    r = p.run(...args); assert.equal(r.status, 0); assert.match(r.stdout, /unavailable/i);
  }
});

test('serial-total ceiling fails even when every file remains within its own ceiling', async () => {
  const { validateBudget } = await budget(); const s = snapshot();
  s.ceilings.per_file['tests/a.test.mjs'] = { snapshot_ms: 100.25, margin_ms: 51, ceiling_ms: 151.25 };
  s.ceilings.per_file['tests/b.test.mjs'] = { snapshot_ms: 200.25, margin_ms: 101, ceiling_ms: 301.25 };
  s.ceilings.serial_total = { snapshot_ms: 300.5, margin_ms: 151, ceiling_ms: 451.5 };
  s.duration_ms = { 'tests/a.test.mjs': 151.25, 'tests/b.test.mjs': 301.25 };
  const errors = validateBudget(s);
  assert.equal(errors.length, 1); assert.match(errors[0], /serial total.*452\.5.*ceiling.*451\.5/);
});
test('a later duration-only commit cannot hide a ceiling raise that retained the old reason', async t => {
  await budget(); const p = project(t); p.write(snapshot()); p.commit();
  const s = snapshot(); raise(s); p.write(s); p.commit();
  s.source = { ...source, run_id: 43 }; s.duration_ms['tests/a.test.mjs'] += 1; p.write(s);
  let r = p.run('check'); assert.equal(r.status, 1, r.stdout); assert.match(r.stderr, /reason/);
  p.commit(); r = p.run('check'); assert.equal(r.status, 1, r.stdout); assert.match(r.stderr, /reason/);
});

test('a later under-ceiling refresh remains valid after a historical reasoned raise', async t => {
  await budget(); const p = project(t); p.write(snapshot()); p.commit();
  const s = snapshot(); raise(s); s.ceilings.reason = 'Run 42 measures a new integration scenario.'; p.write(s); p.commit();
  s.source = { ...source, run_id: 43 }; s.duration_ms['tests/a.test.mjs'] += 1; p.write(s);
  let r = p.run('check'); assert.equal(r.status, 0, r.stderr);
  p.commit(); r = p.run('check'); assert.equal(r.status, 0, r.stderr);
});

// Refresh: all six Ubuntu shards' CI_TIMING rows of one run, the named-only rows from that run's step
// timestamps, the overhead record kept, deleted files dropped. gh is the process boundary and is stubbed.
const RUN = 777, JOBS = { 1: 11, 2: 12, 3: 13, 4: 14, 5: 15, 6: 16 }, REPO = 'example/project';
const NAMED_STEPS = [['scan for project-specific names and secrets', 'tests/scan.test.mjs', 147],
  ['adopt a scratch repository', 'tests/adopt.test.mjs', 5], ['a change reaches every adopted project', 'tests/propagation.test.mjs', 7]];
const ceiled = durations => {
  const per_file = Object.fromEntries(Object.entries(durations).map(([f, ms]) => [f, { snapshot_ms: ms, margin_ms: Math.ceil(ms * 0.5), ceiling_ms: ms + Math.ceil(ms * 0.5) }]));
  const total = Object.values(durations).reduce((a, b) => a + b, 0);
  return { per_file, serial_total: { snapshot_ms: total, margin_ms: Math.ceil(total * 0.5), ceiling_ms: total + Math.ceil(total * 0.5) } };
};
function previousSnapshot() {
  const duration_ms = { 'tests/a.test.mjs': 100, 'tests/b.test.mjs': 200, 'tests/deleted.test.mjs': 50,
    'tests/scan.test.mjs': 30000, 'tests/adopt.test.mjs': 4000, 'tests/propagation.test.mjs': 3000 };
  const s = snapshot(); s.duration_ms = duration_ms; Object.assign(s.ceilings, ceiled(duration_ms));
  s.shard1_overhead = { duration_ms: 78000, derivation: 'one observation', observations: [{ run_id: 1, job_id: 2, attempt: 1, event: 'pull_request',
    head_sha: 'd'.repeat(40), duration_ms: 78000, steps: [{ name: 'acceptance evidence', started_at: '2026-10-20T11:59:00Z', completed_at: '2026-10-20T12:00:18Z', duration_ms: 78000 }] }] };
  return s;
}
function shardLog(index, rows) {
  const stamp = line => `test (ubuntu-latest, ${index})\tUbuntu functional shard\t2026-11-10T10:03:00.0000000Z ${line}`;
  return [stamp('# CI_SHARD ' + JSON.stringify({ index, total: 6, files: rows.map(r => r[0]), duration_ms: 1, overhead_ms: 0, predicted_total_ms: 1, parallelism: 4 })),
    stamp('TAP version 13'), ...rows.map(([file, duration_ms, success = true]) => stamp('CI_TIMING ' + JSON.stringify({ file, duration_ms, success })))].join('\n') + '\n';
}
function refreshResponses() {
  const at = s => new Date(Date.UTC(2026, 10, 10, 10, 0, s)).toISOString().replace(/\.\d{3}Z$/, 'Z');
  let t = 0;
  const named = NAMED_STEPS.map(([name, , seconds]) => ({ name, conclusion: 'success', started_at: at(t), completed_at: at(t += seconds) }));
  const job = (index, steps = []) => ({ id: JOBS[index], name: `test (ubuntu-latest, ${index})`, conclusion: 'success', steps: [...steps,
    { name: 'Ubuntu functional shard', conclusion: 'success', started_at: at(t), completed_at: '2026-11-10T10:20:00Z' }] });
  const skipped = NAMED_STEPS.map(([name]) => ({ name, conclusion: 'skipped', started_at: at(0), completed_at: at(0) }));
  return {
    [key('repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner')]: REPO,
    [key('api', `repos/${REPO}/actions/runs/${RUN}`)]: { id: RUN, event: 'push', head_branch: 'main', head_sha: 'c'.repeat(40), conclusion: 'success', run_attempt: 1, run_started_at: '2026-11-10T09:58:00Z' },
    [key('api', `repos/${REPO}/actions/runs/${RUN}/jobs?per_page=100`)]: { total_count: 7, jobs: [{ id: 1, name: 'scope', conclusion: 'success', steps: [] }, job(1, named), job(2, skipped), job(3, skipped), job(4, skipped), job(5, skipped), job(6, skipped)] },
    [key('run', 'view', String(RUN), '--repo', REPO, '--log', '--job', String(JOBS[1]))]: shardLog(1, [['tests/a.test.mjs', 150]]),
    [key('run', 'view', String(RUN), '--repo', REPO, '--log', '--job', String(JOBS[2]))]: shardLog(2, [['tests/b.test.mjs', 250], ['tests/deleted.test.mjs', 60]]),
    [key('run', 'view', String(RUN), '--repo', REPO, '--log', '--job', String(JOBS[3]))]: shardLog(3, [['tests/c.test.mjs', 40]]),
    [key('run', 'view', String(RUN), '--repo', REPO, '--log', '--job', String(JOBS[4]))]: shardLog(4, [['tests/d.test.mjs', 30]]),
    [key('run', 'view', String(RUN), '--repo', REPO, '--log', '--job', String(JOBS[5]))]: shardLog(5, [['tests/e.test.mjs', 20]]),
    [key('run', 'view', String(RUN), '--repo', REPO, '--log', '--job', String(JOBS[6]))]: shardLog(6, [['tests/f.test.mjs', 10]]),
  };
}
const key = (...args) => JSON.stringify(args);
function refreshProject(t, mutate = () => {}) {
  const p = project(t);
  const responses = refreshResponses(); mutate(responses);
  const file = join(p.cwd, 'responses.json'); writeFileSync(file, JSON.stringify(responses));
  const gh = join(p.cwd, '..', 'gh');
  writeFileSync(gh, `#!${process.execPath}\nimport fs from 'node:fs';\nconst args=process.argv.slice(2);\nconst responses=JSON.parse(fs.readFileSync(process.env.CI_RESPONSES));\nconst key=JSON.stringify(args);\nif(!(key in responses)){console.error('Unexpected gh call: '+key);process.exit(7);}\nconst value=responses[key];\nprocess.stdout.write(typeof value==='string'?value:JSON.stringify(value)+'\\n');\n`);
  writeFileSync(join(p.cwd, '..', 'package.json'), '{"type":"module"}'); chmodSync(gh, 0o755);
  for (const name of ['a', 'b', 'c', 'd', 'e', 'f', 'new', 'scan', 'adopt', 'propagation']) writeFileSync(join(p.cwd, `tests/${name}.test.mjs`), '');
  p.write(previousSnapshot()); p.commit();
  const env = { ...p.env, PATH: [join(p.cwd, '..'), p.env.PATH ?? process.env.PATH].join(':'), CI_RESPONSES: file }; // path-allow: git commits and checks the scratch repository beside the gh stub
  const run = (...args) => spawnExited(process.execPath, [MODULE, ...args], { cwd: p.cwd, env, encoding: 'utf8', timeout: 30000 });
  const read = () => JSON.parse(readFileSync(join(p.cwd, FIXTURE), 'utf8'));
  return { ...p, run, read };
}
test('refresh rewrites the snapshot from one run: shard rows replaced, named-only rows from step timestamps, deleted file dropped, overhead kept', async t => {
  const { validateBudget } = await budget(); const p = refreshProject(t);
  const r = p.run('refresh', String(RUN)); assert.equal(r.status, 0, r.stderr);
  const written = p.read();
  assert.deepEqual(written.duration_ms, { 'tests/a.test.mjs': 150, 'tests/adopt.test.mjs': 5000, 'tests/b.test.mjs': 250, 'tests/c.test.mjs': 40,
    'tests/d.test.mjs': 30, 'tests/e.test.mjs': 20, 'tests/f.test.mjs': 10,
    'tests/propagation.test.mjs': 7000, 'tests/scan.test.mjs': 147000 });
  assert.deepEqual(Object.keys(written), ['source', 'duration_ms', 'ceilings', 'shard1_overhead']);
  assert.deepEqual(written.source, { run_id: RUN, commit: 'c'.repeat(40), tested_merge_commit: 'c'.repeat(40), date: '2026-11-10', platform: 'ubuntu-latest', unit: 'milliseconds' });
  assert.deepEqual(written.ceilings.measured_source, written.source);
  assert.deepEqual(written.ceilings.calibration, previousSnapshot().ceilings.calibration);
  assert.deepEqual(written.shard1_overhead, previousSnapshot().shard1_overhead);
  assert.match(written.ceilings.reason, /777/);
  assert.deepEqual(validateBudget(written, previousSnapshot()), []);
  assert.match(r.stdout, /tests\/deleted\.test\.mjs/); assert.match(r.stdout, /tests\/new\.test\.mjs/);
  const check = p.run('check'); assert.equal(check.status, 0, check.stderr);
  assert.equal(p.run('refresh').status, 1, 'a run id is required');
});
for (const [name, mutate, error] of [
  ['a pull request run', r => { r[key('api', `repos/${REPO}/actions/runs/${RUN}`)].event = 'pull_request'; }, /main-side/],
  ['a failed run', r => { r[key('api', `repos/${REPO}/actions/runs/${RUN}`)].conclusion = 'failure'; }, /success/],
  ['a missing shard job', r => { const page = r[key('api', `repos/${REPO}/actions/runs/${RUN}/jobs?per_page=100`)]; page.jobs.pop(); page.total_count -= 1; }, /shard/],
  ['a failed named step', r => { r[key('api', `repos/${REPO}/actions/runs/${RUN}/jobs?per_page=100`)].jobs[1].steps[0].conclusion = 'failure'; }, /scan/],
  ['a failed timing row', r => { r[key('run', 'view', String(RUN), '--repo', REPO, '--log', '--job', String(JOBS[3]))] = shardLog(3, [['tests/c.test.mjs', 40, false]]); }, /row/],
  ['an incomplete shard log', r => { r[key('run', 'view', String(RUN), '--repo', REPO, '--log', '--job', String(JOBS[2]))] = shardLog(2, [['tests/b.test.mjs', 250]]).replace(/\n[^\n]*CI_TIMING[^\n]*\n/, '\n'); }, /row/],
  ['a gh failure', r => { delete r[key('run', 'view', String(RUN), '--repo', REPO, '--log', '--job', String(JOBS[2]))]; }, /gh/],
]) test(`refresh refuses ${name} and leaves the snapshot unchanged`, async t => {
  await budget(); const p = refreshProject(t, mutate);
  const r = p.run('refresh', String(RUN));
  assert.equal(r.status, 1, r.stdout); assert.match(r.stderr, error);
  assert.deepEqual(p.read(), previousSnapshot());
});

// The advisory says when a refresh is due, and names the command. Still never gating.
const COMMAND = /ci-timings-budget\.mjs refresh/;
const FILES = ['tests/a.test.mjs', 'tests/b.test.mjs'];
test('advisory names the refresh command when the snapshot prediction is more than 25% under the observed shard total', async () => {
  const { advisory } = await budget();
  const stale = advisory(snapshot(), log([['tests/a.test.mjs', 200], ['tests/b.test.mjs', 200]]), { files: FILES, runId: 123 });
  assert.match(stale, /300 ms.*25%.*400 ms/i); assert.match(stale, /ci-timings-budget\.mjs refresh 123/);
  const edge = advisory(snapshot(), log([['tests/a.test.mjs', 175], ['tests/b.test.mjs', 200]]), { files: FILES, runId: 123 });
  assert.doesNotMatch(edge, COMMAND);
  assert.doesNotMatch(advisory(snapshot(), log(), { files: FILES, runId: 123 }), COMMAND);
});
test('advisory names the refresh command when more than 10% of the current test files have no snapshot row', async () => {
  const { advisory } = await budget();
  const unmeasured = n => [...FILES, ...Array.from({ length: n }, (_, i) => `tests/u${i}.test.mjs`)];
  const stale = advisory(snapshot(), log(), { files: unmeasured(8) });
  assert.match(stale, /8 of 10.*no snapshot row/i); assert.match(stale, /ci-timings-budget\.mjs refresh <run-id>/);
  const twenty = [...FILES, ...Array.from({ length: 16 }, (_, i) => `tests/k${i}.test.mjs`)];
  const s = snapshot(); for (const f of twenty.slice(2)) s.duration_ms[f] = 10; Object.assign(s.ceilings, ceiled(s.duration_ms));
  const files = [...twenty, 'tests/x1.test.mjs', 'tests/x2.test.mjs'];
  assert.doesNotMatch(advisory(s, log(), { files }), COMMAND, 'exactly 10% unmeasured is not over');
  assert.match(advisory(s, log(), { files: [...files, 'tests/x3.test.mjs'] }), COMMAND);
});
test('report command names this push run in the refresh command and reads the current test files', async t => {
  await budget(); const p = project(t); p.write(snapshot()); p.commit();
  for (let i = 0; i < 10; i++) writeFileSync(join(p.cwd, `tests/u${i}.test.mjs`), '');
  const path = join(p.cwd, 'run.log'); writeFileSync(path, log());
  const env = { ...p.env, GITHUB_RUN_ID: '555', GITHUB_EVENT_NAME: 'push' };
  let r = spawnExited(process.execPath, [MODULE, 'report', path], { cwd: p.cwd, env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /10 of 10.*no snapshot row/i); assert.match(r.stdout, /refresh 555/);
  r = spawnExited(process.execPath, [MODULE, 'report', path], { cwd: p.cwd, env: { ...env, GITHUB_EVENT_NAME: 'pull_request' }, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /refresh <run-id>/);
});
