// Spoken tab cues (NF-MVFZLFHGDP7F): ops/tab_status.mjs speaks a tab's state change by its task's words and rings a
// bell in that tab: "<name> needs your input", "<name> has finished", "<name> has failed", "<name> has been merged".
// The pure rules are tested directly; the real watcher runs over fixture session records the way
// tests/ops-ui.test.mjs drives it, with a fake speaker (OPS_TAB_SPEAKER) that logs its argv and its start and end
// times, a file standing in for the tab's terminal device (--tty), a fake osascript for titles and focus and a fake
// gh for the merged watch. No real audio, terminal or GitHub call.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cueFor, GLYPH, spokenName, watch } from '../ops/tab_status.mjs';
import { ownedProcesses } from './helpers/owned-processes.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { spawnExited } from './helpers/child-status.mjs';

const OPS = fileURLToPath(new URL('../ops/', import.meta.url)).replace(/\/$/, '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const jsonl = (f) => read(f).trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));

// ── the speakable name (AC1) ──

test('spokenName: a task branch speaks its whole slug, never the code', () => {
  assert.equal(spokenName({ branch: 't-mveq1m3r4abc-resident-cleanup-fixture' }), 'resident cleanup fixture');
  assert.equal(spokenName({ branch: 'feat/t-mveq1m3r4abc-resident-cleanup-fixture' }), 'resident cleanup fixture');
  assert.equal(spokenName({ branch: 'feat/nf-mv8s57rusflf-dispatch-a-backlog-task-to-a-headless-claude' }), 'dispatch a backlog task to a headless claude', 'no 24-character cut');
  assert.equal(spokenName({ branch: 'fix/bf-mvkgnjkjhr6o-tab-title-glyph' }), 'tab title glyph');
});

test('spokenName: a label set by AGENT_LABEL speaks that label, its leading task code (and badge) removed', () => {
  assert.equal(spokenName({ label: 'Levy reminders by SMS', branch: 'feat/t-mveq1m3r4abc-other' }), 'Levy reminders by SMS', 'the label wins over the branch');
  assert.equal(spokenName({ label: 'T-MVEQ1M3R4ABC fix the parser' }), 'fix the parser');
  assert.equal(spokenName({ label: '💡 Levy reminders by SMS' }), 'Levy reminders by SMS', 'a brainstorm topic');
});

test('spokenName: the main checkout is "main checkout"', () => {
  assert.equal(spokenName({ branch: 'main', main: true }), 'main checkout');
  assert.equal(spokenName({ branch: 'staging', main: true, tool: 'codex' }), 'main checkout');
});

test('spokenName: any other branch speaks its words after the first /, without dates or long digit runs', () => {
  assert.equal(spokenName({ branch: 'chore/refresh-unblock-2026-10-24' }), 'refresh unblock');
  assert.equal(spokenName({ branch: 'fix/issue-12345-crash_on_start' }), 'issue crash on start');
  assert.equal(spokenName({ branch: 'docs/readme-v2' }), 'readme v2', 'short digit runs stay');
  assert.equal(spokenName({ branch: 'feat/p12-ops-features-unit-6' }), 'p12 ops features unit 6');
});

test('spokenName: a code-only branch, or nothing to say, falls back to the tool name', () => {
  assert.equal(spokenName({ branch: 'feat/t-mveq1m3r4abc', tool: 'claude' }), 'Claude');
  assert.equal(spokenName({ branch: 'chore/20261024', tool: 'codex' }), 'Codex');
  assert.equal(spokenName({ tool: 'codex' }), 'Codex');
});

// ── the sentence (AC2), one test per rule ──

const N = 'resident cleanup fixture';
test('cueFor: waiting needs your input', () => {
  assert.equal(cueFor({ previous: 'working', next: 'waiting', seenWorking: true, name: N }), `${N} needs your input`);
});
test('cueFor: idle needs your input only after the agent was seen working', () => {
  assert.equal(cueFor({ previous: 'working', next: 'idle', seenWorking: true, name: N }), `${N} needs your input`);
  assert.equal(cueFor({ previous: 'waiting', next: 'idle', seenWorking: false, name: N }), null);
});
test('cueFor: exited (code 0) has finished', () => {
  assert.equal(cueFor({ previous: 'idle', next: 'exited', seenWorking: true, name: N }), `${N} has finished`);
});
test('cueFor: failed has failed', () => {
  assert.equal(cueFor({ previous: 'working', next: 'failed', seenWorking: true, name: N }), `${N} has failed`);
});
test('cueFor: merged has been merged', () => {
  assert.equal(cueFor({ previous: 'exited', next: 'merged', seenWorking: true, name: N }), `${N} has been merged`);
});
test('cueFor: interrupted says nothing (the operator caused it)', () => {
  assert.equal(cueFor({ previous: 'working', next: 'interrupted', seenWorking: true, name: N }), null);
});
test('cueFor: the first state seen after launch says nothing', () => {
  for (const next of ['working', 'waiting', 'idle', 'exited', 'failed']) assert.equal(cueFor({ previous: null, next, seenWorking: false, name: N }), null, next);
});
test('cueFor: a repeat of the previous state says nothing', () => {
  for (const s of ['waiting', 'idle', 'exited', 'failed', 'merged']) assert.equal(cueFor({ previous: s, next: s, seenWorking: true, name: N }), null, s);
});
test('cueFor: working says nothing', () => {
  assert.equal(cueFor({ previous: 'waiting', next: 'working', seenWorking: true, name: N }), null);
});

// ── the real watcher (AC3 to AC5) ──

// A speaker that logs {argv, start, end} and takes STUB_SPEAK_MS to speak; a gh that answers the pull request's
// state from a list, one line per call, logging each call; an osascript that records titles and answers focus.
function fixture(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'tab-speech-')));
  // Each agent and watcher runs in a group of its own: the watcher's speaker, gh and osascript doubles write into
  // base, so the teardown ends and reaps every group before base goes (R3, tests/helpers/owned-processes.mjs).
  const track = ownedProcesses(t, base);
  const bin = join(base, 'bin'), sessions = join(base, 'sessions'), state = join(base, 'state');
  for (const d of [bin, sessions, state]) mkdirSync(d, { recursive: true });
  const write = (name, body) => { writeFileSync(join(bin, name), body); chmodSync(join(bin, name), 0o755); };
  write('speak', `#!${process.execPath}
const fs = require('fs'); const start = Date.now();
Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(process.env.STUB_SPEAK_MS || 50));
fs.appendFileSync(${JSON.stringify(join(base, 'spoken.jsonl'))}, JSON.stringify({ argv: process.argv.slice(2), start, end: Date.now() }) + '\\n');
`);
  write('osascript', `#!/bin/sh
printf '%s\\n' "$*" >> ${JSON.stringify(join(base, 'osascript.log'))}
case "$*" in
  *"focused terminal of selected tab"*) printf '%s\\n' "\${FOCUSED_TERM:-TERM-9}" ;;
esac
exit 0`);
  write('gh', `#!/bin/sh
printf '%s\\n' "$*" >> ${JSON.stringify(join(base, 'gh.log'))}
n=$(wc -l < ${JSON.stringify(join(base, 'gh.log'))} | tr -d ' ')
state=$(sed -n "\${n}p" ${JSON.stringify(join(base, 'gh-answers'))}); [ -n "$state" ] || state=$(tail -n 1 ${JSON.stringify(join(base, 'gh-answers'))})
printf '[{"number":7,"state":"%s"}]\\n' "$state"`);
  write('lsof', 'exit 0');
  // A watcher started with startDelayMs is held this long before its module runs: a slow start, as on a busy machine.
  const startDelay = join(base, 'start-delay.mjs');
  writeFileSync(startDelay, `if (process.argv[1]?.endsWith('tab_status.mjs')) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(process.env.STUB_START_DELAY_MS));\n`);
  const env = {
    ...hermeticEnv(),
    PATH: `${bin}:${process.env.PATH}`, HOME: base, ORBIT_STATE_DIR: state, OPS_CLAUDE_SESSIONS: sessions, OPS_TAB_POLL_MS: '40', // path-allow: zsh, git and node run the watcher with speech and terminal commands stubbed
    OPS_TAB_SPEAKER: join(bin, 'speak'), OPS_TAB_LANDING_MS: '150',
  };
  let n = 0;
  // One watcher over one sleeping stand-in agent; tty: the file the bell goes to.
  // agentLabel: what a launch's AGENT_LABEL would pass (the spoken name), else the name comes from cwd's branch.
  const watcher = ({ cwd = base, label = 'T-MVEQ1M3R4ABC resident cleanup', agentLabel = 'T-MVEQ1M3R4ABC resident cleanup fixture', extra = {}, startDelayMs = 0 } = {}) => {
    n += 1;
    const agent = spawn('sleep', ['60'], { stdio: 'ignore', detached: true }); track(agent.pid);
    const tty = join(base, `tty-${n}`), exitFile = join(base, `exit-${n}`);
    writeFileSync(tty, '');
    const held = startDelayMs ? { NODE_OPTIONS: `${env.NODE_OPTIONS ?? ''} --import=${startDelay}`.trim(), STUB_START_DELAY_MS: String(startDelayMs) } : {};
    const w = spawn(process.execPath, [join(OPS, 'tab_status.mjs'), 'watch', '--tool=claude', `--shell=${process.pid}`, `--pid=${agent.pid}`,
      `--cwd=${cwd}`, '--badge=🟠', `--label=${label}`, ...(agentLabel ? [`--agent-label=${agentLabel}`] : []), `--exit-file=${exitFile}`, `--term=TERM-${n}`, `--tty=${tty}`],
    { stdio: ['ignore', 'pipe', 'pipe'], detached: true, env: { ...env, ...held, ...extra } });
    track(w.pid);
    let out = '', gone = null;
    w.stdout.on('data', (d) => { out += d; }); w.stderr.on('data', (d) => { out += d; });
    const exited = new Promise((r) => w.on('exit', r));
    w.on('exit', (code, signal) => { gone = code ?? signal; });
    const status = (s) => writeFileSync(join(sessions, `${agent.pid}.json`), JSON.stringify({ pid: agent.pid, status: s }));
    const bells = () => read(tty).split('').filter((c) => c === '\x07').length;
    // This watcher's own titles, picked from the shared osascript log by the terminal id each title call names.
    const term = `TERM-${n}`, mark = `-e end run ${term} `;
    const titles = () => read(join(base, 'osascript.log')).split('\n').filter((l) => l.includes(mark)).map((l) => l.slice(l.indexOf(mark) + mark.length));
    // Readiness: wait until this watcher has shown its working title `count` times, so the status written next is a
    // change it sees rather than its first state. Bounded by `ms`, or by its exit, naming what it did show.
    const working = async (count = 1, ms = 8000) => {
      const shown = () => titles().filter((x) => x.includes(GLYPH.working)).length;
      for (const end = Date.now() + ms; shown() < count; await sleep(30)) {
        if (gone !== null || Date.now() > end) assert.fail(`${term} showed ${shown()} of ${count} working titles ${gone !== null ? `and exited (${gone})` : `within ${ms} ms`}; its titles ${JSON.stringify(titles())}; its output ${JSON.stringify(out)}`);
      }
    };
    return { agent, tty, exitFile, status, bells, exited, titles, working, output: () => out, term };
  };
  const spoken = () => jsonl(join(base, 'spoken.jsonl'));
  const until = async (fn, what, ms = 8000) => {
    for (const end = Date.now() + ms; !fn(); await sleep(30)) if (Date.now() > end) assert.fail(`waited for ${what}; spoken ${JSON.stringify(spoken())}`);
  };
  return { base, bin, env, watcher, spoken, until, osascript: () => read(join(base, 'osascript.log')), gh: () => read(join(base, 'gh.log')).trim().split('\n').filter(Boolean),
    answers: (...a) => writeFileSync(join(base, 'gh-answers'), `${a.join('\n')}\n`) };
}

test('the watcher speaks each cue through OPS_TAB_SPEAKER and rings one bell on the tab\'s terminal per cue, typing nothing', async (t) => {
  const fx = fixture(t);
  const w = fx.watcher();
  w.status('busy');
  await w.working();
  w.status('waiting');
  await fx.until(() => fx.spoken().length === 1, 'the first cue');
  w.status('busy');
  await w.working(2);
  w.status('idle');
  await fx.until(() => fx.spoken().length === 2, 'the second cue');
  writeFileSync(w.exitFile, '0\n');
  await fx.until(() => fx.spoken().length === 3, 'the third cue');
  assert.equal(await w.exited, 0);
  assert.deepEqual(fx.spoken().map((s) => s.argv), [['resident cleanup fixture needs your input'], ['resident cleanup fixture needs your input'], ['resident cleanup fixture has finished']]);
  assert.equal(w.bells(), 3, 'one BEL per cue, on the tab\'s own terminal device');
  assert.doesNotMatch(fx.osascript(), /input text|keystroke|key code/, 'no keystrokes and no Ghostty input text');
  assert.equal(w.output(), '');
});

test('OPS_TAB_SPEAK=off keeps the bell and drops the speech; OPS_TAB_VOICE passes -v', async (t) => {
  const fx = fixture(t);
  const quiet = fx.watcher({ extra: { OPS_TAB_SPEAK: 'off' } });
  quiet.status('busy');
  await quiet.working();
  quiet.status('waiting');
  await fx.until(() => quiet.bells() === 1, 'the bell');
  await sleep(200);
  assert.deepEqual(fx.spoken(), [], 'no speech');
  // BF-MVOYJJ4WSH0U: held at start, this watcher would see waiting first (and rightly say nothing) under a fixed wait;
  // its own working title is the readiness to publish waiting on.
  const voiced = fx.watcher({ agentLabel: '💡 Levy reminders by SMS', extra: { OPS_TAB_VOICE: 'Zoe (Premium)' }, startDelayMs: 400 });
  voiced.status('busy');
  await voiced.working();
  voiced.status('waiting');
  await fx.until(() => fx.spoken().length === 1, 'the voiced cue');
  assert.deepEqual(fx.spoken()[0].argv, ['-v', 'Zoe (Premium)', 'Levy reminders by SMS needs your input'], 'the voice, then the AGENT_LABEL name');
  assert.equal(voiced.bells(), 1);
});

test('readiness is per watcher: one that never shows working fails its wait by the deadline, naming what it showed', async (t) => {
  const fx = fixture(t);
  const ready = fx.watcher(), late = fx.watcher();
  ready.status('busy'); late.status('waiting');
  await ready.working();
  await fx.until(() => late.titles().length === 1, "the other watcher's waiting title");
  await assert.rejects(late.working(1, 300), (e) => {
    assert.match(e.message, /^TERM-2 showed 0 of 1 working titles within 300 ms; its titles \["🟠 🔴 ✋ T-MVEQ1M3R4ABC resident cleanup"\]/);
    return true;
  }, "another watcher's working title in the shared log does not make this one ready");
  assert.deepEqual(fx.spoken(), [], 'a first state cues nothing');
});

test('two watchers that cue at the same moment speak one after the other, through a lock under the Orbit state folder', async (t) => {
  const fx = fixture(t);
  const extra = { STUB_SPEAK_MS: '400' };
  const a = fx.watcher({ extra }), b = fx.watcher({ agentLabel: 'T-MVEQ1M3R4ABD other task', extra });
  a.status('busy'); b.status('busy');
  await Promise.all([a.working(), b.working()]);
  a.status('waiting'); b.status('waiting');
  await fx.until(() => fx.spoken().length === 2, 'both cues');
  const [x, y] = fx.spoken().sort((p, q) => p.start - q.start);
  assert.ok(x.end <= y.start, `the second speaker starts after the first ends: ${JSON.stringify([x, y])}`);
  assert.deepEqual(new Set([x.argv[0], y.argv[0]]), new Set(['resident cleanup fixture needs your input', 'other task needs your input']));
  // the speaker logs before it exits, and the watcher releases the lock on its exit: wait for that, not the log
  await fx.until(() => !existsSync(join(fx.env.ORBIT_STATE_DIR, 'tab-speech.lock')), 'the lock released');
});

test('with the speaker missing the watcher keeps going, rings the bell and writes no error to the tab', async (t) => {
  const fx = fixture(t);
  const w = fx.watcher({ extra: { OPS_TAB_SPEAKER: join(fx.base, 'no-such-speaker') } });
  w.status('busy');
  await w.working();
  w.status('waiting');
  await fx.until(() => w.bells() === 1, 'the bell');
  w.status('busy');
  await w.working(2);   // still retitling
  writeFileSync(w.exitFile, '1\n');
  await fx.until(() => w.bells() === 2, 'the failed bell');
  assert.equal(await w.exited, 0);
  assert.equal(w.output(), '', 'nothing on its stdout or stderr, so nothing in the tab');
});

test('the focused tab gets the bell but no speech; the focus lookup is stubbed, never osascript', async () => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'tab-speech-focus-')));
  try {
    const sessions = join(base, 'sessions'); mkdirSync(sessions);
    const tty = join(base, 'tty'); writeFileSync(tty, '');
    const agent = spawn('sleep', ['60'], { stdio: 'ignore' });
    const spoke = [], titles = [];
    let focusAsked = 0;
    const exitFile = join(base, 'exit');
    const status = (s) => writeFileSync(join(sessions, `${agent.pid}.json`), JSON.stringify({ status: s }));
    status('busy');
    const done = watch({ tool: 'claude', shell: process.pid, pid: agent.pid, cwd: base, badge: '🟠', label: 'T-MVEQ1M3R4ABC focus case', exitFile, term: 'TERM-1',
      tty, since: Date.now(), pollMs: 30, sources: { claude: sessions, codex: join(base, 'codex') }, landingMs: 100, speech: { on: true, speaker: 'unused', voice: '', lockDir: join(base, 'state') } },
    { setTitle: (_, title) => titles.push(title), focused: () => { focusAsked += 1; return 'TERM-1'; }, speak: async (argv) => { spoke.push(argv); },
      landing: () => null, pr: () => assert.fail('no gh for a tab with no upstream') });
    for (let i = 0; i < 100 && !titles.length; i++) await sleep(20);
    status('waiting');
    for (let i = 0; i < 100 && !read(tty).length; i++) await sleep(20);
    writeFileSync(exitFile, '0\n');
    await done;
    agent.kill();
    assert.equal(read(tty), '\x07\x07', 'a bell for the waiting cue and the finished cue');
    assert.deepEqual(spoke, [], 'the operator is looking at it: nothing spoken');
    assert.equal(focusAsked, 2, 'focus is read at each cue');
  } finally { rmSync(base, { recursive: true, force: true }); }
});

// A task worktree whose branch has an upstream on origin (a pushed branch is the only kind that can have a pull
// request), beside its main checkout.
function pushedBranch(fx, branch) {
  const main = join(fx.base, 'main'), wt = join(fx.base, 'wt'), origin = join(fx.base, 'origin.git');
  const env = { ...fx.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(fx.base, '.gitconfig') };
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = t\n\temail = t@example.invalid\n');
  for (const a of [['init', '-q', '--bare', origin], ['-C', origin, 'config', 'maintenance.auto', 'false'], ['-C', origin, 'config', 'gc.auto', '0'], ['init', '-q', '-b', 'main', main], ['-C', main, 'config', 'maintenance.auto', 'false'], ['-C', main, 'config', 'gc.auto', '0'], ['-C', main, 'commit', '-q', '--allow-empty', '-m', 'x'],
    ['-C', main, 'remote', 'add', 'origin', origin], ['-C', main, 'worktree', 'add', '-q', '-b', branch, wt], ['-C', wt, 'push', '-q', '-u', 'origin', branch]]) {
    assert.equal(spawnExited('git', a, { env }).status, 0, a.join(' '));
  }
  return wt;
}

test('merged: a finished tab whose branch has an open pull request keeps watching, cues merged once, then exits', async (t) => {
  const fx = fixture(t);
  const repo = pushedBranch(fx, 'feat/t-mveq1m3r4abc-resident-cleanup-fixture');
  fx.answers('OPEN', 'OPEN', 'MERGED');
  const w = fx.watcher({ cwd: repo, agentLabel: null });
  w.status('busy');
  await w.working();
  writeFileSync(w.exitFile, '0\n');
  assert.equal(await w.exited, 0, 'it exits once the merge is cued');
  assert.deepEqual(fx.spoken().map((s) => s.argv), [['resident cleanup fixture has finished'], ['resident cleanup fixture has been merged']]);
  assert.equal(fx.gh().length, 3, 'one gh call at exit, then one per OPS_TAB_LANDING_MS until MERGED');
  assert.match(fx.gh()[0], /^pr list --head feat\/t-mveq1m3r4abc-resident-cleanup-fixture --state all --json number,state/);
  assert.equal(w.bells(), 2);
});

test('merged: a pull request closed unmerged ends the watch with no cue; a branch with no upstream never asks gh', async (t) => {
  const fx = fixture(t);
  const repo = pushedBranch(fx, 'feat/t-mveq1m3r4abc-resident-cleanup-fixture');
  fx.answers('OPEN', 'CLOSED');
  const w = fx.watcher({ cwd: repo, agentLabel: null });
  w.status('busy');
  await w.working();
  writeFileSync(w.exitFile, '0\n');
  assert.equal(await w.exited, 0);
  assert.deepEqual(fx.spoken().map((s) => s.argv[0]), ['resident cleanup fixture has finished']);
  assert.equal(fx.gh().length, 2);
  spawnSync('git', ['-C', repo, 'branch', '--unset-upstream']);
  const v = fx.watcher({ cwd: repo, agentLabel: null });
  v.status('busy');
  await v.working();
  writeFileSync(v.exitFile, '0\n');
  assert.equal(await v.exited, 0);
  assert.equal(fx.gh().length, 2, 'no pushed branch, so no pull request to ask about');
});

test('the shell layer hands the watcher the tab\'s tty and AGENT_LABEL (source)', () => {
  const src = readFileSync(join(OPS, 'agents.zsh'), 'utf8');
  const tw = src.match(/^_tab_watch\(\) \{[^\n]*\n([\s\S]*?)^\}$/m)[1];
  assert.ok(tw.includes('${TTY:+--tty=$TTY}'), 'the agent shell\'s terminal device');
  assert.ok(tw.includes('${AGENT_LABEL:+--agent-label=$AGENT_LABEL}'), 'the label a launch set, for the spoken name');
});
