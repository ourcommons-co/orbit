import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { POLICY_VERSION } from '../lib/router/profiles.mjs';
import {
  collectSystemsState,
  freezeStateSummary,
  headlessStateSummary,
  healthState,
  landerStateSummary,
  maintainAutoActive,
  maintainState,
  routerStateSummary,
} from '../ops/systems_state.mjs';

const NOW = Date.parse('2026-11-30T00:00:00Z');

function scratch(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-systems-state-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'repo');
  const home = join(base, 'home');
  const xdg = join(base, 'xdg');
  mkdirSync(join(main, '.orbit'), { recursive: true });
  mkdirSync(home, { recursive: true });
  mkdirSync(xdg, { recursive: true });
  const env = { HOME: home, XDG_CONFIG_HOME: xdg };
  return { base, main, home, xdg, env };
}

test('maintainState and maintainAutoActive cover off, enrolled, open refusal, long-block, and malformed state', (t) => {
  const f = scratch(t);
  const mdir = join(f.xdg, 'orbit', 'maintain');
  assert.deepEqual(maintainState(f.main, { env: f.env, now: NOW }), {
    optedIn: false, enrolled: false, cadence: null, refusal: null, error: null,
  });
  assert.equal(maintainAutoActive(f.main, f.env), false);

  mkdirSync(mdir, { recursive: true });
  writeFileSync(join(mdir, 'schedule.json'), JSON.stringify({ cadence: 'quarter-hourly' }));
  writeFileSync(join(mdir, 'projects.json'), JSON.stringify({ version: 1, projects: [f.main] }));
  assert.deepEqual(maintainState(f.main, { env: f.env, now: NOW }), {
    optedIn: true, enrolled: true, cadence: 'quarter-hourly', refusal: null, error: null,
  });
  assert.equal(maintainAutoActive(f.main, f.env), true);

  // Recent refusal (< 24h)
  writeFileSync(join(mdir, 'outcomes.json'), JSON.stringify({
    version: 1,
    projects: { [f.main]: { result: 'not pulled: local changes', since: '2026-11-29T20:00:00Z', noticed: false } },
  }));
  let m = maintainState(f.main, { env: f.env, now: NOW });
  assert.equal(m.refusal.result, 'not pulled: local changes');
  assert.equal(m.refusal.ageHours, 4);
  assert.equal(m.refusal.longBlock, false);
  assert.equal(maintainAutoActive(f.main, f.env), false);

  // Long-blocked refusal (> 24h)
  writeFileSync(join(mdir, 'outcomes.json'), JSON.stringify({
    version: 1,
    projects: { [f.main]: { result: 'not pulled: feature branch', since: '2026-11-28T12:00:00Z', noticed: true } },
  }));
  m = maintainState(f.main, { env: f.env, now: NOW });
  assert.equal(m.refusal.longBlock, true);
  assert.equal(m.refusal.ageHours, 36);

  // Malformed schedule fails honestly
  writeFileSync(join(mdir, 'schedule.json'), '{broken');
  m = maintainState(f.main, { env: f.env, now: NOW });
  assert.match(m.error, /schedule unreadable/);
  assert.equal(maintainAutoActive(f.main, f.env), false);
});

test('healthState reads scorecard.json strictly read-only for absent, ok, warn, stale, and malformed states', (t) => {
  const f = scratch(t);
  assert.equal(healthState(f.main, { env: f.env, now: NOW }).status, 'absent');

  const hdir = join(f.main, '.orbit', 'health');
  mkdirSync(hdir, { recursive: true });
  writeFileSync(join(hdir, 'scorecard.json'), JSON.stringify({
    version: 1,
    date: '2026-11-29',
    status: 'ok',
    telemetry: { status: 'ok', completeness_pct: 100, shared_session_duplicates: 0, target_pct: 95 },
    hygiene: { status: 'ok', long_blocks: 0, freeze_errors: 0 },
    drain: { status: 'ok', human_escalations: 0, quarantined_tasks: 0, tripwire_fires: 0 },
    socrates: { status: 'ok', mean_incorporation_ratio: 1 },
  }));
  let h = healthState(f.main, { env: f.env, now: NOW });
  assert.equal(h.status, 'ok');
  assert.equal(h.stale, false);
  assert.equal(h.telemetryPct, 100);
  assert.deepEqual(h.warnings, []);

  // Warn + stale (> 2d)
  writeFileSync(join(hdir, 'scorecard.json'), JSON.stringify({
    version: 1,
    date: '2026-11-25',
    status: 'warn',
    telemetry: { status: 'warn', completeness_pct: 85, shared_session_duplicates: 1, target_pct: 95 },
    hygiene: { status: 'warn', long_blocks: 1, freeze_errors: 0 },
    drain: { status: 'warn', human_escalations: 3, quarantined_tasks: 2, tripwire_fires: 4 },
    socrates: { status: 'warn', mean_incorporation_ratio: 0.5 },
  }));
  h = healthState(f.main, { env: f.env, now: NOW });
  assert.equal(h.status, 'warn');
  assert.equal(h.stale, true);
  assert.deepEqual(h.warnings, [
    'telemetry 85% (<95%)',
    '1 shared-session dup',
    '3 drain escalations/7d',
    '2 quarantined',
    '1 long-blocked freeze',
    'socrates incorporation 50%',
  ]);

  // Malformed JSON
  writeFileSync(join(hdir, 'scorecard.json'), 'not-json');
  h = healthState(f.main, { env: f.env, now: NOW });
  assert.equal(h.status, 'unavailable');
  assert.ok(h.unavailable);
});

test('landerStateSummary returns null unless landing.authority is lander, and reads held batches and pause.json', (t) => {
  const f = scratch(t);
  writeFileSync(join(f.main, '.orbit', 'config.json'), JSON.stringify({ landing: { authority: 'manual' } }));
  assert.equal(landerStateSummary(f.main, { env: f.env }), null);

  writeFileSync(join(f.main, '.orbit', 'config.json'), JSON.stringify({ landing: { authority: 'lander' } }));
  assert.equal(landerStateSummary(f.main, { env: f.env }).state, 'absent');

  const ldir = join(f.main, '.orbit', 'land');
  mkdirSync(ldir, { recursive: true });
  writeFileSync(join(ldir, 'lander.json'), JSON.stringify({ pid: 99999999, ended: '2026-11-29T22:00:00Z' }));
  writeFileSync(join(ldir, 'b-abc123.json'), JSON.stringify({
    id: 'b-abc123', mode: 'land', state: 'held', hold_reason: 'ci-red', waiting: 3, created: '2026-11-29T21:00:00Z',
  }));
  writeFileSync(join(ldir, 'pause.json'), JSON.stringify({
    pct: 92, since: '2026-11-29T21:30:00Z', ready: [101, 102], reason: 'actions-allocation',
  }));
  const l = landerStateSummary(f.main, { env: f.env });
  assert.equal(l.state, 'stopped');
  assert.deepEqual(l.held, { batch: 'b-abc123', reason: 'ci-red', waiting: 3, heldAt: null });
  assert.deepEqual(l.pause, { pct: 92, since: '2026-11-29T21:30:00Z', waiting: 2, reason: 'actions-allocation' });
});

test('routerStateSummary returns null unless router.mode is automatic, and classifies none, current, expiring, expired', (t) => {
  const f = scratch(t);
  writeFileSync(join(f.main, '.orbit', 'config.json'), JSON.stringify({ router: { mode: 'fixed' } }));
  assert.equal(routerStateSummary(f.main, { env: f.env, now: NOW }), null);

  writeFileSync(join(f.main, '.orbit', 'config.json'), JSON.stringify({ router: { mode: 'automatic' } }));
  assert.equal(routerStateSummary(f.main, { env: f.env, now: NOW }).state, 'none');

  const rdir = join(f.home, '.orbit', 'router');
  mkdirSync(rdir, { recursive: true });
  const actFile = join(rdir, `activation-${createHash('sha256').update(f.main).digest('hex').slice(0, 24)}.json`);
  const writeAct = (expires_at) => writeFileSync(actFile, JSON.stringify({
    policy: POLICY_VERSION, project: f.main, seat: 'operator', profiles: [], grants: {}, gates: {}, reference: 'ref', expires_at,
  }));

  writeAct('2026-12-10T00:00:00Z');
  let r = routerStateSummary(f.main, { env: f.env, now: NOW });
  assert.equal(r.state, 'current');
  assert.equal(r.daysLeft, 10);

  writeAct('2026-12-02T00:00:00Z');
  r = routerStateSummary(f.main, { env: f.env, now: NOW });
  assert.equal(r.state, 'expiring');
  assert.equal(r.daysLeft, 2);

  writeAct('2026-11-29T00:00:00Z');
  r = routerStateSummary(f.main, { env: f.env, now: NOW });
  assert.equal(r.state, 'expired');

  // EN-MX5EMS5HMMFF: a current grant recorded under orbit-best-guess-v1 is superseded, never current.
  writeFileSync(actFile, JSON.stringify({ policy: 'orbit-best-guess-v1', project: f.main, seat: 'operator', profiles: [], grants: {}, gates: {}, reference: 'ref', expires_at: '2026-12-10T00:00:00Z' }));
  r = routerStateSummary(f.main, { env: f.env, now: NOW });
  assert.equal(r.state, 'superseded');
  assert.match(r.detail, /recorded under orbit-best-guess-v1, which orbit-best-guess-v2 supersedes/);
  assert.equal(r.daysLeft, null);
});

test('freezeStateSummary reports project-relevant active freezes, >24h long-blocks, and unreadable store', (t) => {
  const f = scratch(t);
  assert.deepEqual(freezeStateSummary(f.main, { env: f.env, now: NOW }), { active: 0, longBlocks: [], errors: [] });

  const fdir = join(f.home, '.config', 'orbit');
  mkdirSync(fdir, { recursive: true });
  writeFileSync(join(fdir, 'freezes.json'), JSON.stringify({
    version: 1,
    records: [
      {
        id: 'fz-long', scope: 'pull', owner: 'operator', reason: 'investigating', project: f.main,
        created_at: '2026-11-28T00:00:00Z', expires_at: '2026-12-05T00:00:00Z', holder_bound: false, holder: null,
      },
      {
        id: 'fz-other', scope: 'pull', owner: 'operator', reason: 'other repo', project: join(f.base, 'other'),
        created_at: '2026-11-28T00:00:00Z', expires_at: '2026-12-05T00:00:00Z', holder_bound: false, holder: null,
      },
    ],
  }));
  const res = freezeStateSummary(f.main, { env: f.env, now: NOW });
  assert.equal(res.active, 1);
  assert.equal(res.longBlocks.length, 1);
  assert.equal(res.longBlocks[0].id, 'fz-long');
  assert.equal(res.longBlocks[0].ageHours, 48);

  writeFileSync(join(fdir, 'freezes.json'), '{broken');
  const bad = freezeStateSummary(f.main, { env: f.env, now: NOW });
  assert.equal(bad.errors.length, 1);
});

test('headlessStateSummary classifies running, silent (>20m), recent crashed, and ignores exited or old crashed runs', (t) => {
  const f = scratch(t);
  const ddir = join(f.main, '.orbit', 'dispatch');
  const mkRun = (name, run, { exited = false, mtimeMs = NOW } = {}) => {
    const dir = join(ddir, name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'run.json'), JSON.stringify(run));
    if (exited) writeFileSync(join(dir, 'exit.json'), JSON.stringify({ code: 0 }));
    const sec = mtimeMs / 1000;
    utimesSync(join(dir, 'run.json'), sec, sec);
    return dir;
  };
  const liveDir = mkRun('run-live', { id: 'run-live', task: 'T-1', provider: 'antigravity', pid: 101, started: '2026-11-29T23:55:00Z', worktree: '/wt/t1' }, { mtimeMs: NOW - 60_000 });
  const silentDir = mkRun('run-silent', { id: 'run-silent', task: 'T-2', provider: 'mirror', pid: 102, started: '2026-11-29T23:00:00Z', worktree: '/wt/t2' }, { mtimeMs: NOW - 35 * 60_000 });
  mkRun('run-crashed', { id: 'run-crashed', task: 'T-3', provider: 'codex', pid: 103, started: '2026-11-29T22:00:00Z', worktree: '/wt/t3' });
  mkRun('run-old-crash', { id: 'run-old-crash', task: 'T-4', provider: 'codex', pid: 104, started: '2026-11-01T00:00:00Z' });
  mkRun('run-exited', { id: 'run-exited', task: 'T-5', provider: 'claude', pid: 105, started: '2026-11-29T23:00:00Z' }, { exited: true });

  const probe = (pid) => (pid === 101 ? `node dispatch_headless.mjs monitor ${liveDir}`
    : pid === 102 ? `node dispatch_headless.mjs monitor ${silentDir}` : null);
  const res = headlessStateSummary(f.main, { env: f.env, now: NOW, probe });
  assert.deepEqual(res.running.map((r) => r.task), ['T-1']);
  assert.deepEqual(res.silent.map((r) => [r.task, r.silentMinutes]), [['T-2', 35]]);
  assert.deepEqual(res.crashed.map((r) => r.task), ['T-3']);

  const all = collectSystemsState(f.main, { env: f.env, now: NOW, probe });
  assert.equal(all.version, 1);
  assert.equal(all.capturedAt, NOW);
  assert.equal(all.headless.silent.length, 1);
});
