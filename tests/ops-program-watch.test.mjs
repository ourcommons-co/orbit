import './helpers/no-chain-env.mjs';
import './helpers/ansi-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { spawnExited } from './helpers/child-status.mjs';
import { once } from 'node:events';
import { setTimeout as delayMs } from 'node:timers/promises';
import path from 'node:path';
import { browserDetail, browserRows, completionDetail, laneLine, programCounts, programState, programSummary, readPrograms, readProgramRows, readProgramStatuses, renderProgramStatus, statusDetail, updatedLine, wrapLine } from '../ops/program_watch.mjs';
import { changeAction, fingerprint, probe, programFiles } from '../ops/change_probe.mjs';
import { readRuns } from '../ops/chain_watch.mjs';
import { visibleWidth } from '../ops/clean_view.mjs';
import { sgr } from '../ops/style.mjs';
import { queryProgram, stopProgram } from '../chain/program.mjs';
import { queueProgram } from '../chain/program-chain.mjs';
import { programFixture } from './helpers/program-fixture.mjs';
import { cliCost } from './helpers/cli-cost.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';

const WATCH = path.resolve(import.meta.dirname, '../ops/program_watch.mjs');
const ORBIT = path.resolve(import.meta.dirname, '..');
const NO_ZSH = spawnSync('zsh', ['--version']).status !== 0;
const NO_FZF = spawnSync('fzf', ['--version']).status !== 0;
const treeSnapshot = dir => Object.fromEntries(readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).map(e => [e.name,
  e.isDirectory() ? treeSnapshot(path.join(dir, e.name)) : createHash('sha256').update(readFileSync(path.join(dir, e.name))).digest('hex')]));
const snapshot = dir => Object.fromEntries(readdirSync(dir).sort().map(file => [file, readFileSync(path.join(dir, file), 'utf8')]));
const plain = text => text.replace(/\x1b\[[0-9;]*m/g, '');
const memoryHold = p => {
  p.log('stage-start', { stage: 'engine' });
  p.log('admission', { stage: 'engine', lane: 0, decision: 'hold', occupied: 0, occupied_after: 0, limit: 1,
    codes: ['headroom-memory'], readings: { ...p.opts.readings, memory: { level: 2 } }, observed_at: p.opts.at, recheck: 1 });
};
// Stage engine: unit 1 accepted (PR #12 merged), unit 2 on a live member run (PR #13 opened). Stage briefs: unit 1
// skipped, unit 2 open. The engine lane's units carry task ids.
const midway = async (t, { live = true } = {}) => {
  const p = await programFixture(t);
  p.edit(s => s.snapshot.stages[0].lanes[0].plan_snapshot.units.forEach((u, i) => { u.scope.tasks = [`EN-${i + 1}A`, `EN-${i + 1}B`]; }));
  p.log('stage-start', { stage: 'engine' });
  const member = p.member(), attempt = randomUUID();
  p.log('run-starting', { attempt, stage: 'engine', lane: 0, run_id: member.runId, first_unit: 1 });
  p.log('run-started', { attempt, stage: 'engine', lane: 0, run_id: member.runId, first_unit: 1, plan: member.ctx().run.plan, supervisor_pid: 1234, supervisor_session_id: 'super' });
  member.append('supervisor-start', { session_id: 'super', first_unit: 1 }); p.alive.add(1234);
  member.append('unit-start', { unit: 1 }); member.append('pr-opened', { unit: 1, pr: 12 }); member.append('unit-end', { unit: 1, pr: 12 });
  p.log('unit-accepted', { run_id: member.runId, unit: 1, pr: 12, merge_sha: '0123456789abcdef', ci: 'success' });
  member.append('unit-start', { unit: 2 }); member.append('pr-opened', { unit: 2, pr: 13 });
  if (!live) member.append('unit-end', { unit: 2, pr: 13 });
  p.log('unit-skipped', { stage: 'briefs', lane: 0, run_id: member.runId, unit: 1, tasks: [], reason: 'fixture' });
  return { p, member };
};
const render = async (p, width = 80, extra = {}) => plain(await browserDetail(p.opts.programsRoot, p.id, { ...p.opts, ...extra, width }));

async function programScroll(t, { delay = 0, stall = false } = {}) {
  const p = await programFixture(t), bin = path.join(p.home, 'bin'), pane = path.join(p.home, 'pane'), rows = path.join(p.home, 'rows');
  mkdirSync(bin);
  writeFileSync(pane, Array.from({ length: 80 }, (_, i) => `G1-LINE-${String(i).padStart(3, '0')}\n`).join(''));
  writeFileSync(rows, `other\tother\n${p.id}\t${p.id}\n`);
  // fzf owns capture for previews and transform actions, including every stage of the cached viewport.
  const modes = path.join(p.home, 'viewport-modes.jsonl'), observe = path.join(p.home, 'observe-modes.mjs');
  writeFileSync(observe, `import { appendFileSync, readFileSync } from 'node:fs'; import { isatty } from 'node:tty';
    import { setTimeout } from 'node:timers/promises';
    if (process.argv[1]?.endsWith('/preview_scroll.mjs')) {
      const args = process.argv.slice(2);
      let offset;
      try { offset = JSON.parse(readFileSync(args[1], 'utf8')).offset; } catch {}
      appendFileSync(${JSON.stringify(modes)}, JSON.stringify({ args, offset, at: Date.now(),
        pid: process.pid, tty: [0, 1, 2].map(isatty) }) + '\\n');
      if (${stall} && args[0] === 'cached' && offset === 2) await setTimeout(60_000);
      if (['render', 'cached'].includes(args[0])) await setTimeout(${delay});
    }`);
  // Keep the real view, style, bindings, finder and preview. Only the detail producer's data is controlled.
  writeFileSync(path.join(bin, 'node'), '#!/bin/sh\ncase "$*" in *program_watch.mjs*--detail*) for item in "$@"; do :; done; sed "s/^/$item /" "$SCROLL_PANE" ;; *program_watch.mjs*--rows*) cat "$SCROLL_ROWS" ;; *) exec "$SCROLL_NODE" "$@" ;; esac\n', { mode: 0o755 });
  const r = spawnExited('python3', [path.join(ORBIT, 'tests/helpers/program-scroll-pty.py'),
    'source "$ORBIT_HOME/ops/agents.zsh"; _wt_program_status'], {
    cwd: p.root, env: { ...p.env, PATH: `${bin}:${process.env.PATH}`, TERM: 'xterm-256color', SHELL: '/bin/sh', // path-allow: zsh, fzf and python3 drive the scratch program watcher terminal
      NODE_OPTIONS: `--import=${observe}`, ORBIT_HOME: ORBIT, ORBIT_MAIN: p.root, SCROLL_PANE: pane, SCROLL_NODE: process.execPath, SCROLL_ROWS: rows, SCROLL_SELECTED: p.id }, encoding: 'utf8', timeout: 190_000,
  });
  const observed = readFileSync(modes, 'utf8').trim().split('\n').map(JSON.parse);
  if (stall) {
    assert.equal(r.error, undefined, 'helper must fail itself, not hit the outer timeout');
    assert.equal(r.status, 1, r.stderr);
    assert.doesNotMatch(r.stdout, /SCROLL_AND_BOTTOM_SURVIVED/);
    const diagnostic = r.stderr.split('\n').filter(line => line.startsWith('{')).map(JSON.parse);
    const failure = diagnostic.find(row => row.event === 'wait-timeout');
    assert.ok(failure, r.stderr);
    assert.equal(failure.expected.generation, 1);
    assert.equal(failure.expected.first, 2);
    assert.equal(failure.last_progress.position[0], 1);
    assert.ok(failure.completed >= 4);
    assert.ok(failure.elapsed >= failure.wait_elapsed && failure.wait_elapsed >= 10);
    assert.equal(failure.observed[0]?.generation, 1, 'report the stale visible generation');
    assert.equal(failure.observed[0]?.first, 1, 'report the stale visible position');
    const cleanup = diagnostic.find(row => row.event === 'pty-cleanup');
    assert.equal(cleanup?.reaped, true, r.stderr);
    const stalled = observed.find(row => row.args[0] === 'cached' && row.offset === 2);
    assert.ok(stalled, 'the controlled producer stalled after a successful movement');
    const remaining = new Set([cleanup.pid, stalled.pid]), cleanupDeadline = performance.now() + 2_000;
    while (remaining.size && performance.now() < cleanupDeadline) {
      for (const pid of remaining) {
        try { process.kill(pid, 0); }
        catch (error) { if (error.code !== 'ESRCH') throw error; remaining.delete(pid); }
      }
      if (remaining.size) await delayMs(20);
    }
    assert.deepEqual([...remaining], [], 'PTY shell and stalled producer must be gone');
    return;
  }
  assert.equal(r.status, 0, `${r.stderr}\nrecent previews: ${JSON.stringify(observed.slice(-12))}`);
  assert.match(r.stdout, /SCROLL_AND_BOTTOM_SURVIVED/);
  t.diagnostic(r.stdout.trim());
  for (const action of ['render', 'move', 'cached']) assert.ok(observed.some(row => row.args.includes(action)), `${action} ran`);
  for (const row of observed) assert.deepEqual(row.tty, [false, false, false], JSON.stringify(row));
}

test('PROGRAMS refresh keeps a scrolled preview and follows appended lines at the bottom', { skip: NO_ZSH || NO_FZF }, async t => {
  await programScroll(t);
});

test('PROGRAMS refresh survives deterministic slow but progressing preview updates', { skip: NO_ZSH || NO_FZF }, async t => {
  // Thirty single-row updates alone exceed the old shared 40-second deadline.
  await programScroll(t, { delay: 1_400 });
});

test('PROGRAMS refresh reports a stalled preview position and cleans up its children within a bounded wait', { skip: NO_ZSH || NO_FZF }, async t => {
  await programScroll(t, { stall: true });
});

test('PROGRAMS cached pane keeps its viewport across rebuilds, clamps shrink and resets on a new row', { skip: NO_ZSH }, t => {
  const cache = mkdtempSync(path.join(tmpdir(), 'program-scroll-'));
  t.after(() => rmSync(cache, { recursive: true, force: true }));
  const state = path.join(cache, 'scroll.programs'), pane = path.join(cache, 'pane.__batch__');
  const content = n => Array.from({ length: n }, (_, i) => `line ${i}`).join('\n') + '\n';
  const draw = () => {
    const r = spawnExited('sh', [path.join(ORBIT, 'ops/ops_view.sh'), 'pane', cache, '__batch__'], {
      env: hermeticEnv({ FZF_PREVIEW_LINES: '6', FZF_PREVIEW_COLUMNS: '50' }), encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return plain(r.stdout);
  };
  const move = action => {
    const r = spawnExited('zsh', ['-f', path.join(ORBIT, 'ops/program_viewport.zsh'), 'move', cache, '__batch__', action], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout, 'refresh-preview\n');
  };
  writeFileSync(pane, content(30));
  assert.match(draw(), /^line 0\nline 1\nline 2\nline 3\nline 4\n1–5 \/ 30\n$/);
  move('page-down'); move('page-down');
  assert.match(draw(), /^line 10\n/);
  writeFileSync(pane, content(40));
  assert.match(draw(), /^line 10\n/, 'new generation retains a position past the first screen');
  move('bottom'); assert.match(draw(), /^line 35\n[\s\S]*line 39\n36–40 \/ 40 · following/);
  writeFileSync(pane, content(45));
  assert.match(draw(), /^line 40\n[\s\S]*line 44\n41–45 \/ 45 · following/);
  move('up'); assert.match(draw(), /^line 39\n/);
  writeFileSync(pane, content(50));
  assert.match(draw(), /^line 39\n/, 'scrolling up releases the bottom pin');
  writeFileSync(pane, content(3));
  assert.equal(draw(), 'line 0\nline 1\nline 2\n');
  const other = spawnExited(process.execPath, [path.join(ORBIT, 'ops/preview_scroll.mjs'), 'render', state, 'another-program'], {
    input: content(50), env: hermeticEnv({ FZF_PREVIEW_LINES: '6', FZF_PREVIEW_COLUMNS: '50' }), encoding: 'utf8' });
  assert.equal(other.status, 0, other.stderr); assert.match(plain(other.stdout), /^line 0\n/);
});

test('PROGRAMS viewport reports malformed state without replacing it and leaves other menu panes native', t => {
  const cache = mkdtempSync(path.join(tmpdir(), 'program-scroll-invalid-')), state = path.join(cache, 'scroll');
  t.after(() => rmSync(cache, { recursive: true, force: true }));
  writeFileSync(state, '{bad');
  const r = spawnExited(process.execPath, [path.join(ORBIT, 'ops/preview_scroll.mjs'), 'render', state, 'program'], {
    input: 'detail\n', env: hermeticEnv({ FZF_PREVIEW_LINES: '6', FZF_PREVIEW_COLUMNS: '50' }), encoding: 'utf8' });
  assert.equal(r.status, 2); assert.equal(r.stdout, ''); assert.match(r.stderr, /preview_scroll:/);
  assert.equal(readFileSync(state, 'utf8'), '{bad');
  const native = spawnExited(process.execPath, [path.join(ORBIT, 'ops/preview_scroll.mjs'), 'move', state, '__tokens__', 'up', '__batch__'], { encoding: 'utf8' });
  assert.equal(native.status, 0, native.stderr); assert.equal(native.stdout, 'preview-up\n');
  assert.equal(readFileSync(state, 'utf8'), '{bad');
});

test('Ops viewport reads without a lock, preserves styles, serializes keys and clamps a rebuild', { skip: NO_ZSH }, async t => {
  const cache = mkdtempSync(path.join(tmpdir(), 'ops viewport ')), script = path.join(ORBIT, 'ops/program_viewport.zsh');
  t.after(() => rmSync(cache, { recursive: true, force: true }));
  const pane = path.join(cache, 'pane.__batch__'), state = path.join(cache, 'scroll.programs.ops');
  writeFileSync(path.join(cache, 'pane.size'), '50 6\n');
  writeFileSync(pane, '\x1b[31m' + Array.from({ length: 30 }, (_, i) => `line ${i}`).join('\n') + '\x1b[0m\n');
  const run = (...args) => spawnExited('zsh', ['-f', script, args[0], cache, ...args.slice(1)], {
    env: hermeticEnv({ FZF_PREVIEW_LINES: '6', FZF_PREVIEW_COLUMNS: '50' }), encoding: 'utf8', timeout: 2000 });
  const lock = spawn('zsh', ['-f', '-c', 'zmodload zsh/system; : >>"$1"; zsystem flock -f lock "$1" || exit 2; print READY; read -r reply', 'fixture', `${state}.lock`]);
  t.after(() => lock.kill('SIGKILL'));
  await once(lock.stdout, 'data');
  const before = treeSnapshot(cache), draw = run('render');
  assert.equal(draw.status, 0, draw.stderr);
  assert.match(plain(draw.stdout), /^line 0\n/);
  assert.deepEqual(treeSnapshot(cache), before, 'focus writes nothing and does not wait for a movement lock');
  const exited = once(lock, 'exit'); lock.kill('SIGKILL'); await exited;
  await Promise.all([1, 2].map(() => new Promise((resolve, reject) => {
    const mover = spawn('zsh', ['-f', script, 'move', cache, '__batch__', 'down']);
    t.after(() => mover.kill('SIGKILL'));
    let error = ''; mover.stderr.on('data', chunk => { error += chunk; }); mover.stdout.resume();
    mover.once('error', reject); mover.once('exit', code => code === 0 ? resolve() : reject(new Error(error)));
  })));
  assert.equal(readFileSync(state, 'utf8'), '2 0\n');
  assert.match(run('render').stdout, /\x1b\[31mline 2\n/, 'inherits the colour opened above the viewport');
  writeFileSync(pane, 'short\n');
  assert.equal(run('clamp').status, 0);
  assert.equal(readFileSync(state, 'utf8'), '0 0\n');
  assert.equal(plain(run('render').stdout), 'short\n');
  const native = run('move', '__tokens__', 'wheel-up');
  assert.equal(native.stdout, 'preview-up\n');
  const source = readFileSync(path.join(ORBIT, 'ops/agents.zsh'), 'utf8');
  const binding = '_wt_preview_scroll_bindings() {' + source.split('_wt_preview_scroll_bindings() {')[1].split('\n}\n')[0] + '\n}';
  const wired = spawnExited('zsh', ['-f', '-c', `${binding}\nOPS_DIR=$1; _wt_preview_scroll_bindings "$2/scroll.programs" __batch__`, 'fixture', path.join(ORBIT, 'ops'), cache], { encoding: 'utf8' });
  assert.equal(wired.status, 0, wired.stderr);
  assert.doesNotMatch(wired.stdout, /node/);
  const command = wired.stdout.split('shift-down:transform(')[1].split('),')[0].replace('{1}', '__batch__');
  const key = spawnExited('sh', ['-c', command], { encoding: 'utf8' });
  assert.equal(key.status, 0, key.stderr); assert.equal(key.stdout, 'refresh-preview\n', 'real binding quotes a cache path with spaces');
  writeFileSync(state, '{bad');
  assert.equal(run('move', '__batch__', 'down').status, 2);
  assert.equal(readFileSync(state, 'utf8'), '{bad');
});

test('builder wraps the complete PROGRAMS pane before publishing, including indented static help', async () => {
  const { wrapViewportLines } = await import('../ops/preview_scroll.mjs');
  const text = '\x1b[2m    Preview with long indented words across a narrow pane\x1b[0m\n';
  const lines = await wrapViewportLines(text, 26);
  assert.ok(lines.length > 1);
  for (const line of lines) {
    assert.ok(visibleWidth(line) <= 26, line);
    assert.match(plain(line), /^ {4}\S/);
  }
  const r = spawnExited(process.execPath, [path.join(ORBIT, 'ops/preview_scroll.mjs'), 'wrap', '26'], { input: text, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout, lines.join('\n') + '\n');
  const menu = readFileSync(path.join(ORBIT, 'ops/ops_menu.zsh'), 'utf8').split('_ops_chain_put() {')[1].split('\n}\n')[0];
  assert.ok(menu.indexOf('_ops_state_request "$c" wrap') < menu.indexOf('cmp -s'));
  assert.doesNotMatch(menu, /node.*preview_scroll\.mjs/, 'the shared publisher wraps without another Node start');
  assert.ok(menu.indexOf('program_viewport.zsh') < menu.indexOf('gen.__batch__'));
});

test('PROGRAMS viewport preserves indented details and releases a canceled preview lock', { skip: NO_ZSH, timeout: 10_000 }, async t => {
  const { renderViewport } = await import('../ops/preview_scroll.mjs');
  const cache = mkdtempSync(path.join(tmpdir(), 'program-scroll-cancel-')), state = path.join(cache, 'scroll');
  t.after(() => rmSync(cache, { recursive: true, force: true }));
  const child = spawn('zsh', ['-f', '-c', 'zmodload zsh/system; : >>"$1"; zsystem flock -f lock "$1" || exit 2; print READY; read -r reply', 'fixture', `${state}.lock`]);
  t.after(() => child.kill('SIGKILL'));
  const [ready] = await once(child.stdout, 'data'); assert.equal(ready.toString(), 'READY\n');
  const exited = once(child, 'exit'); child.kill('SIGKILL'); await exited;
  const text = '  lane 1\n    unit A\n';
  assert.equal(plain(await renderViewport(text, state, 'program', { height: 6, width: 50 })), text);
  const cached = spawnExited(process.execPath, [path.join(ORBIT, 'ops/preview_scroll.mjs'), 'cached', state, 'program'], { encoding: 'utf8' });
  assert.equal(cached.status, 0, cached.stderr); assert.equal(plain(cached.stdout), text);
  const indented = '\x1b[2m    1234567890 abcdefghij abcdefghij\x1b[0m\n';
  assert.match(plain(await renderViewport(indented, state, 'program', { height: 6, width: 26 })), /^ {4}\S/);
  await renderViewport(Array.from({ length: 30 }, (_, i) => `line ${i}`).join('\n'), state, 'program', { height: 6, width: 50 });
  await Promise.all([1, 2].map(() => new Promise((resolve, reject) => {
    const mover = spawn(process.execPath, [path.join(ORBIT, 'ops/preview_scroll.mjs'), 'move', state, 'program', 'down']);
    t.after(() => mover.kill('SIGKILL'));
    let error = ''; mover.stderr.on('data', chunk => { error += chunk; });
    mover.stdout.resume(); mover.once('error', reject);
    mover.once('exit', code => code === 0 ? resolve() : reject(new Error(error)));
  })));
  assert.equal(JSON.parse(readFileSync(state, 'utf8')).offset, 2, 'concurrent movements are serialized');
});

// A landed program with no runtime state. Its report deliberately differs from today's backlog:
// recorded accepted units must not be inferred from tasks that are DONE now.
const pastPrograms = async t => {
  const p = await programFixture(t), batches = path.join(p.root, 'batches');
  const configFile = path.join(p.root, '.orbit/config.json'), config = JSON.parse(readFileSync(configFile, 'utf8'));
  config.chain.plans = 'batches'; writeFileSync(configFile, JSON.stringify(config));
  for (const id of ['past-one', 'past-two']) {
    const dir = path.join(batches, id); mkdirSync(dir, { recursive: true });
    const source = readFileSync(path.join(p.root, 'plans/fixture-program/PROGRAM.md'), 'utf8')
      .replace('program: fixture-program', `program: ${id}`)
      .replace('title: "Two stages over the fixture plans"', 'title: "Remember the purpose"\noutcome: "Past work remains inspectable."')
      .replace('title: "The engine first"', 'title: "Expose the record"\n    outcome: "Operators can read past progress."');
    writeFileSync(path.join(dir, 'PROGRAM.md'), source);
  }
  for (const [folder, ids] of [['two-unit', ['EN-000000000001', 'EN-000000000002']], ['two-unit-b', ['EN-000000000003', 'EN-000000000004']]]) {
    const file = path.join(p.root, 'plans', folder, 'PLAN.md'); let index = 0;
    writeFileSync(file, readFileSync(file, 'utf8').replace(/pool: "nothing: the dry agent does no unit work"/g, () => `tasks: [${ids[index++]}]`));
  }
  mkdirSync(path.join(p.root, 'backlog/archive'), { recursive: true });
  for (const [id, title, status] of [['EN-000000000001', 'Preserve the record', 'DONE'], ['EN-000000000002', 'Explain the result', 'TODO'], ['EN-000000000003', 'Resolve the hold', 'BLOCKED']]) {
    writeFileSync(path.join(p.root, 'backlog', status === 'DONE' ? 'archive' : '', `${id.toLowerCase()}.md`), `---\nid: ${id}\ntitle: ${title}\nstatus: ${status}\n---\n`);
  }
  const report = path.join(batches, 'past-one/REPORT.md');
  writeFileSync(report, '# Program report\n\n## Status and metrics\n\n```json\n' + JSON.stringify({ program: 'past-one',
    budget: { settled: 12, outstanding: 3, remaining: 85, cost_unknown: true },
    metrics: { program: { accepted_units: 3, cost_per_accepted_unit: 4, first_pass_share: 2 / 3, retries: 2, usage_coverage: { covered_runs: 1, runs: 2 } },
      stages: { engine: { accepted_units: 2, retries: 1 } } } }, null, 2) + '\n```\n\n## Stage reports\n');
  p.git('add', 'batches', 'plans', 'backlog', '.orbit/config.json'); p.git('commit', '-qm', 'land past program records');
  // Landed: program status reads the backlog from the base, not the working tree (BF-MV4BRR5Z6BIB).
  p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  rmSync(p.opts.programsRoot, { recursive: true });
  const cli = (...args) => spawnExited(process.execPath, [WATCH, '--repo', p.root, ...args], { cwd: p.home, env: p.env, encoding: 'utf8' });
  return { p, report, cli };
};

test('PROGRAMS lists past programs from the committed record without local state', async t => {
  const { p, cli } = await pastPrograms(t), before = treeSnapshot(p.root);
  const rows = cli('--rows'); assert.equal(rows.status, 0, rows.stderr);
  assert.equal(plain(rows.stdout), 'past-one\tpast-one  recorded\npast-two\tpast-two  recorded\n', 'a committed-only program is labelled recorded');
  const detail = cli('--detail', 'past-one'); assert.equal(detail.status, 0, detail.stderr);
  const text = plain(detail.stdout);
  assert.match(text, /^Program past-one: Remember the purpose\nOutcome: Past work remains inspectable\./);
  assert.match(text, /from the committed record/);
  assert.match(text, /^Stage engine: Expose the record\n  Outcome: Operators can read past progress\./m);
  assert.match(text, /✓ 1 first.*EN-000000000001: Preserve the record.*DONE/);
  assert.match(text, /· 2 second.*EN-000000000002: Explain the result.*TODO/);
  assert.match(text, /! 1 first.*EN-000000000003: Resolve the hold.*BLOCKED/);
  assert.match(text, /\? 2 second.*EN-000000000004.*unknown/);
  assert.match(text, /Metrics: 3 accepted.*\$4\.00 per accepted unit.*first pass 67% of 3 accepted/);
  assert.match(text, /\$12\.00 settled.*\$3\.00 outstanding.*some costs unknown/);
  assert.match(text, /retries: 2/);
  assert.match(text, /covered runs: 1/);
  assert.match(text, /engine:\n\s+accepted units: 2/);
  assert.doesNotMatch(text, /Next:|Waiter:|^Stage .* · current$|PR #|Full JSON: orbit chain program status/m);
  assert.equal(cli('--summary').stdout, '', 'records are not waiting local programs');
  const live = cli('--live-runs', 'past-one'); assert.equal(live.status, 0, live.stderr);
  assert.match(live.stdout, /No live member run/);
  const second = cli('--detail', 'past-two'); assert.match(second.stdout, /REPORT.md.*missing/);
  assert.match(second.stdout, /Preserve the record/);
  assert.equal(existsSync(p.opts.programsRoot), false);
  assert.deepEqual(treeSnapshot(p.root), before, 'browsing creates no state, locks, or git changes');
});

test('committed program browser reports corrupt reports and unsafe plans without hiding other records', async t => {
  const { p, report, cli } = await pastPrograms(t);
  writeFileSync(report, '```json\n{broken\n```\n');
  assert.match(cli('--detail', 'past-one').stdout, /Recorded metrics: unavailable/);
  writeFileSync(report, '```json\n{"program":"wrong-program","metrics":{"program":{"accepted_units":99}}}\n```\n');
  assert.doesNotMatch(cli('--detail', 'past-one').stdout, /99 accepted/);
  assert.match(cli('--detail', 'past-one').stdout, /Recorded metrics: unavailable/);
  const file = path.join(p.root, 'batches/past-one/PROGRAM.md');
  writeFileSync(file, readFileSync(file, 'utf8').replace('plans/two-unit/PLAN.md', '../outside/PLAN.md'));
  assert.match(cli('--detail', 'past-one').stdout, /Unable to read status/);
  assert.match(cli('--detail', 'past-two').stdout, /Remember the purpose/);
  assert.equal(cli('--live-runs', '../unsafe').status, 1);
});

test('local program state takes precedence over its committed definition and is listed once', async t => {
  const p = await programFixture(t);
  p.edit(s => { s.snapshot.title = 'Runtime snapshot title'; });
  const before = treeSnapshot(p.root);
  const rows = readPrograms(p.opts.programsRoot, { root: p.root });
  assert.deepEqual(rows, [p.id]);
  assert.match(await render(p), /Runtime snapshot title/);
  assert.doesNotMatch(await render(p), /from the committed record/);
  assert.deepEqual(treeSnapshot(p.root), before);
});

test('Program status explains snapshotted purpose and backlog task titles without changing state', async t => {
  const { p } = await midway(t);
  p.edit(s => {
    s.snapshot.title = 'Explain the work'; s.snapshot.outcome = 'Operators understand why it matters.';
    s.snapshot.stages[0].title = 'Expose purpose'; s.snapshot.stages[0].outcome = 'Status names the intended result.';
  });
  p.opts.records = [{ id: 'EN-1A', title: 'Show the program purpose', status: 'DONE' },
    { id: 'EN-2A', title: 'Open the chosen run', status: 'TODO' }];
  const before = treeSnapshot(p.root), status = await queryProgram(p.id, p.opts), text = await render(p);
  assert.equal(status.title, 'Explain the work');
  assert.equal(status.outcome, 'Operators understand why it matters.');
  assert.deepEqual(status.stages[0], { id: 'engine', title: 'Expose purpose', outcome: 'Status names the intended result.' });
  assert.match(text, /^Program fixture-program: Explain the work\nOutcome: Operators understand why it matters\./);
  assert.match(text, /^Stage engine: Expose purpose · current · 1\/2 units closed\n  Outcome: Status names the intended result\./m);
  assert.match(text, /^    ✓ 1 first · EN-1A: Show the program purpose, EN-1B +PR #12 merged/m);
  assert.match(text, /^    ▸ 2 second · EN-2A: Open the chosen run, EN-2B +PR #13 open/m);
  assert.match(text, /^Stage briefs: Then the briefs that use it · not started · 1\/2 units closed$/m);
  assert.deepEqual(treeSnapshot(p.root), before);
});

for (const adapter of [false, true]) test(`Program status CLI reads titles from open and archived backlog tasks and omits absent outcomes${adapter ? ' with an unrelated adapter' : ''}`, async t => {
  const p = await programFixture(t);
  if (adapter) {
    writeFileSync(path.join(p.root, 'adapter.mjs'), 'export const baseCiStatus = async () => ({ status: "green", detail: "fixture" });\n');
    const file = path.join(p.root, '.orbit/config.json'), config = JSON.parse(readFileSync(file, 'utf8'));
    config.adapter = 'adapter.mjs'; writeFileSync(file, JSON.stringify(config));
  }
  p.edit(s => { s.snapshot.stages[0].lanes[0].plan_snapshot.units[0].scope.tasks = ['EN-000000000001', 'EN-000000000002', 'EN-000000000003']; });
  mkdirSync(path.join(p.root, 'backlog/archive'), { recursive: true });
  writeFileSync(path.join(p.root, 'backlog/en-000000000001.md'), '---\nid: EN-000000000001\ntitle: Explain the live work\nstatus: TODO\n---\n');
  writeFileSync(path.join(p.root, 'backlog/archive/en-000000000002.md'), '---\nid: EN-000000000002\ntitle: Explain the accepted work\nstatus: DONE\n---\n');
  // Program status reads the backlog as landed on the base (BF-MV4BRR5Z6BIB), so the tasks land first.
  p.git('add', '-A'); p.git('commit', '-q', '-m', 'tasks'); p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  const before = treeSnapshot(p.root);
  // A preview wide enough that the task list stays on its row.
  const r = spawnExited(process.execPath, [WATCH, '--repo', p.root, '--detail', p.id], { cwd: p.home, env: { ...p.env, FZF_PREVIEW_COLUMNS: '200' }, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(plain(r.stdout), /^Program fixture-program: Two stages over the fixture plans$/m);
  assert.match(plain(r.stdout), /EN-000000000001: Explain the live work, EN-000000000002: Explain the accepted work, EN-000000000003/);
  assert.doesNotMatch(r.stdout, /Outcome:|undefined|null/);
  assert.deepEqual(treeSnapshot(p.root), before);
});

test('live member rows select only the requested program and exclude ended and unstarted members', async t => {
  const { p, member } = await midway(t);
  p.member('unstarted');
  const before = treeSnapshot(p.root);
  const cli = id => spawnExited(process.execPath, [WATCH, '--repo', p.root, '--live-runs', id], { cwd: p.home, env: p.env, encoding: 'utf8' });
  const r = cli(p.id);
  assert.equal(r.status, 0, r.stderr);
  assert.match(plain(r.stdout), /^member\t.*member/);
  assert.doesNotMatch(r.stdout, /unstarted/);
  assert.deepEqual(treeSnapshot(p.root), before);
  p.log('run-ended', { stage: 'engine', lane: 0, run_id: member.runId, reason: 'operator',
    units_done: [1], cost_usd: 0, cost_unknown: true, uncovered_launches: 0, throttled: 0 });
  const ended = cli(p.id);
  assert.equal(ended.status, 0, ended.stderr);
  assert.match(ended.stdout, /^__empty__\tNo live member run/);
  assert.equal(cli('../unsafe').status, 1);
});

// Drive the real zsh flow; only terminal input is replaced. The fake finder selects h, then the
// requested live member, then renders the initial Run history preview before returning to the program list.
for (const liveCount of [0, 1, 2]) test(`h opens the chosen member's Run history with ${liveCount} live runs`, { skip: NO_ZSH }, async t => {
  const p = await programFixture(t);
  p.edit(s => { s.snapshot.stages[0].lanes.push(structuredClone(s.snapshot.stages[1].lanes[0])); s.snapshot.stages.pop(); });
  p.log('stage-start', { stage: 'engine' });
  for (let lane = 0; lane < liveCount; lane++) {
    const m = p.member(`live-${lane}`), attempt = randomUUID();
    p.log('run-starting', { attempt, stage: 'engine', lane, run_id: m.runId, first_unit: 1 });
    p.log('run-started', { attempt, stage: 'engine', lane, run_id: m.runId, first_unit: 1, plan: m.ctx().run.plan, supervisor_pid: process.pid, supervisor_session_id: 'super' });
    m.append('supervisor-start', { session_id: 'super', pid: process.pid, first_unit: 1 });
    m.append('unit-start', { unit: 1 });
    m.append('pr-opened', { unit: 1, pr: 100 + lane });
  }
  p.member('older-unstarted');
  const bin = path.join(p.home, 'bin'), calls = path.join(p.home, 'calls.jsonl'); mkdirSync(bin);
  writeFileSync(path.join(bin, 'fzf'), `#!${process.execPath}
const fs = require('fs'), cp = require('child_process');
const argv = process.argv.slice(2), stdin = fs.readFileSync(0, 'utf8');
const calls = fs.existsSync(process.env.PICK_CALLS) ? fs.readFileSync(process.env.PICK_CALLS, 'utf8').trim().split('\\n').filter(Boolean).map(JSON.parse) : []; // safety-allow: the stub reads the calls its earlier runs appended, each exited
fs.appendFileSync(process.env.PICK_CALLS, JSON.stringify({ argv, stdin }) + '\\n');
const title = argv.find(a => a.startsWith('--border-label='));
if (title === '--border-label= program status ' && !calls.length) {
  if (!argv.includes('--expect=h')) process.exit(130);
  process.stdout.write('h\\n' + stdin.trim() + '\\n');
} else if (title === '--border-label= live member runs ') {
  const row = stdin.split('\\n').find(l => l.startsWith(process.env.PICK_RUN + '\\t'));
  if (row) process.stdout.write(row + '\\n'); else process.exit(130);
} else if (title === '--border-label= run history ') {
  const id = stdin.split('\\n')[0].split('\\t')[0];
  const preview = argv.find(a => a.startsWith('--preview=')).slice(10).replace('{1}', "'" + id + "'");
  const r = cp.spawnSync('zsh', ['-f', '-c', preview], { encoding: 'utf8', env: process.env }); // env-allow: the stand-in fzf forwards the environment it was given
  process.stderr.write(r.stdout + r.stderr); process.exit(130);
} else process.exit(130);
`, { mode: 0o755 });
  const before = snapshot(p.dir), selected = `live-${Math.max(0, liveCount - 1)}`;
  const r = spawnExited('zsh', ['-f', '-c', 'source "$ORBIT_HOME/ops/agents.zsh"; _wt_program_status'], {
    cwd: p.root, env: { ...p.env, PATH: `${bin}:${process.env.PATH}`, ORBIT_HOME: ORBIT, ORBIT_MAIN: p.root, // path-allow: zsh, fzf and python3 drive the scratch program watcher terminal
      OPS_ASSUME_TTY: '1', PICK_CALLS: calls, PICK_RUN: selected }, encoding: 'utf8', timeout: 30_000 });
  assert.equal(r.status, 0, r.stderr);
  const history = readFileSync(calls, 'utf8').trim().split('\n').map(JSON.parse);
  assert.ok(history[0].argv.some(a => a.startsWith('--footer=') && a.includes('h run history')));
  const members = history.find(c => c.argv.includes('--border-label= live member runs '));
  assert.ok(members, 'h reaches the live-member selector');
  assert.doesNotMatch(members.stdin, /older-unstarted/);
  const run = history.find(c => c.argv.includes('--border-label= run history '));
  if (liveCount) {
    assert.ok(run, 'the choice opens Run history');
    assert.equal(run.stdin.split('\n')[0].split('\t')[0], selected);
    assert.match(plain(r.stderr), new RegExp(`pr-opened  unit 1  PR #${99 + liveCount}`));
  } else {
    assert.equal(run, undefined); assert.match(members.stdin, /No live member run/);
  }
  assert.equal(history.at(-1).argv.find(a => a.startsWith('--border-label=')), '--border-label= program status ');
  assert.deepEqual(snapshot(p.dir), before);
});

test('program detail explains a memory hold even after an unrelated event', async t => {
  const p = await programFixture(t); memoryHold(p);
  p.log('found-held', { items: ['a discovery'], run_id: null, unit: null });
  const wake = new Date(p.opts.at + 900_000).toISOString();
  p.edit(s => { s.waiter = { pid: 4321, at: wake }; }); p.alive.add(4321);
  const before = snapshot(p.dir), detail = plain(await browserDetail(p.opts.programsRoot, p.id, { ...p.opts, width: 400 }));
  assert.match(detail, /^Next: start \(held: headroom-memory, rechecks 1\/8\) · stage engine$/m);
  assert.match(detail, /^Waiting on: .*headroom-memory · memory pressure warn.*rechecks 1\/8.*next wake: /m);
  assert.ok(detail.split('\n').find(l => l.startsWith('Waiting on:')).includes(wake));
  assert.deepEqual(snapshot(p.dir), before);
});

test('program detail explains a held worktree with holder age rechecks and parked state', async t => {
  const p = await programFixture(t), wake = new Date(p.opts.at + 15_000).toISOString();
  p.edit(s => {
    s.worktree_wait = { session_id: 'planner', pid: 9876, worktree: '/fixture/planner', held_since: new Date(p.opts.at - 120_000).toISOString(), rechecks: 2, parked: false, next_wake: wake };
    s.waiter = { pid: 4321, at: wake };
  });
  let detail = plain(await browserDetail(p.opts.programsRoot, p.id, { ...p.opts, width: 400 }));
  assert.match(detail, /^Waiting on: .*program worktree.*planner.*pid 9876.*held 2m.*rechecks 2\/8.*parked: no.*next wake: /m);
  p.edit(s => { s.worktree_wait = { ...s.worktree_wait, rechecks: 8, parked: true, next_wake: null }; s.waiter = null; });
  detail = plain(await browserDetail(p.opts.programsRoot, p.id, { ...p.opts, width: 400 }));
  assert.match(detail, /^Waiting on: .*rechecks 8\/8.*parked: yes.*next wake: none$/m);
});

test('program detail with nothing held has no Waiting on line and clears stale admissions', async t => {
  const p = await programFixture(t);
  assert.doesNotMatch(await browserDetail(p.opts.programsRoot, p.id, p.opts), /^Waiting on:/m);
  memoryHold(p);
  const held = p.entries().find(e => e.event === 'admission');
  p.log('admission', { ...held, decision: 'admit', codes: [], recheck: 0 });
  const detail = plain(await browserDetail(p.opts.programsRoot, p.id, p.opts));
  assert.match(detail, /^Next: start · stage engine$/m);
  assert.doesNotMatch(detail, /^Waiting on:/m);
});

// A planner's break after stage engine (an `orbit update` point): a logged program hold, not an admission.
const routeHold = p => {
  const id = randomUUID();
  p.log('held', { id, scope: 'program', reason: 'route', effective: 'after-stage', stage: 'engine', task: 'EN-000000000001', detail: 'update Orbit before briefs' });
  return id;
};
const waitingLine = text => plain(text).split('\n').find(l => l.startsWith('Waiting on:'));

test('program detail explains a program hold with its reason, task and release command', async t => {
  const p = await programFixture(t), id = routeHold(p);
  const release = `orbit chain program wake ${p.id} --release ${id}`;
  const later = Date.parse(p.entries().find(e => e.event === 'held').ts) + 300_000;
  let status = await queryProgram(p.id, { ...p.opts, at: later });
  let line = waitingLine(statusDetail(status, { at: later }));
  assert.ok(line, 'a logged hold adds a Waiting on line');
  for (const part of ['route', 'update Orbit before briefs', 'scope program', 'after stage engine', 'task EN-000000000001', 'held 5m', release]) {
    assert.ok(line.includes(part), `${part} in ${line}`);
  }
  assert.match(plain(statusDetail(status)), /^Next: stage-start · stage engine$/m, 'the hold is not yet why the program waits');
  p.log('stage-start', { stage: 'engine' });
  p.log('stage-end', { stage: 'engine', units_done: 2, cost_usd: 0, clean: true, report: 'done' });
  const before = treeSnapshot(p.root);
  status = await queryProgram(p.id, p.opts);
  // A preview wide enough that the Waiting on line stays whole.
  const dashboard = plain(renderProgramStatus(status, { at: p.opts.at, width: 400 }));
  for (const text of [plain(statusDetail(status, { at: p.opts.at })), dashboard]) {
    assert.match(text, /^Next: wait \(held: route\)/m);
    assert.ok(waitingLine(text).includes(release));
  }
  assert.ok(plain(await browserDetail(p.opts.programsRoot, p.id, { ...p.opts, width: 400 })).includes(release));
  assert.deepEqual(treeSnapshot(p.root), before, 'the view writes nothing in the repository');
});

test('program detail drops a released hold', async t => {
  const p = await programFixture(t), id = routeHold(p);
  assert.ok(waitingLine(await browserDetail(p.opts.programsRoot, p.id, { ...p.opts, width: 400 }))?.includes(`--release ${id}`), 'shown while held');
  p.log('released', { held_id: id, detail: 'operator wake --release' });
  const status = await queryProgram(p.id, p.opts);
  assert.deepEqual(status.holds, []);
  for (const text of [statusDetail(status), renderProgramStatus(status), await browserDetail(p.opts.programsRoot, p.id, p.opts)]) {
    assert.doesNotMatch(plain(text), new RegExp(`^Waiting on:|--release ${id}|held: route`, 'm'));
  }
});

test('program detail ignores holds from completed stages and terminal programs', async t => {
  const p = await programFixture(t); memoryHold(p);
  p.log('stage-end', { stage: 'engine', units_done: 2, cost_usd: 0, clean: true, report: 'done' });
  const status = await queryProgram(p.id, p.opts);
  assert.deepEqual(status.admission_holds, []);
  assert.doesNotMatch(plain(statusDetail(status)), /^Waiting on:|^Next:.*held:/m);
  p.edit(s => { s.terminal = { reason: 'operator' }; });
  assert.doesNotMatch(await browserDetail(p.opts.programsRoot, p.id, p.opts), /^Waiting on:/m);
});

test('PROGRAMS counts waiting programs and reasons over fixture directories without writing', async t => {
  const p = await programFixture(t); memoryHold(p);
  let statuses = await readProgramStatuses(p.opts.programsRoot, p.opts);
  assert.deepEqual(programCounts(statuses), { waiting: 1, reasons: ['memory'], held: 0, held_reasons: [], stalled: 1, stalled_reasons: ['no waiter'] });
  assert.equal(plain(programSummary(statuses)), '1 waiting to start (memory) · 1 stalled (no waiter)');
  const copy = (id, terminal = null) => {
    const dir = path.join(p.opts.programsRoot, id); cpSync(p.dir, dir, { recursive: true });
    const state = { ...p.state(), program: id, terminal }; state.snapshot.program = id;
    writeFileSync(path.join(dir, 'program.json'), JSON.stringify(state));
    writeFileSync(path.join(dir, 'log.jsonl'), '');
  };
  copy('initialised'); copy('terminal', { reason: 'operator' });
  mkdirSync(path.join(p.opts.programsRoot, 'broken'));
  writeFileSync(path.join(p.opts.programsRoot, 'broken/program.json'), '{');
  const before = treeSnapshot(p.root);
  statuses = await readProgramStatuses(p.opts.programsRoot, p.opts);
  assert.deepEqual(programCounts(statuses), { waiting: 2, reasons: ['memory'], held: 0, held_reasons: [], stalled: 2, stalled_reasons: ['no waiter'] });
  const rowsBefore = structuredClone(statuses);
  assert.equal(programSummary(statuses), '2 waiting to start (memory) · 2 stalled (no waiter)');
  assert.deepEqual(statuses, rowsBefore, 'the counts and text are pure');
  assert.deepEqual(treeSnapshot(p.root), before, 'the view writes nothing in the repository');
  const member = p.member(), attempt = randomUUID();
  p.log('run-starting', { attempt, stage: 'engine', lane: 0, run_id: member.runId, first_unit: 1 });
  statuses = await readProgramStatuses(p.opts.programsRoot, p.opts);
  assert.deepEqual(programCounts(statuses), { waiting: 1, reasons: [], held: 0, held_reasons: [], stalled: 1, stalled_reasons: ['no waiter'] }, 'an occupied launch is excluded');
  p.log('run-started', { attempt, stage: 'engine', lane: 0, run_id: member.runId, first_unit: 1, plan: member.ctx().run.plan, supervisor_pid: 1234, supervisor_session_id: 'super' });
  member.append('supervisor-start', { session_id: 'super', first_unit: 1 }); p.alive.add(1234);
  assert.deepEqual(programCounts(await readProgramStatuses(p.opts.programsRoot, p.opts)), { waiting: 1, reasons: [], held: 0, held_reasons: [], stalled: 1, stalled_reasons: ['no waiter'] }, 'a live member is excluded');
  assert.equal(programSummary([]), '');
});

test('PROGRAMS counts a logged hold among waiting reasons', async t => {
  const p = await programFixture(t), id = routeHold(p);
  const before = treeSnapshot(p.root);
  let statuses = await readProgramStatuses(p.opts.programsRoot, p.opts);
  assert.deepEqual(programCounts(statuses), { waiting: 1, reasons: ['route'], held: 0, held_reasons: [], stalled: 1, stalled_reasons: ['no waiter'] });
  assert.equal(plain(programSummary(statuses)), '1 waiting to start (route) · 1 stalled (no waiter)');
  assert.deepEqual(treeSnapshot(p.root), before, 'the view writes nothing in the repository');
  p.log('released', { held_id: id, detail: 'operator wake --release' });
  statuses = await readProgramStatuses(p.opts.programsRoot, p.opts);
  assert.deepEqual(programCounts(statuses), { waiting: 1, reasons: [], held: 0, held_reasons: [], stalled: 1, stalled_reasons: ['no waiter'] }, 'a released hold is no longer a reason');
  assert.equal(plain(programSummary(statuses)), '1 waiting to start · 1 stalled (no waiter)');
});

test('PROGRAMS header and menu row include waiting reasons alongside live run counts', async t => {
  const p = await programFixture(t); memoryHold(p);
  p.edit(s => { s.worktree_wait = { session_id: 'planner', pid: 1234, held_since: new Date(p.opts.at).toISOString(), rechecks: 0, parked: false }; });
  const summary = programSummary(await readProgramStatuses(p.opts.programsRoot, p.opts));
  assert.equal(summary, '1 waiting to start (memory, worktree) · 1 stalled (no waiter)');
  for (const counts of ['0 0', '0 3', '2 1']) {
    const r = spawnExited('sh', [path.join(ORBIT, 'ops/ops_view.sh'), 'rows', '0', '0', 'off', '0', '', `${counts} ${summary}`], { env: p.env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(plain(r.stdout), counts.startsWith('0 ') ? /PROGRAMS · 1 waiting to start \(memory, worktree\) · 1 stalled \(no waiter\)/ : /PROGRAMS · 2 live runs · 1 needs you · 1 waiting to start \(memory, worktree\) · 1 stalled \(no waiter\)/);
    if (counts.startsWith('0 ')) assert.doesNotMatch(r.stdout.split('\n').find(l => l.startsWith('__batch__')), /7;31m|needs you/, 'stale needs-you counts cannot highlight waiting programs');
  }
  const cli = spawnExited(process.execPath, [WATCH, '--repo', p.root, '--summary'], { cwd: p.home, env: p.env, encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr);
  assert.equal(plain(cli.stdout), `PROGRAMS · ${summary}\n\n`);
});

test('PROGRAMS waiting count is wired through preview cache and row refresh (source)', () => {
  const source = readFileSync(path.join(ORBIT, 'ops/ops_menu.zsh'), 'utf8');
  const body = name => source.match(new RegExp(`^${name}\\(\\) \\{[^\\n]*\\n([\\s\\S]*?)^\\}$`, 'm'))?.[1] ?? assert.fail(name);
  const reader = readFileSync(path.join(ORBIT, 'ops/menu_programs.mjs'), 'utf8');
  assert.match(reader, /readProgramStatuses\(programs, \{ root: main, runRoot: runs, at \}\)/);
  assert.match(reader, /programSummary\(statuses\)/);
  assert.match(reader, /writeFileSync\(join\(cache, 'batch.count.new'\), count\)/);
  assert.match(body('_ops_chain_put'), /\[\[ \$2 == ready \]\] \|\| .*menu_programs\.mjs/);
  assert.match(body('_ops_chain_watch'), /_ops_chain_put "\$c" ready/);
  assert.match(body('_ops_chain_put'), /mv -f "\$c\/batch.count.new" "\$c\/batch.count"; _ops_menu_state/);
  assert.match(body('_ops_menu_state'), /batch=\$\(<"\$c\/batch.count"\)/);
});

test('PROGRAMS waiting count reaches the real zsh pane and row and clears on terminal', { skip: NO_ZSH }, async t => {
  const p = await programFixture(t); memoryHold(p);
  const cache = mkdtempSync(path.join(tmpdir(), 'ops-program-cache-')); t.after(() => rmSync(cache, { recursive: true, force: true }));
  const run = () => spawnExited('zsh', ['-f', '-c', `
source "$ORBIT_HOME/ops/agents.zsh"
_ops_list_width() { print 200; }
_ops_chain_put "$PROGRAM_CACHE"
cat "$PROGRAM_CACHE/pane.__batch__"
cat "$PROGRAM_CACHE/menu.off"
`], { cwd: p.root, env: { ...p.env, ORBIT_HOME: ORBIT, ORBIT_MAIN: p.root, PROGRAM_CACHE: cache }, encoding: 'utf8', timeout: 30_000 });
  const before = treeSnapshot(p.root), r = run();
  assert.equal(r.status, 0, r.stderr);
  assert.match(plain(r.stdout), /^PROGRAMS · 1 waiting to start \(memory\) · 1 stalled \(no waiter\)$/m);
  assert.match(plain(r.stdout), /__batch__\t .*PROGRAMS · 1 waiting to start \(memory\) · 1 stalled \(no waiter\)/);
  assert.equal(readFileSync(path.join(cache, 'batch.count'), 'utf8').trim(), '0 0 1 waiting to start (memory) · 1 stalled (no waiter)');
  assert.deepEqual(treeSnapshot(p.root), before);
  p.edit(s => { s.terminal = { reason: 'operator' }; });
  const ended = run(); assert.equal(ended.status, 0, ended.stderr);
  assert.doesNotMatch(plain(ended.stdout), /waiting to start|stalled/);
  assert.match(plain(ended.stdout), /PROGRAMS: status and run history/);
  assert.equal(readFileSync(path.join(cache, 'batch.count'), 'utf8').trim(), '0 0');
});

test('retired programs empty rows and detail point to DRAIN without writing', async t => {
  const p = await programFixture(t);
  const before = treeSnapshot(p.root);
  for (const text of [plain(browserRows([])), plain(await browserDetail(p.opts.programsRoot, '__empty__', p.opts))]) {
    assert.match(text, /No program has been initialised yet/);
    assert.match(text, /Programs are retired/);
    assert.match(text, /DRAIN \(orbit drain\)/);
    assert.match(text, /drain\.grant/);
    assert.doesNotMatch(text, /New program/);
  }
  assert.deepEqual(treeSnapshot(p.root), before);
});

test('program rows include every initialised program and explain the empty state', async t => {
  const p = await programFixture(t), programs = path.join(p.root, 'separate programs');
  assert.deepEqual(readPrograms(programs), []);
  assert.match(browserRows([]), /^__empty__\tNo program has been initialised yet/);
  for (let n = 0; n < 8; n++) {
    const dir = path.join(programs, `program-${n}`); mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'program.json'), '{}');
  }
  mkdirSync(path.join(programs, 'not-initialised'));
  mkdirSync(path.join(programs, 'unsafe;name'));
  writeFileSync(path.join(programs, 'unsafe;name', 'program.json'), '{}');
  symlinkSync(p.dir, path.join(programs, 'linked'), 'dir');
  const ids = readPrograms(programs);
  assert.deepEqual(ids, Array.from({ length: 8 }, (_, n) => `program-${n}`));
  // An empty program.json is listed, as unreadable, so the operator sees it rather than a hole in the list; the
  // project's committed record (no local state in this directory) is listed beside them as recorded.
  const rows = await readProgramRows(programs, p.opts);
  assert.deepEqual(rows.map(r => [r.id, r.state.name, r.state.role]), [[p.id, 'recorded', 'dim'], ...ids.map(id => [id, 'unreadable', 'fail'])]);
  assert.ok(rows.slice(1).every(r => /^unreadable: /.test(r.state.text)), JSON.stringify(rows[1]));
  assert.equal(browserRows(rows).split('\n').length, 9);
  assert.match(plain(browserRows(rows)), /^program-7\tprogram-7        ✗ unreadable$/m, 'ids are padded to the longest');
});

const stateOf = async (p, extra = {}) => programState(await queryProgram(p.id, { ...p.opts, ...extra }), { entries: p.entries() });

test('programState says working, parked, held or stalled with its why, or stopping and the terminal states, from its records', async t => {
  const fresh = await programFixture(t), initAt = fresh.entries().at(-1).ts, wake = new Date(fresh.opts.at + 900_000).toISOString();
  // Initialised with nothing driving it: stalled, and nothing happens until the operator wakes it.
  assert.deepEqual(await stateOf(fresh), { name: 'stalled', role: 'fail', since: initAt, text: `stalled: no waiter since ${initAt}` });
  fresh.edit(s => { s.waiter = { pid: 4321, at: wake, generation: 1 }; }); fresh.alive.add(4321);
  assert.deepEqual(await stateOf(fresh), { name: 'parked', role: 'dim', since: null, text: `parked: next wake ${wake} by waiter 4321` });
  // A stale waiter pid (a reboot): stalled, however recent the waiter record.
  fresh.alive.delete(4321);
  assert.deepEqual(await stateOf(fresh), { name: 'stalled', role: 'fail', since: initAt, text: `stalled: waiter gone (pid 4321) since ${initAt}` });
  // A recorded admission hold is parked while a waiter will recheck it; with the waiter gone nothing will.
  memoryHold(fresh);
  const heldAt = fresh.entries().findLast(e => e.event === 'admission').ts;
  assert.deepEqual(await stateOf(fresh), { name: 'stalled', role: 'fail', since: heldAt, text: `stalled: waiter gone (pid 4321) since ${heldAt}` });
  fresh.alive.add(4321);
  assert.deepEqual(await stateOf(fresh), { name: 'parked', role: 'dim', since: heldAt, text: `parked: headroom-memory · next wake ${wake} by waiter 4321` });
  // A parked program worktree waits on the operator; one still rechecking is parked only while its waiter lives.
  const parked = await programFixture(t), heldSince = new Date(parked.opts.at - 120_000).toISOString();
  parked.edit(s => { s.worktree_wait = { session_id: 'planner', pid: 9876, worktree: '/fixture/planner', held_since: heldSince, rechecks: 8, parked: true, next_wake: null }; });
  assert.deepEqual(await stateOf(parked), { name: 'held', role: 'input', since: heldSince, text: `needs you: worktree since ${heldSince} · orbit chain program wake ${parked.id}` });
  parked.edit(s => { s.worktree_wait = { ...s.worktree_wait, rechecks: 2, parked: false, next_wake: wake }; });
  assert.equal((await stateOf(parked)).name, 'stalled');
  parked.edit(s => { s.waiter = { pid: 4321, at: wake }; }); parked.alive.add(4321);
  assert.deepEqual(await stateOf(parked), { name: 'parked', role: 'dim', since: heldSince, text: `parked: worktree · next wake ${wake} by waiter 4321` });
  // A logged hold the wait names: held for the operator without a waiter, with the one command that releases it.
  const held = await programFixture(t), heldId = routeHold(held);
  held.log('stage-start', { stage: 'engine' });
  held.log('stage-end', { stage: 'engine', units_done: 2, cost_usd: 0, clean: true, report: 'done' });
  const routeAt = held.entries().find(e => e.event === 'held' && e.id === heldId).ts;
  assert.deepEqual(await stateOf(held), { name: 'held', role: 'input', since: routeAt, text: `needs you: route since ${routeAt} · orbit chain program wake ${held.id} --release ${heldId}` });
  // An untimed HOLD (a spend cap) is the operator's too.
  const capped = await programFixture(t);
  writeFileSync(path.join(capped.runRoot, 'HOLD'), JSON.stringify({ until: null, reason: 'spend cap', run_id: 'other' }));
  assert.deepEqual(await stateOf(capped), { name: 'held', role: 'input', since: null, text: `needs you: usage-limit · remove the runs folder's HOLD, then orbit chain program wake ${capped.id}` });
  // A boundary session deciding is working; one that died without settling leaves the program stalled.
  const lease = await programFixture(t), leaseSince = new Date(lease.opts.at - 60_000).toISOString();
  lease.edit(s => { s.boundary = { pid: 5555, lease: 2, since: leaseSince }; }); lease.alive.add(5555);
  assert.deepEqual(await stateOf(lease), { name: 'working', role: 'ok', since: leaseSince, text: `working: boundary session · lease 2 since ${leaseSince}` });
  lease.alive.delete(5555);
  assert.equal((await stateOf(lease)).text, `stalled: boundary gone (lease 2) since ${lease.entries().at(-1).ts}`);
  // A live member run, then its drain, then each terminal reason.
  const { p, member } = await midway(t), startedAt = p.entries().findLast(e => e.event === 'run-started').ts;
  assert.deepEqual(await stateOf(p), { name: 'working', role: 'ok', since: startedAt, text: `working: member run ${member.runId} since ${startedAt}` });
  p.edit(s => { s.stopping = { reason: 'operator', since: '2026-10-13T22:34:00Z' }; });
  assert.deepEqual(await stateOf(p), { name: 'stopping', role: 'warn', since: '2026-10-13T22:34:00Z', text: 'stopping: operator since 2026-10-13T22:34:00Z' });
  for (const [terminal, name, text] of [
    [{ reason: 'operator', at: '2026-10-13T23:54:00Z' }, 'stopped', 'stopped by operator at 2026-10-13T23:54:00Z'],
    [{ reason: 'program-complete', at: '2026-10-14T01:00:00Z' }, 'complete', 'complete at 2026-10-14T01:00:00Z'],
    [{ reason: 'budget', at: '2026-10-14T02:00:00Z' }, 'ended: budget', 'ended: budget at 2026-10-14T02:00:00Z'],
    [{ reason: 'operator' }, 'stopped', 'stopped by operator'],
  ]) {
    p.edit(s => { s.terminal = terminal; });
    assert.deepEqual(await stateOf(p), { name, role: 'dim', since: terminal.at ?? null, text }, name);
  }
  // Pure: the same status gives the same state, and the status is untouched.
  const status = await queryProgram(p.id, p.opts), copy = structuredClone(status);
  assert.deepEqual(programState(status), programState(status));
  assert.deepEqual(status, copy);
  // No state is named live, waiting or dead any more.
  for (const f of [fresh, parked, held, capped, lease, p]) assert.doesNotMatch((await stateOf(f)).name, /^(live|waiting|dead)$/);
});

test('PROGRAMS counts held and stalled programs with their reasons beside the waiting ones, without writing', async t => {
  const held = await programFixture(t); routeHold(held);
  held.log('stage-start', { stage: 'engine' });
  held.log('stage-end', { stage: 'engine', units_done: 2, cost_usd: 0, clean: true, report: 'done' });
  const before = treeSnapshot(held.root);
  let statuses = await readProgramStatuses(held.opts.programsRoot, held.opts);
  assert.deepEqual(programCounts(statuses), { waiting: 1, reasons: ['route'], held: 1, held_reasons: ['route'], stalled: 0, stalled_reasons: [] });
  assert.equal(programSummary(statuses), '1 waiting to start (route) · 1 held (route)');
  assert.deepEqual(treeSnapshot(held.root), before, 'counting writes nothing');
  held.edit(s => { s.waiter = { pid: 4321, at: new Date(held.opts.at + 60_000).toISOString(), generation: 1 }; });
  statuses = await readProgramStatuses(held.opts.programsRoot, held.opts);
  assert.equal(programSummary(statuses), '1 waiting to start (route) · 1 held (route)', 'a dead waiter does not unhold a held program');
  const lease = await programFixture(t);
  lease.edit(s => { s.boundary = { pid: 5555, lease: 2, since: new Date(lease.opts.at).toISOString() }; });
  assert.equal(programSummary(await readProgramStatuses(lease.opts.programsRoot, lease.opts)), '1 waiting to start · 1 stalled (boundary gone)');
});

test('PROGRAMS rows put each state beside its id, coloured by role, with the id still the key', async t => {
  const { p } = await midway(t);
  const before = treeSnapshot(p.root), rows = await readProgramRows(p.opts.programsRoot, p.opts);
  assert.deepEqual(rows.map(r => [r.id, r.state.name]), [[p.id, 'working']]);
  assert.equal(plain(browserRows(rows)), `${p.id}\t${p.id}  working`);
  assert.deepEqual(treeSnapshot(p.root), before, 'reading the rows writes nothing');
  const fixture = [
    { id: 'a', state: { name: 'working', role: 'ok' } }, { id: 'bb', state: { name: 'held', role: 'input' } },
    { id: 'ccc', state: { name: 'stalled', role: 'fail' } }, { id: 'dddd', state: { name: 'parked', role: 'dim' } },
  ];
  const lines = browserRows(fixture).split('\n');
  assert.deepEqual(lines.map(plain), ['a\ta     working', 'bb\tbb    ✋ held', 'ccc\tccc   ✗ stalled', 'dddd\tdddd  parked']);
  for (const [line, code, name] of [[lines[0], '32', 'working'], [lines[1], '38;2;247;118;142', '✋ held'], [lines[2], '38;2;255;158;100', '✗ stalled'], [lines[3], '38;2;115;122;162', 'parked']]) {
    assert.ok(line.endsWith(`${sgr(code)}${name}${sgr('0')}`), `${name} is painted ${code}: ${JSON.stringify(line)}`);
    assert.equal(line.split('\t')[0], plain(line).split('\t')[0], 'the key field carries no colour');
  }
  // The committed-only rows and the CLI, as fzf reads them: the id first, then what it shows.
  const { cli } = await pastPrograms(t), r = cli('--rows');
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.includes(`past-one\tpast-one  ${sgr('38;2;115;122;162')}recorded${sgr('0')}`), r.stdout);
});

for (const row of [
  { name: 'draining', stopping: { reason: 'operator', since: '2026-10-11T10:59:00Z' }, terminal: null,
    line: 'State: stopping: operator since 2026-10-11T10:59:00Z' },
  { name: 'ended after draining', stopping: { reason: 'operator', since: '2026-10-11T10:59:00Z' },
    terminal: { reason: 'wall-clock', at: '2026-10-11T11:01:00Z' }, line: 'State: ended: wall-clock at 2026-10-11T11:01:00Z' },
  { name: 'ended without a stopping record', stopping: null,
    terminal: { reason: 'budget', at: '2026-10-11T11:02:00Z' }, line: 'State: ended: budget at 2026-10-11T11:02:00Z' },
]) test(`program detail shows the recorded reason and timestamp when ${row.name}`, async t => {
  const { p } = await midway(t);
  p.edit(s => { s.stopping = row.stopping; s.terminal = row.terminal; });
  const before = treeSnapshot(p.root), status = await queryProgram(p.id, p.opts);
  for (const text of [statusDetail(status), await browserDetail(p.opts.programsRoot, p.id, p.opts)]) {
    const lines = plain(text).split('\n');
    assert.deepEqual(lines.filter(l => /^(State|Stopping|Ended):/.test(l)), [row.line], 'one State line names the reason and time');
    const stateAt = lines.indexOf(row.line);
    assert.ok(stateAt < lines.findIndex(l => l.startsWith('Budget:')));
    if (row.terminal) assert.equal(lines.findIndex(l => l.startsWith('Next:')), -1, 'a terminal program has no pending step');
    else {
      assert.ok(stateAt < lines.findIndex(l => l.startsWith('Next:')), 'the state comes before the next step');
      assert.match(text, /^Next: wait$/m, 'a live program drains while its member runs');
    }
  }
  assert.deepEqual(treeSnapshot(p.root), before, 'rendering the reason writes nothing');
});

test('program detail opens with the State line above Next and keeps Next only while a step is pending', async t => {
  const { p, member } = await midway(t), at = '2026-10-13T23:54:00Z';
  const startedAt = p.entries().findLast(e => e.event === 'run-started').ts;
  let lines = plain(statusDetail(await queryProgram(p.id, p.opts), { entries: p.entries() })).split('\n');
  assert.deepEqual(lines.slice(0, 2), [`Program ${p.id}`, `State: working: member run ${member.runId} since ${startedAt}`]);
  assert.match(lines[2], /^Next: wait/);
  for (const [terminal, line] of [[{ reason: 'operator', at }, `State: stopped by operator at ${at}`], [{ reason: 'program-complete', at }, `State: complete at ${at}`]]) {
    p.edit(s => { s.terminal = terminal; });
    for (const text of [statusDetail(await queryProgram(p.id, p.opts)), await browserDetail(p.opts.programsRoot, p.id, { ...p.opts, width: 400 })]) {
      const got = plain(text).split('\n');
      assert.ok(got.includes(line), `${line} in ${text}`);
      assert.ok(!got.some(l => /^(Next|Ended|Stopping):/.test(l)), `no pending step once terminal: ${text}`);
    }
  }
  // Stalled: the waiter is gone, and the step it would have taken stays visible under the state.
  const dead = await programFixture(t), lastAt = dead.entries().at(-1).ts;
  dead.edit(s => { s.waiter = { pid: 4321, at: new Date(dead.opts.at + 900_000).toISOString() }; });
  for (const text of [statusDetail(await queryProgram(dead.id, dead.opts)), await browserDetail(dead.opts.programsRoot, dead.id, { ...dead.opts, width: 400 })]) {
    lines = plain(text).split('\n');
    const stateAt = lines.indexOf(`State: ✗ stalled: waiter gone (pid 4321) since ${lastAt}`), nextAt = lines.indexOf('Next: stage-start · stage engine');
    assert.ok(stateAt >= 0 && nextAt === stateAt + 1, text);
    assert.match(text, /^Waiter: not running/m);
  }
});

test('program detail reads the real decision, budget, waiter and terminal state without writing', async t => {
  const p = await programFixture(t);
  p.edit(s => { s.waiter = { pid: 4321 }; }); p.alive.add(4321);
  let before = snapshot(p.dir);
  const detail = plain(await browserDetail(p.opts.programsRoot, p.id, p.opts));
  assert.match(detail, /^Next: stage-start · stage engine$/m);
  assert.match(detail, /Budget: \$0\.00 settled · \$0\.00 outstanding · \$100\.00 remaining/);
  assert.match(detail, /Waiter: running · next wake:/);
  assert.doesNotMatch(detail, /^(Stopping|Ended):/m, 'an active program has no stopping or ended line');
  assert.doesNotMatch(detail, /"lanes": \[|"last_event": \{/, 'the raw JSON stays with the CLI');
  assert.deepEqual(snapshot(p.dir), before, 'reading detail creates no lease, waiter, log entry or lock');
  p.edit(s => { s.terminal = { reason: 'operator' }; });
  before = snapshot(p.dir);
  const ended = plain(await browserDetail(p.opts.programsRoot, p.id, p.opts));
  assert.match(ended, /^State: stopped by operator$/m, 'an older record without a time names the state alone');
  assert.doesNotMatch(ended, /^Next:|end · operator/m, 'a stopped program has no pending step');
  assert.deepEqual(snapshot(p.dir), before);
});

for (const live of [false, true]) test(`program detail shows a ${live ? 'live' : 'dead'} boundary lease`, async t => {
  const p = await programFixture(t);
  p.edit(s => { s.boundary = { lease: 7, session_id: 'boundary', pid: 9876, since: new Date(p.opts.at).toISOString() }; });
  if (live) p.alive.add(9876);
  const before = treeSnapshot(p.root);
  const text = plain(await browserDetail(p.opts.programsRoot, p.id, p.opts));
  assert.match(text, new RegExp(`^Boundary: ${live ? 'running' : 'dead'} · lease 7 · pid 9876$`, 'm'));
  assert.deepEqual(treeSnapshot(p.root), before);
});

test('program detail reports missing or corrupt state and rejects traversal', async t => {
  const p = await programFixture(t), programs = p.opts.programsRoot;
  const broken = path.join(programs, 'broken'); mkdirSync(broken);
  writeFileSync(path.join(broken, 'program.json'), '{unfinished');
  assert.match(await browserDetail(programs, 'broken', p.opts), /Unable to read status/);
  assert.match(await browserDetail(programs, 'gone', p.opts), /no longer available/);
  assert.match(await browserDetail(programs, '__empty__', p.opts), /No program has been initialised yet/);
  assert.match(await browserDetail(programs, '../fixture-program', p.opts), /bad program id/);
});

test('program browser CLI respects the selected project and state directory from another cwd', async t => {
  const p = await programFixture(t), programs = path.join(p.root, 'separate programs');
  p.member('visible-member');
  cpSync(p.dir, path.join(programs, p.id), { recursive: true });
  const before = snapshot(path.join(programs, p.id));
  const cli = (...args) => spawnExited(process.execPath, [WATCH, '--repo', p.root, ...args], {
    cwd: p.home, env: { ...p.env, ORBIT_MAIN: p.home, CHAIN_PROGRAMS_DIR: programs }, encoding: 'utf8',
  });
  const rows = cli('--rows');
  assert.equal(rows.status, 0, rows.stderr);
  assert.equal(plain(rows.stdout), 'fixture-program\tfixture-program  ✗ stalled\n', 'initialised, with nothing driving it');
  const detail = cli('--detail', p.id);
  assert.equal(detail.status, 0, detail.stderr);
  assert.match(detail.stdout.replace(/\x1b\[[0-9;]*m/g, ''), /Program fixture-program: Two stages over the fixture plans\nUnits /);
  assert.doesNotMatch(detail.stdout, /Unable to read status/);
  const direct = cli('--programs', programs);
  assert.equal(direct.status, 0, direct.stderr);
  assert.match(plain(direct.stdout), /Program fixture-program: Two stages over the fixture plans\nUnits /);
  assert.deepEqual(snapshot(path.join(programs, p.id)), before);
  assert.equal(cli('--unknown').status, 2);
});

test('program status opens with unit and budget bars that fit 40 and 100 columns', async t => {
  const { p } = await midway(t);
  p.edit(s => { s.snapshot.limits.budget_usd = 10; });
  for (const width of [40, 100]) {
    const all = (await render(p, width)).split('\n'), at = all.findIndex(l => l.startsWith('Units '));
    // At 40 columns the title wraps onto a second line; the bars follow it.
    assert.equal(all.slice(0, at).map(l => l.trim()).join(' '), 'Program fixture-program: Two stages over the fixture plans');
    const lines = all.slice(at - 1);
    // Accepted and skipped units are closed: 2 of the 4 units in the snapshot.
    assert.match(lines[1], /^Units  █+░+ 2\/4  50%$/);
    assert.match(lines[2], /^Budget █*░+ \$1\.00\/\$10\.00  10%$/);
    for (const bar of lines.slice(1, 3)) assert.equal(visibleWidth(bar), width, `${width}: ${bar}`);
    const cells = lines[1].match(/[█░]+/)[0];
    assert.equal(cells.match(/█/g).length, Math.round(cells.length / 2), 'the units bar is half filled');
  }
  const status = await queryProgram(p.id, p.opts);
  const forecast = plain(renderProgramStatus({ ...status, forecast: { ...status.forecast, forecast_usd: 12, open_units: 2, cost_per_accepted_unit: 6,
    overhead_usd: 1, interval: { low: 3, high: 8 }, samples: 5, breach: true } }, { width: 400 }));   // wide: the line stays whole
  assert.match(forecast, /^Forecast: \$12\.00 for 2 open units at \$6\.00 each · overhead \$1\.00 per unit · unit-delta interval \$3\.00–\$8\.00 · 5 samples · over the remaining budget$/m);
  const legacy = plain(renderProgramStatus({ ...status, forecast: { forecast_usd: 12, open_units: 2, cost_per_accepted_unit: 6 } }, { width: 400 }));
  assert.match(legacy, /overhead unknown · unit-delta interval unknown · samples unknown/);
  assert.doesNotMatch(await render(p), /^Forecast:/m, 'no forecast line without one');
});

test('program status lists the plan as a checklist by stage and lane with the current stage', async t => {
  const { p } = await midway(t), text = await render(p, 100);
  assert.match(text, new RegExp([
    /Stage engine: The engine first · current · 1\/2 units closed/, /  lane 0 · plans\/two-unit\/PLAN\.md · [^\n]*· running/,
    /    ✓ 1 first · EN-1A, EN-1B +PR #12 merged 012345678/, /    ▸ 2 second · EN-2A, EN-2B +PR #13 open/, /(?:)/,
    /Stage briefs: Then the briefs that use it · not started · 1\/2 units closed/, /  lane 0 · plans\/two-unit-b\/PLAN\.md · [^\n]*· startable/, /    ⊘ 1 first/, /    · 2 second/,
  ].map(r => r.source).join('\n')));
  const status = await queryProgram(p.id, p.opts);
  const ended = structuredClone(status);
  ended.lanes[0].units[1] = { ...ended.lanes[0].units[1], disposition: 'superseded' };
  ended.lanes[0].live = []; ended.terminal = { reason: 'operator' };
  const lines = plain(renderProgramStatus(ended)).split('\n');
  assert.ok(lines.includes('    ↷ 2 second · EN-2A, EN-2B'));
  assert.ok(lines.includes('Stage engine: The engine first · done · 2/2 units closed') && lines.includes('Stage briefs: Then the briefs that use it · 1/2 units closed'), 'a terminal program has no current stage');
});

test('program status shows merged and open PRs with totals', async t => {
  const { p } = await midway(t, { live: false }), text = await render(p, 100);
  assert.match(text, /^    ✓ 1 first · EN-1A, EN-1B +PR #12 merged 012345678$/m);
  assert.match(text, /^    ✗ 2 second · EN-2A, EN-2B +PR #13 open$/m, 'executed but not accepted');
  assert.match(text, /^PRs: 1 merged · 1 open$/m);
  const fresh = await programFixture(t);
  assert.match(await render(fresh), /^PRs: 0 merged · 0 open$/m);
  assert.doesNotMatch(await render(fresh), /PR #/);
});

// The operator's own text at realistic length: a long title, outcomes and task titles that cannot fit one line.
const TITLE = 'Survive the boundary turns and keep the headless sessions open until every unit has settled cleanly';
const OUTCOME = 'A program that loses its boundary session in the foreground recovers on its own, and a clean merged unit is never retried or reported as stranded by the waiter.';
const STAGE_OUTCOME = 'Every member run reaches its settle step with the evidence the boundary session needs to decide.';
const longTitles = [
  { id: 'EN-1A', title: 'Keep headless boundary turns open until the settle step has recorded its decision', status: 'DONE' },
  { id: 'EN-1B', title: 'Record why a member run stopped in the program log', status: 'DONE' },
  { id: 'EN-2A', title: 'Recover a program whose boundary session exited in the foreground without a decision', status: 'TODO' },
  { id: 'EN-2B', title: 'Short one', status: 'TODO' },
];
const longProgram = async t => {
  const { p } = await midway(t);
  p.edit(s => { s.snapshot.title = TITLE; s.snapshot.outcome = OUTCOME; s.snapshot.stages[0].outcome = STAGE_OUTCOME; });
  return p;
};
// Words, less the comma that joins tasks on one row (a task on its own line has none).
const words = text => text.split('\n').filter(l => !/[█░]/.test(l)).join(' ').split(/\s+/).filter(Boolean).map(w => w.replace(/,$/, ''));

test('program status wraps its text at the preview width on word boundaries', async t => {
  const p = await longProgram(t), whole = new Set(words(await render(p, 2000, { records: longTitles })));
  for (const width of [60, 100]) {
    const text = await render(p, width, { records: longTitles }), lines = text.split('\n');
    for (const line of lines) assert.ok(visibleWidth(line) <= width, `${width}: wider than the preview: ${line}`);
    // No word is split: every word in the wrapped view is a whole word of the unwrapped one.
    for (const word of words(text)) assert.ok(whole.has(word), `${width}: a cut word: ${word}`);
    // Each paragraph reads back whole, and its continuations hang under the text after its label.
    const paragraph = (start, hang) => {
      const at = lines.findIndex(l => l.startsWith(start)), out = [lines[at]];
      for (let i = at + 1; lines[i]?.startsWith(' '.repeat(hang)) && lines[i][hang] !== ' '; i++) out.push(lines[i]);
      assert.ok(out.length > 1, `${width}: ${start} wraps`);
      return out.map(l => l.trim()).join(' ');
    };
    assert.equal(paragraph('Program fixture-program: ', 'Program fixture-program: '.length), `Program fixture-program: ${TITLE}`);
    assert.equal(paragraph('Outcome: ', 'Outcome: '.length), `Outcome: ${OUTCOME}`);
    if (width === 60) assert.equal(paragraph('  Outcome: ', '  Outcome: '.length), `Outcome: ${STAGE_OUTCOME}`);
    if (width === 60) {
      // A task too long for its row sits under the unit id, its title continuing under the title.
      assert.equal(paragraph('        EN-2A: ', '        EN-2A: '.length), `EN-2A: ${longTitles[2].title}`);
    }
  }
  // Only a word wider than the whole line is cut.
  const cut = wrapLine(`see ${'x'.repeat(70)} here`, 30, { indent: 2, hang: 4 });
  assert.ok(cut.every(l => visibleWidth(l) <= 30), cut.join('\n'));
  assert.deepEqual(cut, ['  see', `    ${'x'.repeat(26)}`, `    ${'x'.repeat(26)}`, `    ${'x'.repeat(18)} here`]);
});

test('program status separates stages and aligns unit rows', async t => {
  const p = await longProgram(t);
  for (const width of [60, 100]) {
    const lines = (await render(p, width, { records: longTitles })).split('\n');
    // A blank line before the summary block (its State line first, wrapped at 60, then Next) and before every stage.
    const stateAt = lines.findIndex(l => l.startsWith('State: ')), nextAt = lines.findIndex(l => l.startsWith('Next: '));
    assert.equal(lines[stateAt - 1], '');
    assert.ok(nextAt > stateAt && lines.slice(stateAt + 1, nextAt).every(l => l.startsWith('       ')), `${width}: Next follows State: ${lines.slice(stateAt, nextAt + 1).join('\n')}`);
    const stages = lines.flatMap((l, i) => (l.startsWith('Stage ') ? [i] : []));
    assert.equal(stages.length, 2);
    for (const i of stages) assert.equal(lines[i - 1], '', `${width}: a blank line before ${lines[i]}`);
    const lane = lines.findIndex((l, i) => i > stages[1] && l.startsWith('  lane'));
    assert.equal(lines.slice(stages[1], lane).map(l => l.trim()).join(' '), 'Stage briefs: Then the briefs that use it · not started · 1/2 units closed');
    // The lane line two columns in, its units two more.
    assert.match(lines[lane], /^  lane 0 · plans\/two-unit-b\/PLAN\.md(?: ·|$)/);
    assert.match(lines[lines.findIndex((l, i) => i > lane && /^ {4}\S/.test(l))], /^    ⊘ 1 first$/);
    // The PR state is the row's last token, at the right edge, never run into a title.
    const prRows = lines.filter(l => /PR #\d+/.test(l) && !l.startsWith('  🚀'));
    assert.equal(prRows.length, 2);
    for (const row of prRows) {
      assert.match(row, /^    [✓▸] \d \w+(?: · .*)? {2,}PR #\d+ (?:merged [0-9a-f]{9}|open)$/);
      assert.equal(visibleWidth(row), width, `${width}: aligned at the edge: ${row}`);
    }
  }
  // At 60 columns the titles do not fit beside the unit: they go one a line, under the unit id.
  const narrow = (await render(p, 60, { records: longTitles })).split('\n'), row = narrow.findIndex(l => l.startsWith('    ✓ 1 first'));
  assert.match(narrow[row], /^    ✓ 1 first +PR #12 merged 012345678$/);
  assert.match(narrow[row + 1], /^ {8}EN-1A: Keep headless/);
  // At 100 a short task list stays beside the unit.
  assert.match(await render(p, 100, { records: longTitles }), /^    ▸ 2 second · EN-2A: Recover a program .*, EN-2B: Short one +PR #13 open$|^    ▸ 2 second +PR #13 open$/m);
  assert.match(await render(p, 100), /^    ▸ 2 second · EN-2A, EN-2B +PR #13 open$/m);
});

test("program status shows each unit's dependency edges", async t => {
  const { p } = await midway(t);
  p.edit(s => s.snapshot.stages[1].lanes[0].plan_snapshot.units.forEach((u, i) => { u.scope.tasks = [`BR-${i + 1}`]; }));
  const records = [
    { id: 'EN-1A', title: 'First engine task', status: 'DONE' },
    { id: 'EN-1B', title: 'Same unit', status: 'DONE', depends_on: ['EN-1A'] },
    { id: 'EN-2A', title: 'Second engine task', status: 'TODO', depends_on: ['EN-1A'] },
    { id: 'BR-2', title: 'A brief', status: 'TODO', depends_on: ['EN-2B', 'OUT-9'] },
  ];
  const before = treeSnapshot(p.root), status = await queryProgram(p.id, { ...p.opts, records });
  assert.deepEqual(status.lanes[1].units[1].task_depends, { 'BR-2': ['EN-2B', 'OUT-9'] });
  for (const width of [60, 100]) {
    const lines = (await render(p, width, { records })).split('\n');
    const under = start => { const at = lines.findIndex(l => l.startsWith(start)); const out = [];
      for (let i = at + 1; lines[i]?.startsWith('        '); i++) out.push(lines[i]); return out.filter(l => l.includes('←')); };
    // Edges sit under the unit id, after its tasks.
    assert.deepEqual(under('    ✓ 1 first'), [], 'a dependency inside the unit is no edge');
    assert.deepEqual(under('    ▸ 2 second'), ['        ← after unit 1 (EN-1A)']);
    assert.deepEqual(under('    ⊘ 1 first'), []);
    assert.deepEqual(under('    · 2 second'), ['        ← after stage engine unit 2 (EN-2B)', '        ← after OUT-9 (unknown)']);
  }
  assert.deepEqual(treeSnapshot(p.root), before, 'the view writes nothing');
  assert.doesNotMatch(await render(p, 100), /←/, 'a program with no edges shows no arrow');
});

const outsideDependencies = async t => {
  const { p } = await midway(t);
  p.edit(s => { s.snapshot.stages[1].lanes[0].plan_snapshot.units[1].scope.tasks = ['BR-2']; });
  const records = [
    { id: 'BR-2', status: 'TODO', depends_on: ['OUT-D', 'OUT-W', 'OUT-O', 'OUT-U'] },
    { id: 'OUT-D', status: 'DONE' },
    { id: 'OUT-W', status: 'WONTFIX' },
    { id: 'OUT-O', status: 'TODO' },
  ];
  return { p, records };
};

test('dependency edge: a DONE or WONTFIX dependency reads done before the program', async t => {
  const { p, records } = await outsideDependencies(t), before = treeSnapshot(p.root);
  const status = await queryProgram(p.id, { ...p.opts, records }), unit = status.lanes[1].units[1];
  assert.deepEqual(unit.task_depends, { 'BR-2': ['OUT-D', 'OUT-W', 'OUT-O', 'OUT-U'] });
  assert.deepEqual(unit.task_depend_states, { 'OUT-D': 'DONE', 'OUT-W': 'WONTFIX', 'OUT-O': 'TODO', 'OUT-U': null });
  const text = await render(p, 100, { records });
  assert.match(text, /^        ← after OUT-D \(done before the program\)$/m);
  assert.match(text, /^        ← after OUT-W \(done before the program\)$/m);
  assert.deepEqual(treeSnapshot(p.root), before, 'the view writes nothing');
});

test('dependency edge: an open dependency reads open, not in this program, as a warning', async t => {
  const { p, records } = await outsideDependencies(t), before = treeSnapshot(p.root);
  const text = await render(p, 100, { records });
  assert.match(text, /^        ← after OUT-O \(open, not in this program\)$/m);
  const raw = await browserDetail(p.opts.programsRoot, p.id, { ...p.opts, records, width: 100 });
  const line = raw.split('\n').find(l => plain(l).includes('← after OUT-O'));
  assert.match(line, /\x1b\[38;2;224;175;104m/);
  assert.deepEqual(treeSnapshot(p.root), before, 'the view writes nothing');
});

test('dependency edge: a dependency with no backlog record reads unknown', async t => {
  const { p, records } = await outsideDependencies(t), before = treeSnapshot(p.root);
  const text = await render(p, 100, { records });
  assert.match(text, /^        ← after OUT-U \(unknown\)$/m);
  assert.deepEqual(treeSnapshot(p.root), before, 'the view writes nothing');
});

test('program status keeps the summary lines, live runs and metrics and points at the JSON without writing', async t => {
  const { p } = await midway(t); memoryHold(p);
  const before = treeSnapshot(p.root), text = await render(p, 100);
  assert.deepEqual(treeSnapshot(p.root), before, 'the view writes nothing in the repository');
  assert.match(text, /^Next: wait$/m);
  assert.match(text, /^Budget: \$0\.00 settled · \$1\.00 outstanding · \$99\.00 remaining$/m);
  assert.match(text, /^Waiter: none · next wake: /m);
  assert.match(text, /^Live runs:\n  🚀 pushing  member  1\/2  50%  .*unit 2 · PR #13$/m);
  assert.match(text, /^Metrics: 1 accepted · \$0\.00 per accepted unit · first pass 100% of 1 accepted$/m);
  assert.match(text, /^Full JSON: orbit chain program status fixture-program$/m);
  assert.doesNotMatch(text, /^\s*[{}[\]]|"lanes":/m, 'no raw JSON');
  const status = await queryProgram(p.id, p.opts);
  status.admission_holds = [{ stage: 'engine', lane: 0, codes: ['headroom-memory'], readings: { memory: { level: 2 } }, recheck: 1 }];
  assert.match(plain(renderProgramStatus(status)), /^Waiting on: headroom-memory · memory pressure warn/m, 'the Waiting on line stays');
});

test('Program status preview is the dashboard in the real zsh view', { skip: NO_ZSH }, async t => {
  const { p } = await midway(t);
  const before = treeSnapshot(p.root);
  const r = spawnExited('zsh', ['-f', '-c', 'source "$ORBIT_HOME/ops/agents.zsh"; _wt_program_status'], {
    cwd: p.root, env: { ...p.env, ORBIT_HOME: ORBIT, ORBIT_MAIN: p.root, FZF_PREVIEW_COLUMNS: '60' }, encoding: 'utf8', timeout: 30_000 });
  assert.equal(r.status, 0, r.stderr);
  const out = plain(r.stdout);
  assert.match(out, /^Units  █+░+ 2\/4  50%$/m);
  assert.match(out, /^    ▸ 2 second/m);
  assert.doesNotMatch(out, /"lanes":/);
  for (const line of out.split('\n').filter(l => /[█░]/.test(l))) assert.equal(visibleWidth(line), 60);
  for (const line of out.split('\n')) assert.ok(visibleWidth(line) <= 60, `wrapped at the preview width: ${line}`);
  assert.deepEqual(treeSnapshot(p.root), before);
});

test('Program status preview runs the program browser per selection (source)', () => {
  const source = readFileSync(path.join(ORBIT, 'ops/agents.zsh'), 'utf8');
  const body = source.match(/^_wt_program_status\(\) \{\n([\s\S]*?)^\}$/m)?.[1] ?? assert.fail('_wt_program_status');
  assert.match(body, /draw="node \$\{\(q\)OPS_DIR\}\/program_watch\.mjs /);
  assert.match(body, /--preview="\$draw --detail \{1\} \| node .*preview_scroll\.mjs render .* \{1\}"/);
  assert.match(body, /ops_fzf --title 'program status' [^\n]*--wrap no/, 'the dashboard wraps itself; fzf does not');
});

test('program live tiles use the selected program log and the query liveness probe', async t => {
  const { p } = await midway(t), programs = path.join(p.root, 'selected-programs');
  cpSync(p.dir, path.join(programs, p.id), { recursive: true });
  writeFileSync(path.join(p.dir, 'log.jsonl'), '', 'utf8');
  const before = treeSnapshot(p.root);
  const text = plain(await browserDetail(programs, p.id, { ...p.opts, width: 100 }));
  assert.match(text, /^Live runs:\n  🚀 pushing  member  1\/2  50%  .*unit 2 · PR #13$/m);
  assert.deepEqual(treeSnapshot(p.root), before);
});

const assertProbeCost = r => assert.ok(r.ownMs < 50,
  `probe own cost ${r.ownMs} ms must be < 50 ms; elapsed ${r.wallMs} ms; bootstrap ${r.bootstrapMs} ms; parent ${r.parentWallMs} ms`);

test('program change-probe own cost excludes a controlled non-execution interval (T-MV9BHCOQA6VR)', t => {
  const tmp = mkdtempSync(path.join(tmpdir(), 'program-probe-cost-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const programs = path.join(tmp, 'programs'), runs = path.join(tmp, 'runs');
  mkdirSync(path.join(programs, 'one'), { recursive: true }); mkdirSync(runs);
  writeFileSync(path.join(programs, 'one/program.json'), '{}');
  const stamp = path.join(tmp, 'stamp'), pause = path.join(tmp, 'pause.cjs');
  // Adverse input, not a readiness delay: no probe work executes for at least 200 ms.
  // It is after the measurement preload and before cold loading the real CLI.
  writeFileSync(pause, 'Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);\n');
  const before = treeSnapshot(programs);
  const r = cliCost([WATCH, '--changed', '--programs', programs, '--runs', runs, '--stamp', stamp], { preloads: [pause] });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.wallMs >= 200, `controlled interval was measured: ${r.wallMs} ms`);
  assertProbeCost(r);
  t.diagnostic(`controlled pause: CPU ${r.ownMs} ms; elapsed ${r.wallMs} ms; bootstrap ${r.bootstrapMs} ms; parent ${r.parentWallMs} ms`);
  assert.match(r.stdout, /^unbind\(every\(3\)\)\+unbind\(ctrl-r\)\+bg-cancel\+reload-sync\(.*\)\+refresh-preview\n$/);
  assert.deepEqual(treeSnapshot(programs), before, 'only the external stamp is written');
});

test('program change-probe cost rejects real startup work above 50 ms', t => {
  const tmp = mkdtempSync(path.join(tmpdir(), 'program-probe-work-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const work = path.join(tmp, 'work.cjs');
  // Deliberately spend CPU before loading the CLI. Timing only changedMain would miss this.
  writeFileSync(work, `const start = process.cpuUsage();
    for (;;) { const used = process.cpuUsage(start); if (used.user + used.system >= 75_000) break; }\n`);
  const r = cliCost([WATCH, '--changed', '--programs', tmp, '--runs', tmp, '--stamp', path.join(tmp, 'stamp')], { preloads: [work] });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.ownMs >= 75, `the deliberately added work was counted: ${r.ownMs} ms`);
  assert.throws(() => assertProbeCost(r), /must be < 50 ms/);
});

test('program change-probe cost retains CLI errors and refuses missing measurement', t => {
  const bad = cliCost([WATCH, '--changed']);
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /--changed needs --programs, --runs and --stamp/);
  assert.equal(bad.stdout, '');
  const tmp = mkdtempSync(path.join(tmpdir(), 'program-probe-no-cost-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const missing = path.join(tmp, 'missing.cjs');
  writeFileSync(missing, "process.removeAllListeners('exit');\n");
  assert.throws(() => cliCost([WATCH, '--changed'], { preloads: [missing] }), /missing or malformed CLI cost/);
});

test('program status change probe prints a reload only when the program or a run log changed', async t => {
  const { p, member } = await midway(t), { programsRoot, runRoot } = p.opts;
  const tmp = mkdtempSync(path.join(tmpdir(), 'program-probe-')), stamp = path.join(tmp, 'stamp');
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  // Pure: the fingerprint covers the program's state and log and its member run's log; the answer is the action
  // only when it moved.
  const files = programFiles(programsRoot, runRoot);
  assert.deepEqual(files, [path.join(p.dir, 'program.json'), path.join(p.dir, 'log.jsonl'), path.join(member.dir, 'log.jsonl')]);
  const print = fingerprint(files);
  assert.equal(changeAction(print, print, 'reload'), '');
  assert.equal(changeAction(null, print, 'reload'), 'reload');
  assert.equal(changeAction(print, fingerprint([...files, path.join(member.dir, 'run.json')]), 'reload'), 'reload');
  // Through the CLI, as the view's tick runs it: the tree is untouched but for the stamp, outside it.
  const cli = () => spawnExited(process.execPath, [WATCH, '--changed', '--repo', p.root, '--programs', programsRoot, '--runs', runRoot, '--stamp', stamp], { cwd: p.home, env: p.env, encoding: 'utf8' });
  const tick = () => {
    const before = treeSnapshot(p.root), r = cli();
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(treeSnapshot(p.root), before, 'the probe writes only its stamp');
    return r.stdout;
  };
  const first = tick();
  assert.match(first, /^unbind\(every\(3\)\)\+unbind\(ctrl-r\)\+bg-cancel\+reload-sync\(.*program_watch\.mjs' .*'--programs' .* --rows\)\+refresh-preview\n$/, 'no stamp yet: reload');
  const rows = spawnExited('sh', ['-c', first.match(/reload-sync\((.*)\)\+refresh-preview$/m)[1]], { cwd: p.home, env: p.env, encoding: 'utf8' });
  // Through the CLI the fixture's supervisor pid is probed for real, so the member run may or may not count as live.
  assert.match(plain(rows.stdout), new RegExp(`^${p.id}\t${p.id}  (working|stalled)\n$`), "the action's command draws the rows with their state");
  assert.equal(tick(), '', 'nothing changed: nothing');
  assert.equal(tick(), '');
  p.log('stage-start', { stage: 'briefs' });
  assert.equal(tick(), first, 'an event in the program log: reload');
  assert.equal(tick(), '');
  member.append('unit-end', { unit: 2, pr: 13 });
  assert.equal(tick(), first, 'an event in a member run log: reload');
  assert.equal(tick(), '');
  const other = path.join(runRoot, 'standalone'); mkdirSync(other);
  writeFileSync(path.join(other, 'run.json'), '{}'); appendFileSync(path.join(other, 'log.jsonl'), '{"event":"run-init"}\n');
  assert.equal(tick(), '', 'a run outside the program: nothing');
  // Under 50 ms of own execution, both in-process and through a cold CLI (imports included).
  // A parent wall clock includes descheduling; independent empty Node launches cannot remove it.
  const cpu = process.cpuUsage(); assert.equal(probe(stamp, fingerprint(programFiles(programsRoot, runRoot)), 'reload'), '');
  const used = process.cpuUsage(cpu), ownMs = (used.user + used.system) / 1000;
  assert.ok(ownMs < 50, `the in-process probe took ${ownMs} ms CPU`);
  const before = treeSnapshot(p.root);
  const r = cliCost([WATCH, '--changed', '--repo', p.root, '--programs', programsRoot, '--runs', runRoot, '--stamp', stamp], { cwd: p.home, env: p.env });
  assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout, '');
  assert.deepEqual(treeSnapshot(p.root), before, 'the measured probe also writes only its stamp');
  assertProbeCost(r);
  t.diagnostic(`probe CPU ${r.ownMs} ms; elapsed ${r.wallMs} ms; bootstrap ${r.bootstrapMs} ms; parent ${r.parentWallMs} ms; in-process CPU ${ownMs} ms`);
});

test('program status names its last update', async t => {
  const { p, member } = await midway(t);
  const last = p.opts.at + 3_600_000, at = last + 2 * 60_000 + 5_000, hms = new Date(at).toISOString().slice(11, 19);
  member.append('unit-end', { unit: 2, pr: 13, ts: new Date(last).toISOString() });
  const other = path.join(p.runRoot, 'standalone'); mkdirSync(other);
  writeFileSync(path.join(other, 'run.json'), '{}');
  writeFileSync(path.join(other, 'log.jsonl'), `${JSON.stringify({ event: 'supervisor-stop', ts: new Date(at).toISOString() })}\n`);
  const status = await queryProgram(p.id, p.opts), entries = p.entries(), runs = readRuns(p.runRoot, { root: p.root });
  const text = plain(renderProgramStatus(status, { at, entries, runs, isAlive: p.opts.isAlive, timeZone: 'UTC' }));
  assert.match(text, new RegExp(`^Waiter: .*\\nUpdated ${hms} · last event unit-end 2m ago$`, 'm'), 'after the summary lines; a run outside the program does not count');
  assert.equal(updatedLine({ program: p.id, at, entries, timeZone: 'UTC' }).replace(/ · .*/, ''), `Updated ${hms}`);
  assert.match(updatedLine({ program: p.id, at, entries, timeZone: 'UTC' }), / · last event \S+ (just now|\d+m ago|\d+h \d+m ago)$/, 'the program log alone');
  assert.equal(updatedLine({ program: p.id, at, timeZone: 'UTC' }), `Updated ${hms}`, 'no event: the time alone');
  assert.match(await render(p), /^Updated \d\d:\d\d:\d\d · last event /m, 'the preview names its update');
});

test('PROGRAMS metrics show two recorded interventions and omit the count when zero', async t => {
  const p = await programFixture(t);
  assert.doesNotMatch(await render(p), /interventions/i);
  p.log('intervention', { by: 'operator', detail: 'Restarted a supervisor' });
  p.log('intervention', { by: 'operator', detail: 'Released a hold' });
  assert.match(await render(p), /^Metrics: .*operator interventions: 2 recorded/m);
});

// The legibility lines (docs/research/orchestrator-legibility.md, "Status surface"), over fixture statuses.
const linesOf = view => plain(view).split('\n');
const views = async (p, status) => [statusDetail(status, { at: p.opts.at, entries: p.entries() }),
  renderProgramStatus(status, { at: p.opts.at, entries: p.entries(), width: 400 }), await browserDetail(p.opts.programsRoot, p.id, { ...p.opts, width: 400 })];

test('program detail draws who fires the next wake, the last decision, what surfaced and each lane', async t => {
  const p = await programFixture(t), wake = new Date(p.opts.at + 900_000).toISOString();
  p.edit(s => { s.waiter = { pid: 4321, at: wake, generation: 1 }; }); p.alive.add(4321);
  let status = await queryProgram(p.id, p.opts);
  for (const view of await views(p, status)) {
    const lines = linesOf(view);
    assert.ok(lines.includes(`Next wake: ${wake} (in 15m) · by waiter 4321`), view);
    assert.ok(lines.includes('Last decision: none logged'), view);
    assert.ok(lines.includes('Surfaced: nothing open'), view);
  }
  assert.ok(linesOf(statusDetail(status, { entries: p.entries() })).includes('stage engine · lane 0 · plans/two-unit/PLAN.md · claude/claude-opus-5-5[1m] · startable'));
  assert.ok(linesOf(renderProgramStatus(status, { width: 400 })).includes('  lane 0 · plans/two-unit/PLAN.md · claude/claude-opus-5-5[1m] · startable'));
  // A logged route hold after its stage: held for the operator, surfaced with what clears it.
  const id = routeHold(p);
  p.log('stage-start', { stage: 'engine' });
  p.log('stage-end', { stage: 'engine', units_done: 2, cost_usd: 0, clean: true, report: 'done' });
  const heldAt = p.entries().find(e => e.event === 'held').ts;
  status = await queryProgram(p.id, p.opts);
  const before = treeSnapshot(p.root);
  for (const view of await views(p, status)) {
    const lines = linesOf(view);
    assert.ok(lines.includes('Next wake: none: held for the operator'), view);
    assert.ok(lines.includes(`Last decision: held · route · update Orbit before briefs · ${heldAt}`), view);
    const at = lines.indexOf('Surfaced: 1 open');
    assert.equal(lines[at + 1], `  ${heldAt} · route: update Orbit before briefs · orbit chain program wake ${p.id} --release ${id}`);
    assert.ok(!lines.some(l => /^(Gone|Cause|Re-enter):/.test(l)), 'a held program is not stalled');
  }
  assert.deepEqual(treeSnapshot(p.root), before, 'the view writes nothing in the repository');
});

test('the lane line names the engine, state, what it waits on and the last ending with its response', () => {
  const lane = { stage: 'engine', lane: 1, plan: 'plans/x/PLAN.md', engine: { provider: 'codex', model: 'gpt-test', reason: 'quota' }, state: 'retry',
    waits_on: [{ kind: 'retry', until: '2026-10-22T10:05:00Z', code: 'test-failure' }, { kind: 'pending', pr: 12, unit: 2, run_id: 'r' }] };
  const entries = [{ event: 'run-ended', stage: 'engine', lane: 1, reason: 'test-failure: red', ts: '2026-10-22T10:00:00Z' },
    { event: 'run-ended', stage: 'engine', lane: 0, reason: 'unit-cap', ts: '2026-10-22T10:01:00Z' },
    { event: 'health', stage: 'engine', lane: 1, code: 'test-failure', response: 'retry', ts: '2026-10-22T10:02:00Z' }];
  assert.equal(laneLine(lane, entries), 'lane 1 · plans/x/PLAN.md · codex/gpt-test (quota) · retry · retry until 2026-10-22T10:05:00Z (test-failure), PR #12 unit 2 pending acceptance · last ending: test-failure: red → retry');
  assert.equal(laneLine({ ...lane, waits_on: [{ kind: 'hold', reason: 'workspace' }, { kind: 'freeze', reason: 'Discuss' }, { kind: 'response', action: 'park', code: 'base-red' }] }, entries.slice(0, 1)),
    'lane 1 · plans/x/PLAN.md · codex/gpt-test (quota) · retry · held: workspace, frozen: Discuss, park (base-red) · last ending: test-failure: red');
  assert.equal(laneLine({ stage: 'engine', lane: 1, plan: 'plans/x/PLAN.md', units: [] }, []), 'lane 1 · plans/x/PLAN.md', 'an older status draws the lane as before');
});

test('BF-MVGHVB6CKJTP: runtime retry health is not a response to an unrelated lane ending', () => {
  const lane = { stage: 'engine', lane: 0, plan: 'plans/x/PLAN.md', state: 'startable' };
  const entries = [{ event: 'run-ended', stage: 'engine', lane: 0, run_id: 'member', reason: 'test-failure: red' },
    { event: 'health', stage: 'engine', lane: 0, run_id: null, first_unit: null, code: 'waiter-wake-failed', response: 'retry' }];
  assert.equal(laneLine(lane, entries), 'lane 0 · plans/x/PLAN.md · startable · last ending: test-failure: red');
  entries.push({ event: 'health', stage: 'engine', lane: 0, run_id: 'member', code: 'test-failure', response: 'route', ending_id: 'run:member' });
  assert.match(laneLine(lane, entries), /last ending: test-failure: red → route$/);
});

test('a stalled program names what is gone, its last event and the logged cause, or that none is logged', async t => {
  const none = await programFixture(t), wake = new Date(none.opts.at + 900_000).toISOString(), since = new Date(none.opts.at - 60_000).toISOString();
  const waiter = await programFixture(t); waiter.edit(s => { s.waiter = { pid: 4321, at: wake, generation: 3 }; });
  const lease = await programFixture(t); lease.edit(s => { s.boundary = { pid: 5555, lease: 2, since }; });
  lease.log('held', { id: randomUUID(), scope: 'program', reason: 'workspace', effective: 'after-stage', stage: 'engine', detail: 'dirty checkout' });
  const heldAt = lease.entries().at(-1).ts;
  for (const [p, gone, last, cause] of [
    [none, 'Gone: no waiter or boundary session', null, 'Cause: none logged'],
    [waiter, `Gone: waiter 4321 gone (registered unknown for ${wake}, generation 3)`, null, 'Cause: none logged'],
    [lease, `Gone: boundary lease 2 pid 5555 gone without boundary-ended (since ${since})`, `Last event: held · workspace · dirty checkout · ${heldAt}`, `Cause: held · workspace · dirty checkout · ${heldAt}`],
  ]) {
    const status = await queryProgram(p.id, p.opts), before = treeSnapshot(p.root), init = p.entries()[0];
    for (const view of await views(p, status)) {
      const lines = linesOf(view);
      assert.equal(programState(status).name, 'stalled');
      assert.ok(lines.includes('Next wake: none: stalled'), view);
      const at = lines.indexOf(gone);
      assert.ok(at >= 0, `${gone} in\n${view}`);
      assert.deepEqual(lines.slice(at + 1, at + 4), [last ?? `Last event: program-init · ${init.ts}`, cause, `Re-enter: orbit chain program wake ${p.id}`]);
    }
    assert.deepEqual(treeSnapshot(p.root), before, 'the view writes nothing in the repository');
  }
});

// ── completion view (T-MVIS4RQR05C7): what an ended program achieved, routed-to-you first ──

const END = '2026-10-21T23:41:00Z';
const ev = (event, ts, fields = {}) => ({ event, ts, ...fields });
// A program log and member run logs holding every event type the completion view reads.
const completedFixture = () => {
  const entries = [
    ev('program-init', '2026-10-20T10:00:00Z'),
    ev('stage-start', '2026-10-20T10:01:00Z', { stage: 'engine' }),
    ev('start-refused', '2026-10-20T10:02:00Z', { attempt: 'a1', stage: 'engine', lane: 0, run_id: 'r0', code: 'launch-failed', detail: 'supervisor acknowledgment window passed' }),
    ev('health', '2026-10-20T10:03:00Z', { stage: 'engine', lane: 0, code: 'launch-failed', source_code: 'launch-failed', ending_id: 'start:a1', response: 'retry' }),
    ev('run-started', '2026-10-20T10:05:00Z', { attempt: 'a2', stage: 'engine', lane: 0, run_id: 'r1', first_unit: 1 }),
    ev('boundary-launched', '2026-10-20T11:00:00Z', { lease: 1, cost_usd: 1.5 }),
    ev('held', '2026-10-20T11:10:00Z', { id: 'h1', scope: 'program', reason: 'workspace', effective: 'now', detail: 'dirty checkout' }),
    ev('released', '2026-10-20T11:20:00Z', { held_id: 'h1', detail: 'operator wake --release' }),
    ev('boundary-deferred', '2026-10-20T11:30:00Z', { worktree: '/w/program', holder_session_id: 's9', pid: 99, rechecks: 2, parked: false, next_wake: '2026-10-20T11:45:00Z' }),
    ev('unit-accepted', '2026-10-20T12:00:00Z', { run_id: 'r1', unit: 1, pr: 12, merge_sha: 'aaaaaaaaaaaaaaaa' }),
    ev('unit-accepted', '2026-10-20T13:00:00Z', { run_id: 'r1', unit: 2, pr: 13, merge_sha: 'bbbbbbbbbbbbbbbb' }),
    ev('run-ended', '2026-10-20T13:30:00Z', { run_id: 'r1', stage: 'engine', lane: 0, reason: 'test-failure: ops-ui red' }),
    ev('health', '2026-10-20T13:31:00Z', { stage: 'engine', lane: 0, run_id: 'r1', code: 'test-failure', ending_id: 'run:r1', response: 'route' }),
    ev('health', '2026-10-20T13:40:00Z', { stage: 'engine', lane: 0, code: 'waiter-wake-failed', response: 'report' }),
    ev('replan', '2026-10-20T14:00:00Z', { attempt: 1, reason: 'rebase', outcome: 'landed' }),
    ev('unit-superseded', '2026-10-20T14:00:01Z', { stage: 'engine', lane: 0, unit: 3, tasks: ['T-SUPERSEDED01'], by: 'engine-fix' }),
    ev('stage-end', '2026-10-20T15:00:00Z', { stage: 'engine', units_done: 2, cost_usd: 20 }),
    ev('run-started', '2026-10-21T09:00:00Z', { attempt: 'a3', stage: 'briefs', lane: 0, run_id: 'r2', first_unit: 1 }),
    ev('unit-skipped', '2026-10-21T09:30:00Z', { stage: 'briefs', lane: 0, run_id: 'r2', unit: 1, tasks: [], reason: 'already-done' }),
    ev('unit-accepted', '2026-10-21T12:00:00Z', { run_id: 'r2', unit: 2, pr: 15, merge_sha: 'cccccccccccccccc' }),
    ev('run-ended', '2026-10-21T13:00:00Z', { run_id: 'r2', stage: 'briefs', lane: 0, reason: 'unit-cap: 10 units' }),
    ev('boundary-launched', '2026-10-21T13:10:00Z', { lease: 2 }),
    ev('minted', '2026-10-21T13:20:00Z', { slot: 1, task: 'T-MINTEDPROG1', pr: 15 }),
    ev('stage-end', '2026-10-21T23:40:00Z', { stage: 'briefs', units_done: 1, cost_usd: 10 }),
  ];
  const runs = [
    { run: 'r1', runJson: { program: 'p-done' }, events: [
      ev('unit-end', '2026-10-20T11:55:00Z', { unit: 1, pr: 12, merge_sha: 'aaaaaaaaaaaaaaaa', closed: ['T-CLOSED000001'], routed: ['T-ROUTEDOPEN01'], minted: [] }),
      ev('task-minted', '2026-10-20T12:30:00Z', { unit: 2, task: 'T-MINTED000001', pr: 13, title: 'Mint the found thing' }),
      ev('unit-end', '2026-10-20T12:55:00Z', { unit: 2, pr: 13, merge_sha: 'bbbbbbbbbbbbbbbb', closed: ['T-CLOSED000002'], routed: ['T-ROUTEDDONE01', 'T-ROUTEDOPEN01'], minted: ['T-MINTED000001'] }),
    ] },
    { run: 'r2', runJson: { program: 'p-done' }, events: [
      ev('unit-end', '2026-10-21T11:55:00Z', { unit: 2, pr: 15, merge_sha: 'cccccccccccccccc', closed: ['T-CLOSED000003'], routed: ['T-ROUTEDGONE01'] }),
      ev('handover-ready', END),
    ] },
    { run: 'elsewhere', runJson: { program: 'another' }, events: [ev('unit-end', '2026-10-21T10:00:00Z', { unit: 1, closed: ['T-NOTTHISPROG'], routed: ['T-NOTTHISPRO2'] })] },
  ];
  const records = [
    { id: 'T-ROUTEDOPEN01', title: 'Decide the parser contract', status: 'TODO', route: { class: 'product', detail: 'premise: AC2 and AC3 contradict' } },
    { id: 'T-ROUTEDDONE01', title: 'Fix the CI token', status: 'DONE' },
    { id: 'T-ROUTEDGONE01', title: 'Wait for the vendor', status: 'TODO' },
    { id: 'T-CLOSED000001', title: 'First closed task', status: 'DONE' },
    { id: 'T-MINTED000001', title: 'Mint the found thing', status: 'TODO' },
  ];
  const status = {
    program: 'p-done', terminal: { reason: 'program-complete', at: END }, budget: { settled: 30, outstanding: 0, remaining: 70 },
    metrics: { program: { accepted_units: 3, cost_per_accepted_unit: 10 } }, lanes: [],
    surfaced: [
      { kind: 'routed', since: '2026-10-20T11:55:00Z', why: 'T-ROUTEDOPEN01 routed product: premise: AC2 and AC3 contradict', clears: 'answer the route, then orbit backlog route T-ROUTEDOPEN01 --undo', task: 'T-ROUTEDOPEN01', class: 'product' },
      { kind: 'held', since: '2026-10-21T20:00:00Z', why: 'route: T-ROUTEDOPEN01 routed product', clears: 'orbit chain program wake p-done --release h2', held_id: 'h2' },
    ],
  };
  return { status, entries, runs, records };
};
const section = (lines, head) => {
  const at = lines.findIndex(l => l.startsWith(head));
  assert.ok(at >= 0, `${head} in\n${lines.join('\n')}`);
  const rest = lines.slice(at + 1), end = rest.findIndex(l => !l.startsWith('  '));
  return [lines[at], ...rest.slice(0, end === -1 ? rest.length : end)];
};

test('completionDetail: an ended program shows its headline, routed-to-you first, then stats, closed tasks, found work and faults', () => {
  const { status, entries, runs, records } = completedFixture();
  const lines = plain(completionDetail(status, { entries, runs, records, width: 400 })).split('\n');
  // (1) the headline: the terminal reason, the first and last event times and the wall-clock duration
  assert.deepEqual(lines.slice(0, 2), [`State: complete at ${END}`, `Ran: 2026-10-20T10:00:00Z → ${END} · 37h 41m wall clock`]);
  const heads = ['Routed to you:', 'Run stats:', 'Tasks closed:', 'Found work:', 'Faults and recoveries:'];
  const order = heads.map(h => lines.findIndex(l => l.startsWith(h)));
  assert.deepEqual([...order].sort((a, b) => a - b), order, `sections in order: ${order}`);
  assert.equal(order[0], 2, 'routed to you comes straight after the headline');
  // (2) routed to you: every unit-end.routed task and every surfaced item, open ones with what clears them
  assert.deepEqual(section(lines, 'Routed to you:'), [
    'Routed to you: 2 open · 2 cleared',
    '  T-ROUTEDOPEN01 Decide the parser contract · product: premise: AC2 and AC3 contradict · clears: answer the route, then orbit backlog route T-ROUTEDOPEN01 --undo',
    '  held · route: T-ROUTEDOPEN01 routed product · since 2026-10-21T20:00:00Z · clears: orbit chain program wake p-done --release h2',
    '  T-ROUTEDDONE01 Fix the CI token · cleared: DONE',
    '  T-ROUTEDGONE01 Wait for the vendor · cleared: TODO, no route',
  ]);
  // (3) run stats
  assert.deepEqual(section(lines, 'Run stats:'), ['Run stats: 2 stages ended · 2 member runs · 3 units accepted, 1 skipped, 1 superseded · 3 PRs merged · 2 boundary sessions · $30.00 of $100.00 · $10.00 per accepted unit']);
  // (4) tasks closed, with PR and merge SHA
  assert.deepEqual(section(lines, 'Tasks closed:'), ['Tasks closed: 3',
    '  T-CLOSED000001 First closed task · PR #12 · merged aaaaaaaaa',
    '  T-CLOSED000002 · PR #13 · merged bbbbbbbbb',
    '  T-CLOSED000003 · PR #15 · merged ccccccccc']);
  // (5) found work: minted and task-minted, once each
  assert.deepEqual(section(lines, 'Found work:'), ['Found work: 2',
    '  T-MINTED000001 Mint the found thing · run r1 unit 2 · PR #13',
    '  T-MINTEDPROG1 · minted at the boundary · PR #15']);
  // (6) faults and recoveries, each with the response the log records; the unit-cap ending is not a fault
  assert.deepEqual(section(lines, 'Faults and recoveries:'), ['Faults and recoveries: 7',
    '  2026-10-20T10:02:00Z start-refused launch-failed: supervisor acknowledgment window passed → retry',
    '  2026-10-20T11:10:00Z held workspace: dirty checkout → released 2026-10-20T11:20:00Z',
    '  2026-10-20T11:30:00Z boundary-deferred holder s9, 2 rechecks → next wake 2026-10-20T11:45:00Z',
    '  2026-10-20T13:30:00Z run-ended test-failure: ops-ui red → route',
    '  2026-10-20T13:40:00Z health waiter-wake-failed → report',
    '  2026-10-20T14:00:00Z replan rebase → landed',
    '  2026-10-20T14:00:01Z unit-superseded stage engine unit 3 (T-SUPERSEDED01) → by stage engine-fix']);
  assert.ok(!lines.some(l => /T-NOTTHISPRO|unit-cap/.test(l)), 'another program\'s runs and the unit cap stay out');
});

test('completionDetail: an empty ended program says Routed to you: nothing and draws no empty headings', () => {
  const status = { program: 'p-empty', terminal: { reason: 'operator', at: END }, budget: { settled: 0, outstanding: 0, remaining: 50 }, lanes: [], surfaced: [] };
  const lines = plain(completionDetail(status, { entries: [ev('program-init', '2026-10-21T23:00:00Z')], runs: [], records: [], width: 400 })).split('\n');
  assert.deepEqual(lines, [`State: stopped by operator at ${END}`, `Ran: 2026-10-21T23:00:00Z → ${END} · 41m wall clock`, 'Routed to you: nothing',
    'Run stats: 0 stages ended · 0 member runs · 0 units accepted, 0 skipped, 0 superseded · 0 PRs merged · 0 boundary sessions · $0.00 of $50.00']);
});

test('completionDetail: a routed task closed since, or with its route removed, shows cleared with its status; an open one stays open', () => {
  const { status, entries, runs } = completedFixture();
  const records = [
    { id: 'T-ROUTEDOPEN01', title: 'Decide the parser contract', status: 'WONTFIX' },
    { id: 'T-ROUTEDDONE01', title: 'Fix the CI token', status: 'TODO', route: { class: 'ops', detail: 'access: a CI token' } },
    { id: 'T-ROUTEDGONE01', title: 'Wait for the vendor', status: 'DONE' },
  ];
  // the status's surfaced list (surfacedItems) has already dropped the closed task and carries the still-routed one
  const surfaced = [{ kind: 'routed', since: '2026-10-20T12:55:00Z', why: 'T-ROUTEDDONE01 routed ops: access: a CI token', clears: 'answer the route, then orbit backlog route T-ROUTEDDONE01 --undo', task: 'T-ROUTEDDONE01', class: 'ops' }];
  const lines = plain(completionDetail({ ...status, surfaced }, { entries, runs, records, width: 400 })).split('\n');
  assert.deepEqual(section(lines, 'Routed to you:'), [
    'Routed to you: 1 open · 2 cleared',
    '  T-ROUTEDDONE01 Fix the CI token · ops: access: a CI token · clears: answer the route, then orbit backlog route T-ROUTEDDONE01 --undo',
    '  T-ROUTEDOPEN01 Decide the parser contract · cleared: WONTFIX',
    '  T-ROUTEDGONE01 Wait for the vendor · cleared: DONE',
  ]);
});

test('renderProgramStatus: a terminal program shows the completion view in place of the live-state lines; a live one is unchanged; neither writes', async t => {
  const { p } = await midway(t);
  const live = plain(renderProgramStatus(await queryProgram(p.id, p.opts), { width: 400, entries: p.entries() }));
  assert.match(live, /^Next: /m);
  assert.match(live, /^Waiter: /m);
  assert.doesNotMatch(live, /^(Routed to you|Run stats|Ran):/m, 'a live program keeps its dashboard');
  for (const terminal of [{ reason: 'program-complete', at: END }, { reason: 'operator', at: END }, { reason: 'budget', at: END }]) {
    p.edit(s => { s.terminal = terminal; });
    const before = treeSnapshot(p.root);
    const text = plain(await browserDetail(p.opts.programsRoot, p.id, { ...p.opts, width: 400 }));
    const lines = text.split('\n');
    assert.deepEqual(lines.slice(0, 3).map(l => l.split(' ')[0]), ['Program', 'Units', 'Budget'], 'the title and the two bars stay on top');
    assert.ok(lines[3] === '' && /^State: /.test(lines[4]) && /^Ran: /.test(lines[5]), text);
    assert.ok(lines.includes('Routed to you: nothing') || lines.some(l => /^Routed to you: \d+ open/.test(l)), text);
    assert.match(text, /^Run stats: /m);
    assert.doesNotMatch(text, /^(Next|Next wake|Gone|Waiter|Boundary|Last decision|Surfaced):/m, `no live-state lines once ${terminal.reason}`);
    assert.match(text, /^Stage engine/m, 'the plan stays below');
    assert.deepEqual(treeSnapshot(p.root), before, 'the view writes nothing');
  }
});

// NF-MV5XYNR84HIN: the queue's STOP suspension is shown with its recommendation and the one command that lifts it;
// the view only reads it.
test('program watch: a suspended queue shows its recommendation and the resume command', async t => {
  const p = await programFixture(t);
  const dir = path.join(p.root, 'plans', 'next-program'); mkdirSync(dir);
  writeFileSync(path.join(dir, 'PROGRAM.md'), readFileSync(path.join(p.root, 'plans/fixture-program/PROGRAM.md'), 'utf8').replace('program: fixture-program', 'program: next-program').replaceAll('bin/**', 'docs/**').replaceAll('briefs/**', 'plans/**'));
  writeFileSync(path.join(dir, 'authorisation.md'), 'Queued program grant\n');
  p.git('add', 'plans'); p.git('commit', '-qm', 'queued program'); p.git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  await queueProgram('plans/next-program/PROGRAM.md', p.opts);
  let status = await queryProgram(p.id, p.opts);
  assert.match(plain(statusDetail(status)), /^Queued: 1 · next plans\/next-program\/PROGRAM\.md · starts when no program is active$/m);
  assert.doesNotMatch(plain(statusDetail(status)), /^Queue: suspended/m);
  stopProgram(p.id, p.opts);
  const before = treeSnapshot(p.root);
  status = await queryProgram(p.id, p.opts);
  const line = plain(statusDetail(status)).split('\n').find(l => l.startsWith('Queue: suspended'));
  assert.ok(line, 'a suspended queue adds a Queue line');
  for (const part of ['suspended by STOP of fixture-program (operator, scope total) at ', status.queue.suspended.at, 'independent: looks independent, safe to resume', 'resume: orbit chain program queue resume']) {
    assert.ok(line.includes(part), `${part} in ${line}`);
  }
  for (const text of [plain(renderProgramStatus(status, { at: p.opts.at, width: 400 })), plain(await browserDetail(p.opts.programsRoot, p.id, { ...p.opts, width: 400 }))]) {
    assert.ok(text.includes('orbit chain program queue resume'), 'Ops Program status prints the resume command');
    assert.ok(text.includes('looks independent, safe to resume'));
  }
  assert.deepEqual(treeSnapshot(p.root), before, 'the view writes nothing and never resumes');
  assert.equal(status.queue.suspended.program, 'fixture-program');
});
