// The interaction budgets of Ops and BACKLOG (docs/OPS-MENU.md, "Grouped Ops menu" and "BACKLOG"; the measurements
// and causes in docs/research/ops-latency.md; RS-MVPW6JO1HOOD). Every budget is an operator decision of 2026-10-27,
// wall-clock on an idle machine, the median of at least 20 runs, and each case prints the baseline it replaced
// (the parent commit's path, still present where it serves another route) beside the number it measured:
//   Ops cursor move      the focus binding's handler (ops_view.sh focus) starts no node and finishes in under 25 ms
//   BACKLOG lens switch  tab and shift-tab (ops_view.sh lens over the files each draw leaves) draw in under 60 ms
//   BACKLOG row preview  the preview (ops_view.sh task over the same files) draws in under 60 ms, the map's too
//   PULL and UPDATE      opening Ops publishes PULL from the local refs and UPDATE from the installed-copy cache
//                        before any fetch, and a fresh fetch reaches the menu within the fetch's own time plus one
//                        second; the parent commit's builder ordering (UPDATE's fetch, then the project's, then
//                        publish) is shown to exceed that on the same held-fetch fixture
// Budgets remain idle budgets. Every synchronous sample has independent no-op Node controls on both sides;
// freshness uses nonblocking controls throughout each fetch-end-to-publication interval. Neither startup load,
// CI nor an environment override can excuse an idle overrun. Raw timings and normalized timings are reported.
import './helpers/ansi-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { writeBacklogFixture, fixtureTaskId } from './helpers/latency-backlog-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { ownedProcesses } from './helpers/owned-processes.mjs';
import { aggregate, publish } from '../ops/for_you.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { median, sampleCalibration, timed, timedCalibrated, assertBudget, withFreshnessControls, intervalCalibration } from './helpers/latency-calibration.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const OPS = join(ROOT, 'ops');
const VIEW = join(OPS, 'ops_view.sh');
const MENU = readFileSync(join(OPS, 'ops_menu.zsh'), 'utf8');
const BACKLOG = readFileSync(join(OPS, 'backlog.zsh'), 'utf8');
const VIEW_SRC = readFileSync(VIEW, 'utf8');
const NO_ZSH = spawnSync('sh', ['-c', 'command -v zsh']).status === 0 ? false : 'zsh is not installed here (the CI runner); the source-level pins and sh timings still run';
const BUDGET = { focus: 25, lens: 60, preview: 60, fresh: 1000 };   // ms; operator decisions of 2026-10-27
const RUNS = 25;
const body = (src, name) => src.match(new RegExp(`^${name}\\(\\) \\{[^\\n]*\\n([\\s\\S]*?)^\\}$`, 'm'))?.[1] ?? assert.fail(`defines ${name}()`);
const plain = (s) => String(s).replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('preview timing calibration follows contention after startup and still rejects slow idle previews', () => {
  const samples = (elapsed, before, after = before) => Array.from({ length: RUNS }, () => ({ elapsed, before, after }));
  const accepts = (initial, rows) => {
    const calibration = sampleCalibration({ initial, samples: rows });
    return median(rows.map(s => s.elapsed)) < BUDGET.preview * calibration.scale
      && calibration.normalizedMedian < BUDGET.preview;
  };
  // The incident's 78 ms startup / 71.4 ms map preview; independent no-op controls are deliberately synthetic.
  // The 189.2 ms legacy map renderer is NOT a calibration sample: it includes rendering work.
  assert.ok(accepts(78, samples(71.4, 180)), '71.4 ms preview with 180 ms contemporaneous controls: contention after the 78 ms startup');
  assert.ok(accepts(78, samples(26.4, 78)), 'the regular preview remains within the idle budget');
  assert.ok(!accepts(78, samples(71.4, 78)), 'the same slow preview with idle controls is a regression');
  assert.ok(!accepts(250, samples(71.4, 78)), 'startup contention must not excuse a later idle regression');
  assert.ok(!accepts(78, samples(60, 78)), 'the idle limit remains strictly under 60 ms');
  assert.ok(!accepts(78, samples(121, 180)), 'a preview can still exceed its budget under contention');
  assert.ok(!accepts(78, samples(71.4, 180, 78)), 'one slow adjacent control does not establish sustained contention');
  assert.ok(!accepts(78, samples(71.4, 78, 180)), 'the conservative rule also holds when load rises');
  const changing = [...samples(40, 78).slice(0, 12), ...samples(100, 180).slice(0, 13)];
  assert.ok(accepts(78, changing), 'load can rise within the measured series');
  // Aggregating preview times and controls separately would accept this: raw median 100 < 60 * median scale 2.
  const mismatched = [...samples(100, 78).slice(0, 12), ...samples(130, 180).slice(0, 12), ...samples(40, 180).slice(0, 1)];
  assert.ok(!accepts(78, mismatched), 'each preview must retain its own controls before taking the median');
});

test('preview timing calibration rejects missing or invalid timing samples', () => {
  const rows = () => Array.from({ length: RUNS }, () => ({ elapsed: 26.4, before: 78, after: 78 }));
  for (const samples of [undefined, [], rows().slice(0, 19), Array(RUNS)]) {
    assert.throws(() => sampleCalibration({ initial: 78, samples }), /timing calibration/);
  }
  for (const key of ['elapsed', 'before', 'after']) {
    for (const value of [undefined, null, NaN, Infinity, -1, 0, '180']) {
      const samples = rows(); samples[12][key] = value;
      assert.throws(() => sampleCalibration({ initial: 78, samples }), /expected a finite positive timing sample/);
    }
  }
});

test('preview timing calibration brackets every preview and rejects a failed control subprocess', () => {
  const calls = [], options = { env: { PATH: '/no-node' } };
  const measure = (n, cmd, args, opts) => {
    calls.push(cmd);
    assert.equal(n, 1);
    if (cmd === process.execPath) {
      assert.deepEqual(args, ['-e', '0']);
      assert.equal(opts, undefined, 'independent controls do not use the preview node shim');
    } else assert.equal(opts, options);
    return { median: cmd === process.execPath ? 180 : 71.4, last: { status: 0, stdout: 'preview' } };
  };
  const result = timedCalibrated(RUNS, 'sh', ['preview'], options, measure);
  assert.deepEqual(calls, [process.execPath, ...Array.from({ length: RUNS }, () => ['sh', process.execPath]).flat()]);
  assert.equal(result.median, 71.4, 'raw timing retained');
  assert.equal(result.calibration.scale, 2);
  assert.equal(result.calibration.normalizedMedian, 35.7);
  assert.equal(result.last.stdout, 'preview');
  for (const last of [{ status: 1, stderr: 'failed' }, { status: null, signal: 'SIGTERM' }, { error: new Error('ENOENT') }]) {
    for (const failAt of [0, 2]) {
      let call = 0;
      assert.throws(() => timedCalibrated(RUNS, 'sh', [], options, () => ({ median: 180,
        last: call++ === failAt ? last : { status: 0 } })), /calibration subprocess failed/);
    }
  }
});

const ms = (x) => `${x.toFixed(1)} ms`;
function report(path, baseline, result, budget) {
  const scale = result.calibration.scale;
  const line = `${path}: baseline ${ms(baseline.median)} (min ${ms(baseline.min)}) → ${ms(result.median)} (min ${ms(result.min)}, max ${ms(result.max)}), budget ${budget} ms${scale !== 1 ? ` ×${scale} here` : ''}`;
  console.log(`  ${line}`);
  if (result.calibration) console.log(`  timing calibration: local control ${ms(result.calibration.nodeStart)}, normalized median ${ms(result.calibration.normalizedMedian)}; idle budget ${budget} ms`);
  return line;
}
/** A node that must never run: first on PATH, it records the call and fails. */
function nodeShim(dir) {
  const bin = join(dir, 'bin'); mkdirSync(bin, { recursive: true });
  const log = join(dir, 'node-calls.log');
  writeFileSync(join(bin, 'node'), `#!/bin/sh\nprintf '%s\\n' "$*" >> ${JSON.stringify(log)}\nexit 97\n`);
  chmodSync(join(bin, 'node'), 0o755);
  return { env: hermeticEnv({ PATH: `${bin}:${process.env.PATH}` }), calls: () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []) }; // path-allow: sh, sed and awk render cached panes while node is a refusal stub
}

test('sibling timing calibration follows rising load after calibration', () => {
  for (const budget of [BUDGET.focus, BUDGET.lens, BUDGET.preview]) {
    const samples = Array.from({ length: RUNS }, () => ({ elapsed: budget * 1.2, before: 180, after: 180 }));
    assertBudget({ median: budget * 1.2, calibration: sampleCalibration({ initial: 78, samples }) }, budget, 'later contention');
  }
});

test('sibling timing calibration rejects an idle overrun after falling load', () => {
  for (const budget of [BUDGET.focus, BUDGET.lens, BUDGET.preview]) {
    const samples = Array.from({ length: RUNS }, () => ({ elapsed: budget * 1.2, before: 78, after: 78 }));
    assert.throws(() => assertBudget({ median: budget * 1.2, calibration: sampleCalibration({ initial: 250, samples }) }, budget, 'later idle'), /exceeds/);
  }
});

test('sibling timing calibration rejects idle overruns and invalid or failed synchronous controls', () => {
  for (const budget of [BUDGET.focus, BUDGET.lens, BUDGET.preview]) {
    const rows = () => Array.from({ length: RUNS }, () => ({ elapsed: budget * 1.2, before: 78, after: 78 }));
    const result = { median: budget * 1.2, calibration: sampleCalibration({ samples: rows() }) };
    assert.throws(() => assertBudget(result, budget, 'idle'), /exceeds/);
    assert.throws(() => assertBudget({ median: budget, calibration: { scale: 1, normalizedMedian: budget } }, budget, 'boundary'), /exceeds/);
    for (const samples of [undefined, [], rows().slice(0, 19), Array(RUNS)]) {
      assert.throws(() => sampleCalibration({ samples }), /timing calibration/);
    }
    for (const key of ['before', 'after']) for (const value of [undefined, null, NaN, Infinity, 0, -1, '180']) {
      const samples = rows(); samples[12][key] = value;
      assert.throws(() => sampleCalibration({ samples }), /finite positive/);
    }
  }
  for (const bad of [undefined, { median: 180 }, { median: 180, last: { status: 1 } },
    { median: 180, last: { status: null, signal: 'SIGTERM' } }, { median: NaN, last: { status: 0 } }]) {
    for (const failAt of [0, 2, RUNS * 2]) {
      let call = 0;
      assert.throws(() => timedCalibrated(RUNS, 'sh', [], {}, () => call++ === failAt ? bad
        : { median: 78, last: { status: 0 } }), /calibration/);
    }
  }
});

test('Ops attention, source and PROGRAMS panes read published files without node, under 60 ms per focus', t => {
  const c = realpathSync(mkdtempSync(join(tmpdir(), 'ops-latency-pane-')));
  t.after(() => rmSync(c, { recursive: true, force: true }));
  const now = Date.now(), source = data => ({ capturedAt: now, available: true, data });
  const sources = { queue: source('fix checks failed'), memory: source('20 20 0'),
    agents: source({ agents: [], worktrees: [] }) };
  mkdirSync(join(c, 'local'));
  writeFileSync(join(c, 'local/sources.json'), JSON.stringify(sources));
  writeFileSync(join(c, 'pane.size'), '60 20\n');
  const snapshot = aggregate(sources, { now });
  snapshot.items.unshift({ id: '__for_you_agent_fixture__', kind: 'agent', tool: 'codex', taskId: 'T-1', title: 'Fixture', worktree: '/fixture', status: 'waiting' });
  publish(c, snapshot);
  for (const key of ['__backlog__', '__worktrees__', '__memory__', '__batch__']) {
    writeFileSync(join(c, `pane.${key}`), Array.from({ length: 60 }, (_, i) => `line ${i + 1}`).join('\n') + '\n');
  }
  writeFileSync(join(c, 'gen.__batch__'), '1\n');
  const shim = nodeShim(c), env = { ...shim.env, FZF_PREVIEW_LINES: '20', FZF_PREVIEW_COLUMNS: '60', OPS_NOW_MS: String(now) };
  for (const key of [...snapshot.items.map(i => i.id), '__backlog__', '__worktrees__', '__memory__', ...(!NO_ZSH ? ['__batch__'] : [])]) {
    const result = timedCalibrated(RUNS, 'sh', [VIEW, 'pane', c, key], { env });
    assert.equal(result.last.status, 0, result.last.stderr);
    assert.ok(result.last.stdout.length, key);
    const before = key === '__batch__' ? 391.7 : key.startsWith('__for_you_') ? 154.6
      : key === '__backlog__' ? 172.2 : key === '__worktrees__' ? 190.7 : 292.9;
    console.log(`  Ops ${key} pane: pre-change path median ${ms(before)} → ${ms(result.median)} (min ${ms(result.min)}, max ${ms(result.max)}), budget 60 ms ×${result.calibration.scale}; local control ${ms(result.calibration.nodeStart)}, normalized ${ms(result.calibration.normalizedMedian)}; ${RUNS} runs`);
    assertBudget(result, 60, key);
  }
  if (!NO_ZSH) {
    const move = timedCalibrated(RUNS, 'zsh', ['-f', join(OPS, 'program_viewport.zsh'), 'move', c, '__batch__', 'down'], { env });
    assert.equal(move.last.status, 0, move.last.stderr);
    assert.equal(move.last.stdout, 'refresh-preview\n');
    console.log(`  Ops PROGRAMS scroll key: ${ms(move.median)} (25 runs), control ${ms(move.calibration.nodeStart)}, normalized ${ms(move.calibration.normalizedMedian)}; no node`);
    assertBudget(move, 60, 'PROGRAMS scroll');
  }
  assert.deepEqual(shim.calls(), [], 'no node in any focus or scroll key');
});

// ── Ops cursor move ──

// An Ops menu snapshot with every section: an attention row (FOR YOU), WORK, MAINTAIN with NOT LANDED and UPDATE,
// CONFIG with YOLO, as ops_view.sh rows groups them, with spacers (room for all rows).
function menuFixture(t) {
  const c = realpathSync(mkdtempSync(join(tmpdir(), 'ops-latency-menu-')));
  t.after(() => rmSync(c, { recursive: true, force: true }));
  writeFileSync(join(c, 'update.row'), '7 0 100\n');
  writeFileSync(join(c, 'yolo.row'), 'off\n');
  writeFileSync(join(c, 'for_you.rows'), '__for_you_agent_fixture__\t✋  waiting on you\n');
  const r = spawnExited('sh', [VIEW, 'rows', '3', '0', 'on', '2', '', '', '', '', '', c], { encoding: 'utf8', env: hermeticEnv({ ORBIT_BASE: 'staging', ORBIT_MAIN: join(c, 'checkout'), HOME: c, OPS_LIST_COLUMNS: '78', OPS_LIST_LINES: '60' }) });
  assert.equal(r.status, 0, r.stderr);
  writeFileSync(join(c, 'menu.on'), r.stdout);
  const rows = r.stdout.trimEnd().split('\n').map((l) => l.split('\t')[0]);
  for (const id of ['__sep_for_you__', '__for_you_agent_fixture__', '__sep_work__', '__spacer_work__', '__sep_maintain__', '__stranded__', '__update__', '__sep_config__', '__yolo__']) assert.ok(rows.includes(id), `${id} in the snapshot`);
  return { c, rows, snapshot: join(c, 'menu.on') };
}

test('Ops cursor move: the focus binding is sh and awk (no node), and its handler finishes under 25 ms per move', (t) => {
  // the wiring: the focus binding names ops_view.sh focus, whose body starts no node; the node navigation stays
  // for enter (accept) and a reload that left a row to restore
  const binds = body(MENU, '_ops_menu_bindings');
  const focusBind = binds.split('\n').find((l) => l.includes('focus:transform'));
  assert.ok(focusBind, 'a focus binding');
  assert.match(focusBind, /focus:transform\(\$view focus \$\{\(q\)c\} \{1\} \\"\\\$FZF_POS\\" \{\*f\}\)/);
  assert.doesNotMatch(focusBind, /node|navigate/, 'the focus binding is never the node transform');
  const focus = VIEW_SRC.match(/^focus\(\) \{[\s\S]*?^\}/m)?.[0] ?? assert.fail('ops_view.sh defines focus()');
  assert.doesNotMatch(focus, /\bnode\b/, 'ops_view.sh focus starts no node');
  assert.match(focus, /\bawk\b/, 'the divider rule runs in awk over the displayed snapshot');
  assert.match(VIEW_SRC, /^  pick\|focus\|navigate\|prepare_reload\|restore\|tick\|log\|regen\|keys\|lens\|task\) "\$cmd" "\$@" ;;$/m, 'the cursor path never sources style.sh (20 ms of command substitutions per sh start)');
  assert.match(body(VIEW_SRC, 'restore'), /if \[ ! -f "\$1\/menu\.restore" \]; then focus "\$1"/, 'a reload with nothing to restore takes the same path');
  assert.match(body(VIEW_SRC, 'prepare_reload'), /cut -f1 "\$3"\)" = "\$\(cut -f1 "\$1\/menu\.on"/, 'the tick starts no node for a reload that keeps every id (the PULL flash)');
  // the handler, over the fixture snapshot: the same positions the node navigation gives, with node shimmed to fail
  const { c, rows, snapshot } = menuFixture(t);
  const shim = nodeShim(c);
  const sep = rows.indexOf('__sep_maintain__'), after = rows.findIndex((id, i) => i > sep && !/^__(sep|spacer)_/.test(id));
  const before = rows.slice(0, sep).reverse().findIndex((id) => !/^__(sep|spacer)_/.test(id));
  const run = (id, pos, action, env = shim.env) => spawnExited('sh', [VIEW, 'focus', c, id, String(pos), snapshot], { encoding: 'utf8', env: { ...env, FZF_ACTION: action } });
  assert.equal(run('__sep_maintain__', sep + 1, 'down').stdout, `pos(${after + 1})\n`, 'down off a divider: the next action row');
  assert.equal(run('__sep_maintain__', sep + 1, 'up').stdout, `pos(${sep - before})\n`, 'up off a divider: the previous action row');
  assert.equal(run('__sep_for_you__', 1, 'up').stdout, 'pos(2)\n', 'nothing above the first divider: the other way');
  assert.equal(run(rows.at(-1), rows.length, 'last').stdout, '', 'an action row: nothing to do');
  assert.deepEqual(shim.calls(), [], 'no node ran');
  for (const [id, pos] of rows.map((id, i) => [id, i + 1])) {
    const r = run(id, pos, 'down');
    assert.equal(r.status, 0, `${id}: ${r.stderr}`);
    const legacy = spawnSync('sh', [VIEW, 'navigate', c, 'focus', id, String(pos), snapshot], { encoding: 'utf8', env: hermeticEnv({ FZF_ACTION: 'down' }) });
    assert.equal(r.stdout, legacy.stdout, `${id}: the same position as menu_sections.mjs navigation`);
  }
  // the budget: the median of RUNS moves onto a divider (the costly case) and onto an action row
  const baseline = timed(RUNS, 'sh', [VIEW, 'navigate', c, 'focus', '__sep_maintain__', String(sep + 1), snapshot], { env: hermeticEnv({ FZF_ACTION: 'down' }) });
  const divider = timedCalibrated(RUNS, 'sh', [VIEW, 'focus', c, '__sep_maintain__', String(sep + 1), snapshot], { env: { ...shim.env, FZF_ACTION: 'down' } });
  const action = timedCalibrated(RUNS, 'sh', [VIEW, 'focus', c, rows[after], String(after + 1), snapshot], { env: { ...shim.env, FZF_ACTION: 'down' } });
  report('Ops cursor move onto a divider (sh ops_view.sh navigate → focus)', baseline, divider, BUDGET.focus);
  report('Ops cursor move onto an action row', baseline, action, BUDGET.focus);
  assertBudget(divider, BUDGET.focus, 'divider');
  assertBudget(action, BUDGET.focus, 'action');
  assert.deepEqual(shim.calls(), [], 'no node ran in any timed move');
  // the load binding with nothing to restore, and the tick on a flash frame: the same paths, no node
  const load = timed(RUNS, 'sh', [VIEW, 'restore', c, rows[after], String(after + 1), snapshot], { env: shim.env });
  assert.equal(load.last.status, 0, load.last.stderr);
  writeFileSync(join(c, 'menu.gen'), '2\n'); writeFileSync(join(c, 'menu.seen'), '1\n');
  const once = spawnSync('sh', [VIEW, 'tick', c, rows[after], snapshot], { encoding: 'utf8', env: shim.env });
  assert.equal(once.stdout, `reload-sync(cat '${c}/menu.on')\n`, once.stderr);
  assert.ok(!existsSync(join(c, 'menu.restore')), 'every id kept: nothing to restore');
  writeFileSync(join(c, 'menu.flash'), '');   // PULL behind: a frame every tick
  const tick = timed(RUNS, 'sh', [VIEW, 'tick', c, rows[after], snapshot], { env: shim.env });
  assert.match(tick.last.stdout, /^reload-sync\(cat '.*\/menu\.(on|off)'\)\n$/);
  console.log(`  Ops reload (load binding, nothing to restore): ${ms(load.median)}; tick with new rows and every id kept: ${ms(tick.median)}; no node in either`);
  assert.deepEqual(shim.calls(), [], 'no node in the reload path either');
});

// ── BACKLOG lens switch and row preview ──

function backlogFixture(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-latency-backlog-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'main'), cache = join(base, 'cache'), home = join(base, 'home');
  for (const d of [main, cache, home]) mkdirSync(d, { recursive: true });
  const env = { ...withoutOrbitEnv(), HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Ops Test\n\temail = ops@example.invalid\n');
  const { ids } = writeBacklogFixture(main, { open: 50, archived: 500, env });
  const view = (args, extra = {}) => spawnExited(process.execPath, [join(OPS, 'backlog_view.mjs'), ...args, '--repo', main, '--cache', cache], { env: { ...env, ...extra }, encoding: 'utf8' });
  return { base, main, cache, env, ids, view };
}

test('BACKLOG lens switch: tab and shift-tab draw from the files the last draw left, in under 60 ms, with no node', (t) => {
  const select = body(BACKLOG, '_task_select');
  // EN-MWLIA25VT8YS: in Ready, tab marks (sh reading the lens file, still no node); elsewhere it steps the lens as before.
  assert.match(select, /--bind="tab:transform:\[ \\"\\\$\(cat \$\{\(q\)c\}\/lens\)\\" = ready \] && echo toggle\+down \|\| \$view lens \$\{\(q\)c\} next \|\| \$rows --lens next --actions"/);
  assert.match(select, /--bind="shift-tab:transform:\$view lens \$\{\(q\)c\} prev \|\| \$rows --lens prev --actions"/);
  assert.doesNotMatch(body(VIEW_SRC, 'lens'), /\bnode\b/);
  const fx = backlogFixture(t);
  const t0 = performance.now();
  const first = fx.view(['rows', '--cols', '200']);
  assert.equal(first.status, 0, first.stderr);
  console.log(`  BACKLOG first draw (50 open, 500 archived; the ledger's four CLI queries, then every lens and preview): ${ms(performance.now() - t0)}`);
  for (const lens of ['ready', 'me', 'flight', 'blocked', 'map', 'all']) assert.ok(existsSync(join(fx.cache, `rows.${lens}`)) && existsSync(join(fx.cache, `header.${lens}`)), `${lens} drawn with the first draw`);
  const shim = nodeShim(fx.base);
  const baseline = timed(5, process.execPath, [join(OPS, 'backlog_view.mjs'), 'rows', '--repo', fx.main, '--cache', fx.cache, '--lens', 'next', '--actions'], { env: fx.env });
  assert.equal(baseline.last.status, 0, baseline.last.stderr);
  writeFileSync(join(fx.cache, 'lens'), 'ready\n');
  const next = timedCalibrated(RUNS, 'sh', [VIEW, 'lens', fx.cache, 'next'], { env: shim.env });
  assert.equal(next.last.status, 0, next.last.stderr);
  const prev = timedCalibrated(RUNS, 'sh', [VIEW, 'lens', fx.cache, 'prev'], { env: shim.env });
  assert.equal(prev.last.status, 0, prev.last.stderr);
  report('BACKLOG lens switch, tab (backlog_view.mjs rows --lens next → ops_view.sh lens)', baseline, next, BUDGET.lens);
  report('BACKLOG lens switch, shift-tab', baseline, prev, BUDGET.lens);
  assertBudget(next, BUDGET.lens, 'next');
  assertBudget(prev, BUDGET.lens, 'prev');
  assert.deepEqual(shim.calls(), [], 'no node ran');
  // what a key shows: the lens it stepped to, its drawn rows and header, in nextLens's order, wrapping both ways
  writeFileSync(join(fx.cache, 'lens'), 'ready\n');
  const step = (how) => { const r = spawnExited('sh', [VIEW, 'lens', fx.cache, how], { encoding: 'utf8', env: shim.env }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  const seen = [];
  for (let i = 0; i < 6; i++) { step('next'); seen.push(readFileSync(join(fx.cache, 'lens'), 'utf8').trim()); }
  assert.deepEqual(seen, ['me', 'flight', 'blocked', 'map', 'all', 'ready']);
  assert.equal(step('prev'), `transform-header(cat '${fx.cache}/header.all')+reload-sync(cat '${fx.cache}/rows.all')+refresh-preview`);
  const all = readFileSync(join(fx.cache, 'rows.all'), 'utf8').trim().split('\n');
  assert.equal(all.length, 50, 'all open: every open row');
  assert.match(plain(readFileSync(join(fx.cache, 'header.all'), 'utf8')), /ready \d+ .* ALL 50 /);
  // the drawn rows are what backlog_view.mjs rows draws for that lens (node, the fallback) at the same width
  const node = fx.view(['rows', '--lens', 'all']);
  assert.equal(node.stdout, readFileSync(join(fx.cache, 'rows.all'), 'utf8'));
  // a lens the draw has not left (a cache from before it): the key gives way to the fallback, writing nothing
  const cold = join(fx.base, 'cold'); mkdirSync(cold); writeFileSync(join(cold, 'lens'), 'me\n');
  const r = spawnExited('sh', [VIEW, 'lens', cold, 'next'], { encoding: 'utf8', env: shim.env });
  assert.equal(r.status, 1); assert.equal(r.stdout, ''); assert.equal(readFileSync(join(cold, 'lens'), 'utf8'), 'me\n');
});

test('BACKLOG row preview: the preview is served from the draw at the pane width, in under 60 ms, the map lens too', (t) => {
  const select = body(BACKLOG, '_task_select');
  assert.match(select, /--preview="\$view task \$\{\(q\)c\} \{1\} \\\$FZF_PREVIEW_COLUMNS \|\| node \$\{\(q\)OPS_DIR\}\/backlog_view\.mjs preview \{1\}/);
  assert.doesNotMatch(body(VIEW_SRC, 'task'), /\bnode\b/);
  const fx = backlogFixture(t);
  assert.equal(fx.view(['rows', '--cols', '200']).status, 0);
  const pane = readFileSync(join(fx.cache, 'pwidth'), 'utf8').trim();
  assert.equal(pane, '118', 'the pane width ops_fzf gives a 200-column terminal (paneWidth, as _ops_pane_width)');
  const id = fixtureTaskId(7);
  const shim = nodeShim(fx.base);
  const baseline = timed(5, process.execPath, [join(OPS, 'backlog_view.mjs'), 'preview', id, '--repo', fx.main, '--cache', fx.cache, '--width', pane], { env: fx.env });
  assert.equal(baseline.last.status, 0, baseline.last.stderr);
  const served = timedCalibrated(RUNS, 'sh', [VIEW, 'task', fx.cache, id, pane], { env: shim.env });
  assert.equal(served.last.status, 0, served.last.stderr);
  assert.equal(served.last.stdout, baseline.last.stdout, 'the same text backlog_view.mjs preview draws at that width');
  assert.match(plain(served.last.stdout), /Acceptance 1\/3/);
  report('BACKLOG row preview (backlog_view.mjs preview → ops_view.sh task)', baseline, served, BUDGET.preview);
  assert.ok(served.median < BUDGET.preview * served.calibration.scale, `a row preview takes ${ms(served.median)}, over the ${BUDGET.preview} ms budget ×${served.calibration.scale}`);
  assert.ok(served.calibration.normalizedMedian < BUDGET.preview, `a row preview normalized to local contention takes ${ms(served.calibration.normalizedMedian)}, over the ${BUDGET.preview} ms idle budget`);
  // the map lens: the blocker map with the row marked, for a row the map holds; a row it does not: its preview
  const mapRows = readFileSync(join(fx.cache, 'rows.map'), 'utf8').trim().split('\n').map((l) => l.split('\t')[0]);
  assert.ok(mapRows.length >= 5, `blockers in the fixture: ${mapRows.length}`);
  writeFileSync(join(fx.cache, 'lens'), 'map\n');
  const mapBaseline = timed(5, process.execPath, [join(OPS, 'backlog_view.mjs'), 'preview', mapRows[0], '--repo', fx.main, '--cache', fx.cache, '--width', pane], { env: fx.env });
  assert.equal(mapBaseline.last.status, 0, mapBaseline.last.stderr);
  const map = timedCalibrated(RUNS, 'sh', [VIEW, 'task', fx.cache, mapRows[0], pane], { env: shim.env });
  assert.equal(map.last.stdout, mapBaseline.last.stdout, 'the map, as backlog_view.mjs preview draws it on the map lens');
  assert.match(plain(map.last.stdout), /┃▶/);
  report('BACKLOG map-lens preview', mapBaseline, map, BUDGET.preview);
  assert.ok(map.median < BUDGET.preview * map.calibration.scale, `a map preview takes ${ms(map.median)}, over the ${BUDGET.preview} ms budget ×${map.calibration.scale}`);
  assert.ok(map.calibration.normalizedMedian < BUDGET.preview, `a map preview normalized to local contention takes ${ms(map.calibration.normalizedMedian)}, over the ${BUDGET.preview} ms idle budget`);
  const notBlocker = fx.ids.find((x) => !mapRows.includes(x));
  assert.equal(spawnSync('sh', [VIEW, 'task', fx.cache, notBlocker, pane], { encoding: 'utf8', env: shim.env }).stdout, readFileSync(join(fx.cache, `preview.${notBlocker}`), 'utf8'));
  assert.deepEqual(shim.calls(), [], 'no node ran');
  // the fallback cases: another width (a resize before the next draw), an id with no file, an id that is not a file name
  for (const [args, why] of [[[id, String(Number(pane) + 1)], 'another width'], [['T-NOT0DRAWN001', pane], 'no such preview'], [['../x', pane], 'a path, not an id'], [['', pane], 'no id']]) {
    const r = spawnExited('sh', [VIEW, 'task', fx.cache, ...args], { encoding: 'utf8', env: shim.env });
    assert.equal(`${r.status} ${r.stdout}`, '1 ', `${why}: nothing, exit 1, so the binding falls back to backlog_view.mjs`);
  }
  // the live scan redraws the previews with the in-flight marks it found: a worktree's marks over main's
  const wt = join(fx.base, 'wt-a');
  const added = spawnExited('git', ['worktree', 'add', '-qb', `feat/${id.toLowerCase()}-x`, wt], { cwd: fx.main, env: fx.env, encoding: 'utf8' });
  assert.equal(added.status, 0, added.stderr);
  const taskFile = join(wt, 'backlog', `${id.toLowerCase()}.md`);
  writeFileSync(taskFile, readFileSync(taskFile, 'utf8').replace('  - id: AC2\n', '  - id: AC2\n    done: true\n'));
  const fresh = spawnExited(process.execPath, [join(OPS, 'backlog_state.mjs'), 'status', '--fresh', '--json', '--repo', fx.main], { env: fx.env, encoding: 'utf8' });
  assert.equal(fresh.status, 0, fresh.error?.message ?? fresh.stderr);
  const live = spawnExited(process.execPath, [join(OPS, 'backlog_view.mjs'), 'live', '--repo', fx.main, '--cache', fx.cache, '--no-stranded'], { env: fx.env, encoding: 'utf8', input: `WT\t${wt}\tfeat/${id.toLowerCase()}-x\t${id}\nBR\tmain\n` });
  assert.equal(live.status, 0, live.stderr);
  writeFileSync(join(fx.cache, 'lens'), 'ready\n');
  assert.match(plain(spawnSync('sh', [VIEW, 'task', fx.cache, id, pane], { encoding: 'utf8', env: shim.env }).stdout), /Acceptance 2\/3\n  progress: from .*wt-a/);
});

// ── PULL and UPDATE freshness ──

// A project main checkout behind its origin, an installed Orbit copy behind its own origin, and a git on PATH that
// holds every fetch for HOLD seconds, leaving start and end marks named after the checkout it fetched.
const HOLD = 3;
function remoteFixture(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-latency-remote-')));
  const track = ownedProcesses(t, base);
  const home = join(base, 'home'), main = join(base, 'main'), bin = join(base, 'bin'), marks = join(base, 'marks');
  const projectOrigin = join(base, 'project.git'), projectOther = join(base, 'project-other');
  const copyOrigin = join(base, 'orbit.git'), copy = join(home, 'orbit'), copyOther = join(base, 'orbit-other');
  for (const d of [home, bin, marks, join(main, 'scripts'), join(base, 'tmp')]) mkdirSync(d, { recursive: true });
  const realGit = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  const env = {
    ...withoutOrbitEnv(), PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, HOME: home, TMPDIR: join(base, 'tmp'), XDG_CACHE_HOME: join(home, '.cache'), // path-allow: git, zsh and node exercise scratch Ops commands through logging wrappers
    ORBIT_MAIN: main, ORBIT_WT: join(base, 'wt'), TERM_PROGRAM: '', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(home, '.gitconfig'),
    OPS_PROGRESS_TTY: '/dev/null', OPS_PROCS: join(base, 'processes.json'), OPS_ACTIVITY_LOG: join(base, 'activity.log'), OPS_MEMORY_DIR: join(base, 'memory'),
    OPS_TEST_STUBS: join(base, 'stubs.zsh'), HOLD_MARKS: marks, HOLD_SECONDS: String(HOLD), HOLD_COPY: copy, REAL_GIT: realGit,
  };
  writeFileSync(env.OPS_TEST_STUBS, ['_agent_roots() { return 0; }', '_bg_sessions() { return 0; }', '_agent_holds() { return 0; }', '_agent_jobs() { return 0; }', '_wt_signal() { return 1; }', '_ops_merged_refresh() { return 0; }', ''].join('\n'));
  writeFileSync(env.OPS_PROCS, '[]');
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Ops Test\n\temail = ops@example.invalid\n[maintenance]\n\tauto = false\n[gc]\n\tauto = 0\n');
  // the held git: a fetch waits HOLD seconds first, and marks when it began and ended (project or installed)
  writeFileSync(join(bin, 'git'), `#!/bin/sh
case " $* " in
  *" fetch "*)
    which=project; case " $* " in *" $HOLD_COPY "*) which=installed ;; esac
    : > "$HOLD_MARKS/$which.fetch.start"
    sleep "$HOLD_SECONDS"
    "$REAL_GIT" "$@"; rc=$?
    : > "$HOLD_MARKS/$which.fetch.end"
    exit $rc ;;
esac
exec "$REAL_GIT" "$@"
`);
  chmodSync(join(bin, 'git'), 0o755);
  for (const [tool, body] of [['fzf', 'exit 130'], ['claude', 'exit 0'], ['gh', 'echo "[]"'], ['osascript', 'exit 0']]) { writeFileSync(join(bin, tool), `#!/bin/sh\n${body}\n`); chmodSync(join(bin, tool), 0o755); }
  const git = (cwd, ...a) => { const r = spawnExited(realGit, ['-C', cwd, ...a], { env: { ...env, PATH: process.env.PATH }, encoding: 'utf8' }); assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); }; // path-allow: git, zsh and node exercise scratch Ops commands through logging wrappers
  // the project: staging, a bare origin, and another clone that pushes what main has not fetched
  const list = JSON.stringify({ ok: true, data: [{ id: 'T-7K3M9P2Q4R5W', title: 'Fixture task', points: 1, status: 'TODO', owner: 'agent', stream: 'implement' }] });
  writeFileSync(join(main, 'scripts', 'backlog.sh'), `#!/bin/sh\ncat <<'JSON'\n${list}\nJSON\n`); chmodSync(join(main, 'scripts', 'backlog.sh'), 0o755);
  writeFileSync(join(main, '.gitignore'), '.orbit/\n');
  adoptFixture(main, { extra: { paths: { worktrees: join(base, 'wt') } } });
  git(base, 'init', '-q', '-b', 'staging', main); hermeticGit(main); git(main, 'add', '.'); git(main, 'commit', '-q', '-m', 'fixture');
  git(base, 'init', '-q', '--bare', '-b', 'staging', projectOrigin); hermeticGit(projectOrigin);
  git(main, 'remote', 'add', 'origin', projectOrigin); git(main, 'push', '-q', 'origin', 'staging'); git(main, 'fetch', '-q', 'origin');
  git(base, 'clone', '-q', '--no-hardlinks', projectOrigin, projectOther); hermeticGit(projectOther);
  // the installed copy: ~/orbit, named in ~/.zshrc, cloned from a bare origin another clone pushes to
  git(base, 'init', '-q', '--bare', '-b', 'trunk', copyOrigin); hermeticGit(copyOrigin);
  git(base, 'clone', '-q', '--no-hardlinks', copyOrigin, copyOther); hermeticGit(copyOther);
  writeFileSync(join(copyOther, 'tool'), 'initial\n'); git(copyOther, 'add', '.'); git(copyOther, 'commit', '-qm', 'initial'); git(copyOther, 'push', '-qu', 'origin', 'trunk');
  git(base, 'clone', '-q', '--no-hardlinks', copyOrigin, copy); hermeticGit(copy);
  // This copy follows its branch's head; tests/update-tags.test.mjs proves the tags.
  mkdirSync(join(copy, '.orbit')); writeFileSync(join(copy, '.orbit/config.json'), JSON.stringify({ update: { follow: 'main' } }));
  writeFileSync(join(home, '.zshrc'), `# >>> orbit (install.sh manages this block) >>>\nexport ORBIT_HOME="${copy}"\n# <<< orbit <<<\n`);
  // main level with what it last fetched (a PULL), so the next landing shows only once the next fetch lands
  const syncMain = () => git(main, 'merge', '-q', '--ff-only', 'origin/staging');
  const pushProject = (n) => { for (let i = 0; i < n; i++) git(projectOther, 'commit', '-q', '--allow-empty', '-m', `landed ${Date.now()} ${i}`); git(projectOther, 'push', '-q', 'origin', 'staging'); };
  const pushCopy = (n) => { for (let i = 0; i < n; i++) git(copyOther, 'commit', '-q', '--allow-empty', '-m', `incoming ${Date.now()} ${i}`); git(copyOther, 'push', '-q', 'origin', 'trunk'); };
  const mark = (name) => { const f = join(marks, name); return existsSync(f) ? statSync(f).mtimeMs : null; };
  const resetMarks = () => { rmSync(marks, { recursive: true, force: true }); mkdirSync(marks); };
  const coldCache = () => rmSync(join(home, '.cache', 'orbit'), { recursive: true, force: true });
  /**
   * Run the builder's remote collection in a zsh of its own (detached: its group is ended at teardown), watching
   * the cache until PULL is lit behind and UPDATE's row is lit, or the deadline: {pullAt, updateAt, updateRow}
   * as wall-clock ms, with the fetch marks.
   */
  async function collect(cache, { legacy = false, deadline = 20_000 } = {}) {
    mkdirSync(cache, { recursive: true });
    resetMarks();
    const legacyBody = `
# the parent commit's ordering (9123d395): UPDATE's fetch, then the project's, then the rows
_ops_remote_collect() {
  local c=$1 behind
  _ops_update_put "$c"
  git -C "$ORBIT_MAIN" fetch -q origin "$ORBIT_BASE" 2>/dev/null || return 1
  behind=$(_ops_menu_state "$c"); _ops_badge "$behind"
  _ops_cache_put "$c" __pull__
  _ops_cache_put "$c" __stranded__
  _ops_menu_state "$c" >/dev/null
}
`;
    const script = [
      `source ${JSON.stringify(join(OPS, 'agents.zsh'))}`, legacy ? legacyBody : '',
      `COLUMNS=200; c=${JSON.stringify(cache)}; : > "$c/unavailable"; print -r -- "$ORBIT_BASE" > "$c/base"; print -r -- $EPOCHSECONDS > "$c/started"`,
      // as _ops_cache_start opens the menu: the cached UPDATE row, then the rows from the local refs
      ...(legacy ? [] : ['_ops_update_cached "$c"']),
      '_ops_menu_state "$c" >/dev/null; cp "$c/menu.gen" "$c/menu.seen"',
      ': > "$c/opened"',
      '_ops_remote_collect "$c"',
      ': > "$c/collected"',
    ].join('\n');
    const child = spawn('zsh', ['-f', '-c', script], { cwd: main, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    track(child.pid);
    let err = ''; child.stderr.on('data', (d) => { err += d; });
    const lit = { pullAt: null, updateAt: null, updateRow: null, openedAt: null, updateAtOpen: null };
    const t0 = Date.now();
    while (Date.now() - t0 < deadline && (lit.pullAt === null || lit.updateAt === null || !existsSync(join(cache, 'collected')))) {
      await sleep(20);
      const now = Date.now();
      if (lit.openedAt === null && existsSync(join(cache, 'opened'))) {
        lit.openedAt = statSync(join(cache, 'opened')).mtimeMs;   // when the menu would have opened, not when this loop saw it
        lit.updateAtOpen = existsSync(join(cache, 'update.row')) ? readFileSync(join(cache, 'update.row'), 'utf8').trim() : null;
      }
      if (lit.pullAt === null && existsSync(join(cache, 'menu.on')) && /PULL staging · [1-9]\d* behind/.test(plain(readFileSync(join(cache, 'menu.on'), 'utf8')))) lit.pullAt = now;
      if (lit.updateAt === null && existsSync(join(cache, 'update.row'))) {
        const row = readFileSync(join(cache, 'update.row'), 'utf8').trim();
        if (/^[1-9]\d* /.test(row)) { lit.updateAt = now; lit.updateRow = row; }
      }
    }
    try { process.kill(-child.pid, 'SIGKILL'); } catch {}
    return { ...lit, startedAt: t0, err, projectFetch: { start: mark('project.fetch.start'), end: mark('project.fetch.end') }, installedFetch: { start: mark('installed.fetch.start'), end: mark('installed.fetch.end') } };
  }
  return { base, main, copy, env, pushProject, pushCopy, syncMain, coldCache, collect };
}
const secs = (ms) => `${(ms / 1000).toFixed(2)} s`;

// Synthetic control timelines; no sleeping or dependence on the CI host for these regressions.
function controlTimeline(durations) {
  let end = 1000;
  return durations.map(duration => { const start = end; end += duration; return { start, end, status: 0 }; });
}

test('sibling timing calibration covers freshness after rising and falling load, including an idle overrun', () => {
  const measure = (durations, elapsed = 1200) => {
    const controls = controlTimeline(durations), start = controls[1].end;
    return intervalCalibration({ start, end: start + elapsed, controls });
  };
  const rising = measure([78, ...Array(30).fill(180)]);
  assert.equal(rising.elapsed, 1200, 'retain raw publication delay');
  assert.equal(rising.normalized, 600, 'loaded controls during publication supersede idle startup');
  assert.ok(rising.normalized <= BUDGET.fresh);
  const falling = measure([250, ...Array(30).fill(78)]);
  assert.equal(falling.normalized, 1200, 'busy startup cannot excuse an idle publication overrun');
  assert.ok(falling.normalized > BUDGET.fresh);
  assert.equal(measure(Array(30).fill(78), 1000).normalized, BUDGET.fresh, 'freshness retains its inclusive one-second boundary');
  assert.ok(measure(Array(30).fill(78), 1001).normalized > BUDGET.fresh, 'genuine idle overrun');
  assert.ok(measure([250, 250, ...Array(30).fill(78)]).normalized > BUDGET.fresh, 'load can fall inside the interval');
  assert.ok(measure([78, 78, ...Array(30).fill(180)]).normalized < BUDGET.fresh, 'load can rise inside the interval');
  const controls = controlTimeline([180, 180, 180]);
  controls[2].start += 1200; controls[2].end += 1200;
  assert.ok(intervalCalibration({ start: controls[1].end, end: controls[2].end, controls }).normalized > BUDGET.fresh,
    'an unmeasured gap cannot borrow slow controls on either side');
});

test('sibling timing calibration rejects missing, malformed, unordered and failed freshness controls', () => {
  const rows = () => controlTimeline(Array(30).fill(180));
  const check = controls => intervalCalibration({ start: 1400, end: 2600, controls });
  for (const controls of [undefined, [], rows().slice(0, 1), Array(30), rows().slice(4), rows().slice(0, 4)]) {
    assert.throws(() => check(controls), /calibration/);
  }
  for (const key of ['start', 'end']) for (const value of [undefined, null, NaN, Infinity, 0, -1, '180']) {
    const controls = rows(); controls[5][key] = value;
    assert.throws(() => check(controls), /finite positive/);
  }
  for (const bad of [{ status: 1 }, { status: null, signal: 'SIGTERM' }, { error: new Error('ENOENT') },
    { start: 3000, end: 2900 }, { start: 1000, end: 1180 }]) {
    const controls = rows(); Object.assign(controls[5], bad);
    assert.throws(() => check(controls));
  }
});

test('sibling timing calibration samples alongside the freshness observer and waits for the final control', async () => {
  let finishControl, probes = 0, observed = false;
  const started = Promise.withResolvers();
  const done = withFreshnessControls(async () => { observed = true; return { row: 'PULL' }; }, () => {
    if (++probes === 1) return Promise.resolve({ start: 1000, end: 1078, status: 0 });
    started.resolve();
    return new Promise(resolve => { finishControl = resolve; });
  });
  await started.promise;
  assert.equal(observed, true, 'pending probe leaves the observer free to run');
  let finished = false; done.then(() => { finished = true; });
  await Promise.resolve();
  assert.equal(finished, false, 'do not return before the covering control completes');
  finishControl({ start: 1078, end: 1258, status: 0 });
  const result = await done;
  assert.equal(result.row, 'PULL');
  assert.equal(result.controls.length, 2);
  for (const bad of [undefined, { start: 1000, end: 1180, status: 1 },
    { start: 1000, end: 1180, status: null, signal: 'SIGTERM' }, { start: 1000, end: NaN, status: 0 }]) {
    for (const failAt of [1, 2]) {
      let count = 0;
      await assert.rejects(withFreshnessControls(async () => ({}), async () => ++count === failAt ? bad
        : { start: 1000, end: 1078, status: 0 }));
    }
  }
  await assert.rejects(withFreshnessControls(async () => ({}), async () => { throw new Error('control spawn failed'); }), /control spawn failed/);
});

function assertFreshness(label, start, end, controls) {
  const calibration = intervalCalibration({ start, end, controls });
  console.log(`  ${label} freshness: raw ${ms(calibration.elapsed)}, normalized ${ms(calibration.normalized)}, local control ${calibration.nodeStart === null ? 'no elapsed interval' : ms(calibration.nodeStart)}; idle budget ${BUDGET.fresh} ms`);
  assert.ok(calibration.normalized <= BUDGET.fresh, `${label}: normalized ${ms(calibration.normalized)} exceeds the one-second idle budget`);
}

test('PULL and UPDATE: published from the local refs and the installed-copy cache at open, lit within the fetch plus one second; the parent ordering exceeds it', { skip: NO_ZSH, timeout: 120_000 }, async (t) => {
  assert.match(body(MENU, '_ops_remote_collect'), /_ops_update_put "\$c" & update_pid=\$!\n  git -C "\$ORBIT_MAIN" fetch -q origin "\$ORBIT_BASE"/, 'the installed-copy refresh runs beside the project fetch');
  assert.ok(body(MENU, '_ops_cache_start').indexOf('_ops_update_cached "$_OPS_CACHE"') < body(MENU, '_ops_cache_start').indexOf('_ops_menu_state'), 'the cached UPDATE row before the first rows');
  assert.match(body(MENU, '_ops_update_cached'), /installed\.mjs" behind --cached/);
  const fx = remoteFixture(t);
  // 1. a cold installed-copy cache (no session for 15 minutes): both rows wait for their own fetch, not each other's
  fx.pushProject(2); fx.pushCopy(3); fx.coldCache();
  const cold = await withFreshnessControls(() => fx.collect(join(fx.base, 'c1')));
  assert.ok(cold.pullAt !== null && cold.updateAt !== null, `both rows lit: ${JSON.stringify(cold)}\n${cold.err}`);
  assert.ok(cold.projectFetch.end && cold.installedFetch.end, `both fetches ran: ${JSON.stringify(cold)}`);
  console.log(`  cold cache, fetches held ${HOLD} s: PULL lit ${secs(cold.pullAt - cold.projectFetch.end)} after its fetch ended (${secs(cold.pullAt - cold.openedAt)} after open); UPDATE lit ${secs(cold.updateAt - cold.installedFetch.end)} after its fetch ended (${secs(cold.updateAt - cold.openedAt)} after open); the two fetches overlapped by ${secs(Math.min(cold.projectFetch.end, cold.installedFetch.end) - Math.max(cold.projectFetch.start, cold.installedFetch.start))}`);
  assertFreshness('cold PULL', cold.projectFetch.end, cold.pullAt, cold.controls);
  assertFreshness('cold UPDATE', cold.installedFetch.end, cold.updateAt, cold.controls);
  assert.ok(cold.projectFetch.start < cold.installedFetch.end, 'the project fetch began before the installed-copy fetch ended: side by side');
  assert.match(cold.updateRow, /^3 0 /);
  // 2. a warm cache (the usual case: a session started within 15 minutes): UPDATE is on the menu at open, before any
  // fetch; PULL still within its fetch plus a second
  fx.syncMain(); fx.pushProject(2);
  const warm = await withFreshnessControls(() => fx.collect(join(fx.base, 'c2')));
  assert.ok(warm.pullAt !== null, `PULL lit: ${JSON.stringify(warm)}\n${warm.err}`);
  assert.match(warm.updateAtOpen ?? '', /^3 0 /, 'the UPDATE row at open, from the cache');
  assert.ok(warm.projectFetch.start === null || warm.openedAt <= warm.projectFetch.start, 'before any fetch');
  console.log(`  warm cache: UPDATE on the menu at open (${warm.updateAtOpen}); PULL lit ${secs(warm.pullAt - warm.projectFetch.end)} after its fetch ended (${secs(warm.pullAt - warm.openedAt)} after open)`);
  assertFreshness('warm PULL', warm.projectFetch.end, warm.pullAt, warm.controls);
  // 3. the parent commit's ordering on the same fixture, cold again: PULL waits for UPDATE's fetch first
  fx.syncMain(); fx.pushProject(2); fx.pushCopy(1); fx.coldCache();
  const legacy = await fx.collect(join(fx.base, 'c3'), { legacy: true });
  assert.ok(legacy.pullAt !== null, `PULL lit under the legacy ordering: ${JSON.stringify(legacy)}\n${legacy.err}`);
  console.log(`  parent ordering (update fetch, then project fetch, then publish), cold cache: PULL lit ${secs(legacy.pullAt - legacy.openedAt)} after open, ${secs(legacy.pullAt - legacy.projectFetch.start)} after its fetch began; its fetch began ${secs(legacy.projectFetch.start - legacy.installedFetch.end)} after the installed-copy fetch ended`);
  assert.ok(legacy.pullAt - legacy.openedAt > HOLD * 1000 + BUDGET.fresh, `the parent ordering lights PULL ${secs(legacy.pullAt - legacy.openedAt)} after open: within the fetch plus one second, so the fixture does not reproduce the delay`);
  assert.ok(legacy.projectFetch.start >= legacy.installedFetch.end, 'in series: the project fetch waited for the installed-copy fetch');
});
