// BAU health scorecard (ops/health_scorecard.mjs): pure deterministic rollup, atomic writers, UTC-daily history
// deduplication, threshold evaluation, and tolerance of missing/malformed local state.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import {
  computeHealthScorecard,
  readHealthScorecard,
  scorecardCurrent,
  scorecardFile,
  scorecardHistoryFile,
  stateDirOf,
  writeHealthScorecard,
} from '../ops/health_scorecard.mjs';
import { healthLine } from '../lib/status.mjs';

function makeProject(t, { withBacklog = true } = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-health-scorecard-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const home = join(dir, 'home');
  const main = join(dir, 'repo');
  mkdirSync(home, { recursive: true });
  mkdirSync(main, { recursive: true });
  const env = {
    ...withoutOrbitEnv(),
    HOME: home,
    XDG_CONFIG_HOME: join(home, '.config'),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_AUTHOR_NAME: 'Fixture',
    GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
    GIT_COMMITTER_NAME: 'Fixture',
    GIT_COMMITTER_EMAIL: 'fixture@example.invalid',
  };
  const git = (...args) => {
    const r = spawnExited('git', ['-C', main, ...args], { env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  git('init', '-q', '-b', 'main'); hermeticGit(main, { env });
  adoptFixture(main, { backlog: withBacklog, adapter: false, chain: false, commands: {} });
  if (withBacklog) {
    mkdirSync(join(main, 'scripts'), { recursive: true });
    writeFileSync(join(main, 'scripts', 'backlog.sh'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  }
  const stateDir = stateDirOf(main, env);
  return { dir, home, main, env, stateDir };
}

function writeClosedTask(main, id, actuals, { status = 'DONE', created = '2026-11-28' } = {}) {
  const actLine = actuals ? `actuals: ${JSON.stringify(actuals)}\n` : '';
  const body = `---\nid: ${id}\ntitle: Task ${id}\ntype: T\nstatus: ${status}\nowner: agent\ncreated: ${created}\n${actLine}---\n\nDone.\n`;
  writeFileSync(join(main, 'docs', 'backlog', `${id.toLowerCase()}.md`), body);
}

const COMPLETE_ACTUALS = (n) => ({
  session: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  harness: 'claude',
  model: 'claude-opus-5-5[1m]',
  usage: { input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
  pr: 100 + n,
  ci_attempts: 1,
  outcome: 'accepted',
  cost_attribution: 'exclusive',
  cost_usd: 0.42,
});

test('computeHealthScorecard reports ok when telemetry, hygiene, drain, and Socrates meet targets', (t) => {
  const fx = makeProject(t);
  const now = Date.parse('2026-11-29T12:00:00Z');
  for (let i = 1; i <= 20; i++) writeClosedTask(fx.main, `T-HEALTH${String(i).padStart(6, '0')}`, COMPLETE_ACTUALS(i));

  const drainDir = join(fx.stateDir, 'drain', 'en-healthy00001');
  mkdirSync(drainDir, { recursive: true });
  writeFileSync(join(drainDir, 'drain.json'), JSON.stringify({ last_tick: '2026-11-28T10:00:00Z', quarantined: [] }));
  writeFileSync(join(drainDir, 'log.jsonl'), [
    JSON.stringify({ ts: '2026-11-28T10:00:00Z', event: 'escalated', task: 'T-1' }),
    JSON.stringify({ ts: '2026-11-10T10:00:00Z', event: 'escalated', task: 'T-OLD' }), // outside 7d window
  ].join('\n') + '\n');

  const socratesDir = join(fx.stateDir, 'socrates');
  mkdirSync(socratesDir, { recursive: true });
  writeFileSync(join(socratesDir, 'rev-1.json'), JSON.stringify({
    reviewer: 'codex',
    plan_author: 'claude',
    dispositions: [{ id: 'F1', disposition: 'accepted', targets: ['ops/a.mjs'] }],
    changed_files: ['ops/a.mjs'],
  }));

  const card = computeHealthScorecard({
    main: fx.main,
    env: fx.env,
    now,
    stateDir: fx.stateDir,
    hygiene: { pruned_freezes: 2, cleaned_state: 3 },
  });
  assert.equal(card.version, 1);
  assert.equal(card.date, '2026-11-29');
  assert.equal(card.status, 'ok');
  assert.equal(card.telemetry.scanned, 20);
  assert.equal(card.telemetry.completeness_pct, 100);
  assert.equal(card.telemetry.shared_session_duplicates, 0);
  assert.equal(card.telemetry.status, 'ok');
  assert.equal(card.hygiene.pruned_freezes, 2);
  assert.equal(card.hygiene.cleaned_state, 3);
  assert.equal(card.hygiene.status, 'ok');
  assert.equal(card.drain.human_escalations, 1);
  assert.equal(card.drain.quarantined_tasks, 0);
  assert.equal(card.drain.status, 'ok');
  assert.equal(card.socrates.reviews, 1);
  assert.equal(card.socrates.mean_incorporation_ratio, 1);
  assert.equal(card.socrates.status, 'ok');

  const line = healthLine(card, { now });
  assert.match(line, /^health: ok · telemetry 100% · escalations 1\/7d · quarantined 0 · as of 2026-11-29$/);
});

test('computeHealthScorecard flags warn on telemetry <95%, shared-session duplicates, >=2/week escalations, and incomplete Socrates', (t) => {
  const fx = makeProject(t);
  const now = Date.parse('2026-11-29T12:00:00Z');
  for (let i = 1; i <= 18; i++) writeClosedTask(fx.main, `T-WARN00${String(i).padStart(6, '0')}`, COMPLETE_ACTUALS(i));
  // 2 incomplete tasks -> 18/20 = 90% (< 95%) + 1 shared-session duplicate
  writeClosedTask(fx.main, 'T-WARN00000019', { ...COMPLETE_ACTUALS(19), pr: null, cost_attribution: 'shared-session' });
  // A session-backed close with no PR, CI or outcome recorded (BF-MX5UB2ZXDR6G: a close with no session or run is
  // outside the denominator, so the incomplete one here is an agent's).
  writeClosedTask(fx.main, 'T-WARN00000020', { session: '00000000-0000-4000-8000-000000000020', harness: 'claude' });

  const drainDir = join(fx.stateDir, 'drain', 'en-noisy000001');
  mkdirSync(drainDir, { recursive: true });
  writeFileSync(join(drainDir, 'drain.json'), JSON.stringify({
    last_tick: '2026-11-29T09:00:00Z',
    quarantined: { 'T-Q1': { reason: 'repeated_failure', at: '2026-11-29T08:00:00Z' } },
  }));
  writeFileSync(join(drainDir, 'log.jsonl'), [
    JSON.stringify({ ts: '2026-11-28T10:00:00Z', event: 'human_escalation', task: 'T-1' }),
    JSON.stringify({ ts: '2026-11-29T06:00:00Z', event: 'escalated', task: 'T-2' }),
    JSON.stringify({ ts: '2026-11-29T07:00:00Z', event: 'tripwire_tripped', code: 'repeated_failure', task: 'T-Q1' }),
  ].join('\n') + '\n');

  const socratesDir = join(fx.stateDir, 'socrates');
  mkdirSync(socratesDir, { recursive: true });
  writeFileSync(join(socratesDir, 'rev-2.json'), JSON.stringify({
    dispositions: [
      { id: 'F1', disposition: 'accepted', targets: ['ops/a.mjs'] },
      { id: 'F2', disposition: 'accepted', targets: ['ops/b.mjs'] },
    ],
    changed_files: ['ops/a.mjs'],
  }));

  const card = computeHealthScorecard({ main: fx.main, env: fx.env, now, stateDir: fx.stateDir });
  assert.equal(card.status, 'warn');
  assert.equal(card.telemetry.completeness_pct, 90);
  assert.equal(card.telemetry.shared_session_duplicates, 1);
  assert.equal(card.telemetry.status, 'warn');
  assert.equal(card.drain.human_escalations, 2);
  assert.equal(card.drain.tripwire_fires, 1);
  assert.equal(card.drain.quarantined_tasks, 1);
  assert.equal(card.drain.status, 'warn');
  assert.equal(card.socrates.mean_incorporation_ratio, 0.5);
  assert.equal(card.socrates.status, 'warn');

  const staleLine = healthLine(card, { now: now + 4 * 86_400_000 });
  assert.match(staleLine, /^health: warn · telemetry 90% \(1 dup\) · escalations 2\/7d · quarantined 1 · as of 2026-11-29 \(stale\)$/);
});

test('writeHealthScorecard writes atomically and appends at most one JSONL line per UTC day; readHealthScorecard handles absent and corrupt files', (t) => {
  const fx = makeProject(t);
  assert.equal(readHealthScorecard(fx.stateDir), null, 'absent scorecard returns null without creating files');
  assert.equal(existsSync(join(fx.stateDir, 'health')), false);

  const day1 = computeHealthScorecard({ main: fx.main, env: fx.env, now: Date.parse('2026-11-29T08:00:00Z'), stateDir: fx.stateDir });
  const first = writeHealthScorecard(fx.stateDir, day1);
  assert.equal(first.written, true);
  assert.equal(first.history_appended, true);

  // Same UTC day: scorecard.json refreshes, history does not duplicate
  const day1Later = computeHealthScorecard({ main: fx.main, env: fx.env, now: Date.parse('2026-11-29T20:00:00Z'), stateDir: fx.stateDir });
  const second = writeHealthScorecard(fx.stateDir, day1Later);
  assert.equal(second.history_appended, false);

  // Next UTC day: appends a second line
  const day2 = computeHealthScorecard({ main: fx.main, env: fx.env, now: Date.parse('2026-11-30T01:00:00Z'), stateDir: fx.stateDir });
  const third = writeHealthScorecard(fx.stateDir, day2);
  assert.equal(third.history_appended, true);

  const lines = readFileSync(scorecardHistoryFile(fx.stateDir), 'utf8').trim().split('\n');
  assert.equal(lines.length, 2);
  assert.deepEqual(lines.map((l) => JSON.parse(l).date), ['2026-11-29', '2026-11-30']);
  assert.equal(readHealthScorecard(fx.stateDir).date, '2026-11-30');

  // Corrupt scorecard.json returns { unavailable } without throwing
  writeFileSync(scorecardFile(fx.stateDir), '{corrupt json');
  const bad = readHealthScorecard(fx.stateDir);
  assert.ok(typeof bad.unavailable === 'string' && bad.unavailable.length > 0);
  assert.match(healthLine(bad), /^health: unavailable \(/);
});

test('computeHealthScorecard tolerates missing backlog and corrupt drain/socrates/freeze files without throwing', (t) => {
  const fx = makeProject(t, { withBacklog: false });
  const drainDir = join(fx.stateDir, 'drain', 'en-corrupt00001');
  mkdirSync(drainDir, { recursive: true });
  writeFileSync(join(drainDir, 'drain.json'), '{not json');
  writeFileSync(join(drainDir, 'log.jsonl'), 'not json\n{"event":"escalated","ts":"2026-11-29T05:00:00Z"}\n');
  const socratesDir = join(fx.stateDir, 'socrates');
  mkdirSync(socratesDir, { recursive: true });
  writeFileSync(join(socratesDir, 'broken.json'), '{broken');
  mkdirSync(join(fx.home, '.config', 'orbit'), { recursive: true });
  writeFileSync(join(fx.home, '.config', 'orbit', 'freezes.json'), '{broken');

  const card = computeHealthScorecard({ main: fx.main, env: fx.env, now: Date.parse('2026-11-29T12:00:00Z'), stateDir: fx.stateDir });
  assert.equal(card.telemetry.available, false);
  assert.equal(card.hygiene.freeze_errors, 1);
  assert.equal(card.hygiene.status, 'warn');
  assert.equal(card.drain.human_escalations, 1);
  assert.ok(card.drain.malformed_records >= 2);
  assert.equal(card.socrates.malformed_records, 1);
  assert.equal(card.status, 'warn');
});

test('computeHealthScorecard overlays in-memory reconciled actuals without mutating tracked backlog files', (t) => {
  const fx = makeProject(t);
  const id = 'CH-RECON0000001';
  const taskPath = join(fx.main, 'docs', 'backlog', `${id.toLowerCase()}.md`);
  writeClosedTask(fx.main, id, {
    session: '00000000-0000-4000-8000-000000000001',
    harness: 'codex',
    usage: { input_tokens: 100, output_tokens: 50, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
  });
  const beforeDisk = readFileSync(taskPath, 'utf8');

  const withoutOverlay = computeHealthScorecard({ main: fx.main, env: fx.env, now: Date.parse('2026-11-29T12:00:00Z'), stateDir: fx.stateDir });
  assert.equal(withoutOverlay.telemetry.completeness_pct, 0);

  const withOverlay = computeHealthScorecard({
    main: fx.main,
    env: fx.env,
    now: Date.parse('2026-11-29T12:00:00Z'),
    stateDir: fx.stateDir,
    reconciled: { tasks: [{ id, actuals: COMPLETE_ACTUALS(1) }] },
  });
  assert.equal(withOverlay.telemetry.completeness_pct, 100);
  assert.equal(withOverlay.telemetry.status, 'ok');
  assert.equal(readFileSync(taskPath, 'utf8'), beforeDisk, 'on-disk task file must remain untouched');
});

// BF-MX5UB2ZXDR6G: telemetry read 0% (<95%) because WONTFIX closes and umbrella closes no agent ran (no session or
// run in actuals) filled the 40-close denominator.
test('R6: telemetry completeness counts only agent-executed DONE closes, the newest by created then id', (t) => {
  const fx = makeProject(t);
  const now = Date.parse('2026-11-29T12:00:00Z');
  for (let i = 1; i <= 20; i++) writeClosedTask(fx.main, `T-AGENT${String(i).padStart(7, '0')}`, COMPLETE_ACTUALS(i), { created: '2026-11-20' });
  writeClosedTask(fx.main, 'T-RUNONLY00001', { run: '2026-11-20-1-tooling-0-1', unit: 1, harness: 'claude', model: 'claude-opus-5-5', pr: 7, ci_attempts: 1, outcome: 'accepted', usage: { input_tokens: 1 } }, { created: '2026-11-20' });
  for (let i = 1; i <= 30; i++) {
    writeClosedTask(fx.main, `EN-UMBR${String(i).padStart(8, '0')}`, null, { created: '2026-11-27' });
    writeClosedTask(fx.main, `T-WONT${String(i).padStart(8, '0')}`, { session: `00000000-0000-4000-9000-${String(i).padStart(12, '0')}`, harness: 'claude' },
      { status: 'WONTFIX', created: '2026-11-28' });
  }
  const card = computeHealthScorecard({ main: fx.main, env: fx.env, now, stateDir: fx.stateDir });
  assert.equal(card.telemetry.scanned, 21, 'twenty session closes and one run close; no WONTFIX, no umbrella');
  assert.equal(card.telemetry.completeness_pct, 100);
  assert.equal(card.telemetry.status, 'ok');
  // The window keeps the newest 40 by created, then id.
  for (let i = 1; i <= 40; i++) writeClosedTask(fx.main, `T-NEWER${String(i).padStart(7, '0')}`, { session: `00000000-0000-4000-a000-${String(i).padStart(12, '0')}`, harness: 'claude' }, { created: '2026-11-29' });
  const newer = computeHealthScorecard({ main: fx.main, env: fx.env, now, stateDir: fx.stateDir });
  assert.equal(newer.telemetry.scanned, 40);
  assert.equal(newer.telemetry.completeness_pct, 0, 'a real zero still reads zero');
});

test('R6: a same-day scorecard that read telemetry 0% over scanned closes is not current, so the tick recomputes it', () => {
  const card = (telemetry) => ({ version: 1, date: '2026-11-29', status: 'warn', telemetry });
  assert.equal(scorecardCurrent(card({ scanned: 40, completeness_pct: 0 }), '2026-11-29'), false);
  assert.equal(scorecardCurrent(card({ scanned: 40, completeness_pct: 97.5 }), '2026-11-29'), true);
  assert.equal(scorecardCurrent(card({ scanned: 0, completeness_pct: null }), '2026-11-29'), true);
  assert.equal(scorecardCurrent(card({ scanned: 40, completeness_pct: 97.5 }), '2026-11-30'), false, 'another day');
  assert.equal(scorecardCurrent({ unavailable: 'corrupt' }, '2026-11-29'), false);
  assert.equal(scorecardCurrent(null, '2026-11-29'), false);
});
