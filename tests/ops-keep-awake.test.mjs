import './helpers/ansi-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { row, pane, summary } from '../ops/keep_awake_view.mjs';
import { aggregate, collectKeepAwake, publish, renderPreview } from '../ops/for_you.mjs';
import { groupRows, parseRows, reloadTarget, rowId } from '../ops/menu_sections.mjs';
import { termForAction, helpPreview } from '../ops/help_view.mjs';
import { textCols } from '../ops/markdown_view.mjs';
import { openIn } from '../ops/clean_view.mjs';
import { fixture, until } from './helpers/keep-awake-fixture.mjs';
import { onTty, plain } from './helpers/ops-menu-pty.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, ''), OPS = join(ROOT, 'ops');
const NO_ZSH = spawnSync('zsh', ['--version']).status !== 0;
const NO_PTY = NO_ZSH || spawnSync('fzf', ['--version']).status !== 0 || spawnSync('python3', ['-c', 'import pty']).status !== 0;
const NOW = Date.now(), q = s => `'${s.replaceAll("'", "'\\''")}'`;
const digest = dir => {
  const hash = createHash('sha256');
  const walk = path => { for (const e of readdirSync(path, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name))) {
    hash.update(e.name); const file = join(path, e.name); if (e.isDirectory()) walk(file); else hash.update(readFileSync(file));
  } }; walk(dir); return hash.digest('hex');
};
for (const state of ['Off', 'Starting', 'On', 'Stopping', 'Failed', 'Unknown', 'Unsupported']) {
  test(`pure ${state} row, HOME and preview remain readable at narrow widths`, () => {
    const value = { state, observedAt: NOW, detail: 'Fixture observation.' };
    for (const width of [30, 40, 60, 80]) {
      assert.match(plain(row(value, { now: NOW, width })), new RegExp(`KEEP AWAKE · ${state}`));
      const out = plain(pane(value, { now: NOW, width }));
      for (const line of out.split('\n')) assert.ok(textCols(line) <= width, line);
      const flattened = out.replace(/\s+/g, ' ');
      assert.match(flattened, /Screen sleep is allowed/); assert.match(flattened, /Uses more power/);
      assert.match(flattened, /until Off or restart/); assert.match(flattened, /only Orbit/);
      const home = plain(renderPreview(aggregate({}, { now: NOW }), '__home__', { keepAwake: value }, { now: NOW, width, height: 24 }));
      assert.match(home, new RegExp(`keep awake +${state}`));
      if (width >= 40) assert.match(home, /· Orbit assertion/);
      for (const line of home.split('\n')) assert.ok(textCols(line) <= width);
    }
  });
}
test('missing, future and stale observations never show saved On', () => {
  for (const value of [null, { state: 'On' }, { state: 'On', observedAt: NOW - 30001 }, { state: 'On', observedAt: NOW + 1 }]) {
    assert.equal(summary(value, NOW), 'Unknown · Orbit assertion');
    assert.match(plain(pane(value, { now: NOW })), /unavailable or stale/);
  }
});

test('an On row and pane say since when', () => {
  const day = 86_400_000;
  for (const [age, label, words] of [
    [0, '0m', '0 minutes'], [60_000, '1m', '1 minute'], [59 * 60_000, '59m', '59 minutes'],
    [3_600_000, '1h', '1 hour'], [day, '24h', '24 hours'], [day + 1, '24h', '24 hours'],
    [2 * day - 1, '47h', '47 hours'], [2 * day, '2d', '2 days'], [24 * day, '24d', '24 days'],
  ]) {
    const startedAt = NOW - age, value = { state: 'On', observedAt: NOW, startedAt };
    const labelText = `KEEP AWAKE · On · ${label}`;
    assert.equal(plain(row(value, { now: NOW })), labelText);
    const styledState = age > day ? 'Unknown' : 'On';
    const styledRow = row({ state: styledState, observedAt: NOW }, { now: NOW });
    assert.equal(row(value, { now: NOW }), styledRow.replace(`KEEP AWAKE · ${styledState}`, labelText));
    assert.match(plain(pane(value, { now: NOW, width: 120 })),
      new RegExp(`On since ${new Date(startedAt).toISOString().replaceAll('.', '\\.')} \\(${words}\\)`));
    for (const width of [30, 40, 60, 80]) {
      for (const line of plain(pane(value, { now: NOW, width })).split('\n')) assert.ok(textCols(line) <= width, line);
    }
  }
  for (const startedAt of [undefined, null, NaN, 'yesterday', 0, NOW + 1]) {
    const value = { state: 'On', observedAt: NOW, startedAt };
    assert.equal(plain(row(value, { now: NOW })), 'KEEP AWAKE · On');
    assert.doesNotMatch(plain(pane(value, { now: NOW })), /On since/);
  }
  for (const state of ['Off', 'Starting', 'Stopping', 'Failed', 'Unknown', 'Unsupported']) {
    const value = { state, observedAt: NOW, startedAt: NOW - 24 * day };
    assert.equal(plain(row(value, { now: NOW })), `KEEP AWAKE · ${state}`);
    assert.doesNotMatch(plain(pane(value, { now: NOW })), /On since/);
  }
});

function menuFixture(t) {
  const f = fixture(t), cache = join(f.root, 'cache'), stage = join(cache, '.local-fixture'), bin = join(f.root, 'bin');
  mkdirSync(cache); mkdirSync(stage); mkdirSync(bin);
  writeFileSync(join(cache, 'project'), 'fixture'); writeFileSync(join(cache, 'base'), 'main');
  // Inject only OS boundaries into the actual entry points. All view, collection,
  // control, supervisor, socket, publication and shell code remain production code.
  const node = join(bin, 'node');
  writeFileSync(node, `#!/bin/sh
case "$1" in
  */keep_awake.mjs) shift; exec ${q(process.execPath)} ${q(f.runner)} "$@" ;;
  */keep_awake_view.mjs) exec ${q(process.execPath)} ${q(f.runner)} pane ;;
  */for_you.mjs) if [ "$2" = local ]; then shift; exec ${q(process.execPath)} ${q(f.runner)} "$@"; fi ;;
esac
exec ${q(process.execPath)} "$@"
`); chmodSync(node, 0o755);
  const env = { ...f.env, PATH: `${bin}:${f.env.PATH}`, OPS_DIR: OPS, ORBIT_MAIN: f.repo, ORBIT_BASE: 'main', CACHE: cache, STAGE: stage,
    NO_COLOR: '1', FZF_PREVIEW_COLUMNS: '60', FZF_PREVIEW_LINES: '24' };
  const shell = script => {
    const r = spawnExited('zsh', ['-f', '-c', `source "$OPS_DIR/ops_menu.zsh"
_ops_list_width() { print 60; }; _ops_list_height() { print 30; }
_backlog_pane() { mkdir -p "$1/backlog"; print '{"agents":[],"processes":[],"worktrees":[]}' > "$1/backlog/live.json"; print '{"rows":[]}' > "$1/backlog/ledger.json"; }
_ops_preview() { if [[ $1 == __memory__ ]]; then print '0 20 0' > "$2/memory.count"; fi; }
_ghostty_tabs() { :; }
${script}`], { cwd: f.repo, env, encoding: 'utf8', timeout: 15000 });
    assert.equal(r.status, 0, r.stderr); return r.stdout;
  };
  const refresh = () => shell('STAGE=$(mktemp -d "$CACHE/.local-XXXXXX"); _ops_local_collect "$STAGE" "$(_ops_now)" && _ops_local_publish "$CACHE" "$STAGE"');
  const view = (command, id) => {
    const r = spawnExited('sh', [join(OPS, 'ops_view.sh'), command, cache, id], { cwd: f.repo, env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr); return plain(r.stdout);
  };
  return { ...f, cache, stage, env, shell, refresh, view };
}

test('read-only render before startup, local collection and publication leave project digests unchanged', async t => {
  const f = menuFixture(t), before = digest(f.repo);
  assert.match(f.view('pane', '__keep_awake__'), /KEEP AWAKE · Unknown/);
  await collectKeepAwake(f.stage, { system: f.system });
  const { main } = await import('../ops/for_you.mjs'); main(['publish-local', f.cache, f.stage]);
  publish(f.cache, aggregate({}, { now: Date.now() }));
  assert.match(f.view('pane', '__home__'), /keep awake +Off · Orbit/);
  assert.match(f.view('pane', '__keep_awake__'), /KEEP AWAKE · Off/);
  assert.equal(digest(f.repo), before);
});

test('real zsh local refresh sees independent callers and early exit without cursor movement', { skip: NO_ZSH }, async t => {
  const f = menuFixture(t), before = digest(f.repo);
  f.refresh(); const initial = parseRows(readFileSync(join(f.cache, 'menu.on'), 'utf8'));
  assert.equal(rowId(initial.find(r => !rowId(r).startsWith('__sep_'))), '__home__');
  assert.match(f.view('pane', '__home__'), /keep awake +Off · Orbit/);
  assert.equal((await f.call('on', f.other)).state, 'On');
  f.refresh(); const onRows = parseRows(readFileSync(join(f.cache, 'menu.on'), 'utf8'));
  assert.match(f.view('pane', '__home__'), /keep awake +On · Orbit/);
  assert.match(onRows.join('\n'), /KEEP AWAKE · On/);
  assert.equal(reloadTarget(initial, onRows, '__keep_awake__'), '');
  assert.equal(reloadTarget(initial, onRows, '__home__'), '');
  const tick = f.view('tick', '__keep_awake__'); assert.doesNotMatch(tick, /pos\(|change-prompt/);
  assert.equal((await f.call('off')).state, 'Off');
  f.refresh(); assert.match(f.view('pane', '__home__'), /keep awake +Off · Orbit/);
  assert.match(f.shell('_ops_keep_awake on'), /On:/);
  writeFileSync(join(f.home, 'exit-child'), 'exit');
  await until(() => f.record().state === 'Failed', 'helper exit');
  f.refresh(); assert.match(f.view('pane', '__home__'), /keep awake +Failed · Orbit/);
  assert.match(f.shell('_ops_keep_awake off'), /Off:/);
  assert.equal(digest(f.repo), before);
});

test('real zsh startup and unsupported refresh preserve HOME and readable control', { skip: NO_ZSH }, t => {
  const f = menuFixture(t); f.flags({ platform: 'linux', inspectError: true, bootError: true });
  f.shell('_ops_menu_state "$CACHE"');
  assert.match(f.view('pane', '__keep_awake__'), /Unknown/);
  f.refresh();
  assert.match(f.view('pane', '__home__'), /keep awake +Unsupported/);
  assert.match(f.view('pane', '__keep_awake__'), /macOS only/);
  assert.ok(!f.record());
});

test('source wiring reuses local collector and publication; preview and teardown never own the helper', () => {
  const menu = readFileSync(join(OPS, 'ops_menu.zsh'), 'utf8');
  const renderer = readFileSync(join(OPS, 'for_you.mjs'), 'utf8');
  const shell = readFileSync(join(OPS, 'ops_view.sh'), 'utf8');
  assert.match(menu, /__keep_awake__\) _ops_keep_awake/);
  assert.match(menu, /pane.size load.row keep-awake.row/);
  assert.match(menu, /--track --id-nth=1/);
  assert.doesNotMatch(menu.split('_ops_cache_stop() {')[1].split('\n}\n')[0], /keep.awake|caffeinate/);
  assert.match(renderer, /process.argv\[2\] === 'local'\) await collectKeepAwake/);
  assert.match(renderer, /json\(join\(cache, 'local', 'keep-awake.json'\)\)/);
  assert.doesNotMatch(shell.split('pane() {')[1].split('\n}\n')[0], /\bnode\b|caffeinate|pmset/);
  assert.match(menu, /back\\tBack to Ops.*on\\tOn.*off\\tOff/);
  assert.equal(termForAction('__keep_awake__'), 'KEEP AWAKE');
  assert.match(plain(helpPreview('__keep_awake__')), /On \/ Off \/ Back/);
  assert.match(groupRows(['__home__\tHOME', '__keep_awake__\tKEEP AWAKE']).join('\n'), /__sep_config__[\s\S]*__keep_awake__/);
  const opened = openIn(['/fixture'], { procs: [{ pid: '999', cwd: '/fixture', cmd: 'node', args: '/tool/ops/keep_awake.mjs --serve fixture' }] });
  assert.equal(opened.get('/fixture').active.length, 0);
});

test('real keyboard focus and Escape never toggle; default Back is inert', { skip: NO_PTY }, t => {
  const f = menuFixture(t);
  const { out } = onTty(t, 'stty cols 120 rows 35\n_ops_keep_awake\nprint BACK_TO_OPS', [[0.2, '\x1b[B', 'KEEP AWAKE'], [0.2, '\x1b', 'On — prevent']], f.env);
  assert.match(out, /BACK_TO_OPS/); assert.ok(!f.record());
});
