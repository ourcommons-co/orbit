import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as attention from '../ops/for_you.mjs';
import { parseLive, previewText } from '../ops/backlog_view.mjs';
import { textCols } from '../ops/markdown_view.mjs';
import { withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';

process.env.TZ = 'UTC';
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const NOW = Date.parse('2026-10-26T12:04:00Z');
const NO_ZSH = spawnSync('zsh', ['--version']).status !== 0;
const plain = s => s.replace(/\x1b\[[0-9;]*m/g, '');
const lines = s => plain(s).replace(/\n$/, '').split('\n');
// These fixture glyphs each occupy two cells; the code-point helper counts ZWJ emoji twice.
const displayCells = s => textCols(plain(s).replaceAll('👩‍💻', '界'));
function fixture() {
  const live = parseLive('WT\t/project/wt\tfeat/t-1\tT-1\nAGENT\tclaude:101\tclaude\t101\t\tinteractive\twaiting\t100\t/project/wt\t\t\tsession\t100\t[]\nHOLD\t/project/wt\tclaude:101\tfolder\n');
  live.marks = { 'T-1': { worktree: '/project/wt', criteria: [{ id: 'AC1', done: true }, { id: 'AC2', done: false }] } };
  const ledger = { rows: [{ id: 'T-1', type: 'EN', title: 'Make the waiting item actionable', status: 'IN_PROGRESS', owner: 'agent',
    summary: 'A cached task summary.', acceptance_criteria: [{ id: 'AC1', text: 'Completed criterion', done: false }, { id: 'AC2', text: 'Pending criterion', done: false }] }], blockers: [], unblockers: [] };
  const source = data => ({ capturedAt: NOW, available: true, data });
  const snapshot = attention.aggregate({ project: '/project', agents: source(live), ledger: source(ledger),
    terminals: source([{ agentKey: attention.agentIdentity(live.agents[0]), terminalId: 'terminal-a', tabIndex: 2, tabCount: 4 }]),
    queue: source('stop queue paused after failed merge'), memory: source('20 20 1') }, { now: NOW });
  const data = { live, ledger, project: 'sample-project', base: 'staging', backlogCount: '12 ready · 9 for you · 3 in flight, 1 waiting on you · 2 blocked',
    batchCount: '2 1 · 1 program waiting', queueRow: 'stop queue paused after failed merge', tokensRow: 'warn codex 87',
    loadRow: '\x1b[32mLOAD · ok resources available\x1b[0m', mainState: '3\t1' };
  return { snapshot, data, id: snapshot.items[0].id };
}
const render = (f, options = {}) => attention.renderPreview(f.snapshot, f.id, f.data, { now: NOW, width: 100, height: 30, ...options });
function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'for-you-preview-'));
  t.after(() => rmSync(dir, { recursive: true, force: true })); return dir;
}
function save(cache, f) {
  mkdirSync(join(cache, 'backlog'), { recursive: true });
  const files = { 'for_you.json': JSON.stringify(f.snapshot), 'backlog/ledger.json': JSON.stringify(f.data.ledger),
    'backlog/live.json': JSON.stringify(f.data.live), project: f.data.project, base: f.data.base,
    'backlog.count': f.data.backlogCount, 'batch.count': f.data.batchCount, 'mq.row': f.data.queueRow,
    'tokens.row': f.data.tokensRow, 'load.row': f.data.loadRow, 'main.state': f.data.mainState };
  for (const [name, value] of Object.entries(files)) if (value != null) writeFileSync(join(cache, name), value);
}
function publish(cache, env = {}) {
  const r = spawnExited(process.execPath, ['--input-type=module', '-e',
    `import {readFileSync} from 'node:fs'; import {publish} from './ops/for_you.mjs'; publish(process.argv[1], JSON.parse(readFileSync(process.argv[1] + '/for_you.json')));`, cache], {
    cwd: ROOT, encoding: 'utf8', env: { ...withoutOrbitEnv(), TZ: 'UTC', NO_COLOR: '1', FZF_PREVIEW_COLUMNS: '100', FZF_PREVIEW_LINES: '30', ...env } });
  assert.equal(r.status, 0, r.stderr);
}
function pane(cache, id, env = {}) {
  const r = spawnExited('sh', [join(ROOT, 'ops/ops_view.sh'), 'pane', cache, id], { encoding: 'utf8', timeout: 10_000,
    env: { ...withoutOrbitEnv(), TZ: 'UTC', NO_COLOR: '1', OPS_NOW_MS: String(NOW), FZF_PREVIEW_COLUMNS: '100', FZF_PREVIEW_LINES: '30', ...env } });
  assert.equal(r.status, 0, r.stderr); return r.stdout;
}
function digest(dir) {
  const hash = createHash('sha256');
  function visit(at) { for (const e of readdirSync(at, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    hash.update(e.name); const file = join(at, e.name); if (e.isDirectory()) visit(file); else hash.update(readFileSync(file));
  } }
  visit(dir); return hash.digest('hex');
}

test('pure agent detail reuses BACKLOG task head and worktree criterion marks; no repeated attention list', () => {
  const f = fixture(), before = JSON.stringify(f), out = plain(render(f));
  assert.match(out, /✋ waiting on you · 🟠 Claude · ⌘2/);
  assert.match(out, /T-1  EN  Make the waiting item actionable/);
  assert.match(out, /IN_PROGRESS · owner agent/);
  assert.match(out, /worktree  \/project\/wt/);
  for (const s of ['Acceptance 1/2', '✓ AC1 Completed criterion', '· AC2 Pending criterion']) {
    assert.ok(plain(previewText(f.data.ledger.rows[0], f.data.ledger, 100, f.data.live)).includes(s));
    assert.ok(out.includes(s), s);
  }
  assert.match(out, /enter jumps to its tab · answer there · ⌘1 back/);
  assert.doesNotMatch(out, /enter for the full task|FOR YOU|MERGE QUEUE|MEMORY/);
  assert.equal(JSON.stringify(f), before, 'pure rendering does not mutate inputs');
});

test('pending, complete and missing criteria; task absent and cached detail absent are explicit', () => {
  for (const done of [false, true]) {
    const f = fixture(); f.data.live.marks['T-1'].criteria.forEach(a => { a.done = done; });
    assert.match(plain(render(f)), new RegExp(`Acceptance ${done ? 2 : 0}/2`));
  }
  const f = fixture(); delete f.data.ledger.rows[0].acceptance_criteria;
  assert.match(plain(render(f)), /Acceptance 0\/0\n[\s\S]*\(none yet\)/);
  delete f.data.ledger.rows[0].summary;
  assert.match(plain(render(f)), /Task detail unavailable/);
  f.data.ledger.rows = [];
  assert.match(plain(render(f)), /Task T-1 unavailable/);
  f.snapshot.items[0].taskId = null;
  assert.match(plain(render(f)), /Task unknown/);
});

test('terminal hint uses only fresh verified mappings, including last-tab semantics', () => {
  for (const [index, count, expected] of [[2, 4, '⌘2'], [9, 10, 'enter → tab'], [10, 10, '⌘9']]) {
    const f = fixture(); Object.assign(f.snapshot.items[0], { tabIndex: index, tabCount: count });
    assert.ok(lines(render(f))[0].includes(expected));
  }
  for (const mode of ['missing', 'failed', 'expired']) {
    const f = fixture();
    if (mode === 'missing') f.snapshot.items[0].terminalId = null;
    else if (mode === 'failed') f.snapshot.freshness.terminals.available = false;
    else f.snapshot.freshness.terminals.capturedAt -= 30_001;
    const out = plain(render(f));
    assert.match(out, /[Tt]erminal unavailable/);
    assert.doesNotMatch(out, /⌘2|enter jumps to its tab/);
  }
});

test('queue stop explains the blocking fact and next step', () => {
  const f = fixture(); f.id = '__for_you_mq__';
  assert.match(plain(render(f)), /stop · queue paused after failed merge/);
  assert.match(plain(render(f)), /[Ee]nter opens MERGE QUEUE/);
  assert.match(plain(render(f)), /resolve the stop/);
});

test('queue fix distinguishes ready not-queued PRs from other queue issues', () => {
  const renderQueue = (summary) => {
    const f = fixture(); f.id = '__for_you_mq__';
    Object.assign(f.snapshot.items.find(i => i.kind === 'merge-queue'), { level: 'fix', summary });
    return plain(render(f));
  };
  const ready = renderQueue('#42 green, not queued');
  assert.match(ready, /fix · #42 green, not queued/);
  assert.match(ready, /Enter opens MERGE QUEUE · inspect and enqueue the ready pull request/);
  const ejected = renderQueue('#42 ejected from queue');
  assert.match(ejected, /fix · #42 ejected from queue/);
  assert.match(ejected, /Enter opens MERGE QUEUE · inspect and resolve the queue issue/);
  assert.doesNotMatch(ejected, /failing checks|enqueue the ready pull request/);
  for (const summary of ['#42 failed, not queued', '#42 ejected, not queued', '#42 conflict, not queued', '#42 red, not queued', '#42 error, not queued']) {
    assert.match(renderQueue(summary), /Enter opens MERGE QUEUE · inspect and resolve the queue issue/, summary);
  }
});

test('overview uses cached adapters, ten-cell labels and the injected local clock at the bottom', () => {
  const out = lines(render(fixture(), { height: 40 }));
  assert.equal(out.length, 40);
  assert.equal(out[32], '── overview · sample-project · 12:04 ──');
  assert.match(out[33], /^agents {4}1 active · 1 waiting/);
  assert.equal(out[34], 'keep awake Unknown · Orbit assertion');
  assert.equal(out[35], 'backlog   12 ready · 9 for you · 3 in flight, 1 waiting on you · 2 blocked');
  assert.equal(out[36], 'merge q   stop · queue paused after failed merge');
  assert.equal(out[37], 'budgets   codex 87% · warn');
  assert.equal(out[38], 'machine   ok resources available');
  assert.equal(out[39], 'main      staging · 3 behind · 1 ahead');
});

test('absent, malformed, partial and stale sources remain unavailable instead of zero', () => {
  const f = fixture(); f.data = { project: 'sample-project' };
  let out = plain(render(f));
  for (const label of ['agents', 'backlog', 'merge q', 'budgets', 'machine', 'main']) assert.match(out, new RegExp(`${label} +unavailable`));
  for (const key of ['tokensRow', 'mainState']) f.data[key] = 'broken';
  assert.doesNotThrow(() => render(f));
  const stale = fixture(); stale.snapshot.freshness.ledger.capturedAt -= 30_001;
  out = plain(render(stale)); assert.match(out, /Task detail unavailable/); assert.match(out, /backlog +unavailable/);
  stale.snapshot.capturedAt -= 30_001;
  out = plain(render(stale)); assert.match(out, /Attention snapshot unavailable/); assert.match(out, /agents +unavailable/);
  assert.doesNotMatch(out, /waiting on you|Acceptance|⌘2/);
  stale.snapshot = { version: 2, items: [] };
  assert.match(plain(render(stale)), /Attention snapshot unavailable/);
});

test('budgets none and credits, zero known counts, partial live cache and absent project', () => {
  const f = fixture(); f.data.tokensRow = 'none';
  assert.match(plain(render(f)), /budgets +unavailable: no percentage/);
  f.data.tokensRow = 'warn codex on credits'; f.data.live = {};
  assert.match(plain(render(f)), /budgets +codex on credits · warn/);
  assert.match(plain(render(f)), /agents +unavailable/);
  f.data.project = undefined;
  assert.match(plain(render(f)), /overview · project unavailable · 12:04/);
});

test('wide glyphs, long criteria and paths stay bounded across tall, short and resized panes', () => {
  const f = fixture();
  f.data.ledger.rows[0].title = '漢字 👩‍💻 é ✋ '.repeat(40);
  f.snapshot.items[0].worktree = '/project/' + '長路徑'.repeat(60);
  f.data.ledger.rows[0].acceptance_criteria.push(...Array.from({ length: 30 }, (_, i) => ({ id: `AC${i + 3}`, text: '長い基準 '.repeat(80) })));
  for (const width of [1, 2, 10, 20, 50, 80, 120]) for (const height of [0, 1, 2, 5, 6, 9, 12, 24, 50]) {
    const out = render(f, { width, height });
    if (!height) { assert.equal(out, ''); continue; }
    const ls = lines(out); assert.equal(ls.length, height, `${width}x${height}`);
    assert.ok(ls.every(l => displayCells(l) <= width), `${width}x${height}: ${ls.filter(l => displayCells(l) > width)}`);
    if (width >= 50) {
      const overview = ls.findIndex(l => l.startsWith('── overview'));
      assert.equal(overview, height - Math.min(8, Math.max(1, height - 4)));
      if (height >= 12) assert.match(ls.at(-1), /^main /);
      if (height >= 6 && height <= 24) assert.match(out, /omitted/);
    }
  }
  assert.equal(render(f, { width: 0, height: 20 }), '');
});

test('real pane routes every attention kind, handles resize, preserves color policy and closes clipped roles', t => {
  const cache = temp(t), f = fixture(); save(cache, f); publish(cache);
  for (const item of f.snapshot.items) {
    const out = pane(cache, item.id);
    assert.match(out, /── overview · sample-project · 12:04 ──/);
    assert.equal(lines(out).length, 30);
    assert.doesNotMatch(out, /\x1b/);
  }
  writeFileSync(join(cache, 'pane.size'), '24 12\n');
  publish(cache, { NO_COLOR: '', FORCE_COLOR: '1' });
  const colored = pane(cache, f.id, { NO_COLOR: '', FORCE_COLOR: '1', FZF_PREVIEW_COLUMNS: '24', FZF_PREVIEW_LINES: '12' });
  assert.match(colored, /\x1b\[38;2;247;118;142m/);
  assert.match(colored, /\x1b\[38;2;122;162;247m/);
  assert.equal(lines(colored).length, 12);
  for (const l of colored.trimEnd().split('\n')) if (l.includes('\x1b')) assert.ok(l.endsWith('\x1b[0m'), JSON.stringify(l));
  publish(cache, { NO_COLOR: '', FORCE_COLOR: '0' });
  assert.doesNotMatch(pane(cache, f.id, { NO_COLOR: '', FORCE_COLOR: '0' }), /\x1b/);
  writeFileSync(join(cache, 'backlog/ledger.json'), '{broken'); publish(cache);
  assert.match(pane(cache, f.id), /Task detail unavailable/);
});

test('clipping never splits a task-title or criterion emoji cluster before the final fit', () => {
  const f = fixture();
  f.data.ledger.rows[0].title = '👩‍💻'.repeat(30);
  f.data.ledger.rows[0].acceptance_criteria[0].text = '👩‍💻'.repeat(30);
  for (const width of [21, 23, 25, 27]) {
    const out = plain(render(f, { width, height: 40 }));
    assert.doesNotMatch(out.replaceAll('👩‍💻', ''), /[\u{1f469}\u{1f4bb}\u200d]/u);
  }
});

test('East Asian wide brackets and supplementary scripts fit independently of the legacy width helper', () => {
  const f = fixture(); f.id = '__for_you_mq__';
  // Every code point in these fixtures has Unicode East_Asian_Width=W.
  for (const glyph of ['〈', '〉', '𖿠', '𠀀', '〰']) {
    f.snapshot.items.find(i => i.kind === 'merge-queue').summary = glyph.repeat(30);
    const line = lines(render(f, { width: 20, height: 12 })).find(l => l.startsWith('stop · '));
    const count = [...line].filter(c => c === glyph).length;
    const other = [...line].filter(c => c !== glyph).length;
    assert.ok(count * 2 + other <= 20, `${glyph}: ${count * 2 + other} cells: ${line}`);
  }
});

test('viewing probes nothing and writes nothing in fixture repository, including missing detail', t => {
  const base = temp(t), repo = join(base, 'repo'), cache = join(base, 'cache'), bin = join(base, 'bin');
  for (const dir of [repo, cache, bin]) mkdirSync(dir);
  assert.equal(spawnExited('git', ['init', '-q', repo]).status, 0); hermeticGit(repo);
  writeFileSync(join(repo, 'task.md'), 'fixture repository');
  const log = join(base, 'probes');
  for (const name of ['node', 'git', 'gh', 'lsof', 'ps', 'osascript', 'backlog']) {
    writeFileSync(join(bin, name), '#!/bin/sh\nprintf "%s\\n" "$0" >> "$PROBES"\nexit 97\n'); chmodSync(join(bin, name), 0o755);
  }
  const f = fixture(); save(cache, f); publish(cache);
  const before = digest(repo), env = { HOME: base, ORBIT_MAIN: repo, ORBIT_BACKLOG_CLI: join(bin, 'backlog'), PATH: `${bin}:${process.env.PATH}`, PROBES: log }; // path-allow: zsh, sh and git exercise the cached preview in the scratch repository
  for (const item of f.snapshot.items) pane(cache, item.id, env);
  rmSync(join(cache, 'backlog/ledger.json')); publish(cache);
  assert.match(pane(cache, f.id, env), /Task detail unavailable/);
  assert.equal(digest(repo), before);
  assert.equal(readdirSync(base).includes('probes'), false);
});

test('ordinary non-attention cached previews retain their content and behavior', t => {
  const cache = temp(t);
  for (const key of ['__mq__', '__backlog__', '__terminal__', '__tokens__', '__load__']) {
    const text = `ordinary ${key}\nsecond line\n`; writeFileSync(join(cache, `pane.${key}`), text);
    assert.equal(pane(cache, key), text);
  }
});

test('menu source pins cached ref/project adapters and routes all attention kinds to one bounded renderer', () => {
  const menu = readFileSync(join(ROOT, 'ops/ops_menu.zsh'), 'utf8');
  const state = menu.split('_ops_menu_state() {')[1].split('\n}\n')[0];
  assert.match(state, /main\.state/); assert.match(menu.split('_ops_cache_start() {')[1].split('\n}\n')[0], /\/project/);
  const view = readFileSync(join(ROOT, 'ops/ops_view.sh'), 'utf8').split('pane() {')[1].split('\n}\n')[0];
  assert.match(view, /__for_you_agent_\*__\|__for_you_mq__/);
  assert.doesNotMatch(view, /__for_you_memory__/);
  assert.doesNotMatch(view, /backlog_view\.mjs/);
});

test('real zsh menu caches the existing ahead/behind values, including unknown refs', { skip: NO_ZSH }, t => {
  const base = temp(t), repo = join(base, 'repo'), cache = join(base, 'cache'); mkdirSync(repo); mkdirSync(cache);
  const git = args => spawnExited('git', ['-C', repo, ...args], { encoding: 'utf8' });
  assert.equal(git(['init', '-q', '-b', 'staging']).status, 0); hermeticGit(repo);
  assert.equal(git(['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '--allow-empty', '-qm', 'fixture']).status, 0);
  assert.equal(git(['update-ref', 'refs/remotes/origin/staging', 'HEAD']).status, 0);
  const run = baseName => spawnExited('zsh', ['-f', '-c', 'source "$OPS_DIR/ops_menu.zsh"; _ops_list_width() { print 80; }; _ops_list_height() { print 30; }; _ops_now() { print "$OPS_NOW_MS"; }; _ops_menu_state "$CACHE"'], {
    encoding: 'utf8', timeout: 10_000, env: { ...withoutOrbitEnv(), HOME: base, ORBIT_HOME: ROOT, OPS_DIR: join(ROOT, 'ops'), ORBIT_MAIN: repo, ORBIT_BASE: baseName, CACHE: cache, OPS_NOW_MS: String(NOW), NO_COLOR: '1' } });
  let r = run('staging'); assert.equal(r.status, 0, r.stderr); assert.equal(readFileSync(join(cache, 'main.state'), 'utf8').trim(), '0\t0');
  r = run('missing'); assert.equal(r.status, 0, r.stderr);
  assert.match(pane(cache, '__for_you_mq__'), /main +unavailable/);
});
