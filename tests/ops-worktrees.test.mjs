// Ops → WORKTREES, map and clean up in one view (docs/OPS-MENU.md, "WORKTREES").
// MAP and CLEAN UP scanned the same worktrees twice, drew them in two renderers that disagreed (wt_map.py
// kept its own cut-down copy of the clean-up verdict), and enter on CLEAN UP removed worktrees with no
// look first. One row now opens one view, and only a key inside it cleans:
//   worktrees row opens the view   one row, its label, and enter removing nothing
//   clean key re-judges            c runs the unchanged _wt_clean (fetch, fresh judgement), then reloads;
//                                  n runs the dry run
//   trunk band                     the trunk line, unlanded and parked branches, the main checkout's
//                                  behind count; per worktree the folder it sits inside and its open tabs
//   tab warns only when active     a tab or shell is a plain line; a non-agent process still running in
//                                  an eligible worktree is a warning that never stops the clean
//   one judge                      every ✓ and ✗ comes from _wt_clean's records, and wt_map.py is gone
//   wt map opens the view          the alias, and wt clean / wt clean -n printing what they always did
//   keeps menu uplift              the cached pane with its summary, and the clean key's progress and toast
//   preview ages survive a vanishing worktree   _wt_times and _age print - and no error for a worktree the clean
//                                  removes while the view's preview still scans it
// Each zsh contract has source assertions and runs the real functions against a throwaway fixture
// wherever zsh exists, including the Ubuntu PR shards and post-submit macOS. The renderer
// (clean_view.mjs) and ops_view.sh run everywhere.
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { band, openIn, parse, render, visibleWidth } from '../ops/clean_view.mjs';
import { agentRows } from '../ops/agent_rows.mjs';
import * as cleanView from '../ops/clean_view.mjs';
import { decisionFacts } from '../ops/wt_snapshot.mjs';
import { context as guardContext, judge as guardJudge } from '../plugin/lib/rule-guard.mjs';
import { backgroundLabel, headlessOrigin } from '../ops/agent_labels.mjs';
import * as resume from '../ops/stranded_resume.mjs';

import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { readPidFile } from './helpers/pid-file.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { readerClock } from './helpers/reader-clock.mjs';
import { localePs } from './helpers/locale-ps.mjs';
import { localeLsof, lsofNames } from './helpers/locale-lsof.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { fixturePriority, recoverTrash } from './helpers/trash-recovery.mjs';
import { waitForResidentCleanup } from './helpers/resident-cleanup.mjs';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { ownedProcesses } from './helpers/owned-processes.mjs';
import { readPs, waitForExit } from './helpers/probe.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { SWEEP_WAIT_MS, withTransition } from '../plugin/lib/worktree-owner.mjs';

// The fixture project's base branch, for the views rendered in this process (the shell exports it for its own).
process.env.ORBIT_BASE = 'staging';
/** A child's environment: hermeticEnv, the same base, then extra. */
const childEnv = (extra = {}) => hermeticEnv({ ORBIT_BASE: 'staging', ...extra });
const OPS = fileURLToPath(new URL('../ops/', import.meta.url)).replace(/\/$/, '');
const AGENTS = join(OPS, 'agents.zsh');
const VIEW = join(OPS, 'ops_view.sh');
const RENDER = join(OPS, 'clean_view.mjs');
const read = (f) => readFileSync(f, 'utf8');
const SRC = read(AGENTS);
const MENU = read(join(OPS, 'ops_menu.zsh'));
const onPath = (bin) => spawnSync('sh', ['-c', `command -v ${bin}`]).status === 0;
const NO_ZSH = onPath('zsh') ? false : 'zsh is not installed here (the CI runner); the source-level tests pin this contract';
const plain = (s) => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
const nap = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const LABEL = 'WORKTREES: map and clean up';
const TITLE = 'worktrees: map and clean up';

test('codex daemon task is not Agent View: WORKTREES row tips', () => {
  for (const tool of ['codex', 'claude']) {
    const facts = parse(`AGENT\t${tool}:42\t${tool}\t42\t\tbg\tworking\t0\t/w/task\t\t\nHOLD\t/w/task\t${tool}:42\tchild\t0\t`);
    const tip = cleanView.rowAction({ path: '/w/task', blockers: [] }, facts).tip;
    if (tool === 'codex') {
      assert.match(tip, /Codex.*codex agents/);
      assert.doesNotMatch(tip, /Agent View|claude agents/);
    } else assert.match(tip, /Agent View \(claude agents\)/);
  }
});

test('codex daemon task is not Agent View: shell navigation and fallback', { skip: NO_ZSH }, t => {
  const fx = fixture(t), dir = fx.wt('daemon');
  for (const tool of ['codex', 'claude']) {
    const holds = `AGENT\t${tool}:42\t${tool}\t42\t\tbg\tworking\t0\t${dir}\t\t\nHOLD\t${dir}\t${tool}:42\tchild\t0\t`;
    for (const target of [{ path: dir, agent: `${tool}:42` }, { path: dir }]) {
      const token = Buffer.from(JSON.stringify(target)).toString('base64url');
      const r = fx.run(`_wt_view_action goto ${token}`, { holds });
      assert.equal(r.status, 0, r.stderr);
      if (tool === 'codex') {
        assert.match(r.stdout, /Codex.*codex agents/);
        assert.doesNotMatch(r.stdout, /Agent View|claude agents/);
      } else assert.match(r.stdout, /Agent View \(claude agents\)/);
    }
  }
  const token = Buffer.from(JSON.stringify({ path: dir })).toString('base64url');
  const missing = fx.run(`_wt_view_action goto ${token}`);
  assert.match(missing.stdout, /No live agent tab/);
  assert.doesNotMatch(missing.stdout, /Agent View|claude agents/);
});

test('codex daemon task is not Agent View: shell messages share provider labels', () => {
  assert.match(body(SRC, '_wt_agent_go'), /agent_labels\.mjs.*background.*"\$tool"/);
  assert.doesNotMatch(body(SRC, '_wt_agent_go') + body(SRC, '_wt_view_action'), /Agent View|claude agents/);
});

test('origin: headless run providers override the shared Claude worktree path', { skip: NO_ZSH }, t => {
  const fx = fixture(t);
  for (const provider of ['claude', 'codex', 'mirror', 'antigravity']) {
    const dir = fx.wt(provider), run = join(fx.main, '.orbit', 'dispatch', provider);
    mkdirSync(run, { recursive: true });
    writeFileSync(join(run, 'run.json'), JSON.stringify({ provider, worktree: dir, started: '2026-01-01T00:00:00Z' }));
    const before = read(join(run, 'run.json'));
    const r = fx.run(`_wt_origin '${dir}'`);
    assert.equal(read(join(run, 'run.json')), before, 'origin lookup leaves the record unchanged');
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), `${provider} headless`);
  }
  assert.doesNotMatch(SRC, /bg = background Claude session/);
});

test('origin: missing or malformed records never infer a provider from the path', { skip: NO_ZSH }, t => {
  const fx = fixture(t), dir = fx.wt('unknown');
  assert.equal(fx.run(`_wt_origin '${dir}'`).stdout.trim(), 'bg');
  const run = join(fx.main, '.orbit', 'dispatch', 'broken');
  mkdirSync(run, { recursive: true });
  writeFileSync(join(run, 'run.json'), '{broken');
  const r = fx.run(`_wt_origin '${dir}'`);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), 'bg');
});

test('origin: configured state, newest run and unknown providers are explicit', { skip: NO_ZSH }, t => {
  const fx = fixture(t), dir = fx.wt('reused'), state = join(fx.base, 'state');
  for (const [id, provider, started] of [['old', 'codex', '2026-01-01'], ['new', 'mirror', '2026-02-01']]) {
    const run = join(state, 'dispatch', id);
    mkdirSync(run, { recursive: true });
    writeFileSync(join(run, 'run.json'), JSON.stringify({ provider, worktree: dir, started }));
  }
  const r = fx.run(`_wt_origin '${dir}'`, { env: { ORBIT_STATE_DIR: state } });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), 'mirror headless');
  writeFileSync(join(state, 'dispatch', 'new', 'run.json'), JSON.stringify({ provider: 'future', worktree: dir, started: '2026-02-01' }));
  assert.equal(headlessOrigin(state, dir), 'headless unknown');
  assert.equal(headlessOrigin(state, fx.wt('unrelated')), '');
  assert.equal(backgroundLabel(''), 'background session (provider unknown)');
  assert.match(backgroundLabel('mirror'), /Mirror.*orbit dispatch status/);
  assert.match(backgroundLabel('antigravity'), /Antigravity.*orbit dispatch status/);
  assert.match(backgroundLabel('chain'), /chain.*orbit status/);
});

// These catch missing navigation, treating pushed work as local, and dropping restore context.
test('worktree actions: live agents navigate, idle dirty or unpushed trees resume, other rows explain why', () => {
  assert.equal(typeof cleanView.rowAction, 'function');
  const wt = { path: '/w/one', branch: 'feat/one', blockers: [{ kind: 'dirty', detail: '1 0' }] };
  const agent = { key: 'codex:42', tool: 'codex', pid: '42', cwd: '/w/one', kind: 'interactive' };
  const facts = { agents: new Map([[agent.key, agent]]), holds: new Map(), procs: [] };
  const go = cleanView.rowAction(wt, { ...facts, holds: new Map([['one', { wt: wt.path, key: agent.key }]]) });
  assert.equal(go.kind, 'goto');
  assert.equal(go.agent.key, 'codex:42');
  assert.match(go.tip, /enter.*tab/i);
  assert.match(go.tip, /cannot resume.*live agent/i);
  assert.equal(cleanView.rowAction(wt).kind, 'resume');
  const clean = { ...wt, blockers: [] };
  assert.equal(cleanView.rowAction(clean, { unpushed: 2 }).kind, 'resume');
  assert.match(cleanView.rowAction(clean, { unpushed: 0 }).tip, /cannot resume.*no uncommitted or unpushed/i);
  assert.match(cleanView.rowAction(null).tip, /cannot resume/i);
  const job = { ...wt, blockers: [{ kind: 'job', detail: 'job-1' }, ...wt.blockers] };
  assert.match(cleanView.rowAction(job).tip, /Agent View.*job-1/);
  assert.equal(cleanView.rowAction(job).kind, 'goto');
  const bg = { ...agent, tool: 'claude', kind: 'bg' };
  assert.match(cleanView.agentAction(bg).tip, /background.*Agent View/i);
});

test('worktree actions: restore bar names conversation age, handoff or task record and fresh', () => {
  assert.equal(typeof cleanView.rowAction, 'function');
  const wt = { path: '/w/one', branch: 'feat/one', blockers: [{ kind: 'dirty' }] };
  for (const [context, pattern] of [
    [{ source: 'conversation', engine: 'codex', session: 'thread-id', at: 1999992800 }, /r.*codex conversation.*thread-id.*2h ago/i],
    [{ source: 'handoff', handoff: 'Saved next step' }, /r.*handoff\.md/i],
    [{ source: 'task' }, /r.*task record/i],
  ]) {
    const action = cleanView.rowAction(wt, { context, now: 2000000000 });
    assert.match(action.tip, pattern);
    assert.match(action.tip, /R.*fresh/);
  }
});

test('worktree actions: terminal mapping follows agent ancestry, never a sibling process or a title', () => {
  assert.equal(typeof cleanView.agentAction, 'function');
  const agent = { key: 'codex:42', tool: 'codex', pid: '42', cwd: '/w/one', kind: 'interactive' };
  const procs = [{ pid: '42', ppid: '11' }, { pid: '11', ppid: '1' }, { pid: '12', ppid: '1' }];
  assert.equal(cleanView.agentAction(agent, { procs, terminals: new Map([['11', 'term-uuid']]) }).terminal, 'term-uuid');
  assert.equal(cleanView.agentAction(agent, { procs, terminals: new Map([['12', 'other-term']]) }).terminal, null);
});

test('worktree actions: active folder holder wins over an old by-path hold and background agents never inherit a tab', () => {
  const outer = { key: 'codex:10', tool: 'codex', pid: '10', status: 'done', kind: 'interactive' };
  const inner = { key: 'codex:42', tool: 'codex', pid: '42', status: 'working', kind: 'interactive' };
  const wt = { path: '/w/one', blockers: [{ kind: 'rest', detail: outer.key }, { kind: 'agent', detail: 'codex (pid 42)' }] };
  const facts = { agents: new Map([[outer.key, outer], [inner.key, inner]]), holds: new Map([
    ['old', { wt: wt.path, key: outer.key, how: 'cd', at: 1 }],
    ['active', { wt: wt.path, key: inner.key, how: 'folder', at: 2 }],
  ]) };
  assert.equal(cleanView.rowAction(wt, facts).agent.key, 'codex:42');
  assert.equal(cleanView.agentAction({ ...inner, kind: 'bg' }, { procs: [{ pid: '42', ppid: '11' }], terminals: new Map([['11', 'launcher-tab']]) }).terminal, null);
});

test('worktree actions: machine row targets cover the worktree facts and agent headings without changing verdicts', () => {
  const text = 'WT\t/w/one\tfeat/one\t0\t\t\t\t\t\tdirty\x1f1 0\n';
  const rendered = render({ text, tips: true, actions: true, width: 100, git: () => '' });
  const rows = rendered.split('\n').map(r => r.split('\t'));
  const selected = rows.find(r => plain(r[1] || '').includes('└─ feat/one'));
  assert.equal(selected?.length, 3);
  assert.deepEqual(JSON.parse(Buffer.from(selected[2], 'base64url')), { path: '/w/one' });
  const files = rows.find(r => plain(r[1] || '').includes('✗ files'));
  assert.equal(files[2], selected[2]);
  assert.match(selected[0], /task record/);
  assert.deepEqual(verdicts(lines(rendered)), { eligible: [], kept: ['feat/one'] });
});

// body(src, name): a top-level zsh function's body, "name() {" up to the next line that is just "}".
function body(src, name) {
  const m = src.match(new RegExp(`^${name}\\(\\) \\{[^\\n]*\\n([\\s\\S]*?)^\\}$`, 'm'));
  assert.ok(m, `defines ${name}()`);
  return m[1];
}

// The view's rows ("<tip><TAB><line>") as plain lines, and the eligible and kept names in them.
const lines = (rows) => rows.split('\n').map((r) => plain(r.includes('\t') ? r.split('\t')[1] : r));
function verdicts(ls) {
  const e = ls.findIndex((l) => /^ELIGIBLE NOW \(\d+\)/.test(l)), k = ls.findIndex((l) => /^KEPT \(\d+\)/.test(l));
  assert.ok(e >= 0 && k > e, `the view has ELIGIBLE NOW then KEPT:\n${ls.join('\n')}`);
  const eligible = ls.slice(e + 1, k).map((l) => l.match(/^ {2}✓ (\S+)/)?.[1]).filter(Boolean);
  const kept = ls.slice(k + 1).map((l) => l.match(/^(?:[│ ]  )*[├└]─ (\S+)/)?.[1]).filter(Boolean);
  return { eligible: eligible.sort(), kept: kept.sort() };
}
// The worktrees `wt clean -n` would remove, from its per-worktree lines.
const wouldRemove = (out) => [...plain(out).matchAll(/\] (\S+)(?: \(detached\))? +✓ would remove/g)].map((m) => m[1]).sort();

// bindOf(argv, key): the fzf action a picker binds to key, e.g. "execute(...)+reload-sync(...)".
const bindOf = (argv, key) => argv.find((a) => a.startsWith(`--bind=${key}:`))?.slice(`--bind=${key}:`.length);
// The shell command inside one action of a bind: execute(...) or reload-sync(...).
const actionCmd = (bind, action) => bind.match(new RegExp(`${action}\\(([^)]*)\\)`))?.[1];

// A main checkout on staging with a bare origin and a second clone that lands commits on it, worktrees
// under <main>/.claude/worktrees, fake fzf (logs {argv, stdin}; on the Ops menu it picks the row named in
// PICK once, everything else is esc), fake claude and gh, and zsh runs of agents.zsh with the live-agent
// probes replaced by fixture data.
function fixture(t, { ownProcesses = false } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-worktrees-')));
  const recoveryGroups = [];
  // Register group teardown before the fixture's resident cleanup and directory removal.
  const track = ownProcesses ? ownedProcesses(t, base, { remove: () => {} }) : undefined;
  t.after(async () => {
    await waitForResidentCleanup({ groups: recoveryGroups });
    try { rmSync(base, { recursive: true, force: true, maxRetries: 3 }); } catch { /* the trash sweep may race us */ }
  });
  const home = join(base, 'home'), main = join(base, 'main'), origin = join(base, 'origin.git'), other = join(base, 'other'), bin = join(base, 'bin');
  for (const d of [home, bin, join(base, 'tmp'), join(main, 'scripts')]) mkdirSync(d, { recursive: true });
  writeFileSync(join(home, '.gitconfig'), '[user]\n\tname = Ops Test\n\temail = ops@example.invalid\n[init]\n\tdefaultBranch = staging\n');
  const env = {
    PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, HOME: home, TMPDIR: join(base, 'tmp'), TERM_PROGRAM: '', // path-allow: git and zsh exercise the scratch worktree commands with provider stubs
    ORBIT_MAIN: main, ORBIT_WT: join(base, 'wt'), ORBIT_IDEAS: join(base, 'ideas'),
    GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1', OPS_LOG: join(base, 'calls.jsonl'),
    OPS_PROGRESS_TTY: '/dev/null', OPS_ACTIVITY_LOG: join(base, 'activity.log'), OPS_PICKED: join(base, 'picked'), COLUMNS: '110',
    OPS_ASSUME_TTY: '1',   // the fake fzf draws nothing, so the view need not wait for a terminal
    OPS_PROCS: join(base, 'processes.json'), OPS_MERGED_FIXTURE: join(base, 'merged.json'), OPS_NO_SIGNAL: '1',   // no process is ever signalled here
  };
  writeFileSync(env.OPS_PROCS, '[]');
  const git = (...a) => {
    const r = spawnExited('git', a, { env, encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`);
    return r.stdout.trim();
  };
  const script = (path, text) => { writeFileSync(path, text); chmodSync(path, 0o755); };
  script(join(bin, 'fzf'), `#!${process.execPath}\nconst fs = require('fs');\nconst argv = process.argv.slice(2);\n` +
    "const stdin = fs.readFileSync(0, 'utf8');\n" +
    "fs.appendFileSync(process.env.OPS_LOG, JSON.stringify({ tool: 'fzf', argv, stdin }) + '\\n');\n" +
    "if (argv.includes('--border-label= Ops ') && process.env.PICK && !fs.existsSync(process.env.OPS_PICKED)) {\n" +
    "  fs.writeFileSync(process.env.OPS_PICKED, '');\n" +
    "  const row = stdin.split('\\n').find((l) => l.startsWith(process.env.PICK + '\\t'));\n" +
    "  if (row) { process.stdout.write(row + '\\n'); process.exit(0); }\n}\nprocess.exit(130);\n");
  script(join(bin, 'claude'), `#!${process.execPath}\nrequire('fs').appendFileSync(process.env.OPS_LOG, JSON.stringify({ tool: 'claude', argv: process.argv.slice(2) }) + '\\n');\nconsole.log('[]');\n`);
  // no open PRs, merged PRs from OPS_MERGED_FIXTURE, and never the network
  script(join(bin, 'gh'), '#!/bin/sh\ncase "$*" in *"--state merged"*) cat "$OPS_MERGED_FIXTURE" 2>/dev/null || echo "[]" ;;\n*) echo "[]" ;; esac\n');
  writeFileSync(join(main, '.gitignore'), '.claude/\n.orbit/\n');
  adoptFixture(main, { backlog: false });
  git('init', '-q', '-b', 'staging', main); hermeticGit(main);
  git('-C', main, 'add', '.');
  git('-C', main, 'commit', '-q', '-m', 'fixture');
  git('init', '-q', '--bare', '-b', 'staging', origin); hermeticGit(origin);
  git('-C', main, 'remote', 'add', 'origin', origin);
  git('-C', main, 'push', '-q', 'origin', 'staging');
  git('-C', main, 'fetch', '-q', 'origin');
  git('clone', '-q', '--no-hardlinks', '-b', 'staging', origin, other); hermeticGit(other);
  const wt = (k) => join(main, '.claude', 'worktrees', k);
  // add(k, {branch, detached, commit}): a worktree from origin/staging, optionally with one commit of its own
  const add = (k, { branch = `chore/${k}`, detached = false, commit = false } = {}) => {
    if (detached) git('-C', main, 'worktree', 'add', '-q', '--detach', wt(k), 'origin/staging');
    else git('-C', main, 'worktree', 'add', '-q', '-b', branch, wt(k), 'origin/staging');
    if (commit) git('-C', wt(k), 'commit', '-q', '--allow-empty', '-m', `work in ${k}`);
    return wt(k);
  };
  // land(branch): merge a branch into origin/staging from the other clone, so only a fetch shows it here
  const land = (branch) => {
    git('-C', main, 'push', '-q', origin, `${branch}:refs/heads/${branch}`);
    git('-C', other, 'fetch', '-q', 'origin', branch);
    git('-C', other, 'merge', '-q', '--ff-only', 'FETCH_HEAD');
    git('-C', other, 'push', '-q', 'origin', 'staging');
  };
  // advance(n): n new commits on origin/staging from the other clone (not fetched here)
  const advance = (n) => {
    git('-C', other, 'pull', '-q', '--ff-only');
    for (let i = 0; i < n; i++) git('-C', other, 'commit', '-q', '--allow-empty', '-m', `incoming ${i}`);
    git('-C', other, 'push', '-q', 'origin', 'staging');
  };
  const run = (text, { roots = '', sessions = '', holds = '', jobs = '', tabs = '', procs = '', realProcs = false, env: extra = {}, launch = spawnExited } = {}) => launch('zsh', ['-f', '-c', [
    `source ${JSON.stringify(AGENTS)}`,
    '_agent_roots() { [[ -n $STUB_ROOTS ]] && print -r -- "$STUB_ROOTS"; return 0; }',
    '_bg_sessions() { [[ -n $STUB_SESSIONS ]] && print -r -- "$STUB_SESSIONS"; return 0; }',
    '_agent_holds() { [[ -n $STUB_HOLDS ]] && print -r -- "$STUB_HOLDS"; return 0; }',
    '_agent_jobs() { [[ -n $STUB_JOBS ]] && print -r -- "$STUB_JOBS"; return 0; }',
    '_ghostty_tabs() { [[ -n $STUB_TABS ]] && print -r -- "$STUB_TABS"; return 0; }',
    realProcs ? '' : '_wt_procs() { [[ -n $STUB_PROCS ]] && print -r -- "$STUB_PROCS"; return 0; }',
    '_wt_signal() { return 1; }', '_wt_alive() { return 1; }', '_wt_whois() { return 1; }',   // wt clean ends no real process
    text,
  ].join('\n')], {
    cwd: main, encoding: 'utf8', timeout: 90_000,
    env: { ...env, STUB_ROOTS: roots, STUB_SESSIONS: sessions, STUB_HOLDS: holds, STUB_JOBS: jobs, STUB_TABS: tabs, STUB_PROCS: procs, ...extra },
  });
  // shell(cmd): a bind's command as fzf runs it, in a fresh shell (it sources agents.zsh itself)
  const shell = (cmd, extra = {}) => spawnExited('zsh', ['-f', '-c', cmd], { cwd: main, encoding: 'utf8', timeout: 90_000, env: { ...env, ...extra } });
  const calls = (tool) => (existsSync(env.OPS_LOG) ? read(env.OPS_LOG).trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []).filter((c) => c.tool === tool);
  return { base, main, env, git, wt, add, land, advance, run, shell, calls, recoveryGroups, track };
}

test('worktree resume: taskless changes restore handoff or conversation; fresh preserves files and saved sources', { skip: NO_ZSH }, t => {
  const fx = fixture(t), dir = fx.add('taskless');
  writeFileSync(join(dir, 'scratch.txt'), 'keep this work\n');
  const project = join(fx.env.HOME, '.claude', 'projects', dir.replace(/[^a-zA-Z0-9]/g, '-'));
  mkdirSync(project, { recursive: true });
  const handoff = join(project, 'handoff.md');
  writeFileSync(handoff, '# Saved handoff\nContinue the existing experiment.\n');
  const before = fx.git('-C', dir, 'status', '--porcelain');
  const index = fx.git('-C', dir, 'rev-parse', '--git-path', 'index');
  const indexBefore = readFileSync(index);
  assert.equal(typeof resume.worktreeLaunch, 'function');
  const options = { engine: 'claude', env: { ...fx.env, CLAUDE_CONFIG_DIR: join(fx.env.HOME, '.claude') } };
  const launch = resume.worktreeLaunch(dir, options);
  assert.equal(launch.source, 'handoff');
  assert.match(launch.args.at(-1), /Saved handoff/);
  assert.match(launch.args.at(-1), /preserve uncommitted work/);
  assert.match(launch.args.at(-1), /no consent to commit, push, open or merge/);
  const session = '11111111-1111-4111-8111-111111111111';
  writeFileSync(join(project, `${session}.jsonl`), '{"type":"user"}\n');
  fx.git('-C', fx.main, 'worktree', 'lock', '--reason', `orbit:session=${session}@123`, dir);
  assert.deepEqual(resume.worktreeLaunch(dir, options).args.slice(0, 2), ['--resume', session]);
  const context = resume.worktreeContext(dir, { ...options, withAge: true });
  assert.equal(typeof context.at, 'number');
  const fresh = resume.worktreeLaunch(dir, { ...options, forceFresh: true });
  assert.equal(fresh.source, 'task');
  assert.equal(fresh.args.length, 1);
  assert.doesNotMatch(fresh.args[0], /Saved handoff/);
  assert.equal(read(handoff), '# Saved handoff\nContinue the existing experiment.\n');
  assert.deepEqual(readFileSync(index), indexBefore, 'lookup and launch construction do not refresh the index');
  assert.equal(fx.git('-C', dir, 'status', '--porcelain'), before);
  assert.equal(read(join(dir, 'scratch.txt')), 'keep this work\n');
});

test('worktree resume: a holder appearing after the draw refuses before any tab opens', { skip: NO_ZSH }, t => {
  const fx = fixture(t), dir = fx.add('race');
  writeFileSync(join(dir, 'scratch.txt'), 'keep\n');
  const token = Buffer.from(JSON.stringify({ path: dir })).toString('base64url');
  const r = fx.run([
    'ops_fzf() { print claude; }',
    '_agent_tab() { print TAB_OPENED; }',
    `_wt_view_action resume ${token}`,
  ].join('\n'), { holds: `AGENT\tcodex:42\tcodex\t42\t\tinteractive\tworking\t0\t${dir}\t\t\nHOLD\t${dir}\tcodex:42\tfolder\t0\t` });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr + r.stdout, /already has an agent/);
  assert.doesNotMatch(r.stdout, /TAB_OPENED/);
  assert.doesNotMatch(fx.git('-C', fx.main, 'worktree', 'list', '--porcelain'), /locked/);
});

test('worktree resume: a live Agent View job in another folder blocks preflight and wrapper reservation', { skip: NO_ZSH }, t => {
  const fx = fixture(t), dir = fx.add('job-race', { branch: 'feat/en-abcdefghijkl-job' });
  writeFileSync(join(dir, 'scratch.txt'), 'keep\n');
  const jobs = 'other-project\tEN-ABCDEFGHIJKL\tEN-ABCDEFGHIJKL active-job\trunning';
  for (const flag of ['--check', '']) {
    const r = fx.run(`_wt_take ${(JSON.stringify(dir))} ${flag}`, { jobs });
    assert.equal(r.status, 1, r.stderr + r.stdout);
    assert.match(r.stderr, /Agent View.*active-job/);
    assert.doesNotMatch(fx.git('-C', fx.main, 'worktree', 'list', '--porcelain'), /locked/);
  }
});

test('worktree resume: unchanged task records named by a folder or unpushed commit survive fresh resume', { skip: NO_ZSH }, t => {
  const fx = fixture(t);
  adoptFixture(fx.main, { extra: { backlog: { dir: 'docs/backlog', cli: 'ops/backlog_cli.mjs', operator: 'operator' } } });
  mkdirSync(join(fx.main, 'ops'), { recursive: true });
  writeFileSync(join(fx.main, 'ops/backlog_cli.mjs'), '// fixture builtin backlog\n');
  const name = 'en-abcdefghijkl.md', file = join(fx.main, 'docs/backlog', name);
  writeFileSync(file, '---\nid: EN-ABCDEFGHIJKL\ntitle: Existing task\nstatus: TODO\n---\nAcceptance: preserve the existing criteria.\n');
  fx.git('-C', fx.main, 'add', 'docs/backlog', 'ops/backlog_cli.mjs');
  fx.git('-C', fx.main, 'commit', '-m', 'existing task');
  fx.git('-C', fx.main, 'push', 'origin', 'staging');
  const fromFolder = fx.add('en-abcdefghijkl-folder', { branch: 'feat/generic-folder' });
  const fromCommit = fx.add('generic-commit', { branch: 'feat/generic-commit' });
  fx.git('-C', fromCommit, 'commit', '--allow-empty', '-m', 'EN-ABCDEFGHIJKL implementation');
  for (const dir of [fromFolder, fromCommit]) {
    const prompt = resume.worktreeLaunch(dir, { engine: 'claude', env: fx.env, forceFresh: true }).args.at(-1);
    assert.match(prompt, /Acceptance: preserve the existing criteria/);
    assert.match(prompt, /docs\/backlog\/en-abcdefghijkl\.md/);
  }
});

test('worktree actions: keys carry hidden targets, reload only on ctrl-r and navigation focuses the stable terminal (source)', () => {
  const view = body(SRC, '_wt_view');
  assert.match(view, /--with-nth=2/);
  assert.match(view, /enter:execute\(\$src; _wt_view_action goto \{3\}\)/);
  assert.match(view, /r:execute\(\$src; _wt_view_action resume \{3\}\)/);
  assert.match(view, /R:execute\(\$src; _wt_view_action fresh \{3\}\)/);
  assert.match(view, /ctrl-r:\$reload/);
  assert.match(body(SRC, '_wt_view_action'), /_wt_take "\$dir" --check/);
  assert.match(body(SRC, '_wt_agent_go'), /focus terminal id/);
});

test('worktree actions: enter selects the live agent terminal, unknown background tab reports Codex', { skip: NO_ZSH }, t => {
  const fx = fixture(t), dir = fx.add('live');
  const bin = join(fx.base, 'bin', 'osascript');
  writeFileSync(bin, '#!/bin/sh\nprintf "%s\\n" "$@" > "$FOCUS_OUT"\n'); chmodSync(bin, 0o755);
  const cache = join(fx.env.HOME, '.cache/ops/tabs'); mkdirSync(cache, { recursive: true });
  writeFileSync(join(cache, '11'), 'term-for-selected-agent\n');
  const holds = `AGENT\tcodex:10\tcodex\t10\t\tinteractive\tdone\t0\telsewhere\t\t\nHOLD\t${dir}\tcodex:10\tcd\t1\t\nAGENT\tcodex:42\tcodex\t42\t\tinteractive\tworking\t0\t${dir}\t\t\nHOLD\t${dir}\tcodex:42\tfolder\t0\t`;
  const token = Buffer.from(JSON.stringify({ path: dir })).toString('base64url');
  const focus = join(fx.base, 'focused');
  const r = fx.run(`_wt_whois() { case $1 in 42) print '11\tzsh\t${dir}' ;; 11) print '1\tzsh\t${dir}' ;; esac; }\n_wt_view_action goto ${token}`, {
    holds, env: { TERM_PROGRAM: 'ghostty', FOCUS_OUT: focus },
  });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(read(focus), /focus terminal id/);
  assert.match(read(focus), /term-for-selected-agent\n$/);
  rmSync(focus);
  const background = fx.run(`_wt_view_action goto ${token}`, { holds: holds.replace(/interactive/g, 'bg'), env: { TERM_PROGRAM: 'ghostty', FOCUS_OUT: focus } });
  assert.equal(background.status, 0, background.stderr + background.stdout);
  assert.match(background.stdout, /Codex background \(codex agents\)/);
  assert.ok(!existsSync(focus), 'no unrelated terminal is selected for a background agent');
});

test('worktree resume: real row action launches saved context, R launches fresh and a stale clean row does nothing', { skip: NO_ZSH }, t => {
  const fx = fixture(t), dir = fx.add('resume-row');
  writeFileSync(join(dir, 'scratch.txt'), 'preserve\n');
  const project = join(fx.env.HOME, '.claude', 'projects', dir.replace(/[^a-zA-Z0-9]/g, '-'));
  mkdirSync(project, { recursive: true });
  writeFileSync(join(project, 'handoff.md'), '# Prior decisions\nKeep the experiment.\n');
  const token = Buffer.from(JSON.stringify({ path: dir })).toString('base64url');
  const output = join(fx.base, 'launch');
  const run = action => fx.run(`ops_fzf() { print claude; }\n_agent_tab() { print -r -- "$1" "$2" "$4" > "$LAUNCH_OUT"; }\n_wt_view_action ${action} ${token}`, {
    env: { CLAUDE_CONFIG_DIR: join(fx.env.HOME, '.claude'), LAUNCH_OUT: output },
  });
  const r = run('resume');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(read(output), /Prior/);
  assert.match(read(output), /no.*consent.*commit/);
  assert.match(read(output), /preserve.*uncommitted/);
  assert.doesNotMatch(fx.git('-C', fx.main, 'worktree', 'list', '--porcelain'), /locked/, 'preflight preserves the previous lock for the wrapper');
  assert.equal(run('fresh').status, 0);
  assert.doesNotMatch(read(output), /Prior/);
  rmSync(output); rmSync(join(dir, 'scratch.txt'));
  const stale = run('resume');
  assert.equal(stale.status, 0, stale.stderr + stale.stdout);
  assert.match(stale.stdout, /no uncommitted or unpushed work remains/);
  assert.ok(!existsSync(output), 'clean worktrees never start another agent');
});

// ── worktrees row opens the view (AC1) ──

test('worktrees row opens the view: one row labelled WORKTREES: map and clean up, no MAP or CLEAN UP row, enter calls nothing that removes (source)', () => {
  const r = spawnExited('sh', [VIEW, 'rows', '0', '0', 'on'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const rows = r.stdout.split('\n').filter(Boolean).map((l) => l.split('\t'));
  assert.ok(rows.some(([key]) => key === '__sep_maintain__'));
  assert.equal(rows.filter(([key]) => key === '__worktrees__').length, 1);
  assert.match(plain(rows.find(([key]) => key === '__worktrees__')[1]), new RegExp(`^ {2}🧹 {2}${LABEL}$`));
  for (const [, label] of rows) assert.doesNotMatch(plain(label), /CLEAN UP|MAP of/, 'no separate row is left');
  assert.match(MENU, /^ {4}__worktrees__\) _wt_view ;;/m, 'enter on the row opens the view');
  assert.doesNotMatch(MENU, /^ {4}__(clean|map)__\)/m);
  const view = body(SRC, '_wt_view');
  // cleanup remains inside c; enter navigates without touching worktrees
  assert.deepEqual([...view.matchAll(/_wt_clean[^\n;)]*/g)].map((m) => m[0].trim()), ['_wt_clean --preview'], 'opening the view only previews');
  // fzf keeps the last binding of a key, so exactly one may name enter, and it only closes the view
  assert.deepEqual([...view.matchAll(/[",]enter:([a-z-]+)/g)].map((m) => m[1]), ['execute'], 'enter navigates through the row action');
  assert.match(view, /enter:execute\(\$src; _wt_view_action goto \{3\}\)/);
  assert.match(body(SRC, '_wt_view_rows'), /_wt_clean --preview$/m, 'the rows are the preview: no fetch, nothing removed');
  assert.ok(SRC.includes('[[ $1 == --preview ]] && { dry=1; preview=1; quiet=1; }'), '--preview is a dry run');
  assert.match(view, /\{ _wt_view_rows \$\$ \|\n[\s\S]*'q:abort,left:abort'; \} >\/dev\/null$/m,
    'braced: esc (fzf exit 130) out of a piped function with its own redirect would end the ops loop');
  assert.match(body(SRC, '_wt_stranded'), /picked=\$\(\{ node [\s\S]*--expect=r,R[\s\S]*--bind='enter:abort,q:abort,left:abort'; \}\)/,
    'NOT LANDED keeps its pipeline braced, reports the resume/fresh key and aborts on return keys');
});

test('worktrees row opens the view: enter on the row opens the view and an eligible fixture worktree survives', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const dir = fx.add('landed');
  const r = fx.run('ops; print -r -- "rc=$?"', { env: { PICK: '__worktrees__' } });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const [menu, view, again, ...more] = fx.calls('fzf');
  assert.equal(more.length, 0, 'menu, view, menu again (esc), then the shell');
  assert.ok(menu.argv.includes('--border-label= Ops ') && again.argv.includes('--border-label= Ops '));
  assert.ok(view.argv.includes(`--border-label= ${TITLE} `), 'enter opened the WORKTREES view');
  assert.deepEqual(verdicts(lines(view.stdin)), { eligible: ['chore/landed'], kept: [] }, 'it shows the worktree as eligible');
  const enter = view.argv.filter((a) => a.startsWith('--bind=')).flatMap((a) => a.slice(7).split(',')).filter((b) => b.startsWith('enter:'));
  assert.equal(enter.length, 1);
  assert.match(enter[0], /^enter:execute\(.*_wt_view_action goto \{3\}\)/, 'enter navigates and never cleans');
  assert.ok(existsSync(dir), 'and the eligible worktree is still there');
  assert.match(fx.git('-C', fx.main, 'branch', '--list', 'chore/landed'), /chore\/landed/, 'its branch too');
  assert.ok(!existsSync(fx.env.OPS_ACTIVITY_LOG) || !read(fx.env.OPS_ACTIVITY_LOG).includes('CLEAN UP'), 'no clean-up ran');
  assert.match(r.stdout, /Ops menu closed[\s\S]*rc=0$/m, 'esc in the view returned to the menu, and esc there to the shell');
});

// ── clean key re-judges (AC2) ──

test('clean key re-judges: c runs the unchanged _wt_clean then reloads, n runs _wt_clean -n (source)', () => {
  const view = body(SRC, '_wt_view');
  assert.ok(view.includes('--bind="c:execute($src; _wt_view_key clean)+$reload"'), 'c: CLEAN UP on the terminal, then reload');
  assert.ok(view.includes('--bind="n:execute($src; _wt_view_key dry)+$reload"'), 'n: the dry run, then reload');
  assert.ok(view.includes('reload="reload-sync($src; _wt_view_rows $$)"'));
  const key = body(SRC, '_wt_view_key');
  assert.match(key, /^ {4}clean\) _ops_run 'CLEAN UP' _wt_clean ;;$/m, 'plain _wt_clean: its own fetch and judgement, never the drawn rows');
  assert.match(key, /^ {4}dry\) _wt_clean -n;/m);
  const clean = body(SRC, '_wt_clean');
  assert.ok(clean.includes('ops_spin "git fetch origin $ORBIT_BASE" git -C "$main" fetch -q origin "$ORBIT_BASE"'), '_wt_clean fetches the base first');
});

test('clean key re-judges: a worktree changed between draw and key press is judged as it is then, after a fresh fetch', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const a = fx.add('a'), b = fx.add('b'), c = fx.add('c', { commit: true });
  writeFileSync(join(b, 'scratch.txt'), 'wip\n');
  const r = fx.run('_wt_view');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const [call] = fx.calls('fzf');
  assert.deepEqual(verdicts(lines(call.stdin)), { eligible: ['chore/a'], kept: ['chore/b', 'chore/c'] }, 'as drawn');
  // after the draw: a gains a file, b loses its file, c's commit lands on origin/staging (not fetched here)
  writeFileSync(join(a, 'new.txt'), 'new\n');
  rmSync(join(b, 'scratch.txt'));
  fx.land('chore/c');
  // n: the dry run judges the fresh state (its own fetch included) and removes nothing
  const dry = fx.shell(actionCmd(bindOf(call.argv, 'n'), 'execute'));
  assert.equal(dry.status, 0, dry.stderr + dry.stdout);
  assert.deepEqual(wouldRemove(dry.stdout), ['chore/b', 'chore/c'], dry.stdout);
  for (const d of [a, b, c]) assert.ok(existsSync(d), 'the dry run removed nothing');
  // c: CLEAN UP itself, on the same fresh state
  const cBind = bindOf(call.argv, 'c');
  assert.match(cBind, /^execute\([^)]*\)\+reload-sync\([^)]*\)$/, 'clean, then reload');
  const run = fx.shell(actionCmd(cBind, 'execute'));
  assert.equal(run.status, 0, run.stderr + run.stdout);
  assert.ok(existsSync(a), 'a was eligible when drawn but has a new file now: kept');
  assert.ok(!existsSync(b) && !existsSync(c), 'b (clean now) and c (landed, seen only after the fetch) are removed');
  assert.match(plain(run.stdout), /keep: untracked files \(1\)/);
  // the reload shows the tree as it is now
  const reload = fx.shell(actionCmd(cBind, 'reload-sync'));
  assert.equal(reload.status, 0, reload.stderr);
  assert.deepEqual(verdicts(lines(reload.stdout)), { eligible: [], kept: ['chore/a'] });
  assert.ok(lines(reload.stdout).some((l) => /✗ files {5}1 untracked; 0\/1 already on the base \(content or mode differs\)$/.test(l)));
});

// ── trunk band (AC3) ──

const NOW = 2_000_000_000;
const BAND = [
  'TRUNK\tabc1234\tMerge pull request #1086 from x',
  'MAIN\t/m\tstaging\t3\t0',
  'BRANCH\tchore/t-aaaaaaaaaaaa-band-fixture\t3\t2\t/w/outer',
  'BRANCH\tfix/parked-work\t2\t40\t',
  'BRANCH\t\t1\t9\t/w/loose',
  'WT\t/w/outer\tchore/t-aaaaaaaaaaaa-band-fixture\t0\tT-AAAAAAAAAAAA\t1m\t2m\tnot yet\t\tunmerged\x1f3\tnested\x1f/w/outer/inner',
  'WT\t/w/outer/inner\tchore/inner\t1\t\t3h\t4h\t2h #1040\t',
  'WT\t/w/loose\t\t0\t\t1d\t1d\tnot yet\t\tdetached\tunmerged\x1f1',
  'TAB\t🟠 ⏳ T-AAAAAAAAAAAA band\t/w/outer',
].join('\n');

test('trunk band: the trunk line, unlanded and parked branches, the main checkout behind, and per worktree its parent folder and tabs', () => {
  const out = render({ text: BAND, width: 110, git: () => '', now: NOW });
  const ls = out.split('\n').map(plain);
  for (const l of out.split('\n')) assert.ok(visibleWidth(l) <= 110, `wider than the pane: ${plain(l)}`);
  const at = (re) => { const i = ls.findIndex((l) => re.test(l)); assert.ok(i >= 0, `no line matches ${re}\n${ls.join('\n')}`); return i; };
  const head = at(/^TRUNK AND BRANCHES {2}the code: what is not in origin\/staging yet$/);
  assert.ok(head < at(/^ELIGIBLE NOW/), 'the band sits above the clean tree');
  const trunk = ls[at(/^ {2}trunk ━/)];
  assert.match(trunk, /^ {2}trunk [━┳]+● now {2}abc1234 · Merge pull request #1086 from x$/);
  assert.equal((trunk.match(/┳/g) ?? []).length, 3, 'a fork mark per branch');
  // newest fork first; each ┗ sits under its ┳ on the trunk line
  const rows = ls.filter((l) => /^ {8}[ ┃]*[┗┣]━/.test(l));
  assert.equal(rows.length, 3);
  assert.match(rows[0], /┗━◆◆◆ T-AAAAAAAAAAAA band-fixture {2}→ 📁 outer$/);
  assert.match(rows[1], /┗━◆ loose \(detached\) {2}→ 📁 loose$/);
  assert.match(rows[2], /┗━◆◆ parked-work {2}parked, not checked out$/, 'a parked branch: shown, no folder');
  for (const r of rows) assert.equal(trunk[r.search(/[┗┣]/)], '┳', `the fork lines up: ${r}`);
  assert.match(ls[at(/^ {2}main checkout/)], /^ {2}main checkout \(staging\) ⬇ 3 to pull$/);
  // per worktree: the folder it sits inside and the tabs open in it, as plain lines
  const inner = at(/^ {2}✓ chore\/inner /);
  assert.equal(ls[inner + 1], '      inside    chore/t-aaaaaaaaaaaa-band-fixture');
  const outer = at(/[├└]─ chore\/t-aaaaaaaaaaaa-band-fixture /);
  assert.ok(ls.slice(outer, outer + 6).includes('     open      tab 🟠 ⏳ T-AAAAAAAAAAAA band'), ls.slice(outer, outer + 6).join('\n'));
  // the band alone (the Ops menu pane), and a checkout with local commits
  const cli = spawnExited(process.execPath, [RENDER, '--band'], { input: BAND, encoding: 'utf8', env: childEnv({ FZF_PREVIEW_COLUMNS: '90' }) });
  assert.equal(cli.status, 0, cli.stderr);
  const only = plain(cli.stdout).trimEnd().split('\n');
  assert.equal(only.length, 6, only.join('\n'));
  assert.match(only[0], /^TRUNK AND BRANCHES/);
  assert.match(only[1], /^ {2}trunk /);
  for (const l of only.slice(2, 5)) assert.match(l, /[┗┣]━◆/);
  assert.match(only[5], /^ {2}main checkout \(staging\) ⬇ 3 to pull$/);
  const ahead = band(parse('MAIN\t/m\tstaging\t2\t1'), 100).map((b) => plain(b.line));
  assert.match(ahead.at(-1), /main checkout \(staging\) 1 local commit\(s\) not on origin: cannot fast-forward$/);
  assert.deepEqual(band(parse('WT\t/w/x\tfix/x\t1'), 100), [], 'no facts, no band');
});

test('worktrees view: the preview writes no stderr when the tabs job ends first', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const r = fx.run([
    '_ghostty_tabs() { return 0; }',
    // Reap the finished tabs job at the process-probe boundary, before _wt_facts waits on it.
    // This forces the reported ordering without sleeps or inspecting the host's processes.
    '_wt_procs() { wait "$tpid" 2>/dev/null; return 0; }',
    '_wt_clean --preview',
  ].join('\n'));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.match(plain(r.stdout), /TRUNK/);
});

test('trunk band: _wt_facts reports the trunk, the main checkout, unlanded, parked and detached work, and nothing landed', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  fx.add('landed');
  const own = fx.add('own', { commit: true });
  const loose = fx.add('loose', { detached: true, commit: true }); // owned-allow: a detached git HEAD, not a process
  fx.add('parked', { commit: true });
  fx.git('-C', fx.main, 'worktree', 'remove', fx.wt('parked'));   // the branch stays, no folder
  fx.advance(2); fx.git('-C', fx.main, 'fetch', '-q', 'origin');
  const tab = `TAB\t⚪ shell\t${own}`;
  const r = fx.run('_wt_facts', { tabs: tab, procs: `PROC\t9\tzsh\t${own}\t1\t-zsh` });
  assert.equal(r.status, 0, r.stderr);
  const recs = r.stdout.trim().split('\n').map((l) => l.split('\t'));
  const sha = fx.git('-C', fx.main, 'rev-parse', '--short', 'origin/staging');
  assert.deepEqual(recs.find((x) => x[0] === 'TRUNK'), ['TRUNK', sha, 'incoming 1']);
  assert.deepEqual(recs.find((x) => x[0] === 'MAIN'), ['MAIN', fx.main, 'staging', '2', '0'], 'two behind, none ahead');
  assert.deepEqual(recs.filter((x) => x[0] === 'BRANCH').sort(), [
    ['BRANCH', '', '1', '2', loose], ['BRANCH', 'chore/own', '1', '2', own], ['BRANCH', 'chore/parked', '1', '2', ''],
  ], 'landed work is not listed; parked work has no folder');
  assert.ok(recs.some((x) => x.join('\t') === tab) && recs.some((x) => x[0] === 'PROC'), 'tabs and processes');
  const trunkOnly = fx.run('_wt_facts --trunk', { tabs: tab });
  assert.ok(!/^(TAB|PROC)\t/m.test(trunkOnly.stdout), '--trunk: git facts only');
});

// ── tab warns only when active (AC4) ──

test('tab warns only when active: a tab or shell is a plain line; a non-agent process in an eligible worktree warns and it stays eligible', () => {
  const text = [
    'WT\t/w/tab\tchore/tab\t1\t\t1h\t1h\t1h #1\t',
    'WT\t/w/dev\tchore/dev\t1\t\t1h\t1h\t1h #2\t',
    'WT\t/w/held\tfix/held\t0\t\t1h\t1h\tnot yet\t\tunmerged\x1f1',
    'TAB\t⚪ shell\t/w/tab',
    'PROC\t100\tzsh\t/w/tab\t1\t-zsh',
    'PROC\t101\tgitstatusd-darwin-arm64\t/w/tab\t100\tgitstatusd',
    'PROC\t102\tnode\t/w/tab\t100\tnode /r/ops/tab_status.mjs watch --tool=claude',
    'PROC\t200\tnode\t/w/dev/apps/web\t1\tnode next dev',
    'PROC\t300\tvim\t/w/held\t1\tvim a.ts',
    'PROC\t400\tclaude\t/w/tab\t1\tclaude',          // an agent and its helpers are _wt_clean's to judge
    'PROC\t401\tnode\t/w/tab\t400\tnode mcp-server.js',
    'PROC\t500\tzsh\t/w/main\t1\tzsh',              // the shell drawing the view, and what it runs
    'PROC\t501\tlsof\t/w/tab\t500\tlsof',
  ].join('\n');
  const ls = render({ text, width: 100, git: () => '', now: NOW, self: '500' }).split('\n').map(plain);
  const at = (re) => { const i = ls.findIndex((l) => re.test(l)); assert.ok(i >= 0, `no line matches ${re}\n${ls.join('\n')}`); return i; };
  assert.deepEqual(verdicts(ls), { eligible: ['chore/dev', 'chore/tab'], kept: ['fix/held'] }, 'the warning blocks nothing');
  const tab = at(/^ {2}✓ chore\/tab /);
  assert.equal(ls[tab + 1], '      open      tab ⚪ shell, 1 shell', 'a tab and its shell: one plain line');
  assert.match(ls[tab + 2] ?? '', /^ {2}✓|^$/, 'and nothing else: no warning');
  const dev = at(/^ {2}✓ chore\/dev /);
  assert.equal(ls[dev + 1], '    ! running   node 200: still running here; the clean does not wait for it');
  assert.ok(ls.some((l) => /^ {5}running {3}vim 300$/.test(l)), 'in a kept worktree the process is a plain fact');
  assert.equal(ls.filter((l) => /^ *! /.test(l)).length, 1, 'one warning in all');
  const facts = openIn(['/w/tab'], parse(text), '500').get('/w/tab');
  assert.deepEqual(facts, { tabs: ['⚪ shell'], shells: 1, active: [] }, 'agent, prompt helper, tab watcher and the view itself are not activity');
});

test('tab warns only when active: a process left running in an eligible worktree is a warning, and wt clean still removes it', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const dir = fx.add('busy');
  const quiet = fx.add('quiet');
  // a real process with its working folder in the worktree, orphaned so no agent is among its parents
  const pidFile = join(fx.base, 'sleep.pid');
  assert.equal(spawnExited('sh', ['-c', '(cd "$1" && exec sleep 120) > /dev/null 2>&1 & echo $! > "$2"', 'sh', dir, pidFile]).status, 0);
  const pid = readPidFile(pidFile);
  t.after(() => { if (pid !== null) try { process.kill(pid); } catch { /* gone */ } });
  assert.notEqual(pid, null, 'the completed shell published its child pid');
  const rows = fx.run('_wt_view_rows', { tabs: `TAB\t⚪ shell\t${quiet}`, realProcs: true });
  assert.equal(rows.status, 0, rows.stderr);
  const ls = lines(rows.stdout);
  assert.deepEqual(verdicts(ls).eligible, ['chore/busy', 'chore/quiet']);
  const busy = ls.findIndex((l) => /^ {2}✓ chore\/busy /.test(l));
  assert.equal(ls[busy + 1], `    ! running   sleep ${pid}: still running here; the clean does not wait for it`, ls.join('\n'));
  const q = ls.findIndex((l) => /^ {2}✓ chore\/quiet /.test(l));
  assert.equal(ls[q + 1], '      open      tab ⚪ shell');
  const r = fx.run('_wt_clean');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.ok(!existsSync(dir) && !existsSync(quiet), 'neither the process nor the tab stopped the clean');
});

// Exercise the real cwd readers through their consumers, with the native bytes replayed on PATH.
for (const [name, escaped] of lsofNames) {
  test(`BF-MVTFKAUISYN0: _wt_whois ends the idle agent before cleaning wt-${name}`, { skip: NO_ZSH }, t => {
    const fx = fixture(t), dir = fx.add(`wt-${name}`);
    const ps = localePs(t, { args: ['-o', 'ppid=,comm=', '-p', '4242'], utf8: '11 claude\n', c: '11 claude\n' });
    const PATH = localeLsof(t, [{ args: ['-a', '-p', '4242', '-d', 'cwd', '-Fn'],
      utf8: `p4242\nn${dir}\n`, c: `p4242\nn${dir.replace(name, escaped)}\n` }], `${ps.split(':')[0]}:${fx.env.PATH}`);
    for (const LC_ALL of ['C.UTF-8', 'C']) {
      // Only the signal and liveness boundary are synthetic; real whois/root/end decide whether to signal.
      const r = fx.shell(`source ${JSON.stringify(AGENTS)}
        _wt_alive() { [[ ! -e "$DEAD" ]]; }
        _wt_signal() { print -r -- "$*"; touch "$DEAD"; }
        _wt_end ${JSON.stringify(dir)} claude:4242; print -r -- "end=$?"`,
      { PATH, LC_ALL, DEAD: join(fx.base, `dead-${LC_ALL}`) });
      assert.equal(r.stdout, 'INT 4242\nend=0\n', `${LC_ALL}: ${r.stderr}`);
    }
  });

  test(`BF-MVTFKAUISYN0: _wt_procs matches the running process to wt-${name}`, { skip: NO_ZSH }, t => {
    const fx = fixture(t), dir = fx.add(`wt-${name}`);
    const ps = localePs(t, { args: ['-axo', 'pid=,args='], utf8: '4242 sleep 60\n', c: '4242 sleep 60\n' });
    const PATH = localeLsof(t, [{ args: ['-n', '-P', '-a', '-d', 'cwd', '-F', 'pRcn'],
      utf8: `p4242\nR1\ncsleep\nn${dir}\n`, c: `p4242\nR1\ncsleep\nn${dir.replace(name, escaped)}\n` }], ps);
    for (const LC_ALL of ['C.UTF-8', 'C']) {
      const r = fx.run('_wt_procs', { realProcs: true, env: { PATH, LC_ALL } });
      const facts = openIn([dir], parse(r.stdout), '').get(dir);
      assert.equal(facts.active.length, 1, `${LC_ALL}: ${r.stdout} ${r.stderr}`);
      assert.equal(facts.active[0].pid, '4242');
    }
  });
}

// BF-MVTBA7Z52YA5: _wt_whois's ps reading needs no locale of its own. zsh's read does not split on U+2028, and the
// name's tail is claude both as ps prints it under UTF-8 (its own bytes) and under C (meta notation). A ps that
// cannot be read is no answer, so _wt_end keeps the worktree while the pid lives.
test('wt clean: _wt_whois names the agent in either ps rendering, and a ps that cannot be read ends nothing', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const ps = (rows) => localePs(t, { args: ['-o', 'ppid=,comm=', '-p', '4242'], ...rows });
  const named = ps({ utf8: '  11 /opt/a\\011b\u2028é/claude\n', c: '  11 /opt/a\\011bM-bM^@M-(M-CM-)/claude\n' });
  for (const LC_ALL of ['C.UTF-8', 'C']) {
    const r = fx.shell(`source ${JSON.stringify(AGENTS)}\n_wt_whois 4242 | cut -f1,2`, { PATH: named, LC_ALL });
    assert.equal(r.stdout, '11\tclaude\n', `${LC_ALL}: ${r.stderr}`);
  }
  const failed = ps({ error: true });
  const r = fx.shell(`source ${JSON.stringify(AGENTS)}\n_wt_whois 4242; print -r -- "whois=$?"\n` +
    '_wt_alive() { return 0; }; _wt_signal() { print -r -- "signal $*"; }\n_wt_end /w claude:4242; print -r -- "end=$?"', { PATH: failed, LC_ALL: 'C' });
  assert.equal(r.stdout, 'whois=1\nend=1\n', r.stderr);
});

// ── one judge (AC5) ──

test('one judge: every ✓ and ✗ comes from _wt_clean\'s records, and wt_map.py is gone (source)', () => {
  assert.ok(!existsSync(join(OPS, 'wt_map.py')), 'ops/wt_map.py is retired');
  assert.doesNotMatch(SRC, /wt_map|_wt_map_data/, 'nothing still calls it');
  // facts that look like a verdict never become one: the eligible field of the WT record alone decides
  const text = [
    'BRANCH\tchore/odd\t4\t1\t/w/odd',                          // commits ahead, yet the record says eligible
    'PROC\t10\tnode\t/w/odd\t1\tnode server.js',
    'WT\t/w/odd\tchore/odd\t1\t\t1m\t1m\tnot yet\t',
    'WT\t/w/kept\tchore/kept\t0\t\t1m\t1m\t1m #3\t',              // no blocker named, yet the record says kept
    'TAB\t⚪ shell\t/w/kept',
  ].join('\n');
  assert.deepEqual(verdicts(render({ text, width: 100, git: () => '', now: NOW }).split('\n').map(plain)), { eligible: ['chore/odd'], kept: ['chore/kept'] });
  const clean = body(SRC, '_wt_clean');
  assert.ok(clean.includes('OPS_VIEW_SELF=${OPS_VIEW_SELF:-$$} OPS_PRS_FILE=$_OPS_PRS node "$OPS_DIR/clean_view.mjs"'), 'the preview hands its own records to the one renderer');
});

for (const { delay, age } of [{ delay: 0, age: '1m' }, { delay: 61, age: '2m' }]) {
test(`one judge: a by-path hold, a finished background session, an Agent View job and a detached HEAD read the same in the view and in wt clean -n${delay ? ' (delayed-age across a minute)' : ''}`, { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const held = fx.add('held'), finished = fx.add('finished'), job = fx.add('job', { branch: 'chore/t-aaaaaaaaaaaa-job' });
  fx.add('loose', { detached: true }); // owned-allow: a detached git HEAD, not a process
  // the merged-PR guard: the finished session's branch has a merged PR that carried its HEAD
  writeFileSync(fx.env.OPS_MERGED_FIXTURE, JSON.stringify([{ number: 7, headRefName: 'chore/finished', headRefOid: fx.git('-C', finished, 'rev-parse', 'HEAD') }]));
  // Only the renderer reads fixture time; Git, shell polling and deadlines stay real.
  const now = NOW;
  const clock = readerClock(fx.base, RENDER, (now + delay) * 1000);
  const stubs = {
    holds: [`AGENT\tcodex:9\tcodex\t9\t\tinteractive\tworking\t${now - 60}\t/elsewhere\t\tKant`, `HOLD\t${held}\tcodex:9\tworkdir\t${now - 60}\tKant`].join('\n'),
    roots: `${finished}\tclaude bg (pid 77)`, sessions: '77\tsess-f\tidle',
    jobs: `-elsewhere\tT-AAAAAAAAAAAA\tT-AAAAAAAAAAAA-job\tworking`,
  };
  const view = fx.run(`${clock.shell}\n_wt_view_rows`, stubs);
  assert.equal(view.status, 0, view.stderr);
  const ls = lines(view.stdout);
  const dry = fx.run('_wt_clean -n', stubs);
  assert.equal(dry.status, 0, dry.stderr);
  assert.deepEqual(verdicts(ls).eligible, wouldRemove(dry.stdout), 'the view marks eligible exactly what wt clean -n would remove');
  assert.deepEqual(verdicts(ls), { eligible: ['chore/finished', 'loose'], kept: ['chore/held', 'chore/t-aaaaaaaaaaaa-job'] });
  assert.ok(ls.some((l) => /^ {6}session {3}stops finished session sess-f$/.test(l)), 'a finished background session is stopped, not running');
  const assertHold = (out) => {
    const rows = lines(out);
    assert.ok(rows.some((l) => new RegExp(`^🟣 codex 9 · working · up ${age} · elsewhere$`).test(l)), 'the current agent identity and age');
    assert.ok(rows.some((l) => new RegExp(`✗ agent {5}Kant ran commands here ${age} ago$`).test(l)), 'the exact by-path hold reason and age');
  };
  assertHold(view.stdout);
  for (const re of [/✗ agent {5}Agent View job T-AAAAAAAAAAAA-job \(working\) works on its task$/]) {
    assert.ok(ls.some((l) => re.test(l)), `kept, saying why: ${re}\n${ls.join('\n')}`);
  }
  const stale = fx.run(`${clock.shell}\n_wt_view_rows`, { ...stubs, holds: stubs.holds.replaceAll('codex:9', 'codex:19').replace('\tcodex\t9\t', '\tcodex\t19\t') });
  assert.equal(stale.status, 0, stale.stderr);
  assert.throws(() => assertHold(stale.stdout), assert.AssertionError, 'a stale agent identity cannot satisfy the hold check');
  const missing = fx.run(`${clock.shell}\n_wt_view_rows`, { ...stubs, holds: stubs.holds.split('\n').filter((l) => !l.startsWith('HOLD\t')).join('\n') });
  assert.equal(missing.status, 0, missing.stderr);
  assert.throws(() => assertHold(missing.stdout), assert.AssertionError, 'an absent hold cannot satisfy the hold check');
  assert.ok(verdicts(lines(missing.stdout)).eligible.includes('chore/held'), 'without its hold the landed worktree is eligible');
  for (const d of [held, finished, job]) assert.ok(existsSync(d));
});
}

// ── wt map opens the view (AC6) ──

test('wt map opens the view: wt map is the WORKTREES view, plain without a terminal, wt clean untouched (source)', () => {
  assert.ok(body(SRC, '_wt_view').includes("{ [[ ! -t 1 ]] && [[ $OPS_ASSUME_TTY != 1 ]]; }"), 'no terminal on stdout: print, never start fzf');
  assert.match(SRC, /^ {2}if \[\[ \$branch == map \]\]; then _wt_view "\$\{@:2\}"; return; fi$/m);
  assert.match(SRC, /^ {2}if \[\[ \$branch == clean \]\]; then _wt_clean "\$\{@:2\}"; return; fi$/m, 'wt clean is untouched');
  assert.match(SRC, /^#   wt map \[--plain\] +the WORKTREES view/m, 'and the file header says so');
});

test('wt map opens the view: the alias opens it, and wt clean and wt clean -n print what they always did', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const dir = fx.add('done');
  let r = fx.run('wt map');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const [call, ...more] = fx.calls('fzf');
  assert.equal(more.length, 0);
  assert.ok(call.argv.includes(`--border-label= ${TITLE} `), 'wt map opens the WORKTREES view');
  assert.ok(lines(call.stdin).includes('TRUNK AND BRANCHES  the code: what is not in origin/staging yet'));
  r = fx.run('wt map --plain');
  assert.equal(r.status, 0, r.stderr);
  assert.ok(lines(r.stdout).some((l) => /^ {2}✓ chore\/done /.test(l)) && !r.stdout.includes('\t'), '--plain prints the view, no tips');
  r = fx.run('wt map', { env: { OPS_ASSUME_TTY: '' } });   // stdout is a pipe here: an agent's shell, | less
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fx.calls('fzf').length, 1, 'no terminal: no fzf to hang on');
  assert.ok(lines(r.stdout).some((l) => /^ {2}✓ chore\/done /.test(l)), 'it prints the view instead');
  r = fx.run('wt clean -n');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(plain(r.stdout), /▸ 1 of 3 · fetching origin\/staging\n/);
  assert.match(plain(r.stdout), /\[1\/1 100%\] chore\/done +✓ would remove\n/);
  assert.match(plain(r.stdout), /^would remove 1 · kept 0 · \d+s$/m);
  assert.ok(existsSync(dir));
  r = fx.run('wt clean');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(plain(r.stdout), /\[1\/1 100%\] chore\/done +✓ removed\n/);
  assert.match(plain(r.stdout), /^removed 1 · kept 0 · \d+s$/m);
  assert.ok(!existsSync(dir));
});

// ── orbit wt clean: the same clean-up from a headless session ──

test('orbit wt clean: bin/orbit routes wt clean to the unchanged wt function, under zsh with the project loaded (source)', () => {
  const orbit = read(join(OPS, '..', 'bin', 'orbit'));
  assert.match(orbit, /^ {2}wt\) .*exec zsh -f -c 'source "\$ORBIT_HOME\/ops\/agents\.zsh" && wt "\$@"' orbit-wt "\$@" ;;$/m);
  assert.match(orbit, /\[\[ "\$\{1:-\}" = clean \|\| "\$\{1:-\}" = claim \|\| "\$\{1:-\}" = footprint \|\| "\$\{1:-\}" = archive \|\| "\$\{1:-\}" = drop \]\]/, 'clean, claim, footprint, archive and drop work from any shell');
});

test('orbit wt clean: -n says what would go and keeps everything, then the real run removes only what wt clean always removes', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const done = fx.add('done');
  writeFileSync(join(fx.main, '.git', 'info', 'exclude'), 'node_modules/\n');   // ignored, as a project ignores it
  mkdirSync(join(done, 'node_modules', 'left-pad'), { recursive: true });   // what the sweep deletes, gently
  writeFileSync(join(done, 'node_modules', 'left-pad', 'index.js'), 'x\n');
  const dirty = fx.add('dirty');
  writeFileSync(join(dirty, 'notes.txt'), 'uncommitted\n');
  const ahead = fx.add('ahead', { commit: true });
  // a locked worktree: an Orbit launch reserved it a moment ago for the session it is starting there
  const locked = fx.add('locked');
  fx.git('-C', fx.main, 'worktree', 'lock', '--reason', `orbit:launch=${Date.now()}`, locked);
  // nice and taskpolicy shims record how the sweep runs rm, then run the rest of the command
  const shims = join(fx.base, 'shims.log'), bin = fx.env.PATH.split(':')[0];
  for (const [tool, skip] of [['nice', 2], ['taskpolicy', 1]]) {
    writeFileSync(join(bin, tool), `#!/bin/sh\nprintf '%s\\n' "${tool} $*" >> ${JSON.stringify(shims)}\nshift ${skip}\nexec "$@"\n`);
    chmodSync(join(bin, tool), 0o755);
  }
  const orbit = (...a) => spawnExited(join(OPS, '..', 'bin', 'orbit'), a, { cwd: fx.main, encoding: 'utf8', timeout: 90_000, env: fx.env });
  let r = orbit('wt', 'clean', '-n');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.deepEqual(wouldRemove(r.stdout), ['chore/done']);
  assert.match(plain(r.stdout), /^would remove 1 · kept 3 · \d+s$/m);
  assert.ok(existsSync(done) && existsSync(dirty) && existsSync(ahead) && existsSync(locked), 'a dry run removes nothing');
  r = orbit('wt', 'clean');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(plain(r.stdout), /^removed 1 · kept 3 · \d+s$/m);
  assert.match(plain(r.stdout), /chore\/locked +· keep: locked \(launching\)\n/, 'the locked worktree is kept, with its reason');
  assert.match(plain(r.stdout), /freeing disk space in the background, gently \(~\/\.cache\/wt-trash\/sweep\.log\)/);
  assert.ok(!existsSync(done), 'the finished worktree is gone');
  assert.ok(existsSync(dirty) && existsSync(ahead) && existsSync(locked), 'uncommitted changes, commits not on the base and a lock keep theirs');
  // the detached sweep empties the trash one worktree at a time, under nice and the background policy, and logs it
  const trash = join(fx.env.HOME, '.cache', 'wt-trash');
  const runs = () => readdirSync(trash).filter((f) => f.startsWith('run.'));
  for (const end = Date.now() + 30_000; runs().length; nap(100)) assert.ok(Date.now() < end, `the sweep empties the trash: ${runs()}`);
  assert.match(read(join(trash, 'sweep.log')), /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d swept 0-done in \d+s$/m);
  const calls = read(shims).trim().split('\n');
  assert.equal(calls.length, 2, calls.join('\n'));
  assert.match(calls[0], new RegExp(`^nice -n 19 taskpolicy -b rm -rf -- ${trash}/run\\.\\w+/0-done$`));
  assert.match(calls[1], new RegExp(`^taskpolicy -b rm -rf -- ${trash}/run\\.\\w+/0-done$`));
  assert.equal(orbit('wt', 'list').status, 2, 'interactive pickers remain shell-only');
});

test('orbit wt clean: a leftover trash run is recovered while a live sweeper keeps its run', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  fx.add('new');
  const trash = join(fx.env.HOME, '.cache', 'wt-trash');
  const leftover = join(trash, 'run.abandoned'), live = join(trash, 'run.live'), legacy = join(trash, 'run.legacy');
  for (const [run, item] of [[leftover, '0-old'], [leftover, '1-old'], [live, '0-live'], [legacy, '0-legacy']]) {
    mkdirSync(join(run, item, 'node_modules'), { recursive: true });
    writeFileSync(join(run, item, 'node_modules', 'index.js'), 'left behind\n');
  }
  // An actual exited process, and this still-running test process: no guessed or machine-specific PIDs.
  const deadPid = spawnSync('sh', ['-c', 'echo $$'], { encoding: 'utf8' }).stdout.trim();
  writeFileSync(`${leftover}.pid`, `${deadPid}\n`);
  writeFileSync(`${live}.pid`, `${process.pid}\n`);
  const shims = join(fx.base, 'shims.log'), bin = fx.env.PATH.split(':')[0];
  for (const [tool, skip] of [['nice', 2], ['taskpolicy', 1]]) {
    writeFileSync(join(bin, tool), `#!/bin/sh\nprintf '%s\\n' "${tool} $*" >> "$SWEEP_CALLS"\nshift ${skip}\nexec "$@"\n`);
    chmodSync(join(bin, tool), 0o755);
  }
  const r = spawnExited(join(OPS, '..', 'bin', 'orbit'), ['wt', 'clean'], {
    cwd: fx.main, encoding: 'utf8', timeout: 90_000, env: { ...fx.env, SWEEP_CALLS: shims },
  });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(plain(r.stdout), /^removed 1 · kept 0 · \d+s$/m);
  for (const end = Date.now() + 10_000; (existsSync(leftover) || existsSync(legacy) || existsSync(`${legacy}.pid`)) && Date.now() < end;) nap(50);
  assert.ok(!existsSync(leftover), 'the new sweep also empties the abandoned run');
  assert.ok(!existsSync(legacy), 'runs left by the old sweeper without PID records are recovered too');
  assert.ok(!existsSync(`${leftover}.pid`), 'an emptied run leaves no owner record');
  assert.ok(existsSync(join(live, '0-live', 'node_modules', 'index.js')), 'a live sweeper keeps its run');
  assert.equal(read(`${live}.pid`).trim(), String(process.pid));
  const log = read(join(trash, 'sweep.log')).trim().split('\n');
  assert.equal(log.length, 4, log.join('\n'));
  assert.deepEqual(log.map(line => line.match(/swept (\S+) in \d+s$/)?.[1]), ['0-new', '0-old', '1-old', '0-legacy']);
  const calls = read(shims).trim().split('\n');
  assert.equal(calls.length, 8, 'one nice/taskpolicy command per worktree, including recovered worktrees');
  for (let i = 0; i < calls.length; i += 2) {
    assert.match(calls[i], /^nice -n 19 taskpolicy -b rm -rf -- /);
    assert.equal(calls[i + 1], calls[i].replace('nice -n 19 ', ''));
  }
});

// A delayed host policy child, behind the fixture's own bin. It stops after the real
// recovery has published its owner and released the claim lock, before rm starts.
function delayedTrashPriority(fx) {
  const bin = join(fx.base, 'host-priority');
  mkdirSync(bin);
  writeFileSync(join(bin, 'taskpolicy'), `#!/bin/sh
printf '%s\\n' "$$" > "$TRASH/boundary.pid.next"
mv "$TRASH/boundary.pid.next" "$TRASH/boundary.pid"
zsh -f -c 'zmodload zsh/system; zsystem flock -t 2 -f lock "$TRASH/.sweep.lock" && : > "$TRASH/claim-free"' || exit 24
printf 'priority-child\\n' > "$TRASH/phase"
printf 'before-rm\\n' > "$TRASH/last-marker"
while [ ! -f "$TRASH/priority-release" ]; do kill -STOP "$$"; done
shift
exec "$@"
`);
  chmodSync(join(bin, 'taskpolicy'), 0o755);
  const path = fx.env.PATH.split(':');
  path.splice(1, 0, bin);
  fx.env.PATH = path.join(':');
}

async function concurrentTrashRecovery(t, contend = false, delayPriority = false) {
  const fx = fixture(t), trash = join(fx.env.HOME, '.cache', 'wt-trash');
  if (delayPriority) delayedTrashPriority(fx);
  for (const name of ['run.first', 'run.second', 'run.old/0-old']) mkdirSync(join(trash, name), { recursive: true });
  const deadPid = spawnSync('sh', ['-c', 'echo $$'], { encoding: 'utf8' }).stdout.trim();
  writeFileSync(join(trash, 'run.old.pid'), `${deadPid}\n`);
  // Pause the first deletion after claiming. The competing sweep must finish while it is paused.
  const bin = fx.env.PATH.split(':')[0];
  writeFileSync(join(bin, 'nice'), '#!/bin/sh\n' +
    'printf "%s\\n" "$*" >> "$TRASH/calls"\n: > "$TRASH/deleting"\n' +
    'printf "delete-barrier\\n" > "$TRASH/phase"\nprintf "claimed-delete\\n" > "$TRASH/last-marker"\n' +
    'for i in $(seq 1 1000); do [ -f "$TRASH/release" ] && break; sleep 0.01; done\n' +
    '[ -f "$TRASH/release" ] || exit 9\nshift 2\nexec "$@"\n');
  chmodSync(join(bin, 'nice'), 0o755);
  const r = await recoverTrash(fx, `
    _wt_sweep_trash "$TRASH/run.first" &
    sweeper=$!
    trap ': > "$TRASH/release"; wait "$sweeper"' EXIT
    for i in {1..1000}; do [[ -f $TRASH/deleting ]] && break; sleep 0.01; done
    [[ -f $TRASH/deleting ]] || exit 3
    [[ $(<"$TRASH/run.old.pid") == $sweeper ]] || exit 4
    _wt_sweep_trash "$TRASH/run.second" || exit 5
    # The original cleaner's delayed child must not steal ownership back from the recovery sweep.
    _wt_sweep_trash "$TRASH/run.old" "$DEAD_PID" || exit 6
    (( $(wc -l < "$TRASH/calls") == 1 )) || exit 7
    [[ -d $TRASH/run.old/0-old && ! -d $TRASH/run.second ]] || exit 8
    : > "$TRASH/release"
    wait "$sweeper"
  `, { contend, env: { TRASH: trash, DEAD_PID: deadPid } });
  assert.equal(r.error, undefined, r.detail);
  assert.equal(r.status, 0, r.detail);
  assert.ok(!existsSync(join(trash, 'run.old')));
  assert.equal(read(join(trash, 'calls')).trim().split('\n').length, 1, 'exactly one deletion of the shared leftover');
  const log = read(join(trash, 'sweep.log')).trim().split('\n');
  assert.equal(log.length, contend ? 2 : 1, log.join('\n'));
  assert.equal(log.filter(line => line.includes(' swept ')).length, 1);
  assert.match(read(join(trash, 'priority.calls')), /^taskpolicy -b rm -rf -- /m);
  if (delayPriority) assert.ok(!existsSync(join(trash, 'boundary.pid')), 'functional fixture isolates the delayed host policy');
}

async function retryTrashRecovery(t, contend = false, delayPriority = false) {
  const fx = fixture(t), trash = join(fx.env.HOME, '.cache', 'wt-trash');
  if (delayPriority) delayedTrashPriority(fx);
  for (const name of ['run.old/0-fail', 'run.old/1-ok', 'run.bad/0-kept', 'run.link/0-kept']) mkdirSync(join(trash, name), { recursive: true });
  writeFileSync(join(trash, 'run.bad.pid'), 'not-a-pid\n');
  const foreignOwner = join(fx.base, 'foreign-owner');
  writeFileSync(foreignOwner, `${process.pid}\n`);
  symlinkSync(foreignOwner, join(trash, 'run.link.pid'));
  const bin = fx.env.PATH.split(':')[0];
  writeFileSync(join(bin, 'rm'), '#!/bin/sh\n' +
    'case "$*" in */0-fail) [ -f "$TRASH/retry" ] || exit 7 ;; esac\nexec /bin/rm "$@"\n');
  chmodSync(join(bin, 'rm'), 0o755);
  let r = await recoverTrash(fx, '_wt_sweep_trash "$TRASH/run.missing"', { contend, env: { TRASH: trash } });
  assert.equal(r.error, undefined, r.detail);
  assert.equal(r.status, 0, r.detail);
  assert.ok(existsSync(join(trash, 'run.old/0-fail')));
  assert.ok(!existsSync(join(trash, 'run.old/1-ok')), 'a failed worktree does not stop the remaining worktrees');
  assert.ok(existsSync(join(trash, 'run.bad/0-kept')));
  let log = read(join(trash, 'sweep.log'));
  assert.match(log, /could not delete 0-fail \(rm exit 7\); it stays in .*run.old/);
  assert.match(log, /cannot read owner for .*run.bad; it stays/);
  assert.match(log, /cannot read owner for .*run.link; it stays/);
  writeFileSync(join(trash, 'retry'), '');
  r = await recoverTrash(fx, '_wt_sweep_trash "$TRASH/run.missing"', { env: { TRASH: trash } });
  assert.equal(r.error, undefined, r.detail);
  assert.equal(r.status, 0, r.detail);
  assert.ok(!existsSync(join(trash, 'run.old')), 'a later sweep retries the failed deletion after the owner exits');
  assert.ok(!existsSync(join(trash, 'run.old.pid')));
  assert.ok(existsSync(join(trash, 'run.bad/0-kept')));
  log = read(join(trash, 'sweep.log'));
  assert.match(log, /swept 0-fail in \d+s/);
  assert.ok(existsSync(join(trash, 'run.link/0-kept')));
  assert.equal(read(foreignOwner), `${process.pid}\n`);
  const priority = read(join(trash, 'priority.calls')).trim().split('\n');
  assert.equal(priority.length, 6, 'three attempted item deletes, each through nice and policy');
  for (let i = 0; i < priority.length; i += 2) {
    assert.match(priority[i], /^nice -n 19 taskpolicy -b rm -rf -- /);
    assert.equal(priority[i + 1], priority[i].replace('nice -n 19 ', ''));
  }
  if (delayPriority) assert.ok(!existsSync(join(trash, 'boundary.pid')), 'functional fixture isolates the delayed host policy');
}

test('orbit wt clean: a leftover trash run has one owner during concurrent recovery and delayed handoff', { skip: NO_ZSH }, concurrentTrashRecovery);
test('orbit wt clean: a leftover trash run logs failed deletes for retry and refuses malformed ownership', { skip: NO_ZSH }, retryTrashRecovery);

test('leftover trash recovery contention: leftover-trash fixture waits for observed sweeper progress', { skip: NO_ZSH }, async t => {
  await t.test('one deletion after failed publisher releases the claim', t => concurrentTrashRecovery(t, true));
  await t.test('retry log after failed publisher releases the claim', t => retryTrashRecovery(t, true));
});

test('trash recovery reap: a 255 wait while the publisher is still present is retried', { skip: NO_ZSH }, async t => {
  const fx = fixture(t), trash = join(fx.env.HOME, '.cache', 'wt-trash');
  const r = await recoverTrash(fx, `
    [[ $holder_rc == 19 ]] || exit 30
    _wt_sweep_trash "$TRASH/run.handoff" || exit 31
    : > "$TRASH/claim-released"
  `, { contend: true, env: { TRASH: trash }, handoffSetup: `
    # Keep the publisher alive until the second wait, independent of scheduling after CONT.
    exit() {
      if [[ $1 == 19 ]]; then
        local release_started=$EPOCHSECONDS
        until [[ -f $TRASH/wait.release ]]; do
          (( EPOCHSECONDS - release_started < 15 )) || builtin exit 24
          sleep 0.02
        done
      fi
      builtin exit "$@"
    }
    wait() {
      if [[ ! -f $TRASH/wait.injected ]]; then
        command ps -o stat= -p "$holder" > "$TRASH/wait.stat" || return 24
        kill -0 "$holder" || return 24
        : > "$TRASH/wait.injected"
        return 255
      fi
      : > "$TRASH/wait.release"
      builtin wait "$@"
    }
  ` });
  assert.equal(r.error, undefined, r.detail);
  assert.equal(r.status, 0, r.detail);
  assert.ok(existsSync(join(trash, 'wait.injected')), 'the first wait returned 255 with a live publisher');
  assert.match(read(join(trash, 'wait.stat')).trim(), /^[^Z]/, 'publisher was present and not a zombie');
  assert.equal(read(join(trash, 'holder.exit')).trim(), '19', 'publisher recorded its own final exit');
  assert.ok(existsSync(join(trash, 'claim-released')), 'another sweep acquired the released claim');
});

test('trash recovery reap: a lost final wait status uses the publisher exit record', { skip: NO_ZSH }, async t => {
  const fx = fixture(t), trash = join(fx.env.HOME, '.cache', 'wt-trash');
  const r = await recoverTrash(fx, '_wt_sweep_trash "$TRASH/run.handoff"', {
    contend: true, env: { TRASH: trash }, handoffSetup: `
      wait() {
        local wait_started=$EPOCHSECONDS
        while command ps -p "$holder" -o stat= >/dev/null 2>&1; do
          builtin wait "$@"
          (( EPOCHSECONDS - wait_started < 15 )) || return 24
          sleep 0.02
        done
        : > "$TRASH/wait.lost"
        return 255
      }
    `,
  });
  assert.equal(r.error, undefined, r.detail);
  assert.equal(r.status, 0, r.detail);
  assert.ok(existsSync(join(trash, 'wait.lost')), 'injected 255 after reaping the real exit');
  assert.equal(read(join(trash, 'holder.exit')).trim(), '19');
});

test('trash recovery reap: a wrong final publisher exit is refused', { skip: NO_ZSH }, async t => {
  for (const code of [18, 255]) await t.test(`publisher exit ${code}`, async t => {
    const fx = fixture(t), trash = join(fx.env.HOME, '.cache', 'wt-trash');
    const r = await recoverTrash(fx, 'print unexpected-success', {
      contend: true, env: { TRASH: trash },
      handoffSetup: `exit() { [[ $1 == 19 ]] && builtin exit ${code}; builtin exit "$@"; }`,
    });
    assert.equal(r.error, undefined, r.detail);
    assert.equal(r.status, 22, r.detail);
    assert.match(r.stderr, new RegExp(`publisher wait exit ${code}\\b`), r.detail);
    assert.doesNotMatch(r.stdout, /unexpected-success/);
    assert.throws(() => process.kill(r.evidence.holder, 0), { code: 'ESRCH' });
  });
});

test('post-claim trash recovery progress: delayed host priority cannot stall functional recovery', { skip: NO_ZSH }, async t => {
  await t.test('one owner after delayed handoff', t => concurrentTrashRecovery(t, true, true));
  await t.test('failed deletes are retried and malformed owners refused', t => retryTrashRecovery(t, false, true));
});

test('foreground trash publication: missing lock succeeds and other lock errors refuse before publication', { skip: NO_ZSH }, t => {
  const fx = fixture(t), dir = fx.add('publication');
  const trash = join(fx.env.HOME, '.cache', 'wt-trash');
  assert.ok(!existsSync(join(trash, '.sweep.lock')));
  // Inject a non-timeout failure only for the trash lock, keeping the whole-run lock real.
  const refused = fx.run(`zsystem() {
    if [[ $1 == flock && $* == *'.sweep.lock' ]]; then return 1; fi
    builtin zsystem "$@"
  }
  wt clean`);
  assert.equal(refused.status, 1, refused.stderr);
  assert.match(refused.stderr, /cleanup refused: cannot lock ~\/\.cache\/wt-trash\/\.sweep\.lock/);
  assert.ok(existsSync(dir));
  assert.deepEqual(readdirSync(trash).filter(name => name.startsWith('run.')), []);
  rmSync(join(trash, '.sweep.lock'));
  const clean = fx.run('wt clean');
  assert.equal(clean.status, 0, clean.stderr + clean.stdout);
  assert.ok(!existsSync(dir), 'missing lock is created and normal cleanup still succeeds');
});

test('foreground trash publication stalled lock: wt clean refuses within its bound', { skip: NO_ZSH }, async t => {
  const fx = fixture(t, { ownProcesses: true });
  const dir = fx.add('landed', { commit: true });
  fx.land('chore/landed');
  const trash = join(fx.env.HOME, '.cache', 'wt-trash');
  mkdirSync(trash, { recursive: true });
  const barrier = join(trash, 'owner-ready');
  // The owner has no output pipes to retain, and stops only after acquiring the real lock.
  const owner = spawn('zsh', ['-f', '-c', `
    zmodload zsh/system || exit 21
    : >> "$TRASH/.sweep.lock" || exit 22
    zsystem flock -f lock "$TRASH/.sweep.lock" || exit 22
    print -r -- "$sysparams[pid]" > "$TRASH/owner-ready"
    kill -STOP "$sysparams[pid]"
    zsystem flock -u "$lock"
  `], { env: { ...fx.env, TRASH: trash }, detached: true, stdio: 'ignore' });
  fx.track(owner.pid);
  const ownerClosed = once(owner, 'close');
  for (const end = Date.now() + 5000; !existsSync(barrier) && Date.now() < end;) await sleep(20);
  assert.ok(existsSync(barrier), 'owner acquired the lock and published its barrier');
  assert.equal(read(barrier).trim(), String(owner.pid));
  const ownerState = () => {
    const reading = readPs(owner.pid, { fields: ['stat'], env: fx.env });
    assert.equal(reading.state, 'alive', reading.detail);
    return reading.rows[0].stat;
  };
  for (const end = Date.now() + 5000; !ownerState().startsWith('T') && Date.now() < end;) await sleep(20);
  assert.match(ownerState(), /^T/, 'observed SIGSTOP after the lock barrier');
  const registered = fx.git('-C', fx.main, 'worktree', 'list', '--porcelain');
  const branch = fx.git('-C', fx.main, 'rev-parse', 'chore/landed');
  const checkPreserved = () => {
    assert.ok(existsSync(join(dir, '.git')), 'worktree is untouched');
    assert.equal(fx.git('-C', fx.main, 'worktree', 'list', '--porcelain'), registered);
    assert.equal(fx.git('-C', fx.main, 'rev-parse', 'chore/landed'), branch);
    assert.deepEqual(readdirSync(trash).filter(name => name.startsWith('run.')), [], 'no run or owner record published');
  };
  const clean = async () => {
    const child = spawn(join(OPS, '..', 'bin', 'orbit'), ['wt', 'clean'], {
      cwd: fx.main, env: { ...fx.env, ORBIT_CLEAN_WAIT: '0.2' }, detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    fx.track(child.pid);
    let stdout = '', stderr = '', exited = false, closed = false;
    child.stdout.on('data', data => { stdout += data; });
    child.stderr.on('data', data => { stderr += data; });
    child.on('exit', () => { exited = true; });
    const done = once(child, 'close').then(([status, signal]) => { closed = true; return { status, signal }; });
    const started = Date.now();
    let timer;
    try {
      // clock-allow: real stopped-lock negative; this deadline fails an unbounded production wait, without coordinating readiness.
      const result = await Promise.race([done, new Promise(resolve => { timer = setTimeout(() => resolve(null), 9000); })]);
      const evidence = JSON.stringify({ exited, closed, status: child.exitCode, owner: ownerState(), stdout, stderr });
      checkPreserved();
      assert.ok(result, `foreground lock wait exceeded 9s: ${evidence}`);
      assert.ok(Date.now() - started < 10_000, evidence); // clock-allow: AC1 explicitly requires the real production lock timeout to finish within ten seconds.
      assert.equal(result.status, 75, evidence);
      assert.match(stderr, /cleanup refused: ~\/\.cache\/wt-trash\/\.sweep\.lock is still held after 2s/);
      assert.match(stderr, /background delete may be stopped; try again when it finishes/);
      assert.doesNotMatch(stderr, /another clean-up.*is still running/);
      assert.match(ownerState(), /^T/, 'refusal leaves the lock owner alone');
      assert.throws(() => process.kill(child.pid, 0), { code: 'ESRCH' });
    } finally { clearTimeout(timer); }
  };
  await clean();
  await clean(); // A refusal releases the whole-run lock, so this also reaches the trash lock.
  process.kill(owner.pid, 'SIGCONT');
  assert.deepEqual(await ownerClosed, [0, null], 'continued owner releases its lock and is waited for');
  assert.throws(() => process.kill(owner.pid, 0), { code: 'ESRCH' });
  const released = spawnExited(join(OPS, '..', 'bin', 'orbit'), ['wt', 'clean'], {
    cwd: fx.main, env: fx.env, encoding: 'utf8', timeout: 90_000, detached: true,
  });
  fx.track(released.pid);
  assert.equal(released.status, 0, released.stderr + released.stdout);
  await waitForResidentCleanup({ groups: [released.pid] });
  assert.throws(() => process.kill(-released.pid, 0), { code: 'ESRCH' });
  assert.match(plain(released.stdout), /chore\/landed +✓ removed/);
  assert.ok(!existsSync(dir));
  assert.ok(!fx.git('-C', fx.main, 'worktree', 'list', '--porcelain').includes(dir));
  assert.equal(spawnExited('git', ['-C', fx.main, 'show-ref', '--verify', '--quiet', 'refs/heads/chore/landed'], { env: fx.env }).status, 1);
});

test('post-claim trash recovery refusal: withheld deletion reports the live owner and reaps every process', { skip: NO_ZSH }, async t => {
  const fx = fixture(t), trash = join(fx.env.HOME, '.cache', 'wt-trash');
  mkdirSync(join(trash, 'run.old/0-kept'), { recursive: true });
  const rm = join(fx.env.PATH.split(':')[0], 'rm');
  writeFileSync(rm, `#!/bin/sh
case "$*" in */0-kept)
  printf '%s\\n' "$$" > "$TRASH/boundary.pid.next"
  mv "$TRASH/boundary.pid.next" "$TRASH/boundary.pid"
  zsh -f -c 'zmodload zsh/system; zsystem flock -t 2 -f lock "$TRASH/.sweep.lock" && : > "$TRASH/claim-free"' || exit 24
  printf 'deletion-child\\n' > "$TRASH/phase"
  printf 'before-rm\\n' > "$TRASH/last-marker"
  while [ ! -f "$TRASH/delete-release" ]; do kill -STOP "$$"; done
esac
exec /bin/rm "$@"
`);
  chmodSync(rm, 0o755);
  const r = await recoverTrash(fx, '_wt_sweep_trash "$TRASH/run.missing"', {
    env: { TRASH: trash }, progressTimeoutMs: 250,
  });
  assert.equal(r.error?.code, 'ETIMEDOUT', r.detail);
  assert.match(r.error.message, /deletion-child; last marker: before-rm/, r.detail);
  const e = r.evidence;
  assert.equal(e.deadline, 'progress', r.detail);
  assert.equal(e.phase, 'deletion-child\n', r.detail);
  assert.equal(e.lastMarker, 'before-rm\n', r.detail);
  assert.equal(e.claimFree, true, r.detail);
  assert.equal(e.exited, false, 'a live caller wait, not retained pipes after exit');
  assert.equal(e.closed, false, r.detail);
  assert.equal(e.status, null, r.detail);
  assert.equal(e.owners['run.old'], `${e.caller}\n`, r.detail);
  assert.equal(e.processes.state, 'alive', r.detail);
  assert.ok(e.processes.rows.some(row => row.pid === String(e.caller) && !/^[ZT]/.test(row.stat)), r.detail);
  assert.ok(e.processes.rows.some(row => row.pid === String(e.boundary) && row.stat.startsWith('T')), r.detail);
  assert.ok(existsSync(join(trash, 'run.old/0-kept')), 'refusal does not pretend deletion succeeded');
  assert.equal(r.cleanup.closed, true, r.detail);
  assert.ok(r.cleanup.pids.includes(e.boundary), r.detail);
  for (const pid of [r.cleanup.group, ...r.cleanup.pids]) assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
  assert.throws(() => process.kill(-r.cleanup.group, 0), { code: 'ESRCH' });
  assert.ok(existsSync(fx.base), 'all owned processes are gone while scratch still exists');
});

test('trash recovery stalled handoff: leftover-trash fixture reports stalled sweeper progress', { skip: NO_ZSH }, async t => {
  const fx = fixture(t), trash = join(fx.env.HOME, '.cache', 'wt-trash');
  for (const name of ['run.unowned/0-kept', 'run.bad/0-kept']) mkdirSync(join(trash, name), { recursive: true });
  writeFileSync(join(trash, 'run.bad.pid'), 'not-a-pid\n');
  const r = await recoverTrash(fx, '', { contend: true, env: { TRASH: trash } });
  assert.equal(r.error, undefined, r.detail);
  assert.equal(r.status, 0, r.detail);
  assert.equal(r.evidence.owner, null, r.detail);
  assert.equal(r.evidence.nextOwner.trim(), String(r.evidence.holder), r.detail);
  assert.ok(r.evidence.processes.rows.some(row => row.pid === String(r.evidence.holder) && row.stat.startsWith('T')), r.detail);
  assert.match(read(join(trash, 'sweep.log')), /cannot claim trash.*retry/);
  assert.ok(existsSync(join(trash, 'run.unowned/0-kept')));
  assert.ok(existsSync(join(trash, 'run.bad/0-kept')));
  assert.equal(read(join(trash, 'run.bad.pid')), 'not-a-pid\n');
});

test('orbit wt clean: the sweep is _wt_sweep_trash, never a bare detached rm -rf of the trash (source)', () => {
  const clean = body(SRC, '_wt_clean');
  assert.ok(!clean.includes('nohup rm -rf'), 'no unthrottled delete of the trash');
  assert.ok(clean.includes(`( trap '' HUP; _wt_sweep_trash "$trash" "$trash_owner" >/dev/null 2>&1 & )`), 'detached, surviving the terminal');
  const sweep = body(SRC, '_wt_sweep_trash');
  assert.match(sweep, /gentle=\(nice -n 19\)/);
  assert.match(sweep, /gentle\+=\(taskpolicy -b\)/);
  assert.match(sweep, /gentle\+=\(ionice -c3\)/);
  assert.match(sweep, /for item in "\$trash"\/\*\(DN\); do/, 'one trashed worktree at a time');
});

// ── the last look before a removal, and one clean-up at a time (BF-MWEN50MPNDHM) ──
// _wt_clean judged a worktree's lock and agents once, then removed it later: a launch that reserved the worktree in
// between lost its fresh lock and its folder, and two runs judged the same worktrees at once. Each fixture's git
// wrapper acts right after the worktree's landed check, which is after the judgement and before the removal.

// after(dir, then): a git wrapper that runs `then` once, right after the judgement of dir.
const afterJudged = (dir, then, flag) => `git() { command git "$@"; local rc=$?
  if [[ "$*" == ${JSON.stringify(`-C ${dir} merge-base --is-ancestor `)}* && ! -e ${JSON.stringify(flag)} ]]; then : > ${JSON.stringify(flag)}; ${then}; fi
  return $rc; }`;
const lockOf = (fx, dir) => fx.git('-C', fx.main, 'worktree', 'list', '--porcelain').split('\n\n')
  .find((b) => b.split('\n')[0] === `worktree ${dir}`)?.match(/^locked ?(.*)$/m)?.[1] ?? null;

// BF-MWTFMEIHMRWH: a Claude session that crashed never ran SessionEnd, so its lock kept Agent View's row removal (git
// worktree remove) refused until wt clean. The cleanup and dry-run probes sweep those locks; read-only views do not.
const endedPid = () => spawnExited(process.execPath, ['-e', '0']).pid;
const lastSession = (fx, dir) => join(fx.git('-C', dir, 'rev-parse', '--absolute-git-dir'), 'orbit-last-session');
const probeRun = '_p=$(mktemp -d); _wt_probe "$_p"; print -r -- "probe=$?"; cat "$_p/released"; print -r -- "--"; cat "$_p/sweep-errors"';

test('R1: the worktree probe releases a crashed Claude session lock, so Agent View can remove its worktree (source)', () => {
  const probe = body(SRC, '_wt_probe'), sweep = body(SRC, '_wt_sweep');
  assert.ok(probe.includes('_wt_sweep "$1" & pids+=($!)'), 'the probe waits for the sweep');
  assert.ok(sweep.includes('worktree-release.mjs" --sweep "$ORBIT_MAIN" > "$1/released" 2> "$1/sweep-errors"'));
  assert.match(sweep, /\n {2}return 0\n$/, 'a sweep that keeps a lock never fails the probe');
});

test('R1: the worktree probe releases a crashed Claude session lock, so Agent View can remove its worktree', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const crashed = fx.add('crashed'), live = fx.add('live'), dead = endedPid();
  fx.git('-C', fx.main, 'worktree', 'lock', '--reason', `orbit:session=S1@${dead}`, crashed);
  fx.git('-C', fx.main, 'worktree', 'lock', '--reason', `orbit:session=S2@${process.pid}`, live);
  const remove = (dir) => spawnExited('git', ['-C', fx.main, 'worktree', 'remove', dir], { env: fx.env, encoding: 'utf8' });
  const before = remove(crashed);
  assert.notEqual(before.status, 0);
  assert.match(before.stderr, /locked/);
  const r = fx.run(probeRun);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, `probe=0\nOrbit released session lock: ${crashed}\n--\n`);
  assert.equal(lockOf(fx, crashed), null);
  assert.equal(read(lastSession(fx, crashed)), `orbit:session=S1@${dead}\n`, 'resume evidence saved before the unlock');
  assert.equal(lockOf(fx, live), `orbit:session=S2@${process.pid}`, 'a live session keeps its lock');
  const after = remove(crashed);
  assert.equal(after.status, 0, after.stderr);
  assert.equal(existsSync(crashed), false);
  assert.notEqual(remove(live).status, 0, 'and its worktree');

  const again = fx.add('again');
  fx.git('-C', fx.main, 'worktree', 'lock', '--reason', `orbit:session=S3@${dead}`, again);
  const dry = fx.run('_wt_clean -n');
  assert.equal(dry.status, 0, dry.stderr);
  assert.ok(plain(dry.stdout).includes(`Orbit released session lock: ${again}`), dry.stdout);
  assert.equal(lockOf(fx, again), null, 'a dry run sweeps too');
  assert.ok(existsSync(again), 'and removes nothing');
});

test('the worktree probe keeps a lock it cannot release and still succeeds, within the sweep bound', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const busy = fx.add('busy'), dead = endedPid();
  fx.git('-C', fx.main, 'worktree', 'lock', '--reason', `orbit:session=S1@${dead}`, busy);
  withTransition(busy, () => {
    const started = Date.now(), r = fx.run(probeRun), took = Date.now() - started;
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^probe=0\n--\nOrbit kept session lock: .*lock busy/);
    assert.ok(took < SWEEP_WAIT_MS + 10_000, `the probe returned after ${took} ms`);
  });
  assert.equal(lockOf(fx, busy), `orbit:session=S1@${dead}`);
  assert.equal(existsSync(lastSession(fx, busy)), false);
});

test('the last look before a removal: the lock is compared, agents are read again and one run holds the repository (source)', () => {
  const clean = body(SRC, '_wt_clean');
  assert.ok(clean.includes('if (( ! dry )) && [[ -z $_wt_clean_lock ]]; then _wt_clean_alone _wt_clean "$@"; return; fi'), 'only a run that removes takes the whole-run lock');
  assert.ok(clean.indexOf('_wt_recheck "$wpath"') < clean.indexOf('_wt_remove_rows "$wpath"'), 'the last look precedes row removal');
  assert.ok(clean.indexOf('_wt_recheck "$wpath"') < clean.indexOf('_wt_transition _wt_retire "$wpath"'), 'the last look precedes retirement without rows');
  const rows = body(SRC, '_wt_remove_rows');
  assert.ok(rows.indexOf('_wt_transition _wt_unlock_orbit') < rows.indexOf('command claude rm'), 'unlock before removing rows');
  assert.ok(rows.indexOf('command claude rm') < rows.indexOf('_wt_transition _wt_retire'), 'remove rows outside the transitions, before retirement');
  assert.ok(rows.includes('_wt_transition _wt_retire "$dir" \'\' "$trashpath"'), 'retirement expects no lock after row removal');
  assert.ok(clean.indexOf('zsystem flock -u "$_wt_clean_lock"') < clean.indexOf('_wt_sweep_trash "$trash"'), 'the lock is released before the detached sweep starts');
  const recheck = body(SRC, '_wt_recheck');
  assert.ok(recheck.includes('facts=$(_agent_holds) ||'), 'a hold scan that fails keeps the worktree');
  const retire = body(SRC, '_wt_retire');
  assert.ok(retire.includes('_wt_unlock_orbit "$1" "$2"'), 'the unlock is given the lock that was judged');
  assert.ok(retire.indexOf('_wt_unlock_orbit') < retire.indexOf('mv "$1" "$3"') && retire.indexOf('mv "$1" "$3"') < retire.indexOf('worktree prune'), 'compare, unlock, move and prune, in that order, in one transition');
  const transition = body(SRC, '_wt_transition');
  assert.ok(transition.includes('worktree-owner.mjs" transition-take "$ORBIT_MAIN" --holder "$me"'), 'the same folder lock the Node side takes, held for this shell');
  assert.ok(transition.includes('} always {'), 'released on every way out');
  const unlock = body(SRC, '_wt_unlock_orbit');
  assert.ok(unlock.includes('[[ $reason == orbit:* && $reason == "$2" ]] || return 2'), 'another lock than the judged one is never removed');
  const alone = body(SRC, '_wt_clean_alone');
  assert.match(alone, /zsystem flock -t "\$wait" -i 0\.1 -f _wt_clean_lock "\$lock"/, 'a bounded wait on a flock, which its holder\'s death releases');
  assert.ok(alone.includes('} always {'), 'released on every way out');
});

test('clean-up keeps a worktree whose lock changed after it was judged', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const lock = (dir, reason) => `command git -C "$ORBIT_MAIN" worktree lock --reason ${JSON.stringify(reason)} ${JSON.stringify(dir)}`;
  const unlock = (dir) => `command git -C "$ORBIT_MAIN" worktree unlock ${JSON.stringify(dir)}`;
  const held = (k) => { const dir = fx.add(k); fx.git('-C', fx.main, 'worktree', 'lock', '--reason', 'orbit:session=old@1', dir); return dir; };
  // each worktree is eligible when judged; what happens to its lock before the removal decides
  const launched = fx.add('launched'), taken = held('taken'), ended = held('ended'), same = held('same');
  const launch = `orbit:launch=${Date.now()}`;
  const r = fx.run([
    afterJudged(launched, lock(launched, launch), join(fx.base, 'f1')),
    'functions -c git git1',
    afterJudged(taken, `${unlock(taken)}; ${lock(taken, 'orbit:session=new@2')}`, join(fx.base, 'f2')).replace('command git "$@"', 'git1 "$@"'),
    'functions -c git git2',
    afterJudged(ended, unlock(ended), join(fx.base, 'f3')).replace('command git "$@"', 'git2 "$@"'),
    '_wt_clean',
  ].join('\n'));
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const out = plain(r.stdout);
  assert.ok(existsSync(launched), `a launch reserved it after the judgement: it stays\n${out}`);
  assert.equal(lockOf(fx, launched), launch, 'and keeps its new lock');
  assert.match(out, /chore\/launched +· keep: its lock changed after it was judged\n/);
  assert.ok(existsSync(taken), `another session took it over: it stays\n${out}`);
  assert.equal(lockOf(fx, taken), 'orbit:session=new@2');
  assert.match(out, /chore\/taken +· keep: its lock changed after it was judged\n/);
  assert.ok(!existsSync(ended), `its session ended and the lock went: still eligible\n${out}`);
  assert.ok(!existsSync(same), `the judged lock is still the one there: released and removed\n${out}`);
  assert.match(out, /^removed 2 · kept 2 · \d+s$/m);

  // the failure mode: a lock that cannot be read at the last look keeps the worktree
  const unread = held('unread');
  const blind = fx.run([
    afterJudged(unread, ':', join(fx.base, 'f4')).replace('command git "$@"',
      `if [[ -e ${JSON.stringify(join(fx.base, 'f4'))} && "$*" == *"worktree list --porcelain" ]]; then return 128; fi; command git "$@"`),
    '_wt_clean',
  ].join('\n'));
  assert.equal(blind.status, 0, blind.stderr + blind.stdout);
  assert.ok(existsSync(unread), plain(blind.stdout));
  assert.equal(lockOf(fx, unread), 'orbit:session=old@1', 'nothing was unlocked blind');
  assert.match(plain(blind.stdout), /chore\/unread +· keep: cannot read its lock\n/);
});

test('clean-up re-checks for an agent just before it removes a worktree', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const late = fx.add('late'), quiet = fx.add('quiet'), idle = fx.add('idle');
  writeFileSync(fx.env.OPS_MERGED_FIXTURE, JSON.stringify([{ number: 7, headRefName: 'chore/idle', headRefOid: fx.git('-C', idle, 'rev-parse', 'HEAD') }]));
  // the idle session this run ends is in both readings; the agent in `late` only starts after the probe
  const sitting = (dir, key, status) => [`AGENT\t${key}\t${key.split(':')[0]}\t${key.split(':')[1]}\t\tinteractive\t${status}\t${NOW - 60}\t${dir}\t\t`, `HOLD\t${dir}\t${key}\tfolder\t${NOW - 60}\t`];
  const flag = join(fx.base, 'started');
  const text = (lateHolds) => [
    `_agent_holds() { print -r -- "$EARLY"; if [[ -e ${JSON.stringify(flag)} ]]; then ${lateHolds}; fi; return 0; }`,
    afterJudged(late, ':', flag),
    '_wt_clean',
  ].join('\n');
  const stubs = { roots: `${idle}\tclaude (pid 77)`, env: { EARLY: sitting(idle, 'claude:77', 'idle').join('\n'), LATE: sitting(late, 'codex:4242', 'working').join('\n') } };
  const r = fx.run(text('print -r -- "$LATE"'), stubs);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const out = plain(r.stdout);
  assert.ok(existsSync(late), `an agent started in it after the probe: it stays\n${out}`);
  assert.match(out, /chore\/late +· keep: an agent started here after it was judged \(codex:4242\)\n/);
  assert.ok(!existsSync(quiet), `nothing new in it: removed\n${out}`);
  assert.ok(!existsSync(idle), `the idle session this run ended is no new agent: removed\n${out}`);
  assert.match(out, /^removed 2 · kept 1 · \d+s$/m);

  // the failure mode: a hold scan that fails at the last look keeps the worktree
  rmSync(flag);
  const blind = fx.run(text('return 1'), { env: { EARLY: '' } });
  assert.equal(blind.status, 0, blind.stderr + blind.stdout);
  assert.ok(existsSync(late), plain(blind.stdout));
  assert.match(plain(blind.stdout), /chore\/late +· keep: cannot verify live agents\n/);
});

// Each subshell owns its deadline; parent timeouts cannot rescue it after SIGKILL.
const gateWaitShell = bound => `
  zmodload zsh/datetime
  wait_gate() {
    local file=$1
    local -F deadline=$(( EPOCHREALTIME + ${bound} ))
    while [[ ! -e $file && -d \${file:h} ]] && (( EPOCHREALTIME < deadline )); do sleep 0.05; done
    [[ -e $file ]] || exit 1
  }
`;
function cleanupRaceShell(out, again, bound = 100, releaseDead = true) {
  return [
    gateWaitShell(bound),
    // a run started with GATE set stops at its fetch, holding the whole-run lock, until the gate file exists
    'git() { if [[ -n $GATE && "$*" == *"fetch -q origin"* ]]; then : > "$GATE.in"; wait_gate "$GATE"; fi; command git "$@"; }',
    'held() { ( GATE=$1.gate _wt_clean > "$1.out" 2>&1; print -r -- $? > "$1.rc" ) & print -r -- $! > "$1.pid"; wait_gate "$1.gate.in"; }',
    `held ${JSON.stringify(out('first'))}; first=$!`,
    // while the first run holds the repository: a dry run still reads, a second run gives up after its bounded wait
    `_wt_clean -n > ${JSON.stringify(out('dry.out'))} 2>&1; print -r -- "dry=$?"`,
    `ORBIT_CLEAN_WAIT=0.3 _wt_clean > ${JSON.stringify(out('refused.out'))} 2>&1; print -r -- "refused=$?"`,
    // a second run that waits long enough runs once the first is done (it marks second.in as it asks for the lock)
    `( zsystem() { [[ $1 == flock && $2 == -t ]] && : > ${JSON.stringify(out('second.in'))}; builtin zsystem "$@"; }; _wt_clean > ${JSON.stringify(out('second.out'))} 2>&1; print -r -- $? > ${JSON.stringify(out('second.rc'))} ) & second=$!`,
    `wait_gate ${JSON.stringify(out('second.in'))}; : > ${JSON.stringify(out('first.gate'))}; wait $first $second`,
    // a holder that dies releases the lock: nothing is left to reclaim
    `git -C ${JSON.stringify(again)} reset -q --hard origin/staging`,
    `held ${JSON.stringify(out('dead'))}; kill -KILL $!; wait $! 2>/dev/null`,
    `ORBIT_CLEAN_WAIT=5 _wt_clean > ${JSON.stringify(out('after.out'))} 2>&1; print -r -- "after=$?"`,
    releaseDead ? `: > ${JSON.stringify(out('dead.gate'))}` : '',
  ].join('\n');
}

test('a gate accepts a present file at its deadline and refuses timeout or a removed folder', { skip: NO_ZSH }, t => {
  const base = mkdtempSync(join(tmpdir(), 'ops-gate-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const file = join(base, 'gate');
  writeFileSync(file, '');
  const run = (file, bound) => spawnExited('zsh', ['-f', '-c',
    gateWaitShell(bound) + `wait_gate ${JSON.stringify(file)}; print continued`], { encoding: 'utf8', timeout: 5000 });
  assert.equal(run(file, 0).stdout, 'continued\n', 'a file wins even at the deadline');
  rmSync(file);
  for (const result of [run(file, 0.1), run(join(base, 'gone', 'gate'), 100)]) {
    assert.equal(result.status, 1, result.stderr);
    assert.equal(result.stdout, '', 'an abandoned wait exits before running the clean-up');
  }
});

test('a killed test leaves no waiting shell behind', { skip: NO_ZSH, timeout: 30_000 }, async t => {
  const fx = fixture(t, { ownProcesses: true });
  const track = fx.track;
  const out = k => join(fx.base, k);
  const child = fx.run(cleanupRaceShell(out, fx.main, 3), { launch: (cmd, args, opts) => {
    const driver = `require('node:child_process').spawnSync(${JSON.stringify(cmd)}, ${JSON.stringify(args)}, ${JSON.stringify(opts)});`;
    return spawn(process.execPath, ['-e', driver], { detached: true, stdio: 'ignore', env: fx.env });
  } });
  track(child.pid);
  const gone = once(child, 'exit');
  for (const deadline = Date.now() + 10_000; !existsSync(out('first.gate.in'));) {
    assert.ok(Date.now() < deadline, 'the held clean-up reached its fetch gate');
    await sleep(20);
  }
  child.kill('SIGKILL');
  assert.deepEqual(await gone, [null, 'SIGKILL'], 'the test parent was killed while its shell was waiting');
  // Rename atomically hides fx.base from the orphaned wait_gate without racing concurrent writes from the dying shell
  // (rmSync alone can fail with ENOTEMPTY on macOS while the shell writes dry.out/refused.out).
  const removed = `${fx.base}.removed`;
  t.after(() => rmSync(removed, { recursive: true, force: true }));
  renameSync(fx.base, removed);
  await waitForExit(fx.base, { tries: 100, intervalMs: 80, what: 'orphaned gate shell' });
  rmSync(removed, { recursive: true, force: true });
});

test('a killed holder leaves no orphaned git wrapper after the gate deadline', { skip: NO_ZSH, timeout: 30_000 }, async t => {
  const fx = fixture(t, { ownProcesses: true }), out = k => join(fx.base, k);
  // This checks the gate shell's lifetime, not macOS background deletion scheduling. Keep real rm.
  fx.env.TRASH = join(fx.env.HOME, '.cache', 'wt-trash');
  fixturePriority(fx);
  const track = fx.track;
  const again = fx.add('again');
  const result = fx.run(cleanupRaceShell(out, again, 5, false), { launch: (cmd, args, opts) => {
    const child = spawnExited(cmd, args, { ...opts, detached: true });
    track(child.pid);
    return child;
  } });
  assert.equal(result.status, 0, result.stderr);
  assert.ok(!existsSync(out('dead.gate')), 'the killed holder is never released by the test');
  await waitForExit(fx.base, { tries: 100, intervalMs: 80, what: 'killed holder git wrapper' });
  assert.ok(existsSync(fx.base), 'the deadline works even while the fixture folder remains');
});

test('two clean-ups at once run one after the other', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const dir = fx.add('done'), again = fx.add('again');
  fx.git('-C', again, 'commit', '-q', '--allow-empty', '-m', 'not landed yet');
  const out = (k) => join(fx.base, k);
  const r = fx.run(cleanupRaceShell(out, again));
  const say = (k) => plain(read(out(k)));
  assert.equal(r.stdout, 'dry=0\nrefused=75\nafter=0\n', r.stderr);
  assert.deepEqual(wouldRemove(say('dry.out')), ['chore/done'], '-n takes no whole-run lock');
  const holder = read(out('first.pid')).trim();
  assert.match(say('refused.out'), new RegExp(`^cleanup refused: another clean-up of \\S+ is still running after 0\\.3s \\(pid ${holder}, since \\d\\d:\\d\\d:\\d\\d\\); try again when it finishes$`, 'm'), 'the refusal names the holder');
  assert.doesNotMatch(say('refused.out'), /fetching|checking/, 'the refused run judged nothing');
  assert.equal(read(out('first.rc')).trim(), '0', say('first.out'));
  assert.match(say('first.out'), /chore\/done +✓ removed\n/);
  assert.equal(read(out('second.rc')).trim(), '0', say('second.out'));
  assert.match(say('second.out'), /checking 1 worktrees/, 'the second run judged only after the first had removed its worktree');
  assert.match(say('second.out'), /^removed 0 · kept 1 · \d+s$/m);
  assert.ok(!existsSync(out('dead.rc')), 'the killed holder never finished');
  assert.match(say('after.out'), /chore\/again +✓ removed\n/);
  assert.ok(!existsSync(dir) && !existsSync(again));
});

// ── one lock for every change of a worktree's lock (T-MWER8SVF7PY4) ──
// Clean-up read a worktree's lock, then unlocked it and moved the folder: three commands, with nothing that a
// reservation (worktree-owner.mjs reserve) waited on, so a launch that reserved in between reported success for a
// worktree clean-up then trashed. Both sides now take the repository's transition lock (orbit-owner.lock).
const OWNER = join(OPS, '..', 'plugin', 'lib', 'worktree-owner.mjs');

test('a reservation and a clean-up never both win a worktree', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const raced = fx.add('raced');
  fx.git('-C', fx.main, 'worktree', 'lock', '--reason', 'orbit:session=old@1', raced);   // a finished session's lock
  const out = (k) => join(fx.base, k);
  // between clean-up's last read of the lock and its unlock, a launch reserves the worktree (taking it over, as
  // _wt_take's retry does), and records what it was told
  const r = fx.run([
    `git() { if [[ "$*" == ${JSON.stringify(`-C ${fx.main} worktree unlock ${raced}`)} && ! -e ${JSON.stringify(out('raced.rc'))} ]]; then`,
    `  node ${JSON.stringify(OWNER)} reserve ${JSON.stringify(raced)} --takeover > ${JSON.stringify(out('raced.out'))} 2>&1; print -r -- $? > ${JSON.stringify(out('raced.rc'))}`,
    'fi; command git "$@"; }',
    '_wt_clean',
  ].join('\n'), { env: { ORBIT_OWNER_WAIT: '0.5' } });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const rc = read(out('raced.rc')).trim(), said = read(out('raced.out'));
  assert.ok(!(rc === '0' && !existsSync(raced)), `the reservation reported success (${said.trim()}) for a worktree clean-up then removed\n${plain(r.stdout)}`);
  assert.equal(rc, '1', `the reservation waited on clean-up's transition and was refused\n${said}`);
  assert.match(said, /lock busy: \S+orbit-owner\.lock is held by pid \d+ for \d+s; retry/, 'the refusal names the holder and can be retried');
  assert.ok(!existsSync(raced), 'clean-up, which held the transition, removed it');
  assert.match(plain(r.stdout), /chore\/raced +✓ removed\n/);
  const common = fx.git('-C', fx.main, 'rev-parse', '--path-format=absolute', '--git-common-dir');
  assert.ok(!existsSync(join(common, 'orbit-owner.lock')), 'clean-up released the transition lock');

  // the failure mode: a transition lock that cannot be taken (a live holder) refuses the reservation, and clean-up
  // keeps the worktree, saying why
  const blocked = fx.add('blocked');
  mkdirSync(join(common, 'orbit-owner.lock'));
  writeFileSync(join(common, 'orbit-owner.lock', 'holder.json'), JSON.stringify({ pid: process.pid, token: 'held', at: Date.now() }));
  const refused = spawnExited(process.execPath, [OWNER, 'reserve', blocked], { encoding: 'utf8', env: { ...fx.env, ORBIT_OWNER_WAIT: '0.3' } });
  assert.equal(refused.status, 1, refused.stdout);
  assert.match(refused.stderr, new RegExp(`lock busy: \\S+ is held by pid ${process.pid} for \\d+s; retry`));
  assert.equal(lockOf(fx, blocked), null, 'nothing was reserved');
  const kept = fx.run('_wt_clean', { env: { ORBIT_OWNER_WAIT: '0.3' } });
  assert.equal(kept.status, 0, kept.stderr + kept.stdout);
  assert.ok(existsSync(blocked), plain(kept.stdout));
  assert.match(plain(kept.stdout), new RegExp(`chore/blocked +· keep: cannot take the lock-transition lock \\(lock busy: \\S+ is held by pid ${process.pid} for \\d+s; retry\\)\\n`));
  assert.ok(existsSync(join(common, 'orbit-owner.lock', 'holder.json')), "another holder's lock is never removed");
  // a holder that died is taken over: the next clean-up removes the worktree and leaves no lock behind
  const dead = spawnExited(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'], { encoding: 'utf8' }).stdout;
  writeFileSync(join(common, 'orbit-owner.lock', 'holder.json'), JSON.stringify({ pid: Number(dead), token: 'dead', at: Date.now() }));
  const reclaimed = fx.run('_wt_clean', { env: { ORBIT_OWNER_WAIT: '0.3' } });
  assert.equal(reclaimed.status, 0, reclaimed.stderr + reclaimed.stdout);
  assert.match(plain(reclaimed.stdout), /chore\/blocked +✓ removed\n/);
  assert.ok(!existsSync(blocked) && !existsSync(join(common, 'orbit-owner.lock')));
});

// ── the newWorktree contract (BF-MVSY10WTO40E, AC4) ──

test('newWorktree contract: wt and dispatch cut through the project\'s newWorktree command with ORBIT_WORKTREE_INSTALL=lean and their ORBIT_WORKTREE_PURPOSE', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const log = join(fx.base, 'new-worktree.log');
  writeFileSync(join(fx.main, 'scripts', 'new-worktree.sh'), '#!/bin/sh\n' +
    `printf 'ORBIT_WORKTREE_INSTALL=%s ORBIT_WORKTREE_PURPOSE=%s args=%s\\n' "$ORBIT_WORKTREE_INSTALL" "$ORBIT_WORKTREE_PURPOSE" "$*" >> ${JSON.stringify(log)}\n` +
    'dir=$1; shift\n[ "$1" = --no-track ] && shift\nexec git worktree add -q "$dir" "$@"\n');
  chmodSync(join(fx.main, 'scripts', 'new-worktree.sh'), 0o755);
  const r = fx.run([
    'wt feat/contract || exit 1',
    'print -r -- "PWD=$PWD"',
    'print -r -- "LEAK=${ORBIT_WORKTREE_INSTALL-unset}/${ORBIT_WORKTREE_PURPOSE-unset}"',
    '_bg_wt chore/dispatched >/dev/null || exit 1',
  ].join('\n'));
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const wtDir = join(`${fx.main}-wt`, 'feat-contract');   // paths.worktrees' default, beside the main checkout
  assert.match(r.stdout, new RegExp(`^PWD=${wtDir}$`, 'm'), 'wt opens the worktree it cut');
  assert.match(r.stdout, /^LEAK=unset\/unset$/m, 'the hint goes to the command only, never into the shell');
  assert.deepEqual(read(log).trim().split('\n'), [
    `ORBIT_WORKTREE_INSTALL=lean ORBIT_WORKTREE_PURPOSE=wt args=${wtDir} --no-track -b feat/contract origin/staging`,
    `ORBIT_WORKTREE_INSTALL=lean ORBIT_WORKTREE_PURPOSE=dispatch args=${fx.wt('chore-dispatched')} --no-track -b chore/dispatched origin/staging`,
  ]);
});

test('newWorktree contract: every caller names its purpose, and mint and brainstorm pass theirs to the commands that cut their worktrees (source)', () => {
  const calls = [...SRC.matchAll(/^(?!#).*\b_orbit_new_worktree (\S+) /gm)].map((m) => m[1]);
  assert.deepEqual([...new Set(calls)].sort(), ['dispatch', 'resume', 'wt']);
  assert.match(body(SRC, '_orbit_worktree_env'), /ORBIT_WORKTREE_INSTALL=lean ORBIT_WORKTREE_PURPOSE=\$purpose "\$@"/);
  assert.match(body(SRC, '_wt_mint'), /_orbit_worktree_env mint _orbit_cmd mint /);
  assert.match(body(SRC, '_wt_brainstorm'), /_orbit_worktree_env brainstorm node "\$OPS_DIR\/brainstorm\.mjs" backlog-wt /);
});

// ── keeps menu uplift (AC10) ──

// Freeze only the pane reader's date +%s; its cache operations remain real.
function worktreesCacheFixture(t, age) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'ops-worktrees-cache-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = join(dir, 'bin'), cache = join(dir, 'cache');
  mkdirSync(bin); mkdirSync(cache);
  writeFileSync(join(cache, 'started'), '1000\n');
  writeFileSync(join(bin, 'date'), '#!/bin/sh\n[ "$1" = +%s ] || exit 1\nprintf "%s\\n" "$FIXTURE_NOW"\n');
  chmodSync(join(bin, 'date'), 0o755);
  const env = { ...withoutOrbitEnv(), HOME: dir, PATH: `${bin}:${process.env.PATH}`, // path-allow: git and zsh exercise the scratch worktree commands with provider stubs
    FIXTURE_NOW: String(1000 + age), FZF_PREVIEW_LINES: '11', FZF_PREVIEW_COLUMNS: '60' };
  return { cache, pane: () => {
    const r = spawnExited('sh', [VIEW, 'pane', cache, '__worktrees__'], { cwd: dir, encoding: 'utf8', env });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    return r.stdout;
  } };
}

for (const age of [4, 10]) test(`keeps menu uplift: the pane is read from the cache at controlled age ${age}s`, (t) => {
  const { cache, pane } = worktreesCacheFixture(t, age);
  assert.equal(plain(pane()), '\n'.repeat(4) + ' '.repeat(11)
    + `⠙  building the WORKTREES preview  ${age}s\n\n`, 'missing pane: exact age, label, spinner and centering');
  assert.ok(existsSync(join(cache, 'loading')));
  writeFileSync(join(cache, '.__worktrees__.tmp'), 'UNFINISHED\n');
  assert.equal(plain(pane()), '\n'.repeat(4) + ' '.repeat(11)
    + `⠹  building the WORKTREES preview  ${age}s\n\n`, 'unfinished summary is not published');
  rmSync(join(cache, 'started'));
  assert.equal(plain(pane()), '\n'.repeat(4) + ' '.repeat(11)
    + '⠸  building the WORKTREES preview  0s\n\n', 'missing start metadata falls back to exactly zero');
  assert.ok(existsSync(join(cache, 'loading')));
  writeFileSync(join(cache, 'pane.__worktrees__'), 'SUMMARY\n');
  assert.equal(pane(), 'SUMMARY\n', 'then the built pane, as cached');
  assert.ok(!existsSync(join(cache, 'loading')), 'published summary clears the loader');
});

test('keeps menu uplift: the summary is built in the cache and the clean key shows progress and the toast (source)', () => {
  // The background local collection shares BACKLOG facts; cleanup judgement stays in the full view.
  const collect = body(MENU, '_ops_local_collect');
  assert.match(collect, /_backlog_pane "\$c"/);
  assert.match(collect, /_ops_preview __worktrees__ "\$c" > "\$c\/pane\.__worktrees__"/);
  assert.match(MENU, /^ {4}__worktrees__\)\n(?: {6}print .*\n)+ {6}_wt_facts --trunk \| node "\$OPS_DIR\/clean_view\.mjs" --band\n {6}print\n {6}if \[\[ -n \$2 \]\]; then node "\$OPS_DIR\/for_you\.mjs" worktrees "\$2"\n {6}else _wt_clean --summary; fi ;;/m);
  // the clean key: CLEAN UP through _ops_run (phases, the activity log, the completion toast), then the reload
  assert.match(body(SRC, '_wt_view_key'), /clean\) _ops_run 'CLEAN UP' _wt_clean ;;/);
  assert.ok(body(SRC, '_wt_view').includes('execute($src; _wt_view_key clean)+$reload'), 'the toast finishes before fzf reloads');
});

test('keeps menu uplift: the menu builds the WORKTREES summary in the background, and the clean key prints its phases and toast', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const dir = fx.add('done');
  const sum = fx.run('_ops_preview __worktrees__');
  assert.equal(sum.status, 0, sum.stderr);
  assert.match(plain(sum.stdout), /^ {2}trunk ━+● now/m, 'the trunk band');
  assert.match(plain(sum.stdout), /^1 eligible now · 0 kept$/m);
  assert.match(plain(sum.stdout), /^ {2}✓ chore\/done$/m);
  const built = fx.run([
    '_ops_cache_start; c=$_OPS_CACHE',
    'for i in {1..160}; do [[ -f $c/pane.__worktrees__ ]] && break; sleep 0.25; done',
    'print -r -- "PANE<<$(<$c/pane.__worktrees__)>>"; _ops_cache_stop',
  ].join('\n'));
  assert.equal(built.status, 0, built.stderr);
  assert.match(plain(built.stdout), /PANE<<[\s\S]*trunk ━+● now[\s\S]*\/done · no agent in this folder[\s\S]*Enter opens WORKTREES; cleanup checks run there\.>>/m, built.stdout);
  assert.doesNotMatch(plain(built.stdout), /eligible now/, 'cached local facts do not claim a cleanup judgement');
  const r = fx.run('_wt_view_key clean');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const out = plain(r.stdout);
  for (const p of ['▸ 1 of 3 · fetching origin/staging', '▸ 2 of 3 · looking for live agents', '▸ 3 of 3 · checking 1 worktrees']) assert.ok(out.includes(p), `${p}\n${out}`);
  assert.match(out, /▌ ✓ CLEAN UP {2}removed 1, kept 0 · \d+s/, 'the completion toast');
  assert.ok(!existsSync(dir));
  assert.match(read(fx.env.OPS_ACTIVITY_LOG), /^■\t[^\t]+\tCLEAN UP\t0\t\d+\tremoved 1, kept 0\t[^\n]*$/m, 'and the activity log');
});

// ── preview ages survive a vanishing worktree (BF-MV8ZQSSLT7LF) ──
// The view's rows (_wt_clean --preview) are still being computed when c runs CLEAN UP on the same worktrees:
// the preview pipes into fzf, and its stderr is the terminal the clean then prints on. A worktree renamed into
// the trash between _wt_times's HEAD read and a later git call printed git's "fatal: cannot change to", and the
// merge lookup it emptied sent '' to _age, whose $(( EPOCHSECONDS - '' )) failed with "bad math expression".

test('preview ages survive a vanishing worktree: _age prints - for an empty or non-numeric reading, and every git call in _wt_times is silent (source)', () => {
  assert.match(body(SRC, '_age'), /^\s*\[\[ \$1 == <-> \]\] \|\| \{ print -r -- -; return; \}$/m, '_age guards its operand before the arithmetic');
  const calls = body(SRC, '_wt_times').match(/_wt_read_git "\$w"[^\n|;)]*/g);
  assert.ok(calls.length >= 6, `the git calls of _wt_times: ${calls.length}`);
  for (const call of calls) assert.match(call, /2>\/dev\/null/, `silent, so a worktree gone under the scan prints nothing: ${call}`);
});

test('preview ages survive a vanishing worktree: _wt_times prints - fields and nothing on stderr when the folder goes after its HEAD read or its merge check, and _age \'\' is -', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  // gone(k, after): _wt_times on a landed worktree whose folder is moved away right after the first git call
  // matching `after`, as the clean key's rename-into-trash does while the view's preview is still scanning it
  const gone = (k, after) => fx.run([
    `git() { command git "$@"; local rc=$?; [[ "$*" == *${JSON.stringify(after)}* && -d $GONE ]] && mv "$GONE" "$GONE.trash"; return $rc; }`,
    '_wt_times "$GONE"',
  ].join('\n'), { env: { GONE: fx.add(k) } });
  const cases = [
    ['rev-parse HEAD', /^-\t-\t-$/, 'HEAD resolved, then every later reading failed: nothing is known'],
    ['merge-base --is-ancestor', /^\d+m\t\d+m\t-$/, 'edited and commit were read; the merge lookup (first-parent list, then the ancestry path) found nothing'],
  ];
  cases.forEach(([after, fields, why], i) => {
    const r = gone(`gone${i}`, after);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '', `gone after ${after}: no shell or git error`);
    assert.match(r.stdout.trim(), fields, `gone after ${after}: ${why}\n${r.stdout}`);
  });
  const age = fx.run("_age ''; _age abc; _age 1.5; _age 0");
  assert.equal(age.status, 0, age.stderr);
  assert.equal(age.stderr, '', '_age never fails on what it is given');
  assert.deepEqual(age.stdout.trim().split('\n').slice(0, 3), ['-', '-', '-'], 'empty or not a whole number: -');
  assert.match(age.stdout.trim().split('\n')[3], /^\d+d$/, 'a reading stays an age');
});

test('preview ages read real file mtimes without requiring BSD stat on Ubuntu', { skip: NO_ZSH }, (t) => {
  const fx = fixture(t);
  const wt = fx.add('portable-ages');
  const r = fx.run([
    // BSD stat flags are not a portable timestamp interface. Force their failure even on macOS.
    'stat() { return 1; }',
    '_wt_times "$WT"',
    'print changed > "$WT/untracked"',
    '_wt_times "$WT"',
  ].join('\n'), { env: { WT: wt } });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  for (const row of r.stdout.trim().split('\n')) assert.match(row, /^\d+m\t\d+m\tno own work$/);
});

// Exercise the command and its shell entry point; only external process boundaries are replayed.
function unattendedFixture(t) {
  const fx = fixture(t), bin = join(fx.base, 'bin'), state = join(fx.base, 'unattended.json');
  const sentinel = join(fx.base, 'cleaner.pid'), probeCounter = join(fx.base, 'cwd-calls');
  const script = (name, source) => writeFileSync(join(bin, name), `#!${process.execPath}\n${source}`, { mode: 0o755 });
  const prelude = `const fs = require('fs'), cp = require('child_process'); const s = JSON.parse(fs.readFileSync(${JSON.stringify(state)}));\n`;
  script('node', prelude + `
const args = process.argv.slice(2), file = args[0] || '';
if (file.endsWith('/agent_holds.mjs')) {
  const roots = args.includes('--roots');
  if (s.fail === (roots ? 'roots' : 'holds')) process.exit(1);
  if (!roots) fs.readFileSync(0);
  process.stdout.write((roots ? s.roots : s.holds) || '');
} else if (args.some(a => a.endsWith('/load.mjs'))) process.exit(s.loadRefused ? 1 : 0);
else { const r = cp.spawnSync(${JSON.stringify(process.execPath)}, args, { stdio: 'inherit' }); process.exit(r.status ?? 1); }
`);
  script('lsof', prelude + `
const args = process.argv.slice(2), uIdx = args.indexOf('-u');
if (!args.includes('-w') || uIdx < 0 || args[uIdx + 1] !== String(process.getuid())) { console.error('lsof: missing -w -u ' + process.getuid()); process.exit(2); }
fs.appendFileSync(${JSON.stringify(probeCounter)}, 'probe\\n');
const later = fs.readFileSync(${JSON.stringify(probeCounter)}, 'utf8').trim().split('\\n').length > 1;
if (later && s.lateFailure) process.exit(1);
if (s.fail === 'missing-lsof') process.exit(127);
if (s.fail === 'lsof-error') { console.error('cannot inspect processes'); process.exit(1); }
if (s.fail === 'lsof-stderr') console.error('lsof: warning on stderr');
if (s.fail !== 'sentinel') console.log('p' + fs.readFileSync(${JSON.stringify(sentinel)}, 'utf8').trim() + '\\nccleaner\\nn' + process.cwd());
if (s.fail === 'permission') console.log('p42\\ncother\\nn/proc/42/cwd (readlink: Permission denied)');
if (s.fail === 'non-abs') console.log('p42\\ncother\\nnunknown-cwd');
for (const p of [...(s.processes || []), ...(later && s.lateProcess ? [s.lateProcess] : [])]) console.log('p' + p.pid + '\\nc' + p.command + '\\nn' + p.cwd);
`);
  script('claude', prelude + `
const args = process.argv.slice(2);
if (args[0] !== 'agents') { fs.appendFileSync(${JSON.stringify(fx.env.OPS_LOG)}, JSON.stringify({ tool: 'forbidden', args }) + '\\n'); process.exit(1); }
if (s.fail === 'sessions') process.exit(1);
console.log(JSON.stringify(s.sessions || []));
`);
  script('gh', `require('fs').appendFileSync(${JSON.stringify(fx.env.OPS_LOG)}, JSON.stringify({ tool: 'forbidden', args: ['gh'] }) + '\\n'); process.exit(1);`);
  script('osascript', `require('fs').appendFileSync(${JSON.stringify(fx.env.OPS_LOG)}, JSON.stringify({ tool: 'forbidden', args: ['osascript'] }) + '\\n'); process.exit(1);`);
  const python = spawnExited('sh', ['-c', 'command -v python3'], { encoding: 'utf8' }).stdout.trim();
  script('python3', prelude + `
if (s.fail === 'jobs') process.exit(1);
const r = cp.spawnSync(${JSON.stringify(python)}, process.argv.slice(2), { stdio: 'inherit' }); process.exit(r.status ?? 1);
`);
  const set = (data = {}) => writeFileSync(state, JSON.stringify(data)); set();
  const old = (dir, age = 1800) => {
    const admin = fx.git('-C', dir, 'rev-parse', '--absolute-git-dir'), time = new Date(Date.now() - age * 1000);
    utimesSync(join(admin, 'commondir'), time, time);
    return dir;
  };
  const run = (flags = '--unattended', data = {}, shell = false, before = '') => {
    set(data); rmSync(probeCounter, { force: true });
    const command = shell ? `source '${AGENTS}'; wt clean ${flags}` : `exec '${join(OPS, '../bin/orbit')}' wt clean ${flags}`;
    const text = `echo $$ > '${sentinel}'; ${command}`;
    const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
    const launch = before ? `${before}\nzsh -f -c ${quote(text)}` : text;
    return spawnExited('zsh', ['-f', '-c', launch], {
      cwd: fx.main, encoding: 'utf8', timeout: 90_000,
      env: { ...withoutOrbitEnv(fx.env), ORBIT_HOME: dirname(OPS), ORBIT_MAIN: fx.main },
    });
  };
  const staleFetch = () => { const time = new Date(Date.now() - 700_000); utimesSync(join(fx.main, '.git/FETCH_HEAD'), time, time); };
  return { ...fx, old, run, set, staleFetch, sentinel };
}

test('unattended clean-up pins the shared judge and strict process visibility', () => {
  assert.match(body(SRC, '_wt_clean'), /--unattended/);
  assert.match(body(SRC, '_wt_clean'), /_wt_procs --strict/);
  assert.match(body(SRC, '_wt_clean'), /_wt_transition _wt_retire/);
  assert.match(body(SRC, '_wt_created'), /commondir/);
  assert.match(body(SRC, '_wt_probe'), /! unattended.*_ops_merged_refresh/);
  assert.match(body(SRC, '_wt_recheck'), /_wt_procs --strict/);
});

test('unattended clean-up removes only what no one is in', { skip: NO_ZSH }, t => {
  const fx = unattendedFixture(t), eligible = fx.old(fx.add('eligible', { commit: true }));
  fx.land('chore/eligible'); fx.staleFetch();
  const dirs = Object.fromEntries(['idle', 'background', 'background-row', 'held-working', 'held-idle', 'shell', 'server', 'launch-old', 'launch-new', 'foreign'].map(k => [k, fx.old(fx.add(k))]));
  dirs.new = fx.add('new');
  for (const [key, reason] of [['launch-old', 'orbit:launch=1'], ['launch-new', `orbit:launch=${Date.now()}`], ['foreign', 'operator archive']]) fx.git('-C', fx.main, 'worktree', 'lock', '--reason', reason, dirs[key]);
  writeFileSync(fx.env.OPS_MERGED_FIXTURE, JSON.stringify([{ headRefName: 'chore/idle', headRefOid: fx.git('-C', eligible, 'rev-parse', 'HEAD'), number: 1 }]));
  const data = {
    roots: `agent\t${dirs.idle}\tcodex (pid 41)\tidle\nagent\t${dirs.background}\tclaude bg (pid 42)\tdone\n`,
    holds: `AGENT\tcodex:41\tcodex\t41\t\tinteractive\tidle\t0\t${dirs.idle}\n` +
      `HOLD\t${dirs.idle}\tcodex:41\tfolder\t0\n` +
      ['working', 'idle'].map((status, i) => `AGENT\tcodex:${43+i}\tcodex\t${43+i}\t\tinteractive\t${status}\t0\t${fx.main}\nHOLD\t${dirs['held-'+status]}\tcodex:${43+i}\tpath\t0\n`).join(''),
    sessions: [{ kind: 'background', pid: 42, id: 'bg-finished', state: 'done', cwd: dirs.background }, { kind: 'background', id: 'bg-no-pid', state: 'done', cwd: dirs['background-row'] }],
    processes: [{ pid: 51, command: 'zsh', cwd: dirs.shell }, { pid: 52, command: 'node', cwd: dirs.server + '/subdir' }],
  };
  const dry = fx.run('-n --unattended', data, true);
  assert.equal(dry.status, 0, dry.stderr + dry.stdout);
  assert.match(dry.stdout, /dry run: would remove 1/);
  assert.ok(existsSync(eligible));
  const r = fx.run('--unattended', data);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.equal(existsSync(eligible), false, r.stdout);
  for (const [name, dir] of Object.entries(dirs)) { assert.ok(existsSync(dir), name); assert.match(r.stdout, new RegExp(name)); }
  for (const reason of ['session stays', 'held by codex:43', 'held by codex:44', 'process in worktree', 'launch reservation', 'less than 15 minutes', 'operator archive']) assert.ok(r.stdout.includes(reason), r.stdout);
  assert.deepEqual(fx.calls('forbidden'), []);
  assert.doesNotMatch(r.stdout, /\[1\/3\]|freeing disk space|ends idle session/);
});

test('unattended clean-up fails closed and makes no GitHub call', { skip: NO_ZSH }, async t => {
  for (const fail of ['sentinel', 'missing-lsof', 'lsof-error', 'lsof-stderr', 'permission', 'non-abs', 'roots', 'holds', 'sessions', 'jobs']) await t.test(fail, t => {
    const fx = unattendedFixture(t), dir = fx.old(fx.add('keep'));
    const r = fx.run('--unattended', { fail });
    assert.notEqual(r.status, 0, r.stdout + r.stderr);
    assert.ok(existsSync(dir));
    assert.match(r.stdout, /refused/);
    assert.equal(read(fx.env.OPS_ACTIVITY_LOG).trim().split('\n').length, 1);
    assert.deepEqual(fx.calls('forbidden'), []);
  });
  await t.test('fresh fetch skips the network; stale fetch refuses on failure', t => {
    const fx = unattendedFixture(t), dir = fx.old(fx.add('fetch'));
    fx.git('-C', fx.main, 'remote', 'set-url', 'origin', join(fx.base, 'missing.git'));
    assert.equal(fx.run('--unattended -n').status, 0);
    fx.staleFetch();
    const r = fx.run();
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /base fetch failed/);
    assert.ok(existsSync(dir));
  });
  await t.test('stale fetch discovers landed work and cap removes the oldest five', t => {
    const fx = unattendedFixture(t), dirs = [];
    for (let i = 0; i < 7; i++) dirs.push(fx.old(fx.add('tree-' + i), 1800 + i * 60));
    fx.advance(1); fx.staleFetch();
    const r = fx.run();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /removed 5, kept 0, eligible remaining 2/);
    assert.deepEqual(dirs.map(existsSync), [true, true, false, false, false, false, false]);
    assert.equal(fx.git('-C', fx.main, 'rev-parse', 'origin/staging'), fx.git('-C', join(fx.base, 'other'), 'rev-parse', 'HEAD'));
    assert.deepEqual(fx.calls('forbidden'), []);
  });
  await t.test('load refusal skips the judge', t => {
    const fx = unattendedFixture(t), dir = fx.old(fx.add('load'));
    const r = fx.run('--unattended', { loadRefused: true, fail: 'sentinel' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /load check refused; skipped/);
    assert.ok(existsSync(dir));
  });
  await t.test('a process starting after judgement keeps its worktree; an unreadable recheck refuses', t => {
    const fx = unattendedFixture(t), dir = fx.old(fx.add('late'));
    const late = fx.run('--unattended', { lateProcess: { pid: 73, command: 'server', cwd: dir } });
    assert.equal(late.status, 0, late.stderr + late.stdout);
    assert.ok(existsSync(dir));
    assert.match(late.stdout, /kept 1.*process in worktree: server/);
    const failed = fx.run('--unattended', { lateFailure: true });
    assert.equal(failed.status, 1, failed.stderr + failed.stdout);
    assert.ok(existsSync(dir));
    assert.match(failed.stdout, /refused:.*cannot verify cwd processes/);
  });
  await t.test('whole-run lock contention returns immediately', t => {
    const fx = unattendedFixture(t), dir = fx.old(fx.add('lock'));
    const before = `zmodload zsh/system; : >> '${fx.main}/.git/orbit-wt-clean.lock'; zsystem flock -f held '${fx.main}/.git/orbit-wt-clean.lock'`;
    const r = fx.run('--unattended', { fail: 'sentinel' }, false, before);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.equal(r.stderr, '');
    assert.match(r.stdout, /another clean-up holds the lock/);
    assert.ok(existsSync(dir));
  });
  await t.test('view flags cannot turn unattended mode into a GitHub probe', t => {
    const fx = unattendedFixture(t), dir = fx.old(fx.add('view'));
    for (const flag of ['--preview', '--summary']) {
      const r = fx.run(`--unattended ${flag}`);
      assert.equal(r.status, 2, r.stderr + r.stdout);
      assert.match(r.stderr, /cannot be combined with view flags/);
      assert.ok(existsSync(dir));
    }
    assert.deepEqual(fx.calls('forbidden'), []);
  });
});

test('unattended clean-up honours the opt-out and logs one line', { skip: NO_ZSH }, t => {
  const fx = unattendedFixture(t), dir = fx.old(fx.add('disabled'));
  adoptFixture(fx.main, { backlog: false, extra: { worktrees: { autoClean: false } } });
  const disabled = fx.run('--unattended', { fail: 'sentinel' });
  assert.equal(disabled.status, 0, disabled.stderr);
  assert.match(disabled.stdout, /project turned it off/);
  assert.ok(existsSync(dir));
  assert.equal(existsSync(fx.env.OPS_ACTIVITY_LOG), false);
  // Existing manual fixture leaves external probes empty; it must still remove this just-made worktree.
  const manual = fixture(t), fresh = manual.add('manual');
  adoptFixture(manual.main, { backlog: false, extra: { worktrees: { autoClean: false } } });
  const m = manual.run('wt clean');
  assert.equal(m.status, 0, m.stderr + m.stdout);
  assert.equal(existsSync(fresh), false);
  adoptFixture(fx.main, { backlog: false });
  const dirty = fx.old(fx.add('dirty'));
  writeFileSync(join(dirty, 'unsaved'), 'keep');
  const r = fx.run();
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const lines = read(fx.env.OPS_ACTIVITY_LOG).trim().split('\n');
  assert.equal(lines.length, 1);
  assert.match(lines[0], /removed 1, kept 1.*untracked files/);
});

test('unattended clean-up keeps unreadable creation metadata and refuses a broken census', { skip: NO_ZSH }, t => {
  for (const brokenLink of [false, true]) {
    const fx = unattendedFixture(t), dir = fx.add('unknown-age');
    const admin = fx.git('-C', dir, 'rev-parse', '--absolute-git-dir');
    const metadata = join(admin, 'commondir');
    rmSync(metadata);
    // A dangling commondir also breaks the repository-wide git census; that must refuse the run.
    if (brokenLink) symlinkSync('missing-commondir', metadata);
    const r = fx.run();
    assert.equal(r.status, brokenLink ? 1 : 0, r.stderr + r.stdout);
    assert.ok(existsSync(dir));
    assert.match(r.stdout, brokenLink ? /refused: live-agent checks failed/ : /cannot read creation time/);
    assert.equal(read(fx.env.OPS_ACTIVITY_LOG).trim().split('\n').length, 1);
    assert.deepEqual(fx.calls('forbidden'), []);
  }
});


// These fixtures use the command's real judge/removal. Unattended replays only process boundaries.
// Fixture environments contain no inherited ORBIT_* values; adoption supplies the project config.
test('a detached worktree is removed only when nothing in it is unique', { skip: NO_ZSH }, async t => {
  for (const unattended of [false, true]) await t.test(unattended ? 'unattended' : 'manual', t => {
    const fx = unattended ? unattendedFixture(t) : fixture(t);
    const add = name => {
      const dir = fx.add(name, { detached: true }); // owned-allow: detached git HEAD, not a process
      return unattended ? fx.old(dir) : dir;
    };
    const eligible = [add('landed')], kept = new Map();
    for (const marker of ['rebase-merge', 'rebase-apply', 'sequencer', 'MERGE_HEAD', 'BISECT_LOG', 'modules']) {
      const dir = add('state-' + marker), admin = fx.git('-C', dir, 'rev-parse', '--absolute-git-dir');
      if (['MERGE_HEAD', 'BISECT_LOG'].includes(marker)) writeFileSync(join(admin, marker), fx.git('-C', dir, 'rev-parse', 'HEAD') + '\n');
      else mkdirSync(join(admin, marker));
      kept.set(dir, marker);
    }
    for (const kind of ['missing', 'empty', 'malformed']) {
      const dir = add('reflog-' + kind), log = join(fx.git('-C', dir, 'rev-parse', '--absolute-git-dir'), 'logs/HEAD');
      if (kind === 'missing') rmSync(log); else writeFileSync(log, kind === 'empty' ? '' : 'not-a-commit either\n');
      kept.set(dir, kind === 'malformed' ? 'cannot read HEAD reflog' : 'missing or empty');
    }
    for (const protection of ['none', 'local', 'private', 'other-worktree', 'orig', 'old-side', 'tag', 'remote']) {
      const dir = add('history-' + protection);
      fx.git('-C', dir, 'commit', '-q', '--allow-empty', '-m', 'unique ' + protection);
      const commit = fx.git('-C', dir, 'rev-parse', 'HEAD');
      if (protection === 'local') fx.git('-C', dir, 'branch', 'local-only', commit);
      if (protection === 'private') fx.git('-C', dir, 'update-ref', 'refs/worktree/keep', commit);
      if (protection === 'other-worktree') {
        const other = add('vouching-head'); fx.git('-C', other, 'checkout', '-q', '--detach', commit);
        kept.set(other, 'HEAD is not on the base');
      }
      if (protection === 'tag') fx.git('-C', dir, 'tag', 'saved-history', commit);
      if (protection === 'remote') fx.git('-C', dir, 'push', '-q', 'origin', 'HEAD:refs/heads/saved-history');
      fx.git('-C', dir, 'reset', '--hard', 'origin/staging');
      if (['orig', 'old-side'].includes(protection)) {
        const log = join(fx.git('-C', dir, 'rev-parse', '--absolute-git-dir'), 'logs/HEAD');
        const head = fx.git('-C', dir, 'rev-parse', 'HEAD');
        writeFileSync(log, `${protection === 'old-side' ? commit : head} ${head} Fixture <fixture@example.invalid> 1 +0000\tcheckout\n`);
        if (protection === 'old-side') rmSync(join(dirname(dirname(log)), 'ORIG_HEAD'));
      }
      if (['tag', 'remote'].includes(protection)) eligible.push(dir);
      else kept.set(dir, 'commits on no remote or tag');
    }
    const outside = join(fx.base, 'outside');
    fx.git('-C', fx.main, 'worktree', 'add', '-q', '--detach', outside, 'origin/staging');
    if (unattended) fx.old(outside);
    kept.set(outside, 'outside Orbit worktree roots');
    const configured = join(fx.base, 'configured-root'), inRoot = join(configured, 'landed');
    adoptFixture(fx.main, { backlog: false, extra: { paths: { worktrees: configured } } });
    fx.git('-C', fx.main, 'worktree', 'add', '-q', '--detach', inRoot, 'origin/staging');
    if (unattended) fx.old(inRoot);
    eligible.push(inRoot);
    const dirty = add('detached-dirty'); writeFileSync(join(dirty, 'unique'), 'keep\n');
    kept.set(dirty, 'tree is not clean');
    const stashed = add('stashed'); writeFileSync(join(stashed, 'saved'), 'stash survives\n');
    fx.git('-C', stashed, 'stash', 'push', '-q', '-u');
    const stash = fx.git('-C', stashed, 'rev-parse', 'refs/stash'); eligible.push(stashed);
    // The permanent brainstorm path is skipped even when detached and entirely landed.
    const brainstorm = join(configured, 'brainstorm');
    fx.git('-C', fx.main, 'worktree', 'add', '-q', '--detach', brainstorm, 'origin/staging');
    if (unattended) fx.old(brainstorm);
    const r = unattended ? fx.run() : fx.run('wt clean');
    assert.equal(r.status, 0, r.stderr + r.stdout);
    for (const dir of eligible) assert.equal(existsSync(dir), false, `${dir}\n${r.stdout}`);
    for (const [dir, reason] of kept) {
      assert.ok(existsSync(dir), dir);
      assert.ok(r.stdout.includes(reason), `${reason}\n${r.stdout}`);
    }
    assert.ok(existsSync(brainstorm));
    assert.equal(fx.git('-C', fx.main, 'rev-parse', 'refs/stash'), stash);
  });
});

test('clean-up keeps a real rebase stopped on the landed base', { skip: NO_ZSH }, t => {
  const fx = fixture(t), dir = fx.add('rebasing');
  writeFileSync(join(dir, 'conflict'), 'local\n');
  fx.git('-C', dir, 'add', '.'); fx.git('-C', dir, 'commit', '-qm', 'local work');
  const other = join(fx.base, 'other'); writeFileSync(join(other, 'conflict'), 'base\n');
  fx.git('-C', other, 'add', '.'); fx.git('-C', other, 'commit', '-qm', 'base work');
  fx.git('-C', other, 'push', '-q', 'origin', 'staging'); fx.git('-C', fx.main, 'fetch', '-q', 'origin');
  const rebase = spawnExited('git', ['-C', dir, 'rebase', 'origin/staging'], { env: fx.env, encoding: 'utf8' });
  assert.notEqual(rebase.status, 0);
  assert.equal(fx.git('-C', dir, 'rev-parse', 'HEAD'), fx.git('-C', dir, 'rev-parse', 'origin/staging'));
  const r = fx.run('wt clean');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.ok(existsSync(dir));
  assert.match(r.stdout, /detached HEAD: in-progress or preserved state: rebase-merge/);
  assert.equal(fx.git('-C', dir, 'show', ':2:conflict'), 'base');
  assert.equal(fx.git('-C', dir, 'show', ':3:conflict'), 'local');
});

test('a dirty worktree is removed only when every change is on the base', { skip: NO_ZSH }, async t => {
  for (const unattended of [false, true]) await t.test(unattended ? 'unattended' : 'manual', t => {
    const fx = unattended ? unattendedFixture(t) : fixture(t);
    const file = 'tracked file.txt', deleted = 'deleted file.txt';
    writeFileSync(join(fx.main, '.gitattributes'), '*.txt text\n');
    for (const path of [file, deleted]) writeFileSync(join(fx.main, path), 'before\n');
    fx.git('-C', fx.main, 'add', '.'); fx.git('-C', fx.main, 'commit', '-qm', 'before changes');
    fx.git('-C', fx.main, 'push', '-q', 'origin', 'staging');
    const names = ['matching', 'untracked', 'rename', 'different', 'unstaged', 'staged-only', 'mode', 'assumed', 'skipped', 'symlink', 'count', 'bytes', 'base-moved', 'glob', 'untracked-mode', 'untracked-executable'];
    const dirs = Object.fromEntries(names.map(name => {
      const dir = fx.add(name); return [name, unattended ? fx.old(dir) : dir];
    }));
    const other = join(fx.base, 'other'); fx.git('-C', other, 'pull', '-q', '--ff-only');
    writeFileSync(join(other, file), 'landed\n'); rmSync(join(other, deleted));
    const untracked = ['nested dir/new file.txt', 'tab\tand\nnewline.txt', 'renamed file.txt', 'base-moved.txt', 'literal[1].txt', 'execute file.txt'];
    for (const path of untracked) { mkdirSync(dirname(join(other, path)), { recursive: true }); writeFileSync(join(other, path), 'landed\n'); }
    chmodSync(join(other, 'execute file.txt'), 0o755);
    fx.git('-C', other, 'add', '-A'); fx.git('-C', other, 'commit', '-qm', 'landed changes');
    fx.git('-C', other, 'push', '-q', 'origin', 'staging');
    const stage = (dir, content = 'landed\n') => { writeFileSync(join(dir, file), content); fx.git('-C', dir, 'add', file); };
    stage(dirs.matching); rmSync(join(dirs.matching, deleted)); fx.git('-C', dirs.matching, 'add', deleted);
    writeFileSync(join(dirs.matching, '.env'), 'ignored local config\n');
    writeFileSync(join(fx.main, '.git/info/exclude'), '.env\n');
    for (const path of untracked.slice(0, 2)) { mkdirSync(dirname(join(dirs.untracked, path)), { recursive: true }); writeFileSync(join(dirs.untracked, path), 'landed\r\n'); }
    rmSync(join(dirs.rename, deleted)); writeFileSync(join(dirs.rename, 'renamed file.txt'), 'landed\n');
    fx.git('-C', dirs.rename, 'add', '-A');
    stage(dirs.different); writeFileSync(join(dirs.different, 'unique.txt'), 'unique\n');
    writeFileSync(join(dirs.unstaged, file), 'landed\n');
    stage(dirs['staged-only'], 'only in index\n'); writeFileSync(join(dirs['staged-only'], file), 'landed\n');
    stage(dirs.mode); chmodSync(join(dirs.mode, file), 0o755);
    fx.git('-C', dirs.mode, 'config', 'core.fileMode', 'false');
    for (const [name, flag] of [['assumed', '--assume-unchanged'], ['skipped', '--skip-worktree']]) {
      fx.git('-C', dirs[name], 'update-index', flag, file); writeFileSync(join(dirs[name], file), 'hidden unique content\n');
    }
    symlinkSync(file, join(dirs.symlink, 'renamed file.txt'));
    for (let i = 0; i < 257; i++) writeFileSync(join(dirs.count, `file-${i}`), 'x');
    writeFileSync(join(dirs.bytes, 'big'), Buffer.alloc(16 * 1024 * 1024 + 1, 120));
    writeFileSync(join(dirs['base-moved'], 'base-moved.txt'), 'landed\n');
    writeFileSync(join(other, 'base-moved.txt'), 'newer base\n');
    fx.git('-C', other, 'add', '.'); fx.git('-C', other, 'commit', '-qm', 'base moves again'); fx.git('-C', other, 'push', '-q', 'origin', 'staging');
    // A literal pathspec must not accidentally compare a similarly named file instead.
    writeFileSync(join(dirs.glob, 'literal[1].txt'), 'different\n');
    for (const [name, mode] of [['untracked-mode', 0o654], ['untracked-executable', 0o755]]) {
      writeFileSync(join(dirs[name], 'execute file.txt'), 'landed\n');
      chmodSync(join(dirs[name], 'execute file.txt'), mode);
    }
    if (unattended) fx.staleFetch();
    const r = unattended ? fx.run() : fx.run('wt clean');
    assert.equal(r.status, 0, r.stderr + r.stdout);
    for (const name of names) assert.equal(existsSync(dirs[name]), !['matching', 'untracked', 'rename', 'untracked-executable'].includes(name), `${name}\n${r.stdout}`);
    for (const reason of ['1/2 already on the base', '0/1 already on the base', 'assume-unchanged or skip-worktree', 'over 256 changed paths', 'over 16 MiB']) assert.ok(r.stdout.includes(reason), `${reason}\n${r.stdout}`);
    assert.equal(read(join(dirs['staged-only'], file)), 'landed\n');
    assert.equal(fx.git('-C', dirs['staged-only'], 'show', ':' + file), 'only in index');
  });
  await t.test('a failed comparison keeps the worktree', t => {
    const fx = fixture(t), dir = fx.add('failed-diff');
    writeFileSync(join(dir, '.gitignore'), '.claude/\n.orbit/\nextra\n');
    const realGit = spawnExited('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
    writeFileSync(join(fx.base, 'bin/git'), `#!/bin/sh\nfor arg do [ "$arg" = diff ] && exit 128; done\nexec '${realGit}' "$@"\n`, { mode: 0o755 });
    const r = fx.run('wt clean');
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.ok(existsSync(dir));
    assert.match(r.stdout, /cannot verify git status or base content/);
  });
});

test('clean-up rechecks landed content after the judgement', { skip: NO_ZSH }, t => {
  const fx = fixture(t), dir = fx.add('changed-after-proof'), marker = join(fx.base, 'first-holds');
  const r = fx.run(`_agent_holds() {
    if [[ -e '${marker}' ]]; then print -r -- unique > '${dir}/late.txt'; else touch '${marker}'; fi
    return 0
  }
  wt clean`);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.ok(existsSync(dir));
  assert.equal(read(join(dir, 'late.txt')), 'unique\n');
  assert.match(r.stdout, /0\/1 already on the base/);
});

function commitFiles(fx, dir, files, message) {
  for (const [file, content] of Object.entries(files)) {
    if (content === null) rmSync(join(dir, file));
    else writeFileSync(join(dir, file), content);
  }
  fx.git('-C', dir, 'add', '-A');
  fx.git('-C', dir, 'commit', '-q', '-m', message);
  return fx.git('-C', dir, 'rev-parse', 'HEAD');
}

test('commits whose every change is on the base count as landed', { skip: NO_ZSH }, async t => {
  for (const unattended of [false, true]) await t.test(unattended ? 'unattended' : 'manual', t => {
    const fx = unattended ? unattendedFixture(t) : fixture(t), other = join(fx.base, 'other');
    const dirs = {}, heads = {};
    for (const name of ['cherry', 'redo', 'merge', 'empty', 'net-empty', 'later', 'deleted', 'reverted', 'mode']) {
      dirs[name] = fx.add(name);
      if (unattended) fx.old(dirs[name]);
    }
    heads.cherry = commitFiles(fx, dirs.cherry, { cherry: 'landed\n' }, 'original cherry');
    fx.git('-C', other, 'fetch', '-q', fx.main, 'chore/cherry');
    fx.git('-C', other, 'cherry-pick', '-x', 'FETCH_HEAD');
    // Literal pathspecs and NUL delimiters: neither wildcard nor newline may widen/truncate the proof.
    const unusual = { 'literal[1]': 'same\n', 'tab\tand\nnewline': 'same\n' };
    heads.redo = commitFiles(fx, dirs.redo, unusual, 'local redo');
    commitFiles(fx, other, { ...unusual, literal1: 'base-only\n' }, 'independent implementation');
    commitFiles(fx, dirs.merge, { merged: 'same\n' }, 'before merge');
    fx.git('-C', dirs.merge, 'merge', '-q', '--no-ff', '-m', 'merge redo', 'chore/redo');
    heads.merge = fx.git('-C', dirs.merge, 'rev-parse', 'HEAD');
    commitFiles(fx, other, { merged: 'same\n' }, 'redo merged change');
    fx.git('-C', dirs.empty, 'commit', '-q', '--allow-empty', '-m', 'empty');
    commitFiles(fx, dirs['net-empty'], { temporary: 'gone\n' }, 'temporary');
    commitFiles(fx, dirs['net-empty'], { temporary: null }, 'undo');
    commitFiles(fx, dirs.later, { first: 'same\n', second: 'old\n' }, 'two changes');
    commitFiles(fx, dirs.deleted, { deleted: 'old\n' }, 'later deleted');
    commitFiles(fx, dirs.reverted, { reverted: 'old\n' }, 'later reverted');
    commitFiles(fx, dirs.mode, { executable: 'same\n' }, 'non-executable');
    commitFiles(fx, other, { first: 'same\n', second: 'old\n', deleted: 'old\n', reverted: 'old\n', executable: 'same\n' }, 'initial landing');
    chmodSync(join(other, 'executable'), 0o755);
    commitFiles(fx, other, { second: 'new\n', deleted: null, reverted: null }, 'later base changes');
    fx.git('-C', other, 'push', '-q', 'origin', 'staging');
    // A remote branch survives local cleanup; redo and merge have never been pushed.
    fx.git('-C', fx.main, 'push', '-q', 'origin', 'chore/cherry');
    fx.git('-C', fx.main, 'fetch', '-q', 'origin');
    const preview = unattended ? fx.run('--unattended -n') : fx.run('wt clean -n');
    assert.equal(preview.status, 0, preview.stderr + preview.stdout);
    assert.equal(fx.git('-C', fx.main, 'for-each-ref', 'refs/orbit/landed'), '', 'dry run writes no preservation refs');
    const r = unattended ? fx.run() : fx.run('wt clean');
    assert.equal(r.status, 0, r.stderr + r.stdout);
    for (const [name, dir] of Object.entries(dirs)) {
      assert.equal(existsSync(dir), !heads[name], name + ': ' + r.stdout);
      if (heads[name]) {
        assert.equal(fx.git('-C', fx.main, 'rev-parse', `refs/orbit/landed/chore/${name}`), heads[name]);
        assert.equal(fx.git('-C', fx.main, 'branch', '--list', `chore/${name}`), '');
      }
    }
    assert.match(fx.git('-C', fx.main, 'ls-remote', 'origin', 'refs/heads/chore/cherry'), new RegExp(heads.cherry));
    if (unattended) assert.deepEqual(fx.calls('forbidden'), []);
  });
});

test('a merged pull request whose head is HEAD lands a squash-merged branch', { skip: NO_ZSH }, async t => {
  for (const unattended of [false, true]) await t.test(unattended ? 'unattended ignores cached PRs' : 'manual', t => {
    const fx = unattended ? unattendedFixture(t) : fixture(t), other = join(fx.base, 'other');
    const dir = fx.add('squash'), stale = fx.add('stale'), wrong = fx.add('wrong');
    const head = commitFiles(fx, dir, { feature: 'first\n' }, 'first part');
    const tip = commitFiles(fx, dir, { feature: 'complete\n' }, 'second part');
    fx.git('-C', other, 'fetch', '-q', fx.main, 'chore/squash');
    fx.git('-C', other, 'merge', '-q', '--squash', 'FETCH_HEAD');
    fx.git('-C', other, 'commit', '-q', '-m', 'squashed');
    // Make content proof fail: only the exact merged PR head can vouch for these commits now.
    commitFiles(fx, other, { feature: 'later base edit\n' }, 'after squash');
    fx.git('-C', other, 'push', '-q', 'origin', 'staging');
    fx.git('-C', fx.main, 'fetch', '-q', 'origin');
    for (const d of [stale, wrong]) fx.git('-C', d, 'reset', '--hard', tip);
    const prs = [{ number: 1, headRefName: 'chore/squash', headRefOid: tip },
      { number: 2, headRefName: 'chore/stale', headRefOid: head },
      { number: 3, headRefName: 'chore/another-name', headRefOid: tip }];
    writeFileSync(fx.env.OPS_MERGED_FIXTURE, JSON.stringify(prs));
    if (unattended) {
      for (const d of [dir, stale, wrong]) fx.old(d);
      const cache = join(fx.env.HOME, '.cache/orbit/merged-prs', createHash('sha256').update(fx.main).digest('hex') + '.json');
      mkdirSync(dirname(cache), { recursive: true });
      writeFileSync(cache, JSON.stringify(prs));
    }
    const r = unattended ? fx.run() : fx.run('wt clean');
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.equal(existsSync(dir), unattended, r.stdout);
    assert.ok(existsSync(stale), 'a historical PR head is insufficient');
    assert.ok(existsSync(wrong), 'a PR of another branch is insufficient');
    if (!unattended) {
      assert.equal(fx.git('-C', fx.main, 'rev-parse', 'refs/orbit/landed/chore/squash'), tip);
      assert.equal(fx.git('-C', fx.main, 'branch', '--list', 'chore/squash'), '');
    } else {
      assert.equal(fx.git('-C', fx.main, 'for-each-ref', 'refs/orbit/landed'), '');
      assert.deepEqual(fx.calls('forbidden'), []);
    }
  });
});

test('landed content requires a single complete merge-base and successful Git comparisons', { skip: NO_ZSH }, async t => {
  for (const failure of ['unrelated', 'multiple', 'missing-base', 'shallow', 'diff-failed']) await t.test(failure, t => {
    const fx = fixture(t), dir = fx.add('boundary');
    const root = fx.git('-C', dir, 'rev-parse', 'HEAD');
    const head = commitFiles(fx, dir, { feature: 'same\n' }, 'local');
    const tree = fx.git('-C', dir, 'rev-parse', 'HEAD^{tree}');
    const commit = (...parents) => fx.git('-C', fx.main, 'commit-tree', tree, '-m', 'fixture graph', ...parents.flatMap(p => ['-p', p]));
    let base = commit(root);
    if (failure === 'unrelated') base = commit();
    if (failure === 'multiple') {
      const rootTree = fx.git('-C', fx.main, 'rev-parse', `${root}^{tree}`);
      const a = fx.git('-C', fx.main, 'commit-tree', rootTree, '-p', root, '-m', 'side a');
      const b = fx.git('-C', fx.main, 'commit-tree', rootTree, '-p', root, '-m', 'side b');
      const left = commit(a, b), right = commit(b, a);
      fx.git('-C', dir, 'reset', '--hard', left); base = right;
      assert.equal(fx.git('-C', dir, 'merge-base', '--all', left, right).split('\n').length, 2);
    }
    fx.git('-C', fx.main, 'update-ref', 'refs/remotes/origin/staging', base);
    if (failure === 'missing-base') fx.git('-C', fx.main, 'update-ref', '-d', 'refs/remotes/origin/staging');
    if (failure === 'shallow') writeFileSync(join(fx.main, '.git/shallow'), head + '\n');
    if (failure === 'diff-failed') {
      const realGit = spawnExited('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
      writeFileSync(join(fx.base, 'bin/git'), `#!/bin/sh\nfor arg do [ "$arg" = diff ] && exit 128; done\nexec '${realGit}' "$@"\n`, { mode: 0o755 });
    }
    // Summary judges without a fetch that would repair deliberately missing/local-only refs.
    const r = fx.run('wt clean --summary');
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.match(r.stdout, /0 eligible now/);
    assert.match(r.stdout, /not in staging 1/);
    assert.ok(existsSync(dir));
    assert.equal(fx.git('-C', fx.main, 'for-each-ref', 'refs/orbit/landed'), '');
  });
});

test('landed refs preserve divergent history and a failed ref write keeps the worktree', { skip: NO_ZSH }, async t => {
  for (const collision of ['ancestor', 'symbolic', 'divergent', 'suffix-taken', 'write-failed']) await t.test(collision, t => {
    const fx = fixture(t), dir = fx.add('saved'), other = join(fx.base, 'other');
    const root = fx.git('-C', dir, 'rev-parse', 'HEAD');
    const head = commitFiles(fx, dir, { saved: 'same\n' }, 'local history');
    const base = commitFiles(fx, other, { saved: 'same\n' }, 'independent history');
    fx.git('-C', other, 'push', '-q', 'origin', 'staging');
    fx.git('-C', fx.main, 'fetch', '-q', 'origin');
    const ref = 'refs/orbit/landed/chore/saved', suffix = `${ref}-${head.slice(0, 12)}`;
    const advances = ['ancestor', 'symbolic'].includes(collision);
    const old = advances ? root : base;
    fx.git('-C', fx.main, 'update-ref', ref, old);
    if (collision === 'symbolic') fx.git('-C', fx.main, 'symbolic-ref', ref, 'refs/heads/staging');
    if (collision === 'suffix-taken') fx.git('-C', fx.main, 'update-ref', suffix, base);
    if (collision === 'write-failed') {
      const realGit = spawnExited('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
      writeFileSync(join(fx.base, 'bin/git'), `#!/bin/sh\nfor arg do [ "$arg" = update-ref ] && exit 128; done\nexec '${realGit}' "$@"\n`, { mode: 0o755 });
    }
    const r = fx.run('wt clean');
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.equal(existsSync(dir), collision === 'write-failed', r.stdout);
    if (collision === 'write-failed') {
      assert.match(r.stdout, /cannot preserve commits under refs\/orbit\/landed/);
      assert.equal(fx.git('-C', fx.main, 'rev-parse', 'chore/saved'), head);
    } else {
      const kept = advances ? ref : collision === 'divergent' ? suffix : `${ref}-${head}`;
      assert.equal(fx.git('-C', fx.main, 'rev-parse', kept), head);
      assert.equal(fx.git('-C', fx.main, 'branch', '--list', 'chore/saved'), '');
    }
    assert.equal(fx.git('-C', fx.main, 'rev-parse', ref), advances ? head : old);
    assert.equal(fx.git('-C', fx.main, 'rev-parse', 'staging'), root, 'preservation cannot move the main checkout branch');
    if (collision === 'suffix-taken') assert.equal(fx.git('-C', fx.main, 'rev-parse', suffix), base);
  });
});

test('a branch head changed after the landing proof keeps its new commits', { skip: NO_ZSH }, t => {
  const fx = fixture(t), dir = fx.add('late-head'), other = join(fx.base, 'other');
  const head = commitFiles(fx, dir, { feature: 'same\n' }, 'original');
  commitFiles(fx, other, { feature: 'same\n' }, 'independent');
  fx.git('-C', other, 'push', '-q', 'origin', 'staging');
  const marker = join(fx.base, 'first-holds');
  const r = fx.run(`_agent_holds() {
    if [[ -e '${marker}' ]]; then git -C '${dir}' commit -q --allow-empty -m 'late work'; else touch '${marker}'; fi
    return 0
  }
  wt clean`);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.ok(existsSync(dir));
  assert.match(r.stdout, /HEAD changed after it was judged/);
  assert.notEqual(fx.git('-C', dir, 'rev-parse', 'HEAD'), head);
  assert.equal(fx.git('-C', fx.main, 'for-each-ref', 'refs/orbit/landed'), '');
});

test('the view renders a dirty blocker with how many changes already match the base', () => {
  const text = 'WT\t/w/dirty\tchore/dirty\t0\t\t1m\t1m\t1m\t\tdirty\x1f2 1 2 3 content or mode differs';
  const output = plain(render({ text, width: 160, git: () => '', now: NOW }));
  assert.match(output, /✗ files +2 uncommitted, 1 untracked; 2\/3 already on the base \(content or mode differs\)/);
  assert.deepEqual(verdicts(output.split('\n')), { eligible: [], kept: ['chore/dirty'] });
});

// EN-MWEN51J3RT79: one cleanup verdict feeds the view, dry run, explicit commands and attention count.
test('WORKTREES lists what needs a decision', () => {
  const now = 1_800_000_000, old = now - 8 * 86400;
  const row = (name, extra = {}, blockers = [{ kind: 'unmerged', detail: '2' }, { kind: 'dirty', detail: '1 2' }]) => ({
    path: `/w/${name}`, branch: `feat/${name}`, eligible: false, blockers, edited: '8d', commit: '8d',
    merged: 'not yet', tasks: [], note: '', editedAt: old, commitAt: old, ahead: 2, remote: false, changed: 1, untracked: 2, ...extra,
  });
  const wts = [row('old'), row('remote', { remote: true }), row('young-file', { editedAt: now }),
    row('young-commit', { commitAt: now }), row('boundary', { editedAt: now - 7 * 86400 }),
    row('missing-time', { editedAt: undefined }), row('live'), row('locked', {}, [{ kind: 'locked', detail: 'foreign' }]),
    row('eligible', { eligible: true }), row('nested', {}, [{ kind: 'nested', detail: '/w/child' }])];
  const holds = new Map([['live', { wt: '/w/live', key: 'codex:42' }]]);
  assert.deepEqual(cleanView.needsDecision({ wts, holds }, now).map(w => w.branch), ['feat/old', 'feat/remote']);
  const before = JSON.stringify(wts);
  const text = wts.map(w => `WT\t${w.path}\t${w.branch}\t${w.eligible ? 1 : 0}\t\t8d\t8d\tnot yet\t\t${w.blockers.map(b => `${b.kind}\x1f${b.detail}`).join('\t')}\nDETAIL\t${w.path}\t${JSON.stringify(w)}`).join('\n') + '\nHOLD\t/w/live\tcodex:42\tedit\t0\t';
  const parsed = parse(text), lines = cleanView.decisionLines(parsed, now).join('\n');
  assert.match(lines, /NEEDS A DECISION \(2\)/);
  assert.match(lines, /2 commits not on base · remote no · 1 changed · 2 untracked/);
  assert.match(lines, /remote yes/);
  assert.match(lines, /idle 8d/);
  const view = plain(render({ text, now, width: 150, tips: true, actions: true, git: () => '' }));
  assert.match(view, /NEEDS A DECISION \(2\)/);
  assert.match(view, /a archives the files and commits/);
  assert.equal(JSON.stringify(wts), before, 'pure grouping leaves input rows unchanged');
  assert.match(body(SRC, '_wt_clean'), /clean_view\.mjs" --decisions/);
  assert.match(body(SRC, '_wt_clean'), /wt_snapshot\.mjs" facts/);
  assert.match(body(SRC, '_wt_view'), /a:execute\(\$src; _wt_view_action archive/);
  assert.match(read(join(OPS, '../bin/orbit')), /"\$\{1:-\}" = archive.*"\$\{1:-\}" = drop/);
});

test('WORKTREES lists what needs a decision: dry run and precise file ages', { skip: NO_ZSH }, t => {
  const fx = fixture(t), dir = fx.add('old', { commit: true });
  mkdirSync(join(dir, 'deleted folder'));
  writeFileSync(join(dir, 'deleted folder', 'tracked'), 'old tracked content');
  fx.git('-C', dir, 'add', 'deleted folder'); fx.git('-C', dir, 'commit', '-qm', 'tracked folder');
  rmSync(join(dir, 'deleted folder'), { recursive: true });
  const old = new Date(Date.now() - 9 * 86400_000);
  fx.git('-C', dir, 'commit', '--amend', '--allow-empty', '--no-edit', '--date', old.toISOString());
  // Amend's committer date is set explicitly; no clock fixture or wall-clock sleep is involved.
  const head = spawnExited('git', ['-C', dir, 'commit', '--amend', '--allow-empty', '--no-edit'], { env: { ...fx.env, GIT_COMMITTER_DATE: old.toISOString() }, encoding: 'utf8' });
  assert.equal(head.status, 0, head.stderr);
  mkdirSync(join(dir, 'notes'));
  writeFileSync(join(dir, 'notes', 'space name.txt'), 'unique\n');
  const index = fx.git('-C', dir, 'rev-parse', '--git-path', 'index');
  for (const f of ['.gitignore', '.orbit/config.json', 'notes/space name.txt']) if (existsSync(join(dir, f))) utimesSync(join(dir, f), old, old);
  utimesSync(index, old, old);
  utimesSync(dir, old, old);
  const before = readFileSync(index);
  const r = fx.run('wt clean -n');
  assert.equal(r.status, 0, r.stderr);
  assert.match(plain(r.stdout), /NEEDS A DECISION \(1\)/);
  assert.match(plain(r.stdout), /remote no · 1 changed · 1 untracked/);
  assert.deepEqual(readFileSync(index), before, 'view never refreshes the real index');
  utimesSync(join(dir, 'notes/space name.txt'), new Date(), new Date());
  assert.match(fx.run('_wt_clean --decision-count').stdout, /^0\s*$/);
});

test('archive keeps a worktree’s commits and uncommitted files, then removes it', { skip: NO_ZSH }, t => {
  const fx = fixture(t), dir = fx.add('archive', { commit: true }), sibling = fx.add('untouched');
  writeFileSync(join(dir, 'tracked.txt'), 'committed\n');
  fx.git('-C', dir, 'add', 'tracked.txt'); fx.git('-C', dir, 'commit', '-qm', 'unique file');
  const head = fx.git('-C', dir, 'rev-parse', 'HEAD');
  writeFileSync(join(dir, 'tracked.txt'), 'staged\n'); fx.git('-C', dir, 'add', 'tracked.txt');
  writeFileSync(join(dir, 'tracked.txt'), 'working bytes\n');
  const bytes = Buffer.from([0, 255, 13, 10, 66]);
  mkdirSync(join(dir, 'new folder')); writeFileSync(join(dir, 'new folder', 'binary file'), bytes);
  symlinkSync('tracked.txt', join(dir, 'link'));
  writeFileSync(join(dir, 'executable'), '#!/bin/sh\nexit 0\n'); chmodSync(join(dir, 'executable'), 0o755);
  rmSync(join(dir, '.gitignore'));
  // Ignored files are deliberately outside the snapshot contract.
  writeFileSync(join(fx.main, '.git/info/exclude'), 'ignored.tmp\n');
  writeFileSync(join(dir, 'ignored.tmp'), 'not archived');
  const index = fx.git('-C', dir, 'rev-parse', '--git-path', 'index'), savedIndex = join(fx.base, 'index-before');
  writeFileSync(savedIndex, readFileSync(index));
  const r = fx.run(`functions[_archive_original_retire]=$functions[_wt_retire]\n_wt_retire() { cmp '${index}' '${savedIndex}' || return 1; _archive_original_retire "$@"; }\nwt archive '${dir}'`);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.equal(existsSync(dir), false); assert.ok(existsSync(sibling));
  const ref = fx.git('-C', fx.main, 'for-each-ref', '--format=%(refname)', 'refs/orbit/archive/');
  assert.match(ref, /^refs\/orbit\/archive\/chore\/archive\/\d{4}-.*-[a-f0-9]{12}$/);
  assert.equal(fx.git('-C', fx.main, 'rev-parse', `${ref}^`), head);
  assert.equal(fx.git('-C', fx.main, 'rev-parse', 'chore/archive'), head, 'branch stays');
  const restored = join(fx.base, 'restored');
  fx.git('-C', fx.main, 'worktree', 'add', '--detach', restored, ref);
  assert.equal(read(join(restored, 'tracked.txt')), 'working bytes\n');
  assert.deepEqual(readFileSync(join(restored, 'new folder', 'binary file')), bytes);
  assert.equal(read(join(restored, 'link')), 'working bytes\n');
  assert.equal(fx.git('-C', restored, 'ls-files', '--stage', 'executable').slice(0, 6), '100755');
  assert.equal(existsSync(join(restored, '.gitignore')), false);
  assert.equal(existsSync(join(restored, 'ignored.tmp')), false);
  const listed = fx.run('wt archive list');
  assert.equal(listed.status, 0, listed.stderr); assert.match(listed.stdout, /chore\/archive/); assert.ok(listed.stdout.includes(ref));
});

test('archive keeps a worktree: refusals preserve files, index, branch and locks', { skip: NO_ZSH }, t => {
  const fx = fixture(t), dir = fx.add('refused', { commit: true });
  writeFileSync(join(dir, 'new'), 'keep me');
  const index = fx.git('-C', dir, 'rev-parse', '--git-path', 'index'), before = readFileSync(index);
  const unchanged = () => {
    assert.ok(existsSync(dir)); assert.equal(read(join(dir, 'new')), 'keep me');
    assert.deepEqual(readFileSync(index), before);
    assert.equal(fx.git('-C', fx.main, 'for-each-ref', '--format=%(refname)', 'refs/orbit/archive/'), '');
  };
  fx.git('-C', fx.main, 'worktree', 'lock', '--reason', 'foreign', dir);
  assert.equal(fx.run(`wt archive '${dir}'`).status, 1); unchanged();
  assert.match(fx.git('-C', fx.main, 'worktree', 'list', '--porcelain'), /locked foreign/);
  fx.git('-C', fx.main, 'worktree', 'unlock', dir);
  const holds = `AGENT\tcodex:42\tcodex\t42\t\tinteractive\tidle\t0\t${dir}\t\t\nHOLD\t${dir}\tcodex:42\tedit\t0\t`;
  assert.equal(fx.run(`wt archive '${dir}'`, { holds }).status, 1); unchanged();
  // Failure is injected at commit-tree, after a successful temporary-index tree write.
  const realGit = spawnExited('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  const wrapper = join(fx.base, 'bin', 'git');
  writeFileSync(wrapper, `#!/bin/sh\nfor arg do if [ "$arg" = commit-tree ]; then echo 'snapshot failure' >&2; exit 1; fi; done\nexec '${realGit}' "$@"\n`); chmodSync(wrapper, 0o755);
  const failed = fx.run(`wt archive '${dir}'`);
  assert.equal(failed.status, 1, failed.stdout); assert.match(failed.stderr, /snapshot failure/); unchanged();
  rmSync(wrapper);
  // A nested child and then a staged gitlink both refuse without saving an incomplete archive.
  const child = join(dir, 'child'); fx.git('-C', fx.main, 'worktree', 'add', '-qb', 'chore/child', child);
  assert.equal(fx.run(`wt archive '${dir}'`).status, 1); unchanged();
  assert.equal(fx.run(`wt archive '${child}'`).status, 1); assert.ok(existsSync(child));
  fx.git('-C', fx.main, 'worktree', 'remove', child);
  const sha = fx.git('-C', dir, 'rev-parse', 'HEAD');
  fx.git('-C', dir, 'update-index', '--add', '--cacheinfo', `160000,${sha},module`);
  const submoduleIndex = readFileSync(index);
  const submodule = fx.run(`wt archive '${dir}'`);
  assert.equal(submodule.status, 1); assert.match(submodule.stderr, /submodule/);
  assert.deepEqual(readFileSync(index), submoduleIndex); assert.ok(existsSync(dir));
});

test('wt drop removes one eligible worktree and explains a kept one', { skip: NO_ZSH }, t => {
  const fx = fixture(t), eligible = fx.add('drop'), sibling = fx.add('sibling'), kept = fx.add('kept', { commit: true });
  writeFileSync(join(kept, 'local'), 'keep');
  const dropped = fx.run(`wt drop '${eligible}'`);
  assert.equal(dropped.status, 0, dropped.stderr + dropped.stdout);
  assert.equal(existsSync(eligible), false); assert.ok(existsSync(sibling));
  const r = fx.run(`wt drop '${kept}'`);
  assert.equal(r.status, 1, r.stderr + r.stdout); assert.ok(existsSync(kept));
  assert.match(r.stdout, /not in|unmerged|not landed/); assert.match(r.stdout, /untracked|local/);
  assert.match(r.stdout, /Resume: wt/); assert.match(r.stdout, /orbit wt archive/); assert.match(r.stdout, /orbit wt claim/);
  assert.equal(fx.run(`wt drop '${fx.main}'`).status, 1);
  assert.equal(fx.run(`wt drop '${join(fx.base, 'missing')}'`).status, 1);
});


test('wt drop removes one eligible worktree and explains a kept one: rule guard protects another session', { skip: NO_ZSH }, t => {
  const fx = fixture(t), own = fx.add('own'), other = fx.add('other-session');
  fx.git('-C', fx.main, 'worktree', 'lock', '--reason', 'orbit:session=S1', own);
  fx.git('-C', fx.main, 'worktree', 'lock', '--reason', 'orbit:session=S2', other);
  for (const verb of ['drop', 'archive']) for (const command of [`orbit wt ${verb} '${other}'`, `wt ${verb} '${other}'`]) {
    const result = guardJudge({ tool_name: 'Bash', tool_input: { command }, cwd: own, session_id: 'S1' },
      guardContext({ cwd: own, session: 'S1', env: fx.env, home: fx.env.HOME }));
    assert.match(result, /another session's worktree/, command);
  }
  assert.ok(existsSync(other));
  assert.equal(decisionFacts(own, 'origin/staging', 'chore/own').ahead, 0);
});

test('archive keeps a worktree: rechecks files, HEAD, locks and new holders before retiring', { skip: NO_ZSH }, t => {
  const fx = fixture(t);
  for (const change of ['file', 'head', 'lock', 'holder', 'nested']) {
    const dir = fx.add(`race-${change}`, { commit: true });
    writeFileSync(join(dir, 'local'), 'before');
    const mutation = {
      file: `print after > '${dir}/local'`,
      nested: `git -C '${fx.main}' worktree add -qb chore/new-nested '${dir}/.claude/nested'`,
      head: `git -C '${dir}' commit -q --allow-empty -m newer`,
      lock: `git -C '${fx.main}' worktree lock --reason foreign '${dir}'`,
      holder: `STUB_HOLDS=$'HOLD\t${dir}\tcodex:42\tedit\t0\t'`,
    }[change];
    const r = fx.run(`functions[_saved_transition]=$functions[_wt_transition]
_wt_transition() {
  if [[ $1 == _wt_archive_retire ]]; then ${mutation}; fi
  _saved_transition "$@"
}
wt archive '${dir}'`);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.ok(existsSync(dir), change);
    assert.match(r.stdout, /Snapshot retained:/);
    assert.match(r.stdout, /changed|holds it|an agent started|nested/);
  }
});

function digest(folder) {
  const hash = createHash('sha256');
  function walk(path) {
    for (const entry of readdirSync(path, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const file = join(path, entry.name);
      hash.update(file);
      if (entry.isDirectory()) walk(file);
      else hash.update(readFileSync(file));
    }
  }
  walk(folder);
  return hash.digest('hex');
}

test('WORKTREES lists what needs a decision: view writes nothing, including ended session locks', { skip: NO_ZSH }, t => {
  const fx = fixture(t), dir = fx.add('view-only', { commit: true }), dead = endedPid();
  writeFileSync(join(dir, 'local'), 'untouched');
  fx.git('-C', fx.main, 'worktree', 'lock', '--reason', `orbit:session=ended@${dead}`, dir);
  const before = digest(fx.main);
  for (const command of ['_wt_clean --preview', '_wt_clean --decision-count']) {
    const r = fx.run(command);
    assert.equal(r.status, 0, r.stderr); assert.equal(digest(fx.main), before, command);
    assert.equal(lockOf(fx, dir), `orbit:session=ended@${dead}`);
  }
});

test('archive keeps a worktree: a key uses the selected decision target and refuses other rows', { skip: NO_ZSH }, t => {
  const fx = fixture(t), dir = fx.add('key', { commit: true });
  writeFileSync(join(dir, 'local'), 'saved from key');
  const token = archive => Buffer.from(JSON.stringify({ path: dir, archive })).toString('base64url');
  assert.equal(fx.run(`_wt_view_action archive ${token(false)}`).status, 1);
  assert.ok(existsSync(dir));
  const r = fx.run(`_wt_view_action archive ${token(true)}`);
  assert.equal(r.status, 0, r.stdout + r.stderr); assert.equal(existsSync(dir), false);
  const ref = fx.git('-C', fx.main, 'for-each-ref', '--format=%(refname)', 'refs/orbit/archive/');
  assert.equal(fx.git('-C', fx.main, 'show', `${ref}:local`), 'saved from key');
});

test('WORKTREES rows cover every launch route', () => {
  const text = [
    'MAIN\t/repo\tstaging', 'WT\t/repo/w\tfeat/w\t0\tT-ONE', 'WT\t/w/empty\tfeat/free\t1',
    ...['blocked', 'done', 'working', 'failed', 'stopped'].map(state => `SESSION\t\tbg-${state}\t${state}\t/repo/w/sub`),
    'SESSION\t\tunrelated\tworking\t/repository',
    ...['claude', 'codex', 'mirror'].map((provider,i) => `AGENT\t${provider}:${i+1}\t${provider}\t${i+1}\t\tinteractive\twaiting\t1\t/repo/w`),
    'AGENT\tcodex:12\tcodex\t12\t\tbg\tworking\t1\t\tCodex app-server\t\t\t1\t[{"session":"x","cwd":"/repo/w"},{"session":"y","cwd":"/repo/w"}]',
    'HOLD\t/repo/w\tcodex:12\tcwd\t1\t',
    'UNIT\t{"run":"batch-1","unit":2,"provider":"mirror","session":"unit-s","pid":20,"tasks":["T-ONE"]}',
    'AGENT\tmirror:21\tmirror\t21\t\tinteractive\tworking\t1\t/repo/w', 'PROCESS\t21\t20\t1',
    'RUN\t{"id":"h","provider":"codex","worktree":"/repo/w","state":"silent","task":"T-ONE","pid":30}',
    'AGENT\tcodex:31\tcodex\t31\t\tinteractive\tworking\t1\t/repo/w', 'PROCESS\t31\t30\t1',
  ].join('\n');
  const rows = agentRows(parse(text)), mode = m => rows.filter(r => r.mode === m);
  assert.equal(rows.length, 13);
  assert.deepEqual(mode('daemon').map(r => [r.id, r.state, r.enter, r.stop]), [['x','unknown','codex agents',false], ['y','unknown','codex agents',false]]);
  assert.deepEqual(mode('tab').map(r => [r.provider,r.attention,r.enter]), ['claude','codex','mirror'].map(p => [p,true,'focus tab']));
  assert.equal(mode('BATCH unit')[0].run, 'batch-1');
  assert.equal(mode('headless')[0].state, 'silent');
  assert.equal(mode('worktree')[0].worktree.eligible, true);
  for (const r of mode('background')) {
    assert.equal(r.path, '/repo/w'); assert.deepEqual(r.tasks, ['T-ONE']);
    assert.equal(r.attention, r.state === 'blocked'); assert.equal(r.enter, 'attach');
    assert.equal(r.remove, false, 'a live peer holds the same worktree');
  }
  const display = plain(render({ text, width: 180 }));
  assert.match(display, /! blocked · needs you.*claude background.*T-ONE.*enter attach/);
  assert.match(display, /silent.*codex headless.*dispatch status/);
  assert.match(display, /mirror BATCH unit.*run status.*batch-1/);
  assert.match(display, /no live agent.*empty.*c clean/);
  assert.doesNotMatch(display, /unrelated/);
  const nested = agentRows(parse(['WT\t/parent', 'WT\t/parent/child', 'SESSION\t\tended\tdone\t/parent'].join('\n')));
  assert.equal(nested.find(r => r.id === 'ended').remove, false, 'removing the session could remove a nested worktree');
});

test('WORKTREES drops ended dispatch runs once their worktree is cleaned', () => {
  const run = (id, state, worktree) => `RUN\t${JSON.stringify({ id, provider: 'claude', state, task: 'T-' + id, ...(worktree ? { worktree } : {}) })}`;
  const text = [
    'MAIN\t/repo\tstaging', 'WT\t/repo/.claude/worktrees/kept\tfeat/kept\t0\tT-KEPT', 'SPACE\t/space\tspace',
    run('done-gone', 'done', '/repo/.claude/worktrees/gone'), run('failed-gone', 'failed', '/repo/.worktrees/gone'),
    run('crashed-elsewhere', 'interrupted', '/elsewhere/gone'), run('failed-none', 'failed'),
    run('failed-kept', 'failed', '/repo/.claude/worktrees/kept'), run('done-space', 'done', '/space'),
    run('running-gone', 'running', '/repo/.claude/worktrees/new'),
    'SESSION\t\tended-gone\tdone\t/repo/.claude/worktrees/gone/sub', 'SESSION\t\ton-main\tdone\t/repo/docs',
  ].join('\n');
  const rows = agentRows(parse(text));
  assert.deepEqual(rows.filter(r => r.mode === 'headless').map(r => r.id).sort(), ['done-space', 'failed-kept', 'running-gone']);
  assert.equal(rows.find(r => r.id === 'ended-gone'), undefined, 'a deleted nested worktree is not the main checkout');
  assert.equal(rows.find(r => r.id === 'on-main').path, '/repo');
  const display = plain(render({ text, width: 180 }));
  assert.doesNotMatch(display, /T-done-gone|T-failed-gone|T-failed-none|T-crashed-elsewhere/);
});

test('WORKTREES writes nothing to the repository or to a provider', { skip: NO_ZSH }, t => {
  const fx = fixture(t), dir = fx.add('live');
  const run = join(fx.main, '.orbit', 'dispatch', 'run-one');
  mkdirSync(run, { recursive: true });
  writeFileSync(join(run, 'run.json'), JSON.stringify({ id: 'run-one', provider: 'mirror', task: 'T-FIXTURE', worktree: dir }));
  writeFileSync(join(run, 'exit.json'), '{"code":1,"state":"failed"}');
  const log = join(fx.base, 'mutating-calls');
  writeFileSync(log, '');
  writeFileSync(join(fx.base, 'bin', 'claude'), '#!/bin/sh\nif [ "$*" = "agents --json --all" ]; then cat "$LISTING"; else echo "$*" >> "$MUTATIONS"; fi\n');
  const listing = join(fx.base, 'listing');
  writeFileSync(listing, JSON.stringify([{ kind: 'background', id: 'waiting', cwd: dir, state: 'blocked' }]));
  const before = [digest(fx.main), read(log)];
  const r = fx.run(`_bg_sessions() {\n${body(SRC, '_bg_sessions')}\n}\n_wt_view --plain`, { env: { MUTATIONS: log, LISTING: listing } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(plain(r.stdout), /blocked · needs you.*claude background/);
  assert.match(plain(r.stdout), /failed.*mirror headless.*T-FIXTURE/);
  assert.deepEqual([digest(fx.main), read(log)], before);
});

test('WORKTREES shows an unavailable band for a provider it cannot read', { skip: NO_ZSH }, t => {
  const fx = fixture(t), dir = fx.add('held');
  const r = fx.run('_bg_sessions() { return 1; }\n_wt_view --plain', {
    holds: `AGENT\tmirror:42\tmirror\t42\t\tinteractive\tidle\t1\t${dir}`,
  });
  assert.equal(r.status, 0, r.stderr);
  assert.match(plain(r.stdout), /unavailable: claude/);
  assert.match(plain(r.stdout), /mirror tab.*held/);
  assert.match(plain(r.stdout), /ELIGIBLE NOW \(0\)/);
  assert.match(plain(render({ text: 'CAPTURED\t100', now: 131 })), /unavailable: claude \(listing expired\)/);
});

// ── BF-MX4L09HFCRK0: orphaned worktree folders, as after the main checkout is cloned again while its worktrees folder
// is kept. Each one's .git names <main>/.git/worktrees/<name>, which no longer exists, so git cannot check its work.
const wtRoot = (fx) => { const r = fx.shell(`source ${JSON.stringify(AGENTS)}; print -r -- "$ORBIT_WT"`); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
// orphanAt(fx, dir): a worktree made at dir with a tracked edit and an untracked file, then its admin folder deleted
function orphanAt(fx, dir) {
  mkdirSync(dirname(dir), { recursive: true });
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '--detach', dir, 'origin/staging');
  const admin = fx.git('-C', dir, 'rev-parse', '--absolute-git-dir');
  writeFileSync(join(dir, '.gitignore'), 'edited\n');
  writeFileSync(join(dir, 'work.txt'), 'uncommitted work\n');
  rmSync(admin, { recursive: true, force: true });
  return dir;
}
const orphanSection = (out) => { const m = plain(out).match(/ORPHANED \(\d+\)[\s\S]*?(?=\n\n|\n[A-Z]{4,}|\n\d+ eligible|$)/); return m ? m[0] : ''; };

test('BF-MX4L09HFCRK0: wt clean -n and the WORKTREES view list orphaned folders in an ORPHANED group; counts and removals are unchanged', { skip: NO_ZSH }, t => {
  const fx = fixture(t), root = wtRoot(fx);
  const done = fx.add('done'), kept = fx.add('kept', { commit: true });
  const a = orphanAt(fx, join(root, 'orphan-a')), b = orphanAt(fx, join(root, 'orphan-b'));
  // not orphans: a registered worktree, a folder with no .git, a nested orphan two levels down, a malformed .git
  const valid = join(root, 'valid'); fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', 'chore/valid', valid, 'origin/staging');
  const bare = join(root, 'plain'); mkdirSync(bare, { recursive: true }); writeFileSync(join(bare, 'notes.txt'), 'x\n');
  const nested = orphanAt(fx, join(bare, 'nested'));
  const malformed = join(root, 'malformed'); mkdirSync(malformed); writeFileSync(join(malformed, '.git'), 'not a gitdir line\n');
  const others = [valid, bare, nested, malformed];
  if (process.getuid?.() !== 0) {   // root reads a mode-000 file, so the unreadable case means nothing there
    const unreadable = orphanAt(fx, join(root, 'unreadable')); chmodSync(join(unreadable, '.git'), 0o000);
    t.after(() => { try { chmodSync(join(unreadable, '.git'), 0o644); } catch { /* removed */ } });
    others.push(unreadable);
  }
  // the baseline: the same tree with the two orphans moved out of the worktrees root
  const away = join(fx.base, 'away'); mkdirSync(away);
  renameSync(a, join(away, 'orphan-a')); renameSync(b, join(away, 'orphan-b'));
  const counts = (out) => plain(out).match(/would remove \d+ · kept \d+/)?.[0];
  const baseDry = fx.run('wt clean -n'), baseSummary = fx.run('_wt_clean --summary');
  assert.equal(baseDry.status, 0, baseDry.stderr);
  assert.doesNotMatch(plain(baseDry.stdout), /ORPHANED/);
  renameSync(join(away, 'orphan-a'), a); renameSync(join(away, 'orphan-b'), b);

  const dry = fx.run('wt clean -n');
  assert.equal(dry.status, 0, dry.stderr);
  assert.equal(counts(dry.stdout), counts(baseDry.stdout), 'eligible and kept counts as without the orphans');
  const group = orphanSection(dry.stdout);
  assert.match(group, /^ORPHANED \(2\)/, plain(dry.stdout));
  for (const dir of [a, b]) assert.ok(group.includes(dir), `${dir} listed`);
  assert.match(group, /registration in the main checkout is gone, so git cannot say whether its work landed/);
  for (const dir of others) assert.ok(!group.includes(dir), `${dir} is not listed`);
  const summary = fx.run('_wt_clean --summary');
  assert.equal(plain(summary.stdout).replace(' · 2 orphaned', ''), plain(baseSummary.stdout), 'the summary only adds the orphan count');
  assert.match(plain(summary.stdout), / · 2 orphaned/);

  const view = fx.run('_wt_clean --preview');
  assert.equal(view.status, 0, view.stderr);
  const viewGroup = orphanSection(view.stdout);
  assert.match(viewGroup, /^ORPHANED \(2\)/, plain(view.stdout));
  for (const dir of [a, b]) assert.ok(viewGroup.includes(dir.replace(fx.env.HOME, '~')));
  assert.match(viewGroup, /orphaned\s+its registration in the main checkout is gone/);
  for (const dir of others) assert.ok(!viewGroup.includes(dir));
  assert.match(plain(view.stdout), /· 2 orphaned/);
  // the rows carry an orphan target for d, with a tip that names wt drop
  const rows = fx.run('_wt_view_rows').stdout.split('\n').filter(l => l.split('\t')[2] !== '_' && l.split('\t')[2]);
  const targets = rows.map(l => JSON.parse(Buffer.from(l.split('\t')[2], 'base64url'))).filter(x => x.orphan);
  assert.deepEqual([...new Set(targets.map(x => x.path))].sort(), [a, b].sort());
  assert.match(rows.find(l => l.includes('orphan-a')).split('\t')[0], /orbit wt drop/);

  // wt clean removes what it removed before, and neither orphan
  const r = fx.run('wt clean');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.equal(plain(r.stdout).match(/removed \d+ · kept \d+/)?.[0], counts(baseDry.stdout).replace('would remove', 'removed'));
  assert.match(plain(r.stdout), /2 orphaned worktree folder\(s\) left as they are/);
  assert.ok(!existsSync(done) && !existsSync(valid) && existsSync(kept), 'the eligible ones go as before');
  for (const dir of [a, b, ...others.filter(d => d !== valid)]) assert.ok(existsSync(dir), `${dir} stays`);
  assert.equal(readFileSync(join(a, 'work.txt'), 'utf8'), 'uncommitted work\n');
});

test('BF-MX4L09HFCRK0: unattended clean-up ignores orphaned folders: same removals and counts, both left whole', { skip: NO_ZSH }, t => {
  const fx = unattendedFixture(t), eligible = fx.old(fx.add('eligible', { commit: true }));
  fx.land('chore/eligible'); fx.staleFetch();
  const root = wtRoot(fx);
  const a = orphanAt(fx, join(root, 'orphan-a')), b = orphanAt(fx, join(root, 'orphan-b'));
  const r = fx.run('--unattended');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /CLEAN UP \(unattended\): removed 1, kept 0, eligible remaining 0; complete/);
  assert.equal(existsSync(eligible), false);
  for (const dir of [a, b]) { assert.ok(existsSync(join(dir, 'work.txt')), dir); assert.doesNotMatch(r.stdout, new RegExp(dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))); }
});

test('BF-MX4L09HFCRK0: wt drop removes one orphaned folder through the trash under the clean-up lock; the view key asks first', { skip: NO_ZSH }, t => {
  const fx = fixture(t), root = wtRoot(fx);
  const a = orphanAt(fx, join(root, 'orphan-a')), b = orphanAt(fx, join(root, 'orphan-b')), c = orphanAt(fx, join(root, 'orphan-c'));
  const r = fx.run(`wt drop '${a}'`, { realProcs: true });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /orphaned worktree folder: its registration in .* is gone, so git cannot check its branch, commits or uncommitted changes/);
  assert.match(r.stdout, /removed /);
  assert.equal(existsSync(a), false);
  assert.ok(existsSync(join(b, 'work.txt')) && existsSync(join(c, 'work.txt')), 'only the named one goes');
  const trash = join(fx.env.HOME, '.cache', 'wt-trash');
  assert.ok(existsSync(trash), 'it went through the trash');
  // clean-up's lock: a run that finds it held waits, then refuses, and the folder stays
  const held = fx.run(`
zmodload zsh/system
lock=$(git -C "$ORBIT_MAIN" rev-parse --path-format=absolute --git-common-dir)/orbit-wt-clean.lock; : >> "$lock"
zsystem flock -f fd "$lock"
ORBIT_CLEAN_WAIT=0.2 zsh -f -c "source ${JSON.stringify(AGENTS)}; wt drop ${JSON.stringify(b)}"`, { realProcs: true });
  assert.notEqual(held.status, 0, held.stdout);
  assert.match(held.stderr, /another clean-up/);
  assert.ok(existsSync(join(b, 'work.txt')));
  // the WORKTREES key: d on its row asks, and only y removes
  const token = Buffer.from(JSON.stringify({ path: b, orphan: true })).toString('base64url');
  const no = fx.run(`print n | _wt_view_action remove ${token}`, { realProcs: true });
  assert.equal(no.status, 1); assert.match(no.stdout, /Remove the orphaned folder/); assert.ok(existsSync(join(b, 'work.txt')));
  const yes = fx.run(`print y | _wt_view_action remove ${token}`, { realProcs: true });
  assert.equal(yes.status, 0, yes.stderr + yes.stdout); assert.equal(existsSync(b), false);
  assert.ok(existsSync(join(c, 'work.txt')));
});

test('BF-MX4L09HFCRK0: wt drop refuses an orphan with a process inside or a live agent holding it by path; other targets behave as before', { skip: NO_ZSH }, async t => {
  const fx = fixture(t), root = wtRoot(fx);
  const a = orphanAt(fx, join(root, 'orphan-a'));
  // a process with its working folder inside it
  mkdirSync(join(a, 'sub'));
  const sleeper = spawn('sleep', ['60'], { cwd: join(a, 'sub'), stdio: 'ignore' });
  t.after(() => sleeper.kill());
  await sleep(200);
  const busy = fx.run(`wt drop '${a}'`, { realProcs: true });
  assert.equal(busy.status, 1, busy.stdout);
  assert.match(busy.stderr, new RegExp(`a process works inside it: sleep \\(pid ${sleeper.pid}\\)`));
  assert.ok(existsSync(join(a, 'work.txt')), 'the folder is intact');
  sleeper.kill(); await once(sleeper, 'exit');
  // a live agent holding it by path
  const held = fx.run(`wt drop '${a}'`, { realProcs: true, holds: `AGENT\tclaude:4242\tclaude\t4242\t\tinteractive\tworking\t0\t${fx.main}\nHOLD\t${a}\tclaude:4242\tcd\t0\t` });
  assert.equal(held.status, 1, held.stdout);
  assert.match(held.stderr, /a live agent holds it: claude:4242 \(cd\)/);
  assert.ok(existsSync(join(a, 'work.txt')));
  // archive keeps refusing: there is no HEAD to snapshot
  const archive = fx.run(`wt archive '${a}'`, { realProcs: true });
  assert.equal(archive.status, 1); assert.match(archive.stderr, /no HEAD to snapshot/); assert.ok(existsSync(join(a, 'work.txt')));
  // a malformed .git is no orphan: wt drop judges it as before (nothing registered there) and removes nothing
  const malformed = join(root, 'malformed'); mkdirSync(malformed); writeFileSync(join(malformed, '.git'), 'gitdir:\n'); writeFileSync(join(malformed, 'keep'), 'x');
  const bad = fx.run(`wt drop '${malformed}'`, { realProcs: true });
  assert.equal(bad.status, 1); assert.doesNotMatch(bad.stdout, /orphaned/); assert.ok(existsSync(join(malformed, 'keep')));
  // unchanged: the main checkout, the brainstorm space and a registered worktree
  assert.equal(fx.run(`wt drop '${fx.main}'`).status, 1);
  const space = fx.run('print -r -- "$ORBIT_BRAINSTORM"').stdout.trim();
  const permanent = fx.run(`wt drop '${space}'`);
  assert.equal(permanent.status, 1); assert.match(permanent.stderr, /cannot remove a permanent checkout/);
  const eligible = fx.add('drop-me');
  const dropped = fx.run(`wt drop '${eligible}'`);
  assert.equal(dropped.status, 0, dropped.stderr + dropped.stdout); assert.equal(existsSync(eligible), false);
  assert.doesNotMatch(dropped.stdout, /orphaned/);
});

test('BF-MX4L09HFCRK0: the rule guard keeps an agent from dropping an orphaned folder it cannot own', { skip: NO_ZSH }, t => {
  const fx = fixture(t), own = fx.add('own'), root = wtRoot(fx);
  fx.git('-C', fx.main, 'worktree', 'lock', '--reason', 'orbit:session=S1', own);
  const orphan = orphanAt(fx, join(root, 'orphan-a'));
  for (const command of [`orbit wt drop '${orphan}'`, `wt drop '${orphan}'`]) {
    const result = guardJudge({ tool_name: 'Bash', tool_input: { command }, cwd: own, session_id: 'S1' },
      guardContext({ cwd: own, session: 'S1', env: fx.env, home: fx.env.HOME }));
    assert.match(result ?? '', /is an orphaned worktree folder: no session owns it .*the operator's: they run `! orbit wt drop <path>`/, command);
  }
  // its own worktree is still judged as before, and a malformed .git is no orphan
  assert.equal(guardJudge({ tool_name: 'Bash', tool_input: { command: `wt drop '${own}'` }, cwd: own, session_id: 'S1' },
    guardContext({ cwd: own, session: 'S1', env: fx.env, home: fx.env.HOME })), null);
  const malformed = join(root, 'malformed'); mkdirSync(malformed); writeFileSync(join(malformed, '.git'), 'nonsense\n');
  assert.equal(guardJudge({ tool_name: 'Bash', tool_input: { command: `wt drop '${malformed}'` }, cwd: own, session_id: 'S1' },
    guardContext({ cwd: own, session: 'S1', env: fx.env, home: fx.env.HOME })), null);
  assert.ok(existsSync(join(orphan, 'work.txt')));
});

// ── BF-MX8ED2ZBSU7R: an orphaned folder at the path resume would cut a worktree at ──
test('BF-MX8ED2ZBSU7R: wt resume and dispatch refuse an orphaned folder at their worktree path, naming it and wt drop, and leave it whole', { skip: NO_ZSH }, t => {
  const fx = fixture(t), branch = 'feat/resume-orphan';
  const dir = orphanAt(fx, join(wtRoot(fx), 'feat-resume-orphan'));
  fx.git('-C', fx.main, 'branch', branch, 'origin/staging');
  // stranded_resume.mjs is stubbed to name the branch with no worktree: resume then cuts one at the orphan's path
  const stubs = [
    `ops_fzf() { cat >/dev/null; print -r -- claude; }`,
    `node() { case "$2" in candidates) printf '%s\\trow\\n' ${JSON.stringify(branch)};; resolve) print -r -- '{"path":"x"}';; *) command node "$@";; esac; }`,
  ].join('\n');
  const r = fx.run(`${stubs}\n_wt_resume T-ORPHAN0001`);
  assert.equal(r.status, 1, r.stderr + r.stdout);
  const err = plain(r.stderr);
  assert.match(err, /orphaned worktree folder/);
  assert.ok(err.includes(dir), err);
  assert.match(err, /orbit wt drop .*feat-resume-orphan/);
  assert.match(err, /ORPHANED/);
  assert.doesNotMatch(err, /already exists/);
  assert.ok(existsSync(join(dir, 'work.txt')), 'the folder is left whole');
  // dispatch's root has the same shape
  const bgDir = orphanAt(fx, join(fx.main, '.claude', 'worktrees', 'feat-resume-orphan'));
  const d2 = fx.run(`_bg_wt ${branch}`);
  assert.equal(d2.status, 1);
  assert.match(plain(d2.stderr), /orphaned worktree folder.*orbit wt drop/);
  assert.ok(existsSync(join(bgDir, 'work.txt')));
  // a path held by something else is not called an orphan; the cut's own error stands
  const plainDir = join(wtRoot(fx), 'feat-resume-other'); mkdirSync(plainDir); writeFileSync(join(plainDir, 'f'), 'x');
  fx.git('-C', fx.main, 'branch', 'feat/resume-other', 'origin/staging');
  const o = fx.run(`${stubs.replace(branch, 'feat/resume-other')}\n_wt_resume T-ORPHAN0001`);
  assert.equal(o.status, 1);
  assert.doesNotMatch(o.stderr, /orphaned/);
});

test('BF-249: _wt_procs --strict succeeds against real OS processes', { skip: NO_ZSH }, t => {
  const fx = fixture(t);
  const r = fx.run([
    'out=$(_wt_procs --strict $$); rc=$?',
    'print -r -- "PID=$$"',
    'print -r -- "RC=$rc"',
    'if (( rc )); then',
    '  utf8=C.UTF-8; [[ $OSTYPE == darwin* ]] && utf8=en_US.UTF-8',
    '  err=$(mktemp); raw=$(LC_ALL=$utf8 lsof -w -n -P -a -u "$UID" -d cwd -F pRcn 2>"$err"); lrc=$?',
    '  print -r -- "DIAG lsof_rc=$lrc stderr=$(<"$err")"',
    '  print -r -- "$raw" | awk \'/^p/{p=substr($0,2)} /^n/{if (substr($0,2,1)!="/" || $0 ~ /Permission denied|readlink:|stat:/) print "DIAG bad pid=" p " row=" $0}\'',
    '  rm -f "$err"',
    'fi',
    'print -r -- "$out"',
  ].join('\n'), { realProcs: true });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const pid = r.stdout.match(/^PID=(\d+)$/m)?.[1];
  const rc = r.stdout.match(/^RC=(\d+)$/m)?.[1];
  assert.ok(pid, r.stdout);
  assert.equal(rc, '0', `real host _wt_procs --strict must succeed:\n${r.stdout}\n${r.stderr}`);
  const selfRow = r.stdout.split('\n').find(l => l.startsWith(`PROC\t${pid}\t`));
  assert.ok(selfRow, `expected PROC row for self pid ${pid}`);
  assert.equal(selfRow.split('\t')[3], fx.main, `self cwd matches fixture checkout: ${selfRow}`);
  // Still fails closed when the sentinel self PID is absent.
  const missing = fx.run('_wt_procs --strict 0', { realProcs: true });
  assert.notEqual(missing.status, 0, 'missing self PID must fail closed');
});
