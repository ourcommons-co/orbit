import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { makeProject } from './helpers/project.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const root = path.resolve(import.meta.dirname, '..');
const a = { agent: 'a'.repeat(40), unit: 'b'.repeat(40), supervisor: 'c'.repeat(40) };
const b = { ...a, agent: 'd'.repeat(40) };
const event = (unit, type, extra = {}) => ({ event: type, unit, session_id: `s${unit}`, ts: '2026-10-23T01:00:00Z', ...extra });
function fixture(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'brief-report-')), runs = path.join(dir, 'runs'), programs = path.join(dir, 'programs');
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const save = (id, entries, meta = {}) => {
    mkdirSync(path.join(runs, id), { recursive: true });
    writeFileSync(path.join(runs, id, 'run.json'), JSON.stringify({ run_id: id, ...meta }));
    writeFileSync(path.join(runs, id, 'log.jsonl'), entries.map(e => JSON.stringify(e)).join('\n') + '\n');
  };
  const run = (...args) => spawnExited('bash', [path.join(root, 'bin/orbit'), 'chain', 'briefs-report', ...args], {
    cwd: dir, env: { ...withoutOrbitEnv(), HOME: dir, ORBIT_HOME: root, CHAIN_REPO_ROOT: dir,
      CHAIN_RUNS_DIR: runs, CHAIN_PROGRAMS_DIR: programs }, encoding: 'utf8', timeout: 10000,
  });
  return { dir, runs, programs, save, run };
}

test('briefs-report groups accepted and stopped units, computes medians and lists comparable versions', t => {
  const f = fixture(t);
  f.save('one', [event(1, 'agent-launched', { briefs: a }), event(1, 'unit-end', { merge_sha: 'merged', ci_attempts: 1, cost_usd: 2, routed: [] }),
    event(2, 'agent-launched', { briefs: a }), event(2, 'unit-end', { merge_sha: 'merged', ci_attempts: 3, cost_usd: 6, routed: ['T-000000000001'] }),
    event(3, 'agent-launched', { briefs: a }), event(3, 'stop', { reason: 'test-failure' }),
    event(4, 'agent-launched', { briefs: b }), event(4, 'unit-end', { merge_sha: 'merged', ci_attempts: 2, cost_usd: null, routed: [] }),
    event(5, 'agent-launched', { briefs: b }), // in progress: excluded
  ]);
  const before = readFileSync(path.join(f.runs, 'one/log.jsonl'), 'utf8');
  const r = f.run('--json'); assert.equal(r.status, 0, r.stderr);
  const groups = JSON.parse(r.stdout).versions;
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0].briefs, a);
  assert.equal(groups[0].unit_count, 3); assert.equal(groups[0].accepted, 2);
  assert.equal(groups[0].median_ci_attempts, 2); assert.equal(groups[0].median_cost_usd, 4);
  assert.equal(groups[0].stops, 1); assert.equal(groups[0].routes, 1);
  assert.deepEqual(groups[0].units.map(u => [u.run, u.unit, u.outcome]), [['one', 1, 'accepted'], ['one', 2, 'accepted'], ['one', 3, 'stopped']]);
  assert.equal(groups[1].median_cost_usd, null);
  assert.match(f.run().stdout, /median_ci_attempts/); assert.match(f.run().stdout, /one:3/);
  assert.equal(readFileSync(path.join(f.runs, 'one/log.jsonl'), 'utf8'), before, 'report is read only');
});

test('briefs-report joins recoveries by session, continued units to their launch, and filters by outcome date', t => {
  const f = fixture(t);
  f.save('recover', [event(1, 'agent-launched', { briefs: a, session_id: 'old' }), event(1, 'agent-launched', { briefs: b }),
    event(1, 'unit-end', { merge_sha: 'merged', ci_attempts: 1, cost_usd: 3 }),
    event(2, 'unit-end', { session_id: 's1', merge_sha: 'merged', ci_attempts: 2, cost_usd: 8 }),
    event(2, 'agent-launched', { briefs: a, session_id: 'later-recovery' }),
    event(3, 'unit-end', { merge_sha: 'merged', ts: '2026-10-20T01:00:00Z' }),
    event(4, 'unit-end', { merge_sha: 'merged', cost_usd: null }),
  ]);
  const r = f.run('--json', '--since', '2026-10-22'); assert.equal(r.status, 0, r.stderr);
  const groups = JSON.parse(r.stdout).versions;
  const known = groups.find(g => g.briefs?.agent === b.agent);
  assert.deepEqual(known.units.map(u => u.unit), [1, 2]);
  assert.equal(known.median_cost_usd, 4, 'continued unit costs are cumulative deltas: 3 and 5');
  assert.equal(groups.find(g => g.briefs === null).unit_count, 1, 'old logs remain unknown');
  assert.notEqual(f.run('--since', 'not-a-date').status, 0);
});

test('briefs-report accepts queued program units only after recorded acceptance and ignores terminal completion stops', t => {
  const f = fixture(t);
  mkdirSync(path.join(f.programs, 'demo'), { recursive: true });
  writeFileSync(path.join(f.programs, 'demo/log.jsonl'), JSON.stringify({ event: 'unit-accepted', run_id: 'member', unit: 1, pr: 10, ci_attempts: 3 }) + '\n');
  f.save('member', [event(1, 'agent-launched', { briefs: a }), event(1, 'unit-end', { pr: 10, merge_sha: null, cost_usd: 0 }),
    event(2, 'agent-launched', { briefs: b }), event(2, 'unit-end', { pr: 11, merge_sha: null }),
    event(1, 'stop', { reason: 'plan-complete' }),
  ], { program: 'demo' });
  const r = f.run('--json'); assert.equal(r.status, 0, r.stderr);
  const groups = JSON.parse(r.stdout).versions;
  assert.equal(groups.length, 1); assert.equal(groups[0].unit_count, 1);
  assert.equal(groups[0].stops, 0); assert.equal(groups[0].median_ci_attempts, 3); assert.equal(groups[0].median_cost_usd, 0);
});

test('briefs-report attributes a supervisor stop to the final worker and does not reuse an abandoned end', t => {
  const f = fixture(t);
  f.save('crashed', [event(1, 'agent-launched', { briefs: a }),
    event(1, 'unit-end', { merge_sha: null, cost_usd: 7, ci_attempts: 2 }),
    event(1, 'agent-launched', { briefs: b, session_id: 'repair' }),
    { event: 'supervisor-stop', session_id: 'sup', ts: '2026-10-23T02:00:00Z', reason: 'second-crash' },
  ]);
  const r = f.run('--json'); assert.equal(r.status, 0, r.stderr);
  const groups = JSON.parse(r.stdout).versions;
  assert.equal(groups.length, 1); assert.deepEqual(groups[0].briefs, b);
  assert.equal(groups[0].stops, 1); assert.equal(groups[0].median_cost_usd, null);
  assert.equal(groups[0].median_ci_attempts, null);
});

test('briefs-report discovers the caller project without CHAIN environment overrides', t => {
  const project = makeProject(), runtime = makeProject();
  t.after(() => { rmSync(project, { recursive: true, force: true }); rmSync(runtime, { recursive: true, force: true }); });
  // Relocate the real command, so even a regression to import.meta.dirname reads
  // fixture state rather than the developer's actual Orbit run logs.
  for (const file of ['bin/orbit', 'lib/activation-entry.mjs', 'lib/update-gate.mjs', 'chain/briefs-report.mjs', 'chain/program-paths.mjs',
    ...['config', 'builtin-backlog', 'pronunciation', 'paths', 'state', 'installed', 'design-map-domains'].map(name => `plugin/lib/${name}.mjs`)]) {
    mkdirSync(path.dirname(path.join(runtime, file)), { recursive: true });
    copyFileSync(path.join(root, file), path.join(runtime, file));
  }
  const dir = path.join(project, '.orbit/chain/local'); mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'run.json'), JSON.stringify({ run_id: 'local' }));
  writeFileSync(path.join(dir, 'log.jsonl'), [event(1, 'agent-launched', { briefs: a }),
    event(1, 'unit-end', { merge_sha: 'merged' })].map(e => JSON.stringify(e)).join('\n') + '\n');
  const r = spawnExited('bash', [path.join(runtime, 'bin/orbit'), 'chain', 'briefs-report', '--json'], {
    cwd: path.join(project, 'briefs'), env: { ...withoutOrbitEnv(), HOME: project, ORBIT_HOME: runtime }, encoding: 'utf8', timeout: 10000,
  });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).versions[0].units.map(u => u.run), ['local']);
});

test('briefs-report joins a supervisor-stopped continuation to the original worker launch', t => {
  const f = fixture(t);
  f.save('continued', [event(1, 'agent-launched', { briefs: a }),
    event(1, 'unit-end', { merge_sha: 'merged' }),
    event(2, 'unit-start', { session_id: 's1' }),
    { event: 'supervisor-stop', session_id: 'sup', ts: '2026-10-23T02:00:00Z', reason: 'second-crash' },
  ]);
  const r = f.run('--json'); assert.equal(r.status, 0, r.stderr);
  const groups = JSON.parse(r.stdout).versions;
  assert.equal(groups.length, 1); assert.deepEqual(groups[0].briefs, a);
  assert.equal(groups[0].unit_count, 2); assert.equal(groups[0].stops, 1);
});

test('briefs-report filters deferred acceptance by acceptance time while keeping launch and cost evidence', t => {
  const f = fixture(t);
  mkdirSync(path.join(f.programs, 'demo'), { recursive: true });
  writeFileSync(path.join(f.programs, 'demo/log.jsonl'), JSON.stringify({ event: 'unit-accepted', run_id: 'deferred', unit: 1,
    pr: 10, ts: '2026-10-23T02:00:00Z' }) + '\n');
  const oldEnd = unit => event(unit, 'unit-end', { pr: 9 + unit, merge_sha: null, cost_usd: 4, ts: '2026-10-21T01:00:00Z' });
  f.save('deferred', [event(1, 'agent-launched', { briefs: a }), oldEnd(1)], { program: 'demo' });
  f.save('landed', [event(2, 'agent-launched', { briefs: a }), oldEnd(2),
    event(2, 'pr-landed', { pr: 11, merge_sha: 'merged', ts: '2026-10-23T02:00:00Z' })]);
  const r = f.run('--json', '--since', '2026-10-22'); assert.equal(r.status, 0, r.stderr);
  const groups = JSON.parse(r.stdout).versions;
  assert.equal(groups.length, 1); assert.equal(groups[0].unit_count, 2);
  assert.equal(groups[0].median_cost_usd, 4); assert.deepEqual(groups[0].briefs, a);
});
