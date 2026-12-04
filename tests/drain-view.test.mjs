// Ops → 🌪️ DRAIN (ops/drain_view.mjs; docs/OPS-MENU.md, "DRAIN: an initiative, unattended"). The pure parts are
// checked over hand-written drain records; the CLI is checked over a real drain run by ops/drain.mjs in the scratch
// project of tests/helpers/drain-fixture.mjs, so the view reads exactly the files the loop writes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STATES, drainRow, drainState, initiativeChoices, openHold, openInboxQuestions, progress, quarantinedTasks, tripwireEvents, drainRows, drainPane, liveDetail, reportDetail, judgeAll } from '../ops/drain_view.mjs';
import { drainProject } from './helpers/drain-fixture.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const VIEW = fileURLToPath(new URL('../ops/drain_view.mjs', import.meta.url));
const plain = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
const record = (over = {}) => ({ id: 'en-x', dir: '/nowhere/en-x', meta: { initiative: 'EN-X', pid: 4242, started: '2026-11-05T04:00:00Z', ticks: 3, limits: { workers: 2 } },
  attempts: [], log: [], states: null, report: null, stop: false, ...over });

test('drainState: one state a drain, in precedence order', () => {
  assert.equal(drainState(record({ meta: null })).word, 'unreadable');
  assert.equal(drainState(record({ meta: { ended: 'x', ended_by: 'drained' }, report: { complete: true, counts: { landed: 2, blocked: 0, failed: 0 } } })).word, 'complete');
  const stopped = drainState(record({ meta: { ended: 'x' }, report: { complete: false, counts: { landed: 1, blocked: 1, failed: 1, pending: 0 } } }));
  assert.equal(stopped.word, 'ended');
  assert.equal(stopped.why, '1 failed, 1 blocked');
  assert.deepEqual([stopped.landed, stopped.total], [1, 3]);
  // Not ended and its loop gone: stalled, whatever else the folder says.
  assert.equal(drainState(record({ stop: true }), { alive: false }).word, 'stalled');
  assert.match(drainState(record(), { alive: false }).why, /pid 4242/);
  assert.equal(drainState(record({ stop: true, log: [{ event: 'hold', reasons: ['load: x'] }] }), { alive: true }).word, 'stopping');
  const holding = drainState(record({ log: [{ event: 'hold', at: 't', reasons: ['load: memory critical'] }], attempts: [{ task: 'A', outcome: 'live' }] }), { alive: true });
  assert.equal(holding.word, 'holding');
  assert.equal(holding.why, 'load: memory critical');
  assert.equal(drainState(record({ attempts: [{ task: 'A', outcome: 'launching' }] }), { alive: true }).word, 'working');
  assert.equal(drainState(record(), { alive: true }).word, 'waiting');
});

const ended = '2026-11-12T07:07:34Z';
const leftovers = () => record({
  meta: { ended, ended_by: 'drained' },
  report: {
    ended, ended_by: 'drained', complete: false, spend_usd: 4,
    counts: { landed: 4, failed: 2, blocked: 2, pending: 0 },
    landed: ['A', 'B', 'C', 'D'].map((id) => ({ id })),
    failed: ['E', 'F'].map((id) => ({ id, attempts: 2, route: { command: `orbit backlog route ${id} ops` } })),
    blocked: ['G', 'H'].map((id) => ({ id, reasons: [{ code: 'open_pull_request', detail: 'pull request open' }] })),
    pending: [],
  },
});

test('BF-MX5X08Z9PSOO: an ended drain with leftovers reads ended', async () => {
  const d = leftovers();
  d.meta.initiative = 'EN-X';
  d.report.pending = [{ id: 'I' }];
  d.report.counts.pending++;
  const [entry] = await judgeAll([d], () => [
    { id: 'EN-X', status: 'TODO' }, { id: 'E', status: 'DONE' }, { id: 'F', status: 'DONE' },
  ]);
  assert.deepEqual([entry.state.word, entry.state.why, STATES.ended.role, STATES.ended.level],
    ['ended', '2 blocked, 1 pending', 'warn', 'idle']);
  assert.equal(drainRow([entry]), 'idle\tDRAIN · ended · en-x · 2 blocked, 1 pending');
  assert.match(plain(drainPane([entry], { grant: { workers: 1, file: 'grant' } })), /^  2 blocked, 1 pending$/m);
  assert.match(plain(drainRows([entry])), /en-x ended\n/);
  const questions = record({ log: [{ event: 'inbox', direction: 'from-worker', kind: 'help', task: 'T-Q' }] });
  const missing = record({ meta: { ended }, states: { states: [{ state: 'landed' }] } });
  const ask = { d: questions, state: drainState(questions, { alive: true }) };
  for (const [state, word] of [[drainState(missing), 'needs you'], [drainState(record()), 'stalled'],
    [drainState(record({ meta: null })), 'unreadable'], [ask.state, 'needs you']]) {
    assert.deepEqual([state.word, STATES[state.word].level], [word, 'needs']);
  }
  assert.equal(drainRow([entry, ask]), 'needs\tDRAIN · 1 needs you · 1 ended');
  assert.equal(drainRow([entry, ask, entry, entry, ask]), 'needs\tDRAIN · 2 need you · 3 ended');
  assert.doesNotMatch(plain(drainPane([{ d: missing, state: drainState(missing) }], { grant: {} })), /100%/);
});

test('BF-MX5X08Z9PSOO: an ended drain counts open leftovers in its total', async () => {
  const pending = leftovers();
  Object.assign(pending.report, { counts: { landed: 27, failed: 2, blocked: 3, pending: 3 },
    blocked: ['G', 'H', 'I'].map(id => ({ id })), pending: ['J', 'K', 'L'].map(id => ({ id })) });
  const blocked = leftovers();
  Object.assign(blocked.report, { counts: { landed: 21, failed: 0, blocked: 6, pending: 0 }, failed: [],
    blocked: ['A', 'B', 'C', 'D', 'E', 'F'].map(id => ({ id, reasons: [{ code: id < 'E' ? 'closed' : 'held' }] })) });
  const rows = (ids, status) => [...ids].map(id => ({ id, status }));
  for (const [d, backlog, expected] of [
    [pending, rows('EFGHIJK', 'DONE'), ['ended', 34, 35, '1 pending', 97]],
    [blocked, rows('ABCD', 'WONTFIX'), ['ended', 21, 23, '2 blocked', 91]],
    [blocked, [], ['ended', 21, 23, '2 blocked', 91]],
    [leftovers(), rows('EFGH', 'DONE'), ['complete', 8, 8, 'leftovers landed since the drain ended', 100]],
    [leftovers(), rows('EFGH', 'WONTFIX'), ['complete', 4, 4, 'leftovers closed since the drain ended', 100]],
    [pending, null, ['ended', 27, 35, '2 failed, 3 blocked, 3 pending', 77]],
  ]) {
    const [entry] = await judgeAll([d], () => {
      if (!backlog) throw Error('backlog unavailable');
      return backlog;
    });
    const { word, landed, total, why } = entry.state;
    assert.deepEqual([word, landed, total, why], expected.slice(0, 4));
    const pane = plain(drainPane([entry], { grant: {} }));
    assert.ok(pane.includes(`${landed}/${total} landed`));
    assert.ok(pane.includes(`${expected[4]}%`));
    if (!backlog) assert.match(pane, /Backlog read failed: backlog unavailable/);
  }
  pending.report.counts.landed = 1000;
  const [almost] = await judgeAll([pending], () => rows('EFGHIJK', 'DONE'));
  assert.match(plain(drainPane([almost], { grant: {} })), /█+░  99%/);
  blocked.report.complete = true;
  blocked.report.blocked = blocked.report.blocked.slice(0, 4);
  blocked.report.counts.blocked = 4;
  assert.equal(drainState(blocked).total, 21, 'a report already complete excludes closed blockers too');
});

test('drain view: leftovers that all landed since the drain ended read complete', () => {
  const d = leftovers();
  const rows = ['E', 'F', 'G', 'H'].map((id) => ({ id, status: 'DONE' }));
  const state = drainState(d, { byId: new Map(rows.map((r) => [r.id, r])) });
  assert.equal(state.word, 'complete');
  assert.deepEqual([state.landed, state.total], [8, 8]);
  assert.match(state.why, /landed since the drain ended/);
  assert.equal(drainRow([{ d, state }]), 'idle\tDRAIN: an initiative, unattended · last en-x complete');
  const detail = plain(reportDetail(d, state));
  assert.match(detail, /Routed to you · 0/);
  assert.doesNotMatch(detail, /orbit backlog route/);
  const closed = detail.split('Tasks closed · 8\n')[1].split('\n\n')[0];
  assert.deepEqual(closed.trimEnd().split('\n').map((line) => line.trimEnd()), [
    '✓ A', '✓ B', '✓ C', '✓ D', ...rows.map(({ id }) => `✓ ${id} landed since the drain ended`),
  ]);
});

test('drain view: ended lists only the leftovers that have not landed', async () => {
  const d = leftovers();
  const rows = ['E', 'F', 'G', 'H'].map((id) => ({ id, status: 'TODO' }));
  const detailAtEnd = (state) => plain(reportDetail(d, state, { now: Date.parse(ended) }));
  for (const [backlog, late, routed, why] of [
    [rows, [], ['E', 'F', 'G', 'H'], '2 failed, 2 blocked'],
    [[], [], ['E', 'F', 'G', 'H'], '2 failed, 2 blocked'],
    [[{ id: 'E', status: 'DONE' }, { id: 'G', status: 'DONE' }], ['E', 'G'], ['F', 'H'], '1 failed, 1 blocked'],
  ]) {
    const [judged] = await judgeAll([d], () => backlog);
    const state = judged.state;
    assert.equal(state.word, 'ended');
    assert.deepEqual([state.landed, state.total, state.why], [4 + late.length, 8, why]);
    assert.equal(drainRow([judged]), `idle\tDRAIN · ended · en-x · ${why}`);
    const detail = detailAtEnd(state);
    assert.ok(detail.includes(`Routed to you · ${routed.length}`));
    assert.deepEqual([...detail.matchAll(/^[✗⚠] (\w+) (?:failed|blocked) /gm)].map((m) => m[1]), routed);
    assert.deepEqual([...detail.matchAll(/r orbit backlog route (\w+)/g)].map((m) => m[1]), routed.filter((id) => 'EF'.includes(id)));
    assert.ok(detail.includes(`Tasks closed · ${4 + late.length}`));
    assert.deepEqual([...detail.matchAll(/^✓ (\w+)/gm)].map((m) => m[1]), ['A', 'B', 'C', 'D', ...late]);
    for (const id of late) assert.ok(detail.includes(`✓ ${id} landed since the drain ended`));
  }
  const [closed] = await judgeAll([d], () => rows.map((row) => ({ ...row, status: 'WONTFIX' })));
  assert.deepEqual([closed.state.word, closed.state.landed, closed.state.total], ['complete', 4, 4]);
  assert.match(detailAtEnd(closed.state), /Routed to you · 0/);
  assert.match(detailAtEnd(closed.state), /E closed WONTFIX/);

  const [failedRead] = await judgeAll([d], () => { throw new Error('cannot read backlog directory'); });
  assert.equal(failedRead.state.word, 'ended');
  assert.equal(failedRead.state.why, '2 failed, 2 blocked');
  assert.equal(detailAtEnd(failedRead.state).replace(/^Backlog read failed: cannot read backlog directory\n\n/m, ''), detailAtEnd(drainState(d)));
  assert.match(detailAtEnd(failedRead.state), /^Backlog read failed: cannot read backlog directory$/m);
});

test('drain view: no route command for a task that is DONE, WONTFIX or archived', async () => {
  const d = leftovers();
  for (const t of d.report.blocked) t.route = { command: `orbit backlog route ${t.id} ops` };
  const [{ state }] = await judgeAll([d], () => [
    { id: 'E', status: 'DONE' }, { id: 'F', status: 'TODO', archived: true },
    { id: 'G', status: 'WONTFIX' }, { id: 'H', status: 'BLOCKED' },
  ]);
  assert.equal(state.why, '1 failed, 1 blocked');
  const detail = plain(reportDetail(d, state));
  assert.deepEqual(detail.split('\n').filter((line) => line.includes('orbit backlog route')), ['    r orbit backlog route H ops']);
});

test('drain view: a pending mint that has since landed joins the landed count', async () => {
  const d = leftovers();
  d.report.pending.push({ id: 'I', title: 'pending mint', minted_by: 'A' });
  d.report.counts.pending++;
  const [{ state }] = await judgeAll([d], () => [{ id: 'I', status: 'DONE' }]);
  assert.deepEqual([state.why, state.landed, state.total], ['2 failed, 2 blocked', 5, 9]);
  const detail = plain(reportDetail(d, state));
  assert.doesNotMatch(detail, /^Pending/m);
  assert.match(detail, /✓ I landed since the drain ended/);
});

test('drain view: an ended drain says how old its report is', () => {
  for (const complete of [true, false]) {
    const d = leftovers();
    d.report.complete = complete;
    const detail = plain(reportDetail(d, drainState(d), { now: Date.parse('2026-11-15T07:07:34Z') }));
    assert.match(detail, /^State: .*report as of 2026-11-12T07:07:34Z · 72 h 00 m ago$/m);
  }
});

test('drain view: the backlog is read only for an ended drain that is not complete', async () => {
  let reads = 0;
  const load = () => { reads++; return [{ id: 'E', status: 'DONE' }]; };
  const complete = leftovers();
  complete.report.complete = true;
  const live = record({ states: { states: [{ id: 'E', state: 'waiting' }] } });
  const isAlive = () => true;
  const stable = await judgeAll([complete, live], load, isAlive);
  assert.equal(stable[1].state.word, 'waiting');
  assert.equal(reads, 0);
  const mixed = await judgeAll([complete, live, leftovers(), leftovers()], load, isAlive);
  assert.equal(reads, 1);
  assert.deepEqual(mixed.slice(0, 2), stable);
  assert.deepEqual(mixed.slice(2).map(({ state }) => state.landed), [5, 5]);
  const before = drainState(live, { alive: true });
  const after = drainState(live, { alive: true, byId: new Map([['E', { id: 'E', status: 'DONE' }]]) });
  assert.deepEqual(after, before);
  const opts = { now: Date.parse(ended) };
  assert.equal(liveDetail(live, after, opts), liveDetail(live, before, opts));
});

test('openHold: a hold stays open until a hold-cleared, resume, start or end follows it', () => {
  assert.equal(openHold([{ event: 'hold', at: '1' }]).at, '1');
  for (const event of ['hold-cleared', 'resume', 'start', 'end']) assert.equal(openHold([{ event: 'hold' }, { event }]), null, event);
  assert.equal(openHold([{ event: 'hold-cleared' }, { event: 'hold', at: '2' }]).at, '2');
});

test('progress: from the report, else the tick snapshot, else the attempts with the total unknown', () => {
  assert.deepEqual(progress(record({ report: { counts: { landed: 3, blocked: 1, failed: 1 } } })), { landed: 3, total: 5, known: true });
  assert.deepEqual(progress(record({ states: { states: [{ id: 'A', state: 'landed' }, { id: 'B', state: 'running' }] } })), { landed: 1, total: 2, known: true });
  assert.deepEqual(progress(record({ attempts: [{ task: 'A', outcome: 'landed' }, { task: 'A', outcome: 'landed' }, { task: 'B', outcome: 'live' }] })), { landed: 1, total: null, known: false });
});

test('drainRow: the level and label the Ops row and FOR YOU read', () => {
  assert.equal(drainRow([]), 'idle\tDRAIN: an initiative, unattended');
  const working = { d: record(), state: { word: 'working', why: '2 live', live: 2, landed: 3, total: 7 } };
  assert.equal(drainRow([working]), 'live\tDRAIN · working · en-x · 3/7 landed');
  const stalled = { d: record({ id: 'en-y' }), state: { word: 'stalled', why: 'loop gone (pid 9)', live: 0, landed: 1, total: 4 } };
  assert.equal(drainRow([stalled]), 'needs\tDRAIN · stalled · en-y · loop gone (pid 9)');
  assert.equal(drainRow([working, stalled]), 'needs\tDRAIN · 1 stalled · 1 working', 'several drains: counts by state, the most urgent level');
  const done = { d: record({ id: 'en-z' }), state: { word: 'complete', why: '', live: 0, landed: 2, total: 2 } };
  assert.equal(drainRow([done]), 'idle\tDRAIN: an initiative, unattended · last en-z complete');
});

test('the list, the pane and the live detail read in plain text (NO_COLOR loses nothing)', () => {
  const working = { d: record(), state: { word: 'working', why: '1 live', live: 1, landed: 1, total: 3 } };
  const rows = plain(drainRows([working])).split('\n');
  assert.deepEqual(rows.map((r) => r.split('\t')[0]), ['en-x', '__new__']);
  assert.match(rows[0], /⠋ en-x working/);
  const pane = plain(drainPane([working], { grant: { file: 'batches/DRAIN-GRANT.md', workers: 2 } }));
  assert.match(pane, /en-x {2}working · 1\/3 landed · 1 live/);
  assert.match(pane, /✓ batches\/DRAIN-GRANT\.md · at most 2 workers/);
  assert.match(plain(drainPane([], { grant: { problem: 'no grant here' } })), /✗ no grant here/);
  const d = record({ attempts: [{ task: 'T-A', attempt: 1, outcome: 'landed', at: '2026-11-05T04:01:00Z' }, { task: 'T-B', attempt: 2, outcome: 'live', at: '2026-11-05T04:20:00Z' }],
    states: { order: ['T-C'], states: [{ id: 'T-A', state: 'landed' }, { id: 'T-B', state: 'running' }, { id: 'T-C', state: 'free' },
      { id: 'T-D', state: 'failed', reasons: [] }, { id: 'T-E', state: 'waiting-pr', reasons: [{ code: 'open_pull_request', detail: 'pull request #7 is open' }] }] } });
  const detail = plain(liveDetail(d, drainState(d, { alive: true }), { now: Date.parse('2026-11-05T04:26:00Z') }));
  assert.match(detail, /State: working: 1 live/);
  assert.match(detail, /Next: launch T-C as workers free up/);
  assert.match(detail, /⠋ T-B +running +attempt 2, continuing in its worktree · 6 m/);
  assert.match(detail, /✗ T-D +failed +✋ needs you/);
  assert.match(detail, /⏳ T-E +waiting-pr .*pull request #7 is open/);
});

test('initiativeChoices: open EN rows that name open members, the ones with missing members last', () => {
  const all = [
    { id: 'EN-A', type: 'EN', status: 'TODO', title: 'A' }, { id: 'EN-B', type: 'EN', status: 'TODO', title: 'B' },
    { id: 'EN-C', type: 'EN', status: 'DONE', title: 'closed' }, { id: 'EN-D', type: 'EN', status: 'TODO', title: 'all done' },
    { id: 'T-1', type: 'T', status: 'TODO', points: 2 }, { id: 'T-2', type: 'T', status: 'DONE', points: 1 },
  ];
  const maps = { 'EN-A': { members: [{ id: 'T-1', status: 'TODO', points: 2 }, { id: 'T-2', status: 'DONE', points: 1 }], missing: [] },
    'EN-B': { members: [{ id: 'T-1', status: 'TODO', points: 2 }, { id: 'T-9', status: null }], missing: ['T-9'] },
    'EN-D': { members: [{ id: 'T-2', status: 'DONE', points: 1 }], missing: [] } };
  const choices = initiativeChoices(all, (id) => maps[id] ?? null);
  assert.deepEqual(choices.map((c) => [c.id, c.open, c.members, c.points, c.missing]), [['EN-A', 1, 2, 3, 0], ['EN-B', 2, 2, 2, 1]]);
});

const MENU = join(dirname(VIEW), 'ops_menu.zsh');
const NO_ZSH = spawnExited('sh', ['-c', 'command -v zsh']).status !== 0;
const menuShell = (p, script) => spawnExited('zsh', ['-f', '-c', 'source "$OPS_DIR/ops_menu.zsh"\n' + script], {
  encoding: 'utf8', cwd: p.main, env: { ...p.env, NO_COLOR: '1', OPS_DIR: dirname(VIEW),
    ORBIT_MAIN: p.main, ORBIT_BACKLOG_CLI: 'bin/backlog', TEST_CACHE: p.base, TEST_DRAIN: p.en.toLowerCase() },
});

test('BF-MX5X08Z9PSOO: Enter on an ended drain opens the report', () => {
  const fn = readFileSync(MENU, 'utf8').match(/^_ops_drain_view\(\) \{[\s\S]*?^\}/m)?.[0];
  assert.match(fn, /case \$state in[\s\S]+?complete\|ended\|'needs you'\) _ops_drain_report "\$id"/);
});

function endedProject(t) {
  const p = drainProject(t);
  mkdirSync(p.dir, { recursive: true });
  const d = leftovers();
  writeFileSync(join(p.dir, 'drain.json'), JSON.stringify({ ...d.meta, initiative: p.en }));
  writeFileSync(join(p.dir, 'report.json'), JSON.stringify(d.report));
  return p;
}

test('BF-MX5X08Z9PSOO: Enter opens an ended fixture report in zsh', { skip: NO_ZSH }, t => {
  const p = endedProject(t);
  const r = menuShell(p, `OPS_ASSUME_TTY=1
    fzf() { :; }
    ops_fzf() {
      cat >/dev/null
      [[ ! -e $TEST_CACHE/picked ]] || return 1
      : > "$TEST_CACHE/picked"
      print -r -- $'\\n'"$TEST_DRAIN"
    }
    _ops_drain_report() { print -r -- "$1" > "$TEST_CACHE/opened"; }
    _ops_drain_view`);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(join(p.base, 'opened'), 'utf8').trim(), p.en.toLowerCase());
});

test('BF-MX5X08Z9PSOO: Ops scopes config notices to preview and cache builds', () => {
  const menu = readFileSync(MENU, 'utf8');
  for (const fn of ['_ops_preview', '_ops_cache_start']) {
    assert.match(menu.split(fn + '() {')[1].split('\n}')[0], /local -x ORBIT_OPS_PANE=1/);
  }
});

test('BF-MX5X08Z9PSOO: a pane holds no unknown-key config notice', { skip: NO_ZSH }, t => {
  const p = endedProject(t);
  const config = join(p.main, '.orbit', 'config.json');
  writeFileSync(config, JSON.stringify({ ...JSON.parse(readFileSync(config)), newerSetting: true }));
  const r = menuShell(p, `_orbit_has() { return 1; }
    _ops_cache_put "$TEST_CACHE" __drain__
    cat "$TEST_CACHE/pane.__drain__"
    node "$OPS_DIR/drain_view.mjs" --repo "$ORBIT_MAIN" pane >/dev/null`);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /2 failed, 2 blocked/);
  assert.doesNotMatch(r.stdout, /unknown to this Orbit/);
  assert.match(r.stderr, /ignoring newerSetting, unknown to this Orbit/);

  const error = menuShell(p, `_orbit_has() { return 1; }
    node() { command node "$OPS_DIR/drain_view.mjs" --repo "$ORBIT_MAIN" detail missing; }
    _ops_cache_put "$TEST_CACHE" __drain__
    cat "$TEST_CACHE/pane.__drain__"`);
  assert.equal(error.status, 0, error.stderr);
  assert.match(error.stdout, /drain_view: no drain missing/);
  assert.doesNotMatch(error.stdout, /unknown to this Orbit/);
});

test('the CLI over a real drain: the loop writes states.json each tick; the view reads the report once it ends; STOP refuses an ended drain', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b', deps: ['a'] }] });
  const r = await p.drain(['--json']);
  assert.equal(r.status, 0, r.stderr);
  const snapshot = p.json('states.json');
  assert.ok(snapshot.tick >= 1 && Array.isArray(snapshot.states), 'the last tick left its judgement');
  assert.deepEqual(snapshot.states.map((s) => [p.key(s.id), s.state]).sort(), [['a', 'landed'], ['b', 'landed']]);

  const view = (...args) => spawnExited(process.execPath, [VIEW, '--repo', p.main, ...args], { cwd: p.main, env: { ...p.env, NO_COLOR: '1' }, encoding: 'utf8' });
  const id = p.en.toLowerCase();
  const rowFile = join(p.base, 'drain.row');
  const pane = view('pane', `--row-file=${rowFile}`);
  assert.equal(pane.status, 0, pane.stderr);
  assert.equal(readFileSync(rowFile, 'utf8'), `idle\tDRAIN: an initiative, unattended · last ${id} complete\n`);
  assert.match(pane.stdout, new RegExp(`✓ ${id} {2}complete · 2/2 landed`));
  assert.equal(view('state', id).stdout, 'complete\n');
  const detail = view('detail', p.en);
  assert.equal(detail.status, 0, detail.stderr);
  assert.match(detail.stdout, /Routed to you · 0/);
  assert.match(detail.stdout, /Tasks closed · 2/);
  assert.match(view('rows').stdout, new RegExp(`^${id}\\t✓ ${id} complete · ended\\n__new__\\t＋ New drain\\n$`));
  assert.equal(view('grant').stdout, '2\n');
  const stop = view('stop', id);
  assert.equal(stop.status, 1);
  assert.match(stop.stderr, /has ended; there is nothing to stop/);
  assert.equal(existsSync(join(p.dir, 'STOP')), false);
});

test('the CLI: an ended drain whose leftover landed later reads complete without a rerun', async (t) => {
  const p = drainProject(t, { tasks: [{ key: 'a' }, { key: 'b' }, { key: 'c' }] });
  p.plan({ a: [{ hold: 'release' }], b: [{ hold: 'release' }] });
  const loop = p.start(['--json']);
  await p.until(() => p.attempts().filter((a) => a.outcome === 'live').length === 2, 'a and b live');
  const view = (...args) => spawnExited(process.execPath, [VIEW, '--repo', p.main, ...args], { cwd: p.main, env: { ...p.env, NO_COLOR: '1' }, encoding: 'utf8' });
  await p.until(() => view('state', p.en).stdout === 'working\n', 'the view to read working');
  const stop = view('stop', p.en);
  assert.equal(stop.status, 0, stop.stderr);
  assert.match(stop.stdout, /no new launches · 2 runs finishing/);
  await p.until(() => view('state', p.en).stdout === 'stopping\n', 'the view to read stopping');
  p.put('release');
  const r = await loop.done;
  assert.equal(JSON.parse(r.stdout).ended_by, 'stop');
  assert.equal(view('state', p.en).stdout, 'ended\n', 'c never started and is still open');

  const report = join(p.dir, 'report.json');
  const before = readFileSync(report);
  const closed = p.cli(['done', p.ids.c]);
  assert.equal(closed.status, 0, closed.stderr);
  assert.equal(view('state', p.en).stdout, 'complete\n');
  const rowFile = join(p.base, 'drain.row');
  const pane = view('pane', '--row-file', rowFile);
  assert.equal(pane.status, 0, pane.stderr);
  assert.match(pane.stdout, /complete · 3\/3 landed/);
  assert.equal(readFileSync(rowFile, 'utf8'), `idle\tDRAIN: an initiative, unattended · last ${p.en.toLowerCase()} complete\n`);
  assert.match(view('rows').stdout, /complete · ended/);
  const detail = view('detail', p.en);
  assert.equal(detail.status, 0, detail.stderr);
  assert.match(detail.stdout, /Routed to you · 0/);
  assert.match(detail.stdout, new RegExp(`✓ ${p.ids.c} landed since the drain ended`));
  assert.doesNotMatch(detail.stdout, /orbit backlog route/);
  assert.deepEqual(readFileSync(report), before);
});

test('drain view: worker help/clarify inbox messages promote a live drain to needs you and surface in FOR YOU and detail', () => {
  const d = record({
    attempts: [{ task: 'T-Q1', attempt: 1, outcome: 'live', at: '2026-11-05T04:10:00Z' }],
    states: { order: [], states: [{ id: 'T-Q1', state: 'running' }] },
    log: [
      { event: 'inbox', direction: 'from-worker', task: 'T-Q1', run: 'r1', messageId: 'm1', kind: 'status', text: 'working on tests' },
      { event: 'inbox', direction: 'from-worker', task: 'T-Q1', run: 'r1', messageId: 'm2', kind: 'clarify', text: 'Should retries cap at 2 or 3?' },
    ],
  });
  assert.equal(openInboxQuestions(d).length, 1);
  const st = drainState(d, { alive: true });
  assert.equal(st.word, 'needs you');
  assert.match(st.why, /clarify \(T-Q1\): Should retries cap at 2 or 3\?/);
  assert.match(drainRow([{ d, state: st }]), /^needs\tDRAIN · needs you · en-x · clarify \(T-Q1\): Should retries cap at 2 or 3\?$/);
  const detail = plain(liveDetail(d, st, { now: Date.parse('2026-11-05T04:20:00Z') }));
  assert.match(detail, /Inbox questions · 1\n {2}✋ T-Q1 \[clarify\] Should retries cap at 2 or 3\?/);
  const pane = plain(drainPane([{ d, state: st }], { grant: { file: 'batches/DRAIN-GRANT.md', workers: 2 } }));
  assert.match(pane, /clarify \(T-Q1\): Should retries cap at 2 or 3\?/);

  // Once the task lands, its question clears and the drain returns to waiting/working.
  const landed = record({
    ...d,
    attempts: [{ task: 'T-Q1', attempt: 1, outcome: 'landed', at: '2026-11-05T04:10:00Z' }],
    states: { order: [], states: [{ id: 'T-Q1', state: 'landed' }] },
  });
  assert.equal(openInboxQuestions(landed).length, 0);
  assert.equal(drainState(landed, { alive: true }).word, 'waiting');
});

test('drain view: quarantined tasks, tripwires, triple-axis budgets, and Socrates gate appear in pane and details', () => {
  const d = record({
    meta: {
      initiative: 'EN-X', pid: 4242, started: '2026-11-05T04:00:00Z', ticks: 4,
      limits: { workers: 2, budget_usd: 20, budget_tokens: 500000, budget_wall_minutes: 90, wall_clock_hours: 4, hard: true },
      quarantined: { 'T-QUAR': { reason: 'repeated_failure' } },
      socrates_gate: { ok: true },
    },
    attempts: [{ task: 'T-RUN', attempt: 1, outcome: 'live', at: '2026-11-05T04:10:00Z' }],
    states: {
      order: [],
      states: [
        { id: 'T-RUN', state: 'running' },
        { id: 'T-QUAR', state: 'blocked', step: 'quarantine', reasons: [{ code: 'quarantined', detail: 'repeated_failure (2 attempts)' }] },
      ],
    },
    log: [{ event: 'tripwire', task: 'T-QUAR', code: 'repeated_failure', detail: '2 consecutive failures' }],
  });
  assert.deepEqual(quarantinedTasks(d), ['T-QUAR']);
  assert.equal(tripwireEvents(d).length, 1);
  const st = drainState(d, { alive: true });
  const pane = plain(drainPane([{ d, state: st }], { grant: { file: 'batches/DRAIN-GRANT.md', workers: 2 } }));
  assert.match(pane, /1 quarantined · 1 tripwire/);
  const detail = plain(liveDetail(d, st, { now: Date.parse('2026-11-05T04:20:00Z') }));
  assert.match(detail, /⊘ T-QUAR +quarantined +✋ needs you repeated_failure \(2 attempts\)/);
  assert.match(detail, /Safety: 1 quarantined \(T-QUAR\) · 1 tripwire \(repeated_failure\)/);
  assert.match(detail, /Limits: budget 20 · tokens 0\/500000 · wall 90 m · wall clock 4 h · workers 2 · --hard on/);
  assert.match(detail, /Socrates gate: passed/);
  const endedDrain = record({
    ...d,
    meta: { ...d.meta, ended: '2026-11-05T05:00:00Z', ended_by: 'drained' },
    report: { ended: '2026-11-05T05:00:00Z', complete: false, spend_usd: 2, counts: { landed: 0, failed: 0, blocked: 1, pending: 0 }, landed: [], failed: [], blocked: [{ id: 'T-QUAR', reasons: [{ code: 'quarantined', detail: 'repeated_failure' }] }], pending: [] },
  });
  const rep = plain(reportDetail(endedDrain, drainState(endedDrain)));
  assert.match(rep, /⊘ quarantined: T-QUAR/);
  assert.match(rep, /⚠ tripwire repeated_failure \(T-QUAR\)/);
});

// BF-MX5UB2ZXDR6G: an ended drain whose initiative was closed still read "needs you" from an old pending mint.
test('R5: an ended drain whose initiative is DONE or WONTFIX reads complete, whatever its report left pending', async () => {
  for (const status of ['DONE', 'WONTFIX']) {
    const d = leftovers();
    d.meta.initiative = 'EN-X';
    d.report.pending.push({ id: 'I', title: 'old pending mint', minted_by: 'A' });
    d.report.counts.pending++;
    const [{ state }] = await judgeAll([d], () => [{ id: 'EN-X', status }, { id: 'I', status: 'TODO' }]);
    assert.equal(state.word, 'complete', status);
    assert.equal(state.why, 'initiative closed');
    assert.match(drainRow([{ d, state }]), /^idle\t/);
  }
  // An open initiative keeps the drain's leftovers in front of the operator.
  const open = leftovers();
  open.meta.initiative = 'EN-X';
  const [{ state }] = await judgeAll([open], () => [{ id: 'EN-X', status: 'TODO' }]);
  assert.equal(state.word, 'ended');
  // A backlog that cannot be read changes nothing.
  const [{ state: unread }] = await judgeAll([open], () => { throw new Error('backlog unreadable'); });
  assert.equal(unread.word, 'ended');
  assert.equal(unread.backlogError, 'backlog unreadable');
});


test('archived initiative closes ended drain', async () => {
  const d = record({
    meta: { initiative: 'EN-X', ended: 'x' },
    report: { complete: false, counts: { landed: 0, failed: 0, blocked: 0, pending: 1 },
      landed: [], failed: [], blocked: [], pending: [{ id: 'T-MISSING' }] },
  });
  const initiative = { id: 'EN-X', status: 'TODO', archived: true };
  const state = drainState(d, { byId: new Map([['EN-X', initiative]]) });
  assert.equal(state.word, 'complete');
  assert.equal(state.why, 'initiative closed');
  const judged = await judgeAll([d], () => [initiative]);
  assert.equal(drainRow(judged), 'idle\tDRAIN: an initiative, unattended · last en-x complete');

  const open = await judgeAll([d], () => [{ ...initiative, archived: false }]);
  assert.equal(open[0].state.word, 'ended');
  assert.equal(drainState(d).word, 'ended');
  assert.equal(drainState(d, { byId: new Map() }).word, 'ended');
  const unread = await judgeAll([d], () => { throw new Error('backlog unreadable'); });
  assert.equal(unread[0].state.word, 'ended');
  assert.equal(unread[0].state.backlogError, 'backlog unreadable');
});
