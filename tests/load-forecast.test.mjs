import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { appendFileSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { constants, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { appendSample, attributeSample, forecastLoad, forecastLine, forecastText, pruneDue, pruneHistory, processClass, readForecast, readRecent, writeForecast, forecastFile, FORECAST_MAX_AGE_MS, readHistory, readProcessLoads, PRUNE_SLACK_MS, RETENTION_MS } from '../ops/load_forecast.mjs';
import { readLoadState } from '../ops/load_state.mjs';
import { main, loadPane } from '../ops/load.mjs';
import { withLock, writeAtomic } from '../plugin/lib/state.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = resolve(import.meta.dirname, '..'), GB = 1024 ** 3, at = Date.parse('2026-10-08T10:00:00Z');
const machine = (extra = {}) => ({ at, memory: { level: 1, name: 'normal', total_bytes: 16 * GB, available_bytes: 12 * GB, available_pct: 75 },
  cpu_idle_pct: 75, cpu_cores: 8, gpu: { value: null, reason: 'no GPU reader' }, processes: { count: 30, limit: 1000 }, ...extra });
const unit = (id, kind = 'feature', extra = {}) => ({ id, kind, running: false, ...extra });
const program = (units, extra = {}) => ({ id: 'program', limit: 1, stages: [{ lanes: [{ units, blocked: false }] }], completed: [], ...extra });
const history = (n = 5, kind = 'feature') => Array.from({ length: n }, (_, i) => ({ ...machine({ at: at - 10000 + i }), attribution: 'process-tree',
  units: [unit(`past-${kind}-${i}`, kind, { load: { memory_bytes: (i + 1) * GB, cpu_cores: i + 1 } })] }));
const completed = (kind = 'feature', duration_min = 20) => [unit(`done-${kind}`, kind, { duration_min })];
const forecast = (h, p, opts = {}) => forecastLoad(h, p, { at, ...opts });

function fixture(t) {
  const base = mkdtempSync(join(tmpdir(), 'load-forecast-')); t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), root = join(base, 'repo'); mkdirSync(home); mkdirSync(root);
  const env = { ...Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !/^(CHAIN_|CLAUDE_|GH_|GITHUB_)/.test(k))),
    HOME: home, XDG_CONFIG_HOME: join(home, '.config'), CHAIN_REPO_ROOT: root };
  assert.equal(spawnExited('git', ['init', '-q', '-b', 'main', root], { env }).status, 0); hermeticGit(root);
  adoptFixture(root, { adapter: false });
  const file = join(home, '.cache/orbit/load-history.jsonl');
  const task = (id, kind) => writeFileSync(join(root, 'docs/backlog', `${id.toLowerCase()}.md`), `---\nid: ${id}\nkind: ${kind}\n---\n`);
  task('NF-AAAAAAAAAAAA', 'feature'); task('RS-BBBBBBBBBBBB', 'research');
  const plan = { units: [{ id: 'first', scope: { tasks: ['NF-AAAAAAAAAAAA'] } }, { id: 'second', scope: { tasks: ['RS-BBBBBBBBBBBB'] } }],
    limits: { unit_cap: 2, ack_timeout_minutes: 10 } };
  const event = (event, extra = {}, min = 0) => ({ event, ts: new Date(at + min * 60000).toISOString(), session_id: 'agent', ...extra });
  const run = (id, entries, extra = {}) => {
    const dir = join(root, '.orbit/chain', id); mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'run.json'), JSON.stringify({ first_unit: 1, plan_snapshot: plan, supervisor_pid: process.pid,
      supervisor_session_id: 'agent', supervisor_started_at: new Date().toISOString(), ...extra }));
    writeFileSync(join(dir, 'log.jsonl'), entries.map(e => JSON.stringify(e)).join('\n') + '\n');
    return dir;
  };
  const state = (extra = {}) => readLoadState({ root, home, env, at, isAlive: pid => pid === 42 || pid === process.pid, ...extra });
  const cli = args => spawnExited(join(ROOT, 'bin/orbit'), ['load', ...args], { cwd: root, env, encoding: 'utf8' });
  return { base, home, root, file, env, plan, event, run, state, cli };
}
const treeDigest = dir => readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).map(e => [e.name,
  e.isDirectory() ? treeDigest(join(dir, e.name)) : readFileSync(join(dir, e.name), 'base64')]);

test('history appends each poll/check, keeps null reasons and running unit IDs, prunes at fourteen days', async t => {
  const f = fixture(t), { event: e } = f;
  f.run('live', [e('supervisor-start'), e('agent-launched', { pid: 42, unit: 1 }), e('unit-start', { unit: 1 })]);
  const local = f.state();
  assert.equal(local.units.length, 1); assert.match(local.units[0].id, /\/live\/1$/); assert.equal(local.units[0].kind, 'feature');
  appendSample(machine({ at: at - RETENTION_MS - 1 }), { file: f.file });
  appendSample(machine({ at: at - RETENTION_MS }), { file: f.file });
  const before = treeDigest(f.root), errors = [];
  for (const args of [['--pane'], ['check', '--json']]) assert.equal(await main(args, {
    state: () => local, read: async () => machine(), now: () => at,
    processLoads: () => [{ pid: 42, ppid: 1, cpu_cores: 1, memory_bytes: GB }],
    record: sample => appendSample(sample, { file: f.file }), out: () => {}, err: s => errors.push(s),
  }), 0);
  const rows = readHistory({ file: f.file, at });
  assert.equal(rows.length, 3); assert.equal(rows[0].at, at - RETENTION_MS);
  assert.deepEqual(rows[1].units[0].load, { memory_bytes: GB, cpu_cores: 1, processes: 1 });
  assert.deepEqual(rows[2].gpu, { value: null, reason: 'no GPU reader' });
  assert.deepEqual(rows[2].units, [], 'check mode skips readLoadState()');
  assert.deepEqual(errors, []); assert.deepEqual(treeDigest(f.root), before);
});

test('concurrent appenders do not lose samples', async t => {
  const f = fixture(t);
  const children = Array.from({ length: 4 }, (_, i) => spawn(process.execPath, ['--input-type=module', '-e',
    'import {appendSample} from "./ops/load_forecast.mjs"; appendSample({at: Number(process.argv[2]), units: []}, {file: process.argv[1]});', f.file, String(at + i)],
  { cwd: ROOT, env: f.env, stdio: 'pipe' }));
  const result = await Promise.all(children.map(p => once(p, 'exit')));
  assert.ok(result.every(([code]) => code === 0));
  // Append order need not match sample timestamps: pruning must preserve the newer writer's sample too.
  assert.equal(readFileSync(f.file, 'utf8').trim().split('\n').length, 4);
});

test('process attribution sums descendants once, leaves unrelated CPU untracked, preserves missing trees', () => {
  const procs = [{ pid: 10, ppid: 1, cpu_cores: 1, memory_bytes: GB }, { pid: 11, ppid: 10, cpu_cores: 2, memory_bytes: GB },
    { pid: 12, ppid: 11, cpu_cores: 3, memory_bytes: GB }, { pid: 99, ppid: 1, cpu_cores: 8, memory_bytes: GB }];
  const s = attributeSample(machine(), [unit('a', 'feature', { pid: 10 }), unit('b', 'research', { pid: 12 }), unit('c', 'feature', { pid: 40 })], procs);
  assert.deepEqual(s.units[0].load, { memory_bytes: 2 * GB, cpu_cores: 3, processes: 2 });
  assert.deepEqual(s.units[1].load, { memory_bytes: GB, cpu_cores: 3, processes: 1 });
  assert.deepEqual(s.untracked, { memory_bytes: GB, cpu_cores: 8, processes: 1 });
  assert.equal(s.units[2].load.value, null);
  const unread = attributeSample(machine(), [unit('a', 'feature', { pid: 10 })], { value: null, reason: 'ps denied' });
  assert.equal(unread.units[0].load.reason, 'ps denied');
});

test('process reader parses macOS/Linux ps units and failures without retaining command text', () => {
  const calls = [];
  const ps = [' 42 1 250.0 1024 node /opt/orbit/ops/load.mjs --pane', ' 43 1 10.0 2048 node /proj/node_modules/.bin/jest --watchman=false',
    ' 44 1 5.0 1024 /usr/local/bin/claude --bg secret-prompt-text', ' 45 1 1.0 1024 node --import ./x.mjs --test tests/a.test.mjs', ' 46 1 0.0 1024'].join('\n');
  const rows = readProcessLoads({ uid: 123, root: '/opt/orbit', sh: (cmd, args) => { calls.push([cmd, args]); return { code: 0, stdout: `${ps}\n`, stderr: '' }; } });
  assert.deepEqual(rows[0], { pid: 42, ppid: 1, cpu_cores: 2.5, memory_bytes: 1048576, class: 'orbit' });
  assert.deepEqual(rows.map(r => r.class), ['orbit', 'tests', 'agents', 'tests', 'other']);
  assert.doesNotMatch(JSON.stringify(rows), /secret-prompt-text|jest|load\.mjs/, 'a class is kept, the command line is not');
  assert.deepEqual(calls, [['ps', ['-U', '123', '-o', 'pid=,ppid=,pcpu=,rss=,args=']]]);
  for (const [args, kind] of [['/x/bin/codex app-server', 'agents'], ['node /x/typescript/bin/tsc --noEmit', 'tests'], ['zsh -c claude-like', 'other'], ['node /elsewhere/ops/load.mjs', 'other'], [undefined, 'other']]) {
    assert.equal(processClass(args, '/opt/orbit'), kind, String(args));
  }
  // Untracked load is also summed by class; a unit's own tree stays the unit's.
  const classed = attributeSample(machine(), [unit('a', 'feature', { pid: 43 })], rows);
  assert.deepEqual(classed.classes, { orbit: { memory_bytes: 1048576, cpu_cores: 2.5, processes: 1 }, agents: { memory_bytes: 1048576, cpu_cores: 0.05, processes: 1 },
    tests: { memory_bytes: 1048576, cpu_cores: 0.01, processes: 1 }, other: { memory_bytes: 1048576, cpu_cores: 0, processes: 1 } });
  assert.equal(attributeSample(machine(), [], [{ pid: 1, ppid: 0, cpu_cores: 1, memory_bytes: 1 }]).classes, undefined, 'a reader that names no class adds no field');
  for (const result of [{ code: 1, stdout: '', stderr: 'denied' }, { code: 0, stdout: 'bad', stderr: '' }]) {
    assert.equal(readProcessLoads({ sh: () => result }).value, null);
  }
});

test('running-only forecast uses medians of distinct units, not a poll-weighted median or machine totals', () => {
  const h = history(); h.push(...Array.from({ length: 100 }, () => h[0]));
  const f = forecast(h, [program([unit('running', 'feature', { running: true, started_at: at })])]);
  assert.equal(f.kinds.feature.count, 5); assert.equal(f.kinds.feature.memory_bytes, 3 * GB);
  assert.equal(f.kinds.feature.cpu_cores, 3);
  assert.equal(f.slots.length, 4); assert.ok(f.slots.every(s => s.memory_bytes === 3 * GB && s.cpu_cores === 3));
  assert.equal(f.timing_unknown.length, 1);
});

test('queues enter the horizon in order using completed durations; slots measure concurrent peaks', () => {
  const h = [...history(), ...history(5, 'research')];
  const p = program([unit('running', 'feature', { running: true, started_at: at - 5 * 60000 }), unit('next', 'research'), unit('last')],
    { completed: [...completed(), ...completed('research', 30)] });
  const f = forecast(h, [p]);
  assert.deepEqual(f.slots.map(s => s.units), [['running'], ['next'], ['next'], ['last']]);
  assert.ok(f.slots.every(s => s.cpu_cores === 3));
  const mid = forecast(h, [program([unit('a'), unit('b')], { completed: completed('feature', 10) })], { horizonMin: 15 });
  assert.deepEqual(mid.slots[0].units, ['a', 'b']); assert.equal(mid.slots[0].cpu_cores, 3, 'serial units never count twice');
});

test('parallel lanes add loads, respect lane limit and stage barriers; held dispatches stay out', () => {
  const p = program([], { limit: 2, completed: completed('feature', 15), stages: [
    { lanes: [{ units: [unit('a')] }, { units: [unit('b')] }, { units: [unit('c')] }] },
    { lanes: [{ units: [unit('d')] }] },
  ] });
  const f = forecast(history(), [p]);
  assert.deepEqual(f.slots.map(s => s.units), [['a', 'b'], ['c'], ['d'], []]);
  assert.equal(f.slots[0].cpu_cores, 6);
  const held = forecast(history(), [program([unit('a', 'feature', { running: true, started_at: at }), unit('b')],
    { stages: [{ lanes: [{ units: [unit('a', 'feature', { running: true, started_at: at }), unit('b')], blocked: true }] }] })]);
  assert.deepEqual(held.slots[0].units, ['a']);
});

test('insufficient kind counts units, unknown readings do not train, and empty history invents nothing', () => {
  const h = history(4); h.push({ ...machine(), attribution: 'process-tree', units: [unit('missing', 'feature', { load: { value: null, reason: 'ps failed' } })] });
  const f = forecast(h, [program([unit('next')])]);
  assert.deepEqual(f.insufficient, [{ kind: 'feature', count: 4 }]);
  assert.equal(f.slots[0].memory_bytes, null); assert.equal(f.slots[0].incomplete, true);
  assert.equal(forecast(h, [], { minSamples: 4 }).kinds.feature.status, 'ok');
  const empty = forecast([], [program([unit('next', 'research')])]);
  assert.equal(empty.kinds.research.count, 0); assert.equal(empty.kinds.research.cpu_cores, null);
  assert.equal(empty.baseline_reason, 'no machine samples');
  assert.deepEqual(forecast([], []).insufficient, []);
});

test('thresholds use background plus projected trees once; CPU overrides, Linux memory and macOS exhaustion', () => {
  const latest = { ...machine({ cpu_idle_pct: 25, memory: { level: 1, total_bytes: 16 * GB, available_bytes: 4 * GB } }),
    attribution: 'process-tree', units: [unit('live', 'feature', { load: { memory_bytes: 3 * GB, cpu_cores: 3 } })] };
  const h = [...history(), latest], p = program([unit('live', 'feature', { running: true, started_at: at })]);
  const f = forecast(h, [p]); assert.equal(f.slots[0].cpu_idle_pct, 25); assert.equal(f.slots[0].memory_available_bytes, 4 * GB);
  assert.deepEqual(f.slots[0].crosses, []);
  const parallel = forecast(h, [p, program([unit('queued')])]);
  assert.deepEqual(parallel.slots[0].crosses, ['memory', 'cpu']);
  assert.match(forecastText(parallel), /PRESSURE memory, cpu/);
  assert.deepEqual(forecast(h, [p], { thresholds: { cpuIdleWarnPct: 30 } }).slots[0].crosses, ['cpu']);
  const mac = { ...machine({ memory: { level: 1, reclaimable_pages: GB / 16384, page_size: 16384 } }), attribution: 'process-tree', units: [] };
  assert.ok(forecast([...history(), mac], [p]).slots[0].crosses.includes('memory'));
  assert.equal(forecast(h, [p], { at: at + 16 * 60000 }).baseline_at, null);
});

test('read state tracks current session unit, excludes ended/dead agents, reads archived kinds and learns durations', t => {
  const f = fixture(t), e = f.event;
  f.run('live', [e('supervisor-start'), e('agent-launched', { pid: 42, unit: 1 }, -30), e('unit-start', { unit: 1 }, -30),
    e('unit-end', { unit: 1 }, -10), e('unit-start', { unit: 2 }, -10)]);
  f.run('ended', [e('agent-launched', { pid: 42, unit: 1 }), e('unit-end', { unit: 1 })]);
  f.run('dead', [e('agent-launched', { pid: 88, unit: 1 })]);
  const state = f.state();
  assert.equal(state.units.length, 1); assert.equal(state.units[0].unit, 2); assert.equal(state.units[0].kind, 'research');
  assert.equal(state.programs[0].completed[0].duration_min, 20);
  assert.equal(state.programs.flatMap(p => p.stages.flatMap(s => s.lanes.flatMap(l => l.units))).length, 1);
});

test('program snapshots supply unstarted lanes, completed stages are excluded, expired HOLD is never removed', t => {
  const f = fixture(t), dir = join(f.root, '.orbit/programs/fixture'); mkdirSync(dir, { recursive: true });
  const lane = { plan: 'plans/example.md', plan_snapshot: f.plan };
  writeFileSync(join(dir, 'program.json'), JSON.stringify({ snapshot: { limits: { lanes: 2 }, stages: [
    { id: 'past', lanes: [lane] }, { id: 'next', lanes: [lane] },
  ] } }));
  writeFileSync(join(dir, 'authorisation.md'), 'approved');
  writeFileSync(join(dir, 'log.jsonl'), JSON.stringify(f.event('stage-end', { stage: 'past', clean: true })) + '\n');
  mkdirSync(join(f.root, '.orbit/chain'), { recursive: true });
  writeFileSync(join(f.root, '.orbit/chain/HOLD'), JSON.stringify({ until: new Date(at - 1000).toISOString() }));
  const before = treeDigest(f.root), state = f.state();
  assert.deepEqual(state.errors, []); assert.equal(state.programs[0].stages.length, 1);
  assert.equal(state.programs[0].stages[0].lanes[0].units[0].kind, 'feature');
  assert.equal(state.programs[0].stages[0].lanes[0].blocked, false);
  assert.deepEqual(treeDigest(f.root), before);
});

test('forecast CLI is read-only, including absent cache and expired holds; text, JSON, help and usage exits', t => {
  const f = fixture(t);
  f.run('live', [f.event('supervisor-start')]);
  const before = treeDigest(f.base);
  let r = f.cli(['forecast', '--horizon', '30', '--json']); assert.equal(r.status, 0, r.stderr);
  const j = JSON.parse(r.stdout); assert.equal(j.slots.length, 2); assert.equal(j.kinds.feature.status, 'insufficient');
  r = f.cli(['forecast']); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /no pressure forecast.*insufficient: feature \(0\/5\)/);
  assert.match(f.cli(['--help']).stdout, /orbit load forecast/);
  for (const args of [['--horizon'], ['--horizon', '0'], ['--horizon', '-1'], ['--horizon', '1.5'], ['--horizon', 'Infinity'],
    ['--horizon', '10081'], ['--json', '--json'], ['--horizon', '5', '--horizon', '10'], ['--mem-gb', '1'], ['wat']]) {
    assert.equal(f.cli(['forecast', ...args]).status, 2, args.join(' '));
  }
  assert.deepEqual(treeDigest(f.base), before); assert.equal(existsSync(f.file), false);
});

test('pane names the first pressure slot and insufficient kinds; history failure remains advisory', async () => {
  const p = program([unit('next')]), h = history();
  h.push({ ...machine({ cpu_idle_pct: 0 }), attribution: 'process-tree', units: [] });
  const f = forecast(h, [p]);
  assert.match(forecastLine(f), /^Forecast: \+0–15 min cpu pressure/);
  assert.match(loadPane(machine(), undefined, { forecast: f, width: 140 }), /Forecast: \+0–15 min cpu pressure/);
  let out = '', err = '';
  const code = await main(['check', '--json'], { state: () => ({ programs: [], units: [], errors: [] }), read: async () => machine(),
    processLoads: () => [], record: () => { throw new Error('disk full'); }, out: s => { out += s; }, err: s => { err += s; } });
  assert.equal(code, 0); assert.equal(JSON.parse(out).verdict, 'fit'); assert.match(err, /disk full/);
});

test('registered projects are deduplicated and their local units and archived kinds share machine history', t => {
  const f = fixture(t), second = join(f.base, 'second'); mkdirSync(second);
  assert.equal(spawnExited('git', ['init', '-q', '-b', 'main', second], { env: f.env }).status, 0); hermeticGit(second);
  adoptFixture(second, { adapter: false });
  mkdirSync(join(second, 'docs/backlog/archive'));
  writeFileSync(join(second, 'docs/backlog/archive/nf-aaaaaaaaaaaa.md'), '---\nid: NF-AAAAAAAAAAAA\nkind: bugfix\n---\n');
  const runDir = join(second, '.orbit/chain/live'); mkdirSync(runDir, { recursive: true });
  writeFileSync(join(runDir, 'run.json'), JSON.stringify({ first_unit: 1, plan_snapshot: f.plan }));
  writeFileSync(join(runDir, 'log.jsonl'), [f.event('supervisor-start'), f.event('agent-launched', { pid: 42, unit: 1 })].map(JSON.stringify).join('\n') + '\n');
  f.run('live', [f.event('supervisor-start'), f.event('agent-launched', { pid: 42, unit: 1 })]);
  mkdirSync(join(f.home, '.config/orbit'), { recursive: true });
  writeFileSync(join(f.home, '.config/orbit/projects'), `${f.root}\n${second}\n${second}\n`);
  const before = treeDigest(f.base), state = f.state();
  assert.equal(state.units.length, 2); assert.equal(new Set(state.units.map(u => u.id)).size, 2);
  assert.deepEqual(state.units.map(u => u.kind).sort(), ['bugfix', 'feature']);
  assert.deepEqual(treeDigest(f.base), before);
});

test('CLI forecasts threshold pressure from existing history and leaves every cache/state file untouched', t => {
  const f = fixture(t), now = Date.now();
  f.run('live', [f.event('supervisor-start')]);
  const h = history().map(s => ({ ...s, at: now - 2000 }));
  h.push({ ...machine({ at: now - 1000, cpu_idle_pct: 0 }), attribution: 'process-tree', units: [] });
  mkdirSync(join(f.home, '.cache/orbit'), { recursive: true });
  writeFileSync(f.file, h.map(JSON.stringify).join('\n') + '\n');
  writeFileSync(join(f.root, '.orbit/chain/HOLD'), JSON.stringify({ until: new Date(now - 5000).toISOString() }));
  const before = treeDigest(f.base), r = f.cli(['forecast', '--horizon', '16', '--json']);
  assert.equal(r.status, 0, r.stderr); const result = JSON.parse(r.stdout);
  assert.deepEqual(result.slots.map(s => [s.from_min, s.to_min]), [[0, 15], [15, 16]]);
  assert.ok(result.slots[0].crosses.includes('cpu')); assert.equal(result.kinds.feature.count, 5);
  assert.match(f.cli(['forecast']).stdout, /PRESSURE cpu/);
  assert.deepEqual(treeDigest(f.base), before);
});

test('a member run is forecast once alongside its queued units; program holds keep the running tree', t => {
  const f = fixture(t), dir = join(f.root, '.orbit/programs/fixture'); mkdirSync(dir, { recursive: true });
  const e = f.event, lane = { plan: 'plans/member.md', plan_snapshot: f.plan };
  const runDir = f.run('member', [e('supervisor-start'), e('agent-launched', { pid: 42, unit: 1 })], { program: 'fixture', plan: lane.plan });
  writeFileSync(join(dir, 'program.json'), JSON.stringify({ snapshot: { limits: { lanes: 1 }, stages: [{ id: 'stage', lanes: [lane] }] } }));
  writeFileSync(join(dir, 'authorisation.md'), 'approved');
  const started = e('run-started', { run_id: 'member', stage: 'stage', lane: 0, supervisor_pid: 42 });
  writeFileSync(join(dir, 'log.jsonl'), JSON.stringify(started) + '\n');
  let state = f.state(); assert.deepEqual(state.errors, []); assert.equal(state.programs.length, 1);
  let units = state.programs[0].stages[0].lanes[0].units;
  assert.equal(units.length, 2); assert.equal(units[0].running, true); assert.equal(units[1].running, false);
  writeFileSync(join(runDir, 'STOP'), '');
  state = f.state(); const fcast = forecast(history(), state.programs);
  assert.equal(fcast.slots[0].units.length, 1); assert.match(fcast.slots[0].units[0], /\/member\/1$/);
});

test('CPU forecast preserves overload beyond zero idle when a tracked unit finishes', () => {
  const h = [...history(), { ...machine({ cpu_idle_pct: 0, cpu_load1: 12 }), attribution: 'process-tree',
    units: [unit('live', 'feature', { load: { memory_bytes: 3 * GB, cpu_cores: 3 } })] }];
  const f = forecast(h, [program([unit('live', 'feature', { running: true, started_at: at })], { completed: completed('feature', 15) })]);
  assert.equal(f.slots[1].units.length, 0); assert.equal(f.slots[1].cpu_idle_pct, 0);
  assert.deepEqual(f.slots[1].crosses, ['cpu'], '12 busy cores minus the tracked 3 still exceeds an 8-core machine');
});

test('a failed process-tree reader still records the machine sample with its null reason', async () => {
  let sample;
  await main(['--pane'], { state: () => ({ programs: [], units: [unit('live', 'feature', { pid: 42 })], errors: [] }),
    read: async () => machine(), processLoads: () => { throw new Error('unavailable'); },
    record: s => { sample = s; return [s]; }, out: () => {} });
  assert.deepEqual(sample.gpu, machine().gpu);
  assert.deepEqual(sample.units[0].load, { value: null, reason: 'process trees: unavailable' });
});

test('a dead supervisor cannot forecast new dispatches, but a live worker still contributes load', t => {
  const f = fixture(t), e = f.event;
  f.run('dead-supervisor', [e('supervisor-start'), e('agent-launched', { pid: 42, unit: 1 })], { supervisor_pid: 88 });
  const state = f.state(), fcast = forecast(history(), state.programs);
  assert.equal(state.units.length, 1);
  assert.deepEqual(fcast.slots[0].units, [state.units[0].id]);
  assert.equal(state.programs[0].stages[0].lanes[0].blocked, true);
});

test('a corrupt member program never hides its still-running worker', t => {
  const f = fixture(t), e = f.event, dir = join(f.root, '.orbit/programs/broken'); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'program.json'), '{unfinished');
  f.run('member', [e('supervisor-start'), e('agent-launched', { pid: 42, unit: 1 })], { program: 'broken' });
  const state = f.state();
  assert.equal(state.units.length, 1); assert.equal(state.errors.length, 1);
  assert.deepEqual(forecast(history(), state.programs).slots[0].units, [state.units[0].id]);
});

// T-MVG3L1VVIZOK: a failed append is reported beside the capacity verdict, and a busy lock is never stolen.
const check = async (record, extra = {}) => {
  let out = '', err = '';
  const code = await main(['check', '--json'], { state: () => ({ programs: [], units: [], errors: [] }), read: async () => machine(),
    now: () => at, processLoads: () => [], maintenance: () => null, fseventsd: () => null, record, out: s => { out += s; }, err: s => { err += s; }, ...extra });
  return { code, json: JSON.parse(out), err };
};

test('R1: check --json reports a failed history recording and keeps the fit verdict', async () => {
  const r = await check(() => { throw new Error('injected record failure'); });
  assert.equal(r.code, 0); assert.equal(r.json.verdict, 'fit');
  assert.deepEqual(r.json.history, { status: 'failed', error: 'injected record failure' });
  assert.equal(r.err, 'load history: injected record failure\n');
});

test('R2: a busy scratch history lock fails the recording, is not stolen, and the fit still holds', async t => {
  const f = fixture(t); mkdirSync(`${f.file}.lock`, { recursive: true });
  const r = await check(sample => appendSample(sample, { file: f.file }));
  assert.equal(r.code, 0); assert.equal(r.json.verdict, 'fit');
  assert.equal(r.json.history.status, 'failed');
  assert.match(r.json.history.error, /^state lock busy: .*load-history\.jsonl\.lock; inspect the writer before removing an abandoned lock$/);
  assert.match(r.err, /^load history: state lock busy: /);
  assert.ok(existsSync(`${f.file}.lock`), 'a possibly live writer keeps its lock');
  assert.equal(existsSync(f.file), false, 'nothing was appended');
});

test('R3: a successful scratch append reports recorded and writes the sample once', async t => {
  const f = fixture(t);
  const r = await check(sample => appendSample(sample, { file: f.file }));
  assert.equal(r.code, 0); assert.equal(r.json.verdict, 'fit'); assert.deepEqual(r.json.history, { status: 'recorded' });
  assert.equal(r.err, '');
  const lines = readFileSync(f.file, 'utf8').trim().split('\n');
  assert.equal(lines.length, 1); assert.equal(JSON.parse(lines[0]).at, at);
  assert.equal(existsSync(`${f.file}.lock`), false);
});

for (const [mode, signal] of [['check', 'SIGTERM'], ['check', 'SIGINT'], ['check', 'SIGHUP'], ['--pane', 'SIGTERM']]) test(`R4: a ${mode} writer that receives ${signal} inside the locked section releases the lock`, { timeout: 15000 }, async t => {
  const f = fixture(t), lock = `${f.file}.lock`, ready = join(f.base, 'ready'), sent = join(f.base, 'sent');
  // The writer publishes ready inside the locked section and stays there until the test has sent its signal (sent):
  // the signal lands while the lock is held, by handshake rather than inside a window.
  const child = spawn(process.execPath, ['--input-type=module', '-e', `
    import { main } from './ops/load.mjs'; import { withLock } from './plugin/lib/state.mjs'; import { existsSync, writeFileSync } from 'node:fs';
    const [lock, ready, sent, reading, mode] = process.argv.slice(1);
    process.exitCode = await main([mode], { state: () => ({ programs: [], units: [], errors: [] }), read: async () => JSON.parse(reading),
      processLoads: () => [], maintenance: () => null, fseventsd: () => null, out: () => {},
      record: () => withLock(lock, () => { writeFileSync(ready, ''); while (!existsSync(sent)) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20); return []; }) });`,
  lock, ready, sent, JSON.stringify(machine()), mode], { cwd: ROOT, env: f.env, stdio: 'pipe' });
  const exit = once(child, 'exit');
  for (let n = 0; !existsSync(ready); n++) { assert.ok(n < 500, 'writer reached the locked section'); await new Promise(r => setTimeout(r, 20)); }
  assert.ok(existsSync(lock)); child.kill(signal); writeFileSync(sent, '');
  const [code, killed] = await exit;
  assert.equal(existsSync(lock), false, 'the terminated writer left no lock');
  assert.deepEqual([code, killed], [128 + constants.signals[signal], null]);
});

test('R5: an append to a large scratch history holds the lock for less than 100 ms', t => {
  const f = fixture(t), row = JSON.stringify({ ...machine({ at: at - 1000 }), attribution: 'process-tree', units: [unit('u', 'feature', { pad: 'x'.repeat(400) })] });
  mkdirSync(join(f.home, '.cache/orbit'), { recursive: true });
  writeFileSync(f.file, `${row}\n`.repeat(50000)); // about 30 MB, all within retention: no prune is due
  const held = [];
  const lock = (path, fn, options) => withLock(path, () => { const t0 = performance.now(); try { return fn(); } finally { held.push(performance.now() - t0); } }, options);
  appendSample(machine(), { file: f.file, lock });
  assert.equal(held.length, 1, 'the append takes the history lock once');
  assert.ok(held[0] < 100, `lock held ${held[0].toFixed(1)} ms`);
  assert.equal(readFileSync(f.file, 'utf8').split('\n').length, 50002);
});

test('R6: a prune runs only a day past retention, outside the append lock, and keeps a line appended meanwhile', t => {
  const f = fixture(t), line = when => `${JSON.stringify(machine({ at: when }))}\n`;
  mkdirSync(join(f.home, '.cache/orbit'), { recursive: true });
  writeFileSync(f.file, line(at - RETENTION_MS - 1) + line(at - 1));
  const ino = statSync(f.file).ino;
  assert.equal(pruneHistory({ file: f.file, at }).length, 1, 'expired samples are never returned');
  assert.equal(statSync(f.file).ino, ino, 'not due: the file is not rewritten');
  writeFileSync(f.file, line(at - RETENTION_MS - PRUNE_SLACK_MS - 1) + line(at - 1) + '{"at": 1, "partial": ');
  // A writer appends between this prune's read and its lock: the rewrite carries its line (and the partial tail).
  const late = lock => (path, fn, o) => { appendFileSync(f.file, `true}\n${line(at)}`); return lock(path, fn, o); };
  assert.deepEqual(pruneHistory({ file: f.file, at, lock: late(withLock) }).map(s => s.at), [at - 1]);
  assert.notEqual(statSync(f.file).ino, ino);
  assert.deepEqual(readFileSync(f.file, 'utf8').trim().split('\n').map(l => JSON.parse(l).at), [at - 1, 1, at]);
  assert.equal(existsSync(`${f.file}.lock`), false);
});

test('R6: a prune that finds the file already replaced by another pruner leaves it alone', t => {
  const f = fixture(t), line = when => `${JSON.stringify(machine({ at: when }))}\n`;
  mkdirSync(join(f.home, '.cache/orbit'), { recursive: true });
  writeFileSync(f.file, line(at - RETENTION_MS - PRUNE_SLACK_MS - 1) + line(at - 1));
  const replaced = lock => (path, fn, o) => { writeAtomic(f.file, line(at - 1) + line(at)); return lock(path, fn, o); };
  pruneHistory({ file: f.file, at, lock: replaced(withLock) });
  assert.deepEqual(readFileSync(f.file, 'utf8').trim().split('\n').map(l => JSON.parse(l).at), [at - 1, at]);
});

test('a pane reads the tail of its history, adds one sample per interval, and prunes when the first line says so', t => {
  const f = fixture(t); mkdirSync(join(f.home, '.cache/orbit'), { recursive: true });
  const HOUR = 3600000, line = s => `${JSON.stringify(s)}\n`;
  // 400 samples a minute apart, the newest ten seconds before `at`, padded so a small chunk holds only a few.
  const old = Array.from({ length: 400 }, (_, i) => machine({ at: at - 10000 - (399 - i) * 60000, pad: 'x'.repeat(200) }));
  writeFileSync(f.file, old.map(line).join(''));
  const expected = old.filter(s => s.at >= at - HOUR).map(s => s.at);
  assert.deepEqual(readRecent({ file: f.file, at, spanMs: HOUR, chunk: 512 }).map(s => s.at), expected, 'the chunk doubles until it spans the hour');
  assert.deepEqual(readRecent({ file: f.file, at, spanMs: 30 * 86400000, chunk: 512 }).length, 400, 'a span longer than the file is the whole file');
  assert.equal(pruneDue({ file: f.file, at }), false);
  // The whole file is not read: a pane's append with no prune due never calls the full pass's lock a second time.
  let locks = 0; const counted = (path, fn) => { locks++; return withLock(path, fn); };
  const recent = appendSample(machine(), { file: f.file, lock: counted, recentMs: HOUR, minGapMs: 9000 });
  assert.equal(locks, 1); assert.deepEqual(recent.map(s => s.at), [...expected, at]);
  // A second menu polling in the same interval reads that sample and adds none.
  const size = statSync(f.file).size;
  assert.deepEqual(appendSample(machine({ at: at + 4000 }), { file: f.file, recentMs: HOUR, minGapMs: 9000 }).at(-1).at, at);
  assert.equal(statSync(f.file).size, size);
  // A check (no recentMs) always records, whatever was just written.
  appendSample(machine({ at: at + 5000 }), { file: f.file }); assert.ok(statSync(f.file).size > size);
  // Once the first line is a day past retention the pane's append prunes, and still returns only its hour.
  const late = at + RETENTION_MS + PRUNE_SLACK_MS;
  assert.equal(pruneDue({ file: f.file, at: late }), true);
  const after = appendSample(machine({ at: late }), { file: f.file, recentMs: HOUR, minGapMs: 9000 });
  assert.deepEqual(after.map(s => s.at), [late]);
  assert.ok(readFileSync(f.file, 'utf8').split('\n').filter(Boolean).every(l => JSON.parse(l).at >= late - RETENTION_MS));
  assert.equal(pruneDue({ file: join(f.home, 'absent.jsonl'), at }), false);
  assert.deepEqual(readRecent({ file: join(f.home, 'absent.jsonl'), at, spanMs: HOUR }), []);
});

test('the pane forecasts from the whole history once, then shows the kept forecast with its age; a check never reads it', async t => {
  const f = fixture(t); mkdirSync(join(f.home, '.cache/orbit'), { recursive: true });
  const kept = forecastFile(f.file); let reads = 0, now = at;
  const forecasts = { read: o => readForecast({ ...o, file: kept }), write: (made, o) => writeForecast(made, { ...o, file: kept }) };
  const pane = async (args = ['--pane']) => {
    let text = '';
    assert.equal(await main(args, { state: () => ({ programs: [], units: [], errors: [] }), read: async () => machine({ at: now }), now: () => now,
      processLoads: () => [], record: (sample, o) => appendSample(sample, { ...o, file: f.file }), forecasts,
      history: o => { reads++; return readHistory({ ...o, file: f.file }); }, out: s => { text += s; }, err: s => { text += s; },
      maintenance: () => null, fseventsd: () => null }), 0);
    return text;
  };
  const first = await pane(); assert.equal(reads, 1); assert.match(first, /Forecast: /); assert.doesNotMatch(first, /as of/);
  assert.equal(JSON.parse(readFileSync(kept, 'utf8')).at, at);
  now = at + 120000; const second = await pane();
  assert.equal(reads, 1, 'the kept forecast spares the whole-history read'); assert.match(second, /Forecast: .* · as of 2 min ago/);
  writeFileSync(kept, 'not json'); const check = await pane(['check']);
  assert.equal(reads, 1); assert.match(check, /LOAD check: fit/); assert.equal(readFileSync(kept, 'utf8'), 'not json', 'a check neither reads nor writes the forecast');
  now = at + FORECAST_MAX_AGE_MS + 120000; await pane(); assert.equal(reads, 2, 'an unreadable or old forecast is made again');
  assert.equal(JSON.parse(readFileSync(kept, 'utf8')).at, now);
});

test('a unit\'s kind is read from the task file its id names: open, archived, a folder down in the archive, or unknown when absent', t => {
  const f = fixture(t), { event: e } = f, backlog = join(f.root, 'docs/backlog');
  const file = (folder, id, kind, as = id) => { mkdirSync(join(backlog, folder), { recursive: true }); writeFileSync(join(backlog, folder, `${id.toLowerCase()}.md`), `---\nid: ${as}\nkind: ${kind}\n---\n`); };
  file('archive', 'BF-CCCCCCCCCCCC', 'bugfix'); file('archive/2026-10', 'DO-DDDDDDDDDDDD', 'docs'); file('', 'T-EEEEEEEEEEEE', 'hook', 'T-SOMEONEELSES');
  const units = ['NF-AAAAAAAAAAAA', 'BF-CCCCCCCCCCCC', 'DO-DDDDDDDDDDDD', 'T-EEEEEEEEEEEE', 'T-FFFFFFFFFFFF'].map((task, i) => ({ id: `u${i}`, scope: { tasks: [task] } }));
  f.run('kinds', [e('supervisor-start'), ...units.flatMap((_, i) => [e('unit-start', { unit: i + 1 }, i), e('unit-end', { unit: i + 1 }, i + 5)])],
    { plan_snapshot: { units, limits: f.plan.limits } });
  const local = f.state();
  assert.deepEqual(local.errors, []);
  const kinds = Object.fromEntries(local.programs.flatMap(p => p.completed).map(u => [u.plan_unit, u.kind]));
  assert.deepEqual(kinds, { u0: 'feature', u1: 'bugfix', u2: 'docs', u3: 'unknown', u4: 'unknown' }, 'a file whose id is another task\'s, and a missing file, name no kind');
});
