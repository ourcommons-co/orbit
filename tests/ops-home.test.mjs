import './helpers/ansi-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { aggregate, agentGroups, backlogCounts, main as forYouMain, notSetUp, publish, renderPreview, renderRows, systemFacts, systemNeeds } from '../ops/for_you.mjs';
import { groupRows, isSeparator, navigation, parseRows, reloadTarget, rowId, sectionPosition } from '../ops/menu_sections.mjs';
import { keyEntries, helpPreview, termForAction } from '../ops/help_view.mjs';
import { textCols } from '../ops/markdown_view.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { onTty, plain } from './helpers/ops-menu-pty.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const OPS = join(ROOT, 'ops'), NOW = Date.parse('2026-10-30T12:04:00Z');
const NO_ZSH = spawnSync('zsh', ['--version']).status !== 0;
const NO_PTY = NO_ZSH || spawnSync('fzf', ['--version']).status !== 0
  || spawnSync('python3', ['-c', 'import pty, termios']).status !== 0;
const regular = ['__home__\t  ⌂   HOME: project overview', '__backlog__\tBACKLOG', '__refresh__\tREFRESH', '__pull__\tPULL', '__tokens__\tTOKENS'];
const first = rows => rowId(rows.find(row => !isSeparator(rowId(row))));
const q = s => `'${s.replaceAll("'", "'\\''")}'`;

function state(kind = 'empty') {
  const source = data => ({ capturedAt: NOW, available: true, data });
  const data = { project: 'fixture', base: 'staging', live: { agents: [], worktrees: [], holds: [] },
    backlogCount: '0 ready · 0 for you', batchCount: '0 0', queueRow: kind === 'populated' ? 'stop paused' : 'ready clear',
    tokensRow: 'ok codex 12', loadRow: 'LOAD · ok resources available', mainState: '0\t0' };
  const snapshot = aggregate({ agents: source(data.live), ledger: source({ rows: [] }),
    queue: source(data.queueRow), memory: source('0 20 0'), terminals: source([]) }, { now: NOW });
  if (kind === 'stale') snapshot.capturedAt -= 30_001;
  return kind === 'unavailable' ? { snapshot: undefined, data: { project: 'fixture' } } : { snapshot, data };
}
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'ops-home-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const repo = join(dir, 'repo'), cache = join(dir, 'cache'), home = join(dir, 'home');
  for (const d of [repo, cache, home]) mkdirSync(d);
  adoptFixture(repo, { backlog: false, chain: false, adapter: false, commands: {} });
  writeFileSync(join(repo, 'untouched'), 'repository sentinel\n');
  const env = { ...withoutOrbitEnv(), HOME: home, TMPDIR: dir, CACHE: cache, OPS_DIR: OPS,
    NO_COLOR: '1', TZ: 'UTC', OPS_NOW_MS: String(NOW), FZF_PREVIEW_COLUMNS: '80', FZF_PREVIEW_LINES: '24' };
  const run = (args, extra = {}) => {
    const r = spawnExited('sh', [join(OPS, 'ops_view.sh'), ...args], { cwd: repo, env: { ...env, ...extra }, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr); return r.stdout;
  };
  return { dir, repo, cache, env, run };
}
function digest(dir) {
  const hash = createHash('sha256');
  const visit = at => { for (const e of readdirSync(at, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    hash.update(e.name); const file = join(at, e.name);
    if (e.isDirectory()) visit(file); else hash.update(readFileSync(file));
  } };
  visit(dir); return hash.digest('hex');
}
function save(cache, f) {
  for (const [key, value] of Object.entries({ project: f.data.project, base: f.data.base, 'backlog.count': f.data.backlogCount,
    'batch.count': f.data.batchCount, 'mq.row': f.data.queueRow, 'tokens.row': f.data.tokensRow,
    'load.row': f.data.loadRow, 'main.state': f.data.mainState })) if (value != null) writeFileSync(join(cache, key), value);
  mkdirSync(join(cache, 'backlog'), { recursive: true });
  writeFileSync(join(cache, 'backlog/live.json'), JSON.stringify(f.data.live ?? {}));
}

for (const kind of ['empty', 'populated', 'stale', 'unavailable']) test(`HOME pure ${kind} snapshot: permanent first row and bounded overview`, () => {
  const f = state(kind), before = JSON.stringify(f);
  for (const width of [40, 60, 80]) for (const height of [8, 24]) {
    const attention = f.snapshot ? parseRows(renderRows(f.snapshot, { width })) : [];
    const rows = groupRows(regular, attention, { width, height });
    assert.equal(first(rows), '__home__');
    assert.equal(rowId(rows[sectionPosition(rows, 1) - 1]), '__home__');
    assert.equal(navigation(rows, { id: rowId(rows[0]) }), 'pos(2)');
    for (const row of rows) assert.ok(textCols(plain(row.split('\t')[1])) <= width, row);
    const out = plain(renderPreview(f.snapshot, '__home__', f.data, { now: NOW, width, height }));
    assert.match(out, /^⌂ HOME · fixture/, 'top-anchored: the header is the first line');
    assert.doesNotMatch(out, /Attention snapshot unavailable|waiting on you|Enter opens|unavailable; waiting for refresh/);
    const lines = out.trimEnd().split('\n');
    assert.ok(lines.length <= height);
    assert.notEqual(lines[0], '', 'no blank padding above the content');
    for (const line of lines) assert.ok(textCols(line) <= width, line);
    assert.match(out, /NEEDS YOU/, 'NEEDS YOU survives every height');
    if (height === 24) {
      if (kind === 'empty') { assert.match(out, /✓ nothing needs you/); assert.match(out, /AGENTS +0 sessions · 0 waiting/); }
      if (kind === 'stale') { assert.match(out, /not ranked/); if (width >= 60) assert.match(out, /AGENTS +was 0 sessions · 0 waiting · \d+s ago/, 'briefly stale agents stay, aged'); }
      if (kind === 'unavailable') {
        assert.match(out, /reading the local snapshot/);
        for (const label of ['main', 'merge q', 'budgets', 'machine']) assert.match(out, new RegExp(`${label} +reading`));
      }
      // A narrow pane clips the item's text, never its view hint (BF-MX5UB2ZXDR6G).
      if (kind === 'populated') {
        assert.match(out, width >= 60 ? /▶ ✋ MERGE QUEUE · stop · paused/ : /▶ ✋ MERGE QUEUE · stop · … +↓ FOR YOU/);
        assert.match(out, /merge q +stop · paused/);
      }
    }
  }
  assert.equal(JSON.stringify(f), before);
});

test('HOME uses the existing publisher, renders before collection, and never writes the project', t => {
  const f = fixture(t), before = digest(f.repo);
  writeFileSync(join(f.cache, 'project'), 'fixture');
  assert.equal(f.run(['pane', f.cache, '__home__']), 'HOME overview unavailable.\n');
  publish(f.cache, aggregate({}, { now: NOW }));
  assert.match(plain(f.run(['pane', f.cache, '__home__'])), /⌂ HOME · fixture[\s\S]*AGENTS(\n +⠿ reading| +reading)/);
  for (const kind of ['empty', 'populated', 'stale', 'unavailable']) {
    const data = state(kind); save(f.cache, data);
    // Publish the stale observation at NOW, as the existing cache worker does.
    const snapshot = kind === 'unavailable' ? aggregate({}, { now: NOW }) : data.snapshot;
    if (kind === 'stale') {
      for (const source of Object.values(snapshot.freshness)) source.capturedAt -= 30_001;
      snapshot.capturedAt = NOW;
    }
    publish(f.cache, snapshot);
    const out = f.run(['pane', f.cache, '__home__']);
    assert.equal(out, readFileSync(join(f.cache, 'pane.__home__'), 'utf8'));
    assert.match(plain(out), /^⌂ HOME · fixture/);
    if (kind === 'stale') assert.match(plain(out), /AGENTS +was 0 sessions · 0 waiting · \d+s ago/);
    if (kind === 'unavailable') assert.match(plain(out), /AGENTS(\n +⠿ reading| +reading)/);
    const rows = parseRows(f.run(['rows', '0', '0', 'on', '0', '', '', '', '', '', f.cache]));
    assert.equal(first(rows), '__home__');
  }
  assert.equal(digest(f.repo), before);
});

test('HOME preview generation refreshes stale facts even when no menu rows change', t => {
  const f = fixture(t), healthy = state(); save(f.cache, healthy);
  writeFileSync(join(f.cache, 'menu.on'), groupRows(regular).join('\n'));
  publish(f.cache, healthy.snapshot);
  assert.equal(f.run(['tick', f.cache, '__home__']), 'refresh-preview\n');
  f.run(['pane', f.cache, '__home__']);
  assert.equal(f.run(['tick', f.cache, '__home__']), '');
  publish(f.cache, healthy.snapshot);
  assert.equal(f.run(['tick', f.cache, '__home__']), '', 'unchanged overview does not redraw');
  publish(f.cache, aggregate({}, { now: NOW }));
  assert.equal(f.run(['tick', f.cache, '__home__']), 'refresh-preview\n', 'no menu reload or selection change');
  assert.match(plain(f.run(['pane', f.cache, '__home__'])), /AGENTS(\n +⠿ reading| +reading)/);
  assert.equal(f.run(['tick', f.cache, '__home__']), '');
  assert.equal(f.run(['tick', f.cache, '__tokens__']), '', 'background HOME changes do not affect another selection');
});

test('HOME preserves capability gates, section jumps and identity-based recovery', t => {
  const { cache, run } = fixture(t);
  writeFileSync(join(cache, 'unavailable'), '__backlog__\tbacklog\n__refresh__\tcommands.refresh\n');
  let rows = parseRows(run(['rows', '0', '0', 'on', '0', '', '', '', '', '', cache]));
  assert.equal(first(rows), '__home__');
  assert.ok(!rows.some(row => ['__backlog__', '__refresh__'].includes(rowId(row))));
  writeFileSync(join(cache, 'show-unavailable'), '');
  rows = parseRows(run(['rows', '0', '0', 'on', '0', '', '', '', '', '', cache]));
  assert.match(plain(rows.join('\n')), /REFRESH.*unavailable/);
  const base = groupRows(regular), a = '__for_you_mq__\tqueue', b = '__for_you_memory__\tmemory';
  const alerts = groupRows(regular, [a, b]);
  for (const [digit, id] of [[1, '__home__'], [2, '__backlog__'], [3, '__pull__'], [4, '__tokens__']]) {
    assert.equal(rowId(alerts[sectionPosition(alerts, digit) - 1]), id);
  }
  assert.equal(navigation(alerts, { mode: 'accept', id: '__home__' }), 'refresh-preview');
  for (const id of ['__home__', '__tokens__']) {
    assert.equal(reloadTarget(base, alerts, id), '');
    assert.equal(reloadTarget(alerts, base, id), '');
  }
  assert.equal(reloadTarget(alerts, groupRows(regular, [b]), rowId(a)), rowId(b));
  assert.equal(reloadTarget(alerts, base, rowId(b)), '__backlog__');
  assert.equal(reloadTarget(base, groupRows(regular.slice(0, -1)), '__tokens__'), '__backlog__');
});

test('source wiring keeps HOME in Ops, publishes one preview and documents the keys', () => {
  const menu = readFileSync(join(OPS, 'ops_menu.zsh'), 'utf8'), view = readFileSync(join(OPS, 'ops_view.sh'), 'utf8');
  const renderer = readFileSync(join(OPS, 'for_you.mjs'), 'utf8');
  assert.match(menu, /__home__\) return 0/);
  assert.match(menu, /--track --id-nth=1/);
  assert.doesNotMatch(menu + view, /menu\.initial/);
  assert.match(view, /__home__\t.*HOME: project overview/);
  assert.match(view, /__home__\)[\s\S]*?cat "\$cache\/pane\.\$key"/);
  assert.doesNotMatch(view.split('pane() {')[1].split('\n}\n')[0], /\bnode\b|for_you\.mjs/);
  assert.match(renderer, /const home = renderPreview\(snapshot, '__home__'/);
  assert.match(renderer, /writeFileSync\(join\(dir, 'pane\.__home__'\), home\)/);
  assert.equal(termForAction('__home__'), 'HOME');
  assert.match(plain(helpPreview('__home__')), /Key 1/);
  assert.equal(keyEntries().find(r => r.key === '1').action, 'Move to HOME');
});

test('real zsh startup publisher supplies HOME before any local collection', { skip: NO_ZSH }, t => {
  const f = fixture(t), before = digest(f.repo);
  writeFileSync(join(f.cache, 'project'), 'fixture');
  const r = spawnExited('zsh', ['-f', '-c', `source "$OPS_DIR/ops_menu.zsh"
    _ops_list_width() { print 80; }; _ops_list_height() { print 30; }
    _ops_now() { print "$OPS_NOW_MS"; }
    _ops_menu_state "$CACHE"
  `], { cwd: f.repo, env: { ...f.env, ORBIT_MAIN: f.repo, ORBIT_BASE: 'staging' }, encoding: 'utf8', timeout: 10000 });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(first(parseRows(readFileSync(join(f.cache, 'menu.on'), 'utf8'))), '__home__');
  assert.match(plain(f.run(['pane', f.cache, '__home__'])), /⌂ HOME · fixture[\s\S]*AGENTS(\n +⠿ reading| +reading)/);
  assert.equal(digest(f.repo), before);
});

test('real zsh ops dispatch guard reopens HOME instead of falling through to TERMINAL', { skip: NO_ZSH }, t => {
  const f = fixture(t), stubs = join(f.dir, 'stubs.zsh');
  // Exercise the real ops loop, replacing collectors and the chooser only; re-sourcing retains the stubs.
  writeFileSync(stubs, `
_orbit_here() { return 0; }
_ops_cache_start() { typeset -g _OPS_CACHE=$CACHE; : > "$CACHE/header"; : > "$CACHE/unavailable"; print x > "$CACHE/menu.on"; }
_ops_cache_stop() { :; }
_ops_drain() { :; }
_ops_terminal() { print TERMINAL_REACHED; }
ops_fzf() {
  cat >/dev/null
  if [[ ! -e $CACHE/picked ]]; then touch "$CACHE/picked"; print $'__home__\\tHOME'
  else print REOPENED >&2; return 130; fi
}
`);
  const r = spawnExited('zsh', ['-f', '-c', `source ${q(join(OPS, 'agents.zsh'))}; ops`], {
    cwd: f.repo, env: { ...f.env, OPS_TEST_STUBS: stubs }, encoding: 'utf8', timeout: 10000 });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /REOPENED/);
  assert.equal((r.stdout.match(/TERMINAL_REACHED/g) ?? []).length, 1, 'only the subsequent escape leaves Ops');
});

test('real zsh ops loop hot-reloads _ops_menu_step across iterations and rejects unknown keys without exiting Ops', { skip: NO_ZSH }, t => {
  const f = fixture(t), stubs = join(f.dir, 'stubs.zsh');
  writeFileSync(stubs, `
_orbit_here() { return 0; }
_ops_cache_start() { typeset -g _OPS_CACHE=$CACHE; : > "$CACHE/header"; : > "$CACHE/unavailable"; print x > "$CACHE/menu.on"; }
_ops_cache_stop() { :; }
_ops_drain() { :; }
_ops_terminal() { print TERMINAL_REACHED; }
if [[ -e $CACHE/updated ]]; then
  _ops_menu_step() { print HOT_RELOADED_STEP; return 3; }
fi
ops_fzf() {
  cat >/dev/null
  if [[ ! -e $CACHE/step1 ]]; then
    touch "$CACHE/step1"
    print $'__unknown_action__\\tUNKNOWN'
  else
    touch "$CACHE/updated"
    print $'__home__\\tHOME'
  fi
}
`);
  const r = spawnExited('zsh', ['-f', '-c', `source ${q(join(OPS, 'agents.zsh'))}; ops`], {
    cwd: f.repo, env: { ...f.env, OPS_TEST_STUBS: stubs }, encoding: 'utf8', timeout: 10000 });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /Ops: unknown menu action '__unknown_action__'/);
  assert.match(r.stdout, /HOT_RELOADED_STEP/, 're-sourced _ops_menu_step takes effect on the next iteration of the live ops() loop');
  assert.doesNotMatch(r.stdout, /TERMINAL_REACHED/, 'unknown key stayed in Ops rather than falling through to _ops_terminal');
});

for (const alerts of [false, true]) test(`real PTY HOME startup, Enter and keys 1–4 (${alerts ? 'alerts' : 'empty'})`, { skip: NO_PTY }, t => {
  const f = fixture(t); save(f.cache, state(alerts ? 'populated' : 'empty'));
  publish(f.cache, state(alerts ? 'populated' : 'empty').snapshot);
  writeFileSync(join(f.cache, 'menu.on'), groupRows(regular, alerts ? ['__for_you_mq__\tQUEUE'] : []).join('\n'));
  const { out } = onTty(t, `
stty cols 160 rows 38
c=$CACHE
sel=$(ops_fzf --title Ops --mode menu --preview='printf "FOCUS:%s\\n" {1}; sh "$OPS_DIR/ops_view.sh" pane "$CACHE" {1}' -- --delimiter=$'\\t' --with-nth=2.. --no-sort --track --id-nth=1 --bind="$(_ops_menu_bindings "$c")" < "$c/menu.on")
print -r -- "RESULT=$sel"
`, [[0.1, '\r', 'FOCUS:__home__'], [0.1, '2', 'FOCUS:__home__'],
    [0.1, '3', 'FOCUS:__backlog__'], [0.1, '4', 'FOCUS:__pull__'], [0.1, '1', 'FOCUS:__tokens__'],
    [0.1, '\x1b[B', 'FOCUS:__home__'], [0.1, '\r', `FOCUS:${alerts ? '__for_you_mq__' : '__backlog__'}`]], f.env);
  assert.match(out, new RegExp(`RESULT=${alerts ? '__for_you_mq__' : '__backlog__'}\\t`));
});

test('real PTY refresh keeps selection and recovers removed alerts without stealing focus to HOME', { skip: NO_PTY }, t => {
  const f = fixture(t), a = '__for_you_mq__\tQUEUE', b = '__for_you_memory__\tMEMORY';
  for (const [name, alerts, suffix] of [['menu.on', [], ''], ['appear', [a, b], ' NEW'], ['remove', [b], ' NEW'], ['clear', [], ' NEW']]) {
    writeFileSync(join(f.cache, name), groupRows(regular.map(row => row + suffix), alerts).join('\n'));
  }
  const { out } = onTty(t, `
stty cols 160 rows 38
c=$CACHE; print 1 > "$c/menu.gen"; print 1 > "$c/menu.seen"
sel=$(ops_fzf --title Ops --mode menu --preview='printf "FOCUS:%s %s" {1} {2}' -- --delimiter=$'\\t' --with-nth=2.. --no-sort --track --id-nth=1 --bind="$(_ops_menu_bindings "$c")" \\
 --bind="r:execute-silent(cp $c/appear $c/menu.on; echo 2 > $c/menu.gen)+transform(sh $OPS_DIR/ops_view.sh tick $c {1} {*f})" \\
 --bind="s:execute-silent(cp $c/remove $c/menu.on; echo 3 > $c/menu.gen)+transform(sh $OPS_DIR/ops_view.sh tick $c {1} {*f})" \\
 --bind="t:execute-silent(cp $c/clear $c/menu.on; echo 4 > $c/menu.gen)+transform(sh $OPS_DIR/ops_view.sh tick $c {1} {*f})" < "$c/menu.on")
print -r -- "RESULT=$sel"
`, [[0.1, '4', 'FOCUS:__home__'], [0.1, 'r', 'FOCUS:__tokens__ TOKENS'],
    [0.1, '1', 'FOCUS:__tokens__ TOKENS NEW'], [0.1, '\x1b[B', 'FOCUS:__home__'],
    [0.1, 's', 'FOCUS:__for_you_mq__'], [0.1, 't', 'FOCUS:__for_you_memory__'],
    [0.1, '\r', 'FOCUS:__backlog__']], f.env);
  assert.match(out, /RESULT=__backlog__\tBACKLOG NEW/);
});

// ── HOME base: the top-down layout (NEEDS YOU, BACKLOG, AGENTS, SYSTEMS) ──

function base() {
  // The live snapshot as BACKLOG's scan retains it: worktrees with their tasks, and root sessions.
  const live = { holds: [], worktrees: [{ path: '/p/wt/home', tasks: ['EN-1'] }, { path: '/p/wt/mq', tasks: ['NF-2'] }], agents: [
    { key: 'claude:101', tool: 'claude', pid: 101, status: 'working', cwd: '/p/wt/home', session: 's1', processStarted: 100 },
    { key: 'codex:102', tool: 'codex', pid: 102, status: 'waiting', cwd: '/p/wt/mq', session: 's2', processStarted: 100 },
  ] };
  const ledger = { rows: [{ id: 'EN-1', title: 'Lay out HOME' }, { id: 'NF-2', title: 'Retry merge status' }], blockers: [], unblockers: [] };
  const source = data => ({ capturedAt: NOW, available: true, data });
  const snapshot = aggregate({ project: '/p', agents: source(live), ledger: source(ledger), terminals: source([]),
    queue: source('ready clear'), memory: source('3 20 0') }, { now: NOW });
  const data = { live, ledger, project: 'fixture', base: 'main', mainState: '2\t0',
    backlogCount: '29 ready · 1 for you · 12 in flight, 0 waiting on you · 9 blocked', batchCount: '0 0',
    queueRow: 'ready clear', tokensRow: 'ok codex 73', loadRow: 'LOAD · normal memory',
    yolo: JSON.stringify({ state: 'on', limits: 'unrestricted', migrations: { policy: 'none', enforced: false } }), stranded: '7', unblock: 'UNBLOCK · 5 holds · 1 to answer · frees 1',
    unavailable: '' };
  return { snapshot, data };
}
const home = (f, options = {}) => plain(renderPreview(f.snapshot, '__home__', f.data, { now: NOW, width: 100, height: 40, ...options }));

test('HOME NEEDS YOU ranks one list, urgent first, each naming the row that acts on it; YOLO sits in the header', () => {
  const f = base();
  const out = home(f).split('\n');
  assert.match(out[0], /^⌂ HOME · fixture +🔥 YOLO on · unrestricted · migration policy: none · ● live · \d\d:\d\d$/);
  f.data.yolo = JSON.stringify({ ...JSON.parse(f.data.yolo), human: 'a changed human line' });
  assert.equal(home(f).split('\n')[0], out[0], 'human wording never determines the badge');
  f.data.yolo = '{broken';
  assert.doesNotMatch(home(f).split('\n')[0], /YOLO/, 'malformed cached status gives no on badge');
  const needs = out.indexOf(out.find(l => l.startsWith('NEEDS YOU')));
  assert.match(out[needs], /NEEDS YOU +4$/);
  assert.match(out[needs + 1], /▶ ✋ Codex · NF-2 waiting on you +↓ FOR YOU/);
  assert.match(out[needs + 2], /✋ answer 1 question · frees 1 task +UNBLOCK$/);
  assert.match(out[needs + 3], /⚠ 7 tasks not landed .* +NOT LANDED$/);
  assert.match(out[needs + 4], /▸ 1 task for you +BACKLOG$/);
  assert.doesNotMatch(out.join('\n'), /ALERTS|NEXT MOVE/, 'one list, not two that repeat each other');
});

test('HOME reverse video marks only an urgent top item; a clear list says so and suggests the next dispatch', () => {
  const f = base(); f.data.backlogCount = '29 ready · 0 for you · 12 in flight · 9 blocked';
  f.data.stranded = '0'; f.data.unblock = 'UNBLOCK · 5 holds · 0 to answer · frees 0'; f.data.yolo = JSON.stringify({ state: 'off' });
  f.data.live.agents.forEach(a => { a.status = 'working'; });
  f.snapshot = aggregate({ project: '/p', agents: { capturedAt: NOW, available: true, data: f.data.live },
    ledger: { capturedAt: NOW, available: true, data: f.data.ledger }, terminals: { capturedAt: NOW, available: true, data: [] },
    queue: { capturedAt: NOW, available: true, data: 'ready clear' }, memory: { capturedAt: NOW, available: true, data: '3 20 0' } }, { now: NOW });
  const coloured = renderPreview(f.snapshot, '__home__', f.data, { now: NOW, width: 100, height: 40 });
  const out = plain(coloured);
  assert.match(out, /NEEDS YOU +0\n +✓ nothing needs you\n +▸ dispatch from BACKLOG · 29 ready +BACKLOG/);
  assert.doesNotMatch(out, /YOLO/, 'YOLO off is not news');
  if (coloured !== out) assert.doesNotMatch(coloured, /\x1b\[[0-9;]*\b7;/, 'nothing reversed when nothing is urgent');
  const urgent = renderPreview(base().snapshot, '__home__', base().data, { now: NOW, width: 100, height: 40 });
  if (urgent !== plain(urgent)) assert.match(urgent, /\x1b\[1;38;2;247;118;142m ▶ ✋ Codex/);
});

test('HOME BACKLOG draws one bar per stage, on one scale, with not landed as its own stage', () => {
  const out = home(base());
  assert.match(out, /BACKLOG +57 tasks/);
  assert.match(out, /✗ blocked +9 +░{9} +5 holds · 1 to answer/);
  assert.match(out, /▸ ready +29 +█{29} +1 for you/);
  assert.match(out, /⠿ in flight +12 +█{12}\n/);
  assert.match(out, /⚠ not landed +7 +█{7} +PR not merged/);
  // Past the room left, bars scale; a non-zero stage keeps one block.
  const f = base(); f.data.backlogCount = '900 ready · 0 for you · 1 in flight · 0 blocked';
  const narrow = home(f, { width: 60 });
  for (const line of narrow.split('\n')) assert.ok(textCols(line) <= 60, line);
  assert.match(narrow, /in flight +1 +█\n/);
  assert.match(narrow, /blocked +0 +5 holds/, 'an empty stage draws no block');
  assert.equal(backlogCounts('12 ready · 9 for you · 3 in flight · 21 blocked').blocked, 21);
  assert.equal(backlogCounts('0 ready · 0 for you'), null, 'a partial line is unknown, never zero');
});

test('HOME AGENTS shows one line per worktree with its sessions, state and task', () => {
  const out = home(base());
  assert.match(out, /AGENTS +2 sessions · 1 waiting/);
  assert.match(out, /AGENTS[^\n]*\n +✋ mq +1 codex · waiting on you +NF-2 · Retry merge status\n +⠿ home +1 claude · working +EN-1 · Lay out HOME\n/,
    'one line per worktree, the waiting one first');
});

test('HOME SYSTEMS marks each fact: known, reading, stale, failed, or not set up with the config that turns it on', () => {
  const f = base();
  f.data.unavailable = '__mq__\tcommands.mergeStatus\nnot a gate\n';
  assert.deepEqual(notSetUp(f.data.unavailable), { __mq__: 'commands.mergeStatus' });
  let out = home(f);
  assert.match(out, /· merge q +not set up · commands\.mergeStatus/);
  assert.match(out, /● main +main · 2 behind · 0 ahead/);
  assert.match(out, /● budgets +codex 73% · ok/);
  assert.doesNotMatch(out, /programs/);
  f.data.unavailable = '';
  out = home(f);
  assert.match(out, /● merge q +ready · clear/);
  f.data.tokensRow = 'none';
  out = home(f);
  assert.match(out, /· budgets +no percentage reported/);
  const stale = base(); stale.snapshot.freshness.queue.capturedAt -= 30_001;
  assert.deepEqual(Object.fromEntries(systemFacts(stale.snapshot, stale.data, NOW))['merge q'], ['stale', 'stale · was ready · clear']);
  stale.snapshot.freshness.queue = { capturedAt: NOW, available: false, reason: 'failed' };
  assert.deepEqual(Object.fromEntries(systemFacts(stale.snapshot, stale.data, NOW))['merge q'], ['failed', 'failed · open MERGE QUEUE']);
});

test('HOME shrinks by dropping agents, then backlog, then systems; NEEDS YOU and the header stay', () => {
  const f = base();
  const sizes = [40, 30, 22, 16, 12, 8, 5, 3, 1].map(height => {
    const out = home(f, { height }), lines = out.trimEnd().split('\n');
    assert.ok(lines.length <= height, `${height}: ${lines.length}`);
    assert.match(lines[0], /^⌂ HOME/);
    if (height >= 3) assert.match(out, /▶ ✋ Codex · NF-2/);
    return out;
  });
  assert.match(sizes[0], /AGENTS[\s\S]*claude[\s\S]*SYSTEMS[\s\S]*machine/);
  assert.doesNotMatch(sizes[3], /EN-1 · Lay out HOME/, 'agents go to a count first');
  assert.doesNotMatch(sizes[5], /AGENTS|SYSTEMS/);
  for (const width of [20, 40, 60]) for (const line of home(f, { width }).split('\n')) assert.ok(textCols(line) <= width, line);
});

test('HOME text from caches cannot move the cursor or inject controls', () => {
  const f = base();
  f.data.project = 'evil\x1b]0;title\x07\x1b[2J'; f.data.ledger.rows[0].title = 'bad\x1b[31m\ttitle';
  const out = renderPreview(f.snapshot, '__home__', f.data, { now: NOW, width: 100, height: 40 });
  assert.doesNotMatch(out, /\x1b\]|\x1b\[2J|\x07|\t/);
  assert.doesNotMatch(out.replace(/\x1b\[[0-9;]*m/g, ''), /\x1b/);
});

// ── HEADROOM and LIMITS (LOAD's and TOKENS's compact snapshots) ──

const HOUR = 3600000;
const loadSnap = (over = {}) => ({ version: 1, at: NOW - 4000, verdict: { level: 'normal', resource: 'memory' },
  cpu: { busy_pct: 61, load1: 6.1, cores: 10, spark: [0, 10, null, 40, 61] }, memory: { name: 'normal', level: 1, spark: [1, 1, 2, 4, 1] },
  owners: { programs_cores: 4.2, other_cores: 1.9 }, slot: { command: 'npm test', priority: 'side', started: NOW - 180000 }, ...over });
const tokensSnap = (over = {}) => ({ version: 1, at: NOW - 2000, warn: 80, stop: 95, providers: [
  { name: 'claude-plan', title: 'Claude Code plan', status: 'ok', at_limit: { outcome: 'stops', text: 'then stops' },
    windows: [{ label: '5h', pct: 31, resets_at: NOW + 2 * HOUR }, { label: '7d', pct: 62, resets_at: NOW + 3 * 24 * HOUR }] },
  { name: 'codex', title: 'Codex', status: 'ok', at_limit: { outcome: 'credits', text: 'then credits · 412 left' },
    windows: [{ label: '5h', pct: over.codex ?? 73, resets_at: NOW + 3 * HOUR }] },
  { name: 'github', title: 'GitHub', status: 'ok', at_limit: { outcome: 'unknown', text: '' }, windows: [
    { label: 'core', pct: 4 }, { label: 'graphql', pct: 11 },
    { label: 'actions $', pct: over.actionsPct ?? 71, used: 71, limit: 100, resets_at: Date.UTC(2026, 11, 1),
      owner: 'acme', blocked: over.blocked ?? false, spend: over.spend ?? '$71 of $100', skus: { macOS: 46.5, Linux: 24 } }] },
  { name: 'openrouter', title: 'openrouter', status: 'broken', note: 'printed no JSON', windows: [] }] });
const withHeadroom = (load = loadSnap(), tokens = tokensSnap()) => { const f = base(); f.data.loadHeadroom = load; f.data.tokensHeadroom = tokens; return f; };

test('HOME keeps Claude visible after its cached window resets without a fresh percentage', () => {
  const tokens = tokensSnap();
  const claude = tokens.providers.find(p => p.name === 'claude-plan');
  claude.windows = [{ label: '7d', pct: null, used: null, limit: null, resets_at: NOW - HOUR }];
  const out = home(withHeadroom(loadSnap(), tokens), { height: 80 });
  assert.match(out, /claude +usage unavailable · waiting for the status line/);
  assert.doesNotMatch(out, /claude +7d.*(?:62|0)%/);
  const noWindows = { ...claude, windows: [] };
  tokens.providers = [noWindows];
  assert.match(home(withHeadroom(loadSnap(), tokens), { height: 80 }), /claude +usage unavailable/);
});

// BF-MX3WI4TYVTEF, AC6: a failing account read names its cause where no usable reading is left, never the generic wait.
test('HOME names a refused account read when no usable reading is left', () => {
  const tokens = tokensSnap();
  const claude = tokens.providers.find(p => p.name === 'claude-plan');
  Object.assign(claude, { windows: [], account_read: { error: 'login refused', attempted_at: NOW - 60_000 } });
  const codex = tokens.providers.find(p => p.name === 'codex');
  Object.assign(codex, { status: 'nodata', note: 'no Codex session this week', windows: [], account_read: { error: 'request timed out', attempted_at: NOW - 60_000 } });
  const out = home(withHeadroom(loadSnap(), tokens), { height: 80 });
  assert.match(out, /· claude +usage unavailable · account read refused · waiting for the status line/);
  assert.match(out, /· codex +usage unavailable · account read failing · waiting for a Codex session/);
  assert.doesNotMatch(out, /waiting for fresh limits/);
  // A reading beside the failing read is still drawn: TOKENS says the failure, HOME the reading.
  Object.assign(claude, { windows: [{ label: '7d', pct: 18, resets_at: NOW + 3 * 24 * HOUR }] });
  assert.match(home(withHeadroom(loadSnap(), tokens), { height: 80 }), /● claude +7d +██░{8} +18%/);
});

test('HOME draws a status-line reading of 0% as an empty bar with its reset, never as unavailable', () => {
  const tokens = tokensSnap();
  tokens.providers.find(p => p.name === 'claude-plan').windows = [{ label: '7d', pct: 0, resets_at: NOW + 6 * 24 * HOUR }];
  const out = home(withHeadroom(loadSnap(), tokens), { height: 80 });
  assert.match(out, /● claude +7d +░{10} +0% +resets \d+ \w+ · then stops/);
  assert.doesNotMatch(out, /claude +usage unavailable/);
});

test('HOME gives the transcript token count a row only when a budget gives it a percentage', () => {
  const tokens = tokensSnap();
  const use = { name: 'claude', title: 'Claude Code', status: 'ok', at_limit: { outcome: 'stops', text: 'then stops' }, windows: [{ label: '7d', used: 1234, pct: null, limit: null }] };
  tokens.providers = [tokens.providers[0], use];
  assert.doesNotMatch(home(withHeadroom(loadSnap(), tokens), { height: 80 }), /claude use/);
  use.windows = [{ label: '7d', used: 1234, pct: 12, limit: 10000 }];
  assert.match(home(withHeadroom(loadSnap(), tokens), { height: 80 }), /agent plans\n +● claude +5h[^\n]*\n[^\n]*7d[^\n]*\n +● claude use +7d +█░{9} +12%/);
});

test('HOME keeps a command provider with no percentage in its place, in words, without inventing a bar', () => {
  const tokens = tokensSnap();
  tokens.providers.push({ name: 'acme-llm', status: 'ok', summary: '$0.003 settled · 1 usage unknown', windows: [] },
    { name: 'local-gpu', status: 'ok', windows: [{ label: 'day', used: 1234, pct: null, limit: null }] });
  const out = home(withHeadroom(loadSnap(), tokens), { height: 90 });
  const other = out.slice(out.indexOf('  other'));
  assert.match(other, /^  other\n +✗ openrouter +unavailable · printed no JSON\n +· acme-llm +\$0.003 settled · 1 usage unknown\n +· local-gpu +usage recorded · no limit reported · TOKENS/, 'file order');
  assert.doesNotMatch(out, /(?:acme-llm|local-gpu) +\S* *[█░]/);
});

test('HOME HEADROOM shows the last hour of CPU and memory, the heavy slot and CPU by owner', () => {
  const out = home(withHeadroom(), { height: 80 });
  assert.match(out, /HEADROOM +machine · last 60 min/);
  assert.match(out, /● cpu +▁▂ ▄▅ +61% busy +load 6\.1 on 10 cores/, 'a bucket with no sample stays blank, never zero');
  assert.match(out, /● memory +▂▂▅█▂ +normal/);
  assert.match(out, /⠿ heavy slot npm test · side · 3m +next heavy job waits/);
  assert.match(out, /· by owner +programs 4\.2 cores · everything else 1\.9 +LOAD/);
  assert.doesNotMatch(out, /● machine|● budgets/, 'SYSTEMS leaves machine and budgets to HEADROOM once it has them');
  const noSlot = home(withHeadroom(loadSnap({ slot: null })), { height: 80 });
  assert.doesNotMatch(noSlot, /heavy slot/);
});

test('HOME reads the actions allowance as a warning, even when full, and a repository budget under actions', () => {
  const github = (t) => t.providers.find(p => p.name === 'github').windows;
  const snap = (pct, warn_only = true) => { const t = tokensSnap(); github(t).unshift({ label: 'allowance', pct, used: pct * 3, limit: 300, resets_at: Date.UTC(2026, 11, 1), warn_only }); return t; };
  const raw = (t) => { const f = withHeadroom(loadSnap(), t); return renderPreview(f.snapshot, '__home__', f.data, { now: NOW, width: 100, height: 80 }); };
  assert.match(plain(raw(snap(90))), /github allowance at 90%/);
  assert.match(plain(raw(snap(100))), /github allowance at 100%/);
  assert.notEqual(raw(snap(100)), raw(snap(100, false)), 'a full allowance is amber where a full window would be red');
  const repo = tokensSnap();
  github(repo).push({ label: 'repo budget', pct: 100, used: 50, limit: 50, resets_at: Date.UTC(2026, 11, 1), owner: 'repo-a', blocked: true, spend: 'repo-a $50 of $50', skus: {} });
  assert.match(plain(raw(repo)), /Actions budget spent · repo-a \$50 of \$50 · usage blocked/);
});

// BF-MX3WI4TYVTEF, AC5: fixed groups in a fixed order, shared columns, the detail last and cut first.
const grouped = () => {
  const t = tokensSnap();
  t.providers.splice(2, 0, { name: 'antigravity', title: 'Antigravity', status: 'ok', at_limit: { outcome: 'falls-back', text: 'then other models' },
    windows: [{ label: '5h', pct: 5, resets_at: NOW + 2 * HOUR }, { label: '7d', pct: 33, resets_at: NOW + 4 * 24 * HOUR }] },
  { name: 'router', title: 'Router paid budget', status: 'ok', at_limit: { outcome: 'falls-back', text: 'then subscriptions' },
    windows: [{ label: 'day', pct: 80, spend: '$19.96 of $25', warn_only: true }, { label: 'total', pct: 27, spend: '$19.96 of $75' }] });
  return t;
};
const limitsOf = out => out.slice(out.indexOf('LIMITS'));

test('HOME LIMITS groups the limits in a fixed order, each a line in shared columns', () => {
  const limits = limitsOf(home(withHeadroom(loadSnap(), grouped()), { height: 80 }));
  assert.match(limits, /^LIMITS *\n/, 'no tightest-first text');
  assert.doesNotMatch(limits, /tightest/);
  const order = ['\n  agent plans\n', '● claude ', '● codex ', '● antigravity ', '\n  paid\n', '● router ', '\n  ci\n', '● actions ', '● gh api ', '\n  other\n', '✗ openrouter '].map(t => limits.indexOf(t));
  assert.ok(order.every(i => i >= 0), limits);
  assert.deepEqual([...order].sort((a, b) => a - b), order, `fixed order, not tightest first: ${limits}`);
  // Glyph, name 12 wide, label, ten cells, percentage, then spend · reset · what happens at 100%; further windows continue.
  assert.match(limits, /\n  ● claude {7}5h {4}█{3}░{7}  31%  resets \d\d:\d\d · then stops\n {17}7d {4}█{6}░{4}  62%  resets \w+\n/);
  assert.match(limits, /\n  ● codex {8}5h {4}█{7}░{3}  73%  resets \d\d:\d\d · then credits · 412 left\n/);
  assert.match(limits, /\n  ● antigravity  5h {4}█░{9}   5%  resets \d\d:\d\d · then other models\n {17}7d {4}█{3}░{7}  33%  resets \w+\n/);
  assert.match(limits, /\n  ● router {7}day {3}█{8}░{2}  80%  \$19\.96 of \$25 · then subscriptions\n {17}total █{3}░{7}  27%  \$19\.96 of \$75\n/);
  // Actions: mo, its spend and reset; its owner and runner split stay in TOKENS.
  assert.match(limits, /\n  ● actions {6}mo {4}█{7}░{3}  71%  \$71 of \$100 · resets 1 Dec\n/);
  assert.doesNotMatch(limits, /acme|macOS|Linux/);
  // gh api: one hourly bar, the fuller of core and graphql.
  assert.match(limits, /\n  ● gh api {7}hr {4}█░{9}  11%  resets hourly\n/);
  assert.doesNotMatch(limits, /core \d+%|graphql \d+%/);
  const spent = limitsOf(home(withHeadroom(loadSnap(), tokensSnap({ actionsPct: 1003, blocked: true, spend: '$1003 of $100' })), { height: 80 }));
  assert.match(spent, /● actions {6}mo {4}█{10} 1003%  \$1003 of \$100 · resets 1 Dec · usage blocked/);
  // An allowance with a percentage is its own CI line.
  const allowance = tokensSnap();
  allowance.providers.find(p => p.name === 'github').windows.push({ label: 'allowance', pct: 40, used: 120, limit: 300, warn_only: true, spend: '$120 of $300', resets_at: Date.UTC(2026, 11, 1) });
  assert.match(limitsOf(home(withHeadroom(loadSnap(), allowance), { height: 80 })), /\n  ● allowance {4}mo {4}█{4}░{6}  40%  \$120 of \$300 · resets 1 Dec\n/);
});

test('HOME LIMITS prints no sub-heading for a group with no row, and an unavailable provider keeps its place in words', () => {
  const t = grouped();
  t.providers = t.providers.filter(p => p.name !== 'router' && p.name !== 'openrouter');
  t.providers.find(p => p.name === 'antigravity').status = 'unavailable';
  Object.assign(t.providers.find(p => p.name === 'antigravity'), { note: 'agy not found', windows: [] });
  const limits = limitsOf(home(withHeadroom(loadSnap(), t), { height: 80 }));
  assert.doesNotMatch(limits, /\n  paid\n|\n  other\n/);
  assert.match(limits, /● codex[^\n]*\n  ✗ antigravity  unavailable · agy not found\n  ci\n/);
});

test('HOME LIMITS at 60 columns cuts the detail from the right and never the bar or the percentage', () => {
  const out = home(withHeadroom(loadSnap(), grouped()), { width: 60, height: 80 });
  const limits = limitsOf(out).split('\n');
  for (const line of out.split('\n')) assert.ok(textCols(line) <= 60, line);
  assert.ok(limits.some(l => /^  ● antigravity  5h {4}█░{9}   5%  resets \d\d:\d\d · then…$/.test(l)), limits.join('\n'));
  assert.ok(limits.some(l => /^  ● router {7}day {3}█{8}░{2}  80%  \$19\.96 of \$25 · th.*…$/.test(l)), limits.join('\n'));
  for (const l of limits.filter(l => /[█░]/.test(l))) assert.match(l, /[█░]{10} +\d+%/, l);
});

test('HOME moves limits and machine pressure into NEEDS YOU, Actions once, urgent only when work would stop', () => {
  let out = home(withHeadroom(loadSnap({ verdict: { level: 'warn', resource: 'memory' } }), tokensSnap({ codex: 96, blocked: true, actionsPct: 1003, spend: '$1003 of $100' })), { height: 80 });
  assert.match(out, /⚠ codex 5h at 96% · resets \d\d:\d\d, then credits +TOKENS/);
  // An Antigravity window at the threshold falls back to the other models: a warning, never urgent.
  const quota = tokensSnap();
  quota.providers.push({ name: 'antigravity', title: 'Antigravity', status: 'ok', at_limit: { outcome: 'falls-back', text: 'then other models' },
    windows: [{ label: '5h', pct: 12, resets_at: NOW + HOUR }, { label: '7d', pct: 97, resets_at: NOW + 2 * 24 * HOUR }] });
  const needs = home(withHeadroom(loadSnap(), quota), { height: 80 });
  assert.match(needs, /⚠ antigravity 7d at 97% · resets \w+, then other models +TOKENS/);
  assert.doesNotMatch(needs, /▶ ⚠ antigravity/, 'not urgent');
  assert.doesNotMatch(needs, /antigravity 5h at/);
  assert.equal((out.match(/Actions/g) ?? []).length, 1, 'a spent budget is one item, not a window and a bill');
  assert.match(out, /⚠ Actions budget spent · \$1003 of \$100 · usage blocked +TOKENS/);
  assert.match(out, /⚠ memory high · hold heavy dispatches +LOAD/);
  const urgent = withHeadroom(loadSnap({ verdict: { level: 'critical', resource: 'memory' } }), tokensSnap());
  urgent.data.unblock = ''; urgent.data.stranded = '0'; urgent.data.live.agents.forEach(a => { a.status = 'working'; });
  urgent.snapshot = aggregate({ project: '/p', agents: { capturedAt: NOW, available: true, data: urgent.data.live } }, { now: NOW });
  out = home(urgent, { height: 80 });
  assert.match(out, /NEEDS YOU[^\n]*\n ?▶ ⚠ memory critical · hold heavy dispatches +LOAD/);
  out = home(withHeadroom(loadSnap(), tokensSnap({ actionsPct: 85 })), { height: 80 });
  assert.match(out, /⚠ Actions at 85% of budget · resets 1 Dec +TOKENS/);
  const spent = withHeadroom(loadSnap(), tokensSnap({ blocked: true, actionsPct: 1003, spend: '$1003 of $100' }));
  spent.data.unblock = ''; spent.data.stranded = '0'; spent.data.live.agents.forEach(a => { a.status = 'working'; });
  spent.snapshot = aggregate({ project: '/p', agents: { capturedAt: NOW, available: true, data: spent.data.live } }, { now: NOW });
  out = home(spent, { height: 80 });
  assert.match(out, /NEEDS YOU[^\n]*\n ?▶ ⚠ Actions budget spent/, 'CI cannot run: urgent');
});

test('HOME headroom snapshots older than a minute are stale and say so; missing ones read as reading', () => {
  let out = home(withHeadroom(loadSnap({ at: NOW - 61_000 }), tokensSnap({})), { height: 80 });
  assert.match(out, /○ machine +stale · LOAD has not rebuilt for a minute/);
  assert.match(out, /● machine +normal memory/, 'SYSTEMS keeps machine while HEADROOM cannot show it');
  const stale = tokensSnap(); stale.at = NOW - 61_000;
  out = home(withHeadroom(loadSnap({ verdict: { level: 'critical', resource: 'memory' } }), stale), { height: 80 });
  assert.match(out, /○ stale · TOKENS has not rebuilt for a minute/);
  assert.doesNotMatch(home(withHeadroom(loadSnap({ at: NOW - 61_000, verdict: { level: 'critical', resource: 'memory' } })), { height: 80 }), /memory critical/,
    'a stale verdict never reaches NEEDS YOU');
  out = home(base(), { height: 80 });
  assert.match(out, /HEADROOM[\s\S]*⠿ machine +reading[\s\S]*LIMITS[\s\S]*⠿ reading/);
});

test('HOME headroom shrinks to one line each, tightest first, and goes before SYSTEMS', () => {
  const f = withHeadroom(loadSnap(), tokensSnap({ codex: 96 }));
  const short = home(f, { width: 70, height: 20 });
  assert.match(short, /HEADROOM +cpu 61% · mem normal · ⠿ slot/);
  assert.match(short, /LIMITS +codex 96% · actions 71% · claude 62% · gh api 11%/);
  const quota = withHeadroom(loadSnap(), grouped());
  assert.match(home(quota, { width: 100, height: 20 }), /LIMITS +router 80% · codex 73% · actions 71% · claude 62% · antigravity 33% · gh api 11%/, 'tightest first, antigravity whole');
  for (const height of [14, 10]) {
    const out = home(f, { width: 70, height });
    assert.ok(out.trimEnd().split('\n').length <= height);
    if (/SYSTEMS/.test(out) === false) assert.doesNotMatch(out, /HEADROOM/, 'HEADROOM goes before SYSTEMS');
  }
  for (const width of [30, 50, 96]) for (const line of home(f, { width, height: 80 }).split('\n')) assert.ok(textCols(line) <= width, line);
});

test('HOME headroom text from snapshots cannot inject controls', () => {
  const t = tokensSnap(); t.providers[3].note = 'bad\x1b]0;x\x07\x1b[2J'; t.providers[1].windows[0].label = '5h\x1b[2J';
  const out = renderPreview(withHeadroom(loadSnap({ slot: { command: 'rm\x1b[2J', priority: 'x\x07' } }), t).snapshot, '__home__',
    withHeadroom(loadSnap({ slot: { command: 'rm\x1b[2J', priority: 'x\x07' } }), t).data, { now: NOW, width: 100, height: 80 });
  assert.doesNotMatch(out, /\x1b\]|\x1b\[2J|\x07/);
});

test('HOME colours a full Codex window amber while credits keep work running, as TOKENS judges it', () => {
  const coloured = renderPreview(withHeadroom(loadSnap(), tokensSnap({ codex: 99 })).snapshot, '__home__',
    withHeadroom(loadSnap(), tokensSnap({ codex: 99 })).data, { now: NOW, width: 100, height: 80 });
  if (coloured === plain(coloured)) return;   // colour off: the glyph and words carry it
  const warn = '\x1b[38;2;224;175;104m', fail = '\x1b[38;2;255;158;100m';
  const line = coloured.split('\n').find(l => plain(l).includes('codex 5h at 99%'));
  assert.ok(line.includes(warn) && !line.includes(fail), line);
});

// ── AGENTS by worktree, last-known data through a slow refresh, and the collection's duration ──

function sessions(over = {}) {
  const live = { holds: [], worktrees: [
      { path: '/p/wt/program', tasks: ['T-DONE'] }, { path: '/p/wt/router', tasks: [] }, { path: '/p/wt/home', tasks: ['EN-1'] }],
    agents: [
      { key: 'claude:1', tool: 'claude', pid: 1, status: 'idle', cwd: '/p/wt/program', session: 'a', processStarted: 1 },
      { key: 'claude:2', tool: 'claude', pid: 2, status: 'done', cwd: '/p/wt/router/sub', session: 'b', processStarted: 1 },
      { key: 'claude:3', tool: 'claude', pid: 3, status: 'idle', cwd: '/p/wt/router', session: 'c', processStarted: 1 },
      { key: 'claude:4', tool: 'claude', pid: 4, status: 'idle', cwd: '/p/wt/program', session: 'd', processStarted: 1 },
      { key: 'codex:5', tool: 'codex', pid: 5, status: 'working', cwd: '/p/wt/home', session: 'e', processStarted: 1 },
      { key: 'claude:6', tool: 'claude', pid: 6, status: 'working', cwd: '/p/wt/home', session: 'f', processStarted: 1 },
      { key: 'claude:7', tool: 'claude', pid: 7, status: '', cwd: '/elsewhere/scratch', session: 'g', processStarted: 1 },
      { key: 'claude:8', tool: 'claude', pid: 8, status: 'working', cwd: '/p/wt/home', session: 'h', processStarted: 1, parent: 6 }] };
  const ledger = { rows: [{ id: 'EN-1', title: 'Lay out HOME' }], blockers: [], unblockers: [] };
  return { live, ledger, ...over };
}

test('agentGroups: one entry per worktree, its most urgent state, its task, and a task the ledger no longer holds', () => {
  const { live, ledger } = sessions();
  const groups = agentGroups(live, ledger.rows);
  assert.deepEqual(groups.map(g => [g.name, g.state, g.sessions, g.tools, g.task]), [
    ['home', 'working', 2, { codex: 1, claude: 1 }, { id: 'EN-1', text: 'Lay out HOME' }],
    ['program', 'idle', 2, { claude: 2 }, { id: 'T-DONE', text: 'not open' }],
    ['router', 'idle', 2, { claude: 2 }, { id: '', text: 'no task linked' }],
    ['scratch', 'unknown', 1, { claude: 1 }, { id: '', text: 'no task linked' }],
  ], 'done reads as idle; a child session is not counted; a folder outside every worktree is named by its folder');
  assert.deepEqual(agentGroups(live, null).find(g => g.name === 'program').task, { id: 'T-DONE', text: '' }, 'no ledger, no claim that it closed');
  live.agents[0].status = 'waiting';
  assert.equal(agentGroups(live, ledger.rows)[0].name, 'program', 'a waiting worktree sorts first');
});

test('HOME AGENTS reads as a table: state glyph, worktree, who and how, task; idle never shows a spinner', () => {
  const f = base(); Object.assign(f.data, sessions());
  const source = data => ({ capturedAt: NOW, available: true, data });
  f.snapshot = aggregate({ project: '/p', agents: source(f.data.live), ledger: source(f.data.ledger), terminals: source([]) }, { now: NOW });
  const out = home(f, { width: 100, height: 80 });
  assert.match(out, /AGENTS +7 sessions · 0 waiting/);
  assert.match(out, /\n +⠿ home +1 codex 1 claude · working +EN-1 · Lay out HOME\n/);
  assert.match(out, /\n +○ program +2 claude · idle +T-DONE · not open\n/);
  assert.match(out, /\n +○ router +2 claude · idle +no task linked\n/);
  assert.match(out, /\n +· scratch +1 claude · state unknown +no task linked\n/);
  assert.doesNotMatch(out, /⠿ (program|router)/);
  for (const width of [40, 60]) for (const line of home(f, { width, height: 80 }).split('\n')) assert.ok(textCols(line) <= width, line);
});

test('HOME keeps last-known agents and backlog, dimmed and aged, while a slow refresh is under five minutes old', () => {
  const f = base();
  const at = ago => ({ capturedAt: NOW - ago, available: true });
  const snap = ago => aggregate({ project: '/p', agents: { ...at(ago), data: f.data.live }, ledger: { ...at(ago), data: f.data.ledger },
    terminals: { ...at(ago), data: [] }, queue: { ...at(ago), data: 'ready clear' } }, { now: NOW });
  f.snapshot = snap(31_000);
  let out = home(f, { height: 80 });
  assert.match(out, /AGENTS +was 2 sessions · 1 waiting · 31s ago\n +✋ mq/);
  assert.match(out, /BACKLOG +was 57 tasks · 31s ago\n +✗ blocked/);
  assert.match(out, /▸ 1 task for you +BACKLOG/, 'the for-you count survives a slow refresh');
  assert.doesNotMatch(out, /Codex · NF-2 waiting on you/, 'a waiting session, which Enter acts on, keeps the strict 30-second rule');
  const coloured = renderPreview(f.snapshot, '__home__', f.data, { now: NOW, width: 100, height: 80 });
  const row = coloured.split('\n').find(l => plain(l).includes('EN-1 · Lay out HOME'));
  assert.ok(!row.includes('\x1b[38;2;125;207;255m'), 'last-known task ids are dim, not accent');
  f.snapshot = snap(301_000);
  out = home(f, { height: 80 });
  assert.match(out, /AGENTS\n +○ stale · last read 5m ago/, 'past five minutes they go, and say so');
  assert.match(out, /BACKLOG\n +○ stale · was/);
});

test('HOME says how long the last local collection took when it explains a stale or slow snapshot', () => {
  const f = base();
  const snap = (ago, took) => aggregate({ project: '/p', collectedAt: NOW - ago + took, agents: { capturedAt: NOW - ago, available: true, data: f.data.live },
    ledger: { capturedAt: NOW - ago, available: true, data: f.data.ledger } }, { now: NOW });
  const header = s => home({ ...f, snapshot: s }).split('\n')[0];
  assert.deepEqual(snap(31_000, 22_000).collection, { startedAt: NOW - 31_000, finishedAt: NOW - 9_000 });
  assert.match(header(snap(31_000, 22_000)), /○ stale 31s · collection 22s · \d\d:\d\d$/);
  assert.match(header(snap(4_000, 18_000)), /● live · collection 18s · /, 'slower than half the window: about to go stale');
  assert.doesNotMatch(header(snap(4_000, 6_000)), /collection/, 'a quick collection is not news');
  assert.equal(aggregate({ agents: { capturedAt: NOW, available: true, data: {} } }, { now: NOW }).collection, undefined, 'older caches have no span');
});

test('the local collection records when it finished, beside when it started', t => {
  const dir = mkdtempSync(join(tmpdir(), 'ops-local-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'backlog')); mkdirSync(join(dir, 'tabs.d'));
  writeFileSync(join(dir, 'backlog', 'live.json'), JSON.stringify({ agents: [], worktrees: [], holds: [], processes: [] }));
  forYouMain(['local', dir, String(NOW - 20_000), join(dir, 'tabs.d'), 'fixture'], { now: NOW });
  const sources = JSON.parse(readFileSync(join(dir, 'sources.json'), 'utf8'));
  assert.deepEqual([sources.agents.capturedAt, sources.collectedAt], [NOW - 20_000, NOW]);
});

test('HOME surfaces maintain, health, conditional lander/router, freezes, and headless runs in SYSTEMS, AGENTS, and NEEDS YOU', () => {
  const f = base();
  f.data.systems = {
    version: 1,
    capturedAt: NOW,
    maintain: { optedIn: true, enrolled: true, cadence: 'quarter-hourly', refusal: null, error: null },
    health: {
      present: true, status: 'ok', date: '2026-10-30', stale: false,
      telemetryPct: 100, duplicates: 0, escalations: 0, quarantined: 0, tripwires: 0, longBlocks: 0, socratesRatio: 1,
      warnings: [], unavailable: null,
    },
    lander: null,
    router: null,
    freezes: { active: 0, longBlocks: [], errors: [] },
    headless: {
      running: [{ id: 'run-ag', task: 'T-HEADLESS1', provider: 'antigravity', started: '2026-10-30T11:55:00Z', worktree: '/p/wt/ag-run' }],
      silent: [],
      crashed: [],
    },
  };
  const okFacts = Object.fromEntries(systemFacts(f.snapshot, f.data, NOW));
  assert.deepEqual(okFacts.maintain, ['ok', 'on · quarter-hourly']);
  assert.deepEqual(okFacts.health, ['ok', 'ok · telemetry 100% · 0 esc/7d · 0 quar · 2026-10-30']);
  assert.equal(okFacts.lander, undefined);
  assert.equal(okFacts.router, undefined);
  assert.deepEqual(systemNeeds(f.data), []);
  const okOut = home(f, { height: 50 });
  assert.match(okOut, /● maintain +on · quarter-hourly/);
  assert.match(okOut, /● health +ok · telemetry 100% · 0 esc\/7d · 0 quar · 2026-10-30/);
  assert.match(okOut, /AGENTS +3 sessions · 1 waiting/);
  assert.match(okOut, /⠿ ag-run +antigravity · headless +T-HEADLESS1/);

  // Operator-input alerts & conditional lander/router
  f.data.systems = {
    version: 1,
    capturedAt: NOW,
    maintain: { optedIn: true, enrolled: true, cadence: 'quarter-hourly', refusal: { result: 'not pulled: local changes', since: '2026-10-28T00:00:00Z', ageHours: 60, longBlock: true }, error: null },
    health: {
      present: true, status: 'warn', date: '2026-10-27', stale: true,
      telemetryPct: 88, duplicates: 1, escalations: 2, quarantined: 1, tripwires: 2, longBlocks: 1, socratesRatio: 0.5,
      warnings: ['telemetry 88% (<95%)', '1 quarantined'], unavailable: null,
    },
    lander: { state: 'stopped', since: '2026-10-30T10:00:00Z', stopRequested: false, detail: null, held: { batch: 'b-123', reason: 'ci-red', waiting: 2, heldAt: null }, pause: null },
    router: { state: 'expired', expiresAt: '2026-10-29T00:00:00Z', daysLeft: 0, detail: null },
    freezes: { active: 1, longBlocks: [{ id: 'fz-1', scope: 'pull', reason: 'stuck', ageHours: 30 }], errors: [] },
    headless: {
      running: [],
      silent: [{ id: 'run-s', task: 'T-SILENT', provider: 'mirror', silentMinutes: 25 }],
      crashed: [{ id: 'run-c', task: 'T-CRASH', provider: 'codex' }],
    },
  };
  const warnFacts = Object.fromEntries(systemFacts(f.snapshot, f.data, NOW));
  assert.deepEqual(warnFacts.maintain, ['failed', 'refused · not pulled: local changes']);
  assert.deepEqual(warnFacts.health, ['stale', 'warn · telemetry 88% (1 dup) · 2 esc/7d · 1 quar · 2026-10-27 (stale)']);
  assert.deepEqual(warnFacts.lander, ['failed', 'held · b-123 (ci-red)']);
  assert.deepEqual(warnFacts.router, ['failed', 'expired · orbit router activate']);

  const needs = systemNeeds(f.data);
  assert.ok(needs.some(n => n.urgent && n.text.includes('lander · batch b-123 held (ci-red)') && n.view === 'orbit land unhold'));
  assert.ok(needs.some(n => n.urgent && n.text.includes('lander · stopped') && n.view === 'orbit land start'));
  assert.ok(needs.some(n => n.urgent && n.text.includes('freeze · 1 freeze long-blocked (>24h)') && n.view === 'orbit freeze list'));
  assert.ok(needs.some(n => n.urgent && n.text.includes('maintain · long block (60h): not pulled: local changes') && n.view === 'PULL'));
  assert.ok(needs.some(n => n.urgent && n.text.includes('router · activation expired') && n.view === 'orbit router activate'));
  assert.ok(needs.some(n => !n.urgent && n.text.includes('health · telemetry 88% (<95%) · 1 quarantined') && n.view === 'orbit status'));
  assert.ok(needs.some(n => n.urgent && n.text.includes('dispatch · T-SILENT silent 25m (mirror)') && n.view === 'orbit dispatch status'));
  assert.ok(needs.some(n => n.urgent && n.text.includes('dispatch · T-CRASH crashed (codex)') && n.view === 'orbit dispatch status'));

  for (const width of [40, 60, 100]) {
    const out = home(f, { width, height: 60 });
    for (const line of out.trimEnd().split('\n')) assert.ok(textCols(line) <= width, line);
  }
});

// ── BF-MX5UB2ZXDR6G: HOME's shrink order, compact HEADROOM and LIMITS, NEEDS YOU's view hint ──

const fullHeadroom = out => /HEADROOM +machine · last 60 min/.test(out);
const fullSystems = out => /^ {2}[●○✗⠿·] (keep awake|merge q) /m.test(out);
const groupedLimits = out => /\n  agent plans\n/.test(out);
test('R2: HOME compacts SYSTEMS before HEADROOM, and keeps the grouped LIMITS bars while HEADROOM is one line', () => {
  const f = withHeadroom(loadSnap(), grouped());
  let intermediate = null;
  for (let height = 12; height <= 70; height++) {
    const out = home(f, { width: 100, height });
    if (fullSystems(out)) assert.ok(fullHeadroom(out), `height ${height}: SYSTEMS full while HEADROOM shrank\n${out}`);
    if (!fullHeadroom(out) && groupedLimits(out) && /^ {2}HEADROOM +cpu 61%/m.test(out)) intermediate ??= height;
  }
  assert.ok(intermediate, 'some height shows a one-line HEADROOM above the grouped LIMITS bars');
  const out = home(f, { width: 100, height: intermediate });
  assert.match(out, /^SYSTEMS +[●○✗⠿·] \d/m, 'SYSTEMS is already its one-line tally');
  assert.match(out, /\n  paid\n  ● router +day/, 'the grouped bars stay whole');
});

test('R2: compact HEADROOM and LIMITS sit in a left label column, with no chasm on a wide pane', () => {
  const f = withHeadroom(loadSnap(), tokensSnap({ codex: 96 }));
  const out = home(f, { width: 160, height: 20 });
  const headroom = out.split('\n').find(l => /HEADROOM +cpu/.test(l)), limits = out.split('\n').find(l => /LIMITS +codex/.test(l));
  assert.equal(headroom, '  HEADROOM   cpu 61% · mem normal · ⠿ slot');
  assert.equal(limits, '  LIMITS     codex 96% · actions 71% · claude 62% · gh api 11%');
});

test('R3: an overlong NEEDS YOU item clips its text with … and keeps its view hint', () => {
  const f = base();
  f.data.stranded = '0';
  f.data.worktreeDecisions = '3';
  const long = 'a'.repeat(200);
  f.snapshot.items.push({ id: 'mq', kind: 'merge-queue', level: 'blocked', summary: long, title: long });
  for (const width of [60, 100]) {
    const out = home(f, { width, height: 40 });
    const lines = out.split('\n').filter(l => /aaaa/.test(l));
    assert.ok(lines.length, out);
    for (const line of lines) {
      assert.match(line, /a…\s+↓ FOR YOU\s*$/, `width ${width}: ${line}`);
      assert.ok(textCols(line) <= width, line);
    }
    const decisions = out.split('\n').find(l => /worktrees need a decision/.test(l));
    assert.match(decisions, /WORKTREES$/, 'a line that fits keeps its text whole');
  }
});
