// The Ops UI contract (docs/OPS-MENU.md, "Behaviour the tests pin").
//   1. shared fzf style: every Ops picker (ops, wt, the task picker and its agent choice, mint, brainstorm and
//      the WORKTREES view) runs fzf through ops_fzf in ops/fzf_style.sh, which alone sets layout, colours,
//      border, header, key-hint line and preview window, in the Ghostty theme. A project's own pickers (its
//      refresh command) source the same file from Orbit and are the project's to test.
//   2. live tab status: ops/tab_status.mjs keeps a claude or codex tab titled "<badge> <state> <label>" from the
//      agent's own session record, with no keypress.
//   3. the Ops menu: PULL in MAINTAIN and flashing while behind (pull row flashes), every action ending in a completion
//      toast that returns at once on success (completion toast) and a header line with the last result (result line), no input line and no key left over (no stray input), a
//      TERMINAL row and the activity log (terminal row), previews read only a cache built in the background
//      (preview reads cache), and one progress helper for PULL and CLEAN UP (the WORKTREES view's c key) (phase
//      progress). ops_view.sh and progress.sh are plain sh, so CI runs them; the zsh menu runs wherever zsh is,
//      some of it on a pseudo-terminal (python3 pty).
//   4. landing: a mint tab whose task never reached origin/<base> reads not landed instead of done, idle or
//      exited, until its PR merges (mint not landed); a Codex turn that ends on a question reads as waiting
//      (blocking questions); and Ops lists every task file on a branch or in a worktree but not on origin/<base>,
//      in MAINTAIN without a per-action number key, its pane and wt stranded (stranded tasks).
//      MERGE QUEUE and MEMORY themselves: ops-tooling.test.mjs.
// The fixture projects' base branch is staging and their backlog is docs/backlog. CI's Linux runner has no zsh
// (and no fzf or Ghostty), so the zsh pickers are pinned at source level always and run for real against a
// fixture wherever zsh exists; the watcher (node, with a fake osascript and a fake session source) runs everywhere.
import './helpers/no-chain-env.mjs';
import { pgrepFixture, markedProcess } from './helpers/pgrep-fixture.mjs';
import { localePs } from './helpers/locale-ps.mjs';
import { probe, publish, readPs, waitForExit } from './helpers/probe.mjs';
import { endGroups, endPids, ownedProcesses } from './helpers/owned-processes.mjs';
import './helpers/ansi-env.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { ptyRunFixture } from './helpers/pty-run.mjs';
import { exited, spawnExited } from './helpers/child-status.mjs';
import { appendFileSync, chmodSync, closeSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { agentStatus, claudeStatus, codexStatus, endsOnQuestion, findAgent, findCodexRollout, finalState, GLYPH, landingNote, rolloutMeta, seedlingLandingTitle, titleFor } from '../ops/tab_status.mjs';
import { landingPaths } from '../ops/seedling_land.mjs';
import { branchState, mintLanding, renderText, scanStranded, taskMeta } from '../ops/stranded_tasks.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { fixtureChainRun, FIXTURE_RUN, LIVE_RUN_SENTINEL } from './helpers/ops-chain-run.mjs';
import { installedFixture } from './helpers/installed-fixture.mjs';
import { waitForWatcherReady } from './helpers/watcher-ready.mjs';
import { onTty, plain, PTY } from './helpers/ops-menu-pty.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';

// The fixture projects' facts, for the views and scans run in this process (the shell exports them for its own).
process.env.ORBIT_BASE = 'staging';
process.env.ORBIT_BACKLOG_DIR = 'docs/backlog';
/** A child's environment: hermeticEnv, the same fixture facts, then extra (a fixture that adopts a project uses withoutOrbitEnv). */
const childEnv = (extra = {}) => hermeticEnv({ ORBIT_BASE: 'staging', ORBIT_BACKLOG_DIR: 'docs/backlog', ...extra });

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const OPS = join(ROOT, 'ops');
const STYLE_FILE = join(OPS, 'fzf_style.sh');
const AGENTS = join(OPS, 'agents.zsh');
const MENU_FILE = join(OPS, 'ops_menu.zsh');
const VIEW = join(OPS, 'ops_view.sh');
const PROGRESS = join(OPS, 'progress.sh');
const read = (f) => readFileSync(f, 'utf8');
const onPath = (bin) => spawnSync('sh', ['-c', `command -v ${bin}`]).status === 0;
const NO_ZSH = onPath('zsh') ? false : 'zsh is not installed here (the CI runner); the source-level tests pin this contract';
const NO_FZF = onPath('fzf') ? false : 'fzf is not installed here (the CI runner)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The shared style, as the shell sees it: OPS_FZF_STYLE, and ops_fzf's argv for a given call.
function styleArgv(call = '') {
  const shim = 'fzf() { printf "%s\\0" "$@"; }';
  const r = spawnExited('bash', ['-c', `source ${JSON.stringify(STYLE_FILE)}; ${shim}; ${call || 'printf "%s\\0" "${OPS_FZF_STYLE[@]}"'}`], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.split('\0').slice(0, -1);
}
const STYLE = styleArgv();
const flag = (a) => a.match(/^--[a-z-]+/)?.[0];

// Flags only the shared style may set. A picker passing one of these after -- restyles itself.
const STYLE_FLAGS = /^--(ansi|layout|reverse|height|min-height|border|border-label|border-label-pos|color|gutter|pointer|marker|info|no-info|info-command|highlight-line|style|margin|padding|prompt|header|header-first|header-border|header-label|header-lines|header-lines-border|footer|footer-border|footer-label|preview|preview-window|preview-border|preview-label|list-border|list-label|input-border|input-label|separator|no-separator|scrollbar|no-scrollbar|gap|gap-line|no-input|multi|tmux)(=|$)/;

// Every fzf call a picker makes must carry the shared style once: the style's own flags, in order,
// then no second copy of any flag the style owns.
function assertStyled(argv, who) {
  assert.deepEqual(argv.slice(0, STYLE.length), STYLE, `${who}: fzf starts with the shared style`);
  const counts = new Map();
  for (const a of argv) if (STYLE_FLAGS.test(a)) counts.set(flag(a), (counts.get(flag(a)) ?? 0) + 1);
  for (const [f, n] of counts) assert.equal(n, 1, `${who}: ${f} is set ${n} times; only ops_fzf sets it`);
  assert.ok(argv.some((a) => a.startsWith('--footer=')), `${who}: the key-hint line is the shared footer`);
}

// Every `ops_fzf ...` command in a shell source (joined across backslash continuations).
function opsCalls(src) {
  const lines = src.split('\n');
  const calls = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/(^|[\s|(])ops_fzf\s/.test(lines[i]) || /^\s*#/.test(lines[i]) || /^ops_fzf\(\)/.test(lines[i])) continue;
    let text = lines[i].slice(lines[i].indexOf('ops_fzf'));
    while (/\\\s*$/.test(lines[i]) && i + 1 < lines.length) text = `${text.replace(/\\\s*$/, ' ')}${lines[++i]}`;
    calls.push(text);
  }
  return calls;
}

// ── 1. The shared fzf style (source level, always runs) ──

const PICKER_SOURCES = readdirSync(OPS).filter((f) => /\.(zsh|sh)$/.test(f) && f !== 'fzf_style.sh').map((f) => join(OPS, f));

// callsFzf(line): the line runs fzf itself. Comments, single-quoted text and double-quoted text
// that runs nothing (messages that mention fzf) are dropped; "$(... | fzf ...)" is kept.
function callsFzf(line) {
  const code = line.replace(/(^|\s)#.*$/, '').replace(/"(?:[^"\\$`]|\\.|\$(?!\())*"/g, '').replace(/'[^']*'/g, '');
  return /\bfzf\b/.test(code.replace(/ops_fzf|fzf_style|command -v fzf|FZF_[A-Z_]+/g, ''));
}

test('shared fzf style: no Ops picker runs fzf except through ops_fzf', () => {
  for (const line of ['x | fzf --ansi', 'sel="$(x | fzf --ansi)"', 'sel=$(x |', '  fzf --multi) || exit 0']) {
    assert.equal(callsFzf(line), !line.startsWith('sel=$(x |'), `the scan judges: ${line}`);
  }
  for (const line of ['echo "refresh: fzf is not installed" >&2', 'command -v fzf >/dev/null', 'ops_fzf --title "$x" --', '# fzf here']) {
    assert.equal(callsFzf(line), false, `the scan ignores: ${line}`);
  }
  for (const file of PICKER_SOURCES) {
    read(file).split('\n').forEach((line, n) => {
      assert.ok(!callsFzf(line), `${file.slice(ROOT.length + 1)}:${n + 1} calls fzf itself: ${line.trim()}`);
    });
  }
});

const ZSH_SOURCES = readdirSync(OPS).filter((f) => f.endsWith('.zsh')).map((f) => join(OPS, f));

test('shared fzf style: every picker goes through ops_fzf, and none sets a style flag itself', () => {
  const calls = ZSH_SOURCES.flatMap((f) => opsCalls(read(f)));
  // ops menu, wt, task picker, its agent choice, mint, brainstorm's topic and model, WORKTREES
  for (const t of ['--title Ops', '--title worktrees', '--title backlog', "--title 'who works on it'",
    "--title 'mint a backlog task'", "--title 'brainstorm an idea'", "--title 'who thinks it through'", "--title 'worktrees: map and clean up'"]) {
    assert.ok(calls.some((c) => c.includes(t)), `a picker calls ops_fzf ${t}`);
  }
  for (const call of calls) {
    // ops_fzf itself refuses any style option it does not know (pinned below), so only the
    // behaviour flags after -- need checking here.
    const sep = call.indexOf(' -- ');
    assert.ok(sep > 0, `ops_fzf call separates style options from behaviour flags with --: ${call.slice(0, 80)}`);
    for (const word of call.slice(sep + 4).split(/\s+/)) {
      assert.doesNotMatch(word.replace(/^["']/, ''), STYLE_FLAGS, `a picker sets ${word} itself: ${call.slice(0, 80)}`);
    }
  }
});

test('shared fzf style: every picker call site names only the modes and sizes the style defines', () => {
  const calls = ZSH_SOURCES.flatMap((f) => opsCalls(read(f)));
  for (const c of calls) {
    const mode = c.match(/--mode[= ](\S+)/)?.[1];
    if (mode) assert.ok(['pick', 'multi', 'view', 'menu', 'input'].includes(mode), mode);
    const size = c.match(/--size[= ](\S+)/)?.[1];
    if (size) assert.ok(['wide', 'half', 'narrow', 'tip'].includes(size), size);
  }
});

// TokyoNight Night, the Ghostty config's theme (its split-divider-color is #3b4261).
const TOKYONIGHT_NIGHT = new Set(['#1a1b26', '#16161e', '#292e42', '#283457', '#3b4261', '#414868', '#545c7e', '#565f89',
  '#737aa2', '#a9b1d6', '#c0caf5', '#7aa2f7', '#7dcfff', '#2ac3de', '#bb9af7', '#9d7cd8', '#ff9e64', '#e0af68',
  '#9ece6a', '#73daca', '#1abc9c', '#f7768e', '#ff007c', '#db4b4b']);

test('shared fzf style is tuned to the Ghostty theme: TokyoNight Night colours over the pane tint', () => {
  const color = STYLE.find((a) => a.startsWith('--color='));
  assert.ok(color, 'the shared style sets the colours');
  const spec = Object.fromEntries(color.slice('--color='.length).split(',').map((kv) => kv.split(/:(.*)/s).slice(0, 2)));
  for (const [k, v] of Object.entries(spec)) {
    const hex = v.split(':')[0];
    assert.ok(hex === '-1' || TOKYONIGHT_NIGHT.has(hex), `${k}:${v} is a TokyoNight Night colour`);
  }
  assert.equal(spec.bg, '-1', 'the list keeps the pane background, so each role tint shows');
  assert.equal(spec.border, '#3b4261', 'borders match the Ghostty split divider');
  for (const f of ['--layout=reverse', '--height=100%', '--border=rounded']) assert.ok(STYLE.includes(f), `${f} is shared`);
});

test('shared fzf style: ops_fzf builds the header, key-hint line and preview pane from its options', () => {
  const argv = styleArgv(`ops_fzf --title T --prompt p --header=H --keys 'enter open, esc cancel' --preview 'echo {}' --size wide -- --no-sort`);
  assertStyled(argv, 'ops_fzf');
  assert.deepEqual(argv.slice(STYLE.length), ['--prompt=p › ', '--border-label= T ', '--header=H',
    '--footer=↑↓ move · type to filter · enter open · esc cancel', `--bind=click-footer:transform:sh '${join(OPS, 'fzf_click.sh')}'`,
    '--preview=echo {}', '--preview-window=right,62%,wrap,border-left,<40(down,50%,wrap,border-top)', '--no-sort']);
  const multi = styleArgv(`ops_fzf --mode multi --keys 'enter go' -- --x`);
  assert.ok(multi.includes('--multi') && multi.includes('--bind=ctrl-a:select-all'));
  assert.ok(multi.includes('--footer=↑↓ move · type to filter · tab mark · ctrl-a mark all · enter go'));
  assert.ok(styleArgv(`ops_fzf --mode view --preview x --size tip -- --x`).includes('--preview-window=bottom,7,wrap,border-top'));
  assert.ok(styleArgv(`ops_fzf --mode view --preview x --size wide --wrap no -- --x`)
    .includes('--preview-window=right,62%,nowrap,border-left,<40(down,50%,nowrap,border-top)'), '--wrap no: the preview wraps itself');
  assert.equal(spawnExited('bash', ['-c', `source ${JSON.stringify(STYLE_FILE)}; fzf() { :; }; ops_fzf --preview x --wrap maybe -- x`]).status, 2, 'an unknown wrap is refused');
  const menu = styleArgv(`ops_fzf --mode menu --keys 'enter run,1-8 pick' -- --x`);
  assert.ok(menu.includes('--no-input') && menu.includes('--footer=↑↓ move · enter run · 1-8 pick'), 'menu: no input line');
  const input = styleArgv(`ops_fzf --mode input --keys 'enter mint' -- --x`);
  assert.ok(input.includes('--bind=enter:print-query') && input.includes('--footer=enter mint'));
  const bad = spawnExited('bash', ['-c', `source ${JSON.stringify(STYLE_FILE)}; fzf() { :; }; ops_fzf --color=red -- x`], { encoding: 'utf8' });
  assert.equal(bad.status, 2, 'a style flag before -- is refused, not passed to fzf');
  const old = spawnExited('bash', ['-c', `source ${JSON.stringify(STYLE_FILE)}; fzf() { [ "$1" = --version ] && echo '0.60.0 (brew)' || return 2; }; ops_fzf -- x`], { encoding: 'utf8' });
  assert.equal(old.status, 2);
  assert.match(old.stderr, /fzf 0\.60\.0 failed; the Ops pickers need fzf 0\.73 or later/, 'an fzf too old for the style says so');
});

// A project's bash picker sources the style under set -euo pipefail, and macOS's /bin/bash is 3.2, which calls an
// empty array expanded under set -u unbound (BF-MVSRDMHZEF4E). CI's bash 5 accepts it; tests/static-safety.test.mjs
// holds the form there.
test('ops_fzf runs under set -u on /bin/bash with no help key', { skip: existsSync('/bin/bash') ? false : 'no /bin/bash here' }, () => {
  const strict = (call) => {
    const r = spawnExited('/bin/bash', ['-c', `set -euo pipefail\nsource "$STYLE_FILE"\nfzf() { printf '%s\\0' "$@"; }\n${call}`],
      { encoding: 'utf8', env: childEnv({ STYLE_FILE, PATH: `${dirname(process.execPath)}:${process.env.PATH}` }) }); // path-allow: git, zsh, fzf and python3 drive the scratch Ops terminal and watcher fixtures
    assert.equal(r.status, 0, `${call}: ${r.stderr}`);
    return r.stdout.split('\0').slice(0, -1);
  };
  for (const mode of ['input', 'multi']) {
    const argv = strict(`ops_fzf --mode ${mode} --keys 'enter confirm,esc cancel' -- x`);
    assert.deepEqual(argv.slice(0, STYLE.length), STYLE, `${mode}: the style arguments come first`);
    assert.equal(argv.at(-1), 'x', `${mode}: the behaviour flags come last, with nothing after them`);
    assert.ok(!argv.includes(''), `${mode}: no empty argument`);
    assert.ok(!argv.some((a) => a.startsWith('--bind=resize:')), `${mode}: no help binding without a ? key`);
    const help = strict(`ops_fzf --mode ${mode} --keys 'enter confirm,? help' -- x`);
    assert.match(help.at(-1), /^--bind=resize:\+transform-footer:node "\$OPS_HELP_VIEW" footer /, `${mode}: a ? key still binds the resize help`);
  }
});

test('shared fzf style: the installed fzf accepts every mode and pane size', { skip: NO_FZF }, () => {
  for (const mode of ['pick', 'multi', 'view', 'menu', 'input']) {
    for (const size of ['wide', 'half', 'narrow', 'tip']) {
      const argv = styleArgv(`ops_fzf --title t --prompt p --header h --keys 'a b' --preview 'echo' --mode ${mode} --size ${size} -- --ghost=g`);
      const r = spawnExited('fzf', [...argv, '--filter', 'x'], { input: 'x\n', encoding: 'utf8', env: childEnv({ FZF_DEFAULT_OPTS: '' }) });
      assert.equal(r.status, 0, `fzf rejects ${mode}/${size}: ${r.stderr}`);
    }
  }
});

// ── 2. The shared fzf style, run: fake fzf binaries record every picker's argv ──

function fakeBin(dir, name, body) {
  const p = join(dir, name);
  writeFileSync(p, `#!${process.execPath}\n${body}\n`);
  chmodSync(p, 0o755);
}
const LOGGER = (tool, code) => `const fs = require('fs');\nfs.appendFileSync(process.env.OPS_LOG, JSON.stringify({ tool: '${tool}', argv: process.argv.slice(2) }) + '\\n');\nprocess.exit(${code});`;
const logged = (log, tool) => (existsSync(log) ? read(log).trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []).filter((c) => c.tool === tool);
const agentsCalls = (fx) => fx.calls('claude').filter((c) => c.argv[0] === 'agents');   // the real _bg_sessions ran

// A main checkout for the zsh pickers: stub backlog CLI, fake fzf/claude/osascript that log argv, and the live-agent
// probes stubbed through OPS_TEST_STUBS, which holds across ops re-sourcing agents.zsh (BF-MVHDYJN6V8F4).
// Each run's zsh leads its own session and process group (detached: setsid, no controlling terminal, as on CI).
// A background job it starts (the menu's cache builder and watches, a delayed action) can outlive the zsh,
// reparented to init where _ops_cache_stop's tree walk no longer finds it, and keep writing here; the teardown
// (tests/helpers/owned-processes.mjs) ends each run's whole group before it removes the folder, or rmSync raced it
// (ENOTEMPTY on macOS). A test that spawns zsh itself with fx.env, outside run, hands its pid to fx.track for the same end.
function zshFixture(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-ui-')));
  const track = ownedProcesses(t, base);
  const home = join(base, 'home'), main = join(base, 'main'), bin = join(base, 'bin');
  for (const d of [home, bin, join(main, 'scripts')]) mkdirSync(d, { recursive: true });
  const list = JSON.stringify({ ok: true, data: [{ id: 'T-7K3M9P2Q4R5W', title: 'Fixture task', points: 1, status: 'TODO', owner: 'agent', stream: 'implement' }] });
  writeFileSync(join(main, 'scripts', 'backlog.sh'), `#!/bin/sh\ncat <<'JSON'\n${list}\nJSON\n`);
  chmodSync(join(main, 'scripts', 'backlog.sh'), 0o755);
  const env = {
    PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, HOME: home, TMPDIR: join(base, 'tmp'), // path-allow: git, zsh, fzf and python3 drive the scratch Ops terminal and watcher fixtures
    ORBIT_MAIN: main, ORBIT_WT: join(base, 'wt'), TERM_PROGRAM: '', OPS_LOG: join(base, 'calls.jsonl'),
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), OPS_PROGRESS_TTY: '/dev/null',
    OPS_PROCS: join(base, 'processes.json'), OPS_ACTIVITY_LOG: join(base, 'activity.log'), OPS_MEMORY_DIR: join(base, 'memory'),   // never the real memory folder
    OPS_TEST_STUBS: join(base, 'stubs.zsh'),
  };
  mkdirSync(env.TMPDIR);
  // the live-agent probes, stubbed: agents.zsh sources this file last, so ops's re-source of it keeps them
  writeFileSync(env.OPS_TEST_STUBS, ['_agent_roots() { return 0; }', '_bg_sessions() { return 0; }', '_agent_holds() { return 0; }', '_agent_jobs() { return 0; }', '_wt_signal() { return 1; }', '_ops_merged_refresh() { return 0; }', ''].join('\n'));
  writeFileSync(env.OPS_PROCS, '[]');
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Ops Test\n\temail = ops@example.invalid\n');
  const git = (...a) => assert.equal(spawnExited('git', a, { env, encoding: 'utf8' }).status, 0, `git ${a.join(' ')}`);
  git('init', '-q', '-b', 'staging', main); hermeticGit(main);
  adoptFixture(main, { extra: { paths: { worktrees: join(base, 'wt') } } });
  git('-C', main, 'commit', '-q', '--allow-empty', '-m', 'fixture');
  git('-C', main, 'remote', 'add', 'origin', main);
  git('-C', main, 'fetch', '-q', 'origin');
  fakeBin(bin, 'fzf', LOGGER('fzf', 130));
  fakeBin(bin, 'claude', LOGGER('claude', 0));   // never the operator's claude: a call the stubs should have caught is logged
  fakeBin(bin, 'gh', "process.stdout.write('[]');");   // never the network: MERGE QUEUE's watch reads the queue while the menu is open
  const run = (body, extra = {}) => {
    const r = spawnExited('zsh', ['-f', '-c', [
      `source ${JSON.stringify(AGENTS)}`, body].join('\n')], { cwd: main, encoding: 'utf8', timeout: 60_000, env: { ...env, ...extra }, detached: true });
    track(r.pid);
    return r;
  };
  return { base, main, bin, env, run, track, calls: (tool) => logged(env.OPS_LOG, tool) };
}

// BF-MVHBIAXJUL0X: a run's background job outlives its zsh (reparented to init), still writing into the fixture
// folder; the teardown's rmSync then failed the test with ENOTEMPTY on macOS. The teardown ends it first.
test('zshFixture teardown: a writer a run left running in the fixture folder is ended, then the folder is removed', { skip: NO_ZSH }, async (t) => {
  let fx, pid;
  await t.test('a run leaves a writer behind', (st) => {
    fx = zshFixture(st);
    const r = fx.run([
      '( while (( SECONDS < 30 )); do : > "$TMPDIR/writer.$RANDOM$RANDOM"; done ) >/dev/null 2>&1 </dev/null &!',
      'print -r -- $!',
    ].join('\n'));
    assert.equal(r.status, 0, r.stderr);
    pid = Number(r.stdout.trim());
    assert.ok(pid > 0, `the writer's pid: ${r.stdout}`);
    const written = () => readdirSync(fx.env.TMPDIR).filter((f) => f.startsWith('writer.')).length;
    for (const until = Date.now() + 5000; written() === 0 && Date.now() < until;) spawnSync('sleep', ['0.05']);
    assert.ok(written() > 0, 'the writer is writing when the run returns');
  });
  assert.equal(existsSync(fx.base), false, 'the teardown removed the fixture folder');
  const alive = () => { try { process.kill(pid, 0); return true; } catch { return false; } };
  for (const until = Date.now() + 5000; alive() && Date.now() < until;) spawnSync('sleep', ['0.05']);   // init reaps it
  assert.equal(alive(), false, 'the teardown ended the writer rather than outlasting it');
});

test('zshFixture teardown: a run whose group is already gone (the usual case) is skipped, and the folder still goes', { skip: NO_ZSH }, async (t) => {
  let fx;
  await t.test('a run that leaves nothing behind', (st) => {
    fx = zshFixture(st);
    const r = fx.run('print -r -- done');
    assert.equal(r.status, 0, r.stderr);
    assert.throws(() => process.kill(-r.pid, 0), { code: 'ESRCH' }, 'its group ended with the zsh');
  });
  assert.equal(existsSync(fx.base), false, 'ESRCH from a finished group did not stop the removal');
  const gone = spawnSync('true', { detached: true }).pid;
  await assert.doesNotReject(endGroups([gone]), 'a group already reaped is not an error');
});

// BF-MVHDYJIS5B1X: a test that spawns zsh itself, outside run (R1's setsid run, the stranded-count test on
// landingFixture), registers its pid with fx.track, so the teardown ends that group too before the removal.
for (const [name, fixture] of [['zshFixture', (t) => zshFixture(t)], ['landingFixture', (t) => landingFixture(t)]]) {
  test(`${name} teardown: a writer a zsh spawned outside run left in the fixture folder is ended once tracked`, { skip: NO_ZSH }, async (t) => {
    let fx, pid, writes;
    await t.test('a zsh of the test leaves a writer behind', (st) => {
      fx = fixture(st);
      writes = join(fx.base, 'writes');
      mkdirSync(writes);
      const r = spawnExited('zsh', ['-f', '-c', [
        '( while (( SECONDS < 30 )); do : > "$WRITES/writer.$RANDOM$RANDOM"; done ) >/dev/null 2>&1 </dev/null &!',
        'print -r -- $!',
      ].join('\n')], { cwd: fx.main, encoding: 'utf8', timeout: 60_000, env: { ...fx.env, WRITES: writes }, detached: true });
      fx.track(r.pid);
      assert.equal(r.status, 0, r.stderr);
      pid = Number(r.stdout.trim());
      assert.ok(pid > 0, `the writer's pid: ${r.stdout}`);
      const written = () => readdirSync(writes).filter((f) => f.startsWith('writer.')).length;
      for (const until = Date.now() + 5000; written() === 0 && Date.now() < until;) spawnSync('sleep', ['0.05']);
      assert.ok(written() > 0, 'the writer is writing when the zsh returns');
    });
    assert.equal(existsSync(fx.base), false, 'the teardown removed the fixture folder');
    const alive = () => { try { process.kill(pid, 0); return true; } catch { return false; } };
    for (const until = Date.now() + 5000; alive() && Date.now() < until;) spawnSync('sleep', ['0.05']);   // init reaps it
    assert.equal(alive(), false, 'the teardown ended the writer rather than outlasting it');
  });

  test(`${name} teardown: a tracked pid whose group is already gone does not fail the teardown`, { skip: NO_ZSH }, async (t) => {
    let fx;
    await t.test('a test tracks a finished group', (st) => {
      fx = fixture(st);
      const r = spawnExited('zsh', ['-f', '-c', 'print -r -- done'], { env: fx.env, encoding: 'utf8', detached: true });
      assert.equal(r.status, 0, r.stderr);
      fx.track(r.pid);
      fx.track(undefined);   // a spawn that never started has no pid
      assert.throws(() => process.kill(-r.pid, 0), { code: 'ESRCH' }, 'its group ended with the zsh');
    });
    assert.equal(existsSync(fx.base), false, 'the teardown still removed the fixture folder');
  });
}

// BF-MVHJ9V8FTU6P: macOS answered EPERM to the teardown's kill of a group being reaped (run 39536084521, two
// tests on test-macos); the teardown threw it as the test's failure.
test('zshFixture teardown: EPERM from a group being reaped waits like a live group, and other errors still fail', async () => {
  const error = (code) => Object.assign(new Error(code), { code });
  const answers = ['EPERM', 'EPERM', 'EPERM', 'ESRCH'];
  const calls = [];
  const reaping = (pid, sig) => { calls.push(sig); const code = answers.shift(); if (code) throw error(code); };
  await assert.doesNotReject(endGroups([4242], reaping), 'EPERM while the group is reaped is not a failure');
  assert.deepEqual(calls, ['SIGKILL', 0, 0, 0], 'it kills once, then polls until ESRCH');
  const stuck = () => { throw error('EPERM'); };
  const started = Date.now();
  await assert.doesNotReject(endGroups([4242], stuck), 'a group that stays EPERM ends at the deadline');
  assert.ok(Date.now() - started >= 1900, 'it waited out the deadline rather than giving up at once');
  await assert.rejects(endGroups([4242], () => { throw error('EINVAL'); }), { code: 'EINVAL' }, 'any other error fails');
});

test('shared fzf style: every zsh picker (ops, wt, task, agent choice, mint, brainstorm, WORKTREES) runs fzf with the shared style only', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t);
  const pickers = {
    ops: 'ops',
    wt: '_wt_pick',
    backlog: '_task_select',
    'agent choice': `_task_select() { printf '%s\\t%s\\n' T-7K3M9P2Q4R5W 'Fixture task'; }; _task_pick`,
    mint: '_wt_mint',
    brainstorm: '_wt_brainstorm',
    worktrees: '_wt_view',
  };
  const first = {};
  for (const [who, body] of Object.entries(pickers)) {
    const before = fx.calls('fzf').length;
    const r = fx.run(body, { OPS_ASSUME_TTY: '1' });   // WORKTREES prints instead of opening fzf without a terminal
    assert.equal(r.status, 0, `${who}: ${r.stderr}${r.stdout}`);
    const calls = fx.calls('fzf').slice(before);
    assert.equal(calls.length, 1, `${who} opened one fzf`);
    assertStyled(calls[0].argv, who);
    first[who] = calls[0];
  }
  assert.ok(first.mint.argv.includes('--bind=enter:print-query'), 'mint asks for the name in the shared input box');
  assert.ok(first.brainstorm.argv.includes('--bind=enter:print-query'), 'brainstorm asks for the topic in the shared input box');
  assert.ok(first.worktrees.argv.includes('--no-input') && first.worktrees.argv.includes('--border-label= worktrees: map and clean up '), 'WORKTREES is a view');
  assert.deepEqual(agentsCalls(fx), [], 'ops kept the stubs: no real claude agents --json ran');
});

test('MINT description: the prompt and docs advertise ctrl-v, then ctrl-j beside alt-enter (BF-MV9K6KI91DJR)', { skip: NO_ZSH }, t => {
  const fx = zshFixture(t);
  const r = fx.run('_ops_vared() { print -r -- "$3"; REPLY=""; }; _wt_mint_desc Fixture', { EDITOR: '', VISUAL: '' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(plain(r.stdout), /alt-enter or ctrl-v, then ctrl-j starts a new line/);
  const docs = read(join(ROOT, 'docs/OPS-MENU.md')).split('**The MINT description.**')[1].split('**The MINT design map.**')[0];
  assert.match(docs.replace(/\s+/g, ' '), /alt-enter or ctrl-v, then ctrl-j starts a new line/);
});

// ── 3. Live tab status ──

const LABEL = 'T-7K3M9P2Q4R5W fixture';

test('live tab status: a title is the badge, then the state glyph, then the task label', () => {
  assert.equal(titleFor({ badge: '🟠', label: LABEL, state: 'working' }), `🟠 ⏳ ${LABEL}`);
  assert.equal(titleFor({ badge: '🟣', label: LABEL, state: 'waiting' }), `🟣 🔴 ✋ ${LABEL}`);
  assert.equal(titleFor({ badge: '🟠', label: LABEL, state: null }), `🟠 ${LABEL}`, 'no state yet: badge and label only');
  assert.equal(titleFor({ role: 'claude', badge: '🟠', label: LABEL, state: 'waiting' }), '🟠 Claude 🔴 ✋');
  assert.deepEqual(Object.keys(GLYPH), ['working', 'waiting', 'done', 'idle', 'interrupted', 'exited', 'failed', 'notlanded']);
  assert.equal(titleFor({ badge: '🟠', label: LABEL, state: 'notlanded', note: 'not landed' }), `🟠 📤 not landed ${LABEL}`, 'a note sits between glyph and label');
  assert.equal(finalState(0), 'done');
  assert.equal(finalState(130), 'done', 'quitting with Ctrl-C is not a failure');
  assert.equal(finalState(1), 'failed');
});

test("live tab status: Claude's session registry maps busy, waiting and idle", () => {
  assert.equal(claudeStatus('{"pid":1,"status":"busy"}'), 'working');
  assert.equal(claudeStatus('{"pid":1,"status":"waiting","waitingFor":"permission"}'), 'waiting');
  assert.equal(claudeStatus('{"pid":1,"status":"idle"}'), 'idle');
  assert.equal(claudeStatus('{"pid":1}'), null);
  assert.equal(claudeStatus('not json'), null);
});

const ev = (type, payload = {}) => JSON.stringify({ type, payload });
const META = (cwd) => ev('session_meta', { id: 'thread-1', cwd, originator: 'codex-tui' });
const started = ev('event_msg', { type: 'task_started', turn_id: 't1' });
const complete = ev('event_msg', { type: 'task_complete', turn_id: 't1' });
const ask = ev('response_item', { type: 'function_call', name: 'request_user_input', call_id: 'c1' });
const answer = ev('response_item', { type: 'function_call_output', call_id: 'c1' });

test('live tab status: a Codex rollout maps turn start, question and completion', () => {
  const whole = (...l) => codexStatus(l.join('\n'), { whole: true });
  assert.equal(whole(META('/w')), null, 'no turn yet');
  assert.equal(whole(META('/w'), started), 'working');
  assert.equal(whole(META('/w'), started, ask), 'waiting', 'an unanswered request_user_input waits on you');
  assert.equal(whole(META('/w'), started, ask, answer), 'working');
  assert.equal(whole(META('/w'), started, complete), 'done');
  assert.equal(whole(META('/w'), started, ev('event_msg', { type: 'turn_aborted', reason: 'interrupted' })), 'done');
  assert.equal(codexStatus(`{"cut":\n${ev('event_msg', { type: 'item_completed' })}`, { whole: false }), 'working', 'a long turn pushed task_started out of the tail');
});

test("live tab status: the agent is found among the shell's descendants", () => {
  const ps = ['  10     1 -zsh', '  20    10 node', '  30    10 /opt/homebrew/bin/claude', '  40    30 claude', '  50    10 sh', '  60    50 codex'].join('\n');
  assert.equal(findAgent(ps, 10, 'claude'), 30);
  assert.equal(findAgent(ps, 10, 'codex'), 60, 'through a wrapper process');
  assert.equal(findAgent(ps, 99, 'claude'), null);
});

// BF-MVTBA7Z52YA5: under a UTF-8 locale ps prints U+2028 in a process name as itself, and the row regex's `.`
// stops at it. treeUnder runs findAgent(processTree()) for claude and codex under shell 10, in a UTF-8 caller.
function treeUnder(t, rows) {
  const PATH = localePs(t, { args: ['-axo', 'pid=,ppid=,comm='], ...rows });
  const js = `import { findAgent, processTree } from ${JSON.stringify(new URL('../ops/tab_status.mjs', import.meta.url).href)};
    const tree = processTree(); process.stdout.write(JSON.stringify(['claude', 'codex'].map((tool) => findAgent(tree, 10, tool))));`;
  const r = spawnExited(process.execPath, ['--input-type=module', '-e', js], { encoding: 'utf8', env: childEnv({ PATH, LC_ALL: 'C.UTF-8' }) });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

test('live tab status: a Unicode line separator in a process name does not hide the agent', (t) => {
  // claude's own path holds it, and so does the wrapper between the shell and codex
  const rows = (name) => ['   10     1 -zsh', `   20    10 /opt/${name}/claude`, `   30    10 /opt/${name}/zsh`, '   40    30 codex', ''].join('\n');
  assert.deepEqual(treeUnder(t, { utf8: rows('\u2028'), c: rows('M-bM^@M-(') }), [20, 40]);
});

test('live tab status: non-ASCII and control names keep their agent; a ps that fails or prints no rows finds none', (t) => {
  const rows = (name) => [`   20    10 /opt/${name}/claude`, `   30    10 /opt/${name}/zsh`, '   40    30 codex', ''].join('\n');
  assert.deepEqual(treeUnder(t, { utf8: rows('é'), c: rows('M-CM-)') }), [20, 40]);
  assert.deepEqual(treeUnder(t, { utf8: rows('a\\011b'), c: rows('a\\011b') }), [20, 40], 'a tab reads \\011 in both locales');
  assert.deepEqual(treeUnder(t, { error: true }), [null, null]);
  const unreadable = 'ps: no rows\n20\n30 10\nx 10 claude\n';
  assert.deepEqual(treeUnder(t, { utf8: unreadable, c: unreadable }), [null, null], 'no row is read as a process');
});

const SUB_META = (cwd) => ev('session_meta', { id: 'thread-2', cwd, source: { subagent: { thread_spawn: { parent_thread_id: 'thread-1' } } } });
const today = (root) => {
  const now = new Date();
  const day = join(root, String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0'));
  mkdirSync(day, { recursive: true });
  return day;
};

test('live tab status: the Codex rollout is the root thread in this worktree, never a sub-agent', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'ops-ui-codex-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const day = today(root);
  const since = Date.now() - 5000;
  writeFileSync(join(day, 'rollout-a.jsonl'), `${META('/elsewhere')}\n${started}\n`);
  writeFileSync(join(day, 'rollout-b.jsonl'), `${META('/w')}\n${started}\n`);
  await sleep(20);
  // the session's sub-agent: same cwd, written later, its own turn already complete
  writeFileSync(join(day, 'rollout-c.jsonl'), `${SUB_META('/w')}\n${started}\n${complete}\n`);
  assert.equal(rolloutMeta(SUB_META('/w')).subagent, true);
  assert.equal(rolloutMeta(META('/w')).subagent, false);
  assert.equal(findCodexRollout({ root, cwd: '/w', since }), join(day, 'rollout-b.jsonl'));
  assert.equal(agentStatus({ tool: 'codex', cwd: '/w', since, sources: { codex: root }, cwdOf: new Map() }), 'working', 'not the finished sub-agent');
  assert.equal(findCodexRollout({ root, cwd: '/w', since: Date.now() + 60_000 }), null, 'a rollout older than the launch is not this session');
  // files the process holds open decide, even an older one (a resumed session)
  const old = join(root, 'rollout-resumed.jsonl');
  writeFileSync(old, `${META('/w')}\n${started}\n${complete}\n`);
  assert.equal(findCodexRollout({ root, cwd: '/w', since: Date.now() + 60_000, open: [old, join(day, 'rollout-c.jsonl')] }), old);
  // a rollout whose session_meta is not written yet is looked at again next poll, not ignored for good
  const cwdOf = new Map();
  const late = join(day, 'rollout-d.jsonl');
  writeFileSync(late, '');
  assert.equal(findCodexRollout({ root, cwd: '/late', since, cwdOf }), null);
  appendFileSync(late, `${META('/late')}\n${started}\n`);
  assert.equal(findCodexRollout({ root, cwd: '/late', since, cwdOf }), late);
});

// The watcher, end to end: a fake osascript records titles, a sleeping process stands in for the agent.
// An initial title delay longer than the former three-second first-title budget. Readiness must follow its completion
// (the trace order proves it) and nothing races its end, so its length bounds nothing.
const INITIAL_TITLE_DELAY = { shell: 'sleep 3.5', node: 'Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3500);' };   // clock-allow: outlasts the former 3 s first-title budget; readiness follows it by trace order
function watcher(t, { tool, env: extra = {}, args = [], cwd = null, startupDelayMs = Number(process.env.OPS_UI_TEST_WATCHER_START_DELAY_MS) || 0, helperStartupDelayMs = 0, initialPollDelayMs = 0, initialTitleDelay = null, dropInitialTitle = false }) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-ui-tab-')));
  // The agent and the watcher, whose osascript and ps doubles write into base, each run in a group of their own,
  // ended and reaped before base goes (R3, tests/helpers/owned-processes.mjs).
  const track = ownedProcesses(t, base);
  const bin = join(base, 'bin');
  mkdirSync(bin);
  const focusFile = join(base, 'focus');
  writeFileSync(focusFile, 'TERM-9');
  const wt = join(base, 'wt');
  mkdirSync(wt);
  const fixtureEnv = { ...withoutOrbitEnv(), HOME: base, GIT_CONFIG_GLOBAL: join(base, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  assert.equal(spawnExited('git', ['init', '-q', '-b', 'staging', wt], { env: fixtureEnv }).status, 0); hermeticGit(wt);
  adoptFixture(wt);
  const configFile = join(wt, '.orbit/config.json');
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  config.backlog.liveIndex = { enabled: false }; // This fixture qualifies direct native readers; shared collectors have separate tests.
  writeFileSync(configFile, JSON.stringify(config));
  // These external-command doubles need no Node runtime. Keep interpreter startup
  // out of the title budget while exercising the real watcher's process boundary.
  for (const [name, body] of Object.entries({
    osascript: `case "$*" in
  *"focused terminal of selected tab"*) cat "$OPS_FOCUS_FILE" ;;
  *) while [ "$#" -gt 2 ]; do shift; done
     if [ ! -f "$OPS_LOG.attempted" ]; then
       : > "$OPS_LOG.attempted"
       printf 'shell-title-enter\\n' >> "$OPS_WATCHER_TRACE"
       ${initialTitleDelay === 'delivery' ? INITIAL_TITLE_DELAY.shell : ':'}
       ${dropInitialTitle ? 'exit 1' : ':'}
     fi
     [ -z "\${OPS_MINT_TRACE:-}" ] || printf 'title\\t%s\\n' "$2" >> "$OPS_MINT_TRACE"
     printf '%s\\t%s\\n' "$1" "$2" >> "$OPS_LOG"
     printf 'shell-title-logged\\n' >> "$OPS_WATCHER_TRACE" ;;
esac`,
    lsof: 'exit 0',
    ps: `${initialPollDelayMs ? `sleep ${initialPollDelayMs / 1000}\n` : ''}printf ready > "$OPS_WATCHER_READY"`,
  })) {
    const file = join(bin, name);
    writeFileSync(file, `#!/bin/sh\n${body}\n`);
    chmodSync(file, 0o755);
  }
  const agent = spawn('sleep', ['60'], { stdio: 'ignore', detached: true });
  track(agent.pid);
  const exitFile = join(base, 'exit');
  const log = join(base, 'titles.tsv');
  const readyFile = join(base, 'ready');
  const helperCalls = join(base, 'helper-calls.jsonl');
  const startupTrace = join(base, 'startup.tsv');
  const sourcePolls = join(base, 'source-polls');   // one byte per read of the session file, so a test can count polls
  let nodeOptions = extra.NODE_OPTIONS ?? process.env.NODE_OPTIONS ?? '';
  if (helperStartupDelayMs) {
    // Model loaded Node helpers after readiness, not a delayed watcher launch.
    const delay = join(base, 'helper-startup.cjs');
    writeFileSync(delay, `const fs = require('node:fs'); const path = require('node:path');
if (path.dirname(process.argv[1]) === ${JSON.stringify(bin)} && fs.existsSync(${JSON.stringify(readyFile)})) {
  fs.appendFileSync(${JSON.stringify(helperCalls)}, JSON.stringify({ helper: path.basename(process.argv[1]), args: process.argv.slice(2) }) + '\\n');
  if (path.basename(process.argv[1]) === 'osascript') Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ${helperStartupDelayMs});
}
`);
    nodeOptions += ` --require=${delay}`;
  }
  // The sleeping fixture agent holds no rollout and has no shared Codex daemon.
  // Empty lsof falls through to the daemon ps poll. Its marker acknowledges the
  // initial discovery commands as well as launch time and focused-terminal capture.
  // Reproduce a child whose startup loses the race to the parent's rollout write.
  const preload = [];
  if (startupDelayMs) {
    const delay = join(base, 'startup.cjs');
    writeFileSync(delay, `Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ${startupDelayMs});\n`);
    preload.push('--require', delay);
  }
  if (tool === 'claude' && extra.OPS_CLAUDE_SESSIONS) {
    // Acknowledge the completed first poll, not just acquisition of source bytes.
    // Its synchronous trace, cue/name work and external title delivery must finish
    // before title/state waits start. A fresh idle poll correctly emits no title;
    // failed delivery must still reach readiness and fail the separate title check.
    const sourceReady = join(base, 'source-ready.cjs');
    writeFileSync(sourceReady, `const fs = require('node:fs');
const cp = require('node:child_process');
const trace = event => fs.appendFileSync(process.env.OPS_WATCHER_TRACE, event + '\\n');
const read = fs.readFileSync;
const spawn = cp.spawnSync;
let lastSource;
let firstSource = true, firstTitle = true;
cp.spawnSync = function(command, args, ...rest) {
  if (command !== 'osascript' || !args.includes('on run argv') || !firstTitle) return spawn.call(this, command, args, ...rest);
  firstTitle = false;
  trace('set-title-enter');
  ${initialTitleDelay === 'dispatch' ? INITIAL_TITLE_DELAY.node : ''}
  const result = spawn.call(this, command, args, ...rest);
  trace('set-title-return');
  return result;
};
fs.readFileSync = function(file, ...args) {
  const value = read.call(this, file, ...args);
  if (file === ${JSON.stringify(join(extra.OPS_CLAUDE_SESSIONS, `${agent.pid}.json`))}) fs.appendFileSync(${JSON.stringify(sourcePolls)}, '.');
  const initial = file === ${JSON.stringify(join(extra.OPS_CLAUDE_SESSIONS, `${agent.pid}.json`))} && firstSource;
  if (initial) {
    firstSource = false;
    trace('source-read');
    setImmediate(() => {
      trace('readiness-published');
      fs.writeFileSync(${JSON.stringify(readyFile)}, 'polled');
    });
    ${initialTitleDelay === 'source' ? INITIAL_TITLE_DELAY.node : ''}
  }
  if (file === ${JSON.stringify(join(extra.OPS_CLAUDE_SESSIONS, `${agent.pid}.json`))} && process.env.OPS_MINT_TRACE) {
    const status = JSON.parse(value).status;
    if (status !== lastSource) fs.appendFileSync(process.env.OPS_MINT_TRACE, 'source\\t' + status + '\\n');
    lastSource = status;
  }
  if (initial) trace('source-return');
  return value;
};
require('node:module').syncBuiltinESMExports();
`);
    preload.push('--require', sourceReady);
  }
  const w = spawn(process.execPath, [...preload, join(OPS, 'tab_status.mjs'), 'watch', `--tool=${tool}`, `--shell=${process.pid}`, `--pid=${agent.pid}`,
    `--cwd=${cwd ?? join(base, 'wt')}`, '--badge=🟠', `--label=${LABEL}`, `--exit-file=${exitFile}`, ...args], {
    cwd: cwd ?? wt, stdio: ['ignore', 'ignore', 'pipe'], detached: true, env: { ...fixtureEnv, OPS_FOCUS_FILE: focusFile, OPS_TAB_POLL_MS: '40', OPS_TAB_SPEAK: 'off', ...extra, HOME: base, OPS_LOG: log, OPS_WATCHER_READY: readyFile, OPS_WATCHER_TRACE: startupTrace, NODE_OPTIONS: nodeOptions, PATH: `${bin}:${extra.PATH ?? process.env.PATH}` }, // path-allow: git, zsh, fzf and python3 drive the scratch Ops terminal and watcher fixtures
  });
  let stderr = '';
  w.stderr.on('data', (d) => { stderr += d; });
  track(w.pid);
  const exited = new Promise((r) => w.on('exit', r));
  const titles = () => (existsSync(log) ? read(log).trim().split('\n').filter(Boolean).map((line) => {
    const [term, title] = line.split('\t');
    return { term, title };
  }) : []);
  const waitFor = async (n) => {
    for (let i = 0; i < 100 && titles().length < n; i++) await sleep(30);
    assert.equal(titles().length, n, `${n} title change(s) so far: ${JSON.stringify(titles())}; helper calls: ${existsSync(helperCalls) ? read(helperCalls) : 'none'}; startup trace: ${existsSync(startupTrace) ? read(startupTrace) : 'none'} ${stderr}`);
    return titles()[n - 1];
  };
  const trace = () => existsSync(startupTrace) ? read(startupTrace) : '';
  const waitForReady = async () => {
    await waitForWatcherReady({ child: w, file: readyFile, stderr: () => `${stderr}; startup trace: ${trace()}` });
    appendFileSync(startupTrace, 'readiness-observed\n');
  };
  const polls = () => existsSync(sourcePolls) ? read(sourcePolls).length : 0;
  return { base, agent, exitFile, titles, waitFor, waitForReady, exited, wt, trace, polls, focus: term => writeFileSync(focusFile, term) };
}

for (const startupDelayMs of [0, 4000]) test(startupDelayMs ? 'Claude readiness: delayed startup does not consume the first-title budget' : 'live tab status: a Claude tab follows its session from a fake session source, with no keypress', async (t) => {
  const sessions = mkdtempSync(join(tmpdir(), 'ops-ui-claude-'));
  t.after(() => rmSync(sessions, { recursive: true, force: true }));
  const w = watcher(t, { tool: 'claude', startupDelayMs, env: { OPS_CLAUDE_SESSIONS: sessions }, args: ['--term=TERM-1'] });
  const status = (s) => writeFileSync(join(sessions, `${w.agent.pid}.json`), JSON.stringify({ pid: w.agent.pid, kind: 'interactive', status: s }));
  status('idle');
  await w.waitForReady();
  assert.deepEqual(w.titles(), [], 'a fresh session waiting for its first prompt shows no state');
  status('busy');
  assert.deepEqual(await w.waitFor(1), { term: 'TERM-1', title: `🟠 ⏳ ${LABEL}` });
  status('waiting');
  assert.deepEqual(await w.waitFor(2), { term: 'TERM-1', title: `🟠 🔴 ✋ ${LABEL}` });
  status('idle');
  assert.deepEqual(await w.waitFor(3), { term: 'TERM-1', title: `🟠 ○ idle ${LABEL}` });
  await sleep(200);
  assert.equal(w.titles().length, 3, 'an unchanged state never retitles the tab');
  writeFileSync(w.exitFile, '1\n');
  assert.deepEqual(await w.waitFor(4), { term: 'TERM-1', title: `🟠 ✗ ${LABEL}` });
  assert.equal(await w.exited, 0, 'the watcher exits once the agent has');
  assert.ok(!existsSync(w.exitFile), 'and removes the exit file');
});

for (const { name, startupDelayMs, helperStartupDelayMs, initialPollDelayMs } of [
  { name: 'live tab status: a Codex tab follows its rollout and pins the terminal it started in' },
  { name: 'R3: Codex watcher readiness tolerates delayed startup before writing its rollout', startupDelayMs: 4000 },
  { name: 'R4: Codex first title does not depend on Node helper startup after readiness', helperStartupDelayMs: 3500 },
  { name: 'R4: Codex readiness completes the initial discovery poll before its rollout is written', initialPollDelayMs: 3500 },
]) {
  test(name, async (t) => {
    const root = mkdtempSync(join(tmpdir(), 'ops-ui-codex-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const w = watcher(t, { tool: 'codex', env: { OPS_CODEX_SESSIONS: root }, startupDelayMs, helperStartupDelayMs, initialPollDelayMs });
    // A delayed child must not reject the fixture as older than its launch timestamp.
    await w.waitForReady();
    const now = new Date();
    const day = join(root, String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0'));
    mkdirSync(day, { recursive: true });
    const rollout = join(day, 'rollout-2026-09-30T17-00-00-fixture.jsonl');
    const append = (...l) => appendFileSync(rollout, `${l.join('\n')}\n`);
    append(META(w.wt), started);
    assert.deepEqual(await w.waitFor(1), { term: 'TERM-9', title: `🟠 ⏳ ${LABEL}` }, 'the focused terminal at launch, by id');
    writeFileSync(join(day, 'rollout-2026-09-30T17-00-05-subagent.jsonl'), `${SUB_META(w.wt)}\n${started}\n${complete}\n`);
    await sleep(250);
    assert.equal(w.titles().length, 1, 'a sub-agent finishing its own turn leaves the tab working');
    w.focus('TERM-OTHER');
    append(ask);
    assert.deepEqual(await w.waitFor(2), { term: 'TERM-9', title: `🟠 🔴 ✋ ${LABEL}` });
    append(answer, complete);
    assert.equal((await w.waitFor(3)).title, `🟠 ○ idle ${LABEL}`);
    w.agent.kill();
    await sleep(100);
    writeFileSync(w.exitFile, '2\n');   // agents.zsh writes the code just after the agent exits
    assert.equal((await w.waitFor(4)).title, `🟠 ✗ ${LABEL}`);
    assert.equal(await w.exited, 0);
  });
}

test('live tab status: claude and codex launches start the watcher and hand it the exit code (source)', () => {
  const src = read(AGENTS);
  const body = (name) => src.match(new RegExp(`^${name}\\(\\) \\{[^\\n]*\\n([\\s\\S]*?)^\\}$`, 'm'))?.[1] ?? assert.fail(`agents.zsh defines ${name}()`);
  const launch = body('_agent_launch');
  const termAt = launch.indexOf('_agent_term');
  const watchAt = launch.indexOf('_tab_watch "$tool" "$target" "$exitf"');
  const runAt = launch.indexOf('command "$bin" "$@"; rc=$?');
  const alwaysAt = launch.indexOf('} always {', runAt);
  assert.ok(termAt > 0 && termAt < launch.indexOf('_agent_retitle'), 'the tab learns its terminal id before any retitle');
  assert.ok(watchAt > 0 && runAt > watchAt, 'the watcher starts before the agent');
  assert.ok(alwaysAt > runAt && launch.indexOf('print -r -- ${rc:-130} > "$exitf"') > alwaysAt, 'the exit code reaches the watcher, in an always block (Ctrl-C too)');
  assert.ok(launch.includes('return $rc'), 'the wrapper keeps the agent exit code');
  const tw = body('_tab_watch');
  for (const s of ['tab_status.mjs" watch', '--shell="$$"', '--term="${_AGENT_TERM:-$_TAB_TERM}"', '--badge="${AGENT_BADGE[$1]}"',
    '${AGENT_LANDING_FILE:+--landing-file=$AGENT_LANDING_FILE}', '${AGENT_LANDING_WORKTREE:+--landing-worktree=$AGENT_LANDING_WORKTREE}', '&!', '_TAB_WATCH_PID=$!']) {
    assert.ok(tw.includes(s), `_tab_watch passes ${s}`);
  }
  assert.match(tw, /_in_ghostty/, 'only in Ghostty');
  const tab = body('_agent_tab');
  assert.ok(tab.includes('"AGENT_TERM_FILE=" & (item 5 of argv)') && tab.includes('return id of focused terminal of t'),
    'a tab _agent_tab opens is told its own terminal id');
});

test('live tab status: a claude launch in Ghostty ends with its final state in the tab title', { skip: NO_ZSH }, async (t) => {
  const fx = zshFixture(t);
  fakeBin(fx.bin, 'osascript', `const fs = require('fs'); const a = process.argv.slice(2);
if (a.join(' ').includes('focused terminal of selected tab of front window') && a.join(' ').includes('get id')) { process.stdout.write('TERM-9\\n'); process.exit(0); }
fs.appendFileSync(process.env.OPS_LOG, JSON.stringify({ tool: 'osascript', argv: a }) + '\\n');`);
  fakeBin(fx.bin, 'claude', 'setTimeout(() => process.exit(3), 300);');
  const r = fx.run('_agent_launch claude "$PWD"; print -r -- "rc=$?"', { TERM_PROGRAM: 'ghostty', OPS_TAB_POLL_MS: '50', OPS_TAB_SPEAK: 'off' });
  assert.match(r.stdout, /rc=3/, `the wrapper returns the agent exit code: ${r.stderr}`);
  const final = async () => {
    for (let i = 0; i < 100; i++) {
      const hit = fx.calls('osascript').find((c) => c.argv.includes('TERM-9') && c.argv.at(-1) === '🟠 ✗ staging');
      if (hit) return hit.argv.at(-1);
      await sleep(50);
    }
    return null;
  };
  // the fixture checkout is on staging, so the task label is the branch name
  assert.equal(await final(), '🟠 ✗ staging', 'the watcher retitled the launch tab, by terminal id, with failed');
  // a tab _agent_tab opened knows its own id: every title targets it, whatever has focus
  const tf = join(fx.base, 'term-file');
  writeFileSync(tf, 'TERM-NEW\n');
  const r2 = fx.run(`_AGENT_TERM_FILE=${JSON.stringify(tf)}; _agent_launch claude "$PWD"; print -r -- "term=$_AGENT_TERM"`, { TERM_PROGRAM: 'ghostty', OPS_TAB_POLL_MS: '50', OPS_TAB_SPEAK: 'off' });
  assert.match(r2.stdout, /term=TERM-NEW/, r2.stderr);
  assert.ok(!existsSync(tf), 'the id file is read once and removed');
  let hits = [];
  for (let i = 0; i < 100 && !hits.some((c) => c.argv.at(-1) === '🟠 ✗ staging'); i++) {
    await sleep(50);
    hits = fx.calls('osascript').filter((c) => c.argv.includes('TERM-NEW'));
  }
  assert.ok(hits.some((c) => c.argv.at(-2) === '🟠 staging'), 'the launch retitle (title, then id) targets the id');
  assert.ok(hits.some((c) => c.argv.at(-1) === '🟠 ✗ staging'), 'and so does the watcher');
});

test('role titles: the real zsh helpers forward explicit context, pin focus, and render a returned view', { skip: NO_ZSH }, async (t) => {
  const fx = zshFixture(t);
  const focus = join(fx.base, 'focus');
  writeFileSync(focus, 'TERM-ROLE');
  fakeBin(fx.bin, 'osascript', `const fs = require('fs'); const a = process.argv.slice(2);
if (a.join(' ').includes('get id of focused terminal')) { process.stdout.write(fs.readFileSync(process.env.ROLE_FOCUS, 'utf8')); process.exit(0); }
fs.appendFileSync(process.env.OPS_LOG, JSON.stringify({ tool: 'osascript', argv: a }) + '\\n');`);
  const exit = join(fx.base, 'role-exit');
  writeFileSync(exit, '0');
  const r = fx.run(`_agent_term
    print TERM-OTHER > "$ROLE_FOCUS"
    _agent_retitle codex codex waiting
    _tab_watch codex "$PWD" "$ROLE_EXIT" codex
    for i in {1..100}; do [[ ! -f $ROLE_EXIT ]] && break; sleep 0.05; done`,
  { TERM_PROGRAM: 'ghostty', ROLE_FOCUS: focus, ROLE_EXIT: exit, OPS_TAB_SPEAK: 'off' });
  assert.equal(r.status, 0, r.stderr);
  for (let i = 0; i < 100 && !fx.calls('osascript').some(c => c.argv.at(-1) === '🟣 Codex ↩'); i++) await sleep(30);
  const hits = fx.calls('osascript');
  assert.ok(hits.some(c => c.argv.includes('🟣 Codex 🔴 ✋')), JSON.stringify(hits));
  assert.ok(hits.some(c => c.argv.at(-1) === '🟣 Codex ↩'), JSON.stringify(hits));
  assert.ok(hits.every(c => c.argv.includes('TERM-ROLE') && !c.argv.includes('TERM-OTHER')));
});

test('title pinning preserves cleanup ownership: ordinary and persistent role tabs stay unowned', { skip: NO_ZSH }, async t => {
  const fx = zshFixture(t);
  fakeBin(fx.bin, 'osascript', `process.stdout.write('TERM-MANUAL\\n');`);
  const r = fx.run(`_agent_term
    _agent_tab_record
    [[ -f $_OPS_TABS/$$ ]] && print -r -- "closable=$(<$_OPS_TABS/$$)"
    _agent_retitle codex codex waiting
    _agent_tab_record
    [[ -f $_OPS_TABS/$$ ]] && print -r -- "role-closable=$(<$_OPS_TABS/$$)"
    print preserved`, { TERM_PROGRAM: 'ghostty' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), 'preserved', 'capturing a title target must not grant cleanup ownership');
  const idFile = join(fx.base, 'owned-id');
  writeFileSync(idFile, 'TERM-OWNED');
  const owned = fx.run(`_AGENT_TERM_FILE="$OWNED_ID"
    _agent_term
    _agent_tab_record
    cat "$_OPS_TABS/$$"`, { TERM_PROGRAM: 'ghostty', OWNED_ID: idFile });
  assert.equal(owned.status, 0, owned.stderr);
  assert.equal(owned.stdout.trim(), 'TERM-OWNED', 'Orbit-created task tabs retain their cleanup map entry');
});

test('persistent deck launch: consumes its terminal handoff, retains role context after re-source, and leaves no cleanup ownership', { skip: NO_ZSH }, async t => {
  const fx = zshFixture(t);
  const termFile = join(fx.base, 'deck-term');
  writeFileSync(termFile, 'orbit-deck-v1\n||\nclaude-tab|TERM-DECK|launch-token\n||');
  fakeBin(fx.bin, 'osascript', LOGGER('osascript', 0));
  const script = join(fx.base, 'deck-launch.zsh');
  writeFileSync(script, `source "$DECK_AGENTS"
    _agent_run_once
    source "$DECK_AGENTS"
    _agent_retitle claude '' waiting
    _agent_tab_record
    [[ -f $_OPS_TABS/$$ ]] && print disposable
    print -r -- "terminal=$_TAB_TERM role=$_AGENT_DECK_ROLE"
    command env | command grep '^AGENT_DECK_' || true`);
  const r = spawnExited('zsh', ['-f', '-i', script], { cwd: fx.main, env: { ...fx.env,
    AGENT_ROLE: 'claude', AGENT_RUN: 'claude agents', AGENT_DECK_ROLE: 'claude',
    AGENT_DECK_STATE_FILE: termFile, AGENT_DECK_TOKEN: 'launch-token', DECK_AGENTS: AGENTS, TERM_PROGRAM: 'ghostty' }, encoding: 'utf8', timeout: 10000, detached: true });
  fx.track(r.pid);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /terminal=TERM-DECK role=claude/);
  assert.doesNotMatch(r.stdout, /disposable|^AGENT_DECK_/m);
  assert.equal(read(termFile), 'orbit-deck-v1\n||\nclaude-tab|TERM-DECK|launch-token\n||');
  for (let i = 0; i < 100 && !fx.calls('osascript').some(c => c.argv.includes('🟠 Claude 🔴 ✋')); i++) await sleep(30);
  const hits = fx.calls('osascript');
  assert.ok(hits.some(c => c.argv.includes('🟠 Claude ↩')), JSON.stringify(hits));
  assert.ok(hits.some(c => c.argv.includes('🟠 Claude 🔴 ✋')), JSON.stringify(hits));
  assert.ok(hits.every(c => c.argv.includes('TERM-DECK')), 'no title or focus query targets an unrelated tab');
  assert.match(r.stdout, /back to Ops: ⌘1 · ⌘esc/);
});

test('persistent deck launch: a missing role handoff cannot retitle the currently focused tab', { skip: NO_ZSH }, t => {
  const fx = zshFixture(t);
  fakeBin(fx.bin, 'osascript', LOGGER('osascript', 0));
  const script = join(fx.base, 'missing-deck-term.zsh');
  writeFileSync(script, 'source "$DECK_AGENTS"\n_agent_run_once\n');
  const r = spawnExited('zsh', ['-f', '-i', script], { cwd: fx.main, env: { ...fx.env,
    AGENT_ROLE: 'claude', AGENT_RUN: 'claude agents', AGENT_DECK_ROLE: 'claude',
    AGENT_DECK_STATE_FILE: join(fx.base, 'missing'), AGENT_DECK_TOKEN: 'launch-token', DECK_AGENTS: AGENTS, TERM_PROGRAM: 'ghostty' }, encoding: 'utf8', timeout: 10000, detached: true });
  fx.track(r.pid);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(fx.calls('osascript'), [], 'explicit missing identity disables focus fallback');
});

test('persistent deck launch: role and token must match, and publication after the first timeout remains recoverable', { skip: NO_ZSH }, async t => {
  const fx = zshFixture(t);
  const stateFile = join(fx.base, 'deck-state');
  writeFileSync(stateFile, 'orbit-deck-v1\nops|WRONG-ROLE|launch-token\nclaude|WRONG-TOKEN|old-token\n||');
  fakeBin(fx.bin, 'osascript', LOGGER('osascript', 0));
  const script = join(fx.base, 'delayed-deck-state.zsh');
  writeFileSync(script, `source "$DECK_AGENTS"
    _agent_run_once
    print -r -- "before=$_TAB_TERM"
    printf 'orbit-deck-v1\\n||\\nclaude|TERM-LATE|launch-token\\n||' > "$DECK_STATE"
    _agent_retitle claude '' exited
    _agent_tab_record
    [[ -f $_OPS_TABS/$$ ]] && print disposable
    print -r -- "after=$_TAB_TERM"`);
  const r = spawnExited('zsh', ['-f', '-i', script], { cwd: fx.main, env: { ...fx.env,
    AGENT_ROLE: 'claude', AGENT_RUN: 'claude agents', AGENT_DECK_ROLE: 'claude',
    AGENT_DECK_STATE_FILE: stateFile, AGENT_DECK_TOKEN: 'launch-token', DECK_STATE: stateFile,
    DECK_AGENTS: AGENTS, TERM_PROGRAM: 'ghostty' }, encoding: 'utf8', timeout: 15000, detached: true });
  fx.track(r.pid);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /before=\n/);
  assert.match(r.stdout, /after=TERM-LATE/);
  assert.doesNotMatch(r.stdout, /disposable/);
  for (let i = 0; i < 100 && !fx.calls('osascript').some(c => c.argv.includes('TERM-LATE')); i++) await sleep(30);
  const hits = fx.calls('osascript');
  assert.ok(hits.some(c => c.argv.includes('🟠 Claude ↩')), JSON.stringify(hits));
  assert.ok(hits.every(c => c.argv.includes('TERM-LATE')), 'neither a different role nor a stale token can supply identity');
});

test('role titles: a missing launch ID file never falls back to the currently focused tab', { skip: NO_ZSH }, async (t) => {
  const fx = zshFixture(t);
  fakeBin(fx.bin, 'osascript', LOGGER('osascript', 0));
  const r = fx.run(`_AGENT_TERM_FILE="$HOME/missing-id"
    _agent_term
    _agent_retitle claude claude exited
    _tab_watch claude "$PWD" "$HOME/exit" claude
    sleep 0.3
    print finished`, { TERM_PROGRAM: 'ghostty' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /finished/);
  assert.deepEqual(fx.calls('osascript'), [], 'no focus lookup or retitle when the supplied identity is missing');
});

// BF-MWU26XM5KJM5: two projects may have identically named Ops tabs in different windows.
// Model only the two Ghostty operations used here: the old title walk and explicit terminal targeting.
function badgeFixture(t) {
  const fx = zshFixture(t);
  const state = join(fx.base, 'ghostty.json');
  const initial = { 'TERM-OWN': '🟢 Ops', 'TERM-OTHER': '🟢 Ops ⬇ 9' };
  writeFileSync(state, JSON.stringify(initial));
  fakeBin(fx.bin, 'osascript', `const fs = require('fs');
const argv = process.argv.slice(2), scripts = [], args = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '-e') scripts.push(argv[++i]); else args.push(argv[i]);
}
const script = scripts.join('\\n'), tabs = JSON.parse(fs.readFileSync(process.env.BADGE_STATE, 'utf8'));
fs.appendFileSync(process.env.OPS_LOG, JSON.stringify({ tool: 'osascript', argv }) + '\\n');
if (script.includes('name of t starts with "🟢 Ops"')) {
  for (const id of Object.keys(tabs)) if (tabs[id].startsWith('🟢 Ops')) tabs[id] = args[0];
} else if (script.includes('set t to terminal id (item 2 of argv)') &&
           script.includes('perform action ("set_tab_title:" & item 1 of argv) on t')) {
  if (!(args[1] in tabs)) process.exit(1); // a vanished terminal must not fall back to focus
  tabs[args[1]] = args[0];
} else { process.exit(2); }
fs.writeFileSync(process.env.BADGE_STATE, JSON.stringify(tabs));`);
  return { ...fx, state, initial, badge: (body) => fx.run(body, { TERM_PROGRAM: 'ghostty', BADGE_STATE: state }) };
}

test('the behind badge stays on its own Ops tab', { skip: NO_ZSH }, async (t) => {
  for (const identity of ['_AGENT_TERM', '_TAB_TERM']) {
    await t.test(identity, async (t) => {
      const fx = badgeFixture(t);
      // Focus belongs to the other project; the captured identity belongs to this Ops pane.
      const r = fx.badge(`${identity}=TERM-OWN; _ops_badge 3`);
      assert.equal(r.status, 0, r.stderr);
      for (let i = 0; i < 100 && JSON.parse(read(fx.state))['TERM-OWN'] !== '🟢 Ops ⬇ 3'; i++) await sleep(50);
      assert.deepEqual(JSON.parse(read(fx.state)), { ...fx.initial, 'TERM-OWN': '🟢 Ops ⬇ 3' });
      const reset = fx.badge(`${identity}=TERM-OWN; _ops_badge 0`);
      assert.equal(reset.status, 0, reset.stderr);
      for (let i = 0; i < 100 && JSON.parse(read(fx.state))['TERM-OWN'] !== '🟢 Ops'; i++) await sleep(50);
      assert.deepEqual(JSON.parse(read(fx.state)), fx.initial);
    });
  }
});

test('the behind badge leaves tabs alone without a usable identity', { skip: NO_ZSH }, async (t) => {
  for (const setup of ['_AGENT_TERM_UNAVAILABLE=1', '_AGENT_DECK_ROLE=ops; _AGENT_DECK_WAITED=1', '_TAB_TERM=TERM-GONE']) {
    await t.test(setup, async (t) => {
      const fx = badgeFixture(t);
      const r = fx.badge(`${setup}; _ops_badge 4`);
      assert.equal(r.status, 0, r.stderr);
      if (setup.includes('TERM-GONE')) {
        for (let i = 0; i < 100 && !fx.calls('osascript').length; i++) await sleep(50);
        assert.equal(fx.calls('osascript').length, 1, 'the failed terminal query ran');
      }
      assert.deepEqual(JSON.parse(read(fx.state)), fx.initial);
      if (!setup.includes('TERM-GONE')) assert.deepEqual(fx.calls('osascript'), [], 'no identity: no title query or write');
    });
  }
});

// ── 4. The Ops menu ──

const MENU = read(MENU_FILE);
const NO_PTY = NO_ZSH || (onPath('python3') ? false : 'python3 is not installed here (it drives the pseudo-terminal)');
const view = (args, env = {}) => spawnExited('sh', [VIEW, ...args], { encoding: 'utf8', env: childEnv({ ...env }) });
const menuBody = (name) => MENU.match(new RegExp(`^${name}\\(\\) \\{[^\\n]*\\n([\\s\\S]*?)^\\}$`, 'm'))?.[1] ?? assert.fail(`ops_menu.zsh defines ${name}()`);
const ROW_KEYS = ['__pm__', '__backlog__', '__brainstorm__', '__einstein__', '__aristotle__', '__bugbash__', '__drain__', '__unblock__', '__pull__', '__worktrees__', '__mq__', '__refresh__', '__diagrams__', '__tokens__', '__load__', '__keep_awake__', '__terminal__'];
const actionRows = rows => rows.filter(row => !/^__(?:sep|spacer)_/.test(row));
// rows with a live pane of their own (a watch job beside the builder), not built by _ops_cache_build
const LIVE_KEYS = ['__mq__', '__tokens__', '__load__', '__einstein__'];

test('process starts: shared readers, staggered startup and idle deadlines retain the polling limits (source)', () => {
  for (const [name, seconds] of [['MQ', 5], ['TOKENS', 30], ['LOCAL', 10], ['RECHECK', 60]]) {
    assert.match(MENU, new RegExp(`_OPS_${name}${name === 'RECHECK' ? '' : '_POLL'}=${seconds}\\b`));
  }
  for (const [job, delay] of [['mq', '0.2'], ['tokens', '0.3'], ['load', '0.4'], ['einstein', '0.5']]) {
    assert.ok(menuBody(`_ops_${job}_watch`).includes(`sleep ${delay}`), `${job} first read has its own phase`);
  }
  assert.match(menuBody('_ops_cache_start'), /menu_state\.mjs.*--serve/);
  assert.match(menuBody('_ops_cache_stop'), /_OPS_STATER/);
  assert.doesNotMatch(MENU, /menu_programs\.mjs|_ops_chain_watch/);
  assert.doesNotMatch(menuBody('_ops_preview'), /node.*(?:chain_watch|program_watch|headroom)\.mjs/);
  assert.match(menuBody('_ops_cache_build'), /attention\.expires/);
  assert.doesNotMatch(menuBody('_ops_cache_build'), /for_you\.mjs.*expired/);
  assert.match(menuBody('_ops_cache_build'), /__yolo__ __diagrams__; do _ops_cache_put "\$c" \$k; done/);
  assert.match(menuBody('_ops_load_watch'), /while _ops_watch_wait "\$c" "\$_OPS_TOKENS_POLL"/);
});

const STARTUP_KEYS = [...ROW_KEYS, '__stranded__', '__update__', '__yolo__'];

// Ten seconds is a process-count sample, not a deadline for concurrent source publication.
// The separate readiness watchdog bounds a stalled fixture; success always requires actual panes.
function observeOpsStartup(t, { gate = false, readerExit = false, readinessTimeout = 30 } = {}) {
  const fx = zshFixture(t), log = join(fx.base, 'starts.tsv');
  const quote = s => `'${s.replace(/'/g, `'\\''`)}'`;
  for (const [name, real] of [['node', process.execPath], ['git', spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim()]]) {
    // zsh's clock and printf are builtins: the counter itself starts neither node nor git.
    writeFileSync(join(fx.bin, name), `#!/bin/zsh\nzmodload zsh/datetime\n[[ -z $OPS_STARTS ]] || printf '%s\\t%s\\t%s\\t%s\\n' "$EPOCHREALTIME" '${name}' "$*" "$OPS_START_SCRIPT" >> "$OPS_STARTS"\n${name === 'node' ? 'export OPS_START_SCRIPT=$1\n' : ''}exec ${quote(real)} "$@"\n`);
    chmodSync(join(fx.bin, name), 0o755);
  }
  const r = fx.run([
    ...(gate ? [
      // Hold a real source at its entry while the other startup jobs run concurrently.
      'functions[_startup_backlog_pane]=$functions[_backlog_pane]',
      `startup_gate=${quote(join(fx.base, 'release'))}`,
      `startup_entered=${quote(join(fx.base, 'entered'))}`,
      '_backlog_pane() { : > "$startup_entered"; local deadline=$(( SECONDS + 45 )); while [[ ! -f $startup_gate ]] && (( SECONDS < deadline )); do sleep 0.05; done; [[ -f $startup_gate ]] || return 1; _startup_backlog_pane "$@"; }',
    ] : []),
    `export OPS_STARTS=${quote(log)}`,
    't0=$EPOCHREALTIME; print -r -- "start=$t0"',
    '_ops_cache_start; c=$_OPS_CACHE; publisher=$_OPS_STATER',
    'typeset -A observed_panes',
    `expected_panes=(${STARTUP_KEYS.map(key => `pane.${key}`).join(' ')})`,
    'while (( EPOCHREALTIME - t0 < 10 )); do sleep 0.05; done',
    ...(gate ? [
      'print -r -- "gate_entered=$([[ -f $startup_entered ]] && print yes) backlog_held=$([[ ! -r $c/pane.__backlog__ ]] && print yes)"',
      ...(gate === 'never' ? [] : [': > "$startup_gate"']),
    ] : []),
    ...(readerExit ? ['kill -TERM $publisher; for i in {1..40}; do ! kill -0 $publisher 2>/dev/null && break; sleep 0.05; done'] : []),
    'print -r -- "initial_menu=$([[ -r $c/menu.on ]] && print yes)"',
    'ready_at=$EPOCHREALTIME; startup_rc=1',
    'while true; do',
    '  missing=(); for pane in $expected_panes; do if [[ -r $c/$pane ]]; then observed_panes[$pane]=1; else missing+=($pane); fi; done',
    '  if ! kill -0 $publisher 2>/dev/null; then print -ru2 -- "Ops startup: reader exited pid=$publisher; missing=${(j: :)missing}"; break; fi',
    '  if (( $#missing == 0 )) && [[ -r $c/menu.on ]]; then startup_rc=0; break; fi',
    `  if (( EPOCHREALTIME - ready_at >= ${readinessTimeout} )); then print -ru2 -- "Ops startup: missing readiness=\${(j: :)missing}; reader pid=$publisher alive; menu=$([[ -r $c/menu.on ]] && print present)"; break; fi`,
    '  sleep 0.05',
    'done',
    'print -r -- "PANES=${(j: :)${(k)observed_panes}}"',
    'cat "$c/menu.on"',
    '_ops_cache_stop',
    // Shutdown sends signals; the scheduler can reap the disowned readers just after it returns.
    // Require actual disappearance within a bound, rather than immediate kill(0) failure.
    'for i in {1..40}; do ! kill -0 $publisher 2>/dev/null && break; sleep 0.05; done',
    'print -r -- "stopped=$([[ ! -d $c ]] && ! kill -0 $publisher 2>/dev/null && print yes)"',
    'return $startup_rc',
  ].join('\n'));
  return { r, log };
}

function assertOpsStartup(t, { r, log }, { budget = true } = {}) {
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const start = Number(r.stdout.match(/^start=(.*)$/m)?.[1]);
  assert.ok(Number.isFinite(start), r.stdout);
  const starts = read(log).trim().split('\n').map(line => {
    const [at, tool, args, parent] = line.split('\t'); return { second: Math.floor(Number(at) - start), tool, args, parent };
  });
  const measured = starts.filter(x => x.second >= 0 && x.second < 10);
  for (const tool of ['node', 'git']) {
    const calls = measured.filter(x => x.tool === tool), byScript = {};
    for (const { args, parent } of calls) {
      const script = tool === 'node' ? args.split(' ')[0].split('/').at(-1) : `${parent?.split('/').at(-1) || 'shell'}:${args.replace(/^(?:--no-optional-locks )?-C \S+ /, '').split(' ')[0]}`;
      byScript[script] = (byScript[script] ?? 0) + 1;
    }
    t.diagnostic(`${tool}: ${calls.length}; per second [${Array.from({ length: 10 }, (_, i) => calls.filter(x => x.second === i).length)}]; by script ${JSON.stringify(byScript)}`);
  }
  const panes = r.stdout.match(/^PANES=(.*)$/m)?.[1].split(' ') ?? [];
  for (const key of STARTUP_KEYS) {
    assert.ok(panes.includes(`pane.${key}`), `${key} publication ready: ${r.stdout}`);
  }
  assert.match(plain(r.stdout), /__backlog__\t/);
  assert.match(r.stdout, /stopped=yes/);
  for (const script of ['menu_state.mjs', 'tokens.mjs', 'load.mjs', 'einstein_view.mjs']) {
    assert.equal(starts.filter(x => x.tool === 'node' && x.args.split(' ')[0].endsWith(`/${script}`)).length, 1, `${script} starts once`);
  }
  assert.equal(starts.filter(x => x.tool === 'node' && x.args.split(' ')[0].endsWith('/menu_programs.mjs')).length, 0,
    'retired PROGRAMS watcher never starts');
  assert.equal(starts.filter(x => x.tool === 'node' && x.args.split(' ')[0].endsWith('/aristotle_view.mjs')).length, 0,
    'Aristotle shares the menu publisher rather than adding a Node startup');
  assert.equal(starts.filter(x => x.tool === 'node' && x.args.split(' ')[0].endsWith('/bugbash_view.mjs')).length, 0,
    'Bugbash shares the menu publisher rather than adding a Node startup');
  const queue = starts.filter(x => x.tool === 'node' && x.args.startsWith('scripts/merge-status.mjs'));
  for (let i = 1; i < queue.length; i++) assert.ok(queue[i].second - queue[i - 1].second >= 2, 'idle queue polls no faster than two seconds');
  if (budget) for (const tool of ['node', 'git']) assert.ok(measured.filter(x => x.tool === tool).length <= 25, `${tool} exceeds 25 starts`);
}

test('process starts: opening Ops stays within 25 node and 25 git starts in ten seconds', { skip: NO_ZSH }, t => {
  assertOpsStartup(t, observeOpsStartup(t));
});

test('Ops startup: readiness is proven under concurrent load', { skip: NO_ZSH }, t => {
  const observation = observeOpsStartup(t, { gate: true });
  assert.match(observation.r.stdout, /gate_entered=yes backlog_held=yes/);
  assertOpsStartup(t, observation, { budget: false });
});

test('Ops startup: a pane that never publishes fails with its missing readiness', { skip: NO_ZSH }, t => {
  const { r } = observeOpsStartup(t, { gate: 'never', readinessTimeout: 2 });
  assert.equal(r.status, 1, r.stderr + r.stdout);
  assert.match(r.stdout, /gate_entered=yes backlog_held=yes/);
  assert.match(r.stdout, /initial_menu=yes/, 'a partial menu exists but is not readiness');
  assert.match(r.stderr, /Ops startup: missing readiness=.*pane\.__backlog__/);
  assert.match(r.stderr, /reader pid=\d+ alive; menu=present/);
  assert.match(r.stdout, /stopped=yes/, 'the stalled source and reader are torn down on failure');
});

test('Ops startup: an early reader exit fails with its exit evidence', { skip: NO_ZSH }, t => {
  const { r } = observeOpsStartup(t, { readerExit: true });
  assert.equal(r.status, 1, r.stderr + r.stdout);
  assert.match(r.stderr, /Ops startup: reader exited pid=\d+; missing=/);
  assert.match(r.stdout, /initial_menu=yes/);
  assert.match(r.stdout, /stopped=yes/);
});

test('shared menu publisher invalidates Git counts for local commits, packed refs and a changed HEAD', { skip: NO_ZSH }, t => {
  const fx = zshFixture(t);
  const r = fx.run([
    ...['cache_build', 'mq_watch', 'tokens_watch', 'load_watch', 'einstein_watch'].map(job => `_ops_${job}() { :; }`),
    '_ops_cache_start; c=$_OPS_CACHE',
    '_ops_menu_state "$c" >/dev/null; print -r -- "INITIAL=$(<$c/main.state) GEN=$(<$c/menu.gen)"',
    'print -r -- "44 20" > "$c/pane.size"; _ops_menu_state "$c" >/dev/null; print -r -- "RESIZE_GEN=$(<$c/menu.gen)"',
    'git -C "$ORBIT_MAIN" commit -q --allow-empty -m ahead',
    '_ops_menu_state "$c" >/dev/null; print -r -- "AHEAD=$(<$c/main.state) OVERVIEW<<$(<$c/pane.unavailable)>>"',
    'git -C "$ORBIT_MAIN" update-ref refs/remotes/origin/$ORBIT_BASE HEAD',
    'git -C "$ORBIT_MAIN" pack-refs --all --prune',
    '_ops_menu_state "$c" >/dev/null; print -r -- "PACKED=$(<$c/main.state)"',
    'git -C "$ORBIT_MAIN" checkout -q --detach HEAD~1',
    '_ops_menu_state "$c" >/dev/null; print -r -- "DETACHED=$(<$c/main.state)"',
    'git -C "$ORBIT_MAIN" update-ref -d refs/remotes/origin/$ORBIT_BASE',
    '_ops_menu_state "$c" >/dev/null; print -r -- "UNKNOWN=$(<$c/main.state)"',
    'git -C "$ORBIT_MAIN" update-ref refs/remotes/origin/$ORBIT_BASE refs/heads/$ORBIT_BASE',
    '_ops_menu_state "$c" >/dev/null; print -r -- "RECOVERED=$(<$c/main.state)"',
    '_ops_cache_stop',
  ].join('\n'));
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /INITIAL=0\t0 GEN=1/);
  assert.ok(Number(r.stdout.match(/RESIZE_GEN=(\d+)/)[1]) > 1, 'resizing advances the generation even when menu rows are unchanged');
  assert.match(r.stdout, /AHEAD=0\t1/);
  assert.match(plain(r.stdout.match(/OVERVIEW<<([\s\S]*?)>>/)[1]), /0 behind · 1 ahead/, 'the same publication contains the new refs');
  assert.match(r.stdout, /PACKED=0\t0/);
  assert.match(r.stdout, /DETACHED=1\t0/);
  assert.match(r.stdout, /UNKNOWN=\t\n/);
  assert.match(r.stdout, /RECOVERED=1\t0/);
});

async function waitMenuReaders(pids, { group, timeout = 5000, inspect = readPs } = {}) {
  assert.ok(group > 0, 'reader exit requires the fixture process group');
  const started = performance.now();
  for (;;) {
    const reading = inspect(pids, { fields: ['pid', 'ppid', 'pgid', 'uid', 'stat', 'command'] });
    const elapsed = Math.round(performance.now() - started);
    const detail = `stage=reader-exit pids=${pids} owner-group=${group} elapsed=${elapsed}ms ${reading.detail}`;
    assert.notEqual(reading.state, 'unknown', `${detail}; ownership unknown, not exit`);
    // A zombie has ended, although its parent has not reaped it. A reused PID outside this fixture is also
    // no longer our reader. Stopped or sleeping owned processes still count as running; never signal here.
    const live = reading.rows.filter(row => Number(row.pgid) === group && Number(row.uid) === process.getuid() && !row.stat.startsWith('Z'));
    if (!live.length) return;
    assert.ok(elapsed < timeout, `${detail}; owned readers survived: ${JSON.stringify(live)}`);
    await sleep(Math.min(50, timeout - elapsed));
  }
}

test('shared menu readers exit when the owning shell disappears without cache teardown', { skip: NO_ZSH }, async t => {
  const fx = zshFixture(t);
  const r = fx.run([
    ...['cache_build', 'mq_watch', 'tokens_watch', 'load_watch', 'einstein_watch'].map(job => `_ops_${job}() { :; }`),
    '_ops_cache_start; c=$_OPS_CACHE',
    'print -r -- "READERS=$_OPS_STATER"',
  ].join('\n'));
  assert.equal(r.status, 0, r.stderr);
  const pids = r.stdout.match(/READERS=(\d+)/)?.slice(1).map(Number);
  assert.equal(pids?.length, 1, r.stdout);
  await waitMenuReaders(pids, { group: r.pid });
});

test('menu lifecycle contention: shared menu readers exit under controlled delayed reaping', { skip: NO_PTY }, async t => {
  const fx = zshFixture(t), cache = join(fx.base, 'reader-cache');
  mkdirSync(cache);
  // Python deliberately retains waitpid ownership after the real readers exit. Unlike init, its reap is a gate
  // we control on both macOS and Linux. The owner itself is reaped immediately, as in fx.run above.
  const holder = spawn('python3', ['-u', '-c', `
import json, os, subprocess, sys
owner = subprocess.Popen(['sleep', '60'])
env = dict(os.environ, OPS_MENU_PARENT=str(owner.pid))  # env-allow: fixture environment from Node
readers = [subprocess.Popen([sys.argv[1], sys.argv[2] + '/menu_state.mjs', sys.argv[3], '--serve'],
                           stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env=env)]
readers[0].stdin.write(b'ready\\tgroup\\n')
readers[0].stdin.flush()
assert readers[0].stdout.readline() == b'ready ok\\n', 'FIFO reader did not answer'
print(json.dumps({'owner': owner.pid, 'holder': os.getpid(), 'readers': [p.pid for p in readers]}), flush=True)
sys.stdin.readline()  # Node records the live identities before allowing the owner to exit.
owner.terminate()
owner.wait()
try:
    sys.stdin.readline()
finally:
    for p in readers:
        if p.poll() is None: p.kill()
        assert p.wait() == 0, 'a reader failed instead of exiting with its owner'
`, process.execPath, OPS, cache], { env: childEnv(fx.env), detached: true });
  fx.track(holder.pid);
  let output = '', errors = '';
  holder.stdout.on('data', d => { output += d; });
  holder.stderr.on('data', d => { errors += d; });
  const closed = new Promise(resolve => holder.on('close', resolve));
  try {
    for (const until = Date.now() + 5000; !output.includes('\n') && Date.now() < until;) await sleep(20);
    assert.ok(output.includes('\n'), `reader startup: ${errors}`);
    const ids = JSON.parse(output);
    const live = readPs(ids.readers, { fields: ['pid', 'ppid', 'pgid', 'uid', 'stat', 'command'] });
    assert.equal(live.state, 'alive', live.detail);
    assert.equal(live.rows.length, 1, live.detail);
    assert.ok(live.rows.every(row => !row.stat.startsWith('Z') && Number(row.ppid) === holder.pid), live.detail);
    t.diagnostic(JSON.stringify({ stage: 'owner-alive-readers-ready', ...ids, reading: live }));
    holder.stdin.write('\n');
    let reading;
    for (const until = Date.now() + 5000; Date.now() < until;) {
      reading = readPs(ids.readers, { fields: ['pid', 'ppid', 'pgid', 'uid', 'stat', 'command'] });
      if (reading.state === 'alive' && reading.rows.length === 1 && reading.rows.every(row => row.stat.startsWith('Z'))) break;
      assert.notEqual(reading.state, 'unknown', reading.detail);
      await sleep(50);
    }
    t.diagnostic(JSON.stringify({ stage: 'owner-exited-reap-held', ...ids, reading }));
    assert.equal(reading.rows.length, 1, reading.detail);
    assert.ok(reading.rows.every(row => row.stat.startsWith('Z') && Number(row.ppid) === ids.holder), reading.detail);
    for (const pid of ids.readers) assert.doesNotThrow(() => process.kill(pid, 0), 'signal-0 still sees the unreaped reader');
    await waitMenuReaders(ids.readers, { group: holder.pid });
  } finally {
    holder.stdin.end('\n\n');
    let timer;
    try {
      assert.equal(await Promise.race([closed, new Promise(resolve => { timer = setTimeout(() => resolve('teardown timed out'), 5000); })]), 0, errors);
    } finally { clearTimeout(timer); }
  }
});

for (const unknown of [false, true]) test(`menu lifecycle stalled progress: shared menu readers exit diagnostics rejects ${unknown ? 'unreadable ownership' : 'a surviving writer'}`, async t => {
  const base = mkdtempSync(join(tmpdir(), 'menu-reader-exit-'));
  const track = ownedProcesses(t, base);
  const sentinel = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { env: hermeticEnv({ HOME: base }), detached: true });
  track(sentinel.pid);
  const writer = spawn(process.execPath, ['-e', `require('fs').writeFileSync(process.argv[1], 'ready'); setInterval(() => require('fs').appendFileSync(process.argv[1], '.'), 20)`, join(base, 'writes')], {
    env: hermeticEnv({ HOME: base }), detached: true,
  });
  track(writer.pid);
  const closed = new Promise(resolve => writer.on('close', resolve));
  try {
    for (const until = Date.now() + 5000; !existsSync(join(base, 'writes')) && Date.now() < until;) await sleep(20);
    assert.ok(existsSync(join(base, 'writes')), 'owned writer ready');
    await assert.rejects(waitMenuReaders([writer.pid], {
      group: writer.pid, timeout: 200,
      ...(unknown ? { inspect: () => ({ state: 'unknown', rows: [], detail: 'ps: fixture permission denied' }) } : {}),
    }), error => {
      assert.match(error.message, /stage=reader-exit.*pids=\d+.*owner-group=\d+.*elapsed=\d+ms/);
      assert.match(error.message, unknown ? /permission denied.*ownership unknown, not exit/ : /owned readers survived/);
      return true;
    });
    await waitMenuReaders([sentinel.pid], { group: writer.pid, timeout: 0 });
    assert.doesNotThrow(() => process.kill(sentinel.pid, 0), 'a foreign/reused PID is left alone');
  } finally {
    await endGroups([writer.pid]);
    await closed;
  }
  await waitMenuReaders([writer.pid], { group: writer.pid, timeout: 0 });
  assert.doesNotThrow(() => process.kill(sentinel.pid, 0), 'cleanup leaves the unrelated sentinel running');
});


const SECTION_PICKER = `
stty cols 100 rows 30
c=$TMPDIR/menu; mkdir -p "$c"
printf '%s\\n' $'__sep_work__\\tWORK' $'__brainstorm__\\tSEEDLING' $'__sep_maintain__\\tMAINTAIN' $'__spacer_maintain__\\t ' $'__pull__\\tPULL' $'__sep_config__\\tCONFIG' $'__tokens__\\tTOKENS' $'__sep_end__\\tEND' > "$c/menu.on"
binds=$(_ops_menu_bindings "$c")
`;
test('grouped menu PTY: section digits move, arrows skip dividers, Home/End normalize, Enter alone accepts', { skip: NO_PTY || NO_FZF }, t => {
  const { out } = onTty(t, SECTION_PICKER + `
sel=$(ops_fzf --title Ops --mode menu --preview='printf "FOCUS:%s" {1}' -- --delimiter=$'\\t' --with-nth=2.. --no-sort --track --id-nth=1 --bind="$binds" < "$c/menu.on")
print -r -- "RESULT=$sel"
`, [[0.1, '3', 'FOCUS:__brainstorm__'], [0.1, '4', 'FOCUS:__pull__'],
    [0.1, '\x1b[A', 'FOCUS:__tokens__'], [0.1, '\x1b[B', 'FOCUS:__pull__'],
    [0.1, '\x1b[H', 'FOCUS:__tokens__'], [0.1, '\x1b[F', 'FOCUS:__brainstorm__'],
    [0.1, '2', 'FOCUS:__tokens__'], [0.1, '1\r', 'FOCUS:__brainstorm__']]);
  assert.match(out, /RESULT=__brainstorm__\tSEEDLING/);
});

test('grouped menu PTY: Enter and double-click on separators cannot accept, including after reload', { skip: NO_PTY || NO_FZF }, t => {
  const { out } = onTty(t, SECTION_PICKER + `
printf '%s\\n' $'__sep_work__\\tWORK' $'__sep_config__\\tCONFIG' $'__tokens__\\tRELOADED' > "$c/next"
sel=$(ops_fzf --title Ops --mode menu --preview='printf "FOCUS:%s" {1}' -- --delimiter=$'\\t' --with-nth=2.. --no-sort --track --id-nth=1 --bind="$binds" \\
  --bind='alt-e:pos(1)+trigger(enter)+change-header(E-GUARDED),alt-d:pos(1)+trigger(double-click)+change-header(D-GUARDED),ctrl-x:change-header(MOUSE-GUARDED)' \\
  --bind="r:reload-sync(cat $c/next)" < "$c/menu.on")
print -r -- "RESULT=$sel"
`, [[0.1, '\x1be', 'FOCUS:__brainstorm__'], [0.1, '\x1bd', 'E-GUARDED'],
    [0.1, '\x1b[<0;5;3M\x1b[<0;5;3m\x1b[<0;5;3M\x1b[<0;5;3m\x18', 'D-GUARDED'],
    [0.1, 'r', 'MOUSE-GUARDED'], [0.1, '\r', 'FOCUS:__tokens__']]);
  assert.match(out, /RESULT=__tokens__\tRELOADED/);
});

test('grouped menu PTY: the tick recovers a removed attention row to the next surviving action', { skip: NO_PTY || NO_FZF }, t => {
  const { out } = onTty(t, SECTION_PICKER + `
printf '%s\\n' $'__sep_for_you__\\tFOR YOU' $'__attention_a__\\tATTENTION A' $'__attention_b__\\tATTENTION B' $'__sep_work__\\tWORK' $'__brainstorm__\\tSEEDLING' $'__tokens__\\tTOKENS' > "$c/menu.on"
printf '%s\\n' $'__sep_work__\\tWORK' $'__brainstorm__\\tSEEDLING' $'__tokens__\\tTOKENS' > "$c/next"
print 1 > "$c/menu.gen"; print 1 > "$c/menu.seen"
sel=$(ops_fzf --title Ops --mode menu --preview='printf "FOCUS:%s" {1}' -- --delimiter=$'\\t' --with-nth=2.. --no-sort --track --id-nth=1 --bind="$binds" \\
  --bind="r:execute-silent(cp $c/next $c/menu.on; echo 2 > $c/menu.gen)+transform(sh $OPS_DIR/ops_view.sh tick $c {1} {*f})" < "$c/menu.on")
print -r -- "RESULT=$sel"
`, [[0.1, '\x1b[B', 'FOCUS:__attention_a__'], [0.1, 'r', 'FOCUS:__attention_b__'], [0.1, '\r', 'FOCUS:__brainstorm__']]);
  assert.match(out, /RESULT=__brainstorm__\tSEEDLING/);
});

function firstLocalSnapshot(t, { moved = false, attention = false, missingFocus = false } = {}) {
  const initial = attention ? '__for_you_agent_fixture__' : '__brainstorm__';
  const target = moved ? '__pull__' : initial;
  const { out, base } = onTty(t, SECTION_PICKER + `
${attention ? `printf '%s\\n' $'__sep_for_you__\\tFOR YOU' $'__for_you_agent_fixture__\\tWAITING' > "$c/first"; cat "$c/menu.on" >> "$c/first"; mv "$c/first" "$c/menu.on"` : ''}
print 1 > "$c/menu.gen"; print 1 > "$c/menu.seen"
(
  zmodload zsh/datetime
  zmodload zsh/system
  deadline=$(( EPOCHREALTIME + 5 ))
  while [[ ! -e $c/focus.${target} ]] && (( EPOCHREALTIME < deadline )); do sleep 0.02; done
  [[ -e $c/focus.${target} ]] || { print -r -- "STALLED stage=focus-before-publication owner=$$ writer=$sysparams[pid] gen=$(<$c/menu.gen) seen=$(<$c/menu.seen) observed=\$(print -l -- $c/focus.*(N:t))" > /dev/tty; kill -TERM $$; exit 1; }
  mkdir -p "$c/local"; print '{}' > "$c/local/sources.json"
  printf '%s\\n' $'__sep_for_you__\\tFOR YOU' $'__for_you_agent_fixture__\\tWAITING READY' $'__sep_work__\\tWORK' $'__brainstorm__\\tSEEDLING READY' $'__sep_maintain__\\tMAINTAIN' $'__pull__\\tPULL READY' > "$c/next"
  mv "$c/next" "$c/menu.on"; print 2 > "$c/menu.gen"
) &
writer=$!
print -r -- "WRITER=$writer OWNER=$$"
sel=$(ops_fzf --title Ops --mode menu --preview='printf "FOCUS:%s %s" {1} {2}; ${missingFocus ? ':' : ': > "$TMPDIR/menu/focus."{1}'}' -- --delimiter=$'\\t' --with-nth=2.. --no-sort --track --id-nth=1 --bind="$binds" \\
  --bind="every(0.2):bg-transform:sh $OPS_DIR/ops_view.sh tick $c {1} {*f}" < "$c/menu.on")
print -r -- "RESULT=$sel"
wait $writer || exit 1
`, moved ? [[0.1, '3', `FOCUS:${initial}`], [0.1, '\r', 'FOCUS:__pull__ PULL READY']]
    : [[0.1, '\r', `FOCUS:${initial} ${attention ? 'WAITING' : 'SEEDLING'} READY`]]);
  assert.match(out, new RegExp(`RESULT=${target}\\t${moved ? 'PULL' : attention ? 'WAITING' : 'SEEDLING'} READY`));
  assert.equal(read(join(base, 'menu', 'menu.gen')).trim(), '2', 'the local snapshot was published');
  assert.equal(read(join(base, 'menu', 'menu.seen')).trim(), '2', 'the real tick observed the new generation');
  assert.ok(existsSync(join(base, 'menu', `focus.${target}`)), 'fzf shell-quotes the placeholder, outside the quoted filename prefix');
  t.diagnostic(JSON.stringify({ stage: 'snapshot-selected', processes: out.match(/WRITER=\d+ OWNER=\d+/)?.[0],
    generation: 2, seen: 2, focus: readdirSync(join(base, 'menu')).filter(name => name.startsWith('focus.')), selected: target }));
}

for (const moved of [false, true]) test(`FOR YOU PTY: first local snapshot ${moved ? 'preserves operator navigation' : 'preserves the initial destination'}`, { skip: NO_PTY || NO_FZF }, t => {
  firstLocalSnapshot(t, { moved });
});

for (const moved of [false, true]) test(`menu lifecycle contention: first local snapshot ${moved ? 'preserves operator navigation' : 'selects the first attention row'}`, { skip: NO_PTY || NO_FZF }, t => {
  firstLocalSnapshot(t, { moved, attention: !moved });
});

test('menu lifecycle stalled progress: a missing focus event fails before publication and leaves no writer', { skip: NO_PTY || NO_FZF }, async t => {
  let writer, owner;
  await t.test('missing focus gate', st => {
    assert.throws(() => firstLocalSnapshot(st, { missingFocus: true }), error => {
      assert.match(error.message, /STALLED stage=focus-before-publication.*gen=1 seen=1/);
      assert.doesNotMatch(error.message, /PTY deadline exceeded|RESULT=/);
      [writer, owner] = error.message.match(/WRITER=(\d+) OWNER=(\d+)/).slice(1).map(Number);
      return true;
    });
  }); // onTty's owned-session cleanup has completed before the exit proof below.
  await waitMenuReaders([writer], { group: owner, timeout: 0 });
  const reading = readPs(writer, { fields: ['stat'] });
  assert.ok(reading.state === 'dead' || (reading.state === 'alive' && reading.rows.every(row => row.stat.startsWith('Z'))), reading.detail);
});

for (const width of [40, 60, 80]) test(`grouped menu PTY: ${width} columns fit without fzf clipping`, { skip: NO_PTY || NO_FZF }, t => {
  const { out } = onTty(t, `
stty cols ${width} rows 40
COLUMNS=${width}; LINES=40
c=$TMPDIR/menu; mkdir -p "$c"
w=$(_ops_list_width)
OPS_LIST_COLUMNS=$w OPS_LIST_LINES=$(_ops_list_height) sh "$OPS_DIR/ops_view.sh" rows 3 0 on 2 '' '' '' '' '' "$c" > "$c/menu.on"
ops_fzf --title Ops --mode menu --size wide --header="$(OPS_LIST_COLUMNS=$w sh "$OPS_DIR/ops_view.sh" header)" \\
 --keys="$(sh "$OPS_DIR/ops_view.sh" keys $w)" --preview='printf WIDTH_READY' -- \\
 --delimiter=$'\\t' --with-nth=2.. --no-sort --track --id-nth=1 --bind="$(_ops_menu_bindings "$c")" < "$c/menu.on"
print WIDTH_DONE
`, [[0.1, '\x1b', 'WIDTH_READY']]);
  assert.doesNotMatch(out, /··/);
});

test('grouped menu dispatch guard reopens after a separator returned by a selection route', { skip: NO_ZSH }, t => {
  const fx = zshFixture(t);
  const count = join(fx.base, 'selections');
  fakeBin(fx.bin, 'fzf', `const fs = require('fs'); fs.readFileSync(0, 'utf8');
const file = process.env.SELECTIONS; const n = fs.existsSync(file) ? Number(fs.readFileSync(file, 'utf8')) : 0; // safety-allow: the fake's own count, written whole by its previous invocation, which has exited
fs.writeFileSync(file, String(n + 1));
process.stdout.write((n === 0 ? '__sep_work__' : n === 1 ? '__spacer_config__' : '__terminal__') + '\\tfixture\\n');`);
  const r = fx.run('ops', { SELECTIONS: count });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(read(count), '3', 'both dividers were rejected before terminal exit');
  assert.ok(!existsSync(fx.env.OPS_ACTIVITY_LOG), 'no action was run');
});

// The prompt must teach a sequence that can be typed without sending Option as Alt.
// Read REPLY from a file so terminal echo cannot masquerade as the returned description.
for (const [name, keys, want] of [
  ['ctrl-v then ctrl-j keeps two typed lines', 'line one\x16\nline two\r', 'line one\nline two'],
  ['Option+Enter arriving as bare Enter still submits one line', 'line one\r', 'line one'],
]) {
  test(`MINT description: ${name} and the prompt names the working sequence (BF-MV9K6KI91DJR)`, { skip: NO_PTY }, t => {
    const { out, base } = onTty(t, [
      '_wt_mint_desc Fixture || exit 1',
      'print -rn -- "$REPLY" > "$TMPDIR/description.txt"',
    ].join('\n'), [[0, keys, '\x1b[?2004h']], { EDITOR: '', VISUAL: '' });
    assert.equal(read(join(base, 'description.txt')), want, 'the description returned by the real vared');
    assert.match(out, /alt-enter or ctrl-v, then ctrl-j starts a new line/);
  });
}

const num = (out, name) => Number(out.match(new RegExp(`${name}=([0-9.]+)`))?.[1] ?? NaN);

// A successful signal-0 probe or EPERM proves only that the id exists: it may have been reused.
// The session survives only while this user's process at that PID or in that group carries its command marker.
const psRows = () => {
  const reading = readPs(null, { fields: ['pid', 'pgid', 'uid', 'command'] });
  assert.equal(reading.state, 'alive', `ps: ${reading.detail}`);
  return reading.rows.map(({ pid, pgid, uid, command }) => [Number(pid), Number(pgid), Number(uid), command]);
};
function sessionAbsent(pid, { marker, kill = (target, sig) => process.kill(target, sig), rows = psRows, uid = process.getuid() } = {}) {
  assert.ok(marker, 'the PTY session has a command marker');
  for (const target of [pid, -pid]) {
    try { kill(target, 0); }
    catch (error) {
      if (error.code === 'ESRCH') continue;
      if (error.code !== 'EPERM') throw error;
    }
    if (rows().some(([p, g, u, command]) => (target > 0 ? p : g) === pid && u === uid && command.includes(marker))) return false;
  }
  return true;
}
async function waitSessionAbsent(pid, marker, absent = () => sessionAbsent(pid, { marker }), tries = 100) {
  for (let i = 0; i < tries; i++) {
    if (absent()) return;
    await sleep(20);
  }
  assert.fail(`PTY session ${pid} or its process group survived teardown`);
}

test('PTY teardown probe: EPERM from a PID or group id reused by another user reports the session absent', () => {
  const marker = 'pty-teardown-eperm-session';
  const eperm = () => { throw Object.assign(new Error('kill EPERM'), { code: 'EPERM' }); };
  const esrch = () => { throw Object.assign(new Error('kill ESRCH'), { code: 'ESRCH' }); };
  const reused = () => [[4242, 4242, 0, `zsh ${marker}`], [4243, 4242, 0, 'worker']];
  assert.equal(sessionAbsent(4242, { marker, kill: eperm, rows: reused, uid: 501 }), true, 'both ids reused by another user');
  assert.equal(sessionAbsent(4242, { marker, kill: t => (t > 0 ? esrch() : eperm()), rows: reused, uid: 501 }), true,
    'only the group id reused');
  assert.equal(sessionAbsent(4242, { marker, kill: eperm,
    rows: () => [[4242, 4242, 0, 'unrelated session'], [4300, 4242, 501, `zsh ${marker}`]], uid: 501 }), false,
    'a process of this user still in the group is the session surviving');
  assert.equal(sessionAbsent(4242, { marker, kill: eperm,
    rows: () => [[4242, 4242, 501, 'unrelated session']], uid: 501 }), true, 'same uid without the marker is also reuse');
  assert.throws(() => sessionAbsent(4242, { marker, kill: () => { throw Object.assign(new Error('x'), { code: 'EINVAL' }); } }),
    { code: 'EINVAL' }, 'other errors still fail');
});

test('PTY teardown probe: successful kill on a PID or group id reused by the same user reports the session absent', () => {
  const marker = 'pty-teardown-reused-session';
  const esrch = () => { throw Object.assign(new Error('kill ESRCH'), { code: 'ESRCH' }); };
  for (const target of ['pid', 'group', 'both']) {
    const kill = t => {
      if ((target === 'pid' && t < 0) || (target === 'group' && t > 0)) esrch();
    };
    const rows = () => [[4242, 4242, 501, 'unrelated session'], [4243, 4242, 501, 'unrelated worker'],
      [5000, 5000, 501, `node ${marker}`]];
    assert.equal(sessionAbsent(4242, { marker, kill, rows, uid: 501 }), true, `${target}: no matching session command`);
  }
});

test('PTY teardown probe: a marked PID or group member still fails the wait after a successful kill probe', async () => {
  const marker = 'pty-teardown-surviving-session';
  for (const survivor of [[4242, 5000, 501, `node ${marker}`], [4300, 4242, 501, `zsh ${marker}`]]) {
    const absent = () => sessionAbsent(4242, { marker, kill: () => {}, rows: () => [survivor], uid: 501 });
    assert.equal(absent(), false, 'the marked session survives');
    await assert.rejects(waitSessionAbsent(4242, marker, absent, 1), /survived teardown/);
  }
  assert.throws(() => sessionAbsent(4242, { marker, kill: () => {}, rows: () => { throw new Error('ps failed'); } }),
    /ps failed/, 'a failed process-table query cannot prove absence');
});

test('PTY teardown probe: a session left alive still fails', { skip: process.platform === 'win32' }, async t => {
  const marker = `pty-teardown-live-${process.pid}`;
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)', marker], { detached: true, stdio: 'ignore' });
  t.after(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ } });
  await new Promise((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject); });
  assert.equal(sessionAbsent(child.pid, { marker }), false, 'a live session and its group are present');
  await assert.rejects(waitSessionAbsent(child.pid, marker, undefined, 3), /survived teardown/);
  process.kill(-child.pid, 'SIGKILL');
  await waitSessionAbsent(child.pid, marker);
});

// BF-MVEPBTQN4A6M: kill a writing session while its children keep entering exec.
// Keep an independent PID record so a failed assertion or driver timeout still
// cleans up the whole session before removing its scratch directory.
async function ptyTeardownRun(t, harness, attempt) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'pty-teardown-')));
  const pty = ptyRunFixture(base);
  const pidFile = join(base, 'session.pid');
  const marker = `pty-teardown-${harness}-${process.pid}-${attempt}`;
  let pid;
  const waitAbsent = () => waitSessionAbsent(pid, marker);
  t.after(async () => {
    try {
      pid ??= existsSync(pidFile) ? Number(read(pidFile).trim()) : undefined;
      if (pid) {
        try { process.kill(-pid, 'SIGKILL'); }
        catch (error) { if (error.code !== 'ESRCH') throw error; }
        await waitAbsent();
      }
    } finally { pty.cleanup(); }
  });
  // Release the real parent-side fork only after all workers acknowledge
  // startup, then put real echo on the master immediately before SIGKILL.
  // Neither PTY reads nor waitpid are replaced with a fake.
  writeFileSync(join(base, 'sitecustomize.py'), `import os, pty, select, signal, time
read, kill, killpg = os.read, os.kill, os.killpg
fork = pty.fork
master = None
def ready_fork():
    pid, fd = fork()
    if pid:
        deadline = time.monotonic() + 8
        while not os.path.exists(os.environ['PTY_READY_FILE']):
            if time.monotonic() >= deadline:
                killpg(pid, signal.SIGKILL)
                raise AssertionError('fixture workers did not become ready')
            time.sleep(0.01)
        with open(os.environ['PTY_STARTED_FILE'], 'w') as started:
            started.write(str(time.time()))
    return pid, fd
def remember_master(fd, count):
    global master
    master = fd
    return read(fd, count)
def unread_echo(send, pid, sig):
    if sig == signal.SIGKILL and master is not None:
        os.write(master, b'PTY_TEARDOWN_UNREAD')
        assert select.select([master], [], [], 1)[0], 'terminal did not echo teardown input'
    return send(pid, sig)
os.read = remember_master
os.kill = lambda pid, sig: unread_echo(kill, pid, sig)
os.killpg = lambda pid, sig: unread_echo(killpg, pid, sig)
pty.fork = ready_fork
`);
  const script = `command sleep ${attempt === 0 ? 0.75 : 0}
trap '' HUP INT TERM
print -r -- $$ > ${JSON.stringify(pidFile)}
for worker in {1..8}; do
  { print ready > ${JSON.stringify(base)}/worker-$worker; while :; do /usr/bin/true; done; : ${marker} } &
done
for worker in {1..8}; do
  gate_deadline=$(( SECONDS + 120 ))
  while [[ ! -f ${JSON.stringify(base)}/worker-$worker ]]; do
    [[ -d ${JSON.stringify(base)} ]] && (( SECONDS < gate_deadline )) || exit 1
    sleep 0.01
  done
  [[ -d ${JSON.stringify(base)} ]] || exit 1
done
print PTY_FIXTURE_READY
print ready > ${JSON.stringify(join(base, 'ready'))}
while :; do print -n .; /usr/bin/true; done`;
  const args = harness === 'pty-run'
    ? [join(ROOT, 'tests/helpers/pty-run.py'), 'PTY_FIXTURE_READY', 'o', 'zsh', '-f', '-c', script]
    : ['-c', PTY, JSON.stringify({ script, keys: [], timeout: 0.5, env: { TMPDIR: base } })];
  const started = Date.now();
  const result = await new Promise((resolve, reject) => {
    const child = spawn('python3', args, {
      env: pty.env(childEnv({ TERM: 'xterm-256color', OPS_PTY_TIMEOUT: '0.5', PYTHONPATH: base,
        PTY_READY_FILE: join(base, 'ready'), PTY_STARTED_FILE: join(base, 'started') })),
      timeout: 10000, killSignal: 'SIGKILL',
    });
    let stdout = '', stderr = '';
    child.stdout.on('data', d => { stdout += d; });
    child.stderr.on('data', d => { stderr += d; });
    child.on('error', reject);
    child.on('close', (status, signal) => resolve({ status, signal, stdout, stderr, ms: Date.now() - started }));
  });
  pid = Number(read(pidFile).trim());
  assert.ok(Number.isInteger(pid) && pid > 1, 'the actual PTY session published its PID');
  return { ...result, teardownMs: Date.now() - Number(read(join(base, 'started'))) * 1000, waitAbsent };
}

for (const harness of ['pty-run', 'ops-ui']) {
  test(`PTY teardown: ${harness} reports its deadline and reaps a writing session killed mid-exec`, { skip: NO_PTY }, async t => {
    for (let attempt = 0; attempt < 4; attempt++) {
      const r = await ptyTeardownRun(t, harness, attempt);
      assert.equal(r.status, harness === 'pty-run' ? 124 : 1, `${r.ms} ms, signal ${r.signal}: ${r.stderr}`);
      if (harness === 'ops-ui') assert.match(r.stderr, /PTY deadline exceeded/);
      assert.match(r.stdout, /PTY_FIXTURE_READY/);
      assert.ok(r.teardownMs < 6000, `deadline plus bounded teardown exceeded: ${r.teardownMs} ms`);
      await r.waitAbsent();
    }
  });
}

test('menu fixture reads only its own runs: inherited PTY environment', { skip: NO_PTY }, (t) => {
  const fx = zshFixture(t);
  fixtureChainRun(join(fx.main, '.orbit', 'chain'), FIXTURE_RUN);
  const r = onTty(t, `cd ${JSON.stringify(fx.main)}; _orbit_load ${JSON.stringify(fx.main)}; node ${JSON.stringify(join(OPS, 'chain_watch.mjs'))}`, [], fx.env);
  assert.ok(!r.out.includes(LIVE_RUN_SENTINEL), r.out);
  assert.ok(r.out.includes(FIXTURE_RUN), r.out);
});

// A lost key or a killed child used to look like a successful PTY run.
test('R2: PTY fixture reports a missing readiness prompt instead of silently discarding a key', { skip: NO_PTY }, (t) => {
  assert.throws(() => onTty(t, 'print FINISHED', [[0, 'x', 'NEVER READY']]), /undelivered.*NEVER READY/s);
});

test('R2: PTY fixture reports a failed child even when it printed expected output', { skip: NO_PTY }, (t) => {
  assert.throws(() => onTty(t, 'print FINISHED; exit 7'), /child exit.*7/s);
});

test('R2: PTY fixture reports a deadline instead of accepting partial output', { skip: NO_PTY }, (t) => {
  assert.throws(() => onTty(t, 'print STARTED; sleep 60', [], {}, { timeout: 0.2 }), /PTY deadline exceeded/);
});

// A main checkout with a real origin: push(n) lands n commits on origin/staging from another clone.
function originFixture(t) {
  const fx = zshFixture(t);
  const git = (...a) => {
    const r = spawnExited('git', a, { env: fx.env, encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`);
    return r.stdout.trim();
  };
  const origin = join(fx.base, 'origin.git'), other = join(fx.base, 'other');
  git('init', '-q', '--bare', '-b', 'staging', origin); hermeticGit(origin);
  git('-C', fx.main, 'remote', 'set-url', 'origin', origin);
  git('-C', fx.main, 'push', '-q', 'origin', 'staging');
  git('-C', fx.main, 'fetch', '-q', 'origin');
  git('clone', '-q', '--no-hardlinks', '-b', 'staging', origin, other); hermeticGit(other);
  const push = (n) => { for (let i = 0; i < n; i++) git('-C', other, 'commit', '-q', '--allow-empty', '-m', `incoming ${i}`); git('-C', other, 'push', '-q', 'origin', 'staging'); };
  return { ...fx, git, push };
}

test('menu state: menu.gen is replaced whole, never truncated in place', () => {
  const state = menuBody('_ops_menu_state');
  assert.doesNotMatch(state, />\s*"\$c\/menu\.gen"/, 'unlocked readers must never see a truncated generation');
  assert.match(state, /print -r -- .* > "\$t\.gen" && mv -f "\$t\.gen" "\$c\/menu\.gen"/,
    'publish the complete generation by renaming a temporary file in the cache directory');
  assert.match(state, /t=\$\(mktemp "\$c\/\.menu\.XXXXXX"\)/, 'the temporary file shares the destination filesystem');
});

test('menu state: a missing menu.gen defaults to generation 0 before publishing', { skip: NO_ZSH }, t => {
  const fx = zshFixture(t), c = join(fx.base, 'cache');
  mkdirSync(c);
  assert.equal(existsSync(join(c, 'menu.gen')), false);
  const r = fx.run('_ops_menu_state "$CACHE" >/dev/null; print -r -- "GEN=$(<"$CACHE/menu.gen")"', { CACHE: c });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^GEN=1$/m, 'the first publication increments the missing generation from 0 to 1');
});

const PANE_PUBLISHERS = [
  ['_ops_mq_put', 'mq'], ['_ops_tokens_put', 'tokens'],
  ['_ops_einstein_put', 'einstein'], ['_ops_load_put', 'load'],
];

test('pane generations: counters are replaced whole, never truncated in place', async t => {
  for (const [publisher, pane] of PANE_PUBLISHERS) await t.test(publisher, () => {
    const body = menuBody(publisher), counter = `gen.__${pane}__`;
    assert.doesNotMatch(body, new RegExp(`>\\s*"\\$c/${counter.replace('.', '\\.')}"`),
      `${publisher}: unlocked readers must never see a truncated generation`);
    const temporary = `\\$c/\\.${pane}\\.gen\\.tmp`;
    assert.match(body, new RegExp(`print -r -- .* > "${temporary}" && mv -f "${temporary}" "\\$c/${counter.replace('.', '\\.')}"`),
      `${publisher}: publish the complete counter by renaming a temporary file in the cache directory`);
  });
});

for (const [publisher, pane] of PANE_PUBLISHERS) {
  test(`pane generations: ${publisher} defaults missing to 0 and increments only changed panes`, { skip: NO_ZSH }, t => {
    const fx = zshFixture(t), c = join(fx.base, 'cache');
    mkdirSync(c);
    const counter = join(c, `gen.__${pane}__`);
    assert.equal(existsSync(counter), false);
    // Control rendered bytes, not timing. Run the real publisher and PROGRAMS viewport clamp;
    // stub unrelated rendering/row updates so every pane gets identical input transitions.
    const r = fx.run(`
      _ops_preview() { print -r -- "$PANE_TEXT"; }
      _ops_menu_state() { return 0; }
      _ops_state_request() { [[ $2 == wrap ]] || return 1; cp "$1/.batch.tmp" "$1/.batch.wrapped"; }
      node() {
        [[ $1 == "$OPS_DIR/einstein_view.mjs" ]] || return 1
        print -r -- "$PANE_TEXT"
      }
      for PANE_TEXT in first first changed changed; do
        ${publisher} "$CACHE" ready || exit 1
        print -r -- "$(<"$CACHE/gen.__${pane}__")|$(<"$CACHE/pane.__${pane}__")"
      done
    `, { CACHE: c });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, '');
    assert.deepEqual(r.stdout.trim().split('\n'), ['1|first', '1|first', '2|changed', '2|changed'],
      'first publication starts at 1; each changed pane increments once; unchanged panes retain their counter');
    assert.equal(read(counter), '2\n', 'the published counter is complete');
  });
}

test('pull row flashes in MAINTAIN while only behind, static when current or carrying local commits', () => {
  const rows = (b, a, lit) => actionRows(view(['rows', String(b), String(a), lit]).stdout.split('\n').filter(Boolean));
  assert.deepEqual(rows(0, 0, 'on').map(r => r.split('\t')[0]), ['__home__', ...ROW_KEYS]);
  const [on, off] = [rows(3, 0, 'on'), rows(3, 0, 'off')];
  const pull = rows => rows.find(r => r.startsWith('__pull__\t'));
  assert.notEqual(pull(on), pull(off));
  assert.ok(pull(on).includes('\x1b[1;7;36m') && !pull(off).includes('\x1b[1;7;36m'));
  assert.match(plain(pull(on)), /PULL staging · 3 behind origin\/staging/);
  assert.deepEqual(on.filter(r => !r.startsWith('__pull__')), off.filter(r => !r.startsWith('__pull__')));
  assert.deepEqual(rows(0, 0, 'on'), rows(0, 0, 'off'));
  assert.match(plain(pull(rows(0, 0, 'on'))), /PULL staging · up to date/);
  assert.deepEqual(rows(2, 1, 'on'), rows(2, 1, 'off'));
  assert.match(plain(pull(rows(2, 1, 'on'))), /1 local commit\(s\): cannot fast-forward/);
  // the tick: alternate the frames while menu.flash is there; otherwise reload once per new generation
  const c = mkdtempSync(join(tmpdir(), 'ops-ui-tick-'));
  try {
    writeFileSync(join(c, 'menu.gen'), '1\n'); writeFileSync(join(c, 'menu.seen'), '1\n');
    assert.equal(view(['tick', c]).stdout, '', 'nothing to flash, nothing new: no action');
    writeFileSync(join(c, 'menu.flash'), '');
    const ticks = [1, 2, 3, 4].map(() => view(['tick', c]).stdout.trim());
    assert.deepEqual(ticks, [`reload-sync(cat '${c}/menu.on')`, `reload-sync(cat '${c}/menu.off')`, `reload-sync(cat '${c}/menu.on')`, `reload-sync(cat '${c}/menu.off')`]);
    rmSync(join(c, 'menu.flash'));
    writeFileSync(join(c, 'menu.gen'), '2\n');   // a re-check found it up to date
    assert.equal(view(['tick', c]).stdout.trim(), `reload-sync(cat '${c}/menu.on')`, 'the quiet row replaces the flashing one');
    assert.equal(view(['tick', c]).stdout, '');
  } finally { rmSync(c, { recursive: true, force: true }); }
  // the menu re-checks origin/staging while it stays open, at least as often as the tab badge (300 s)
  assert.ok(Number(MENU.match(/^_OPS_RECHECK=(\d+)/m)?.[1]) <= 300);
  const build = menuBody('_ops_cache_build');
  assert.match(build, /remote_gap = _OPS_RECHECK \* 1000/);
  assert.match(build, /now - remote_done_at >= remote_gap/);
  assert.match(menuBody('_ops_remote_collect'), /git -C "\$ORBIT_MAIN" fetch -q origin "\$ORBIT_BASE"/);
  assert.match(menuBody('_ops_remote_collect'), /_ops_menu_state "\$c"/, 'redraws after each successful fetch');
  assert.match(MENU, /--bind="every\(\$_OPS_TICK\):bg-transform:sh \$\{\(q\)OPS_DIR\}\/ops_view\.sh tick \$\{\(q\)_OPS_CACHE\} \{1\} \{\*f\}"/);
});

test('pull row flashes: the menu state follows behind, up to date and local commits, and a re-check while open finds new commits', { skip: NO_ZSH }, async (t) => {
  const fx = originFixture(t);
  const state = () => {
    // the lit frame differs from the unlit one only in colour, which ops selects for the cache (FORCE_COLOR)
    const r = fx.run('c=$(mktemp -d); _ops_menu_state $c; print -r -- "flash=$([[ -f $c/menu.flash ]] && print 1 || print 0)"; grep __pull__ $c/menu.on; grep __pull__ $c/menu.off; rm -rf $c', { FORCE_COLOR: '1' });
    assert.equal(r.status, 0, r.stderr);
    const [behind, flash, on, off] = r.stdout.split('\n');
    return { behind, flash, on: plain(on), off: plain(off), lit: on !== off };
  };
  fx.push(2); fx.git('-C', fx.main, 'fetch', '-q', 'origin');
  const behind = state();
  assert.equal(behind.behind, '2'); assert.equal(behind.flash, 'flash=1'); assert.equal(behind.lit, true);
  assert.match(behind.on, /PULL staging · 2 behind/);
  fx.git('-C', fx.main, 'merge', '-q', '--ff-only', 'origin/staging');
  const quiet = state();
  assert.equal(quiet.flash, 'flash=0'); assert.equal(quiet.lit, false); assert.match(quiet.on, /up to date/);
  fx.git('-C', fx.main, 'commit', '-q', '--allow-empty', '-m', 'local');
  const ahead = state();
  assert.equal(ahead.flash, 'flash=0', 'local commits never flash'); assert.equal(ahead.lit, false); assert.match(ahead.on, /1 local commit\(s\)/);
  fx.git('-C', fx.main, 'reset', '-q', '--hard', 'origin/staging');
  // open the cache (as the menu does), land a commit on origin, and wait for the re-check to see it
  const r = fx.run([
    '_OPS_RECHECK=1; _ops_cache_start; c=$_OPS_CACHE; b=$_OPS_BUILDER; g0=$(<$c/menu.gen)',
    `git -C ${JSON.stringify(join(fx.base, 'other'))} commit -q --allow-empty -m late && git -C ${JSON.stringify(join(fx.base, 'other'))} push -q origin staging`,
    'for i in {1..120}; do [[ -f $c/menu.flash ]] && break; sleep 0.25; done',
    // menu.flash precedes the generation rename; read the completed publication under its lock.
    'zmodload zsh/system; zsystem flock -f menu_lock "$c/.menu.lock" || exit 1',
    'print -r -- "gen=$g0>$(<$c/menu.gen) flash=$([[ -f $c/menu.flash ]] && print 1)"; grep __pull__ $c/menu.on',
    'zsystem flock -u "$menu_lock"',
    '_ops_cache_stop; sleep 0.3; print -r -- "gone=$([[ -d $c ]] || print 1) dead=$(kill -0 $b 2>/dev/null || print 1)"',
  ].join('\n'));
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /flash=1\n/, `the open menu found the new commit: ${r.stdout}`);
  assert.match(plain(r.stdout), /PULL staging · 1 behind/);
  const [g0, g1] = r.stdout.match(/gen=(\d+)>(\d+)/).slice(1).map(Number);
  assert.ok(g1 > g0, 'a new rows generation, so the tick reloads');
  assert.match(r.stdout, /gone=1 dead=1/, 'closing the menu stops the re-checks and removes the cache');
});

test('grouped menu state passes the home-relative checkout through the real zsh cache assembly', { skip: NO_ZSH }, t => {
  const fx = originFixture(t);
  const r = fx.run('COLUMNS=400; c=$(mktemp -d); _ops_menu_state "$c"; cat "$c/menu.on"; rm -rf "$c"', { HOME: fx.base });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(plain(r.stdout).includes(`PULL staging · up to date with origin/staging · ~${fx.main.slice(fx.base.length)}`), r.stdout);
});

test('completion toast: the action, its result and elapsed time; success returns at once, failure says FAILED with the code', () => {
  const toast = (...a) => plain(view(['toast', ...a]).stdout).trim();
  assert.equal(toast('PULL staging', '0', '4', 'pulled 2 commit(s)'), '▌ ✓ PULL staging  pulled 2 commit(s) · 4s');
  assert.equal(toast('MINT', '0', '75'), '▌ ✓ MINT  done · 1m 15s');
  assert.equal(toast('CLEAN UP', '3', '12', 'fetch failed'), '▌ ✗ CLEAN UP FAILED  exit 3 · 12s\n▌ fetch failed');
  assert.equal(toast('BACKLOG', '0', '2', 'cancelled'), '▌ ↩ BACKLOG · cancelled · 2s');
  // every action row runs through _ops_run (log and toast); WORKTREES is a viewer (its c key runs CLEAN UP
  // through _ops_run, ops-worktrees.test.mjs) and TERMINAL leaves
  assert.match(MENU, /^ {4}__worktrees__\) _wt_view ;;/m);
  for (const [key, label, fn] of [['__pull__', '"PULL \\$ORBIT_BASE"', '_ops_pull'], ['__brainstorm__', "'SEEDLING \\(brainstorm\\)'", '_wt_brainstorm'],
    ['__backlog__', 'BACKLOG', '_ops_backlog'], ['__refresh__', 'REFRESH', '_ops_refresh']]) {
    assert.match(MENU, new RegExp(`^ {4}${key}\\) _ops_run ${label} ${fn} ;;$`, 'm'), `${key} ends in the toast`);
  }
  const toastFn = menuBody('_ops_toast');
  assert.match(toastFn, /if \(\( \$2 != 0 \)\) \|\| \[\[ \$5 == failed \]\]; then[\s\S]*press any key for the menu[\s\S]*read -s -k 1 k[\s\S]*fi/, 'only a failure waits, for a key');
  assert.doesNotMatch(toastFn, /read -s -t|back to the menu in/, 'no countdown');
  assert.doesNotMatch(MENU, /_OPS_TOAST_SECS/, 'no countdown length');
  assert.doesNotMatch(MENU, /press any key to go back/, 'no key needed after a success any more');
  // the seconds: two whole EPOCHSECONDS readings made a near-instant action read 1s across a second boundary
  const run = menuBody('_ops_run');
  assert.ok(run.includes('t0=$EPOCHREALTIME') && run.includes('local -i secs') && run.includes('secs=$(( EPOCHREALTIME - t0 ))'), 'measured once, on the real clock, cut to whole seconds');
  assert.equal(run.match(/"\$secs"/g)?.length, 3, 'the log line, the toast and the header line show the same seconds');
  assert.doesNotMatch(run, /EPOCHSECONDS - t0/);
});

test('result line: the header line repeats the toast\'s mark, result and seconds, with the time and the a hint', () => {
  const last = (...a) => plain(view(['last', ...a]).stdout).trim();
  // the toast's fixture arguments, each with an outcome and the time it finished
  assert.equal(last('PULL staging', '0', '4', 'pulled 2 commit(s)', '', '12:04'), '✓ PULL staging · pulled 2 commit(s) · 4s · 12:04   a: history');
  assert.equal(last('MINT', '0', '75', '', '', '09:08'), '✓ MINT · done · 1m 15s · 09:08   a: history');
  assert.equal(last('CLEAN UP', '3', '12', 'fetch failed', '', '09:05'), '✗ CLEAN UP FAILED · exit 3 · fetch failed · 12s · 09:05   a: history');
  assert.equal(last('BACKLOG', '0', '2', 'cancelled', '', '09:06'), '↩ BACKLOG · cancelled · 2s · 09:06   a: history');
  assert.equal(last('BACKLOG', '0', '2', 'not dispatched: busy', 'not-performed', '09:07'), '○ BACKLOG · not dispatched: busy · 2s · 09:07   a: history');
  assert.equal(last('REFRESH', '0', '1', 'boom', 'failed', '09:09'), '✗ REFRESH FAILED · exit 0 · boom · 1s · 09:09   a: history');
  // the same colours as the toast, and the hint dim
  const raw = (...a) => view(['last', ...a]).stdout;
  assert.ok(raw('PULL staging', '0', '4', 'x', '', '12:04').startsWith('\x1b[1;32m✓'), 'success green');
  assert.ok(raw('CLEAN UP', '3', '12', 'x', '', '12:04').startsWith('\x1b[1;38;2;255;158;100m✗'), 'failure amber');
  assert.ok(raw('B', '0', '2', 'x', 'not-performed', '12:04').startsWith('\x1b[38;2;224;175;104m○'), 'not performed yellow');
  assert.ok(raw('B', '0', '2', 'cancelled', '', '12:04').startsWith('\x1b[38;2;115;122;162m↩'), 'cancelled dim');
  assert.match(raw('M', '0', '1', '', '', '12:04'), /\x1b\[38;2;115;122;162m· 1s · 12:04 {3}a: history\x1b\[0m\n$/, 'the hint dim, one line');
  // the wiring: _ops_run keeps the toast's arguments and the time, _ops_cache_start writes the line under the
  // wordmark, and a fresh ops starts with none
  const run = menuBody('_ops_run');
  assert.ok(run.includes(`_OPS_LAST=("$label" "$rc" "$secs" "$result" "$outcome" "$(strftime '%H:%M' $EPOCHSECONDS)")`), '_ops_run records the arguments');
  assert.ok(run.indexOf('_OPS_LAST=(') < run.indexOf('_ops_toast "$label"'), 'with every toast');
  assert.match(menuBody('_ops_cache_start'), /header\n {4}if \(\( \$#_OPS_LAST \)\); then sh "\$OPS_DIR\/ops_view\.sh" last "\$\{_OPS_LAST\[@\]\}"; fi\n {2}\} > "\$_OPS_CACHE\/header"/);
  const ops = menuBody('ops');
  assert.ok(ops.indexOf('_OPS_LAST=()') > 0 && ops.indexOf('_OPS_LAST=()') < ops.indexOf('while true'), 'reset once per call of ops, not per reopen');
});

test('result line: after an action the reopened header carries its line; a fresh ops has none (delayed action)', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t);
  const started = Date.now();
  const r = fx.run([
    '_ops_toast() { print -r -- "TOAST=$1 secs=$3"; }',
    "delayed_result() { sleep 1.1; ops_result \"$@\"; }",   // clock-allow: the action spans a whole second so the header reads 1s; the bound above is the test's own elapsed time
    "_ops_cache_start; print -r -- \"H0=[$(<$_OPS_CACHE/header)]\"; _ops_cache_stop",
    "_ops_run 'PULL staging' delayed_result 'pulled 2 commit(s)'",
    "_ops_cache_start; print -r -- \"H1=[$(<$_OPS_CACHE/header)]\"; _ops_cache_stop",
    "_ops_run 'CLEAN UP' sh -c 'exit 3'",
    "_ops_cache_start; print -r -- \"H2=[$(<$_OPS_CACHE/header)]\"; _ops_cache_stop",
  ].join('\n'));
  assert.equal(r.status, 0, r.stderr);
  const wordmark = read(join(ROOT, 'assets/wordmark.txt')).trimEnd();
  const branded = plain(r.stdout);
  for (const key of ['H0', 'H1', 'H2']) assert.ok(branded.includes(wordmark.trim().split('\n')[0]), key);
  const out = branded.replace(/ *[█▀▄][^\n\]]*/g, '').replace(/\[\n+/g, '[');
  assert.match(out, /H0=\[\]/, 'no action yet: wordmark only');
  const elapsed = '(?:(\\d+)m )?(\\d+)s';
  const expectedHeaders = [
    ['H1', '✓ PULL staging · pulled 2 commit\\(s\\)', 'PULL staging', 1],
    ['H2', '✗ CLEAN UP FAILED · exit 3', 'CLEAN UP', 0],
  ];
  for (const [key, result, label, minimum] of expectedHeaders) {
    const match = out.match(new RegExp(`${key}=\\[${result} · ${elapsed} · \\d\\d:\\d\\d {3}a: history\\]`));
    assert.ok(match, `latest result and elapsed time: ${out}`);
    const seconds = Number(match[1] || 0) * 60 + Number(match[2]);
    assert.ok(seconds >= minimum && seconds <= Math.ceil((Date.now() - started) / 1000), 'elapsed duration bounds');
    assert.ok(out.includes(`TOAST=${label} secs=${seconds}\n`), 'header repeats the toast duration');
    const loggedSeconds = read(fx.env.OPS_ACTIVITY_LOG).split('\n').find(line => line.startsWith('■\t') && line.split('\t')[2] === label)?.split('\t')[4];
    assert.equal(Number(loggedSeconds), seconds, 'activity log agrees with the header');
  }
  // a fresh ops: fzf (faked) records the header it was given; the last call's result is not carried over
  fakeBin(fx.bin, 'fzf', `const fs = require('fs'); fs.appendFileSync(process.env.HEADERS, process.argv.filter((a) => a.startsWith('--header=')).join('\\n') + '\\n'); process.exit(130);`);
  const headers = join(fx.base, 'headers');
  const o = fx.run("_OPS_LAST=(MINT 0 1 minted '' 12:00); ops", { HEADERS: headers });
  assert.equal(o.status, 0, o.stderr);
  const seen = plain(read(headers));
  assert.ok(seen.includes(wordmark.trim().split('\n')[0]), 'the real menu passes the centred wordmark');
  assert.doesNotMatch(seen, /main checkout:/);
  assert.equal(seen.split(wordmark.trim().split('\n')[0]).length - 1, 1, 'one wordmark per header');
  assert.doesNotMatch(seen, /MINT|a: history/, `a fresh ops starts with no result line: ${seen}`);
  writeFileSync(headers, '');
  const narrow = fx.run('COLUMNS=24; ops', { HEADERS: headers });
  assert.equal(narrow.status, 0, narrow.stderr);
  assert.equal(read(headers).trim(), '', 'the narrow empty header is omitted');
  assert.deepEqual(agentsCalls(fx), [], 'ops kept the stubs: no real claude agents --json ran');
});

test('D5 cleanup result crosses the execute shell', { skip: NO_ZSH }, async (t) => {
  for (const fail of [false, true]) await t.test(fail ? 'failure acknowledges and crosses back' : 'completed cleanup crosses back', (t) => {
    const fx = zshFixture(t);
    // Only fixture probes/action inputs are substituted; the picker, binding, runner, toast and cache are real.
    appendFileSync(fx.env.OPS_TEST_STUBS, [
      '_wt_view_rows() { print -r -- "fixture row"; }',
      `_wt_clean() { ops_result 'fixture cleanup result'; return ${fail ? 3 : 0}; }`,
      'read() { [[ "$*" == "-s -k 1 k" ]] && { print -r -- ACK >> "$ACKS"; return 0; }; builtin read "$@"; }',
      '',
    ].join('\n'));
    fakeBin(fx.bin, 'fzf', `
      const fs = require('fs'), cp = require('child_process');
      const args = process.argv.slice(2);
      const binding = args.find(a => a.startsWith('--bind=c:execute('));
      if (binding) {
        const command = binding.slice('--bind=c:execute('.length).split(')+reload-sync(')[0];
        const r = cp.spawnSync('zsh', ['-f', '-c', command], { encoding: 'utf8' });
        fs.writeFileSync(process.env.CHILD_RESULT, JSON.stringify({ status: r.status, stdout: r.stdout, stderr: r.stderr }));
      } else fs.appendFileSync(process.env.HEADERS, args.filter(a => a.startsWith('--header=')).join('\\n'));
      process.exit(130);
    `);
    const headers = join(fx.base, 'headers'), childResult = join(fx.base, 'child-result'), acks = join(fx.base, 'acks');
    const r = fx.run([
      "_ops_run 'PULL staging' ops_result 'pulled fixture'",
      '_wt_view',
      '_ops_cache_start; print -r -- "PARENT=[$(<$_OPS_CACHE/header)]"; _ops_cache_stop',
      'ops',
    ].join('\n'), { OPS_ASSUME_TTY: '1', HEADERS: headers, CHILD_RESULT: childResult, ACKS: acks });
    assert.equal(r.status, 0, r.stderr);
    const child = JSON.parse(read(childResult));
    assert.equal(child.status, fail ? 3 : 0, child.stderr);
    assert.match(plain(child.stdout), fail ? /CLEAN UP FAILED.*exit 3/ : /CLEAN UP.*fixture cleanup result/);
    assert.equal(existsSync(acks), fail, 'only failure requests acknowledgement');
    const parent = plain(r.stdout).split('PARENT=')[1];
    assert.match(parent, fail ? /✗ CLEAN UP FAILED · exit 3 · fixture cleanup result/ : /✓ CLEAN UP · fixture cleanup result/);
    assert.doesNotMatch(parent, /PULL staging/);
    assert.match(parent, /a: history/);
    assert.doesNotMatch(plain(read(headers)), /CLEAN UP|PULL staging|a: history/, 'a fresh ops has no last result');
    const log = read(fx.env.OPS_ACTIVITY_LOG);
    assert.match(log, /■\t[^\n]+\tPULL staging\t0\t/);
    assert.match(log, new RegExp(`■\\t[^\\n]+\\tCLEAN UP\\t${fail ? 3 : 0}\\t\\d+\\tfixture cleanup result`));
    assert.deepEqual(agentsCalls(fx), []);
  });
});

// BF-MVHDYJN6V8F4: ops re-sources agents.zsh at the top of every loop (and its menu's builders and bindings
// source it again), which redefined run's stubs, so the operator's real `claude agents --json` (_bg_sessions)
// ran under the fixture. The stubs load from OPS_TEST_STUBS as agents.zsh's last step, so they hold.
test('zshFixture stubs: they hold across ops re-sourcing agents.zsh, so no real claude agents --json runs, and a failing claude does not stop the menu', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t);
  fakeBin(fx.bin, 'claude', LOGGER('claude', 1));
  const r = fx.run([
    'ops; print -r -- "ops-rc=$?"',
    '_bg_sessions; print -r -- "stub-rc=$?"',   // the real one calls claude; ops's re-source left this shell's copy in place
    'source "$OPS_DIR/agents.zsh"; _bg_sessions; print -r -- "resourced-rc=$?"',
  ].join('\n'), { OPS_ASSUME_TTY: '1' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^ops-rc=0$/m, r.stdout);
  assert.equal(fx.calls('fzf').length, 1, 'ops opened its menu');
  assert.match(r.stdout, /^stub-rc=0\nresourced-rc=0$/m, 'every stubbed probe answered from its stub');
  assert.deepEqual(agentsCalls(fx), [], 'no real claude agents --json ran');
});

test('zshFixture stubs: the clean-up pane never runs agent_holds.mjs, including after ops re-sources agents.zsh', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t);
  fakeBin(fx.bin, 'node', `
const fs = require('fs');
const args = process.argv.slice(2);
if (args[0] === ${JSON.stringify(join(OPS, 'agent_holds.mjs'))}) {
  fs.appendFileSync(process.env.OPS_LOG, JSON.stringify({ tool: 'agent_holds', argv: args }) + '\\n');
}
const r = require('child_process').spawnSync(process.execPath, args, { stdio: 'inherit' });
process.exit(r.status ?? 1);
`);
  const r = fx.run([
    'ops; print -r -- "ops-rc=$?"',
    '_ops_preview __worktrees__; print -r -- "pane-rc=$?"',
    'source "$OPS_DIR/agents.zsh"; _ops_preview __worktrees__; print -r -- "resourced-pane-rc=$?"',
  ].join('\n'), { OPS_ASSUME_TTY: '1' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^ops-rc=0$/m, r.stdout);
  assert.equal(fx.calls('fzf').length, 1, 'ops opened its menu');
  assert.match(r.stdout, /^pane-rc=0$/m, r.stdout);
  assert.match(r.stdout, /^resourced-pane-rc=0$/m, r.stdout);
  assert.deepEqual(fx.calls('agent_holds'), [], 'no real agent_holds.mjs ran');
});

// Trace actual wait requests at the toast boundary. Wall time includes scheduler delays and
// three logging processes, so it cannot tell a countdown from a descheduled successful action.
const TRACE_TOAST_WAITS = `
functions[_fixture_toast]=$functions[_ops_toast]
_ops_toast() {
  local toast_label=$1
  _fixture_toast "$@"
  print -r -- "RETURN=$1 key=$([[ -f $TMPDIR/key-0 ]] && print sent || print absent)"
}
read() {
  local blocking=0 rc
  if [[ -n $toast_label && "$*" != '-s -t 0 -k 1 k' ]]; then
    blocking=1; print; print -r -- "WAIT=$toast_label read $*"
  fi
  builtin read "$@"
  rc=$?
  (( blocking )) && print -r -- "READ=$toast_label key=$k rc=$rc"
  return $rc
}
sleep() {
  [[ -n $toast_label ]] && print -r -- "WAIT=$toast_label sleep $*"
  command sleep "$@"
}
`;

test('completion toast: a success returns to the menu at once, a failure waits for a key', { skip: NO_PTY }, (t) => {
  const { out } = onTty(t, [
    TRACE_TOAST_WAITS,
    "_ops_run 'PULL staging' print -r -- fetched",
    '_ops_run MINT ops_result cancelled',
    "_ops_run BACKLOG ops_result --outcome not-performed 'not dispatched'",
    "_ops_run 'CLEAN UP' false; print ACTION_RC=$?",
  ].join('\n'), [[0.1, 'x', 'press any key for the menu']]);
  assert.match(out, /▌ ✓ PULL staging {2}done · \d+s/);
  assert.match(out, /▌ ↩ MINT · cancelled · \d+s/);
  assert.match(out, /▌ ○ BACKLOG · not dispatched · \d+s/);
  assert.doesNotMatch(out, /back to the menu in|any key now/, 'no countdown');
  for (const label of ['PULL staging', 'MINT', 'BACKLOG']) {
    assert.ok(out.includes(`RETURN=${label} key=absent`), `${label} returns without input: ${out}`);
  }
  assert.match(out, /▌ ✗ CLEAN UP FAILED {2}exit 1 · \d+s/);
  assert.deepEqual(out.match(/^WAIT=.*$/gm), ['WAIT=CLEAN UP read -s -k 1 k'], 'only failure requests a wait; success never sleeps or blocks for input');
  assert.ok(out.includes('READ=CLEAN UP key=x rc=0'), 'failure consumes its prompted key before returning');
  assert.match(out, /ACTION_RC=1/, 'the action failure is preserved');
});

// Disable only the datetime parameter features, keeping the real strftime builtin. Advancing
// the clock when the action restores its tty exercises the real _ops_run subtraction and integer
// conversion, independent of process startup or scheduler latency. EPOCHSECONDS deliberately crosses
// a boundary too: subtracting whole timestamps instead would give 1, 2, 2 rather than 0, 1, 2.
for (const [end, seconds] of [['124.25', 0], ['125.749', 1], ['125.75', 2]]) {
  test(`completion toast: elapsed clock 123.75 to ${end} reports ${seconds}s in toast and identity-bearing log`, { skip: NO_PTY }, (t) => {
    const { out, base } = onTty(t, [
      'zmodload -F zsh/datetime -p:EPOCHREALTIME -p:EPOCHSECONDS',
      'EPOCHREALTIME=123.75; EPOCHSECONDS=123',
      `stty() { command stty "$@"; local rc=$?; if [[ $1 != -g ]]; then EPOCHREALTIME=${end}; EPOCHSECONDS=${Math.floor(Number(end))}; fi; return $rc; }`,
      "_ops_run 'PULL staging' true",
    ].join('\n'));
    const log = read(join(base, 'activity.log'));
    const from = log.match(/^▶\t([^\t]+)\tPULL staging\t[^\t]+\t/m)?.[1];
    const to = log.match(/^■\t([^\t]+)\tPULL staging\t/m)?.[1];
    assert.ok(from && to, `both identity-bearing records parse: ${log}`);
    assert.notEqual(from, to, 'the clock crossed a whole-second boundary');
    assert.ok(out.includes(`▌ ✓ PULL staging  done · ${seconds}s`), out);
    assert.match(log, new RegExp(`^■\\t[^\\t]+\\tPULL staging\\t0\\t${seconds}\\t\\t\\t[^\\t]+\\t`, 'm'), 'the log records the same truncated duration');
  });
}

// A BACKLOG dispatch runs `claude --bg` on the pane's tty; it can leave output post-processing off, and every
// later line then started where the last one ended until the shell drew a prompt. _ops_run puts the tty back.
test('R1: an action that turns onlcr off leaves the tty as it found it, so the next line starts at column 0', { skip: NO_PTY }, (t) => {
  const { out } = onTty(t, [
    '_ops_toast() { :; }',
    "_ops_run BREAK sh -c 'stty -onlcr </dev/tty; echo inside-one; echo inside-two'",
    'stty -a </dev/tty | tr " " "\\n" | grep -x -e onlcr -e -onlcr | sed "s/^/MODE=/"',
    'print -r -- after-one; print -r -- after-two',
  ].join('\n'), [], {}, { keepCr: true });
  assert.match(out, /inside-one\n {9}inside-two/, `the action itself did turn onlcr off (the second line behind its blank gutter): ${JSON.stringify(out)}`);
  assert.match(out, /MODE=onlcr\r\n/, `onlcr is set again after _ops_run: ${JSON.stringify(out)}`);
  assert.match(out, /after-one\r\nafter-two/, `the second line starts at column 0: ${JSON.stringify(out)}`);
});

test('R1: with no terminal to read, _ops_run skips the tty silently and still runs and logs the action', { skip: NO_PTY }, (t) => {
  const fx = zshFixture(t);
  // setsid: a new session with no controlling terminal, as in CI, so /dev/tty cannot be opened
  const r = spawnExited('python3', ['-c', 'import os, sys; os.setsid(); os.execvp(sys.argv[1], sys.argv[1:])', 'zsh', '-f', '-c', [
    `source ${JSON.stringify(AGENTS)}`,
    '{ : </dev/tty } 2>/dev/null && print HAS-TTY',
    '_ops_toast() { print -r -- "toast-exit=$2"; }',
    "_ops_run NOTTY print -r -- ran-anyway; print -r -- rc=$?",
  ].join('\n')], { cwd: fx.main, encoding: 'utf8', timeout: 60_000, env: fx.env });
  fx.track(r.pid);   // setsid made the zsh (python's exec) its group's leader
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(r.stdout, /HAS-TTY/, 'the fixture really has no terminal');
  assert.equal(r.stderr, '', 'nothing said about the missing terminal');
  assert.match(r.stdout, /ran-anyway\ntoast-exit=0\nrc=0/);
  assert.match(read(fx.env.OPS_ACTIVITY_LOG), /^■\t[^\t]+\tNOTTY\t0\t/m, 'and the action is logged');
});

// The pane's view of an action's output (activity.mjs gutter): a 9-column timestamp gutter shown once per second,
// plain child output dim, lines that style themselves as they are, and nothing held back.
const D = '\x1b[38;2;115;122;162m', U = '\x1b[22;39m', at = (s) => new Date(2026, 9, 7, 12, 4, s);
test('gutter: several lines in one second carry the time once, then a blank 9-column gutter', () => {
  const { out, state } = gutter('Updating a..b\nFast-forward\n', {}, at(1));
  assert.equal(out, `${D}12:04:01${U} ${D}Updating a..b${U}\n${' '.repeat(9)}${D}Fast-forward${U}\n`);
  assert.equal(plain(out).split('\n')[0].indexOf('Updating'), 9, 'the gutter is 9 columns');
  assert.deepEqual(state.mid, false);
});

test('gutter: a second boundary stamps the next line again, within a chunk run and across chunks', () => {
  let st = {};
  const a = gutter('one\n', st, at(1)); st = a.state;
  const b = gutter('two\n', st, at(1)); st = b.state;
  const c = gutter('three\n', st, at(2));
  assert.equal(plain(a.out + b.out + c.out), '12:04:01 one\n         two\n12:04:02 three\n');
});

test('gutter: a line that styles itself is left as it is beside a dimmed plain line', () => {
  const styled = '\x1b[1m▸ 1 of 3 · fetching\x1b[0m', check = '  \x1b[32m✓\x1b[0m fetch  1s';
  const { out } = gutter(`${styled}\nplain git output\n${check}\n\n`, {}, at(1));
  const lines = out.split('\n');
  assert.equal(lines[0], `${D}12:04:01${U} ${styled}`, 'a phase heading: no dim');
  assert.equal(lines[1], `${' '.repeat(9)}${D}plain git output${U}`, 'plain child output: dim to its newline');
  assert.equal(lines[2], `${' '.repeat(9)}${check}`, 'first non-blank bytes an escape: no dim');
  assert.equal(lines[3], ' '.repeat(9), 'an empty line keeps its gutter, with nothing to dim');
});

test('gutter: a line split across chunks (a prompt) goes out at once with one gutter, undimmed, and continues', () => {
  const a = gutter('first\nOverwrite? [y/n] ', {}, at(1));
  assert.equal(a.out, `${D}12:04:01${U} ${D}first${U}\n${' '.repeat(9)}Overwrite? [y/n] `, 'the prompt is not held back nor left dim');
  assert.equal(a.state.mid, true);
  const b = gutter('y\nnext\n', a.state, at(3));
  assert.equal(b.out, `y\n${D}12:04:03${U} ${D}next${U}\n`, 'no second gutter on the continued line');
  const c = gutter('50%\r100%\n', {}, at(4));
  assert.equal(plain(c.out), '12:04:04 50%\r12:04:04 100%\n', 'a redrawn line (\\r) keeps its gutter');
});

test('rule: ops_view.sh rule names the action and the time, dim, padded with ─ to the width', () => {
  const r = view(['rule', 'PULL main', '12:04:01', '40']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, '\x1b[38;2;115;122;162m── 12:04:01 · PULL main ────────────────\x1b[0m\n');
  assert.equal([...plain(r.stdout).trimEnd()].length, 40);
  assert.equal(plain(view(['rule', 'PULL main', '12:04:01', '10']).stdout), '── 12:04:01 · PULL main \n', 'too narrow: no padding');
  const run = menuBody('_ops_run');
  assert.ok(run.includes(`[[ -t 1 ]] && sh "$OPS_DIR/ops_view.sh" rule "$label" "$(strftime '%H:%M:%S' \${t0%.*})" "\${COLUMNS:-80}"`), '_ops_run prints it with the pane\'s width');
  assert.ok(run.indexOf('ops_view.sh" rule') < run.indexOf('activity.mjs" record'), 'before the action');
});

test('gutter on a pane: _ops_run opens with the rule, each line has its gutter, plain dim and styled bright; the log stays raw', { skip: NO_PTY }, (t) => {
  const { raw, base } = onTty(t, [
    "_ops_run 'PULL staging' zsh -f -c 'print -r -- plain-line; print -P -- \"%F{green}styled-line%f\"'",
    'print -r -- AFTER',
  ].join('\n'), [], {}, { raw: true });
  const lines = raw.split('\n');
  const rule = lines.findIndex((l) => /── \d\d:\d\d:\d\d · PULL staging ─+/.test(plain(l)));
  assert.ok(rule >= 0, `the rule: ${JSON.stringify(raw)}`);
  assert.ok(lines[rule].startsWith(D), 'the rule is dim');
  const plainAt = lines.findIndex((l) => l.includes('plain-line')), styledAt = lines.findIndex((l) => l.includes('styled-line'));
  assert.ok(rule < plainAt && plainAt < styledAt, 'the rule opens the block');
  assert.match(plain(lines[plainAt]), /^\d\d:\d\d:\d\d plain-line$/, 'the first line is stamped');
  assert.match(plain(lines[styledAt]), /^(\d\d:\d\d:\d\d| {8}) styled-line$/, 'the next has its gutter');
  assert.ok(lines[plainAt].endsWith(`${D}plain-line${U}`), `plain output dim: ${JSON.stringify(lines[plainAt])}`);
  assert.ok(!lines[styledAt].includes(`${D}\x1b[32m`) && lines[styledAt].includes('\x1b[32mstyled-line'), `styled line bright: ${JSON.stringify(lines[styledAt])}`);
  assert.match(plain(raw), /\n▌ ✓ PULL staging {2}done · /, 'the completion line keeps its mark, flush with the gutter at column 0');
  const log = read(join(base, 'activity.log'));
  assert.match(log, /^│\t[^\t]+\tplain-line$/m, 'the log keeps the raw line');
  assert.doesNotMatch(log, /\d\d:\d\d:\d\d plain-line|\x1b\[38;2;115;122;162mplain/, 'no gutter or dim in the log');
});

test('no stray input: the menu has no input line, number keys move to sections, esc is TERMINAL, the tty is drained first', () => {
  const call = opsCalls(MENU).find((c) => c.includes('--title Ops')) ?? assert.fail('ops calls ops_fzf --title Ops');
  assert.ok(call.includes('--mode menu'), 'the menu mode: no input line (ops_fzf adds --no-input)');
  assert.ok(styleArgv('ops_fzf --mode menu -- --x').includes('--no-input'));
  assert.ok(call.includes('--keys="$(sh ${(q)OPS_DIR}/ops_view.sh keys $(_ops_list_width) $help)"'), 'the key help, fitted to the list');
  assert.equal(view(['keys']).stdout.trim(), 'enter run,1-4 section,a activity,esc terminal');
  const ops = menuBody('ops');
  const step = menuBody('_ops_menu_step');
  assert.ok(ops.indexOf('source "$OPS_DIR/agents.zsh"') < ops.indexOf('_ops_menu_step'), 'ops sources agents.zsh before invoking _ops_menu_step so updates hot-reload on the same stack');
  assert.ok(step.includes('_ops_menu_bindings "$_OPS_CACHE"') && call.includes('--bind="$binds"'));
  assert.match(step, /__terminal__\|''\) _ops_terminal; return 3 ;;/, 'esc (no row) and TERMINAL both leave for the shell');
  assert.ok(step.indexOf('_ops_drain') > 0 && step.indexOf('_ops_drain') < step.indexOf('sel=$(ops_fzf'), 'drained just before the menu opens');
  assert.ok(menuBody('_ops_toast').trimEnd().endsWith('_ops_drain'), 'and after every toast, a success\'s too');
  assert.match(MENU, /^_ops_drain\(\) \{ local k; while read -s -t 0 -k 1 k 2>\/dev\/null; do :; done; return 0; \}$/m, 'every waiting byte, not one');
  assert.doesNotMatch(MENU + read(AGENTS), /read -rsk1/, 'the one-byte read that left "[D" behind is gone');
});

// zsh reads "$n:t..." as $n with the :t (tail) modifier, so "$n:transform" expanded to "1ransform" and fzf refused
// the whole menu ("unsupported key: 1ransform"). A source-level pin cannot see that; zsh has to expand it.
test('no stray input: the number-key binds zsh builds are N:transform for 1 to 4', { skip: NO_ZSH }, () => {
  const loop = menuBody('_ops_menu_bindings').split('\n').find((l) => l.includes('for n in {1..4}')) ?? assert.fail('ops builds its number binds');
  const r = spawnExited('zsh', ['-f', '-c', `OPS_DIR=/o; _OPS_CACHE=/c; binds=''\n${loop}\nprint -r -- "$binds"`], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const keys = r.stdout.trim().split(',').map((b) => b.split('(')[0]);
  assert.deepEqual(keys, [1, 2, 3, 4].map((n) => `${n}:transform`));
});

test('no stray input: no zsh file puts a history modifier letter straight after a bare $name:', () => {
  for (const f of readdirSync(OPS).filter((n) => n.endsWith('.zsh'))) {
    const hits = read(join(OPS, f)).split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => !/^\s*#/.test(l) && /(?<!\\)\$[A-Za-z_]\w*:[aAcehlpPqQrstuwxX&]/.test(l));
    assert.deepEqual(hits, [], `${f}: write \${name}: so zsh does not read :<letter> as a modifier`);
  }
});

// A ready marker plus acknowledgement holds the action open until the complete arrow has
// been queued. A delayed PTY driver therefore cannot accidentally type into a later LEFT probe.
const KEY_GATE = `
queued_key() {
  print -r -- "READY=$1"
  gate_deadline=$(( SECONDS + \${GATE_WAIT_SECONDS:-120} ))
  while [[ ! -f $TMPDIR/key-$1 ]]; do
    [[ -d $TMPDIR ]] && (( SECONDS < gate_deadline )) || exit 1
    command sleep 0.01
  done
  [[ -d $TMPDIR ]] || exit 1
}
probe_input() {
  local left=''
  read -s -t 0 -k 1 left
  print -r -- "LEFT$1=[\${(q)left}]"
}
`;

test('a killed test leaves no waiting file gate behind', { skip: NO_ZSH }, async t => {
  const base = mkdtempSync(join(tmpdir(), 'file-gate-'));
  const track = ownedProcesses(t, base);
  t.after(async () => {
    const reading = probe(base);
    assert.notEqual(reading.state, 'unknown', reading.detail);
    await endPids(reading.pids);
  });
  const script = `export TMPDIR=${JSON.stringify(base)}
${KEY_GATE}
trap '[[ $ZSH_DEBUG_CMD == "command sleep"* ]] && print WAITING' DEBUG
queued_key 0
print LATER`;
  const runner = spawn(process.execPath, ['--input-type=module', '-e', `
    import { spawn } from 'node:child_process';
    const child = spawn('zsh', ['-f', '-c', ${JSON.stringify(script)}], { stdio: 'inherit' });
    child.on('exit', code => process.exit(code ?? 1));
  `], { detached: true, env: { ...childEnv(), GATE_WAIT_SECONDS: '2' } });
  track(runner.pid);
  let output = '';
  runner.stdout.on('data', data => { output += data; });
  runner.stderr.resume();
  const closed = new Promise(resolve => runner.once('close', resolve));
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  for (const end = Date.now() + 3000; !output.includes('WAITING') && Date.now() < end;) await pause(10);
  assert.match(output, /WAITING/, 'the real shell entered its sleeping gate');
  const killed = new Promise(resolve => runner.once('exit', resolve));
  runner.kill('SIGKILL');
  await killed;
  rmSync(base, { recursive: true, force: true }); // Deliberately remove scratch before its orphan exits.
  let reading;
  for (const end = Date.now() + 1500; Date.now() < end;) {
    reading = probe(base);
    assert.notEqual(reading.state, 'unknown', reading.detail);
    if (reading.state === 'dead') break;
    await pause(20);
  }
  assert.equal(reading.state, 'dead', reading.detail);
  await closed;
  assert.doesNotMatch(output, /LATER/);
  const run = () => spawnExited('zsh', ['-f', '-c', `export TMPDIR=${JSON.stringify(base)}
${KEY_GATE}
queued_key 0
print LATER`], { encoding: 'utf8', timeout: 3000, env: { ...childEnv(), GATE_WAIT_SECONDS: '0' } });
  const missing = run();
  assert.notEqual(missing.status, 0);
  assert.doesNotMatch(missing.stdout, /LATER/);
  mkdirSync(base);
  const expired = run();
  assert.notEqual(expired.status, 0);
  assert.doesNotMatch(expired.stdout, /LATER/, 'an expired wait never continues');
  writeFileSync(join(base, 'key-0'), 'ready');
  const present = run();
  assert.equal(present.status, 0, present.stderr);
  assert.match(present.stdout, /LATER/, 'a gate already present wins at the deadline');
});

test('no stray input: an arrow key during a successful action, a failing one or at a failure leaves nothing behind', { skip: NO_PTY }, (t) => {
  const { out } = onTty(t, [
    KEY_GATE,
    '_ops_run A queued_key 0; probe_input 1',
    "_ops_run B zsh -f -c 'print READY=1; gate_deadline=$(( SECONDS + 120 )); while [[ ! -f $TMPDIR/key-1 ]]; do [[ -d $TMPDIR ]] && (( SECONDS < gate_deadline )) || exit 1; sleep 0.01; done; [[ -d $TMPDIR ]] || exit 1; exit 1'; probe_input 2",
    '_ops_toast C 1 0; probe_input 3',
    'queued_key 3',
    'read -s -k 1 k; read -s -t 0 -k 2 left; print -r -- "UNDRAINED=[${(q)left}]"',
  ].join('\n'), [[0, '\x1b[D', 'READY=0'], [0, '\x1b[A', 'READY=1'],
    // C's own failure line: B printed the same "press any key" prompt earlier.
    [0, '\x1b[B', '✗ C FAILED'], [0, '\x1b[C', 'READY=3']]);
  for (const n of [1, 2, 3]) assert.ok(out.includes(`LEFT${n}=['']`), `nothing left over (${n}): ${out}`);
  assert.ok(out.includes('UNDRAINED=[\\[C]'), `without the drain the rest of the arrow is still there: ${out}`);
});

test('R2: PTY keys wait for delayed readiness and a repeated prompt needs fresh output', { skip: NO_PTY }, (t) => {
  const { out } = onTty(t, [
    KEY_GATE,
    'sleep 0.1; queued_key 0',
    'read -s -k 1 key; print FIRST=$key',
    // If the second key matches the old READY=0, it arrives before this drain and is lost.
    'sleep 0.1; _ops_drain; print READY=0',
    'gate_deadline=$(( SECONDS + 120 )); while [[ ! -f $TMPDIR/key-1 ]]; do [[ -d $TMPDIR ]] && (( SECONDS < gate_deadline )) || exit 1; sleep 0.01; done; [[ -d $TMPDIR ]] || exit 1',
    "key=''; read -s -t 0 -k 1 key; print SECOND=$key",
  ].join('\n'), [[0, 'a', 'READY=0'], [0, 'b', 'READY=0']]);
  assert.match(out, /FIRST=a/);
  assert.match(out, /SECOND=b/);
});

test('terminal row: TERMINAL leaves for the shell and says how to come back; each action is logged with time, action and exit code', (t) => {
  assert.doesNotMatch(MENU, /^\s*clear\b|\bclear\s*$|tput clear|\\e\[3J/m, 'nothing clears the screen: the scrollback stays');
  assert.match(menuBody('_ops_terminal'), /Type %F\{green\}ops%F\{8\} to come back, %F\{green\}a%F\{8\} in the menu for every action's output\./);
  assert.doesNotMatch(menuBody('_ops_terminal'), /less -R/, 'the activity viewer, not the raw log');
  const run = menuBody('_ops_run');
  assert.ok(run.includes('{ export OPS_RESULT_FILE=$res; "$@" } 2>&1 | node "$OPS_DIR/activity.mjs" record "$log" "$action"'), 'output to the screen and the log');
  assert.ok(run.includes('rc=${results[1]}'), 'the action exit code, not tee');
  // the TERMINAL pane: the latest entries, newest last, and the last action's output
  const dir = mkdtempSync(join(tmpdir(), 'ops-ui-log-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const log = join(dir, 'activity.log');
  writeFileSync(log, ['▶\t2026-10-01 09:00:00\tPULL staging', 'Updating a..b', '■\t2026-10-01 09:00:04\tPULL staging\t0\t4\tpulled 2 commit(s)',
    '▶\t2026-10-01 09:05:00\tCLEAN UP', 'fetching', 'fatal: no network', '■\t2026-10-01 09:05:31\tCLEAN UP\t1\t31\tfetch failed',
    '▶\t2026-10-01 09:06:00\tMINT', '■\t2026-10-01 09:06:02\tMINT\t0\t2\tcancelled', '▶\t2026-10-01 09:07:00\tREFRESH', 'scanning', 'picked 1 row(s)',
    '■\t2026-10-01 09:08:15\tREFRESH\t0\t75\t'].join('\n') + '\n');
  const pane = plain(view(['log', log]).stdout);
  assert.match(pane, /^Leaves the menu for this pane's shell, scrollback intact\. Type ops to come back\./);
  assert.ok(pane.includes(log), 'it names the log');
  const latest = pane.split('\n').filter((l) => /^ {2}2026-10-01 /.test(l));
  assert.equal(latest.length, 4);
  assert.match(latest[0], /09:00 {2}✓ PULL staging +4s {2}pulled 2 commit\(s\)$/);
  assert.match(latest[1], /09:05 {2}✗ CLEAN UP +31s {2}exit 1 · fetch failed$/);
  assert.match(latest[2], /09:06 {2}↩ MINT +2s {2}cancelled$/);
  assert.match(latest[3], /09:08 {2}✓ REFRESH +1m 15s {2}done$/);
  assert.match(pane, /Last output \(REFRESH\)\n {2}scanning\n {2}picked 1 row\(s\)\n?$/);
  assert.match(plain(view(['log', join(dir, 'none.log')]).stdout), /No actions logged yet\./);
});

test('terminal row: the row and esc return to the shell, and _ops_run appends each action to the activity log', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t);
  const r = fx.run("_ops_run 'PULL staging' print -r -- hello-from-pull; _ops_run 'CLEAN UP' sh -c 'echo cleaning; exit 3'; print rc=$?");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /hello-from-pull/, 'the output still reaches the screen');
  const log = read(fx.env.OPS_ACTIVITY_LOG).split('\n');
  const stamp = '\\d{4}-\\d\\d-\\d\\d \\d\\d:\\d\\d:\\d\\d';
  assert.match(log[0], new RegExp(`^▶\\t${stamp}\\tPULL staging\\t[^\\t]+\\tfixture\\t.+$`));
  assert.match(log[1], /^│\t[^\t]+\thello-from-pull$/);
  assert.match(log[2], new RegExp(`^■\\t${stamp}\\tPULL staging\\t0\\t\\d+\\t\\t\\t[^\\t]+\\tfixture\\t.+$`));
  assert.match(log[3], new RegExp(`^▶\\t${stamp}\\tCLEAN UP\\t[^\\t]+\\tfixture\\t.+$`));
  assert.match(log[4], /^│\t[^\t]+\tcleaning$/);
  assert.match(log[5], new RegExp(`^■\\t${stamp}\\tCLEAN UP\\t3\\t\\d+\\t\\t\\t[^\\t]+\\tfixture\\t.+$`), 'the exit code is the action\'s');
  const pane = plain(fx.run('_ops_preview __terminal__').stdout);
  assert.match(pane, /✓ PULL staging +\d+s {2}done · fixture\n.*✗ CLEAN UP +\d+s {2}exit 3/);
  // TERMINAL (a picked row) and esc both leave the menu with the way back, running nothing
  fakeBin(fx.bin, 'fzf', `const fs = require('fs'); const row = fs.readFileSync(0, 'utf8').split('\\n').find((l) => l.startsWith(process.env.PICK + '\\t'));
if (!row) process.exit(130); process.stdout.write(row + '\\n');`);
  for (const pick of ['__terminal__', 'none (esc)']) {
    const before = read(fx.env.OPS_ACTIVITY_LOG);
    const o = fx.run('ops; print -r -- "rc=$?"', { PICK: pick });
    assert.equal(o.status, 0, o.stderr);
    assert.match(plain(o.stdout), /Ops menu closed: this is the Ops pane's shell, its scrollback intact\.\nType ops to come back, a in the menu for every action's output\./, pick);
    assert.match(o.stdout, /rc=0$/m);
    assert.equal(read(fx.env.OPS_ACTIVITY_LOG), before, `${pick}: no action ran`);
  }
});

// Control only date +%s: real pane/tick children still read and update a scratch cache.
// Do not use view() here: its process.env merge would restore inherited ORBIT_* facts.
function cachedPreviewFixture(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'ops-ui-cache-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = join(dir, 'bin'), cache = join(dir, 'cache'), calls = join(dir, 'calls.jsonl');
  mkdirSync(bin); mkdirSync(cache);
  for (const tool of ['git', 'gh', 'lsof']) fakeBin(bin, tool, LOGGER(tool, 1));
  writeFileSync(join(cache, 'pane.__pull__'), 'PULL PANE\n\x1b[1mIncoming\x1b[0m\n');
  writeFileSync(join(cache, 'started'), '1000\n');
  writeFileSync(join(bin, 'date'), '#!/bin/sh\n[ \"$1\" = +%s ] || exit 1\nprintf \"%s\\n\" \"$FIXTURE_NOW\"\n');
  chmodSync(join(bin, 'date'), 0o755);
  const env = { ...withoutOrbitEnv(), HOME: dir, FIXTURE_NOW: '1005', PATH: `${bin}:${process.env.PATH}`, OPS_LOG: calls, FZF_PREVIEW_LINES: '21', FZF_PREVIEW_COLUMNS: '60' }; // path-allow: git, zsh, fzf and python3 drive the scratch Ops terminal and watcher fixtures
  return {
    cache, calls,
    now: (seconds) => { env.FIXTURE_NOW = String(seconds); },
    run: (args, extra = {}) => spawnExited('sh', [VIEW, ...args], {
      cwd: dir, encoding: 'utf8', env: { ...env, ...extra },
    }),
  };
}

test('pane reads attention publications and source availability without starting node', t => {
  const { cache, calls, run } = cachedPreviewFixture(t);
  fakeBin(join(cache, '..', 'bin'), 'node', LOGGER('node', 97));
  const body = readFileSync(VIEW, 'utf8').split('pane() {')[1].split('\n}\n')[0];
  assert.doesNotMatch(body, /\bnode\b|for_you\.mjs|preview_scroll\.mjs/);
  for (const key of ['__home__', '__for_you_agent_fixture__', '__for_you_mq__', '__backlog__', '__worktrees__']) {
    const text = `published ${key}\n`;
    writeFileSync(join(cache, `pane.${key}`), text);
    assert.equal(run(['pane', cache, key]).stdout, text);
    if (['__backlog__', '__worktrees__'].includes(key)) {
      writeFileSync(join(cache, `unavailable.${key}`), 'Snapshot unavailable\n');
      assert.equal(run(['pane', cache, key]).stdout, 'Snapshot unavailable\n');
      writeFileSync(join(cache, `unavailable.${key}`), '');
      assert.equal(run(['pane', cache, key]).stdout, text);
    }
  }
  writeFileSync(join(cache, 'pane.unavailable'), 'Attention snapshot unavailable\n');
  assert.equal(run(['pane', cache, '__for_you_agent_removed__']).stdout, 'Attention snapshot unavailable\n');
  assert.deepEqual(logged(calls, 'node'), []);
  assert.equal(readFileSync(join(cache, 'pane.size'), 'utf8'), '60 21\n');
  assert.match(menuBody('_ops_cache_build'), /pane\.size[\s\S]*_ops_menu_state/, 'worker republishes after dimensions change');
});

for (const age of [5, 10]) test(`preview reads cache: the preview command only reads the cache (git, gh and lsof shimmed to fail), with a centred loader at controlled age ${age}s`, (t) => {
  const { cache, calls, now, run } = cachedPreviewFixture(t);
  now(1000 + age);
  for (const key of ROW_KEYS) {
    const r = run(['pane', cache, key]);
    assert.equal(r.status, 0, r.stderr);
    if (key === '__keep_awake__') {
      assert.match(r.stdout, /KEEP AWAKE · Unknown/);
      assert.ok(!existsSync(join(cache, 'loading')));
      continue;
    }
    if (key === '__pull__') {
      assert.equal(r.stdout, 'PULL PANE\n\x1b[1mIncoming\x1b[0m\n', 'a built pane is printed as it was cached');
      assert.ok(!existsSync(join(cache, 'loading')));
      assert.equal(run(['tick', cache]).stdout, '', 'nothing to redraw');
      continue;
    }
    const lines = plain(r.stdout).split('\n');
    assert.equal(lines.findIndex((l) => l.trim()), 9, `${key}: centred vertically ((21 - 3) / 2 blank lines)`);
    const m = lines[9].match(/^( *)[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏] {2}(building the (.+) preview {2}(\d+)s)$/);
    assert.ok(m, `${key}: ${lines[9]}`);
    assert.equal(Number(m[4]), age, 'the controlled clock, including a delayed render past 9s');
    assert.ok(Math.abs(m[1].length - (60 - m[2].length - 3) / 2) <= 1, `${key}: centred across the pane`);
    assert.ok(existsSync(join(cache, 'loading')), 'the pane marks itself loading');
    assert.equal(run(['tick', cache]).stdout.trim(), 'refresh-preview', 'so the tick redraws it until it is built');
  }
  const frames = new Set([1, 2, 3].map(() => plain(run(['pane', cache, '__worktrees__']).stdout).trim()[0]));
  assert.equal(frames.size, 3, 'each redraw turns the spinner');
  assert.deepEqual(logged(calls, 'git').concat(logged(calls, 'gh'), logged(calls, 'lsof')), [], 'the preview ran none of git, gh, lsof');
  // the menu's preview is that command, and the builder fills a pane for every row
  assert.match(MENU, /--preview="sh \$\{\(q\)OPS_DIR\}\/ops_view\.sh pane \$\{\(q\)_OPS_CACHE\} \{1\}"/);
  assert.doesNotMatch(MENU.slice(MENU.indexOf('sel=$(ops_fzf'), MENU.indexOf('_ops_cache_stop   #')).split('\n').filter(l => l.includes('--preview=') || l.includes('every(')).join('\n'), /source|_ops_preview/, 'fzf never sources agents.zsh for the menu');
  const build = menuBody('_ops_cache_build');
  const built = [...build.matchAll(/for k in ([_a-z ]+); do \{? ?_ops_cache_put/g)].flatMap((m) => m[1].trim().split(/\s+/));
  built.push('__backlog__', '__worktrees__', '__pull__', '__stranded__', '__aristotle__', '__bugbash__', '__keep_awake__');
  assert.match(build, /_ops_aristotle_put "\$c"/);
  assert.match(menuBody('_ops_aristotle_put'), /_ops_state_request "\$c" aristotle/);
  assert.match(build, /_ops_bugbash_put "\$c"/);
  assert.match(menuBody('_ops_bugbash_put'), /_ops_state_request "\$c" bugbash/);
  assert.match(menuBody('_ops_local_collect'), /_backlog_pane "\$c"/);
  assert.ok(menuBody('_ops_local_collect').includes('_ops_preview __worktrees__ "$c"'));
  for (const key of ['__pull__', '__stranded__']) assert.ok(menuBody('_ops_remote_collect').includes(`_ops_cache_put "$c" ${key}`));
  assert.deepEqual([...built].sort(), [...ROW_KEYS.filter((k) => !LIVE_KEYS.includes(k)), '__stranded__', '__yolo__'].sort(), 'every row is built in the background, NOT LANDED and YOLO too');
  assert.match(menuBody('_ops_mq_put'), /_ops_preview __mq__ "\$c" > "\$c\/\.mq\.tmp"/, 'and MERGE QUEUE by its own watch, which keeps its status live (T-7Y4ZNZRW9Y8V)');
  assert.match(menuBody('_ops_einstein_put'), /einstein_view\.mjs" pane --main [^\n]*> "\$c\/\.einstein\.tmp"/, 'and EINSTEIN by its own watch, which follows a live run (EN-MV8RNF07TBVL)');
  assert.match(menuBody('_ops_einstein_watch'), /\(\( was \)\); then _ops_einstein_put "\$c"; was=0/, 'its first pass builds the pane even with nothing live');
  assert.ok(menuBody('_ops_menu_step').indexOf('_ops_cache_start') < menuBody('_ops_menu_step').indexOf('sel=$(ops_fzf'), 'opening the menu starts the build');
  assert.match(MENU, /node "\$OPS_DIR\/for_you.mjs" worktrees "\$2"/, 'WORKTREES shares the local snapshot');
});

test('preview reads cache: one loader crosses 9s to 10s and stops refreshing when its missing pane arrives', (t) => {
  const { cache, calls, now, run } = cachedPreviewFixture(t);
  const pane = (key) => {
    const r = run(['pane', cache, key], { FZF_PREVIEW_COLUMNS: '61' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  const tick = () => {
    const r = run(['tick', cache]);
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  const cached = 'PULL PANE\n\x1b[1mIncoming\x1b[0m\n';
  for (const [time, age, frame, padding] of [[1009, 9, '⠙', 12], [1010, 10, '⠹', 11]]) {
    now(time);
    assert.equal(pane('__pull__'), cached, 'cached bytes survive clock changes');
    assert.ok(!existsSync(join(cache, 'loading')), 'cached pane clears the loading marker');
    assert.equal(tick(), '', 'a cached pane needs no refresh');
    assert.equal(plain(pane('__worktrees__')),
      '\n'.repeat(9) + ' '.repeat(padding) + `${frame}  building the WORKTREES preview  ${age}s\n\n`,
      'age, spinner progression and both axes of centering survive the digit boundary');
    assert.ok(existsSync(join(cache, 'loading')), 'missing pane is reported as loading');
    assert.equal(tick(), 'refresh-preview\n');
  }
  // Missing start metadata must still produce a loader, with the production zero-age fallback.
  rmSync(join(cache, 'started'));
  assert.match(plain(pane('__worktrees__')), /⠸  building the WORKTREES preview  0s/);
  assert.equal(tick(), 'refresh-preview\n');
  writeFileSync(join(cache, 'pane.__worktrees__'), '\x1b[1mREADY\x1b[0m\n');
  assert.equal(pane('__worktrees__'), '\x1b[1mREADY\x1b[0m\n');
  assert.ok(!existsSync(join(cache, 'loading')));
  assert.equal(tick(), '', 'publication ends refresh ticks');
  assert.deepEqual(logged(calls, 'git').concat(logged(calls, 'gh'), logged(calls, 'lsof')), []);
});

test('preview reads cache: opening the cache builds every row in the background, WORKTREES as a summary, and closing it stops the build', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t);
  const r = fx.run([
    '_ops_cache_start; c=$_OPS_CACHE; b=$_OPS_BUILDER',
    'print -r -- "at-open=$(ls $c | grep -c "^pane\\.")"',
    `for i in {1..160}; do ready=1; for key in ${[...ROW_KEYS, '__stranded__', '__update__', '__yolo__'].join(' ')}; do [[ -r $c/pane.$key ]] || ready=0; done; (( ready )) && break; sleep 0.25; done`,
    'ls $c | grep "^pane\\." | tr "\\n" " "; print',
    'print -r -- "CLEAN<<$(<$c/pane.__worktrees__)>>"',
    '_ops_cache_stop; sleep 0.3; print -r -- "gone=$([[ -d $c ]] || print 1) dead=$(kill -0 $b 2>/dev/null || print 1)"',
  ].join('\n'));
  assert.equal(r.status, 0, r.stderr);
  assert.ok(num(r.stdout, 'at-open') < ROW_KEYS.length + 1, 'the menu does not wait for the panes');
  assert.ok([...ROW_KEYS, '__stranded__', '__update__', '__yolo__'].every((k) => r.stdout.includes(`pane.${k} `)), r.stdout);
  const clean = plain(r.stdout.match(/CLEAN<<([\s\S]*)>>/)[1]);
  assert.match(clean, /Enter opens WORKTREES; cleanup checks run there\./, r.stdout);
  assert.match(r.stdout, /gone=1 dead=1/);
});

// Closing the menu ends every process under each background job. The tree is listed with one pgrep per process, and a
// child forked after its parent was listed survived a kill of the list (RS-MVPW6JO1HOOD's CI, on this file's "pull row
// flashes … re-check while open" case: the survivor kept writing the folder being removed). _ops_stop_tree freezes the
// tree first, so nothing in it forks, re-lists, then ends it. A pgrep slowed to 20 ms per call and a job forking a child
// every 50 ms make the listing of its dozen children overlap forks every time: the parent's one-shot kill leaves
// survivors, the stop none (and the stop still converges in three listings, since frozen members fork nothing).
test('cache stop: a child forked while the tree is listed is ended too (freeze, re-list, end), where a one-shot kill of the listing left survivors', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t);
  const realPgrep = spawnSync('sh', ['-c', 'command -v pgrep'], { encoding: 'utf8' }).stdout.trim();
  writeFileSync(join(fx.bin, 'pgrep'), `#!/bin/sh\nsleep 0.02\nexec ${JSON.stringify(realPgrep)} "$@"\n`);
  chmodSync(join(fx.bin, 'pgrep'), 0o755);
  const r = fx.run([
    `count() { ${JSON.stringify(realPgrep)} -f "sleep 61.$1" | wc -l | tr -d " "; }`,
    'forker() { ( while true; do sleep "61.$1" & sleep 0.05; done ) >/dev/null 2>&1 </dev/null &! ; print -r -- $!; }',
    'tag=1$RANDOM$RANDOM; root=$(forker $tag); for i in {1..200}; do (( $(count $tag) >= 3 )) && break; sleep 0.02; done',   // a numeric tag: sleep 61.<tag> must be a duration; three children forked is the handshake
    'kill $(_ops_tree $root) 2>/dev/null; sleep 0.3',   // the parent commit\'s stop: one listing, then the kill
    'print -r -- "control=$(count $tag) control_root=$(kill -0 $root 2>/dev/null && print 1 || print 0)"; pkill -f "sleep 61.$tag" || :',
    'tag=2$RANDOM$RANDOM; root=$(forker $tag); for i in {1..200}; do (( $(count $tag) >= 3 )) && break; sleep 0.02; done',
    '_ops_stop_tree $root; sleep 0.3',
    'print -r -- "stopped=$(count $tag) stopped_root=$(kill -0 $root 2>/dev/null && print 1 || print 0)"; pkill -f "sleep 61.$tag" || :',   // pkill: 1 when nothing was left
  ].join('\n'));
  assert.equal(r.status, 0, r.stderr);
  const n = (k) => Number(r.stdout.match(new RegExp(`${k}=(\\d+)`))?.[1]);
  assert.equal(n('control_root'), 0, `the one-shot kill ends the job itself: ${r.stdout}`);
  assert.ok(n('control') >= 1, `the fixture reproduces the race: the one-shot kill leaves children forked during the listing (${r.stdout})`);
  assert.equal(n('stopped_root'), 0, r.stdout);
  assert.equal(n('stopped'), 0, `_ops_stop_tree leaves no survivor: ${r.stdout}`);
  assert.match(menuBody('_ops_cache_stop'), /for job in \$_OPS_BUILDER \$_OPS_MQER \$_OPS_TOKENER \$_OPS_LOADER \$_OPS_EINSTEINER \$_OPS_BACKLOGGER \$_OPS_WORKTREER \$_OPS_STATER; do _ops_stop_tree "\$job"; done/, 'every job is stopped this way');
  assert.match(menuBody('_ops_stop_tree'), /kill -STOP \$pids[\s\S]*kill -TERM \$pids[\s\S]*kill -CONT \$pids/, 'freeze, end, continue');
});

test('phase progress: cancellation stops the command and cleans the animator even when the parent is delayed', async t => {
  for (const shell of ['/bin/bash', ...(NO_ZSH ? [] : ['zsh'])]) {
    for (const [signal, exit] of [['SIGINT', 130], ['SIGTERM', 143]]) await t.test(`${shell} ${signal}`, { timeout: 15000 }, async t => {
      const dir = mkdtempSync(join(tmpdir(), "ops-ui-cancel-'quoted path'-"));
      // READY acknowledges that the command is running. Only the parent can release
      // mutation, so its scheduling delay cannot make the command finish first.
      // Keep sh as the mutating command: unlike Node, it preserves an inherited
      // ignored SIGINT, exposing regressions that background the command.
      const script = `set -euo pipefail\nsource "$PROGRESS"\nops_spin fixture sh -c '"$FIXTURE_NODE" "$FIXTURE_COMMAND"; touch "$MARKER"'\necho continued`;
      const child = spawn(shell, ['-c', script], { detached: true, env: childEnv({ HOME: dir, PROGRESS, TMPDIR: dir, FIXTURE_NODE: process.execPath, FIXTURE_COMMAND: join(ROOT, 'tests/helpers/cancellation-command.mjs'), READY: join(dir, 'ready'), RELEASE: join(dir, 'release'), MARKER: join(dir, 'marker'), OPS_PROGRESS_TTY: join(dir, 'no-tty', 'tty') }) });
      let out = '';
      child.stdout.on('data', b => { out += b; }); child.stderr.on('data', b => { out += b; });
      const closed = new Promise((resolve, reject) => {
        child.on('error', reject);
        child.on('close', (code, signal) => resolve({ code, signal }));
      });
      t.after(async () => {
        // The group the test did not end (a failed run) is ended and reaped before its folder goes (R3).
        await endGroups([child.pid]);
        rmSync(dir, { recursive: true, force: true });
      });
      const deadline = Date.now() + 5000;
      while (!existsSync(join(dir, 'ready')) && Date.now() < deadline) await new Promise(r => setTimeout(r, 10));
      assert.ok(existsSync(join(dir, 'ready')), 'command started before cancellation');
      // The gate, not a pause, keeps the command from mutating before release: a delayed parent cannot miss its window.
      assert.ok(!existsSync(join(dir, 'marker')), 'command mutated while the parent was delayed before cancellation');
      process.kill(-child.pid, signal);
      let closeTimer;
      const result = await Promise.race([
        closed,
        new Promise((_, reject) => { closeTimer = setTimeout(() => reject(new Error('progress process group did not exit')), 5000); }),
      ]).finally(() => clearTimeout(closeTimer));
      assert.ok(result.signal === signal || result.code === exit, `${JSON.stringify(result)}: ${out}`);
      // Release after cancellation so a surviving command cannot hide behind the gate.
      writeFileSync(join(dir, 'release'), '');
      const cleanupDeadline = Date.now() + 2000;
      while (Date.now() < cleanupDeadline) {
        try { process.kill(-child.pid, 0); } catch (error) {
          if (error.code === 'ESRCH') break;
          // macOS can briefly report EPERM while the group is being reaped.
          if (error.code !== 'EPERM') throw error;
        }
        await sleep(10);
      }
      assert.doesNotMatch(out, /continued|unbound variable/);
      assert.ok(!existsSync(join(dir, 'marker')), 'cancelled command continued mutating');
      assert.deepEqual(readdirSync(dir).filter(f => f.startsWith('ops-spin.')), [], 'progress buffer survived cancellation');
      assert.throws(() => process.kill(-child.pid, 0), { code: 'ESRCH' }, 'animator survived cancellation');
    });
  }
});

for (const seconds of [3, 10]) test(`phase progress: controlled ${seconds}s clock pins elapsed output and terminal spinner bytes`, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ops-ui-progress-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  // Keep the command alive until two complete real animator frames arrive. Its
  // lifetime must not race the test parent's scheduling or a fixed sleep.
  writeFileSync(join(dir, 'wait-for-frames.mjs'), `
import { existsSync, readFileSync } from 'node:fs';
const deadline = performance.now() + 5000;
while (!existsSync(process.env.OPS_PROGRESS_TTY) || readFileSync(process.env.OPS_PROGRESS_TTY, 'utf8')
  .split('\\r').filter(frame => frame.includes('waiting on something') && frame.endsWith('\\x1b[0m')).length < 2) {
  if (performance.now() >= deadline) throw new Error('two complete spinner frames did not arrive');
  await new Promise(resolve => setTimeout(resolve, 10));
}
`);
  const script = [
    'source "$PROGRESS"',
    // t0 is read before the animator starts. Every later rendering read sees the
    // controlled endpoint, including the verdict after the real command exits.
    `date() {
      [ "$#" -eq 1 ] && [ "$1" = +%s ] || return 1
      if [ -f "$D/clock-started" ]; then printf '%s\\n' "$FIXTURE_NOW"
      else : > "$D/clock-started"; printf '1000\\n'; fi
    }`,
    "ops_phase 2 3 'fetching origin/staging'",
    "ops_count 3 31; echo chore/x", "ops_count 31 31; echo chore/y",
    'rm -f "$D/clock-started"',
    `ops_spin 'waiting on something' "$FIXTURE_NODE" "$D/wait-for-frames.mjs"`, 'echo "ok rc=$?"',
    'rm -f "$D/clock-started"',
    `ops_spin 'a failing step' sh -c 'echo boom >&2; exit 3' || echo "fail rc=$?"`,
    'rm -f "$D/clock-started"',
    `ops_spin --out "$D/out.json" 'a parsed step' sh -c 'echo "{\\"n\\":1}"; echo note >&2'`,
    'rm -f "$D/clock-started"',
    `echo piped | ops_spin --out "$D/in.txt" 'stdin passes' cat`,
    `OPS_RESULT_FILE="$D/result" ops_result 'pulled 3 commit(s)'`,
  ].join('\n');
  const shells = [['bash', ['-c', `set -euo pipefail\n${script}`]], ...(NO_ZSH ? [] : [['zsh', ['-f', '-c', script]]])];
  for (const [sh, args] of shells) await t.test(sh, () => {
    for (const f of readdirSync(dir).filter(f => f !== 'wait-for-frames.mjs')) rmSync(join(dir, f));
    const tty = join(dir, 'tty');
    const r = spawnExited(sh, args, { cwd: dir, encoding: 'utf8', env: childEnv({ HOME: dir, TMPDIR: dir,
      D: dir, PROGRESS, FIXTURE_NODE: process.execPath, FIXTURE_NOW: String(1000 + seconds), OPS_PROGRESS_TTY: tty }) });
    assert.equal(r.status, 0, `${sh}: ${r.stderr}${r.stdout}`);
    const out = plain(r.stdout);
    assert.equal(out, [
      '', '▸ 2 of 3 · fetching origin/staging', '[ 3/31   9%] chore/x', '[31/31 100%] chore/y',
      `  ✓ waiting on something  ${seconds}s`, 'ok rc=0',
      `  ✗ a failing step  exit 3 · ${seconds}s`, 'boom', 'fail rc=3',
      `  ✓ a parsed step  ${seconds}s`, 'note', `  ✓ stdin passes  ${seconds}s`, '',
    ].join('\n'), 'exact elapsed ages, exit code, and command output after its verdict');
    assert.equal(r.stderr, '');
    assert.equal(read(join(dir, 'out.json')), '{"n":1}\n', '--out keeps stdout for the caller');
    assert.equal(read(join(dir, 'in.txt')), 'piped\n', 'stdin reaches the step');
    assert.equal(read(join(dir, 'result')), 'pulled 3 commit(s)\n');
    const frames = read(tty).split('\r').filter((f) => f.includes('waiting on something'));
    assert.ok(frames.length >= 2, `${sh}: the spinner turned on the terminal: ${JSON.stringify(read(tty))}`);
    const glyphs = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
    assert.deepEqual(frames, frames.map((_, i) =>
      `\x1b[K  \x1b[35m${glyphs[i % glyphs.length]}\x1b[0m waiting on something  \x1b[38;2;115;122;162m${seconds}s\x1b[0m`),
    'exact terminal bytes and frame order at the controlled age');
    assert.doesNotMatch(r.stdout, /[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]/, 'no spinner frame reaches stdout, so none reaches the activity log');
    assert.deepEqual(readdirSync(dir).filter(f => f.startsWith('ops-spin.')), [], 'progress buffers are removed');
  });
});

test('phase progress: PULL and CLEAN UP share the phase, count and spinner helpers', () => {
  // PULL and CLEAN UP (WORKTREES' c key) print through it
  assert.match(read(AGENTS), /^source "\$OPS_DIR\/progress\.sh"/m);
  const pull = menuBody('_ops_pull');
  for (const n of [1, 2, 3]) assert.ok(pull.includes(`ops_phase ${n} 3 `), `PULL phase ${n} of 3`);
  assert.ok(pull.includes('ops_spin "git fetch origin $ORBIT_BASE"'));
  const clean = read(AGENTS).match(/^_wt_clean\(\) \{\n([\s\S]*?)^\}$/m)[1];
  for (const s of ['ops_phase 1 3 ', 'ops_phase 2 3 ', 'ops_phase 3 3 ', 'ops_count $n "$total"', 'ops_spin ']) assert.ok(clean.includes(s), `CLEAN UP: ${s}`);
});

// ── 5. Landing ──

const taskText = (id, title, status = 'TODO') => `---\nschema_version: 3\nid: ${id}\nstream: plan\ntitle: ${JSON.stringify(title)}\nstatus: ${status}\n---\n`;
const tfile = (id, month) => `docs/backlog/${month ? `archive/${month}/` : ''}${id.toLowerCase()}.md`;

// A main checkout on staging with a bare origin, worktrees cut from origin/staging, and a fake gh
// that answers `gh pr list` from prepared replies (null: gh fails). No Node startup on the refresh path.
function landingFixture(t, { holdGhStartup = false, holdRefresh = false, writePrs = writeFileSync, inheritedEnv = hermeticEnv() } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-ui-landing-')));
  const track = ownedProcesses(t, base);
  const home = join(base, 'home'), main = join(base, 'main'), origin = join(base, 'origin.git'), bin = join(base, 'bin'), prs = join(base, 'prs.sh');
  for (const d of [home, bin, main]) mkdirSync(d, { recursive: true });
  writeFileSync(join(home, '.gitconfig'), '[user]\n\tname = Ops Test\n\temail = ops@example.invalid\n');
  const trace = join(base, 'refresh.tsv'), startupGate = join(base, 'startup-held'), refreshGate = join(base, 'refresh-held');
  if (holdGhStartup) writeFileSync(startupGate, 'held');
  if (holdRefresh) writeFileSync(refreshGate, 'held');
  // Launcher facts belong to another project; this unadopted fixture supplies its own.
  const env = { ...withoutOrbitEnv(inheritedEnv), ORBIT_MAIN: main, ORBIT_BASE: 'staging', ORBIT_BACKLOG_DIR: 'docs/backlog',
    HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1', OPS_GH_PRS: prs,
    OPS_MINT_TRACE: trace, OPS_GH_REFRESH_GATE: refreshGate, OPS_GH_REFRESH_WAITING: join(base, 'refresh-waiting'),
    OPS_GH_REPLY_GATE: join(base, 'reply-held'), OPS_GH_SNAPSHOT: join(base, 'reply-snapshot'),
    OPS_GH_READ_READY: join(base, 'reply-read'),
    OPS_GH_LOG: join(base, 'gh.tsv'), PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}` }; // path-allow: git, zsh, fzf and python3 drive the scratch Ops terminal and watcher fixtures
  if (holdGhStartup) {
    const preload = join(base, 'gh-startup.cjs');
    writeFileSync(preload, `const fs = require('node:fs');
if (process.argv[1] === ${JSON.stringify(join(bin, 'gh'))}) {
  fs.appendFileSync(${JSON.stringify(trace)}, 'gh-node-start\\n');
  while (fs.existsSync(${JSON.stringify(startupGate)})) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
}
`);
    env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ''} --require=${preload}`;
  }
  // gh is an external CLI in production, but this fixture only serves fixed JSON.
  // Prepare replies in the parent so scheduling a fresh Node interpreter is not
  // part of every landing refresh's title budget. Keep the subprocess and argv.
  const quote = (value) => `'${value.replaceAll("'", "'\\''")}'`;
  // gh may source the reply during this write: publish only complete scripts.
  const publishPrs = (content) => publish(prs, content, { write: writePrs });
  const setPrs = (list) => {
    if (list === null) { publishPrs('exit 1\n'); return; }
    const replies = [
      ['pr list --state open --json number,headRefName --limit 500', list.filter(p => p.state === 'OPEN')],
      ...[...new Set(list.map(p => p.headRefName))].map(head => [
        `pr list --head ${head} --state all --json number,state --limit 10`, list.filter(p => p.headRefName === head),
      ]),
    ];
    publishPrs(`case "$*" in
${replies.map(([args, rows]) => `  ${quote(args)}) printf '%s' ${quote(JSON.stringify(rows))} ;;`).join('\n')}
  'pr list --head '*' --state all --json number,state --limit 10') printf '[]' ;;
  *) exit 2 ;;
esac
`);
  };
  setPrs([]);
  writeFileSync(join(bin, 'gh'), `#!/bin/sh
printf '%s\\t' "$@" >> "$OPS_GH_LOG"
printf '\\n' >> "$OPS_GH_LOG"
printf 'gh-enter\\n' >> "$OPS_MINT_TRACE"
gate_deadline=12000; gate_ticks=0
while [ -f "$OPS_GH_REFRESH_GATE" ]; do
  [ -d "\${OPS_GH_REFRESH_GATE%/*}" ] && [ "$gate_ticks" -lt "$gate_deadline" ] || exit 1
  gate_ticks=$((gate_ticks + 1))
  printf waiting > "$OPS_GH_REFRESH_WAITING"
  sleep 0.01
done
[ -d "\${OPS_GH_REFRESH_GATE%/*}" ] || exit 1
reply=$(. "$OPS_GH_PRS")
rc=$?
if [ -f "$OPS_GH_REPLY_GATE" ]; then
  printf '%s' "$reply" > "$OPS_GH_SNAPSHOT"
  printf 'gh-snapshot\\t%s\\n' "$reply" >> "$OPS_MINT_TRACE"
  printf read > "$OPS_GH_READ_READY"
  gate_deadline=12000; gate_ticks=0
  while [ -f "$OPS_GH_REPLY_GATE" ]; do
    [ -d "\${OPS_GH_REPLY_GATE%/*}" ] && [ "$gate_ticks" -lt "$gate_deadline" ] || exit 1
    gate_ticks=$((gate_ticks + 1)); sleep 0.01
  done
  [ -d "\${OPS_GH_REPLY_GATE%/*}" ] || exit 1
fi
printf '%s' "$reply"
printf 'gh-reply\\n' >> "$OPS_MINT_TRACE"
exit "$rc"
`);
  chmodSync(join(bin, 'gh'), 0o755);
  const git = (...a) => {
    const r = spawnExited('git', a, { env, encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`);
    return r.stdout.trim();
  };
  const write = (dir, files) => {
    for (const [rel, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, rel)), { recursive: true }); writeFileSync(join(dir, rel), text); }
  };
  git('init', '-q', '-b', 'staging', main); hermeticGit(main);
  write(main, { 'docs/backlog/.keep': '' });
  git('-C', main, 'add', '.');
  git('-C', main, 'commit', '-q', '-m', 'fixture');
  git('init', '-q', '--bare', '-b', 'staging', origin); hermeticGit(origin);
  git('-C', main, 'remote', 'add', 'origin', origin);
  git('-C', main, 'push', '-q', 'origin', 'staging');
  git('-C', main, 'fetch', '-q', 'origin');
  let n = 0;
  // branch(name, files, opts): a worktree on a new branch from origin/staging that adds files, committed
  // unless commit is false, pushed when push is true.
  const branch = (name, files, { push = false, commit = true } = {}) => {
    const dir = join(base, 'wt', name.replaceAll('/', '-'));
    git('-C', main, 'worktree', 'add', '-q', '--no-track', '-b', name, dir, 'origin/staging');
    write(dir, files);
    if (commit) { git('-C', dir, 'add', '.'); git('-C', dir, 'commit', '-q', '-m', `add ${name}`); }
    if (push) git('-C', dir, 'push', '-q', 'origin', name);
    return dir;
  };
  // land(files, to): commit files from a scratch clone straight to origin (staging by default), then fetch
  const land = (files, to = 'staging') => {
    const other = join(base, `clone-${++n}`);
    git('clone', '-q', '--no-hardlinks', '-b', 'staging', origin, other); hermeticGit(other);
    if (to !== 'staging') git('-C', other, 'switch', '-q', '-c', to);
    write(other, files);
    git('-C', other, 'add', '.');
    git('-C', other, 'commit', '-q', '-m', `land on ${to}`);
    git('-C', other, 'push', '-q', 'origin', to);
    git('-C', main, 'fetch', '-q', 'origin');
  };
  return { base, main, origin, bin, env, git, branch, land, setPrs, track,
    trace: () => existsSync(trace) ? read(trace) : '', releaseRefresh: () => rmSync(refreshGate, { force: true }),
    ghCalls: () => existsSync(env.OPS_GH_LOG) ? read(env.OPS_GH_LOG).trim().split('\n').map(line => ({ tool: 'gh', argv: line.trim().split('\t') })) : [] };
}

const MINT_ID = 'T-7K3M9P2Q4R5W';

for (const [state, pr, expected] of [
  ['landing', null, '📤 landing…'], ['merge-queued', 42, '📤 merge queued · PR #42'],
  ['failed', 42, '📤 not landed'], ['merged', 42, '📤 merge unverified · PR #42'], ['unchanged', null, '○ exited'],
  ['declined', null, '📤 not landed'], ['proposed', 42, '📤 not landed · PR #42'],
]) test(`seedling landing title: record state ${state}`, () => {
  const record = { version: 1, state, step: 'fixture', pr, log: '/state/seedling.log', pid: null,
    main: '/project', worktree: '/backlog', updatedAt: '2026-10-30T00:00:00.000Z' };
  assert.equal(titleFor(seedlingLandingTitle(record)), expected);
});

test('seedling landing title: a legacy PR number alone cannot verify a revision', () => {
  const record = { version: 1, state: 'merge-queued', pr: 42 };
  assert.equal(titleFor(seedlingLandingTitle(record, { number: 42, state: 'MERGED' })), '📤 merge queued · PR #42');
});

test('seedling landing title: bad record shapes cannot produce a landing title', () => {
  for (const record of [null, [], {}, { version: 2, state: 'landing', pr: null },
    { version: 1, state: 'other', pr: null }, { version: 1, state: 'merge-queued', pr: null },
    { version: 1, state: 'merge-queued', pr: '42' }, { version: 1, state: 'merged', pr: -1 }]) {
    assert.equal(seedlingLandingTitle(record), null, JSON.stringify(record));
  }
});

async function seedlingWatcher(t, { tool = 'claude', changes = true, landingMs = 100 } = {}) {
  const fx = landingFixture(t);
  adoptFixture(fx.main);
  const branch = 'chore/mint-brainstorm-fixture';
  const worktree = fx.branch(branch, changes ? { [tfile(MINT_ID)]: taskText(MINT_ID, 'Seedling task') } : {}, { commit: changes });
  const sandbox = join(fx.base, 'sandbox');
  mkdirSync(sandbox);
  fx.git('init', '-q', '-b', 'brainstorm', sandbox); hermeticGit(sandbox);
  const paths = landingPaths(fx.main, worktree, join(fx.main, '.orbit'));
  mkdirSync(paths.dir, { recursive: true });
  const sessions = join(fx.base, 'sessions'); mkdirSync(sessions);
  const speech = join(fx.base, 'speech');
  const speaker = join(fx.bin, 'speaker');
  writeFileSync(speaker, '#!/bin/sh\nprintf "%s\\n" "$@" >> "$OPS_SEEDLING_SPEECH"\n'); chmodSync(speaker, 0o755);
  const w = watcher(t, { tool, cwd: sandbox, args: ['--term=TERM-1', '--agent-label=Seedling fixture',
    `--landing-file=${paths.status}`, `--landing-worktree=${worktree}`],
    env: { ...fx.env, XDG_CACHE_HOME: join(fx.base, 'cache'), OPS_CLAUDE_SESSIONS: sessions, OPS_CODEX_SESSIONS: sessions, OPS_TAB_LANDING_MS: String(landingMs),
      OPS_TAB_SPEAK: 'on', OPS_TAB_SPEAKER: speaker, OPS_SEEDLING_SPEECH: speech } });
  if (tool === 'claude') publish(join(sessions, `${w.agent.pid}.json`), JSON.stringify({ status: 'busy' }));
  await w.waitForReady();
  if (tool === 'codex') {
    const now = new Date(), day = join(sessions, String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0'));
    mkdirSync(day, { recursive: true }); publish(join(day, 'rollout-seedling.jsonl'), `${META(sandbox)}\n${started}\n`);
  }
  assert.equal((await w.waitFor(1)).title, `🟠 ⏳ ${LABEL}`);
  const head = 'a'.repeat(40), url = 'https://example.invalid/project/pull/42';
  const update = (state, pr = null, extra = {}) => {
    const verified = state === 'merged' && pr === 42;
    if (verified) {
      const reply = { data: { repository: { nameWithOwner: 'fixture/project', file0: { oid: head },
        pullRequest: { url, state: 'MERGED', mergedAt: '2026-11-01T00:00:00Z', mergeCommit: { oid: head },
          number: pr, baseRefName: 'staging', headRefOid: head } } } };
      publish(fx.env.OPS_GH_PRS, `printf '%s' '${JSON.stringify(reply)}'\n`);
    }
    publish(paths.status, JSON.stringify({ version: 1, state, step: 'fixture', pr,
      log: `${paths.logPrefix}.log`, main: fx.main, worktree, pid: null, updatedAt: new Date().toISOString(),
      ...(verified ? { version: 2, attempt: 'fixture', base: 'staging', repo: 'fixture/project', url, head, files: [{ path: 'task', blob: head }] } : {}), ...extra }));
  };
  const exit = () => { publish(w.exitFile, '0\n'); w.agent.kill(); };
  const spoken = () => existsSync(speech) ? read(speech).trim().split('\n') : [];
  return { ...fx, ...w, worktree, branch, paths, update, exit, spoken };
}

for (const tool of ['claude', 'codex']) test(`seedling landing title: ${tool} follows landing, queued and merged from its sandbox`, async t => {
  const fx = await seedlingWatcher(t, { tool, landingMs: 800 });
  fx.update('landing'); fx.exit();
  assert.equal((await fx.waitFor(2)).title, `🟠 📤 landing… ${LABEL}`);
  assert.deepEqual(fx.ghCalls(), [], 'local landing needs no GitHub lookup');
  fx.setPrs([{ number: 42, state: 'OPEN', headRefName: fx.branch }]);
  fx.update('merge-queued', 42);
  assert.equal((await fx.waitFor(3)).title, `🟠 📤 merge queued · PR #42 ${LABEL}`);
  fx.update('merged', 42);
  assert.equal((await fx.waitFor(4)).title, `🟠 ✅ ${LABEL}`);
  assert.equal(await fx.exited, 0);
  assert.deepEqual(fx.spoken(), ['Seedling fixture has been merged'], 'exactly one merged cue, no premature finished cue');
  assert.ok(fx.titles().every(({ title }) => !title.includes('○ exited')));
});

test('seedling landing title: failure is not landed and a resumed host can finish', async t => {
  const fx = await seedlingWatcher(t);
  fx.update('landing'); fx.exit(); await fx.waitFor(2);
  fx.update('failed');
  assert.equal((await fx.waitFor(3)).title, `🟠 📤 not landed ${LABEL}`);
  fx.update('landing');
  assert.equal((await fx.waitFor(4)).title, `🟠 📤 landing… ${LABEL}`);
  fx.update('merged', 42);
  assert.equal((await fx.waitFor(5)).title, `🟠 ✅ ${LABEL}`);
  assert.equal(await fx.exited, 0);
  assert.deepEqual(fx.spoken(), ['Seedling fixture has failed', 'Seedling fixture has been merged']);
});

test('seedling landing title: no backlog changes shows exited', async t => {
  const fx = await seedlingWatcher(t, { changes: false });
  fx.update('unchanged'); fx.exit();
  assert.equal((await fx.waitFor(2)).title, `🟠 ○ exited ${LABEL}`);
  assert.equal(await fx.exited, 0);
  assert.deepEqual(fx.ghCalls(), []);
});

test('seedling landing title: a branch merge without a handoff cannot announce success', async t => {
  const fx = await seedlingWatcher(t);
  fx.setPrs([{ number: 42, state: 'MERGED', headRefName: fx.branch }]);
  fx.exit();
  assert.equal((await fx.waitFor(2)).title, `🟠 📤 not landed ${LABEL}`);
  assert.deepEqual(fx.ghCalls(), []);
  fx.update('unchanged');
  await fx.exited;
  assert.ok(!fx.spoken().includes('Seedling fixture has been merged'));
});

for (const kind of ['missing', 'unreadable', 'malformed', 'invalid PR', 'wrong worktree', 'stale']) {
  for (const changes of [false, true]) test(`seedling landing title: bad record ${kind}, ${changes ? 'unlanded work' : 'empty worktree'}`, async t => {
    const fx = await seedlingWatcher(t, { changes });
    if (kind === 'unreadable') mkdirSync(fx.paths.status); // EISDIR even when CI runs as root
    if (kind === 'malformed') publish(fx.paths.status, '{');
    if (kind === 'invalid PR') fx.update('merge-queued', '42');
    if (kind === 'wrong worktree') fx.update('merged', 42, { worktree: fx.wt });
    if (kind === 'stale') fx.update('merged', 42, { updatedAt: '2000-01-01T00:00:00.000Z' });
    fx.exit();
    assert.equal((await fx.waitFor(2)).title, `🟠 ${changes ? '📤 not landed' : '○ exited'} ${LABEL}`);
    if (kind === 'unreadable') rmSync(fx.paths.status, { recursive: true });
    if (changes) {
      // A missing first record is the real agent-to-host startup gap; the watcher must still see its arrival.
      fx.update('landing');
      assert.equal((await fx.waitFor(3)).title, `🟠 📤 landing… ${LABEL}`);
      fx.update('merged', 42);
      assert.equal((await fx.waitFor(4)).title, `🟠 ✅ ${LABEL}`);
    } else {
      // The host may not have written its first record even when the legacy detector sees no added tasks.
      fx.update('landing');
      assert.equal((await fx.waitFor(3)).title, `🟠 📤 landing… ${LABEL}`);
      fx.update('unchanged');
      assert.equal((await fx.waitFor(4)).title, `🟠 ○ exited ${LABEL}`);
    }
    assert.equal(await fx.exited, 0, 'bad input never throws in the watcher');
  });
}

test('mint not landed: a mint worktree is judged by the task files it adds that origin/staging lacks', (t) => {
  const fx = landingFixture(t);
  const other = 'T-1P2627GH45SK', feat = 'T-AAAAAAAAAAAA';
  const mint = fx.branch('chore/mint-fixture', { [tfile(MINT_ID)]: taskText(MINT_ID, 'Fixture mint') });
  assert.deepEqual(mintLanding(mint), { branch: 'chore/mint-fixture', tasks: [MINT_ID] }, 'committed, not pushed');
  const raw = fx.branch('chore/mint-raw', { [tfile(other)]: taskText(other, 'Raw') }, { commit: false });
  assert.deepEqual(mintLanding(raw), { branch: 'chore/mint-raw', tasks: [other] }, 'a scaffold the session never committed counts too');
  assert.equal(mintLanding(fx.branch('feat/x', { [tfile(feat)]: taskText(feat, 'x') })), null, 'not a mint branch: nothing to judge');
  assert.equal(mintLanding(join(fx.base, 'nowhere')), null);
  // landed: on origin/staging, live or already archived there
  fx.land({ [tfile(MINT_ID, '2026-10')]: taskText(MINT_ID, 'Fixture mint', 'DONE') });
  assert.deepEqual(mintLanding(mint), { branch: 'chore/mint-fixture', tasks: [] });
  // the note the tab shows
  const l = { branch: 'chore/mint-raw', tasks: [other] };
  assert.equal(landingNote(l, null), 'not landed', 'no PR (or gh cannot say)');
  assert.equal(landingNote(l, { number: 42, state: 'OPEN' }), 'not landed · PR #42');
  assert.equal(landingNote(l, { number: 41, state: 'CLOSED' }), 'not landed');
  assert.equal(landingNote(l, { number: 42, state: 'MERGED' }), null, 'a merged PR has landed, before anyone fetches staging');
  assert.equal(landingNote({ ...l, tasks: [] }, null), null);
  assert.equal(landingNote(null, null), null);
});

for (const { name, startupDelayMs, holdGhStartup = false, holdRefresh = false, interleavePrWrite = false, initialTitleDelay } of [
  { name: 'an idle mint agent reads not landed, then names its open PR, then done once the PR merges' },
  { name: 'delayed readiness preserves every idle MINT title transition', startupDelayMs: 4000 },
  { name: 'delayed Node helper startup cannot consume the idle MINT title budget', holdGhStartup: true },
  { name: 'delayed refresh rejects missing helper calls and stale titles, then publishes after release', holdRefresh: true },
  { name: 'a refresh reading during the MERGED write preserves the delayed title sequence', startupDelayMs: 4000, interleavePrWrite: true },
  ...['source', 'dispatch', 'delivery'].map(initialTitleDelay => ({
    name: `initial ${initialTitleDelay} delay completes before readiness in the MERGED-write sequence`,
    startupDelayMs: 4000, interleavePrWrite: true, initialTitleDelay,
  })),
]) test(`mint not landed: ${name}`, async (t) => {
  let interruptWrite = false;
  const fx = landingFixture(t, { holdGhStartup, holdRefresh, writePrs: (file, content) => {
    if (!interruptWrite) return writeFileSync(file, content);
    // Split the real write at its open/truncate boundary. The reader must finish
    // its snapshot before the writer continues, then publish only after setPrs.
    const fd = openSync(file, 'w');
    try {
      fx.releaseRefresh();
      const read = spawnExited('sh', ['-c', 'gate_deadline=12000; gate_ticks=0; while [ ! -f "$OPS_GH_READ_READY" ]; do [ -d "${OPS_GH_READ_READY%/*}" ] && [ "$gate_ticks" -lt "$gate_deadline" ] || exit 1; gate_ticks=$((gate_ticks + 1)); sleep 0.01; done; [ -d "${OPS_GH_READ_READY%/*}" ] || exit 1'], { env: fx.env, timeout: 3000 });
      assert.equal(read.status, 0, 'the held refresh read during the response write');
      writeFileSync(fd, content);
    } finally { closeSync(fd); }
    interruptWrite = false;
  } });
  const dir = fx.branch('chore/mint-fixture', { [tfile(MINT_ID)]: taskText(MINT_ID, 'Fixture mint') });
  const sessions = mkdtempSync(join(tmpdir(), 'ops-ui-claude-'));
  t.after(() => rmSync(sessions, { recursive: true, force: true }));
  const w = watcher(t, { tool: 'claude', cwd: dir, startupDelayMs, initialTitleDelay, args: ['--term=TERM-1'], env: { ...fx.env, OPS_CLAUDE_SESSIONS: sessions, OPS_TAB_LANDING_MS: '100' } });
  const status = (s) => publish(join(sessions, `${w.agent.pid}.json`), JSON.stringify({ pid: w.agent.pid, status: s }));
  status('busy');
  await w.waitForReady();
  assert.equal((await w.waitFor(1)).title, `🟠 ⏳ ${LABEL}`);
  if (initialTitleDelay) {
    assert.equal(w.trace(), 'source-read\nsource-return\nset-title-enter\nshell-title-enter\nshell-title-logged\nset-title-return\nreadiness-published\nreadiness-observed\n',
      'readiness follows the completed initial poll, including real external title delivery');
  }
  if (holdRefresh) {
    await assert.rejects(w.waitFor(2), /2 title change\(s\)/, 'no helper invocation must not satisfy a transition');
    assert.deepEqual(fx.ghCalls(), []);
    assert.doesNotMatch(fx.trace(), /gh-enter/);
  }
  status('idle');   // the session went quiet with its task committed but never pushed
  if (holdRefresh) {
    await assert.rejects(w.waitFor(2), /2 title change\(s\)/, 'a refresh in flight must not satisfy a transition');
    assert.match(fx.trace(), /source\tidle[\s\S]*gh-enter/);
    assert.ok(fx.ghCalls().length > 0, 'the helper entered but has not replied');
    assert.doesNotMatch(fx.trace(), /gh-reply/);
    assert.deepEqual(w.titles(), [{ term: 'TERM-1', title: `🟠 ⏳ ${LABEL}` }]);
    fx.releaseRefresh(); // no second status write: the same refresh must finish
  }
  try {
    assert.equal((await w.waitFor(2)).title, `🟠 📤 not landed ${LABEL}`, 'idle is not done while the task has not landed');
  } finally {
    t.diagnostic(`refresh trace: ${fx.trace().trim()}; titles: ${JSON.stringify(w.titles())}`);
  }
  assert.ok(fx.ghCalls().length > 0, 'not-landed requires an observed helper call');
  assert.match(fx.trace(), /source\tidle[\s\S]*gh-enter[\s\S]*gh-reply[\s\S]*title\t🟠 📤 not landed /);
  fx.git('-C', dir, 'push', '-q', 'origin', 'chore/mint-fixture');
  fx.setPrs([{ number: 42, state: 'OPEN', headRefName: 'chore/mint-fixture' }]);
  assert.equal((await w.waitFor(3)).title, `🟠 📤 not landed · PR #42 ${LABEL}`, 'pushed with an open PR: still not landed');
  status('waiting');   // a question shows as such, never as not landed
  assert.equal((await w.waitFor(4)).title, `🟠 🔴 ✋ ${LABEL}`);
  status('idle');
  assert.equal((await w.waitFor(5)).title, `🟠 📤 not landed · PR #42 ${LABEL}`);
  if (interleavePrWrite) {
    writeFileSync(fx.env.OPS_GH_REFRESH_GATE, 'held');
    for (let i = 0; i < 100 && !existsSync(fx.env.OPS_GH_REFRESH_WAITING); i++) await sleep(30);
    assert.ok(existsSync(fx.env.OPS_GH_REFRESH_WAITING), 'the next refresh is held before its PR read');
    writeFileSync(fx.env.OPS_GH_REPLY_GATE, 'held');
    interruptWrite = true;
  }
  fx.setPrs([{ number: 42, state: 'MERGED', headRefName: 'chore/mint-fixture' }]);
  if (interleavePrWrite) {
    appendFileSync(fx.env.OPS_MINT_TRACE, 'merged-written\n');
    rmSync(fx.env.OPS_GH_REPLY_GATE);
  }
  try {
    assert.equal((await w.waitFor(6)).title, `🟠 ✅ ${LABEL}`, 'merged: done, though origin/staging has not been fetched');
  } finally {
    if (interleavePrWrite) t.diagnostic(`merge trace: ${fx.trace().trim()}; titles: ${JSON.stringify(w.titles())}`);
  }
  if (interleavePrWrite) {
    assert.deepEqual(JSON.parse(read(fx.env.OPS_GH_SNAPSHOT)), [{ number: 42, state: 'OPEN', headRefName: 'chore/mint-fixture' }],
      'the refresh during the write read the complete previous response');
    assert.match(fx.trace(), /gh-snapshot\t[^\n]+\nmerged-written\ngh-reply/,
      'the previous response was released only after the MERGED write');
  }
  const asked = fx.ghCalls().length, polled = w.polls();
  // Ten more source polls, not a pause: the landed watcher keeps reading its session and changes nothing.
  for (let i = 0; i < 300 && w.polls() < polled + 10; i++) await sleep(20);
  assert.ok(w.polls() >= polled + 10, `the watcher kept polling its session after landing (${w.polls() - polled} polls)`);
  assert.equal(w.titles().length, 6, 'nothing retitles once landed');
  assert.equal(fx.ghCalls().length, asked, 'and gh is not asked again');
  assert.ok(fx.ghCalls().every((c) => c.argv.join(' ') === 'pr list --head chore/mint-fixture --state all --json number,state --limit 10'), JSON.stringify(fx.ghCalls()[0]));
});

test('mint not landed: completed startup still rejects a missing initial title', async (t) => {
  const fx = landingFixture(t);
  const dir = fx.branch('chore/mint-fixture', { [tfile(MINT_ID)]: taskText(MINT_ID, 'Fixture mint') });
  const sessions = join(fx.base, 'sessions');
  mkdirSync(sessions);
  const w = watcher(t, { tool: 'claude', cwd: dir, dropInitialTitle: true, args: ['--term=TERM-1'],
    env: { ...fx.env, OPS_CLAUDE_SESSIONS: sessions, OPS_TAB_LANDING_MS: '100' } });
  publish(join(sessions, `${w.agent.pid}.json`), JSON.stringify({ pid: w.agent.pid, status: 'busy' }));
  await w.waitForReady();
  await assert.rejects(w.waitFor(1), /1 title change\(s\) so far: \[\]/, 'readiness must not stand in for title delivery');
  assert.match(w.trace(), /set-title-enter\nshell-title-enter\nset-title-return\nreadiness-published\nreadiness-observed/);
  assert.doesNotMatch(w.trace(), /shell-title-logged/);
  assert.deepEqual(w.titles(), []);
  assert.deepEqual(fx.ghCalls(), [], 'the busy state does not query PRs');
});

test('mint not landed: an exited mint agent keeps not landed until its task reaches origin/staging, then done', async (t) => {
  const fx = landingFixture(t);
  const dir = fx.branch('chore/mint-fixture', { [tfile(MINT_ID)]: taskText(MINT_ID, 'Fixture mint') });
  const sessions = mkdtempSync(join(tmpdir(), 'ops-ui-claude-'));
  t.after(() => rmSync(sessions, { recursive: true, force: true }));
  const w = watcher(t, { tool: 'claude', cwd: dir, args: ['--term=TERM-1'], env: { ...fx.env, OPS_CLAUDE_SESSIONS: sessions, OPS_TAB_LANDING_MS: '100' } });
  publish(join(sessions, `${w.agent.pid}.json`), JSON.stringify({ pid: w.agent.pid, status: 'busy' }));
  await w.waitForReady();
  await w.waitFor(1);
  w.agent.kill();
  await sleep(100);
  publish(w.exitFile, '0\n');   // a clean exit, the task never pushed
  assert.equal((await w.waitFor(2)).title, `🟠 📤 not landed ${LABEL}`, 'an exit is not done while the task has not landed');
  let gone = false;
  w.exited.then(() => { gone = true; });
  await sleep(400);
  assert.equal(gone, false, 'the watcher stays for the landing');
  assert.equal(w.titles().length, 2);
  fx.setPrs(null);   // gh down: origin/staging alone decides
  fx.land({ [tfile(MINT_ID)]: taskText(MINT_ID, 'Fixture mint') });
  assert.equal((await w.waitFor(3)).title, `🟠 ✅ ${LABEL}`);
  assert.equal(await w.exited, 0, 'and leaves once it has');
});

test('mint not landed: a failed exit stays failed, and a tab outside a mint branch shows done as before', async (t) => {
  const fx = landingFixture(t);
  const dir = fx.branch('chore/mint-fixture', { [tfile(MINT_ID)]: taskText(MINT_ID, 'Fixture mint') });
  const w = watcher(t, { tool: 'claude', cwd: dir, env: { ...fx.env, OPS_TAB_LANDING_MS: '100' } });
  publish(w.exitFile, '2\n');
  assert.equal((await w.waitFor(1)).title, `🟠 ✗ ${LABEL}`);
  assert.equal(await w.exited, 0);
  const feat = fx.branch('feat/plain', { [tfile('T-AAAAAAAAAAAA')]: taskText('T-AAAAAAAAAAAA', 'Plain') });
  const v = watcher(t, { tool: 'claude', cwd: feat, env: { ...fx.env, OPS_TAB_LANDING_MS: '100' } });
  publish(v.exitFile, '0\n');
  assert.equal((await v.waitFor(1)).title, `🟠 ○ exited ${LABEL}`, 'only mint branches are held to landing');
  assert.equal(await v.exited, 0);
  assert.deepEqual(fx.ghCalls(), [], 'and neither asked gh');
});

test('mint not landed: the watcher passes the landing interval, and the docs name the state (source)', () => {
  const src = read(join(OPS, 'tab_status.mjs'));
  assert.match(src, /landingMs: Number\(process\.env\.OPS_TAB_LANDING_MS\) \|\| 30_000/);
  assert.match(src, /import \{ mintLanding, mintPr \} from '\.\/stranded_tasks\.mjs';/, 'one landing rule, shared with NOT LANDED');
  const doc = read(join(ROOT, 'docs', 'OPS-MENU.md'));
  assert.match(doc, /\| not landed \| 📤 \|/, 'the docs\' state table has the row');
});

test('blocking questions: a Codex turn that completes on a question reads as waiting, so its tab does', () => {
  const end = (msg) => ev('event_msg', { type: 'task_complete', turn_id: 't1', last_agent_message: msg });
  const whole = (...l) => codexStatus(l.join('\n'), { whole: true });
  assert.equal(whole(META('/w'), started, end('Filed the record.\n\nMay I land it: push the branch, open the PR and enqueue it?')), 'waiting');
  assert.equal(whole(META('/w'), started, end('Landed in #1090.')), 'done');
  assert.equal(whole(META('/w'), started, end('Should I push?\n\nThe record is complete.')), 'done', 'only the last line counts');
  assert.equal(whole(META('/w'), started, end('Land it?'), started), 'working', 'the answer starts a new turn');
  assert.equal(whole(META('/w'), started, end('Land it?'), ev('event_msg', { type: 'turn_aborted' })), 'done');
  for (const s of ['Land it?', 'Land it?"', 'Land it?**', '(land it?)', 'Land it?`  \n\n']) assert.ok(endsOnQuestion(s), JSON.stringify(s));
  for (const s of ['', null, undefined, 'What? No, it landed.', 'done']) assert.ok(!endsOnQuestion(s), JSON.stringify(s));
});

test('stranded tasks: every task file survives inherited ORBIT_MAIN and ORBIT_BASE', async (t) => {
  for (const main of [ROOT, undefined]) await t.test(main ? 'foreign ORBIT_MAIN and ORBIT_BASE' : 'ORBIT_BASE without ORBIT_MAIN', (t) => {
    const inheritedEnv = childEnv({ ORBIT_BASE: 'main', ORBIT_BACKLOG_DIR: 'foreign-backlog',
      ORBIT_PROJECT: 'foreign', ORBIT_FIXTURE_SENTINEL: 'must not reach the child' });
    if (main) inheritedEnv.ORBIT_MAIN = main;
    else delete inheritedEnv.ORBIT_MAIN;
    const fx = landingFixture(t, { inheritedEnv });
    fx.branch('chore/mint-fixture', { [tfile(MINT_ID)]: taskText(MINT_ID, 'Fixture mint') });
    const r = spawnExited(process.execPath, [join(OPS, 'stranded_tasks.mjs'), '--repo', fx.main, '--json'],
      { env: fx.env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout).tasks.map(({ id }) => id), [MINT_ID]);
    assert.deepEqual(Object.fromEntries(Object.entries(fx.env).filter(([key]) => key.startsWith('ORBIT_'))),
      { ORBIT_MAIN: fx.main, ORBIT_BASE: 'staging', ORBIT_BACKLOG_DIR: 'docs/backlog' },
      'only the fixture explicitly supplies Orbit facts, including its repository identity');
  });
});

test('stranded tasks: malformed landing fixture config fails without publishing an empty result', (t) => {
  const fx = landingFixture(t, { inheritedEnv: childEnv({ ORBIT_MAIN: ROOT }) });
  mkdirSync(join(fx.main, '.orbit'));
  writeFileSync(join(fx.main, '.orbit', 'config.json'), '{bad');
  const count = join(fx.base, 'count');
  const r = spawnExited(process.execPath, [join(OPS, 'stranded_tasks.mjs'), '--repo', fx.main, '--json', '--count-file', count],
    { env: fx.env, encoding: 'utf8' });
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /config\.json.*not valid JSON/);
  assert.equal(r.stdout, '', 'invalid configuration must not look like an empty successful scan');
  assert.equal(existsSync(count), false, 'invalid configuration must not publish a zero count');
});

test('stranded tasks: every task file on a branch or in a worktree but not on origin/staging, with status, branch, pushed and PR', (t) => {
  const fx = landingFixture(t);
  const id = { mint: 'T-AAAAAAAAAAAA', pushed: 'BF-BBBBBBBBBBBB', archived: 'T-CCCCCCCCCCCC', landed: 'T-DDDDDDDDDDDD',
    pr: 'T-EEEEEEEEEEEE', raw: 'T-FFFFFFFFFFFF', gone: 'T-GGGGGGGGGGGG', remote: 'T-HHHHHHHHHHHH', later: 'T-JJJJJJJJJJJJ',
    leaked: 'T-KKKKKKKKKKKK', detached: 'T-MMMMMMMMMMMM' };
  fx.land({ [tfile(id.landed)]: taskText(id.landed, 'Landed task') });
  fx.branch('chore/mint-unpushed', { [tfile(id.mint)]: taskText(id.mint, 'Unpushed mint') });
  fx.branch('chore/pushed-no-pr', { [tfile(id.pushed)]: taskText(id.pushed, 'Pushed, no PR', 'IN_PROGRESS') }, { push: true });
  // an archived task that never landed, beside a landed one archived on the branch (on staging live: not listed)
  fx.branch('chore/closeout', { [tfile(id.archived, '2026-10')]: taskText(id.archived, 'Archived on a branch', 'DONE'),
    [tfile(id.landed, '2026-10')]: taskText(id.landed, 'Landed task', 'DONE') });
  fx.branch('feat/with-pr', { [tfile(id.pr)]: taskText(id.pr, 'Open PR') }, { push: true });
  fx.branch('chore/mint-raw', { [tfile(id.raw)]: taskText(id.raw, 'Never committed') }, { commit: false });
  fx.land({ [tfile(id.remote)]: taskText(id.remote, 'Only on origin', 'BLOCKED') }, 'chore/origin-only');
  // on origin as a branch, but the commit adding the task was never pushed: not pushed
  const later = fx.branch('chore/pushed-early', {}, { push: true, commit: false });
  writeFileSync(join(later, 'README'), 'x\n');
  fx.git('-C', later, 'add', '.'); fx.git('-C', later, 'commit', '-q', '-m', 'first'); fx.git('-C', later, 'push', '-q', 'origin', 'chore/pushed-early');
  mkdirSync(join(later, 'docs', 'backlog'), { recursive: true });
  writeFileSync(join(later, tfile(id.later)), taskText(id.later, 'Added after the push'));
  fx.git('-C', later, 'add', '.'); fx.git('-C', later, 'commit', '-q', '-m', 'task');
  // deleted on origin, still in the local tracking refs: gone, so not listed
  const gone = fx.branch('chore/gone', { [tfile(id.gone)]: taskText(id.gone, 'Gone') }, { push: true });
  fx.git('-C', fx.main, 'worktree', 'remove', '--force', gone);
  fx.git('-C', fx.main, 'branch', '-q', '-D', 'chore/gone');
  fx.git('--git-dir', fx.origin, 'branch', '-q', '-D', 'chore/gone');
  // committed only on the main checkout's own staging (a leaked commit) or in a detached worktree
  mkdirSync(join(fx.main, 'docs', 'backlog'), { recursive: true });
  writeFileSync(join(fx.main, tfile(id.leaked)), taskText(id.leaked, 'Leaked onto staging'));
  fx.git('-C', fx.main, 'add', '.'); fx.git('-C', fx.main, 'commit', '-q', '-m', 'leak');
  const detached = join(fx.base, 'wt', 'detached');
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '--detach', detached, 'origin/staging');
  mkdirSync(join(detached, 'docs', 'backlog'), { recursive: true });
  writeFileSync(join(detached, tfile(id.detached)), taskText(id.detached, 'Detached'));
  fx.git('-C', detached, 'add', '.'); fx.git('-C', detached, 'commit', '-q', '-m', 'detached');
  const head = fx.git('-C', detached, 'rev-parse', 'HEAD');
  fx.setPrs([{ number: 7, state: 'OPEN', headRefName: 'feat/with-pr' }, { number: 3, state: 'MERGED', headRefName: 'chore/old' }]);
  const cli = (...a) => spawnExited(process.execPath, [join(OPS, 'stranded_tasks.mjs'), '--repo', fx.main, ...a], { env: fx.env, encoding: 'utf8' });

  const r = cli('--json', '--count-file', join(fx.base, 'count'));
  assert.equal(r.status, 0, r.stderr);
  const { tasks, checked } = JSON.parse(r.stdout);
  assert.deepEqual(checked, { prs: true, origin: true });
  const by = Object.fromEntries(tasks.map((x) => [x.id, { ...x, branches: x.branches.map(({ worktree, ...b }) => b) }]));
  assert.deepEqual(Object.keys(by).sort(), [id.mint, id.pushed, id.archived, id.pr, id.raw, id.remote, id.later, id.leaked, id.detached].sort(),
    'not the landed task (archived on a branch) or the branch deleted on origin');
  const b = (branch, pushed, pr, local, uncommitted = false) => [{ branch, pushed, pr, local, uncommitted }];
  assert.deepEqual(by[id.mint], { id: id.mint, title: 'Unpushed mint', status: 'TODO', archived: false, path: tfile(id.mint),
    branches: b('chore/mint-unpushed', false, null, true) }, 'an unpushed mint');
  assert.deepEqual([by[id.pushed].status, by[id.pushed].branches], ['IN_PROGRESS', b('chore/pushed-no-pr', true, null, true)], 'a pushed branch with no PR');
  assert.deepEqual([by[id.archived].archived, by[id.archived].status, by[id.archived].path], [true, 'DONE', tfile(id.archived, '2026-10')], 'an archived task');
  assert.deepEqual(by[id.pr].branches, b('feat/with-pr', true, 7, true), 'its open PR');
  assert.deepEqual(by[id.raw].branches, b('chore/mint-raw', false, null, true, true), 'a scaffold never committed');
  assert.deepEqual([by[id.remote].status, by[id.remote].branches], ['BLOCKED', b('chore/origin-only', true, null, false)], 'a branch only on origin');
  assert.deepEqual(by[id.later].branches, b('chore/pushed-early', false, null, true), 'a branch on origin without the task commit');
  assert.deepEqual(by[id.leaked].branches, b('staging', false, null, true), 'a commit on the local staging');
  assert.deepEqual(by[id.detached].branches, b(`(detached ${head.slice(0, 7)})`, false, null, true), 'a detached worktree');
  assert.equal(read(join(fx.base, 'count')), '9\n');

  const text = cli().stdout;
  assert.match(text, /^9 tasks not landed: on a branch but not on origin\/staging, so dispatch cannot see them\.\n/);
  assert.match(text, new RegExp(`^${id.mint} {2}TODO {8}Unpushed mint\\n {4}chore/mint-unpushed {2}local only, not pushed$`, 'm'));
  assert.match(text, new RegExp(`^${id.pushed} {2}IN_PROGRESS Pushed, no PR\\n {4}chore/pushed-no-pr {2}pushed · no PR$`, 'm'));
  assert.match(text, new RegExp(`^${id.archived} {2}DONE {8}Archived on a branch {2}\\[archived\\]\\n {4}chore/closeout {2}local only, not pushed$`, 'm'));
  assert.match(text, new RegExp(`^${id.pr} {2}TODO {8}Open PR\\n {4}feat/with-pr {2}pushed · PR #7 open$`, 'm'));
  assert.match(text, new RegExp(`^${id.raw} {2}TODO {8}Never committed\\n {4}chore/mint-raw {2}not committed \\(`, 'm'));
  assert.doesNotMatch(text, new RegExp(id.landed));
  assert.equal(cli('--tips').stdout.trimEnd().split('\n').length, text.trimEnd().split('\n').length, 'the viewer has the same lines, each with a tip');

  // gh down: the list stands, without PR numbers, and says so
  fx.setPrs(null);
  const noGh = cli();
  assert.equal(noGh.status, 0);
  assert.match(noGh.stdout, /feat\/with-pr {2}pushed · no PR/);
  assert.match(noGh.stdout, /\(gh could not list pull requests: PR numbers are missing\)\n$/);
  // nothing stranded
  const clean = landingFixture(t);
  clean.land({ [tfile(id.landed)]: taskText(id.landed, 'Landed task') });
  clean.branch('chore/mint-landed', { [tfile(id.landed, '2026-10')]: taskText(id.landed, 'Landed task', 'DONE') });
  assert.equal(spawnSync(process.execPath, [join(OPS, 'stranded_tasks.mjs'), '--repo', clean.main], { env: clean.env, encoding: 'utf8' }).stdout,
    'No stranded tasks: every task file on a branch or in a worktree is on origin/staging.\n');
  assert.deepEqual(taskMeta('---\ntitle: plain words\nstatus: TODO\n---'), { title: 'plain words', status: 'TODO' });
  assert.equal(branchState({ pushed: true, pr: null }), 'pushed · no PR');
  assert.equal(renderText({ tasks: [], checked: { prs: true, origin: false } }).split('\n').at(-1), '(origin could not be reached: "pushed" is from the local tracking refs)');
  assert.throws(() => scanStranded(join(clean.base, 'home')), /cannot read origin\/staging/);
});

test('stranded tasks: "N tasks not landed" appears in MAINTAIN only when the scan found some', (t) => {
  const rows = (...n) => actionRows(view(['rows', '0', '0', 'on', ...n.map(String)]).stdout.split('\n').filter(Boolean));
  assert.deepEqual(rows(), rows(0), 'no count yet, no row');
  assert.equal(rows(0).length, ROW_KEYS.length + 1);
  assert.deepEqual(rows(3).filter(r => !r.startsWith('__stranded__')), rows(0));
  assert.equal(plain(rows(3).find(r => r.startsWith('__stranded__'))), '__stranded__\t  📤  3 tasks not landed');
  assert.equal(plain(rows(1).find(r => r.startsWith('__stranded__'))), '__stranded__\t  📤  1 task not landed');
  const c = mkdtempSync(join(tmpdir(), 'ops-ui-pick-'));
  t.after(() => rmSync(c, { recursive: true, force: true }));
  writeFileSync(join(c, 'started'), `${Math.floor(Date.now() / 1000)}\n`);
  assert.match(plain(view(['pane', c, '__stranded__']).stdout), /building the NOT LANDED preview/);
  // the menu: the count reaches the rows, the scan runs in the background after the fetch, enter opens the list
  assert.match(menuBody('_ops_menu_state'), /\[\[ -r \$c\/stranded\.count \]\] && stranded=\$\(<"\$c\/stranded\.count"\)/);
  assert.match(menuBody('_ops_menu_state'), /rows "\$\{behind:-0\}" "\$\{ahead:-0\}" on "\$\{stranded:-0\}"/);
  const build = menuBody('_ops_cache_build');
  assert.match(build, /_ops_remote_collect "\$c" &/);
  const remote = menuBody('_ops_remote_collect');
  const scan = remote.indexOf('_ops_cache_put "$c" __stranded__');
  assert.ok(scan > remote.indexOf('git -C "$ORBIT_MAIN" fetch -q origin "$ORBIT_BASE"'), 'after the fetch in the remote worker');
  assert.ok(remote.slice(scan).includes('_ops_menu_state "$c"'), 'redraws rows after the scan');
  assert.match(menuBody('_ops_preview'), /__stranded__\)\n(?: {6}print .*\n)+ {6}node "\$OPS_DIR\/stranded_tasks\.mjs" --repo "\$main" \$\{2:\+--count-file=\$2\/stranded\.count\} ;;/);
  assert.match(menuBody('_ops_menu_step'), /^ {4}__stranded__\) _wt_stranded ;;/m);
  const wt = read(AGENTS);
  assert.match(wt, /^ {2}if \[\[ \$branch == stranded \]\]; then _wt_stranded "\$\{@:2\}"; return; fi$/m, 'wt stranded is the read-only command');
  assert.ok(opsCalls(wt).some((c) => c.includes("--title 'tasks not landed' --mode view")), 'its viewer is a shared-style view');
});

test('stranded tasks: the NOT LANDED pane and count, the menu rows and wt stranded agree on the main checkout', { skip: NO_ZSH }, (t) => {
  const fx = landingFixture(t);
  fx.branch('chore/mint-unpushed', { [tfile('T-AAAAAAAAAAAA')]: taskText('T-AAAAAAAAAAAA', 'Unpushed mint') });
  fx.branch('chore/pushed-no-pr', { [tfile('T-BBBBBBBBBBBB')]: taskText('T-BBBBBBBBBBBB', 'Pushed, no PR') }, { push: true });
  const r = spawnExited('zsh', ['-f', '-c', [
    `source ${JSON.stringify(AGENTS)}`,
    'c=$(mktemp -d); _ops_cache_put $c __stranded__; print -r -- "COUNT=$(<$c/stranded.count)"',
    '_ops_menu_state $c >/dev/null; print -r -- "ROW=$(grep __stranded__ $c/menu.on)"',
    'print -r -- "PANE<<$(<$c/pane.__stranded__)>>"',
    'print -r -- "WT<<$(wt stranded)>>"', 'rm -rf $c'].join('\n')], { cwd: fx.main, encoding: 'utf8', timeout: 60_000,
    env: { ...fx.env, ORBIT_MAIN: fx.main, ORBIT_WT: join(fx.base, 'wt'), TERM_PROGRAM: '', TMPDIR: fx.base }, detached: true });
  fx.track(r.pid);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^COUNT=2$/m);
  assert.match(plain(r.stdout), /^ROW=__stranded__\t {2}📤 {2}2 tasks not landed$/m);
  const pane = r.stdout.match(/PANE<<([\s\S]*?)>>/)[1];
  const list = r.stdout.match(/WT<<([\s\S]*?)>>/)[1];
  assert.match(pane, /^Task files that exist on a branch or in a worktree but not on origin\/staging/);
  assert.ok(list.startsWith('2 tasks not landed') && pane.endsWith(list), `the pane ends with the very list wt stranded prints:\n${pane}\n---\n${list}`);
});

// Operator review follow-ups: behavioral coverage of the new navigation and outcomes.
import { readActivity, activityRows, activityDetail, gutter } from '../ops/activity.mjs';

test('unavailable destinations are hidden without changing section shortcut meaning', { skip: NO_ZSH }, t => {
  const fx = zshFixture(t);
  const configFile = join(fx.main, '.orbit', 'config.json');
  const config = JSON.parse(read(configFile));
  delete config.backlog; delete config.chain; delete config.commands;
  writeFileSync(configFile, JSON.stringify(config));
  const c = join(fx.base, 'capabilities'); mkdirSync(c);
  const out = fx.run('_ops_capabilities > "$CAP/unavailable"; _ops_menu_state "$CAP" >/dev/null; cat "$CAP/menu.on"; sh "$OPS_DIR/ops_view.sh" pick "$CAP" 3; sh "$OPS_DIR/ops_view.sh" pick "$CAP" 1', { CAP: c });
  assert.equal(out.status, 0, out.stderr);
  const keys = out.stdout.split('\n').filter(s => s.startsWith('__')).map(s => s.split('\t')[0]);
  assert.deepEqual(keys, ['__sep_home__', '__home__', '__sep_work__', '__pm__', '__brainstorm__', '__einstein__', '__aristotle__', '__bugbash__', '__sep_maintain__', '__pull__', '__worktrees__', '__sep_config__', '__tokens__', '__load__', '__keep_awake__', '__terminal__']);
  assert.match(out.stdout, /pos\(10\)/); // MAINTAIN starts at PULL in this displayed fixture
  assert.doesNotMatch(out.stdout, /accept/, 'section navigation never executes');
  const toggled = fx.run('COLUMNS=400; _ops_toggle_unavailable "$CAP"; cat "$CAP/menu.on"; _ops_preview __refresh__', { CAP: c });
  assert.match(toggled.stdout, /unavailable: commands.refresh/);
  assert.match(toggled.stdout, /Unavailable: configure commands.refresh/);
  const back = fx.run('_ops_toggle_unavailable "$CAP"; cat "$CAP/menu.on"', { CAP: c });
  assert.doesNotMatch(back.stdout, /__refresh__/);
  assert.doesNotMatch(toggled.stdout, /__mint__/);
});

test('presentation outcomes preserve raw cleanup states and distinguish non-actions', { skip: NO_ZSH }, t => {
  assert.equal(finalState(0, true), 'exited'); assert.equal(finalState(130, true), 'interrupted');
  assert.equal(finalState(0), 'done'); assert.equal(finalState(130), 'done');
  const aborted = ev('event_msg', { type: 'turn_aborted' });
  assert.equal(codexStatus(`${started}\n${aborted}`, { whole: true }), 'done');
  assert.equal(codexStatus(`${started}\n${aborted}`, { whole: true, presentation: true }), 'interrupted');
  assert.equal(codexStatus(`${started}\n${complete}`, { whole: true, presentation: true }), 'idle');
  const fx = zshFixture(t);
  const r = fx.run('_ops_toast() { sh "$OPS_DIR/ops_view.sh" toast "$@"; }; no_dispatch() { ops_result --outcome not-performed "not dispatched: fixture"; }; _ops_run BACKLOG no_dispatch');
  assert.equal(r.status, 0, r.stderr);
  assert.match(plain(r.stdout), /○ BACKLOG · not dispatched: fixture/);
  assert.doesNotMatch(r.stdout, /✓ BACKLOG/);
  const entries = readActivity(read(fx.env.OPS_ACTIVITY_LOG));
  assert.equal(entries[0].outcome, 'not-performed');
  assert.match(activityRows(entries), /○ BACKLOG/);
});

test('activity groups interleaved projects, preserves legacy records and explains partial retention', () => {
  const log = [
    '▶\t2026-10-05 10:00:00\tPULL\ta\tone\t/repo/one',
    '▶\t2026-10-05 10:00:01\tPULL\tb\ttwo\t/repo/two',
    '│\ta\tone output', '│\tb\ttwo output', '│\ta\tmore one',
    '■\t2026-10-05 10:00:02\tPULL\t1\t2\tfailed\tfailed\ta\tone\t/repo/one',
    '■\t2026-10-05 10:00:03\tPULL\t0\t2\tcancelled\tcancelled\tb\ttwo\t/repo/two',
    '▶\t2026-10-05 10:01:00\tOLD', 'legacy output', '■\t2026-10-05 10:01:01\tOLD\t0\t1\tdone',
    '│\ttruncated\tretained tail',
  ].join('\n');
  const entries = readActivity(log);
  assert.equal(entries.length, 4);
  assert.deepEqual(entries[0].output, ['one output', 'more one']);
  assert.doesNotMatch(activityDetail(entries, 'a'), /two output/);
  assert.match(activityRows(entries, '/repo/two'), /two.*↩ PULL/);
  assert.doesNotMatch(activityRows(entries, '/repo/two'), /one output|OLD|truncated/);
  assert.match(activityRows(entries), /unknown project.*OLD/);
  assert.match(activityDetail(entries, 'truncated'), /running \/ incomplete.*partially retained/);
  assert.match(activityDetail(entries, 'absent'), /rotated/);
  assert.match(activityRows([], '/repo/one'), /No actions/);
});

test('activity viewer filters the current project, exposes all/project keys and never reruns actions', { skip: NO_ZSH }, t => {
  const fx = zshFixture(t);
  const log = fx.env.OPS_ACTIVITY_LOG;
  writeFileSync(log, `▶\t2026-10-05 10:00:00\tCURRENT\tone\tfixture\t${fx.main}\n│\tone\tretained output\n▶\t2026-10-05 10:01:00\tOTHER\ttwo\telsewhere\t/elsewhere\n`);
  const before = read(log);
  fakeBin(fx.bin, 'fzf', `const fs = require('fs'); fs.appendFileSync(process.env.OPS_LOG, JSON.stringify({tool:'fzf', argv:process.argv.slice(2), stdin:fs.readFileSync(0,'utf8')})+'\\n');`);
  const r = fx.run('_ops_activity', { OPS_ASSUME_TTY: '1' });
  assert.equal(r.status, 0, r.stderr);
  const [call] = fx.calls('fzf');
  assert.match(call.stdin, /CURRENT/); assert.doesNotMatch(call.stdin, /OTHER/);
  assert.ok(call.argv.some(a => a.includes('a:reload-sync(') && a.includes('p:reload-sync(')));
  assert.ok(call.argv.some(a => a.startsWith('--preview=') && a.includes('detail') && a.includes('{1}')));
  assert.equal(read(log), before);
  assert.equal(fx.calls('claude').length + fx.calls('codex').length, 0);
});

test('activity retention stays bounded and marks a rotated action as partially retained', { skip: NO_ZSH }, t => {
  const fx = zshFixture(t);
  const r = fx.run(`_ops_toast() { :; }; _ops_run LARGE node -e 'process.stdout.write(("retained output\\n").repeat(150000))' >/dev/null`);
  assert.equal(r.status, 0, r.stderr);
  const log = read(fx.env.OPS_ACTIVITY_LOG);
  assert.ok(Buffer.byteLength(log) <= 1000000, 'rotation keeps the newest one MB');
  const entries = readActivity(log);
  const large = entries.find(e => e.label === 'LARGE');
  assert.ok(large);
  assert.match(activityDetail(entries, large.id), /partially retained/);
});


test('R18: action logging failures are reported and returned', { skip: NO_ZSH }, t => {
  const fx = zshFixture(t);
  const r = fx.run(`node() { if [[ $2 == record ]]; then cat >/dev/null; return 7; fi; command node "$@"; }; _ops_toast() { print "toast-exit=$2"; }; _ops_run CHECK print hello`);
  assert.equal(r.status, 7, r.stderr);
  assert.match(r.stdout, /toast-exit=7/);
  assert.match(read(fx.env.OPS_ACTIVITY_LOG), /■\t[^\t]+\tCHECK\t7\t/);
});

test('UPDATE Orbit is unnumbered, behind-only, and names recovery when update would refuse', (t) => {
  const w = installedFixture(t), cache = join(w.base, 'menu'); mkdirSync(cache);
  const rows = (state) => {
    writeFileSync(join(cache, 'update.row'), state);
    const r = view(['rows', '0', '0', 'on', '2', '', '', '', '', '', cache], w.env);
    assert.equal(r.status, 0, r.stderr); return plain(r.stdout).trimEnd().split('\n');
  };
  const normal = rows('0 0 100');
  for (const state of ['unknown unknown 0', '0 1 100']) assert.deepEqual(rows(state), normal);
  const behind = rows('7 0 100');
  assert.deepEqual(behind.filter(l => !l.startsWith('__update__')), normal);
  assert.match(behind.find(l => l.startsWith('__update__')), /^__update__\t +⬆   UPDATE Orbit · 7 behind$/);
  assert.match(rows('7 1 100').find(l => l.startsWith('__update__')), /update refused: local changes or commits; see AGENTS.md/);
  assert.match(menuBody('_ops_remote_collect'), /_ops_update_put "\$c"/);
  assert.match(menuBody('_ops_cache_build'), /_ops_remote_collect "\$c" &/);
  assert.doesNotMatch(menuBody('_ops_cache_start'), /installed\.mjs|_ops_update_put/, 'opening the menu never refreshes synchronously');
  // the row the last check found, from its cache, before the builder's fetch (tests/ops-latency.test.mjs times it)
  assert.ok(menuBody('_ops_cache_start').indexOf('_ops_update_cached "$_OPS_CACHE"') < menuBody('_ops_cache_start').indexOf('_ops_menu_state'), 'the cached UPDATE row is read before the first rows are drawn');
  assert.match(menuBody('_ops_update_cached'), /installed\.mjs" behind --cached/);
  assert.match(menuBody('_ops_remote_collect'), /_ops_update_put "\$c" & update_pid=\$!/, 'the installed-copy refresh runs beside the project fetch, not before it');
  assert.match(menuBody('_ops_menu_step'), /__update__\) _ops_run "UPDATE Orbit" "\$ORBIT_HOME\/bin\/orbit" update ;;/);
});

test('a shell reloads its Orbit variables after orbit update', { skip: NO_ZSH }, t => {
  const fx = zshFixture(t), w = installedFixture(t);
  adoptFixture(fx.main, { extra: { morse: { enabled: true } } });
  const exporter = 'plugin/lib/config.mjs';
  mkdirSync(join(w.copy, 'plugin/lib'), { recursive: true });
  const configModule = JSON.stringify(join(ROOT, exporter));
  const exports = `import { configStamp, loadProject, shellEnv } from ${configModule};
const project = loadProject(process.cwd());
const out = shellEnv(project, { stamp: configStamp(project.main) });
`;
  writeFileSync(join(w.copy, exporter), exports + "console.log(out.split('\\n').filter(line => !line.startsWith('export ORBIT_MORSE_ENABLED=')).join('\\n'));\n");
  w.git(w.copy, 'add', exporter);
  w.git(w.copy, 'commit', '-qm', 'old exports');
  const oldHead = w.git(w.copy, 'rev-parse', 'HEAD');
  writeFileSync(join(w.copy, exporter), exports + 'console.log(out);\n');
  w.git(w.copy, 'commit', '-qam', 'export Morse setting');
  const newHead = w.git(w.copy, 'rev-parse', 'HEAD');
  w.git(w.copy, 'checkout', '-q', oldHead);

  const r = fx.run(`
    ORBIT_HOME=${JSON.stringify(w.copy)}
    unset ORBIT_MORSE_ENABLED
    node() { print load >> "$OPS_LOG"; command node "$@"; }
    _orbit_load "$ORBIT_MAIN" || exit 1
    print -r -- "before=\${ORBIT_MORSE_ENABLED-unset}"
    _orbit_here || exit 1
    git -C "$ORBIT_HOME" checkout -q ${newHead} || exit 1
    _orbit_here || exit 1
    print -r -- "after=$ORBIT_MORSE_ENABLED"
    _orbit_here
  `);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.trim().split('\n'), ['before=unset', 'after=1']);
  assert.deepEqual(read(fx.env.OPS_LOG).trim().split('\n'), ['load', 'load']);
});

test('an inherited shell without a checkout stamp retries a failed export load', { skip: NO_ZSH }, t => {
  const fx = zshFixture(t);
  const r = fx.run(`
    unset ORBIT_CHECKOUT_HEAD
    node() { print -u2 'fixture exporter failed'; return 1; }
    _orbit_here && exit 1
    [[ -z $ORBIT_CHECKOUT_HEAD ]] || exit 2
    unfunction node
    _orbit_here || exit 3
    [[ $ORBIT_CHECKOUT_HEAD == $(git -C "$ORBIT_HOME" rev-parse HEAD) ]]
  `);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /fixture exporter failed/);
});

test('UPDATE Orbit shows for a version tagged seconds ago, and ROLL BACK Orbit beside it whenever the check names an earlier eligible version', (t) => {
  const w = installedFixture(t), cache = join(w.base, 'menu'); mkdirSync(cache);
  const rows = (state) => {
    writeFileSync(join(cache, 'update.row'), state);
    const r = view(['rows', '0', '0', 'on', '2', '', '', '', '', '', cache], w.env);
    assert.equal(r.status, 0, r.stderr); return plain(r.stdout).trimEnd().split('\n');
  };
  const normal = rows('0 0 100 -');
  assert.ok(!normal.some(l => l.startsWith('__rollback__')), 'no earlier version: no row');
  for (const state of ['0 1 100 2026.11.04-2', 'unknown unknown 0 2026.11.04-2', '0 0 100 latest', '0 0 100'])
    assert.deepEqual(rows(state), normal, `${state}: refused, unknown, no version name or an older cache: no row`);
  const current = rows('0 0 100 2026.11.04-2');
  assert.deepEqual(current.filter(l => !l.startsWith('__rollback__')), normal, 'every other row keeps its place');
  assert.match(current.find(l => l.startsWith('__rollback__')), /^__rollback__\t +⬇   ROLL BACK Orbit · to 2026\.11\.04-2$/);
  const both = rows('1 0 100 2026.11.04-2');
  assert.match(both.find(l => l.startsWith('__update__')), /UPDATE Orbit · 1 behind$/, 'one commit to a version just tagged');
  assert.equal(both.findIndex(l => l.startsWith('__rollback__')), both.findIndex(l => l.startsWith('__update__')) + 1, 'right after UPDATE');
  assert.match(menuBody('_ops_menu_step'), /__rollback__\) _ops_run "ROLL BACK Orbit" _ops_rollback ;;/);
  assert.match(menuBody('_ops_update_put'), /_ops_cache_put "\$c" __rollback__/, 'its pane is built with UPDATE\'s');
});

test('ROLL BACK asks first: only a y typed at the terminal runs orbit update --to the earlier version, never piped input', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t);
  const home = join(fx.base, 'orbit'); mkdirSync(join(home, 'bin'), { recursive: true });
  writeFileSync(join(home, 'bin/orbit'), `#!/bin/sh\necho "ran orbit $*" >> ${JSON.stringify(join(fx.base, 'orbit.log'))}\n`, { mode: 0o755 });
  const ran = () => { try { return readFileSync(join(fx.base, 'orbit.log'), 'utf8'); } catch { return ''; } };
  const rollback = (row, input) => fx.run([
    `node() { if [[ $2 == behind ]]; then print -r -- ${JSON.stringify(row)}; return 0; fi; command node "$@"; }`,
    `ORBIT_HOME=${JSON.stringify(home)}`,
    `print -n ${JSON.stringify(input)} | _ops_rollback`].join('\n'));
  for (const input of ['n', 'y']) {
    const r = rollback('0 0 100 2026.11.04-2', input);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Roll back to 2026\.11\.04-2\? \[y\/N\]/);
    assert.equal(ran(), '', `${input} on stdin is no typed confirmation: nothing ran`);
  }
  const none = rollback('0 0 100 -', 'y');
  assert.notEqual(none.status, 0);
  assert.match(none.stdout, /No earlier eligible version/);
  assert.equal(ran(), '');
  // a typed y (read -q reads the terminal) runs exactly this
  assert.match(menuBody('_ops_rollback'), /read -q \|\| \{ print; ops_result cancelled; return 0; \}\n  print\n  "\$ORBIT_HOME\/bin\/orbit" update --to "\$previous"\n$/);
});

test('YOLO is an unnumbered toggle row after the others, always shown: on in reverse amber, off, or not allowed here', (t) => {
  const cache = mkdtempSync(join(tmpdir(), 'ops-yolo-'));
  t.after(() => rmSync(cache, { recursive: true, force: true }));
  const rows = (state) => {
    rmSync(join(cache, 'yolo.row'), { force: true });
    if (state != null) writeFileSync(join(cache, 'yolo.row'), `${state}\n`);
    writeFileSync(join(cache, 'update.row'), '7 0 100');
    const r = view(['rows', '0', '0', 'on', '2', '', '', '', '', '', cache]);
    assert.equal(r.status, 0, r.stderr);
    return { raw: r.stdout, lines: plain(r.stdout).trimEnd().split('\n') };
  };
  const none = rows(null).lines;
  assert.ok(!none.some((l) => l.startsWith('__yolo__')), 'no yolo.row yet: no row');
  const on = rows(JSON.stringify({ state: 'on', limits: 'unrestricted', migrations: { policy: 'none' } }));
  assert.deepEqual(on.lines.filter((l) => !l.startsWith('__yolo__')), none, 'every other row keeps its place and key');
  assert.equal(on.lines.at(-1), '__yolo__\t  🔥  YOLO · on · unrestricted · migration policy: none', 'last in CONFIG, no action key');
  assert.equal(rows(JSON.stringify({ state: 'on', limits: 'unrestricted', migrations: { policy: 'none' }, human: 'changed human wording' })).lines.at(-1), on.lines.at(-1));
  assert.match(rows('{broken').lines.at(-1), /YOLO · not allowed here$/);
  assert.match(on.raw, /\x1b\[1;7;38;2;255;158;100m🔥  YOLO · on/, 'reverse amber while on');
  assert.match(rows(JSON.stringify({ state: 'off', limits: 'unrestricted', migrations: { policy: 'additive' } })).lines.at(-1), /^__yolo__\t +🔥  YOLO · off: agents ask before they land$/);
  assert.match(rows(JSON.stringify({ state: 'not-allowed' })).lines.at(-1), /^__yolo__\t +🔥  YOLO · not allowed here$/, 'shown, not hidden');
  assert.match(menuBody('_ops_menu_step'), /__yolo__\) _ops_run YOLO _ops_yolo ;;/);
  assert.match(menuBody('_ops_cache_start'), /_ops_yolo_put "\$_OPS_CACHE"/, 'one status read for the row and the badge');
});

test('YOLO toggles: off at once, on only after a typed y, and says how to allow it where the repository does not', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t);
  const status = () => fx.run('node "$ORBIT_HOME/lib/yolo.mjs" status "$ORBIT_MAIN"').stdout.trim();
  const put = () => { const r = fx.run('c=$(mktemp -d); : > $c/unavailable; _ops_yolo_put $c; print -r -- "$(<$c/yolo.row)|$(<$c/unavailable)"'); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  assert.equal(JSON.parse(put().slice(0, -1)).state, 'not-allowed', 'never unavailable: the row always shows');
  const refused = fx.run('_ops_yolo </dev/null');
  assert.notEqual(refused.status, 0, 'not allowed: nothing switches');
  assert.match(refused.stdout, /add "yolo": \{ "migrations": "none" \}/, 'and it says how to allow it');
  adoptFixture(fx.main, { extra: { paths: { worktrees: join(fx.base, 'wt') }, yolo: { migrations: 'none' } } });
  assert.equal(JSON.parse(put().slice(0, -1)).state, 'off');
  // no typed y (no terminal): it stays off
  let r = fx.run('_ops_yolo </dev/null');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Switch yolo on\? \[y\/N\]/);
  assert.match(status(), /^off /);
  assert.equal(fx.run('"$ORBIT_HOME/bin/orbit" yolo on "$ORBIT_MAIN"').status, 0);
  assert.equal(JSON.parse(put().slice(0, -1)).state, 'on');
  const changedHuman = fx.run(`
    node() {
      if [[ $1 == */lib/yolo.mjs && $2 == status && $3 != --json ]]; then
        print 'an entirely different human status'; return 0
      fi
      command node "$@"
    }
    c=$(mktemp -d)
    _ops_yolo_put "$c"
    _ops_preview __yolo__ "$c"
  `);
  assert.equal(changedHuman.status, 0, changedHuman.stderr);
  assert.match(plain(changedHuman.stdout), /on since .* · unrestricted · migration policy: none \(not enforced\)/);
  assert.match(changedHuman.stdout, /Enter switches it off/);

  r = fx.run('_ops_yolo </dev/null');
  assert.equal(r.status, 0, r.stderr);
  assert.match(status(), /^off /, 'enter on an on row switches it off without asking');
});

test('UPDATE Orbit background pane and row follow the installed tools in a different adopted project', { skip: NO_ZSH }, (t) => {
  const w = installedFixture(t); w.push(32);
  adoptFixture(w.other, { base: w.branch, backlog: false, chain: false, adapter: false });
  const cache = join(w.base, 'menu'); mkdirSync(cache);
  const run = () => spawnExited('zsh', ['-f', '-c', `source "$AGENTS_FILE"
    _ops_update_put "$MENU_CACHE"
    cat "$MENU_CACHE/menu.on"
    cat "$MENU_CACHE/pane.__update__"`], {
    cwd: w.other, env: { ...w.env, AGENTS_FILE: AGENTS, MENU_CACHE: cache }, encoding: 'utf8' });
  let r = run(); assert.equal(r.status, 0, r.stderr);
  assert.match(plain(r.stdout), /UPDATE Orbit · 32 behind/);
  assert.match(r.stdout, /Enter runs orbit update/);
  assert.ok(r.stdout.includes(`${w.copy}: 32 commit(s) behind origin/trunk`));
  assert.equal(r.stdout.split('\n').filter(l => /^[a-f0-9]+ incoming/.test(l)).length, 30, 'pane caps the actual git log');
  writeFileSync(join(w.copy, 'tool'), 'changed'); r = run();
  assert.match(plain(r.stdout), /UPDATE Orbit · 32 behind · (update )?refused/, 'shortened to the list (no terminal: a 120-column one)');
  assert.match(r.stdout, /orbit update would refuse.*AGENTS.md.*recovery/);
  w.git(w.copy, 'restore', 'tool'); w.git(w.copy, 'merge', '--ff-only', 'origin/trunk'); r = run();
  assert.doesNotMatch(r.stdout, /UPDATE Orbit ·/);
});

// ── EN-MUW2X90TLNW4 AC4: the menu's rows and footer fit the list pane ──
// fzf cuts a row or footer wider than the list with "··". The list's text width is the shared style's wide layout:
// the frame's inside less the preview's 62% and the pointer and marker columns, measured with fzf 0.74.4.

/** Terminal columns: a wide emoji or fullwidth form takes two. */
const cols = (s) => [...s].reduce((n, ch) => {
  const c = ch.codePointAt(0);
  return n + (c === 0xFE0F || c === 0x200D ? 0 : c >= 0x1F000 || (c >= 0xFF00 && c <= 0xFF60) ? 2 : 1);
}, 0);
const COUNTS = '12 ready · 99 for you · 25 in flight, 3 waiting on you · 21 blocked';
const FULL_KEYS = 'enter run,1-4 section,a activity,esc terminal';

test('menu fits its list: at 78 columns no row overflows, and the BACKLOG counts shorten, then drop from the right', (t) => {
  const cache = mkdtempSync(join(tmpdir(), 'ops-fit-'));
  t.after(() => rmSync(cache, { recursive: true, force: true }));
  writeFileSync(join(cache, 'update.row'), '7 1 100');
  const rows = (width, counts = COUNTS, behind = '3') => {
    const r = view(['rows', behind, '0', 'on', '3', counts, '2 1', 'wait 2 PRs queued', '12 10 1', 'warn codex on credits', cache], width ? { OPS_LIST_COLUMNS: String(width) } : {});
    assert.equal(r.status, 0, r.stderr);
    return plain(r.stdout).trimEnd().split('\n').map((l) => l.slice(l.indexOf('\t') + 1));
  };
  const backlog = (width, counts) => rows(width, counts).find(l => l.includes('BACKLOG'));
  for (const width of [78, 60]) {
    for (const l of rows(width)) assert.ok(cols(l) <= width, `width ${width}: ${cols(l)} columns: ${l}`);
  }
  assert.equal(backlog(120), `  📋  BACKLOG  ${COUNTS}`, 'room for all of it: the counts as the view says them');
  assert.equal(backlog(undefined), `  📋  BACKLOG  ${COUNTS}`, 'no width given: as before');
  assert.equal(backlog(78), '  📋  BACKLOG  12 ready · 99 for you · 25 in flight · 3 waiting · 21 blocked', 'shortened first');
  assert.equal(backlog(60), '  📋  BACKLOG  12 ready · 99 for you · 25 in flight', 'then dropped from the right a part at a time');
  assert.equal(backlog(40), '  📋  BACKLOG  12 ready · 99 for you');
  assert.equal(backlog(78, '1 ready · 2 for you · 3 in flight · 0 blocked'), '  📋  BACKLOG  1 ready · 2 for you · 3 in flight · 0 blocked', 'no agent waiting: as written');
  assert.match(rows(78).find(l => l.includes('UPDATE')), /^ +⬆ {3}UPDATE Orbit · 7 behind · update refused; see AGENTS\.md$/, 'UPDATE\'s note, shortened to fit');
  assert.match(rows(undefined).find(l => l.includes('UPDATE')), /update refused: local changes or commits; see AGENTS\.md$/);
});

test('menu fits its list: the footer\'s key help drops keys from the right until it fits', () => {
  const keys = (width) => { const r = view(['keys', String(width)]); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  // ops_fzf's menu mode puts "↑↓ move · " before them
  const footer = (k) => `↑↓ move · ${k.split(',').join(' · ')}`;
  assert.equal(keys(78), FULL_KEYS);
  assert.equal(keys(60), 'enter run,1-4 section,a activity');
  assert.equal(keys(40), 'enter run,1-4 section');
  for (const width of [20, 40, 50, 60, 70, 74, 78, 120]) {
    const k = keys(width);
    assert.ok(FULL_KEYS.startsWith(k), `a prefix of the full help: ${k}`);
    assert.ok(k === 'enter run' || cols(footer(k)) <= width, `width ${width}: ${footer(k)}`);
  }
  assert.equal(keys(''), FULL_KEYS, 'no width: all of it');
});

test('menu fits its list: the rows and the footer are built for the list\'s width (source)', () => {
  const call = opsCalls(MENU).find((c) => c.includes('--title Ops')) ?? assert.fail('ops calls ops_fzf --title Ops');
  assert.ok(call.includes('--keys="$(sh ${(q)OPS_DIR}/ops_view.sh keys $(_ops_list_width) $help)"'), call);
  const state = menuBody('_ops_menu_state');
  assert.match(state, /local [^\n]*\bw=\$\(_ops_list_width\)/);
  for (const lit of ['off', 'on']) assert.ok(state.includes(`OPS_LIST_COLUMNS=$w ORBIT_BASE=$ORBIT_BASE sh "$v" raw_rows "\${behind:-0}" "\${ahead:-0}" ${lit} `), `the ${lit} frame`);
  assert.match(state, /_ops_state_request "\$c" group "\$w" "\$_OPS_LIST_HEIGHT"/, 'the shared grouper receives the same fitted width');
});

test('menu fits its list: _ops_list_width matches the list fzf draws in the wide layout', { skip: NO_ZSH }, () => {
  const fn = MENU.match(/^_ops_list_width\(\) \{[\s\S]*?^\}$/m)?.[0] ?? assert.fail('ops_menu.zsh defines _ops_list_width');
  // measured with fzf 0.74.4 through ops_fzf --mode menu --size wide: the columns a row's text gets
  for (const [columns, list] of [[60, 54], [68, 62], [70, 24], [120, 43], [160, 58], [200, 73], [210, 77], [0, 43]]) {
    const r = spawnExited('zsh', ['-f', '-c', `${fn}\nCOLUMNS=${columns}; _ops_list_width`], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(Number(r.stdout.trim()), list, `${columns} columns${columns ? '' : ' (no terminal: as 120)'}`);
  }
});

test('LOAD follows TOKENS without a number key, uses the local pane, polls at TOKENS cadence and opens on Enter (source)', t => {
  const c = mkdtempSync(join(tmpdir(), 'ops-load-row-')); t.after(() => rmSync(c, { recursive: true, force: true }));
  writeFileSync(join(c, 'load.row'), '\x1b[1;33mLOAD · warn memory\x1b[0m\n');
  const rows = view(['rows', '0', '0', 'on', '1', '', '', '', '', '', c]).stdout.trimEnd().split('\n');
  assert.deepEqual(rows.slice(-4).map(s => s.split('\t')[0]), ['__tokens__', '__load__', '__keep_awake__', '__terminal__']);
  assert.equal(plain(rows.find(l => l.startsWith('__load__'))), '__load__\t  💻  LOAD · warn memory');
  assert.match(menuBody('_ops_preview'), /__load__\)[\s\S]*?CHAIN_REPO_ROOT="\$main" node "\$OPS_DIR\/load.mjs" --pane --width="\$\{FZF_PREVIEW_COLUMNS:-80\}" --row-file "\$2\/load.row.new"/);
  assert.match(menuBody('_ops_load_put'), /_ops_preview __load__ "\$c"/);
  assert.match(menuBody('_ops_load_put'), /mv -f "\$c\/load.row.new" "\$c\/load.row"; _ops_menu_state/);
  assert.match(menuBody('_ops_load_watch'), /while _ops_watch_wait "\$c" "\$_OPS_TOKENS_POLL"/);
  assert.match(menuBody('_ops_cache_start'), /_ops_load_watch "\$_OPS_CACHE"[\s\S]*_OPS_LOADER=\$!/);
  assert.match(menuBody('_ops_cache_stop'), /for job in [^\n]*\$_OPS_LOADER[^\n]*; do _ops_stop_tree "\$job"; done/);
  assert.match(menuBody('_ops_menu_step'), /__load__\) _ops_load_view ;;/);
  assert.match(menuBody('_ops_load_view'), /--title 'load' --mode view/);
  assert.match(menuBody('_ops_load_view'), /load\.mjs --pane --view/);
  assert.match(menuBody('_ops_load_view'), /salvage="node \$\{\(q\)OPS_DIR\}\/load\.mjs salvage --ask"/);
  assert.match(menuBody('_ops_load_view'), /--keys='s salvage CPU/);
  assert.doesNotMatch(menuBody('_ops_load_view'), /tokens.mjs|\bgh\b/);
});

test('LOAD real menu builds the local preview and row and Enter opens the full-screen pane', { skip: NO_ZSH }, t => {
  const fx = zshFixture(t), c = join(fx.base, 'load-cache'); mkdirSync(c);
  fakeBin(fx.bin, 'fzf', `import { existsSync, writeFileSync } from 'node:fs';
    if (process.argv.includes('--version')) { console.log('0.74.4'); }
    else if (!existsSync(process.env.PICKED)) { writeFileSync(process.env.PICKED, 'yes'); console.log('__load__'); }
    else process.exit(130);`);
  const r = fx.run([
    '_ops_load_put "$CACHE"',
    'print -r -- "PANE<<$(<$CACHE/pane.__load__)>>"',
    'print -r -- "ROW<<$(grep __load__ $CACHE/menu.on)>>"',
    'print -r -- "VIEW<<$(_ops_load_view --plain)>>"',
    'ops',
  ].join('\n'), { CACHE: c, COLUMNS: '120', PICKED: join(fx.base, 'picked') });
  assert.equal(r.status, 0, r.stderr);
  const pane = plain(r.stdout.match(/PANE<<([\s\S]*?)>>/)[1]);
  const full = plain(r.stdout.match(/VIEW<<([\s\S]*?)>>/)[1]);
  for (const label of ['Memory', 'CPU', 'GPU', 'Processes', 'Verdict']) {
    assert.match(pane, new RegExp(`^${label}:`, 'm')); assert.match(full, new RegExp(`^${label}:`, 'm'));
  }
  assert.match(plain(r.stdout), /ROW<<__load__\t  💻  LOAD · (normal|warn|critical|unknown) /);
  assert.match(plain(r.stdout), /^Memory:.*\nCPU:.*\nGPU:.*\nProcesses:.*\nVerdict:/m, 'Enter draws the full pane before returning to the menu');
});

import { openViewFixture } from './helpers/open-view-fixture.mjs';
import { remainingProducerFixture, worktreeRefreshPicker } from './helpers/worktree-refresh-fixture.mjs';
import { NO_SIBLING_PTY, shellQuote, siblingPicker } from './helpers/sibling-producer-fixture.mjs';

function siblingStrandedFixture(t) {
  const fx = openViewFixture(t);
  adoptFixture(fx.main, { base: 'main', chain: false, adapter: false });
  mkdirSync(join(fx.main, 'scripts'));
  writeFileSync(join(fx.main, 'scripts/backlog.sh'), '#!/bin/sh\nprintf "[]"\n');
  const git = (...args) => {
    const r = spawnExited('git', ['-C', fx.main, ...args], { env: { ...fx.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  };
  git('init', '-q', '-b', 'main'); hermeticGit(fx.main);
  git('add', '.');
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture');
  git('remote', 'add', 'origin', fx.main);
  git('fetch', '-q', 'origin');
  const file = join(fx.main, 'docs/backlog/t-aaaaaaaaaaaa.md');
  writeFileSync(file, '---\nid: T-AAAAAAAAAAAA\ntitle: STRANDED_TASK\nstatus: TODO\n---\nFixture\n');
  writeFileSync(join(fx.base, 'bin/gh'), '#!/bin/sh\nprintf "[]"\n'); chmodSync(join(fx.base, 'bin/gh'), 0o755);
  return { ...fx, file };
}

for (const [name, send, expected] of [
  ['Escape', '\x1b', ''], ['Enter', '\r', ''], ['q', 'q', ''], ['left', '\x1b[D', ''],
  ['resume', 'r', 'T-AAAAAAAAAAAA\n'], ['fresh resume', 'R', 'T-AAAAAAAAAAAA --fresh\n'],
]) {
  test(`sibling producer: NOT LANDED retains raw mode after Node exits; ${name}`, { skip: NO_SIBLING_PTY }, t => {
    const fx = siblingStrandedFixture(t);
    const log = join(fx.base, 'resumed');
    siblingPicker(fx, { producer: 'stranded_resume.mjs', command: '_wt_stranded',
      setup: `_wt_resume() { print -r -- "$*" >> ${shellQuote(log)}; }`, keys: [{ after: 'STRANDED_TASK', send }] });
    assert.equal(existsSync(log) ? read(log) : '', expected);
    assert.deepEqual(fx.paths(), []);
  });
}

test('sibling producer: NOT LANDED opens its selected file and stays raw until Escape', { skip: NO_SIBLING_PTY }, async t => {
  const fx = siblingStrandedFixture(t);
  siblingPicker(fx, { producer: 'stranded_resume.mjs', command: '_wt_stranded', keys: [
    { after: 'STRANDED_TASK', send: 'o' }, { after: 'Opened ', send: '\x1b' },
  ] });
  await fx.waitOpened([[fx.file]]);
  assert.deepEqual(fx.paths(), [[fx.file]]);
});

test('sibling producer: NOT LANDED producer failure stays visible and Escape never resumes', { skip: NO_SIBLING_PTY }, t => {
  const fx = siblingStrandedFixture(t);
  const log = join(fx.base, 'resumed');
  const r = siblingPicker(fx, { producer: 'stranded_resume.mjs', command: '_wt_stranded', producerExit: 1,
    setup: `ORBIT_MAIN=${shellQuote(join(fx.base, 'missing'))}\n_wt_resume() { print unexpected > ${shellQuote(log)}; }`,
    keys: [{ after: 'tasks not landed', send: '\x1b' }] });
  assert.match(r.output, /resume: /);
  assert.equal(existsSync(log), false);
  assert.deepEqual(fx.paths(), []);
});

// These callers stream before fzf starts. Reattaching either producer fd to the terminal
// makes the controlled producer exit restore cooked mode underneath the live view.

for (const [name, producer, command, after] of [
  ['TOKENS', 'tokens.mjs', '_ops_tokens_view', 'Claude'],
  ['LOAD', 'load.mjs', '_ops_load_view', 'Verdict'],
  ['UNBLOCK', 'unblock_view.mjs', '_ops_unblock_view', 'unblock'],
]) {
  test(`remaining producer: ${name} stays raw after its real Node producer exits; Escape returns`, { skip: NO_SIBLING_PTY }, t => {
    const fx = remainingProducerFixture(t);
    const r = siblingPicker(fx, { producer, command, producerExit: name === 'UNBLOCK' ? 1 : 0,
      setup: 'ORBIT_BACKLOG_CLI=fixture_cli; _backlog_unblock() { print UNEXPECTED_WORK; }',
      keys: [{ after, send: '\x1b' }] });
    if (name === 'UNBLOCK') assert.match(r.output, /unblock_view: /, 'real configuration failure reaches the terminal');
    assert.doesNotMatch(r.output, /UNEXPECTED_WORK/);
    assert.deepEqual(fx.paths(), []);
  });
}

// ACTIVITY streams its rows before fzf starts too. The real activity.mjs rows, reloads and previews read a scratch
// log whose entries each retain one output line, <id>_DETAIL, so a preview names the focused row. Only a load
// binding is added: it numbers each published list in the header (ACTIVITY_LOAD_<n>).
function activityPicker(t, { setup = () => '', ...options }) {
  const fx = openViewFixture(t);
  const launches = join(fx.base, 'launches'), loads = join(fx.base, 'loads');
  for (const bin of ['claude', 'codex']) {
    writeFileSync(join(fx.base, 'bin', bin), `#!/bin/sh\necho ${bin} >> ${shellQuote(launches)}\n`); chmodSync(join(fx.base, 'bin', bin), 0o755);
  }
  // Oldest first: all projects list C1 O1 C2 O2 C3 O3 C4, this project C1 C2 C3 C4.
  const log = fx.env.OPS_ACTIVITY_LOG = join(fx.base, 'activity.log');
  writeFileSync(log, ['C4', 'O3', 'C3', 'O2', 'C2', 'O1', 'C1'].map((id, i) => {
    const [project, main] = id[0] === 'C' ? ['fixture', fx.main] : ['elsewhere', '/elsewhere'], time = `2026-10-05 10:0${i}:00`;
    return `▶\t${time}\tVIEWED\t${id}\t${project}\t${main}\n│\t${id}\t${id}_DETAIL\n■\t${time}\tVIEWED\t0\t1\tdone\tdone\t${id}\t${project}\t${main}\n`;
  }).join(''));
  const before = read(log);
  const counted = `--bind=load:transform-header:n=$(cat ${shellQuote(loads)} 2>/dev/null || echo 0); n=$((n + 1)); echo "$n" > ${shellQuote(loads)}; echo ACTIVITY_LOAD_$n`;
  const r = siblingPicker(fx, { producer: 'activity.mjs', command: '_ops_activity', ...options,
    setup: `functions[_fixture_fzf]=$functions[fzf]
      fzf() { _fixture_fzf "$@" ${shellQuote(counted)}; }
      ${setup(fx)}` });
  assert.equal(existsSync(launches) ? read(launches) : '', '', 'cancellation launches no agent');
  assert.deepEqual(fx.paths(), [], 'cancellation opens no viewer');
  assert.equal(read(log), before, 'viewing records and reruns nothing');
  return { ...r, fx };
}

test('remaining producer: ACTIVITY stays raw after its real Node producer exits; Escape returns', { skip: NO_SIBLING_PTY }, t => {
  const r = activityPicker(t, { keys: [{ after: 'C1_DETAIL', send: '\x1b' }] });
  assert.match(r.output, /ACTIVITY_LOAD_1/);
  assert.doesNotMatch(r.output, /O\d_DETAIL/, 'the first row of this project is focused');
});

test('remaining producer: ACTIVITY producer failure stays visible and Escape returns without work', { skip: NO_SIBLING_PTY }, t => {
  // Only the initial producer fails; its own console.log throws after the raw-mode gate releases it.
  const r = activityPicker(t, { producerExit: 1, keys: [{ after: 'ACTIVITY_INJECTED_FAILURE', send: '\x1b' }],
    setup: fx => {
      const fail = join(fx.base, 'activity-fail.mjs');
      writeFileSync(fail, "console.log = () => { throw new Error('ACTIVITY_INJECTED_FAILURE'); };\n");
      return `functions[_fixture_node]=$functions[node]
        node() { if [[ $2 == rows ]]; then (export NODE_OPTIONS=${shellQuote(`--import=${fail}`)}; _fixture_node "$@"); else _fixture_node "$@"; fi; }`;
    } });
  assert.match(r.output, /Error: ACTIVITY_INJECTED_FAILURE/, "the producer's diagnostic reaches the terminal");
  assert.doesNotMatch(r.output, /C1_DETAIL/);
});

test('remaining producer: ACTIVITY all, project and refresh reload real rows and keep the selection', { skip: NO_SIBLING_PTY }, t => {
  const [down, up] = ['\x1b[B', '\x1b[A'];
  const r = activityPicker(t, {
    publications: ['ACTIVITY_LOAD_1', 'ACTIVITY_LOAD_2', 'ACTIVITY_LOAD_3', 'ACTIVITY_LOAD_4'],
    keys: [
      { after: 'ACTIVITY_LOAD_1', send: down },
      { after: 'C2_DETAIL', send: 'a' },
      // a: every project, C2 still focused, so the next row is the other project's O2.
      { after: 'ACTIVITY_LOAD_2', send: down },
      { after: 'O2_DETAIL', send: down },
      { after: 'C3_DETAIL', send: 'p' },
      // p: this project again, C3 still focused, so the next row is C4, not O3.
      { after: 'ACTIVITY_LOAD_3', send: down },
      { after: 'C4_DETAIL', send: '\x12' },
      // ctrl-r: every project, C4 still focused, so the row above is O3.
      { after: 'ACTIVITY_LOAD_4', send: up },
      { after: 'O3_DETAIL', send: '\x1b' },
    ] });
  assert.deepEqual(r.publications.map(row => row.marker), ['ACTIVITY_LOAD_1', 'ACTIVITY_LOAD_2', 'ACTIVITY_LOAD_3', 'ACTIVITY_LOAD_4']);
  assert.doesNotMatch(r.output, /O1_DETAIL/, 'no reload lost the focused row');
});

test('worktree picker refresh: delayed real enumeration publishes repeated rows and Escape restores the terminal', { skip: NO_SIBLING_PTY }, t => {
  const picker = worktreeRefreshPicker(t), r = picker.run();
  assert.match(r.output, /WT_INITIAL/);
  for (const generation of [1, 2]) assert.match(r.output, new RegExp(`WT_GENERATION_${generation}`));
  assertAutomaticWorktreeGate(t, picker, r);
});

test('worktree picker refresh: scheduling before initial producer trace preserves the gate', { skip: NO_SIBLING_PTY }, t => {
  const picker = worktreeRefreshPicker(t, { initialTraceDelayMs: 3500 });
  const r = picker.run([
    { after: 'WT_INITIAL', afterFile: picker.started, send: 'refresh' },
    { after: 'WT_GENERATION_2', send: '\x1b' },
  ]);
  const trace = assertAutomaticWorktreeGate(t, picker, r);
  // The initial hold accrues fzf idle time before trace[0]. Input must wait until
  // the first automatic reload, so it cannot reset that clock at publication.
  assert.ok(picker.inputs()[0].at >= trace[2].at, 'first reload starts before the driver sends filter input');
});

// Neither producer start nor completion starts fzf's keyboard-idle clock. Initial
// scheduling/enumeration can take more than three seconds before load re-arms the timer.
function assertAutomaticWorktreeGate(t, picker, r) {
  const trace = picker.trace(), ticks = picker.ticks();
  t.diagnostic(JSON.stringify({ trace, ticks, inputs: picker.inputs(), publications: r.publications, events: r.events }));
  assert.deepEqual(r.publications.map(row => row.marker), ['WT_INITIAL', 'WT_GENERATION_1', 'WT_GENERATION_2']);
  assert.deepEqual(trace.map(row => [row.event, row.generation]),
    [['started', 0], ['completed', 0], ['started', 1], ['completed', 1], ['started', 2], ['completed', 2]]);
  for (const i of [0, 2, 4]) assert.equal(trace[i].pid, trace[i + 1].pid, 'each original producer completes');
  for (const i of [2, 4]) {
    const gate = ticks.filter(row => row.event === 'tick' && row.at > trace[i - 1].at && row.at <= trace[i].at).at(-1);
    assert.ok(gate && gate.idle >= 3, `automatic generation ${trace[i].generation} follows the production three-second idle gate; `
      + JSON.stringify({ previousCompletion: trace[i - 1], start: trace[i], gate }));
  }
  return trace;
}

test('worktree picker refresh: controlled scheduling measures the actual idle gate', { skip: NO_SIBLING_PTY }, t => {
  const picker = worktreeRefreshPicker(t, { initialEnumerationDelayMs: 3500 });
  const r = picker.run([
    { after: 'WT_INITIAL', afterFile: picker.started, send: 'refresh' },
    { after: 'WT_GENERATION_2', send: '\x1b' },
  ]);
  const trace = assertAutomaticWorktreeGate(t, picker, r);
  // The driver's acknowledgement is written only after observing reload start.
  // Thus the first gate opened before filter input, with its clock already >= 3.
  assert.ok(picker.inputs()[0].at >= trace[2].at, 'first reload starts before the driver sends filter input');
  assert.ok(picker.ticks().some(row => row.event === 'load' && row.generation === 0 && row.at <= trace[2].at));
});

test('worktree picker refresh: controlled child scheduling preserves two real automatic generations', { skip: NO_SIBLING_PTY }, t => {
  // Eight seconds + the real three-second idle gate exceed the old ten-second
  // total even when enumerations answer immediately.
  const picker = worktreeRefreshPicker(t, { startupDelayMs: 8000 });
  const r = picker.run();
  for (const generation of [1, 2]) assert.match(r.output, new RegExp(`WT_GENERATION_${generation}`));
  assert.deepEqual(r.publications.map(row => row.marker), ['WT_INITIAL', 'WT_GENERATION_1', 'WT_GENERATION_2']);
  assert.ok(r.publications[2].at > 10000, 'both publications survive the old total deadline');
  const trace = assertAutomaticWorktreeGate(t, picker, r);
  assert.ok(r.publications[0].at >= 8000, 'the picker child was held before startup');
  t.after(() => {
    assert.equal(existsSync(picker.fx.base), false, 'session cleanup removes the fixture');
    for (const row of trace.filter(row => row.event === 'started')) {
      assert.ok(sessionAbsent(row.pid, { marker: join(picker.fx.base, 'git-delay.cjs') }), 'fixture producer was reaped');
    }
  });
});

test('worktree picker refresh: bypassing the production idle gate fails the gate check after real publications', { skip: NO_SIBLING_PTY }, t => {
  const picker = worktreeRefreshPicker(t, { bypassIdleGate: true });
  const r = picker.run();
  assert.throws(() => assertAutomaticWorktreeGate(t, picker, r), /automatic generation \d follows the production three-second idle gate/);
});

test('worktree picker refresh: a startup hold longer than the PTY startup phase still reaches every publication', { skip: NO_SIBLING_PTY }, t => {
  const picker = worktreeRefreshPicker(t, { startupDelayMs: 10500 });
  const r = picker.run();
  assert.deepEqual(r.publications.map(row => row.marker), ['WT_INITIAL', 'WT_GENERATION_1', 'WT_GENERATION_2']);
  assert.ok(r.publications[0].at >= 10500, 'publication follows the complete fixture hold');
});

for (const markerPresent of [false, true]) {
  test(`worktree picker refresh: ${markerPresent ? 'repeated hold markers cannot renew startup readiness' : 'a missing hold marker exhausts its bounded phase'}`, { skip: NO_SIBLING_PTY }, t => {
    const fx = remainingProducerFixture(t);
    const file = join(fx.base, 'startup-hold');
    assert.throws(() => siblingPicker(fx, {
      startupHold: { file, delayMs: 0 },
      publications: ['WT_INITIAL'], keys: [],
      setup: markerPresent ? `touch ${shellQuote(file)}` : '',
      command: markerPresent ? `while true; do touch ${shellQuote(file)}; sleep 0.05; done` : 'sleep 60',
    }), error => {
      assert.match(error.message, markerPresent
        ? /PTY deadline awaiting producer\/raw readiness before first publication/
        : /PTY deadline awaiting fixture startup hold marker; no publication observed/);
      assert.deepEqual(JSON.parse(error.message.split('\n')[0]).publications, []);
      return true;
    });
  });
}

test('worktree picker readiness: missing first publication exhausts its bounded phase after raw readiness', { skip: NO_SIBLING_PTY }, t => {
  const picker = worktreeRefreshPicker(t, { suppressInitial: true });
  assert.throws(() => picker.run(), error => {
    assert.match(error.message, /PTY deadline awaiting first publication 'WT_INITIAL' after producer\/raw readiness; no publication observed/);
    const record = error.message.split('\n').find(line => line.startsWith('{"events":'));
    assert.ok(record, 'the deadline includes structured PTY observations');
    const observed = JSON.parse(record);
    assert.ok(observed.events.includes('producer-started-before-raw'));
    assert.deepEqual(observed.publications, []);
    return true;
  });
  // Later automatic refreshes may complete, but cannot supply the missing initial row.
  assert.deepEqual(picker.trace().filter(row => row.generation === 0).map(row => row.event), ['started', 'suppressed']);
});

// A manual ctrl-r during the filter's idle gate: generation 1 is the gate's own reload, generation 2 the manual one.
// The producer order proves serialization; the gate trace proves the manual reload did not wait for the gate. The
// gap between the second completion and the third start is spawn latency under host load (2.1 to 4.5 s observed at
// load averages 70 to 79 on 2026-11-03), so it is reported, not bounded.
function manualRefreshThroughGate(t, options) {
  const picker = worktreeRefreshPicker(t, options);
  picker.run([
    { after: 'WT_INITIAL', send: 'refresh' },
    { after: 'worktrees', afterFile: picker.started, send: '\x12' },
    { after: 'WT_GENERATION_1', ready: 'WT_ACTION_READY_1', send: '\x12' },
    { after: 'WT_GENERATION_2', send: '\x1b' },
  ]);
  const trace = picker.trace();
  assert.deepEqual(trace.slice(0, 6).map(row => [row.event, row.generation]),
    [['started', 0], ['completed', 0], ['started', 1], ['completed', 1], ['started', 2], ['completed', 2]]);
  const automatic = picker.gateOpenedAfter(trace[1].at);
  assert.ok(automatic && automatic.at <= trace[2].at, 'the automatic reload follows a gate tick the trace recorded');
  const gap = trace[4].at - trace[3].at, gate = picker.gateOpenedAfter(trace[3].at);
  return { picker, trace, gap, gate, assertManualReloadBeatsGate() {
    assert.ok(!gate || trace[4].at < gate.at, 'manual ctrl-r reloads before the idle gate opens again '
      + `(second completion to third start: ${gap} ms; the gate ${gate
        ? `opened ${gate.at - trace[3].at} ms after the second completion` : 'did not open again before the picker returned'})`);
  } };
}

test('worktree picker refresh: ctrl-r cannot replace a pending producer and works again after publication', { skip: NO_SIBLING_PTY }, t => {
  const run = manualRefreshThroughGate(t);
  run.assertManualReloadBeatsGate();
  t.diagnostic(`second completion to third start: ${run.gap} ms`);
});

test('worktree picker refresh: a manual refresh that waits for the idle gate fails the gate check, not the order check', { skip: NO_SIBLING_PTY }, t => {
  const run = manualRefreshThroughGate(t, { gatedManualRefresh: true });
  assert.ok(run.gate && run.gate.at <= run.trace[4].at, 'the gated refresh started its producer from a gate tick');
  assert.throws(() => run.assertManualReloadBeatsGate(),
    new RegExp(`manual ctrl-r reloads before the idle gate opens again \\(second completion to third start: ${run.gap} ms; the gate opened \\d+ ms after`));
});

test('worktree picker readiness: row visibility before initial EOF still sends exactly one manual refresh', { skip: NO_SIBLING_PTY }, t => {
  const picker = worktreeRefreshPicker(t, { initialEofBarrier: true });
  const r = picker.run([
    { after: 'WT_INITIAL', ready: 'WT_ACTION_READY_0', send: '\x12' },
    { after: 'WT_GENERATION_1', ready: 'WT_ACTION_READY_1', send: '\x1b' },
  ]);
  assert.deepEqual(r.events.slice(2),
    ['initial-row-before-eof', 'action-ready-0', 'input-0', 'action-ready-1', 'input-1', 'terminal-restored']);
  assert.match(r.output, /WT_GENERATION_1/);
  assert.deepEqual(picker.trace().map(row => [row.event, row.generation]),
    [['started', 0], ['completed', 0], ['started', 1], ['completed', 1]]);
});

test('worktree picker readiness: unsynchronized ctrl-r is consumed before load without refreshing', { skip: NO_SIBLING_PTY }, t => {
  const picker = worktreeRefreshPicker(t, { initialEofBarrier: true });
  const r = picker.run([
    { after: 'WT_INITIAL', send: '\x12' },
    { after: 'WT_INITIAL', ready: 'WT_ACTION_READY_0', send: '\x1b' },
  ]);
  assert.deepEqual(r.events.slice(2),
    ['input-before-eof', 'input-0', 'action-ready-1', 'input-1', 'terminal-restored']);
  assert.deepEqual(picker.trace().map(row => [row.event, row.generation]), [['started', 0], ['completed', 0]]);
  assert.doesNotMatch(r.output, /WT_GENERATION_/);
});

function initialPublicationElapsed(error, marker = 'WT_INITIAL') {
  const { publications } = JSON.parse(error.message.split('\n')[0]);
  assert.ok(Array.isArray(publications), 'PTY failure includes publication observations');
  assert.deepEqual(publications.map(row => row.marker), [marker]);
  assert.ok(Number.isFinite(publications[0].at) && publications[0].at >= 0, 'initial publication has an elapsed timestamp');
  return publications[0].at;
}

test('worktree picker readiness: missing signal fails within the PTY bound without sending ctrl-r', { skip: NO_SIBLING_PTY }, t => {
  const picker = worktreeRefreshPicker(t, { initialEofBarrier: true, missingReadiness: true });
  let initialAt;   // one publication observed (initialPublicationElapsed) means one deadline budget was spent
  assert.throws(() => picker.run([
    { after: 'WT_INITIAL', ready: 'WT_ACTION_READY_0', send: '\x12' },
    { after: 'WT_GENERATION_1', send: '\x1b' },
  ]), error => {
    assert.match(error.message, /PTY deadline awaiting action readiness 'WT_ACTION_READY_0' after 'WT_INITIAL'/);
    assert.match(error.message, /initial-row-before-eof/);
    assert.doesNotMatch(error.message, /"input-0"/);
    initialAt = initialPublicationElapsed(error);
    return true;
  });
  assert.deepEqual(picker.trace().map(row => [row.event, row.generation]), [['started', 0], ['completed', 0]]);
  assert.equal(existsSync(join(picker.fx.base, 'actions')), false);
  assert.deepEqual(picker.fx.paths(), []);
});

test('worktree picker refresh: manual refresh invalidates an already-running timer callback', { skip: NO_SIBLING_PTY }, t => {
  const picker = worktreeRefreshPicker(t, { pendingTimer: true });
  picker.run([
    { after: 'WT_INITIAL', send: 'refresh' },
    { after: 'worktrees', afterFile: picker.timerStarted, send: '\x12' },
    { after: 'WT_GENERATION_1', send: '\x1b' },
  ]);
  assert.deepEqual(picker.trace().map(row => [row.event, row.generation]),
    [['started', 0], ['completed', 0], ['started', 1], ['completed', 1]]);
});

test('worktree picker refresh: tracking follows the worktree path across reordered rows', { skip: NO_SIBLING_PTY }, t => {
  const picker = worktreeRefreshPicker(t);
  const r = picker.run([
    { after: 'WT_INITIAL', send: '\x1b[B' }, // tracked is newest initially, just below the task row
    { after: 'WT_GENERATION_2', send: '\x07' },
    { after: `FOCUS:${picker.tracked}`, send: '\x1b' },
  ]);
  assert.match(r.output, /WT_GENERATION_1/);
});

test('worktree picker refresh: suppressed publication reports the missing row explicitly', { skip: NO_SIBLING_PTY }, t => {
  const picker = worktreeRefreshPicker(t, { suppressReload: true, startupDelayMs: 6000 });
  let initialAt;   // one publication observed (initialPublicationElapsed) means one deadline budget was spent
  assert.throws(() => picker.run(), error => {
    assert.match(error.message, /PTY deadline before all keys were sent; awaiting 'WT_GENERATION_2'/);
    assert.match(error.message, /next publication 'WT_GENERATION_1', last observed 'WT_INITIAL'/);
    assert.match(error.message, /WT_INITIAL/);
    assert.match(error.message, /producer-exited-after-raw/);
    initialAt = initialPublicationElapsed(error);
    return true;
  });
  assert.ok(initialAt >= 6000, 'the negative control also waits through delayed startup');
  assert.ok(picker.trace().some(row => row.event === 'suppressed'), 'the producer really suppressed refreshed rows');
  assert.ok(!picker.trace().some(row => row.event === 'completed' && row.generation > 0));
  assert.equal(existsSync(join(picker.fx.base, 'actions')), false);
  assert.deepEqual(picker.fx.paths(), []);
});

test('worktree picker refresh: Escape during pending enumeration returns without selecting or launching', { skip: NO_SIBLING_PTY }, t => {
  const picker = worktreeRefreshPicker(t);
  picker.run([
    { after: 'WT_INITIAL', send: 'refresh' },
    { after: 'worktrees', afterFile: picker.started, send: '\x1b' },
  ]);
  assert.deepEqual(picker.trace().map(row => [row.event, row.generation]), [['started', 0], ['completed', 0], ['started', 1]]);
});

test('worktree picker refresh: driver held two seconds still sends Escape inside the pending reload', { skip: NO_SIBLING_PTY }, t => {
  const picker = worktreeRefreshPicker(t);
  picker.run([
    { after: 'WT_INITIAL', send: 'refresh' },
    { after: 'worktrees', afterFile: picker.started, delayMs: 2000, send: '\x1b' },
  ]);
  assert.deepEqual(picker.trace().map(row => [row.event, row.generation]),
    [['started', 0], ['completed', 0], ['started', 1]]);
});

test('worktree picker refresh: missing key acknowledgement fails within the bounded wait', { skip: NO_SIBLING_PTY }, t => {
  const picker = worktreeRefreshPicker(t, { missingAcknowledgement: true });
  assert.throws(() => picker.run([
    { after: 'WT_INITIAL', send: 'refresh' },
    { after: 'worktrees', afterFile: picker.started, send: '\x12' },
    { after: 'WT_GENERATION_1', send: '\x1b' },
  ]), /missing acknowledgement: .*wt-key-1-sent/);
  assert.equal(read(join(picker.fx.base, 'wt-ack-error')),
    `missing acknowledgement: ${join(picker.fx.base, 'wt-key-1-sent')}`);
  assert.ok(picker.trace().some(row => row.event === 'started' && row.generation === 1));
  assert.equal(picker.trace().some(row => row.event === 'completed' && row.generation > 0), false,
    'expiry never publishes a pending generation');
});

test('worktree picker refresh: delayed missing acknowledgement reports its filename', { skip: NO_SIBLING_PTY }, t => {
  const picker = worktreeRefreshPicker(t, { missingAcknowledgement: true });
  let trace = [];
  t.after(() => {
    assert.equal(existsSync(picker.fx.base), false, 'session cleanup removes the fixture');
    for (const row of trace.filter(row => row.event === 'started')) {
      assert.ok(sessionAbsent(row.pid, { marker: join(picker.fx.base, 'git-delay.cjs') }), 'fixture producer was reaped');
    }
  });
  assert.throws(() => picker.run([
    // Reserve the ready action window, then start the reload late in the
    // publication phase: six seconds + the five-second ack wait exceed ten.
    { after: 'WT_INITIAL', ready: 'WT_ACTION_READY_0', delayMs: 6000, send: '\x12' },
    { after: 'worktrees', afterFile: picker.started, send: '\x12' },
    { after: 'WT_GENERATION_1', send: '\x1b' },
  ]), error => {
    trace = picker.trace();
    const file = join(picker.fx.base, 'wt-ack-error');
    t.diagnostic(`acknowledgement error exists at driver exit: ${existsSync(file)}`);
    assert.match(error.message, /missing acknowledgement: .*wt-key-1-sent/);
    assert.equal(read(file), `missing acknowledgement: ${join(picker.fx.base, 'wt-key-1-sent')}`);
    const { events, output } = JSON.parse(error.message.split('\n')[0]);
    assert.deepEqual(events, ['producer-started-before-raw', 'producer-exited-after-raw',
      'action-ready-0', 'input-0', 'awaiting-expected-error', 'input-1', 'expected-error-observed']);
    assert.doesNotMatch(output, /WT_GENERATION_/);
    initialPublicationElapsed(error);
    return true;
  });
  assert.ok(trace.some(row => row.event === 'started' && row.generation === 1));
  assert.ok(trace.find(row => row.event === 'started' && row.generation === 1).at - trace[1].at >= 6000,
    'the reload starts after the controlled driver delay');
  assert.equal(trace.some(row => row.event === 'completed' && row.generation > 0), false,
    'expiry never publishes a pending generation');
});

test('worktree picker refresh: absent expected error fails without inventing an acknowledgement diagnostic', { skip: NO_SIBLING_PTY }, t => {
  const picker = worktreeRefreshPicker(t, { missingAcknowledgement: true });
  const instrument = join(picker.fx.base, 'git-delay.cjs'), file = join(picker.fx.base, 'wt-ack-error');
  const source = read(instrument);
  const faulty = source.replace(`writeFileSync(${JSON.stringify(file)}, message);`, '/* error publication withheld */');
  assert.notEqual(faulty, source, 'fault injection removes the producer error publication');
  writeFileSync(instrument, faulty);
  assert.throws(() => picker.run([
    { after: 'WT_INITIAL', ready: 'WT_ACTION_READY_0', send: '\x12' },
    { after: 'worktrees', afterFile: picker.started, send: '\x12' },
    { after: 'WT_GENERATION_1', send: '\x1b' },
  ]), error => {
    assert.ok(error.message.includes(`PTY deadline awaiting expected error file '${file}'`));
    assert.doesNotMatch(error.message, /missing acknowledgement:/);
    const { events, output } = JSON.parse(error.message.split('\n')[0]);
    assert.ok(events.includes('awaiting-expected-error'));
    assert.ok(events.includes('input-1'));
    assert.ok(!events.includes('expected-error-observed'));
    assert.doesNotMatch(output, /WT_GENERATION_/);
    return true;
  });
  assert.equal(existsSync(file), false);
  const trace = picker.trace();
  assert.ok(trace.some(row => row.event === 'started' && row.generation === 1));
  assert.equal(trace.some(row => row.event === 'completed' && row.generation > 0), false);
  t.after(() => {
    assert.equal(existsSync(picker.fx.base), false, 'session cleanup removes the fixture');
    for (const row of trace.filter(row => row.event === 'started')) {
      assert.ok(sessionAbsent(row.pid, { marker: instrument }), 'fixture producer was reaped');
    }
  });
});

test('worktree picker refresh: Escape during a tracked refresh aborts with one key', { skip: NO_SIBLING_PTY }, t => {
  const picker = worktreeRefreshPicker(t);
  picker.run([
    { after: 'WT_INITIAL', ready: 'WT_ACTION_READY_0', send: '\x12' },
    { after: 'worktrees', afterFile: picker.started, send: '\x1b' },
  ]);
  assert.deepEqual(picker.trace().map(row => [row.event, row.generation]), [['started', 0], ['completed', 0], ['started', 1]]);
});

// Preload only instruments the target process: its real pane builder and service isolation
// stay intact. Completion markers are emitted with its actual rows, never by a replacement pane.
function remainingRefreshPicker(t, name, { failReload = false, salvage = false, holdFirstReload = false,
  initialEofBarrier = false, missingReadiness = false, missingAcknowledgement = false, startupDelayMs = 0, reloadStartDelayMs = 0,
  reloadDelayMs = salvage ? 1000 : 400 } = {}) {
  const fx = remainingProducerFixture(t), producer = `${name.toLowerCase()}.mjs`;
  const traceFile = join(fx.base, 'refresh-trace'), preload = join(fx.base, 'refresh.mjs');
  const started = join(fx.base, 'reload-started'), acknowledgements = join(fx.base, 'reload-acknowledgements.json');
  const ackError = join(fx.base, 'reload-ack-error');
  writeFileSync(preload, `import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
    if (process.argv[1] === ${JSON.stringify(join(OPS, producer))}) {
      const file = ${JSON.stringify(join(fx.base, 'generation'))};
      const expected = JSON.parse(readFileSync(${JSON.stringify(acknowledgements)}, 'utf8'));
      const pendingKeysSent = () => expected.every(file => existsSync(file));
      const trace = (event, generation) => appendFileSync(${JSON.stringify(traceFile)}, JSON.stringify({ event, generation, pid: process.pid, at: Date.now(), pendingKeysSent: pendingKeysSent() }) + '\\n');
      if (process.argv[2] === 'salvage') {
        trace('salvage', Number(readFileSync(file, 'utf8')));
        // Only this explicitly mutating action is stubbed; never inspect or kill the user's processes.
        // A quick salvage returns before the next tick; the post-action reload must own the timer.
        if (!${salvage}) await new Promise(r => setTimeout(r, 400));
        process.exit(0);
      }
      const generation = existsSync(file) ? Number(readFileSync(file, 'utf8')) + 1 : 0; // safety-allow: the producer's own counter, written whole at the start of the producer before it
      writeFileSync(file, String(generation));
      // Controlled scheduling fault: delay reload readiness, not its acknowledgement deadline.
      if (generation && ${reloadStartDelayMs}) await new Promise(r => setTimeout(r, ${reloadStartDelayMs}));
      trace(generation ? 'reload-started' : 'initial-started', generation);
      if (generation) {
        writeFileSync(${JSON.stringify(started)}, 'ready');
        const deadline = Date.now() + 5000;
        while (!pendingKeysSent()) {
          if (Date.now() >= deadline) {
            const message = 'missing acknowledgement: ' + expected.filter(file => !existsSync(file)).join(', ');
            writeFileSync(${JSON.stringify(ackError)}, message);
            throw new Error(message);
          }
          await new Promise(r => setTimeout(r, 10));
        }
        // Acknowledgement proves delivery. Cancellation cases still wait for
        // fzf to consume Escape and abort; delivery alone must not release them.
        if (${holdFirstReload} && generation === 1) await new Promise(() => setInterval(() => {}, 1000));
        // Keep deliberate producer latency for the timer/publication tests;
        // pending-key ordering is owned by the acknowledgement above.
        await new Promise(r => setTimeout(r, ${reloadDelayMs}));
        if (${failReload}) {
          trace('reload-failed', generation);
          console.log(${JSON.stringify(name + '_REFRESH_FAILED (fixture exit 7)')});
          process.exit(7);
        }
      }
      const write = process.stdout.write.bind(process.stdout);
      let rows = '';
      process.stdout.write = chunk => { rows += chunk; return true; };
      process.on('exit', code => {
        if (code) return;
        trace(generation ? 'reload-completed' : 'initial-completed', generation);
        write(${JSON.stringify(name)} + '_GENERATION_' + generation + '\\n' + rows);
      });
    }
  `);
  fx.env.NODE_OPTIONS = `--import=${preload}`;
  return {
    fx,
    started,
    trace: () => existsSync(traceFile) ? read(traceFile).trim().split('\n').map(JSON.parse) : [],
    run(after = `${name}_GENERATION_2`, keys = [
      ...(salvage ? [{ after: `${name}_GENERATION_0`, ready: 'LOAD_ACTION_READY_0', send: 's' }] : []),
      { after, send: '\x1b' },
    ]) {
      const expected = [];
      keys = keys.map((key, index) => {
        if (key.afterFile !== started) return key;
        const sentFile = join(fx.base, 'reload-key-' + index + '-sent');
        expected.push(sentFile);
        return { ...key, sentFile: missingAcknowledgement ? undefined : sentFile };
      });
      // The complete pending-key wait list exists before any producer starts.
      writeFileSync(acknowledgements, JSON.stringify(expected));
      const poll = salvage ? 0.5 : 0.2, q = shellQuote;
      const ready = join(fx.base, 'action-ready.mjs');
      writeFileSync(ready, `import { readFileSync } from 'node:fs';
        const generation = readFileSync(${JSON.stringify(join(fx.base, 'generation'))}, 'utf8');
        const signal = 'LOAD_ACTION_READY_' + generation;
        if (${JSON.stringify(keys.map(key => key.ready).filter(Boolean))}.includes(signal)) {
          // Reserve only the requested action's window, after production rebind(s).
          // The s wrapper ends this reservation before the production actions run.
          console.log('unbind(every(${poll}))' + (${missingReadiness} ? '' : '+change-header(' + signal + ')'));
        }
      `);
      const lastGeneration = Math.max(0, ...keys.map(key =>
        Number(key.after.match(new RegExp(`^${name}_GENERATION_(\\d+)$`))?.[1] ?? 0)));
      let r;
      try {
        r = siblingPicker(fx, { producer, command: `_ops_${name.toLowerCase()}_view`, initialEofBarrier,
          expectedError: missingAcknowledgement ? { afterFile: started, file: ackError } : undefined,
          // Startup, each expected visible generation and Escape have bounded phases.
          // Producer traces and action readiness do not renew these publication waits.
          publications: Array.from({ length: lastGeneration + 1 }, (_, i) => `${name}_GENERATION_${i}`),
          setup: `sleep ${startupDelayMs / 1000}
            _OPS_TOKENS_POLL=${poll}
            functions[_fixture_fzf]=$functions[fzf]
            fzf() {
              local -a args; local arg
              for arg in "$@"; do
                if [[ $arg == --bind=load:* && $arg == *'rebind(s)'* ]]; then
                  arg+=${q(`+transform(${q(process.execPath)} ${q(ready)})`)}
                elif [[ $arg == --bind=s:* ]]; then
                  # Restore the normal pre-action state: production must pause its own timer.
                  arg="--bind=s:rebind(every(${poll}))+\${arg#--bind=s:}"
                fi
                args+=("$arg")
              done
              _fixture_fzf "\${args[@]}"
            }`, keys });
      } catch (error) {
        if (existsSync(ackError)) error.message += '\n' + read(ackError);
        throw error;
      }
      if (existsSync(ackError)) assert.fail(read(ackError));
      assert.ok(r.events.includes('terminal-restored'), 'Escape restores terminal attributes');
      return r;
    },
  };
}

for (const [name, afterPending] of [['TOKENS', false], ['LOAD', false], ['LOAD', true]]) {
  test(`remaining producer: ${name} controlled child scheduling preserves ${afterPending ? 'three generations across one salvage' : 'two real automatic reloads'}`, { skip: NO_SIBLING_PTY }, t => {
    // Startup + two real reloads exceed the old total even on a fast runner;
    // the PTY driver's per-publication deadline diagnoses a missing generation.
    const pane = remainingRefreshPicker(t, name, { startupDelayMs: 6000, reloadDelayMs: 2500 });
    let trace;
    try {
      const last = afterPending ? 3 : 2;
      const r = afterPending ? pane.run('', [
        { after: 'LOAD_GENERATION_0', afterFile: pane.started, send: 's' },
        { after: 'LOAD_GENERATION_1', ready: 'LOAD_ACTION_READY_1', send: 's' },
        { after: 'LOAD_GENERATION_3', send: '\x1b' },
      ]) : pane.run();
      const markers = Array.from({ length: last + 1 }, (_, i) => `${name}_GENERATION_${i}`);
      for (const marker of markers) assert.ok(r.output.includes(marker), `real pane publishes ${marker}`);
      assert.match(r.output, name === 'TOKENS' ? /Claude/ : /Verdict/);
      trace = pane.trace();
      const producers = trace.filter(row => row.event !== 'salvage').slice(0, (last + 1) * 2);
      assert.deepEqual(producers.map(row => [row.event, row.generation]), [
        ['initial-started', 0], ['initial-completed', 0],
        ['reload-started', 1], ['reload-completed', 1],
        ['reload-started', 2], ['reload-completed', 2],
        ...(afterPending ? [['reload-started', 3], ['reload-completed', 3]] : []),
      ]);
      for (let i = 0; i < producers.length; i += 2) {
        assert.equal(producers[i].pid, producers[i + 1].pid, 'each original producer completes');
        if (i) assert.ok(producers[i + 1].at - producers[i].at >= 2500, 'controlled reload delay was applied');
      }
      assert.deepEqual(trace.filter(row => row.event === 'salvage').map(row => row.generation), afterPending ? [1] : [],
        'pending salvage is suppressed; only the one ready action runs');
      assert.deepEqual(r.publications.map(row => row.marker), markers);
      assert.ok(r.publications[0].at >= 6000, 'child startup was held before fzf');
      assert.ok(r.publications.at(-1).at > 10000, 'real publications outlive the old total deadline');
      assert.deepEqual(pane.fx.paths(), []);
    } finally {
      trace = pane.trace();
      t.diagnostic(JSON.stringify(trace.map(row => ({ ...row, at: row.at - trace[0].at }))));
      t.after(() => {
        assert.equal(existsSync(pane.fx.base), false, 'session cleanup removes the fixture');
        for (const row of trace.filter(row => row.event.endsWith('-started'))) {
          assert.ok(sessionAbsent(row.pid, { marker: `${name.toLowerCase()}.mjs` }), 'fixture producer was reaped');
        }
      });
    }
  });
}

for (const name of ['TOKENS', 'LOAD']) {
  test(`remaining producer: ${name} publishes controlled delayed real Node reloads and rearms the timer`, { skip: NO_SIBLING_PTY }, t => {
    const pane = remainingRefreshPicker(t, name);
    try {
      const r = pane.run();
      for (const generation of [0, 1, 2]) assert.match(r.output, new RegExp(`${name}_GENERATION_${generation}`));
      assert.match(r.output, name === 'TOKENS' ? /Claude/ : /Verdict/);
      const trace = pane.trace();
      assert.deepEqual(trace.slice(0, 6).map(row => row.event),
        ['initial-started', 'initial-completed', 'reload-started', 'reload-completed', 'reload-started', 'reload-completed']);
      for (const i of [0, 2, 4]) assert.equal(trace[i].pid, trace[i + 1].pid, 'each original producer completes');
      assert.ok(!trace.some(row => row.event === 'salvage'), 'Escape never runs salvage');
      assert.deepEqual(pane.fx.paths(), []);
    } catch (error) {
      t.diagnostic(JSON.stringify(pane.trace()));
      throw error;
    }
  });

  test(`remaining producer: ${name} rejects a failed refresh with a missing generation diagnostic`, { skip: NO_SIBLING_PTY }, t => {
    const pane = remainingRefreshPicker(t, name, { failReload: true, startupDelayMs: 6000 });
    let initialAt;   // one publication observed (initialPublicationElapsed) means one deadline budget was spent
    assert.throws(() => pane.run(`${name}_GENERATION_1`), error => {
      assert.match(error.message, new RegExp(`PTY deadline before all keys were sent; awaiting '${name}_GENERATION_1'`));
      assert.match(error.message, new RegExp(`next publication '${name}_GENERATION_1', last observed '${name}_GENERATION_0'`));
      assert.match(error.message, new RegExp(`${name}_GENERATION_0`));
      assert.match(error.message, /producer-exited-after-raw/);
      initialAt = initialPublicationElapsed(error, `${name}_GENERATION_0`);
      return true;
    });
    assert.ok(initialAt >= 6000, 'the failed-publication control also waits through delayed startup');
    assert.ok(pane.trace().some(row => row.event === 'reload-failed'), 'the delayed refresh really failed');
    assert.ok(!pane.trace().some(row => ['reload-completed', 'salvage'].includes(row.event)));
    assert.deepEqual(pane.fx.paths(), []);
  });

  test(`remaining producer: ${name} failed refresh is visible and Escape returns without salvage`, { skip: NO_SIBLING_PTY }, t => {
    const pane = remainingRefreshPicker(t, name, { failReload: true });
    const r = pane.run(`${name}_REFRESH_FAILED`);
    assert.match(r.output, new RegExp(`${name}_GENERATION_0`));
    assert.ok(pane.trace().some(row => row.event === 'reload-failed'));
    assert.ok(!pane.trace().some(row => ['reload-completed', 'salvage'].includes(row.event)));
    assert.deepEqual(pane.fx.paths(), []);
  });

  test(`remaining producer: ${name} Escape cancels an in-flight refresh without salvage`, { skip: NO_SIBLING_PTY }, t => {
    const pane = remainingRefreshPicker(t, name, { holdFirstReload: true });
    pane.run('', [{ after: `${name}_GENERATION_0`, afterFile: pane.started, send: '\x1b' }]);
    assert.deepEqual(pane.trace().map(row => row.event), ['initial-started', 'initial-completed', 'reload-started']);
    assert.deepEqual(pane.fx.paths(), []);
  });
}

test('remaining producer: LOAD publishes its delayed post-salvage refresh and resumes timed refreshes', { skip: NO_SIBLING_PTY }, t => {
  const pane = remainingRefreshPicker(t, 'LOAD', { salvage: true });
  try {
    const r = pane.run();
    for (const generation of [0, 1, 2]) assert.match(r.output, new RegExp(`LOAD_GENERATION_${generation}`));
    assert.deepEqual(pane.trace().slice(0, 7).map(row => row.event),
      ['initial-started', 'initial-completed', 'salvage', 'reload-started', 'reload-completed', 'reload-started', 'reload-completed']);
    assert.equal(pane.trace().filter(row => row.event === 'salvage').length, 1);
    assert.deepEqual(pane.fx.paths(), []);
  } catch (error) {
    t.diagnostic(JSON.stringify(pane.trace()));
    throw error;
  }
});

test('LOAD salvage readiness: row visibility before initial EOF still sends exactly one successful action', { skip: NO_SIBLING_PTY }, t => {
  const pane = remainingRefreshPicker(t, 'LOAD', { salvage: true, initialEofBarrier: true });
  const r = pane.run('', [
    { after: 'LOAD_GENERATION_0', ready: 'LOAD_ACTION_READY_0', send: 's' },
    // Freeze only after the timed reload publishes, so delayed Escape cannot add a third reload.
    { after: 'LOAD_GENERATION_2', ready: 'LOAD_ACTION_READY_2', send: '\x1b' },
  ]);
  assert.deepEqual(r.events.slice(2), ['initial-row-before-eof', 'action-ready-0', 'input-0', 'action-ready-1', 'input-1', 'terminal-restored']);
  for (const generation of [0, 1, 2]) assert.match(r.output, new RegExp(`LOAD_GENERATION_${generation}`));
  assert.deepEqual(pane.trace().map(row => row.event),
    ['initial-started', 'initial-completed', 'salvage', 'reload-started', 'reload-completed', 'reload-started', 'reload-completed']);
  assert.equal(pane.trace().filter(row => row.event === 'salvage').length, 1);
});

test('LOAD salvage readiness: unsynchronized input is consumed before load and never salvages', { skip: NO_SIBLING_PTY }, t => {
  const pane = remainingRefreshPicker(t, 'LOAD', { salvage: true, initialEofBarrier: true });
  const r = pane.run('', [
    { after: 'LOAD_GENERATION_0', send: 's' },
    { after: 'LOAD_GENERATION_2', ready: 'LOAD_ACTION_READY_2', send: '\x1b' },
  ]);
  assert.ok(r.events.includes('input-before-eof'));
  assert.deepEqual(pane.trace().map(row => row.event),
    ['initial-started', 'initial-completed', 'reload-started', 'reload-completed', 'reload-started', 'reload-completed']);
  assert.deepEqual(pane.fx.paths(), []);
});

test('LOAD salvage readiness: missing signal fails within the PTY bound without sending salvage', { skip: NO_SIBLING_PTY }, t => {
  const pane = remainingRefreshPicker(t, 'LOAD', { salvage: true, initialEofBarrier: true, missingReadiness: true, startupDelayMs: 6000 });
  let initialAt;   // one publication observed (initialPublicationElapsed) means one deadline budget was spent
  assert.throws(() => pane.run(), error => {
    assert.match(error.message, /PTY deadline awaiting action readiness 'LOAD_ACTION_READY_0' after 'LOAD_GENERATION_0'/);
    assert.match(error.message, /initial-row-before-eof/);
    assert.doesNotMatch(error.message, /"input-0"/);
    initialAt = initialPublicationElapsed(error, 'LOAD_GENERATION_0');
    return true;
  });
  assert.ok(initialAt >= 6000, 'the missing-readiness control also waits through delayed startup');
  assert.deepEqual(pane.trace().map(row => row.event), ['initial-started', 'initial-completed']);
  assert.deepEqual(pane.fx.paths(), []);
});

test('remaining producer: LOAD suppresses salvage during refresh and Escape still returns', { skip: NO_SIBLING_PTY }, t => {
  const pane = remainingRefreshPicker(t, 'LOAD', { holdFirstReload: true });
  pane.run('', [{ after: 'LOAD_GENERATION_0', afterFile: pane.started, send: 's\x1b' }]);
  assert.deepEqual(pane.trace().map(row => row.event), ['initial-started', 'initial-completed', 'reload-started']);
  assert.deepEqual(pane.fx.paths(), []);
});

for (const delayMs of [0, 2000]) {
  test(`remaining producer: LOAD enables salvage after the pending refresh publishes and resumes polling${delayMs ? ' with the pending driver held two seconds' : ''}`, { skip: NO_SIBLING_PTY }, t => {
    const pane = remainingRefreshPicker(t, 'LOAD');
    try {
      const r = pane.run('', [
        { after: 'LOAD_GENERATION_0', afterFile: pane.started, delayMs, send: 's' },
        { after: 'LOAD_GENERATION_1', ready: 'LOAD_ACTION_READY_1', send: 's' },
        { after: 'LOAD_GENERATION_3', send: '\x1b' },
      ]);
      assert.match(r.output, /LOAD_GENERATION_2/);
      const expected = ['initial-started', 'initial-completed', 'reload-started', 'reload-completed',
        'salvage', 'reload-started', 'reload-completed', 'reload-started', 'reload-completed'];
      assert.deepEqual(pane.trace().slice(0, expected.length).map(row => row.event), expected);
      assert.deepEqual(pane.trace().filter(row => row.event === 'salvage').map(row => row.generation), [1]);
      assert.equal(pane.trace().find(row => row.event === 'reload-completed' && row.generation === 1).pendingKeysSent, true,
        'the pending key was acknowledged before the first reload completed');
      assert.deepEqual(pane.fx.paths(), []);
    } catch (error) {
      t.diagnostic(JSON.stringify(pane.trace()));
      throw error;
    }
  });
}

test('remaining producer: LOAD missing pending-key acknowledgement fails without publication or salvage', { skip: NO_SIBLING_PTY }, t => {
  const pane = remainingRefreshPicker(t, 'LOAD', { missingAcknowledgement: true });
  assert.throws(() => pane.run('', [
    { after: 'LOAD_GENERATION_0', afterFile: pane.started, send: 's' },
    { after: 'LOAD_GENERATION_1', ready: 'LOAD_ACTION_READY_1', send: 's' },
    { after: 'LOAD_GENERATION_3', send: '\x1b' },
  ]), error => {
    assert.ok(error.message.includes('missing acknowledgement: ' + join(pane.fx.base, 'reload-key-0-sent')));
    initialPublicationElapsed(error, 'LOAD_GENERATION_0');
    assert.match(error.message, /"input-0"/);
    assert.doesNotMatch(error.message, /"input-1"/);
    return true;
  });
  assert.ok(pane.trace().some(row => row.event === 'reload-started' && row.generation === 1));
  assert.equal(pane.trace().some(row => ['reload-completed', 'salvage'].includes(row.event)), false,
    'expiry never releases a pending generation or salvage');
  assert.deepEqual(pane.fx.paths(), []);
});

test('remaining producer: LOAD delayed missing acknowledgement reports its filename', { skip: NO_SIBLING_PTY }, t => {
  const pane = remainingRefreshPicker(t, 'LOAD', { missingAcknowledgement: true, reloadStartDelayMs: 6000 });
  let trace = [];
  t.after(() => {
    assert.equal(existsSync(pane.fx.base), false, 'session cleanup removes the fixture');
    for (const row of trace.filter(row => row.event.endsWith('-started'))) {
      assert.ok(sessionAbsent(row.pid, { marker: 'load.mjs' }), 'fixture producer was reaped');
    }
  });
  assert.throws(() => pane.run('', [
    { after: 'LOAD_GENERATION_0', afterFile: pane.started, send: 's' },
    { after: 'LOAD_GENERATION_1', ready: 'LOAD_ACTION_READY_1', send: 's' },
    { after: 'LOAD_GENERATION_3', send: '\x1b' },
  ]), error => {
    trace = pane.trace();
    const file = join(pane.fx.base, 'reload-ack-error');
    t.diagnostic(`acknowledgement error exists at driver exit: ${existsSync(file)}`);
    assert.ok(error.message.includes('missing acknowledgement: ' + join(pane.fx.base, 'reload-key-0-sent')), error.message);
    assert.equal(read(file), `missing acknowledgement: ${join(pane.fx.base, 'reload-key-0-sent')}`);
    const { events, output } = JSON.parse(error.message.split('\n')[0]);
    assert.deepEqual(events, ['producer-started-before-raw', 'producer-exited-after-raw',
      'awaiting-expected-error', 'input-0', 'expected-error-observed']);
    assert.doesNotMatch(output, /LOAD_GENERATION_[1-9]/);
    initialPublicationElapsed(error, 'LOAD_GENERATION_0');
    return true;
  });
  assert.ok(trace.find(row => row.event === 'reload-started').at - trace[1].at >= 6000,
    'reload acknowledgement wait starts late in the publication phase');
  assert.equal(trace.some(row => ['reload-completed', 'salvage'].includes(row.event)), false,
    'expiry never releases a pending generation or salvage');
  assert.deepEqual(pane.fx.paths(), []);
});

test('remaining producer: LOAD delayed missing acknowledgement fails when the error file is absent', { skip: NO_SIBLING_PTY }, t => {
  const pane = remainingRefreshPicker(t, 'LOAD', { missingAcknowledgement: true, reloadStartDelayMs: 6000 });
  const instrument = join(pane.fx.base, 'refresh.mjs'), file = join(pane.fx.base, 'reload-ack-error');
  const source = read(instrument);
  const faulty = source.replace(`writeFileSync(${JSON.stringify(file)}, message);`, '/* error publication withheld */');
  assert.notEqual(faulty, source, 'fault injection removes producer error publication');
  writeFileSync(instrument, faulty);
  let trace = [];
  t.after(() => {
    assert.equal(existsSync(pane.fx.base), false, 'session cleanup removes the fixture');
    for (const row of trace.filter(row => row.event.endsWith('-started'))) {
      assert.ok(sessionAbsent(row.pid, { marker: 'load.mjs' }), 'fixture producer was reaped');
    }
  });
  assert.throws(() => pane.run('', [
    { after: 'LOAD_GENERATION_0', afterFile: pane.started, send: 's' },
    { after: 'LOAD_GENERATION_1', ready: 'LOAD_ACTION_READY_1', send: 's' },
    { after: 'LOAD_GENERATION_3', send: '\x1b' },
  ]), error => {
    assert.ok(error.message.includes(`PTY deadline awaiting expected error file '${file}'`));
    assert.doesNotMatch(error.message, /missing acknowledgement:/);
    const { events, output } = JSON.parse(error.message.split('\n')[0]);
    assert.deepEqual(events, ['producer-started-before-raw', 'producer-exited-after-raw',
      'awaiting-expected-error', 'input-0']);
    assert.doesNotMatch(output, /LOAD_GENERATION_[1-9]/);
    initialPublicationElapsed(error, 'LOAD_GENERATION_0');
    return true;
  });
  assert.equal(existsSync(file), false);
  trace = pane.trace();
  assert.ok(trace.some(row => row.event === 'reload-started' && row.generation === 1));
  assert.equal(trace.some(row => ['reload-completed', 'salvage'].includes(row.event)), false);
  assert.deepEqual(pane.fx.paths(), []);
});

function mergeQueuePicker(t, { delayReload = false, failReload = false } = {}) {
  const fx = remainingProducerFixture(t), producer = join(fx.base, 'merge-status.mjs');
  const trace = join(fx.base, 'reload-trace');
  writeFileSync(producer, `import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
    const file = ${JSON.stringify(join(fx.base, 'merge-drawn'))};
    const trace = ${JSON.stringify(trace)};
    const record = event => appendFileSync(trace, JSON.stringify({ event, pid: process.pid }) + '\\n');
    if (existsSync(file)) {
      record('reload-started');
      if (${failReload}) { record('reload-failed'); process.exit(7); }
      // Deliberately outlast the 200 ms poll: repeated reload-sync used to cancel each producer.
      if (${delayReload}) await new Promise(r => setTimeout(r, 400));
      const generation = Number(readFileSync(file, 'utf8')) + 1;
      writeFileSync(file, String(generation));
      record('reload-published');
      console.log(generation === 1 ? 'MERGE_RELOADED' : 'MERGE_RELOADED_AGAIN');
    } else {
      console.log('MERGE_INITIAL'); writeFileSync(file, '0');
    }`);
  return {
    fx,
    trace: () => existsSync(trace) ? read(trace).trim().split('\n').map(JSON.parse) : [],
    run: (after = 'MERGE_RELOADED') => siblingPicker(fx, { producer, command: '_ops_mq_view',
      setup: `ORBIT_CMD_MERGE_STATUS=${shellQuote(`node ${shellQuote(producer)}`)}; _OPS_MQ_POLL=0.2`,
      keys: [{ after, send: '\x1b' }] }),
  };
}

test('remaining producer: configured Node MERGE QUEUE stays raw and its timed reload still draws rows', { skip: NO_SIBLING_PTY }, t => {
  const mq = mergeQueuePicker(t), r = mq.run();
  assert.match(r.output, /MERGE_INITIAL/); assert.match(r.output, /MERGE_RELOADED(?![A-Z_])/);
  assert.deepEqual(mq.fx.paths(), []);
});

test('remaining producer: configured Node MERGE QUEUE publishes a controlled delayed reload and rearms the timer', { skip: NO_SIBLING_PTY }, t => {
  const mq = mergeQueuePicker(t, { delayReload: true });
  try {
    const r = mq.run('MERGE_RELOADED_AGAIN');
    assert.match(r.output, /MERGE_INITIAL/); assert.match(r.output, /MERGE_RELOADED(?![A-Z_])/);
    assert.match(r.output, /MERGE_RELOADED_AGAIN/);
    const trace = mq.trace();
    assert.deepEqual(trace.slice(0, 4).map(row => row.event),
      ['reload-started', 'reload-published', 'reload-started', 'reload-published']);
    assert.equal(trace[0].pid, trace[1].pid, 'the delayed producer itself must publish');
    assert.equal(trace[2].pid, trace[3].pid, 'the next timed producer must also finish');
    assert.deepEqual(mq.fx.paths(), []);
  } catch (error) {
    t.diagnostic(JSON.stringify(mq.trace()));
    throw error;
  }
});

test('remaining producer: configured Node MERGE QUEUE rejects a failed reload with the missing row diagnostic', { skip: NO_SIBLING_PTY }, t => {
  const mq = mergeQueuePicker(t, { failReload: true });
  assert.throws(() => mq.run(), error => {
    assert.match(error.message, /PTY deadline before all keys were sent; awaiting 'MERGE_RELOADED'/);
    assert.match(error.message, /MERGE_INITIAL/);
    assert.match(error.message, /producer-started-before-raw/);
    assert.match(error.message, /producer-exited-after-raw/);
    return true;
  });
  assert.ok(mq.trace().some(row => row.event === 'reload-failed'), 'the timed command really failed');
  assert.ok(!mq.trace().some(row => row.event === 'reload-published'), 'failure never publishes success');
  assert.deepEqual(mq.fx.paths(), []);
});

test('file opener keys keep recent ideas and NOT LANDED open with their result bar', { skip: NO_ZSH }, async t => {
  const fx = openViewFixture(t);
  fx.check(fx.run('_wt_stranded', `T-1\tTask description\t${fx.file}`), /Opened/);
  await fx.waitOpened([[fx.file]]);
  assert.deepEqual(fx.paths().at(-1), [fx.file]);
  fx.check(fx.run('_wt_stranded', 'T-2\tOnly on a branch\t'), /no file/i);
  assert.equal(fx.paths().length, 1);
  fx.check(fx.run(`_wt_brainstorm`, `${fx.note}\tIdea`), /Opened/);
  await fx.waitOpened([[fx.file], [fx.note]]);
  assert.deepEqual(fx.paths().at(-1), [fx.note]);
  fx.check(fx.run(`_wt_brainstorm`, '__new__\tNew seedling'), /no file/i);
  assert.equal(fx.paths().length, 2);
});

test('file opener keys are advertised in both pickers and only change the result bar (source)', () => {
  for (const src of [read(AGENTS).match(/^_wt_stranded\(\) \{[\s\S]*?^\}/m)[0], read(AGENTS).match(/^_wt_brainstorm\(\) \{[\s\S]*?^\}/m)[0]]) {
    assert.match(src, /o open file/);
    assert.match(src, /o:transform-header:[^\n]*open_file\.mjs/);
  }
  // The recent-seedlings picker filters on typed text, so its opener is a chord: a bare o opened the
  // highlighted note on every o typed into a new topic. The view-mode lists keep the letter.
  const seedlings = read(AGENTS).match(/^_wt_brainstorm\(\) \{[\s\S]*?^\}/m)[0];
  assert.match(seedlings, /--keys='enter continue,ctrl-o open file,esc cancel,ctrl-r review split,ctrl-l launch split,ctrl-e child results'/);
  assert.match(seedlings, /--bind="ctrl-o:transform-header:[^\n]*open_file\.mjs/);
  assert.doesNotMatch(seedlings, /--bind="o:/);
});

// Every bare printable key bound in a picker that filters on typed text fires while the operator types:
// o opened notes while naming a seedling, and c, r and s would have started consolidate, review and swap
// while filtering the memory browser. View, menu and input modes have no typed filter, so letters are fine there.
test('a picker that filters on typed text binds no bare printable key (source)', () => {
  const offenders = [];
  for (const file of ['agents.zsh', 'ops_menu.zsh', 'backlog.zsh', 'einstein.zsh', 'bugbash.zsh', 'help.zsh']) {
    const lines = read(join(OPS, file)).split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (/^\s*#/.test(lines[i]) || !/\bops_fzf\b/.test(lines[i])) continue;
      let block = lines[i], j = i;
      while (j + 1 < lines.length && /(\\|\|)\s*$/.test(lines[j])) block += `\n${lines[++j]}`;
      if (/--mode[ =](view|menu|input)\b/.test(block)) continue;
      for (const m of block.matchAll(/--(bind|expect)=(?:"((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+))/g)) {
        const value = m[2] ?? m[3] ?? m[4];
        const pieces = m[1] === 'expect' ? value.split(',') : value.includes('(') ? value.split(/\),/) : value.split(',');
        for (const piece of pieces) {
          const key = m[1] === 'expect' ? piece : piece.match(/^([^:]+):/)?.[1];
          // Reviewed discovery key in BACKLOG; inside help itself ? must remain searchable.
          if (key === '?' && file === 'backlog.zsh' && piece.includes('_ops_help BACKLOG')) continue;
          if (key && /^[!-~]$/.test(key)) offenders.push(`${file}:${i + 1} binds ${key}`);
        }
      }
    }
  }
  assert.deepEqual(offenders, [], 'a filtering picker binds chords (ctrl-, alt-) only: a bare letter fires while the operator types');
});

import { resumeRows as openResumeRows, localTaskFiles } from '../ops/stranded_resume.mjs';
test('NOT LANDED rows carry a local task file separately from their display text', t => {
  const fx = openViewFixture(t);
  const result = { tasks: [
    { id: 'T-1', title: 'Task', path: fx.file.slice(fx.main.length + 1), branches: [{ branch: 'feat/task', worktree: fx.main, pushed: false }] },
    { id: 'T-2', title: 'Branch only', path: 'task.md', branches: [{ branch: 'feat/other', worktree: null, pushed: true }] },
    { id: 'T-3', title: 'Removed file', path: 'missing.md', branches: [{ branch: 'feat/removed', worktree: fx.main }] },
  ] };
  const rows = openResumeRows(localTaskFiles(result)).split('\n').map(s => s.split('\t'));
  assert.equal(rows[0][2], fx.file);
  assert.equal(rows[1][2], '__no_file__');
  assert.equal(rows[2][2], '__no_file__');
});

// The driver is dedicated to this fixture; sibling prompt PTYs do not run real fzf.
const BACKLOG_PTY = join(ROOT, 'tests/helpers/backlog-view-pty.py');
// delay (ms) slows readiness (before fzf starts), opening (before open_file.mjs runs) and the return after
// Escape, each still progressing; stall holds the return after Escape in a recorded process instead.
async function realBacklogViewer(t, { orderedProducer = false, delay = 0, stall = false } = {}) {
  const fx = openViewFixture(t);
  const realFzf = spawnSync('sh', ['-c', 'command -v fzf'], { encoding: 'utf8' }).stdout.trim();
  const seconds = delay / 1000, stalled = join(fx.base, 'stalled.pid'), slowOpen = join(fx.base, 'slow-open.mjs');
  if (delay) writeFileSync(slowOpen, `if (process.argv[1]?.endsWith('/open_file.mjs')) await new Promise(r => setTimeout(r, ${delay}));\n`);
  const after = stall ? `sh -c 'echo $$ > "$1"; exec sleep 60' sh ${fx.quote(stalled)}; ` : delay ? `sleep ${seconds}; ` : '';
  let order = '';
  if (orderedProducer) {
    // Acknowledge runtime startup (when Node saves stdio termios), then let the
    // PTY driver release module evaluation after fzf has entered raw mode.
    const gate = join(fx.base, 'producer-gate.mjs');
    writeFileSync(gate, `import { existsSync, writeFileSync } from 'node:fs';
      import { join } from 'node:path';
      const dir = process.env.BACKLOG_PTY_ORDERED;
      writeFileSync(join(dir, 'producer-started'), 'ready');
      while (!existsSync(join(dir, 'producer-release'))) await new Promise(r => setTimeout(r, 5));
    `);
    order = `
      node() {
        if [[ $1 == "$OPS_DIR/backlog_view.mjs" ]]; then
          command node --import ${fx.quote(gate)} "$@"
          local result=$?
          print -r -- "$result" > "$BACKLOG_PTY_ORDERED/producer-exited.new"
          mv -- "$BACKLOG_PTY_ORDERED/producer-exited.new" "$BACKLOG_PTY_ORDERED/producer-exited"
          return "$result"
        fi
        command node "$@"
      }
      fzf() {
        gate_deadline=$(( SECONDS + 120 ))
        while [[ ! -f $BACKLOG_PTY_ORDERED/producer-started ]]; do
          [[ -d $BACKLOG_PTY_ORDERED ]] && (( SECONDS < gate_deadline )) || exit 1
          sleep 0.01
        done
        [[ -d $BACKLOG_PTY_ORDERED ]] || exit 1
        command ${fx.quote(realFzf)} "$@"
      }
    `;
  }
  const shell = `source ${fx.quote(AGENTS)}
fzf() { ${delay ? `sleep ${seconds}; ` : ''}command ${fx.quote(realFzf)} "$@"; local rc=$?; ${after}return $rc; }
${order}
_backlog_open ${fx.quote(fx.cache)} T-1 Task
print STILL_OPEN
`;
  // Each of the driver's three phases has its own ten-second deadline, and teardown one second more.
  const r = spawnExited('python3', [BACKLOG_PTY, shell], { cwd: fx.main,
    env: { ...fx.env, TERM: 'xterm-256color', BACKLOG_PTY_ORDERED: orderedProducer ? fx.base : '',
      ...(delay ? { NODE_OPTIONS: `--import=${slowOpen}` } : {}) }, encoding: 'utf8', timeout: 35_000 });
  if (stall) {
    assert.equal(r.error, undefined, 'the driver must fail itself, not hit the outer timeout');
    assert.equal(r.status, 1, r.stderr + r.stdout);
    assert.doesNotMatch(r.stdout, /VIEW_REMAINED_OPEN/);
    assert.match(r.stderr, /PTY deadline or incomplete viewer\/escape sequence/);
    const [failure, ...rest] = r.stderr.split('\n').filter(line => line.startsWith('{')).map(JSON.parse);
    assert.equal(failure.phase, 'escape', r.stderr);
    assert.ok(failure.sent && failure.opened && failure.escaped, r.stderr);
    const escaped = failure.events.find(e => e.event === 'send-escape').seconds;
    assert.ok(failure.phase_elapsed >= 10, `the escape phase had its own ten seconds: ${r.stderr}`);
    assert.ok(Math.abs(failure.elapsed - failure.phase_elapsed - escaped) < 0.5, r.stderr);
    // fzf returned on the one Escape and gave the terminal back; the view never returned after that.
    assert.equal(failure.last_progress.event, 'termios', r.stderr);
    assert.ok(failure.last_progress.seconds >= escaped && failure.last_progress.canonical, r.stderr);
    const cleanup = rest.find(row => row.event === 'pty-cleanup');
    assert.equal(cleanup?.reaped, true, r.stderr);
    const remaining = new Set([cleanup.pid, Number(readFileSync(stalled, 'utf8'))]), until = Date.now() + 2000;
    while (remaining.size && Date.now() < until) {
      for (const pid of remaining) {
        if (pid > 0) {
          try { process.kill(pid, 0); } catch (error) { if (error.code !== 'ESRCH') throw error; remaining.delete(pid); }
        } else {
          remaining.delete(pid);
        }
      }
      if (remaining.size) await new Promise(resolve => setTimeout(resolve, 20));
    }
    assert.deepEqual([...remaining], [], 'the PTY shell and the stalled return must be gone');
    return;
  }
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /VIEW_REMAINED_OPEN/);
  t.diagnostic(r.stdout.trim());
  await fx.waitOpened([[fx.file]]);
  assert.deepEqual(fx.paths(), [[fx.file]]);
  assert.equal(existsSync(join(fx.cache, 'pick')), false);
  const events = JSON.parse(r.stdout.trim().split('\n').at(-1));
  const at = name => events.filter(e => e.event === name).map(e => e.seconds);
  assert.deepEqual([at('send-o').length, at('send-escape').length], [1, 1], 'exactly one o and one Escape');
  if (delay) {
    const [o] = at('send-o'), [opened] = at('opened-and-viewer'), [escape] = at('send-escape'), [done] = at('escape-complete');
    assert.ok(o >= seconds && opened - o >= seconds && done - escape >= seconds, `every phase was slowed: ${JSON.stringify(events)}`);
    assert.ok(done > 10, `together the phases outlast one ten-second budget: ${JSON.stringify(events)}`);
  }
}

test('real fzf o leaves the BACKLOG view alive after the stub viewer receives a quoted path', { skip: NO_ZSH || NO_FZF }, async t => {
  await realBacklogViewer(t);
});

test('R1: real fzf o leaves BACKLOG alive when the Node producer starts before raw mode and exits after it', { skip: NO_ZSH || NO_FZF }, async t => {
  await realBacklogViewer(t, { orderedProducer: true });
});

test('BACKLOG PTY real fzf view survives cumulative slow progressing readiness, opening and Escape', { skip: NO_ZSH || NO_FZF }, async t => {
  // Three and a half seconds in each phase: none is near its own budget, all three outlast one shared one.
  await realBacklogViewer(t, { delay: 3500 });
});

test('BACKLOG PTY real fzf view reports a stalled Escape phase with its last progress and reaps the child', { skip: NO_ZSH || NO_FZF }, async t => {
  await realBacklogViewer(t, { stall: true });
});

test('BACKLOG PTY driver rejects a view that returns before Escape despite an Opened result', { skip: NO_PTY }, t => {
  const fx = openViewFixture(t);
  writeFileSync(fx.env.OPENED, fx.file + '\n');
  const shell = "print 'o open file'; print 'Opened fixture'; print STILL_OPEN";
  const r = spawnExited('python3', [BACKLOG_PTY, shell], { cwd: fx.main,
    env: { ...fx.env, TERM: 'xterm-256color', BACKLOG_PTY_ORDERED: '' }, encoding: 'utf8', timeout: 15000 });
  assert.equal(r.status, 1, r.stderr + r.stdout);
  assert.match(r.stderr, /view (?:returned|left raw mode) before Escape/);
});

test('BACKLOG producer reports malformed cached rows through its stderr relay without dispatching', { skip: NO_PTY }, t => {
  const fx = openViewFixture(t);
  writeFileSync(join(fx.cache, 'ledger.json'), JSON.stringify({ rows: null }));
  const r = fx.run(`fzf() { cat >/dev/null; return 130; }\n_backlog_open ${fx.quote(fx.cache)} T-1 Task`);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /backlog_view: .*find/, 'the real producer error reaches the terminal');
  assert.match(r.stdout, /STILL_OPEN/);
  assert.deepEqual(fx.paths(), []);
  assert.equal(existsSync(join(fx.cache, 'pick')), false);
});

test('BACKLOG PTY driver rejects Opened output from a live shell without a surviving raw-mode view', { skip: NO_PTY }, t => {
  const fx = openViewFixture(t);
  writeFileSync(fx.env.OPENED, fx.file + '\n');
  // Keep the shell alive after Opened, separating its return marker from that
  // output. A live shell alone does not prove fzf survived the opener key.
  const shell = "print 'o open file'; print 'Opened fixture'; sleep 0.1; print STILL_OPEN";
  const r = spawnExited('python3', [BACKLOG_PTY, shell], { cwd: fx.main,
    env: { ...fx.env, TERM: 'xterm-256color', BACKLOG_PTY_ORDERED: '' }, encoding: 'utf8', timeout: 15000 });
  assert.equal(r.status, 1, r.stderr + r.stdout);
  // Either refusal is valid if scheduling lets the final output arrive first.
  assert.match(r.stderr, /view (?:returned|left raw mode) before Escape/);
});

// BF-MVD9FJJZGLYK: on macOS a session killed while a child is mid-exec stays
// exiting until the master drains its unread output (the echoed o). Children
// forking in the background hold that window open without external load.
function backlogPtyRun(fx, shell, env = {}) {
  return new Promise(resolve => {
    const started = Date.now();
    const child = spawn('python3', [BACKLOG_PTY, shell], { cwd: fx.main, timeout: 15000,
      env: { ...fx.env, TERM: 'xterm-256color', BACKLOG_PTY_ORDERED: '', BACKLOG_PTY_OUTPUT_FIRST: '', BACKLOG_PTY_ECHO_UNREAD: '', ...env } });
    let stderr = '';
    child.stderr.on('data', d => { stderr += d; });
    child.on('close', status => resolve({ status, stderr, ms: Date.now() - started }));
  });
}
// Nothing matching marker outlives the driver's SIGKILL teardown.
async function noSurvivors(marker) {
  await waitForExit(marker, { tries: 40, intervalMs: 50, what: 'driver process' });
}
test('noSurvivors tolerates non-UTF-8 argv and waits for a real survivor', async t => {
  const f = pgrepFixture(t), marker = `survivor-probe-${process.pid}`;
  const finished = join(f.root, 'finished');
  await markedProcess(t, marker, { finishFile: finished });
  await f.inEnv(() => noSurvivors(marker));
  assert.equal(existsSync(finished), true);
});

test('noSurvivors preserves persistent inspection errors', async t => {
  const f = pgrepFixture(t, { error: true });
  await f.inEnv(() => assert.rejects(noSurvivors('missing'), /Cannot get process list/));
});

function ptyOwnershipProbe(t, script) {
  const base = mkdtempSync(join(tmpdir(), 'pty-ownership-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const r = spawnExited('python3', ['-c', `
import os, pathlib, signal, subprocess, sys, time
sys.path.insert(0, sys.argv[1])
import open_view_processes as owner
registry = pathlib.Path(os.environ['OPEN_VIEW_SESSIONS'])
def wait_for_record(sid, timeout=5):
    # The PTY child creates the registry before it writes its record: wait for that complete line, not the file.
    deadline = time.monotonic() + timeout
    while True:
        content = registry.read_text() if registry.exists() else None
        if f'{sid}\\n' in (content or '').splitlines(keepends=True): return
        if time.monotonic() >= deadline: break
        time.sleep(0.005)
    try: os.kill(sid, 0); state = 'running'
    except ProcessLookupError: state = 'gone'
    found = 'does not exist' if content is None else f'holds {content!r}'
    raise AssertionError(f'PTY session {sid} published no complete registry record within {timeout} s: {registry} {found}; its child is {state}')
def hold_record(gate):
    # Hold a PTY child after the helper creates the registry and before it writes its record, until gate exists.
    real_open = open
    def held_open(path, mode='r', *args, **kwargs):
        record = real_open(path, mode, *args, **kwargs)
        if 'a' in mode and pathlib.Path(path) == registry:
            while not gate.exists(): time.sleep(0.005)
        return record
    owner.open = held_open
${script}
`, join(ROOT, 'tests/helpers')], { env: childEnv({ HOME: base, TMPDIR: base,
    OPEN_VIEW_SESSIONS: join(base, 'sessions') }), encoding: 'utf8', timeout: 15000 });
  assert.equal(r.status, 0, r.error?.message || r.stderr);
}

test('PTY ownership ignores unrelated process churn', { skip: NO_PTY }, t => {
  ptyOwnershipProbe(t, `
pid, fd = owner.fork()
if pid == 0: os._exit(0)
os.waitpid(pid, 0)
os.close(fd)
assert registry.read_text().strip() == str(pid)
sentinel = subprocess.Popen(['/bin/sleep', '60'])
churn = None
scans = 0
original_snapshot, original_getsid = owner.snapshot, os.getsid
def snapshot_with_churn(**options):
    global churn, scans
    if churn is not None:
        churn.kill()
        churn.wait(timeout=5)
    churn = subprocess.Popen(['/bin/sleep', '60'])
    rows, query_pid = original_snapshot(**options)
    # Both processes share an unrelated group. Keep only this controlled table,
    # with the vanishing row first so ownership cannot depend on row order.
    by_pid = {int(row.split()[0]): row for row in rows.splitlines()}
    scans += 1
    return '\\n'.join(by_pid[p] for p in [churn.pid, sentinel.pid]), query_pid
def getsid_after_exit(pid):
    if churn is not None and pid == churn.pid:
        assert original_getsid(pid) == original_getsid(sentinel.pid)
        churn.kill()
        churn.wait(timeout=5)
        raise ProcessLookupError('controlled unrelated exit after enumeration')
    return original_getsid(pid)
owner.snapshot = snapshot_with_churn
owner.os.getsid = getsid_after_exit
# A logical clock makes a retry on every unrelated exit exhaust the unchanged
# five-second deadline deterministically, without depending on machine load.
owner.time.monotonic = lambda: scans
try:
    owner.end_sessions(registry)
    assert scans > 0, 'cleanup must actually inspect ownership'
    assert sentinel.poll() is None, 'cleanup killed an unrelated sentinel'
finally:
    if churn is not None:
        churn.kill()
        churn.wait(timeout=5)
    sentinel.kill()
    sentinel.wait(timeout=5)
`);
});

// The owned-fork race. held (T-MVQDHN20F4NJ): a gate on the helper's open holds the PTY child after it creates the
// registry and before it publishes its record, until the probe opens the gate.
const ownedForkRace = ({ held = false } = {}) => `
held = ${held ? 'True' : 'False'}
publish = registry.with_name('publish')
if held: hold_record(publish)
release = registry.with_name('release')
writer = registry.with_name('writer')
scratch = registry.with_name('scratch')
scratch.mkdir()
worker = registry.with_name('fork-writer.py')
worker.write_text('''import os, pathlib, signal, sys, time
release, writer, scratch = map(pathlib.Path, sys.argv[1:])
signal.signal(signal.SIGHUP, signal.SIG_IGN)
while not release.exists(): time.sleep(0.005)
if os.fork(): os._exit(0)
os.setpgid(0, 0)
writer.write_text(str(os.getpid()))
while True:
    scratch.mkdir(exist_ok=True)
    (scratch / 'publication').write_text('owned writer')
    time.sleep(0.005)
''')
# Reap the orphan ourselves on Linux, including in a failing test run.
if sys.platform == 'linux':
    import ctypes
    assert ctypes.CDLL(None, use_errno=True).prctl(36, 1, 0, 0, 0) == 0
parent, fd = owner.fork()
if parent == 0:
    os.execv(sys.executable, [sys.executable, str(worker), str(release), str(writer), str(scratch)])
sentinel = subprocess.Popen(['/bin/sleep', '60'])
original_snapshot = owner.snapshot
child = None
scans = 0
reaped = False
def snapshot_then_fork(**options):
    global child, scans, reaped
    if child is not None and sys.platform == 'linux':
        try: os.waitpid(child, os.WNOHANG)
        except ChildProcessError: pass
    rows, query_pid = original_snapshot(**options)
    scans += 1
    # Exclude unrelated host churn, but keep the independent live sentinel.
    wanted = {parent, sentinel.pid, child}
    rows = '\\n'.join(row for row in rows.splitlines() if int(row.split()[0]) in wanted)
    if scans == 1:
        assert any(int(row.split()[0]) == parent for row in rows.splitlines())
        release.touch()
        os.waitpid(parent, 0)
        reaped = True
        deadline = time.monotonic() + 5
        while not (scratch / 'publication').exists() and time.monotonic() < deadline: time.sleep(0.005)
        assert (scratch / 'publication').exists(), 'owned child did not start writing'
        child = int(writer.read_text())
        assert os.getsid(child) == parent
        assert os.getpgid(child) == child != parent
    return rows, query_pid
owner.snapshot = snapshot_then_fork
try:
    # Registration precedes exec, but the parent may still be in fork() here, or between creating the registry and
    # writing its record.
    if held:
        deadline = time.monotonic() + 5
        while not registry.exists() and time.monotonic() < deadline: time.sleep(0.005)
        assert registry.read_text() == '', 'the held child has created the registry but not written its record'
        try: wait_for_record(parent, timeout=0.3)
        except AssertionError as error: assert f"{registry} holds ''; its child is running" in str(error), error
        else: raise AssertionError('readiness continued while the registry was empty')
        publish.touch()
    wait_for_record(parent)
    owner.end_sessions(registry)
    assert scans > 1, 'the vanished owned parent must force a rescan'
    assert sentinel.poll() is None, 'cleanup killed an unrelated sentinel'
    try: os.kill(child, 0)
    except ProcessLookupError: pass
    else: raise AssertionError('an owned forked writer survived the ownership proof')
    (scratch / 'publication').unlink()
    scratch.rmdir()
    assert not scratch.exists()
finally:
    if writer.exists():
        child = int(writer.read_text())
        try: os.kill(child, signal.SIGKILL)
        except ProcessLookupError: pass
        if sys.platform == 'linux':
            try: os.waitpid(child, 0)
            except ChildProcessError: pass
    if not reaped:
        try: os.kill(parent, signal.SIGKILL)
        except ProcessLookupError: pass
        os.waitpid(parent, 0)
    os.close(fd)
    sentinel.kill()
    sentinel.wait(timeout=5)
`;

test('PTY ownership preserves owned fork races', { skip: NO_PTY }, t => {
  ptyOwnershipProbe(t, ownedForkRace());
});

test('PTY ownership waits for a complete registry record', { skip: NO_PTY }, t => {
  ptyOwnershipProbe(t, ownedForkRace({ held: true }));
});

test('PTY ownership reports a registry record that never completes within its bounded wait, and ends the child', { skip: NO_PTY }, t => {
  ptyOwnershipProbe(t, `
hold_record(registry.with_name('publish'))   # never opened
child, fd = owner.fork()
if child == 0:
    os.execv('/bin/sleep', ['/bin/sleep', '60'])
try:
    started = time.monotonic()
    try: wait_for_record(child)
    except AssertionError as error: message = str(error)
    else: raise AssertionError('an unpublished record passed readiness')
    elapsed = time.monotonic() - started
    assert 5 <= elapsed, f'the registry received its full 5 s wait: {elapsed:.2f} s'
    assert message == f"PTY session {child} published no complete registry record within 5 s: {registry} holds ''; its child is running", message
finally:
    os.kill(child, signal.SIGKILL)
    os.waitpid(child, 0)
    os.close(fd)
try: os.kill(child, 0)
except ProcessLookupError: pass
else: raise AssertionError('the held PTY child outlived the probe')
`);
});

// Delay only the process-query boundary: no competing host load or PTY readiness race.
function scheduledSnapshotCleanup(t, persistent, menu = false) {
  const hooks = [];
  const fixtureTest = { after: fn => hooks.push(fn) };
  const fx = menu ? onTty(fixtureTest, 'print registered') : openViewFixture(fixtureTest);
  t.after(() => rmSync(fx.base, { recursive: true, force: true }));
  if (!menu) assert.equal(fx.run('print registered').status, 0);
  const python = spawnExited('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' });
  assert.equal(python.status, 0, python.stderr);
  const traceDir = mkdtempSync(join(tmpdir(), 'pty-query-trace-'));
  t.after(() => rmSync(traceDir, { recursive: true, force: true }));
  const trace = join(traceDir, 'query-trace.jsonl');
  const bin = join(fx.base, 'bin');
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, 'python3'), `#!${python.stdout.trim()}
import json, pathlib, subprocess, sys, time
sys.path.insert(0, ${JSON.stringify(join(ROOT, 'tests/helpers'))})
import open_view_processes as owner
base, trace = pathlib.Path(${JSON.stringify(fx.base)}), pathlib.Path(${JSON.stringify(trace)})
started = time.monotonic()
attempts = 0
original = subprocess.Popen
class ScheduledQuery(original):
    def __init__(self, args, **kwargs):
        global attempts
        attempts += 1
        self.delayed = ${persistent ? 'True' : 'attempts == 1'}
        assert base.exists(), 'scratch deleted before verified cleanup'
        # Menu regression models a finite scheduling delay before the real census;
        # the older open-view control also exercises a query that never completes.
        # clock-allow: this negative must outlast the real two-second ps timeout before attempting its census
        delayed = ([sys.executable, '-c', 'import os, sys, time; time.sleep(2.2); os.execv(sys.argv[1], sys.argv[1:])', *args]
                   if ${menu && !persistent ? 'True' : 'False'} else ['/bin/sleep', '60'])
        super().__init__(delayed if self.delayed else args, **kwargs)
    def communicate(self, *args, **kwargs):
        try:
            result = super().communicate(*args, **kwargs)
        except subprocess.TimeoutExpired:
            event = 'timeout'
            raise
        else:
            event = 'reaped' if self.delayed else 'snapshot'
            return result
        finally:
            with trace.open('a') as out:
                out.write(json.dumps(dict(event=event, pid=self.pid, status=self.returncode,
                    elapsed=time.monotonic()-started)) + '\\n')
owner.subprocess.Popen = ScheduledQuery
def refuse_signal(*args):
    raise AssertionError('cleanup must not signal any process after an unknown snapshot or verified absence')
owner.os.killpg = refuse_signal
owner.end_sessions(sys.argv[2])
`, { mode: 0o755 });
  const originalPath = process.env.PATH; // path-allow: only the scratch fixture's Python cleanup boundary is replaced
  const started = Date.now();
  try {
    process.env.PATH = `${bin}:${originalPath}`;
    if (persistent) {
      assert.throws(() => hooks[0](), /process snapshot is unknown/);
      assert.equal(existsSync(fx.base), true, 'unknown snapshots must preserve scratch');
    } else {
      // The hook deletes scratch only after a successful ownership proof.
      hooks[0]();
      assert.equal(existsSync(fx.base), false);
    }
  } finally {
    process.env.PATH = originalPath;
  }
  return { fx, hooks, trace, elapsed: Date.now() - started };
}

for (const [persistent, name] of [
  [false, 'PTY cleanup snapshot remains reliable under controlled load'],
  [true, 'PTY cleanup snapshot refuses unreadable queries without signalling'],
]) {
  test(name, { skip: NO_PTY }, t => {
    const { fx, hooks, trace, elapsed } = scheduledSnapshotCleanup(t, persistent, true);
    const events = readFileSync(trace, 'utf8').trim().split('\n').map(JSON.parse);
    assert.equal(events[0].event, 'timeout');
    assert.ok(events[0].elapsed >= 2, 'the query consumed its real two-second scheduling budget');
    assert.ok(events.filter(e => e.event === 'reaped').every(e => e.status === -9));
    if (persistent) {
      assert.ok(elapsed < 8000, `unknown queries stay bounded: ${elapsed} ms`);
      hooks[0]();
      assert.equal(existsSync(fx.base), false, 'a later verified absence allows cleanup');
    } else {
      assert.equal(events.at(-1).event, 'snapshot');
      assert.equal(events.at(-1).status, 0, 'only a successful census permits deletion');
    }
    t.diagnostic(JSON.stringify(events));
  });
}

test('PTY cleanup caller remains bounded under controlled scheduling', { skip: NO_PTY }, t => {
  for (const query of ['getsid', 'getpgid']) for (const delayedRows of [2, 80]) {
    const hooks = [];
    const fx = openViewFixture({ after: fn => hooks.push(fn) });
    t.after(() => rmSync(fx.base, { recursive: true, force: true }));
    // Register a session without starting writers: only the ownership census is delayed.
    writeFileSync(join(fx.base, 'pty-sessions'), '2147483647\n');
    const python = spawnExited('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' });
    assert.equal(python.status, 0, python.stderr);
    const trace = join(fx.base, 'ownership-timing');
    writeFileSync(join(fx.base, 'bin', 'python3'), `#!${python.stdout.trim()}
import os, pathlib, sys, time
sys.path.insert(0, ${JSON.stringify(join(ROOT, 'tests/helpers'))})
import open_view_processes as owner
started = time.monotonic()
original = os.${query}
def scheduled(pid):
    if pid:
        # clock-allow: controlled per-row scheduling must cumulatively cross the outer ten-second caller bound on the parent
        time.sleep(0.15)
        pathlib.Path(${JSON.stringify(trace)}).write_text(str(time.monotonic() - started))
    return original(pid)
owner.os.${query} = scheduled
owner.snapshot = lambda **options: ('\\n'.join(f'{os.getpid()} {os.getuid()} S {os.getpgrp()} ?' for _ in range(${delayedRows})), -1)
def refuse_signal(*args):
    raise AssertionError('foreign census rows must never be signalled')
owner.os.killpg = refuse_signal
owner.end_sessions(sys.argv[2])
`, { mode: 0o755 });
    const originalPath = process.env.PATH; // path-allow: replace only the scratch fixture's cleanup Python boundary
    const started = Date.now();
    try {
      process.env.PATH = `${join(fx.base, 'bin')}:${originalPath}`;
      if (delayedRows === 2) {
        hooks[0]();
        assert.equal(existsSync(fx.base), false, 'finite delayed ownership still proves absence');
        t.diagnostic(JSON.stringify({ query, stage: 'finite ownership delay', elapsed: Date.now() - started }));
      } else {
        assert.throws(() => hooks[0](), /ownership census.*deadline/);
        assert.equal(existsSync(fx.base), true, 'incomplete census preserves scratch');
        const elapsed = Date.now() - started;
        assert.ok(elapsed < 8000, `census must refuse before the outer timeout: ${elapsed} ms`);
        t.diagnostic(JSON.stringify({ query, stage: 'ownership deadline', elapsed, lastRowSeconds: Number(readFileSync(trace, 'utf8')) }));
      }
    } finally {
      process.env.PATH = originalPath;
    }
  }
  // A genuinely unreadable query remains unknown; no synthetic absence can delete scratch.
  scheduledSnapshotCleanup(t, true);
});

test('PTY teardown: controlled snapshot scheduling preserves verified cleanup', { skip: NO_PTY }, t => {
  const { trace } = scheduledSnapshotCleanup(t, false);
  const events = readFileSync(trace, 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(events.slice(0, 3).map(e => e.event), ['timeout', 'reaped', 'snapshot']);
  assert.equal(events[1].status, -9, 'the timed-out query is killed and reaped');
  assert.equal(events[2].status, 0, 'cleanup needs a fresh successful census');
  t.diagnostic(JSON.stringify(events));
});

test('PTY teardown: never-completing snapshot queries refuse scratch deletion', { skip: NO_PTY }, t => {
  const { fx, hooks, trace, elapsed } = scheduledSnapshotCleanup(t, true);
  const events = readFileSync(trace, 'utf8').trim().split('\n').map(JSON.parse);
  assert.ok(events.some(e => e.event === 'timeout'));
  assert.ok(events.filter(e => e.event === 'reaped').every(e => e.status === -9));
  assert.ok(elapsed < 8000, `queries must fit the five-second cleanup budget: ${elapsed} ms`);
  t.diagnostic(JSON.stringify(events));
  hooks[0]();
  assert.equal(existsSync(fx.base), false, 'verified absence permits subsequent cleanup');
});

for (const query of ['process table', 'session', 'group']) {
  test(`PTY ownership refuses scratch deletion after an unreadable ${query} query`, { skip: NO_PTY }, t => {
    const hooks = [];
    const fx = openViewFixture({ after: fn => hooks.push(fn) });
    t.after(() => rmSync(fx.base, { recursive: true, force: true }));
    assert.equal(fx.run('print registered').status, 0);
    const python = spawnExited('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' });
    assert.equal(python.status, 0, python.stderr);
    const bin = join(fx.base, 'bin');
    writeFileSync(join(bin, 'python3'), `#!${python.stdout.trim()}
import os, subprocess, sys
sys.path.insert(0, ${JSON.stringify(join(ROOT, 'tests/helpers'))})
import open_view_processes as owner
${query === 'process table' ? `original = subprocess.Popen
def unreadable(*args, **kwargs):
    return original(['/bin/sh', '-c', 'echo "controlled process table failure" >&2; exit 7'], **kwargs)
owner.subprocess.Popen = unreadable` : `original = os.${query === 'session' ? 'getsid' : 'getpgid'}
def unreadable(pid):
    if pid != 0: raise PermissionError('controlled ${query} query failure')
    return original(pid)
owner.os.${query === 'session' ? 'getsid' : 'getpgid'} = unreadable`}
owner.end_sessions(sys.argv[2])
`, { mode: 0o755 });
    const originalPath = process.env.PATH; // path-allow: git, zsh, fzf and python3 drive the scratch Ops terminal and watcher fixtures
    try {
      process.env.PATH = `${bin}:${originalPath}`;
      assert.throws(() => hooks[0](), new RegExp(`controlled ${query} ${query === 'process table' ? '' : 'query '}failure`));
      assert.equal(existsSync(fx.base), true, 'an unreadable ownership query must preserve scratch');
    } finally {
      process.env.PATH = originalPath;
    }
    hooks[0]();
    assert.equal(existsSync(fx.base), false, 'a successful absence proof permits cleanup');
  });
}

const FORKERS = marker => `repeat 8 { { while :; do /usr/bin/true; done; : ${marker} } & }`;

function assertBacklogPtyRefusal(r) {
  assert.equal(r.status, 1, `${r.ms} ms: ${r.stderr}`);
  assert.match(r.stderr, /view (?:returned|left raw mode) before Escape/);
  // The return marker can arrive before the driver sends o. Either ordering
  // must report a refusal without accepting Opened or sending Escape.
  const failure = JSON.parse(r.stderr.split('\n')[0]);
  assert.equal(failure.opened, false, `the failure JSON precedes the exit: ${r.stderr}`);
  assert.equal(failure.escaped, false, r.stderr);
  return failure;
}

test('BACKLOG PTY driver negative control accepts refusal when all output arrives before o is sent', { skip: NO_PTY }, async t => {
  const fx = openViewFixture(t);
  writeFileSync(fx.env.OPENED, fx.file + '\n');
  const marker = `backlog-pty-output-first-${process.pid}-${Date.now()}`;
  // The hook collects all three lines through byte reads before input decisions;
  // shell write completion alone cannot guarantee delivery at the PTY master.
  // Keep the shell and its forkers alive until driver teardown.
  const shell = `${FORKERS(marker)}; print 'o open file'; print 'Opened fixture'; print STILL_OPEN; wait`;
  const r = await backlogPtyRun(fx, shell, { BACKLOG_PTY_OUTPUT_FIRST: '1' });
  await noSurvivors(marker);
  const failure = JSON.parse(r.stderr.split('\n')[0]);
  assert.equal(failure.sent, false, `the ordering must not depend on scheduler load: ${r.stderr}`);
  assert.equal(failure.output, 'o open file\r\nOpened fixture\r\nSTILL_OPEN\r\n', r.stderr);
  assertBacklogPtyRefusal(r);
});

test('BACKLOG PTY driver output-first hook keeps its deadline when the return marker never arrives', { skip: NO_PTY }, async t => {
  const fx = openViewFixture(t);
  writeFileSync(fx.env.OPENED, fx.file + '\n');
  const marker = `backlog-pty-output-incomplete-${process.pid}-${Date.now()}`;
  const shell = `${FORKERS(marker)}; print 'o open file'; print 'Opened fixture'; wait`;
  const r = await backlogPtyRun(fx, shell, { BACKLOG_PTY_OUTPUT_FIRST: '1', BACKLOG_PTY_DEADLINE: '1' });
  await noSurvivors(marker);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /PTY deadline or incomplete viewer\/escape sequence/);
  const failure = JSON.parse(r.stderr.split('\n')[0]);
  for (const flag of ['sent', 'opened', 'escaped']) assert.equal(failure[flag], false, r.stderr);
  assert.equal(failure.phase, 'readiness', r.stderr);
  assert.ok(failure.phase_elapsed >= 1, 'the incomplete output waited for its phase deadline');
});

async function backlogPtyEchoUnread(t, shortReads = false) {
  const fx = openViewFixture(t);
  writeFileSync(fx.env.OPENED, fx.file + '\n');
  const env = { BACKLOG_PTY_ECHO_UNREAD: '1' };
  if (shortReads) {
    // Forward real PTY reads with the bound that reproduced the partial line.
    writeFileSync(join(fx.base, 'sitecustomize.py'), `import os
read = os.read
os.read = lambda fd, count: read(fd, min(count, 13))
`);
    env.PYTHONPATH = fx.base;
  }
  const marker = `backlog-pty-echo-unread-${process.pid}-${Date.now()}`;
  // The read-side gate collects both lines before sending o and refusing in
  // the same iteration, leaving its echo unread while children keep forking.
  const shell = `${FORKERS(marker)}; print 'o open file'; print 'Opened fixture'; wait`;
  const r = await backlogPtyRun(fx, shell, env);
  await noSurvivors(marker);
  const failure = assertBacklogPtyRefusal(r);
  assert.equal(failure.sent, true);
  assert.equal(failure.output, 'o open file\r\nOpened fixture\r\n', 'the o echo has not been read');
  assert.ok(failure.events.some(e => e.event === 'send-o' && e.canonical && e.echo));
}

test('BACKLOG PTY driver negative control keeps the o echo unread when killed mid-fork', { skip: NO_PTY }, async t => {
  await backlogPtyEchoUnread(t);
});

test('BACKLOG PTY driver negative control keeps the o echo unread with deterministic 13-byte short reads', { skip: NO_PTY }, async t => {
  await backlogPtyEchoUnread(t, true);
});

test('BACKLOG PTY driver echo-unread hook keeps its deadline when the Opened line is incomplete', { skip: NO_PTY }, async t => {
  const fx = openViewFixture(t);
  writeFileSync(fx.env.OPENED, fx.file + '\n');
  const marker = `backlog-pty-echo-incomplete-${process.pid}-${Date.now()}`;
  const shell = `${FORKERS(marker)}; print 'o open file'; print -n 'Opened fixtur'; wait`;
  const r = await backlogPtyRun(fx, shell, { BACKLOG_PTY_ECHO_UNREAD: '1', BACKLOG_PTY_DEADLINE: '1' });
  await noSurvivors(marker);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /PTY deadline or incomplete viewer\/escape sequence/);
  const failure = JSON.parse(r.stderr.split('\n')[0]);
  for (const flag of ['sent', 'opened', 'escaped']) assert.equal(failure[flag], false, r.stderr);
  assert.equal(failure.phase, 'readiness', r.stderr);
  assert.ok(failure.phase_elapsed >= 1, 'the incomplete line waited for its phase deadline');
});

test('BACKLOG PTY driver echo-unread hook refuses EOF before the Opened line', { skip: NO_PTY }, async t => {
  const fx = openViewFixture(t);
  const r = await backlogPtyRun(fx, "print 'o open file'; print -n 'Opened fixtur'", { BACKLOG_PTY_ECHO_UNREAD: '1' });
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /echo-unread fixture ended before its Opened line/);
  const failure = JSON.parse(r.stderr.split('\n')[0]);
  for (const flag of ['sent', 'opened', 'escaped']) assert.equal(failure[flag], false, r.stderr);
});

test('BACKLOG PTY driver negative control exits within its deadline when killed mid-fork with the o echo unread', { skip: NO_PTY }, async t => {
  const fx = openViewFixture(t);
  writeFileSync(fx.env.OPENED, fx.file + '\n');
  const marker = `backlog-pty-held-${process.pid}-${Date.now()}`;
  const shell = `${FORKERS(marker)}; sleep 0.2; print 'o open file'; print 'Opened fixture'; sleep 0.1; print STILL_OPEN`;
  const runs = await Promise.all(Array.from({ length: 10 }, () => backlogPtyRun(fx, shell)));
  for (const r of runs) assertBacklogPtyRefusal(r);
  await noSurvivors(marker);
});

test('BACKLOG PTY driver reports its deadline and exits when the shell never exits and keeps writing', { skip: NO_PTY }, async t => {
  const fx = openViewFixture(t);
  const marker = `backlog-pty-never-${process.pid}-${Date.now()}`;
  // The shell never prints Opened, ignores hangup and termination, and leaves
  // output unread at the deadline while its children fork.
  const shell = `trap '' HUP INT TERM; ${FORKERS(marker)}; print 'o open file'; while :; do print -n .; /usr/bin/true; done`;
  const r = await backlogPtyRun(fx, shell, { BACKLOG_PTY_DEADLINE: '2' });
  assert.equal(r.status, 1, `${r.ms} ms: ${r.stderr}`);
  assert.match(r.stderr, /PTY deadline or incomplete viewer\/escape sequence/);
  assert.match(r.stderr, /"sent": true, "opened": false/);
  const failure = JSON.parse(r.stderr.split('\n')[0]);
  assert.equal(failure.phase, 'opening', r.stderr);
  assert.ok(failure.phase_elapsed >= 2, 'continuous output did not end the phase before its deadline');
  await noSurvivors(marker);
});


// EN-MV3IAFFWEXJ0: shared style is the only escape writer; callers cannot drift again.
test('shared output style: raw escapes live only in the two style modules', () => {
  const scan = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const file = join(dir, e.name);
    return e.isDirectory() ? scan(file) : [file];
  });
  const allowed = new Set([join(OPS, 'style.sh'), join(OPS, 'style.mjs')]);
  for (const dir of ['bin', 'lib', 'ops', 'zsh', 'plugin']) {
    for (const file of scan(join(ROOT, dir))) {
      if (!allowed.has(file)) assert.doesNotMatch(read(file), /\\(?:033|e|x1b)\[|\u001b\[/, file);
    }
  }
});

test('shared output style: palette, roles, glyphs and frames agree across sh, bash and zsh', async () => {
  assert.ok(existsSync(join(OPS, 'style.mjs')), 'the JavaScript style module exists');
  const module = spawnExited(process.execPath, ['--input-type=module', '-e', "import { palette, roles, glyphs, spinner } from './ops/style.mjs'; console.log(JSON.stringify({ palette, roles, glyphs, spinner }));"], { cwd: ROOT, encoding: 'utf8', env: childEnv({ NO_COLOR: '' }) });
  assert.equal(module.status, 0, module.stderr);
  const style = JSON.parse(module.stdout);
  const roleNames = ['accent', 'ok', 'warn', 'fail', 'input', 'boldInput', 'boldFail', 'boldWarn', 'info', 'dim', 'bold', 'reverse'];
  assert.equal(style.roles.input, '\x1b[38;2;247;118;142m');
  assert.equal(style.roles.fail, '\x1b[38;2;255;158;100m');
  assert.equal(style.roles.warn, '\x1b[38;2;224;175;104m');
  const glyphValues = ['▸', '✓', '✗', '○', '⚠', '▶'];
  assert.deepEqual(Object.values(style.glyphs), glyphValues);
  assert.deepEqual(style.spinner, ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏']);
  assert.deepEqual([...new Set(read(join(OPS, 'style.sh')).match(/#[0-9a-f]{6}/g))].sort(),
    [...new Set(Object.values(style.palette))].sort());
  for (const shell of ['sh', 'bash', ...(NO_ZSH ? [] : ['zsh'])]) {
    const vars = [...roleNames.map(n => `OPS_${n.replace(/([a-z])([A-Z])/g, '$1_$2').toUpperCase()}`),
      ...Object.keys(style.glyphs).map(n => `OPS_GLYPH_${n.toUpperCase()}`)];
    const command = `. "$STYLE_MODULE"; printf '%s\\0' ${vars.map(n => `"$${n}"`).join(' ')}; for i in 0 1 2 3 4 5 6 7 8 9; do ops_frame "$i"; done`;
    const r = spawnExited(shell, ['-c', command], { encoding: 'utf8', env: childEnv({ NO_COLOR: '', STYLE_MODULE: join(OPS, 'style.sh') }) });
    assert.equal(r.status, 0, `${shell}: ${r.stderr}`);
    const values = r.stdout.split('\0');
    assert.deepEqual(values.slice(0, vars.length), [...roleNames.map(n => style.roles[n]), ...glyphValues], shell);
    assert.equal(values.at(-1), style.spinner.join(''), shell);
  }
});

test('shared output style: piped stdout is plain unless colour is forced, with NO_COLOR taking precedence', () => {
  for (const { name, tty, colour, preferences } of [
    { name: 'piped default', tty: false, colour: false, preferences: {} },
    { name: 'forced pipe', tty: false, colour: true, preferences: { FORCE_COLOR: '1' } },
    { name: 'TTY default', tty: true, colour: true, preferences: {} },
    { name: 'forced off on TTY', tty: true, colour: false, preferences: { FORCE_COLOR: '0' } },
    { name: 'NO_COLOR overrides forcing', tty: true, colour: false, preferences: { NO_COLOR: '1', FORCE_COLOR: '1' } },
  ]) {
    const env = childEnv();
    delete env.NO_COLOR; delete env.FORCE_COLOR;
    Object.assign(env, preferences);
    const child = spawnExited(process.execPath, ['--input-type=module', '-e', `
      ${tty ? "Object.defineProperty(process.stdout, 'isTTY', { value: true });" : ''}
      const { roles, reset, undim, sgr, paint, shellBold, shellReset } = await import('./ops/style.mjs');
      process.stdout.write([...Object.values(roles), reset, undim, sgr('32'), paint('32', 'text'), shellBold, shellReset].join('\\0'));
    `], { cwd: ROOT, env, encoding: 'utf8' });
    assert.equal(child.status, 0, `${name}: ${child.stderr}`);
    assert.equal(child.stdout.includes('\x1b'), colour, `${name}: escape byte`);
    const values = child.stdout.split('\0');
    assert.ok(values.slice(0, -3).every(v => colour ? /^\x1b\[\d+(;\d+)*m$/.test(v) : v === ''), `${name}: roles and SGR helpers`);
    assert.equal(values.at(-3), colour ? '\x1b[32mtext\x1b[0m' : 'text', `${name}: paint preserves text`);
    assert.equal(values.at(-2), colour ? '\\033[1m' : '', `${name}: shellBold`);
    assert.equal(values.at(-1), colour ? '\\033[0m' : '', `${name}: shellReset`);
  }
});

// T-MVKBJ48KMOHE: the shell palette decides colour as ops/style.mjs does, once when it is sourced: a nonempty NO_COLOR
// wins, FORCE_COLOR=0 turns colour off and any other FORCE_COLOR turns it on, else stdout being a terminal decides.
// Every role built from ops_sgr (directly or through an OPS_SGR_* code), read from the module so a new one is covered.
const STYLE_SH_ROLES = [...read(join(OPS, 'style.sh')).matchAll(/^(OPS_[A-Z0-9_]+)=\$(?:\(ops_sgr |OPS_SGR_)/gm)].map(m => m[1]);
const STYLE_SHELLS = ['sh', 'bash', ...(NO_ZSH ? [] : ['zsh'])];
const styleShEnv = (preferences) => {
  const env = childEnv({ STYLE_MODULE: join(OPS, 'style.sh'), OPS_PTY_TIMEOUT: '20' });
  delete env.NO_COLOR; delete env.FORCE_COLOR;   // ansi-env forces colour for this file: production defaults start clear
  return Object.assign(env, preferences);
};

test('shared output style: ops/style.sh piped stdout is plain unless colour is forced', () => {
  for (const name of ['OPS_OK', 'OPS_RESET', 'OPS_ACCENT', 'OPS_DIM', 'OPS_SGR_0', 'OPS_MUTED']) assert.ok(STYLE_SH_ROLES.includes(name), name);
  const command = `. "$STYLE_MODULE"; printf '%s\\0' ${STYLE_SH_ROLES.map(n => `"$${n}"`).join(' ')}`;
  for (const shell of STYLE_SHELLS) {
    for (const { name, colour, preferences } of [
      { name: 'piped default', colour: false, preferences: {} },
      { name: 'forced pipe', colour: true, preferences: { FORCE_COLOR: '1' } },
      { name: 'empty FORCE_COLOR forces, as in style.mjs', colour: true, preferences: { FORCE_COLOR: '' } },
      { name: 'forced off', colour: false, preferences: { FORCE_COLOR: '0' } },
      { name: 'NO_COLOR overrides forcing', colour: false, preferences: { NO_COLOR: '1', FORCE_COLOR: '1' } },
    ]) {
      const r = spawnExited(shell, ['-c', command], { encoding: 'utf8', env: styleShEnv(preferences) });
      assert.equal(r.status, 0, `${shell}, ${name}: ${r.stderr}`);
      assert.equal(r.stdout.includes('\x1b'), colour, `${shell}, ${name}: escape byte`);
      const values = r.stdout.split('\0').slice(0, -1);
      assert.equal(values.length, STYLE_SH_ROLES.length, `${shell}, ${name}: one value per role`);
      assert.ok(values.every(v => colour ? /^\x1b\[\d+(;\d+)*m$/.test(v) : v === ''), `${shell}, ${name}: every role`);
    }
  }
});

// The terminal is read once at source time, not inside ops_sgr: its $(...) substitutions always write to a pipe.
test('shared output style: ops/style.sh on a terminal keeps colour unless FORCE_COLOR=0', { skip: onPath('python3') ? false : 'python3 is not installed here (it drives the pseudo-terminal)' }, t => {
  const pty = ptyRunFixture(mkdtempSync(join(tmpdir(), 'style-pty-')));
  t.after(pty.cleanup);
  for (const shell of STYLE_SHELLS) {
    for (const { name, colour, preferences } of [
      { name: 'TTY default', colour: true, preferences: {} },
      { name: 'forced off on TTY', colour: false, preferences: { FORCE_COLOR: '0' } },
    ]) {
      const r = exited(pty.run(['OPS_STYLE_NO_REPLY', '', shell, '-c',
        `. "$STYLE_MODULE"; printf '<%s>' "$OPS_OK" "$OPS_RESET"`], { encoding: 'utf8', env: styleShEnv(preferences), timeout: 30_000 }));
      assert.equal(r.status, 0, `${shell}, ${name}: ${r.stderr}`);
      assert.ok(r.stdout.includes(colour ? '<\x1b[32m><\x1b[0m>' : '<><>'), `${shell}, ${name}: ${JSON.stringify(r.stdout)}`);
    }
  }
});

// A picker's reload or preview (WORKTREES' _wt_list and _wt_preview) is a child of fzf that sources the palette again
// and writes to fzf through a pipe; ops_fzf selects colour for it, as ops and BACKLOG do for their caches.
test('shared output style: ops_fzf children keep colour through their pipes unless the caller turns it off', t => {
  const dir = mkdtempSync(join(tmpdir(), 'ops-fzf-colour-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const probe = join(dir, 'child.sh');
  writeFileSync(probe, `. ${JSON.stringify(join(OPS, 'style.sh'))}\nprintf '<%s>' "$OPS_OK"\n`);
  const command = `. "$STYLE_FILE"; fzf() { sh "$CHILD"; }; out=$(ops_fzf --title probe </dev/null); printf '%s|%s' "$out" "\${FORCE_COLOR-unset}"`;
  for (const shell of ['bash', ...(NO_ZSH ? [] : ['zsh'])]) {
    for (const [preferences, expected] of [
      [{}, '<\x1b[32m>|unset'], [{ FORCE_COLOR: '0' }, '<>|0'], [{ NO_COLOR: '1' }, '<>|unset'],
    ]) {
      const r = spawnExited(shell, ['-c', command], { encoding: 'utf8', env: styleShEnv({ STYLE_FILE, CHILD: probe, ...preferences }) });
      assert.equal(r.status, 0, `${shell}: ${r.stderr}`);
      assert.equal(r.stdout, expected, `${shell} ${JSON.stringify(preferences)}: the child's colour, and FORCE_COLOR after ops_fzf returns`);
    }
  }
});

test('shared output style: BACKLOG forces colour for fzf without changing preferences outside the picker', { skip: NO_ZSH }, t => {
  const fx = zshFixture(t), capture = join(fx.base, 'fzf-input');
  fakeBin(fx.bin, 'fzf', "const fs = require('fs'); fs.writeFileSync(process.env.OPS_ANSI_CAPTURE, fs.readFileSync(0)); process.exit(130);");
  const after = `import { paint } from ${JSON.stringify(new URL('../ops/style.mjs', import.meta.url).href)}; process.stdout.write(paint('32', 'after'));`;
  for (const [preferences, colour] of [[{}, true], [{ FORCE_COLOR: '0' }, false], [{ NO_COLOR: '1' }, false]]) {
    const r = fx.run(`picked=$(_task_select); node --input-type=module -e ${JSON.stringify(after)}`, { ...preferences, OPS_ANSI_CAPTURE: capture });
    assert.equal(r.status, 0, r.stderr);
    const rows = read(capture);
    assert.match(plain(rows), /Fixture task/);
    assert.equal(rows.includes('\x1b'), colour, `picker preferences: ${JSON.stringify(preferences)}`);
    assert.equal(r.stdout, 'after', 'ordinary piped output stays plain after the picker returns');
  }
});

test('shared output style: NO_COLOR empties every role and keeps plain views and glyphs', () => {
  const env = childEnv({ NO_COLOR: '0', OPS_DIR: OPS });
  const js = spawnExited(process.execPath, ['--input-type=module', '-e', `
    import { roles, glyphs, spinner, paint } from './ops/style.mjs';
    import { bar } from './ops/chain_watch.mjs';
    console.log(JSON.stringify({ roles, glyphs, spinner, text: paint('1;31', '✗ failed'), bar: bar(50, 4) }));
  `], { cwd: ROOT, encoding: 'utf8', env });
  assert.equal(js.status, 0, js.stderr);
  const data = JSON.parse(js.stdout);
  assert.ok(Object.values(data.roles).every(v => v === ''));
  assert.deepEqual(Object.values(data.glyphs), ['▸', '✓', '✗', '○', '⚠', '▶']);
  assert.equal(data.spinner.length, 10);
  assert.equal(data.text, '✗ failed'); assert.equal(data.bar, '██░░');
  for (const shell of ['sh', 'bash', ...(NO_ZSH ? [] : ['zsh'])]) {
    const r = spawnExited(shell, ['-c', `. "$OPS_DIR/style.sh"; printf '%s' "$OPS_ACCENT$OPS_OK$OPS_WARN$OPS_FAIL$OPS_INFO$OPS_DIM$OPS_BOLD$OPS_REVERSE$OPS_RESET"; . "$OPS_DIR/progress.sh"; ops_phase 1 2 checking; ops_count 1 2; printf '%s' "$OPS_GLYPH_OK"; ops_frame 0`], { encoding: 'utf8', env });
    assert.equal(r.status, 0, `${shell}: ${r.stderr}`);
    assert.equal(r.stdout, '\n▸ 1 of 2 · checking\n[1/2  50%] ✓⠋', shell);
  }
  const rows = view(['rows', '1', '0', 'on'], env);
  assert.equal(rows.status, 0, rows.stderr);
  assert.doesNotMatch(rows.stdout, /\u001b\[/);
});


test('shared output style: NO_COLOR keeps git previews and prompt-style messages plain', { skip: NO_ZSH }, t => {
  const fx = zshFixture(t);
  const r = fx.run('_ops_preview __pull__; _wt_preview "$ORBIT_MAIN"; _ops_terminal', { NO_COLOR: '1' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Ops menu closed/);
  assert.doesNotMatch(r.stdout, /\u001b\[/);
});

test('UNBLOCK ends WORK with a cached label, and is unavailable without backlog', t => {
  const c = mkdtempSync(join(tmpdir(), 'ops-unblock-row-')); t.after(() => rmSync(c, { recursive: true, force: true }));
  assert.match(plain(view(['pane', c, '__unblock__']).stdout), /building the UNBLOCK preview/);
  writeFileSync(join(c, 'unblock.row'), 'UNBLOCK · 3 holds · frees 7\n');
  let rows = view(['rows', '0', '0', 'on', '1', '', '', '', '', '', c]).stdout.trimEnd().split('\n');
  const workEnd = rows.findIndex(row => row.startsWith('__sep_maintain__\t'));
  assert.deepEqual(rows.slice(workEnd - 5, workEnd).map(s => s.split('\t')[0]), ['__einstein__', '__aristotle__', '__bugbash__', '__drain__', '__unblock__']);
  assert.equal(plain(rows.find(l => l.startsWith('__unblock__'))), '__unblock__\t  🔓  UNBLOCK · 3 holds · frees 7');
  writeFileSync(join(c, 'unavailable'), '__unblock__\tbacklog\n');
  assert.doesNotMatch(view(['rows', '0', '0', 'on', '0', '', '', '', '', '', c]).stdout, /__unblock__/);
  writeFileSync(join(c, 'show-unavailable'), '');
  assert.match(plain(view(['rows', '0', '0', 'on', '0', '', '', '', '', '', c]).stdout), /UNBLOCK.*unavailable: backlog/);
  assert.match(menuBody('_ops_capabilities'), /__unblock__\\tbacklog/);
  assert.match(menuBody('_ops_preview'), /__unblock__\)[\s\S]*?unblock_view\.mjs[\s\S]*?--row-file/);
  assert.match(menuBody('_ops_menu_step'), /__unblock__\) _ops_unblock_view ;;/);
  const body = menuBody('_ops_unblock_view');
  assert.match(body, /--mode view/);
  assert.match(body, /u:execute\(\$src; _backlog_unblock\)/);
  assert.match(body, /n:reload-sync\(\$dry\)/);
  assert.match(body, /ctrl-r:reload-sync\(\$draw\)/);
  assert.match(body, /--dry-run/);
  assert.match(read(join(OPS, 'backlog.zsh')), /ctrl-u:execute\(\$src; _backlog_unblock\)/);
});

test('UNBLOCK real row, full-screen view and n dry run leave branches and worktrees untouched', { skip: NO_ZSH }, t => {
  const fx = zshFixture(t), c = join(fx.base, 'unblock-cache'); mkdirSync(c);
  const git = (...a) => spawnSync('git', ['-C', fx.main, ...a], { env: fx.env, encoding: 'utf8' }).stdout;
  const before = [git('branch', '--list'), git('worktree', 'list', '--porcelain'), git('status', '--porcelain')];
  const r = fx.run(`
    _ops_cache_put "$CACHE" __unblock__
    _ops_menu_state "$CACHE" >/dev/null
    print -r -- "ROW<<$(grep __unblock__ $CACHE/menu.on)>>"
    print -r -- "PANE<<$(<$CACHE/pane.__unblock__)>>"
    _ops_unblock_view --plain
    functions[_real_fzf]=$functions[ops_fzf]
    ops_fzf() { cat >/dev/null; local arg cmd; for arg in "$@"; do
      if [[ $arg == --bind=n:reload-sync* ]]; then cmd=\${arg#'--bind=n:reload-sync('}; cmd=\${cmd%')'}; eval "$cmd" > "$CACHE/dry"; fi
    done; }  # simulate n while running the real view and its command
    _ops_unblock_view
    cat "$CACHE/dry"
  `, { CACHE: c, OPS_ASSUME_TTY: '1' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(plain(r.stdout), /ROW<<__unblock__\t  🔓  UNBLOCK · nothing held/);
  assert.match(plain(r.stdout), /PANE<<[\s\S]*nothing held/);
  assert.match(plain(r.stdout), /chore\/refresh-unblock-\d{4}-\d{2}-\d{2}/);
  assert.match(plain(r.stdout), /one backlog-only PR to staging/);
  assert.deepEqual([git('branch', '--list'), git('worktree', 'list', '--porcelain'), git('status', '--porcelain')], before);
  assert.equal(fx.calls('claude').length, 0);
});

// EN-MWLIA2KXVLJT: OSC 8 links on Orbit's own ids, pull requests and paths (ops/style.mjs), drawn only to a terminal
// with colour on, never from a URL in task or worker text, and invisible to every width rule.
test('Orbit links ids, pull requests and paths without changing their width', async () => {
  const style = await import('../ops/style.mjs');
  const { fitRow } = await import('../ops/menu_sections.mjs');
  const { textCols } = await import('../ops/markdown_view.mjs');
  const { previewText } = await import('../ops/backlog_view.mjs');
  const repo = 'owner/project', main = '/work/main', on = true;
  const hrefs = (s) => [...s.matchAll(/\x1b\]8;;([^\x1b]*)\x1b\\/g)].map((m) => m[1]).filter(Boolean);
  const plainOf = (s) => s.replace(style.ansiPattern, '');

  // The three kinds: a task id to its backlog file (GitHub remote, else the main checkout), a pull request to its page,
  // a path to its file.
  const id = 'T-MWM592452M7Z';
  assert.deepEqual(hrefs(style.taskLink(id, { repo, on })), ['https://github.com/owner/project/blob/HEAD/backlog/t-mwm592452m7z.md']);
  assert.deepEqual(hrefs(style.taskLink(id, { main, on })), ['file:///work/main/backlog/t-mwm592452m7z.md']);
  assert.deepEqual(hrefs(style.prLink(1336, { repo, on })), ['https://github.com/owner/project/pull/1336']);
  assert.deepEqual(hrefs(style.pathLink('ops/for_you.mjs', { main, on })), ['file:///work/main/ops/for_you.mjs']);
  assert.deepEqual(hrefs(style.pathLink('/work/wt/feat-a', { on, text: '~/wt/feat-a' })), ['file:///work/wt/feat-a']);
  // Not Orbit's own: plain, whatever it looks like.
  for (const s of [style.taskLink('not-an-id', { repo, on }), style.prLink('12; rm', { repo, on }), style.pathLink('../escape', { main, on }), style.prLink(5, { on }),
    style.link('x', 'javascript:alert(1)', { on }), style.link('x', 'http://insecure.example/', { on })]) assert.deepEqual(hrefs(s), [], JSON.stringify(s));

  // The visible text and its cells are unchanged; a cut inside a link closes it.
  for (const [linked, text] of [[style.taskLink(id, { repo, on }), id], [style.prLink(1336, { repo, on }), '#1336'], [style.pathLink('ops/for_you.mjs', { main, on }), 'ops/for_you.mjs']]) {
    assert.equal(plainOf(linked), text);
    assert.equal(textCols(linked), textCols(text));
  }
  const row = `  ✓ landed in ${style.prLink(1336, { repo, on })} · ${style.pathLink('ops/for_you.mjs', { main, on })}`;
  for (const width of [40, 24, 18, 12]) {
    const cut = fitRow(row, width);
    assert.ok(textCols(cut) <= width, `fits ${width}`);
    const opens = (cut.match(style.linkPattern) ?? []).filter((s) => s !== style.linkClose).length, closes = (cut.match(style.linkPattern) ?? []).filter((s) => s === style.linkClose).length;
    assert.equal(opens, closes, `every link is closed at ${width}`);
  }

  // A hostile task title holding a URL is never a link: only the id is, to Orbit's own URL.
  const hostile = { id, type: 'T', title: 'Fix it: see https://evil.example/steal and file:///etc/passwd', status: 'TODO', owner: 'agent', acceptance_criteria: [] };
  const preview = previewText(hostile, { rows: [hostile], blockers: [], unblockers: [] }, 100, null, { main, on });
  assert.deepEqual(hrefs(preview), ['file:///work/main/backlog/t-mwm592452m7z.md']);
  assert.match(plainOf(preview), /evil\.example\/steal/, 'the title is still shown, as text');

  // Under NO_COLOR, and to a pipe, nothing is linked: the default decides from the real stdout.
  const probe = (env, args = []) => spawnExited(process.execPath, ['--input-type=module', '-e', `const s = await import(${JSON.stringify(join(OPS, 'style.mjs'))}); process.stdout.write(JSON.stringify([s.linksOn(), s.taskLink('${id}', { repo: '${repo}' })]));`, '--', ...args],
    { encoding: 'utf8', env: childEnv(env) });
  for (const env of [{ NO_COLOR: '1', FORCE_COLOR: '1' }, { NO_COLOR: '', FORCE_COLOR: '1' }]) {
    const r = probe(env);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout), [false, id], `${JSON.stringify(env)}: plain to a pipe`);
  }
  const json = probe({ ORBIT_LINKS: '1', FORCE_COLOR: '1' }, ['--json']);
  assert.equal(json.status, 0, json.stderr);
  assert.deepEqual(JSON.parse(json.stdout), [false, id], 'JSON keeps the raw id even inside the menu');
});

test('the fzf panes link ids only when the menu says the terminal shows links', async t => {
  const { ansiPattern, linkClose, linkPattern } = await import('../ops/style.mjs');
  const { textCols } = await import('../ops/markdown_view.mjs');
  const cache = realpathSync(mkdtempSync(join(tmpdir(), 'ops-preview-links-')));
  t.after(() => rmSync(cache, { recursive: true, force: true }));
  const backlog = join(cache, 'backlog'), worktree = '/project/wt', id = 'T-MWM592452M7Z';
  mkdirSync(backlog);
  const row = { id, title: 'Review 界 👩‍💻 at https://example.invalid', type: 'T', status: 'IN_PROGRESS',
    summary: 'Task summary', acceptance_criteria: [] };
  const ledger = { rows: [row], blockers: [], unblockers: [] };
  const live = { agents: [{ key: 'codex:17', tool: 'codex', cwd: worktree, status: 'waiting', started: 10 }],
    worktrees: [{ path: worktree, tasks: [id] }], holds: [], branches: [], marks: { [id]: { worktree, criteria: [] } } };
  const now = 1000, source = data => ({ capturedAt: now, available: true, data });
  writeFileSync(join(cache, 'sources.json'), JSON.stringify({ agents: source(live), ledger: source(ledger) }));
  writeFileSync(join(backlog, 'ledger.json'), JSON.stringify(ledger));
  writeFileSync(join(backlog, 'live.json'), JSON.stringify(live));
  const taskUrl = 'file:///project/backlog/t-mwm592452m7z.md', treeUrl = 'file:///project/wt';
  function panes(width, env) {
    const run = (...args) => {
      const r = spawnExited(process.execPath, args, { cwd: cache, encoding: 'utf8',
        env: childEnv({ ORBIT_MAIN: '/project', FORCE_COLOR: '1', FZF_PREVIEW_COLUMNS: String(width), FZF_PREVIEW_LINES: '60', ...env }) });
      assert.equal(r.status, 0, r.stderr);
      return r.stdout;
    };
    run(join(OPS, 'for_you.mjs'), 'publish', cache, String(now));
    const snapshot = read(join(cache, 'for_you.json'));
    const [agent] = JSON.parse(snapshot).items;
    assert.doesNotMatch(snapshot, /\\u001b/i, 'the machine-readable attention snapshot contains raw data');
    return [read(join(cache, 'pane.__home__')), read(join(cache, `pane.${agent.id}`)),
      run(join(OPS, 'backlog_view.mjs'), 'preview', id, '--repo', '/project', '--cache', backlog, '--width', String(width))];
  }
  for (const width of [100, 48, 12]) {
    const plain = panes(width, {}), linked = panes(width, { ORBIT_LINKS: '1' });
    for (const [i, pane] of linked.entries()) {
      assert.doesNotMatch(plain[i], /\x1b\]8;/, 'FORCE_COLOR alone keeps links off');
      assert.equal(pane.replace(linkPattern, ''), plain[i]);
      assert.deepEqual(pane.split('\n').map(textCols), plain[i].split('\n').map(textCols));
      const frames = pane.match(linkPattern) ?? [];
      for (let n = 0; n < frames.length; n += 2) assert.equal(frames[n + 1], linkClose, 'clipping closes each link');
      if (width === 100) assert.deepEqual(frames.filter(f => f !== linkClose),
        (i === 0 ? [taskUrl] : [taskUrl, treeUrl]).map(url => `\x1b]8;;${url}\x1b\\`));
    }
    if (width === 100) for (const env of [{ NO_COLOR: '1' }, { FORCE_COLOR: '0' }]) {
      assert.deepEqual(panes(width, { ORBIT_LINKS: '1', ...env }), plain.map(p => p.replace(ansiPattern, '')));
    }
  }
  // A control sequence embedded in source text must still be removed by the attention pane fitter.
  row.title = `A \x1b]8;;https://example.invalid\x1b\\worker title\x1b]8;;\x1b\\`;
  writeFileSync(join(backlog, 'ledger.json'), JSON.stringify(ledger));
  const [home, detail] = panes(100, { ORBIT_LINKS: '1' });
  for (const view of [home, detail]) {
    assert.match(view.replace(ansiPattern, ''), /A worker title/);
    assert.doesNotMatch(view, /\x1b\]8;;https:\/\/example\.invalid/);
  }

  const step = menuBody('_ops_menu_step');
  assert.match(step, /-t 1.*_in_ghostty.*_ops_pane_links=1/);
  assert.match(step, /ORBIT_LINKS=\$_ops_pane_links _ops_cache_start/);
  const picker = read(join(OPS, 'backlog.zsh')).split('_task_select() {')[1].split('\n}')[0];
  assert.match(picker, /local -x ORBIT_LINKS=\$\{_ops_pane_links:-0\}/);
});

test('the Ops menu signals links from a Ghostty terminal before redirecting preview output', { skip: NO_ZSH }, t => {
  const fx = zshFixture(t);
  const { out } = onTty(t, `
    _orbit_here() { return 0; }
    _ops_cache_start() {
      print -r -- "publisher=$ORBIT_LINKS"
      ( unset ORBIT_LINKS
        _main_sync() { print -r -- "picker=$ORBIT_LINKS"; exit 0; }
        _task_select "$TMPDIR" )
      return 1
    }
    TERM_PROGRAM=ghostty _ops_menu_step
    TERM_PROGRAM=unknown _ops_menu_step
    NO_COLOR=1 TERM_PROGRAM=ghostty _ops_menu_step
    TERM_PROGRAM=ghostty _ops_menu_step 2>&1 | cat
  `, [], fx.env);
  assert.deepEqual(out.match(/(?:publisher|picker)=[01]/g), [1, 0, 0, 0].flatMap(n => [`publisher=${n}`, `picker=${n}`]));
});

// EN-MWLIA2V7WNKH: the shipped Ghostty config's command-palette entries only navigate. An entry that sends input would
// type into whatever pane is focused, a running Claude or Codex session included.
test('palette entries only navigate', () => {
  const config = read(join(ROOT, 'ghostty/config.ghostty')).split('\n');
  const entries = config.filter((l) => /^command-palette-entry\s*=/.test(l));
  /** The fields of one entry: title, description and action, each possibly quoted. */
  const fields = (line) => Object.fromEntries([...line.replace(/^command-palette-entry\s*=\s*/, '').matchAll(/(title|description|action):("(?:[^"\\]|\\.)*"|[^,]*)/g)].map(([, k, v]) => [k, v.replace(/^"|"$/g, '')]));
  const byTitle = Object.fromEntries(entries.map((l) => { const f = fields(l); return [f.title, f.action]; }));
  assert.deepEqual(byTitle, { 'Orbit: Ops (HOME)': 'goto_tab:1', 'Orbit: Claude': 'goto_tab:2', 'Orbit: WORKTREES': 'goto_tab:3', 'Orbit: focus the other split': 'goto_split:next' });
  for (const line of entries) {
    const { action } = fields(line);
    assert.match(action, /^(?:goto_tab|goto_split):[\w]+$/, `${line}: a navigation action`);
    assert.doesNotMatch(action, /^(?:text|csi|esc|paste_from_clipboard|paste_from_selection):/, `${line}: never sends input`);
  }
  // Hover focus stays the operator's opt-in, and local.ghostty, loaded last, is where it goes.
  assert.deepEqual(config.filter((l) => /^focus-follows-mouse\s*=/.test(l)), ['focus-follows-mouse = false']);
  const local = config.findIndex((l) => l.startsWith('config-file = ?local.ghostty'));
  assert.ok(local > config.findIndex((l) => l.startsWith('focus-follows-mouse')), 'local.ghostty is read after the default, so it can turn hover focus on');
});

// EN-MWLIA2Q0FPIM: ops_fzf's footer hints and BACKLOG's lens bar are clickable. Real fzf on a pseudo-terminal of its
// own, clicked with SGR mouse reports at the cell where the word is drawn (tests/helpers/fzf-click-pty.py).
test('a clicked hint does what its key does', { skip: NO_ZSH || NO_FZF }, (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-click-')));
  const pty = ptyRunFixture(base);
  t.after(() => pty.cleanup());
  const style = join(OPS, 'fzf_style.sh');
  const run = (script, steps) => {
    const r = spawnExited('python3', [join(ROOT, 'tests/helpers/fzf-click-pty.py'), JSON.stringify(steps), 'zsh', '-f', '-c', `source ${JSON.stringify(style)}; ${script}`],
      { cwd: base, encoding: 'utf8', timeout: 120_000, env: pty.env(childEnv({ TERM: 'xterm-256color', HOME: base })) });
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    assert.equal(out.missed, null, `${JSON.stringify(out.missed)}\n${out.screen}`);
    return { ...out, picked: out.output.match(/picked:([^\r\n]*)/)?.[1] ?? null };
  };
  const picker = (keys, binds) => `sel=$(printf 'one\\ntwo\\n' | ops_fzf --title clicks --keys '${keys}' -- ${binds}); print -r -- "picked:$sel"`;

  // A hint with a key: a click on its words runs the key (x picks the second row and accepts).
  assert.equal(run(picker('x take two,esc back', `--bind 'x:pos(2)+accept'`), [{ wait: 'take two' }, { click: 'take' }]).picked, 'two');
  // A hint that only describes (↑↓ move) runs nothing: the picker is still open, and esc then leaves it empty.
  const still = run(picker('x take two,esc back', `--bind 'x:pos(2)+accept'`), [{ wait: 'take two' }, { click: 'move' }, { wait: 'take two' }, { send: '\\u001b', pause: 0.8 }]);
  assert.equal(still.picked, '', 'the click on ↑↓ move did nothing; esc left with no pick');
  // A hint whose key writes behaves exactly as the key: here it writes a file, as a review screen's key would open it.
  const marker = join(base, 'reviewed');
  run(picker('r review it,esc back', `--bind 'r:execute(print -r -- reviewed > ${marker})+abort'`), [{ wait: 'review it' }, { click: 'review' }]);
  assert.equal(read(marker).trim(), 'reviewed', 'the click ran the key\'s own action');
  // esc back, clicked, leaves as esc does.
  assert.equal(run(picker('x take two,esc back', `--bind 'x:pos(2)+accept'`), [{ wait: 'esc back' }, { click: 'back' }]).picked, '');

  // BACKLOG's lens bar: a click on a lens name goes to it through the same lens transform the keys use (ops_view.sh).
  const cache = join(base, 'cache');
  mkdirSync(cache);
  writeFileSync(join(cache, 'lens'), 'ready\n');
  writeFileSync(join(cache, 'rows.ready'), 'T-READY000001\tready row\n');
  writeFileSync(join(cache, 'rows.me'), 'T-FORME000001\tfor me row\n');
  writeFileSync(join(cache, 'header.ready'), 'READY 1  for me 1  in flight 0\nready to dispatch');
  writeFileSync(join(cache, 'header.me'), 'ready 1  FOR ME 1  in flight 0\nfor me');
  const view = join(OPS, 'ops_view.sh');
  const lensBar = `sel=$(cat ${JSON.stringify(join(cache, 'rows.ready'))} | ops_fzf --title backlog --header "$(<${JSON.stringify(join(cache, 'header.ready'))})" --keys 'esc back' -- --delimiter=$'\\t' `
    + `--bind="click-header:transform:sh ${view} lens-at ${cache} \\"\\$FZF_CLICK_HEADER_LINE\\" \\"\\$FZF_CLICK_HEADER_WORD\\" \\"\\$FZF_CLICK_HEADER_COLUMN\\""); print -r -- "picked:$sel"`;
  const lensed = run(lensBar, [{ wait: 'READY 1' }, { click: 'me', where: 'first' }, { wait: 'for me row' }, { send: '\\r', pause: 0.8 }]);
  assert.match(lensed.picked, /^T-FORME000001/, 'the click switched to For me');
  assert.equal(read(join(cache, 'lens')).trim(), 'me');
});

// The same contract without fzf (the CI runner has none): the click handler and lens-at as fzf would call them, and
// the bindings that wire them in.
test('a clicked hint maps to its key, and a lens name to its lens (no fzf)', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-click-map-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const click = (word, hints = '↑↓ move · type to filter · x take two · ctrl-r refresh · ? keys & glossary · esc back') =>
    spawnExited('sh', [join(OPS, 'fzf_click.sh')], { encoding: 'utf8', env: childEnv({ OPS_FZF_HINTS: hints, FZF_CLICK_FOOTER_WORD: word }) }).stdout;
  assert.equal(click('take'), 'trigger(x)\n');
  assert.equal(click('two'), 'trigger(x)\n', 'any word of the hint');
  assert.equal(click('refresh'), 'trigger(ctrl-r)\n');
  assert.equal(click('glossary'), 'trigger(?)\n');
  assert.equal(click('back'), 'trigger(esc)\n');
  for (const word of ['move', 'filter', 'type', '·', '']) assert.equal(click(word), '', `${JSON.stringify(word)} runs nothing`);

  const cache = join(base, 'cache'), view = join(OPS, 'ops_view.sh');
  mkdirSync(cache);
  writeFileSync(join(cache, 'lens'), 'ready\n');
  for (const l of ['ready', 'me']) writeFileSync(join(cache, `rows.${l}`), `T-${l.toUpperCase().padEnd(6, 'X')}000001\trow\n`);
  writeFileSync(join(cache, 'header.ready'), 'READY 1  for me 1  in flight 0\nready to dispatch');
  writeFileSync(join(cache, 'header.me'), 'ready 1  FOR ME 1  in flight 0\nfor me');
  const lensAt = (...args) => spawnExited('sh', [view, 'lens-at', cache, ...args], { encoding: 'utf8', env: childEnv() });
  // By word: fzf's clicked word on the first header line.
  assert.match(lensAt('1', 'me').stdout, /^transform-header\(cat '[^']*\/header\.me'\)\+reload-sync\(cat '[^']*\/rows\.me'\)/);
  assert.equal(read(join(cache, 'lens')).trim(), 'me', 'the same lens file tab steps from');
  writeFileSync(join(cache, 'lens'), 'ready\n');
  // Under BACKLOG's tab delimiter fzf's clicked "word" is the whole lens bar: the column then names the label.
  assert.match(lensAt('1', 'READY 1  for me 1  in flight 0', '14').stdout, /header\.me/, 'column 14 is in "for me"');
  writeFileSync(join(cache, 'lens'), 'ready\n');
  assert.equal(lensAt('1', 'READY 1  for me 1  in flight 0', '8').stdout, '', 'a click between labels does nothing');
  assert.deepEqual([lensAt('2', 'ready').status, lensAt('2', 'ready').stdout], [0, ''], 'a click off the lens bar does nothing');
  assert.equal(read(join(cache, 'lens')).trim(), 'ready');

  // The wiring: ops_fzf binds click-footer to the shared handler for every picker with hints; BACKLOG binds its lens bar.
  assert.match(read(join(OPS, 'fzf_style.sh')), /--bind=click-footer:transform:sh '\$OPS_FZF_CLICK'/);
  assert.match(read(join(OPS, 'backlog.zsh')), /--bind="click-header:transform:\$view lens-at \$\{\(q\)c\} \\"\\\$FZF_CLICK_HEADER_LINE\\" \\"\\\$FZF_CLICK_HEADER_WORD\\" \\"\\\$FZF_CLICK_HEADER_COLUMN\\""/);
});

// EN-MWLIA2ZWJSCA: y copies a row's main value through OSC 52 (ops/copy.mjs), only to a terminal, never a secret.
import { copy, copyPlan, credentialShaped, fzfToast, writeClipboard } from '../ops/copy.mjs';
import { CLIPBOARD_MAX, clipboardSequence, clipboardText } from '../ops/style.mjs';
test('y copies the row value and refuses a secret', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-copy-')));
  const pty = ptyRunFixture(base);
  t.after(() => pty.cleanup());
  const osc52 = (text) => `\x1b]52;c;${Buffer.from(text).toString('base64')}\x07`;
  // On a terminal of its own (a pseudo-terminal): the sequence reaches it, and the toast says what was copied.
  const onTerminal = (args, env = {}) => {
    const r = spawnExited('python3', [join(ROOT, 'tests/helpers/fzf-click-pty.py'), '[]', process.execPath, join(OPS, 'copy.mjs'), ...args],
      { cwd: base, encoding: 'utf8', timeout: 60_000, env: pty.env(childEnv({ TERM: 'xterm-256color', ...env })) });
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    assert.equal(out.status, 0, out.output);
    return out.output;
  };

  // The helper: the sequence, the bound, control characters removed (lines and tabs kept).
  assert.equal(clipboardSequence('T-MW1Q'), osc52('T-MW1Q'));
  assert.deepEqual(clipboardText('a\x1b[31mb\x07c\r\nd\te'), { text: 'a[31mbc\nd\te', cut: false });
  const big = clipboardText('é'.repeat(CLIPBOARD_MAX));
  assert.equal(big.cut, true);
  assert.ok(Buffer.byteLength(big.text) <= CLIPBOARD_MAX && !big.text.includes('�'), 'cut on a character boundary');
  assert.equal(CLIPBOARD_MAX, 64 * 1024);
  assert.match(copyPlan('body', 'x'.repeat(CLIPBOARD_MAX + 10)).toast, /^✓ copied body \(first 64 KB\)$/);

  // The toast, and the refusals: a credential-shaped value, an empty row, no terminal.
  const written = [];
  assert.equal(copy('T-MW1Q', 'T-MW1Q', { write: (s) => (written.push(s), true) }), '✓ copied T-MW1Q');
  assert.deepEqual(written, ['T-MW1Q']);
  for (const secret of ['api_key=abc123', 'Authorization: Bearer abc.def', 'ghp_abcdefghijklmnop', 'https://me:pw@example.com/x']) {
    assert.equal(credentialShaped(secret), true, secret);
    assert.equal(copy('x', secret, { write: () => assert.fail(`${secret} reached the clipboard`) }), '✗ not copied: it looks like a credential');
  }
  assert.equal(copy('x', '  ', { write: () => assert.fail('nothing to copy') }), '○ nothing to copy on this row');
  assert.equal(copy('x', 'v', { write: () => false }), '✗ not copied: no terminal to copy through');
  // Only to a terminal: a file (or a pipe) is never written.
  const file = join(base, 'not-a-tty');
  writeFileSync(file, '');
  assert.equal(writeClipboard('v', file), false);
  assert.equal(read(file), '');
  // In a picker the toast leads the footer, ahead of the hints.
  assert.equal(fzfToast('✓ copied T-MW1Q', '↑↓ move · esc back'), 'change-footer:✓ copied T-MW1Q · ↑↓ move · esc back');

  // BACKLOG: ctrl-y copies the task id (a chord: the list filters on typed text), as its transform runs it.
  assert.match(read(join(OPS, 'backlog.zsh')), /--bind="ctrl-y:transform:node \$\{\(q\)OPS_DIR\}\/copy\.mjs --fzf value \{1\} \{1\}"/);
  const backlogHints = spawnExited(process.execPath, [join(OPS, 'help_view.mjs'), 'backlog-keys'], { encoding: 'utf8', env: childEnv() }).stdout;
  assert.ok(backlogHints.split(',').includes('ctrl-y copy'), 'the footer and KEYS name it');
  const id = onTerminal(['--fzf', 'value', 'T-MWLIA2ZWJSCA', 'T-MWLIA2ZWJSCA'], { OPS_FZF_HINTS: 'esc cancel' });
  assert.ok(id.includes(osc52('T-MWLIA2ZWJSCA')), 'the id reached the terminal as OSC 52');
  assert.match(id, /change-footer:✓ copied T-MWLIA2ZWJSCA · esc cancel/);
  const refused = onTerminal(['value', 'x', 'password=hunter2']);
  assert.ok(!refused.includes('\x1b]52;'), 'a secret never reaches the terminal');
  assert.match(refused, /✗ not copied: it looks like a credential/);

  // FOR YOU (the Ops menu's y): copies the row's pretype command when one exists; nothing otherwise.
  assert.match(read(join(OPS, 'ops_menu.zsh')), /--bind="y:transform:node \$\{\(q\)OPS_DIR\}\/copy\.mjs --fzf for-you \$\{\(q\)_OPS_CACHE\} \{1\}"/);
  const cache = join(base, 'cache');
  mkdirSync(cache);
  const cmd = onTerminal(['--fzf', 'for-you', cache, '__stranded__\tNOT LANDED']);
  assert.ok(cmd.includes(osc52('wt stranded')));
  assert.match(cmd, /✓ copied command/);
  const none = onTerminal(['--fzf', 'for-you', cache, '__home__\tHOME']);
  assert.ok(!none.includes('\x1b]52;'));
  assert.match(none, /○ nothing to copy on this row/);
});

// EN-MWLIA34E7PDU: p places a row's hand-run command on the next prompt (ops/pretype.mjs, print -z); nothing runs.
import { ID as PRETYPE_ID, pretypeCommand, pretypeTable } from '../ops/pretype.mjs';
test('p pretypes the row command and runs nothing', (t) => {
  const now = Date.now();
  const snap = (items) => ({ version: 1, capturedAt: now, freshness: {}, items });
  const one = snap([]);
  assert.equal(pretypeCommand('__stranded__'), 'wt stranded', 'NOT LANDED');
  // A row with no hand-run command, or text that is not Orbit's: none.
  for (const id of ['__unblock__', '__mq__', '__backlog__', '__home__', '__for_you_agent_x__']) assert.equal(pretypeCommand(id, { snapshot: one, now }), null, id);
  assert.deepEqual(pretypeTable(['__home__', '__stranded__', '__unblock__']), [['__stranded__', 'wt stranded']]);

  // The menu: p records the row and accepts only where there is a command; the p hint shows only on such a row.
  const pick = MENU.match(/--bind="p:transform:node \$\{\(q\)OPS_DIR\}\/pretype\.mjs pick \$\{\(q\)_OPS_CACHE\} \{1\}"/);
  assert.ok(pick, 'p is bound in the Ops menu');
  assert.match(MENU, /--bind="focus:transform-footer:awk -F '\\t' -v k=\{1\} -v h=\\"\\\$OPS_FZF_HINTS\\" '\\\$1 == k \{ f = 1 \} END \{ print f \? h \\" · p pretype\\" : h \}' \$\{\(q\)_OPS_CACHE\}\/pretype\.tsv"/);
  assert.match(MENU, /node "\$OPS_DIR\/pretype\.mjs" table "\$_OPS_CACHE" >\| "\$_OPS_CACHE\/pretype\.tsv"/);
  assert.match(MENU, /if _ops_pretype "\$_OPS_CACHE"; then _ops_cache_stop; _ops_terminal; return 3; fi/);
  assert.doesNotMatch(MENU, /_ops_morse_menu/);
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-pretype-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  writeFileSync(join(base, 'menu.on'), ['__home__\tHOME', '__stranded__\tNOT LANDED', '__unblock__\tUNBLOCK', ''].join('\n'));
  const cli = (...args) => spawnExited(process.execPath, [join(OPS, 'pretype.mjs'), ...args], { encoding: 'utf8', env: childEnv() });
  assert.equal(cli('table', base).stdout, '__stranded__\twt stranded\n');
  assert.deepEqual([cli('pick', base, '__unblock__\tUNBLOCK').stdout, existsSync(join(base, 'pretype.pick'))], ['', false], 'p on a row with none does nothing');
  assert.equal(cli('pick', base, '__stranded__\tNOT LANDED').stdout, 'accept\n');
  assert.equal(read(join(base, 'pretype.pick')).trim(), '__stranded__');
  // The hint, as the focus transform draws it (awk over the table).
  writeFileSync(join(base, 'pretype.tsv'), cli('table', base).stdout);
  const footer = (row) => spawnExited('awk', ['-F', '\t', '-v', `k=${row}`, '-v', 'h=↑↓ move · esc terminal', '$1 == k { f = 1 } END { print f ? h " · p pretype" : h }', join(base, 'pretype.tsv')], { encoding: 'utf8' }).stdout.trim();
  assert.equal(footer('__stranded__'), '↑↓ move · esc terminal · p pretype');
  assert.equal(footer('__unblock__'), '↑↓ move · esc terminal', 'no command, no p hint');
  // y on a row with a command copies that command (EN-MWLIA2ZWJSCA carried here), through the same copy path.
  const src = read(join(OPS, 'copy.mjs'));
  assert.match(src, /const value = pretypeCommand\(rowId, \{ snapshot, now \}\) \?\? '';/);
});

// The prompt side: _ops_pretype places the command with print -z and runs it nowhere; history and project unchanged.
test('p places the command on the prompt with print -z and runs nothing (zsh)', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t);
  const cache = join(fx.base, 'cache');
  mkdirSync(cache);
  fakeBin(fx.bin, 'wt', LOGGER('wt', 0));   // were the command run, it would be logged
  const before = spawnExited('git', ['-C', fx.main, 'status', '--porcelain'], { env: fx.env, encoding: 'utf8' }).stdout;
  writeFileSync(join(cache, 'pretype.pick'), '__stranded__\n');
  const r = fx.run(`_ops_pretype ${JSON.stringify(cache)}; print -r -- "rc $?"; read -z got; print -r -- "buffer:$got"`, { HISTFILE: join(fx.base, 'history') });
  assert.match(r.stdout, /rc 0\nbuffer:wt stranded/, r.stderr);
  assert.equal(existsSync(join(cache, 'pretype.pick')), false, 'the pick is used once');
  assert.deepEqual(fx.calls('wt'), [], 'nothing ran');
  assert.equal(existsSync(join(fx.base, 'history')), false, 'the shell history is unchanged');
  assert.equal(spawnExited('git', ['-C', fx.main, 'status', '--porcelain'], { env: fx.env, encoding: 'utf8' }).stdout, before, 'the project is unchanged');
  // A pick whose row has no command: nothing placed.
  writeFileSync(join(cache, 'pretype.pick'), '__unblock__\n');
  const none = fx.run(`_ops_pretype ${JSON.stringify(cache)}; print -r -- "rc $?"`);
  assert.match(none.stdout, /rc 1/);
  assert.equal(fx.run(`_ops_pretype ${JSON.stringify(cache)}; print -r -- "rc $?"`).stdout.trim(), 'rc 1', 'no pick: nothing');
});

import { maintainAutoActive } from '../ops/menu_state.mjs';
test('PULL stops flashing when orbit maintain is actively handling automatic pulls for the project', { skip: NO_ZSH }, (t) => {
  const fx = zshFixture(t);
  const env = { HOME: fx.base, XDG_CONFIG_HOME: join(fx.base, 'xdg') };
  const mdir = join(env.XDG_CONFIG_HOME, 'orbit', 'maintain');
  // Unit checks for maintainAutoActive
  assert.equal(maintainAutoActive(fx.main, env), false, 'off when no schedule exists');
  mkdirSync(mdir, { recursive: true });
  writeFileSync(join(mdir, 'schedule.json'), JSON.stringify({ cadence: 'quarter-hourly' }));
  writeFileSync(join(mdir, 'projects.json'), JSON.stringify({ version: 1, projects: [join(fx.base, 'other')] }));
  assert.equal(maintainAutoActive(fx.main, env), false, 'off when another project is enrolled');
  writeFileSync(join(mdir, 'projects.json'), JSON.stringify({ version: 1, projects: [fx.main] }));
  assert.equal(maintainAutoActive(fx.main, env), true, 'on when scheduled and enrolled with no refusal');
  writeFileSync(join(mdir, 'outcomes.json'), JSON.stringify({ version: 1, projects: { [fx.main]: { result: 'not pulled: local changes', since: '2026-11-29T00:00:00Z', noticed: false } } }));
  assert.equal(maintainAutoActive(fx.main, env), false, 'off when automatic pull has an open refusal');
  rmSync(join(mdir, 'outcomes.json'));

  // Advance origin/staging by 1 commit so main is behind with 0 local commits ahead.
  assert.equal(spawnExited('git', ['-C', fx.main, 'commit', '--allow-empty', '-qm', 'upstream'], { env: fx.env }).status, 0);
  assert.equal(spawnExited('git', ['-C', fx.main, 'update-ref', 'refs/remotes/origin/staging', 'HEAD'], { env: fx.env }).status, 0);
  assert.equal(spawnExited('git', ['-C', fx.main, 'reset', '--hard', '-q', 'HEAD~1'], { env: fx.env }).status, 0);

  const cache = join(fx.base, 'flash-cache');
  mkdirSync(cache);
  // 1. Enrolled and healthy: behind=1, ahead=0, maintain.auto=1 -> no menu.flash
  let r = fx.run(`_ops_menu_state ${JSON.stringify(cache)} >/dev/null; print -r -- "auto=$(<${JSON.stringify(join(cache, 'maintain.auto'))}) flash=$([[ -e ${JSON.stringify(join(cache, 'menu.flash'))} ]] && print yes || print no)"`, { XDG_CONFIG_HOME: env.XDG_CONFIG_HOME });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), 'auto=1 flash=no', 'healthy maintain suppresses PULL flash');
  // 2. Open refusal: maintain.auto=0 -> menu.flash returns
  writeFileSync(join(mdir, 'outcomes.json'), JSON.stringify({ version: 1, projects: { [fx.main]: { result: 'not pulled: local changes', since: '2026-11-29T00:00:00Z', noticed: false } } }));
  r = fx.run(`_ops_menu_state ${JSON.stringify(cache)} >/dev/null; print -r -- "auto=$(<${JSON.stringify(join(cache, 'maintain.auto'))}) flash=$([[ -e ${JSON.stringify(join(cache, 'menu.flash'))} ]] && print yes || print no)"`, { XDG_CONFIG_HOME: env.XDG_CONFIG_HOME });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), 'auto=0 flash=yes', 'refused maintain restores PULL flash');
  // 3. Maintain off: menu.flash returns
  rmSync(join(mdir, 'outcomes.json'));
  rmSync(join(mdir, 'schedule.json'));
  r = fx.run(`_ops_menu_state ${JSON.stringify(cache)} >/dev/null; print -r -- "auto=$(<${JSON.stringify(join(cache, 'maintain.auto'))}) flash=$([[ -e ${JSON.stringify(join(cache, 'menu.flash'))} ]] && print yes || print no)"`, { XDG_CONFIG_HOME: env.XDG_CONFIG_HOME });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), 'auto=0 flash=yes', 'maintain off flashes PULL as before');
});

test('BF-249: slow _ops_local_collect enforces post-completion gap', { skip: NO_ZSH }, t => {
  const fx = zshFixture(t);
  const runCase = ({ localPoll = 10, localTimeout = 25, recheck = 60, localDurations, remoteDuration = 0, limitMs }) => {
    const cache = mkdtempSync(join(fx.base, 'gap-'));
    const clock = join(cache, 'clock'), log = join(cache, 'events');
    const startMs = 1_700_000_000_000;
    writeFileSync(clock, String(startMs));
    writeFileSync(join(cache, 'local.idx'), '');
    writeFileSync(join(cache, 'durs'), localDurations.join('\n') + '\n');
    const r = fx.run(`
      zmodload zsh/datetime
      source ${JSON.stringify(MENU_FILE)}
      _OPS_LOCAL_POLL=${localPoll}
      _OPS_LOCAL_TIMEOUT=${localTimeout}
      _OPS_RECHECK=${recheck}
      _ops_now() { cat "$CACHE/clock"; }
      _ops_pane_width() { print 100; }
      _ops_cache_put() { :; }
      _ops_aristotle_put() { :; }
      _ops_menu_state() { :; }
      _ops_local_publish() { :; }
      _ops_tree() { print "$1"; }
      _ops_local_collect() {
        local idx=0 dur=0 target=0 cur=0
        idx=$(( $(wc -l < "$CACHE/local.idx") + 1 ))
        print 1 >> "$CACHE/local.idx"
        dur=$(sed -n "\${idx}p" "$CACHE/durs")
        [[ -n $dur ]] || dur=1000
        print "local_start $idx $2" >> "$LOG"
        target=$(( $2 + dur ))
        while [[ -d $CACHE ]]; do
          cur=$(<"$CACHE/clock")
          (( \${cur:-0} >= target )) && break
          command sleep 0.005
        done
        print "local_end $idx $(<"$CACHE/clock")" >> "$LOG"
        print '{}' > "$1/sources.json"
      }
      _ops_remote_collect() {
        local s=$(<"$CACHE/clock") target cur=0
        print "remote_start $s" >> "$LOG"
        target=$(( s + ${remoteDuration} ))
        while [[ -d $CACHE ]]; do
          cur=$(<"$CACHE/clock")
          (( \${cur:-0} >= target )) && break
          command sleep 0.005
        done
        print "remote_end $(<"$CACHE/clock")" >> "$LOG"
      }
      sleep() {
        command sleep 0.015
        local n=$(<"$CACHE/clock"); (( n += 1000 ))
        print $n > "$CACHE/.clock.tmp" && mv -f "$CACHE/.clock.tmp" "$CACHE/clock"
        (( n < ${startMs + limitMs} ))
      }
      _ops_cache_build "$CACHE"
    `, { CACHE: cache, LOG: log });
    assert.equal(r.status, 0, r.stderr);
    const rows = readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(l => l.split(' '));
    const localStarts = rows.filter(x => x[0] === 'local_start').map(x => Number(x[2]));
    const localEnds = rows.filter(x => x[0] === 'local_end').map(x => Number(x[2]));
    const remoteStarts = rows.filter(x => x[0] === 'remote_start').map(x => Number(x[1]));
    const remoteEnds = rows.filter(x => x[0] === 'remote_end').map(x => Number(x[1]));
    return { localStarts, localEnds, remoteStarts, remoteEnds };
  };

  // 12s local collect (>= 10s _OPS_LOCAL_POLL) must wait max(10000, min(120000, 2*12000)) = 24000ms after completion,
  // and a subsequent 1s fast collect returns to the 10000ms post-completion floor.
  const slow = runCase({ localDurations: [12000, 1000, 1000], limitMs: 65000 });
  assert.ok(slow.localStarts.length >= 3, `expected >= 3 local runs: ${JSON.stringify(slow)}`);
  assert.ok(slow.localStarts[1] - slow.localEnds[0] >= 24000,
    `post-completion gap after 12s run must be >= 24000ms, got ${slow.localStarts[1] - slow.localEnds[0]}ms (${JSON.stringify(slow)})`);
  assert.ok(slow.localStarts[2] - slow.localEnds[1] >= 10000 && slow.localStarts[2] - slow.localEnds[1] < 15000,
    `fast run restores 10000ms post-completion floor, got ${slow.localStarts[2] - slow.localEnds[1]}ms`);

  // Very slow collect (70s with 80s timeout) caps backoff at 120000ms (not 140000ms and not 0ms).
  const capped = runCase({ localTimeout: 80, localDurations: [70000, 1000], limitMs: 205000 });
  assert.ok(capped.localStarts.length >= 2, `expected >= 2 capped runs: ${JSON.stringify(capped)}`);
  const capGap = capped.localStarts[1] - capped.localEnds[0];
  assert.ok(capGap >= 120000 && capGap <= 122000, `expected 120000ms capped gap, got ${capGap}ms`);

  // Slow remote collect (70s > 60s _OPS_RECHECK) spaces the next remote collect 60s after completion, not immediately.
  const remote = runCase({ localDurations: [1000], remoteDuration: 70000, limitMs: 145000 });
  assert.ok(remote.remoteStarts.length >= 2, `expected >= 2 remote runs: ${JSON.stringify(remote)}`);
  assert.ok(remote.remoteStarts[1] - remote.remoteEnds[0] >= 60000,
    `remote post-completion gap must be >= 60000ms, got ${remote.remoteStarts[1] - remote.remoteEnds[0]}ms (${JSON.stringify(remote)})`);
});

test('BF-249: idle ops menu backs off background watchers and wakes on activity', { skip: NO_ZSH }, async t => {
  const fx = zshFixture(t);
  const oldTime = new Date(Date.now() - 600_000);
  const backdate = (p) => utimesSync(p, oldTime, oldTime);

  // Part A: ops_view.sh refreshes <cache>/active on focus, pick, navigate (non-restore), and lens without node on focus,
  // while restore, tick, and reload-triggered focus do not falsely reset idle time.
  const vc = mkdtempSync(join(fx.base, 'view-active-'));
  const activeFile = join(vc, 'active');
  writeFileSync(join(vc, 'menu.on'), '__sep_work__\tWORK\n__backlog__\tBACKLOG\n__pull__\tPULL\n');
  writeFileSync(join(vc, 'rows.ready'), 'r\n');
  writeFileSync(join(vc, 'header.ready'), 'h\n');
  writeFileSync(join(vc, 'rows.me'), 'm\n');
  writeFileSync(join(vc, 'header.me'), 'hm\n');
  writeFileSync(join(vc, 'lens'), 'ready\n');
  writeFileSync(activeFile, '\n');

  const expectRefresh = (label, args, env = {}) => {
    backdate(activeFile);
    const before = statSync(activeFile).mtimeMs;
    const r = view(args, env);
    assert.equal(r.status, 0, `${label}: ${r.stderr}`);
    assert.ok(statSync(activeFile).mtimeMs > before, `${label} must refresh active mtime`);
  };
  const expectUnchanged = (label, args, env = {}) => {
    backdate(activeFile);
    const before = statSync(activeFile).mtimeMs;
    const r = view(args, env);
    assert.equal(r.status, 0, `${label}: ${r.stderr}`);
    assert.equal(statSync(activeFile).mtimeMs, before, `${label} must not refresh active mtime`);
  };

  expectRefresh('focus', ['focus', vc, '__pull__', '3', join(vc, 'menu.on')], { FZF_ACTION: 'down' });
  expectRefresh('pick', ['pick', vc, '2', join(vc, 'menu.on')]);
  expectRefresh('navigate accept', ['navigate', vc, 'accept', '__pull__', '3', join(vc, 'menu.on')]);
  expectRefresh('lens', ['lens', vc, 'next']);
  expectUnchanged('tick', ['tick', vc, '__pull__']);
  expectUnchanged('restore without menu.restore', ['restore', vc, '__pull__', '3', join(vc, 'menu.on')]);
  expectUnchanged('focus from reload-sync', ['focus', vc, '__pull__', '3', join(vc, 'menu.on')], { FZF_ACTION: 'reload-sync' });
  expectUnchanged('navigate restore', ['navigate', vc, 'restore', '__pull__', '3', join(vc, 'menu.on')]);

  // _ops_run refreshes $_OPS_CACHE/active on return.
  backdate(activeFile);
  const beforeRun = statSync(activeFile).mtimeMs;
  const runRes = fx.run(`_OPS_CACHE=${JSON.stringify(vc)}; _ops_toast() { :; }; _ops_run TEST true`);
  assert.equal(runRes.status, 0, runRes.stderr);
  assert.ok(statSync(activeFile).mtimeMs > beforeRun, '_ops_run must refresh $_OPS_CACHE/active');

  // Part B: idle cache backs off _ops_cache_build and all 5 watchers; refreshing active wakes them promptly.
  const idleCache = mkdtempSync(join(fx.base, 'idle-cache-'));
  const refCache = mkdtempSync(join(fx.base, 'ref-cache-'));
  const countsDir = mkdtempSync(join(fx.base, 'counts-'));
  const einsteinDir = join(fx.base, 'einstein-state', 'einstein');
  mkdirSync(einsteinDir, { recursive: true });
  writeFileSync(join(idleCache, 'active'), '\n');
  backdate(join(idleCache, 'active'));
  writeFileSync(join(refCache, 'active'), '\n');
  const script = [
    `source ${JSON.stringify(AGENTS)}`,
    `_OPS_LOCAL_POLL=0.1; _OPS_RECHECK=0.1; _OPS_MQ_POLL=0.1; _OPS_TOKENS_POLL=0.1`,
    `export ORBIT_OPS_IDLE_SECONDS=60 ORBIT_OPS_IDLE_POLL=120 ORBIT_OPS_WATCH_SLICE=0.05`,
    `export ORBIT_STATE_DIR=${JSON.stringify(join(fx.base, 'einstein-state'))}`,
    `_orbit_has() { return 0; }`,
    `_ops_pane_width() { print 80; }`,
    `_ops_cache_put() { :; }`,
    `_ops_aristotle_put() { :; }`,
    `_ops_menu_state() { :; }`,
    `_ops_local_publish() { :; }`,
    `_ops_local_collect() { print 1 >> "$COUNTS/local"; print '{}' > "$1/sources.json"; }`,
    `_ops_remote_collect() { print 1 >> "$COUNTS/remote"; }`,
    `_ops_worktrees_put() { print 1 >> "$COUNTS/worktrees"; }`,
    `_ops_mq_put() { if [[ $1 == "$REF" ]]; then print 1 >> "$COUNTS/ref"; else print 1 >> "$COUNTS/mq"; fi; }`,
    `_ops_tokens_put() { print 1 >> "$COUNTS/tokens"; }`,
    `_ops_load_put() { print 1 >> "$COUNTS/load"; }`,
    `_ops_einstein_put() { print 1 >> "$COUNTS/einstein"; }`,
    `_ops_cache_build "$IDLE" >/dev/null 2>&1 </dev/null &`,
    `_ops_worktrees_watch "$IDLE" >/dev/null 2>&1 </dev/null &`,
    `_ops_mq_watch "$IDLE" >/dev/null 2>&1 </dev/null &`,
    `_ops_tokens_watch "$IDLE" >/dev/null 2>&1 </dev/null &`,
    `_ops_load_watch "$IDLE" >/dev/null 2>&1 </dev/null &`,
    `_ops_einstein_watch "$IDLE" >/dev/null 2>&1 </dev/null &`,
    `_ops_mq_watch "$REF" >/dev/null 2>&1 </dev/null &`,
    `while [[ -d $IDLE ]]; do command sleep 0.05; done`,
  ].join('\n');
  const child = spawn('zsh', ['-f', '-c', script], {
    cwd: fx.main, detached: true, stdio: 'ignore',
    env: { ...fx.env, IDLE: idleCache, REF: refCache, COUNTS: countsDir },
  });
  fx.track(child.pid);

  const count = (name) => {
    try { return readFileSync(join(countsDir, name), 'utf8').trim().split('\n').filter(Boolean).length; }
    catch { return 0; }
  };
  const pollUntil = async (fn, label) => {
    const deadline = Date.now() + 15_000;
    while (!fn()) {
      assert.ok(Date.now() < deadline, `timed out waiting for ${label}: ${JSON.stringify(Object.fromEntries(watchers.map(w => [w, count(w)])))}`);
      await sleep(25);
    }
  };
  const watchers = ['local', 'remote', 'worktrees', 'mq', 'tokens', 'load', 'einstein'];

  // Wait for every watcher's initial pass.
  await pollUntil(() => watchers.every(w => count(w) >= 1), 'initial pass of all watchers');
  // Create einstein live.json while idle so Einstein has a pending state change that stays deferred until wake.
  writeFileSync(join(einsteinDir, 'live.json'), '{"pid":1}\n');
  // Use the active reference watcher to prove multiple active-cadence intervals elapsed while the idle menu slept.
  const refBase = count('ref');
  await pollUntil(() => count('ref') >= refBase + 4, 'active reference watcher to advance 4 polls');
  for (const w of watchers) {
    assert.equal(count(w), 1, `idle watcher ${w} backed off instead of polling at active cadence (count=${count(w)})`);
  }

  // Operator interaction via ops_view.sh focus refreshes <cache>/active and wakes all watchers promptly.
  const wake = view(['focus', idleCache, '__pull__', '3', join(vc, 'menu.on')], { FZF_ACTION: 'down' });
  assert.equal(wake.status, 0, wake.stderr);
  await pollUntil(() => watchers.every(w => count(w) >= 2), 'all watchers to wake after activity');

  rmSync(idleCache, { recursive: true, force: true });
  rmSync(refCache, { recursive: true, force: true });
});
