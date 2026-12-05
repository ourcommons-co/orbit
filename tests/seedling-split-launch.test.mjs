// EN-MX5F82QORDXQ: Ops → SEEDLING ctrl-l admits an approved split and opens its children through the real host
// (_wt_brainstorm, _agent_tab, ops/seedling_split_launch.mjs, the provider command builders). Only the process
// boundary is stood in for: fzf (the operator's keys), osascript (the Ghostty tab), claude and codex (the providers),
// ps (the live-session probe) and sysctl (machine headroom on macOS). No provider is ever called for real.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { CODEX_CONTRACT } from '../lib/router/launch.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { spawnExited } from './helpers/child-status.mjs';
import { POLICY_STUB, permissionsBlock, promptInput } from './helpers/codex-policy-stub.mjs';

const OPS = join(import.meta.dirname, '../ops');
const SPLIT = join(OPS, 'seedling_split_launch.mjs');
const noZsh = spawnExited('sh', ['-c', 'command -v zsh'], { env: withoutOrbitEnv() }).status !== 0;
const uuid = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const lines = (file) => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []); // safety-allow: every writer ran under spawnSync and has exited
const inside = (path, root) => path === root || path.startsWith(root + sep);

function fixture(t, { cap = 4 } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'split-launch-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const at = (...p) => join(base, ...p);
  const main = at('main'), ideas = at('ideas'), bin = at('bin'), wt = at('wt'), state = at('state'), home = at('home');
  for (const dir of [main, ideas, bin, wt, state, home, at('tmp'), at('codex-home'), join(home, '.cache', 'orbit')]) mkdirSync(dir, { recursive: true });
  const env = {
    ...withoutOrbitEnv(), HOME: home, PATH: [bin, '/usr/bin', '/bin'].join(':'), TMPDIR: at('tmp'), XDG_STATE_HOME: state,
    CODEX_HOME: at('codex-home'), TERM_PROGRAM: 'ghostty', GIT_CONFIG_NOSYSTEM: '1',
    ORBIT_MAIN: main, ORBIT_IDEAS: ideas, ORBIT_BRAINSTORM: join(wt, 'brainstorm'), ORBIT_WT: wt, ORBIT_BASE: 'staging',
    AGENTS: join(OPS, 'agents.zsh'), HOST: at('host.zsh'), TABS: at('tabs.jsonl'), CALLS: at('calls.jsonl'), PS_LINES: at('ps.txt'),
  };
  const setCap = (n) => adoptFixture(main, { chain: false, adapter: false, backlog: false, commands: {},
    extra: { paths: { ideas, worktrees: wt }, brainstorm: { splitMaxChildren: n } } });
  setCap(cap);
  const git = (...args) => {
    const r = spawnExited('git', args, { env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  git('init', '-q', '--bare', at('origin.git')); hermeticGit(at('origin.git'), { env });
  git('init', '-q', '-b', 'staging', main); hermeticGit(main, { env });
  const commit = (message) => git('-C', main, '-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid', 'commit', '-qm', message, '--allow-empty');
  commit('fixture');
  git('-C', main, 'remote', 'add', 'origin', at('origin.git'));
  git('-C', main, 'push', '-q', 'origin', 'staging');

  symlinkSync(process.execPath, join(bin, 'node'));
  const tool = (name, text) => { writeFileSync(join(bin, name), text); chmodSync(join(bin, name), 0o755); };
  // The operator's keys: ACTION in the recent-seedlings picker on NOTE's row, KEY in the split review.
  tool('fzf', `#!/bin/sh
case "$*" in
  *'--expect=ctrl-y,ctrl-d'*) cat >/dev/null; [ "$KEY" = escape ] && exit 130; printf '%s\\nselected\\n' "\${KEY:-ctrl-y}" ;;
  *'launch-split'*) row=$(awk -F '\\t' -v path="$NOTE" '$1 == path {print}'); [ -n "$row" ] || exit 130; printf '%s\\n%s\\n' "$ACTION" "$row" ;;
  *) exit 2 ;;
esac\n`);
  // The Ghostty tab: records what it was asked to open and prints a terminal id. TAB_CRASH kills the host on either
  // side of creating the tab, the write-ahead crash window; TAB_FAIL fails the opener (no terminal id).
  tool('osascript', `#!${process.execPath}
const fs = require('fs');
const [role, dir, title, cmd, term] = process.argv.slice(-5);
if (process.env.TAB_CRASH === 'before') { process.kill(process.ppid, 'SIGKILL'); process.exit(1); }
if (process.env.TAB_FAIL) process.exit(1);
const n = fs.existsSync(process.env.TABS) ? fs.readFileSync(process.env.TABS, 'utf8').split('\\n').filter(Boolean).length : 0;
fs.appendFileSync(process.env.TABS, JSON.stringify({ role, dir, title, cmd, term }) + '\\n');
fs.writeSync(1, 'term-' + (n + 1) + '\\n');
if (process.env.TAB_CRASH === 'after') process.kill(process.ppid, 'SIGKILL');
`);
  tool('claude', `#!${process.execPath}
const fs = require('fs');
const argv = process.argv.slice(2);
fs.appendFileSync(process.env.CALLS, JSON.stringify({ tool: 'claude', argv, cwd: process.cwd() }) + '\\n');
const settings = JSON.parse(argv[argv.indexOf('--settings') + 1]);
if (process.env.CLAUDE_RESULT) fs.appendFileSync(settings.sandbox.filesystem.allowWrite[0] + '/result.md', '\\n' + process.env.CLAUDE_RESULT + '\\n');
`);
  const unsafe = promptInput(permissionsBlock({ sandbox: 'danger-full-access' }));
  tool('codex', `#!${process.execPath}
const fs = require('fs');
fs.appendFileSync(process.env.CALLS, JSON.stringify({ tool: 'codex', argv: process.argv.slice(2), cwd: process.cwd(), note: process.env.ORBIT_SEEDLING_NOTE || null }) + '\\n');
if (process.argv.includes('mcp')) { process.stdout.write(process.env.MCP_LIST || '[]'); process.exit(0); }
if (process.env.POLICY === 'bad' && process.argv.includes('prompt-input')) { process.stdout.write(${JSON.stringify(unsafe)}); process.exit(0); }
${POLICY_STUB}
if (process.env.CODEX_RESULT) fs.appendFileSync(process.env.ORBIT_SEEDLING_NOTE, '\\n' + process.env.CODEX_RESULT + '\\n');
`);
  tool('ps', '#!/bin/sh\ncase "$1" in -U) echo 1 ;; *) cat "$PS_LINES" 2>/dev/null ;; esac\nexit 0\n');
  tool('sysctl', '#!/bin/sh\ncase "$*" in *memorystatus*) echo 1 ;; *maxprocperuid*) echo 4000 ;; *) exit 1 ;; esac\n');
  const limits = (provider, pct) => {
    const file = join(home, '.cache', 'orbit', `${provider}-plan-limits.json`);
    if (pct === null) rmSync(file, { force: true });
    else writeFileSync(file, JSON.stringify({ at: Date.now(), windows: [{ label: '5h', pct, resets_at: Date.now() + 3600_000 }] }));
  };
  limits('claude', 10); limits('codex', 10);
  writeFileSync(env.HOST, 'source "$AGENTS" --defer-project-load\n_wt_brainstorm\n');

  const parent = (name) => {
    const note = join(ideas, `${name}.md`);
    const draft = {
      project: main, proposal: `${name}-wave`, revision: 1, checkout: git('-C', main, 'rev-parse', 'HEAD'), decisions: ['Preserve old notes'], concurrency: 2,
      children: [
        { id: 'picker', name: 'Picker', provider: 'claude', scope: 'Repeated picker rows', exclude: 'Transcript selection', output: 'Inputs and rows' },
        { id: 'resume', name: 'Resume', provider: 'codex', scope: 'Saved conversation selection', exclude: 'Picker rendering', output: 'A trace' },
      ],
    };
    writeFileSync(note, `# ${name}\n\n## Idea\n\`\`\`seedling-split\n${JSON.stringify(draft)}\n\`\`\`\n`);
    return note;
  };
  const host = (action, note, extra = {}) => spawnExited('zsh', ['-f', env.HOST], { env: { ...env, ACTION: action, NOTE: note, ...extra }, cwd: main, encoding: 'utf8', timeout: 60_000 });
  const approve = (note) => {
    const r = host('review-split', note);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Approved split proposal receipt/);
  };
  const cli = (...args) => spawnExited(process.execPath, [SPLIT, ...args], { env, encoding: 'utf8', timeout: 60_000 });
  // Concurrent callers, and a host that a crash may end by a signal (its status is then null, its signal named).
  const started = (cmd, args, extra = {}) => new Promise((resolve) => {
    const child = spawn(cmd, args, { env: { ...env, ...extra }, cwd: main });
    let stdout = '', stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('close', (status, signal) => resolve({ status, signal, stdout, stderr }));
  });
  const cliAsync = (...args) => started(process.execPath, [SPLIT, ...args]);
  const crashed = (note, extra) => started('zsh', ['-f', env.HOST], { ACTION: 'launch-split', NOTE: note, ...extra });
  const status = (note) => {
    const r = cli('status', main, note);
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  const runTab = (tab, extra = {}) => spawnExited('zsh', ['-f', '-c', tab.cmd], { cwd: tab.dir, env: { ...env, ...extra }, encoding: 'utf8', timeout: 60_000 });
  const ledgers = () => (existsSync(join(main, '.orbit/seedling-splits')) ? readdirSync(join(main, '.orbit/seedling-splits')).filter((n) => n.endsWith('.launch.json')) : []);
  return { base, main, ideas, bin, wt, state, env, git, commit, tool, limits, setCap, parent, approve, host, cli, cliAsync, crashed, status, runTab, ledgers,
    launch: (note, extra) => host('launch-split', note, extra), tabs: () => lines(env.TABS), calls: () => lines(env.CALLS) };
}

test('concurrent host admission reserves the exact roster', { skip: noZsh }, async (t) => {
  const fx = fixture(t, { cap: 0 });
  const alpha = fx.parent('alpha'), beta = fx.parent('beta');
  fx.approve(alpha); fx.approve(beta);

  // Disabled by default: the reason, and zero starts.
  let r = fx.launch(alpha);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /disabled: brainstorm\.splitMaxChildren is 0/);
  assert.deepEqual([fx.tabs(), fx.ledgers()], [[], []]);
  fx.setCap(-1);
  assert.match(fx.launch(alpha).stderr, /brainstorm\.splitMaxChildren/);
  fx.setCap(3);

  // Stale consent, a provider missing before reservation, and indeterminate or blocked headroom each hold everything.
  r = fx.cli('admit', fx.main, alpha, '00000000-0000-4000-8000-000000000000');
  assert.equal(r.status, 3);
  assert.match(r.stderr, /No current approved split receipt.*stale, revoked or never issued.*Zero children started/);
  renameSync(join(fx.bin, 'codex'), join(fx.base, 'codex'));
  assert.match(fx.launch(alpha).stderr, /Provider unavailable: codex is not on PATH\. Zero children started/);
  renameSync(join(fx.base, 'codex'), join(fx.bin, 'codex'));
  fx.limits('codex', null);
  assert.match(fx.launch(alpha).stderr, /Headroom holds this split: codex headroom is indeterminate/);
  fx.limits('codex', 10); fx.limits('claude', 100);
  assert.match(fx.launch(alpha).stderr, /Headroom holds this split: Claude 5h window 100% used, resets .*: no Claude lane starts before then/);
  fx.limits('claude', 10);
  assert.deepEqual([fx.tabs(), fx.ledgers()], [[], []]);

  // Two parents race for three slots: one reserves its whole roster, the other holds with zero reservations.
  const [a, b] = await Promise.all([fx.cliAsync('admit', fx.main, alpha), fx.cliAsync('admit', fx.main, beta)]);
  assert.deepEqual([a.status, b.status].sort(), [0, 3], a.stderr + b.stderr);
  const [won, lost] = a.status === 0 ? [[alpha, a], [beta, b]] : [[beta, b], [alpha, a]];
  assert.match(lost[1].stderr, /Insufficient capacity: 2 children need slots and 1 of brainstorm\.splitMaxChildren 3 remain \(0 live, 0 uncertain, 2 reserved\)\. Zero children started/);
  assert.match(won[1].stdout, /requested 2 · approved 2 · reserved 2 · started 0 · waiting 2 · unknown 0/);
  assert.match(fx.status(lost[0]), /No split launched/);

  // The winner's launch replays its admission and opens exactly its roster; a replay starts nothing twice.
  r = fx.launch(won[0]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /already admitted: replay starts nothing twice/);
  assert.match(r.stdout, /requested 2 · approved 2 · reserved 2 · started 2 · waiting 0 · unknown 0/);
  assert.match(r.stdout, /Project slots: 2 of brainstorm\.splitMaxChildren 3 held \(2 live, 0 uncertain, 0 reserved\)/);
  assert.deepEqual(fx.tabs().map((tab) => tab.role), ['claude', 'codex']);
  assert.equal(fx.launch(won[0]).status, 0);
  assert.equal(fx.tabs().length, 2);

  // A provider lost after reservation fails only its child, before any tab, and frees that slot.
  fx.setCap(4);
  assert.equal(fx.cli('admit', fx.main, lost[0]).status, 0);
  rmSync(join(fx.bin, 'codex'));
  r = fx.launch(lost[0]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /resume failed before its tab opened: provider unavailable/);
  assert.equal(fx.tabs().length, 3);
  assert.match(r.stdout, /Child resume · Resume · codex · failed \(not opened: provider unavailable: codex is not on PATH\)/);
  assert.match(r.stdout, /Project slots: 3 of brainstorm\.splitMaxChildren 4 held/);
});

test('both child launches isolate writes and recover by identity', { skip: noZsh }, (t) => {
  const fx = fixture(t);
  const note = fx.parent('alpha');
  fx.approve(note);
  const pinned = fx.git('-C', fx.main, 'rev-parse', 'HEAD');
  fx.commit('later'); fx.git('-C', fx.main, 'push', '-q', 'origin', 'staging');
  const parentNote = readFileSync(note, 'utf8');

  const r = fx.launch(note);
  assert.equal(r.status, 0, r.stderr);
  const [pickerTab, resumeTab] = fx.tabs();
  assert.deepEqual([pickerTab.role, resumeTab.role, pickerTab.title, resumeTab.title], ['claude', 'codex', '💡 split picker: Picker', '💡 split resume: Resume']);
  // One detached checkout pinned at the approved commit, which a shared-space refresh does not move.
  assert.equal(pickerTab.dir, resumeTab.dir);
  assert.ok(inside(pickerTab.dir, fx.wt) && pickerTab.dir !== join(fx.wt, 'brainstorm'));
  const refresh = spawnExited('zsh', ['-f', '-c', 'source "$AGENTS" --defer-project-load; _bs_refresh'], { env: fx.env, cwd: fx.main, encoding: 'utf8' });
  assert.equal(refresh.status, 0, refresh.stderr);
  assert.equal(fx.git('-C', join(fx.wt, 'brainstorm'), 'rev-parse', 'HEAD'), fx.git('-C', fx.main, 'rev-parse', 'HEAD'));
  assert.equal(fx.git('-C', pickerTab.dir, 'rev-parse', 'HEAD'), pinned);
  assert.match(fx.git('-C', fx.main, 'worktree', 'list', '--porcelain'), new RegExp(`worktree ${pickerTab.dir}\\nHEAD ${pinned}\\ndetached\\nlocked ops seedling split snapshot`));
  // No backlog worktree, landing tail, review server or control channel reaches either child.
  assert.doesNotMatch(fx.git('-C', fx.main, 'worktree', 'list', '--porcelain'), /chore\/mint-brainstorm/);
  for (const tab of [pickerTab, resumeTab]) {
    for (const forbidden of ['seedling_land.mjs', 'AGENT_LANDING', 'Backlog worktree', '--backlog-wt', 'mint-brainstorm', 'socrates_mcp', 'seedling_split_review']) assert.ok(!tab.cmd.includes(forbidden), forbidden);
    assert.match(tab.cmd, /seedling_split_launch\.mjs exited .* "\$_seedling_agent_status"; .*\(exit "\$_seedling_agent_status"\)$/);
  }

  // Both tabs run as a tab runs them: Claude returns a result, Codex declines and never sends its notification.
  assert.equal(fx.runTab(pickerTab, { CLAUDE_RESULT: 'Status: complete\n## Findings\nTwo rows.' }).status, 0);
  assert.equal(fx.runTab(resumeTab, { CODEX_RESULT: 'Status: declined: outside this scope' }).status, 0);
  const claude = fx.calls().find((c) => c.tool === 'claude');
  const codex = fx.calls().find((c) => c.tool === 'codex' && !c.argv.includes('mcp') && !c.argv.includes('prompt-input'));
  const settings = JSON.parse(claude.argv[claude.argv.indexOf('--settings') + 1]);
  const [claudeResult] = settings.sandbox.filesystem.allowWrite;
  const codexWrites = [...codex.argv.find((a) => a.startsWith('permissions.brainstorm.filesystem=')).matchAll(/"([^"]+)"="write"/g)].map((m) => m[1]);
  const codexResult = codexWrites.find((p) => !inside(p, join(fx.base, 'tmp')));
  assert.deepEqual(settings.sandbox.filesystem.allowWrite, [claudeResult]);
  assert.equal(codexWrites.length, 2, 'its result folder and its own temporary folder');
  for (const result of [claudeResult, codexResult]) {
    assert.ok(inside(result, fx.state), result);
    for (const root of [fx.ideas, fx.main, fx.wt]) assert.ok(!inside(result, root) && !inside(root, result), `${result} vs ${root}`);
  }
  assert.ok(!inside(claudeResult, codexResult) && !inside(codexResult, claudeResult), 'siblings share no write root');
  assert.equal(codex.note, join(codexResult, 'result.md'));
  assert.deepEqual([claude.cwd, codex.cwd], [pickerTab.dir, pickerTab.dir]);
  // Claude: its walls, its subagent hook, the edit guard on its result alone, a host-bound session and the launch marker.
  for (const denied of [pickerTab.dir, fx.main, fx.wt]) assert.ok(settings.sandbox.filesystem.denyWrite.includes(denied), denied);
  assert.ok(settings.sandbox.filesystem.denyRead.includes('~/.ssh') && settings.permissions.deny.includes('Read(~/.ssh)'));
  const hooks = settings.hooks.PreToolUse.flatMap((h) => h.hooks.map((x) => x.command));
  assert.ok(hooks.some((c) => c.endsWith('agent-guard || exit 2')));
  assert.deepEqual(hooks.find((c) => c.includes('edit-guard')).match(/--allow \S+/g), [`--allow ${claudeResult}`]);
  const disallowed = claude.argv[claude.argv.indexOf('--disallowedTools') + 1].split(',');
  assert.ok(settings.permissions.allow.includes('Agent') && disallowed.includes('EnterWorktree') && disallowed.includes('AskUserQuestion'));
  assert.ok(!JSON.parse(claude.argv[claude.argv.indexOf('--mcp-config') + 1]).mcpServers.socrates);
  const pickerLaunch = claude.argv[claude.argv.indexOf('--session-id') + 1];
  assert.match(claude.argv.at(-1), new RegExp(`^\\[orbit-seedling-child:${pickerLaunch}\\]\\nYou are child picker`));
  // Codex: no delegation, its credential denials, no review server.
  assert.ok(codex.argv.join(' ').includes(CODEX_CONTRACT.join(' ')) && codex.argv.includes('multi_agent'));
  assert.ok(codex.argv.some((a) => a.includes('/.ssh"="deny"')));
  assert.ok(!codex.argv.some((a) => a.startsWith('mcp_servers.socrates')));
  assert.match(codex.argv.at(-1), /^\[orbit-seedling-child:[0-9a-f-]{36}\]\nYou are child resume[\s\S]*sub-agents are off/);

  // The host bound each result to its attempt; nothing reached the parent's ideas folder.
  let s = fx.status(note);
  assert.match(s, new RegExp(`Child picker · Picker · claude · returned · tab term-1 · session ${pickerLaunch} \\(host-bound\\) · launch ${pickerLaunch} · result ${claudeResult}/result\\.md`));
  assert.match(s, new RegExp(`Child resume · Resume · codex · declined · tab term-2 · session unverified \\(no Codex notification\\) · launch ${uuid} · result ${codexResult}/result\\.md`));
  assert.match(s, /requested 2 · approved 2 · reserved 0 · started 2 · waiting 0 · unknown 0 · returned 1 · missing 0 · declined 1/);
  assert.match(s, /\(retired\)/);
  assert.equal(existsSync(pickerTab.dir), false, 'the pinned checkout goes once the last child exits');
  assert.match(readFileSync(join(claudeResult, 'result.md'), 'utf8'), /Status: complete/);
  assert.deepEqual(readdirSync(fx.ideas), ['alpha.md']);
  assert.equal(readFileSync(note, 'utf8'), parentNote);

  // A child cannot resume unverifiably, nor be acquired through the ordinary saved-note path.
  let x = fx.cli('resume', fx.main, note, 'resume');
  assert.equal(x.status, 3);
  assert.match(x.stderr, /policy of a Codex resume cannot be checked, and its session is unverified/);
  x = spawnExited(process.execPath, [join(OPS, 'brainstorm.mjs'), 'command', 'claude', '--topic', 'x', '--dir', fx.main, '--main', fx.main,
    '--wt', fx.wt, '--sha', 'abc', '--ideas', fx.ideas, '--note', join(claudeResult, 'result.md')], { env: fx.env, encoding: 'utf8' });
  assert.equal(x.status, 1);
  assert.doesNotMatch(fx.git('-C', fx.main, 'worktree', 'list', '--porcelain'), /chore\/mint-brainstorm/);

  // Renaming changes the display alias only: the same attempt, launch and result stay bound.
  x = fx.cli('rename', fx.main, note, 'picker', 'Row picker');
  assert.equal(x.status, 0, x.stderr);
  s = fx.status(note);
  assert.match(s, new RegExp(`Child picker · Row picker \\(approved as Picker\\) · claude · returned · tab term-1 · session ${pickerLaunch} \\(host-bound\\) · launch ${pickerLaunch} · result ${claudeResult}/result\\.md`));
  assert.equal(fx.launch(note).status, 0);
  assert.equal(fx.tabs().length, 2, 'a finished split replays without starting anything');
});

test('a crash on either side of the tab leaves an unknown attempt that is never reopened', { skip: noZsh }, async (t) => {
  const fx = fixture(t);
  const note = fx.parent('alpha');
  fx.approve(note);
  let r = await fx.crashed(note, { TAB_CRASH: 'after' });
  assert.equal(r.signal, 'SIGKILL', `the host died after creating the tab: ${r.stderr}`);
  assert.equal(fx.tabs().length, 1);
  let s = fx.status(note);
  assert.match(s, /Child picker · Picker · claude · unknown \(tab term-1 was created but its launch was not recorded; no live session carries its launch id\)/);
  assert.match(s, /Child resume · Resume · codex · reserved/);
  r = await fx.crashed(note, { TAB_CRASH: 'before' });
  assert.equal(r.signal, 'SIGKILL', `the host died before creating the tab: ${r.stderr}`);
  s = fx.status(note);
  assert.match(s, /Child resume · Resume · codex · unknown \(claimed, but no tab was recorded and no live session carries its launch id\)/);
  r = fx.launch(note);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fx.tabs().length, 1, 'an ambiguous attempt is never opened again');
  assert.match(r.stdout, /requested 2 · approved 2 · reserved 2 · started 1 · waiting 0 · unknown 2/);
  assert.match(r.stdout, /Project slots: 2 of brainstorm\.splitMaxChildren 4 held \(0 live, 2 uncertain, 0 reserved\)/);
  assert.equal(fx.cli('resume', fx.main, note, 'picker').status, 3);

  // Only a process carrying the exact launch marker reattaches; a matching topic or name does not.
  const launchOf = (child) => new RegExp(`Child ${child} .* launch (${uuid})`).exec(s)[1]; // safety-allow: regular-expression match, no child process
  writeFileSync(fx.env.PS_LINES, `claude -n brainstorm: split picker: Picker --resume ${launchOf('resume').replace(/.$/, '0')}\nclaude -- [orbit-seedling-child:${launchOf('picker')}]\n`);
  s = fx.status(note);
  assert.match(s, /Child picker · Picker · claude · opened \(reattached to its live session\) · live · tab term-1/);
  assert.match(s, /Child resume · Resume · codex · unknown/);
  assert.match(fx.cli('release', fx.main, note, 'picker').stderr, /picker is live/);
  assert.equal(fx.cli('release', fx.main, note, 'resume').status, 0);
  s = fx.status(note);
  assert.match(s, /released 1/);
  assert.match(s, /Project slots: 1 of brainstorm\.splitMaxChildren 4 held \(1 live, 0 uncertain, 0 reserved\)/);
  // The reattached tab's exit still binds to its original attempt.
  assert.equal(fx.runTab(fx.tabs()[0], { CLAUDE_RESULT: 'Status: partial' }).status, 0);
  assert.match(fx.status(note), /Child picker · Picker · claude · returned/);

  // Isolation that a link redirects holds a second parent's split; a failed Codex policy fails only that child.
  const beta = fx.parent('beta');
  fx.approve(beta);
  const children = join(fx.state, 'orbit', 'seedling-children');
  const [key] = readdirSync(children);
  renameSync(join(children, key), join(fx.base, 'moved'));
  symlinkSync(fx.ideas, join(children, key));
  r = fx.launch(beta);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Isolation unavailable: .* is a link or a file, not a private folder/);
  rmSync(join(children, key));
  renameSync(children, join(fx.base, 'children'));
  symlinkSync(fx.ideas, children);
  assert.match(fx.launch(beta).stderr, /Child results need a host folder outside every session write root/);
  assert.deepEqual(readdirSync(fx.ideas).sort(), ['alpha.md', 'beta.md']);
  assert.equal(fx.tabs().length, 1);
  rmSync(children);
  r = fx.launch(beta, { POLICY: 'bad' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fx.tabs().length, 2);
  assert.match(r.stdout, /Child resume · Resume · codex · failed \(not opened: Codex would run this session under sandbox_mode danger-full-access/);
  assert.match(r.stdout, /Child picker · Picker · claude · opened · no live session seen · tab term-2/);
});

// T-MXA6QETF1E7Z: a Codex child's temporary folder (seedlingTmp, under the fixture's own TMPDIR) goes whatever happens
// to its launch: refused before its tab, a tab opener that fails, or a tab whose agent exits.
test('split child refused launch leaves no temporary folder', { skip: noZsh }, (t) => {
  const fx = fixture(t, { cap: 8 });
  const tmp = join(fx.base, 'tmp');
  const leftovers = () => readdirSync(tmp).filter((n) => n.startsWith('orbit-seedling-'));
  const unknownServer = JSON.stringify([{ name: 'notes', enabled: true, transport: { type: 'stdio', command: 'notes-mcp' } }]);
  for (const [name, extra, refusal] of [
    ['policy', { POLICY: 'bad' }, /Child resume · Resume · codex · failed \(not opened: Codex would run this session under sandbox_mode danger-full-access/],
    ['servers', { MCP_LIST: unknownServer }, /Child resume · Resume · codex · failed \(not opened: Codex would start MCP servers this sandbox does not know \(notes\)/],
  ]) {
    const note = fx.parent(name);
    fx.approve(note);
    const r = fx.launch(note, extra);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, refusal);
    assert.deepEqual(leftovers(), [], `a launch refused by ${name} leaves no temporary folder`);
  }

  // The tab opener fails: the attempt is unknown (a tab may exist), and its folder goes.
  const unopened = fx.parent('unopened');
  fx.approve(unopened);
  const tabs = fx.tabs().length;
  let r = fx.launch(unopened, { TAB_FAIL: '1' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fx.tabs().length, tabs);
  assert.match(r.stdout, /Child resume · Resume · codex · unknown \(the tab opener failed after the claim; a tab may exist\)/);
  assert.deepEqual(leftovers(), [], 'a tab that never opened leaves no temporary folder');

  // A tab that opens removes its folder straight after the agent exits, before the exited host step, with `command rm`:
  // an rm function in the operator's interactive zsh does not stand in.
  const opened = fx.parent('opened');
  fx.approve(opened);
  r = fx.launch(opened);
  assert.equal(r.status, 0, r.stderr);
  const tab = fx.tabs().at(-1);
  assert.equal(tab.role, 'codex');
  assert.equal(leftovers().length, 1, 'the open tab keeps its folder while it runs');
  assert.match(tab.cmd, /; _seedling_agent_status=\$\?; command rm -rf -- '?\/[^;']+\/orbit-seedling-[^;']+'?; '?node'? '?\/[^;']+seedling_split_launch\.mjs'? '?exited'? /);
  assert.equal(fx.runTab({ ...tab, cmd: `rm() { :; }; ${tab.cmd}` }, { CODEX_RESULT: 'Status: complete' }).status, 0);
  assert.deepEqual(leftovers(), [], 'the tab removed its folder when Codex exited');
  assert.match(fx.status(opened), /Child resume · Resume · codex · returned/);
});
