import './helpers/no-chain-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync, chmodSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { collect, format } from '../ops/agent_holds.mjs';
import { parseLive } from '../ops/backlog_view.mjs';
import * as attention from '../ops/for_you.mjs';
import { termForAction } from '../ops/help_view.mjs';
import { groupRows, navigation, reloadTarget } from '../ops/menu_sections.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { createHash } from 'node:crypto';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const NOW = 1_800_000_000_000;
const source = data => ({ capturedAt: NOW, available: true, data });
const agent = (tool = 'claude', pid = 101, extra = {}) => ({ key: `${tool}:${pid}`, tool, pid: String(pid),
  parent: '', kind: 'interactive', status: 'waiting', started: 100, processStarted: 100,
  session: `${tool}-session`, cwd: '/project/wt', name: '', ...extra });
const fixture = () => ({ project: '/project',
  agents: source({ agents: [agent(), agent('codex', 102)], worktrees: [{ path: '/project/wt', tasks: ['T-1'] }],
    holds: [{ key: 'claude:101', wt: '/project/wt', how: 'folder' }], processes: [] }),
  ledger: source({ rows: [{ id: 'T-1', title: 'A task' }] }),
  terminals: source([]), queue: source('fix 1 PR has red checks'), memory: source('20 20 0') });
const aggregate = (f = fixture(), now = NOW) => attention.aggregate(f, { now });
const plain = s => s.replace(/\x1b\[[0-9;]*m/g, '');
function temp(t) {
  const p = mkdtempSync(join(tmpdir(), 'for-you-'));
  t.after(() => rmSync(p, { force: true, recursive: true })); return p;
}

test('two providers, duplicate holds, root sessions and project scoping', () => {
  const f = fixture();
  f.agents.data.holds.push(...f.agents.data.holds);
  f.agents.data.agents.push(agent('codex', 103, { parent: 'codex:102' }), agent('claude', 104, { cwd: '/elsewhere' }));
  const result = aggregate(f);
  assert.equal(result.version, 1);
  assert.equal(result.capturedAt, NOW);
  assert.deepEqual(result.items.map(i => i.kind), ['agent', 'agent', 'merge-queue']);
  assert.equal(new Set(result.items.map(i => i.id)).size, 3);
  const rows = plain(attention.renderRows(result));
  assert.match(rows, /✋  Claude · T-1 waiting on you/);
  assert.match(rows, /✋  Codex · T-1 waiting on you/);
  assert.match(rows, /terminal unavailable/);
});

test('unknown task remains actionable; hostile label text is flattened and never executable', () => {
  const f = fixture();
  f.agents.data.worktrees[0].tasks = [];
  f.agents.data.agents[0].session = 'hostile\t\n$(touch evil)';
  f.agents.data.agents[0].name = 'bad\tlabel\n\x1b[31mtext\x1b]0;title\x07';
  const result = aggregate(f), row = result.items[0];
  assert.equal(row.taskId, null);
  assert.equal(row.terminalId, null);
  assert.match(row.id, /^__for_you_agent_[A-Za-z0-9_-]+__$/);
  assert.equal(attention.renderRows(result).split('\n').filter(Boolean).length, 3);
  assert.doesNotMatch(attention.renderRows(result), /\x1b\]0/);
});

test('queue only fix/stop; retired memory and morse sources produce no attention items', () => {
  for (const level of ['fix', 'stop', 'wait', 'busy', 'ready', 'unknown', 'stale', '']) {
    const f = fixture(); f.queue.data = `${level} summary`;
    assert.equal(aggregate(f).items.some(i => i.kind === 'merge-queue'), ['fix', 'stop'].includes(level), level);
  }
  const f = fixture();
  f.memory = source('20 20 1');
  f.morse = source({ host: null, questions: [{ id: 'q-1', class: 'ownership', items: [{ question: 'retired' }] }], transfers: [], failures: [], error: null });
  const result = aggregate(f);
  assert.equal(result.items.some(i => i.kind === 'memory' || i.kind?.startsWith('morse')), false);
});

test('freshness uses an injected clock: expired and failed sources are unavailable, never healthy', () => {
  assert.equal(aggregate(fixture(), NOW + 30_000).items.length, 3);
  const expired = aggregate(fixture(), NOW + 30_001);
  assert.deepEqual(expired.items, []);
  assert.equal(expired.freshness.agents.available, false);
  assert.equal(expired.freshness.queue.reason, 'expired');
  const f = fixture(); f.agents.available = false; f.queue.available = false;
  const failed = aggregate(f);
  assert.deepEqual(failed.items, []);
  assert.equal(failed.freshness.queue.available, false);
});

test('terminal join requires matching session/start identity; 9th non-last and 10th last tab hints', () => {
  for (const [index, total, hint] of [[1, 10, '⌘1'], [8, 10, '⌘8'], [9, 10, 'tab'], [9, 9, '⌘9'], [10, 10, '⌘9'], [10, 11, 'tab']]) {
    const f = fixture(), a = f.agents.data.agents[0];
    f.terminals.data = [{ agentKey: attention.agentIdentity(a), terminalId: 'term-1', tabIndex: index, tabCount: total }];
    assert.match(plain(attention.renderRows(aggregate(f))).split('\n')[0], new RegExp(`enter → ${hint}$`));
    f.terminals.data[0].shortcutUsable = false;
    assert.match(plain(attention.renderRows(aggregate(f))).split('\n')[0], /enter → tab$/, 'another or unknown window never advertises a shortcut');
    a.processStarted++;
    assert.equal(aggregate(f).items[0].terminalId, null, 'PID reuse invalidates the old mapping');
  }
});

test('clear-on-refresh removes waiting, exited, recovered queue and below-trigger memory rows', () => {
  const f = fixture();
  const before = aggregate(f);
  f.agents.data.agents[0].status = 'working'; f.agents.data.agents.pop(); f.queue.data = 'ready clear'; f.memory.data = '19 20 0';
  assert.deepEqual(aggregate(f).items, []);
  const regular = ['__backlog__\tBACKLOG', '__brainstorm__\tSEEDLING'];
  const first = groupRows(regular, attention.renderRows(before).trim().split('\n'));
  const next = groupRows(regular);
  assert.equal(navigation(first, { id: '__sep_for_you__' }), 'pos(3)');
  assert.equal(reloadTarget(first, first, before.items[0].id), '');
  assert.equal(reloadTarget(first, next, before.items[0].id), '__backlog__');
  assert.doesNotMatch(next.join('\n'), /FOR YOU/);
});

test('real agent-holds collector covers external sessions without watcher data and excludes child questions', t => {
  const base = temp(t), main = join(base, 'project'), wt = join(base, 'tree');
  const sessions = join(base, 'sessions'), procs = join(base, 'procs.json'), rollout = join(base, 'rollout-root.jsonl');
  mkdirSync(sessions); mkdirSync(main); mkdirSync(wt);
  writeFileSync(join(sessions, '101.json'), JSON.stringify({ sessionId: 'external', status: 'waiting', cwd: wt }));
  const ev = (type, payload) => JSON.stringify({ type, payload });
  writeFileSync(rollout, [ev('session_meta', { id: 'root', cwd: wt, source: 'cli' }),
    ev('event_msg', { type: 'task_started' }), ev('response_item', { type: 'function_call', name: 'request_user_input', call_id: 'q' })].join('\n'));
  const processes = [{ pid: 101, ppid: 1, args: 'claude', cwd: wt, started: 100 },
    { pid: 102, ppid: 1, args: 'codex', cwd: wt, started: 100, files: [rollout] }];
  writeFileSync(procs, JSON.stringify(processes));
  const live = parseLive(`WT\t${wt}\tfeature\t\n` + format(collect({ main, worktrees: [main, wt], env: {
    OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: sessions, OPS_CLAUDE_PROJECTS: join(base, 'projects') } })));
  const f = { project: main, agents: source(live) };
  assert.deepEqual(aggregate(f).items.map(i => i.tool), ['claude', 'codex']);
  assert.match(aggregate(f).items[1].agentKey, /:root$/);
  assert.ok(aggregate(f).items.every(i => i.agentKey.includes('100')));
  processes[1].started = 200; writeFileSync(procs, JSON.stringify(processes));
  const changed = parseLive(`WT\t${wt}\tfeature\t\n` + format(collect({ main, worktrees: [main, wt], env: {
    OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: sessions, OPS_CLAUDE_PROJECTS: join(base, 'projects') } })));
  assert.notEqual(aggregate({ ...f, agents: source(changed) }).items[1].id, aggregate(f).items[1].id);
});

test('publication and plain cached pane tolerate unknown fields, missing snapshots, and never write the project', t => {
  const cache = temp(t), f = fixture(); f.futureField = { anything: true };
  attention.publish(cache, aggregate(f));
  const saved = JSON.parse(readFileSync(join(cache, 'for_you.json'), 'utf8'));
  assert.equal(readFileSync(join(cache, 'for_you.rows'), 'utf8'), attention.renderRows(saved));
  const r = spawnExited('sh', [join(ROOT, 'ops/ops_view.sh'), 'pane', cache, saved.items[0].id], {
    encoding: 'utf8', env: hermeticEnv({ NO_COLOR: '1', OPS_NOW_MS: String(NOW) }) });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /waiting on you/); assert.doesNotMatch(r.stdout, /\x1b/);
  attention.publish(cache, aggregate({}, NOW));
  assert.equal(readFileSync(join(cache, 'for_you.rows'), 'utf8'), '');
  assert.equal(existsSync(join(cache, 'project')), false);
});

test('publication includes bounded attention panes and source availability in the same generation', t => {
  const cache = temp(t), f = fixture(), first = aggregate(f);
  writeFileSync(join(cache, 'pane.size'), '60 18\n');
  attention.publish(cache, first);
  for (const item of first.items) {
    const file = join(cache, `pane.${item.id}`), text = readFileSync(file, 'utf8');
    assert.equal(text, attention.renderPreview(first, item.id, {}, { width: 60, height: 18, now: NOW }));
    assert.equal(text.trimEnd().split('\n').length, 18);
  }
  for (const key of ['__backlog__', '__worktrees__']) {
    assert.equal(readFileSync(join(cache, `unavailable.${key}`), 'utf8'), '');
  }
  attention.publish(cache, aggregate(f, NOW + attention.MAX_AGE + 1));
  assert.equal(existsSync(join(cache, `pane.${first.items[0].id}`)), false, 'removed rows cannot show old detail');
  assert.match(readFileSync(join(cache, 'pane.unavailable'), 'utf8'), /Attention snapshot unavailable/);
  for (const key of ['__backlog__', '__worktrees__']) {
    assert.match(readFileSync(join(cache, `unavailable.${key}`), 'utf8'), /snapshot unavailable/);
  }
  writeFileSync(join(cache, 'pane.size'), '24 12\n');
  attention.publish(cache, first);
  assert.equal(readFileSync(join(cache, `pane.${first.items[0].id}`), 'utf8'),
    attention.renderPreview(first, first.items[0].id, {}, { width: 24, height: 12, now: NOW }), 'reappearing row and resize use the new publication');
  assert.equal(readFileSync(join(cache, 'unavailable.__backlog__'), 'utf8'), '', 'recovery clears the stale message');
});

test('a cold cache shows the loading spinner; a failed or expired local source says so (orbit#172)', t => {
  const cache = temp(t), f = fixture();
  const pane = key => spawnExited('sh', [join(ROOT, 'ops/ops_view.sh'), 'pane', cache, key], {
    encoding: 'utf8', env: hermeticEnv({ NO_COLOR: '1', OPS_NOW_MS: String(NOW) }) });
  // Before the first local collection ends there is no agents source at all: nothing has failed yet.
  const { agents, ...cold } = f;
  const missing = aggregate(cold);
  assert.equal(missing.freshness.agents.reason, 'missing');
  attention.publish(cache, missing);
  for (const key of ['__backlog__', '__worktrees__']) {
    assert.equal(readFileSync(join(cache, `unavailable.${key}`), 'utf8'), '', key);
    const r = pane(key); assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /building the (BACKLOG|WORKTREES) preview/);
    assert.doesNotMatch(r.stdout, /snapshot unavailable/);
  }
  const message = 'Local snapshot unavailable; waiting for a local refresh.\n';
  for (const [reason, snapshot] of [
    ['failed', aggregate({ ...f, agents: { capturedAt: NOW, available: false, data: null } })],
    ['expired', aggregate(f, NOW + attention.MAX_AGE + 1)]]) {
    assert.equal(snapshot.freshness.agents.reason, reason);
    attention.publish(cache, snapshot);
    for (const key of ['__backlog__', '__worktrees__']) {
      assert.equal(readFileSync(join(cache, `unavailable.${key}`), 'utf8'), message, `${reason} ${key}`);
      assert.equal(pane(key).stdout, message, `${reason} ${key}`);
    }
  }
});

test('terminal mapping joins live shell birth and session, rejects stale shell records and closed terminals', () => {
  const a = agent(), live = { agents: [a], processes: [{ pid: 101, ppid: 90, started: 100 }, { pid: 90, ppid: 1, started: 80 }] };
  const tabs = [{ terminalId: 'right', tabIndex: 9, tabCount: 10 }];
  const records = { 90: { terminalId: 'right', started: 80 } };
  assert.equal(attention.terminalMappings(live, tabs, records)[0].agentKey, attention.agentIdentity(a));
  assert.deepEqual(attention.terminalMappings(live, [], records), []);
  records[90].started = 79;
  assert.deepEqual(attention.terminalMappings(live, tabs, records), []);
  records[90].started = 80; live.processes[0].started = 200;
  assert.deepEqual(attention.terminalMappings(live, tabs, records), [], 'agent birth must match the process snapshot too');
});

const NO_ZSH = spawnSync('zsh', ['--version']).status !== 0;
const shell = (body, env = {}) => spawnExited('zsh', ['-f', '-c', body], { encoding: 'utf8', timeout: 60_000,
  env: { ...withoutOrbitEnv(), ...env, ORBIT_HOME: ROOT, OPS_DIR: join(ROOT, 'ops') } });

test('worker clock is an epoch millisecond integer in a real zsh', { skip: NO_ZSH }, () => {
  const before = Date.now(), r = shell('zmodload zsh/datetime; source "$OPS_DIR/ops_menu.zsh"; _ops_now');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout.trim(), /^\d+$/);
  assert.ok(Number(r.stdout) >= before && Number(r.stdout) <= Date.now());
});

test('cache worker wiring keeps one local collection, separate remote cadence and publication before menu generation', () => {
  const menu = readFileSync(join(ROOT, 'ops/ops_menu.zsh'), 'utf8');
  assert.match(menu, /_OPS_LOCAL_POLL=10/);
  assert.match(menu, /_OPS_RECHECK=60/);
  assert.match(menu, /_ops_local_collect/);
  const state = menu.split('_ops_menu_state() {')[1].split('\n}\n')[0];
  assert.ok(state.indexOf('_ops_state_request') >= 0 && state.indexOf('_ops_state_request') < state.indexOf('menu.gen'));
  assert.doesNotMatch(menu, /_ops_for_you_watch/);
  const backlog = readFileSync(join(ROOT, 'ops/backlog.zsh'), 'utf8').split('_backlog_pane() {')[1];
  assert.match(backlog, /bc=\$1\/backlog/);
  assert.doesNotMatch(readFileSync(join(ROOT, 'ops/ops_view.sh'), 'utf8').split('\n').filter(l => !l.startsWith('#')).join('\n'), /agent_holds|_backlog_live|lsof|git fetch/);
});

test('real cache worker continues local refresh across failed fetch, expires a slow collector, and clears recovery', { skip: NO_ZSH }, t => {
  const cache = temp(t), events = join(cache, 'events');
  writeFileSync(join(cache, 'clock'), String(NOW));
  writeFileSync(join(cache, 'input.json'), JSON.stringify(fixture()));
  const r = shell(`
    zmodload zsh/datetime
    source "$OPS_DIR/ops_menu.zsh"
    _ops_now() { cat "$CACHE/clock"; }
    _ops_pane_width() { print 100; }
    _ops_cache_put() { :; }
    _ops_update_put() { :; }
    _ops_badge() { :; }
    _ops_tree() { print "$1"; }
    _ops_menu_state() { node "$OPS_DIR/for_you.mjs" publish "$CACHE" "$(_ops_now)"; }
    _ops_remote_collect() { print remote >> "$EVENTS"; return 1; }
    _ops_local_collect() {
      print "local $2" >> "$EVENTS"
      if [[ ! -e "$CACHE/once" ]]; then
        touch "$CACHE/once"
        cp "$CACHE/input.json" "$1/sources.json"
      elif [[ ! -e "$CACHE/slow" ]]; then
        touch "$CACHE/slow"
        while true; do command sleep 0.1; done
      elif [[ ! -e "$CACHE/failed" ]]; then
        touch "$CACHE/failed"; return 1
      else print '{"agents":{"available":false},"memory":{"available":false}}' > "$1/sources.json"; fi
    }
    sleep() {
      command sleep 0.05
      local n=$(<"$CACHE/clock"); (( n += 1000 )); print $n > "$CACHE/clock"
      if (( n == ${NOW + 32000} )); then cp "$CACHE/for_you.json" "$CACHE/expired.json"; fi
      (( n < ${NOW + 110000} ))
    }
    _ops_cache_build "$CACHE"
  `, { CACHE: cache, EVENTS: events, ORBIT_MAIN: cache });
  assert.equal(r.status, 0, r.stderr);
  const log = readFileSync(events, 'utf8').trim().split('\n');
  assert.equal(log.filter(l => l === 'remote').length, 2, '60-second remote schedule survives failures');
  const locals = log.filter(l => l.startsWith('local ')).map(l => Number(l.slice(6)));
  assert.ok(locals.length >= 4, log.join('\n'));
  assert.ok(locals[2] - locals[1] >= 25_000, 'only one collector runs during the slow attempt');
  assert.deepEqual(JSON.parse(readFileSync(join(cache, 'expired.json'))).items, []);
  assert.equal(readFileSync(join(cache, 'for_you.rows'), 'utf8'), '');
});

test('plain output and input-only red for attention through the real CLI', t => {
  const cache = temp(t);
  mkdirSync(join(cache, 'local')); writeFileSync(join(cache, 'local/sources.json'), JSON.stringify(fixture()));
  for (const color of [true, false]) {
    const r = spawnExited(process.execPath, [join(ROOT, 'ops/for_you.mjs'), 'publish', cache, String(NOW)], {
      encoding: 'utf8', env: hermeticEnv({ FORCE_COLOR: '1', NO_COLOR: color ? '' : '1' }) });
    assert.equal(r.status, 0, r.stderr);
    const rows = readFileSync(join(cache, 'for_you.rows'), 'utf8');
    if (color) { assert.match(rows, /\x1b\[38;2;247;118;142m/); assert.doesNotMatch(rows, /\x1b\[38;2;(?:255;158;100|187;154;247)m/); }
    else assert.doesNotMatch(rows, /\x1b/);
  }
});

test('WORKTREES focus validates the recorded session and shell birth before invoking Ghostty', { skip: NO_ZSH }, t => {
  const cache = temp(t), tabs = join(cache, 'tabs'); mkdirSync(tabs);
  const a = agent(), facts = join(cache, 'facts');
  const records = () => `AGENT\t${a.key}\t${a.tool}\t${a.pid}\t\tinteractive\twaiting\t100\t/project/wt\t\t\t${a.session}\t${a.processStarted}\t[]\nPROCESS\t101\t90\t100\nPROCESS\t90\t1\t80\n`;
  writeFileSync(facts, records()); writeFileSync(join(tabs, '90'), 'recorded-id');
  writeFileSync(join(tabs, '90.start'), new Date(80_000).toString());
  const target = JSON.stringify({ agentKey: attention.agentIdentity(a), terminalId: 'recorded-id' });
  const fn = '_wt_agent_go() {' + readFileSync(join(ROOT, 'ops/agents.zsh'), 'utf8').split('_wt_agent_go() {')[1].split('\n}\n')[0] + '\n}';
  const run = extra => shell(`${fn}
    _agent_holds() { cat "$FACTS"; }
    _in_ghostty() { return 0; }
    osascript() { print -r -- "$argv[-1]" >> "$CALLS"; [[ -z $CLOSED ]]; }
    _wt_agent_go '' "$TARGET"
  `, { FACTS: facts, TARGET: target, CALLS: join(cache, 'calls'), _OPS_TABS: tabs, ...extra });
  assert.equal(run().status, 0);
  assert.equal(readFileSync(join(cache, 'calls'), 'utf8'), 'recorded-id\n');
  a.processStarted = 200; writeFileSync(facts, records());
  assert.match(run().stdout, /unavailable/);
  assert.equal(readFileSync(join(cache, 'calls'), 'utf8'), 'recorded-id\n', 'PID reuse never focuses');
  a.processStarted = 100; a.session = 'replacement'; writeFileSync(facts, records());
  assert.match(run().stdout, /unavailable/);
  assert.equal(readFileSync(join(cache, 'calls'), 'utf8'), 'recorded-id\n', 'session reuse never focuses');
  a.session = 'claude-session'; writeFileSync(facts, records());
  assert.match(run({ CLOSED: '1' }).stdout, /Ghostty terminal is unavailable/);
});

test('BACKLOG retains ledger, live and criterion marks; local transaction shares them with FOR YOU and WORKTREES', { skip: NO_ZSH }, t => {
  const base = temp(t), main = join(base, 'project'), wt = join(base, 'tree'), cache = join(base, 'cache');
  mkdirSync(cache);
  for (const dir of [main, wt]) {
    mkdirSync(join(dir, 'scripts'), { recursive: true });
    const init = spawnExited('git', ['init', '-q', '-b', 'staging', dir], { encoding: 'utf8' }); hermeticGit(dir);
    assert.equal(init.status, 0, init.stderr);
    adoptFixture(dir);
    writeFileSync(join(dir, 'scripts/backlog.sh'), '#!/bin/sh\ncat data.json\n'); chmodSync(join(dir, 'scripts/backlog.sh'), 0o755);
    writeFileSync(join(dir, 'data.json'), JSON.stringify({ ok: true, data: [{ id: 'T-1', title: 'Snapshot task', status: 'IN_PROGRESS',
      acceptance_criteria: [{ id: 'AC1', done: dir === wt }] }] }));
  }
  const digest = dir => createHash('sha256').update(spawnSync('find', [dir, '-type', 'f', '-exec', 'cat', '{}', ';'], { encoding: 'utf8' }).stdout).digest('hex');
  const before = [digest(main), digest(wt)];
  const records = `WT\t${wt}\tfeat/t-1\tT-1\nAGENT\tclaude:101\tclaude\t101\t\tinteractive\twaiting\t100\t${wt}\t\t\troot\t100\t[]\nHOLD\t${wt}\tclaude:101\tfolder\n`;
  writeFileSync(join(base, 'records'), records);
  const r = shell(`
    zmodload zsh/datetime
    source "$OPS_DIR/ops_menu.zsh"
    source "$OPS_DIR/backlog.zsh"
    _backlog_live_records() { cat "$RECORDS"; }
    _ghostty_tabs() { return 1; }
    _ops_preview() { if [[ $1 == __memory__ ]]; then print '20 20 0' > "$2/memory.count"; print Memory; else node "$OPS_DIR/for_you.mjs" worktrees "$2"; fi; }
    _ops_menu_state() { node "$OPS_DIR/for_you.mjs" publish "$1" ${NOW}; }
    _OPS_TABS="$CACHE/tabs"; mkdir -p "$_OPS_TABS" "$CACHE/.local-test"
    _ops_local_collect "$CACHE/.local-test" ${NOW}
    _ops_local_publish "$CACHE" "$CACHE/.local-test"
  `, { ORBIT_MAIN: main, ORBIT_BACKLOG_CLI: 'scripts/backlog.sh', ORBIT_BASE: 'staging',
    ORBIT_BACKLOG_DIR: 'docs/backlog', CACHE: cache, RECORDS: join(base, 'records'), OPS_NOW_MS: String(NOW) });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(join(cache, 'backlog/ledger.json')));
  const live = JSON.parse(readFileSync(join(cache, 'backlog/live.json')));
  assert.equal(live.marks['T-1'].criteria[0].done, true);
  const snapshot = JSON.parse(readFileSync(join(cache, 'for_you.json')));
  assert.equal(snapshot.items[0].taskId, 'T-1');
  assert.match(readFileSync(join(cache, 'pane.__worktrees__'), 'utf8'), /claude waiting/);
  assert.deepEqual([digest(main), digest(wt)], before, 'views and collection write nothing in the project');
});

test('root sessions in a shared background daemon stay distinct; child questions never create attention', t => {
  const base = temp(t), sessions = join(base, 'sessions'), main = join(base, 'project'), wt = join(base, 'tree');
  mkdirSync(sessions); mkdirSync(main); mkdirSync(wt);
  const ev = (type, payload) => JSON.stringify({ type, payload });
  const files = ['root-a', 'root-b', 'child'].map(id => {
    const f = join(base, `rollout-${id}.jsonl`);
    writeFileSync(f, [ev('session_meta', { id, cwd: wt, source: id === 'child' ? { subagent: { parent_thread_id: 'root-a' } } : 'cli' }),
      ev('event_msg', { type: 'task_started' }), ev('response_item', { type: 'function_call', name: 'request_user_input', call_id: 'q' })].join('\n'));
    return f;
  });
  const procs = join(base, 'processes.json');
  writeFileSync(procs, JSON.stringify([{ pid: 102, ppid: 1, args: 'codex app-server', cwd: main, started: 100, files }]));
  const data = parseLive(`WT\t${wt}\tbranch\t\n` + format(collect({ main, worktrees: [main, wt], env: {
    OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: sessions, OPS_CLAUDE_PROJECTS: join(base, 'projects') } })));
  const result = aggregate({ project: main, agents: source(data) });
  assert.equal(result.items.length, 2);
  assert.ok(result.items.some(i => i.agentKey.endsWith(':root-a')));
  assert.ok(result.items.some(i => i.agentKey.endsWith(':root-b')));
  writeFileSync(procs, JSON.stringify([{ pid: 102, ppid: 1, args: 'codex app-server', cwd: main, started: 100, files },
    { pid: 103, ppid: 90, args: 'codex', cwd: wt, started: 100 }, { pid: 104, ppid: 91, args: 'codex', cwd: wt, started: 100 }]));
  const ambiguous = parseLive(`WT\t${wt}\tbranch\t\n` + format(collect({ main, worktrees: [main, wt], env: {
    OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: sessions, OPS_CLAUDE_PROJECTS: join(base, 'projects') } })));
  assert.ok(ambiguous.agents.filter(a => a.sessions.length).every(a => a.kind === 'bg'), 'same-folder TUIs cannot prove which terminal owns a daemon session');
});

test('stale Claude registry after PID reuse is unavailable even when a new shell mapping exists', t => {
  const base = temp(t), sessions = join(base, 'sessions'), wt = join(base, 'tree');
  mkdirSync(sessions); mkdirSync(wt);
  const procs = join(base, 'procs.json');
  writeFileSync(procs, JSON.stringify([{ pid: 101, ppid: 90, args: 'claude', cwd: wt, started: 200 }]));
  writeFileSync(join(sessions, '101.json'), JSON.stringify({ pid: 101, sessionId: 'old-session', status: 'waiting', startedAt: 100_000, cwd: wt }));
  const data = parseLive(`WT\t${wt}\tfeature\t\n` + format(collect({ main: base, worktrees: [base, wt], env: {
    OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: sessions, OPS_CLAUDE_PROJECTS: join(base, 'projects') } })));
  assert.deepEqual(aggregate({ project: base, agents: source(data) }).items, []);
});

test('first completed local snapshot and later refresh preserve focus', t => {
  const cache = temp(t), snapshot = aggregate(), regular = ['__backlog__\tBACKLOG', '__brainstorm__\tSEEDLING'];
  const rows = groupRows(regular, attention.renderRows(snapshot).trim().split('\n')).join('\n');
  mkdirSync(join(cache, 'local')); writeFileSync(join(cache, 'local/sources.json'), '{}');
  writeFileSync(join(cache, 'menu.on'), rows);
  const restore = key => spawnSync('sh', [join(ROOT, 'ops/ops_view.sh'), 'restore', cache, '__backlog__', '7', join(cache, 'menu.on')], {
    encoding: 'utf8', env: hermeticEnv({ FZF_KEY: key }) }).stdout;
  assert.equal(restore(''), '');
  assert.equal(restore(''), '', 'later refresh also preserves focus');
  assert.equal(restore('down'), '', 'operator navigation wins');
});

test('overlapping interactive BACKLOG collections feed their own completed records to the consumer', { skip: NO_ZSH }, t => {
  const cache = temp(t);
  const r = shell(`
    source "$OPS_DIR/backlog.zsh"
    _backlog_live_records() {
      print -r -- "AGENT $COLLECTION"
      if [[ $COLLECTION == first ]]; then
        touch "$CACHE/first-started"
        local gate_deadline=$(( SECONDS + 70 )); while [[ ! -e "$CACHE/second-started" && -d "$CACHE" ]] && (( SECONDS < gate_deadline )); do sleep 0.01; done; [[ -e "$CACHE/second-started" ]] || exit 1
      else touch "$CACHE/second-started"; sleep 0.1; fi
      print -r -- "HOLD $COLLECTION"
    }
    node() { cat > "$CACHE/$COLLECTION.seen"; }
    COLLECTION=first _backlog_live "$CACHE" & first=$!
    local gate_deadline=$(( SECONDS + 70 )); while [[ ! -e "$CACHE/first-started" && -d "$CACHE" ]] && (( SECONDS < gate_deadline )); do sleep 0.01; done; [[ -e "$CACHE/first-started" ]] || exit 1
    COLLECTION=second _backlog_live "$CACHE" & second=$!
    wait "$first"; wait "$second"
  `, { CACHE: cache });
  assert.equal(r.status, 0, r.stderr);
  for (const name of ['first', 'second']) assert.equal(readFileSync(join(cache, `${name}.seen`), 'utf8'), `AGENT ${name}\nHOLD ${name}\n`);
});

// T-MWSLKL8D2YLQ: FOR YOU and HOME's NEEDS YOU show a drain from one parse of <cache>/drain.row.
const publishWith = (t, drainRow, { queue = 'ready' } = {}) => {
  const cache = temp(t);
  if (drainRow !== null) writeFileSync(join(cache, 'drain.row'), drainRow);
  writeFileSync(join(cache, 'pane.size'), '120 40\n');
  const f = { ...fixture(), agents: source({ agents: [], worktrees: [], holds: [], processes: [] }), queue: source(queue) };
  attention.publish(cache, aggregate(f));
  const rows = readFileSync(join(cache, 'for_you.rows'), 'utf8').split('\n').filter(Boolean);
  const home = plain(readFileSync(join(cache, 'pane.__home__'), 'utf8'));
  return { cache, rows, home, homeDrain: home.split('\n').find(line => /DRAIN · /.test(line)) };
};

test("FOR YOU: a drain that needs you gets a row, as HOME's NEEDS YOU does", t => {
  for (const label of ['DRAIN · 4 need you', 'DRAIN · stalled · en-1 · the loop is gone', 'DRAIN · unreadable · en-1 · drain.json could not be read']) {
    const { rows, homeDrain } = publishWith(t, `needs\t${label}\n`, { queue: 'fix check' });
    assert.deepEqual(rows.map(row => row.split('\t')[0]), ['__for_you_mq__', '__for_you_drain__'], label);
    assert.equal(plain(rows[1]).split('\t')[1].trim(), `✋  ${label}`);
    assert.ok(homeDrain?.includes(label), `HOME lists ${label}`);
  }
  const cache = temp(t);
  writeFileSync(join(cache, 'drain.row'), 'needs\tDRAIN · 4 need you\n');
  const f = { ...fixture(), agents: source({ agents: [], worktrees: [], holds: [], processes: [] }) };
  const snapshot = aggregate(f);
  assert.deepEqual(snapshot.items.map(i => i.kind), ['merge-queue']);
  attention.publish(cache, snapshot);
  const rows = readFileSync(join(cache, 'for_you.rows'), 'utf8').split('\n').filter(Boolean);
  assert.equal(rows.length, 2);
  assert.equal(rows[1].split('\t')[0], '__for_you_drain__');
  assert.match(plain(groupRows(['__backlog__\tBACKLOG'], rows).join('\n')), /FOR YOU {2}2 waiting/);
  // Input red, through the real CLI with colour on.
  mkdirSync(join(cache, 'local')); writeFileSync(join(cache, 'local/sources.json'), JSON.stringify(f));
  const r = spawnExited(process.execPath, [join(ROOT, 'ops/for_you.mjs'), 'publish', cache, String(NOW)], {
    encoding: 'utf8', env: hermeticEnv({ FORCE_COLOR: '1', NO_COLOR: '' }) });
  assert.equal(r.status, 0, r.stderr);
  assert.match(readFileSync(join(cache, 'for_you.rows'), 'utf8'), /^__for_you_drain__\t {2}\x1b\[1;38;2;247;118;142m✋ {2}DRAIN · 4 need you/m);
});

test('BF-MX5X08Z9PSOO: no DRAIN row unless drain.row says needs, and HOME agrees', t => {
  const none = { live: 'live\tDRAIN · working · en-1 · 3/7 landed\n', holding: 'holding\tDRAIN · holding · en-1 · usage\n',
    stopping: 'stopping\tDRAIN · stopping · en-1\n', idle: 'idle\tDRAIN: an initiative, unattended\n',
    ended: 'idle\tDRAIN · ended · en-1 · 2 blocked, 1 pending\n',
    missing: null, empty: '', 'no tab': 'needs DRAIN · 4 need you\n', 'no label': 'needs\t\n' };
  for (const [name, text] of Object.entries(none)) {
    const { rows, homeDrain } = publishWith(t, text);
    assert.deepEqual(rows, [], name);
    assert.equal(homeDrain, undefined, `HOME: ${name}`);
  }
  const shown = publishWith(t, 'needs\tDRAIN · 4 need you\n');
  assert.equal(shown.rows.length, 1);
  assert.match(shown.homeDrain, /DRAIN · 4 need you/);
});

test('FOR YOU: the DRAIN row opens the drain list and HOME points at it', { skip: NO_ZSH }, t => {
  const { cache, rows, homeDrain } = publishWith(t, 'needs\tDRAIN · 4 need you\n');
  assert.equal(rows[0].split('\t')[0], '__for_you_drain__');
  assert.match(homeDrain, /DRAIN · 4 need you +↓ FOR YOU/);
  assert.equal(termForAction('__for_you_drain__'), 'DRAIN');
  // Enter: the menu's own dispatch, with the view stubbed, for FOR YOU's row and WORK's.
  const menu = readFileSync(join(ROOT, 'ops/ops_menu.zsh'), 'utf8');
  const dispatch = menu.match(/^  case \$\{sel%%\$'\\t'\*\} in\n[\s\S]*?^  esac$/m)?.[0];
  assert.ok(dispatch, 'ops_menu.zsh dispatches the selected row');
  for (const id of ['__for_you_drain__', '__drain__']) {
    const r = spawnExited('zsh', ['-f', '-c', `_ops_drain_view() { print drain-list }; _ops_terminal() { print terminal }\nrun() {\n${dispatch}\n}\nsel="$1"; run`, 'zsh', `${id}\tDRAIN`], {
      encoding: 'utf8', env: hermeticEnv({}) });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, 'drain-list\n', id);
  }
  // Preview: DRAIN's own pane.
  writeFileSync(join(cache, 'pane.__drain__'), "DRAIN's pane\n");
  const preview = spawnExited('sh', [join(ROOT, 'ops/ops_view.sh'), 'pane', cache, '__for_you_drain__'], {
    encoding: 'utf8', env: hermeticEnv({ NO_COLOR: '1' }) });
  assert.equal(preview.status, 0, preview.stderr);
  assert.equal(preview.stdout, "DRAIN's pane\n");
});


test('a FOR YOU row with a wide symbol is cut to the width it is given', () => {
  const cells = s => [...s].reduce((n, ch) => n + (ch === '✋' ? 2 : 1), 0);
  const snapshot = { items: [
    { id: 'agent', kind: 'agent', provider: 'codex', title: 'question '.repeat(40) },
    { id: 'drain', kind: 'drain', label: 'question '.repeat(40).trim() },
  ] };
  const labels = width => plain(attention.renderRows(snapshot, { width })).trimEnd().split('\n').map(row => row.split('\t').slice(1).join('\t'));
  for (const width of [30, 60, 120]) {
    for (const row of labels(width)) {
      assert.ok(cells(row) <= width, `${width}: ${cells(row)}: ${row}`);
      assert.ok(row.endsWith('…'), row);
    }
  }
  for (const item of snapshot.items) {
    const uncut = plain(attention.renderRows({ items: [item] })).trimEnd().split('\t').slice(1).join('\t');
    const exact = plain(attention.renderRows({ items: [item] }, { width: cells(uncut) })).trimEnd().split('\t').slice(1).join('\t');
    assert.equal(exact, uncut, 'an exact fit stays whole');
    assert.ok(!exact.endsWith('…'));
  }
});

test('FOR YOU: worktree needs a decision count comes from the cleanup cache row', t => {
  const cache = temp(t), snapshot = aggregate();
  writeFileSync(join(cache, 'for_you.json'), JSON.stringify(snapshot));
  for (const [value, expected] of [['3\n', true], ['0\n', false], ['unavailable\n', false], ['', false]]) {
    writeFileSync(join(cache, 'worktrees.row'), value);
    const text = plain(attention.main(['pane', cache, '__home__', '50', '140'], { now: NOW }));
    if (expected) assert.match(text, /3 worktrees need a decision · resume or archive.*WORKTREES/);
    else assert.doesNotMatch(text, /needs? a decision/);
  }
  const source = readFileSync(join(ROOT, 'ops/ops_menu.zsh'), 'utf8');
  assert.match(source, /_wt_clean --decision-count > "\$c\/.worktrees.row.tmp"/);
  assert.match(source, /_ops_worktrees_watch "\$_OPS_CACHE"/);
  assert.match(source, /for job in .*\$_OPS_WORKTREER/);
});


test('FOR YOU: decision collector publishes independently of the fast local snapshot', { skip: NO_ZSH }, t => {
  const cache = temp(t), source = readFileSync(join(ROOT, 'ops/ops_menu.zsh'), 'utf8');
  const put = source.match(/^_ops_worktrees_put\(\) \{[\s\S]*?^\}/m)[0];
  for (const [collector, expected] of [['print 2', '2'], ['return 1', 'unavailable']]) {
    const r = shell(`${put}
_wt_clean() { ${collector}; }
_ops_menu_state() { cat "$1/worktrees.row" > "$1/published"; }
_ops_worktrees_put "$CACHE"`, { CACHE: cache });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(readFileSync(join(cache, 'published'), 'utf8').trim(), expected);
    assert.equal(existsSync(join(cache, '.worktrees.row.tmp')), false);
  }
});

test('unreadable lanes are named up to a bound, then counted (orbit#172)', async () => {
  const { lanesUnavailable, lanesRow, lanesText } = await import('../ops/lane_status.mjs');
  const unknown = n => Array.from({ length: n }, (_, i) => ({ task: `T-AAAAAAAAAAA${i}`, verdict: 'unknown', needs_operator: true, reason: 'run.json is missing' }));
  const five = lanesUnavailable(unknown(5));
  assert.equal(five.split('; ').length, 5);
  assert.doesNotMatch(five, /more/);
  const many = lanesUnavailable(unknown(230));
  assert.equal(many, `${five}; +225 more`);
  assert.equal(lanesUnavailable({ rows: unknown(6) }), `${five}; +1 more`);
  assert.equal(lanesRow(unknown(230)), `needs\tlanes: unavailable · ${many}`);
  assert.equal(lanesText(unknown(230)), `lanes: unavailable · ${many}`);
  assert.equal(lanesUnavailable({ unavailable: many, rows: unknown(230) }), many, 'a collected summary is not bounded twice');
});

test('BF-MX5X08Z9PSOO: the failed-lanes preview names the reason', async () => {
  const { lanesText } = await import('../ops/lane_status.mjs');
  const rows = [
    { task: 'BF-A', verdict: 'failed', needs_operator: true, pr: 158, reason: 'dispatch: recovery-held',
      run: 'launched-run', worktree: join(homedir(), 'worktrees', 'a') },
    { task: 'BF-LONG', verdict: 'crashed', needs_operator: true },
  ];
  const [title, header, first, second] = plain(lanesText(rows)).split('\n');
  assert.equal(title, 'lanes: failed lanes');
  const labels = ['Task', 'Verdict', 'PR', 'Reason', 'Run', 'Worktree'];
  const offsets = labels.map(label => header.indexOf(label));
  assert.deepEqual(header.split(/ {2,}/), labels);
  const cells = line => offsets.map((at, i) => line.slice(at, offsets[i + 1]).trimEnd());
  assert.deepEqual(cells(first), ['BF-A', 'failed', '#158', 'dispatch: recovery-held', 'launched-run', '~/worktrees/a']);
  assert.deepEqual(cells(second), ['BF-LONG', 'crashed', 'none', 'none', 'none', 'none']);
  const snapshot = aggregate({ agents: source({ agents: [] }), ledger: source({ rows: [] }) });
  const pane = plain(attention.renderPreview(snapshot, '__for_you_lanes__',
    { lanes: 'needs\t2 tasks with failed lanes', live: { lanes: rows } }, { width: 74, height: 30 }));
  for (const text of ['#158', 'dispatch: recovery-held', 'launched-run', '~/worktrees/a', 'lane: filter', 'ctrl-o resumes']) {
    assert.ok(pane.includes(text), pane);
  }
});

test('FOR YOU counts failed lanes', async t => {
  const { lanesRow } = await import('../ops/lane_status.mjs');
  const lanes = [
    { task: 'EN-AAAAAAAAAAA1', verdict: 'failed', needs_operator: true, run: 'run-a', worktree: '/fixture/a' },
    { task: 'EN-BBBBBBBBBBB2', verdict: 'crashed', needs_operator: true, run: 'run-b', worktree: '/fixture/b' },
    { task: 'EN-CCCCCCCCCCC3', verdict: 'unlanded', needs_operator: true, run: 'run-c', worktree: '/fixture/c' },
    { task: 'EN-DDDDDDDDDDD4', verdict: 'failed', needs_operator: false },
    { task: 'EN-EEEEEEEEEEE5', verdict: 'failed', needs_operator: true, orphaned: true },
  ];
  const cache = temp(t); mkdirSync(join(cache, 'backlog'));
  writeFileSync(join(cache, 'backlog/live.json'), JSON.stringify({ lanes }));
  writeFileSync(join(cache, 'lanes.row'), lanesRow(lanes));
  writeFileSync(join(cache, 'pane.size'), '120 40');
  const snapshot = aggregate({ agents: source({ agents: [] }), ledger: source({ rows: [] }) });
  attention.publish(cache, snapshot);
  const row = plain(readFileSync(join(cache, 'for_you.rows'), 'utf8'));
  assert.match(row, /^__for_you_lanes__\t.*3 tasks with failed lanes/m);
  assert.equal(row.split('\n').filter(Boolean).length, 1);
  assert.match(plain(readFileSync(join(cache, 'pane.__home__'), 'utf8')), /3 tasks with failed lanes/);
  assert.match(readFileSync(join(cache, 'pane.__for_you_lanes__'), 'utf8'), /run-a/);
  assert.equal(termForAction('__for_you_lanes__'), 'BACKLOG');
  assert.equal(lanesRow(lanes.map(v => ({ ...v, needs_operator: false }))), '');
  for (const failure of [{ unavailable: 'cannot read dispatch' }, [{ verdict: 'unknown', needs_operator: true, task: 'EN-AAAAAAAAAAA1', reason: 'exit.json unreadable' }]]) {
    const row = lanesRow(failure);
    writeFileSync(join(cache, 'lanes.row'), row);
    attention.publish(cache, snapshot);
    assert.match(plain(readFileSync(join(cache, 'for_you.rows'), 'utf8')), /lanes: unavailable/);
    assert.match(plain(readFileSync(join(cache, 'pane.__home__'), 'utf8')), /lanes: unavailable/);
    assert.match(row, /cannot read dispatch|exit.json unreadable/);
    assert.match(plain(readFileSync(join(cache, 'pane.__for_you_lanes__'), 'utf8')), /cannot read dispatch|exit.json unreadable/);
  }
  const expired = attention.withLanes(snapshot, 'needs\t3 tasks with failed lanes', NOW + attention.MAX_AGE + 1);
  assert.match(plain(attention.renderRows(expired)), /lanes: unavailable.*expired/);
  const menu = readFileSync(join(ROOT, 'ops/ops_menu.zsh'), 'utf8');
  assert.match(menu, /__for_you_lanes__\)[\s\S]*?OPS_BACKLOG_LENS=flight OPS_BACKLOG_QUERY='lane:'/);
  const backlog = readFileSync(join(ROOT, 'ops/backlog.zsh'), 'utf8');
  assert.match(backlog, /lens=\$\{2:-\$\{OPS_BACKLOG_LENS:-ready\}\}/);
  assert.match(backlog, /--query="\$\{OPS_BACKLOG_QUERY:-\}"/);
});

test('FOR YOU failed lanes opens the existing filtered BACKLOG chooser', { skip: NO_ZSH }, t => {
  const menu = readFileSync(join(ROOT, 'ops/ops_menu.zsh'), 'utf8');
  const dispatch = menu.match(/^  case \$\{sel%%\$'\\t'\*\} in\n[\s\S]*?^  esac$/m)?.[0];
  assert.ok(dispatch);
  const r = spawnExited('zsh', ['-f', '-c', `_ops_run() { print -r -- "$1 $2 $OPS_BACKLOG_LENS $OPS_BACKLOG_QUERY"; }\nrun() {\n${dispatch}\n}\nsel=__for_you_lanes__; run`], { encoding: 'utf8', env: hermeticEnv({}) });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'BACKLOG _ops_backlog flight lane:\n');
});
