import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadWaitNotice, parseLoadRun, checkCapacity, checkLoad, fseventsdWarning, loadHeadroom, loadPane, loadRow, main, readLoad, readProcs, salvageKill, salvagePlan, salvageText, slotHolder } from '../ops/load.mjs';
import { readStrays, readFootprints, readStrayContainers, straysPlan } from '../ops/load_strays.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { readPs } from './helpers/probe.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { DEFAULT_THRESHOLDS as T } from '../chain/headroom.mjs';

import { setTimeout as delay } from 'node:timers/promises';
import { adoptFixture } from './helpers/ops-fixture.mjs';
import { endGroups, endPids, ownedProcesses } from './helpers/owned-processes.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const plain = s => s.replace(/\x1b\[[0-9;]*m/g, '');
const fine = () => ({ at: 1, memory: { level: 1, name: 'normal', reclaimable_pages: 524288, page_size: 16384 },
  cpu_idle_pct: 50, cpu_cores: 8, gpu: { utilization_pct: 20 }, processes: { count: 10, limit: 1000 } });
const none = () => Object.fromEntries(['memory', 'cpu_idle_pct', 'gpu', 'processes'].map(k => [k, { value: null, reason: `${k} missing` }]));
const changed = (level, name) => ({ ...fine(), memory: { ...fine().memory, level, name } });
const run = async (args, reading = fine(), extra = {}) => {
  let out = '', err = '', reads = 0;
  const code = await main(args, { strays: () => straysPlan([]), maintenance: () => null, fseventsd: () => null, state: () => ({ programs: [], units: [], errors: [] }), record: sample => [sample],
    processLoads: () => [], history: () => [], now: () => 1, read: async () => { reads++; return reading; }, thresholds: T, out: s => { out += s; }, err: s => { err += s; }, ...extra });
  return { code, out: plain(out), err, reads };
};

for (const [label, reading, level, resource, memory] of [
  ['normal', fine(), 'normal', 'memory', 'normal pressure · 8 GB reclaimable'],
  ['warn', changed(2, 'warn'), 'warn', 'memory', 'warn pressure · 8 GB reclaimable'],
  ['critical', changed(4, 'critical'), 'critical', 'memory', 'critical pressure · 8 GB reclaimable'],
  ['unknown', none(), 'unknown', 'memory', 'unknown: memory missing'],
]) test(`LOAD ${label}: pane lines and row over fixture readings`, () => {
  const isNull = label === 'unknown';
  assert.equal(plain(loadPane(reading, T, { width: 120 })), [
    `Memory: ${memory}`, `CPU: ${isNull ? 'unknown: cpu_idle_pct missing' : '50% idle'}`,
    `GPU: ${isNull ? 'unknown: gpu missing' : '20% utilisation'}`,
    `Processes: ${isNull ? 'unknown: processes missing' : '10 / 1000 per-user limit'}`,
    `Verdict: ${level} ${resource}`, '',
  ].join('\n'));
  assert.equal(plain(loadRow(reading, T)), `LOAD · ${level} ${resource}`);
});

test('LOAD shows Linux available share, ranks known pressure before unknown, and keeps reasons at narrow widths', () => {
  const r = { ...fine(), memory: { level: 1, name: 'normal', available_pct: 50, available_bytes: 8 * 1024 ** 3 } };
  assert.match(plain(loadPane(r)), /^Memory: normal pressure · 50% available\n/);
  assert.equal(plain(loadRow({ ...none(), cpu_idle_pct: 5 })), 'LOAD · warn cpu');
  assert.equal(plain(loadRow({ ...fine(), gpu: { utilization_pct: 90 } })), 'LOAD · warn gpu');
  assert.equal(plain(loadRow({ ...fine(), processes: { count: 500, limit: 1000 } })), 'LOAD · critical processes');
  assert.match(loadPane({ ...fine(), processes: { count: 12, limit: null } }), /12 \/ unlimited per-user limit/);
  const partial = { ...fine(), memory: { level: 1, name: 'normal', reclaimable_pages: null, page_size: null, reclaimable_reason: 'vm_stat failed' } };
  assert.match(loadPane(partial), /reclaimable unknown: vm_stat failed/);
  const narrow = plain(loadPane(none(), T, { width: 14 }));
  assert.ok(narrow.trimEnd().split('\n').every(s => s.length <= 14));
  assert.ok(narrow.replaceAll('\n', '').includes('unknown: cpu_idle_pct missing'));
  assert.equal(checkLoad({ ...fine(), gpu: { utilization_pct: 100 }, processes: { count: 999, limit: 1000 } }).verdict, 'fit', 'GPU and processes never refuse this per-task check');
});

test('readLoad reads only local resources; throws become null with the original reason', async () => {
  const calls = [];
  const r = await readLoad({ at: 1, cpuCount: () => 8, loadAvg: () => [0, 0, 0], readers: {
    memory: () => { calls.push('memory'); return fine().memory; }, cpu: () => { calls.push('cpu'); return 50; },
    gpu: () => { calls.push('gpu'); throw new Error('tool missing'); }, processes: () => { calls.push('processes'); return fine().processes; },
    github: () => assert.fail('no network'), claude: () => assert.fail('no account'), codex: () => assert.fail('no account'), ci: () => assert.fail('no network'),
  } });
  assert.deepEqual(calls, ['memory', 'cpu', 'gpu', 'processes']);
  assert.deepEqual(r, { ...fine(), gpu: { value: null, reason: 'gpu: tool missing' } });
});

test('check CLI: fits at capacity, refuses critical memory pressure or excess GB/idle cores, JSON includes each reason', async () => {
  for (const args of [['check'], ['check', '--mem-gb', '8', '--cpu', '4'], ['check', '--cpu', '.5'], ['check', '--mem-gb', '0']]) assert.equal((await run(args)).code, 0);
  const warnMem = await run(['check', '--json'], changed(2, 'warn'));
  assert.equal(warnMem.code, 0, 'memory pressure warn stays advisory and does not refuse');
  const warnJson = JSON.parse(warnMem.out);
  assert.equal(warnJson.verdict, 'fit');
  assert.ok(warnJson.load.warn.some(w => w.code === 'headroom-memory'), 'warning remains in load.warn');
  const critMem = await run(['check'], changed(4, 'critical'));
  assert.equal(critMem.code, 1); assert.match(critMem.out, /refuse memory: memory pressure/);
  const r = await run(['check', '--mem-gb', '8.01', '--cpu', '4.01', '--json']);
  assert.equal(r.code, 1);
  const j = JSON.parse(r.out);
  assert.deepEqual(j.reading, fine()); assert.equal(j.verdict, 'refuse');
  assert.deepEqual(j.refusals.map(r => r.resource), ['memory', 'cpu']);
  assert.match(j.refusals[0].reason, /8.01 GB requested exceeds 8 GB reclaimable/);
  const linux = { ...fine(), memory: { level: 1, name: 'normal', available_bytes: 2 * 1024 ** 3, available_pct: 25 } };
  assert.equal((await run(['check', '--mem-gb', '2'], linux)).code, 0);
  assert.equal((await run(['check', '--mem-gb', '2.001'], linux)).code, 1);
  assert.equal((await run(['check', '--cpu', '0.01'], { ...fine(), cpu_idle_pct: 0 })).code, 1);
  const saturated = checkLoad({ ...fine(), cpu_idle_pct: 0 });
  assert.equal(saturated.verdict, 'refuse', 'critical CPU saturation fails closed even without --cpu');
  assert.equal(saturated.refusals[0].resource, 'cpu');
});

test('check CLI: unknown never refuses, names every unreadable resource, and handles partial memory/CPU data', async () => {
  const r = await run(['check', '--mem-gb', '100', '--cpu', '100'], none());
  assert.equal(r.code, 0);
  for (const name of ['memory', 'cpu', 'gpu', 'processes']) assert.match(r.out, new RegExp(`unknown ${name}:`));
  const partial = { ...fine(), cpu_cores: null, memory: { level: 1, name: 'normal', reclaimable_reason: 'vm_stat missing' } };
  const p = await run(['check', '--mem-gb', '100', '--cpu', '100', '--json'], partial);
  assert.equal(p.code, 0);
  assert.deepEqual(JSON.parse(p.out).unreadable, [{ resource: 'memory', reason: 'vm_stat missing' }, { resource: 'cpu', reason: 'CPU core count unavailable' }]);
  const advisory = await run(['check'], { ...fine(), gpu: { utilization_pct: 95 } });
  assert.equal(advisory.code, 0); assert.match(advisory.out, /warn GPU 95%/);
});

test('check CLI: usage exits 2 before reading, including missing, malformed, infinite or duplicate estimates', async () => {
  for (const args of [[], ['bad'], ['check', '--gpu'], ['check', '--mem-gb'], ['check', '--cpu', '--json'], ['check', '--cpu', '-1'],
    ['check', '--mem-gb', 'NaN'], ['check', '--mem-gb', 'Infinity'], ['check', '--cpu', '1e999'], ['check', '--cpu', '0x10'],
    ['check', '--cpu', ''], ['check', '--cpu', '2', '--cpu', '3']]) {
    const r = await run(args); assert.equal(r.code, 2, args.join(' ')); assert.equal(r.reads, 0); assert.match(r.err, /usage: orbit load check/);
  }
});

test('view writes nothing to a fixture repository; bin/orbit routes load and advertises its usage', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'ops-load-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const home = join(dir, 'home'), repo = join(dir, 'repo'); mkdirSync(home); mkdirSync(repo);
  mkdirSync(join(repo, '.orbit')); writeFileSync(join(repo, '.orbit', 'config.json'), '{}'); writeFileSync(join(dir, 'reading.json'), JSON.stringify(fine()));
  const digest = dir => readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).map(e => [e.name,
    e.isDirectory() ? digest(join(dir, e.name)) : createHash('sha256').update(readFileSync(join(dir, e.name))).digest('hex')]);
  const before = digest(repo), reading = JSON.parse(readFileSync(join(dir, 'reading.json')));
  loadRow(reading); loadPane(reading); await run(['--pane'], reading); await run(['check', '--json'], reading);
  for (const args of [['load', '--pane'], ['load', 'check', '--json'], ['load', 'check', '--bad'], ['load', '--help'], ['--help']]) {
    const r = spawnExited(join(ROOT, 'bin/orbit'), args, { cwd: repo, encoding: 'utf8', env: { ...withoutOrbitEnv(), HOME: home, XDG_CONFIG_HOME: join(home, '.config'), CHAIN_REPO_ROOT: repo, CHAIN_RUNS_DIR: join(repo, '.orbit/chain'), CHAIN_PROGRAMS_DIR: join(repo, '.orbit/programs') } });
    if (args.includes('--bad')) assert.equal(r.status, 2);
    else if (args.includes('check')) { const j = JSON.parse(r.stdout); assert.equal(r.status, j.refusals.length ? 1 : 0); }
    else { assert.equal(r.status, 0, r.stderr); assert.match(plain(r.stdout), args.includes('--pane') ? /Memory:.*\nCPU:.*\nGPU:/ : /orbit load (?:check|run)/); }
  }
  assert.deepEqual(digest(repo), before);
  const history = readFileSync(join(home, '.cache/orbit/load-history.jsonl'), 'utf8').trim().split('\n');
  assert.equal(history.length, 2, 'one sample per pane/check, none for help or bad usage');
  assert.match(readFileSync(join(ROOT, 'bin/orbit'), 'utf8'), /load\) exec node "\$ORBIT_HOME\/ops\/load.mjs" "\$@"/);
});

test('CPU idle comes from the 1-minute load average, so bursty instant samples no longer flip the reading', async () => {
  const readers = { memory: () => fine().memory, cpu: () => 72, gpu: () => fine().gpu, processes: () => fine().processes };
  const busy = await readLoad({ at: 1, cpuCount: () => 8, loadAvg: () => [14.7, 10.5, 11.4], readers });
  assert.equal(busy.cpu_idle_pct, 0, 'load 14.7 on 8 cores is saturated, whatever the instant sample says');
  assert.equal(busy.cpu_sample_pct, 72); assert.equal(busy.cpu_load1, 14.7);
  assert.equal(plain(loadRow(busy)), 'LOAD · warn cpu');
  assert.match(plain(loadPane(busy)), /^CPU: 0% idle · load 14\.7 on 8 cores \(1-min avg\) · 72% idle this instant$/m);
  // the same load average gives the same verdict across very different samples (72% then 0% in the report)
  for (const sample of [0, 31, 72, 100]) {
    const r = await readLoad({ at: 1, cpuCount: () => 8, loadAvg: () => [6, 6, 6], readers: { ...readers, cpu: () => sample } });
    assert.equal(r.cpu_idle_pct, 25); assert.equal(plain(loadRow(r)), 'LOAD · normal memory');
  }
  // an unreadable load average or core count falls back to the sample, unchanged
  const noLoad = await readLoad({ at: 1, cpuCount: () => 8, loadAvg: () => { throw new Error('nope'); }, readers });
  assert.equal(noLoad.cpu_idle_pct, 72); assert.equal(noLoad.cpu_load1, undefined);
  assert.match(plain(loadPane(noLoad)), /^CPU: 72% idle$/m);
  const noCores = await readLoad({ at: 1, cpuCount: () => 0, loadAvg: () => [3, 3, 3], readers });
  assert.equal(noCores.cpu_idle_pct, 72);
  // an unreadable sample with a readable load average still reads
  const noSample = await readLoad({ at: 1, cpuCount: () => 4, loadAvg: () => [1, 1, 1], readers: { ...readers, cpu: () => ({ value: null, reason: 'x' }) } });
  assert.equal(noSample.cpu_idle_pct, 75); assert.match(plain(loadPane(noSample)), /^CPU: 75% idle · load 1 on 4 cores \(1-min avg\)$/m);
  // A brief 1-min loadavg spike with healthy instant idle (>= 15%) does not refuse; sustained saturation (< 15% or unreadable) does.
  assert.equal(checkLoad(busy, { cpu: 0.5 }).verdict, 'fit', 'healthy instant CPU idle (72%) clears a brief loadavg spike');
  assert.equal(checkLoad({ ...busy, cpu_sample_pct: 15 }, { cpu: 0.5 }).verdict, 'fit', '15% instant idle is still healthy');
  assert.equal(checkLoad({ ...busy, cpu_sample_pct: 14 }, { cpu: 0.5 }).verdict, 'refuse', 'sustained saturation (< 15% instant idle) refuses');
  assert.equal(checkLoad({ ...busy, cpu_sample_pct: { value: null, reason: 'unavailable' } }, { cpu: 0.5 }).verdict, 'refuse', 'unreadable instant sample falls back to refusing');
});

test('readLoad checkOnly and checkCapacity skip unused readers and sample CPU only when loadavg exceeds threshold or is unavailable', async () => {
  const calls = [];
  const readers = {
    memory: () => { calls.push('memory'); return fine().memory; },
    cpu: () => { calls.push('cpu'); return 40; },
    gpu: () => { calls.push('gpu'); return fine().gpu; },
    processes: () => { calls.push('processes'); return fine().processes; },
  };
  // Healthy load1: skips gpu, processes, and cpu.
  const calm = await readLoad({ at: 1, checkOnly: true, cpu: 1, cpuCount: () => 8, loadAvg: () => [2, 2, 2], readers });
  assert.deepEqual(calls, ['memory']);
  assert.equal(calm.cpu_idle_pct, 75);
  assert.equal(calm.cpu_sample_pct, undefined);
  assert.equal(checkLoad(calm, { cpu: 1 }).verdict, 'fit');
  assert.deepEqual(checkLoad(calm, { cpu: 1 }).unreadable, [], 'skipped resources are not reported unreadable');

  // High load1 exceeding threshold: samples cpu to distinguish brief spike from sustained saturation.
  calls.length = 0;
  const spike = await readLoad({ at: 1, checkOnly: true, cpu: 1, cpuCount: () => 8, loadAvg: () => [10, 8, 6], readers });
  assert.deepEqual(calls, ['memory', 'cpu']);
  assert.equal(spike.cpu_idle_pct, 0);
  assert.equal(spike.cpu_sample_pct, 40);
  assert.equal(checkLoad(spike, { cpu: 1 }).verdict, 'fit', '40% instant idle means brief spike');

  // Unreadable loadavg: falls back to cpu reader.
  calls.length = 0;
  const noLoad = await readLoad({ at: 1, checkOnly: true, cpu: 1, cpuCount: () => 8, loadAvg: () => [0, 0, 0], readers });
  assert.deepEqual(calls, ['memory', 'cpu']);
  assert.equal(noLoad.cpu_idle_pct, 40);

  // checkCapacity runs cleanly in-process and skips state() in CLI check mode.
  const cap = await checkCapacity({ cpu: 1, read: opts => readLoad({ ...opts, at: 1, cpuCount: () => 8, loadAvg: () => [2, 2, 2], readers }) });
  assert.equal(cap.verdict, 'fit');
  let stateCalls = 0;
  const cli = await run(['check'], fine(), { state: () => { stateCalls++; return { programs: [], units: [], errors: [] }; } });
  assert.equal(cli.code, 0);
  assert.equal(stateCalls, 0, 'check mode skips readLoadState()');
});

test('the LOAD pane offers salvage: the preview says Enter then s, the full view says s', async () => {
  assert.match((await run(['--pane', '--width=120'])).out, /\nSalvage CPU: Enter, then s, lists processes you can end\n$/);
  assert.match((await run(['--pane', '--view', '--width=120'])).out, /\nSalvage CPU: s lists processes you can end\n$/);
});

const proc = (pid, cpu, cwd, command = `cmd${pid}`, ppid = 500) => ({ pid, ppid, cpu, elapsed_s: 60, command, cwd });
const live = new Set(['/live', '/live/wt']);
const exists = p => live.has(p);

test('salvagePlan offers only busy processes in deleted folders, never this process tree, and names the busiest live ones', () => {
  const procs = [proc(10, 50, '/live/wt', 'npm test'), proc(11, 40, '/gone/wt', 'node watch'), proc(12, 0.5, '/gone/idle'),
    proc(13, 30, '/proc-cwd (deleted)', 'vite'), proc(14, 20, null, 'unknown cwd'), proc(15, 25, '/', 'root cwd'),
    proc(20, 90, '/gone/self', 'node load.mjs', 21), proc(21, 5, '/gone/parent', 'zsh', 1), proc(1, 9, '/gone', 'launchd', 0)];
  const plan = salvagePlan(procs, { exists, self: 20 });
  assert.deepEqual(plan.candidates.map(p => p.pid), [11, 13]);
  assert.equal(plan.cpu, 70);
  assert.deepEqual(plan.busiest.map(p => p.pid), [10, 15, 14]);
  const text = salvageText(plan);
  assert.match(text, /^Salvage CPU: 2 processes running in deleted folders, 70% CPU in all:\n  11  40%  node watch\n +in \/gone\/wt \(gone\)\n/);
  const none = salvageText(salvagePlan([proc(10, 50, '/live/wt', 'npm test')], { exists, self: 99 }));
  assert.equal(none, 'Nothing to salvage: no process of yours is using CPU in a deleted folder.\nThe busiest are live work, so they are left alone:\n  10  50%  npm test\n');
  assert.equal(salvageText(salvagePlan([], { exists, self: 99 })), 'Nothing to salvage: no process of yours is using CPU in a deleted folder.\n');
});

test('readProcs parses ps and reads folders only for busy processes, through lsof on macOS and /proc on Linux', () => {
  const ps = '  10   1  12.5  01:02:03 node a b\n  11   1   0.0     00:05 idle\n  12  10   3.0 2-00:00:01 vite --port 1\n';
  const calls = [];
  const sh = (cmd, args) => {
    calls.push([cmd, ...args].join(' '));
    if (cmd === 'ps') return { code: 0, stdout: ps, stderr: '' };
    if (cmd === 'lsof') return { code: 0, stdout: 'p10\nfcwd\nn/gone/a\np12\nfcwd\nn/live\n', stderr: '' };
    if (cmd === 'readlink') return { code: 0, stdout: args[0] === '/proc/10/cwd' ? '/x (deleted)\n' : '/live\n', stderr: '' };
    return { code: 1, stdout: '', stderr: 'no' };
  };
  const mac = readProcs({ sh, uid: 501, platform: 'darwin' });
  assert.deepEqual(mac.map(p => [p.pid, p.cpu, p.elapsed_s, p.command, p.cwd]),
    [[10, 12.5, 3723, 'node a b', '/gone/a'], [11, 0, 5, 'idle', null], [12, 3, 172801, 'vite --port 1', '/live']]);
  assert.ok(calls.includes('lsof -a -p 10,12 -d cwd -Fpn'), calls.join('\n'));
  const linux = readProcs({ sh, uid: 501, platform: 'linux' });
  assert.equal(linux[0].cwd, '/x (deleted)');
  assert.deepEqual(readProcs({ sh: () => ({ code: 1, stdout: '', stderr: 'ps: denied\n' }), uid: 501 }), { value: null, reason: 'ps: ps: denied' });
});

test('salvageKill ends only pids that are still candidates: SIGTERM, then SIGKILL once the grace runs out', async () => {
  const procs = () => [proc(11, 40, '/gone/a'), proc(12, 40, '/gone/b'), proc(10, 50, '/live')];
  const plan = list => salvagePlan(list, { exists, self: 99 });
  const sent = [], dead = new Set();
  const signal = (pid, sig) => { sent.push(`${sig} ${pid}`); if (sig === 'SIGKILL' || pid === 11) dead.add(pid); };
  const results = await salvageKill([11, 12, 10, 77], { read: procs, plan, signal, alive: pid => !dead.has(pid), graceMs: 200 });
  assert.deepEqual(sent, ['SIGTERM 11', 'SIGTERM 12', 'SIGKILL 12']);
  assert.deepEqual(results.map(r => [r.pid, r.outcome]), [[11, 'ended'], [12, 'ended'], [10, 'skipped'], [77, 'skipped']]);
  assert.match(results[2].reason, /not a salvage candidate/);
  const unread = await salvageKill([11], { read: () => ({ value: null, reason: 'ps: denied' }), signal: () => assert.fail('no signal') });
  assert.deepEqual(unread, [{ pid: 11, outcome: 'skipped', reason: 'ps: denied' }]);
});

test('salvage CLI: lists, prints JSON, asks before ending, says when there is nothing, and rejects bad usage', async () => {
  // main's salvagePlan checks real folders: /gone/a does not exist, and ROOT stands in for a live one
  const candidates = () => [proc(11, 40, '/gone/a', 'node watch'), proc(10, 50, ROOT, 'npm test')];
  const calm = () => [proc(10, 50, ROOT, 'npm test')];
  const answers = list => { const q = [...list]; return async () => q.shift() ?? ''; };
  const killed = [];
  const kill = async pids => { killed.push(...pids); return pids.map(pid => ({ pid, outcome: 'ended', command: 'node watch' })); };
  const opts = (procs, ask = answers([])) => ({ procs, kill, ask });
  let r = await run(['salvage'], fine(), opts(candidates));
  assert.equal(r.code, 0); assert.match(r.out, /^Salvage CPU: 1 process running in deleted folders, 40% CPU in all:\n  11  40%  node watch\n/);
  r = await run(['salvage', '--json'], fine(), opts(candidates));
  assert.deepEqual(JSON.parse(r.out).candidates.map(p => p.pid), [11]);
  r = await run(['salvage'], fine(), opts(calm));
  assert.match(r.out, /^Nothing to salvage: .*\nThe busiest are live work, so they are left alone:\n  10  50%  npm test\n$/);
  r = await run(['salvage', '--ask'], fine(), opts(candidates, answers(['no', ''])));
  assert.match(r.out, /Kept; nothing was ended\./); assert.deepEqual(killed, []);
  r = await run(['salvage', '--ask'], fine(), opts(candidates, answers(['yes', ''])));
  assert.equal(r.code, 0); assert.match(r.out, /ended 11  node watch/); assert.deepEqual(killed, [11]);
  r = await run(['salvage', '--ask'], fine(), opts(calm, answers([''])));
  assert.equal(r.code, 0); assert.match(r.out, /^Nothing to salvage/);
  r = await run(['salvage'], fine(), opts(() => ({ value: null, reason: 'ps: denied' })));
  assert.equal(r.code, 1); assert.match(r.out, /Salvage unknown: ps: denied/);
  for (const args of [['salvage', '--kill'], ['salvage', '--kill', 'x'], ['salvage', '--kill', '0'], ['salvage', '--bad'], ['salvage', '--json', '--ask']]) {
    const u = await run(args, fine(), opts(() => assert.fail('no read on usage')));
    assert.equal(u.code, 2, args.join(' ')); assert.match(u.err, /orbit load salvage/);
  }
});

// Real processes, barrier-controlled execution: deleting arbitration or releasing early
// makes the recorded start/end intervals overlap. No real HOME or runtime state is used.
async function until(predicate, description, ms = 10000) {
  const end = performance.now() + ms;
  while (!predicate()) {
    assert.ok(performance.now() < end, `timed out: ${description}`);
    await delay(20);
  }
}
function slotFixture(t, { pauseStartWrite = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-slot-'));
  const env = { ...withoutOrbitEnv(), HOME: dir, XDG_CACHE_HOME: join(dir, 'cache'), CHAIN_RUN_ID: '', CHAIN_REPO_ROOT: '', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  for (const k of Object.keys(env)) if (k.startsWith('CHAIN_')) delete env[k];
  const processes = [];
  const slot = join(dir, '.cache/orbit/load-slot');
  const stub = join(dir, 'command.mjs');
  writeFileSync(stub, `import {writeFileSync,existsSync,renameSync} from 'node:fs';
import {getPriority} from 'node:os';
const [base,name,code] = process.argv.slice(2);
// A retained descendant can outlive its parent between reading ppid and the
// priority syscall. This optional metric must not terminate the fixture.
let parentNice = null;
try { parentNice = getPriority(process.ppid); }
catch (error) { if (error.code !== 'ERR_SYSTEM_ERROR' || error.info?.code !== 'ESRCH') throw error; }
// Existence is the reader's readiness signal: publish only the completed record.
writeFileSync(base+'/'+name+'.start.tmp', JSON.stringify({at:Date.now(),pid:process.pid,nice:getPriority(),parentNice}));
renameSync(base+'/'+name+'.start.tmp', base+'/'+name+'.start');
const timer=setInterval(()=>{if(existsSync(base+'/'+name+'.go')){clearInterval(timer);writeFileSync(base+'/'+name+'.end',String(Date.now()));process.exit(Number(code));}},20);
`);
  const imports = [];
  if (pauseStartWrite) {
    // Stop the real fixture writer after open creates its file, before any JSON is written.
    // Only the command child loads this hook; the production slot's filesystem is untouched.
    const preload = join(dir, 'pause-start-write.mjs');
    writeFileSync(preload, `import fs from 'node:fs';
import {syncBuiltinESMExports} from 'node:module';
const write = fs.writeFileSync;
fs.writeFileSync = (file, data, options) => {
  if (typeof file !== 'string' || !(file.endsWith('.start') || file.endsWith('.start.tmp'))) return write(file, data, options);
  const target = file.endsWith('.tmp') ? file.slice(0, -4) : file;
  const fd = fs.openSync(file, 'w');
  try {
    write(target + '.opened', '');
    const wait = new Int32Array(new SharedArrayBuffer(4));
    while (!fs.existsSync(target + '.write')) Atomics.wait(wait, 0, 0, 20);
    write(fd, data, options);
  } finally { fs.closeSync(fd); }
};
syncBuiltinESMExports();
`);
    imports.push('--import', preload);
  }
  const start = (name, flags = [], code = 0, extra = {}) => {
    const cwd = join(dir, `${name}-cwd`); mkdirSync(cwd);
    const argv = [join(ROOT, 'ops/load.mjs'), 'run', ...flags, '--', process.execPath, ...imports, stub, dir, name, String(code)];
    const command = extra.SLOT_TEST_NICE ? ['nice', '-n', extra.SLOT_TEST_NICE, process.execPath, ...argv] : [process.execPath, ...argv];
    const child = spawn(command[0], command.slice(1), { cwd, env: { ...env, ...extra }, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    child.stdout.on('data', b => { stdout += b; }); child.stderr.on('data', b => { stderr += b; });
    const done = new Promise(resolve => child.on('close', (code, signal) => resolve({ code, signal, stdout, stderr })));
    const p = { child, done, name, err: () => stderr };
    processes.push(p); return p;
  };
  const started = name => existsSync(join(dir, `${name}.start`));
  const release = name => writeFileSync(join(dir, `${name}.go`), 'go');
  const info = name => JSON.parse(readFileSync(join(dir, `${name}.start`), 'utf8'));
  const holder = () => JSON.parse(readFileSync(join(slot, 'holder.json'), 'utf8'));
  // Called only after the retained-holder assertion fails, before normal teardown.
  // Evidence is best effort: no capture error may replace the original assertion.
  const captureFailure = assertion => {
    const failedAtMs = Date.now();
    const errorInfo = e => ({ name: e.name, code: e.code, message: e.message });
    const attempt = fn => { try { return fn(); } catch (e) { return { error: errorInfo(e) }; } };
    try {
      const file = path => ({ path, stat: attempt(() => {
        const s = statSync(path);
        return { dev: s.dev, ino: s.ino, mode: s.mode, size: s.size, mtimeMs: s.mtimeMs, ctimeMs: s.ctimeMs, birthtimeMs: s.birthtimeMs };
      }), bytesBase64: attempt(() => readFileSync(path).toString('base64')) });
      const directory = path => ({ path, files: attempt(() => readdirSync(path).sort().map(name => file(join(path, name)))) });
      const capture = {
        fixture: dir,
        assertion: { ...errorInfo(assertion), actual: assertion.actual, expected: assertion.expected, stack: assertion.stack, failedAtMs },
        holder: file(join(slot, 'holder.json')), events: file(join(slot, 'events.jsonl')),
        queue: directory(join(slot, 'queue')), gate: directory(join(slot, 'gate')),
        callers: processes.map(p => ({ name: p.name, pid: p.child.pid, exitCode: p.child.exitCode, signalCode: p.child.signalCode,
          stderr: p.err(), start: file(join(dir, `${p.name}.start`)), end: file(join(dir, `${p.name}.end`)) })),
        processTable: attempt(() => {
          const startedAtMs = Date.now();
          const r = spawnSync('ps', ['-axo', 'pid=,ppid=,pgid=,stat=,lstart='], { // probe-allow: failure evidence records the raw reading, status and all
            encoding: 'utf8', timeout: 1000, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024,
            env: { ...env, TZ: 'UTC', LC_ALL: 'C' },
          });
          return { startedAtMs, finishedAtMs: Date.now(), status: r.status, signal: r.signal,
            error: r.error ? errorInfo(r.error) : null, stdout: r.stdout, stderr: r.stderr };
        }),
        finishedAtMs: Date.now(),
      };
      const saved = attempt(() => {
        const destination = join(mkdtempSync(join(tmpdir(), 'orbit-slot-evidence-')), 'capture.json');
        writeFileSync(destination, `${JSON.stringify(capture)}\n`);
        return destination;
      });
      t.diagnostic(`LOAD_SLOT_FAILURE_EVIDENCE ${JSON.stringify({ file: saved, capture })}`);
    } catch (e) {
      try { t.diagnostic(`LOAD_SLOT_FAILURE_CAPTURE_ERROR ${JSON.stringify(errorInfo(e))}`); } catch {}
    }
  };
  t.after(async () => {
    for (const p of processes) {
      if (pauseStartWrite) writeFileSync(join(dir, `${p.name}.start.write`), 'go');
      release(p.name);
    }
    if (existsSync(join(slot, 'holder.json'))) {
      try { process.kill(-holder().pid, 'SIGKILL'); } catch {}
    }
    for (const p of processes) { try { p.child.kill('SIGKILL'); } catch {} }
    await Promise.all(processes.map(p => p.done));
  });
  // After the hook above has released and awaited every command: a group a test spawned detached is ended and
  // reaped before dir goes.
  const track = ownedProcesses(t, dir);
  return { dir, env, slot, stub, start, started, release, info, holder, captureFailure, track };
}

test('slot fixture start readiness never exposes an opened but unwritten JSON record', { timeout: 15000 }, async t => {
  const f = slotFixture(t, { pauseStartWrite: true });
  const command = f.start('publication');
  await until(() => existsSync(join(f.dir, 'publication.start.opened')) || command.child.exitCode !== null, 'start write opened');
  assert.equal(command.child.exitCode, null, command.err());
  // Use the same readiness/read sequence as serialization callers at the forced write boundary.
  assert.doesNotThrow(() => { if (f.started('publication')) f.info('publication'); });
  assert.equal(f.started('publication'), false, 'opening the write destination must not publish readiness');
  writeFileSync(join(f.dir, 'publication.start.write'), 'go');
  await until(() => f.started('publication') || command.child.exitCode !== null, 'complete start record published');
  assert.ok(f.started('publication'), command.err());
  const record = f.info('publication');
  assert.deepEqual(Object.keys(record).sort(), ['at', 'nice', 'parentNice', 'pid']);
  assert.ok(Object.values(record).every(Number.isFinite));
  assert.ok(record.pid > 0 && record.at > 0);
  f.release('publication');
  assert.equal((await command.done).code, 0, command.err());
  assert.equal(existsSync(join(f.slot, 'holder.json')), false);
});

test('load run serialises concurrent callers across directories, prioritises queued programs, and lowers side niceness', { timeout: 30000 }, async t => {
  const f = slotFixture(t);
  const first = f.start('first', ['--priority', 'side']);
  await until(() => f.started('first') || first.child.exitCode !== null, 'first command');
  assert.ok(f.started('first'), first.err());
  // nice adjusts inherited priority; hosted runners need not start at zero.
  // Darwin setpriority(2) permits 20; Linux's ceiling is 19.
  const priority = f.info('first');
  assert.ok(Number.isFinite(priority.parentNice), 'the live supervisor must have a measured priority');
  assert.equal(priority.nice, Math.min(process.platform === 'darwin' ? 20 : 19, priority.parentNice + 10), `side niceness ${priority.nice}, inherited ${priority.parentNice}`);
  t.diagnostic(`side niceness ${priority.nice}, inherited ${priority.parentNice}`);
  const side = f.start('side', ['--priority', 'side']);
  await until(() => side.err().includes('Waiting'), 'side queued');
  const program = f.start('program', [], 0, { CHAIN_RUN_ID: 'fixture-program' });
  await until(() => program.err().includes('Waiting'), 'program queued');
  assert.equal(f.started('side'), false); assert.equal(f.started('program'), false);
  f.release('first'); assert.equal((await first.done).code, 0);
  await until(() => f.started('program'), 'program precedes side');
  assert.equal(f.holder().priority, 'program'); assert.equal(f.started('side'), false);
  assert.equal(f.info('program').nice, f.info('program').parentNice);
  f.release('program'); assert.equal((await program.done).code, 0);
  await until(() => f.started('side'), 'side eventually runs');
  f.release('side'); assert.equal((await side.done).code, 0);
  for (const [a, b] of [['first', 'program'], ['program', 'side']]) {
    assert.ok(Number(readFileSync(join(f.dir, `${a}.end`))) <= f.info(b).at);
  }
  try { assert.equal(existsSync(join(f.slot, 'holder.json')), false); }
  catch (error) { try { f.captureFailure(error); } catch {} throw error; }
});

// Return a real drained snapshot, then let the next inspection discover a real
// descendant. The barriers control the interleaving without fabricating ps rows
// or changing production code. Only this caller's supervisor loads the hook.
function finalReleaseFixture(t, { unreadable = false, pauseLateStart = false, pauseParentPriority = false } = {}) {
  let f;
  // Register before slotFixture's directory teardown. A premature-release bug
  // must not orphan the injected child just because holder.json is gone.
  t.after(async () => {
    const file = join(f.dir, 'drained.json');
    if (existsSync(file)) { // safety-allow: the supervisor hook publishes drained.json whole by rename
      const { supervisor, descendant } = JSON.parse(readFileSync(file, 'utf8'));
      // Group EPERM can mean the leader has exited, but must not hide an owned
      // descendant we cannot kill. Signal the recorded PIDs with strict errors
      // before the shared helpers tolerate group reaping races and await reaping.
      for (const pid of [supervisor, descendant]) {
        try { process.kill(pid, 'SIGKILL'); } catch (e) { if (e.code !== 'ESRCH') throw e; }
      }
      await endGroups([supervisor]);
      await endPids([supervisor, descendant]);
    }
  });
  f = slotFixture(t);
  const lateImports = [];
  if (pauseParentPriority) {
    // Keep the real parent PID as the syscall argument, but let the supervisor
    // exit before querying it. Capture an uncaught exit without handling it.
    const latePreload = join(f.dir, 'pause-parent-priority.mjs');
    writeFileSync(latePreload, `import os from 'node:os';
import {existsSync,writeFileSync,renameSync} from 'node:fs';
import {syncBuiltinESMExports} from 'node:module';
const base = ${JSON.stringify(f.dir)};
const publish = (name, value) => {
  const file = base+'/'+name;
  writeFileSync(file+'.tmp', JSON.stringify(value));
  renameSync(file+'.tmp', file);
};
process.on('exit', code => publish('late.exit', {code}));
process.on('uncaughtExceptionMonitor', error => publish('late.error', {message:error.message,code:error.code,info:error.info,stack:error.stack}));
const getPriority = os.getPriority;
os.getPriority = pid => {
  if (pid !== undefined) {
    publish('late.priority.paused', {pid:process.pid,parent:pid});
    const wait = new Int32Array(new SharedArrayBuffer(4));
    const deadline = Date.now() + 10000;
    while (!existsSync(base+'/late.priority.go')) {
      if (Date.now() >= deadline) throw new Error('parent priority barrier timed out');
      Atomics.wait(wait, 0, 0, 20);
    }
  }
  try { return getPriority(pid); }
  catch (error) {
    publish('late.priority.error', {code:error.code,info:error.info});
    throw error;
  }
};
syncBuiltinESMExports();
`);
    lateImports.push('--import', latePreload);
  }
  if (pauseLateStart) {
    const latePreload = join(f.dir, 'pause-late-start.mjs');
    writeFileSync(latePreload, `import {existsSync,writeFileSync} from 'node:fs';
writeFileSync(${JSON.stringify(join(f.dir, 'late.start.paused'))}, 'paused');
const wait = new Int32Array(new SharedArrayBuffer(4));
while (!existsSync(${JSON.stringify(join(f.dir, 'late.start.go'))})) Atomics.wait(wait, 0, 0, 20);
`);
    lateImports.push('--import', latePreload);
  }
  const preload = join(f.dir, 'final-release.mjs');
  writeFileSync(preload, `import cp from 'node:child_process';
import {existsSync,renameSync,writeFileSync} from 'node:fs';
import {syncBuiltinESMExports} from 'node:module';
if (process.argv[2] === '--slot-supervisor') {
  const inspect = cp.spawnSync;
  let descendant;
  cp.spawnSync = (bin, args, options) => {
    const result = inspect(bin, args, options);
    if (bin !== 'ps' || result.status !== 0) return result;
    const rows = result.stdout.trim().split('\\n').map(line => line.trim().split(/\\s+/));
    if (!descendant && existsSync(${JSON.stringify(join(f.dir, 'final.end'))}) &&
        !rows.some(([pid, group, state]) => +group === process.pid && +pid !== process.pid && +pid !== result.pid && !state.startsWith('Z'))) {
      descendant = cp.spawn(process.execPath, ${JSON.stringify([...lateImports, f.stub, f.dir, 'late', '0'])}, {stdio:'ignore'});
      descendant.unref();
      writeFileSync(${JSON.stringify(join(f.dir, 'drained.json.tmp'))}, JSON.stringify({supervisor:process.pid, descendant:descendant.pid, rows}));
      renameSync(${JSON.stringify(join(f.dir, 'drained.json.tmp'))}, ${JSON.stringify(join(f.dir, 'drained.json'))});
      if (${pauseParentPriority}) {
        const wait = new Int32Array(new SharedArrayBuffer(4));
        const deadline = Date.now() + 10000;
        while (!existsSync(${JSON.stringify(join(f.dir, 'late.priority.paused'))})) {
          if (Date.now() >= deadline) throw new Error('descendant priority lookup did not start');
          Atomics.wait(wait, 0, 0, 20);
        }
      }
    } else if (descendant && rows.some(([pid, group, state]) => +pid === descendant.pid && +group === process.pid && !state.startsWith('Z'))) {
      writeFileSync(${JSON.stringify(join(f.dir, 'late.observed'))}, JSON.stringify(rows.filter(([pid]) => +pid === process.pid || +pid === descendant.pid)));
      if (${unreadable === 'empty'}) return {...result, stdout:''};
      if (${Boolean(unreadable)}) return {...result, status:1, stderr:'controlled process table failure'};
    }
    return result;
  };
  syncBuiltinESMExports();
}
`);
  return { ...f, extra: { NODE_OPTIONS: `${f.env.NODE_OPTIONS || ''} --import=${JSON.stringify(preload)}` } };
}

test('finalReleaseFixture teardown tolerates an EPERM race on an already-exited supervisor', async t => {
  for (const scenario of [
    { name: 'exited supervisor with a live owned descendant', live: ['descendant'] },
    { name: 'both recorded processes already exited', live: [] },
    { name: 'live owned supervisor and descendant', live: ['supervisor', 'descendant'] },
    { name: 'owned descendant permission failure is reported', live: ['descendant'], denied: 'descendant' },
    { name: 'owned supervisor permission failure is reported', live: ['supervisor'], denied: 'supervisor' },
    { name: 'unexpected group failure is reported', live: [], groupError: 'EINVAL' },
  ]) await t.test(scenario.name, async t => {
    const hooks = [];
    const f = finalReleaseFixture({ after: hook => hooks.push(hook) });
    t.after(async () => { for (const hook of hooks.slice(1)) await hook(); });
    const supervisor = 123456789, descendant = 123456790;
    const pids = { supervisor, descendant };
    writeFileSync(join(f.dir, 'drained.json'), JSON.stringify(pids));
    const live = new Set(scenario.live.map(name => pids[name]));
    const calls = [];
    const fail = code => { throw Object.assign(new Error(`kill ${code}`), { code }); };
    const kill = t.mock.method(process, 'kill', (pid, signal) => {
      calls.push([pid, signal]);
      if (pid === -supervisor) return fail(scenario.groupError || (signal === 'SIGKILL' ? 'EPERM' : 'ESRCH'));
      assert.ok(pid === supervisor || pid === descendant, `unexpected kill target ${pid}`);
      if (pid === pids[scenario.denied]) return fail('EPERM');
      if (!live.has(pid)) return fail('ESRCH');
      if (signal === 'SIGKILL') live.delete(pid);
      return true;
    });
    try {
      if (scenario.denied || scenario.groupError) {
        await assert.rejects(hooks[0], { code: scenario.groupError || 'EPERM' });
      } else {
        await assert.doesNotReject(hooks[0]);
        assert.equal(live.size, 0, 'all recorded owned processes must be killed');
        assert.ok(calls.some(([pid, signal]) => pid === -supervisor && signal === 'SIGKILL'));
      }
    } finally { kill.mock.restore(); }
  });
});

test('load run final caller releases after a descendant appears between drained and release snapshots', { timeout: 20000 }, async t => {
  const f = finalReleaseFixture(t);
  const owner = f.start('final', ['--priority', 'side'], 0, f.extra);
  await until(() => f.started('final'), 'final command starts');
  const holder = f.holder();
  f.release('final');
  await until(() => f.started('late') && existsSync(join(f.dir, 'late.observed')), 'release observes late descendant');
  const snapshot = JSON.parse(readFileSync(join(f.dir, 'drained.json'), 'utf8'));
  assert.equal(snapshot.supervisor, holder.pid);
  assert.equal(snapshot.descendant, f.info('late').pid);
  assert.equal(snapshot.rows.some(([pid]) => +pid === snapshot.descendant), false);
  assert.equal(f.holder().id, holder.id);
  const waiter = f.start('blocked-final', ['--wait', '.003']);
  assert.equal((await waiter.done).code, 3, waiter.err());
  assert.equal(f.started('blocked-final'), false, 'ownership must cover the descendant');
  const earlyExit = owner.child.exitCode;
  f.release('late');
  await until(() => existsSync(join(f.dir, 'late.end')), 'late descendant finishes');
  assert.equal((await owner.done).code, 0, owner.err());
  const events = readFileSync(join(f.slot, 'events.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  t.diagnostic(`final caller exit while descendant live: ${earlyExit}; events: ${events.map(e => e.event).join(', ')}`);
  assert.equal(existsSync(join(f.slot, 'holder.json')), false, 'final caller must finish release before closing');
  assert.equal(earlyExit, null, 'supervision must continue while the descendant lives');
  assert.deepEqual(events.map(e => [e.event, e.id]), [['acquired', holder.id], ['released', holder.id]]);
});

for (const pauseLateStart of [false, true]) test(`load run final caller retains ownership when release cannot read the process table${pauseLateStart ? ': descendant start record delayed beyond release failure' : ''}`, { timeout: 20000 }, async t => {
  const f = finalReleaseFixture(t, { unreadable: true, pauseLateStart });
  const owner = f.start('final', [], 0, f.extra);
  await until(() => f.started('final'), 'final command before unreadable release');
  const holder = f.holder();
  f.release('final');
  const result = await owner.done;
  assert.equal(result.code, 2, result.stderr);
  assert.match(result.stderr, /cannot inspect slot processes: controlled process table failure/);
  if (pauseLateStart) {
    await until(() => existsSync(join(f.dir, 'late.start.paused')), 'late startup reaches barrier');
    assert.equal(f.started('late'), false, 'release must fail before the descendant publishes its start');
  }
  // ps sees the descendant before its Node startup publishes a start record.
  // Ownership must cover that interval too, including after the supervisor exits.
  const snapshot = JSON.parse(readFileSync(join(f.dir, 'drained.json'), 'utf8'));
  assert.equal(snapshot.supervisor, holder.pid);
  assert.ok(existsSync(join(f.dir, 'late.observed')), 'release inspected the live descendant');
  assert.equal(f.holder().id, holder.id);
  assert.doesNotThrow(() => process.kill(snapshot.descendant, 0));
  const waiter = f.start('blocked-unreadable', ['--wait', '.003']);
  assert.equal((await waiter.done).code, 3, waiter.err());
  assert.equal(f.started('blocked-unreadable'), false);
  assert.equal(f.holder().id, holder.id);
  if (pauseLateStart) {
    assert.equal(f.started('late'), false, 'the waiter must be blocked before descendant startup completes');
    assert.doesNotThrow(() => process.kill(snapshot.descendant, 0));
    writeFileSync(join(f.dir, 'late.start.go'), 'go');
  }
  f.release('late');
});

for (const unreadable of [true, 'empty']) test(`retained descendant survives supervisor failure on macOS${unreadable === 'empty' ? ': missing process-table data' : ''}`, { timeout: 20000 }, async t => {
  const f = finalReleaseFixture(t, { unreadable, pauseParentPriority: true });
  const owner = f.start('final', [], 0, f.extra);
  await until(() => f.started('final'), 'final command before unreadable release');
  const holder = f.holder();
  f.release('final');
  const result = await owner.done;
  assert.equal(result.code, 2, result.stderr);
  assert.match(result.stderr, unreadable === 'empty' ? /empty slot process table/ : /cannot inspect slot processes: controlled process table failure/);
  const snapshot = JSON.parse(readFileSync(join(f.dir, 'drained.json'), 'utf8'));
  const paused = JSON.parse(readFileSync(join(f.dir, 'late.priority.paused'), 'utf8'));
  assert.deepEqual(paused, { pid: snapshot.descendant, parent: holder.pid });
  assert.equal(snapshot.supervisor, holder.pid);
  const observed = JSON.parse(readFileSync(join(f.dir, 'late.observed'), 'utf8'));
  assert.deepEqual(observed.map(([pid, group]) => [+pid, +group]).sort((a, b) => a[0] - b[0]),
    [[holder.pid, holder.pid], [snapshot.descendant, holder.pid]].sort((a, b) => a[0] - b[0]));
  assert.equal(f.holder().id, holder.id);
  assert.doesNotThrow(() => process.kill(snapshot.descendant, 0));
  writeFileSync(join(f.dir, 'late.priority.go'), 'go');
  await until(() => f.started('late') || existsSync(join(f.dir, 'late.exit')), 'descendant finishes startup');
  t.diagnostic(JSON.stringify({ supervisor: snapshot.supervisor, observed, paused, exit: existsSync(join(f.dir, 'late.exit')) ? readFileSync(join(f.dir, 'late.exit'), 'utf8') : null,
    error: existsSync(join(f.dir, 'late.error')) ? readFileSync(join(f.dir, 'late.error'), 'utf8') : null }));
  assert.ok(f.started('late'), 'descendant must survive its supervisor exiting during startup');
  const priorityError = JSON.parse(readFileSync(join(f.dir, 'late.priority.error'), 'utf8'));
  assert.equal(priorityError.code, 'ERR_SYSTEM_ERROR');
  assert.equal(priorityError.info.code, 'ESRCH');
  assert.equal(priorityError.info.syscall, 'uv_os_getpriority');
  assert.equal(f.info('late').pid, snapshot.descendant);
  assert.equal(f.info('late').parentNice, null, 'a departed parent has no measurable priority');
  assert.doesNotThrow(() => process.kill(snapshot.descendant, 0));
  const waiter = f.start('blocked-priority', ['--wait', '.003']);
  assert.equal((await waiter.done).code, 3, waiter.err());
  assert.equal(f.started('blocked-priority'), false);
  assert.equal(f.holder().id, holder.id);
  assert.doesNotThrow(() => process.kill(snapshot.descendant, 0));
  f.release('late');
  await until(() => existsSync(join(f.dir, 'late.exit')), 'descendant exits after release');
  assert.deepEqual(JSON.parse(readFileSync(join(f.dir, 'late.exit'), 'utf8')), { code: 0 });
  const next = f.start('after-priority');
  await until(() => f.started('after-priority'), 'slot reclaimed after descendant exit');
  assert.notEqual(f.holder().id, holder.id);
  f.release('after-priority');
  assert.equal((await next.done).code, 0, next.err());
  assert.equal(existsSync(join(f.slot, 'holder.json')), false);
  const events = readFileSync(join(f.slot, 'events.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(events.filter(e => e.id === holder.id).map(e => e.event), ['acquired', 'reclaimed']);
});

test('load run final caller reports release arbitration expiry and retains ownership', { timeout: 15000 }, async t => {
  const f = slotFixture(t), owner = f.start('final');
  await until(() => f.started('final'), 'final command before blocked release');
  const holder = f.holder();
  // A live choosing contender blocks the real release gate for its existing
  // five-second deadline. The command's successful exit cannot hide that failure.
  writeFileSync(join(f.slot, 'gate', 'stalled.json'), JSON.stringify({ id: 'stalled', pid: process.pid, choosing: true, ticket: 0 }));
  f.release('final');
  const result = await owner.done;
  assert.equal(result.code, 2, result.stderr);
  assert.match(result.stderr, /timed out releasing heavy slot; ownership retained/);
  assert.equal(f.holder().id, holder.id);
  assert.equal(readFileSync(join(f.slot, 'events.jsonl'), 'utf8').includes('"event":"released"'), false);
});

test('load run passes exit codes and literal arguments through, and rejects malformed options', { timeout: 15000 }, async t => {
  const f = slotFixture(t);
  const child = f.start('exit', [], 17); f.release('exit');
  assert.equal((await child.done).code, 17);
  const call = args => spawnExited(process.execPath, [join(ROOT, 'ops/load.mjs'), 'run', ...args], { cwd: f.dir, env: f.env, encoding: 'utf8', timeout: 5000 });
  for (const args of [[], ['--'], ['--priority', 'bad', '--', 'true'], ['--wait', '-1', '--', 'true'], ['--wait', 'Infinity', '--', 'true'], ['--wait', '1', '--wait', '2', '--', 'true']]) assert.equal(call(args).status, 2);
  const literal = call(['--', process.execPath, '-e', 'process.stdout.write(process.argv[1])', 'a b; $HOME']);
  assert.equal(literal.status, 0, literal.stderr); assert.equal(literal.stdout, 'a b; $HOME');
  assert.equal(call(['--priority', 'program', '--', '/missing-orbit-command']).status, 127);
});

test('load run bounds the wait without starting, reports its holder, and removes timed-out waiters', { timeout: 15000 }, async t => {
  const f = slotFixture(t), holder = f.start('holder');
  await until(() => f.started('holder') || holder.child.exitCode !== null, 'holder command');
  assert.ok(f.started('holder'), holder.err());
  const waiter = f.start('timeout', ['--wait', '.002', '--priority', 'program']);
  const result = await waiter.done;
  assert.equal(result.code, 3, result.stderr);
  assert.equal(f.started('timeout'), false);
  assert.match(result.stderr, /holder|held/i); assert.match(result.stderr, /pid.*\d+/i);
  f.release('holder'); await holder.done;
  const next = f.start('next', ['--wait', '0']); f.release('next');
  assert.equal((await next.done).code, 0);
});

test('load run reclaims a dead holder once under concurrent callers without overlapping intervals', { timeout: 20000 }, async t => {
  const f = slotFixture(t);
  const dead = spawnSync(process.execPath, ['-e', ''], { env: f.env });
  mkdirSync(f.slot, { recursive: true });
  writeFileSync(join(f.slot, 'holder.json'), JSON.stringify({ pid: dead.pid, group: dead.pid, started: 1, priority: 'side', command: ['dead'] }));
  const callers = Array.from({ length: 5 }, (_, i) => { const p = f.start(`race${i}`); f.release(p.name); return p; });
  for (const p of callers) assert.equal((await p.done).code, 0, p.err());
  const names = callers.map(p => p.name).sort((a, b) => f.info(a).at - f.info(b).at);
  for (let i = 1; i < names.length; i++) assert.ok(Number(readFileSync(join(f.dir, `${names[i - 1]}.end`))) <= f.info(names[i]).at);
});

for (const victim of ['holder']) test(`load run keeps the slot when the ${victim} is killed but its command lives`, { timeout: 20000 }, async t => {
  const f = slotFixture(t), owner = f.start('survivor');
  await until(() => f.started('survivor') || owner.child.exitCode !== null, 'surviving command');
  assert.ok(f.started('survivor'), owner.err());
  process.kill(victim === 'launcher' ? owner.child.pid : f.holder().pid, 'SIGKILL');
  const waiter = f.start('blocked', ['--wait', '.003']);
  assert.equal((await waiter.done).code, 3, waiter.err()); assert.equal(f.started('blocked'), false);
  f.release('survivor'); await owner.done;
  const next = f.start('after'); f.release('after'); assert.equal((await next.done).code, 0, next.err());
});

test('load check warns about maintenance in the main checkout, including from its linked worktree', { timeout: 15000 }, async t => {
  const f = slotFixture(t), repo = join(f.dir, 'repo'), wt = join(f.dir, 'linked');
  mkdirSync(repo); adoptFixture(repo);
  const git = (...args) => { const r = spawnExited('git', ['-C', repo, ...args], { env: f.env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
  git('init', '-q'); git('-c', 'user.name=fixture', '-c', 'user.email=fixture@example.test', '-c', 'commit.gpgsign=false', 'commit', '--allow-empty', '-qm', 'fixture'); // hermetic-allow: the test exercises the maintenance warning itself and sets maintenance.auto and gc.auto by hand below
  git('worktree', 'add', '-qb', 'linked', wt);
  const probe = cwd => {
    const script = `import { main } from ${JSON.stringify(join(ROOT, 'ops/load.mjs'))};
process.exitCode=await main(['check','--json'],{read:async()=>(${JSON.stringify(fine())}),state:()=>({programs:[],units:[],errors:[]}),record:s=>[s],processLoads:()=>[],fseventsd:()=>null});`;
    const r = spawnExited(process.execPath, ['--input-type=module', '-e', script], { cwd, env: f.env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout);
  };
  for (const cwd of [repo, wt]) {
    const result = probe(cwd), warning = result.load.warn.find(w => w.code === 'git-maintenance');
    assert.ok(warning); assert.equal(result.load.level, 'warn');
    assert.match(warning.detail, /git .*config.*maintenance.auto false/); assert.match(warning.detail, /git .*config.*gc.auto 0/);
    assert.ok(warning.detail.includes(repo));
  }
  git('config', 'maintenance.auto', 'false'); git('config', 'gc.auto', '0');
  assert.equal(probe(wt).load.warn.some(w => w.code === 'git-maintenance'), false);
  git('config', 'maintenance.auto', 'true'); assert.ok(probe(wt).load.warn.some(w => w.code === 'git-maintenance'));
  git('config', 'maintenance.auto', 'false'); git('config', 'gc.auto', '100'); assert.ok(probe(wt).load.warn.some(w => w.code === 'git-maintenance'));
});

// fseventsd-wedged (BF-MVSY10WTO40E, AC6): one ps sample of macOS fseventsd at or above 50% CPU or 1 GiB resident.
const FSEVENTSD = '/System/Library/Frameworks/CoreServices.framework/Versions/A/Frameworks/FSEvents.framework/Versions/A/Support/fseventsd';
const psOut = (...rows) => ({ code: 0, stdout: ['    1   0.0    9000 /sbin/launchd', ...rows, '  812   3.1  204800 /usr/sbin/mds_stores'].join('\n') + '\n', stderr: '' });
const sample = (out, platform = 'darwin') => fseventsdWarning({ sh: (cmd, args) => { assert.deepEqual([cmd, args], ['ps', ['-axo', 'pid=,pcpu=,rss=,comm=']]); return out; }, platform });

test('fseventsd: a sample at or above 50% CPU or 1 GiB resident is fseventsd-wedged, naming the readings, the thresholds and the reboot', () => {
  const wedged = sample(psOut(`   95 166.0 3145728 ${FSEVENTSD}`));
  assert.deepEqual(wedged, { code: 'fseventsd-wedged', detail: 'fseventsd (pid 95) is at 166% CPU and 3 GiB resident, at or above the wedge thresholds (50% CPU or 1 GiB resident): every file event costs more until it is cleared, and worktree installs and clean-ups make hundreds of thousands. sudo killall fseventsd and sudo launchctl kickstart -k system/com.apple.fseventsd fail under System Integrity Protection; reboot to clear it (docs/OPS-MENU.md, LOAD).' });
  assert.match(sample(psOut(`   95  50.0   20480 ${FSEVENTSD}`)).detail, /is at 50% CPU and 0\.02 GiB resident/, 'exactly 50% CPU');
  assert.match(sample(psOut(`   95   0.2 1048576 ${FSEVENTSD}`)).detail, /is at 0\.2% CPU and 1 GiB resident/, 'exactly 1 GiB, idle CPU');
  assert.equal(sample(psOut(`   95  49.9 1048575 ${FSEVENTSD}`)), null, 'below both thresholds');
  assert.equal(sample(psOut(`   95   0.4   10768 ${FSEVENTSD}`)), null, 'a healthy fseventsd idles');
  assert.equal(sample(psOut()), null, 'no fseventsd in the sample');
  assert.equal(sample({ code: 1, stdout: '', stderr: 'ps: denied' }), null, 'an unreadable sample warns of nothing');
  let ran = false;
  assert.equal(fseventsdWarning({ sh: () => { ran = true; return psOut(`   95 166.0 3145728 ${FSEVENTSD}`); }, platform: 'linux' }), null);
  assert.equal(ran, false, 'Linux has no fseventsd: no ps sample');
});

test('fseventsd: load check carries the warning in JSON and text, raises normal to warn and never refuses', async () => {
  const wedged = () => sample(psOut(`   95 166.0 3145728 ${FSEVENTSD}`));
  const json = await run(['check', '--json'], fine(), { fseventsd: wedged });
  assert.equal(json.code, 0);
  const parsed = JSON.parse(json.out);
  assert.equal(parsed.verdict, 'fit');
  assert.deepEqual([parsed.load.level, parsed.load.resource], ['warn', 'fseventsd-wedged']);
  assert.deepEqual(parsed.load.warn.map(w => w.code), ['fseventsd-wedged']);
  const text = await run(['check'], fine(), { fseventsd: wedged });
  assert.equal(text.code, 0);
  assert.match(text.out, /^LOAD check: fit\n {2}warn fseventsd \(pid 95\) is at 166% CPU and 3 GiB resident, .*reboot to clear it/m);
  const calm = JSON.parse((await run(['check', '--json'], fine(), { fseventsd: () => sample(psOut(`   95   0.4   10768 ${FSEVENTSD}`)) })).out);
  assert.deepEqual([calm.load.level, calm.load.warn], ['normal', []], 'below the thresholds: no warning');
  const linux = JSON.parse((await run(['check', '--json'], fine(), { fseventsd: () => sample(psOut(`   95 166.0 3145728 ${FSEVENTSD}`), 'linux') })).out);
  assert.deepEqual(linux.load.warn, [], 'a reading without fseventsd (Linux) warns of nothing');
  const busy = await run(['check', '--json'], changed(4, 'critical'), { fseventsd: wedged });
  const refused = JSON.parse(busy.out);
  assert.equal(busy.code, 1, 'memory still refuses');
  assert.deepEqual([refused.load.level, refused.refusals.map(r => r.resource)], ['critical', ['memory']], 'the warning never lowers or adds a refusal');
  assert.ok(refused.load.warn.some(w => w.code === 'fseventsd-wedged'));
});

test('load run options default to side or CHAIN program, allow zero wait and preserve argv', () => {
  assert.deepEqual(parseLoadRun(['--', 'env', 'X=a b', 'npm', 'test'], {}), { priority: 'side', wait: 30, command: ['env', 'X=a b', 'npm', 'test'] });
  assert.equal(parseLoadRun(['--', 'true'], { CHAIN_RUN_ID: 'unit' }).priority, 'program');
  assert.deepEqual(parseLoadRun(['--priority', 'side', '--wait', '0', '--', 'true'], { CHAIN_RUN_ID: 'unit' }), { priority: 'side', wait: 0, command: ['true'] });
});

test('load run cancels its group when the launcher dies, and a queued cancellation never runs', { timeout: 20000 }, async t => {
  const f = slotFixture(t), owner = f.start('cancelled');
  await until(() => f.started('cancelled'), 'cancellation command started');
  const queued = f.start('cancelled-waiter', ['--priority', 'program']);
  await until(() => queued.err().includes('Waiting'), 'cancellation waiter queued');
  queued.child.kill('SIGTERM'); assert.equal((await queued.done).code, 143);
  assert.equal(f.started('cancelled-waiter'), false);
  const pid = f.info('cancelled').pid;
  owner.child.kill('SIGKILL'); await owner.done;
  assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
  const next = f.start('next'); f.release('next'); assert.equal((await next.done).code, 0);
});

test('load run retains the slot for descendants after the immediate command exits', { timeout: 20000 }, async t => {
  const f = slotFixture(t);
  const parent = join(f.dir, 'parent.mjs');
  writeFileSync(parent, `import {spawn} from 'node:child_process'; const child=spawn(process.execPath,${JSON.stringify([f.stub, f.dir, 'descendant', '0'])},{stdio:'ignore'}); child.unref();`);
  const child = spawn(process.execPath, [join(ROOT, 'ops/load.mjs'), 'run', '--', process.execPath, parent], { cwd: f.dir, env: f.env, stdio: 'ignore' });
  const done = new Promise(resolve => child.once('exit', resolve));
  t.after(async () => { if (existsSync(f.dir)) f.release('descendant'); child.kill('SIGTERM'); await done; });
  await until(() => f.started('descendant'), 'descendant starts');
  const waiter = f.start('blocked-descendant', ['--wait', '.002']);
  assert.equal((await waiter.done).code, 3); assert.equal(f.started('blocked-descendant'), false);
  f.release('descendant'); assert.equal(await done, 0);
});

test('load run ignores stale waiter and gate identities after PID reuse', { timeout: 15000 }, async t => {
  const f = slotFixture(t);
  for (const name of ['gate', 'queue']) {
    mkdirSync(join(f.slot, name), { recursive: true });
    writeFileSync(join(f.slot, name, 'reused.json'), JSON.stringify({ id: 'reused', pid: process.pid, identity: 'old process start', choosing: true, ticket: 0, priority: 'program', enqueued: 1 }));
  }
  const next = f.start('reused', ['--wait', '.05']); f.release('reused');
  assert.equal((await next.done).code, 0, next.err());
});

test('load run shares live ownership across callers with different timezones and locales', { timeout: 20000 }, async t => {
  const f = slotFixture(t), first = f.start('tz-holder', [], 0, { TZ: 'UTC', LC_ALL: 'C' });
  await until(() => f.started('tz-holder'), 'timezone holder');
  const side = f.start('tz-side', ['--wait', '.1'], 0, { TZ: 'UTC', LC_ALL: 'C' });
  await until(() => side.err().includes('Waiting'), 'UTC queued');
  const program = f.start('tz-program', ['--priority', 'program', '--wait', '.1'], 0, { TZ: 'Australia/Sydney', LC_ALL: 'en_US.UTF-8' });
  await until(() => program.err().includes('Waiting'), 'different timezone queued');
  f.release('tz-holder'); f.release('tz-side'); f.release('tz-program');
  assert.equal((await first.done).code, 0);
  assert.equal((await program.done).code, 0, program.err());
  assert.equal((await side.done).code, 0, side.err());
  assert.ok(Number(readFileSync(join(f.dir, 'tz-program.end'))) <= f.info('tz-side').at);
});

test('load run reclaims a reused group identity without touching the unrelated live group', { timeout: 15000 }, async t => {
  const f = slotFixture(t), unrelated = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { detached: true, stdio: 'ignore', env: f.env });
  f.track(unrelated.pid);
  mkdirSync(f.slot, { recursive: true });
  writeFileSync(join(f.slot, 'holder.json'), JSON.stringify({ pid: unrelated.pid, group: unrelated.pid, identity: 'old process start', started: 1, priority: 'side', command: ['old'] }));
  const next = f.start('reused-group', ['--wait', '.025']); f.release('reused-group');
  assert.equal((await next.done).code, 0, next.err());
  assert.doesNotThrow(() => process.kill(unrelated.pid, 0));
});

test('load run reports its holder while metadata arbitration is blocked', { timeout: 15000 }, async t => {
  const f = slotFixture(t), gate = join(f.slot, 'gate'); mkdirSync(gate, { recursive: true });
  const self = readPs(process.pid, { fields: ['lstart'], env: { ...f.env, TZ: 'UTC' } });
  assert.equal(self.state, 'alive', self.detail);
  const identity = self.rows[0].lstart;
  const stalled = join(gate, 'stalled.json');
  writeFileSync(stalled, JSON.stringify({ id: 'stalled', pid: process.pid, identity, choosing: true, ticket: 0 }));
  const next = f.start('arbitration', ['--wait', '.025']); f.release('arbitration');
  await until(() => next.err().includes('Waiting'), 'arbitration reports before expiry');
  rmSync(stalled, { force: true });
  assert.equal((await next.done).code, 0, next.err());
});

for (const [label, readerAt, age, laterAge] of [
  ['120s initial age', 1120000, '120s', '180s'],
  ['just before the 130s boundary', 1129999, '129s', '189s'],
  ['130s boundary regression', 1130000, '130s', '190s'],
]) test(`load run wait notices: ${label} reports immediately and only once each minute`, t => {
  let now = readerAt;
  // Only the holder-age reader is controlled; cadence keeps its separate at clock.
  t.mock.method(Date, 'now', () => now);
  const holder = { pid: 42, priority: 'program', started: 1000000, command: ['npm', 'test'] };
  const first = loadWaitNotice(holder, { at: 100 });
  assert.deepEqual(first, { text: `Waiting for heavy slot: held by pid 42, program, ${age}, npm test`, nextReport: 60100 });
  now = readerAt + 59999;
  assert.equal(loadWaitNotice(holder, { at: 60099, nextReport: first.nextReport }), null);
  now = readerAt + 60000;
  assert.deepEqual(loadWaitNotice(holder, { at: 60100, nextReport: first.nextReport }), {
    text: `Waiting for heavy slot: held by pid 42, program, ${laterAge}, npm test`, nextReport: 120100,
  });
});

test('load run wait notices: absent holder reports queue arbitration on the same cadence', () => {
  const text = 'Waiting for heavy slot: held by queue arbitration (no current holder)';
  const first = loadWaitNotice(null, { at: 100 });
  assert.deepEqual(first, { text, nextReport: 60100 });
  assert.equal(loadWaitNotice(null, { at: 60099, nextReport: first.nextReport }), null);
  assert.deepEqual(loadWaitNotice(null, { at: 60100, nextReport: first.nextReport }), { text, nextReport: 120100 });
});

test('load run keeps ownership through TERM-resistant command escalation', { timeout: 20000 }, async t => {
  const f = slotFixture(t);
  writeFileSync(f.stub, "process.on('SIGTERM',()=>{});\n" + readFileSync(f.stub, 'utf8'));
  const owner = f.start('resistant'); await until(() => f.started('resistant'), 'TERM-resistant command');
  owner.child.kill('SIGTERM');
  const waiting = f.start('escalation-wait', ['--wait', '.002']);
  assert.equal((await waiting.done).code, 3); assert.equal(f.started('escalation-wait'), false);
  assert.equal((await owner.done).code, 137);
  const next = f.start('after-escalation'); f.release('after-escalation'); assert.equal((await next.done).code, 0);
});

test('load run fails closed when its process table cannot be read', { timeout: 15000 }, async t => {
  const f = slotFixture(t), bin = join(f.dir, 'bin'); mkdirSync(bin);
  writeFileSync(join(bin, 'ps'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  const owner = f.start('ps-holder'); await until(() => f.started('ps-holder'), 'holder before ps failure');
  const before = f.holder();
  const failed = f.start('ps-failed', [], 0, { PATH: `${bin}:${f.env.PATH}` });
  assert.equal((await failed.done).code, 2); assert.equal(f.started('ps-failed'), false);
  assert.equal(f.holder().id, before.id); assert.doesNotThrow(() => process.kill(f.info('ps-holder').pid, 0));
  f.release('ps-holder'); await owner.done;
});

test('load run lowers side priority relative to an already-nice launcher', { timeout: 15000 }, async t => {
  const f = slotFixture(t), child = f.start('already-nice', ['--priority', 'side'], 0, { SLOT_TEST_NICE: '12' });
  await until(() => f.started('already-nice'), 'already-nice command');
  const priority = f.info('already-nice');
  assert.ok(Number.isFinite(priority.parentNice), 'the live supervisor must have a measured priority');
  assert.equal(priority.nice, Math.min(process.platform === 'darwin' ? 20 : 19, priority.parentNice + 10), `side niceness ${priority.nice}, inherited ${priority.parentNice}`);
  t.diagnostic(`already-nice side ${priority.nice}, inherited ${priority.parentNice}`);
  f.release('already-nice'); assert.equal((await child.done).code, 0);
});

// ── HOME's headroom: the last hour in a few numbers, written beside the menu's row ──

test('loadHeadroom buckets the last hour of samples, leaves empty buckets null and splits CPU by owner', () => {
  const at = 10 * 3600000, minute = 60000;
  const samples = [
    { at: at - 2 * 3600000, cpu_idle_pct: 0, memory: { level: 4 } },           // older than an hour: left out
    { at: at - 59 * minute, cpu_idle_pct: 90, memory: { level: 1 } },
    { at: at - 58 * minute, cpu_idle_pct: 70, memory: { level: 2 } },
    { at: at - 1 * minute, cpu_idle_pct: 40, memory: { level: 1 } },
    { at: at + minute, cpu_idle_pct: 0, memory: { level: 4 } },                 // future: left out
  ];
  const reading = { ...fine(), at, cpu_idle_pct: 39, cpu_load1: 4.9, cpu_cores: 8 };
  const sample = { units: [{ id: 'u1', load: { cpu_cores: 3.04 } }, { id: 'u2', load: { value: null, reason: 'gone' } }], untracked: { cpu_cores: 1.26 } };
  const h = loadHeadroom(reading, samples, sample, { at, thresholds: T, holder: null });
  assert.equal(h.version, 1);
  assert.equal(h.cpu.spark.length, 15);
  assert.deepEqual([h.cpu.spark[0], h.cpu.spark[1], h.cpu.spark[14]], [20, null, 60], 'mean busy per bucket; an empty bucket is null');
  assert.deepEqual([h.memory.spark[0], h.memory.spark[14]], [2, 1], 'the worst memory level per bucket');
  assert.deepEqual([h.cpu.busy_pct, h.cpu.load1, h.cpu.cores, h.memory.name], [61, 4.9, 8, 'normal']);
  assert.deepEqual(h.owners, { programs_cores: 3, other_cores: 1.3 });
  assert.deepEqual(h.verdict, { level: 'normal', resource: 'memory' });
  assert.equal(loadHeadroom(reading, [], { units: [], untracked: { value: null } }, { at }).owners, null, 'unknown untracked load is not zero');
});

test('slotHolder names the heavy slot only while its process is in the build\'s process table', t => {
  const dir = mkdtempSync(join(tmpdir(), 'load-slot-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'holder.json');
  assert.equal(slotHolder([{ pid: 7 }], { file }), null, 'no file, no holder');
  writeFileSync(file, JSON.stringify({ pid: 7, priority: 'side', started: 5, command: ['npm', 'test'] }));
  assert.deepEqual(slotHolder([{ pid: 7 }], { file }), { command: 'npm test', priority: 'side', started: 5 });
  assert.equal(slotHolder([{ pid: 8 }], { file }), null, 'a holder whose process is gone is stale');
  assert.equal(slotHolder(null, { file }), null, 'no process table, no claim');
  writeFileSync(file, '{ broken');
  assert.equal(slotHolder([{ pid: 7 }], { file }), null);
});

test('the menu\'s pane build writes load.headroom.json beside its row, from the samples it already holds', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'load-headroom-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const rowFile = join(dir, 'load.row.new');
  const reading = { ...fine(), at: 1, cpu_idle_pct: 25 };
  const r = await run(['--pane', '--row-file', rowFile], reading, { record: sample => [sample] });
  assert.equal(r.code, 0, r.err);
  assert.ok(existsSync(rowFile));
  const h = JSON.parse(readFileSync(join(dir, 'load.headroom.json'), 'utf8'));
  assert.equal(h.cpu.busy_pct, 75);
  assert.equal(h.memory.name, 'normal');
  assert.deepEqual(readdirSync(dir).sort(), ['load.headroom.json', 'load.row.new'], 'no temporary file left behind');
  const plainPane = await run(['--pane'], reading);
  assert.equal(plainPane.code, 0, 'without a row file nothing extra is written');
});

const strayProc = (pid, cwd, command = 'node forgotten.mjs', ppid = 1, elapsed_s = 172800) => ({ pid, ppid, cwd, command, elapsed_s, cpu: 0 });
const strayMemory = keys => new Map(keys.map(key => [key, { bytes: 1024 ** 3, includes_compressed: true, source: 'fixture footprint including compressed pages' }]));

test('strays: aged idle processes nothing owns are named, live work never is', async () => {
  const processes = [strayProc(20, '/gone', 'node load.mjs', 10), strayProc(10, '/gone', 'shell', 1),
    strayProc(30, '/gone'), strayProc(31, '/gone', 'node child', 20), strayProc(32, '/live'),
    strayProc(33, '/gone', 'node young', 1, 60), strayProc(40, '/live', 'claude'), strayProc(41, '/gone', 'node owned', 40),
    strayProc(50, '/gone', 'Chrome --remote-debugging-port=9222 --user-data-dir="/tmp/agent-jobs/old/profile"'),
    strayProc(51, '/live', 'Chrome --remote-debugging-port=9222 --user-data-dir=/tmp/jobs/live/profile'),
    strayProc(60, '/live', '/Applications/Docker.app/Contents/MacOS/com.docker.virtualization')];
  const containers = [{ id: 'old', name: 'forgotten', age_s: 172800, running: false },
    { id: 'owned', name: 'owned', age_s: 172800, owner_pid: 40 }, { id: 'young', age_s: 10 },
    { id: 'mounted', age_s: 172800, folders: ['/live'] }];
  const options = { procs: () => processes, containers: () => containers, memory: () => strayMemory([30, 50, 60, 'container:old']),
    folder: path => path === '/live' || path.includes('/live/') ? 'live' : 'gone', self: 20 };
  const r = await run(['strays', '--json'], fine(), { strays: () => readStrays(options), kill: () => assert.fail('read-only') });
  assert.equal(r.code, 0);
  const report = JSON.parse(r.out);
  assert.deepEqual(report.rows.map(r => [r.class, r.pid ?? r.name, r.age_s, r.memory_bytes]), [
    ['deleted-folder', 30, 172800, 1024 ** 3], ['debug-browser', 50, 172800, 1024 ** 3],
    ['runtime-vm', 60, 172800, 1024 ** 3], ['container', 'forgotten', 172800, 1024 ** 3]]);
  assert.equal(report.memory_bytes, 4 * 1024 ** 3);
  assert.ok(report.rows.every(r => /compressed/.test(r.memory_source)));
  const active = readStrays({ ...options, containers: () => [{ ...containers[0], running: true }] });
  assert.ok(!active.rows.some(r => r.class === 'runtime-vm'));
  assert.equal((await run(['strays', '--kill', '30'], fine(), { kill: () => assert.fail('read-only') })).code, 2);
});

test('strays probes: missing or timed-out containers and unreadable folders are reported; RSS never substitutes', async () => {
  for (const reason of ['docker: ENOENT', 'docker: ETIMEDOUT']) {
    const containers = readStrayContainers({ sh: () => ({ code: 1, stdout: '', stderr: reason }) });
    const report = readStrays({ procs: () => [strayProc(30, '/denied'), strayProc(31, '/gone')], containers: () => containers,
      memory: () => readFootprints({ platform: 'linux' }), self: 99,
      folder: path => { if (path === '/denied') throw new Error('EACCES'); return 'gone'; } });
    assert.deepEqual(report.rows.map(r => [r.pid, r.memory_bytes]), [[31, null]]);
    assert.match(report.rows[0].memory_reason, /unavailable on linux/);
    assert.ok(report.omitted.some(r => r.class === 'containers' && r.reason.includes(reason)));
    assert.ok(report.omitted.some(r => r.reason.includes('EACCES')));
  }
  const denied = readStrays({ procs: () => ({ value: null, reason: 'ps: denied' }), containers: () => [], memory: () => new Map() });
  assert.equal(denied.count, 0); assert.match(denied.omitted[0].reason, /ps: denied/);
  const footprints = readFootprints({ platform: 'darwin', sh: () => ({ code: 0, stdout: 'PID MEM CMPRS\n30 4.6G 3G\n31 634M+ 10M\n', stderr: '' }) });
  const report = straysPlan([strayProc(30, '/gone')], { self: 99, folder: () => 'gone', memory: footprints, containers: [] });
  assert.equal(report.memory_bytes, 4.6 * 1024 ** 3, 'MEM includes CMPRS already: never add twice');
  assert.match(readFootprints({ platform: 'darwin', sh: () => ({ code: 1, stderr: 'denied' }) }).reason, /denied/);
});

test('a refused load check says what strays hold', async () => {
  const report = straysPlan([strayProc(30, '/gone')], { self: 99, folder: () => 'gone', memory: strayMemory([30]), containers: [] });
  const strays = () => report;
  let r = await run(['check', '--mem-gb', '9'], fine(), { strays });
  assert.equal(r.code, 1); assert.match(r.out, /1 strays hold 1.00 GB measured; orbit load strays lists them/);
  r = await run(['check', '--mem-gb', '8'], fine(), { strays: () => assert.fail('fits need no probe') });
  assert.equal(r.code, 0); assert.doesNotMatch(r.out, /strays/);
  r = await run(['check', '--cpu', '9'], fine(), { strays: () => assert.fail('CPU-only refusal needs no probe') });
  assert.equal(r.code, 1); assert.doesNotMatch(r.out, /strays/);
  r = await run(['check', '--mem-gb', '9'], fine(), { strays: () => readStrays({ procs: () => ({ value: null, reason: 'denied' }), containers: () => ({ value: null, reason: 'missing' }), memory: () => new Map() }) });
  assert.equal(r.code, 1); assert.doesNotMatch(r.out, /strays/);
  r = await run(['check', '--json', '--mem-gb', '9'], fine(), { strays });
  assert.equal(JSON.parse(r.out).strays.memory_bytes, 1024 ** 3);
});

test('strays command runs in a scratch adopted project through process boundaries', t => {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-strays-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  adoptFixture(dir);
  const home = join(dir, 'home'), bins = join(dir, 'bin');
  mkdirSync(home); mkdirSync(bins);
  const env = { ...withoutOrbitEnv(), HOME: home, PATH: `${bins}:${dirname(process.execPath)}:/usr/bin:/bin` };
  assert.equal(spawnExited('git', ['init', '-q', dir], { cwd: dir, env }).status, 0); hermeticGit(dir, { env });
  const script = `#!${process.execPath}\nimport { basename } from 'node:path';\nconst cmd = basename(process.argv[1]);\nif (cmd === 'ps') console.log('999999 1 0.0 2-00:00:00 node forgotten.mjs');\nelse if (cmd === 'lsof') console.log('p999999\\nn${dir}/gone');\nelse if (cmd === 'readlink') console.log(process.argv[2] === '-f' ? '${ROOT}/bin/orbit' : '${dir}/gone (deleted)');\nelse if (cmd === 'top') console.log('PID MEM CMPRS\\n999999 1G 200M');\nelse { console.error('docker missing'); process.exitCode = 1; }\n`;
  for (const cmd of ['ps', 'lsof', 'readlink', 'top', 'docker']) { const path = join(bins, cmd); writeFileSync(path, script); chmodSync(path, 0o755); }
  const r = spawnExited(process.execPath, [join(ROOT, 'ops/load.mjs'), 'strays', '--json'], { cwd: dir, env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const result = JSON.parse(r.stdout);
  assert.deepEqual(result.rows.map(r => [r.class, r.pid, r.age_s]), [['deleted-folder', 999999, 172800]]);
  assert.ok(result.omitted.some(r => r.class === 'containers' && /missing/.test(r.reason)));
  const help = spawnExited(join(ROOT, 'bin/orbit'), ['load', '--help'], { cwd: dir, env, encoding: 'utf8' });
  assert.equal(help.status, 0, help.stderr); assert.match(help.stdout, /orbit load strays/);
});

test('container inspection preserves live ownership and reports malformed inspection', () => {
  const at = Date.parse('2026-01-03T00:00:00Z');
  const inspect = [{ Id: 'abc', Name: '/forgotten', Created: '2026-01-01T00:00:00Z', State: { Running: true },
    Config: { Labels: { 'orbit.session.pid': '40' } }, Mounts: [{ Type: 'bind', Source: '/live' }] }];
  // Supply a local context independent of this test runner's Docker environment.
  const prior = process.env.DOCKER_HOST;
  try {
    delete process.env.DOCKER_HOST;
    const sh = (_cmd, args) => ({ code: 0, stderr: '', stdout: args[0] === 'context' ? '[{"Endpoints":{"docker":{"Host":"unix:///tmp/fixture.sock"}}}]' : args.includes('ps') ? 'abc\n' : JSON.stringify(inspect) });
    const containers = readStrayContainers({ sh, at });
    assert.deepEqual(containers, [{ id: 'abc', name: 'forgotten', age_s: 172800, running: true, owner_pid: 40, owner_unknown: false, folders: ['/live'] }]);
    const report = straysPlan([strayProc(40, '/live', 'claude')], { containers, self: 99, folder: () => 'live' });
    assert.equal(report.count, 0);
    const broken = readStrayContainers({ sh: (_cmd, args) => args.includes('inspect') && args[0] !== 'context' ? { code: 0, stdout: 'not JSON', stderr: '' } : sh(_cmd, args), at });
    assert.equal(broken.value, null); assert.match(broken.reason, /containers/);
  } finally { if (prior === undefined) delete process.env.DOCKER_HOST; else process.env.DOCKER_HOST = prior; }
});

test('strays process probe tolerates one missing aged cwd and skips young folder probes', () => {
  const processes = readProcs({ platform: 'darwin', minCpu: 0, minAge: 86400, partial: true, sh: (cmd, args) => {
    if (cmd === 'ps') return { code: 0, stdout: '30 1 0.0 2-00:00:00 node old\n31 1 0.0 2-00:00:00 node denied\n32 1 0.0 00:01 node young\n', stderr: '' };
    // A process boundary: lsof cannot describe a process which disappeared or denied access.
    return { code: 1, stdout: 'p30\nn/gone\n', stderr: 'cwd unavailable for one pid' };
  } });
  const report = straysPlan(processes, { self: 99, folder: () => 'gone', containers: [], memory: strayMemory([30]) });
  assert.deepEqual(report.rows.map(r => [r.pid, r.memory_bytes]), [[30, 1024 ** 3]]);
  assert.ok(report.omitted.some(r => /working folder unavailable/.test(r.reason)));
});
